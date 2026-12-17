import { Event, Runtime, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { analytics } from 'tasks.v2.lib.analytics';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'tasks.v2.core';
import { Model, EventName, Endpoint } from 'tasks.v2.const';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { calendar } from 'tasks.v2.lib.calendar';
import { apiClient } from 'tasks.v2.lib.api-client';
import { groupService } from 'tasks.v2.provider.service.group-service';
import { templateService } from 'tasks.v2.provider.service.template-service';
import { replicationService } from 'tasks.v2.provider.service.replication-service';
import { fileService } from 'tasks.v2.provider.service.file-service';
import { subTasksService, relatedTasksService, ganttService } from 'tasks.v2.provider.service.relation-service';
import { checkListService, CopyDraftStatus } from 'tasks.v2.provider.service.check-list-service';
import { remindersService } from 'tasks.v2.provider.service.reminders-service';
import { resultService } from 'tasks.v2.provider.service.result-service';
import { userFieldsManager } from 'tasks.v2.component.fields.user-fields';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { auditorService } from './auditor-service';
import { creatorService } from './creator-service';
import { descriptionService } from './description-service';
import { crmService } from './crm-service';
import { TaskGetExtractor } from './task-get-extractor';
import { mapModelToDto } from './mappers';
import { type TaskDto, type SeparateFieldsMeta, type TaskSelect, type UpdateResult } from './types';

type propsTaskServiceAdd = {
	task: TaskModel,
	view?: boolean,
	deadlineManuallySet?: boolean,
};

type propsTaskServiceCopy = {
	task: TaskModel,
	withSubTasks: boolean,
	view?: boolean,
};

type SetStageOptions = {
	completeWithChecklist?: boolean,
};

type TaskRead = {
	invalidated: boolean,
	stageChanged: boolean,
};

type ChecklistAutonumberingReconcile = {
	generation: number,
	expected: boolean,
	requiresRead: boolean,
	promise: Promise<void>,
	cancel: Resolvable,
};

type RelationRestorePair = {
	ownerId: TaskId,
	family: string,
};

type RelationRestoreState = {
	triggers: Map<number, number>,
	ownerTriggers: Set<number>,
	promise: Promise<void>,
};

const separateFields: SeparateFieldsMeta[] = [
	{
		fields: new Set(['storyPoints', 'epicId']),
		endpoint: Endpoint.ScrumUpdateTask,
	},
	{
		fields: new Set(['requireResult']),
		endpoint: 'Task.Result.require',
	},
	{
		fields: new Set(['checklistAutonumbering']),
		endpoint: Endpoint.CheckListSetAutonumbering,
	},
	{
		fields: new Set(['deadlineTs', 'deadlineChangeReason']),
		endpoint: Endpoint.TaskDeadlineUpdate,
	},
	{
		fields: new Set(['startPlanTs', 'endPlanTs', 'matchesWorkTime', 'matchesSubTasksTime']),
		endpoint: Endpoint.TaskPlanUpdate,
	},
	{
		fields: new Set(['responsibleIds']),
		endpoint: Endpoint.TaskStakeholderResponsibleDelegate,
	},
	{
		fields: new Set(['accomplicesIds']),
		endpoint: 'Task.Stakeholder.Accomplice.set',
	},
	{
		fields: new Set(['creator']),
		service: creatorService,
	},
	{
		fields: new Set(['auditorsIds']),
		service: auditorService,
	},
	{
		fields: new Set(['description', 'forceUpdateDescription']),
		service: descriptionService,
	},
	{
		fields: new Set(['crmItemIds']),
		service: crmService,
	},
];

export const taskService = new class
{
	constructor()
	{
		Event.bind(window, 'beforeunload', () => {
			setTimeout(() => {
				const pendingIds = Object.keys(this.#updatePromises);
				pendingIds.forEach((id) => this.#updateTask(id));
			});
		});
	}

	async get(
		id: number | string,
		taskSelect: TaskSelect,
		ignoreContains: boolean = false,
		isChecklistAutonumberingActual: () => boolean = () => true,
	): Promise<{ task: ?TaskModel, error: ?Error }>
	{
		if (idUtils.isTemplate(id))
		{
			try
			{
				const task = await templateService.get(id);

				await this.$store.dispatch(`${Model.Tasks}/removePartiallyLoaded`, id);

				return {
					task,
					error: null,
				};
			}
			catch (error)
			{
				if (!this.#silentErrorMode)
				{
					console.error(Endpoint.TemplateGet, error);
				}

				return {
					task: null,
					error: new Error(error.errors?.[0]?.code),
				};
			}
		}

		const checklistVersion = this.getChecklistAutonumberingVersion(id);
		const checklistWasPending = this.#pendingChecklistAutonumberingUpdates[id] > 0;
		const reads = this.#taskReads.get(id) ?? new Set();
		const read = { invalidated: false, stageChanged: this.#stageMoves.has(id) };
		reads.add(read);
		this.#taskReads.set(id, reads);

		try
		{
			const data = await apiClient.post(Endpoint.TaskGet, { task: { id }, taskSelect });
			if (read.invalidated)
			{
				return { task: null, error: null };
			}

			const currentData = this.#preserveChecklistAutonumbering(
				data,
				id,
				checklistVersion,
				checklistWasPending,
				isChecklistAutonumberingActual(),
			);
			const taskData = currentData && read.stageChanged ? { ...currentData, stage: undefined } : currentData;
			if (Type.isNil(taskData?.stage?.id))
			{
				this.extractTask(taskData, ignoreContains);
			}
			else
			{
				this.extractTask(taskData, ignoreContains, read);
			}

			if (!read.invalidated && !Type.isNil(taskData?.stage?.id))
			{
				this.noteStagePulled(id);
			}

			if (!read.invalidated)
			{
				await this.$store.dispatch(`${Model.Tasks}/removePartiallyLoaded`, id);
			}

			this.#confirmTaskRead(id, taskData, read);
		}
		catch (error)
		{
			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.TaskGet, error);
			}

			return {
				task: null,
				error: new Error(error.errors?.[0]?.code),
			};
		}

		finally
		{
			reads.delete(read);
			if (reads.size === 0)
			{
				this.#taskReads.delete(id);
			}
		}

		return {
			task: read.invalidated ? null : this.getStoreTask(id),
			error: null,
		};
	}

	async getCopy(id: number, tmpId: string): Promise<void>
	{
		if (idUtils.isTemplate(tmpId))
		{
			await templateService.getCopy(idUtils.boxTemplate(id), tmpId);

			return;
		}

		const { task } = await this.get(id);

		if (!task)
		{
			return;
		}

		if (task.checklist?.length > 0)
		{
			await checkListService.load(id, tmpId);
		}

		const fields = {
			title: task.title,
			description: task.description,
			creator: task.creator,
			responsibleIds: task.responsibleIds,
			deadlineTs: task.deadlineTs,
			needsControl: task.needsControl,
			startPlanTs: task.startPlanTs,
			endPlanTs: task.endPlanTs,
			fileIds: task.fileIds,
			containsSubTasks: task.containsSubTasks,
			groupId: task.groupId,
			flowId: task.flowId,
			isImportant: task.isImportant,
			accomplicesIds: task.accomplicesIds,
			auditorsIds: task.auditorsIds,
			parentId: task.parentId,
			allowsChangeDeadline: task.allowsChangeDeadline,
			matchesWorkTime: task.matchesWorkTime,
			tags: task.tags,
			crmItemIds: task.crmItemIds,
			requireResult: task.requireResult,
			checklistAutonumbering: task.checklistAutonumbering,
			containsRelatedTasks: task.containsRelatedTasks,
			relatedTaskIds: task.relatedTaskIds,
			reminders: task.reminders,
			numberOfReminders: task.numberOfReminders,
			allowsTimeTracking: task.allowsTimeTracking,
			estimatedTime: task.estimatedTime,
			userFields: task.userFields,
			epicId: task.epicId,
			storyPoints: task.storyPoints,
			replicate: task.replicate,
			replicateParams: task.replicateParams,
		};

		if (Type.isArrayFilled(fields.userFields))
		{
			fields.userFields = userFieldsManager.prepareUserFieldsForTaskFromTemplate(
				fields.userFields,
				Core.getParams().taskUserFieldScheme,
			);
		}

		this.updateStoreTask(tmpId, fields);
	}

	async getRights(id: number): Promise<void>
	{
		try
		{
			const { rights } = await apiClient.post(Endpoint.TaskAccessGet, { task: { id } });

			this.updateStoreTask(id, { rights: { ...this.getStoreTask(id)?.rights, ...rights } });
		}
		catch (error)
		{
			console.error(Endpoint.TaskAccessGet, error);
		}
	}

	async add(props: propsTaskServiceAdd): Promise<[number, ?Error]>
	{
		const {
			task,
			view,
			deadlineManuallySet,
		} = props;

		if (idUtils.isTemplate(task.id))
		{
			return templateService.add(task);
		}

		try
		{
			const data = await apiClient.post(Endpoint.TaskAdd, {
				task: this.#withCheckListLink(task, mapModelToDto(this.#withoutCheckListCopyDraft(task))),
				view: Boolean(view),
				// SC-003 (AC-013): explicit client marker that the user set the deadline
				// themselves in the create form. The controller prefers it over the
				// server-side !empty(DEADLINE) heuristic, which cannot tell an accepted
				// default auto deadline from a manual one.
				deadlineManuallySet: Boolean(deadlineManuallySet),
			});

			await this.onAfterTaskAdded(task, data);

			if (task.checkListItemId > 0)
			{
				// Started and not awaited, like every other reread of the tail above: the draft is gone
				// from the store by now, so a card still mounted on it would sit on screen with nothing
				// in it for the whole round trip. The chip comes with the answer, not with the close.
				void checkListService.refreshItemLinkNow(task.checkListItemId);
			}

			return [data.id, null];
		}
		catch (error)
		{
			console.error(Endpoint.TaskAdd, error);

			return [0, new Error(error.errors?.[0]?.message)];
		}
	}

	async onAfterTaskAdded(initialTask: TaskModel, data: TaskDto): void
	{
		// The item is context of the form, not of the task it created: carried into the store it would keep
		// the created task reading as one born from an item for the rest of the life of the page.
		void this.insertStoreTask({ ...initialTask, id: data.id, checkListItemId: 0 });

		this.extractTask(data, false);

		await this.#saveAddedTaskCheckLists(initialTask, data.id);

		const remindersIds = this.$store.getters[`${Model.Reminders}/getIds`](
			initialTask.id,
			Core.getParams().currentUser.id,
		);
		if (remindersIds.length > 0)
		{
			await remindersService.set(
				data.id,
				remindersIds.map((id) => this.$store.getters[`${Model.Reminders}/getById`](id)),
			);
		}

		if (initialTask.responsibleIds.length > 1)
		{
			const userIds = await this.addMultiTask(data.id, initialTask.responsibleIds);

			subTasksService.addStore(initialTask.id, userIds.map((id) => `userTask${id}`));
		}

		if (initialTask.results?.length > 0)
		{
			void resultService.save(
				data.id,
				this.$store.getters[`${Model.Results}/getByIds`](initialTask.results),
				true,
			);
		}

		if (initialTask.relatedToTaskId)
		{
			void relatedTasksService.add(initialTask.relatedToTaskId, [data.id]);
		}

		EventEmitter.emit(EventName.TaskAdded, {
			task: this.getStoreTask(data.id),
			initialTask,
		});

		const taskSnapshot = this.getStoreTask(initialTask.id);
		const subTaskIds = taskSnapshot.subTaskIds;
		const relatedTaskIds = taskSnapshot.relatedTaskIds;
		const ganttTaskIds = taskSnapshot.ganttTaskIds;

		subTaskIds.forEach((id) => {
			if (/^tmp\..+/.test(id))
			{
				this.deleteStore(id);
			}
		});

		if (taskSnapshot.containsSubTasks)
		{
			subTasksService.addStore(data.id, subTaskIds);
			void subTasksService.list(data.id, true);
		}

		if (taskSnapshot.containsRelatedTasks)
		{
			relatedTasksService.addStore(data.id, relatedTaskIds);
			void relatedTasksService.list(data.id, true);
		}

		if (taskSnapshot.containsGanttLinks)
		{
			ganttService.addStore(data.id, ganttTaskIds);
			void ganttService.list(data.id, true);
		}

		if (taskSnapshot.parentId)
		{
			subTasksService.addStore(taskSnapshot.parentId, [data.id]);
		}

		if (taskSnapshot.replicate && Type.isObject(taskSnapshot.replicateParams))
		{
			void replicationService.add(data.id, taskSnapshot);
		}

		this.deleteStore(taskSnapshot.id);
	}

	#withoutCheckListCopyDraft(task: TaskModel): TaskModel
	{
		if (!(task.checklist?.length > 0) || !this.#hasCheckListCopyDraft(task.id))
		{
			return task;
		}

		const checkLists = this.$store.getters[`${Model.CheckList}/getByIds`](task.checklist);
		const checklist = checkListService
			.excludeCopyDraft(task.id, checkLists)
			.map((item) => item.id)
		;

		return { ...task, checklist };
	}

	// The item the form was opened from is context of the creation, not a field of the task: the mapper knows
	// nothing of it, and the link travels as a door of its own beside the fields the mapper builds.
	#withCheckListLink(task: TaskModel, taskDto: TaskDto): TaskDto
	{
		const itemId = Number(task.checkListItemId) || 0;
		if (itemId <= 0)
		{
			return taskDto;
		}

		return { ...taskDto, checkListLink: { itemId } };
	}

	#hasCheckListCopyDraft(taskId: number | string): boolean
	{
		return Boolean(this.$store.getters[`${Model.Interface}/checkListCopyDrafts`]?.[taskId]);
	}

	async #saveAddedTaskCheckLists(initialTask: TaskModel, taskId: number): Promise<void>
	{
		if (!(initialTask.checklist?.length > 0))
		{
			return;
		}

		if (this.#hasCheckListCopyDraft(initialTask.id))
		{
			await this.#copyCheckListDraftToAddedTask(initialTask, taskId);

			return;
		}

		await checkListService.save(
			taskId,
			this.$store.getters[`${Model.CheckList}/getByIds`](initialTask.checklist),
			true,
		);
	}

	async #copyCheckListDraftToAddedTask(initialTask: TaskModel, taskId: number): Promise<void>
	{
		let result = null;

		try
		{
			await this.$store.dispatch(`${Model.Interface}/moveCheckListCopyDraft`, {
				fromTaskId: initialTask.id,
				toTaskId: taskId,
			});

			this.updateStoreTask(taskId, { checklist: initialTask.checklist });

			result = await checkListService.sendCopyDraft(taskId, true);
		}
		catch (error)
		{
			console.error(Endpoint.CheckListCopy, error);
		}

		if (result?.status === CopyDraftStatus.Success)
		{
			return;
		}

		EventEmitter.emit(EventName.CheckListCopyFailed, {
			taskId,
			tmpTaskId: initialTask.id,
			error: result?.error ?? null,
		});
	}

	async copy(props: propsTaskServiceCopy): Promise<[number, ?Error]>
	{
		const {
			task,
			withSubTasks,
			view,
		} = props;

		if (idUtils.isTemplate(task.id))
		{
			return templateService.copy(task);
		}

		try
		{
			const checkLists = this.$store.getters[`${Model.CheckList}/getByIds`](task.checklist);
			const checkListSnapshot = checkListService.getCopySnapshot(task.id, checkLists);

			const data = await apiClient.post(Endpoint.TaskCopy, {
				task: mapModelToDto({ ...task, id: task.copiedFromId, checklist: checkListSnapshot }),
				withSubTasks,
				view: Boolean(view),
			});

			if (task.responsibleIds.length > 1)
			{
				const userIds = await this.addMultiTask(data.id, task.responsibleIds);

				subTasksService.addStore(task.id, userIds.map((id) => `userTask${id}`));
			}

			this.updateStoreTask(task.id, { id: data.id });

			this.extractTask(data);

			EventEmitter.emit(EventName.TaskAdded, {
				task: this.getStoreTask(data.id),
				initialTask: task,
			});

			if (task.checklist.length > 0)
			{
				void checkListService.load(data.id);
			}

			return [data.id, null];
		}
		catch (error)
		{
			console.error(Endpoint.TaskCopy, error);

			return [0, new Error(error.errors?.[0]?.message)];
		}
	}

	async addMultiTask(taskId: number, responsibleIds: number[]): Promise<number[]>
	{
		try
		{
			const userIds = responsibleIds.filter((id) => id !== Core.getParams().currentUser.id);

			await apiClient.post(Endpoint.TaskMultiTaskAdd, { taskId, userIds });

			return userIds;
		}
		catch (error)
		{
			console.error(Endpoint.TaskMultiTaskAdd, error);

			return [];
		}
	}

	async update(id: number, fields: TaskModel): Promise<UpdateResult>
	{
		if (idUtils.isTemplate(id))
		{
			return templateService.update(id, fields);
		}

		const taskBeforeUpdate = this.getStoreTask(id);

		this.#recalculateReplicationDeadlineOffset(taskBeforeUpdate, fields);

		const needsGroupUpdate = idUtils.isReal(id)
			&& !Type.isUndefined(fields.groupId)
			&& (this.hasChanges(taskBeforeUpdate, { groupId: fields.groupId }) || this.#pendingGroupUpdates[id] > 0)
		;
		const groupUpdate = needsGroupUpdate ? new Resolvable() : null;
		if (needsGroupUpdate)
		{
			if (!this.#pendingGroupUpdates[id])
			{
				this.#confirmedGroupFields[id] = this.#getGroupFields(taskBeforeUpdate);
			}
			this.#pendingGroupUpdates[id] = (this.#pendingGroupUpdates[id] ?? 0) + 1;
			this.#groupUpdateVersions[id] = (this.#groupUpdateVersions[id] ?? 0) + 1;
			groupService.setPendingGroupUpdate(id, groupUpdate);
		}

		this.#updateFieldVersions[id] ??= {};
		const fieldVersions = this.#updateFieldVersions[id];
		Object.keys(fields).forEach((field) => {
			fieldVersions[field] = (fieldVersions[field] ?? 0) + 1;
		});
		this.updateStoreTask(id, fields);

		if (!idUtils.isReal(id))
		{
			return {};
		}

		const hasChecklistAutonumbering = 'checklistAutonumbering' in fields;
		if (hasChecklistAutonumbering)
		{
			this.#pendingChecklistAutonumberingUpdates[id] = (this.#pendingChecklistAutonumberingUpdates[id] ?? 0) + 1;
			this.#checklistAutonumberingDrains[id] ??= new Resolvable();
		}

		if (this.hasChanges(taskBeforeUpdate, fields))
		{
			EventEmitter.emit(EventName.TaskBeforeUpdate, {
				task: this.getStoreTask(id),
				fields: { id, ...fields },
			});
		}

		try
		{
			const result = await this.#updateTaskDebounced(id, fields, taskBeforeUpdate);

			const isAccessLost = this.#accessLostTaskIds.has(id);
			this.#accessLostTaskIds.delete(id);

			const storeTask = this.getStoreTask(id);
			if (!isAccessLost && storeTask)
			{
				EventEmitter.emit(EventName.TaskAfterUpdate, { task: storeTask });
			}

			return result;
		}
		finally
		{
			if (hasChecklistAutonumbering)
			{
				this.#pendingChecklistAutonumberingUpdates[id] -= 1;
				if (this.#pendingChecklistAutonumberingUpdates[id] === 0)
				{
					delete this.#pendingChecklistAutonumberingUpdates[id];
					delete this.#checklistAutonumberingUpdates[id];
					const drain = this.#checklistAutonumberingDrains[id];
					delete this.#checklistAutonumberingDrains[id];
					drain?.resolve();
				}
			}

			if (groupUpdate)
			{
				this.#pendingGroupUpdates[id] -= 1;
				if (this.#pendingGroupUpdates[id] === 0)
				{
					delete this.#pendingGroupUpdates[id];
					delete this.#confirmedGroupFields[id];
				}
				groupUpdate.resolve();
			}
		}
	}

	async setFavorite(taskId: number, isFavorite: boolean): Promise<void>
	{
		this.updateStoreTask(taskId, { isFavorite });

		const endpoint = isFavorite ? Endpoint.TaskFavoriteAdd : Endpoint.TaskFavoriteDelete;

		try
		{
			await apiClient.post(endpoint, { taskId });

			return true;
		}
		catch (error)
		{
			this.updateStoreTask(taskId, { isFavorite: !isFavorite });

			console.error(endpoint, error);

			return false;
		}
	}

	#stageMoves: Map<number, { tail: Promise<void>, pullRevision: number }> = new Map();

	noteStagePulled(taskId: number): void
	{
		const stageMove = this.#stageMoves.get(taskId);
		if (stageMove)
		{
			stageMove.pullRevision += 1;
		}
	}

	async setStage(taskId: number, stageId: number, options: SetStageOptions = {}): Promise<?Error>
	{
		const queued = this.#stageMoves.has(taskId);
		const stageMove = this.#stageMoves.get(taskId) ?? { tail: Promise.resolve(), pullRevision: 0 };
		const previousMove = stageMove.tail;
		const currentMove = new Resolvable();
		stageMove.tail = currentMove;
		this.#stageMoves.set(taskId, stageMove);

		let previousStageId = null;
		let previousPlacement = null;
		let placementGen = 0;
		let placementMoveInFlightAtStart = false;
		let pullRevision = 0;
		let optimisticUpdateApplied = false;
		try
		{
			if (queued)
			{
				await previousMove;
			}

			const taskBeforeMove = this.getStoreTask(taskId);
			previousStageId = taskBeforeMove?.stageId;
			previousPlacement = taskBeforeMove?.placement;
			placementGen = this.getPlacementMoveGen(taskId);
			placementMoveInFlightAtStart = this.hasPlacementMoveInFlight(taskId);
			pullRevision = stageMove.pullRevision;
			this.updateStoreTask(taskId, { stageId });
			optimisticUpdateApplied = true;

			const response = await apiClient.postComponent(
				'bitrix:tasks.task',
				'moveStage',
				{ taskId, stageId, ...options },
			);
			// moveStage answers a plain false for a move it refused, and the refusal does not always
			// carry an error to throw on: KanbanService::moveTask returns false for an item of the
			// backlog without adding one (kanbanservice.php:636-639), so the optimistic write above
			// would stand for a stage the server never stored, and the card would keep it until a
			// reload. A backlog task reaches this path whenever its place is not known - the chip
			// degrades to the interactive one after a failed Scrum.getTaskInfo - so false is a
			// refusal for every caller here, not only for the checklist path.
			if (response === false)
			{
				throw new Error('The task stage was not moved');
			}

			return null;
		}
		catch (error)
		{
			const currentTask = this.getStoreTask(taskId);
			const currentStageId = currentTask?.stageId;
			if (
				optimisticUpdateApplied
				&& previousStageId !== undefined
				&& currentStageId !== undefined
				&& currentTask?.placement === previousPlacement
				&& this.getPlacementMoveGen(taskId) === placementGen
				&& !placementMoveInFlightAtStart
				&& stageMove.pullRevision === pullRevision
				&& (currentStageId === stageId || currentStageId === previousStageId)
			)
			{
				this.updateStoreTask(taskId, { stageId: previousStageId });
			}
			console.error('bitrix:tasks.task.moveStage', error);

			return new Error(error.errors?.[0]?.message ?? error.message);
		}
		finally
		{
			currentMove.resolve();
			if (stageMove.tail === currentMove)
			{
				this.#stageMoves.delete(taskId);
			}
		}
	}

	async moveToBacklog(taskId: number): Promise<?Error>
	{
		// Outside a sprint a scrum task has no stage at all, hence the empty one.
		return this.#movePlacement(taskId, Endpoint.ScrumMoveTaskToBacklog, 'backlog', 0);
	}

	/**
	 * @param stageId a guess that only fills the frame until the answer lands: the system initial
	 *                stage is the server's to pick, and a second calculation here would diverge.
	 */
	async moveToActiveSprint(taskId: number, stageId: number): Promise<?Error>
	{
		return this.#movePlacement(taskId, Endpoint.ScrumMoveTaskToActiveSprint, 'activeSprint', stageId);
	}

	// Monotonic generation per task, bumped synchronously before the request of every move. With
	// the project the move started from it is the ordering guard of both writes below: the place
	// now decides whether the row of the stage exists at all, so neither a late answer nor the
	// rollback of one may land on a task the card has meanwhile moved to another project - or moved
	// again. The shape is the one of #scrumInfoGen in group-service, which guards the same two
	// fields on the way in; last writer wins.
	#movePlacementGen: { [taskId: number]: number } = {};

	/**
	 * Both moves change the place and the stage together, so the optimistic write, the answer and
	 * the rollback all carry the same pair: restoring one of the two would leave the field in an
	 * impossible state, with the place saying one thing and the stage another.
	 */
	async #movePlacement(
		taskId: number,
		endpoint: string,
		placement: 'backlog' | 'activeSprint',
		stageId: number,
	): Promise<?Error>
	{
		const taskBeforeMove = this.getStoreTask(taskId);
		const previous = { placement: taskBeforeMove?.placement, stageId: taskBeforeMove?.stageId };
		const groupId = taskBeforeMove?.groupId;

		this.#movePlacementGen[taskId] = (this.#movePlacementGen[taskId] ?? 0) + 1;
		const gen = this.#movePlacementGen[taskId];

		this.updateStoreTask(taskId, { placement, stageId });

		this.#movePlacementInFlight[taskId] = (this.#movePlacementInFlight[taskId] ?? 0) + 1;

		try
		{
			const data = await apiClient.post(endpoint, { taskId });

			if (!this.#isCurrentMove(taskId, groupId, gen))
			{
				return this.#buildStaleMoveResult();
			}

			this.updateStoreTask(taskId, {
				placement: data?.placement ?? placement,
				stageId: data?.stageId ?? stageId,
			});

			return null;
		}
		catch (error)
		{
			console.error(endpoint, error);

			if (!this.#isCurrentMove(taskId, groupId, gen))
			{
				return this.#buildStaleMoveResult();
			}

			this.updateStoreTask(taskId, previous);

			return this.#buildMoveError(error);
		}
		finally
		{
			this.#movePlacementInFlight[taskId] -= 1;
		}
	}

	#isCurrentMove(taskId: number, groupId: ?number, gen: number): boolean
	{
		return this.#movePlacementGen[taskId] === gen
			&& this.getStoreTask(taskId)?.groupId === groupId
		;
	}

	/**
	 * The answer of a move the guard above dropped: the card has meanwhile moved to another project,
	 * or a second move has taken the task over. Neither the store nor the screen belongs to this
	 * operation any more, so its outcome must not be read out loud and must not take the focus
	 * either - the newer state owns both, and its own handler is the one that hands the focus over.
	 * A refusal of that kind is a refusal of nothing the user can see, and a success of that kind
	 * writes nothing, so both leave through the same marker and the caller returns on it (stage.js
	 * handleAddClick, moveToBacklog). The message is for a console alone and is never announced.
	 */
	#buildStaleMoveResult(): Error
	{
		const staleResult = new Error('The scrum placement move was superseded before its answer');

		staleResult.isStale = true;

		return staleResult;
	}

	// Moves in flight per task, counted for the push handler: the stage push of a move of the card's
	// own must not start a parallel re-read of the place (task-pull-handler #refreshScrumPlacement),
	// because the request of that re-read can be answered from a state the server held before the move
	// committed, and its write is not covered by the guard of the move. Counted and not flagged, so
	// two moves of the same task in a row cannot clear each other's mark.
	#movePlacementInFlight: { [taskId: number]: number } = {};

	hasPlacementMoveInFlight(taskId: number): boolean
	{
		return (this.#movePlacementInFlight[taskId] ?? 0) > 0;
	}

	// The other half of the same protection, for a re-read that was already on its way when the move
	// started: the generation is read before the request and after the answer, and a value that has
	// moved means a move of the card's own has happened in between and owns the pair now
	// (group-service getScrumPlacement).
	getPlacementMoveGen(taskId: number): number
	{
		return this.#movePlacementGen[taskId] ?? 0;
	}

	/**
	 * The code of a refusal travels with its message: the card announces the message assertively,
	 * and only the code tells a refusal the server wrote for a human (Scrum.php
	 * buildPlacementError) from a failure of the transport or of an engine filter, whose text is
	 * internal.
	 */
	#buildMoveError(error: Object): Error
	{
		const serverError = error?.errors?.[0];
		const moveError = new Error(serverError?.message ?? error?.message);

		moveError.code = serverError?.code ?? '';

		return moveError;
	}

	async setMark(taskId: number, mark: string): Promise<void>
	{
		this.updateStoreTask(taskId, { mark });

		try
		{
			await apiClient.post(Endpoint.TaskMarkSet, { task: { id: taskId, mark } });

			return true;
		}
		catch (error)
		{
			console.error(Endpoint.TaskMarkSet, error);

			return false;
		}
	}

	async setMute(taskId: number, isMuted: boolean): Promise<void>
	{
		this.updateStoreTask(taskId, { isMuted });

		const endpoint = isMuted ? Endpoint.TaskAttentionMute : Endpoint.TaskAttentionUnmute;

		try
		{
			await apiClient.post(endpoint, { taskId });

			return true;
		}
		catch (error)
		{
			this.updateStoreTask(taskId, { isMuted: !isMuted });

			console.error(endpoint, error);

			return false;
		}
	}

	async delete(id: number, analyticsParams: Object = {}): Promise<boolean>
	{
		const taskBeforeDelete = this.getStoreTask(id);

		if (taskBeforeDelete)
		{
			this.deleteStore(id);
		}

		if (!idUtils.isReal(id))
		{
			return false;
		}

		try
		{
			await apiClient.post(Endpoint.TaskDelete, { task: { id } });

			analytics.sendDeleteTask(analyticsParams, {
				taskId: id,
				// The store entry is already gone by now, so the snapshot can only come from this copy.
				task: taskBeforeDelete,
			});

			EventEmitter.emit(EventName.TaskDeleted, { id });

			EventEmitter.emit(EventName.LegacyTasksTaskEvent, new BaseEvent({
				data: id,
				compatData: [
					'DELETE',
					{
						task: { ID: id },
						taskUgly: { id },
						options: {},
					},
				],
			}));

			return true;
		}
		catch (error)
		{
			if (taskBeforeDelete)
			{
				void this.insertStoreTask(taskBeforeDelete);
			}

			console.error(Endpoint.TaskDelete, error);

			return false;
		}
	}

	async requestAccess(id: number): Promise<void>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TaskAccessRequest, { task: { id } });

			return {
				accessRequest: data,
				error: null,
			};
		}
		catch (error)
		{
			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.TaskAccessRequest, error);
			}

			return {
				accessRequest: null,
				error: new Error(error.errors?.[0]?.message),
			};
		}
	}

	async isAccessRequested(id: number): Promise<void>
	{
		try
		{
			return await apiClient.post(Endpoint.TaskAccessIsRequested, { task: { id } });
		}
		catch (error)
		{
			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.TaskAccessIsRequested, error);
			}

			return false;
		}
	}

	extractTask(
		data: TaskDto,
		ignoreContains: boolean = true,
		sourceRead: ?TaskRead = null,
		acceptDeadlineFields: boolean = false,
	): void
	{
		if (!data)
		{
			return;
		}

		if (data?.rights?.read === false)
		{
			this.deleteStore(data.id);

			return;
		}

		const extractor = new TaskGetExtractor(data);

		let task = extractor.getTask();
		const currentTask = this.getStoreTask(task.id);

		task = this.#mergeExtractedTaskWithStoreTask(task, currentTask, acceptDeadlineFields);

		if (ignoreContains)
		{
			[
				'containsSubTasks',
				'containsRelatedTasks',
				'containsGanttLinks',
				'containsPlacements',
			].forEach((prop) => delete task[prop]);
		}

		if (!Type.isUndefined(task.stageId))
		{
			this.#markTaskReadStagesChanged(task.id, sourceRead);
		}

		void Promise.all([
			this.$store.dispatch(`${Model.Tasks}/upsert`, task),
			this.$store.dispatch(`${Model.Flows}/upsert`, extractor.getFlow()),
			this.$store.dispatch(`${Model.Groups}/insert`, extractor.getGroup()),
			this.$store.dispatch(`${Model.Stages}/upsertMany`, extractor.getStages()),
			this.$store.dispatch(`${Model.Users}/upsertMany`, extractor.getUsers()),
		]);

		if (task.numberOfReminders === 0 && (currentTask?.numberOfReminders ?? 0) > 0)
		{
			remindersService.clearForTask(task.id);
		}

		void fileService.get(data.id).list(data.fileIds);
	}

	#mergeExtractedTaskWithStoreTask(
		task: TaskModel,
		currentTask: ?TaskModel,
		acceptDeadlineFields: boolean,
	): TaskModel
	{
		const mergedTask = { ...task };

		mergedTask.rights = { ...currentTask?.rights, ...mergedTask.rights };

		const mergedSubTaskIds = [...(currentTask?.subTaskIds ?? []), ...(mergedTask?.subTaskIds ?? [])];
		mergedTask.subTaskIds = [...new Set(mergedSubTaskIds)];

		const statusesFields = ['subTaskStatuses', 'relatedTaskStatuses', 'ganttTaskStatuses'];
		statusesFields.forEach((field) => {
			mergedTask[field] = { ...mergedTask?.[field], ...currentTask?.[field] };
		});

		const deadlineFields = ['maxDeadlineChanges', 'deadlineChangeCount'];
		deadlineFields.forEach((field: string) => {
			if (acceptDeadlineFields && field in mergedTask)
			{
				return;
			}

			if (!Type.isUndefined(currentTask?.[field]))
			{
				mergedTask[field] = currentTask[field];
			}
		});

		return mergedTask;
	}

	#recalculateReplicationDeadlineOffset(taskBeforeUpdate: ?TaskModel, fields: TaskModel): void
	{
		if (
			Type.isNil(fields.matchesWorkTime)
			|| taskBeforeUpdate?.matchesWorkTime === fields.matchesWorkTime
		)
		{
			return;
		}

		const replicateParams = fields.replicateParams ?? taskBeforeUpdate?.replicateParams;
		const deadlineOffset = replicateParams?.deadlineOffset;
		if (!Type.isObject(replicateParams) || !deadlineOffset)
		{
			return;
		}

		const recalculatedOffsetMs = calendar.recalculateDurationByMatchWorkTime(
			deadlineOffset * 1000,
			taskBeforeUpdate.matchesWorkTime,
			fields.matchesWorkTime,
		);

		Object.assign(fields, {
			replicateParams: {
				...replicateParams,
				deadlineOffset: Math.round(recalculatedOffsetMs / 1000),
			},
		});
	}

	#taskReads: Map<number, Set<TaskRead>> = new Map();

	#markTaskReadStagesChanged(id: number, sourceRead: ?TaskRead = null): void
	{
		// A GET supersedes only earlier reads; other stage writes supersede every pending read.
		for (const read of this.#taskReads.get(id) ?? [])
		{
			if (read === sourceRead)
			{
				break;
			}

			read.stageChanged = true;
		}
	}

	deleteStore(id: number): void
	{
		this.#cancelChecklistAutonumberingReconcile(id);
		for (const read of this.#taskReads.get(id) ?? [])
		{
			read.invalidated = true;
		}

		subTasksService.unlinkStore(id);
		relatedTasksService.unlinkStore(id);
		ganttService.unlinkStore(id);
		void this.$store.dispatch(`${Model.Tasks}/delete`, id);
	}

	#silentErrorMode: boolean = false;
	#accessLostTaskIds: Set<number> = new Set();
	#accessRevision: number = 0;
	#taskAccessRevisions: Map<TaskId, number> = new Map();
	#pendingRelationRestores: Map<number, Map<string, RelationRestorePair>> = new Map();
	#relationRestoreStates: Map<string, RelationRestoreState> = new Map();
	#activeRelationRestores: Set<string> = new Set();
	#updateFields: { [taskId: number]: TaskModel } = {};
	#updateTaskBefore: { [taskId: number]: TaskModel } = {};
	#updatePromises: { [taskId: number]: Resolvable } = {};
	#updateServerTaskDebounced: { [taskId: number]: Function } = {};

	#updateTaskDebounced(id: number, fields: TaskModel, taskBeforeUpdate: TaskModel): Promise<UpdateResult>
	{
		this.#updateFields[id] = { ...this.#updateFields[id], ...fields };
		this.#updateTaskBefore[id] ??= taskBeforeUpdate;
		this.#updatePromises[id] ??= new Resolvable();
		const promise = this.#updatePromises[id];
		this.#updateServerTaskDebounced[id] ??= Runtime.debounce(this.#updateTask, 500, this);
		this.#updateServerTaskDebounced[id](id);

		return promise;
	}

	async #updateTask(id: number): Promise<void>
	{
		const promise = this.#updatePromises[id];
		if (!promise)
		{
			return;
		}

		delete this.#updatePromises[id];

		const fields = this.#updateFields[id];
		delete this.#updateFields[id];

		const taskBefore = this.#updateTaskBefore[id];
		delete this.#updateTaskBefore[id];

		const task = { id, ...fields };
		const fieldVersions = { ...this.#updateFieldVersions[id] };

		const startedAt = this.getAccessRevision();
		const update = this.#updateTaskFields(task, taskBefore);
		const checklistFields = { checklistAutonumbering: task.checklistAutonumbering };
		const hasChecklistUpdate = !Type.isUndefined(task.checklistAutonumbering)
			&& (this.hasChanges(taskBefore, checklistFields) || this.#checklistAutonumberingUpdates[id]);
		const checklistUpdate = hasChecklistUpdate
			? this.#requestChecklistAutonumberingUpdate(
				taskBefore,
				checklistFields,
				fieldVersions.checklistAutonumbering,
				update,
			)
			: Promise.resolve({});
		const result = await update;

		if (this.#accessLostTaskIds.has(id) || !this.canApplyTaskRead(id, startedAt))
		{
			await checklistUpdate;
			const skippedResult = this.#getSkippedSeparateResult(task, taskBefore);

			promise.resolve({ ...result, ...skippedResult });

			return;
		}

		const results = await Promise.all([
			checklistUpdate,
			...separateFields
				.filter((meta) => meta.endpoint !== Endpoint.CheckListSetAutonumbering)
				.map((meta) => this.#updateSeparateFields(task, taskBefore, meta)),
		]);

		promise.resolve({ ...result, ...Object.assign({}, ...results) });
	}

	#handleTaskAccessLost(id: number): void
	{
		this.#cancelChecklistAutonumberingReconcile(id);
		this.#accessLostTaskIds.add(id);
		this.#taskAccessRevisions.set(id, ++this.#accessRevision);

		this.#taskReads.get(id)?.forEach((read) => {
			read.invalidated = true;
		});

		this.#rememberAffectedRelations(id);
		this.#removeTaskFromStoreRelations(id);

		void this.$store.dispatch(`${Model.Tasks}/delete`, id);

		EventEmitter.emit(EventName.TaskLostAccess, { taskId: id });
	}

	getAccessRevision(): number
	{
		return this.#accessRevision;
	}

	#confirmTaskRead(id: TaskId, data: ?TaskDto, read: TaskRead): void
	{
		if (!read.invalidated && data && this.getStoreTask(id)?.rights?.read)
		{
			void this.#restoreTaskRelations(id);
		}
	}

	canApplyTaskRead(id: TaskId, startedAt: number): boolean
	{
		return (this.#taskAccessRevisions.get(id) ?? 0) <= startedAt;
	}

	async #restoreTaskRelations(id: number): Promise<void>
	{
		const promises = [];
		for (const [key, pair] of this.#pendingRelationRestores.get(id) ?? [])
		{
			promises.push(this.#queueRelationRestore(id, key, pair));
		}

		await Promise.allSettled(promises);
	}

	async restorePendingRelationsForOwner(ownerId: TaskId): Promise<void>
	{
		if (!idUtils.isReal(ownerId) || !this.hasStoreTask(ownerId, false))
		{
			return;
		}

		const promises = new Set();
		for (const [id, pairs] of this.#pendingRelationRestores)
		{
			for (const [key, pair] of pairs)
			{
				if (pair.ownerId === ownerId)
				{
					promises.add(this.#queueRelationRestore(id, key, pair, true));
				}
			}
		}

		await Promise.allSettled(promises);
	}

	#queueRelationRestore(id: number, key: string, pair: RelationRestorePair, ownerTriggered = false): Promise<void>
	{
		const generation = this.#taskAccessRevisions.get(id) ?? 0;
		let state = this.#relationRestoreStates.get(key);
		if (state)
		{
			if (ownerTriggered && (this.#activeRelationRestores.has(key) || state.triggers.has(id)))
			{
				return state.promise;
			}

			state.triggers.set(id, generation);
			if (ownerTriggered)
			{
				state.ownerTriggers.add(id);
			}
			else
			{
				state.ownerTriggers.delete(id);
			}
		}
		else
		{
			state = {
				triggers: new Map([[id, generation]]),
				ownerTriggers: new Set(ownerTriggered ? [id] : []),
				promise: Promise.resolve(),
			};
			this.#relationRestoreStates.set(key, state);
			state.promise = Promise.resolve().then(() => this.#drainRelationRestore(key, pair, state));
		}

		return state.promise;
	}

	async #drainRelationRestore(key: string, pair: RelationRestorePair, state: RelationRestoreState): Promise<void>
	{
		try
		{
			await this.#processRelationRestore(key, pair, state);
		}
		catch
		{
			this.#relationRestoreStates.delete(key);

			return;
		}

		if (state.triggers.size > 0)
		{
			await this.#drainRelationRestore(key, pair, state);

			return;
		}

		this.#relationRestoreStates.delete(key);
	}

	async #processRelationRestore(key: string, pair: RelationRestorePair, state: RelationRestoreState): Promise<void>
	{
		const services = {
			subTaskIds: subTasksService,
			relatedTaskIds: relatedTasksService,
			ganttTaskIds: ganttService,
		};
		const triggers = new Map(state.triggers);
		const ownerTriggers = new Set(state.ownerTriggers);
		state.triggers.clear();
		state.ownerTriggers.clear();
		const hasCurrentTrigger = [...triggers].some(([id, generation]) => {
			return this.#pendingRelationRestores.get(id)?.has(key)
				&& this.canApplyTaskRead(id, generation)
				&& (
					this.getStoreTask(id)?.rights?.read
					|| (ownerTriggers.has(id) && this.getStoreTask(pair.ownerId)?.rights?.read)
				)
			;
		});
		if (hasCurrentTrigger && this.hasStoreTask(pair.ownerId, true))
		{
			const startedAt = this.getAccessRevision();
			let applied = false;
			this.#activeRelationRestores.add(key);
			try
			{
				applied = await services[pair.family].refresh(pair.ownerId);
			}
			catch
			{
				applied = false;
			}
			this.#activeRelationRestores.delete(key);

			if (applied)
			{
				this.#completeRelationRestore(key, pair, triggers, ownerTriggers, startedAt);
			}
		}
	}

	#completeRelationRestore(
		key: string,
		pair: RelationRestorePair,
		triggers: Map<number, number>,
		ownerTriggers: Set<number>,
		startedAt: number,
	): void
	{
		for (const [id, generation] of triggers)
		{
			if (
				generation > startedAt
				|| !this.canApplyTaskRead(id, generation)
				|| !this.canApplyTaskRead(pair.ownerId, startedAt)
				|| (
					(ownerTriggers.has(id) || !this.getStoreTask(id)?.rights?.read)
					&& !this.getStoreTask(pair.ownerId)?.[pair.family]?.includes(id)
				)
			)
			{
				continue;
			}

			const pending = this.#pendingRelationRestores.get(id);
			pending?.delete(key);
			if (pending?.size === 0)
			{
				this.#pendingRelationRestores.delete(id);
			}
		}
	}

	#rememberAffectedRelations(id: number): void
	{
		const services = {
			subTaskIds: subTasksService,
			relatedTaskIds: relatedTasksService,
			ganttTaskIds: ganttService,
		};
		const pairs = this.#pendingRelationRestores.get(id) ?? new Map();
		for (const task: TaskModel of this.$store.getters[`${Model.Tasks}/getAll`])
		{
			for (const family of Object.keys(services))
			{
				if (task[family]?.includes(id))
				{
					pairs.set(`${task.id}:${family}`, { ownerId: task.id, family });
				}
			}
		}

		this.#pendingRelationRestores.set(id, pairs);
		for (const { ownerId, family } of pairs.values())
		{
			services[family].invalidateList(ownerId);
		}
	}

	#removeTaskFromStoreRelations(id: number): void
	{
		const relations = [
			['subTaskIds', 'subTaskStatuses', 'containsSubTasks'],
			['relatedTaskIds', 'relatedTaskStatuses', 'containsRelatedTasks'],
			['ganttTaskIds', 'ganttTaskStatuses', 'containsGanttLinks'],
		];

		for (const task: TaskModel of this.$store.getters[`${Model.Tasks}/getAll`])
		{
			const fields: TaskModel = {};
			for (const [idsField, statusesField, containsField] of relations)
			{
				if (!task[idsField]?.includes(id))
				{
					continue;
				}

				const remainingIds = task[idsField].filter((taskId: number) => taskId !== id);
				fields[idsField] = remainingIds;
				fields[containsField] = remainingIds.length > 0;
				if (task[statusesField] && id in task[statusesField])
				{
					fields[statusesField] = { ...task[statusesField] };
					delete fields[statusesField][id];
				}
			}

			if (Object.keys(fields).length > 0)
			{
				this.updateStoreTask(task.id, fields);
			}
		}

		this.#removeTaskGanttLinks(id);
	}

	#removeTaskGanttLinks(id: number): void
	{
		for (const link of Object.values(this.$store.state[Model.GanttLinks]?.collection ?? {}))
		{
			if (String(link.taskId) === String(id) || String(link.dependentId) === String(id))
			{
				void this.$store.dispatch(`${Model.GanttLinks}/delete`, `${link.taskId}.${link.dependentId}`);
			}
		}
	}

	#getSkippedSeparateResult(task: TaskModel, taskBefore: TaskModel): UpdateResult
	{
		// The card shows NoRights instead, so the error carries no message to notify about.
		const error = [{ code: 'access_lost' }];
		const result: UpdateResult = {};

		separateFields.forEach((meta) => {
			const fields = this.#getFilteredFields(task, meta.fields);
			if (!this.hasChanges(taskBefore, fields))
			{
				return;
			}

			if (meta.endpoint)
			{
				result[meta.endpoint] = error;
			}

			if (meta.fields.has('description'))
			{
				result[Endpoint.TaskDescriptionUpdate] = error;
				result[Endpoint.TaskDescriptionForceUpdate] = error;
			}
			else if (meta.fields.has('auditorsIds'))
			{
				result['Task.Stakeholder.Auditor.add'] = error;
				result['Task.Stakeholder.Auditor.delete'] = error;
				result['Task.Audit.watch'] = error;
				result['Task.Audit.unwatch'] = error;
			}
			else if (meta.fields.has('creator'))
			{
				result['Task.Stakeholder.Creator.update'] = error;
			}
			else if (meta.fields.has('crmItemIds'))
			{
				result[Endpoint.TaskCrmItemSet] = error;
				result[Endpoint.TaskCrmItemAdd] = error;
				result[Endpoint.TaskCrmItemDelete] = error;
			}
		});

		return result;
	}

	#updateTaskFields(task: TaskModel, taskBefore: TaskModel): Promise<UpdateResult>
	{
		const fields = this.#getTaskFields(task);
		const hasPendingGroup = !Type.isUndefined(fields.groupId) && this.#pendingGroupUpdates[taskBefore.id] > 0;
		if (!this.hasChanges(taskBefore, fields) && !hasPendingGroup)
		{
			return {};
		}

		return this.requestUpdate(Endpoint.TaskUpdate, fields, taskBefore);
	}

	#updateSeparateFields(task: TaskModel, taskBefore: TaskModel, meta: SeparateFieldsMeta): Promise<UpdateResult>
	{
		const fields = this.#getFilteredFields(task, meta.fields);
		if (!this.hasChanges(taskBefore, fields))
		{
			return {};
		}

		if (meta.service)
		{
			return meta.service.update(task, taskBefore);
		}

		return this.requestUpdate(meta.endpoint, fields, taskBefore);
	}

	#updateFieldVersions: { [taskId: number]: { [field: string]: number } } = {};
	#pendingChecklistAutonumberingUpdates: { [taskId: number]: number } = {};

	#checklistAutonumberingUpdates: {
		[taskId: number]: { confirmed: boolean, tail: ?Promise<void> },
	} = {};

	#checklistAutonumberingDrains: { [taskId: number]: Resolvable } = {};
	#checklistAutonumberingReconciles: Map<TaskId, ChecklistAutonumberingReconcile> = new Map();

	#pendingGroupUpdates: { [taskId: number]: number } = {};
	#groupUpdateVersions: { [taskId: number]: number } = {};
	#groupUpdateTails: { [taskId: number]: Promise<void> } = {};
	#confirmedGroupFields: { [taskId: number]: TaskModel } = {};

	getChecklistAutonumberingVersion(id: TaskId): number
	{
		return this.#updateFieldVersions[id]?.checklistAutonumbering ?? 0;
	}

	reconcileChecklistAutonumbering(id: TaskId, enabled: boolean, isOwnUpdate: boolean = true): Promise<void>
	{
		if (!isOwnUpdate)
		{
			this.#cancelChecklistAutonumberingReconcile(id);

			return Promise.resolve();
		}

		const task = this.getStoreTask(id);
		if (!task)
		{
			return Promise.resolve();
		}

		let state = this.#checklistAutonumberingReconciles.get(id);
		if (state)
		{
			state.generation++;
			state.expected = enabled;
			state.requiresRead ||= task.checklistAutonumbering !== enabled;

			return state.promise;
		}

		if (task.checklistAutonumbering === enabled && !this.#checklistAutonumberingDrains[id])
		{
			return Promise.resolve();
		}

		state = {
			generation: 1,
			expected: enabled,
			requiresRead: task.checklistAutonumbering !== enabled,
			promise: Promise.resolve(),
			cancel: new Resolvable(),
		};
		this.#checklistAutonumberingReconciles.set(id, state);
		state.promise = Promise.resolve().then(() => this.#reconcileChecklistAutonumbering(id, state));

		return state.promise;
	}

	async #reconcileChecklistAutonumbering(id: TaskId, state: ChecklistAutonumberingReconcile): Promise<void>
	{
		const startedAt = this.getAccessRevision();
		const isActual = (): boolean => this.#checklistAutonumberingReconciles.get(id) === state
			&& this.canApplyTaskRead(id, startedAt)
			&& this.hasStoreTask(id);

		try
		{
			while (isActual())
			{
				while (this.#checklistAutonumberingDrains[id] && isActual())
				{
					// eslint-disable-next-line no-await-in-loop -- include writes still waiting in debounce
					await Promise.race([this.#checklistAutonumberingDrains[id], state.cancel]);
				}

				if (!isActual())
				{
					return;
				}

				if (!state.requiresRead && this.getStoreTask(id)?.checklistAutonumbering === state.expected)
				{
					return;
				}
				Object.assign(state, { requiresRead: true });

				const generation = state.generation;
				const version = this.getChecklistAutonumberingVersion(id);
				const isReadActual = (): boolean => isActual()
					&& state.generation === generation
					&& this.getChecklistAutonumberingVersion(id) === version;
				// eslint-disable-next-line no-await-in-loop -- a new pull or local generation needs a fresh snapshot
				await this.#readChecklistAutonumbering(id, isReadActual);
				if (state.generation === generation && this.getChecklistAutonumberingVersion(id) === version)
				{
					return;
				}
			}
		}
		catch (error)
		{
			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.TaskGet, error);
			}
		}
		finally
		{
			if (this.#checklistAutonumberingReconciles.get(id) === state)
			{
				this.#checklistAutonumberingReconciles.delete(id);
			}
		}
	}

	async #readChecklistAutonumbering(id: TaskId, isActual: () => boolean): Promise<void>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TaskGet, { task: { id } });
			if (!isActual())
			{
				return;
			}

			if (data?.rights?.read === false)
			{
				this.deleteStore(id);
			}
			else if (!Type.isUndefined(data?.checklistAutonumbering))
			{
				this.updateStoreTask(id, { checklistAutonumbering: data.checklistAutonumbering });
			}
		}
		catch (error)
		{
			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.TaskGet, error);
			}
		}
	}

	#cancelChecklistAutonumberingReconcile(id: TaskId): void
	{
		const state = this.#checklistAutonumberingReconciles.get(id);
		this.#checklistAutonumberingReconciles.delete(id);
		state?.cancel.resolve();
	}

	#preserveChecklistAutonumbering(
		data: TaskDto,
		id: TaskId,
		version: number,
		wasPending: boolean,
		isActual: boolean = true,
	): TaskDto
	{
		if (
			!Type.isUndefined(data?.checklistAutonumbering)
			&& (
				version !== this.getChecklistAutonumberingVersion(id)
				|| wasPending
				|| !isActual
				|| this.#pendingChecklistAutonumberingUpdates[id] > 0
			)
		)
		{
			return { ...data, checklistAutonumbering: this.getStoreTask(id)?.checklistAutonumbering };
		}

		return data;
	}

	async #requestChecklistAutonumberingUpdate(
		taskBefore: TaskModel,
		fields: TaskModel,
		version: number,
		update: Promise<UpdateResult>,
	): Promise<UpdateResult>
	{
		const id = taskBefore.id;
		this.#checklistAutonumberingUpdates[id] ??= {
			confirmed: taskBefore.checklistAutonumbering === true,
			tail: null,
		};
		const state = this.#checklistAutonumberingUpdates[id];
		const previous = state.tail;
		const completed = new Resolvable();
		state.tail = completed;
		const startedAt = this.getAccessRevision();

		try
		{
			if (previous)
			{
				await previous;
			}
			await update;

			if (!this.canApplyTaskRead(id, startedAt))
			{
				return {};
			}

			await apiClient.post(Endpoint.CheckListSetAutonumbering, {
				task: { id, checklistAutonumbering: fields.checklistAutonumbering },
			});
			state.confirmed = fields.checklistAutonumbering;

			return {};
		}
		catch (error)
		{
			if (this.canApplyTaskRead(id, startedAt) && version === this.getChecklistAutonumberingVersion(id))
			{
				this.updateStoreTask(id, { checklistAutonumbering: state.confirmed });
			}

			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.CheckListSetAutonumbering, error);
			}

			return { [Endpoint.CheckListSetAutonumbering]: error.errors ?? [error] };
		}
		finally
		{
			completed.resolve();
		}
	}

	#getGroupFields(task: TaskModel): TaskModel
	{
		return {
			groupId: task.groupId,
			stageId: task.stageId,
			epicId: task.epicId,
			storyPoints: task.storyPoints,
			canCreateEpic: task.canCreateEpic,
			canUpdateScrumFields: task.canUpdateScrumFields,
			placement: task.placement,
			hasActiveSprint: task.hasActiveSprint,
		};
	}

	async requestUpdate(endpoint: string, fields: TaskModel, taskBefore: TaskModel): Promise<UpdateResult>
	{
		const id = taskBefore.id;
		const task = mapModelToDto({
			id,
			...fields,
		});
		if (JSON.stringify(task) === JSON.stringify({ id }))
		{
			return {};
		}

		if (endpoint === Endpoint.TaskUpdate && !Type.isUndefined(fields.groupId) && this.#pendingGroupUpdates[id] > 0)
		{
			return this.#requestGroupUpdate(task, fields, taskBefore);
		}

		const startedAt = this.getAccessRevision();
		const checklistVersion = this.getChecklistAutonumberingVersion(id);
		const checklistWasPending = this.#pendingChecklistAutonumberingUpdates[id] > 0;
		try
		{
			let data = await apiClient.post(endpoint, { task });
			if (!this.canApplyTaskRead(id, startedAt))
			{
				return {};
			}

			if (endpoint === 'Task.Audit.unwatch' && !data)
			{
				this.deleteStore(id);
				EventEmitter.emit(EventName.TaskAccessRevoked, { id });

				return {};
			}

			if (endpoint === Endpoint.TaskUpdate && data === null)
			{
				this.#handleTaskAccessLost(id);

				return {};
			}

			const hasDeadlineLimit = 'maxDeadlineChanges' in fields || 'maxDeadlineChangeDate' in fields;
			data = this.#preserveChecklistAutonumbering(data, id, checklistVersion, checklistWasPending);
			this.extractTask(data, true, null, endpoint === Endpoint.TaskUpdate && hasDeadlineLimit);

			return {};
		}
		catch (error)
		{
			if (this.canApplyTaskRead(id, startedAt))
			{
				const rollback = { ...taskBefore };
				if (Type.isUndefined(fields.checklistAutonumbering))
				{
					delete rollback.checklistAutonumbering;
				}
				this.updateStoreTask(id, rollback);
			}

			if (!this.#silentErrorMode)
			{
				console.error(endpoint, error);
			}

			return {
				[endpoint]: error.errors,
			};
		}
	}

	async #requestGroupUpdate(task: TaskDto, fields: TaskModel, taskBefore: TaskModel): Promise<UpdateResult>
	{
		const id = task.id;
		const startedAt = this.getAccessRevision();
		const fieldVersions = { ...this.#updateFieldVersions[id] };
		const checklistWasPending = this.#pendingChecklistAutonumberingUpdates[id] > 0;
		const version = this.#groupUpdateVersions[id];
		const previous = this.#groupUpdateTails[id];
		const completed = new Resolvable();
		this.#groupUpdateTails[id] = completed;

		try
		{
			if (previous)
			{
				await previous;
			}

			if (!this.canApplyTaskRead(id, startedAt))
			{
				return {};
			}

			const data = await apiClient.post(Endpoint.TaskUpdate, { task });

			if (!this.canApplyTaskRead(id, startedAt))
			{
				return {};
			}

			if (data === null)
			{
				this.#handleTaskAccessLost(id);

				return {};
			}

			this.#confirmedGroupFields[id] = {
				groupId: fields.groupId,
				stageId: data?.stage?.id ?? fields.stageId ?? 0,
				epicId: 0,
				storyPoints: '',
				canCreateEpic: false,
				canUpdateScrumFields: false,
				placement: 'none',
				hasActiveSprint: false,
			};

			if (version === this.#groupUpdateVersions[id])
			{
				const hasDeadlineLimit = 'maxDeadlineChanges' in fields || 'maxDeadlineChangeDate' in fields;
				const currentData = this.#preserveChecklistAutonumbering(
					data,
					id,
					fieldVersions.checklistAutonumbering ?? 0,
					checklistWasPending,
				);
				this.extractTask(currentData, true, null, hasDeadlineLimit);
			}

			return {};
		}
		catch (error)
		{
			if (!this.canApplyTaskRead(id, startedAt))
			{
				return { [Endpoint.TaskUpdate]: error.errors };
			}

			const currentTask = this.getStoreTask(id);
			const groupFields = this.#confirmedGroupFields[id];
			const rollback = Object.fromEntries(Object.keys(fields)
				.filter((field) => !(field in groupFields)
					&& fieldVersions[field] === this.#updateFieldVersions[id]?.[field]
					&& JSON.stringify(currentTask?.[field]) === JSON.stringify(fields[field]))
				.map((field) => [field, taskBefore[field]]));
			if (version === this.#groupUpdateVersions[id])
			{
				Object.assign(rollback, groupFields);
			}
			this.updateStoreTask(id, rollback);

			if (!this.#silentErrorMode)
			{
				console.error(Endpoint.TaskUpdate, error);
			}

			return {
				[Endpoint.TaskUpdate]: error.errors,
			};
		}
		finally
		{
			completed.resolve();
			if (this.#groupUpdateTails[id] === completed)
			{
				delete this.#groupUpdateTails[id];
			}
		}
	}

	#getTaskFields(task: TaskModel): TaskModel
	{
		return Object.fromEntries(Object.entries(task).filter(([field]) => {
			return Object.values(separateFields).every(({ fields }) => !fields.has(field));
		}));
	}

	#getFilteredFields(fields: TaskModel, filterSet: Set): TaskModel
	{
		return Object.fromEntries(Object.entries(fields).filter(([field]) => filterSet.has(field)));
	}

	/**
	 * A template update is rerouted to Template.update, so the task endpoints are absent from its
	 * result and reading them there would count a rejected save as a completed action.
	 */
	isUpdateConfirmed(id: TaskId, result: ?UpdateResult, endpoints: string | string[]): boolean
	{
		const keys = idUtils.isTemplate(id)
			? [Endpoint.TemplateUpdate]
			: (Type.isArray(endpoints) ? endpoints : [endpoints])
		;

		return keys.every((endpoint: string) => !result?.[endpoint]?.length);
	}

	hasChanges(task: TaskModel, fields: TaskModel): boolean
	{
		if (Type.isObject(task))
		{
			return Object.entries(fields).some(([field, value]) => JSON.stringify(task[field]) !== JSON.stringify(value));
		}

		return false;
	}

	async insertStoreTask(task: TaskModel): Promise<void>
	{
		if (idUtils.isTemplate(task.id))
		{
			await templateService.insertStoreTask(task);

			return;
		}

		await this.$store.dispatch(`${Model.Tasks}/insert`, task);
	}

	updateStoreTask(id: number, fields: TaskModel): void
	{
		if (this.hasStoreTask(id))
		{
			if (!Type.isUndefined(fields.stageId))
			{
				this.#markTaskReadStagesChanged(id);
			}

			void this.$store.dispatch(`${Model.Tasks}/update`, { id, fields });
		}
	}

	hasStoreTask(id: number, withPartiallyLoaded: number = true): boolean
	{
		const isPartiallyLoaded = this.$store.getters[`${Model.Tasks}/isPartiallyLoaded`](id);

		return this.getStoreTask(id) !== null && (withPartiallyLoaded || !isPartiallyLoaded);
	}

	getStoreTask(id: number): ?TaskModel
	{
		const task = this.$store.getters[`${Model.Tasks}/getById`](id);

		return task ? { ...task } : null;
	}

	setSilentErrorMode(silentErrorMode: boolean): void
	{
		this.#silentErrorMode = silentErrorMode;
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}();

function Resolvable(): Promise
{
	const promise = new Promise((resolve) => {
		this.resolve = resolve;
	});

	promise.resolve = this.resolve;

	return promise;
}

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
import { checkListService } from 'tasks.v2.provider.service.check-list-service';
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

			const taskData = data && read.stageChanged ? { ...data, stage: undefined } : data;
			if (!Type.isNil(taskData?.stage?.id))
			{
				this.extractTask(taskData, ignoreContains, read);
			}
			else
			{
				this.extractTask(taskData, ignoreContains);
			}
			if (!read.invalidated && !Type.isNil(taskData?.stage?.id))
			{
				this.noteStagePulled(id);
			}

			if (!read.invalidated)
			{
				await this.$store.dispatch(`${Model.Tasks}/removePartiallyLoaded`, id);
			}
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
				task: mapModelToDto(task),
				view: Boolean(view),
				// SC-003 (AC-013): explicit client marker that the user set the deadline
				// themselves in the create form. The controller prefers it over the
				// server-side !empty(DEADLINE) heuristic, which cannot tell an accepted
				// default auto deadline from a manual one.
				deadlineManuallySet: Boolean(deadlineManuallySet),
			});

			await this.onAfterTaskAdded(task, data);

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
		void this.insertStoreTask({ ...initialTask, id: data.id });

		this.extractTask(data, false);

		if (initialTask.checklist?.length > 0)
		{
			await checkListService.save(
				data.id,
				this.$store.getters[`${Model.CheckList}/getByIds`](initialTask.checklist),
				true,
			);
		}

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

		initialTask = this.getStoreTask(initialTask.id);
		const subTaskIds = initialTask.subTaskIds;
		const relatedTaskIds = initialTask.relatedTaskIds;
		const ganttTaskIds = initialTask.ganttTaskIds;

		subTaskIds.forEach((id) => {
			if (/^tmp\..+/.test(id))
			{
				this.deleteStore(id);
			}
		});

		if (initialTask.containsSubTasks)
		{
			subTasksService.addStore(data.id, subTaskIds);
			void subTasksService.list(data.id, true);
		}

		if (initialTask.containsRelatedTasks)
		{
			relatedTasksService.addStore(data.id, relatedTaskIds);
			void relatedTasksService.list(data.id, true);
		}

		if (initialTask.containsGanttLinks)
		{
			ganttService.addStore(data.id, ganttTaskIds);
			void ganttService.list(data.id, true);
		}

		if (initialTask.parentId)
		{
			subTasksService.addStore(initialTask.parentId, [data.id]);
		}

		if (initialTask.replicate && Type.isObject(initialTask.replicateParams))
		{
			void replicationService.add(data.id, initialTask);
		}

		this.deleteStore(initialTask.id);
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

			const storeTask = this.getStoreTask(id);
			if (storeTask)
			{
				EventEmitter.emit(EventName.TaskAfterUpdate, { task: storeTask });
			}

			return result;
		}
		finally
		{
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

	extractTask(data: TaskDto, ignoreContains: boolean = true, sourceRead: ?TaskRead = null): void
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

		task = this.#mergeExtractedTaskWithStoreTask(task, currentTask);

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

	#mergeExtractedTaskWithStoreTask(task: TaskModel, currentTask: ?TaskModel): TaskModel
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

		fields.replicateParams = {
			...replicateParams,
			deadlineOffset: Math.round(recalculatedOffsetMs / 1000),
		};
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
		this.#taskReads.get(id)?.forEach((read) => { read.invalidated = true; });
		subTasksService.unlinkStore(id);
		relatedTasksService.unlinkStore(id);
		ganttService.unlinkStore(id);
		void this.$store.dispatch(`${Model.Tasks}/delete`, id);
	}

	#silentErrorMode: boolean = false;
	#updateFields: { [taskId: number]: TaskModel } = {};
	#updateTaskBefore: { [taskId: number]: TaskModel } = {};
	#updatePromises: { [taskId: number]: Resolvable } = {};
	#updateServerTaskDebounced: { [taskId: number]: Function } = {};

	#updateTaskDebounced(id: number, fields: TaskModel, taskBeforeUpdate: TaskModel): Promise<UpdateResult>
	{
		this.#updateFields[id] = { ...this.#updateFields[id], ...fields };
		this.#updateTaskBefore[id] ??= taskBeforeUpdate;
		this.#updatePromises[id] ??= new Resolvable();
		this.#updateServerTaskDebounced[id] ??= Runtime.debounce(this.#updateTask, 500, this);
		this.#updateServerTaskDebounced[id](id);

		return this.#updatePromises[id];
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

		const result = await this.#updateTaskFields(task, taskBefore);


		const results = await Promise.all(separateFields.map((meta) => this.#updateSeparateFields(
			task,
			taskBefore,
			meta,
		)));

		promise.resolve({ ...result, ...Object.assign({}, ...results) });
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
	#pendingGroupUpdates: { [taskId: number]: number } = {};
	#groupUpdateVersions: { [taskId: number]: number } = {};
	#groupUpdateTails: { [taskId: number]: Promise<void> } = {};
	#confirmedGroupFields: { [taskId: number]: TaskModel } = {};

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

		try
		{
			const data = await apiClient.post(endpoint, { task });

			this.extractTask(data);

			return {};
		}
		catch (error)
		{
			this.updateStoreTask(id, taskBefore);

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
		const fieldVersions = { ...this.#updateFieldVersions[id] };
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


			const data = await apiClient.post(Endpoint.TaskUpdate, { task });


			if (data === null)
			{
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
				this.extractTask(data, true, null, hasDeadlineLimit);
			}

			return {};
		}
		catch (error)
		{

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

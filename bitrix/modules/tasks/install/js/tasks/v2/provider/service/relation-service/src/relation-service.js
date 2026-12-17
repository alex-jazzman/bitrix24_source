import { Reflection, Type, type AjaxResponse } from 'main.core';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'tasks.v2.core';
import { Endpoint, Limit, Model, RelationKind, TaskStatus } from 'tasks.v2.const';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { apiClient } from 'tasks.v2.lib.api-client';
import { taskService, type TaskDto } from 'tasks.v2.provider.service.task-service';
import { type TaskModel } from 'tasks.v2.model.tasks';
import { type TaskListOptions } from 'tasks.v2.model.interface';

import { type RelationListOptions, type RelationMeta, type RelationReadContext, type SetParentResult } from './types';

const limit = Limit.RelationList;

const UserOptions = Reflection.namespace('BX.userOptions');

export class RelationService
{
	#meta: RelationMeta;
	#updatePromises: Promise[] = [];
	static #readRevision: number = 0;
	static #listReadRevisions: Map<string, number> = new Map();
	static #observedSubTaskIds: Map<TaskId, { readId: number, ids: TaskId[] }> = new Map();

	constructor(meta: RelationMeta)
	{
		this.#meta = meta;
	}

	beginListRead(taskId: TaskId, family: string = this.#meta.idsField): RelationReadContext
	{
		const readId = ++RelationService.#readRevision;
		RelationService.#listReadRevisions.set(`${taskId}:${family}`, readId);
		this.#observeSubTaskIds(taskId, readId, { family });

		return {
			ownerId: taskId,
			family,
			readId,
			startedAt: taskService.getAccessRevision(),
			applied: false,
			invalidated: false,
		};
	}

	invalidateList(taskId: TaskId): void
	{
		const readId = ++RelationService.#readRevision;
		RelationService.#listReadRevisions.set(`${taskId}:${this.#meta.idsField}`, readId);
		this.#observeSubTaskIds(taskId, readId, { family: this.#meta.idsField });
	}

	isListReadCurrent(read: RelationReadContext, tasks: TaskDto[] = [], ids: TaskId[] = []): boolean
	{
		const taskIds = [read.ownerId, ...ids];
		for (const task of tasks)
		{
			taskIds.push(
				task.id,
				...(task.subTaskIds ?? []),
				...(task.relatedTaskIds ?? []),
				...Object.keys(task.ganttLinks ?? {}).map(Number),
			);
		}

		const isCurrent = !read.invalidated
			&& RelationService.#listReadRevisions.get(`${read.ownerId}:${read.family}`) === read.readId
			&& taskService.hasStoreTask(read.ownerId, true)
			&& taskIds.every((id: TaskId) => taskService.canApplyTaskRead(id, read.startedAt))
		;
		if (!isCurrent)
		{
			Object.assign(read, { invalidated: true, applied: false });
		}

		return isCurrent;
	}

	endListRead(read: RelationReadContext): void
	{
		Object.assign(read, { applied: this.isListReadCurrent(read) });
	}

	async refresh(taskId: TaskId): Promise<boolean>
	{
		if (!idUtils.isReal(taskId) || idUtils.isTemplate(taskId))
		{
			return false;
		}

		const read = this.beginListRead(taskId);
		try
		{
			await this.list(taskId, true, { source: 'task', read });

			return this.isListReadCurrent(read) && read.applied;
		}
		catch
		{
			return false;
		}
	}

	async list(
		taskId: TaskId,
		withIds: boolean = false,
		options: RelationListOptions = {},
	): Promise<TaskDto[]>
	{
		const read = options.read ?? this.beginListRead(taskId);
		if (read.ownerId !== taskId || read.family !== this.#meta.idsField)
		{
			return [];
		}

		const hasUpdatePromises = this.#updatePromises.length > 0;

		await Promise.all(this.#updatePromises);
		if (!this.isListReadCurrent(read))
		{
			return [];
		}

		const { tasks, ids, statuses } = await this.requestTasks(taskId, withIds, options);
		const responseIds = [...(ids ?? []), ...Object.keys(statuses ?? {}).map(Number)];
		if (!this.isListReadCurrent(read, tasks, responseIds))
		{
			return [];
		}

		if (withIds)
		{
			const { ids: relationIds, statuses: relationStatuses } = this.#getRelationListData(taskId, ids, statuses, read);

			if ((options.source === 'task' || !hasUpdatePromises) && relationIds.length === 0)
			{
				void this.$store.dispatch(`${Model.Tasks}/setFieldFilled`, {
					id: taskId,
					fieldName: this.#meta.id,
					isFilled: false,
				});
			}

			if (!this.isListReadCurrent(read, tasks, responseIds))
			{
				return [];
			}

			this.#updateStoreRelationTasks(taskId, relationIds, false, relationStatuses);
			this.#observeSubTaskIds(taskId, read.readId, { family: this.#meta.idsField, ids: relationIds });
		}

		if (!this.#extractTasks(taskId, tasks, read, options.source === 'task'))
		{
			return [];
		}

		this.endListRead(read);

		return tasks;
	}

	#getRelationListData(
		taskId: TaskId,
		ids: TaskId[],
		statuses: ?{ [id: number]: string },
		read: RelationReadContext,
	): { ids: TaskId[], statuses: ?{ [id: number]: string } }
	{
		const observed = RelationService.#observedSubTaskIds.get(taskId);
		if (this.#meta.idsField !== 'subTaskIds' || !observed || observed.readId <= read.readId)
		{
			return { ids, statuses };
		}

		const owner = taskService.getStoreTask(taskId);
		const relationIds = observed.ids;
		const relationStatuses = statuses
			? Object.fromEntries(relationIds
				.map((id) => [id, statuses[id] ?? owner.subTaskStatuses?.[id]])
				.filter(([, status]) => !Type.isUndefined(status)))
			: statuses
		;

		return { ids: relationIds, statuses: relationStatuses };
	}

	async listByIds(taskId: TaskId, taskIds: number[]): Promise<TaskDto[]>
	{
		const read = this.beginListRead(taskId);
		const tasks = await this.requestTasksByIds(taskId, taskIds);
		if (!this.isListReadCurrent(read, tasks, taskIds))
		{
			return [];
		}

		const newTaskIds = tasks.map(({ id }) => id);
		this.#updateStoreRelationTasks(taskId, newTaskIds, true);

		if (!this.#extractTasks(taskId, tasks, read))
		{
			return [];
		}

		this.endListRead(read);

		return tasks;
	}

	#extractTasks(
		taskId: TaskId,
		tasks: TaskDto[],
		read: RelationReadContext,
		skipLoadedTasks: boolean = false,
	): boolean
	{
		for (const taskDto: TaskDto of tasks)
		{
			if (!this.isListReadCurrent(read, [taskDto]))
			{
				return false;
			}

			// A restoration read restores relations only: a loaded task may already hold newer confirmed fields.
			if (skipLoadedTasks && taskService.hasStoreTask(taskDto.id, false))
			{
				this.#restoreRelationRight(taskDto);

				continue;
			}

			if (!taskService.hasStoreTask(taskDto.id, false))
			{
				void this.$store.dispatch(`${Model.Tasks}/addPartiallyLoaded`, taskDto.id);
			}

			if (!this.isListReadCurrent(read, [taskDto]))
			{
				return false;
			}

			if (Array.isArray(taskDto.subTaskIds))
			{
				this.#observeSubTaskIds(taskDto.id, read.readId, { ids: taskDto.subTaskIds });
			}

			taskService.extractTask({ ...taskDto, [this.#meta.relationToField]: taskId });
		}

		return true;
	}

	#restoreRelationRight(taskDto: TaskDto): void
	{
		const uniqueRight = this.#meta.uniqueRight;
		if (!taskDto.rights || !(uniqueRight in taskDto.rights))
		{
			return;
		}

		const rights = taskService.getStoreTask(taskDto.id)?.rights ?? {};
		taskService.updateStoreTask(taskDto.id, {
			rights: { ...rights, [uniqueRight]: taskDto.rights[uniqueRight] },
		});
	}

	#observeSubTaskIds(
		taskId: TaskId,
		readId: number,
		options: { family?: string, ids?: TaskId[] } = {},
	): void
	{
		if ((options.family ?? 'subTaskIds') !== 'subTaskIds')
		{
			return;
		}

		const key = `${taskId}:subTaskIds:ids`;
		const currentReadId = RelationService.#listReadRevisions.get(key) ?? 0;
		RelationService.#listReadRevisions.set(key, Math.max(currentReadId, readId));
		if (options.ids)
		{
			const observed = RelationService.#observedSubTaskIds.get(taskId);
			if (!observed || observed.readId <= readId)
			{
				RelationService.#observedSubTaskIds.set(taskId, { readId, ids: [...options.ids] });
			}
		}
	}

	async getSubTaskIds(taskId: TaskId, taskIds: number[]): Promise<void>
	{
		const read = this.beginListRead(taskId, 'subTaskIds:prefetch');
		const childReads = new Map(taskIds.map((id: number) => [
			id,
			this.beginListRead(id, 'subTaskIds:ids'),
		]));
		const tasks = await this.requestSubTaskIds(taskId, taskIds);
		if (!this.isListReadCurrent(read, tasks, taskIds))
		{
			return;
		}

		for (const { id, subTaskIds } of tasks)
		{
			const childRead = childReads.get(id);
			if (!this.isListReadCurrent(read, tasks, taskIds))
			{
				return;
			}

			if (!childRead || !this.isListReadCurrent(childRead, [], subTaskIds))
			{
				continue;
			}

			this.#observeSubTaskIds(id, childRead.readId, { ids: subTaskIds });
			taskService.updateStoreTask(id, { subTaskIds });
			this.endListRead(childRead);
		}

		this.endListRead(read);
	}

	async setParent(taskId: number, parentId: number): Promise<SetParentResult>
	{
		return { error: await this.add(parentId, [taskId], false, RelationKind.Parent) };
	}

	async add(
		taskId: number,
		taskIds: number[],
		noOverride: boolean = false,
		relationKind: string = RelationKind.Subtask,
	): Promise<?string>
	{
		const parentIds = Object.fromEntries(taskIds.map((id: number) => {
			return [id, taskService.getStoreTask(id)?.[this.#meta.relationToField] ?? 0];
		}));

		this.addStore(taskId, taskIds);

		if (!idUtils.isReal(taskId) || taskIds.length === 0)
		{
			return null;
		}

		const error = await this.requestAdd(taskId, taskIds, noOverride, relationKind);

		if (error)
		{
			const result = error.data ?? Object.fromEntries(taskIds.map((id: number) => [id, false]));
			const failedIds = Object.entries(result)
				.filter(([, success]) => !success)
				.map(([id]) => Number(id))
			;

			this.deleteStore(taskId, failedIds);
			failedIds.forEach((id: number) => this.addStore(parentIds[id], [id]));

			console.error(`${this.#meta.controller}.add error`, error);

			const errors = error.errors ?? [];
			const accessErrors = errors.filter(({ code }) => code === 'Access denied');
			if (accessErrors.length === 1)
			{
				return this.#meta.addError;
			}

			if (accessErrors.length > 1)
			{
				return this.#meta.addErrorMany;
			}

			const overrideErrors = errors.filter(({ code }) => code === 'No override parentId');
			if (overrideErrors.length === 1)
			{
				return this.#meta.overrideError;
			}

			if (overrideErrors.length > 1)
			{
				return this.#meta.overrideErrorMany;
			}

			return errors[0]?.message;
		}

		return null;
	}

	addStore(taskId: number, taskIds: number[]): void
	{
		const meta = this.#meta;
		const task = taskService.getStoreTask(taskId);
		this.#updateStoreRelationTasks(taskId, [...(task?.[meta.idsField] || []), ...taskIds]);
		taskIds.forEach((it) => taskService.updateStoreTask(it, { [meta.relationToField]: taskId }));

		this.#addStatusesToStore(taskId, taskIds);
	}

	#addStatusesToStore(taskId: number, taskIds: number[]): void
	{
		const meta = this.#meta;
		const task = taskService.getStoreTask(taskId);

		if (meta.statusesField && task?.[meta.statusesField])
		{
			const statuses = { ...task[meta.statusesField] };
			taskIds.forEach((id) => {
				const addedTask = taskService.getStoreTask(id);
				if (addedTask?.status)
				{
					statuses[id] = addedTask.status;
				}
			});
			taskService.updateStoreTask(taskId, { [meta.statusesField]: statuses });
		}
	}

	async delete(taskId: number, taskIds: number[]): Promise<void>
	{
		this.deleteStore(taskId, taskIds);

		if (!idUtils.isReal(taskId) || taskIds.length === 0)
		{
			return;
		}

		const error = await this.requestDelete(taskId, taskIds);

		if (error)
		{
			this.addStore(taskId, taskIds);

			console.error(`${this.#meta.controller}.delete error`, error);
		}
	}

	unlinkStore(taskId: number): void
	{
		const relationIds = this.$store.getters[`${Model.Tasks}/getAll`]
			.filter((task: TaskModel) => task[this.#meta.relationToField] === taskId)
			.map(({ id }) => id)
		;

		const relationToIds = this.$store.getters[`${Model.Tasks}/getAll`]
			.filter((task: TaskModel) => task[this.#meta.idsField]?.includes(taskId))
			.map(({ id }) => id)
		;

		this.deleteStore(taskId, relationIds);
		relationToIds.forEach((id: number) => this.deleteStore(id, [taskId]));
	}

	deleteStore(taskId: number, taskIds: number[]): void
	{
		const meta = this.#meta;
		const task = taskService.getStoreTask(taskId);
		this.#updateStoreRelationTasks(taskId, task?.[meta.idsField].filter((it) => !taskIds.includes(it)));
		taskIds.forEach((it) => taskService.updateStoreTask(it, { [meta.relationToField]: 0 }));

		this.#deleteStatusesFromStore(taskId, taskIds);
	}

	#deleteStatusesFromStore(taskId: number, taskIds: number[]): void
	{
		const meta = this.#meta;
		const task = taskService.getStoreTask(taskId);

		if (meta.statusesField && task?.[meta.statusesField])
		{
			const statuses = { ...task[meta.statusesField] };
			taskIds.forEach((id) => delete statuses[id]);
			taskService.updateStoreTask(taskId, { [meta.statusesField]: statuses });
		}
	}

	areIdsLoaded(taskId: number): boolean
	{
		const meta = this.#meta;
		const task = taskService.getStoreTask(taskId);
		if (!task)
		{
			return false;
		}

		return !task[meta.containsField] || task[meta.idsField].length > 0;
	}

	hasUnloadedIds(taskId: TaskId, isTemplateEntities: boolean = false): boolean
	{
		const ids = taskService.getStoreTask(taskId)[this.#meta.idsField];

		return this.getVisibleIds(taskId, ids, isTemplateEntities).some((id) => !this.hasStoreTask(id));
	}

	hasStoreTask(id: TaskId): boolean
	{
		const rights = taskService.getStoreTask(id)?.rights ?? {};

		return this.#meta.uniqueRight in rights;
	}

	/** @protected */
	async requestTasks(
		taskId: TaskId,
		withIds: boolean = false,
		options: RelationListOptions = {},
	): Promise<{ tasks: TaskDto[], ids?: number[], statuses?: Object }>
	{
		if (options.source !== 'task' && !idUtils.isReal(taskId))
		{
			const ids = taskService.getStoreTask(taskId)[this.#meta.idsField];
			const taskIds = this.getVisibleIds(taskId, ids);
			const tasks = await this.requestTasksByIds(taskId, taskIds);

			return { tasks, ids };
		}

		const { tasks, ids, statuses } = await apiClient.post(`${this.#meta.controller}.list`, {
			taskId,
			withIds,
			withCompleted: this.showCompletedTasks,
			withSubTasks: this.showSubTasks,
			navigation: {
				size: limit,
			},
		});

		return { tasks, ids, statuses: options.source === 'task' ? statuses ?? {} : statuses };
	}

	async requestTasksByIds(taskId: TaskId, taskIds: number[]): Promise<TaskDto[]>
	{
		const { tasks } = await apiClient.post(`${this.#meta.controller}.listByIds`, {
			taskIds,
			withCompleted: this.showCompletedTasks,
			withSubTasks: this.showSubTasks,
		});

		return tasks;
	}

	/** @protected */
	async requestSubTaskIds(taskId: TaskId, taskIds: number[]): Promise<TaskDto[]>
	{
		const { tasks } = await apiClient.post(Endpoint.TaskRelationChildGetSubTaskIds, {
			taskIds,
		});

		return tasks.map((it) => ({
			id: it.id,
			subTaskIds: it?.subTaskIds ?? [],
		}));
	}

	/** @protected */
	requestAdd(
		taskId: number,
		taskIds: number[],
		noOverride: boolean = false,
		relationKind: string = RelationKind.Subtask,
	): Promise<?AjaxResponse>
	{
		const tasks = taskIds.map((id: number) => ({ id }));
		const data = { taskId, tasks, noOverride };
		if (relationKind !== RelationKind.Subtask)
		{
			data.relationKind = relationKind;
		}

		return this.requestUpdate(`${this.#meta.controller}.add`, data);
	}

	/** @protected */
	requestDelete(taskId: number, taskIds: number[]): Promise<?AjaxResponse>
	{
		const tasks = taskIds.map((id: number) => ({ id }));

		return this.requestUpdate(`${this.#meta.controller}.delete`, { taskId, tasks });
	}

	/** @protected */
	async requestUpdate(endpoint: string, data: Object): Promise<?AjaxResponse>
	{
		const promise = this.#safePromise(apiClient.post(endpoint, data));
		this.#updatePromises.push(promise);
		const error = await promise;
		this.#updatePromises = this.#updatePromises.filter((it) => it !== promise);

		return error;
	}

	async #safePromise(promise: Promise): Promise<?AjaxResponse>
	{
		try
		{
			await promise;
		}
		catch (error)
		{
			return error;
		}

		return null;
	}

	/** @protected */
	getVisibleIds(taskId: TaskId, ids: number[], isTemplateEntities = false): number[]
	{
		return this.getSortedIds(taskId, ids, this.showCompletedTasks, isTemplateEntities).slice(0, limit);
	}

	getSortedIds(taskId: TaskId, ids: number[], showCompleted = true, isTemplateEntities = false): number[]
	{
		if (isTemplateEntities)
		{
			return this.getSortedTemplateIds(ids);
		}

		if (showCompleted)
		{
			return this.getSortedTaskIds(ids);
		}

		return this.getSortedTaskIds(this.#filterCompleted(ids, taskId));
	}

	getSortedTemplateIds(ids: number[]): number[]
	{
		return ids.sort((id1: number, id2: number) => this.#getTitle(id1).localeCompare(this.#getTitle(id2)));
	}

	getSortedTaskIds(ids: number[]): number[]
	{
		const exists = (task: ?TaskModel) => (task ? 1 : 0);
		const activityTs = (task: ?TaskModel) => (
			(task?.changedTs > 0 && task?.activityTs > 0 && task.changedTs > task.activityTs)
				? task.changedTs
				: task?.activityTs ?? 0
		);

		return ids.sort((id1: number, id2: number) => {
			const task1 = taskService.getStoreTask(id1);
			const task2 = taskService.getStoreTask(id2);

			// existing first
			if (exists(task1) !== exists(task2))
			{
				return exists(task2) - exists(task1);
			}

			// by activity
			if (activityTs(task1) !== activityTs(task2))
			{
				return activityTs(task2) > activityTs(task1) ? 1 : -1;
			}

			// by id
			return id2 > id1 ? 1 : -1;
		});
	}

	#filterCompleted(ids: number[], taskId: number): number[]
	{
		const meta = this.#meta;
		const parentTask = taskService.getStoreTask(taskId);

		return ids.filter((id: number) => {
			const task = taskService.getStoreTask(id);
			if (task)
			{
				return task.status !== TaskStatus.Completed;
			}

			const statusFromMap = parentTask?.[meta.statusesField]?.[id];
			if (statusFromMap)
			{
				return statusFromMap !== TaskStatus.Completed;
			}

			return true;
		});
	}

	#getTitle(id: number): string
	{
		return taskService.getStoreTask(id)?.title ?? this.$store.getters[`${Model.Tasks}/getTitle`](id) ?? '\uFFFF';
	}

	#updateStoreRelationTasks(
		taskId: number,
		taskIds: number[],
		withPartiallyLoaded: boolean = false,
		statuses: ?Object = null,
	): void
	{
		const meta = this.#meta;
		const relationIds = [...new Set(taskIds)];

		const contains = relationIds.length > 0;

		if (taskService.hasStoreTask(taskId, withPartiallyLoaded))
		{
			const fields = { [meta.idsField]: relationIds, [meta.containsField]: contains };

			if (!Type.isNil(statuses) && meta.statusesField)
			{
				fields[meta.statusesField] = statuses;
			}

			void taskService.updateStoreTask(taskId, fields);
		}
	}

	saveTaskListOptions(taskListOptions: TaskListOptions): void
	{
		void this.$store.dispatch(`${Model.Interface}/updateTaskListOptions`, taskListOptions);

		UserOptions.save('tasks', 'fullCard', 'taskListOptions', JSON.stringify(taskListOptions));
	}

	getTaskListOptions(): TaskListOptions
	{
		return this.$store.getters[`${Model.Interface}/taskListOptions`];
	}

	get showCompletedTasks(): boolean
	{
		return this.getTaskListOptions()[this.#meta.showCompletedField];
	}

	get showSubTasks(): boolean
	{
		return this.getTaskListOptions().showSubTasks;
	}

	get showSubTemplates(): boolean
	{
		return this.getTaskListOptions().showSubTemplates;
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}

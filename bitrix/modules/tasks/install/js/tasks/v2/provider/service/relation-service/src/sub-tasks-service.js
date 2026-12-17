import { Loc, type AjaxResponse } from 'main.core';

import { Limit, Model, RelationKind, TaskField, Endpoint } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { taskService, type TaskDto } from 'tasks.v2.provider.service.task-service';
import { templateService, TemplateMappers } from 'tasks.v2.provider.service.template-service';

import { RelationService } from './relation-service';
import { type RelationListOptions, type SetParentResult } from './types';

const limit = Limit.RelationList;

export class SubTasksService extends RelationService
{
	async getParent(taskId: TaskId, parentId: number): Promise<void>
	{
		if (taskService.hasStoreTask(parentId))
		{
			return;
		}

		const parent = await this.#requestParent(parentId);
		if (!parent)
		{
			void taskService.updateStoreTask(taskId, { parentId: 0 });
			void this.$store.dispatch(`${Model.Tasks}/setFieldFilled`, {
				id: taskId,
				fieldName: TaskField.Parent,
				isFilled: false,
			});

			return;
		}

		taskService.extractTask(parent);
		void this.$store.dispatch(`${Model.Tasks}/addPartiallyLoaded`, parentId);
	}

	async setParent(taskId: TaskId, parentId: number): Promise<SetParentResult>
	{
		const currentParentId = taskService.getStoreTask(taskId).parentId;
		if (currentParentId === parentId)
		{
			return {};
		}

		if (parentId === 0 && idUtils.isReal(taskId))
		{
			if (idUtils.isTemplate(taskId) && !idUtils.isTemplate(currentParentId))
			{
				return { result: await templateService.update(taskId, { parentId }) };
			}

			await this.delete(currentParentId, [taskId]);

			return {};
		}

		if (parentId === taskId)
		{
			return { error: Loc.getMessage('TASKS_V2_RELATION_PARENT_CANNOT_BE_PARENT') };
		}

		if (taskService.getStoreTask(taskId)?.subTaskIds.includes(parentId))
		{
			return { error: Loc.getMessage('TASKS_V2_RELATION_SUB_TASK_CANNOT_BE_PARENT') };
		}

		if (!idUtils.isReal(taskId))
		{
			this.addStore(parentId, [taskId]);

			return {};
		}

		if (idUtils.isTemplate(taskId) && !idUtils.isTemplate(parentId))
		{
			return { result: await templateService.update(taskId, { parentId }) };
		}

		const error = await this.add(parentId, [taskId], false, RelationKind.Parent);

		if (error)
		{
			this.addStore(currentParentId, [taskId]);
		}

		return { error };
	}

	async add(
		taskId: number,
		taskIds: number[],
		noOverride: boolean = true,
		relationKind: string = RelationKind.Subtask,
	): Promise<?string>
	{
		let error = null;

		if (taskIds.includes(taskId))
		{
			error ??= Loc.getMessage('TASKS_V2_RELATION_SELF_CANNOT_BE_SUB_TASK');
		}

		const parentId = taskService.getStoreTask(taskId)?.parentId;
		if (taskIds.includes(parentId))
		{
			error ??= Loc.getMessage('TASKS_V2_RELATION_PARENT_CANNOT_BE_SUB_TASK');
		}

		const ids = taskIds.filter((id: number) => id !== taskId && id !== parentId);

		const parentError = await super.add(taskId, ids, noOverride, relationKind);

		error ??= parentError;

		if (taskService.getStoreTask(taskId)?.matchesSubTasksTime)
		{
			void taskService.get(taskId, {}, true);
		}

		return error;
	}

	async delete(taskId: number, taskIds: number[]): Promise<void>
	{
		await super.delete(taskId, taskIds);

		if (taskService.getStoreTask(taskId)?.matchesSubTasksTime)
		{
			void taskService.get(taskId, {}, true);
		}
	}

	addStore(id: TaskId, ids: number[]): void
	{
		ids.forEach((it) => this.deleteStore(taskService.getStoreTask(it)?.parentId, [it]));

		super.addStore(id, ids);
	}

	/** @protected */
	async requestTasks(
		taskId: TaskId,
		withIds: boolean = false,
		options: RelationListOptions = {},
	): Promise<{ tasks: TaskDto[], ids?: number[], statuses?: Object }>
	{
		if (options.source === 'task')
		{
			return super.requestTasks(taskId, withIds, options);
		}

		const task = taskService.getStoreTask(taskId);

		if (withIds && !task.subTaskIds?.length && task.templateId)
		{
			const { templates, ids } = await apiClient.post(Endpoint.TemplateRelationChildList, {
				templateId: task.templateId,
				withIds,
				withSubTemplates: this.showSubTemplates,
				navigation: {
					size: limit,
				},
			});

			const idsMap = ids.reduce((map, id) => map.set(id, `tmp.${id}`), new Map());
			const tasks = templates.map((template) => ({
				...TemplateMappers.mapDtoToTaskDto(template),
				id: idsMap.get(template.id),
				rights: {
					read: true,
					delegate: false,
					changeResponsible: false,
					detachParent: false,
				},
			}));

			return { tasks, ids: [...idsMap.values()] };
		}

		if (!idUtils.isTemplate(taskId))
		{
			return super.requestTasks(taskId, withIds, options);
		}

		if (!idUtils.isReal(taskId))
		{
			const ids = taskService.getStoreTask(taskId).subTaskIds;
			const templateIds = this.getVisibleIds(taskId, ids, true);
			const tasks = await this.requestTasksByIds(taskId, templateIds);

			return { tasks, ids };
		}

		const { templates, ids } = await apiClient.post(Endpoint.TemplateRelationChildList, {
			templateId: idUtils.unbox(taskId),
			withIds,
			withSubTemplates: this.showSubTemplates,
			navigation: {
				size: limit,
			},
		});

		const tasks = templates.map((it) => ({
			...it,
			id: idUtils.boxTemplate(it.id),
			subTaskIds: idUtils.boxTemplates(it?.subTemplateIds ?? []),
			rights: {
				...TemplateMappers.mapRights(it?.rights),
				...it?.rights,
			},
		}));

		return { tasks, ids: ids?.map((id) => idUtils.boxTemplate(id)) };
	}

	/** @protected */
	async requestTasksByIds(taskId: TaskId, taskIds: number[]): Promise<TaskDto[]>
	{
		if (!idUtils.isTemplate(taskId))
		{
			return super.requestTasksByIds(taskId, taskIds);
		}

		const { templates } = await apiClient.post(Endpoint.TemplateRelationChildListByIds, {
			templateIds: taskIds.map((id) => idUtils.unbox(id)),
			withSubTemplates: this.showSubTemplates,
		});

		return templates.map((it) => ({
			...it,
			id: idUtils.boxTemplate(it.id),
			subTaskIds: idUtils.boxTemplates(it?.subTemplateIds ?? []),
			rights: {
				...TemplateMappers.mapRights(it?.rights),
				...it?.rights,
			},
		}));
	}

	/** @protected */
	async requestSubTaskIds(taskId: TaskId, taskIds: number[]): Promise<TaskDto[]>
	{
		if (!idUtils.isTemplate(taskId))
		{
			return super.requestSubTaskIds(taskId, taskIds);
		}

		const { templates } = await apiClient.post(Endpoint.TemplateRelationChildGetSubTemplateIds, {
			templateIds: taskIds.map((id) => idUtils.unbox(id)),
		});

		return templates.map((it) => ({
			id: idUtils.boxTemplate(it.id),
			subTaskIds: idUtils.boxTemplates(it?.subTemplateIds ?? []),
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
		if (!idUtils.isTemplate(taskId))
		{
			return super.requestAdd(taskId, taskIds, noOverride, relationKind);
		}

		return this.requestUpdate(Endpoint.TemplateRelationChildAdd, {
			templateId: idUtils.unbox(taskId),
			templateIds: taskIds.map((id) => idUtils.unbox(id)),
			noOverride,
		});
	}

	/** @protected */
	requestDelete(taskId: number, taskIds: number[]): Promise<?AjaxResponse>
	{
		if (!idUtils.isTemplate(taskId))
		{
			return super.requestDelete(taskId, taskIds);
		}

		return this.requestUpdate(Endpoint.TemplateRelationChildDelete, {
			templateId: idUtils.unbox(taskId),
			templateIds: taskIds.map((id) => idUtils.unbox(id)),
		});
	}

	async #requestParent(taskId: number): Promise<?TaskDto>
	{
		if (idUtils.isTemplate(taskId))
		{
			const { templates } = await apiClient.post(Endpoint.TemplateRelationChildListByIds, {
				templateIds: [idUtils.unbox(taskId)],
			});

			const parent = templates[0];

			return {
				...parent,
				id: idUtils.boxTemplate(parent.id),
				subTaskIds: idUtils.boxTemplates(parent?.subTemplateIds ?? []),
				rights: {
					...TemplateMappers.mapRights(parent?.rights),
					...parent?.rights,
				},
			};
		}

		const { tasks } = await apiClient.post(Endpoint.TaskRelationChildListByIds, {
			taskIds: [taskId],
		});

		return tasks[0];
	}
}

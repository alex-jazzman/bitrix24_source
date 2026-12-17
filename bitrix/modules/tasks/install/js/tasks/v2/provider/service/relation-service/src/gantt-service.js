import { Model, Endpoint } from 'tasks.v2.const';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { taskService, type TaskDto } from 'tasks.v2.provider.service.task-service';
import type { GanttLinkModel } from 'tasks.v2.model.gantt-links';

import { mapGanttLinksToModels } from './mappers';
import { RelationService } from './relation-service';
import { type RelationListOptions } from './types';

export class GanttService extends RelationService
{
	async list(
		taskId: TaskId,
		withIds: boolean = false,
		options: RelationListOptions = {},
	): Promise<TaskDto[]>
	{
		const read = options.read ?? this.beginListRead(taskId);
		const tasks = await super.list(taskId, withIds, { ...options, read });
		if (!read.applied || !this.isListReadCurrent(read, tasks))
		{
			return [];
		}

		read.applied = false;
		const ids = taskService.getStoreTask(taskId)?.ganttTaskIds ?? [];
		if (withIds)
		{
			const currentIds = new Set(ids.map(String));
			const links = Object.values(this.$store.state[Model.GanttLinks].collection);
			const deletions = [];
			for (const link of links)
			{
				if (String(link.taskId) !== String(taskId) || currentIds.has(String(link.dependentId)))
				{
					continue;
				}

				if (!this.isListReadCurrent(read, tasks, ids))
				{
					return [];
				}

				deletions.push(this.$store.dispatch(`${Model.GanttLinks}/delete`, `${link.taskId}.${link.dependentId}`));
			}

			await Promise.all(deletions);
		}

		if (!this.isListReadCurrent(read, tasks, ids))
		{
			return [];
		}

		const ganttLinks = tasks.flatMap((taskDto) => mapGanttLinksToModels(taskDto.id, taskDto.ganttLinks))
			.filter((link) => options.source !== 'task' || String(link.taskId) === String(taskId))
		;
		await this.$store.dispatch(`${Model.GanttLinks}/upsertMany`, ganttLinks);

		this.endListRead(read);

		return read.applied ? tasks : [];
	}

	async checkDependence(ganttLink: GanttLinkModel): Promise<?string>
	{
		if (!idUtils.isReal(ganttLink.taskId))
		{
			return null;
		}

		const error = await this.requestUpdate(Endpoint.TaskRelationGanttDependenceCheck, { ganttLink });

		if (error)
		{
			return error.errors?.[0]?.message;
		}

		return null;
	}

	async addDependence(ganttLink: GanttLinkModel): Promise<?string>
	{
		const { taskId, dependentId } = ganttLink;

		this.addStore(taskId, [dependentId]);

		void this.$store.dispatch(`${Model.GanttLinks}/upsert`, ganttLink);

		if (!idUtils.isReal(taskId))
		{
			return null;
		}

		const error = await this.requestUpdate(Endpoint.TaskRelationGanttDependenceAdd, { ganttLink });

		if (error)
		{
			this.deleteStore(taskId, [dependentId]);

			console.error('Task.Relation.Gantt.Dependence.add error', error);

			return error.errors?.[0]?.message;
		}

		return null;
	}

	async updateDependence(ganttLink: GanttLinkModel): Promise<?string>
	{
		void this.$store.dispatch(`${Model.GanttLinks}/upsert`, ganttLink);

		if (!idUtils.isReal(ganttLink.taskId))
		{
			return null;
		}

		const error = await this.requestUpdate(Endpoint.TaskRelationGanttDependenceUpdate, { ganttLink });

		if (error)
		{
			console.error('Task.Relation.Gantt.Dependence.update error', error);

			return error.errors?.[0]?.message;
		}

		return null;
	}

	async delete(taskId: TaskId, taskIds: number[]): Promise<void>
	{
		const ganttLink = { taskId, dependentId: taskIds[0] };

		this.deleteStore(taskId, taskIds);

		if (!idUtils.isReal(taskId))
		{
			return;
		}

		const error = await this.requestUpdate(Endpoint.TaskRelationGanttDependenceDelete, { ganttLink });

		if (error)
		{
			this.addStore(taskId, taskIds);

			console.error('Task.Relation.Gantt.Dependence.delete error', error);
		}
	}
}

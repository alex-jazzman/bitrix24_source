import { Core } from 'tasks.v2.core';
import { Participants } from 'tasks.v2.component.elements.participants';
import { taskService } from 'tasks.v2.provider.service.task-service';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { creatorMeta } from './creator-meta';

// @vue/component
export const Creator = {
	name: 'TaskCreator',
	components: {
		Participants,
	},
	inject: {
		task: {},
		taskId: {},
		isTemplate: { default: false },
	},
	setup(): { task: TaskModel }
	{
		return {
			creatorMeta,
		};
	},
	computed: {
		isCreatorDeleted(): boolean
		{
			return this.task.creator?.isDeleted === true;
		},
		currentUserId(): number
		{
			return Core.getParams().currentUser.id;
		},
		hintText(): string
		{
			if (this.task.flowId > 0)
			{
				return this.loc('TASKS_V2_CREATOR_CANT_CHANGE_FLOW');
			}

			if (this.task.responsibleIds.length > 1)
			{
				return this.loc('TASKS_V2_CREATOR_CANT_CHANGE_MANY');
			}

			return this.loc('TASKS_V2_CREATOR_CANT_CHANGE');
		},
		dataset(): Object
		{
			return {
				'data-task-id': this.taskId,
				'data-task-field-id': creatorMeta.id,
				'data-task-field-value': this.task.creator?.id,
			};
		},
		isAdmin(): boolean
		{
			return Core.getParams().rights.user.admin;
		},
	},
	methods: {
		updateTask(userIds: number[]): void
		{
			const creatorId = userIds[0] || this.task.creator?.id;

			void taskService.update(this.taskId, { creator: { id: creatorId } });
		},
		async handleHintClick(): Promise<boolean>
		{
			const result = await taskService.update(this.taskId, { responsibleIds: [this.currentUserId] });

			return Object.keys(result).length === 0;
		},
	},
	template: `
		<span v-if="isCreatorDeleted">{{ loc('TASKS_V2_CREATOR_DELETED_USER') }}</span>
		<Participants
			v-if="!isCreatorDeleted || task.rights.edit"
			:taskId
			:context="creatorMeta.id"
			:userIds="!isCreatorDeleted && task.creator?.id ? [task.creator.id] : []"
			:canAdd="task.rights.edit"
			:canRemove="task.rights.edit"
			:withHint="!isAdmin && !isTemplate && (task.responsibleIds.length > 1 || task.responsibleIds[0] !== currentUserId)"
			:hintAction="handleHintClick"
			:hintText
			:ariaLabel="loc('TASKS_V2_CREATOR_TITLE')"
			:ariaHaspopup="task.rights.edit ? 'dialog' : ''"
			single
			inline
			:dataset
			:showMenu="false"
			@update="updateTask"
		/>
	`,
};

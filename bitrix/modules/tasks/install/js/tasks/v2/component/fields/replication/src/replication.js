import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type BaseEvent } from 'main.core.events';

import { TextXs } from 'ui.system.typography.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { Endpoint, EventName } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { timezone } from 'tasks.v2.lib.timezone';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { FieldList } from 'tasks.v2.component.elements.field-list';
import { FieldHoverButton } from 'tasks.v2.component.elements.field-hover-button';
import { AgendaEffStatus } from 'tasks.v2.component.replication-agenda';
import { type AppField } from 'tasks.v2.application.task-card';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { replicationMeta } from './replication-meta';
import { ReplicationContent } from './components/replication/replication-content';
import { ReplicationSheet } from './replication-sheet';
import { ReplicationHistorySheets } from './replication-history-sheet';
import './replication.css';

// @vue/component
export const Replication = {
	name: 'TaskReplication',
	components: {
		BLine,
		BIcon,
		TextXs,
		FieldList,
		FieldHoverButton,
		ReplicationContent,
		ReplicationSheet,
		ReplicationHistorySheets,
	},
	inject: {
		task: {},
		taskId: {},
		isEdit: {},
		isTemplate: {},
	},
	props: {
		isSheetShown: {
			type: Boolean,
			required: true,
		},
		isHistorySheetShown: {
			type: Boolean,
			required: true,
		},
		highlightSection: {
			type: String,
			default: '',
		},
		agendaRange: {
			/** @type {{ from: ?number, to: ?number }} */
			type: Object,
			default: null,
		},
		sheetBindProps: {
			type: Object,
			required: true,
		},
	},
	emits: ['update:isSheetShown', 'update:isHistorySheetShown'],
	setup(): { task: TaskModel }
	{
		return {
			Outline,
			replicationMeta,
		};
	},
	data(): Object
	{
		return {
			historyCount: null,
			isLoading: true,
			isHovered: false,
		};
	},
	computed: {
		// Agenda lives on the section controllers: with the section off they answer with an error,
		// so the counter falls back to the template history log it counted before the section.
		isAgendaAvailable(): boolean
		{
			return Boolean(Core.getParams().features?.isRegularTasksSectionEnabled);
		},
		historyTitle(): string
		{
			return this.loc('TASKS_V2_REPLICATION_HISTORY', {
				'#COUNT#': this.historyCount,
			});
		},
		readonly(): boolean
		{
			return !this.task.rights.edit;
		},
		replicateParams(): ?Object
		{
			return this.task.replicateParams;
		},
		replicateTemplateId(): ?number
		{
			return this.task?.replicateTemplate?.id;
		},
		linkedTemplateId(): ?number
		{
			return this.task?.replicateTemplate?.id ?? this.task?.forkedByTemplate?.id;
		},
		linkedTemplate(): ?TaskModel
		{
			return this.task.forkedByTemplate ?? this.task.replicateTemplate;
		},
		disabled(): boolean
		{
			return this.isTemplate && (this.task.isForNewUser || idUtils.isTemplate(this.task.parentId));
		},
		canOpenSheet(): boolean
		{
			return !this.task.replicateTemplateDeleted
				&& (!this.isEdit || this.isTemplate || this.linkedTemplate?.rights?.edit)
			;
		},
		fields(): AppField[]
		{
			return [{
				title: replicationMeta.title,
				component: ReplicationContent,
				props: {
					isSheetShown: this.isSheetShown,
				},
			}];
		},
	},
	created(): void
	{
		void this.getHistoryCount();
		EventEmitter.subscribe(EventName.UpdateReplicateParams, this.getHistoryCount);

		if (!this.isTemplate && this.linkedTemplateId)
		{
			EventEmitter.subscribe(EventName.UpdateReplicateParams, this.handleUpdateReplicateParams);
		}
	},
	unmounted(): void
	{
		EventEmitter.unsubscribe(EventName.UpdateReplicateParams, this.getHistoryCount);

		if (!this.isTemplate && this.linkedTemplateId)
		{
			EventEmitter.unsubscribe(EventName.UpdateReplicateParams, this.handleUpdateReplicateParams);
		}
	},
	methods: {
		async getHistoryCount(): Promise<void>
		{
			if (!this.isEdit || !this.isTemplate || (this.disabled && this.task.replicate !== true))
			{
				this.historyCount = 0;
				this.isLoading = false;

				return;
			}

			this.isLoading = true;

			try
			{
				this.historyCount = await this.fetchHistoryCount();
			}
			catch (error)
			{
				// a rejected count must not leave the field stuck in its loading state
				console.error(error);
				this.historyCount = 0;
			}
			finally
			{
				this.isLoading = false;
			}
		},
		async fetchHistoryCount(): Promise<number>
		{
			const templateId = idUtils.unbox(this.taskId);

			if (!this.isAgendaAvailable)
			{
				const { count } = await apiClient.post(Endpoint.TemplateHistoryGetCount, { templateId });

				return count ?? 0;
			}

			const { counts } = await apiClient.post(Endpoint.ReplicationAgendaTail, {
				templateId,
				statusFilter: AgendaEffStatus.All,
				from: null,
				to: null,
				limit: 1,
				tzOffset: Math.round(timezone.getTimezoneOffset(Date.now()) / 1000),
			});

			return counts?.total ?? 0;
		},
		handleUpdateReplicateParams(event: BaseEvent): void
		{
			const { templateId, replicate, replicateParams } = event.getData();

			if (templateId !== this.linkedTemplateId)
			{
				return;
			}

			void taskService.updateStoreTask(this.taskId, {
				...(!Type.isUndefined(replicate) && { replicate }),
				...(!Type.isUndefined(replicateParams) && { replicateParams }),
			});
		},
		handleClick(): void
		{
			if (!this.readonly && !this.disabled && this.canOpenSheet)
			{
				this.setSheetShown(true);
			}
		},
		setSheetShown(isShown: boolean): void
		{
			this.$emit('update:isSheetShown', isShown);
		},
		setHistorySheetShown(isShown: boolean): void
		{
			this.$emit('update:isHistorySheetShown', isShown);
		},
	},
	template: `
		<div
			class="tasks-field-replication"
			data-testid="tasks-replication"
			@mouseenter="isHovered = true"
			@mouseleave="isHovered = false"
		>
			<div
				class="tasks-field-replication-content-wrapper"
				:class="{ '--readonly': readonly || disabled || !canOpenSheet }"
				:data-task-id="task.id"
				:data-task-field-id="replicationMeta.id"
				@click="handleClick"
			>
				<FieldHoverButton
					v-if="!readonly && !disabled && isEdit && replicateParams && canOpenSheet"
					:icon="Outline.EDIT_L"
					:isVisible="isHovered"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ARIA_LABEL')"
					:ariaHaspopup="'dialog'"
					:ariaExpanded="isSheetShown"
					data-testid="tasks-replication-edit-btn"
					@click="handleClick"
				/>
				<FieldList :fields/>
			</div>
			<template v-if="isEdit && isTemplate && task.replicateParams">
				<div
					v-if="isLoading"
					class="tasks-field-replication-history"
					role="status"
					aria-live="polite"
					:aria-label="loc('TASKS_V2_REPLICATION_HISTORY_LOADING')"
				>
					<BLine :width="120"/>
				</div>
				<button
					v-else-if="historyCount > 0"
					type="button"
					class="tasks-field-replication-history"
					aria-haspopup="dialog"
					:aria-expanded="isHistorySheetShown"
					data-testid="tasks-replication-history-btn"
					@click="setHistorySheetShown(true)"
				>
					<TextXs className="tasks-field-replication-history-title">{{ historyTitle }}</TextXs>
					<BIcon :name="Outline.CHEVRON_RIGHT_M" color="var(--ui-color-base-4)" aria-hidden="true"/>
				</button>
			</template>
		</div>
		<ReplicationSheet
			v-if="isSheetShown"
			:sheetBindProps
			:highlightSection
			@close="setSheetShown(false)"
		/>
		<ReplicationHistorySheets
			v-if="isHistorySheetShown"
			:sheetBindProps
			:initialRange="agendaRange"
			@close="setHistorySheetShown(false)"
		/>
	`,
};

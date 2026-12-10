import { TextMd, TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { Model, TaskField } from 'tasks.v2.const';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import { FieldHoverButton } from 'tasks.v2.component.elements.field-hover-button';
import { replicationService } from 'tasks.v2.provider.service.replication-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { TaskCard } from 'tasks.v2.application.task-card';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { ReplicateRuleGenerator } from '../../lib';

// @vue/component
export const ReplicationContentState = {
	name: 'ReplicationContentState',
	components: {
		HoverPill,
		FieldHoverButton,
		TextMd,
		TextSm,
		BIcon,
	},
	inject: {
		task: {},
		taskId: {},
		isTemplate: {},
		isEdit: {},
	},
	props: {
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(): { task: TaskModel }
	{
		return {
			Outline,
		};
	},
	computed: {
		readonly(): boolean
		{
			return !this.task?.rights?.edit;
		},
		ruleFormatted(): string
		{
			return new ReplicateRuleGenerator(this.task.replicateParams, this.task.regularityType).generate();
		},
		isReplicate(): boolean
		{
			return this.task.replicate;
		},
		isTemplateDeleted(): boolean
		{
			return this.task.replicateTemplateDeleted === true;
		},
		isCreator(): boolean
		{
			const creatorId = this.task?.creator?.id;

			return (
				creatorId !== null
				&& creatorId !== undefined
				&& Core.getParams().currentUser.id === creatorId
			);
		},
		templateId(): ?number
		{
			return this.task.forkedByTemplate?.id ?? this.task.replicateTemplate?.id;
		},
		hasLinkedTemplate(): boolean
		{
			return !this.isTemplateDeleted && !this.isTemplate && this.templateId;
		},
		linkedTemplate(): ?TaskModel
		{
			return this.task.forkedByTemplate ?? this.task.replicateTemplate;
		},
		canEditLinkedTemplate(): boolean
		{
			return this.linkedTemplate && this.linkedTemplate?.rights?.edit;
		},
		canToggle(): boolean
		{
			return !this.isTemplateDeleted
				&& (!this.disabled || this.isReplicate)
				&& !this.readonly
				&& ((this.templateId && this.canEditLinkedTemplate) || this.isTemplate)
			;
		},
		toggleText(): string
		{
			return this.isReplicate
				? this.loc('TASKS_V2_REPLICATION_PAUSE_REPLICATE')
				: this.loc('TASKS_V2_REPLICATION_RESUME_REPLICATE');
		},
	},
	methods: {
		clearReplication(): void
		{
			void taskService.update(this.taskId, {
				replicate: false,
				replicateParams: null,
			});

			void this.$store.dispatch(`${Model.Tasks}/setFieldFilled`, {
				id: this.taskId,
				fieldName: TaskField.Replication,
				isFilled: false,
			});
		},
		toggleReplication(): void
		{
			void replicationService.setReplicationState(this.taskId, { ...this.task, replicate: !this.isReplicate });
		},
		openTemplate(): void
		{
			TaskCard.showFullCard({ taskId: idUtils.boxTemplate(this.templateId) });
		},
	},
	template: `
		<HoverPill
			class="tasks-replication-content-text-wrapper"
			:readonly="disabled || isTemplateDeleted || readonly || (isEdit && !canEditLinkedTemplate)"
			:withClear="!disabled && !isEdit"
			:withTabStop="!disabled && !isTemplateDeleted"
			:clearAriaLabel="loc('TASKS_V2_REPLICATION_CLEAR_ARIA_LABEL')"
			:style="{ background: isEdit ? 'none' : '' }"
			noOffset
			data-testid="tasks-replication-state"
			@clear="clearReplication"
		>
			<TextMd
				className="tasks-replication-content-text"
				:class="{'task-replication-content-text-pause': task.replicateParams && !isReplicate}"
			>
				{{ ruleFormatted }}
			</TextMd>
		</HoverPill>
		<div v-if="isEdit && task.replicateParams" class="task-replication-content-control">
			<div
				v-if="isTemplateDeleted"
				class="tasks-replication-content-element --static"
				data-testid="tasks-replication-template-deleted-hint"
			>
				<TextSm className="tasks-replication-content-element-text">
					{{ loc('TASKS_V2_REPLICATION_TEMPLATE_DELETED_HINT') }}
				</TextSm>
			</div>
			<button
				v-else-if="canToggle"
				type="button"
				class="tasks-replication-content-element"
				data-testid="tasks-replication-toggle-btn"
				@click.stop="toggleReplication"
			>
				<BIcon
					:name="isReplicate ? Outline.PAUSE_L : Outline.PLAY_L"
					:size="20"
					color="var(--ui-color-base-4)"
					hoverable
					aria-hidden="true"
				/>
				<TextSm className="tasks-replication-content-element-text">
					{{ toggleText }}
				</TextSm>
			</button>
			<div
				v-else-if="!isReplicate && !isTemplateDeleted"
				class="tasks-replication-content-element"
				style="pointer-events: none"
			>
				<BIcon
					:name="Outline.PAUSE_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				/>
				<TextSm className="tasks-replication-content-element-text">
					{{ loc('TASKS_V2_REPLICATION_ON_PAUSE') }}
				</TextSm>
			</div>
			<button
				v-if="!isTemplateDeleted && hasLinkedTemplate"
				type="button"
				class="tasks-replication-content-element"
				data-testid="tasks-replication-open-template-btn"
				@click.stop="openTemplate"
			>
				<BIcon
					:name="Outline.GO_TO_L"
					:size="20"
					color="var(--ui-color-base-4)"
					hoverable
					aria-hidden="true"
				/>
				<TextSm className="tasks-replication-content-element-text">
					{{ loc('TASKS_V2_REPLICATION_OPEN_TEMPLATE') }}
				</TextSm>
			</button>
		</div>
	`,
};

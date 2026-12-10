import { SidePanel } from 'main.sidepanel';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { Model } from 'tasks.v2.const';
import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import { FieldAdd } from 'tasks.v2.component.elements.field-add';
import { flowService } from 'tasks.v2.provider.service.flow-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import type { FlowModel } from 'tasks.v2.model.flows';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { flowMeta } from './flow-meta';
import { flowDialog } from './flow-dialog';
import './flow.css';

// @vue/component
export const Flow = {
	name: 'TaskFlow',
	components: {
		BIcon,
		HoverPill,
		FieldAdd,
	},
	inject: {
		analytics: {},
		cardType: {},
		embedded: { default: false },
		task: {},
		taskId: {},
		isEdit: {},
	},
	setup(): { task: TaskModel }
	{
		return {
			flowMeta,
			Outline,
		};
	},
	data(): Object
	{
		return {
			isMenuShown: false,
		};
	},
	computed: {
		flow(): FlowModel
		{
			return this.$store.getters[`${Model.Flows}/getById`](this.task.flowId);
		},
		readonly(): boolean
		{
			return !this.task.rights.edit;
		},
		withClear(): boolean
		{
			return !this.readonly && Boolean(this.flow);
		},
		ariaLabel(): string
		{
			return this.flow?.name
				? this.loc('TASKS_V2_FLOW_VALUE_ARIA_LABEL', { '#FLOW_NAME#': this.flow.name })
				: this.loc('TASKS_V2_FLOW_ARIA_LABEL')
			;
		},
	},
	methods: {
		handleClick(): void
		{
			if (this.flow && this.readonly)
			{
				this.openFlow();

				return;
			}

			this.showDialog();
		},
		openFlow(): void
		{
			const href = flowService.getUrl(this.flow.id, Core.getParams().currentUser.id);

			SidePanel.Instance.open(href);
		},
		clearField(): void
		{
			void taskService.update(this.taskId, {
				flowId: 0,
			});
		},
		showDialog(): void
		{
			this.isMenuShown = true;
			flowDialog.show({
				targetNode: this.$refs.container,
				taskId: this.taskId,
				onClose: () => {
					this.isMenuShown = false;
				},
				analyticsContext: {
					params: this.analytics,
					cardType: this.cardType,
					embedded: this.embedded,
				},
			});
		},
	},
	template: `
		<div
			:data-task-id="taskId"
			:data-task-field-id="flowMeta.id"
			:data-task-field-value="task.flowId"
			@click="handleClick"
			ref="container"
		>
			<HoverPill
				v-if="flow"
				:withClear
				:ariaLabel
				:ariaHaspopup="'dialog'"
				:ariaExpanded="isMenuShown"
				:clearAriaLabel="loc('TASKS_V2_FLOW_CLEAR_ARIA_LABEL')"
				data-testid="tasks-flow-pill"
				@clear="clearField"
			>
				<div class="tasks-field-flow">
					<BIcon :name="Outline.BOTTLENECK" aria-hidden="true"/>
					<div class="tasks-field-flow-title">{{ flow.name }}</div>
				</div>
			</HoverPill>
			<FieldAdd
				v-else
				:icon="Outline.BOTTLENECK"
				:ariaLabel="loc('TASKS_V2_FLOW_ADD_ARIA_LABEL')"
				:ariaHaspopup="'dialog'"
				:ariaExpanded="isMenuShown"
				data-testid="tasks-flow-add-btn"
			/>
		</div>
	`,
};

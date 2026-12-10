import { TextMd } from 'ui.system.typography.vue';

import { Model } from 'tasks.v2.const';
import { HoverPill } from 'tasks.v2.component.elements.hover-pill';
import { GanttMenu } from 'tasks.v2.application.gantt-popup';
import { ganttService } from 'tasks.v2.provider.service.relation-service';
import { type GanttLinkModel } from 'tasks.v2.model.gantt-links';

// @vue/component
export const Gantt = {
	components: {
		HoverPill,
		GanttMenu,
		TextMd,
	},
	inject: {
		parentTaskId: 'taskId',
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
	},
	data(): Object
	{
		return {
			isMenuShown: false,
		};
	},
	computed: {
		ganttLink(): GanttLinkModel
		{
			return this.$store.getters[`${Model.GanttLinks}/getLink`]({
				taskId: this.parentTaskId,
				dependentId: this.taskId,
			});
		},
		type: {
			get(): string
			{
				return this.ganttLink?.type;
			},
			set(type: string): void
			{
				void ganttService.updateDependence({
					taskId: this.parentTaskId,
					dependentId: this.taskId,
					type,
				});
			},
		},
		typeTitle(): string
		{
			return this.loc({
				finish_start: 'TASKS_V2_GANTT_FINISH_START',
				start_start: 'TASKS_V2_GANTT_START_START',
				start_finish: 'TASKS_V2_GANTT_START_FINISH',
				finish_finish: 'TASKS_V2_GANTT_FINISH_FINISH',
			}[this.type]);
		},
		typeAriaLabel(): string
		{
			return this.loc('TASKS_V2_TASK_LINE_GANTT_TYPE_ARIA_LABEL', {
				'#VALUE#': this.typeTitle,
			});
		},
		ganttMenuId(): string
		{
			return `tasks-v2-task-list-gantt-type-menu-${this.taskId}`;
		},
	},
	template: `
		<!-- aria-expanded stays false: the menu stamps the open state itself and writes this value back on close. -->
		<HoverPill
			textOnly
			noOffset
			ref="type"
			:data-testid="'tasks-task-list-gantt-' + taskId"
			:triggerTestId="'tasks-task-list-gantt-type-btn-' + taskId"
			:ariaLabel="typeAriaLabel"
			ariaHaspopup="menu"
			:ariaExpanded="false"
			@click="isMenuShown = true"
		>
			<TextMd>{{ typeTitle }}</TextMd>
		</HoverPill>
		<GanttMenu
			v-if="isMenuShown"
			v-model:type="type"
			:id="ganttMenuId"
			:bindElement="$refs.type.getTriggerElement()"
			@close="isMenuShown = false"
		/>
	`,
};

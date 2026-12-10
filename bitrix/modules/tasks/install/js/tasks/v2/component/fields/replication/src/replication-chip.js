import { Dom, Type } from 'main.core';
import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { Chip, ChipDesign } from 'ui.system.chip.vue';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { Option } from 'tasks.v2.const';
import { ahaMoments } from 'tasks.v2.lib.aha-moments';
import { fieldHighlighter } from 'tasks.v2.lib.field-highlighter';
import { tooltip } from 'tasks.v2.component.elements.hint';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { showLimit } from 'tasks.v2.lib.show-limit';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { ReplicationSheet } from './replication-sheet';
import { replicationMeta } from './replication-meta';

// @vue/component
export const ReplicationChip = {
	name: 'ReplicationChip',
	components: {
		Chip,
		ReplicationSheet,
	},
	directives: { hint },
	inject: {
		task: {},
		taskId: {},
		isTemplate: {},
	},
	props: {
		isSheetShown: {
			type: Boolean,
			required: true,
		},
		highlightSection: {
			type: String,
			default: '',
		},
		sheetBindProps: {
			type: Object,
			required: true,
		},
	},
	emits: ['update:isSheetShown'],
	setup(): { task: TaskModel }
	{
		return {
			replicationMeta,
			Outline,
		};
	},
	computed: {
		design(): string
		{
			if (this.disabled)
			{
				return ChipDesign.ShadowDisabled;
			}

			return this.isSelected ? ChipDesign.ShadowAccent : ChipDesign.ShadowNoAccent;
		},
		isSelected(): boolean
		{
			return this.task.filledFields[replicationMeta.id];
		},
		isLocked(): boolean
		{
			return !Core.getParams().restrictions.recurrentTask.available;
		},
		disabled(): boolean
		{
			return this.isTemplate && (this.task.isForNewUser || idUtils.isTemplate(this.task.parentId));
		},
		opensSheet(): boolean
		{
			return !this.isLocked && !this.disabled && !this.isSelected;
		},
		tooltip(): ?Function
		{
			if (!this.disabled)
			{
				return null;
			}

			return (): HintParams => tooltip({
				text: this.loc('TASKS_TASK_TEMPLATE_COMPONENT_TEMPLATE_NO_REPLICATION_TEMPLATE_NOTICE', {
					'#TPARAM_FOR_NEW_USER#': this.loc('TASKS_V2_RESPONSIBLE_FOR_NEW_USER'),
				}),
				popupOptions: {
					offsetLeft: this.$refs.chip.$el.offsetWidth / 2,
				},
				timeout: 200,
			});
		},
	},
	watch: {
		isSheetShown(): void
		{
			this.syncAria();
		},
		disabled(): void
		{
			this.syncAria();
		},
		opensSheet(): void
		{
			this.syncAria();
		},
	},
	mounted(): void
	{
		this.syncAria();
		this.showRegularTaskTypesAha();
	},
	methods: {
		syncAria(): void
		{
			const el = this.$refs.chip?.$el;
			if (!el)
			{
				return;
			}

			Dom.attr(el, 'role', 'button');
			Dom.attr(el, 'aria-haspopup', this.opensSheet ? 'dialog' : null);
			Dom.attr(el, 'aria-expanded', this.opensSheet ? String(this.isSheetShown) : null);
			Dom.attr(el, 'aria-disabled', this.disabled ? 'true' : null);
		},
		showRegularTaskTypesAha(): void
		{
			if (this.disabled || !ahaMoments.shouldShow(Option.AhaRegularTaskTypes))
			{
				return;
			}

			const chipEl = this.$refs.chip?.$el;
			if (!Type.isDomNode(chipEl) || !document.body.contains(chipEl))
			{
				return;
			}

			ahaMoments.setActive(Option.AhaRegularTaskTypes);

			void ahaMoments
				.show({
					id: 'tasks_regular_task_types',
					ahaMoment: Option.AhaRegularTaskTypes,
					title: this.loc('TASKS_V2_REPLICATION_CHIP_AHA_TITLE'),
					text: this.loc('TASKS_V2_REPLICATION_CHIP_AHA_TEXT'),
					target: chipEl,
					top: true,
				})
				.then(() => {
					ahaMoments.setShown(Option.AhaRegularTaskTypes);
					ahaMoments.setInactive(Option.AhaRegularTaskTypes);
				});
		},
		handleClick(): void
		{
			if (this.isLocked)
			{
				void showLimit({
					featureId: Core.getParams().restrictions.recurrentTask.featureId,
					bindElement: this.$el,
				});

				return;
			}

			if (this.disabled)
			{
				return;
			}

			if (this.isSelected)
			{
				this.highlightField();

				return;
			}

			this.setSheetShown(true);
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== ' ')
			{
				return;
			}

			event.preventDefault();
			this.handleClick();
		},
		highlightField(): void
		{
			void fieldHighlighter.setContainer(this.$root.$el).highlight(replicationMeta.id);
		},
		setSheetShown(isShown: boolean): void
		{
			this.$emit('update:isSheetShown', isShown);
		},
	},
	template: `
		<Chip
			v-hint="tooltip"
			:design
			:icon="Outline.REPEAT"
			:text="loc('TASKS_V2_REPLICATION_TITLE_CHIP')"
			:lock="isLocked"
			:data-task-id="taskId"
			:data-task-chip-id="replicationMeta.id"
			data-testid="tasks-replication-chip"
			ref="chip"
			@click="handleClick"
			@keydown="handleKeydown"
		/>
		<ReplicationSheet
			v-if="isSheetShown && !isSelected"
			:sheetBindProps
			:highlightSection
			@close="setSheetShown(false)"
		/>
	`,
};

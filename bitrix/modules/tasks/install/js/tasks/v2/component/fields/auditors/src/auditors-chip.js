import { Dom, Type } from 'main.core';
import { Chip, ChipDesign } from 'ui.system.chip.vue';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { CardType } from 'tasks.v2.const';
import { fieldHighlighter } from 'tasks.v2.lib.field-highlighter';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { showLimit } from 'tasks.v2.lib.show-limit';
import { analytics } from 'tasks.v2.lib.analytics';
import { restoreOpenerFocus } from 'tasks.v2.lib.entity-selector-dialog';
import { usersDialog } from 'tasks.v2.lib.user-selector-dialog';
import { taskService } from 'tasks.v2.provider.service.task-service';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { auditorsMeta } from './auditors-meta';

// @vue/component
export const AuditorsChip = {
	components: {
		Chip,
	},
	inject: {
		task: {},
		taskId: {},
		analytics: {},
		cardType: {},
	},
	setup(): { task: TaskModel }
	{
		return {
			Outline,
			auditorsMeta,
		};
	},
	data(): Object
	{
		return {
			isDialogShown: false,
			dialogAuditorsIds: [],
		};
	},
	computed: {
		design(): string
		{
			return this.isSelected ? ChipDesign.ShadowAccent : ChipDesign.ShadowNoAccent;
		},
		isSelected(): boolean
		{
			return this.task.filledFields[auditorsMeta.id];
		},
		isLocked(): boolean
		{
			return !Core.getParams().restrictions.stakeholder.available;
		},
		opensDialog(): boolean
		{
			return !this.isSelected && !this.isLocked;
		},
		ariaLabel(): string
		{
			return this.loc('TASKS_V2_AUDITORS_TITLE_CHIP');
		},
	},
	watch: {
		isDialogShown(): void
		{
			this.syncAria();
		},
	},
	mounted(): void
	{
		this.syncAria();
	},
	updated(): void
	{
		this.syncAria();
	},
	methods: {
		handleClick(): void
		{
			if (this.isSelected)
			{
				this.highlightField();

				return;
			}

			if (this.isLocked)
			{
				void showLimit({
					featureId: Core.getParams().restrictions.stakeholder.featureId,
					bindElement: this.$el,
				});

				return;
			}

			this.isDialogShown = true;
			this.dialogAuditorsIds = [...this.task.auditorsIds];
			void usersDialog.show({
				targetNode: this.$el,
				ids: this.task.auditorsIds,
				onClose: this.handleClose,
				onSelect: this.cardType === CardType.Full && !idUtils.isReal(this.taskId) && !idUtils.isTemplate(this.taskId)
					? this.handleDialogSelection : null,
				onDeselect: this.cardType === CardType.Full && !idUtils.isReal(this.taskId) && !idUtils.isTemplate(this.taskId)
					? this.handleDialogSelection : null,
			});
		},
		handleDialogSelection(): void
		{
			const auditorsIds = usersDialog.getDialog().getSelectedItems().map((item) => item.getId());
			void taskService.update(this.taskId, { auditorsIds });
		},
		handleClose(auditorsIds: number[]): void
		{
			this.isDialogShown = false;
			const hasAddedAuditor = auditorsIds.some((id) => !this.dialogAuditorsIds.includes(id));

			if (hasAddedAuditor)
			{
				this.highlightField();

				analytics.sendAddViewer(this.analytics, {
					cardType: this.cardType,
					taskId: Type.isNumber(this.taskId) ? this.taskId : 0,
					viewersCount: auditorsIds.length,
					coexecutorsCount: this.task.accomplicesIds?.length ?? 0,
				});
			}

			void taskService.update(this.taskId, { auditorsIds });

			restoreOpenerFocus(this.$el);
		},
		highlightField(): void
		{
			void fieldHighlighter.setContainer(this.$root.$el).highlight(auditorsMeta.id);
		},
		syncAria(): void
		{
			const el = this.$el;
			if (!(el instanceof Element))
			{
				return;
			}

			Dom.attr(el, 'role', 'button');
			Dom.attr(el, 'aria-haspopup', this.opensDialog ? 'dialog' : null);
			Dom.attr(el, 'aria-expanded', this.opensDialog ? String(this.isDialogShown) : null);
			Dom.attr(el, 'aria-label', this.ariaLabel);
		},
	},
	template: `
		<Chip
			v-if="isSelected || task.rights.addAuditors"
			:design
			:icon="Outline.OBSERVER"
			:lock="isLocked"
			:text="loc('TASKS_V2_AUDITORS_TITLE_CHIP')"
			:data-task-id="taskId"
			:data-task-chip-id="auditorsMeta.id"
			:data-task-chip-value="task.auditorsIds.join(',')"
			@click="handleClick"
		/>
	`,
};

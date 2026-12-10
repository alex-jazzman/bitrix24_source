import { Event, Tag, Text } from 'main.core';
import { Popup } from 'main.popup';
import 'ui.hint';
import { TextSm } from 'ui.system.typography.vue';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { FieldAdd } from 'tasks.v2.component.elements.field-add';
import { tooltip } from 'tasks.v2.component.elements.hint';
import { idUtils } from 'tasks.v2.lib.id-utils';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { ReplicationContentState } from './replication-content-state';
import './replication-content.css';

// @vue/component
export const ReplicationContent = {
	name: 'ReplicationContent',
	components: {
		ReplicationContentState,
		TextSm,
		FieldAdd,
	},
	inject: {
		task: {},
		isTemplate: {},
	},
	props: {
		isSheetShown: {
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
	data(): Object
	{
		return {
			descriptionId: `tasks-replication-disabled-${Text.getRandom(10)}`,
		};
	},
	computed: {
		disabled(): boolean
		{
			return this.isTemplate && (this.task.isForNewUser || idUtils.isTemplate(this.task.parentId));
		},
		disabledReason(): string
		{
			return this.loc('TASKS_TASK_TEMPLATE_COMPONENT_TEMPLATE_NO_REPLICATION_TEMPLATE_NOTICE', {
				'#TPARAM_FOR_NEW_USER#': this.loc('TASKS_V2_RESPONSIBLE_FOR_NEW_USER'),
			});
		},
	},
	watch: {
		disabled(disabled): void
		{
			if (!disabled)
			{
				this.destroyHint();
			}
		},
	},
	created(): void
	{
		this.hintPopup = null;
		this.hintTimeout = null;
	},
	beforeUnmount(): void
	{
		this.destroyHint();
	},
	methods: {
		scheduleHintShow(): void
		{
			clearTimeout(this.hintTimeout);
			if (!this.hintPopup)
			{
				this.hintTimeout = setTimeout(this.showHint, 200);
			}
		},
		showHint(): void
		{
			const trigger = this.$refs.disabledAdd;
			if (!this.disabled || !trigger)
			{
				return;
			}

			const { popupOptions } = tooltip({});
			const popup = new Popup({
				...popupOptions,
				role: 'tooltip',
				bindElement: trigger,
				offsetLeft: trigger.offsetWidth / 2,
				className: `ui-hint-popup ui-hint-popup-interactivity ${popupOptions.className}`,
				content: Tag.render`<span class="ui-hint-content">${Text.encode(this.disabledReason)}</span>`,
				autoHide: false,
				closeByEsc: true,
				focusTrap: false,
				cacheable: false,
				animation: 'fading',
				events: {
					onPopupClose: () => {
						if (this.hintPopup === popup)
						{
							clearTimeout(this.hintTimeout);
							this.hintPopup = null;
						}
					},
				},
			});
			this.hintPopup = popup;
			Event.bind(popup.getPopupContainer(), 'mouseenter', () => clearTimeout(this.hintTimeout));
			Event.bind(popup.getPopupContainer(), 'mouseleave', this.scheduleHintHide);
			popup.show();
		},
		scheduleHintHide(): void
		{
			const trigger = this.$refs.disabledAdd;
			if (!trigger || trigger.matches(':hover') || trigger.contains(document.activeElement))
			{
				return;
			}

			clearTimeout(this.hintTimeout);
			const popup = this.hintPopup;
			this.hintTimeout = setTimeout(() => {
				if (this.hintPopup === popup
					&& !trigger.matches(':hover')
					&& !trigger.contains(document.activeElement)
					&& !popup?.getPopupContainer()?.matches(':hover'))
				{
					popup?.close();
				}
			}, 100);
		},
		destroyHint(): void
		{
			clearTimeout(this.hintTimeout);
			this.hintPopup?.destroy();
			this.hintPopup = null;
		},
	},
	template: `
		<div class="tasks-field-replication-content">
			<ReplicationContentState
				v-if="task.replicateParams && (!disabled || task.replicate === true)"
				:disabled
			/>
			<div
				v-else-if="disabled"
				class="tasks-field-replication-disabled-add"
				role="button"
				tabindex="0"
				aria-disabled="true"
				:aria-label="loc('TASKS_V2_REPLICATION_ADD_ARIA_LABEL')"
				:aria-describedby="descriptionId"
				data-testid="tasks-replication-add-btn"
				ref="disabledAdd"
				@mouseenter="scheduleHintShow"
				@mouseleave="scheduleHintHide"
				@focus="scheduleHintShow"
				@blur="scheduleHintHide"
				@click.stop
				@keydown.enter.stop.prevent
				@keydown.space.stop.prevent
			>
				<FieldAdd :icon="Outline.REPEAT" disabled :withTabStop="false"/>
				<span :id="descriptionId" hidden>{{ disabledReason }}</span>
			</div>
			<FieldAdd
				v-else
				:icon="Outline.REPEAT"
				:ariaLabel="loc('TASKS_V2_REPLICATION_ADD_ARIA_LABEL')"
				:ariaHaspopup="'dialog'"
				:ariaExpanded="isSheetShown"
				data-testid="tasks-replication-add-btn"
			/>
		</div>
	`,
};

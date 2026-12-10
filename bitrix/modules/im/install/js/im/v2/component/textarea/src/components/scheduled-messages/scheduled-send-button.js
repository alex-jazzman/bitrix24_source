import { type JsonObject } from 'main.core';
import { type PopupTarget } from 'main.popup';
import 'ui.icon-set.outline';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { SendButton } from 'im.v2.component.elements.send-button';

import 'im.v2.css.classes';

import { ScheduledSendPromo } from './scheduled-send-promo';
import { SendMenu } from './classes/send-menu';

import './css/scheduled-send-button.css';

const MORE_ICON_SIZE = 20;

// @vue/component
export const ScheduledSendButton = {
	name: 'ScheduledSendButton',
	components: { BIcon, SendButton, ScheduledSendPromo },
	inheritAttrs: false,
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		editMode: {
			type: Boolean,
			default: false,
		},
		isDisabled: {
			type: Boolean,
			default: false,
		},
		isStopGenerationState: {
			type: Boolean,
			default: false,
		},
		canSchedule: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['click', 'stop', 'scheduleLater'],
	setup(): Object
	{
		return { MORE_ICON_SIZE, Outline };
	},
	data(): JsonObject
	{
		return {
			isSchedulePromoShown: false,
		};
	},
	computed:
	{
		canScheduleMessage(): boolean
		{
			if (this.isStopGenerationState || this.editMode)
			{
				return false;
			}

			return this.canSchedule;
		},
	},
	watch:
	{
		canScheduleMessage(): void
		{
			this.offerSchedulePromo();
		},
	},
	created(): void
	{
		this.menu = null;
		this.schedulePromoOffered = false;
	},
	mounted(): void
	{
		this.offerSchedulePromo();
	},
	beforeUnmount(): void
	{
		this.menu?.destroy();
		this.menu = null;
	},
	methods:
	{
		handleMoreClick(event: PointerEvent): void
		{
			event.stopPropagation();
			this.openMenu(event.currentTarget);
		},
		handleContextMenu(event: MouseEvent): void
		{
			if (!this.canScheduleMessage)
			{
				return;
			}

			event.preventDefault();
			this.openMenu({ left: event.pageX, top: event.pageY });
		},
		openMenu(target: PopupTarget): void
		{
			if (!this.canScheduleMessage)
			{
				return;
			}

			if (!this.menu)
			{
				this.menu = new SendMenu();
				this.menu.subscribe(SendMenu.events.scheduleLater, () => {
					this.$emit('scheduleLater');
				});
			}

			this.menu.openMenu({ dialogId: this.dialogId }, target);
		},
		offerSchedulePromo(): void
		{
			if (this.schedulePromoOffered || !this.canScheduleMessage)
			{
				return;
			}

			this.schedulePromoOffered = true;
			this.isSchedulePromoShown = true;
		},
		closeSchedulePromo(): void
		{
			this.isSchedulePromoShown = false;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div
			class="bx-im-textarea-scheduled-send-button"
			@contextmenu="handleContextMenu"
		>
			<SendButton
				v-bind="$attrs"
				ref="sendButton"
				class="bx-im-textarea-scheduled-send-button__send"
				:dialogId="dialogId"
				:editMode="editMode"
				:isDisabled="isDisabled"
				:isStopGenerationState="isStopGenerationState"
				@click="$emit('click', $event)"
				@stop="$emit('stop')"
			/>
			<button
				v-if="canScheduleMessage"
				type="button"
				tabindex="0"
				class="bx-im-textarea-scheduled-send-button__more --focus-visible"
				:aria-label="loc('IM_TEXTAREA_SCHEDULED_SEND_MORE_ARIA')"
				:title="loc('IM_TEXTAREA_SCHEDULED_SEND_MORE_ARIA')"
				data-testid="im-elements-send-more-btn"
				@click="handleMoreClick"
			><!-- the mockup names #FFFFFF 70%, which is how this colour reads on its dark surface; the
				composer is white in the light theme, so the icon takes the token that follows the theme -->
				<BIcon
					:name="Outline.MORE_L"
					:size="MORE_ICON_SIZE"
					color="var(--ui-color-base-2)"
				/></button>
			<ScheduledSendPromo
				v-if="isSchedulePromoShown"
				:bindElement="$refs.sendButton?.$el"
				@close="closeSchedulePromo"
			/>
		</div>
	`,
};

import { type JsonObject } from 'main.core';
import { type PopupOptions } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { PromoId } from 'im.v2.const';
import { PromoManager } from 'im.v2.lib.promo';
import { MessengerPopup } from 'im.v2.component.elements.popup';

import 'im.v2.css.classes';

import './css/scheduled-send-promo.css';

const PROMO_POPUP_ID = 'im-send-button-schedule-promo';
const PROMO_POPUP_WIDTH = 300;
const SEND_BUTTON_HALF_WIDTH = 18;

// @vue/component
export const ScheduledSendPromo = {
	name: 'ScheduledSendPromo',
	components: { HeadlineXs, MessengerPopup, TextXs, UiButton },
	props:
	{
		bindElement: {
			type: HTMLElement,
			required: true,
		},
	},
	emits: ['close'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	data(): JsonObject
	{
		return {
			isShown: false,
		};
	},
	computed:
	{
		PROMO_POPUP_ID: () => PROMO_POPUP_ID,
		popupConfig(): PopupOptions
		{
			return {
				bindElement: this.bindElement,
				targetContainer: document.body,
				bindOptions: { position: 'top' },
				width: PROMO_POPUP_WIDTH,
				offsetLeft: SEND_BUTTON_HALF_WIDTH,
				angle: true,
				closeIcon: true,
				className: 'bx-im-textarea-scheduled-send-promo',
			};
		},
	},
	created(): void
	{
		const promoManager = PromoManager.getInstance();
		if (!promoManager.needToShow(PromoId.scheduledMessage))
		{
			return;
		}

		this.isShown = true;
		LiveAnnouncer.announce(this.loc('IM_TEXTAREA_SCHEDULED_PROMO_TEXT'), 'polite');
		void promoManager.markAsWatched(PromoId.scheduledMessage);
	},
	methods:
	{
		handleClose(): void
		{
			this.isShown = false;
			this.$emit('close');
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<MessengerPopup
			v-if="isShown"
			:id="PROMO_POPUP_ID"
			:config="popupConfig"
			@close="handleClose"
		>
			<div
				class="bx-im-textarea-scheduled-send-promo__content --ui-context-content-light"
				data-testid="im-elements-send-schedule-promo"
			>
				<HeadlineXs className="bx-im-textarea-scheduled-send-promo__title">
					{{ loc('IM_TEXTAREA_SCHEDULED_PROMO_TITLE') }}
				</HeadlineXs>
				<TextXs className="bx-im-textarea-scheduled-send-promo__text">
					{{ loc('IM_TEXTAREA_SCHEDULED_PROMO_TEXT') }}
				</TextXs>
				<div
					class="bx-im-textarea-scheduled-send-promo__accept"
					data-testid="im-elements-send-schedule-promo-accept"
				>
					<UiButton
						:text="loc('IM_TEXTAREA_SCHEDULED_PROMO_ACCEPT')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED_WHITE"
						@click="handleClose"
					/>
				</div>
			</div>
		</MessengerPopup>
	`,
};

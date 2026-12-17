import { PopupManager, type PopupOptions } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { Button as UiButton, ButtonSize, AirButtonStyle } from 'ui.vue3.components.button';
import { TextSm } from 'ui.system.typography.vue';
import { markRaw } from 'ui.vue3';

import { MessengerPopup } from 'im.v2.component.elements.popup';
import { PromoId } from 'im.v2.const';
import { PromoManager } from 'im.v2.lib.promo';

import './css/dictation.css';

const PROMO_POPUP_ID = 'im-dictation-promo';

// the chat is still settling down when the button appears, and a hint thrown at that moment reads as
// something that jumped out by itself: the promo waits for the place around it to stop moving
const PROMO_DELAY_MS = 1500;
const PROMO_POPUP_WIDTH = 320;
// the distance from the left edge of the arrow box to the tip of the arrow inside it
const PROMO_ARROW_TIP_OFFSET = 17;

// The one button of the dictation: it starts the recording, and the line that takes the place of the
// field carries the stop and the cancel. The glyph is the microphone with the sound wave and the AI mark
// @vue/component
export const DictationButton = {
	name: 'DictationButton',
	components: { UiButton, MessengerPopup, TextSm },
	props: {
		isDisabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['press'],
	data(): Object
	{
		return {
			// the promo hangs on the button itself, and the button exists as an element only once mounted
			promoBindElement: null,
			isPromoVisible: false,
			promoTimeout: null,
		};
	},
	computed:
	{
		ButtonSize: () => ButtonSize,
		AirButtonStyle: () => AirButtonStyle,
		OutlineIcons: () => OutlineIcons,
		PROMO_POPUP_ID: () => PROMO_POPUP_ID,
		buttonLabel(): string
		{
			return this.loc('IM_TEXTAREA_DICTATION_START');
		},
		buttonCaption(): string
		{
			return this.isDisabled || this.isPromoVisible ? '' : this.buttonLabel;
		},
		promoPopupConfig(): PopupOptions
		{
			return {
				bindElement: this.promoBindElement,
				bindOptions: { position: 'top' },
				className: 'bx-im-dictation-promo-popup',
				width: PROMO_POPUP_WIDTH,
				padding: 0,
				background: 'var(--ui-color-accent-soft-element-blue)',
				designSystemContext: '--ui-context-content-dark',
				angle: true,
				closeIcon: false,
				overlay: false,
				ariaLabel: this.loc('IM_TEXTAREA_DICTATION_PROMO_TEXT'),
				// a hint nobody asked for must neither take focus nor trap it
				focusTrap: false,
			};
		},
	},
	watch:
	{
		buttonCaption(): void
		{
			// The public text setter resets the collapsed state of an air button.
			void this.$nextTick(() => this.$refs.button?.button.setCollapsed(true));
		},
		// the button comes up before the chat is ready, and the onboarding belongs to the first access
		// to the dictation rather than to the first sight of a button that leads nowhere yet
		isDisabled(isDisabled: boolean): void
		{
			if (isDisabled)
			{
				// the showing is already spent, so nothing brings the popup back: a hint standing over a
				// running recording is only noise
				this.closePromo();

				return;
			}

			this.showPromoIfDue();
		},
	},
	mounted()
	{
		this.promoBindElement = markRaw(this.$refs.button.button.getContainer());
		this.promoBindElement.setAttribute('aria-label', this.buttonLabel);
		this.showPromoIfDue();
	},
	beforeUnmount()
	{
		// the button is gone and its element with it: a wait left running would point the popup at nothing
		this.cancelPromoWait();
		this.$refs.button?.button.setText('');
		this.promoBindElement = null;
	},
	methods:
	{
		onClick()
		{
			if (this.isDisabled)
			{
				return;
			}

			this.closePromo();
			this.$emit('press');
		},
		// the wait is started once and never restarted: a second call while it runs would either double
		// the popup or push it further away every time the button is redrawn
		showPromoIfDue(): void
		{
			const canShow = Boolean(this.promoBindElement)
				&& !this.isDisabled
				&& !this.isPromoVisible
				&& this.promoTimeout === null;
			// who gets the promo is counted on the server; the client only asks whether this user is among them
			if (!canShow || !PromoManager.getInstance().needToShow(PromoId.copilotDictation))
			{
				return;
			}

			this.promoTimeout = setTimeout(() => {
				this.promoTimeout = null;
				// the wait is long enough for the button to have gone or become unavailable meanwhile,
				// and the promo is spent by the showing: it is not spent on a popup nobody will see
				if (!this.promoBindElement || this.isDisabled)
				{
					return;
				}

				this.showPromo();
			}, PROMO_DELAY_MS);
		},
		showPromo(): void
		{
			if (!PromoManager.getInstance().needToShow(PromoId.copilotDictation))
			{
				return;
			}

			this.isPromoVisible = true;
			void this.$nextTick(() => this.confirmPromoShown());
		},
		confirmPromoShown(): void
		{
			const popup = this.$refs.promoPopup?.instance;
			if (!this.isPromoVisible || this.isDisabled || !this.promoBindElement?.isConnected
				|| !popup?.isShown())
			{
				this.closePromo();

				return;
			}

			if (!PromoManager.getInstance().needToShow(PromoId.copilotDictation))
			{
				this.closePromo();

				return;
			}

			void PromoManager.getInstance().markAsWatched(PromoId.copilotDictation);

			// the promo takes no focus, so a screen reader would pass it over: it is announced once instead
			LiveAnnouncer.announce(this.loc('IM_TEXTAREA_DICTATION_PROMO_TEXT'));
			this.fitPromoToText();
			this.pointPromoArrowAtButton();
		},
		// a wrapped text keeps its box as wide as the popup, leaving a blank tail after the longest line:
		// the popup is narrowed to that line, and the given width stays the limit
		fitPromoToText(): void
		{
			const popup = PopupManager.getPopupById(PROMO_POPUP_ID);
			const textElement = this.$refs.promoText?.$el;
			if (!popup || !textElement)
			{
				return;
			}

			const range = document.createRange();
			range.selectNodeContents(textElement);
			const lineWidths = [...range.getClientRects()].map((rect) => rect.width);
			if (lineWidths.length === 0)
			{
				return;
			}

			const paddingWidth = popup.getPopupContainer().getBoundingClientRect().width
				- textElement.getBoundingClientRect().width;
			const width = Math.ceil(Math.max(...lineWidths) + paddingWidth);

			popup.setWidth(Math.min(width, PROMO_POPUP_WIDTH));
			popup.adjustPosition();
		},
		// the popup keeps its arrow near its own left edge, and a popup wider than the place left of
		// the button gets moved away from it: the arrow is put back over the button it belongs to
		pointPromoArrowAtButton(): void
		{
			const popup = PopupManager.getPopupById(PROMO_POPUP_ID);
			if (!popup)
			{
				return;
			}

			const buttonRect = this.promoBindElement.getBoundingClientRect();
			const popupRect = popup.getPopupContainer().getBoundingClientRect();

			popup.setAngle({
				offset: Math.round(
					buttonRect.left + (buttonRect.width / 2) - popupRect.left - PROMO_ARROW_TIP_OFFSET,
				),
			});
		},
		closePromo(): void
		{
			this.cancelPromoWait();
			this.isPromoVisible = false;
		},
		cancelPromoWait(): void
		{
			if (this.promoTimeout === null)
			{
				return;
			}

			clearTimeout(this.promoTimeout);
			this.promoTimeout = null;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// Explicit Tab stop: WebKit keeps a bare <button> out of the Tab order until full keyboard access is
	// turned on in the OS.
	template: `
		<div class="bx-im-dictation__container">
			<UiButton
				ref="button"
				:class="'bx-im-dictation__button bx-im-textarea__icon --focus-visible'"
				:text="buttonCaption"
				:leftIcon="OutlineIcons.MICROPHONE_SOUNDS_AI"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.PLAIN"
				:collapsed="true"
				:disabled="isDisabled"
				:dataset="{ testid: 'im-textarea-dictation-btn' }"
				@click="onClick"
			/>
			<MessengerPopup
				v-if="isPromoVisible"
				ref="promoPopup"
				:id="PROMO_POPUP_ID"
				:config="promoPopupConfig"
				@close="closePromo"
			>
				<div class="bx-im-dictation-promo" data-testid="im-textarea-dictation-promo">
					<TextSm ref="promoText" tag="div">{{ loc('IM_TEXTAREA_DICTATION_PROMO_TEXT') }}</TextSm>
				</div>
			</MessengerPopup>
		</div>
	`,
};

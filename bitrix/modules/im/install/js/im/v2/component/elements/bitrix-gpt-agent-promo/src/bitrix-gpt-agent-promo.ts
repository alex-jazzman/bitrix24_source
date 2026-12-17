import { Event } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type PopupOptions } from 'main.popup';
import { defineComponent, type PropType } from 'ui.vue3';
import { HeadlineSm, TextMd } from 'ui.system.typography.vue';

import { MessengerPopup } from 'im.v2.component.elements.popup';
import { EventType, PromoId } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { PromoManager } from 'im.v2.lib.promo';

import './css/bitrix-gpt-agent-promo.css';

const POPUP_ID = 'im-bitrix-gpt-agent-promo';
const POPUP_WIDTH = 440;
const POPUP_BORDER_RADIUS = '16px';
// The core popup places the arrow 41px from its edge and the popup 40px left of the folder.
const POPUP_OFFSET_LEFT = 30;

// @vue/component
export const BitrixGptAgentPromo = defineComponent({
	name: 'BitrixGptAgentPromo',
	components: { MessengerPopup, HeadlineSm, TextMd } as {
		MessengerPopup: typeof MessengerPopup;
		HeadlineSm: typeof HeadlineSm;
		TextMd: typeof TextMd;
	},
	props: {
		/** @type HTMLElement */
		bindElement: {
			type: Object as PropType<HTMLElement>,
			required: true,
		},
	},
	emits: ['close'],
	data(): { isClosing: boolean }
	{
		return { isClosing: false };
	},
	computed: {
		POPUP_ID: () => POPUP_ID,
		popupConfig(): PopupOptions
		{
			return {
				bindElement: this.bindElement,
				bindOptions: { position: 'bottom' },
				width: POPUP_WIDTH,
				offsetLeft: POPUP_OFFSET_LEFT,
				offsetTop: -12,
				angle: true,
				autoHide: false,
				closeByEsc: true,
				closeIcon: { top: '4px', right: '4px' },
				padding: 0,
				background: 'var(--ui-color-accent-soft-element-blue)',
				borderRadius: POPUP_BORDER_RADIUS,
				contentBorderRadius: POPUP_BORDER_RADIUS,
				designSystemContext: '--ui-context-content-dark',
				className: 'bx-im-bitrix-gpt-agent-promo__scope',
			};
		},
		title(): string
		{
			return this.loc('IM_ELEMENTS_BITRIX_GPT_AGENT_PROMO_TITLE', {
				'#COPILOT_AGENT_NAME#': this.$store.getters['copilot/getAgentName'],
			});
		},
	},
	mounted()
	{
		Event.bind(this.bindElement, 'click', this.onBindElementClick);
		EventEmitter.subscribe(EventType.messenger.onClose, this.onMessengerClose);
		Analytics.getInstance().bitrixGptAgentPromo.onPopupView();
		void PromoManager.getInstance().markAsWatched(PromoId.bitrixGptAgent);
	},
	beforeUnmount()
	{
		this.isClosing = true;
		Event.unbind(this.bindElement, 'click', this.onBindElementClick);
		EventEmitter.unsubscribe(EventType.messenger.onClose, this.onMessengerClose);
	},
	methods: {
		onMessengerClose(): void
		{
			this.$emit('close');
		},
		onBindElementClick(): void
		{
			Analytics.getInstance().bitrixGptAgentPromo.onButtonClick();
			this.$emit('close');
		},
		onClose(): void
		{
			if (this.isClosing)
			{
				return;
			}

			// MessengerPopup reports both close and destroy for a user dismissal.
			this.isClosing = true;
			Analytics.getInstance().bitrixGptAgentPromo.onPopupClose();
			this.$emit('close');
		},
		loc(phraseCode: string, replacements: Record<string, string> = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<MessengerPopup :id="POPUP_ID" :config="popupConfig" @close="onClose">
			<div class="bx-im-bitrix-gpt-agent-promo__container">
				<div class="bx-im-bitrix-gpt-agent-promo__image"></div>
				<div class="bx-im-bitrix-gpt-agent-promo__content">
					<HeadlineSm className="bx-im-bitrix-gpt-agent-promo__title">{{ title }}</HeadlineSm>
					<TextMd className="bx-im-bitrix-gpt-agent-promo__text">
						{{ loc('IM_ELEMENTS_BITRIX_GPT_AGENT_PROMO_TEXT') }}
					</TextMd>
				</div>
			</div>
		</MessengerPopup>
	`,
});

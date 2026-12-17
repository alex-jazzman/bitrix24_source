/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_system_typography_vue, im_v2_component_elements_popup, im_v2_const, im_v2_lib_analytics, im_v2_lib_promo) {
	'use strict';

	const POPUP_ID = 'im-bitrix-gpt-agent-promo';
	const POPUP_WIDTH = 440;
	const POPUP_BORDER_RADIUS = '16px';
	const POPUP_OFFSET_LEFT = 30;
	const BitrixGptAgentPromo = ui_vue3.defineComponent({
		name: 'BitrixGptAgentPromo',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextMd: ui_system_typography_vue.TextMd
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		data() {
			return {
				isClosing: false
			};
		},
		computed: {
			POPUP_ID: () => POPUP_ID,
			popupConfig() {
				return {
					bindElement: this.bindElement,
					bindOptions: {
						position: 'bottom'
					},
					width: POPUP_WIDTH,
					offsetLeft: POPUP_OFFSET_LEFT,
					offsetTop: -12,
					angle: true,
					autoHide: false,
					closeByEsc: true,
					closeIcon: {
						top: '4px',
						right: '4px'
					},
					padding: 0,
					background: 'var(--ui-color-accent-soft-element-blue)',
					borderRadius: POPUP_BORDER_RADIUS,
					contentBorderRadius: POPUP_BORDER_RADIUS,
					designSystemContext: '--ui-context-content-dark',
					className: 'bx-im-bitrix-gpt-agent-promo__scope'
				};
			},
			title() {
				return this.loc('IM_ELEMENTS_BITRIX_GPT_AGENT_PROMO_TITLE', {
					'#COPILOT_AGENT_NAME#': this.$store.getters['copilot/getAgentName']
				});
			}
		},
		mounted() {
			main_core.Event.bind(this.bindElement, 'click', this.onBindElementClick);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.messenger.onClose, this.onMessengerClose);
			im_v2_lib_analytics.Analytics.getInstance().bitrixGptAgentPromo.onPopupView();
			void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(im_v2_const.PromoId.bitrixGptAgent);
		},
		beforeUnmount() {
			this.isClosing = true;
			main_core.Event.unbind(this.bindElement, 'click', this.onBindElementClick);
			main_core_events.EventEmitter.unsubscribe(im_v2_const.EventType.messenger.onClose, this.onMessengerClose);
		},
		methods: {
			onMessengerClose() {
				this.$emit('close');
			},
			onBindElementClick() {
				im_v2_lib_analytics.Analytics.getInstance().bitrixGptAgentPromo.onButtonClick();
				this.$emit('close');
			},
			onClose() {
				if (this.isClosing) {
					return;
				}
				this.isClosing = true;
				im_v2_lib_analytics.Analytics.getInstance().bitrixGptAgentPromo.onPopupClose();
				this.$emit('close');
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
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
	`
	});

	exports.BitrixGptAgentPromo = BitrixGptAgentPromo;

})(this.BX.Messenger.v2.Component.Elements = this.BX.Messenger.v2.Component.Elements || {}, BX, BX.Event, BX.Vue3, BX.UI.System.Typography.Vue, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=bitrix-gpt-agent-promo.bundle.js.map

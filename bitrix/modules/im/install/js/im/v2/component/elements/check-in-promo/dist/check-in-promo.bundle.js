/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, spotlight, ui_a11y, ui_vue3_components_button, im_v2_component_elements_popup, im_v2_const) {
	'use strict';

	const POPUP_CLASSNAME = 'bx-im-check-in-promo__container';
	const POPUP_WIDTH = 320;

	// half of the standard 24px icon: what the anchor answers when it cannot be measured
	const DEFAULT_OFFSET_LEFT = 12;

	// `main.popup` stands the hint above the anchor at `bindTop - height - offsetTop - 21` (angleTopOffset 10
	// plus positionTopXOffset -11) and hangs its arrow 9.1px below the body, so the tip lands at
	// `bindTop - offsetTop - 11.9`: the gap closes at -11.9 and opens by a pixel for every point of offsetTop
	const OFFSET_TOP_AT_ZERO_GAP = -11.9;

	// the spacing step of the design system
	const TIP_TO_PAPERCLIP_GAP = 8;

	// MessengerPopup takes 10 more off a numeric offsetTop of a popup bound above its anchor, and the value
	// written here carries that back - the popup itself gets -4
	const MESSENGER_POPUP_TOP_CORRECTION = 10;
	const POPUP_OFFSET_TOP = Math.round(OFFSET_TOP_AT_ZERO_GAP + TIP_TO_PAPERCLIP_GAP) + MESSENGER_POPUP_TOP_CORRECTION;

	// @vue/component
	const CheckInPromo = {
		name: 'CheckInPromo',
		components: {
			MessengerPopup: im_v2_component_elements_popup.MessengerPopup,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			bindElement: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			PopupType: () => im_v2_const.PopupType,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			popupConfig() {
				return {
					bindElement: this.bindElement,
					targetContainer: document.body,
					className: POPUP_CLASSNAME,
					width: POPUP_WIDTH,
					padding: 0,
					overlay: false,
					// the hint waits for the button of its own, so neither a stray click nor the paperclip
					// underneath may dismiss it unnoticed
					autoHide: false,
					closeIcon: false,
					offsetTop: POPUP_OFFSET_TOP,
					// the popup pulls itself 40px left of the bind element to make room for wide anchors, and
					// its arrow stands 39.5px into that pull - so the tip lands on the left edge of whatever
					// it is bound to, and half the anchor brings it back to the middle. The width is asked
					// of the anchor rather than repeated from the icon: by the time this is read the
					// paperclip is in the document, and one that cannot be measured answers zero.
					offsetLeft: Math.round(this.bindElement.offsetWidth / 2) || DEFAULT_OFFSET_LEFT,
					bindOptions: {
						position: 'top'
					},
					angle: {
						position: 'bottom'
					},
					animation: 'fading',
					// the hint is a message, not a dialog: it shows up on its own, awaits no answer and
					// takes no focus, so the role of the popup is overridden from the default dialog
					role: 'status'
				};
			}
		},
		created() {
			// a plain field and not data(): the pulsar is a vanilla instance and has no business in the
			// reactive state
			this.pulsar = null;
		},
		mounted() {
			// nobody asked for the hint, so a screen reader learns about it from the announcement alone
			const title = this.loc('IM_TEXTAREA_CHECK_IN_PROMO_TITLE');
			const text = this.loc('IM_TEXTAREA_CHECK_IN_PROMO_TEXT');
			ui_a11y.LiveAnnouncer.announce(`${title}. ${text}`);
			this.showPulsar();
		},
		// the hint is also dismissed by a click on the paperclip, and that path unmounts the component
		// without ever reaching handleClose - the rings and the observer of the pulsar would outlive it
		beforeUnmount() {
			this.hidePulsar();
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			showPulsar() {
				// the pulse never ends while the hint is up, and endless motion is exactly what a person
				// asking for less of it does not want - such a person gets the hint alone
				if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true) {
					return;
				}
				this.pulsar = new BX.SpotLight({
					targetElement: this.bindElement,
					targetVertex: 'middle-center',
					color: 'var(--ui-color-accent-main-primary)'
				});
				main_core.Dom.addClass(this.pulsar.getTargetContainer(), 'bx-im-check-in-promo__pulsar');
				this.pulsar.show();
			},
			hidePulsar() {
				this.pulsar?.close();
				this.pulsar = null;
			},
			handleClose() {
				this.hidePulsar();

				// the hint is destroyed together with the node holding focus, so focus goes back to the
				// paperclip it is bound to instead of falling down to the body
				if (this.$refs.content?.contains(ui_a11y.FocusNavigator.getActiveElement())) {
					// the anchor is the container the hint is positioned by, and a container takes no focus:
					// the focusable node is the button drawn inside it by the shared icon button
					const paperclip = this.bindElement.querySelector('button') ?? this.bindElement;
					paperclip.focus({
						preventScroll: true
					});
				}
				this.$emit('close');
			}
		},
		template: `
		<MessengerPopup
			:config="popupConfig"
			:id="PopupType.checkInPromo"
			@close="handleClose"
		>
			<div ref="content" class="bx-im-check-in-promo__content" data-testid="im-check-in-promo">
				<div class="bx-im-check-in-promo__title">
					{{ loc('IM_TEXTAREA_CHECK_IN_PROMO_TITLE') }}
				</div>
				<div class="bx-im-check-in-promo__text">
					{{ loc('IM_TEXTAREA_CHECK_IN_PROMO_TEXT') }}
				</div>
				<div class="bx-im-check-in-promo__actions">
					<UiButton
						:text="loc('IM_TEXTAREA_CHECK_IN_PROMO_BUTTON')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED_WHITE"
						:dataset="{ testid: 'im-check-in-promo-confirm-btn' }"
						@click="handleClose"
					/>
				</div>
			</div>
		</MessengerPopup>
	`
	};

	exports.CheckInPromo = CheckInPromo;
})(this.BX.Messenger.v2.Component.Elements = this.BX.Messenger.v2.Component.Elements || {}, BX??{}, BX??{}, BX?.UI?.Accessibility??{}, BX?.Vue3?.Components??{}, BX?.Messenger?.v2?.Component?.Elements??{}, BX?.Messenger?.v2?.Const??{});;
//# sourceMappingURL=check-in-promo.bundle.js.map

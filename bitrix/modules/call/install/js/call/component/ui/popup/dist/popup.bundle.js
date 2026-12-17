/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
this.BX.Call.Component = this.BX.Call.Component || {};
(function (exports, main_core, ui_vue3, ui_vue3_components_popup) {
	'use strict';

	const TOUR_SELECTOR = '.popup-window-ui-tour';
	const CallPopup = ui_vue3.defineComponent({
		name: 'CallPopup',
		components: {
			UiPopup: ui_vue3_components_popup.Popup
		},
		props: {
			open: {
				type: Boolean,
				default: false
			},
			bindElement: {
				type: HTMLElement,
				default: null
			},
			bindOptions: {
				type: Object,
				default: () => ({})
			},
			offsetLeft: {
				type: Number,
				default: 0
			},
			angle: {
				type: [Boolean, Object],
				default: false
			},
			maxHeight: {
				type: Number,
				default: null
			},
			focusTrap: {
				type: [Boolean, Object],
				default: false
			},
			closeByEsc: {
				type: Boolean,
				default: true
			},
			ariaLabel: {
				type: String,
				default: null
			},
			className: {
				type: String,
				default: null
			}
		},
		emits: ['hidden', 'pointer-enter', 'pointer-leave'],
		data() {
			return {
				isDismissed: false,
				frameKey: 0
			};
		},
		computed: {
			isShown() {
				return this.open && this.bindElement !== null && !this.isDismissed;
			},
			popupOptions() {
				return {
					bindElement: this.bindElement,
					bindOptions: {
						forceBindPosition: true,
						...this.bindOptions
					},
					offsetLeft: this.offsetLeft,
					angle: this.angle,
					maxHeight: this.maxHeight,
					focusTrap: this.focusTrap,
					closeByEsc: this.closeByEsc,
					autoHideHandler: this.isPressOutside,
					ariaLabel: this.ariaLabel,
					className: this.className
				};
			},
			frameListeners() {
				const frameKey = this.frameKey;
				return {
					close: () => this.handleFrameClose(frameKey)
				};
			}
		},
		watch: {
			open() {
				this.isDismissed = false;
			},
			bindElement() {
				this.isDismissed = false;
			},
			focusTrap() {
				if (this.isShown) {
					this.frameKey += 1;
				}
			},
			frameKey: {
				handler() {
					this.listenToFrame();
				},
				flush: 'post'
			},
			isShown: {
				handler(isShown) {
					if (isShown) {
						this.listenToFrame();
						return;
					}
					this.$emit('hidden');
				},
				flush: 'post'
			}
		},
		mounted() {
			if (this.isShown) {
				this.listenToFrame();
			}
		},
		methods: {
			adjustPosition() {
				this.getUiPopup()?.adjustPosition();
			},
			getUiPopup() {
				return this.$refs.popup ?? null;
			},
			contains(node) {
				return this.getUiPopup()?.container?.contains(node) ?? false;
			},
			isPressOutside(event) {
				const target = event.target;
				if (!(target instanceof Element)) {
					return true;
				}
				const isOnBoundElement = this.bindElement?.contains(target) ?? false;
				const isOnTour = target.closest(TOUR_SELECTOR) !== null;
				return !this.contains(target) && !isOnBoundElement && !isOnTour;
			},
			listenToFrame() {
				const frame = this.getUiPopup()?.container ?? null;
				if (frame === null) {
					return;
				}
				main_core.Event.bind(frame, 'mouseenter', this.handleFramePointerEnter);
				main_core.Event.bind(frame, 'mouseleave', this.handleFramePointerLeave);
			},
			isCurrentFrame(frame) {
				return this.isShown && frame !== null && frame === this.getUiPopup()?.container;
			},
			handleFramePointerEnter(event) {
				if (this.isCurrentFrame(event.currentTarget)) {
					this.$emit('pointer-enter');
				}
			},
			handleFramePointerLeave(event) {
				if (this.isCurrentFrame(event.currentTarget)) {
					this.$emit('pointer-leave');
				}
			},
			handleFrameClose(frameKey) {
				if (frameKey === this.frameKey) {
					this.isDismissed = true;
				}
			}
		},
		template: `
		<UiPopup v-if="isShown" :key="frameKey" ref="popup" :options="popupOptions" v-on="frameListeners">
			<slot/>
		</UiPopup>
	`
	});

	exports.CallPopup = CallPopup;

})(this.BX.Call.Component.Ui = this.BX.Call.Component.Ui || {}, BX, BX.Vue3, BX.UI.Vue3.Components);
//# sourceMappingURL=popup.bundle.js.map

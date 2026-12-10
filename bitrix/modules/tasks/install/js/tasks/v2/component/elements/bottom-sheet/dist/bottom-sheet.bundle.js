/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, main_core, ui_vue3, ui_vue3_components_popup) {
	'use strict';

	const showAnimationClassName = '--show';
	const BottomSheet = ui_vue3.defineComponent({
		components: {
			Popup: ui_vue3_components_popup.Popup
		},
		props: {
			sheetBindProps: {
				/** @type SheetBindProps */
				type: Object,
				required: true
			},
			isExpanded: {
				type: Boolean,
				default: false
			},
			padding: {
				type: Number,
				default: 24
			},
			popupPadding: {
				type: Number,
				default: 24
			},
			uniqueKey: {
				type: String,
				default: () => main_core.Text.getRandom()
			},
			customClass: {
				type: String,
				default: ''
			},
			ariaLabel: {
				type: String,
				default: ''
			},
			ariaLabelledBy: {
				type: String,
				default: ''
			}
		},
		emits: ['close', 'opened'],
		computed: {
			popupOptions() {
				const baseClass = 'b24-bottom-sheet';
				const expandedClass = this.isExpanded ? '--expanded' : '';
				const customClass = this.customClass || '';
				const className = [baseClass, expandedClass, customClass].filter(name => name !== '').join(' ');
				return {
					id: `b24-bottom-sheet-${this.uniqueKey || 'default'}`,
					bindElement: this.sheetBindProps.getBindElement(),
					targetContainer: this.sheetBindProps.getTargetContainer(),
					className,
					borderRadius: '18px 18px 0 0',
					padding: this.popupPadding,
					animation: {
						showClassName: showAnimationClassName,
						closeClassName: '--close',
						closeAnimationType: 'animation'
					},
					autoHide: false,
					// main.popup gives neither Esc nor focus-trap by default: the built-in trap
					// is gated behind the ui.a11y `useFocusTrapInDialogs` setting, which is on
					// for dev environments only. Both options must be passed explicitly.
					closeByEsc: true,
					focusTrap: true,
					ariaLabel: this.ariaLabel || null,
					ariaLabelledBy: this.ariaLabelledBy || null
				};
			}
		},
		watch: {
			isExpanded(isExpanded) {
				const popup = this.$refs.popup?.getPopupInstance();
				main_core.Dom.toggleClass(popup?.getPopupContainer(), '--expanded', isExpanded);
			}
		},
		created() {
			this.unfreezeDebounced = main_core.Runtime.debounce(this.unfreeze, 500, this);
			this.openingPopup = null;
		},
		mounted() {
			this.notifyWhenOpened();
			main_core.Event.EventEmitter.subscribe('BX.UI.Viewer.Controller:onBeforeShow', this.freeze);
			main_core.Event.EventEmitter.subscribe('BX.UI.Viewer.Controller:onClose', this.unfreezeDebounced);
		},
		beforeUnmount() {
			this.openingPopup?.unsubscribe('onAfterShow', this.handlePopupOpened);
			main_core.Event.EventEmitter.unsubscribe('BX.UI.Viewer.Controller:onBeforeShow', this.freeze);
			main_core.Event.EventEmitter.unsubscribe('BX.UI.Viewer.Controller:onClose', this.unfreezeDebounced);
		},
		methods: {
			// ui.vue3.components.popup shows the popup in its own beforeMount, before this ref exists:
			// a sheet opening without animation is already open here and its onAfterShow is long gone.
			notifyWhenOpened() {
				const popup = this.$refs.popup?.getPopupInstance();
				if (!popup) {
					return;
				}
				if (popup.isShown() && !main_core.Dom.hasClass(popup.getPopupContainer(), showAnimationClassName)) {
					this.handlePopupOpened();
					return;
				}
				this.openingPopup = popup;
				popup.subscribeOnce('onAfterShow', this.handlePopupOpened);
			},
			handlePopupOpened() {
				this.openingPopup = null;
				this.$emit('opened');
			},
			freeze() {
				this.$refs.popup?.freeze();
			},
			unfreeze() {
				this.$refs.popup?.unfreeze();
			}
		},
		template: `
		<Popup ref="popup" :options="popupOptions" @close="$emit('close')">
			<div class="b24-bottom-sheet-content" :style="{ '--padding': padding + 'px' }">
				<slot/>
			</div>
		</Popup>
	`
	});

	exports.BottomSheet = BottomSheet;

})(this.BX.Tasks.V2.Component.Elements = this.BX.Tasks.V2.Component.Elements || {}, BX, BX.Vue3, BX.UI.Vue3.Components);
//# sourceMappingURL=bottom-sheet.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Vue3 = this.BX.UI.Vue3 || {};
(function (exports, main_core, main_popup, ui_vue3) {
	'use strict';

	const SIDE_PANEL_FREEZE = 'sidePanel';
	const getTopEventEmitter = () => {
		return main_core.Page.getRootWindow().BX?.Event?.EventEmitter ?? null;
	};
	class SidePanelIntegration {
		popup;
		sliders = new Set();
		constructor(popup) {
			this.popup = popup;
			this.getPopup().subscribe('onShow', this.onPopupShow.bind(this));
			this.getPopup().subscribe('onClose', this.onPopupClose.bind(this));
			this.getPopup().subscribe('onDestroy', this.onPopupClose.bind(this));
			this.handleSliderOpen = this.handleSliderOpen.bind(this);
			this.handleSliderClose = this.handleSliderClose.bind(this);
			this.handleSliderDestroy = this.handleSliderDestroy.bind(this);
		}
		bindEvents() {
			this.unbindEvents();
			const eventEmitter = getTopEventEmitter();
			if (eventEmitter) {
				eventEmitter.subscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
				eventEmitter.subscribe('SidePanel.Slider:onCloseComplete', this.handleSliderClose);
				eventEmitter.subscribe('SidePanel.Slider:onDestroy', this.handleSliderDestroy);
			}
		}
		unbindEvents() {
			const eventEmitter = getTopEventEmitter();
			if (eventEmitter) {
				eventEmitter.unsubscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
				eventEmitter.unsubscribe('SidePanel.Slider:onCloseComplete', this.handleSliderClose);
				eventEmitter.unsubscribe('SidePanel.Slider:onDestroy', this.handleSliderDestroy);
			}
		}
		onPopupShow() {
			this.bindEvents();
		}
		onPopupClose() {
			this.unbindEvents();
			this.sliders.clear();
			this.popup.unfreezeBy(SIDE_PANEL_FREEZE);
		}
		handleSliderOpen(event) {
			const [sliderEvent] = event.getData();
			const slider = sliderEvent.getSlider();
			if (!this.isPopupInSlider(slider)) {
				this.sliders.add(slider);
				this.popup.freezeBy(SIDE_PANEL_FREEZE);
			}
		}
		handleSliderClose(event) {
			const [sliderEvent] = event.getData();
			this.releaseSlider(sliderEvent.getSlider());
		}
		handleSliderDestroy(event) {
			const [sliderEvent] = event.getData();
			const slider = sliderEvent.getSlider();
			if (this.isPopupInSlider(slider)) {
				this.unbindEvents();
				this.getPopup().destroy();
			} else {
				this.releaseSlider(slider);
			}
		}
		releaseSlider(slider) {
			this.sliders.delete(slider);
			if (this.sliders.size === 0) {
				this.popup.unfreezeBy(SIDE_PANEL_FREEZE);
			}
		}
		isPopupInSlider(slider) {
			const frameWindow = slider.getFrameWindow();
			if (frameWindow) {
				try {
					return frameWindow.document.contains(this.getPopup().getPopupContainer());
				} catch {
					return false;
				}
			}
			return slider.getContainer().contains(this.getPopup().getPopupContainer());
		}
		getPopup() {
			return this.popup.getPopupInstance();
		}
	}

	const CONSUMER_FREEZE = 'consumer';
	const Popup = ui_vue3.defineComponent({
		name: 'UiPopup',
		props: {
			id: {
				type: String,
				default: () => `ui-vue3-popup-${main_core.Text.getRandom()}`
			},
			options: {
				type: Object,
				default: null
			}
		},
		emits: ['close'],
		setup() {
			return {
				instance: null,
				popupHTML: null,
				freezeOwners: new Set()
			};
		},
		computed: {
			popupContainer() {
				return `#${this.popupOptions.id}`;
			},
			container() {
				return this.getPopupInstance().getPopupContainer();
			},
			popupOptions() {
				return {
					...this.defaultOptions,
					...this.options,
					id: this.options?.id ?? this.id
				};
			},
			defaultOptions() {
				return {
					id: this.id,
					cacheable: false,
					autoHide: true,
					autoHideHandler: this.autoHideHandler,
					closeByEsc: true,
					animation: 'fading',
					bindOptions: {
						forceBindPosition: true
					},
					events: {
						onPopupClose: this.closePopup,
						onPopupDestroy: this.closePopup
					}
				};
			}
		},
		created() {
			new SidePanelIntegration(this);
		},
		beforeMount() {
			this.getPopupInstance().show();
		},
		mounted() {
			this.adjustPosition();
			this.getPopupInstance().getContentContainer().remove();
		},
		beforeUnmount() {
			this.popupHTML = this.instance?.getPopupContainer()?.innerHTML ?? null;
		},
		unmounted() {
			if (this.popupHTML && this.instance) {
				this.instance.getPopupContainer().innerHTML = this.popupHTML;
			}
			this.instance?.close();
		},
		methods: {
			contains(element) {
				return this.container.contains(element) ?? false;
			},
			adjustPosition() {
				this.getPopupInstance().adjustPosition(this.popupOptions.bindOptions);
			},
			freeze() {
				this.freezeBy(CONSUMER_FREEZE);
			},
			unfreeze() {
				this.unfreezeBy(CONSUMER_FREEZE);
			},
			freezeBy(owner) {
				this.freezeOwners.add(owner);
				this.getPopupInstance().setAutoHide(false);
				this.getPopupInstance().setClosingByEsc(false);
			},
			unfreezeBy(owner) {
				this.freezeOwners.delete(owner);
				if (this.freezeOwners.size > 0) {
					return;
				}
				this.getPopupInstance().setAutoHide(this.popupOptions.autoHide === true);
				this.getPopupInstance().setClosingByEsc(this.popupOptions.closeByEsc === true);
			},
			getPopupInstance() {
				if (!this.instance) {
					main_popup.PopupManager.getPopupById(this.popupOptions.id)?.destroy();
					this.instance = new main_popup.Popup(this.popupOptions);
				}
				return this.instance;
			},
			autoHideHandler({
				target
			}) {
				const element = target;
				const parentAutoHide = element !== this.container && !this.container.contains(element);
				const isAhaMoment = element.closest('.popup-window-ui-tour');
				return parentAutoHide && !isAhaMoment;
			},
			closePopup() {
				this.$emit('close');
			}
		},
		template: `
		<Teleport :to="popupContainer">
			<slot :adjustPosition="adjustPosition" :freeze="freeze" :unfreeze="unfreeze"></slot>
		</Teleport>
	`
	});

	exports.Popup = Popup;

})(this.BX.UI.Vue3.Components = this.BX.UI.Vue3.Components || {}, BX, BX.Main, BX.Vue3);
//# sourceMappingURL=popup.bundle.js.map

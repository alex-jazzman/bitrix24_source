/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, main_popup, spotlight, im_v2_lib_promo) {
	'use strict';

	const SPOTLIGHT_ID_PREFIX = 'bx-call-aha-moment-notify_spotlight';
	const DefaultAngleWidth = 33;
	const ViewportMargin = 16;
	class AhaMomentNotify {
		popup;
		id;
		notifyText;
		notifyTitle;
		promoId;
		popupTemplate;
		bindElement;
		notifyColor;
		position;
		spotlight;
		closed;
		closedByUser;
		centerOnBindElement;
		extraClassName;
		targetContainer;
		testId;
		claim;
		canShow;
		callbacks;
		#closeAriaLabel;
		constructor(config) {
			this.popup = null;
			this.id = config.id || Math.random().toString(16).slice(2);
			this.notifyText = config.notifyText || '';
			this.notifyTitle = config.notifyTitle || '';
			this.promoId = config.promoId || '';
			this.popupTemplate = null;
			this.bindElement = config.bindElement;
			this.notifyColor = '#22272B';
			this.position = config.position === 'top' ? 'top' : 'bottom';
			this.spotlight = null;
			this.closed = false;
			this.closedByUser = false;
			this.centerOnBindElement = config.centerOnBindElement === true;
			this.extraClassName = config.className || '';
			this.targetContainer = config.targetContainer || document.body;
			this.testId = main_core.Type.isStringFilled(config.testId) ? config.testId : 'call-aha-moment';
			this.#closeAriaLabel = config.closeAriaLabel;
			this.claim = main_core.Type.isFunction(config.claim) ? config.claim : null;
			this.canShow = main_core.Type.isFunction(config.canShow) ? config.canShow : () => true;
			this.callbacks = {
				onClose: main_core.Type.isFunction(config.onClose) ? config.onClose : () => {}
			};
		}
		#getAccentLineClass() {
			return this.position === 'top' ? 'bx-call-aha-moment-line-bottom' : 'bx-call-aha-moment-line-top';
		}
		getPopupTemplate() {
			if (this.popupTemplate) {
				return;
			}
			this.popupTemplate = main_core.Dom.create('div', {
				props: {
					className: 'bx-call-aha-moment-notify__content'
				},
				attrs: {
					'data-testid': this.testId
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: this.#getAccentLineClass()
					}
				}), main_core.Dom.create('div', {
					props: {
						className: 'bx-call-aha-moment-notify__title'
					},
					attrs: {
						'data-testid': `${this.testId}-title`
					},
					text: this.notifyTitle
				}), main_core.Dom.create('div', {
					props: {
						className: 'bx-call-aha-moment-notify__message'
					},
					attrs: {
						'data-testid': `${this.testId}-text`
					},
					text: this.notifyText
				}), main_core.Dom.create('span', {
					props: {
						className: 'popup-window-close-icon'
					},
					attrs: {
						role: 'button',
						tabindex: '0',
						...(main_core.Type.isStringFilled(this.#closeAriaLabel) ? {
							'aria-label': this.#closeAriaLabel
						} : {}),
						'data-testid': `${this.testId}-close`
					},
					events: {
						click: () => this.#closeByUser(),
						keydown: event => {
							if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								this.#closeByUser();
							}
						}
					},
					children: [main_core.Dom.create('span', {
						props: {
							className: 'ui-icon-set --cross-l --hoverable-default'
						},
						attrs: {
							style: '--ui-icon-set__icon-size: 24px;'
						}
					})]
				})]
			});
		}
		#closeByUser() {
			this.closedByUser = true;
			this.close();
		}
		#handlePopupClose() {
			const isDismissedByUser = this.closedByUser || !this.closed;
			const hadFocus = this.popupTemplate?.contains(document.activeElement) === true;
			this.closed = true;
			if (isDismissedByUser && this.promoId) {
				void im_v2_lib_promo.PromoManager.getInstance().markAsWatched(this.promoId);
			}
			this.callbacks.onClose();
			this.spotlight?.close();
			if (hadFocus && this.bindElement?.isConnected) {
				this.bindElement.focus({
					preventScroll: true
				});
			}
		}
		#getPopupInternals() {
			return this.popup;
		}
		getSpotlight() {
			if (!this.bindElement) {
				return null;
			}
			if (this.spotlight) {
				this.spotlight.close();
				this.spotlight = null;
			}
			const id = `${SPOTLIGHT_ID_PREFIX}_${this.id}`;
			const SpotLightClass = main_core.Reflection.getClass('BX.SpotLight');
			this.spotlight = new SpotLightClass({
				id,
				targetElement: this.bindElement,
				targetVertex: 'middle-center',
				lightMode: true,
				zIndex: 1500
			});
			return this.spotlight;
		}
		create() {
			this.getPopupTemplate();
			if (!this.bindElement || !this.popupTemplate || this.popup) {
				return;
			}
			this.popup = new main_popup.Popup({
				className: ['bx-call-aha-moment-notify', this.position === 'top' ? 'bx-call-aha-moment-notify--above' : '', this.extraClassName].filter(Boolean).join(' '),
				bindElement: this.bindElement,
				targetContainer: this.targetContainer,
				content: this.popupTemplate,
				bindOptions: {
					position: this.position,
					forceBindPosition: true
				},
				offsetTop: 23,
				background: this.notifyColor,
				contentBackground: this.notifyColor,
				darkMode: true,
				borderRadius: '20px',
				animation: 'fading',
				autoHide: false,
				closeByEsc: true,
				...(this.centerOnBindElement ? {
					angle: true
				} : {}),
				events: {
					onPopupClose: () => {
						this.#handlePopupClose();
						this.popup?.destroy();
					},
					onPopupDestroy: () => {
						this.popup = null;
					},
					onShow: () => {
						if (this.centerOnBindElement) {
							return;
						}
						const popupWidth = this.popup.getPopupContainer().offsetWidth;
						const elementWidth = this.#getPopupInternals().bindElement.offsetWidth;
						const angleLeftOffset = main_popup.Popup.getOption('angleLeftOffset') || 0;
						this.popup.setOffset({
							offsetLeft: (elementWidth - popupWidth) / 2 + angleLeftOffset
						});
						const anglePosition = this.position === 'top' ? 'bottom' : 'top';
						this.popup.setAngle({
							offset: 0,
							position: anglePosition
						});
						const angleWidth = this.#getPopupInternals().angle.element.offsetWidth;
						this.popup.setAngle(false);
						this.popup.setAngle({
							offset: (popupWidth - angleWidth) / 2,
							position: anglePosition
						});
						this.popup.adjustPosition();
					},
					onAfterShow: () => {
						if (this.centerOnBindElement) {
							this.alignToBindElement();
						}
					},
					onClose: () => {
						this.spotlight?.close();
					}
				}
			});
		}
		alignToBindElement() {
			if (!this.popup || !this.bindElement) {
				return;
			}
			const container = this.popup.getPopupContainer();
			const bindRect = this.bindElement.getBoundingClientRect();
			const bindCenter = bindRect.left + bindRect.width / 2;
			const popupRect = container.getBoundingClientRect();
			const viewportWidth = document.documentElement.clientWidth;
			const rightmostLeft = Math.max(ViewportMargin, viewportWidth - popupRect.width - ViewportMargin);
			const desiredLeft = Math.min(Math.max(ViewportMargin, bindCenter - popupRect.width / 2), rightmostLeft);
			this.popup.setOffset({
				offsetLeft: desiredLeft - popupRect.left
			});
			this.popup.adjustPosition();
			const adjusted = container.getBoundingClientRect();
			const angle = container.querySelector('.popup-window-angly');
			const angleWidth = angle ? angle.offsetWidth : DefaultAngleWidth;
			this.popup.setAngle({
				offset: bindCenter - adjusted.left - angleWidth / 2
			});
		}
		show() {
			if (this.claim) {
				if (!this.#canShowClaimed()) {
					this.callbacks.onClose();
					return;
				}
				const claim = this.claim;
				this.claim = null;
				Promise.resolve(claim()).then(allowed => {
					if (allowed === true && this.#canShowClaimed()) {
						this.#showNow();
						return;
					}
					this.callbacks.onClose();
				}).catch(() => this.callbacks.onClose());
				return;
			}
			this.#showNow();
		}
		#canShowClaimed() {
			return !this.closed && this.bindElement?.isConnected === true && this.canShow() === true;
		}
		#showNow() {
			this.create();
			if (!this.bindElement || !this.popupTemplate) {
				return;
			}
			if (!this.spotlight) {
				this.getSpotlight();
			}
			this.spotlight.show();
			this.spotlight.getTargetContainer().hidden = false;
			if (this.popup) {
				this.popup.show();
			}
		}
		close() {
			this.closed = true;
			if (this.popup) {
				this.popup.close();
			}
			if (this.spotlight) {
				this.spotlight.close();
			}
		}
	}

	exports.AhaMomentNotify = AhaMomentNotify;

})(this.BX.Call.ViewInternal = this.BX.Call.ViewInternal || {}, BX, BX.Main, BX, BX.Messenger.v2.Lib);
//# sourceMappingURL=aha-moment-notify.bundle.js.map

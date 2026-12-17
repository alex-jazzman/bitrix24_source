/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_popup, ui_system_typography, ui_iconSet_api_core) {
	'use strict';

	const DialogAnglePositions = Object.freeze({
		topLeft: 'topLeft',
		topCenter: 'topCenter',
		topRight: 'topRight',
		rightTop: 'rightTop',
		rightCenter: 'rightCenter',
		rightBottom: 'rightBottom',
		bottomLeft: 'bottomLeft',
		bottomCenter: 'bottomCenter',
		bottomRight: 'bottomRight',
		leftTop: 'leftTop',
		leftCenter: 'leftCenter',
		leftBottom: 'leftBottom'
	});
	const DialogBackground = Object.freeze({
		default: 'default',
		vibrant: 'vibrant'
	});
	const aliases = {
		onShow: {
			namespace: 'BX.UI.System.Dialog',
			eventName: 'onShow'
		},
		onAfterShow: {
			namespace: 'BX.UI.System.Dialog',
			eventName: 'onAfterShow'
		},
		onHide: {
			namespace: 'BX.UI.System.Dialog',
			eventName: 'onHide'
		},
		onAfterHide: {
			namespace: 'BX.UI.System.Dialog',
			eventName: 'onAfterHide'
		}
	};

	const getClosestZIndexElement = target => {
		let currentElement = target;
		while (currentElement && currentElement !== document.body) {
			const computedStyle = getComputedStyle(currentElement);
			const position = computedStyle.position;
			if (position === 'absolute' || position === 'fixed') {
				const zIndex = computedStyle.zIndex;
				if (zIndex !== 'auto') {
					const zIndexValue = parseInt(zIndex, 10);
					if (main_core.Type.isNumber(zIndexValue)) {
						return zIndexValue;
					}
				}
			}
			currentElement = currentElement.parentElement;
		}
		return 0;
	};

	class Dialog extends main_core.Event.EventEmitter {
		#title;
		#subtitle;
		#hasCloseButton;
		#content;
		#leftButtons = [];
		#rightButtons = [];
		#centerButtons = [];
		#hasVerticalPadding;
		#hasHorizontalPadding;
		#hasOverlay;
		#width;
		#disableScrolling;
		#closeByClickOutside;
		#closeByEsc;
		#closeConfirmation;
		#confirmationBox = null;
		#confirmationLoading = null;
		#dialogBackground;
		#stickPosition;
		#bindElement;
		#anglePosition;
		#popup;
		constructor(options = {}) {
			super(options);
			this.setEventNamespace('UI.System.Dialog');
			this.subscribeFromOptions(options.events ?? {});
			this.#title = options.title;
			this.#subtitle = options.subtitle;
			this.#hasCloseButton = main_core.Type.isBoolean(options.hasCloseButton) ? options.hasCloseButton : true;
			this.#content = options.content;
			this.#leftButtons = options.leftButtons ?? [];
			this.#centerButtons = options.centerButtons ?? [];
			this.#rightButtons = options.rightButtons ?? [];
			this.#hasHorizontalPadding = options.hasHorizontalPadding ?? true;
			this.#hasVerticalPadding = options.hasVerticalPadding ?? true;
			this.#hasOverlay = options.hasOverlay === true;
			this.#disableScrolling = options.disableScrolling;
			this.#closeByClickOutside = options.closeByClickOutside ?? true;
			this.#closeByEsc = options.closeByEsc ?? true;
			this.#closeConfirmation = options.closeConfirmation ?? null;
			this.#width = options.width;
			this.#dialogBackground = options.background || DialogBackground.default;
		}
		static show(options) {
			const dialog = new Dialog(options);
			dialog.show();
		}
		subscribeFromOptions(events) {
			super.subscribeFromOptions(events, aliases);
		}
		show() {
			this.#getPopup().show();
		}
		hide() {
			this.#confirmationLoading = null;
			this.#confirmationBox?.close();
			this.#popup?.close();
		}
		setCloseConfirmation(confirmation) {
			this.#closeConfirmation = confirmation;
			if (confirmation === null) {
				this.#confirmationLoading = null;
			}
			this.#popup?.setAutoHide(confirmation === null && this.#closeByClickOutside);
			this.#popup?.setClosingByEsc(confirmation === null && this.#closeByEsc);
			this.#unbindCloseConfirmationEvents();
			if (this.#popup?.isShown()) {
				this.#bindCloseConfirmationEvents();
			}
		}
		requestClose() {
			this.#requestClose();
		}
		#requestClose() {
			if (this.#closeConfirmation === null || this.#closeConfirmation.shouldConfirm?.() === false) {
				this.hide();
				return;
			}
			if (this.#confirmationBox || this.#confirmationLoading) {
				return;
			}
			const confirmation = this.#closeConfirmation;
			const loading = main_core.Runtime.loadExtension('ui.dialogs.messagebox').then(extension => {
				if (this.#confirmationLoading !== loading) {
					return;
				}
				const {
					MessageBox
				} = extension;
				this.#confirmationBox = MessageBox.confirm(confirmation.message ?? main_core.Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_MESSAGE'), confirmation.title ?? main_core.Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_TITLE'), () => {
					this.hide();
					return true;
				}, confirmation.confirmCaption ?? main_core.Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_CONFIRM'), () => true, confirmation.cancelCaption ?? main_core.Loc.getMessage('UI_SYSTEM_DIALOG_CLOSE_CONFIRMATION_CANCEL'));
				const popup = this.#confirmationBox.getPopupWindow();
				popup.setClosingByEsc(true);
				popup.subscribeOnce('onClose', () => {
					this.#confirmationBox = null;
				});
			}).finally(() => {
				if (this.#confirmationLoading === loading) {
					this.#confirmationLoading = null;
				}
			});
			this.#confirmationLoading = loading;
		}
		#bindCloseConfirmationEvents() {
			if (this.#closeConfirmation === null) {
				return;
			}
			if (this.#closeByEsc) {
				main_core.Event.bind(window, 'keyup', this.#handleCloseByEsc, true);
			}
			if (this.#closeByClickOutside) {
				main_core.Event.bind(document, 'click', this.#handleClickOutside, true);
			}
		}
		#unbindCloseConfirmationEvents() {
			main_core.Event.unbind(window, 'keyup', this.#handleCloseByEsc, true);
			main_core.Event.unbind(document, 'click', this.#handleClickOutside, true);
		}
		#handleCloseByEsc = event => {
			const dialogPopup = this.#getPopup();
			if (event.key !== 'Escape' || main_popup.PopupManager.getPopups().some(popup => popup !== dialogPopup && popup.isShown() && popup.getZindex() >= dialogPopup.getZindex())) {
				return;
			}
			event.stopPropagation();
			this.#requestClose();
		};
		#handleClickOutside = event => {
			if (event.button === 0 && this.#isClickOutside(event, this.#getPopup())) {
				this.#requestClose();
			}
		};
		#isClickOutside(event, popup) {
			const target = event.target;
			return main_core.Type.isElementNode(target) && !target.closest('.ui-system-dialog') && getClosestZIndexElement(target) <= popup.getZindex();
		}
		setTitle(title) {
			this.#title = title;
			if (this.#popup) {
				this.#updatePopupContent();
			}
		}
		setSubtitle(subtitle) {
			this.#subtitle = subtitle;
			if (this.#popup) {
				this.#updatePopupContent();
			}
		}
		setContent(content) {
			this.#content = content;
			if (this.#popup) {
				this.#updatePopupContent();
			}
		}
		setLeftButtons(buttons) {
			this.#leftButtons = buttons;
			if (this.#popup) {
				this.#updatePopupContent();
			}
		}
		setCenterButtons(buttons) {
			this.#centerButtons = buttons;
			if (this.#popup) {
				this.#updatePopupContent();
			}
		}
		setRightButtons(buttons) {
			this.#rightButtons = buttons;
			if (this.#popup) {
				this.#updatePopupContent();
			}
		}
		#createPopup() {
			const popup = new main_popup.Popup({
				noAllPaddings: true,
				className: this.#getPopupClassName(),
				closeIcon: false,
				content: this.#renderPopupContent(),
				events: {
					onShow: () => {
						this.#bindCloseConfirmationEvents();
						this.#adjustDialogPosition();
						if (this.#disableScrolling) {
							main_core.Dom.addClass(document.body, 'ui-system-dialog__disable-scrolling');
						}
						this.emit('onShow');
					},
					onAfterShow: () => {
						this.#adjustDialogPosition();
						this.emit('onAfterShow');
					},
					onClose: () => {
						this.#unbindCloseConfirmationEvents();
						this.#confirmationBox?.close();
						this.#adjustDialogPosition();
						if (this.#disableScrolling) {
							main_core.Dom.removeClass(document.body, 'ui-system-dialog__disable-scrolling');
						}
						this.emit('onHide');
					},
					onAfterClose: () => {
						this.#adjustDialogPosition();
						this.#popup = null;
						this.emit('onAfterHide');
					},
					onDestroy: () => {
						if (this.#popup === popup) {
							this.#unbindCloseConfirmationEvents();
							this.#popup = null;
						}
					}
				},
				borderRadius: this.#getPopupBorderRadius(),
				minWidth: this.#width,
				maxWidth: this.#width,
				overlay: this.#hasOverlay ? {
					backgroundColor: 'rgba(0, 32, 78, 0.46)',
					opacity: 100
				} : undefined,
				autoHideHandler: event => this.#isClickOutside(event, popup),
				autoHide: this.#closeConfirmation === null && this.#closeByClickOutside,
				closeByEsc: this.#closeConfirmation === null && this.#closeByEsc,
				cacheable: false
			});
			return popup;
		}
		#getPopup() {
			if (!this.#popup) {
				this.#popup = this.#createPopup();
			}
			return this.#popup;
		}
		#updatePopupContent() {
			this.#popup?.setContent(this.#renderPopupContent());
		}
		#renderPopupContent() {
			return main_core.Tag.render`
			<div class="ui-system-dialog__content-wrapper">
				${this.#renderDialogHeader()}
				${this.#renderDialogContent()}
				${this.#renderDialogFooter()}
			</div>
		`;
		}
		#renderDialogHeader() {
			return main_core.Tag.render`
			<header class="ui-system-dialog__header">
				<div class="ui-system-dialog__header-left">
					${this.#title ? ui_system_typography.Headline.render(this.#title, {
			size: 'md'
		}) : ''}
					${this.#subtitle ? ui_system_typography.Text.render(this.#subtitle, {
			size: 'xs',
			className: 'ui-system-dialog__subtitle'
		}) : ''}
				</div>
				${this.#hasCloseButton ? this.#renderCloseButton() : ''}
			</header>
		`;
		}
		#renderCloseButton() {
			const icon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CROSS_L,
				size: 24,
				hoverMode: ui_iconSet_api_core.IconHoverMode.DEFAULT
			});
			const btn = main_core.Tag.render`
			<button
				type="button"
				class="ui-system-dialog__header-close-btn"
				aria-label="${main_core.Loc.getMessage('MAIN_POPUP_CLOSE')}"
			>${icon.render()}</button>
		`;
			main_core.bind(btn, 'click', () => {
				this.#requestClose();
			});
			return btn;
		}
		#renderDialogContent() {
			const classes = ['ui-system-dialog__content'];
			if (this.#hasHorizontalPadding === false) {
				classes.push('--rm-horizontal');
			}
			if (this.#hasVerticalPadding === false) {
				classes.push('--rm-vertical');
			}
			return main_core.Tag.render`<div class="${classes.join(' ')}">${this.#content}</div>`;
		}
		#renderDialogFooter() {
			return main_core.Tag.render`
			<footer class="ui-system-dialog__footer">
				${this.#renderLeftButtons(this.#leftButtons)}
				${this.#renderCenterButtons(this.#centerButtons)}
				${this.#renderRightButtons(this.#rightButtons)}
			</footer>
		`;
		}
		#renderLeftButtons(buttons) {
			const container = main_core.Tag.render`<div class="ui-system-dialog__left-buttons"></div>`;
			buttons.forEach(button => {
				main_core.Dom.append(button.render(), container);
			});
			return container;
		}
		#renderCenterButtons(buttons) {
			const container = main_core.Tag.render`<div class="ui-system-dialog__center-buttons"></div>`;
			buttons.forEach(button => {
				main_core.Dom.append(button.render(), container);
			});
			return container;
		}
		#renderRightButtons(buttons) {
			const container = main_core.Tag.render`<div class="ui-system-dialog__right-buttons"></div>`;
			buttons.forEach(button => {
				main_core.Dom.append(button.render(), container);
			});
			return container;
		}
		#getPopupBorderRadius() {
			if (this.#stickPosition === 'top') {
				return '0 0 18px 18px';
			}
			if (this.#stickPosition === 'right') {
				return '18ox 0 0 18px';
			}
			if (this.#stickPosition === 'bottom') {
				return '18px 18px 0 0';
			}
			if (this.#stickPosition === 'left') {
				return '18px 0 0 18px';
			}
			return '18px 18px 18px 18px';
		}
		#getCalculatedBindElement() {
			if (!this.#bindElement) {
				return null;
			}
			if (main_core.Type.isPlainObject(this.#bindElement) && 'top' in this.#bindElement && 'left' in this.#bindElement) {
				return this.#bindElement;
			}
			if (main_core.Type.isDomNode(this.#bindElement) && this.#anglePosition) {
				const {
					width = 0,
					height = 0
				} = main_core.Dom.getPosition(this.#popup?.getPopupContainer());
				return this.#calculateAnglePosition(this.#bindElement, this.#anglePosition, width, height);
			}
			return this.#bindElement;
		}
		#calculateAnglePosition(element, anglePosition, popupWidth, popupHeight) {
			const elementPosition = main_core.Dom.getPosition(element);
			const {
				left,
				top,
				width,
				height
			} = elementPosition;
			const angleWidth = 16;
			const angleHeight = 8;
			const angleOffset = 30;
			switch (anglePosition) {
				case DialogAnglePositions.topLeft:
					return {
						top: top + height + popupHeight + angleHeight,
						left: left + (width - angleWidth) / 2 - angleOffset
					};
				case DialogAnglePositions.topCenter:
					return {
						top: top + height + popupHeight + angleHeight * 2,
						left: left - width / 2 - angleOffset - angleWidth / 2
					};
				case DialogAnglePositions.topRight:
					return {
						top: top + height + popupHeight + angleHeight * 2,
						left: left - popupWidth + width / 2 + angleOffset + angleWidth / 2
					};
				case DialogAnglePositions.rightTop:
					return {
						top: top + height / 2 - angleOffset - angleWidth / 2,
						left: left - popupWidth - angleHeight
					};
				case DialogAnglePositions.rightCenter:
					return {
						top: top + height / 2 - popupHeight / 2,
						left: left - popupWidth - angleHeight
					};
				case DialogAnglePositions.rightBottom:
					return {
						top: top + height / 2 - popupHeight + angleOffset + angleWidth / 2,
						left: left - popupWidth - angleHeight
					};
				case DialogAnglePositions.bottomLeft:
					return {
						top: top - popupHeight - angleHeight,
						left: left + width / 2 - angleOffset - angleWidth / 2
					};
				case DialogAnglePositions.bottomCenter:
					return {
						top: top - popupHeight - angleHeight,
						left: left - width / 2 - angleOffset - angleWidth / 2
					};
				case DialogAnglePositions.bottomRight:
					return {
						top: top - popupHeight - angleHeight,
						left: left - popupWidth + width / 2 + angleOffset + angleWidth / 2
					};
				case DialogAnglePositions.leftTop:
					return {
						top: top + height / 2 - angleOffset - angleWidth / 2,
						left: left + width + angleHeight
					};
				case DialogAnglePositions.leftCenter:
					return {
						top: top + height / 2 - popupHeight / 2,
						left: left + width + angleHeight
					};
				case DialogAnglePositions.leftBottom:
					return {
						top: top + height / 2 - popupHeight + angleOffset + angleWidth / 2,
						left: left + width + angleHeight
					};
				default:
					return {
						top: top + height / 2,
						left: left + width / 2
					};
			}
		}
		#getPopupClassName() {
			const classes = ['ui-system-dialog'];
			if (this.#anglePosition) {
				classes.push('popup-window-with-angle');
				const angleClass = this.#anglePosition.replaceAll(/([A-Z])/g, '-$1').toLowerCase();
				classes.push(`popup-window-angle-${angleClass}`);
			}
			classes.push(`--bg-${this.#dialogBackground}`);
			return classes.join(' ');
		}
		#adjustDialogPosition() {
			if (this.#popup) {
				this.#popup.setBindElement(this.#getCalculatedBindElement());
				this.#popup.adjustPosition();
			}
		}
	}

	exports.Dialog = Dialog;
	exports.DialogBackground = DialogBackground;

})(this.BX.UI.System = this.BX.UI.System || {}, BX, BX.Main, BX.UI.System.Typography, BX.UI.IconSet);
//# sourceMappingURL=dialog.bundle.js.map

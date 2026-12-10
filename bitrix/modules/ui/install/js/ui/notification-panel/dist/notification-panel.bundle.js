/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_iconSet_api_core, main_core, main_core_events, main_popup) {
	'use strict';

	class NotificationPanel extends main_core_events.EventEmitter {
		#content = null;
		#popup = null;
		#container = null;
		options;
		constructor(options) {
			super();
			this.setEventNamespace('UI:NotificationPanel');
			this.options = {
				...this.getDefaultOptions(),
				...(main_core.Type.isPlainObject(options) ? options : {})
			};
			this.options.id ??= main_core.Text.getRandom();
		}
		getDefaultOptions() {
			return {
				styleClass: '',
				backgroundColor: '#F2FEE2',
				textColor: null,
				crossColor: null,
				leftIcon: null,
				rightButtons: [],
				showCloseIcon: true,
				zIndex: null,
				events: {}
			};
		}
		getContainer() {
			if (this.#container) {
				return this.#container;
			}
			this.#container = main_core.Tag.render`
			<div class="ui-notification-panel__container">
				${this.getContent()}
			</div>
		`;
			return this.#container;
		}
		getButtonsContainer(buttons) {
			const buttonsContainer = main_core.Tag.render`<div class="ui-notification-panel__buttons-container"></div>`;
			buttons.forEach(button => {
				button.renderTo(buttonsContainer);
			});
			return buttonsContainer;
		}
		getContent() {
			if (this.#content) {
				return this.#content;
			}
			this.#content = main_core.Tag.render`<div class="ui-notification-panel__content"></div>`;
			if (this.options.leftIcon) {
				this.options.leftIcon.size = 28;
				this.options.leftIcon.renderTo(this.#content);
				main_core.Dom.append(main_core.Tag.render`<div class="ui-notification-panel__left-icon-divider"></div>`, this.#content);
			}
			if (main_core.Type.isElementNode(this.options.content)) {
				main_core.Dom.append(this.options.content, this.#content);
			} else if (main_core.Type.isString(this.options.content)) {
				const textColor = this.options.textColor;
				main_core.Dom.append(main_core.Tag.render`<div class="ui-notification-panel__text" ${textColor ? `style="color: ${textColor}"` : ''}>${this.options.content}</div>`, this.#content);
			}
			main_core.Dom.append(this.getFooter(), this.#content);
			return this.#content;
		}
		getFooter() {
			const footer = main_core.Tag.render`<div class="ui-notification-panel__footer"></div>`;
			if (this.options.rightButtons) {
				main_core.Dom.append(this.getButtonsContainer(this.options.rightButtons), footer);
			}
			if (this.options.showCloseIcon) {
				main_core.Dom.append(this.getCloseButton(), footer);
			}
			return footer;
		}
		getCloseButton() {
			const crossColor = this.options.crossColor;
			return main_core.Tag.render`
			<button
				type="button"
				class="ui-notification-panel__close-button"
				aria-label="${main_core.Loc.getMessage('MAIN_POPUP_CLOSE')}"
				onclick="${this.hideByButton.bind(this)}"
				${crossColor ? `style="--ui-icon-set__icon-color: ${crossColor}"` : ''}
			>
				<span class="ui-icon-set --cross-45" aria-hidden="true"></span>
			</button>
		`;
		}
		getPopup() {
			this.#popup ??= main_popup.PopupWindowManager.create({
				id: this.options.id ?? undefined,
				content: this.getContent(),
				background: this.options.backgroundColor ?? undefined,
				fixed: true,
				bindElement: {
					left: 0,
					top: 0
				},
				className: `ui-notification-panel__container ${this.options.styleClass}`,
				animation: {
					showClassName: 'ui-notification-panel__show',
					closeClassName: 'ui-notification-panel__hide',
					closeAnimationType: 'transition'
				},
				events: {
					onShow: this.#handlePopupShow.bind(this),
					onClose: this.#handlePopupClose.bind(this)
				}
			});
			return this.#popup;
		}
		show() {
			const popup = this.getPopup();
			popup.show();
			if (this.options.zIndex) {
				popup.getZIndexComponent().setZIndex(this.options.zIndex);
			}
		}
		hide() {
			this.getPopup().close();
		}
		hideByButton() {
			this.options.events?.onHideByButton?.();
			this.emit('onHideByButton');
			this.hide();
		}
		#adjustPopupPosition() {
			const containerWidth = this.getPopup().getPopupContainer().offsetWidth;
			const windowWidth = window.innerWidth;
			const offsetLeft = (windowWidth - containerWidth) / 2;
			this.getPopup().setOffset({
				offsetLeft,
				offsetTop: 0
			});
		}
		#handlePopupShow() {
			this.#adjustPopupPosition();
			this.options.events?.onShow?.();
			this.emit('onShow');
		}
		#handlePopupClose() {
			this.options.events?.onHide?.();
			this.emit('onHide');
		}
	}

	exports.NotificationPanel = NotificationPanel;

})(this.BX.UI = this.BX.UI || {}, BX.UI.IconSet, BX, BX.Event, BX.Main);
//# sourceMappingURL=notification-panel.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_a11y, ui_buttons, ui_designTokens, ui_system_dialog, biconnector_dialogA11y) {
	'use strict';

	class CardSelectPopup {
		#dialog;
		#selectedAction = null;
		#cards = new Map();
		#inputs = new Map();
		#contentNode;
		#radioName = `biconnector-card-select-popup-${main_core.Text.getRandom(8).toLowerCase()}`;
		#dialogA11y = null;
		#applyButton;
		#isLoading = false;
		#applyCallback = null;
		#cancelCallback = null;
		constructor(options) {
			this.options = options;
			this.#dialog = this.#createDialog();
			this.#dialog.subscribe('onHide', () => {
				this.#cancelCallback?.();
			});
		}
		show(onApply, onCancel = null, opener = null) {
			this.#applyCallback = onApply;
			this.#cancelCallback = onCancel;
			this.#bindA11y(opener);
			this.#dialog.show();
		}
		hide() {
			this.#dialog.hide();
		}
		#bindA11y(opener) {
			if (this.#dialogA11y) {
				return;
			}
			const options = {
				initialFocus: () => this.#inputs.values().next().value ?? null,
				narrow: true
			};
			if (opener) {
				options.opener = opener;
			}
			this.#dialogA11y = biconnector_dialogA11y.DialogA11y.bind(this.#dialog, this.#contentNode, options);
		}
		#createDialog() {
			this.#applyButton = new ui_buttons.Button({
				text: this.options.applyButtonText || main_core.Loc.getMessage('BICONNECTOR_CARD_SELECT_POPUP_APPLY_BTN'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				onclick: () => {
					this.#handleApply();
				}
			});
			this.#applyButton.setDisabled();
			const cancelButton = new ui_buttons.Button({
				text: this.options.cancelButtonText || main_core.Loc.getMessage('BICONNECTOR_CARD_SELECT_POPUP_CANCEL_BTN'),
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				onclick: () => {
					this.#handleCancel();
				}
			});
			this.#contentNode = this.#renderContent();
			return new ui_system_dialog.Dialog({
				title: this.options.title,
				content: this.#contentNode,
				width: 500,
				hasOverlay: true,
				centerButtons: [this.#applyButton, cancelButton]
			});
		}
		#renderContent() {
			const cards = this.options.cards.map(card => {
				return this.#renderCard(card.id, card.title, card.description);
			});
			return main_core.Tag.render`
			<div class="biconnector-card-select-popup-content">
				${cards}
			</div>
		`;
		}
		#renderCard(action, title, description) {
			const isSelected = this.#selectedAction === action;
			// The label holds the description too: the radio is named by its title and described by the rest.
			const titleId = `${this.#radioName}-${action}-title`;
			const descriptionId = `${this.#radioName}-${action}-description`;
			const card = main_core.Tag.render`
			<label class="biconnector-card-select-popup-card ${isSelected ? '--selected' : ''}">
				<input type="radio" class="biconnector-card-select-popup-card-input">
				<span class="biconnector-card-select-popup-card-ring"></span>
				<div class="biconnector-card-select-popup-card-radio">
					<div class="biconnector-card-select-popup-card-radio-inner ${isSelected ? '--checked' : ''}"></div>
				</div>
				<div class="biconnector-card-select-popup-card-content">
					<div class="biconnector-card-select-popup-card-title" id="${titleId}">${title}</div>
					<div class="biconnector-card-select-popup-card-description" id="${descriptionId}">${description}</div>
				</div>
			</label>
		`;
			const input = card.querySelector('.biconnector-card-select-popup-card-input');
			input.setAttribute('name', this.#radioName);
			input.setAttribute('value', action);
			input.setAttribute('aria-labelledby', titleId);
			input.setAttribute('aria-describedby', descriptionId);
			input.checked = isSelected;
			this.#cards.set(action, card);
			this.#inputs.set(action, input);
			main_core.bind(input, 'change', () => {
				this.#handleChange(action);
			});
			return card;
		}
		#handleChange(action) {
			if (this.#isLoading) {
				this.#inputs.forEach((input, inputAction) => {
					// eslint-disable-next-line no-param-reassign
					input.checked = inputAction === this.#selectedAction;
				});
				return;
			}
			this.#selectAction(action);
		}
		#selectAction(action) {
			this.#selectedAction = action;
			this.#applyButton.setDisabled(false);
			this.#cards.forEach((card, cardAction) => {
				const isSelected = cardAction === action;
				if (isSelected) {
					main_core.Dom.addClass(card, '--selected');
				} else {
					main_core.Dom.removeClass(card, '--selected');
				}
				const radioInner = card.querySelector('.biconnector-card-select-popup-card-radio-inner');
				if (radioInner) {
					if (isSelected) {
						main_core.Dom.addClass(radioInner, '--checked');
					} else {
						main_core.Dom.removeClass(radioInner, '--checked');
					}
				}
			});
		}
		setLoading(loading) {
			const wasLoading = this.#isLoading;
			this.#isLoading = loading;
			this.#cards.forEach(card => {
				if (loading) {
					main_core.Dom.addClass(card, '--disabled');
				} else {
					main_core.Dom.removeClass(card, '--disabled');
				}
			});

			// The radios keep the focus while waiting, so they are not disabled natively.
			this.#inputs.forEach(input => {
				if (loading) {
					input.setAttribute('aria-disabled', 'true');
				} else {
					input.removeAttribute('aria-disabled');
				}
			});

			// The button keeps the focus while waiting, so it is not disabled natively as setWaiting() does.
			const applyNode = this.#applyButton.getContainer();
			if (loading) {
				main_core.Dom.addClass(applyNode, ui_buttons.ButtonState.WAITING);
				applyNode.setAttribute('aria-disabled', 'true');
				this.#contentNode.setAttribute('aria-busy', 'true');
			} else {
				main_core.Dom.removeClass(applyNode, ui_buttons.ButtonState.WAITING);
				applyNode.removeAttribute('aria-disabled');
				this.#contentNode.removeAttribute('aria-busy');
			}
			if (loading && !wasLoading) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('BICONNECTOR_CARD_SELECT_POPUP_WAITING_ARIA'));
			}
		}
		#handleApply() {
			if (this.#selectedAction === null || this.#isLoading) {
				return;
			}
			this.#applyCallback?.(this.#selectedAction);
		}
		#handleCancel() {
			this.hide();
		}
	}

	exports.CardSelectPopup = CardSelectPopup;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.UI.Accessibility, BX.UI, window, BX.UI.System, BX.BIConnector);
//# sourceMappingURL=card-select-popup.bundle.js.map

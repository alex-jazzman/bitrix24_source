import { Loc, Tag, Dom, Text, bind } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize, ButtonState } from 'ui.buttons';
import 'ui.design-tokens';
import { Dialog } from 'ui.system.dialog';
import { DialogA11y } from 'biconnector.dialog-a11y';

import './style.css';

export class CardSelectPopup
{
	#dialog: Dialog;
	#selectedAction: ?string = null;
	#cards: Map<string, HTMLElement> = new Map();
	#inputs: Map<string, HTMLInputElement> = new Map();
	#contentNode: HTMLElement;
	#radioName: string = `biconnector-card-select-popup-${Text.getRandom(8).toLowerCase()}`;
	#dialogA11y: ?DialogA11y = null;
	#applyButton: Button;
	#isLoading: boolean = false;
	#applyCallback: ?Function = null;
	#cancelCallback: ?Function = null;

	constructor(options: {
		title: string,
		cards: Array<{id: string, title: string, description: string}>,
		applyButtonText?: string,
		cancelButtonText?: string,
	})
	{
		this.options = options;
		this.#dialog = this.#createDialog();
		this.#dialog.subscribe('onHide', () => {
			this.#cancelCallback?.();
		});
	}

	show(onApply: Function, onCancel: ?Function = null, opener: ?HTMLElement = null): void
	{
		this.#applyCallback = onApply;
		this.#cancelCallback = onCancel;
		this.#bindA11y(opener);
		this.#dialog.show();
	}

	hide(): void
	{
		this.#dialog.hide();
	}

	#bindA11y(opener: ?HTMLElement): void
	{
		if (this.#dialogA11y)
		{
			return;
		}

		const options = {
			initialFocus: () => this.#inputs.values().next().value ?? null,
			narrow: true,
		};
		if (opener)
		{
			options.opener = opener;
		}

		this.#dialogA11y = DialogA11y.bind(this.#dialog, this.#contentNode, options);
	}

	#createDialog(): Dialog
	{
		this.#applyButton = new Button({
			text: this.options.applyButtonText || Loc.getMessage('BICONNECTOR_CARD_SELECT_POPUP_APPLY_BTN'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			onclick: () => {
				this.#handleApply();
			},
		});
		this.#applyButton.setDisabled();

		const cancelButton = new Button({
			text: this.options.cancelButtonText || Loc.getMessage('BICONNECTOR_CARD_SELECT_POPUP_CANCEL_BTN'),
			size: ButtonSize.LARGE,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			onclick: () => {
				this.#handleCancel();
			},
		});

		this.#contentNode = this.#renderContent();

		return new Dialog({
			title: this.options.title,
			content: this.#contentNode,
			width: 500,
			hasOverlay: true,
			centerButtons: [this.#applyButton, cancelButton],
		});
	}

	#renderContent(): HTMLElement
	{
		const cards = this.options.cards.map((card) => {
			return this.#renderCard(card.id, card.title, card.description);
		});

		return Tag.render`
			<div class="biconnector-card-select-popup-content">
				${cards}
			</div>
		`;
	}

	#renderCard(action: string, title: string, description: string): HTMLElement
	{
		const isSelected = this.#selectedAction === action;
		// The label holds the description too: the radio is named by its title and described by the rest.
		const titleId = `${this.#radioName}-${action}-title`;
		const descriptionId = `${this.#radioName}-${action}-description`;

		const card = Tag.render`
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

		bind(input, 'change', () => {
			this.#handleChange(action);
		});

		return card;
	}

	#handleChange(action: string): void
	{
		if (this.#isLoading)
		{
			this.#inputs.forEach((input, inputAction) => {
				// eslint-disable-next-line no-param-reassign
				input.checked = inputAction === this.#selectedAction;
			});

			return;
		}

		this.#selectAction(action);
	}

	#selectAction(action: string): void
	{
		this.#selectedAction = action;
		this.#applyButton.setDisabled(false);

		this.#cards.forEach((card, cardAction) => {
			const isSelected = cardAction === action;

			if (isSelected)
			{
				Dom.addClass(card, '--selected');
			}
			else
			{
				Dom.removeClass(card, '--selected');
			}

			const radioInner = card.querySelector('.biconnector-card-select-popup-card-radio-inner');
			if (radioInner)
			{
				if (isSelected)
				{
					Dom.addClass(radioInner, '--checked');
				}
				else
				{
					Dom.removeClass(radioInner, '--checked');
				}
			}
		});
	}

	setLoading(loading: boolean): void
	{
		const wasLoading = this.#isLoading;
		this.#isLoading = loading;

		this.#cards.forEach((card) => {
			if (loading)
			{
				Dom.addClass(card, '--disabled');
			}
			else
			{
				Dom.removeClass(card, '--disabled');
			}
		});

		// The radios keep the focus while waiting, so they are not disabled natively.
		this.#inputs.forEach((input) => {
			if (loading)
			{
				input.setAttribute('aria-disabled', 'true');
			}
			else
			{
				input.removeAttribute('aria-disabled');
			}
		});

		// The button keeps the focus while waiting, so it is not disabled natively as setWaiting() does.
		const applyNode = this.#applyButton.getContainer();
		if (loading)
		{
			Dom.addClass(applyNode, ButtonState.WAITING);
			applyNode.setAttribute('aria-disabled', 'true');
			this.#contentNode.setAttribute('aria-busy', 'true');
		}
		else
		{
			Dom.removeClass(applyNode, ButtonState.WAITING);
			applyNode.removeAttribute('aria-disabled');
			this.#contentNode.removeAttribute('aria-busy');
		}

		if (loading && !wasLoading)
		{
			LiveAnnouncer.announce(Loc.getMessage('BICONNECTOR_CARD_SELECT_POPUP_WAITING_ARIA'));
		}
	}

	#handleApply(): void
	{
		if (this.#selectedAction === null || this.#isLoading)
		{
			return;
		}

		this.#applyCallback?.(this.#selectedAction);
	}

	#handleCancel(): void
	{
		this.hide();
	}
}

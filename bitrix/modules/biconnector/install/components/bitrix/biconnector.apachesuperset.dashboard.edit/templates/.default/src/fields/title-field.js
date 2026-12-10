import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { VisuallyHidden } from 'ui.a11y';

const HINT_DESCRIPTION_ID = 'dashboard-title-field-hint';

export class TitleField
{
	#defaultValue: string;
	#fieldNode: ?HTMLInputElement;
	#labelNode: ?HTMLElement;
	#hintNode: ?HTMLElement;
	#hintDescriptionNode: ?HTMLElement;

	constructor(defaultValue: string = '')
	{
		this.#defaultValue = Type.isString(defaultValue) ? defaultValue : '';
		this.#fieldNode = null;
		this.#labelNode = null;
		this.#hintNode = null;
		this.#hintDescriptionNode = null;
	}

	render(): HTMLElement
	{
		return Tag.render`
			<div>
				<div class="dashboard-params-title-container">
					<div class="dashboard-params-title">
						<label for="dashboard-title-field">${Loc.getMessage('DASHBOARD_EDIT_NAME')}</label>
					</div>
				</div>
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100 dashboard-title-wrapper">
					<input
						type="text"
						class="ui-ctl-element"
						id="dashboard-title-field"
						data-testid="biconnector-dashboard-edit-title-field"
					>
				</div>
			</div>
		`;
	}

	bind(rootNode: HTMLElement): void
	{
		if (!Type.isDomNode(rootNode))
		{
			return;
		}

		this.#fieldNode = rootNode.querySelector('#dashboard-title-field');
		if (Type.isDomNode(this.#fieldNode))
		{
			this.#fieldNode.value = this.#defaultValue;
		}
		this.#labelNode = rootNode.querySelector('.dashboard-params-title');
	}

	setHintVisible(visible: boolean): void
	{
		if (visible)
		{
			this.#showHint();
		}
		else
		{
			this.#hideHint();
		}
	}

	#showHint(): void
	{
		const hintText = Loc.getMessage('DASHBOARD_EDIT_TITLE_ATTACH_HINT') ?? '';
		this.#showHintDescription(hintText);

		if (this.#hintNode || !Type.isDomNode(this.#labelNode))
		{
			return;
		}

		if (!BX?.UI?.Hint || !Type.isFunction(BX.UI.Hint.initNode))
		{
			return;
		}

		this.#hintNode = this.#renderHintButton(hintText);
		Dom.append(this.#hintNode, this.#labelNode);
	}

	/**
	 * The "?" of the name is a button, as the "?" of the groups and the parameters: the focus from the keyboard,
	 * Enter and Space show the hint too; blur and Esc hide it, and Esc then goes no further.
	 */
	#renderHintButton(hintText: string): HTMLElement
	{
		const button: HTMLElement = Tag.render`
			<button
				type="button"
				class="dashboard-params-hint-button dashboard-title-hint"
				data-hint="${Text.encode(hintText)}"
				aria-label="${Text.encode(Loc.getMessage('DASHBOARD_EDIT_TITLE_HINT_ARIA') ?? '')}"
				aria-describedby="${HINT_DESCRIPTION_ID}"
			></button>
		`;
		BX.UI.Hint.initNode(button);

		let isShownByKeyboard = false;
		const show = (): void => {
			isShownByKeyboard = true;
			BX.UI.Hint.show(button, Text.encode(hintText), false);
		};

		const hide = (): void => {
			if (isShownByKeyboard)
			{
				isShownByKeyboard = false;
				BX.UI.Hint.hide(button);
			}
		};

		Event.bind(button, 'focus', () => {
			if (button.matches(':focus-visible'))
			{
				show();
			}
		});
		Event.bind(button, 'blur', hide);
		Event.bind(button, 'click', (event: MouseEvent) => {
			if (event.detail === 0)
			{
				show();
			}
		});
		Event.bind(button, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Escape' && isShownByKeyboard)
			{
				event.preventDefault();
				event.stopPropagation();
				hide();
			}
		});

		return Tag.render`<span class="dashboard-params-hint">${button}</span>`;
	}

	/** The hint opens by the pointer only, so the field is described by a hidden copy of its text. */
	#showHintDescription(hintText: string): void
	{
		if (this.#hintDescriptionNode || !Type.isDomNode(this.#fieldNode) || hintText === '')
		{
			return;
		}

		this.#hintDescriptionNode = new VisuallyHidden();
		this.#hintDescriptionNode.id = HINT_DESCRIPTION_ID;
		this.#hintDescriptionNode.textContent = hintText;
		Dom.insertAfter(this.#hintDescriptionNode, this.#fieldNode);
		Dom.attr(this.#fieldNode, 'aria-describedby', HINT_DESCRIPTION_ID);
	}

	#hideHint(): void
	{
		if (this.#hintDescriptionNode)
		{
			Dom.remove(this.#hintDescriptionNode);
			this.#hintDescriptionNode = null;
			Dom.attr(this.#fieldNode, 'aria-describedby', null);
		}

		if (!this.#hintNode)
		{
			return;
		}

		Dom.remove(this.#hintNode);
		this.#hintNode = null;
	}

	getValue(): string
	{
		return this.#fieldNode?.value ?? '';
	}

	setValue(value: string): void
	{
		if (this.#fieldNode)
		{
			this.#fieldNode.value = value;
		}
	}
}

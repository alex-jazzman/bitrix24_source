import { Type, Text, Tag, Loc } from 'main.core';
import { InlineSelector } from './inline-selector';
import { SelectorContext } from 'bizproc.automation';
import { InlineTimeSelector as TimePicker } from 'bizproc.condition';

export class InlineTimeSelector extends InlineSelector
{
	#showDottedSelector: boolean;

	constructor(props: { context: SelectorContext, showValuesSelector: boolean })
	{
		super(props);

		this.#showDottedSelector = Type.isNil(props.showValuesSelector) ? true : Text.toBoolean(props.showValuesSelector);
	}

	renderWith(targetInput: Element): HTMLElement
	{
		const picker = new TimePicker();
		const labelNode = picker.renderWith(targetInput);

		this.targetInput = picker.targetInput;
		this.targetInput.setAttribute('autocomplete', 'off');

		this.parseTargetProperties();
		this.replaceOnWrite = true;

		if (this.#showDottedSelector === false)
		{
			return labelNode;
		}

		this.menuButton = Tag.render`
			<span
				onclick="${this.openMenu.bind(this)}"
				onkeydown="${this.#onMenuButtonKeyDown.bind(this)}"
				class="bizproc-automation-popup-select-dotted"
				role="button"
				tabindex="0"
				aria-haspopup="dialog"
				aria-expanded="false"
				aria-label="${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_INLINE_SELECTOR_INSERT_VALUE') ?? '')}"
				data-testid="bizproc-automation-inline-time-selector-dotted"
			></span>
		`;

		return Tag.render`
			<div class="bizproc-automation-popup-select">
				${labelNode}
				${this.menuButton}
			</div>
		`;
	}

	#onMenuButtonKeyDown(event: KeyboardEvent): void
	{
		if (event.key !== 'Enter' && event.key !== ' ')
		{
			return;
		}

		// The handle is a span with role="button": Space still scrolls the page unless stopped here.
		event.preventDefault();
		this.openMenu(event);
	}
}

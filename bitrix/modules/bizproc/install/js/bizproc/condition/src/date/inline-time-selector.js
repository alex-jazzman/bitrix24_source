import { Type, Loc, Text, Dom, Tag, Runtime, Event } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Menu } from 'main.popup';

// The text fields a form counts to decide whether Enter in one of them submits it.
const IMPLICIT_SUBMISSION_FIELD_TYPES = new Set([
	'text',
	'search',
	'url',
	'tel',
	'email',
	'password',
	'date',
	'month',
	'week',
	'time',
	'datetime-local',
	'number',
]);

/**
 * Standalone time picker used by `DelayIntervalSelector` to edit the "exact time"
 * (HH:MM) row. It intentionally does not extend the robot inline-selector: the
 * control only needs a dropdown of half-hour marks over a text input, so it stays
 * free of any `bizproc.automation` dependency.
 */
export class InlineTimeSelector
{
	#labelNode: HTMLElement = null;
	#inputNode: HTMLInputElement = null;

	#timeValues: [] = [];
	#timeFormat: string;

	#selector: Menu;
	#chevron: HTMLSpanElement;
	#onchange: ?Function = null;

	#opener: ?HTMLElement = null;
	#isOpenedByKeyboard: boolean = false;

	targetInput: ?HTMLElement = null;

	constructor(options: ?Object)
	{
		if (Type.isPlainObject(options) && Type.isFunction(options.onchange))
		{
			this.#onchange = options.onchange;
		}

		this.#fillTimeFormat();
		this.#fillTimeValues();
	}

	#fillTimeFormat()
	{
		const getFormat = (formatId) => (
			BX.Main.Date.convertBitrixFormat(Loc.getMessage(formatId)).replace(/:?\s*s/, '')
		);

		const dateFormat = getFormat('FORMAT_DATE');
		const dateTimeFormat = getFormat('FORMAT_DATETIME');
		this.#timeFormat = dateTimeFormat.replace(dateFormat, '').trim();
	}

	#fillTimeValues()
	{
		const onclick = (event, item) => {
			event.preventDefault();
			this.#inputNode.value = Text.encode(item.text);
			item.getMenuWindow().close();
			if (this.#onchange)
			{
				this.#onchange(this.#inputNode);
			}
		};

		for (let hour = 0; hour < 24; hour++)
		{
			this.#timeValues.push({
				id: hour * 60,
				text: this.#formatTime(hour, 0),
				onclick,
			}, {
				id: hour * 60 + 30,
				text: this.#formatTime(hour, 30),
				onclick,
			});
		}
	}

	#formatTime(hour, minute): string
	{
		const date = new Date();
		date.setHours(hour, minute);

		return DateTimeFormat.format(this.#timeFormat, date.getTime() / 1000);
	}

	renderTo(targetInput: Element): void
	{
		targetInput.parentNode.replaceChild(this.renderWith(targetInput), targetInput);
	}

	renderWith(targetInput: Element): HTMLElement
	{
		this.targetInput = Runtime.clone(targetInput);
		this.targetInput.setAttribute('autocomplete', 'off');
		this.targetInput.setAttribute('data-testid', 'bp-condition-time-input');

		this.#init();

		return this.#labelNode;
	}

	#init()
	{
		const { root, chevron } = Tag.render`
			<span onclick="${this.#onLabelClick.bind(this)}" style="width: 100%; position: relative">
				${this.targetInput}
				<span
					ref="chevron"
					class="ui-icon-set --chevron-down bizproc-automation-inline-time-selector-chevron"
					data-testid="bp-condition-time-chevron"
					role="button"
					tabindex="0"
					aria-haspopup="true"
					aria-expanded="false"
					aria-label="${Text.encode(Loc.getMessage('BIZPROC_JS_AUTOMATION_TIME_VALUES_ARIA_LABEL') ?? '')}"
					onkeydown="${this.#onChevronKeyDown.bind(this)}"
				></span>
			</span>
		`;

		this.#labelNode = root;
		this.#inputNode = this.targetInput;
		this.#chevron = chevron;

		Event.bind(this.#inputNode, 'keydown', this.#onInputKeyDown.bind(this));
	}

	#onLabelClick(event)
	{
		// The mouse leaves the focus where it is; the list gives it back to the control clicked.
		this.#showTimeSelector(event.target === this.#chevron ? this.#chevron : this.#inputNode, false);
		event.preventDefault();
	}

	/**
	 * The field opens its list by the keys of a combobox: Down and Alt+Down, and Enter as long as it does not
	 * submit the form of the field.
	 */
	#onInputKeyDown(event: KeyboardEvent): void
	{
		if (event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey)
		{
			return;
		}

		const isArrowDown = event.key === 'ArrowDown';
		const isEnter = event.key === 'Enter' && !event.altKey && !this.#doesEnterSubmitForm();
		if (!isArrowDown && !isEnter)
		{
			return;
		}

		event.preventDefault();
		this.#showTimeSelector(this.#inputNode, true);
	}

	// Enter in a text field submits its form when the form has a submit button or no other text field.
	#doesEnterSubmitForm(): boolean
	{
		const form = this.#inputNode.form;
		if (!form)
		{
			return false;
		}

		const elements = [...form.elements];
		const hasSubmitButton = elements.some((element) => (
			(element instanceof HTMLButtonElement || element instanceof HTMLInputElement)
			&& (element.type === 'submit' || element.type === 'image')
		));
		if (hasSubmitButton)
		{
			return true;
		}

		const textFields = elements.filter((element) => (
			element instanceof HTMLInputElement && IMPLICIT_SUBMISSION_FIELD_TYPES.has(element.type)
		));

		return textFields.length === 1;
	}

	#onChevronKeyDown(event: KeyboardEvent)
	{
		if (event.key !== 'Enter' && event.key !== ' ')
		{
			return;
		}

		// The handle is a span with role="button": Space still scrolls the page unless stopped here.
		event.preventDefault();
		this.#showTimeSelector(this.#chevron, true);
	}

	/**
	 * The list opened from the keyboard takes the focus onto its first item, and the focus left in the closing
	 * list, or dropped to the page with it, goes back to the control the list was opened from - the field or
	 * the chevron. A focus trap puts the focus into the list by itself.
	 */
	#showTimeSelector(opener: HTMLElement, isKeyboard: boolean)
	{
		this.#opener = opener;
		this.#isOpenedByKeyboard = isKeyboard;

		if (Type.isNil(this.#selector))
		{
			this.#selector = new Menu({
				autoHide: true,
				bindElement: this.#labelNode,
				items: this.#timeValues,
				maxHeight: 230,
				width: this.#labelNode.offsetWidth || this.#labelNode.clientWidth || 100,
				events: {
					// The navigation skips the items while the list fades in, so the focus waits for the end.
					onAfterPopupShow: () => {
						if (this.#isOpenedByKeyboard)
						{
							this.#focusFirstTimeItem();
						}
					},
					onPopupClose: () => {
						const shouldReturnFocus = this.#isFocusLeftInTimeList();

						if (Dom.hasClass(this.#chevron, '--chevron-up'))
						{
							Dom.toggleClass(this.#chevron, ['--chevron-down', '--chevron-up']);
						}

						Dom.attr(this.#chevron, 'aria-expanded', 'false');

						if (shouldReturnFocus)
						{
							this.#opener?.focus();
						}
					},
				},
			});
			this.#keepFocusOnFocusedItem();
		}

		const isShown = this.#selector.getPopupWindow().isShown();
		this.#selector.show();
		Dom.attr(this.#chevron, 'aria-expanded', 'true');
		if (Dom.hasClass(this.#chevron, '--chevron-down'))
		{
			Dom.toggleClass(this.#chevron, ['--chevron-down', '--chevron-up']);
		}

		// A shown list is not shown again, so the focus goes into it at once.
		if (isShown && isKeyboard)
		{
			this.#focusFirstTimeItem();
		}
	}

	// Without a focus trap the list marks its first item but leaves the focus on the opener.
	#focusFirstTimeItem(): void
	{
		const container = this.#selector.getPopupWindow().getPopupContainer();
		if (container.contains(document.activeElement))
		{
			return;
		}

		this.#selector.getNavigation().focusFirst()?.getContainer().focus();
	}

	// Without a focus trap the arrows move only the mark of the focused item; the focus follows it while
	// it is inside the list, so a screen reader announces the item the arrows reach.
	#keepFocusOnFocusedItem(): void
	{
		this.#selector.subscribe('Item:onFocus', (event) => {
			const container = this.#selector.getPopupWindow().getPopupContainer();
			if (this.#selector.getFocusTrap() === null && container.contains(document.activeElement))
			{
				event.getData().item.getContainer().focus();
			}
		});
	}

	#isFocusLeftInTimeList(): boolean
	{
		const activeElement = document.activeElement;

		return (
			!activeElement
			|| activeElement === document.body
			|| this.#selector.getPopupWindow().getPopupContainer().contains(activeElement)
		);
	}
}

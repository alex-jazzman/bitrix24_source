import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, type ButtonOptions, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import { Checkbox } from 'ui.system.checkbox';
import { Input } from 'ui.system.input';
import { Menu, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';
import 'ui.icon-set.outline';

import { type RuleConditionDto, type RuleConditionTypeDto } from 'mail.label.core';

const BOOL_YES = 'Y';
const BOOL_NO = 'N';

let rowCounter = 0;

export type ConditionRowOptions = {
	types: RuleConditionTypeDto[],
	condition?: RuleConditionDto | null,
	// The test key of the rule the row belongs to: a saved rule hands out its id, a rule never saved
	// its place in the list.
	ruleKey: string,
	position: number,
	onChange: () => void,
	onEnter: (row: ConditionRow) => void,
	onRemove: (row: ConditionRow) => void,
};

/**
 * One condition of a rule: which feature of the message is looked at and what it is compared with.
 * The row owns its own values, so the rule above it never keeps a second copy of them.
 */
export class ConditionRow
{
	#types: RuleConditionTypeDto[];
	#type: RuleConditionTypeDto;
	#value: string;
	#onChange: () => void;
	#onEnter: (row: ConditionRow) => void;
	#onRemove: (row: ConditionRow) => void;

	#ruleKey: string;
	#position: number;
	#id: string;

	#root: HTMLElement;
	#trigger: HTMLElement;
	#triggerValue: HTMLElement;
	#valueSlot: HTMLElement;
	#hintElement: HTMLElement;
	#errorElement: HTMLElement;
	#removeButton: Button;

	#menu: Menu | null = null;
	#input: Input | null = null;
	#checkbox: Checkbox | null = null;
	#boolState: HTMLElement | null = null;
	#invalidControl: HTMLElement | null = null;

	constructor(options: ConditionRowOptions)
	{
		this.#types = options.types;
		this.#onChange = options.onChange;
		this.#onEnter = options.onEnter;
		this.#onRemove = options.onRemove;
		this.#ruleKey = options.ruleKey;
		this.#position = options.position;
		this.#id = `mail-label-rule-condition-${++rowCounter}`;

		this.#type = this.#resolveType(options.condition?.type ?? null);
		this.#value = this.#initialValue(options.condition?.value ?? null);

		this.#triggerValue = Tag.render`<span class="mail-label-rule-condition__trigger-value"></span>`;
		this.#trigger = Tag.render`
			<button type="button" class="mail-label-rule-condition__trigger">
				${this.#triggerValue}
				<span class="mail-label-rule-condition__arrow" aria-hidden="true"></span>
			</button>
		`;
		this.#valueSlot = Tag.render`<div class="mail-label-rule-condition__value"></div>`;
		this.#hintElement = Tag.render`
			<div class="mail-label-rule-condition__hint" id="${this.#id}-hint"></div>
		`;
		this.#errorElement = Tag.render`
			<div class="mail-label-rule-condition__error" id="${this.#id}-error" role="alert"></div>
		`;

		// The button option types declare every field required, so a partial set needs the cast.
		this.#removeButton = new Button({
			useAirDesign: true,
			// PLAIN, not PLAIN_NO_ACCENT: at the size of a cross this one reads as a control and the
			// other one as an ornament next to the field it belongs to.
			style: AirButtonStyle.PLAIN,
			size: ButtonSize.SMALL,
			icon: Outline.CROSS_M,
			props: { 'aria-label': Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_REMOVE') ?? '' },
		} as unknown as ButtonOptions);
		Event.bind(this.#removeButton.getContainer(), 'click', (): void => this.#onRemove(this));

		this.#root = Tag.render`
			<div class="mail-label-rule-condition">
				<div class="mail-label-rule-condition__controls">
					${this.#trigger}
					${this.#valueSlot}
					${this.#removeButton.render()}
				</div>
				${this.#hintElement}
				${this.#errorElement}
			</div>
		`;

		Event.bind(this.#trigger, 'click', this.#handleTriggerClick);
		Event.bind(this.#trigger, 'keydown', this.#handleTriggerKeydown);
		Event.bind(this.#valueSlot, 'keydown', this.#handleValueKeydown);

		this.#renderValueControl();
		this.#syncTrigger();
	}

	getElement(): HTMLElement
	{
		return this.#root;
	}

	getCondition(): RuleConditionDto
	{
		return { type: this.#type.type, value: this.#readValue() };
	}

	getTypeTitle(): string
	{
		return this.#type.title;
	}

	setKey(ruleKey: string, position: number): void
	{
		this.#ruleKey = ruleKey;
		this.#position = position;
		this.#applyTestIds();
	}

	focus(): void
	{
		this.#trigger.focus();
	}

	focusValue(): void
	{
		if (this.#checkbox)
		{
			this.#valueSlot.querySelector('input')?.focus();

			return;
		}

		this.#input?.focus();
	}

	getRemoveButtonNode(): HTMLElement
	{
		return this.#removeButton.getContainer();
	}

	/**
	 * The only condition of a rule is emptied instead of being taken out: a rule with no conditions
	 * cannot be saved anyway, and a row that disappears moves everything under it.
	 */
	clearValue(): void
	{
		if (this.#isBooleanValue())
		{
			this.#value = '';
			this.#checkbox?.setChecked(false).setIndeterminate(true);
			this.#syncBoolState();
		}
		else
		{
			this.#value = '';
			this.#input?.setValue('');
		}

		this.clearError();
		this.#onChange();
	}

	/**
	 * The cross of the only condition empties it rather than removing the row, so its name says that
	 * and not the other thing.
	 */
	setRemoveMode(isClear: boolean): void
	{
		const phraseId = isClear
			? 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_CLEAR'
			: 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_REMOVE';

		Dom.attr(this.#removeButton.getContainer(), 'aria-label', Loc.getMessage(phraseId) ?? '');
	}

	/**
	 * Nothing has been filled in here, including a boolean cleared by the user.
	 */
	isBlank(): boolean
	{
		return this.#readValue() === '';
	}

	/**
	 * The slot where both the client check and the server answer about this very condition land.
	 * The message is about the value the row carries.
	 */
	setError(message: string): void
	{
		this.#showError(message, this.#valueControl());
	}

	/**
	 * The same slot, for a message about the chosen type rather than the value: the trigger is the
	 * control the user has to act on, so it is the one marked and described.
	 */
	setTypeError(message: string): void
	{
		this.#showError(message, this.#trigger);
	}

	clearError(): void
	{
		this.#showError('', null);
	}

	destroy(): void
	{
		this.#menu?.destroy();
		this.#menu = null;
		this.#checkbox?.destroy();
		this.#checkbox = null;
		Dom.remove(this.#root);
	}

	#handleTriggerClick = (): void => {
		this.#openMenu();
	};

	#handleTriggerKeydown = (event: KeyboardEvent): void => {
		// Enter and Space reach the button as a click on their own; arrows are the menu's other opening keys.
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
		{
			event.preventDefault();
			this.#openMenu();
		}
	};

	/**
	 * The form around the constructor submits on Enter, and inside a rule the key means the next
	 * condition instead.
	 */
	#handleValueKeydown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter' || event.target !== this.#valueControl())
		{
			return;
		}

		event.preventDefault();
		this.#onEnter(this);
	};

	#openMenu(): void
	{
		if (this.#menu === null)
		{
			this.#menu = new Menu({
				bindElement: this.#trigger,
				items: this.#buildMenuItems(),
				// The menu option types declare every field required, so a partial set needs the cast.
			} as unknown as MenuOptions);
		}
		else
		{
			this.#menu.updateItems(this.#buildMenuItems());
		}

		this.#menu.show(this.#trigger);
	}

	#buildMenuItems(): MenuItemOptions[]
	{
		return this.#types.map((type: RuleConditionTypeDto): MenuItemOptions => ({
			id: type.type,
			title: type.title,
			// A boolean makes the item a menuitemcheckbox, so the current choice travels in aria-checked.
			isSelected: type.type === this.#type.type,
			dataset: { testid: `label-form-condition-type-option-${type.type}` },
			onClick: (): void => this.#selectType(type),
			// The menu option types declare every field required, so a partial set needs the cast.
		} as unknown as MenuItemOptions));
	}

	#selectType(type: RuleConditionTypeDto): void
	{
		if (type.type === this.#type.type)
		{
			return;
		}

		const wasBoolean = this.#isBooleanValue();
		const keptValue = this.#readValue();

		this.#type = type;
		this.#value = keptValue;

		// Crossing the boolean border makes the kept value meaningless in the new control.
		if (wasBoolean !== this.#isBooleanValue())
		{
			this.#value = this.#isBooleanValue() ? BOOL_YES : '';
		}

		this.#renderValueControl();
		this.#syncTrigger();
		this.clearError();
		this.#onChange();
	}

	#renderValueControl(): void
	{
		this.#checkbox?.destroy();
		this.#checkbox = null;
		this.#boolState = null;
		this.#input = null;
		Dom.clean(this.#valueSlot);
		this.#syncHint();

		if (this.#isBooleanValue())
		{
			this.#renderBooleanControl();
		}
		else
		{
			this.#input = new Input({
				value: this.#value,
				placeholder: this.#placeholder(),
				ariaLabel: this.#valueAriaLabel(),
				onInput: (): void => {
					this.clearError();
					this.#onChange();
				},
			});

			Dom.append(this.#input.render(), this.#valueSlot);
			this.#applyTestIds();
		}

		// The control the descriptions belong to has just been replaced, so they are hung on the new one.
		this.#syncDescriptions();
	}

	/**
	 * What the name of the condition does not say - the sender domain covering its subdomains, for
	 * one. The line comes from the registry rather than from the kind of the value: only the registry
	 * knows which check does what.
	 */
	#syncHint(): void
	{
		this.#hintElement.textContent = this.#type.hint ?? '';
	}

	#renderBooleanControl(): void
	{
		this.#boolState = Tag.render`<span class="mail-label-rule-condition__bool-state" aria-hidden="true"></span>`;
		this.#checkbox = new Checkbox({
			checked: this.#value === BOOL_YES,
			indeterminate: this.#value === '',
			attributes: {
				'aria-label': this.#valueAriaLabel(),
			},
			onChange: (state: { checked: boolean }): void => {
				this.#value = state.checked ? BOOL_YES : BOOL_NO;
				this.#syncBoolState();
				this.clearError();
				this.#onChange();
			},
		});

		Dom.append(
			Tag.render`
				<div class="mail-label-rule-condition__bool">
					${this.#checkbox.render()}
					${this.#boolState}
				</div>
			`,
			this.#valueSlot,
		);

		this.#syncBoolState();
		this.#applyTestIds();
	}

	#syncBoolState(): void
	{
		if (!this.#boolState)
		{
			return;
		}

		if (this.#value === '')
		{
			this.#boolState.textContent = '';

			return;
		}

		const phraseId = this.#value === BOOL_YES
			? 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_BOOL_YES'
			: 'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_BOOL_NO';

		this.#boolState.textContent = Loc.getMessage(phraseId) ?? '';
	}

	#syncTrigger(): void
	{
		this.#triggerValue.textContent = this.#type.title;
		Dom.attr(this.#trigger, {
			'aria-label': Loc.getMessage(
				'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_TYPE_ARIA',
				{ '#TYPE#': this.#type.title },
			),
		});
	}

	#readValue(): string
	{
		if (this.#isBooleanValue())
		{
			return this.#value;
		}

		return (this.#input?.getValue() ?? this.#value).trim();
	}

	#isBooleanValue(): boolean
	{
		return this.#type.valueType === 'bool';
	}

	#placeholder(): string
	{
		switch (this.#type.valueType)
		{
			case 'email':
				return Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_EMAIL') ?? '';
			case 'domain':
				return Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_DOMAIN') ?? '';
			case 'string':
				return Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_STRING') ?? '';
			// A value kind the client does not know yet still gets an editable field instead of nothing.
			default:
				return Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_PLACEHOLDER_DEFAULT') ?? '';
		}
	}

	#valueAriaLabel(): string
	{
		return Loc.getMessage(
			'MAIL_LABEL_FORM_CONTROLS_RULE_CONDITION_VALUE_ARIA',
			{ '#TYPE#': this.#type.title },
		) ?? '';
	}

	/**
	 * Rows are addressed inside the key of their rule, so the stamps follow every reorder and every
	 * change of that key.
	 */
	#applyTestIds(): void
	{
		Dom.attr(this.#root, 'data-testid', this.#testId(null));
		Dom.attr(this.#trigger, 'data-testid', this.#testId('type'));
		Dom.attr(this.#hintElement, 'data-testid', this.#testId('hint'));
		Dom.attr(this.#errorElement, 'data-testid', this.#testId('error'));
		Dom.attr(this.#removeButton.getContainer(), 'data-testid', this.#testId('remove'));
		if (this.#boolState)
		{
			Dom.attr(this.#boolState, 'data-testid', this.#testId('bool-state'));
		}

		// A design system control hands out its wrapper, so the stamp lands there and not on the input.
		const valueTestId = this.#testId(this.#checkbox ? 'bool' : 'value');
		const valueNode: HTMLElement | null = this.#checkbox
			? this.#valueSlot.querySelector('input')
			: (this.#valueSlot.firstElementChild as HTMLElement | null);

		if (valueNode)
		{
			Dom.attr(valueNode, 'data-testid', valueTestId);
		}
	}

	#testId(element: string | null): string
	{
		const base = `label-form-condition-${this.#ruleKey}-${this.#position}`;

		return element === null ? base : `${base}-${element}`;
	}

	/**
	 * A screen reader learns about the error from the control itself, so the mark follows it: the
	 * previous one is released before the next one is marked.
	 */
	#showError(message: string, control: HTMLElement | null): void
	{
		this.#errorElement.textContent = message;
		Dom.toggleClass(this.#root, '--error', message !== '');

		if (this.#invalidControl)
		{
			Dom.attr(this.#invalidControl, 'aria-invalid', null);
		}

		this.#invalidControl = message === '' ? null : control;

		if (this.#invalidControl)
		{
			Dom.attr(this.#invalidControl, 'aria-invalid', 'true');
		}

		this.#syncDescriptions();
	}

	/**
	 * Both lines under the row are read out of the control they belong to. The hint describes the value
	 * and stays while the type asks for it; the error describes whichever control was marked, and only
	 * while it is marked, so the pair is rebuilt rather than added to.
	 */
	#syncDescriptions(): void
	{
		const value = this.#valueControl();
		if (value)
		{
			const described = [
				this.#hintElement.textContent === '' ? '' : `${this.#id}-hint`,
				this.#invalidControl === value ? `${this.#id}-error` : '',
			].filter((id: string): boolean => id !== '');

			Dom.attr(value, 'aria-describedby', described.length > 0 ? described.join(' ') : null);
		}

		Dom.attr(
			this.#trigger,
			'aria-describedby',
			this.#invalidControl === this.#trigger ? `${this.#id}-error` : null,
		);
	}

	#valueControl(): HTMLElement | null
	{
		return this.#valueSlot.querySelector<HTMLElement>('input, textarea');
	}

	#resolveType(code: string | null): RuleConditionTypeDto
	{
		const known = this.#types.find((type: RuleConditionTypeDto): boolean => type.type === code);
		if (known)
		{
			return known;
		}

		if (Type.isStringFilled(code))
		{
			// A saved condition of a type the catalog no longer lists stays visible and editable.
			const unknown: RuleConditionTypeDto = { type: code, valueType: 'string', title: code, hint: '' };
			this.#types = [unknown, ...this.#types];

			return unknown;
		}

		return this.#types[0];
	}

	#initialValue(value: string | null): string
	{
		if (this.#type.valueType === 'bool')
		{
			return value === BOOL_NO ? BOOL_NO : BOOL_YES;
		}

		return value ?? '';
	}
}

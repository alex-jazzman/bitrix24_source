import { Type, Tag, Dom, Event, Loc } from 'main.core';
import 'ui.hint';
import { Icon, Outline } from 'ui.icon-set.api.core';
import { ChipDesign, Chip, type ChipOptions } from 'ui.system.chip';

import { InputSize, InputDesign, CLICKABLE_KEYS, type InputResize } from './const';

import { getChipSize } from './chip-size';
import { copyText } from './clipboard';

import './input.css';

export type InputClickHandler = (event: MouseEvent | KeyboardEvent) => void;
export type InputFocusHandler = (event: FocusEvent) => void;
export type InputInputHandler = (event: InputEvent) => void;
export type InputMouseHandler = (event: MouseEvent) => void;
export type InputChipClickHandler = (chip: ChipOptions, event: MouseEvent | KeyboardEvent) => void;
export type InputChipClearHandler = (chip: ChipOptions, event: MouseEvent) => void;

export type InputOptions = {
	value?: string;
	rowsQuantity?: number;
	resize?: InputResize;
	label?: string;
	labelInline?: boolean;
	placeholder?: string;
	type?: string;
	error?: string;
	size?: string;
	design?: string;
	icon?: string | null;
	chips?: ChipOptions[];
	center?: boolean;
	withSearch?: boolean;
	withClear?: boolean;
	dropdown?: boolean;
	clickable?: boolean;
	stretched?: boolean;
	active?: boolean;
	readonly?: boolean;
	dataTestId?: string;
	inputId?: string;
	errorId?: string;
	ariaLabel?: string;
	ariaDescribedBy?: string;
	copyable?: boolean;
	required?: boolean;
	onClick?: InputClickHandler;
	onFocus?: InputFocusHandler;
	onBlur?: InputFocusHandler;
	onInput?: InputInputHandler;
	onClear?: InputMouseHandler;
	onCopy?: InputMouseHandler;
	onChipClick?: InputChipClickHandler;
	onChipClear?: InputChipClearHandler;
};

export class Input
{
	#value: string = '';
	#rows: number = 1;
	#resize: InputResize = 'both';
	#label: string = '';
	#labelInline: boolean = false;
	#placeholder: string = '';
	#type: string = 'text';
	#error: string = '';
	#size: InputSize = InputSize.Lg;
	#design: InputDesign = InputDesign.Grey;
	#icon: string | null = null;
	#chips: ChipOptions[] = [];
	#center: boolean = false;
	#withSearch: boolean = false;
	#withClear: boolean = false;
	#dropdown: boolean = false;
	#clickable: boolean = false;
	#stretched: boolean = false;
	#active: boolean = false;
	#readonly: boolean = false;
	#copyable: boolean = false;
	#required: boolean = false;
	#passwordVisible: boolean = false;
	#passwordToggleIcon: string = Outline.OBSERVER;
	#dataTestId: string = '';
	#inputId: string | undefined;
	#errorId: string | undefined;
	#ariaLabel: string = '';
	#ariaDescribedBy: string | undefined;

	#onClick: InputClickHandler | null = null;
	#onFocus: InputFocusHandler | null = null;
	#onBlur: InputFocusHandler | null = null;
	#onInput: InputInputHandler | null = null;
	#onClear: InputMouseHandler | null = null;
	#onCopy: InputMouseHandler | null = null;
	#onChipClick: InputChipClickHandler | null = null;
	#onChipClear: InputChipClearHandler | null = null;

	#wrapper: HTMLElement | null = null;
	#labelElement: HTMLElement | null = null;
	#containerElement: HTMLElement | null = null;
	#inputElement: HTMLInputElement | HTMLTextAreaElement | null = null;
	#errorElement: HTMLElement | null = null;
	#iconElement: HTMLElement | null = null;
	#clearElement: HTMLElement | null = null;
	#searchElement: HTMLElement | null = null;
	#dropdownElement: HTMLElement | null = null;
	#passwordToggleElement: HTMLElement | null = null;
	#copyElement: HTMLElement | null = null;
	#requiredElement: HTMLElement | null = null;
	#chipsInstances: Chip[] = [];
	#chipsContainer: HTMLElement | null = null;
	#focused: boolean = false;

	constructor(options: InputOptions = {})
	{
		this.#applyOptions(options);
	}

	#applyOptions(options: InputOptions): void
	{
		this.#value = options.value ?? '';
		this.#rows = options.rowsQuantity ?? 1;
		this.#resize = options.resize ?? 'both';
		this.#label = options.label ?? '';
		this.#labelInline = options.labelInline === true;
		this.#placeholder = options.placeholder ?? '';
		this.#type = options.type ?? 'text';
		this.#error = options.error ?? '';
		this.#size = (options.size ?? InputSize.Lg) as InputSize;
		this.#design = (options.design ?? InputDesign.Grey) as InputDesign;
		this.#icon = options.icon ?? null;
		this.#chips = Array.isArray(options.chips) ? [...options.chips] : [];
		this.#center = options.center === true;
		this.#withSearch = options.withSearch === true;
		this.#withClear = options.withClear === true;
		this.#dropdown = options.dropdown === true;
		this.#clickable = options.clickable === true;
		this.#stretched = options.stretched === true;
		this.#active = options.active === true;
		this.#readonly = options.readonly === true;
		this.#copyable = options.copyable === true;
		this.#required = options.required === true;
		this.#dataTestId = options.dataTestId ?? '';
		this.#inputId = options.inputId;
		this.#errorId = options.errorId;
		this.#ariaLabel = options.ariaLabel ?? '';
		this.#ariaDescribedBy = options.ariaDescribedBy;

		this.#onClick = options.onClick ?? null;
		this.#onFocus = options.onFocus ?? null;
		this.#onBlur = options.onBlur ?? null;
		this.#onInput = options.onInput ?? null;
		this.#onClear = options.onClear ?? null;
		this.#onCopy = options.onCopy ?? null;
		this.#onChipClick = options.onChipClick ?? null;
		this.#onChipClear = options.onChipClear ?? null;
	}

	render(): HTMLElement
	{
		if (this.#wrapper)
		{
			return this.#wrapper;
		}

		this.#containerElement = Tag.render`
			<div class="ui-system-input-container">
				${this.#renderChips()}
				${this.#renderIcon()}
				${this.#renderInput()}
				${this.#renderPasswordToggle()}
				${this.#renderCopyButton()}
				${this.#renderSearchIcon()}
				${this.#renderClearIcon()}
				${this.#renderDropdownIcon()}
			</div>
		`;

		const wrapper: HTMLElement = Tag.render`
			<div class="ui-system-input ${this.#getWrapperClasses()}">
				${this.#renderLabel()}
				${this.#containerElement}
				${this.#renderError()}
			</div>
		`;
		this.#wrapper = wrapper;

		this.#bindEvents();

		if (this.#active && !this.#clickable)
		{
			this.focus();
		}

		return wrapper;
	}

	setValue(value: string): void
	{
		this.#value = value ?? '';

		if (this.#inputElement)
		{
			this.#inputElement.value = this.#value;
		}
	}

	getValue(): string
	{
		return this.#value;
	}

	setLabel(value: string): void
	{
		this.#label = value ?? '';

		if (this.#labelElement)
		{
			this.#labelElement.textContent = this.#label;

			if (this.#requiredElement)
			{
				Dom.append(this.#requiredElement, this.#labelElement);
			}
		}
	}

	getLabel(): string
	{
		return this.#label;
	}

	setAriaLabel(value: string): void
	{
		this.#ariaLabel = value ?? '';

		if (this.#inputElement)
		{
			if (this.#ariaLabel)
			{
				Dom.attr(this.#inputElement, { 'aria-label': this.#ariaLabel });
			}
			else
			{
				this.#inputElement.removeAttribute('aria-label');
			}
		}
	}

	getAriaLabel(): string
	{
		return this.#ariaLabel;
	}

	setPlaceholder(value: string): void
	{
		this.#placeholder = value ?? '';

		if (this.#inputElement)
		{
			this.#inputElement.placeholder = this.#placeholder;
		}

		if (this.#inputElement instanceof HTMLInputElement)
		{
			Dom.style(this.#inputElement, '--placeholder-length', `${this.#placeholder.length}ch`);
		}
	}

	getPlaceholder(): string
	{
		return this.#placeholder;
	}

	setType(value: string): void
	{
		this.#type = value;
		this.#passwordVisible = false;

		// A textarea has a read-only type.
		if (this.#inputElement instanceof HTMLInputElement)
		{
			this.#inputElement.type = value;
		}

		this.#updatePasswordToggle();
	}

	getType(): string
	{
		return this.#type;
	}

	setError(value: string): void
	{
		this.#error = value ?? '';

		if (this.#errorElement)
		{
			this.#errorElement.textContent = this.#error;
			this.#errorElement.setAttribute('title', this.#error);
		}

		this.#updateClasses();
		this.#updateAriaInvalid();
	}

	getError(): string
	{
		return this.#error;
	}

	setSize(value: string): void
	{
		this.#size = value as InputSize;
		this.#updateClasses();

		const chipSize = this.#getChipSize();
		this.#chipsInstances.forEach((chip) => chip.setSize(chipSize));
	}

	getSize(): string
	{
		return this.#size;
	}

	setDesign(value: string): void
	{
		this.#design = value as InputDesign;
		this.#updateClasses();
		this.#updateChipsDesign();

		const disabled = this.#isDisabled();
		[this.#inputElement, this.#copyElement, this.#passwordToggleElement].forEach((element) => {
			element?.toggleAttribute('disabled', disabled);
		});
		this.#setShown(this.#errorElement, !disabled);
	}

	getDesign(): string
	{
		return this.#design;
	}

	setIcon(value: string | null): void
	{
		this.#icon = value;
		this.#updateIcon();
	}

	getIcon(): string | null
	{
		return this.#icon;
	}

	setWithSearch(value: boolean): void
	{
		this.#withSearch = value === true;
		this.#updateRightIconElement(this.#searchElement, this.#withSearch);
	}

	getWithSearch(): boolean
	{
		return this.#withSearch;
	}

	getWithClear(): boolean
	{
		return this.#withClear;
	}

	setWithClear(value: boolean): void
	{
		this.#withClear = value === true;
		this.#updateRightIconElement(this.#clearElement, this.#withClear);
	}

	isDropdown(): boolean
	{
		return this.#dropdown;
	}

	setDropdown(value: boolean): void
	{
		this.#dropdown = value === true;
		this.#updateRightIconElement(this.#dropdownElement, this.#dropdown);
		this.#updateClasses();
	}

	isCopyable(): boolean
	{
		return this.#copyable;
	}

	setCopyable(value: boolean = true): void
	{
		this.#copyable = value === true;

		this.#setShown(this.#copyElement, this.#copyable);
	}

	isFocused(): boolean
	{
		return this.#focused;
	}

	isReadonly(): boolean
	{
		return this.#readonly;
	}

	setReadonly(value: boolean): void
	{
		this.#readonly = value === true;
		this.#updateClasses();

		if (this.#inputElement)
		{
			if (this.#readonly || this.#clickable)
			{
				Dom.attr(this.#inputElement, { readonly: '' });
			}
			else
			{
				this.#inputElement.removeAttribute('readonly');
			}
		}
	}

	setFocused(value: boolean): void
	{
		this.#focused = value === true;
		this.#updateClasses();
	}

	isLabelInline(): boolean
	{
		return this.#labelInline;
	}

	setLabelInline(value: boolean): void
	{
		this.#labelInline = value === true;

		if (this.#labelInline)
		{
			Dom.addClass(this.#labelElement, '--inline');
		}
		else
		{
			Dom.removeClass(this.#labelElement, '--inline');
		}
	}

	isRequired(): boolean
	{
		return this.#required;
	}

	setRequired(value: boolean): void
	{
		this.#required = value === true;

		this.#setShown(this.#requiredElement, this.#required);
	}

	addChip(chipOptions: ChipOptions): void
	{
		this.#chips.push(chipOptions);
		this.#updateChips();
		this.#updateClasses();
	}

	removeChip(chipOptions: ChipOptions): void
	{
		this.#chips = this.#chips.filter((item) => item !== chipOptions);
		this.#updateChips();
		this.#updateClasses();
	}

	removeChips(): void
	{
		this.#chips = [];
		this.#updateChips();
		this.#updateClasses();
	}

	getChips(): Array<Chip>
	{
		return this.#chipsInstances;
	}

	#updateClasses(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		this.#wrapper.className = `ui-system-input ${this.#getWrapperClasses()}`;
	}

	#renderLabel(): HTMLElement
	{
		this.#requiredElement = Tag.render`
			<span class="ui-system-input-label-required" ${this.#required ? '' : 'hidden'}>*</span>
		`;

		const element: HTMLElement = Tag.render`
			<div class="ui-system-input-label ${this.#labelInline ? '--inline' : ''}"></div>
		`;
		element.textContent = this.#label ?? '';
		Dom.append(this.#requiredElement, element);
		this.#labelElement = element;

		return element;
	}

	#renderChips(): HTMLElement
	{
		const element: HTMLElement = Tag.render`<div class="ui-system-input-chips"></div>`;
		this.#chipsContainer = element;
		this.#updateChips();

		return element;
	}

	#updateChips(): void
	{
		this.#chipsInstances = [];

		// Without a rendered field the chips are created all the same: getChips() returns them before render().
		if (this.#chipsContainer)
		{
			Dom.clean(this.#chipsContainer);
		}

		if (this.#chips && this.#chips.length > 0)
		{
			this.#chips.forEach((chipOptions) => {
				const chip = new Chip({
					...chipOptions,
					size: this.#getChipSize(),
					design: this.#getChipDesign(chipOptions),
					onClick: (event) => {
						chipOptions.onClick?.(event);
						this.#onChipClick?.(chipOptions, event);
					},
					onClear: (event) => {
						chipOptions.onClear?.(event);
						this.#onChipClear?.(chipOptions, event);
					},
				});

				if (this.#chipsContainer)
				{
					const chipWrapper = Tag.render`<div class="ui-system-input-chip">${chip.render()}</div>`;
					Dom.append(chipWrapper, this.#chipsContainer);
				}

				this.#chipsInstances.push(chip);
			});
		}
	}

	// Keeps the chip instances that getChips() handed out, as setSize() does.
	#updateChipsDesign(): void
	{
		if (this.#chipsInstances.length !== this.#chips.length)
		{
			this.#updateChips();

			return;
		}

		this.#chipsInstances.forEach((chip, index) => {
			chip.setDesign(this.#getChipDesign(this.#chips[index]));
		});
	}

	#getChipDesign(chipOptions: ChipOptions): string
	{
		return this.#isDisabled() ? ChipDesign.Disabled : (chipOptions.design ?? ChipDesign.Outline);
	}

	#renderIcon(): HTMLElement
	{
		const element: HTMLElement = Tag.render`<div class="ui-system-input-icon"></div>`;
		this.#iconElement = element;
		this.#updateIcon();

		return element;
	}

	#updateIcon(): void
	{
		if (!this.#iconElement)
		{
			return;
		}

		this.#iconElement.className = this.#icon
			? `ui-system-input-icon ui-icon-set --${this.#icon}`
			: 'ui-system-input-icon'
		;
		this.#setShown(this.#iconElement, Boolean(this.#icon));
	}

	#renderPasswordToggle(): HTMLElement
	{
		const isPassword = this.#hasPasswordToggle();
		const icon = new Icon({ icon: Outline.OBSERVER });
		this.#passwordToggleIcon = Outline.OBSERVER;

		const element: HTMLElement = Tag.render`
			<button
				type="button"
				tabindex="0"
				class="ui-system-input-action-btn"
				aria-label="${Loc.getMessage('UI_SYSTEM_INPUT_SHOW_PASSWORD_ARIA')}"
				${isPassword ? '' : 'hidden'}
				${this.#isDisabled() ? 'disabled' : ''}
			>
				${icon.render()}
			</button>
		`;
		this.#passwordToggleElement = element;

		return element;
	}

	#updatePasswordToggle(): void
	{
		if (!this.#passwordToggleElement)
		{
			return;
		}

		this.#setShown(this.#passwordToggleElement, this.#hasPasswordToggle());

		Dom.attr(this.#passwordToggleElement, {
			'aria-label': this.#passwordVisible
				? Loc.getMessage('UI_SYSTEM_INPUT_HIDE_PASSWORD_ARIA')
				: Loc.getMessage('UI_SYSTEM_INPUT_SHOW_PASSWORD_ARIA'),
		});

		const nextIcon = this.#passwordVisible ? Outline.CROSSED_EYE : Outline.OBSERVER;
		if (nextIcon !== this.#passwordToggleIcon)
		{
			this.#passwordToggleIcon = nextIcon;
			Dom.clean(this.#passwordToggleElement);
			new Icon({ icon: nextIcon }).renderTo(this.#passwordToggleElement);
		}
	}

	#renderCopyButton(): HTMLElement
	{
		const icon = new Icon({ icon: Outline.COPY });

		const element: HTMLElement = Tag.render`
			<button
				type="button"
				tabindex="0"
				class="ui-system-input-action-btn"
				aria-label="${Loc.getMessage('UI_SYSTEM_INPUT_COPY_TO_CLIPBOARD_ARIA')}"
				${this.#copyable ? '' : 'hidden'}
				${this.#isDisabled() ? 'disabled' : ''}
			>
				${icon.render()}
			</button>
		`;
		this.#copyElement = element;

		return element;
	}

	#renderSearchIcon(): HTMLElement
	{
		const element: HTMLElement = Tag.render`<div class="ui-system-input-cross --${Outline.SEARCH}"></div>`;
		this.#searchElement = element;
		this.#updateRightIconElement(element, this.#withSearch);

		return element;
	}

	#renderClearIcon(): HTMLElement
	{
		const icon = new Icon({ icon: Outline.CROSS_L });
		const element: HTMLElement = Tag.render`<div class="ui-system-input-cross --clear">${icon.render()}</div>`;
		this.#clearElement = element;
		this.#updateRightIconElement(element, this.#withClear);

		return element;
	}

	#renderDropdownIcon(): HTMLElement
	{
		const element: HTMLElement = Tag.render`
			<div class="ui-system-input-dropdown --${Outline.CHEVRON_DOWN_L}"></div>
		`;
		this.#dropdownElement = element;
		this.#updateRightIconElement(element, this.#dropdown);

		return element;
	}

	#updateRightIconElement(iconElement: HTMLElement | null, isShow: boolean): void
	{
		if (!iconElement)
		{
			return;
		}

		if (isShow)
		{
			Dom.addClass(iconElement, 'ui-icon-set');
		}
		else
		{
			Dom.removeClass(iconElement, 'ui-icon-set');
		}

		this.#setShown(iconElement, isShow);
	}

	#setShown(element: HTMLElement | null, isShown: boolean): void
	{
		element?.toggleAttribute('hidden', !isShown);
	}

	#renderInput(): HTMLElement
	{
		const disabled = this.#isDisabled() ? 'disabled' : '';
		const readonly = this.#readonly || this.#clickable ? 'readonly' : '';
		const element: HTMLInputElement | HTMLTextAreaElement = this.#isMultiline()
			? Tag.render`
				<textarea
					class="ui-system-input-value --multi"
					style="resize: ${this.#resize};"
					${disabled}
					${readonly}
					rows="${this.#rows}"
				></textarea>
			`
			: Tag.render`
				<input
					class="ui-system-input-value"
					style="--placeholder-length: ${this.#placeholder.length}ch;"
					${disabled}
					${readonly}
				/>
			`
		;

		if (element instanceof HTMLInputElement)
		{
			element.type = this.#type;
		}

		if (this.#dataTestId)
		{
			element.setAttribute('data-testid', this.#dataTestId);
		}

		// Text goes through DOM properties, so markup and quotes in it stay plain text.
		element.placeholder = this.#placeholder;
		element.defaultValue = this.#value;

		if (this.#ariaLabel)
		{
			element.setAttribute('aria-label', this.#ariaLabel);
		}

		Dom.attr(element, {
			id: this.#inputId || null,
			'aria-describedby': this.#ariaDescribedBy || null,
		});
		this.#inputElement = element;
		this.#updateAriaInvalid();

		return element;
	}

	#renderError(): HTMLElement
	{
		const element: HTMLElement = Tag.render`
			<div ${this.#isDisabled() ? 'hidden' : ''} class="ui-system-input-label --error"></div>
		`;
		element.textContent = this.#error;
		element.setAttribute('title', this.#error);
		Dom.attr(element, 'id', this.#errorId || null);
		this.#errorElement = element;

		return element;
	}

	#updateAriaInvalid(): void
	{
		Dom.attr(this.#inputElement, 'aria-invalid', Type.isStringFilled(this.#error) ? 'true' : null);
	}

	#bindEvents(): void
	{
		if (!this.#wrapper || !this.#containerElement)
		{
			return;
		}

		Event.bind(this.#containerElement, 'click', this.#handleContainerClick.bind(this));

		if (this.#inputElement)
		{
			Event.bind(this.#inputElement, 'input', (event) => this.#handleInput(event as InputEvent));
			Event.bind(this.#inputElement, 'focus', this.#handleFocus.bind(this));
			Event.bind(this.#inputElement, 'keydown', this.#handleKeydown.bind(this));
			Event.bind(this.#inputElement, 'blur', this.#handleBlur.bind(this));
		}

		if (this.#clearElement)
		{
			Event.bind(this.#clearElement, 'click', this.#handleClear.bind(this));
		}

		if (this.#passwordToggleElement)
		{
			Event.bind(this.#passwordToggleElement, 'click', this.#handlePasswordToggle.bind(this));
		}

		if (this.#copyElement)
		{
			Event.bind(this.#copyElement, 'click', this.#handleCopy.bind(this));
		}
	}

	#handleContainerClick(event: MouseEvent): void
	{
		if (!this.#clickable && this.#inputElement)
		{
			this.#inputElement.focus();
		}

		this.#onClick?.(event);
	}

	#handleInput(event: InputEvent): void
	{
		if (!this.#inputElement)
		{
			return;
		}

		this.#value = this.#inputElement.value;
		this.#onInput?.(event);
	}

	#handleKeydown(event: KeyboardEvent): void
	{
		if (!this.#clickable || this.#isDisabled() || !CLICKABLE_KEYS.has(event.key))
		{
			return;
		}

		event.preventDefault();
		this.#onClick?.(event);
	}

	#handleFocus(event: FocusEvent): void
	{
		if (this.#clickable)
		{
			return;
		}

		this.#focused = true;
		Dom.addClass(this.#wrapper, '--active');

		this.#onFocus?.(event);
	}

	#handleBlur(event: FocusEvent): void
	{
		this.#focused = false;
		if (!this.#active)
		{
			Dom.removeClass(this.#wrapper, '--active');
		}

		this.#onBlur?.(event);
	}

	#handleClear(event: MouseEvent): void
	{
		event.stopPropagation();
		this.setValue('');
		this.#onClear?.(event);
	}

	#handlePasswordToggle(event: MouseEvent): void
	{
		event.stopPropagation();
		this.#passwordVisible = !this.#passwordVisible;

		if (this.#inputElement instanceof HTMLInputElement)
		{
			this.#inputElement.type = this.#passwordVisible ? 'text' : 'password';
		}

		this.#updatePasswordToggle();
	}

	#handleCopy(event: MouseEvent): void
	{
		event.stopPropagation();

		if (!this.#value)
		{
			this.#onCopy?.(event);

			return;
		}

		// The timer hides the hint of this button: destroy() drops the reference, and hide(null) closes any hint.
		const button = this.#copyElement;
		const showHint = () => {
			if (this.#copyElement === button)
			{
				BX.UI.Hint.show(button, Loc.getMessage('UI_SYSTEM_INPUT_COPIED'));
				setTimeout(() => {
					BX.UI.Hint.hide(button);
				}, 1500);
			}
		};

		copyText(this.#value, showHint);

		this.#onCopy?.(event);
	}

	#getWrapperClasses(): string
	{
		return [
			`--${this.#design}`,
			`--${this.#size}`,
			this.#center ? '--center' : '',
			this.#chips.length > 0 ? '--with-chips' : '',
			this.#isMultiline() ? '--multi' : '',
			this.#clickable ? '--clickable' : '',
			this.#dropdown ? '--dropdown' : '',
			this.#stretched ? '--stretched' : '',
			(this.#active || this.#focused) ? '--active' : '',
			this.#readonly ? '--readonly' : '',
			(this.#error && !this.#isDisabled()) ? '--error' : '',
		].filter(Boolean).join(' ');
	}

	#getChipSize(): string
	{
		return getChipSize(this.#size);
	}

	#isMultiline(): boolean
	{
		return this.#rows > 1;
	}

	// A textarea is never masked, so a multiline field has nothing to toggle.
	#hasPasswordToggle(): boolean
	{
		return this.#type === 'password' && !this.#isMultiline();
	}

	#isDisabled(): boolean
	{
		return this.#design === InputDesign.Disabled;
	}

	focus(): void
	{
		if (this.#inputElement && !this.#clickable)
		{
			this.#inputElement.focus({ preventScroll: true });

			// An email or number input has no selection, and setSelectionRange() throws on it.
			if (!Type.isFunction(this.#inputElement.setSelectionRange) || this.#inputElement.selectionStart === null)
			{
				return;
			}

			const length = this.#inputElement.value.length;
			this.#inputElement.setSelectionRange(length, length);
		}
	}

	blur(): void
	{
		this.#inputElement?.blur();
	}

	destroy(): void
	{
		if (!this.#wrapper)
		{
			return;
		}

		Event.unbindAll(this.#wrapper);

		if (this.#containerElement)
		{
			Event.unbindAll(this.#containerElement);
		}

		if (this.#inputElement)
		{
			Event.unbindAll(this.#inputElement);
		}

		if (this.#clearElement)
		{
			Event.unbindAll(this.#clearElement);
		}

		if (this.#passwordToggleElement)
		{
			Event.unbindAll(this.#passwordToggleElement);
		}

		if (this.#copyElement)
		{
			Event.unbindAll(this.#copyElement);
		}

		this.#chipsInstances.forEach((chip) => chip.destroy());
		this.#chipsInstances = [];
		this.#passwordVisible = false;
		// The blur handler is unbound above, so a field removed with the focus would stay focused.
		this.#focused = false;

		Dom.remove(this.#wrapper);

		this.#wrapper = null;
		this.#labelElement = null;
		this.#containerElement = null;
		this.#chipsContainer = null;
		this.#inputElement = null;
		this.#errorElement = null;
		this.#iconElement = null;
		this.#clearElement = null;
		this.#searchElement = null;
		this.#dropdownElement = null;
		this.#passwordToggleElement = null;
		this.#copyElement = null;
		this.#requiredElement = null;
	}
}

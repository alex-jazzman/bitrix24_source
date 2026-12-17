import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Popup } from 'main.popup';

import { DEFAULT_LABEL_COLOR, getLabelColorCodes, getLabelColorPhraseKey, resolveLabelColor } from 'mail.label.core';

import './css/color-select.css';

const COLORS_PER_ROW = 4;

export type ColorSelectOptions = {
	container: HTMLElement,
	value?: string,
};

export class ColorSelect
{
	#value: string;

	#root: HTMLElement;
	#trigger: HTMLElement;
	#swatch: HTMLElement;
	#valueElement: HTMLElement;
	#popup: Popup | null = null;
	#swatches: Map<string, HTMLElement> = new Map();
	// Where the keyboard stands right now: walking the palette must not repaint the label on the way.
	#focusedCode: string | null = null;

	constructor(options: ColorSelectOptions)
	{
		this.#value = Type.isStringFilled(options.value) && getLabelColorCodes().includes(options.value)
			? options.value
			: DEFAULT_LABEL_COLOR;

		this.#swatch = Tag.render`<span class="mail-label-color-select__swatch"></span>`;
		this.#valueElement = Tag.render`<span class="mail-label-color-select__value"></span>`;
		this.#trigger = Tag.render`
			<button
				type="button"
				class="mail-label-color-select__trigger"
				data-testid="label-form-color-trigger"
			>
				${this.#swatch}
				${this.#valueElement}
				<span class="mail-label-color-select__arrow" aria-hidden="true"></span>
			</button>
		`;
		this.#root = Tag.render`
			<div class="mail-label-color-select" data-testid="label-form-color">
				<span class="mail-label-color-select__label">
					${Text.encode(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_LABEL') ?? '')}
				</span>
				${this.#trigger}
			</div>
		`;

		this.#syncTrigger();

		Event.bind(this.#trigger, 'click', this.#handleTriggerClick);
		Event.bind(this.#trigger, 'keydown', this.#handleTriggerKeydown);

		Dom.append(this.#root, options.container);
	}

	getValue(): string
	{
		return this.#value;
	}

	/**
	 * The palette popup lives outside the container the widget was given, so nobody but the widget
	 * can take it off the screen.
	 */
	destroy(): void
	{
		this.#popup?.destroy();
		this.#popup = null;
		this.#swatches.clear();
		Dom.remove(this.#root);
	}

	#handleTriggerClick = (): void => {
		this.#openPalette();
	};

	#handleTriggerKeydown = (event: KeyboardEvent): void => {
		// Enter and Space reach the button as a click on their own; arrows are the menu's other opening keys.
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
		{
			event.preventDefault();
			this.#openPalette();
		}
	};

	#openPalette(): void
	{
		if (this.#popup === null)
		{
			this.#popup = new Popup({
				bindElement: this.#trigger,
				content: this.#renderGrid(),
				autoHide: true,
				closeByEsc: true,
				angle: false,
				offsetTop: 4,
				className: 'mail-label-color-palette-popup',
				events: {
					onAfterShow: (): void => {
						this.#focusedCode = this.#value;
						(this.#swatches.get(this.#value) ?? this.#swatches.values().next().value)?.focus();
					},
					onAfterClose: (): void => {
						this.#trigger.focus();
					},
				},
			});
		}

		this.#syncSwatches();
		this.#popup.show();
	}

	/**
	 * The palette reads as one field of colors rather than as a list of names: four to a row, the
	 * current one ringed. The name of every color stays on its button for those who do not go by hue.
	 */
	#renderGrid(): HTMLElement
	{
		const grid = Tag.render`
			<div
				class="mail-label-color-palette"
				role="radiogroup"
				aria-label="${Text.encode(Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_MENU_ARIA') ?? '')}"
			></div>
		`;

		this.#swatches.clear();
		for (const code of getLabelColorCodes())
		{
			const name = this.#colorName(code);
			const button = Tag.render`
				<button
					type="button"
					class="mail-label-color-palette__item"
					role="radio"
					title="${Text.encode(name)}"
					aria-label="${Text.encode(name)}"
					data-testid="label-form-color-option-${Text.encode(code)}"
					style="--mail-label-swatch: ${resolveLabelColor(code)}"
				></button>
			`;

			Event.bind(button, 'click', (): void => {
				this.#focusedCode = code;
				this.#select(code);
				this.#popup?.close();
			});
			Event.bind(button, 'keydown', (event: KeyboardEvent): void => this.#handleGridKeydown(event, code));

			this.#swatches.set(code, button);
			Dom.append(button, grid);
		}

		return grid;
	}

	#syncSwatches(): void
	{
		// Tab reaches the palette at one stop — where the keyboard left off, or at the current color.
		const stop = this.#focusedCode ?? this.#value;
		for (const [code, button] of this.#swatches)
		{
			const isSelected = code === this.#value;
			Dom.toggleClass(button, '--selected', isSelected);
			Dom.attr(button, {
				'aria-checked': isSelected ? 'true' : 'false',
				tabindex: code === stop ? '0' : '-1',
			});
		}
	}

	/**
	 * Arrows walk the grid the way it looks: left and right along the row, up and down across rows.
	 * Walking only moves the focus — the color is taken by Enter or Space, so the palette can be
	 * looked through without repainting the label at every step.
	 */
	#handleGridKeydown(event: KeyboardEvent, code: string): void
	{
		const step = {
			ArrowLeft: -1,
			ArrowRight: 1,
			ArrowUp: -COLORS_PER_ROW,
			ArrowDown: COLORS_PER_ROW,
		}[event.key];

		if (step === undefined)
		{
			return;
		}

		event.preventDefault();

		const codes = [...this.#swatches.keys()];
		const index = codes.indexOf(code) + step;
		// A step off the edge stays where it is: the first row has nothing above it, and jumping to
		// the far end instead would move the focus somewhere nobody aimed at.
		if (index < 0 || index >= codes.length)
		{
			return;
		}

		this.#focusedCode = codes[index];
		this.#syncSwatches();
		this.#swatches.get(this.#focusedCode)?.focus();
	}

	#select(code: string): void
	{
		if (code === this.#value)
		{
			return;
		}

		this.#value = code;
		this.#syncTrigger();

		LiveAnnouncer.announce(
			Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_ANNOUNCE', { '#COLOR#': this.#colorName(code) }) ?? '',
		);
	}

	#syncTrigger(): void
	{
		const name = this.#colorName(this.#value);

		Dom.style(this.#swatch, 'background-color', resolveLabelColor(this.#value));
		this.#valueElement.textContent = name;
		Dom.attr(this.#trigger, {
			'aria-label': Loc.getMessage('MAIL_LABEL_FORM_CONTROLS_COLOR_TRIGGER_ARIA', { '#COLOR#': name }),
		});
	}

	#colorName(code: string): string
	{
		return Loc.getMessage(getLabelColorPhraseKey(code)) ?? code;
	}
}

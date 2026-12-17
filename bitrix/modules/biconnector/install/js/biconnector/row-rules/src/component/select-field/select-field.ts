import { Dom, Event } from 'main.core';
import { Dialog, type DialogOptions, type Item } from 'ui.entity-selector';
import { Input, InputDesign } from 'ui.system.input';

export type SelectFieldOptions = {
	dialogOptions: Omit<DialogOptions, 'targetNode' | 'multiple'>,
	placeholder: string,
	labelId: string,
	dataTestId: string,
	readonly?: boolean,
};

const OPEN_KEYS: ReadonlySet<string> = new Set(['Enter', ' ', 'ArrowDown']);

/**
 * A field of one value: the chosen item shows as the text of a dropdown input, the list opens in a dialog.
 * A multiple selector with one tag looked like it took more values, so a single choice is a select.
 */
export class SelectField
{
	readonly #input: Input;
	readonly #dialog: Dialog;
	readonly #readonly: boolean;
	#locked: boolean = false;

	constructor(options: SelectFieldOptions)
	{
		this.#readonly = options.readonly === true;
		this.#input = new Input({
			placeholder: options.placeholder,
			dropdown: !this.#readonly,
			readonly: true,
			stretched: true,
			dataTestId: options.dataTestId,
			onClick: (): void => this.open(),
		});

		const events = options.dialogOptions.events ?? {};
		this.#dialog = new Dialog({
			...options.dialogOptions,
			targetNode: this.#input.render().querySelector('.ui-system-input-container') as HTMLElement,
			multiple: false,
			events: {
				...events,
				onLoad: (event): void => {
					this.#syncValue();
					events.onLoad?.(event);
				},
				'Item:onSelect': (event): void => {
					this.#syncValue();
					events['Item:onSelect']?.(event);
				},
				'Item:onDeselect': (event): void => {
					this.#syncValue();
					events['Item:onDeselect']?.(event);
				},
				onHide: (): void => {
					this.#setExpanded(false);
					this.getControl()?.focus();
				},
			},
		});

		// The title of a preselected item comes with the loaded dialog only.
		if ((options.dialogOptions.preselectedItems ?? []).length > 0)
		{
			this.#dialog.load();
		}

		this.#bindControl(options.labelId);
	}

	renderTo(container: HTMLElement): void
	{
		Dom.append(this.#input.render(), container);
	}

	open(): void
	{
		if (this.#readonly || this.#locked || this.#dialog.isOpen())
		{
			return;
		}

		this.#dialog.show();
		this.#setExpanded(true);
		// the popup of the dialog is made on the first show: only then is there a node to point to
		const popupId: string = this.#dialog.getPopup().getPopupContainer().id;
		if (popupId)
		{
			Dom.attr(this.getControl(), { 'aria-controls': popupId });
		}
	}

	getDialog(): Dialog
	{
		return this.#dialog;
	}

	getSelectedItem(): Item | null
	{
		return this.#dialog.getSelectedItems()[0] ?? null;
	}

	// The focusable node of the field, where the links to errors are set.
	getControl(): HTMLInputElement | null
	{
		return this.#input.render().querySelector<HTMLInputElement>('.ui-system-input-value');
	}

	getValue(): string
	{
		return this.#input.getValue();
	}

	isReadonly(): boolean
	{
		return this.#readonly;
	}

	isLocked(): boolean
	{
		return this.#locked;
	}

	lock(): void
	{
		this.#locked = true;
		this.#dialog.hide();
		this.#input.setDesign(InputDesign.Disabled);
	}

	unlock(): void
	{
		this.#locked = false;
		this.#input.setDesign(InputDesign.Grey);
	}

	destroy(): void
	{
		this.#dialog.destroy();
	}

	#bindControl(labelId: string): void
	{
		const control = this.getControl();
		if (control === null)
		{
			return;
		}

		// a readonly field opens nothing: it is a plain text box to assistive technologies
		Dom.attr(control, {
			'aria-labelledby': labelId,
			role: this.#readonly ? null : 'combobox',
			'aria-haspopup': this.#readonly ? null : 'dialog',
			'aria-expanded': this.#readonly ? null : 'false',
		});
		Event.bind(control, 'keydown', (event: KeyboardEvent): void => {
			if (OPEN_KEYS.has(event.key))
			{
				event.preventDefault();
				this.open();
			}
		});
	}

	#syncValue(): void
	{
		this.#input.setValue(String(this.getSelectedItem()?.getTitle() ?? ''));
	}

	#setExpanded(isExpanded: boolean): void
	{
		if (!this.#readonly)
		{
			Dom.attr(this.getControl(), { 'aria-expanded': isExpanded ? 'true' : 'false' });
		}
	}
}

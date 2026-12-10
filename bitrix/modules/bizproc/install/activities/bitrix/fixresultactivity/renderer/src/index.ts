import { ajax, Dom, Event, Reflection } from 'main.core';

type TypeValues = { [typeFieldName: string]: string };

type SelectorDialog = {
	deselectAll: () => void,
	destroy: () => void,
	getTagSelector: () => { getOuterContainer: () => HTMLElement } | null,
};
type SelectorDialogClass = { getById: (id: string) => SelectorDialog | null };

// Which row each value of a type shows; any other value, the empty one included, shows none.
const DEPENDENT_ROWS: { [typeFieldName: string]: { [typeValue: string]: string } } = {
	result_type: { 1: 'result_user', 2: 'result_item' },
	access_type: { 3: 'allowed_users' },
};

// The wrapper bizproc.fields puts around every control it draws. Such a field is written by the form
// alone, so its row is only hidden: the parse reads the fields of the current type anyway.
const FRAMEWORK_CONTROL_SELECTOR = '.bizproc-fields-control-wrap';

export class FixResultActivityRenderer
{
	#form: HTMLFormElement | null = null;
	#types: TypeValues = {};

	afterFormRender(form: HTMLFormElement): void
	{
		this.#form = form;
		this.#types = this.#readTypes();
		this.#updateVisibility();
		Event.bind(form, 'change', this.#handleChange);
	}

	destroy(): void
	{
		if (!this.#form)
		{
			return;
		}

		Event.unbind(this.#form, 'change', this.#handleChange);

		// The selector of the item leaves its dialog in the registry when the form goes away. A form drawn later
		// registers its own under the same id, so only the dialog whose selector sits in this form is freed.
		const dialog = this.#getResultItemDialog();
		const selectorNode = dialog?.getTagSelector()?.getOuterContainer();
		if (dialog && selectorNode && this.#form.contains(selectorNode))
		{
			dialog.destroy();
		}
	}

	#handleChange = (): void => {
		const previousTypes = this.#types;
		// Clearing the row of the item makes its selector send a change, which comes back here with the new types.
		this.#types = this.#readTypes();
		Object.entries(DEPENDENT_ROWS).forEach(([typeFieldName, rows]) => {
			const previousRow = rows[previousTypes[typeFieldName]];
			if (previousRow && this.#types[typeFieldName] !== previousTypes[typeFieldName])
			{
				this.#clearRow(this.#getRow(previousRow));
			}
		});

		this.#updateVisibility();
	};

	#readTypes(): TypeValues
	{
		const data = ajax.prepareForm(this.#form).data;

		return Object.fromEntries(
			Object.keys(DEPENDENT_ROWS).map((typeFieldName: string) => [typeFieldName, String(data[typeFieldName] ?? '')]),
		);
	}

	#updateVisibility(): void
	{
		Object.entries(DEPENDENT_ROWS).forEach(([typeFieldName, rows]) => {
			Object.entries(rows).forEach(([typeValue, fieldName]) => {
				const row = this.#getRow(fieldName);
				if (row)
				{
					Dom.style(row, 'display', this.#types[typeFieldName] === typeValue ? '' : 'none');
				}
			});
		});
	}

	#clearRow(row: HTMLElement | null): void
	{
		if (!row || row.querySelector(FRAMEWORK_CONTROL_SELECTOR))
		{
			return;
		}

		if (row === this.#getRow('result_item'))
		{
			// The selector keeps its choice in the dialog and writes its hidden input from it.
			this.#getResultItemDialog()?.deselectAll();
		}

		for (const control of row.querySelectorAll<HTMLInputElement>('input[name], textarea[name], select[name]'))
		{
			control.value = '';
			this.#notifyInput(control);
		}
	}

	#notifyInput(control: HTMLElement): void
	{
		control.dispatchEvent(new window.Event('input', { bubbles: true }));
	}

	#getResultItemDialog(): SelectorDialog | null
	{
		const dialogClass = Reflection.getClass('BX.UI.EntitySelector.Dialog') as SelectorDialogClass | null;

		return dialogClass?.getById('entityselector_result_item') ?? null;
	}

	#getRow(fieldName: string): HTMLElement | null
	{
		return this.#form?.querySelector(`#row_${fieldName}`) ?? null;
	}
}

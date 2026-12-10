import { Dom, Type, Tag } from 'main.core';
import { type OptionsField, type FieldValue } from '../process-types';
import { BaseField } from './base-field';
import { DialogStyle } from '../dialog';

export class CheckboxField extends BaseField
{
	type: OptionsField['type'] = 'checkbox';
	list: Record<string, string> = {};
	multiple: boolean = false;
	className: string = DialogStyle.ProcessOptionCheckbox;

	constructor(options: OptionsField)
	{
		super(options);

		if ('list' in options)
		{
			this.list = options.list ?? {};
		}
		this.multiple = Object.keys(this.list).length > 1;
		if (this.multiple)
		{
			this.className = DialogStyle.ProcessOptionMultiple;
			this.setValue(options.value ?? []);
		}
	}

	setValue(value: FieldValue | undefined)
	{
		if (this.multiple)
		{
			this.value = Type.isArray(value) ? value : [value as string];
		}
		else if (value === 'Y' || value === 'N' || value === null || value === undefined)
		{
			this.value = value === 'Y';
		}
		else
		{
			this.value = value;
		}

		if (this.field)
		{
			if (this.multiple)
			{
				const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
				if (optionElements)
				{
					for (const optionElement of optionElements)
					{
						optionElement.checked = (this.value as string[]).includes(optionElement.value);
					}
				}
			}
			else
			{
				const optionElement = this.field.querySelector<HTMLInputElement>('input[type=checkbox]');
				if (optionElement)
				{
					optionElement.checked = Type.isBoolean(this.value) ? this.value : optionElement.value === this.value;
				}
			}
		}

		return this;
	}

	getValue(): FieldValue
	{
		if (this.field && this.disabled !== true)
		{
			if (this.multiple)
			{
				this.value = [];
				const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
				if (optionElements)
				{
					for (const optionElement of optionElements)
					{
						if (optionElement.checked)
						{
							this.value.push(optionElement.value);
						}
					}
				}
			}
			else
			{
				const optionElement = this.field.querySelector<HTMLInputElement>('input[type=checkbox]');
				if (optionElement)
				{
					if (optionElement.value && optionElement.value !== 'Y')
					{
						this.value = optionElement.checked ? optionElement.value : '';
					}
					else
					{
						this.value = optionElement.checked;
					}
				}
			}
		}

		return this.value;
	}

	isFilled(): boolean
	{
		if (this.field)
		{
			return this.field.querySelector<HTMLInputElement>('input[type=checkbox]:checked') !== null;
		}

		return false;
	}

	getInput(): HTMLElement | NodeListOf<HTMLInputElement> | null
	{
		if (this.field)
		{
			if (this.multiple)
			{
				const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
				if (optionElements)
				{
					return optionElements;
				}
			}
			else
			{
				const optionElement = this.field.querySelector<HTMLInputElement>('input[type=checkbox]');
				if (optionElement)
				{
					return optionElement;
				}
			}
		}

		return null;
	}

	render(): HTMLElement
	{
		if (!this.field)
		{
			this.field = Tag.render`<div id="${this.id}"></div>`;
		}

		if (this.multiple)
		{
			Object.keys(this.list).forEach((itemId) => {
				if ((this.value as string[]).includes(itemId))
				{
					Dom.append(Tag.render`<label><input type="checkbox" name="${this.name}[]" value="${itemId}" checked>${this.list[itemId]}</label>`, this.field);
				}
				else
				{
					Dom.append(Tag.render`<label><input type="checkbox" name="${this.name}[]" value="${itemId}">${this.list[itemId]}</label>`, this.field);
				}
			});
		}
		else if (Type.isBoolean(this.value))
		{
			if (this.value)
			{
				Dom.append(Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="Y" checked>`, this.field);
			}
			else
			{
				Dom.append(Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="Y">`, this.field);
			}
		}
		else if (this.value === '')
		{
			Dom.append(Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="${this.value}">`, this.field);
		}
		else
		{
			Dom.append(
				Tag.render`<input type="checkbox" id="${this.id}_inp" name="${this.name}" value="${this.value}" checked>`,
				this.field,
			);
		}

		return this.field;
	}

	lock(flag: boolean = true)
	{
		this.disabled = flag;
		if (this.field)
		{
			const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=checkbox]');
			if (optionElements)
			{
				for (const optionElement of optionElements)
				{
					optionElement.disabled = Boolean(flag);
				}
			}
		}

		return this;
	}
}

import { Dom, Type, Tag } from 'main.core';
import { type OptionsField, type FieldValue } from '../process-types';
import { BaseField } from './base-field';
import { DialogStyle } from '../dialog';

export class SelectField extends BaseField
{
	declare field: HTMLSelectElement;
	type: OptionsField['type'] = 'select';
	multiple: boolean = false;
	size?: number;
	list: Record<string, string> = {};
	className: string = DialogStyle.ProcessOptionSelect;

	constructor(options: OptionsField)
	{
		super(options);

		if ('multiple' in options)
		{
			this.multiple = Type.isBoolean(options.multiple) ? options.multiple === true : options.multiple === 'Y';
		}

		if (this.multiple)
		{
			this.setValue(options.value ?? []);
			if ('size' in options)
			{
				this.size = options.size;
			}
		}

		if ('list' in options)
		{
			this.list = options.list ?? {};
		}
	}

	setValue(value: FieldValue | undefined)
	{
		if (this.multiple)
		{
			this.value = Type.isArray(value) ? value : [value as string];
		}
		else
		{
			this.value = value;
		}

		if (this.field)
		{
			if (this.multiple)
			{
				for (let k = 0; k < this.field.options.length; k++)
				{
					this.field.options[k].selected = (this.value as string[]).includes(this.field.options[k].value);
				}
			}
			else
			{
				this.field.value = this.value as string;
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
				for (let k = 0; k < this.field.options.length; k++)
				{
					if (this.field.options[k].selected)
					{
						this.value.push(this.field.options[k].value);
					}
				}
			}
			else
			{
				this.value = this.field.value;
			}
		}

		return this.value;
	}

	isFilled(): boolean
	{
		if (this.field)
		{
			for (let k = 0; k < this.field.options.length; k++)
			{
				if (this.field.options[k].selected)
				{
					return true;
				}
			}
		}

		return false;
	}

	render(): HTMLElement
	{
		if (!this.field)
		{
			this.field = Tag.render`<select id="${this.id}" name="${this.name}"></select>`;
		}

		if (this.multiple)
		{
			this.field.multiple = true;
			if (this.size)
			{
				this.field.size = this.size;
			}
		}

		Object.keys(this.list).forEach((itemId) => {
			let selected = false;
			if (this.multiple === true)
			{
				selected = (this.value as string[]).includes(itemId);
			}
			else
			{
				selected = itemId === this.value;
			}

			const option = Tag.render<HTMLOptionElement>`<option value="${itemId}">${this.list[itemId]}</option>`;
			Dom.append(option, this.field);
			if (selected)
			{
				option.selected = true;
			}
		});

		return this.field;
	}

	lock(flag: boolean = true)
	{
		this.disabled = flag;
		this.field.disabled = Boolean(flag);

		return this;
	}
}

import { Dom, Type, Tag } from 'main.core';
import { type OptionsField, type FieldValue } from '../process-types';
import { BaseField } from './base-field';
import { DialogStyle } from '../dialog';

export class RadioField extends BaseField
{
	type: OptionsField['type'] = 'radio';
	list: Record<string, string> = {};
	className: string = DialogStyle.ProcessOptionMultiple;

	constructor(options: OptionsField)
	{
		super(options);

		if ('list' in options)
		{
			this.list = options.list ?? {};
		}
	}

	setValue(value: FieldValue | undefined)
	{
		this.value = value;
		if (this.field)
		{
			const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=radio]');
			if (optionElements)
			{
				for (const optionElement of optionElements)
				{
					optionElement.checked = optionElement.value === this.value;
				}
			}
		}

		return this;
	}

	getValue(): FieldValue
	{
		if (this.field)
		{
			const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=radio]');
			if (optionElements)
			{
				for (const optionElement of optionElements)
				{
					if (optionElement.checked)
					{
						this.value = optionElement.value;
						break;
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
			const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=radio]');
			if (optionElements)
			{
				for (const optionElement of optionElements)
				{
					if (optionElement.checked)
					{
						return true;
					}
				}
			}
		}

		return false;
	}

	getInput(): HTMLElement | NodeListOf<HTMLInputElement> | null
	{
		if (this.field && this.disabled !== true)
		{
			const optionElement = this.field.querySelector<HTMLInputElement>('input[type=radio]');
			if (optionElement)
			{
				return optionElement;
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

		Object.keys(this.list).forEach((itemId) => {
			if (itemId === this.value)
			{
				Dom.append(Tag.render`<label><input type="radio" name="${this.name}" value="${itemId}" checked>${this.list[itemId]}</label>`, this.field);
			}
			else
			{
				Dom.append(Tag.render`<label><input type="radio" name="${this.name}" value="${itemId}">${this.list[itemId]}</label>`, this.field);
			}
		});

		return this.field;
	}

	lock(flag: boolean = true)
	{
		this.disabled = flag;
		if (this.field)
		{
			const optionElements = this.field.querySelectorAll<HTMLInputElement>('input[type=radio]');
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

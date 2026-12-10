import { Type, Tag } from 'main.core';
import { type OptionsField, type FieldValue } from '../process-types';
import { BaseField } from './base-field';
import { DialogStyle } from '../dialog';

export class TextField extends BaseField
{
	declare field: HTMLTextAreaElement;
	type: OptionsField['type'] = 'text';
	className: string = DialogStyle.ProcessOptionText;
	rows: number = 10;
	cols: number = 50;

	constructor(options: OptionsField)
	{
		super(options);

		if (options.textSize)
		{
			this.cols = options.textSize;
		}

		if (options.textLine)
		{
			this.rows = options.textLine;
		}
	}

	setValue(value: FieldValue | undefined)
	{
		this.value = value;
		if (this.field)
		{
			this.field.value = this.value as string;
		}

		return this;
	}

	getValue(): FieldValue
	{
		if (this.field && this.disabled !== true && !Type.isUndefined(this.field.value))
		{
			this.value = this.field.value;
		}

		return this.value;
	}

	isFilled(): boolean
	{
		if (this.field && !Type.isUndefined(this.field.value))
		{
			return Type.isStringFilled(this.field.value);
		}

		return false;
	}

	render(): HTMLElement
	{
		if (!this.field)
		{
			this.field = Tag.render`<textarea id="${this.id}" name="${this.name}" cols="${this.cols}" rows="${this.rows}"></textarea>`;
		}

		if (this.value)
		{
			this.field.value = this.value as string;
		}

		return this.field;
	}

	lock(flag: boolean = true)
	{
		this.disabled = flag;
		this.field.disabled = Boolean(flag);

		return this;
	}
}

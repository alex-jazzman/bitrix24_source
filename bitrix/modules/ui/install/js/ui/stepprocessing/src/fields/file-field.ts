import { Type, Tag, Loc } from 'main.core';
import { type OptionsField, type FieldValue } from '../process-types';
import { BaseField } from './base-field';
import { DialogStyle } from '../dialog';

export class FileField extends BaseField
{
	declare field: HTMLInputElement;
	type: OptionsField['type'] = 'file';
	className: string = DialogStyle.ProcessOptionFile;

	constructor(options: OptionsField)
	{
		if (!('emptyMessage' in options))
		{
			Object.assign(options, { emptyMessage: Loc.getMessage('UI_STEP_PROCESSING_FILE_EMPTY_ERROR') ?? '' });
		}
		super(options);
	}

	setValue(value: FieldValue | undefined)
	{
		this.value = value;
		if (this.field)
		{
			if (value instanceof FileList)
			{
				this.field.files = value;
			}
			else if (value instanceof File)
			{
				const transfer = new DataTransfer();
				transfer.items.add(value);
				this.field.files = transfer.files;
			}
		}

		return this;
	}

	getValue(): FieldValue
	{
		if (this.field && this.disabled !== true && !Type.isUndefined(this.field.files![0]))
		{
			this.value = this.field.files![0];
		}

		return this.value;
	}

	isFilled(): boolean
	{
		if (this.field && !Type.isUndefined(this.field.files![0]))
		{
			return true;
		}

		return false;
	}

	render(): HTMLElement
	{
		if (!this.field)
		{
			this.field = Tag.render`<input type="file" id="${this.id}" name="${this.name}">`;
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

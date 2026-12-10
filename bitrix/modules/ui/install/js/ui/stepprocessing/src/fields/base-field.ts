import { Type, Tag, Loc, Dom } from 'main.core';
import { type OptionsField, type FieldValue } from '../process-types';
import { DialogStyle } from '../dialog';

export class BaseField
{
	id: string;
	type: 'checkbox' | 'select' | 'radio' | 'text' | 'file';
	name: string;
	title: string;
	obligatory: boolean = false;
	emptyMessage: string = '';
	className: string = '';
	disabled: boolean = false;

	value: FieldValue = null;
	declare container: HTMLElement;
	declare field: HTMLElement;

	constructor(options: OptionsField)
	{
		this.id = options.id ?? `ProcessDialogField_${Math.random().toString().slice(2)}`;
		this.name = options.name;
		this.type = options.type;
		this.title = options.title;
		this.obligatory = Boolean(options.obligatory);
		if ('value' in options)
		{
			this.setValue(options.value);
		}

		if ('emptyMessage' in options && Type.isStringFilled(options.emptyMessage))
		{
			this.emptyMessage = options.emptyMessage;
		}
		else
		{
			this.emptyMessage = Loc.getMessage('UI_STEP_PROCESSING_EMPTY_ERROR') || '';
		}
	}

	setValue(value: FieldValue | undefined)
	{
		throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		// this.value = value;
		// return this;
	}

	getValue(): FieldValue
	{
		throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		// return this.value;
	}

	render(): HTMLElement
	{
		throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		// return this.field;
	}

	lock(flag: boolean = true)
	{
		throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		// this.disabled = flag;
		// this.field.disabled = !!flag;
		// return this;
	}

	isFilled(): boolean
	{
		throw new Error('BX.UI.StepProcessing: Must be implemented by a subclass');
		// return this.field;
	}

	getInput(): HTMLElement | NodeListOf<HTMLInputElement> | null
	{
		return this.field || null;
	}

	getContainer(): HTMLElement
	{
		if (!this.container)
		{
			this.container = Tag.render`<div class="${DialogStyle.ProcessOptionContainer} ${this.className}"></div>`;

			if (this.title)
			{
				const title = Tag.render`<div class="${DialogStyle.ProcessOptionsTitle}"></div>`;
				Dom.append(Tag.render`<label for="${this.id}_inp">${this.title}</label>`, title);
				Dom.append(title, this.container);
			}

			const input = Tag.render`<div class="${DialogStyle.ProcessOptionsInput}"></div>`;
			Dom.append(this.render(), input);
			Dom.append(input, this.container);

			if (this.obligatory)
			{
				const alertId = `${this.id}_alert`;
				const alert = Tag.render`<div id="${alertId}" class="${DialogStyle.ProcessOptionsObligatory}"></div>`;
				Dom.style(alert, 'display', 'none');
				Dom.append(Tag.render`<span class="ui-alert-message">${this.emptyMessage}</span>`, alert);
				Dom.append(alert, this.container);
			}
		}

		return this.container;
	}

	showWarning(message?: string)
	{
		const messageText = message ?? this.emptyMessage;
		const alertId = `${this.id}_alert`;
		const optionElement = this.container.querySelector<HTMLElement>(`#${alertId}`);
		if (optionElement)
		{
			if (Type.isStringFilled(messageText))
			{
				const messageElement = optionElement.querySelector<HTMLElement>('.ui-alert-message');
				if (messageElement)
				{
					messageElement.innerHTML = messageText;
				}
			}
			Dom.style(optionElement, 'display', 'block');
		}
		else if (Type.isStringFilled(messageText))
		{
			const alert = Tag.render`<div id="${alertId}" class="${DialogStyle.ProcessOptionsObligatory}"></div>`;
			Dom.append(Tag.render`<span class="ui-alert-message">${messageText}</span>`, alert);
			Dom.append(alert, this.container);
		}

		return this;
	}

	hideWarning()
	{
		const alertId = `${this.id}_alert`;
		const optionElement = this.container.querySelector<HTMLElement>(`#${alertId}`);
		if (optionElement)
		{
			Dom.style(optionElement, 'display', 'none');
		}

		return this;
	}
}

import { Event, Tag, Type, Text } from 'main.core';
import { BaseField, type BaseFieldParams } from './base-field';

export type TextInputParams = BaseFieldParams & {
	value?: string;
	hintTitle?: string;
	placeholder?: string;
	maxlength?: number;
	inputDefaultWidth?: boolean;
	type?: string;
};

export class TextInput extends BaseField
{
	defaultValue: string = '';
	hintTitle: string = '';
	placeholder: string = '';
	#inputNode: HTMLInputElement | null = null;
	#maxlength: number;
	inputDefaultWidth: boolean | string = '';
	inputType: string = 'text';

	constructor(params: TextInputParams)
	{
		super(params);
		this.defaultValue = Type.isStringFilled(params.value) ? params.value : '';
		this.hintTitle = Type.isStringFilled(params.hintTitle) ? params.hintTitle : '';
		this.placeholder = Type.isStringFilled(params.placeholder) ? params.placeholder : '';
		this.#maxlength = Type.isInteger(params.maxlength) ? params.maxlength : 255;
		this.inputDefaultWidth = Type.isBoolean(params.inputDefaultWidth) ? params.inputDefaultWidth : '';
		this.inputType = Type.isStringFilled(params.type) ? params.type : 'text';

		if (!this.isEnable())
		{
			Event.bind(this.getInputNode(), 'click', (event) => {
				event.preventDefault();
				if (!Type.isNil(this.getHelpMessage()))
				{
					this.getHelpMessage()!.show();
				}
			});
		}

		if (this.isEnable())
		{
			Event.bind(this.getInputNode(), 'input', () => {
				this.getInputNode().form!.dispatchEvent(new window.Event('change'));
			});
		}
	}

	prefixId(): string
	{
		return 'text_';
	}

	getValue(): string
	{
		return this.getInputNode().value;
	}

	getInputNode(): HTMLInputElement
	{
		this.#inputNode ??= this.#renderInputNode();

		return this.#inputNode;
	}

	#renderInputNode(): HTMLInputElement
	{
		return Tag.render`
			<input
				value="${Text.encode(this.defaultValue)}"
				name="${Text.encode(this.getName())}"
				type="${this.inputType}"
				class="ui-ctl-element ${this.isEnable() ? '' : '--readonly'}"
				placeholder="${Text.encode(this.placeholder)}"
				maxlength="${this.#maxlength}"
				${this.isEnable() ? '' : 'readonly'}
			>
		` as HTMLInputElement;
	}

	renderContentField(): HTMLElement
	{
		const lockElement = this.isEnable() ? null : this.renderLockElement();

		return Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector">
				<div class="ui-section__field-container">
					<div class="ui-section__field-label_box">
						<label for="${this.getName()}" class="ui-section__field-label">
							${this.getLabel()}
						</label>
						${lockElement}
					</div>
					<div class="ui-ctl ui-ctl-textbox ui-ctl-block ${this.inputDefaultWidth ? '' : 'ui-ctl-w100'}">
						${this.getInputNode()}
					</div>
					${this.renderErrors()}
				</div>
				<div class="ui-section__hint">
					${this.hintTitle}
				</div>
			</div>
		`;
	}
}

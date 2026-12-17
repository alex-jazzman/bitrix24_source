import { Dom, Loc, Tag, Text, Type } from 'main.core';
import { BaseField, type BaseFieldParams } from './base-field';
import { htmlToText } from './internal/html-to-text';

export type SelectorItem = {
	value: string | number;
	name: string;
	selected?: boolean;
	disabled?: boolean;
	hidden?: boolean;
};

export type SelectorParams = BaseFieldParams & {
	name?: string;
	items?: SelectorItem[];
	hintTitle?: string;
	hints?: Record<string, string>;
	current?: string;
};

export class Selector extends BaseField
{
	#items: SelectorItem[] = [];
	#hintTitle: string;
	#hints: Record<string, string> = {};
	defaultValue: string | undefined;
	#hintTitleElement: HTMLElement;
	#hintDescElement: HTMLElement;
	#inputNode: HTMLSelectElement;
	#selectorNode: HTMLElement | null = null;
	#hintSeparatorElement: HTMLElement;

	constructor(params: SelectorParams)
	{
		super({ ...params, inputName: params.name });
		this.#items = params.items ?? [];
		this.#hintTitle = Type.isString(params.hintTitle) ? params.hintTitle : '';
		this.#hints = Type.isObject(params.hints) ? params.hints : {};
		this.defaultValue = params.current;
		this.#hintTitleElement = Tag.render`<div class="ui-section__title"></div>`;
		this.#hintDescElement = Tag.render`<div class="ui-section__description"></div>`;
		this.#hintSeparatorElement = Tag.render`<div class="ui-section__field-inline-separator"></div>`;
		this.#inputNode = this.#buildSelector();
	}

	getHint(key: string): string | null
	{
		const hint = this.#hints[key];
		if (!Type.isString(hint) || hint === '')
		{
			return null;
		}

		return hint;
	}

	prefixId(): string
	{
		return 'selector_';
	}

	setHint(key: string): void
	{
		const helpdeskCode = this.getHelpdeskCode();
		const more = Type.isNil(helpdeskCode)
			? ''
			: this.renderMoreElement(helpdeskCode).outerHTML;

		const hint = this.getHint(key);
		this.#hintTitleElement.innerText = Type.isNil(hint) ? '' : this.#hintTitle;
		this.#hintDescElement.innerHTML = Type.isNil(hint) ? '' : `${hint} ${more}`;

		Dom.removeClass(this.field, '--field-separator');
		Dom.remove(this.#hintSeparatorElement);
		if (!Type.isNil(hint))
		{
			Dom.addClass(this.field, '--field-separator');
			const fieldContainer = this.field.querySelector(
				'.ui-section__field-inline-box .ui-section__field',
			) as HTMLElement | null;

			Dom.insertAfter(this.#hintSeparatorElement, fieldContainer);
		}
	}

	renderContentField(): HTMLElement
	{
		const lockElement = this.isEnable() ? null : this.renderLockElement();

		return Tag.render`
			<div id="${this.getId()}" class="ui-section__field-selector ">
				<div class="ui-section__field-container">
					<div class="ui-section__field-label_box">
						<label class="ui-section__field-label" for="${this.getName()}">${this.getLabel()}</label>
						${lockElement}
					</div>
					<div class="ui-section__field-inline-box">
						<div class="ui-section__field">
							${this.getSelector()}
						</div>
						<div class="ui-section__hint">
							${this.#hintTitleElement}
							${this.#hintDescElement}
						</div>
					</div>
				</div>
			</div>
		`;
	}

	render(): HTMLElement
	{
		const render = super.render();
		this.setHint(this.getInputNode().value);

		return render;
	}

	getItems(): SelectorItem[]
	{
		return this.#items;
	}

	getValue(): string
	{
		return this.getInputNode().value;
	}

	getSelector(): HTMLElement
	{
		const disableClass = !this.isEnable() || this.isFieldDisabled() ? 'ui-ctl-disabled' : '';

		this.#selectorNode ??= Tag.render`
			<div class="ui-ctl ui-ctl-w100 ui-ctl-after-icon ui-ctl-dropdown ${disableClass}">
				<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				${this.getInputNode()}
			</div>
		`;

		return this.#selectorNode!;
	}

	getInputNode(): HTMLSelectElement
	{
		return this.#inputNode;
	}

	#buildSelector(): HTMLSelectElement
	{
		const options = [];
		for (const { value, name, selected, disabled, hidden } of this.#items)
		{
			const selectedAttr = selected === true ? 'selected' : '';
			const disabledAttr = disabled === true ? 'disabled' : '';
			const hiddenAttr = hidden === true ? 'hidden' : '';
			const option = Tag.render`<option ${selectedAttr} ${disabledAttr} ${hiddenAttr} value="${value}"></option>`;
			option.textContent = htmlToText(name);
			options.push(option);
		}

		return Dom.create('select', {
			attrs: {
				name: this.getName(),
				class: 'ui-ctl-element',
			},
			events: {
				change: (event) => {
					this.setHint((event.target as HTMLSelectElement).value);
				},
				click: (event) => {
					if (!this.isEnable())
					{
						if (!Type.isNil(this.getHelpMessage()))
						{
							this.getHelpMessage()!.show();
						}

						event.preventDefault();
					}
				},
				mousedown: (event) => {
					if (!this.isEnable() || this.isFieldDisabled())
					{
						event.preventDefault();
					}
				},
			},
			children: options,
		}) as HTMLSelectElement;
	}
}

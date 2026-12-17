import { Dom, Tag, Type } from 'main.core';
import { BaseField, type BaseFieldParams } from './base-field';
import { htmlToText } from './internal/html-to-text';

export type ItemPickerItem = {
	value: string;
	name: string;
	selected?: boolean;
};

export type ItemPickerParams = BaseFieldParams & {
	items?: ItemPickerItem[];
	isMulti?: boolean;
	current?: unknown;
};

export class ItemPicker extends BaseField
{
	#items: ItemPickerItem[] = [];
	#selectNode: HTMLSelectElement;
	#isMulti: boolean;

	constructor(params: ItemPickerParams)
	{
		super(params);
		this.#items = params.items ?? [];
		this.#isMulti = params.isMulti === true;
		if (this.#isMulti && this.getName().slice(this.getName().length - 2) !== '[]')
		{
			this.setName(`${this.getName()}[]`);
		}

		this.#selectNode = this.#buildSelector();
	}

	prefixId(): string
	{
		return 'item_picker_';
	}

	renderContentField(): HTMLElement
	{
		return Tag.render`
			<div class="ui-section__picker-wrapper" id="${this.getId()}">
				<div class="ui-section__field-label">${this.getLabel()}</div>
				${this.#buildItems()}
				${this.renderErrors()}
				${this.getInputNode()}
			</div>
		`;
	}

	getInputNode(): HTMLSelectElement
	{
		return this.#selectNode;
	}

	onClickHandler(event: Event): void
	{
		const target = event.target as HTMLElement;
		Dom.toggleClass(target, 'ui-section__selected');
		if (!Dom.hasClass(target, 'ui-section__selected') && this.#isMulti)
		{
			this.unSelect(target);
		}
		else
		{
			this.select(target);
		}
	}

	createItem(text: string, value: string, isSelected: boolean = false): HTMLElement
	{
		return Dom.create('div', {
			text,
			props: {
				className: `ui-section__item ${isSelected ? 'ui-section__selected' : ''}`,
			},
			dataset: {
				value,
			},
			events: {
				click: this.onClickHandler.bind(this),
			},
		});
	}

	#buildSelector(): HTMLSelectElement
	{
		const options = [];
		for (const { value, name, selected } of this.#items)
		{
			const selectedAttr = selected === true ? 'selected' : '';
			const option = Tag.render`<option ${selectedAttr} value="${value}"></option>`;
			option.textContent = htmlToText(name);
			options.push(option);
		}

		return Dom.create('select', {
			attrs: {
				multiple: this.#isMulti ? 'on' : '',
				name: this.getName(),
				disabled: this.isEnable() ? '' : 'disable',
			},
			style: {
				display: 'none',
			},
			children: options,
		}) as HTMLSelectElement;
	}

	#buildItems(): HTMLElement
	{
		const collectionNode = Tag.render`<div class="ui-section__item-collection"></div>`;
		for (const { value, name, selected } of this.#items)
		{
			Dom.append(this.createItem(name, value, selected), collectionNode);
		}

		return collectionNode;
	}

	select(node: HTMLElement, fireEvent: boolean = true): void
	{
		if (!this.#isMulti)
		{
			this.unSelectAll();
		}
		const optNode = this.#findOption(node.dataset.value);
		if (optNode)
		{
			Dom.addClass(node, 'ui-section__selected');
			optNode.selected = true;
			if (fireEvent)
			{
				this.fireEvent();
			}
		}
	}

	unSelect(node: HTMLElement, fireEvent: boolean = true): void
	{
		const optNode = this.#findOption(node.dataset.value);
		if (optNode)
		{
			Dom.removeClass(node, 'ui-section__selected');
			optNode.selected = false;
			if (fireEvent)
			{
				this.fireEvent();
			}
		}
	}

	unSelectAll(fireEvent: boolean = false): void
	{
		if (Type.isDomNode(this.field))
		{
			const items = this.field.querySelectorAll('.ui-section__item.ui-section__selected');
			items.forEach((item) => {
				Dom.removeClass(item, 'ui-section__selected');
			});
		}

		const optsNodes = this.#selectNode.querySelectorAll('option');
		for (const option of optsNodes)
		{
			option.selected = false;
		}

		if (fireEvent)
		{
			this.fireEvent();
		}
	}

	getNodesByValue(data: string | string[]): NodeListOf<Element>
	{
		let query: string = '';
		if (Type.isArray(data))
		{
			query = data
				.map((value) => `.ui-section__item[data-value="${CSS.escape(String(value))}"]`)
				.join(', ');
		}
		else
		{
			query = `.ui-section__item[data-value="${CSS.escape(String(data))}"]`;
		}

		return this.field.querySelectorAll(query);
	}

	#findOption(value: string | undefined): HTMLOptionElement | null
	{
		return [...this.#selectNode.options].find((option) => option.value === value) ?? null;
	}

	fireEvent()
	{
		this.#selectNode.dispatchEvent(new Event('change'));
		this.#selectNode.form!.dispatchEvent(new Event('change'));
	}
}

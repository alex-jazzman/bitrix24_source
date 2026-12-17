import { Tag, Dom, Type } from 'main.core';
import { type RowParams } from './types/sections';

export class Row
{
	#node: HTMLElement | null = null;
	#content: HTMLElement | undefined;
	#separatorClass: string = '';
	#className: string;
	#isHidden: boolean;

	constructor(params: RowParams)
	{
		this.#content = params.content;
		this.#separatorClass = Row.#getSeparatorClass(params.separator);
		this.#className = Type.isStringFilled(params.className) ? params.className : '';
		this.#isHidden = params.isHidden === true;
	}

	static #getSeparatorClass(separator: RowParams['separator']): string
	{
		if (separator === 'top')
		{
			return '--top-separator';
		}

		return separator === 'bottom' ? '--bottom-separator' : '';
	}

	render(): HTMLElement
	{
		if (this.#node)
		{
			return this.#node;
		}

		const node: HTMLElement = Tag.render`
			<div class="ui-section__row ${this.#separatorClass} ${this.#className}" ${this.#isHidden ? 'hidden' : ''}>
				${this.#content}
			</div>
		`;
		this.#node = node;

		return node;
	}

	append(content: HTMLElement): void
	{
		Dom.append(content, this.render());
	}

	renderTo(targetNode: HTMLElement): HTMLElement
	{
		if (!Type.isDomNode(targetNode))
		{
			throw new Error('Target node must be HTMLElement');
		}

		const node = this.render();
		Dom.append(node, targetNode);

		return node;
	}

	hide(): void
	{
		Dom.hide(this.render());
	}

	show(): void
	{
		Dom.show(this.render());
	}

	isHidden(): boolean
	{
		return this.#node ? !Dom.isShown(this.#node) : this.#isHidden;
	}

	toggle(): void
	{
		Dom.toggle(this.render());
	}
}

import { Tag, Dom, Type } from 'main.core';
import { type SeparatorRowParams } from './types/sections';

export class SeparatorRow
{
	#isHidden: boolean;
	#node: HTMLElement | null = null;
	#className: string;

	constructor(params?: SeparatorRowParams | null)
	{
		const options: SeparatorRowParams = Type.isNil(params) ? {} : params;
		this.#isHidden = options.isHidden === true;
		this.#className = Type.isStringFilled(options.className) ? options.className : '';
	}

	render(): HTMLElement
	{
		if (this.#node)
		{
			return this.#node;
		}

		const node: HTMLElement = Tag.render`
			<div class="ui-section__separator-row ${this.#className}" ${this.#isHidden ? 'hidden' : ''}></div>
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

import { Dom, Tag } from 'main.core';
import 'ui.fonts.opensans';

import { Collection } from './collection';
import { Item, type ItemOptions, type ItemActionOptions } from './item';

import './css/style.css';

export { Item };
export type { ItemOptions, ItemActionOptions };

export type MenuOptions = {
	items?: Array<ItemOptions>;
};

export class Menu extends Collection
{
	#node: HTMLElement | null = null;

	constructor(options: MenuOptions = {})
	{
		super({ items: options.items });

		if (!this.hasActive())
		{
			this.setActiveFirstItem();
		}
	}

	render(): HTMLElement
	{
		const itemsNode = super.render();
		const node = this.#node ?? Tag.render<HTMLElement>`<ul class="ui-sidepanel-menu"></ul>`;
		if (!this.#node)
		{
			Dom.append(itemsNode, node);
			this.#node = node;
		}

		return node;
	}

	renderTo(target: HTMLElement): HTMLElement
	{
		const node = this.render();
		Dom.append(node, target);

		return node;
	}
}

import { Dom, Tag } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { Item, type ItemOptions } from './item';

export type CollectionOptions = {
	items?: Array<ItemOptions>;
};

export class Collection extends EventEmitter
{
	#list: Array<Item> = [];
	#node: HTMLElement | null = null;
	#sync: boolean = false;

	constructor(options: CollectionOptions = {})
	{
		super();
		this.setEventNamespace('ui:sidepanel:menu:collection');
		this.setItems(options.items);
	}

	#addSilent(itemOptions: ItemOptions): Item
	{
		// The options object is normalized in place, callers may read the resulting active flag.
		/* eslint-disable no-param-reassign */
		if (itemOptions.active)
		{
			itemOptions.active = !this.hasActive();
		}
		else
		{
			itemOptions.active = false;
		}
		/* eslint-enable no-param-reassign */

		const item = new Item(itemOptions);
		this.#list.push(item);
		item.subscribe('change:active', () => {
			if (item.isActive() && item.getCollection().isEmpty())
			{
				this.syncActive(item);
			}
		});
		item.subscribe('sync:active', () => this.syncActive(item));
		item.subscribe('click', (event: BaseEvent) => this.emit('click', event));
		item.subscribe('change', () => setTimeout(() => this.render(), 0));

		return item;
	}

	setActiveFirstItem(): void
	{
		const item = this.list()[0];
		if (!item)
		{
			return;
		}

		item.setActive(true);
		item.getCollection().setActiveFirstItem();
	}

	getActiveItem(): Item | undefined
	{
		return this.list().find((item) => item.isActive());
	}

	syncActive(excludeItem?: Item): Collection
	{
		if (this.#sync)
		{
			return this;
		}

		this.#sync = true;
		this.list()
			.filter((otherItem) => otherItem !== excludeItem)
			.forEach((otherItem) => {
				if (otherItem.getCollection().isEmpty())
				{
					otherItem.setActive(false);
				}
				else
				{
					otherItem.getCollection().syncActive(otherItem);
				}
			});

		this.emit('sync:active');
		this.#sync = false;

		return this;
	}

	add(itemOptions: ItemOptions): Item
	{
		const item = this.#addSilent(itemOptions);
		this.emit('change');

		if (this.#node)
		{
			this.render();
		}

		return item;
	}

	get(id: number | string): Item | undefined
	{
		return this.list().find((item) => item.getId() === id);
	}

	change(id: number | string, options: ItemOptions): Item | null
	{
		const foundItem = this.list().find((item: Item) => item.getId() === id);

		if (foundItem)
		{
			foundItem.change(options);

			return foundItem;
		}

		return null;
	}

	remove(id: number | string): void
	{
		const foundItem = this.list().find((item: Item) => item.getId() === id);
		if (foundItem)
		{
			this.emit('change');

			this.#list = this.list().filter((otherItem) => otherItem !== foundItem);

			foundItem.remove();
		}
	}

	setItems(items: Array<ItemOptions> = []): Collection
	{
		this.#list = items.map((itemOptions) => this.#addSilent(itemOptions));
		this.emit('change');

		if (this.#node)
		{
			this.render();
		}

		return this;
	}

	list(): Array<Item>
	{
		return this.#list;
	}

	isEmpty(): boolean
	{
		return this.list().length === 0;
	}

	hasActive(recursively: boolean = true): boolean
	{
		const has = this.list().some((item) => item.isActive());
		if (has)
		{
			return true;
		}

		if (!recursively)
		{
			return false;
		}

		return this.list().some((item) => item.getCollection().hasActive());
	}

	render(): HTMLElement
	{
		const node = this.#node ?? Tag.render<HTMLElement>`<div class="ui-sidepanel-menu-items"></div>`;
		this.#node = node;

		node.innerHTML = '';
		this.#list.forEach((item: Item) => Dom.append(item.render(), node));

		return node;
	}
}

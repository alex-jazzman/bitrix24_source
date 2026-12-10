import { Dom } from 'main.core';

import { type TabConfig } from '../catalog';
import { type CatalogItem } from '../tab-controller';
import { CatalogPopupItem, type CatalogPopupItemCallbacks } from './popup-item';

export class CatalogPopupShelfItem
{
	#item: CatalogPopupItem;

	constructor(item: CatalogItem, tab: TabConfig, callbacks: CatalogPopupItemCallbacks)
	{
		this.#item = new CatalogPopupItem(item, tab, callbacks);
	}

	render(): HTMLElement
	{
		const node = this.#item.render();
		Dom.addClass(node, 'vibecode-catalog__shelf-item');

		return node;
	}

	update(): void
	{
		this.#item.update();
	}

	destroy(): void
	{
		this.#item.destroy();
	}
}

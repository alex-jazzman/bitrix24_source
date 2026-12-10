import { Dom, Event, Loc, Tag } from 'main.core';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';

import { type TabConfig } from '../catalog';
import { type CatalogItem } from '../tab-controller';
import { renderIcon } from '../utils/icons.js';

type CatalogPopupItemFavoriteButtonOptions = {
	onToggle?: (selected: boolean) => void,
};

/**
 * Draws the bookmark of the item and reports the wish to change it. The command itself, with
 * its request and rollback, belongs to the catalog controller.
 */
export class CatalogPopupItemFavoriteButton
{
	#item: CatalogItem;
	#tab: TabConfig | null;
	#onToggle: ((selected: boolean) => void) | null;
	#node: HTMLButtonElement | null = null;

	constructor(
		item: CatalogItem,
		tab: TabConfig | null = null,
		options: CatalogPopupItemFavoriteButtonOptions = {},
	)
	{
		this.#item = item;
		this.#tab = tab;
		this.#onToggle = options.onToggle ?? null;
	}

	canBeFavorited(): boolean
	{
		return !this.#tab?.extraData?.previewUserId;
	}

	getMenuItem(): ?{ title: string, onClick: () => void }
	{
		if (!this.canBeFavorited())
		{
			return null;
		}

		return {
			title: Loc.getMessage(
				this.#item.isFavorite
					? 'VIBECODECONNECTOR_CATALOG_FAVORITE_OFF'
					: 'VIBECODECONNECTOR_CATALOG_FAVORITE_ON',
			),
			onClick: () => this.toggle(),
		};
	}

	render(): ?HTMLElement
	{
		if (!this.canBeFavorited())
		{
			return null;
		}

		if (this.#node === null)
		{
			this.#node = Tag.render`<button type="button" data-testid="vibecode-catalog-item-favorite-button"></button>`;

			Event.bind(this.#node, 'click', (event: MouseEvent) => {
				event.preventDefault();
				event.stopPropagation();
				this.toggle();
			});

			Event.bind(this.#node, 'keydown', (event: KeyboardEvent) => {
				if (event.key === 'Enter' || event.key === ' ')
				{
					event.stopPropagation();
				}
			});
		}

		this.#syncNode();

		return this.#node;
	}

	toggle(): void
	{
		this.#onToggle?.(!this.#item.isFavorite);
	}

	update(): void
	{
		this.#syncNode();
	}

	#syncNode(): void
	{
		if (!(this.#node instanceof HTMLButtonElement))
		{
			return;
		}

		this.#node.className = `vibecode-catalog__item-favorite-button${this.#item.isFavorite ? ' vibecode-catalog__item-favorite-button--favorite' : ''}`;
		const label = Loc.getMessage(
			this.#item.isFavorite
				? 'VIBECODECONNECTOR_CATALOG_FAVORITE_OFF'
				: 'VIBECODECONNECTOR_CATALOG_FAVORITE_ON',
		);
		this.#node.setAttribute('aria-label', label);
		this.#node.setAttribute('title', label);
		this.#node.setAttribute('aria-pressed', this.#item.isFavorite ? 'true' : 'false');

		Dom.clean(this.#node);
		Dom.append(renderIcon(this.#item.isFavorite ? 's-bookmark' : 'o-bookmark', 20), this.#node);
	}
}

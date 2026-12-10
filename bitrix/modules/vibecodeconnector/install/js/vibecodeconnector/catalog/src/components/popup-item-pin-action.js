import { Loc } from 'main.core';

import { type CatalogItem } from '../tab-controller';

type CatalogPopupItemPinActionOptions = {
	onToggle?: (pinned: boolean) => void,
};

type CatalogPopupItemPinMenuItem = {
	title: string,
	onClick: () => void,
};

/**
 * Offers to pin or unpin the item and reports the wish. The command itself, with its request
 * and rollback, belongs to the catalog controller.
 */
export class CatalogPopupItemPinAction
{
	#item: CatalogItem;
	#onToggle: ((pinned: boolean) => void) | null;

	constructor(item: CatalogItem, options: CatalogPopupItemPinActionOptions = {})
	{
		this.#item = item;
		this.#onToggle = options.onToggle ?? null;
	}

	canBePinned(): boolean
	{
		return this.#item.isHidden !== true;
	}

	getMenuItem(): ?CatalogPopupItemPinMenuItem
	{
		if (!this.canBePinned())
		{
			return null;
		}

		return {
			title: Loc.getMessage(
				this.#item.isPinned
					? 'VIBECODECONNECTOR_CATALOG_MENU_UNPIN'
					: 'VIBECODECONNECTOR_CATALOG_MENU_PIN',
			),
			onClick: () => this.toggle(),
		};
	}

	toggle(): void
	{
		this.#onToggle?.(!this.#item.isPinned);
	}
}

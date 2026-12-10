import { Loc } from 'main.core';

import { type CatalogItem } from '../tab-controller';
import { type CatalogDeleteOutcome } from '../delete/catalog-delete-api';
import { CatalogDeleteDialog } from '../delete/catalog-delete-dialog';
import { showDeleteOutcome } from '../delete/catalog-delete-result';

type CatalogPopupItemDeleteMenuItem = {
	title: string,
	onClick: () => void,
};

type CatalogPopupItemDeleteCallbacks = {
	onDeleted?: (item: CatalogItem, outcome: CatalogDeleteOutcome) => void,
	onReloadRequested?: () => void,
};

export class CatalogPopupItemDeleteAction
{
	#item: CatalogItem;
	#callbacks: CatalogPopupItemDeleteCallbacks;

	constructor(item: CatalogItem, callbacks: CatalogPopupItemDeleteCallbacks = {})
	{
		this.#item = item;
		this.#callbacks = callbacks;
	}

	canBeDeleted(): boolean
	{
		return this.#item.canDelete === true;
	}

	getMenuItem(): ?CatalogPopupItemDeleteMenuItem
	{
		if (!this.canBeDeleted())
		{
			return null;
		}

		return {
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_DELETE'),
			onClick: () => this.#confirmDelete(),
		};
	}

	#confirmDelete(): void
	{
		const dialog = new CatalogDeleteDialog({
			item: this.#item,
			onOutcome: (outcome: CatalogDeleteOutcome) => this.#handleOutcome(outcome),
		});

		dialog.show();
	}

	#handleOutcome(outcome: CatalogDeleteOutcome): void
	{
		showDeleteOutcome(outcome, this.#item);

		if (outcome.cardRemoved === true)
		{
			this.#callbacks.onDeleted?.(this.#item, outcome);
		}

		if (outcome.reloadList === true)
		{
			this.#callbacks.onReloadRequested?.();
		}
	}
}

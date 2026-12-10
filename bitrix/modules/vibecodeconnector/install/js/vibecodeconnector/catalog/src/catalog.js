import { Loc, Type } from 'main.core';

import { CatalogPopup, CatalogStateMode } from './popup';
import { openCatalogAppById } from './utils/links';
import './style.css';

export { openCatalogAppById };

export type CatalogNavigationKey = 'shelves' | 'all' | 'mine' | 'favorite' | 'archive';
export type CatalogShelfKey = 'department' | 'new' | 'popular';
export type CatalogSelection = 'all' | 'mine' | 'favorite' | 'archive'
	| CatalogShelfKey | 'search' | 'search_archive';

export type CatalogNavigationCounts = {
	shelves: number,
	all: number,
	mine: number,
	favorite: number,
	archive: number,
};

export type CatalogOverview = {
	counts: CatalogNavigationCounts,
	// new items per tab: the tab counters show these, not the totals
	newCounts: CatalogNavigationCounts,
	shelves: Array<{ key: CatalogShelfKey, count: number }>,
	defaultTab: 'shelves' | 'all',
};

export type CatalogDiscoveryConfig = {
	tabs?: Array<TabConfig>,
	pageSize?: number,
	overviewAction?: string,
	selectionAction?: string,
	previewUserId?: number | null,
	extraData?: { [string]: mixed },
};

export type TabConfig = {
	id: string,
	title: string,
	action?: string,
	counter?: number,
	extraData?: { [string]: any },
	selection?: CatalogSelection,
};

const DEFAULT_TABS: Array<TabConfig> = [
	{ id: 'all', title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_STATE_ALL') },
	{ id: 'mine', title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_TAB_MINE') },
	{ id: 'shelves', title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_TAB_SHELVES') },
	{ id: 'favorite', title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_STATE_FAVORITE') },
	{ id: 'archive', title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_TAB_ARCHIVE') },
].map((tab) => ({ ...tab, counter: 0 }));

export class Catalog
{
	#popup: CatalogPopup | null = null;
	#tabs: Array<TabConfig>;
	#pageSize: number;
	#onClose: (() => void) | null = null;

	constructor(
		options: {
			pageSize?: number,
			previewUserId?: number | null,
			onClose?: () => void,
		} = {},
	)
	{
		const previewUserId = Type.isNumber(options.previewUserId) && options.previewUserId > 0
			? options.previewUserId
			: null;
		this.#tabs = previewUserId === null
			? DEFAULT_TABS
			: DEFAULT_TABS.map((tab) => ({
				...tab,
				extraData: { ...tab.extraData, previewUserId },
			}));
		this.#pageSize = Type.isNumber(options.pageSize) ? options.pageSize : 20;
		this.#onClose = Type.isFunction(options.onClose) ? options.onClose : null;
	}

	showEmpty(bindNode: HTMLElement | null = null): CatalogPopup
	{
		const popup = new CatalogPopup({ tabs: [], pageSize: 0, stateMode: CatalogStateMode.Empty });
		popup.show(bindNode);

		return popup;
	}

	show(bindNode: HTMLElement | null = null, loadingPopup: any = null): void
	{
		this.#openPopup(bindNode, () => new CatalogPopup({
			tabs: this.#tabs,
			pageSize: this.#pageSize,
		}), loadingPopup);
	}

	showNoAccess(bindNode: HTMLElement | null = null, loadingPopup: any = null): void
	{
		this.#openPopup(bindNode, () => new CatalogPopup({
			tabs: [],
			pageSize: 0,
			stateMode: CatalogStateMode.NoAccess,
		}), loadingPopup);
	}

	#openPopup(bindNode: HTMLElement | null, createPopup: () => CatalogPopup, loadingPopup: any): void
	{
		if (this.#popup === null)
		{
			this.#popup = createPopup();
			this.#popup.subscribeOnClose(() => {
				this.#popup = null;
				this.#onClose?.();
			});
			if (loadingPopup !== null && this.#popup.adoptLoadingPopup(loadingPopup))
			{
				return;
			}
		}
		this.#popup.show(bindNode);
	}

	close(): void
	{
		this.#popup?.close();
	}
}

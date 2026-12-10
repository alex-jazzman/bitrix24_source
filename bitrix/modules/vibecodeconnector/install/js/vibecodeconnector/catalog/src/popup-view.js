import { Dom, Event, Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';

import { type CatalogSelection, type TabConfig } from './catalog';
import { type CatalogItemFields } from './catalog-item-store';
import {
	type CatalogItem,
	type CatalogItemAction,
	type CatalogListState,
} from './tab-controller';
import { CatalogPopupFab } from './components/popup-fab';
import { CatalogPopupList } from './components/popup-list';
import { CatalogPopupSearch } from './components/popup-search';
import { CatalogPopupTabsNav } from './components/popup-tabs-nav';
import { renderPopupTitleLink } from './components/popup-title-link';
import { isMarketplaceName, isTabCountersEnabled } from './utils/settings';

type CatalogPopupViewOptions = {
	tabs: Array<TabConfig>,
	onTabSelect: (string) => void,
	onSearchInput: () => void,
	onSearchClear: () => void,
	onSearchReset?: () => void,
	onScroll: () => void,
	onChatOpen?: () => void,
	onCreateClosed?: () => void,
	discoveryState: CatalogListState,
	onRetryRequested?: (selection: CatalogSelection) => void,
	onOverviewRetryRequested?: () => void,
	onReaction?: (itemId: number, selected: boolean) => void,
	onFavoriteToggle?: (itemId: number, selected: boolean) => void,
	onPinToggle?: (itemId: number, pinned: boolean) => void,
	onItemChanged?: (itemId: number, fields: CatalogItemFields) => void,
	onItemRenamed?: (item: CatalogItem) => void,
	onItemDeleted?: (item: CatalogItem) => void,
	onReloadRequested?: () => void,
	onShelfLoadMore?: (selection: CatalogSelection) => void,
	onItemActionCommitted?: (action: CatalogItemAction) => void,
	onMarket?: () => void,
	useSearch?: boolean,
	initialSkeletonTiles: number,
	paginationSkeletonTiles: number,
};

export class CatalogPopupView
{
	#rootNode: HTMLElement | null = null;
	#tabsNav: CatalogPopupTabsNav;
	#search: CatalogPopupSearch;
	#list: CatalogPopupList;
	#fab: CatalogPopupFab;
	#options: CatalogPopupViewOptions;
	#hasShelves: boolean = false;
	#marketNode: HTMLElement | null = null;
	#searching: boolean = false;

	constructor(options: CatalogPopupViewOptions)
	{
		this.#options = options;
		this.#tabsNav = this.#createTabsNav(options.discoveryState);
		this.#search = new CatalogPopupSearch({
			onInput: options.onSearchInput,
			onClear: options.onSearchClear,
			useSearch: options.useSearch,
		});
		this.#fab = new CatalogPopupFab({
			onCreateClosed: options.onCreateClosed,
			getInitialPrompt: () => this.#search.getRawQuery(),
			compact: true,
		});
		this.#list = new CatalogPopupList({
			onScroll: options.onScroll,
			onChatOpen: options.onChatOpen,
			onRetryRequested: options.onRetryRequested,
			onOverviewRetryRequested: options.onOverviewRetryRequested,
			onSearchReset: options.onSearchReset,
			onReaction: options.onReaction,
			onFavoriteToggle: options.onFavoriteToggle,
			onPinToggle: options.onPinToggle,
			onItemChanged: options.onItemChanged,
			onItemRenamed: options.onItemRenamed,
			onItemDeleted: options.onItemDeleted,
			onReloadRequested: options.onReloadRequested,
			onShelfLoadMore: options.onShelfLoadMore,
			onItemActionCommitted: options.onItemActionCommitted,
			onFocusLost: () => this.#focusNavigation(),
			initialSkeletonTiles: options.initialSkeletonTiles,
			paginationSkeletonTiles: options.paginationSkeletonTiles,
		});
	}

	render(): HTMLElement
	{
		if (this.#rootNode)
		{
			return this.#rootNode;
		}

		this.#rootNode = Tag.render`
			<div class="vibecode-catalog --ui-context-content-light">
				<header class="vibecode-catalog__header">
					${renderPopupTitleLink()}
					<div class="vibecode-catalog__search">
						${this.#search.render()}
					</div>
					${this.#tabsNav.render()}
				</header>
				<div class="vibecode-catalog__content">
					${this.#list.render()}
				</div>
				${this.#renderFooter(this.#fab.render())}
			</div>
		`;

		return this.#rootNode;
	}

	#createTabsNav(state: CatalogListState): CatalogPopupTabsNav
	{
		this.#hasShelves = state.overview.shelves.length > 0;

		return new CatalogPopupTabsNav({
			tabs: this.#options.tabs.filter((tab) => tab.id !== 'shelves' || this.#hasShelves),
			onTabSelect: this.#options.onTabSelect,
			selectedKey: state.selectedKey,
			counts: state.overview.newCounts,
			showCounters: isTabCountersEnabled(),
		});
	}

	#renderFooter(fab: HTMLElement): HTMLElement
	{
		if (this.#options.onMarket)
		{
			const button = new Button({
				size: ButtonSize.MEDIUM,
				useAirDesign: true,
				style: AirButtonStyle.PLAIN,
				text: Loc.getMessage(isMarketplaceName()
					? 'VIBECODECONNECTOR_CATALOG_MARKETPLACE_BUTTON'
					: 'VIBECODECONNECTOR_CATALOG_MARKET_BUTTON'),
				props: { type: 'button' },
				dataset: { testid: 'vibecode-catalog-market' },
			});
			this.#marketNode = button.render();
			Event.bind(this.#marketNode, 'click', this.#options.onMarket);
		}

		return Tag.render`<footer class="vibecode-catalog__footer-market">${this.#marketNode}${fab}</footer>`;
	}

	renderDiscovery(state: CatalogListState): void
	{
		if (!this.#rootNode)
		{
			return;
		}

		if (this.#hasShelves !== (state.overview.shelves.length > 0))
		{
			const oldNav = this.#tabsNav.render();
			const hadFocus = oldNav.contains(document.activeElement);
			this.#tabsNav.destroy();
			this.#tabsNav = this.#createTabsNav(state);
			const newNav = this.#tabsNav.render();
			Dom.replace(oldNav, newNav);
			if (hadFocus)
			{
				this.focusSearch();
			}
		}
		this.#searching = state.query !== '';
		this.#tabsNav.update({
			selectedKey: state.selectedKey,
			counts: state.overview.newCounts,
			searching: this.#searching,
		});
		this.#list.renderDiscovery(state);
	}

	#focusNavigation(): void
	{
		if (this.#searching || !this.#tabsNav.focusActiveTab())
		{
			this.focusSearch();
		}
	}

	updateItems(itemIds: Array<number>): void
	{
		this.#list.updateItems(itemIds);
	}

	destroy(): void
	{
		this.#tabsNav.destroy();
		this.#search.destroy();
		this.#list.destroy();
		this.#fab.destroy();
		if (this.#marketNode && this.#options.onMarket)
		{
			Event.unbind(this.#marketNode, 'click', this.#options.onMarket);
		}
		this.#marketNode = null;
		this.#rootNode = null;
	}

	focusSearch(): void
	{
		this.#search.focus();
	}

	getSearchQuery(): string
	{
		return this.#search.getRawQuery();
	}

	clearSearch(): void
	{
		this.#search.clear();
	}

	isScrollThresholdReached(thresholdPx: number): boolean
	{
		return this.#list.isScrollThresholdReached(thresholdPx);
	}

	updateSubtitleClamps(): void
	{
		this.#list.updateSubtitleClamps();
	}
}

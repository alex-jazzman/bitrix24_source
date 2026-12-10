import { Dom, Extension, Tag, Type } from 'main.core';
import { Dialog } from 'ui.system.dialog';
import 'main.sidepanel';

import { CatalogEmptyState } from './empty-state';
import { CatalogNoAccessState } from './no-access-state';
import { CatalogPopupPositioner } from './popup-positioner';
import { CatalogPopupSliderGuard } from './popup-slider-guard';
import { CatalogPopupView } from './popup-view';
import { CatalogSkeleton } from './skeleton';
import { CatalogController } from './catalog-controller';
import { sendCatalogEvent, sourceFromAnchor } from 'vibecodeconnector.catalog-analytics';

import { sendCatalogAnalytics } from './utils/analytics';
import { type TabConfig } from './catalog';

const SEARCH_DEBOUNCE_MS = 300;
const SKELETON_TILES = 5;
const EMPTY_TILES_ON_PAGINATION = 3;
const SCROLL_THRESHOLD_PX = 60;
const DISABLE_SCROLLING_CLASS = 'ui-system-dialog__disable-scrolling';

export type CatalogStateModeValue = 'normal' | 'empty' | 'no-access';

export const CatalogStateMode = Object.freeze({
	Normal: 'normal',
	Empty: 'empty',
	NoAccess: 'no-access',
});

function resolveStateMode(stateMode: ?CatalogStateModeValue): CatalogStateModeValue
{
	return Object.values(CatalogStateMode).includes(stateMode) ? stateMode : CatalogStateMode.Normal;
}

export class CatalogPopup
{
	#tabs: Array<TabConfig>;
	#pageSize: number;
	#stateMode: CatalogStateModeValue;
	#catalogController: CatalogController | null = null;
	#unsubscribeCatalog: (() => void) | null = null;
	#unsubscribeItems: (() => void) | null = null;
	#emptyState: CatalogEmptyState;
	#noAccessState: CatalogNoAccessState;
	#skeleton: CatalogSkeleton;
	#positioner: CatalogPopupPositioner;
	#sliderGuard: CatalogPopupSliderGuard;
	#onCloseHandlers: Array<() => void> = [];

	#dialog: Dialog | null = null;
	#isShown: boolean = false;
	#bindNode: HTMLElement | null = null;
	#rootNode: HTMLElement | null = null;
	#view: CatalogPopupView | null = null;
	#searchTimer: number | null = null;
	#ownsScrollLock: boolean = false;

	constructor(options: {
		tabs: Array<TabConfig>,
		pageSize: number,
		stateMode?: CatalogStateModeValue,
	})
	{
		this.#tabs = options.tabs;
		this.#pageSize = options.pageSize;
		this.#stateMode = resolveStateMode(options.stateMode);

		this.#skeleton = new CatalogSkeleton();
		this.#emptyState = new CatalogEmptyState();
		this.#noAccessState = new CatalogNoAccessState();
		this.#positioner = new CatalogPopupPositioner({
			getRootNode: () => this.#rootNode,
			getBindNode: () => this.#bindNode,
			onReposition: () => this.#view?.updateSubtitleClamps(),
		});
		this.#sliderGuard = new CatalogPopupSliderGuard({
			getRootNode: () => this.#rootNode,
		});
	}

	subscribeOnClose(handler: () => void): void
	{
		this.#onCloseHandlers.push(handler);
	}

	isShown(): boolean
	{
		return this.#isShown;
	}

	adoptLoadingPopup(loadingPopup: any): boolean
	{
		const popup = loadingPopup?.takeOver(() => this.#fireCloseHandlers());
		if (popup === null || popup === undefined)
		{
			return false;
		}

		this.#dialog = popup.dialog;
		this.#rootNode = popup.rootNode;
		this.#bindNode = popup.bindNode;
		this.#isShown = true;
		this.#positioner.bind();
		this.#sliderGuard.bind();
		sendCatalogEvent('catalog_open', 'success', this.#bindNode ? sourceFromAnchor(this.#bindNode) : undefined);

		if (this.#hasStateCard())
		{
			Dom.removeClass(this.#rootNode, 'vibecode-catalog-loading__dialog-root');
			this.#setRootContent(this.#renderStateCard());
			this.#enableScrollLock();
		}
		else
		{
			Dom.removeClass(this.#rootNode, 'vibecode-catalog-loading__dialog-root');
			Dom.addClass(this.#rootNode, 'vibecode-catalog__dialog-root');
			this.#initializePopup();
		}

		this.#syncLayout();
		this.#view?.focusSearch();

		return true;
	}

	show(bindNode: HTMLElement | null): void
	{
		if (bindNode)
		{
			this.#bindNode = bindNode;
		}

		if (this.#dialog === null)
		{
			const hasStateCard = this.#hasStateCard();
			this.#rootNode = hasStateCard
				? Tag.render`<div></div>`
				: Tag.render`<div class="vibecode-catalog__dialog-root"></div>`;
			this.#resetViewState();
			this.#setRootContent(
				hasStateCard
					? this.#renderStateCard()
					: this.#skeleton.renderPopup(SKELETON_TILES),
			);
			this.#dialog = new Dialog({
				hasHorizontalPadding: false,
				hasVerticalPadding: false,
				content: this.#rootNode,
				hasCloseButton: true,
				hasOverlay: true,
				disableScrolling: hasStateCard,
				closeByEsc: true,
				closeByClickOutside: true,
				events: {
					onShow: () => {
						this.#isShown = true;
						this.#positioner.bind();
						this.#sliderGuard.bind();
						this.#syncLayout();
						sendCatalogEvent('catalog_open', 'success', this.#bindNode ? sourceFromAnchor(this.#bindNode) : undefined);
					},
					onAfterShow: () => {
						this.#syncLayout();
						this.#view?.focusSearch();
					},
					onHide: () => this.#fireCloseHandlers(),
				},
			});
			if (!hasStateCard)
			{
				this.#initializePopup();
			}
		}
		else if (this.#isShown)
		{
			this.#syncLayout();
			this.#view?.focusSearch();

			return;
		}

		this.#dialog.show();
	}

	// a state card is the whole content of the popup: no tabs, no list, no requests
	#hasStateCard(): boolean
	{
		return this.#stateMode !== CatalogStateMode.Normal;
	}

	#renderStateCard(): HTMLElement
	{
		return this.#stateMode === CatalogStateMode.NoAccess
			? this.#noAccessState.render()
			: this.#emptyState.render();
	}

	#invalidateController(controller: CatalogController): void
	{
		void controller.invalidate();
	}

	#initializePopup(): void
	{
		if (!this.#rootNode || this.#dialog === null)
		{
			return;
		}

		this.#resetViewState();
		const controller = new CatalogController({ tabs: this.#tabs, pageSize: this.#pageSize });
		this.#catalogController = controller;
		const marketUrl = Extension.getSettings('vibecodeconnector.catalog').get('marketUrl', null);
		const view = new CatalogPopupView({
			tabs: this.#tabs,
			discoveryState: controller.getListState(),
			onTabSelect: (key) => {
				sendCatalogAnalytics({ event: 'click_tab', p1: key });
				controller.selectNavigation(key);
				// the search covers every tab, so a chip picked during it leaves the search for its tab
				this.#clearSearchTimer();
				if (view.getSearchQuery() !== '')
				{
					view.clearSearch();
				}
				this.#applySearch();
			},
			onCreateClosed: () => this.#invalidateController(controller),
			onRetryRequested: (selection) => {
				void controller.retry(selection);
			},
			onOverviewRetryRequested: async () => {
				if (await controller.loadOverview(true))
				{
					await controller.loadActive();
				}
			},
			onReaction: (itemId, selected) => {
				void controller.setReaction(itemId, selected);
			},
			onFavoriteToggle: (itemId, selected) => {
				void controller.setFavorite(itemId, selected);
			},
			onPinToggle: (itemId, pinned) => {
				void controller.setPinned(itemId, pinned);
			},
			onItemChanged: (itemId, fields) => controller.updateItem(itemId, fields),
			onItemRenamed: (item) => {
				void controller.handleItemRenamed(item);
			},
			onItemDeleted: (item) => controller.handleItemDeleted(item.id),
			onReloadRequested: () => this.#invalidateController(controller),
			onShelfLoadMore: (selection) => {
				void controller.loadNext(selection);
			},
			onItemActionCommitted: (action) => controller.handleItemActionCommitted(action),
			onSearchReset: () => {
				this.#clearSearchTimer();
				view.clearSearch();
				this.#applySearch();
				view.focusSearch();
			},
			onSearchInput: () => this.#scheduleSearch(),
			onSearchClear: () => {
				this.#clearSearchTimer();
				this.#applySearch();
			},
			onScroll: () => this.#onMaybeLoadMore(),
			onChatOpen: () => this.close(),
			onMarket: Type.isStringFilled(marketUrl) ? () => {
				sendCatalogAnalytics({ event: 'click_tab', p1: 'market' });
				BX.SidePanel.Instance.open(marketUrl);
			} : undefined,
			useSearch: true,
			initialSkeletonTiles: SKELETON_TILES,
			paginationSkeletonTiles: EMPTY_TILES_ON_PAGINATION,
		});
		this.#view = view;
		this.#setRootContent(view.render());
		this.#unsubscribeCatalog = controller.subscribe((state) => {
			const errors = [state.overviewError, ...state.groups.map((group) => group.error)];
			if (errors.some((error) => ['CATALOG_UNAVAILABLE', 'ACCESS_DENIED'].includes(error?.code)))
			{
				this.#stateMode = CatalogStateMode.NoAccess;
				this.#clearSearchTimer();
				this.#resetViewState();
				Dom.removeClass(this.#rootNode, 'vibecode-catalog__dialog-root');
				this.#setRootContent(this.#renderStateCard());
				this.#enableScrollLock();
				this.#syncLayout();

				return;
			}
			view.renderDiscovery(state);
			this.#syncLayout();
		});
		this.#unsubscribeItems = controller.subscribeItems((itemIds) => {
			view.updateItems(itemIds);
			this.#syncLayout();
		});
		void controller.open();
		this.#syncLayout();
		view.focusSearch();
	}

	close(): void
	{
		this.#dialog?.hide();
	}

	#fireCloseHandlers(): void
	{
		this.#releaseScrollLock();
		this.#positioner.reset();
		this.#sliderGuard.reset();

		if (this.#searchTimer)
		{
			clearTimeout(this.#searchTimer);
			this.#searchTimer = null;
		}

		this.#isShown = false;
		this.#resetViewState();
		this.#dialog = null;
		this.#bindNode = null;
		this.#rootNode = null;
		this.#view = null;

		for (const handler of this.#onCloseHandlers)
		{
			handler();
		}
	}

	#enableScrollLock(): void
	{
		if (this.#ownsScrollLock)
		{
			return;
		}

		Dom.addClass(document.body, DISABLE_SCROLLING_CLASS);
		this.#ownsScrollLock = true;
	}

	#releaseScrollLock(): void
	{
		if (!this.#ownsScrollLock)
		{
			return;
		}

		Dom.removeClass(document.body, DISABLE_SCROLLING_CLASS);
		this.#ownsScrollLock = false;
	}

	#setRootContent(content: HTMLElement): void
	{
		if (!this.#rootNode)
		{
			return;
		}

		Dom.clean(this.#rootNode);
		Dom.append(content, this.#rootNode);
	}

	#resetViewState(): void
	{
		this.#unsubscribeCatalog?.();
		this.#unsubscribeCatalog = null;
		this.#unsubscribeItems?.();
		this.#unsubscribeItems = null;
		this.#catalogController?.destroy();
		this.#catalogController = null;
		this.#view?.destroy();
		this.#view = null;
	}

	#onMaybeLoadMore(): void
	{
		if (!this.#catalogController || !this.#view?.isScrollThresholdReached(SCROLL_THRESHOLD_PX))
		{
			return;
		}

		for (const group of this.#catalogController.getListState().groups
			.filter((entry) => !['department', 'new', 'popular'].includes(entry.key)))
		{
			void this.#catalogController.loadNext(group.key);
		}
	}

	#applySearch(): void
	{
		this.#catalogController?.setQuery(this.#view?.getSearchQuery() ?? '');
	}

	#scheduleSearch(): void
	{
		this.#clearSearchTimer();
		this.#searchTimer = setTimeout(() => {
			this.#searchTimer = null;
			this.#applySearch();
		}, SEARCH_DEBOUNCE_MS);
	}

	#clearSearchTimer(): void
	{
		if (this.#searchTimer)
		{
			clearTimeout(this.#searchTimer);
			this.#searchTimer = null;
		}
	}

	#syncLayout(): void
	{
		this.#view?.updateSubtitleClamps();
		this.#positioner.position();
	}
}

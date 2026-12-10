import { Dom, Event, Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Headline, Text as UiText } from 'ui.system.typography';

import { CatalogCardObserver, catalogSource } from 'vibecodeconnector.catalog-analytics';

import { CatalogSkeleton } from '../skeleton';
import { type CatalogItemFields } from '../catalog-item-store';
import {
	type CatalogItem,
	type CatalogItemActionCallbacks,
	type CatalogListGroup,
	type CatalogListState,
	type TabController,
} from '../tab-controller';
import { type CatalogSelection } from '../catalog';
import { CatalogPopupItem } from './popup-item';
import { CatalogPopupShelf } from './popup-shelf';
import { CatalogPopupShelfItem } from './popup-shelf-item';

type CatalogPopupListOptions = CatalogItemActionCallbacks & {
	onScroll: () => void,
	onChatOpen?: () => void,
	onRetryRequested?: (selection: CatalogSelection) => void,
	onOverviewRetryRequested?: () => void,
	onSearchReset?: () => void,
	onReaction?: (itemId: number, selected: boolean) => void,
	onFavoriteToggle?: (itemId: number, selected: boolean) => void,
	onPinToggle?: (itemId: number, pinned: boolean) => void,
	onItemChanged?: (itemId: number, fields: CatalogItemFields) => void,
	onItemRenamed?: (item: CatalogItem) => void,
	onItemDeleted?: (item: CatalogItem) => void,
	onReloadRequested?: () => void,
	onShelfLoadMore?: (selection: CatalogSelection) => void,
	// what held the focus left the list and no card is left to take it; without it the list keeps the focus
	onFocusLost?: () => void,
	initialSkeletonTiles: number,
	paginationSkeletonTiles: number,
};

type CatalogRenderedItem = {
	item: CatalogItem,
	component: CatalogPopupItem | CatalogPopupShelfItem,
	node: HTMLElement,
};

type CatalogFocusAnchor = {
	node: HTMLElement,
	testId: string | null,
};

type CatalogFocusPlace = CatalogFocusAnchor & {
	groupKey: CatalogSelection,
	index: number,
};

type CatalogRenderedGroup = {
	controller: TabController,
	shelf?: CatalogPopupShelf,
	node: HTMLElement,
	list: HTMLElement,
	status: HTMLElement,
	statusKey: string,
	items: Map<number, CatalogRenderedItem>,
};

/**
 * Draws the selections of the catalog. Membership and order come with renderDiscovery(); the
 * fields of an item come from its record, and updateItems() redraws its cards in place.
 */
export class CatalogPopupList
{
	#cardObserver: CatalogCardObserver = new CatalogCardObserver();
	#onScroll: () => void;
	#onChatOpen: (() => void) | null;
	#initialSkeletonTiles: number;
	#paginationSkeletonTiles: number;
	#skeleton: CatalogSkeleton = new CatalogSkeleton();
	#bodyNode: HTMLElement | null = null;
	#discoveryOptions: CatalogPopupListOptions;
	#groupsNode: HTMLElement | null = null;
	#groups: Map<CatalogSelection, CatalogRenderedGroup> = new Map();
	#discoveryStatusNode: HTMLElement | null = null;
	#discoveryStatusKey: string = '';
	#overviewErrorNode: HTMLElement | null = null;
	#scrollRevision: number | null = null;
	#shelfOffsets: WeakMap<TabController, number> = new WeakMap();
	// the card that had the focus last and its part that had it, the card itself when testId is null
	#focusAnchor: CatalogFocusAnchor | null = null;

	constructor(options: CatalogPopupListOptions)
	{
		this.#onScroll = options.onScroll;
		this.#onChatOpen = options.onChatOpen ?? null;
		this.#initialSkeletonTiles = options.initialSkeletonTiles;
		this.#paginationSkeletonTiles = options.paginationSkeletonTiles;
		this.#discoveryOptions = options;
	}

	render(): HTMLElement
	{
		if (this.#bodyNode)
		{
			return this.#bodyNode;
		}

		this.#bodyNode = Tag.render`<div class="vibecode-catalog__body" tabindex="-1"></div>`;

		Event.bind(this.#bodyNode, 'scroll', this.#onScroll);
		Event.bind(this.#bodyNode, 'focusin', this.#onFocusIn);

		return this.#bodyNode;
	}

	renderDiscovery(state: CatalogListState): void
	{
		if (!this.#bodyNode)
		{
			return;
		}

		this.#cardObserver.reset();
		const focused = this.#getFocusedNode();
		const focusPlace = this.#findFocusPlace();
		const resetScroll = this.#scrollRevision !== state.scrollRevision;
		const scrollTop = resetScroll ? 0 : this.#bodyNode.scrollTop;
		this.#scrollRevision = state.scrollRevision;
		this.#groupsNode ??= Tag.render`<div class="vibecode-catalog__groups"></div>`;
		if (this.#groupsNode.parentNode !== this.#bodyNode)
		{
			Dom.clean(this.#bodyNode);
			Dom.append(this.#groupsNode, this.#bodyNode);
		}
		Dom.addClass(this.#bodyNode, 'vibecode-catalog__body--discovery');

		this.#removeInactiveGroups(state.groups);

		const nodes = [];
		for (const group of state.groups)
		{
			const rendered = this.#renderGroup(group, state.query.length > 0);
			const isEmpty = group.loaded && !group.loading && !group.error && group.items.length === 0;
			if (!isEmpty)
			{
				nodes.push(rendered.node);
			}
		}

		const statusKey = this.#getDiscoveryStatusKey(state);
		if (statusKey !== this.#discoveryStatusKey)
		{
			this.#discoveryStatusKey = statusKey;
			this.#discoveryStatusNode = statusKey ? this.#renderDiscoveryStatus(statusKey) : null;
		}

		if (this.#discoveryStatusNode)
		{
			nodes.push(this.#discoveryStatusNode);
		}

		if (state.overviewError)
		{
			this.#overviewErrorNode ??= this.#renderGroupError(() => {
				this.#discoveryOptions.onOverviewRetryRequested?.();
			});
			nodes.push(this.#overviewErrorNode);
		}
		else
		{
			this.#overviewErrorNode = null;
		}
		this.#syncChildren(this.#groupsNode, nodes);
		this.#bodyNode.scrollTop = scrollTop;
		this.#restoreFocus(focused, focusPlace);
	}

	#getFocusedNode(): HTMLElement | null
	{
		const focused = document.activeElement;

		return focused !== this.#bodyNode && this.#bodyNode?.contains(focused) ? focused : null;
	}

	#onFocusIn = (event: FocusEvent): void => {
		const target = event.target;
		this.#focusAnchor = null;
		for (const group of this.#groups.values())
		{
			for (const entry of group.items.values())
			{
				if (entry.node.contains(target))
				{
					const testId = target === entry.node ? null : (target.dataset?.testid ?? null);
					this.#focusAnchor = { node: entry.node, testId };

					return;
				}
			}
		}
	};

	#findFocusPlace(): CatalogFocusPlace | null
	{
		if (!this.#focusAnchor)
		{
			return null;
		}

		for (const [groupKey, group] of this.#groups)
		{
			const index = [...group.list.children].indexOf(this.#focusAnchor.node);
			if (index >= 0)
			{
				return { ...this.#focusAnchor, groupKey, index };
			}
		}

		return null;
	}

	/**
	 * Keeps the focus in the catalog when a render moves or removes what held it.
	 * - A card that stays keeps it: moving a card to its new place in the order detaches it for
	 *   a moment, which drops the focus held inside it, so the same control gets it back.
	 * - A card that left the list, the one with the focus or the one whose menu ran the action,
	 *   hands it to the same part of the next card, of the previous one if it was the last.
	 * - With no card to take it the focus leaves the list through onFocusLost().
	 * - The focus already outside the list stays where it is.
	 */
	#restoreFocus(focused: HTMLElement | null, place: CatalogFocusPlace | null): void
	{
		if (focused?.isConnected)
		{
			if (document.activeElement !== focused)
			{
				focused.focus({ preventScroll: true });
			}

			return;
		}

		if ((!focused && !place) || place?.node.isConnected)
		{
			return;
		}

		if (place && this.#focusAnchor?.node === place.node)
		{
			this.#focusAnchor = null;
		}

		const active = document.activeElement;
		if (active && active !== document.body && active.isConnected)
		{
			return;
		}

		const target = place ? this.#findNeighborTarget(place) : null;
		if (target)
		{
			target.focus();
		}
		else if (this.#discoveryOptions.onFocusLost)
		{
			this.#discoveryOptions.onFocusLost();
		}
		else
		{
			this.#bodyNode?.focus({ preventScroll: true });
		}
	}

	#findNeighborTarget(place: CatalogFocusPlace): HTMLElement | null
	{
		const group = this.#groups.get(place.groupKey);
		const siblings = group?.node.isConnected ? [...group.list.children] : [];
		const neighbor = siblings[place.index] ?? siblings[place.index - 1] ?? null;
		if (!neighbor)
		{
			return null;
		}

		const same = place.testId === null
			? neighbor
			: neighbor.querySelector(`[data-testid="${CSS.escape(place.testId)}"]`)
		;

		return [same, neighbor, neighbor.querySelector('button')]
			.find((node) => node instanceof HTMLElement && node.tabIndex >= 0 && !node.disabled) ?? null
		;
	}

	/**
	 * The records of these items changed: every card showing one of them is redrawn in place.
	 */
	updateItems(itemIds: Array<number>): void
	{
		const changed = new Set(itemIds);
		for (const group of this.#groups.values())
		{
			for (const [itemId, entry] of group.items)
			{
				if (changed.has(itemId))
				{
					entry.component.update();
				}
			}
		}
	}

	#removeInactiveGroups(groups: Array<CatalogListGroup>): void
	{
		const activeKeys = new Set(groups.map((group) => group.key));
		for (const [key, rendered] of this.#groups)
		{
			if (!activeKeys.has(key))
			{
				this.#destroyGroup(rendered);
				this.#groups.delete(key);
			}
		}
	}

	resetScroll(): void
	{
		if (this.#bodyNode)
		{
			this.#bodyNode.scrollTop = 0;
		}
	}

	#renderGroup(group: CatalogListGroup, isSearch: boolean): CatalogRenderedGroup
	{
		let rendered = this.#groups.get(group.key);
		if (rendered && rendered.controller !== group.controller)
		{
			this.#destroyGroup(rendered);
			rendered = null;
		}

		if (!rendered)
		{
			const list = Tag.render`<ul class="vibecode-catalog__list vibecode-catalog__list--group"></ul>`;
			const status = Tag.render`<div class="vibecode-catalog__group-status"></div>`;
			const titleKey = group.key === 'search_archive'
				? 'VIBECODECONNECTOR_CATALOG_SEARCH_GROUP_ARCHIVE'
				: 'VIBECODECONNECTOR_CATALOG_SEARCH_GROUP_APPS'
			;
			const title = isSearch ? Headline.render(Loc.getMessage(titleKey), {
				tag: 'h4',
				size: 'xs',
				className: 'vibecode-catalog__group-title',
			}) : '';
			const shelf = this.#createShelf(group, list, status);
			const node = shelf ? shelf.render() : Tag.render`
				<section class="vibecode-catalog__group" data-testid="vibecode-catalog-group-${group.key}">
					${title}
					${list}
					${status}
				</section>
			`;
			rendered = { controller: group.controller, shelf, node, list, status, statusKey: '', items: new Map() };
			this.#groups.set(group.key, rendered);
		}

		const itemIds = new Set(group.items.map((item) => item.id));
		for (const [id, entry] of rendered.items)
		{
			if (!itemIds.has(id))
			{
				entry.component.destroy?.();
				Dom.remove(entry.node);
				rendered.items.delete(id);
			}
		}
		const nodes = group.items.map((item) => this.#renderGroupItem(item, group, rendered));
		this.#syncChildren(rendered.list, nodes);
		Dom.attr(rendered.node, 'aria-busy', group.loading ? 'true' : 'false');

		rendered.statusKey = this.#renderGroupStatus(group, rendered);
		rendered.shelf?.update({
			loading: group.loading,
			hasMore: group.nextCursor !== null,
			failed: Boolean(group.error),
		});

		return rendered;
	}

	#createShelf(group: CatalogListGroup, list: HTMLElement, status: HTMLElement): CatalogPopupShelf | null
	{
		if (!['department', 'new', 'popular'].includes(group.key))
		{
			return null;
		}

		return new CatalogPopupShelf({
			key: group.key,
			list,
			status,
			offset: this.#shelfOffsets.get(group.controller) ?? 0,
			onLoadMore: () => this.#discoveryOptions.onShelfLoadMore?.(group.key),
		});
	}

	#renderGroupItem(item: CatalogItem, group: CatalogListGroup, rendered: CatalogRenderedGroup): HTMLElement
	{
		let entry = rendered.items.get(item.id);
		// another record under the same id belongs to another session of the store
		if (entry && entry.item !== item)
		{
			entry.component.destroy?.();
			entry = null;
		}

		if (!entry)
		{
			const component = this.#createDiscoveryItem(item, group);
			entry = { item, component, node: component.render() };
			rendered.items.set(item.id, entry);
		}

		this.#cardObserver.observe(entry.node, item.id, catalogSource(group.key));

		return entry.node;
	}

	#renderGroupStatus(group: CatalogListGroup, rendered: CatalogRenderedGroup): string
	{
		const statusKey = `${group.loading}:${group.items.length === 0}:${Boolean(group.error)}`;
		if (statusKey !== rendered.statusKey)
		{
			Dom.clean(rendered.status);
			if (group.loading && (!rendered.shelf || group.items.length === 0))
			{
				Dom.append(this.#renderLoading(group.items.length === 0), rendered.status);
			}

			if (group.error)
			{
				Dom.append(this.#renderGroupError(() => {
					this.#discoveryOptions.onRetryRequested?.(group.key);
				}), rendered.status);
			}
		}

		return statusKey;
	}

	#createDiscoveryItem(item: CatalogItem, group: CatalogListGroup): CatalogPopupItem | CatalogPopupShelfItem
	{
		const ItemComponent = ['department', 'new', 'popular'].includes(group.key)
			? CatalogPopupShelfItem : CatalogPopupItem;

		return new ItemComponent(item, group.actionContext.tab, {
			onReaction: (selected) => this.#discoveryOptions.onReaction?.(item.id, selected),
			onFavoriteToggle: (selected) => this.#discoveryOptions.onFavoriteToggle?.(item.id, selected),
			analyticsSource: catalogSource(group.key),
			onPinToggle: (pinned) => this.#discoveryOptions.onPinToggle?.(item.id, pinned),
			onItemChanged: (fields) => this.#discoveryOptions.onItemChanged?.(item.id, fields),
			onItemActionPending: (action) => this.#discoveryOptions.onItemActionPending?.(action),
			onItemActionCommitted: (action) => this.#discoveryOptions.onItemActionCommitted?.(action),
			onItemActionError: (action, error) => this.#discoveryOptions.onItemActionError?.(action, error),
			onRenamed: () => this.#discoveryOptions.onItemRenamed?.(item),
			onDeleted: () => this.#discoveryOptions.onItemDeleted?.(item),
			onReloadRequested: () => this.#discoveryOptions.onReloadRequested?.(),
			onChatOpen: () => this.#onChatOpen?.(),
			showHiddenBadge: group.actionContext.archive,
			showNewBadge: group.key !== 'new',
		});
	}

	#getDiscoveryStatusKey(state: CatalogListState): string
	{
		const isWaitingForOverview = state.overviewLoading && state.groups.every((group) => (
			!group.loaded && !group.loading && !group.error && group.items.length === 0
		));
		if (isWaitingForOverview)
		{
			return 'loading';
		}

		if (state.groups.length === 0)
		{
			return '';
		}
		const isEmpty = state.groups.every((group) => group.loaded
			&& !group.loading && !group.error && group.items.length === 0);
		if (!isEmpty)
		{
			return '';
		}

		return state.query.length > 0 ? 'search-empty' : state.selectedKey;
	}

	#renderDiscoveryStatus(key: string): HTMLElement
	{
		if (key === 'loading')
		{
			return this.#renderLoading(true);
		}
		const messageIds = {
			'search-empty': 'VIBECODECONNECTOR_CATALOG_SEARCH_EMPTY_TITLE',
			archive: 'VIBECODECONNECTOR_CATALOG_HIDDEN_EMPTY',
			favorite: 'VIBECODECONNECTOR_CATALOG_FAVORITE_EMPTY',
		};
		const title = Headline.render(Loc.getMessage(messageIds[key] ?? 'VIBECODECONNECTOR_CATALOG_TAB_EMPTY'), {
			tag: 'h4',
			size: 'xs',
			className: 'vibecode-catalog__group-title',
		});
		const resetButton = key === 'search-empty' ? new Button({
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			text: Loc.getMessage('VIBECODECONNECTOR_CATALOG_SEARCH_RESET'),
			dataset: { testid: 'vibecode-catalog-search-reset' },
			props: { type: 'button' },
			onclick: () => this.#discoveryOptions.onSearchReset?.(),
		}).render() : '';

		return Tag.render`
			<div class="vibecode-catalog__discovery-empty" data-testid="vibecode-catalog-${key}">
				${title}
				${resetButton}
			</div>
		`;
	}

	#renderLoading(initial: boolean): HTMLElement
	{
		const list = Tag.render`
			<ul class="vibecode-catalog__list vibecode-catalog__list--group" aria-busy="true"></ul>
		`;
		this.#skeleton.appendItems(list, initial ? this.#initialSkeletonTiles : this.#paginationSkeletonTiles);

		return list;
	}

	#renderGroupError(onRetry: () => void): HTMLElement
	{
		const text = UiText.render(Loc.getMessage('VIBECODECONNECTOR_CATALOG_LIST_LOAD_ERROR'), {
			tag: 'p',
			size: 'sm',
			className: 'vibecode-catalog__group-error-text',
		});
		const retry = new Button({
			size: ButtonSize.MEDIUM,
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			text: Loc.getMessage('VIBECODECONNECTOR_CATALOG_LIST_LOAD_RETRY'),
			dataset: { testid: 'vibecode-catalog-group-retry' },
			props: { type: 'button' },
			onclick: () => {
				this.#bodyNode?.focus({ preventScroll: true });
				onRetry();
			},
		});

		return Tag.render`<div class="vibecode-catalog__group-error" role="alert">${text}${retry.render()}</div>`;
	}

	#syncChildren(parent: HTMLElement, nodes: Array<HTMLElement>): void
	{
		const desired = new Set(nodes);
		const children = [...parent.children];
		for (const node of children)
		{
			if (!desired.has(node))
			{
				Dom.remove(node);
			}
		}
		nodes.forEach((node, index) => {
			const current = parent.children[index];
			if (current && current !== node)
			{
				Dom.insertBefore(node, current);
			}
			else if (!current)
			{
				Dom.append(node, parent);
			}
		});
	}

	#destroyGroup(group: CatalogRenderedGroup): void
	{
		if (group.shelf)
		{
			this.#shelfOffsets.set(group.controller, group.shelf.getOffset());
			group.shelf.destroy();
		}

		for (const entry of group.items.values())
		{
			entry.component.destroy?.();
		}
		Dom.remove(group.node);
	}

	isScrollThresholdReached(thresholdPx: number): boolean
	{
		if (!this.#bodyNode)
		{
			return false;
		}

		const distance = this.#bodyNode.scrollHeight - this.#bodyNode.scrollTop - this.#bodyNode.clientHeight;

		return distance <= thresholdPx;
	}

	/**
	 * Marks the descriptions their max height cuts off: they fade out under the "more" button.
	 */
	updateSubtitleClamps(): void
	{
		if (!this.#bodyNode || !this.#bodyNode.isConnected)
		{
			return;
		}

		const descriptions = this.#bodyNode.querySelectorAll(
			'.vibecode-catalog__item-description:not(.vibecode-catalog__item-description--expanded)',
		);
		const toggles = [];
		for (const description of descriptions)
		{
			const subtitle = description.querySelector('.vibecode-catalog__item-subtitle');
			if (subtitle)
			{
				toggles.push([description, subtitle.scrollHeight > subtitle.clientHeight + 1]);
			}
		}

		for (const [description, isClamped] of toggles)
		{
			Dom.toggleClass(description, 'vibecode-catalog__item-description--clamped', isClamped);
		}
	}

	destroy(): void
	{
		this.#cardObserver.destroy();
		if (this.#bodyNode)
		{
			Event.unbind(this.#bodyNode, 'scroll', this.#onScroll);
			Event.unbind(this.#bodyNode, 'focusin', this.#onFocusIn);
		}
		this.#focusAnchor = null;

		for (const group of this.#groups.values())
		{
			this.#destroyGroup(group);
		}
		this.#groups.clear();
		this.#groupsNode = null;
		this.#discoveryStatusNode = null;
		this.#discoveryStatusKey = '';
		this.#overviewErrorNode = null;
		this.#scrollRevision = null;
		this.#bodyNode = null;
	}
}

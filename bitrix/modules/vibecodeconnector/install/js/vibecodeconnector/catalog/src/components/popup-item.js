import { ajax, Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { Center as NotificationCenter } from 'ui.notification';
import { Menu } from 'ui.system.menu';
import { Text as UiText, Headline } from 'ui.system.typography';
import { openPlatformUrl } from 'vibecodeconnector.open-platform';

import { type TabConfig } from '../catalog';
import { type CatalogItemFields } from '../catalog-item-store';
import { type CatalogItem, type CatalogItemActionCallbacks } from '../tab-controller';
import { startCatalogLaunch, finishCatalogLaunch, type CatalogSource } from 'vibecodeconnector.catalog-analytics';
import { renderItemCounter } from '../utils/counter.js';
import { renderIcon } from '../utils/icons.js';
import {
	hasCatalogAppOpenTarget,
	openCatalogApp,
	openCatalogChat,
	openUrl,
	type OpenAppTarget,
} from '../utils/links';
import { isItemClickOpensChatEnabled } from '../utils/settings';
import { CatalogPopupItemFavoriteButton } from './popup-item-favorite-button';
import { CatalogPopupItemPinAction } from './popup-item-pin-action';
import { CatalogPopupItemHideAction } from './popup-item-hide-action';
import { CatalogPopupItemCreateChatAction } from './popup-item-create-chat-action';
import { CatalogPopupItemDeleteAction } from './popup-item-delete-action';
import { CatalogPopupItemRenameAction } from './popup-item-rename-action';
import { CatalogPopupItemShareAction } from './popup-item-share-action';
import { CatalogPopupItemReaction } from './popup-item-reaction';

const KIND_APPLICATION = 'application';

const RECORD_OPEN_ACTION = 'vibecodeconnector.Catalog.recordOpen';

const OPEN_CHAT_ACTION = 'vibecodeconnector.Catalog.openChat';

export type CatalogPopupItemCallbacks = CatalogItemActionCallbacks & {
	analyticsSource?: CatalogSource,
	onReaction?: (selected: boolean) => void,
	onFavoriteToggle?: (selected: boolean) => void,
	onPinToggle?: (pinned: boolean) => void,
	// a chat binding the server confirmed: the item store redraws every card of the item
	onItemChanged?: (fields: CatalogItemFields) => void,
	onRenamed?: () => void,
	onDeleted?: (item: CatalogItem) => void,
	onReloadRequested?: () => void,
	onChatOpen?: () => void,
	showHiddenBadge?: boolean,
	showNewBadge?: boolean,
};

/**
 * A card of a catalog item. It draws the item it was given and redraws it in place on update():
 * the card node, its buttons and the focus inside them survive any change of the item fields.
 */
export class CatalogPopupItem
{
	#item: CatalogItem;
	#reaction: CatalogPopupItemReaction | null = null;
	#favoriteButton: CatalogPopupItemFavoriteButton;
	#pinAction: CatalogPopupItemPinAction;
	#hideAction: CatalogPopupItemHideAction;
	#createChatAction: CatalogPopupItemCreateChatAction;
	#deleteAction: CatalogPopupItemDeleteAction;
	#renameAction: CatalogPopupItemRenameAction;
	#shareAction: CatalogPopupItemShareAction;
	#callbacks: CatalogPopupItemCallbacks;
	#showHiddenBadge: boolean;
	#node: HTMLElement | null = null;
	#iconNode: HTMLElement | null = null;
	#titleRowNode: HTMLElement | null = null;
	#subtitleNode: HTMLElement | null = null;
	#metaNode: HTMLElement | null = null;
	#authorNode: HTMLElement | null = null;
	#metricsNode: HTMLElement | null = null;
	#usageNode: HTMLElement | null = null;
	#counterNode: HTMLElement | null = null;
	#actionsNode: HTMLElement | null = null;
	#actionButtonNode: HTMLElement | null = null;
	#actionMenu: ?Menu = null;
	#clickOpensChat: boolean;
	#chatOpening: boolean = false;
	#scrollBody: HTMLElement | null = null;
	#scrollShelf: HTMLElement | null = null;
	#headPopupAdjustBound: boolean = false;

	constructor(item: CatalogItem, tab: TabConfig | null = null, callbacks: CatalogPopupItemCallbacks = {})
	{
		this.#item = item;
		this.#callbacks = callbacks;
		if (callbacks.onReaction)
		{
			this.#reaction = new CatalogPopupItemReaction(item, callbacks.onReaction);
		}
		this.#clickOpensChat = !this.#isApplication() && isItemClickOpensChatEnabled();
		this.#showHiddenBadge = callbacks.showHiddenBadge === true;
		this.#favoriteButton = new CatalogPopupItemFavoriteButton(item, tab, {
			onToggle: callbacks.onFavoriteToggle,
		});
		this.#pinAction = new CatalogPopupItemPinAction(item, {
			onToggle: callbacks.onPinToggle,
		});
		this.#hideAction = new CatalogPopupItemHideAction(item, tab, {
			onItemActionPending: callbacks.onItemActionPending,
			onItemActionCommitted: callbacks.onItemActionCommitted,
			onItemActionError: callbacks.onItemActionError,
		});
		this.#createChatAction = new CatalogPopupItemCreateChatAction(item, {
			onChatOpen: callbacks.onChatOpen,
			onItemChanged: callbacks.onItemChanged,
		});
		this.#deleteAction = new CatalogPopupItemDeleteAction(item, {
			onDeleted: callbacks.onDeleted,
			onReloadRequested: callbacks.onReloadRequested,
		});
		this.#renameAction = new CatalogPopupItemRenameAction(item, tab, {
			onRenamed: callbacks.onRenamed,
		});
		this.#shareAction = new CatalogPopupItemShareAction(item);
	}

	render(): HTMLElement
	{
		if (this.#node)
		{
			return this.#node;
		}

		this.#iconNode = this.#renderItemIcon();
		this.#titleRowNode = this.#renderTitleRow();
		this.#authorNode = this.#renderAuthor();
		this.#metricsNode = Tag.render`
			<div class="vibecode-catalog__item-metrics">${this.#reaction ? this.#reaction.render() : ''}</div>
		`;
		this.#metaNode = Tag.render`
			<div class="vibecode-catalog__item-meta">${this.#authorNode}${this.#metricsNode}</div>
		`;
		this.#actionsNode = Tag.render`<div class="vibecode-catalog__item-actions"></div>`;
		this.#actionButtonNode = this.#renderActionButton();

		this.#node = Tag.render`
			<li class="vibecode-catalog__item" data-id="${this.#item.id}" data-testid="vibecode-catalog-item">
				${this.#iconNode}
				<div class="vibecode-catalog__item-content">
					${this.#titleRowNode}
					${this.#metaNode}
				</div>
				${this.#favoriteButton.render()}
				${this.#actionsNode}
			</li>
		`;
		this.#bindLink(this.#node);
		this.#sync();

		return this.#node;
	}

	/**
	 * Redraws the fields of the item without rebuilding the card.
	 */
	update(): void
	{
		if (!this.#node)
		{
			return;
		}

		this.#iconNode = this.#syncNode(this.#iconNode, this.#renderItemIcon());
		this.#titleRowNode = this.#syncNode(this.#titleRowNode, this.#renderTitleRow());
		this.#authorNode = this.#syncNode(this.#authorNode, this.#renderAuthor());
		this.#sync();
		this.#reaction?.update();
		this.#favoriteButton.update();
	}

	#isHiddenBadgeShown(): boolean
	{
		return this.#showHiddenBadge && this.#item.isHidden === true;
	}

	#sync(): void
	{
		const isClickable = this.#hasOpenTarget();
		Dom.toggleClass(this.#node, 'vibecode-catalog__item--clickable', isClickable);
		Dom.toggleClass(this.#node, 'vibecode-catalog__item--pinned', this.#item.isPinned === true);
		Dom.toggleClass(this.#node, 'vibecode-catalog__item--hidden', this.#isHiddenBadgeShown());
		if (isClickable)
		{
			this.#node.tabIndex = 0;
			this.#node.setAttribute('role', 'link');
		}
		else
		{
			this.#node.removeAttribute('tabindex');
			this.#node.removeAttribute('role');
		}

		// the list toggles the "more" button and the reader expands the text, so the text tells a change
		const subtitle = this.#renderSubtitle();
		if ((this.#subtitleNode?.textContent ?? null) !== (subtitle?.textContent ?? null))
		{
			this.#subtitleNode = this.#syncNode(this.#subtitleNode, subtitle, this.#metaNode);
		}

		if (this.#reaction)
		{
			this.#usageNode = this.#syncNode(this.#usageNode, this.#renderUsage(), this.#reaction.render());
		}
		else
		{
			this.#counterNode = this.#syncNode(this.#counterNode, this.#renderCounter(), null, this.#metricsNode);
		}

		const hasMenu = this.#getActionMenuItems(this.#actionButtonNode).length > 0;
		if (hasMenu && this.#actionButtonNode.parentNode !== this.#actionsNode)
		{
			Dom.append(this.#actionButtonNode, this.#actionsNode);
		}
		else if (!hasMenu)
		{
			Dom.remove(this.#actionButtonNode);
		}
	}

	/**
	 * Puts the fresh node of a part where the previous one was, before the anchor or at the end
	 * of the parent; an unchanged part keeps its node, a part that is gone leaves no node behind.
	 */
	#syncNode(
		current: HTMLElement | null,
		next: HTMLElement | null,
		before: HTMLElement | null = null,
		parent: HTMLElement | null = null,
	): HTMLElement | null
	{
		if (current && next && current.isEqualNode(next))
		{
			return current;
		}

		if (current && next)
		{
			Dom.replace(current, next);
		}
		else if (current)
		{
			Dom.remove(current);
		}
		else if (next && before)
		{
			Dom.insertBefore(next, before);
		}
		else if (next && parent)
		{
			Dom.append(next, parent);
		}

		return next;
	}

	#renderAuthor(): HTMLElement
	{
		const authorText = this.#item.isMine === true
			? Loc.getMessage('VIBECODECONNECTOR_CATALOG_ITEM_AUTHOR_YOU')
			: (this.#item.ownerName ?? Loc.getMessage('VIBECODECONNECTOR_CATALOG_ITEM_AUTHOR_UNKNOWN'));
		const authorNode = UiText.render(authorText, {
			tag: 'p',
			size: 'xs',
			className: 'vibecode-catalog__item-author',
		});
		authorNode.dataset.testid = 'vibecode-catalog-item-author';
		authorNode.title = authorText;

		return authorNode;
	}

	#renderTitleRow(): HTMLElement
	{
		const row = Tag.render`<div class="vibecode-catalog__item-title-row"></div>`;
		for (const node of [
			this.#renderTitle(),
			this.#renderPinnedMark(),
			this.#isHiddenBadgeShown() ? this.#renderHiddenBadge() : null,
			this.#renderNewBadge(),
		])
		{
			if (node)
			{
				Dom.append(node, row);
			}
		}

		return row;
	}

	#renderTitle(): HTMLElement
	{
		const titleNode = Headline.render(this.#item.title, {
			tag: 'h4',
			size: 'xs',
			className: 'vibecode-catalog__item-title',
		});
		titleNode.dataset.testid = 'vibecode-catalog-item-title';
		titleNode.title = this.#item.title;

		return titleNode;
	}

	#renderPinnedMark(): HTMLElement | null
	{
		if (this.#item.isPinned !== true)
		{
			return null;
		}

		return Tag.render`
			<span
				class="vibecode-catalog__item-pinned-mark"
				data-testid="vibecode-catalog-item-pinned-mark"
				role="img"
				title="${Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_PINNED')}"
				aria-label="${Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_PINNED')}"
			>${renderIcon('s-pin', 14)}</span>
		`;
	}

	#renderHiddenBadge(): HTMLElement
	{
		return Tag.render`
			<span class="vibecode-catalog__item-badge ui-text --2xs" data-testid="vibecode-catalog-item-hidden-badge">
				${Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_HIDDEN')}
			</span>
		`;
	}

	#renderNewBadge(): HTMLElement | null
	{
		if (this.#item.isNew !== true || this.#callbacks.showNewBadge === false)
		{
			return null;
		}

		return Tag.render`
			<span class="vibecode-catalog__item-badge vibecode-catalog__item-badge--new ui-text --2xs" data-testid="vibecode-catalog-item-new-badge">
				${Loc.getMessage('VIBECODECONNECTOR_CATALOG_BADGE_NEW')}
			</span>
		`;
	}

	#renderSubtitle(): HTMLElement | null
	{
		if (this.#item.description === null || this.#item.description === '')
		{
			return null;
		}

		// the list marks the description clamped when the text overflows, then the button shows
		const moreText = Loc.getMessage('VIBECODECONNECTOR_CATALOG_ITEM_DESCRIPTION_MORE');
		const moreButton = UiText.render(moreText, {
			tag: 'button',
			size: 'xs',
			className: 'vibecode-catalog__item-more',
		});
		moreButton.setAttribute('type', 'button');
		moreButton.dataset.testid = 'vibecode-catalog-item-description-more';
		const subtitle = UiText.render(this.#item.description, {
			tag: 'p',
			size: 'xs',
			className: 'vibecode-catalog__item-subtitle',
		});
		const node = Tag.render`
			<div class="vibecode-catalog__item-description">
				${subtitle}
				${moreButton}
			</div>
		`;
		// the fade under the button is as wide as its text
		Dom.style(node, '--vibecode-catalog-item-more-chars', String(moreText.length));
		Event.bind(moreButton, 'click', (event: MouseEvent) => {
			event.stopPropagation();
			const hadFocus = document.activeElement === moreButton;
			Dom.removeClass(node, 'vibecode-catalog__item-description--clamped');
			Dom.addClass(node, 'vibecode-catalog__item-description--expanded');
			if (hadFocus && this.#node?.tabIndex === 0)
			{
				this.#node.focus();
			}
		});

		return node;
	}

	#renderCounter(): HTMLElement | null
	{
		return this.#item.counter !== null && this.#item.counter > 0 ? renderItemCounter(this.#item.counter) : null;
	}

	#renderUsage(): HTMLElement | null
	{
		if (this.#item.usageCount <= 0)
		{
			return null;
		}

		const label = Loc.getMessagePlural('VIBECODECONNECTOR_CATALOG_USAGE', this.#item.usageCount, {
			'#COUNT#': this.#item.usageCount,
		});

		return Tag.render`
			<span class="vibecode-catalog__item-usage ui-text --2xs" aria-label="${label}" title="${label}">
				${renderIcon('person', 14)}
				<span>${this.#item.usageCount}</span>
			</span>
		`;
	}

	destroy(): void
	{
		this.#reaction?.destroy();
		this.#createChatAction.destroy();
		this.#destroyMenu();
		if (this.#actionButtonNode)
		{
			Event.unbindAll(this.#actionButtonNode);
		}

		if (this.#node)
		{
			Event.unbindAll(this.#node);
			this.#node.querySelectorAll('*').forEach((node) => Event.unbindAll(node));
			Dom.remove(this.#node);
		}
		this.#node = null;
	}

	#destroyMenu(): void
	{
		this.#unbindMenuFollowScroll();
		this.#unbindHeadPopupAdjust();
		this.#actionMenu?.destroy();
		this.#actionMenu = null;
	}

	#hasOpenTarget(): boolean
	{
		if (this.#clickOpensChat && this.#hasAppChat())
		{
			return true;
		}

		return hasCatalogAppOpenTarget(this.#item.id, this.#item.viewUrl, this.#isApplication(), this.#item.externalId);
	}

	#isApplication(): boolean
	{
		return this.#item.kind === KIND_APPLICATION;
	}

	#hasAppChat(): boolean
	{
		return Type.isNumber(this.#item.appChatId) && this.#item.appChatId > 0;
	}

	#recordOpen(): void
	{
		ajax.runAction(RECORD_OPEN_ACTION, { data: { catalogItemId: this.#item.id } })
			.catch(console.error);
	}

	#openTarget(): void
	{
		if (this.#clickOpensChat && this.#hasAppChat())
		{
			this.#openAppChat();

			return;
		}

		this.#recordOpen();

		openCatalogApp(this.#buildOpenAppTarget(), openUrl, this.#callbacks.analyticsSource);
	}

	#openAppChat(): void
	{
		if (this.#chatOpening)
		{
			return;
		}

		if (this.#item.appChatAccessible !== true)
		{
			const launch = startCatalogLaunch(this.#item.id, this.#callbacks.analyticsSource, 'chat_open');
			finishCatalogLaunch(launch, 'error');
			this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');

			return;
		}

		this.#chatOpening = true;
		void openCatalogChat(this.#item.appChatId, this.#item.id, this.#callbacks.analyticsSource)
			.then((opened) => {
				if (!opened)
				{
					this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');

					return;
				}

				this.#callbacks.onChatOpen?.();
			})
			.finally(() => {
				this.#chatOpening = false;
			});
	}

	#notify(messageId: string): void
	{
		NotificationCenter.notify({ content: Loc.getMessage(messageId) });
	}

	#buildOpenAppTarget(): OpenAppTarget
	{
		return {
			id: this.#item.id,
			title: this.#item.title,
			viewUrl: this.#item.viewUrl,
			externalId: this.#item.externalId,
			canOpenInIframe: this.#isApplication()
				&& Type.isFunction(BX.SidePanel?.Instance?.open)
				&& Type.isFunction(BX.SidePanel?.Instance?.getSlider),
			ownerId: this.#item.ownerId,
			ownerName: this.#item.ownerName,
			isMine: this.#item.isMine === true,
			iconUrl: this.#item.iconUrl,
			color: this.#item.color,
		};
	}

	#getAppChatMenuItem(): ?{ title: string, onClick: () => void }
	{
		if (this.#clickOpensChat || !this.#hasAppChat() || this.#item.appChatAccessible !== true)
		{
			return null;
		}

		return {
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_OPEN_APP_CHAT'),
			onClick: () => {
				void this.#openAppChatThroughEndpoint();
			},
		};
	}

	async #openAppChatThroughEndpoint(): Promise<void>
	{
		if (this.#chatOpening)
		{
			return;
		}

		this.#chatOpening = true;

		try
		{
			const response = await ajax.runAction(OPEN_CHAT_ACTION, { data: { catalogItemId: this.#item.id } });
			const chatId = Text.toInteger(response?.data?.chatId);

			if (response?.data?.ok !== true || chatId <= 0)
			{
				this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');

				return;
			}

			this.#callbacks.onItemChanged?.({ appChatId: chatId });

			const opened = await openCatalogChat(chatId, this.#item.id, this.#callbacks.analyticsSource);

			if (!opened)
			{
				this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');

				return;
			}

			this.#callbacks.onChatOpen?.();
		}
		catch (error)
		{
			this.#notify('VIBECODECONNECTOR_CATALOG_APP_CHAT_UNAVAILABLE');
			console.error('[vibecodeconnector.catalog] failed to open the app chat', this.#item.id, error);
		}
		finally
		{
			this.#chatOpening = false;
		}
	}

	#getEditInVibeMenuItem(): ?{ title: string, onClick: () => void }
	{
		if (this.#item.editUrl === null || this.#item.isMine !== true)
		{
			return null;
		}

		return {
			title: Loc.getMessage('VIBECODECONNECTOR_CATALOG_MENU_EDIT_IN_VIBE'),
			onClick: () => openPlatformUrl(this.#item.editUrl),
		};
	}

	#getActionMenuItems(trigger: HTMLElement): Array<{
		title: string,
		dataset?: { [string]: string },
		onClick?: () => void,
	}>
	{
		const items = [];
		const orderedMenuItems = [
			this.#pinAction.getMenuItem(),
			this.#favoriteButton.getMenuItem(),
			this.#renameAction.getMenuItem(),
			this.#shareAction.getMenuItem(trigger),
			this.#shareAction.getPublicLinkMenuItem(trigger),
			this.#getEditInVibeMenuItem(),
			this.#getAppChatMenuItem(),
			this.#createChatAction.getMenuItem(),
			this.#hideAction.getMenuItem(),
			this.#deleteAction.getMenuItem(),
		];

		for (const menuItem of orderedMenuItems)
		{
			if (menuItem)
			{
				items.push(menuItem);
			}
		}

		return items;
	}

	// the button is shown while the item has at least one menu command, see #sync()
	#renderActionButton(): HTMLElement
	{
		const actionButtonNode = Tag.render`
			<button
				class="vibecode-catalog__item-action-button"
				type="button"
				aria-label="${Loc.getMessage('VIBECODECONNECTOR_CATALOG_ACTIONS_LABEL')}"
				data-testid="vibecode-catalog-item-action-btn"
			>
				${renderIcon('dots', 24)}
			</button>
		`;

		Event.bind(actionButtonNode, 'click', (event: MouseEvent) => {
			event.preventDefault();
			event.stopPropagation();

			this.#destroyMenu();
			const currentMenuItems = this.#getActionMenuItems(actionButtonNode);
			this.#actionMenu = new Menu({
				items: currentMenuItems,
				events: {
					onShow: () => {
						const menuButtons = this.#actionMenu?.getPopup()?.getPopupContainer()
							?.querySelectorAll('.ui-popup-menu-item-action') ?? [];
						currentMenuItems.forEach((item, index) => {
							if (menuButtons[index] && item.dataset)
							{
								Object.assign(menuButtons[index].dataset, item.dataset);
							}
						});
						this.#bindMenuFollowScroll();
						this.#bindHeadPopupAdjust();
					},
					onClose: () => {
						this.#unbindMenuFollowScroll();
						this.#unbindHeadPopupAdjust();
					},
				},
			});

			this.#actionMenu.show(actionButtonNode);
		});

		return actionButtonNode;
	}

	#followScrollHandler = (): void => {
		const popup = this.#actionMenu?.getPopup();
		if (!popup || !this.#node)
		{
			return;
		}

		const body = this.#node.closest('.vibecode-catalog__body');
		if (!body)
		{
			return;
		}

		const itemRect = this.#node.getBoundingClientRect();
		const bodyRect = body.getBoundingClientRect();
		const shelfRect = this.#scrollShelf?.getBoundingClientRect();

		if (itemRect.bottom <= bodyRect.top
			|| itemRect.top >= bodyRect.bottom - this.#node.offsetHeight
			|| (shelfRect && (itemRect.right <= shelfRect.left || itemRect.left >= shelfRect.right))
		)
		{
			this.#actionMenu.close();

			return;
		}

		popup.adjustPosition();
	};

	#bindMenuFollowScroll(): void
	{
		const body = this.#node?.closest('.vibecode-catalog__body');
		if (!body)
		{
			return;
		}

		this.#unbindMenuFollowScroll();
		this.#scrollBody = body;
		Event.bind(body, 'scroll', this.#followScrollHandler, { passive: true });
		this.#scrollShelf = this.#node?.closest('.vibecode-catalog__shelf-list');
		if (this.#scrollShelf)
		{
			Event.bind(this.#scrollShelf, 'scroll', this.#followScrollHandler, { passive: true });
		}
	}

	#unbindMenuFollowScroll(): void
	{
		if (this.#scrollShelf)
		{
			Event.unbind(this.#scrollShelf, 'scroll', this.#followScrollHandler);
			this.#scrollShelf = null;
		}

		if (this.#scrollBody)
		{
			Event.unbind(this.#scrollBody, 'scroll', this.#followScrollHandler);
			this.#scrollBody = null;
		}
	}

	#headPopupAdjustHandler = (event: BaseEvent): void => {
		const headContainer = this.#node?.closest('.popup-window');
		if (!headContainer)
		{
			return;
		}

		const adjustingPopup = event.getTarget();
		if (adjustingPopup?.getPopupContainer?.() === headContainer)
		{
			this.#actionMenu?.close();
		}
	};

	#bindHeadPopupAdjust(): void
	{
		if (!this.#headPopupAdjustBound)
		{
			EventEmitter.subscribe('BX.Main.Popup:onBeforeAdjustPosition', this.#headPopupAdjustHandler);
			this.#headPopupAdjustBound = true;
		}
	}

	#unbindHeadPopupAdjust(): void
	{
		if (this.#headPopupAdjustBound)
		{
			EventEmitter.unsubscribe('BX.Main.Popup:onBeforeAdjustPosition', this.#headPopupAdjustHandler);
			this.#headPopupAdjustBound = false;
		}
	}

	#renderItemIcon(): HTMLElement
	{
		const iconNode = this.#item.iconUrl === null
			? renderIcon('apps', 45)
			: Tag.render`<img class="vibecode-catalog__item-icon-img" src="${this.#item.iconUrl}" alt="" />`;
		const colorStyle = this.#item.color === null
			? ''
			: `--vibecode-catalog-item-icon-background: ${this.#item.color};`;

		return Tag.render`
			<span
				class="vibecode-catalog__item-icon"
				aria-hidden="true"
				style="${colorStyle}"
			>${iconNode}</span>
		`;
	}

	// the link role and the tab stop follow the item, see #sync()
	#bindLink(itemNode: HTMLElement): void
	{
		Event.bind(itemNode, 'click', () => {
			if (this.#hasOpenTarget())
			{
				this.#openTarget();
			}
		});

		Event.bind(itemNode, 'keydown', (event: KeyboardEvent) => {
			if (event.target === itemNode && (event.key === 'Enter' || event.key === ' ') && this.#hasOpenTarget())
			{
				event.preventDefault();
				this.#openTarget();
			}
		});
	}
}

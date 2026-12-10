import { Event, Loc, Reflection, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

export class ChatMenu
{
	#counters: Record<string, number> = {};
	#counterMenu: typeof(BX.Main.interfaceButtons) | null = null;
	#sliderState: Object | null = null;
	#layout: Object | null = null;

	constructor()
	{
		EventEmitter.subscribe('IM.Layout:onLayoutChange', this.#handleImLayoutChange.bind(this));
		EventEmitter.subscribe('IM.Counters:onUpdate', this.#handleCounterUpdate.bind(this));
		EventEmitter.subscribe('BX.Intranet.Bitrix24.ChatMenu:onSelect', this.#handleChatMenuSelect.bind(this));
		EventEmitter.subscribe('onFrameDataProcessed', this.#restoreCounters.bind(this));
		Event.ready(() => queueMicrotask(() => this.#restoreCounters()));
	}

	getChatMenu(): typeof(BX.Main.interfaceButtons) | null
	{
		return this.#getMenu('chat-menu');
	}

	#getMenu(menuId: string): typeof(BX.Main.interfaceButtons) | null
	{
		/**
		 *
		 * @type {BX.Main.interfaceButtonsManager}
		 */
		const menuManager = Reflection.getClass('BX.Main.interfaceButtonsManager');
		if (Type.isFunction(menuManager?.getById))
		{
			const menu = menuManager.getById(menuId);

			return menu?.itemsContainer && !menu.itemsContainer.isConnected ? null : menu || null;
		}

		return null;
	}

	getCollaborationMenu(): typeof(BX.Main.interfaceButtons) | null
	{
		return this.#getMenu(this.#getConfiguredMenuId() || 'top_menu_id_collaboration');
	}

	prepareForSlider(menuId: string, isCollaboration: boolean): void
	{
		if (!Type.isStringFilled(menuId) || !Type.isBoolean(isCollaboration))
		{
			return;
		}

		const menu = this.#getMenu(menuId);
		if (!menu)
		{
			this.finishSlider();

			return;
		}

		if (this.#sliderState?.menu !== menu)
		{
			this.finishSlider();
			this.#sliderState = { menuId, menu, isCollaboration, active: this.#getActiveIds(menu), action: null };
			if (isCollaboration)
			{
				const node = menu.getItemById?.('menu_im_messenger');
				const data = menu.getItemData?.(node);
				const link = node?.querySelector?.('.main-buttons-item-link');
				const Public = Reflection.getClass('BX.Messenger.Public');
				if (link && data && !Type.isStringFilled(data.ON_CLICK) && Type.isFunction(Public?.openNavigationItem))
				{
					const handler = (event: MouseEvent) => {
						if (!Type.isElementNode(event.target))
						{
							return;
						}

						const moreItem = menu.getMoreMenu?.()?.getMenuItem?.('menu_im_messenger')?.getContainer?.();
						if (!link.contains(event.target) && !moreItem?.contains(event.target))
						{
							return;
						}

						if (event.target.closest('.main-buttons-item-edit-button, .main-buttons-item-drag-button'))
						{
							return;
						}

						event.preventDefault();
						event.stopPropagation();
						EventEmitter.emit('BX.Intranet.Bitrix24.ChatMenu:onSelect', { id: 'messenger', event });
					};
					this.#sliderState.action = { handler };
					Event.bind(window, 'click', handler, true);
				}
			}
			menu.reset?.();
		}

		this.#updateCounters(menu, this.#counters);
		if (menu === this.getCollaborationMenu())
		{
			this.#counterMenu = menu;
		}
		const layout = this.#layout;

		if (this.#isLayout(layout))
		{
			for (const id of this.#getActiveIds(menu))
			{
				menu.unsetActive?.(id);
			}
			menu.setActive?.(this.#getCollaborationItemId(menu, this.#getNavigationItemId(layout), isCollaboration));
		}
	}

	finishSlider(): void
	{
		const state = this.#sliderState;
		this.#sliderState = null;
		if (!state)
		{
			return;
		}

		if (state.action)
		{
			Event.unbind(window, 'click', state.action.handler, true);
		}
		if (this.#getMenu(state.menuId) === state.menu)
		{
			state.menu.reset?.();
			for (const id of this.#getActiveIds(state.menu))
			{
				state.menu.unsetActive?.(id);
			}
			for (const id of state.active)
			{
				state.menu.setActive?.(id);
			}
		}
	}

	#getActiveIds(menu: typeof(BX.Main.interfaceButtons)): string[]
	{
		const active = [];
		const items = [...(menu.getAllItemsData?.() || [])];
		for (const item of items)
		{
			if (item.IS_ACTIVE && Type.isStringFilled(item.DATA_ID))
			{
				active.push(item.DATA_ID);
			}
			if (Type.isArray(item.ITEMS))
			{
				items.push(...item.ITEMS);
			}
		}

		return active;
	}

	#handleChatMenuSelect(event: BaseEvent): void
	{
		const data = event.getData();
		if (!Type.isPlainObject(data) || !Type.isStringFilled(data.id)
			|| (!Type.isNil(data.entityId) && !Type.isString(data.entityId) && !Type.isNumber(data.entityId)))
		{
			return;
		}
		const { id, entityId } = data;
		let target = data.event?.target;
		if (Type.isElementNode(target))
		{
			target = target.closest('.main-buttons-item-link, .menu-popup-item');
		}

		const Public = Reflection.getClass('BX.Messenger.Public');
		if (id === 'call' && Type.isFunction(Public?.openPhoneKeyPad))
		{
			void Public.openPhoneKeyPad({ bindElement: this.#resolveTelephonyAnchor(target) });

			return;
		}

		if (Type.isFunction(Public?.openNavigationItem))
		{
			Public.openNavigationItem({ id, entityId, target });
		}
	}

	/**
	 * A submenu popup closes right after the click, and the keypad opens only after the phone
	 * lines are loaded, so it is anchored at the visible Sync item of the collaboration menu,
	 * or at the "More" button when Sync is folded into it.
	 */
	#resolveTelephonyAnchor(target: HTMLElement | null): HTMLElement | null
	{
		if (target?.matches('.menu-popup-item'))
		{
			const menu = this.getCollaborationMenu();
			const syncItem = menu?.getItemById?.('menu_sync');
			if (this.#isMenuItemVisible(menu, syncItem))
			{
				return syncItem;
			}

			const moreButton = Type.isDomNode(syncItem) ? menu.getMoreButton?.() : null;
			if (Type.isDomNode(moreButton))
			{
				return moreButton;
			}
		}

		return target;
	}

	#isMenuItemVisible(menu: typeof(BX.Main.interfaceButtons), item: ?HTMLElement): boolean
	{
		if (!Type.isDomNode(item))
		{
			return false;
		}

		if (Type.isFunction(menu.isVisibleItem))
		{
			return menu.isVisibleItem(item);
		}

		return item.getClientRects().length > 0;
	}

	/**
	 * This template is loaded on every portal page, the messenger is not, so its facade
	 * is resolved through the class registry. The im and intranet modules are updated
	 * separately, so a portal may run an im without this method; a messenger that is not
	 * initialized yet answers with an empty string. Both cases fall back to the layout name.
	 */
	#resolveNavigationItemId(layoutName: string): string
	{
		const Public = Reflection.getClass('BX.Messenger.Public');
		if (!Type.isFunction(Public?.getNavigationItemId))
		{
			return layoutName;
		}

		const id = Public.getNavigationItemId(layoutName);

		return Type.isStringFilled(id) ? id : layoutName;
	}

	#getNavigationItemId(layout: { name: string, entityId: string | number }): string
	{
		const itemId = this.#resolveNavigationItemId(layout.name).toLowerCase();
		if (itemId === 'market' && layout.entityId)
		{
			return `${itemId}_${layout.entityId}`;
		}

		return itemId;
	}

	#handleImLayoutChange(event: BaseEvent): void
	{
		const data = event.getData();
		if (!Type.isPlainObject(data) || !this.#isLayout(data.from) || !this.#isLayout(data.to))
		{
			return;
		}
		this.#layout = data.to;

		const fromItemId = this.#getNavigationItemId(data.from);
		const toItemId = this.#getNavigationItemId(data.to);

		const chatMenu = this.getChatMenu();
		const sliderMenu = this.#sliderState ? this.#getMenu(this.#sliderState.menuId) : null;
		const menus = new Set();
		if (chatMenu && chatMenu !== sliderMenu)
		{
			chatMenu.unsetActive(fromItemId);
			chatMenu.setActive(toItemId);
			chatMenu.reset();
			menus.add(chatMenu);
		}
		if (sliderMenu && sliderMenu === this.#sliderState.menu)
		{
			const mode = this.#sliderState.isCollaboration;

			for (const id of this.#getActiveIds(sliderMenu))
			{
				sliderMenu.unsetActive?.(id);
			}

			sliderMenu.setActive?.(this.#getCollaborationItemId(sliderMenu, toItemId, mode));
			sliderMenu.reset?.();
			menus.add(sliderMenu);
		}

		const collaborationMenu = this.getCollaborationMenu();
		const siteDir = Loc.getMessage('SITE_DIR') || '/';
		const isMessengerEmbedded = window.location.pathname.toString().startsWith(`${siteDir}online/`);
		if (collaborationMenu && !menus.has(collaborationMenu))
		{
			if (isMessengerEmbedded)
			{
				collaborationMenu.unsetActive(this.#getCollaborationItemId(collaborationMenu, fromItemId));
				collaborationMenu.setActive(this.#getCollaborationItemId(collaborationMenu, toItemId));
			}

			collaborationMenu.reset();
		}
	}

	#isLayout(layout: Object): boolean
	{
		return Type.isPlainObject(layout) && Type.isStringFilled(layout.name)
			&& (Type.isNil(layout.entityId) || Type.isString(layout.entityId) || Type.isNumber(layout.entityId));
	}

	#getCollaborationItemId(
		menu: typeof(BX.Main.interfaceButtons), itemId: string,
		isCollaboration: boolean = Type.isStringFilled(this.#getConfiguredMenuId()),
	): string
	{
		if (!isCollaboration)
		{
			return itemId;
		}

		const menuItemId = { messenger: 'menu_im_messenger', notification: 'menu_notifications' }[itemId];

		return menuItemId && menu.getItemById?.(menuItemId) ? menuItemId : itemId;
	}

	#getConfiguredMenuId(): string | null
	{
		return Loc.hasMessage('INTRANET_COLLABORATION_MENU_ID')
			? Loc.getMessage('INTRANET_COLLABORATION_MENU_ID')
			: null;
	}

	#restoreCounters(): void
	{
		if (this.#sliderState)
		{
			this.prepareForSlider(this.#sliderState.menuId, this.#sliderState.isCollaboration);
		}
		if (Type.isStringFilled(this.#getConfiguredMenuId()))
		{
			const menu = this.getCollaborationMenu();
			if (menu && menu !== this.#counterMenu)
			{
				this.#updateCounters(menu, this.#counters);
				this.#counterMenu = menu;
			}
		}
	}

	#updateCounters(menu: typeof(BX.Main.interfaceButtons) | null, counters: Record<string, number>): void
	{
		if (menu)
		{
			for (const [counterId, counterValue] of Object.entries(counters))
			{
				menu.updateCounter?.(counterId, counterValue);
			}
		}
	}

	#handleCounterUpdate(event: BaseEvent): void
	{
		const data = event.getData();
		if (!Type.isPlainObject(data))
		{
			return;
		}
		const counters = {};
		for (const [id, value] of Object.entries(data))
		{
			if (Type.isNumber(value) && Number.isFinite(value) && value >= 0)
			{
				counters[id] = value;
			}
		}
		this.#counters = { ...this.#counters, ...counters };
		this.#counterMenu = this.getCollaborationMenu();
		const menus = new Set([
			this.getChatMenu(), this.#counterMenu,
			this.#sliderState ? this.#getMenu(this.#sliderState.menuId) : null,
		]);
		for (const menu of menus)
		{
			this.#updateCounters(menu, counters);
		}
	}
}

/** @memberof BX.Crm.Timeline.MenuBar */

import { Dom } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { TourManager } from 'crm.tour-manager';
import Context from './context';
import Factory from './factory';
import Item from './item';

declare type MenuBarParams = {
	containerId: String,
	entityTypeId: Number,
	entityId: Number,
	entityCategoryId: ?Number,
	isReadonly: Boolean,
	menuId: String,
	items: MenuBarItemParams[],
	extras?: Extras,
}

declare type MenuBarItemParams = {
	id: String,
	settings: ?Object,
}

declare type Extras = {
	analytics: Object;
}

declare type SetActiveItemOptions = {
	byUser?: Boolean,
}

export class MenuBar
{
	// a form of an item is opened or the last one is closed: { id, hasOpenForm }
	static ON_OPEN_FORM_CHANGE_EVENT = 'BX.Crm.Timeline.MenuBar:onOpenFormChange';

	#id: String = '';
	#entityTypeId: Number = null;
	#entityId: Number = null;
	#entityCategoryId: Number = null;
	#isReadonly: Boolean = false;
	#container: HTMLElement = null;
	#items = {};
	#extras: Extras = {};
	#selectedItemId: String = null;
	#menu: BX.Main.interfaceButtons = null;
	#pauseSourceId: String = '';
	#isAnyFormOpen: Boolean = false;
	#loadFailedItemIds: Set<String> = new Set();
	#isDestroyed: Boolean = false;

	constructor(id: String, params: MenuBarParams)
	{
		this.#id = id;
		this.#pauseSourceId = `crm.timeline.menubar:${id}`;
		this.#entityTypeId = params.entityTypeId;
		this.#entityId = params.entityId;
		this.#entityCategoryId = params.entityCategoryId;
		this.#isReadonly = params.isReadonly;
		this.#extras = params.extras ?? {};

		this.#container = document.getElementById(params.containerId);
		const menuId = params.menuId ?? (BX.CrmEntityType.resolveName(this.#entityTypeId) + '_menu').toLowerCase();
		this.#menu = BX.Main.interfaceButtonsManager.getById(menuId);

		const context = new Context({
			entityTypeId: this.#entityTypeId,
			entityId: this.#entityId,
			entityCategoryId: this.#entityCategoryId,
			isReadonly: this.#isReadonly,
			menuBarContainer: this.#container,
			extras: this.#extras,
		});

		(params.items).forEach((itemData) => {
			const id = itemData.id;
			const item = Factory.createItem(id, context, itemData.settings ?? null);
			if (item)
			{
				this.#items[id] = item;
				item.addFinishEditListener(() => this.#onItemFinishEdit(item));
				item.addLoadFailedListener(() => this.#onItemLoadFailed(id));
				item.addFormStateChangeListener(() => this.#syncTourPause());
			}
		});

		this.setActiveItemById(this.getFirstItemIdWithLayout({ exclude: this.#loadFailedItemIds }), { byUser: false });
		this.#syncTourPause();
	}

	getItemById(id: String): ?Item
	{
		return this.#items[id] ?? null;
	}

	getContainer(): HTMLElement
	{
		return this.#container;
	}

	onMenuItemClick(selectedItemId: String): void
	{
		if (this.#isReadonly)
		{
			return;
		}
		this.#loadFailedItemIds.delete(selectedItemId);
		this.setActiveItemById(selectedItemId);
	}

	setActiveItemById(selectedItemId: String, options: SetActiveItemOptions = {}): Boolean
	{
		if (!selectedItemId || this.#isDestroyed)
		{
			return false;
		}
		const menuBarItem = this.#items[selectedItemId];
		if (!menuBarItem)
		{
			return false;
		}

		const { byUser = true } = options;
		if (byUser && menuBarItem.supportsLayout())
		{
			// mark before the same-item check: re-selecting the current item still opens its form
			menuBarItem.markUserSelected();
		}

		if (this.#selectedItemId === selectedItemId && menuBarItem.isVisible())
		{
			return false;
		}
		menuBarItem.activate();

		if (!this.#isReadonly && menuBarItem.supportsLayout())
		{
			Object.keys(this.#items).forEach(itemId => {
				if (itemId !== selectedItemId)
				{
					this.#items[itemId].deactivate();
				}
			});
			this.#selectMenuItem(selectedItemId);
			this.#selectedItemId = selectedItemId;

			return true;
		}

		return false;
	}

	scrollIntoView(): void
	{
		this
			.getContainer()
			.scrollIntoView({
				behavior: 'smooth',
				block: 'end',
				inline: 'nearest',
			})
		;
	}

	#onItemFinishEdit(item: Item): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		item.resetUserSelected();
		this.setActiveItemById(this.getFirstItemIdWithLayout({ exclude: this.#loadFailedItemIds }), { byUser: false });
	}

	#onItemLoadFailed(itemId: String): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#loadFailedItemIds.add(itemId);
		if (this.#selectedItemId !== itemId)
		{
			return;
		}

		this.#items[itemId].setVisible(false);
		this.setActiveItemById(this.getFirstItemIdWithLayout({ exclude: this.#loadFailedItemIds }), { byUser: false });
	}

	#syncTourPause(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const isAnyFormOpen = Object.values(this.#items).some((item) => item.isFormOpen());
		if (isAnyFormOpen === this.#isAnyFormOpen)
		{
			return;
		}

		this.#isAnyFormOpen = isAnyFormOpen;
		TourManager.getInstance().setPaused(this.#pauseSourceId, isAnyFormOpen);
		EventEmitter.emit(
			MenuBar.ON_OPEN_FORM_CHANGE_EVENT,
			new BaseEvent({ data: { id: this.#id, hasOpenForm: isAnyFormOpen } }),
		);
	}

	hasOpenForm(): Boolean
	{
		return this.#isAnyFormOpen;
	}

	// a new menu of the same id may already take the place of this one
	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#isDestroyed = true;
		this.#selectedItemId = null;

		// the hidden items close their forms unreported, and the tours paused by them go on
		Object.values(this.#items).forEach((item) => {
			item.deactivate();
			item.destroy();
		});
		if (this.#isAnyFormOpen)
		{
			this.#isAnyFormOpen = false;
			TourManager.getInstance().setPaused(this.#pauseSourceId, false);
		}

		if (MenuBar.instances[this.#id] === this)
		{
			delete MenuBar.instances[this.#id];
		}

		if (MenuBar.#defaultInstance === this)
		{
			MenuBar.#defaultInstance = null;
		}
	}

	getFirstItemIdWithLayout(options: { exclude?: Set<String> } = {}): ?Item
	{
		if (this.#isReadonly || !this.#menu)
		{
			return null;
		}

		const excludedIds = new Set(options.exclude ?? []);
		let firstId = null;
		this.#menu.getAllItems().forEach(function (itemElement) {
			if (firstId === null)
			{
				const id = itemElement.dataset.id;
				const item = this.#items[id];
				if (item && item.supportsLayout() && !excludedIds.has(id))
				{
					firstId = id;
				}
			}
		}.bind(this));

		return firstId;
	}

	static create(id: String, params: MenuBarParams): MenuBar
	{
		const self = new MenuBar(id, params);
		MenuBar.instances[id] = self;

		return self;
	}

	static getDefault(): ?MenuBar
	{
		return MenuBar.#defaultInstance;
	}
	static setDefault(instance: MenuBar): void
	{
		MenuBar.#defaultInstance = instance;
	}

	static getById(id): ?MenuBar
	{
		return MenuBar.instances[id] || null;
	}

	static #defaultInstance = null;
	static instances = {};

	#selectMenuItem(id: String): void
	{
		if (!this.#menu)
		{
			return;
		}

		const activeItem = this.#menu.getItemById(this.#selectedItemId);
		const currentDiv = this.#menu.getItemById(id);
		let wasActiveInMoreMenu = false;
		if (currentDiv && activeItem !== currentDiv)
		{
			wasActiveInMoreMenu = this.#menu.isActiveInMoreMenu();
			Dom.addClass(currentDiv, this.#menu.classes.itemActive);

			if (this.#menu.getItemData)
			{
				const currentDivData = this.#menu.getItemData(currentDiv);
				currentDivData['IS_ACTIVE'] = true;
				if (BX.type.isDomNode(activeItem))
				{
					Dom.removeClass(activeItem, this.#menu.classes.itemActive);
					const activeItemData = this.#menu.getItemData(activeItem);
					activeItemData['IS_ACTIVE'] = false;
				}
			}

			const isActiveInMoreMenu = this.#menu.isActiveInMoreMenu();
			if (isActiveInMoreMenu || wasActiveInMoreMenu)
			{
				const submenu = this.#menu.getSubmenu();
				if (submenu)
				{
					submenu.getMenuItems().forEach((menuItem) => {
						const container = menuItem.getContainer();
						if (isActiveInMoreMenu && container.title === currentDiv.title)
						{
							Dom.addClass(container, this.#menu.classes.itemActive);
						}
						else if (wasActiveInMoreMenu && container.title === activeItem.title)
						{
							Dom.removeClass(container, this.#menu.classes.itemActive);
						}

					});
				}

				if (isActiveInMoreMenu)
				{
					Dom.addClass(this.#menu.getMoreButton(), this.#menu.classes.itemActive);
				}
				else if (wasActiveInMoreMenu)
				{
					Dom.removeClass(this.#menu.getMoreButton(), this.#menu.classes.itemActive);
				}
			}
		}

		this.#menu.closeSubmenu();
	}
}

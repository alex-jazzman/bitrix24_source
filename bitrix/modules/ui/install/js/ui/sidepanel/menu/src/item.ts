import { Tag, Type, Loc, Event, Dom } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { Menu, type MenuItem } from 'main.popup';

import { Collection } from './collection';

export type ItemOptions = {
	label?: string;
	active?: boolean | null;
	notice?: boolean | null;
	onclick?: ((this: Item) => void) | null;
	id?: string | null;
	items?: Array<ItemOptions> | null;
	actions?: Array<ItemActionOptions>;
	moduleId?: string | null;
};

export type ItemActionOptions = {
	id: number | string;
	label: string;
	onclick: (item: Item) => void;
};

export class Item extends EventEmitter
{
	#id: string | null | undefined;
	// Assigned by the setters the constructor calls.
	#label!: string;
	#active!: boolean;
	#notice!: boolean;
	#onclick: ItemOptions['onclick'];
	#collection: Collection;
	#node: HTMLElement | null = null;
	#actions!: Array<ItemActionOptions>;
	#moduleId: string | null | undefined;

	actionsMenu: Menu | null = null;

	constructor(options: ItemOptions)
	{
		super(options);

		this.setEventNamespace('ui:sidepanel:menu:item');

		this.#collection = new Collection();
		this.setLabel(options.label)
			.setActive(options.active)
			.setNotice(options.notice)
			.setId(options.id)
			.setItems(options.items)
			.setClickHandler(options.onclick)
			.setActions(options.actions)
			.setModuleId(options.moduleId);

		this.#collection.subscribe('sync:active', () => this.emit('sync:active'));
		this.#collection.subscribe('click', (event: BaseEvent) => this.emit('click', event));
	}

	setLabel(label: string = ''): Item
	{
		if (this.#label === label)
		{
			return this;
		}

		this.#label = label;
		this.#emitChange();

		return this;
	}

	setId(id: string | null | undefined): Item
	{
		if (this.#id === id)
		{
			return this;
		}

		this.#id = id;
		this.#emitChange();

		return this;
	}

	// Only an omitted mode activates: null, like false, deactivates.
	setActive(mode: boolean | null = true): Item
	{
		const active = Boolean(mode);
		if (this.#active === active)
		{
			return this;
		}

		this.#active = active;
		this.#emitChange({ active: this.#active }, 'active');

		return this;
	}

	setNotice(mode: boolean | null = false): Item
	{
		this.#notice = Boolean(mode);
		this.#emitChange();

		return this;
	}

	setClickHandler(handler: ItemOptions['onclick']): Item
	{
		this.#onclick = handler;

		return this;
	}

	setModuleId(moduleId: string | null | undefined): Item
	{
		this.#moduleId = moduleId;

		return this;
	}

	setActions(actions: Array<ItemActionOptions> = []): Item
	{
		this.#actions = actions;

		return this;
	}

	setItems(items: Array<ItemOptions> | null = []): Item
	{
		this.#collection.setItems(items || []);
		this.#emitChange();

		return this;
	}

	getCollection(): Collection
	{
		return this.#collection;
	}

	getLabel(): string
	{
		return this.#label;
	}

	getId(): string | null | undefined
	{
		return this.#id;
	}

	getModuleId(): string | null | undefined
	{
		return this.#moduleId;
	}

	getClickHandler(): ItemOptions['onclick']
	{
		return this.#onclick;
	}

	isActive(): boolean
	{
		return this.#active;
	}

	hasNotice(): boolean
	{
		return this.#notice;
	}

	hasActions(): boolean
	{
		return this.#actions.length > 0;
	}

	change(options: ItemOptions): void
	{
		if (!Type.isUndefined(options.label))
		{
			this.setLabel(options.label);
		}

		if (!Type.isUndefined(options.active))
		{
			this.setActive(options.active);
		}

		if (!Type.isUndefined(options.notice))
		{
			this.setNotice(options.notice);
		}

		if (!Type.isUndefined(options.id))
		{
			this.setId(options.id);
		}

		if (!Type.isUndefined(options.items))
		{
			this.setItems(options.items);
		}

		if (!Type.isUndefined(options.onclick))
		{
			this.setClickHandler(options.onclick);
		}

		if (!Type.isUndefined(options.actions))
		{
			this.setActions(options.actions);
		}
	}

	remove(): void
	{
		Dom.remove(this.#node as HTMLElement);

		this.#node = null;
	}

	#emitChange(data: Record<string, unknown> = {}, type: string | null = null): void
	{
		this.emit('change', data);
		if (type)
		{
			this.emit(`change:${type}`, data);
		}
	}

	#handleClick(event: MouseEvent): void
	{
		event.preventDefault();
		event.stopPropagation();

		this.setActive(this.#collection.isEmpty() || !this.isActive());
		this.emit('click', { item: this });
		if (Type.isFunction(this.#onclick))
		{
			(this.#onclick as (this: Item) => void).apply(this);
		}
	}

	#showActionMenu(event: MouseEvent): void
	{
		event.preventDefault();
		event.stopPropagation();

		if (this.actionsMenu)
		{
			this.actionsMenu.getPopupWindow().close();

			return;
		}

		const targetIcon = event.currentTarget as HTMLElement;
		const targetParent = targetIcon.parentNode as HTMLElement;

		Dom.addClass(targetIcon, '--hover');
		Dom.addClass(targetParent, '--hover');

		const actionsMenu = new Menu({
			id: `ui-sidepanel-menu-item-actions-${this.getId()}`,
			bindElement: targetIcon,
		});
		this.actionsMenu = actionsMenu;

		this.#actions.forEach((action: ItemActionOptions) => {
			actionsMenu.addMenuItem({
				text: action.label,
				onclick: (clickEvent: PointerEvent, menuItem: MenuItem) => {
					menuItem.getMenuWindow()?.close();
					action.onclick(this);
				},
			}, null);
		});

		actionsMenu.getPopupWindow().subscribe('onClose', () => {
			Dom.removeClass(targetIcon, '--hover');
			Dom.removeClass(targetParent, '--hover');

			actionsMenu.destroy();
			this.actionsMenu = null;
		});

		actionsMenu.show();
	}

	render(): HTMLElement
	{
		const isEmpty = this.#collection.isEmpty();

		const classes: string[] = [];
		if (this.#active)
		{
			if (isEmpty)
			{
				classes.push('ui-sidepanel-menu-active');
			}
			else
			{
				classes.push('ui-sidepanel-menu-expand');
			}
		}

		const actionText = Loc.getMessage(`UI_SIDEPANEL_MENU_JS_${this.isActive() ? 'COLLAPSE' : 'EXPAND'}`);
		const node = Tag.render<HTMLElement>`
			<li class="ui-sidepanel-menu-item ${classes.join(' ')}">
				<a
					class="ui-sidepanel-menu-link"
					onclick="${this.#handleClick.bind(this)}"
					title="${Tag.safe`${this.#label}`}"
				>
					<div class="ui-sidepanel-menu-link-text">${Tag.safe`${this.#label}`}</div>
					${isEmpty ? '' : `<div class="ui-sidepanel-toggle-btn">${actionText}</div>`}
					${this.#notice ? '<span class="ui-sidepanel-menu-notice-icon"></span>' : ''}
					${
						this.hasActions()
							? '<span class="ui-sidepanel-menu-action-icon ui-btn ui-btn-link ui-btn-icon-edit"></span>'
							: ''
					}
				</a>
			</li>
		`;

		this.#node = node;

		if (this.hasActions())
		{
			Event.bind(
				node.querySelector('.ui-sidepanel-menu-action-icon') as HTMLElement,
				'click',
				this.#showActionMenu.bind(this),
			);
		}

		if (!this.#collection.isEmpty())
		{
			Dom.append(this.#collection.render(), node);
		}

		return node;
	}
}

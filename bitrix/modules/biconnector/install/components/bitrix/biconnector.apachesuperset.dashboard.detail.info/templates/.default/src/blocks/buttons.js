import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { MenuManager, Popup } from 'main.popup';
import { FocusMonitor } from 'ui.a11y';

export class ButtonsBlock
{
	static render(canShowMoreMenu: boolean = false): string
	{
		const buttonDiscuss = Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_BUTTON_DISCUSS') ?? '';
		const moreLabel = Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_MORE_ARIA') ?? '';
		const moreButton = canShowMoreMenu
			? `
				<button
					type="button"
					id="more-btn"
					class="ui-btn ui-btn-md --air ui-btn-no-caps --style-outline --with-left-icon
						dashboard-info-header-buttons-more"
					aria-label="${Text.encode(moreLabel)}"
					aria-haspopup="menu"
				>
					<div class="ui-icon-set --more-m" aria-hidden="true"></div>
				</button>
			`
			: ''
		;

		return `
			<button id="discuss-btn" class="ui-btn ui-btn-md ui-btn-primary --air ui-btn-no-caps --with-left-icon dashboard-info-header-buttons-discuss">
				<div class="ui-icon-set --o-chats"></div>
				${Text.encode(buttonDiscuss)}
			</button>
			${moreButton}
		`;
	}
}

type MoreMenuOptions = {
	button: Element,
	menuId: string,
	canModifySettings: boolean,
	canDelete: boolean,
	onEdit: Function,
	onDelete: Function,
};

export class MoreMenu
{
	constructor(options: MoreMenuOptions)
	{
		this.button = options.button;
		this.menuId = options.menuId;
		this.canModifySettings = options.canModifySettings === true;
		this.canDelete = options.canDelete === true;
		this.onEdit = Type.isFunction(options.onEdit) ? options.onEdit : () => {};
		this.onDelete = Type.isFunction(options.onDelete) ? options.onDelete : () => {};
		this.onButtonClickHandler = this.onButtonClick.bind(this);
	}

	bind(): void
	{
		if (!Type.isDomNode(this.button))
		{
			return;
		}

		Event.unbindAll(this.button);
		Dom.attr(this.button, 'aria-expanded', 'false');
		Event.bind(this.button, 'click', this.onButtonClickHandler);
	}

	onButtonClick(): void
	{
		if (!Type.isDomNode(this.button))
		{
			return;
		}

		const openedMenu = MenuManager.getMenuById(this.menuId);
		if (openedMenu)
		{
			openedMenu.close();

			return;
		}

		const menuItems = this.getMenuItems();
		if (menuItems.length === 0)
		{
			return;
		}

		const angleOffset = Math.round((this.button.offsetWidth / 2) + Popup.getOption('angleMinTop'));

		const button = this.button;
		const moreMenu = MenuManager.create({
			id: this.menuId,
			closeByEsc: true,
			// Set explicitly: by default main.popup traps the focus only where ui.a11y enables it, and without
			// the trap the arrows and the return of the focus do not work.
			focusTrap: { initialFocus: 'container' },
			// While a popup fades in, main.popup keeps its trap idle, so Esc pressed in that moment closes the menu
			// without returning the focus to "...". The fading is set back before the show for the mouse only.
			animation: false,
			closeIcon: false,
			cacheable: false,
			className: 'report-more-menu',
			angle: { offset: angleOffset },
			items: menuItems,
			autoHide: true,
			bindElement: this.button,
			events: {
				onShow: () => Dom.attr(button, 'aria-expanded', 'true'),
				onClose: () => Dom.attr(button, 'aria-expanded', 'false'),
			},
		});

		const isKeyboard = FocusMonitor.Instance.getLastInputModality() === 'keyboard';
		moreMenu.getPopupWindow().setAnimation(isKeyboard ? false : 'fading');
		moreMenu.show();
	}

	getMenuItems(): Array<Object>
	{
		const items = [];

		if (this.canModifySettings)
		{
			items.push({
				html: Tag.render`
					<span class="report-more-menu-item">
						<span class="report-more-menu-item__text">
							${Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_MORE_MENU_EDIT') ?? ''}
						</span>
						<span class="ui-icon-set --edit-m" aria-hidden="true"></span>
					</span>
				`,
				onclick: () => {
					this.onEdit();
					this.close();
				},
			});
		}

		if (this.canDelete)
		{
			items.push({
				html: Tag.render`
					<span class="report-more-menu-item report-more-menu-item--danger">
						<span class="report-more-menu-item__text">
							${Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_MORE_MENU_DELETE') ?? ''}
						</span>
						<span class="ui-icon-set --o-trashcan" aria-hidden="true"></span>
					</span>
				`,
				// The menu returns the focus to "..." on closing, so the confirmation opens from it.
				onclick: () => {
					this.close();
					this.onDelete();
				},
			});
		}

		return items;
	}

	close(): void
	{
		const menu = MenuManager.getMenuById(this.menuId);
		if (menu)
		{
			menu.close();
		}
	}
}

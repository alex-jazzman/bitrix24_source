import { Loc, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import { Menu, MenuItemDesign } from 'ui.system.menu';
import 'ui.icon-set.outline';

import './company-tile-menu.css';

const TILE_MENU_ROLE = 'hr-hcmlink-company-tile-menu';
export const TILE_MENU_SELECTOR = `[data-role="${TILE_MENU_ROLE}"]`;

// Menu popup id is per tile: a shared id would duplicate in the document and break PopupManager
// lookups and aria links.
const POPUP_ID_PREFIX = 'hr-hcmlink-company-tile-menu-';

export type CompanyTileMenuOptions = {
	companyId: number,
	companyTitle: string,
	onSelect?: (companyId: number, companyTitle: string, triggerElement: HTMLElement) => void,
};

export class CompanyTileMenu
{
	#options: CompanyTileMenuOptions;
	#button: Button | null = null;
	#menu: Menu | null = null;

	constructor(options: CompanyTileMenuOptions)
	{
		this.#options = options;
	}

	// The tile owns the menu: a popup left behind keeps the whole manager alive through its handlers.
	destroy(): void
	{
		this.#menu?.destroy();
		this.#menu = null;
	}

	render(): HTMLElement
	{
		return Tag.render`
			<div
				class="hr-hcmlink-company-tile-menu"
				data-role="${TILE_MENU_ROLE}"
				data-testid="hcmlink-company-tile-menu"
			>
				${this.#getButton().render()}
			</div>
		`;
	}

	#getButton(): Button
	{
		this.#button ??= new Button({
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			size: ButtonSize.SMALL,
			icon: Outline.MORE_VERTICAL_M,
			props: {
				'data-testid': 'hcmlink-company-tile-menu-btn',
				'aria-label': Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_TILE_MENU_ARIA_LABEL'),
				// ui.system.menu stamps the same pair on the trigger on the first open; the initial
				// values are here so the button is described before the menu has ever been shown.
				'aria-haspopup': 'menu',
				'aria-expanded': 'false',
			},
			onclick: this.#handleButtonClick,
		});

		return this.#button;
	}

	#handleButtonClick = (): void => {
		this.#getMenu().show(this.#getButton().getContainer());
	};

	#getMenu(): Menu
	{
		this.#menu ??= new Menu({
			id: `${POPUP_ID_PREFIX}${this.#options.companyId}`,
			ariaLabel: Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_TILE_MENU_ARIA_LABEL'),
			// Focuses the first tabbable node. The 'first-tabbable' keyword does not work here:
			// FocusTrap matches any string as a CSS selector before it reaches the keyword branch.
			focusTrap: { initialFocus: true },
			items: [
				{
					title: Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_DISCONNECT_MENU_ITEM'),
					design: MenuItemDesign.Alert,
					icon: Outline.UNLINK,
					onClick: this.#handleDisconnectClick,
				},
			],
		});

		return this.#menu;
	}

	#handleDisconnectClick = (): void => {
		this.#options.onSelect?.(
			this.#options.companyId,
			this.#options.companyTitle,
			this.#getButton().getContainer(),
		);
	};
}

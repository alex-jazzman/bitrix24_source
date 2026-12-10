import { type PopupOptions, type PopupEventHandlers } from 'main.popup';
import { type CounterOptions } from 'ui.cnt';
import { type ButtonOptions } from 'ui.buttons';

import { type MenuItemDesign, type MenuSectionDesign, type MenuRichHeaderDesign } from './const';

/**
 * Where the menu opens: anything Popup accepts as bindElement, or a Vue component ref
 * whose root node is the trigger.
 */
export type MenuTarget = PopupOptions['bindElement'] | { $el: Element };

/**
 * A set of Popup event handlers; the menu subscribes the consumer's sets after its own.
 */
export type MenuEvents = PopupEventHandlers;

export type MenuOptions = Omit<PopupOptions, 'bindElement'> & {
	/**
	 * The trigger the menu belongs to (`PopupOptions.bindElement`, so coordinates
	 * and a MouseEvent are accepted too — a context menu then has no trigger and
	 * the focus goes back where the menu took it from).
	 *
	 * When it is a node, it is expected to be the interactive control itself — the
	 * button or the link, not a wrapper around one. The menu stamps
	 * `aria-haspopup` / `aria-expanded` on it, derives the menu name from it and
	 * returns the focus to it on close; a non-focusable trigger additionally gets
	 * `tabindex="-1"`. On a generic wrapper those attributes mean nothing to a
	 * screen reader, the real control inside stays without them, and the name is
	 * built out of the whole wrapper's text.
	 *
	 * The stamps (and a generated `id`, if the trigger had none) are rolled back on
	 * `destroy()` or on a re-bind to another trigger, not on close: a consumer that
	 * owns the node beyond the menu's life must call `destroy()`, and a consumer
	 * that manages the trigger ARIA itself should keep owning it (see
	 * `ui.counterpanel`, `ui.navigationpanel`).
	 */
	bindElement?: MenuTarget;
	sections?: MenuSectionOptions[];
	items?: Array<MenuItemOptions | null>;
	richHeader?: {
		design?: MenuRichHeaderDesign;
		title: string;
		subtitle?: string;
		icon?: string;
		onClick?: Function;
	};

	closeOnItemClick?: boolean;
};

/**
 * The options a submenu level gets from its parent item; not part of the public API.
 */
export type SubMenuOptions = MenuOptions & {
	parentItem?: HTMLElement;
	onCloseAll?: () => void;
	/**
	 * A click on an item below this level that closed this level; the parent item
	 * decides whether the click goes further up.
	 */
	onSubItemClick?: () => void;
	/**
	 * Whether the focus sits anywhere in the whole open menu tree. A submenu level
	 * cannot answer that on its own — it sees only itself and the levels below — so
	 * the root passes its own answer down.
	 */
	hasTreeFocus?: () => boolean;
};

export type MenuItemOptions = {
	/**
	 * Identifies the item for `updateItems()` reconciliation and becomes its
	 * `data-testid`, unless `dataset` carries its own `testid` key. Only a
	 * non-empty string becomes a label: an empty id still reconciles the item,
	 * but has to be labelled through `dataset`.
	 */
	id?: string;
	/**
	 * `data-*` attributes for the item action node: `{ testid: 'save' }` renders
	 * `data-testid="save"`, `testid: null` leaves the item unlabelled. Ignored for
	 * an item rendered through `uiButtonOptions`; label that one via its dataset.
	 *
	 * A key is a `dataset` (`DOMStringMap`) key, not an attribute name: `itemIndex`
	 * renders `data-item-index`. A key that is not a valid one, the natural
	 * `'item-index'` first of all, throws and aborts the render of the whole menu.
	 */
	dataset?: { [key: string]: string | number | null };
	sectionCode?: string;
	design?: MenuItemDesign;
	/**
	 * Marks the item unavailable (aria-disabled) without borrowing the visual
	 * `disabled` design for it. The item stays focusable and its onClick still
	 * runs — that is where a consumer explains why the item is unavailable.
	 */
	disabled?: boolean;
	onClick?: Function;
	title?: string;
	subtitle?: string;
	badgeText?: BadgeText;
	isSelected?: boolean;
	icon?: string;
	extraIcon?: {
		icon: string;
		onClick: Function;
		isSelected?: boolean;
	};

	counter?: CounterOptions;
	svg?: SVGElement;
	subMenu?: MenuOptions;
	isLocked?: boolean;
	closeOnSubItemClick?: boolean;
	uiButtonOptions?: ButtonOptions;
};

type BadgeText = {
	title: string;
	color?: string;
};

export type MenuSectionOptions = {
	design?: MenuSectionDesign;
	code: string;
	title?: string;
};

export type MenuItemCallbacks = {
	getTargetContainer: () => HTMLElement;
	onMouseEnter: () => void;
	onSubMenuItemClick: () => void;
	onCloseAll: () => void;
	hasTreeFocus: () => boolean;
};

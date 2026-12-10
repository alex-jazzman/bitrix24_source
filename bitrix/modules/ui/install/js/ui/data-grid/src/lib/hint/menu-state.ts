import { PopupManager, type Popup } from 'main.popup';

const GRID_SELECTOR = '.ui-data-grid';

/**
 * Whether a menu or another popup of a grid is open: one bound to an element of a grid, as the
 * menu of a row, of a column, the editor of a cell or a control of a group action are. A popup
 * of the page around, the filter included, does not count.
 */
export function hasOpenGridMenu(): boolean
{
	return PopupManager.getPopups().some((popup: Popup): boolean => {
		// The popup keeps its anchor to itself: the field is read, there is no getter for it.
		const anchor: unknown = Reflect.get(popup, 'bindElement');

		return popup.isShown() && anchor instanceof Element && anchor.closest(GRID_SELECTOR) !== null;
	});
}

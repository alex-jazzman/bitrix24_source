import { Dom, Loc } from 'main.core';

const MESSAGE_PREFIX = 'BICONNECTOR_SUPERSET_DASHBOARD_GRID_SHARE_LINK_';
const ACTIVE_CLASS = 'dashboard-share-link--active';
const INACTIVE_CLASS = 'dashboard-share-link--inactive';

/**
 * Shows the new state of the public link in its cell. The button of the cell is named by a whole phrase in a hidden
 * part and shows the state alone in a visible part: both change, the text of the button is not replaced.
 */
export function paintShareLinkState(link: HTMLElement, isActive: boolean): void
{
	Dom.removeClass(link, isActive ? INACTIVE_CLASS : ACTIVE_CLASS);
	Dom.addClass(link, isActive ? ACTIVE_CLASS : INACTIVE_CLASS);

	const state = isActive ? 'ACTIVE' : 'INACTIVE';
	const text = Loc.getMessage(`${MESSAGE_PREFIX}${state}`);
	const visiblePart = link.querySelector('[aria-hidden="true"]');
	const hiddenPart = link.querySelector('.biconnector-grid-sr-only');
	if (!visiblePart || !hiddenPart)
	{
		Dom.adjust(link, { text });

		return;
	}

	visiblePart.textContent = text;
	hiddenPart.textContent = Loc.getMessage(`${MESSAGE_PREFIX}CELL_${state}_ARIA`);
}

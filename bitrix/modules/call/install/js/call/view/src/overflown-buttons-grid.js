// the room the "more" popup keeps from each edge of the call window
export const OVERFLOWN_BUTTONS_EDGE_GAP = 16;
// keep in sync with the gap of .bx-call-buttons-popup--grid in view.css
export const OVERFLOWN_BUTTONS_GRID_GAP = 8;

export function shouldUseOverflownButtonsGrid(popupWidth, windowWidth)
{
	return popupWidth + 2 * OVERFLOWN_BUTTONS_EDGE_GAP > windowWidth;
}

/**
 * As few rows as the width allows, with the buttons shared between them evenly: 8 buttons four to a row
 * go 4 + 4, 7 go 4 + 3, 5 go 3 + 2 rather than 4 + 1.
 */
export function getOverflownButtonsGrid({ buttonCount, buttonWidth, availableWidth })
{
	if (buttonCount < 1)
	{
		return { columns: 0, rows: 0, width: 0 };
	}

	const step = buttonWidth + OVERFLOWN_BUTTONS_GRID_GAP;
	const columnsThatFit = Math.max(Math.floor((availableWidth + OVERFLOWN_BUTTONS_GRID_GAP) / step), 1);
	const rows = Math.ceil(buttonCount / columnsThatFit);
	const columns = Math.ceil(buttonCount / rows);

	return {
		columns,
		rows,
		width: columns * buttonWidth + (columns - 1) * OVERFLOWN_BUTTONS_GRID_GAP,
	};
}

/**
 * The popup in the middle of the call window, its arrow still on the "more" button.
 *
 * main.popup points the arrow at the button with `angleOffset` while the popup starts at `bindLeft`, the
 * left it gives a popup bound to the button; a popup moved from there takes the arrow back by the same
 * distance.
 */
export function getCenteredPopupPlacement({ windowWidth, popupWidth, bindLeft, angleOffset })
{
	const left = Math.max(Math.round((windowWidth - popupWidth) / 2), 0);

	return {
		left,
		angleOffset: angleOffset + bindLeft - left,
	};
}

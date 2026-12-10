import { Dom, Event, Loc, Text, Type } from 'main.core';

import {
	closeStartPointsPopup,
	getOpenStartPointsAnchor,
	isStartPointsPopupOpenFor,
	openStartPointsPopup,
} from './start-points-popup';

const GRID_UPDATED_EVENT = 'Grid::updated';
const CELL_SELECTOR = '[data-testid="bizproc-template-processes-start-points"]';
const POINT_SELECTOR = 'li[data-role="point"]';
const MORE_CLASS = 'bizproc-template-processes-start-points__more';
const MORE_ID_PREFIX = 'bizproc-start-points-more-';
const GRID_SELECTOR = '.main-grid';

/**
 * The server draws every start point of a template in the cell (its labels are already escaped) and hides
 * the points beyond its limit itself, so the layout does not shift; the server is the only one that knows
 * the limit. The client counts the hidden points and adds a link that shows them in a popup, while the cell
 * stays folded. The labels are never read or rebuilt as markup: the popup gets copies of the items.
 */
export function collapseStartPointsCell(cell: HTMLElement): void
{
	if (!Type.isDomNode(cell) || cell.dataset.empty === 'Y' || cell.dataset.collapsed === 'Y')
	{
		return;
	}

	const list = cell.querySelector('ul');
	const points = Type.isDomNode(list) ? [...list.querySelectorAll(POINT_SELECTOR)] : [];
	const hiddenPoints = points.filter((point) => point.hasAttribute('hidden'));

	if (hiddenPoints.length === 0)
	{
		return;
	}

	const suffix = Type.isStringFilled(cell.dataset.templateId) ? cell.dataset.templateId : Text.getRandom(8);
	const replacements = { '#COUNT#': hiddenPoints.length };

	const button = document.createElement('button');
	button.type = 'button';
	button.id = `${MORE_ID_PREFIX}${suffix}`;
	Dom.addClass(button, MORE_CLASS);
	button.dataset.role = 'more';
	button.textContent = Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_START_POINTS_MORE', replacements);
	Dom.attr(button, 'aria-label', Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_START_POINTS_MORE_ARIA', replacements));
	Dom.attr(button, 'aria-haspopup', 'dialog');
	Dom.attr(button, 'aria-expanded', 'false');

	Event.bind(button, 'click', (event: MouseEvent) => {
		// the grid takes a click in a row as its selection
		event.stopPropagation();

		if (isStartPointsPopupOpenFor(button))
		{
			closeStartPointsPopup();
		}
		else
		{
			// the popup keeps a click in a row of this grid from selecting the row while it is open
			// Enter and Space on the button and a click by script count no clicks: the focus rings stay then
			openStartPointsPopup(button, hiddenPoints, {
				gridRoot: button.closest(GRID_SELECTOR),
				openedByPointer: event.detail > 0,
			});
		}
	});

	Dom.insertAfter(button, list);
	Dom.attr(cell, 'data-collapsed', 'Y');
}

type StartPointsColumnOptions = {
	gridId: string,
};

export class StartPointsColumn
{
	#gridId: string;

	constructor(options: StartPointsColumnOptions)
	{
		this.#gridId = options.gridId;
	}

	/**
	 * The ajax reload of the grid replaces the rows and does not run the script of the template again.
	 * Grid::updated is global, so the id of the grid is checked; both payloads of the event are read.
	 */
	subscribe(): void
	{
		Event.EventEmitter.subscribe(GRID_UPDATED_EVENT, (event) => {
			const payload = event.getCompatData() ?? event.getData();
			const grid = Type.isArray(payload) ? payload[0] : payload;

			if (grid?.getId?.() === this.#gridId)
			{
				this.#handleGridUpdated();
			}
		});
	}

	/**
	 * The update of one row leaves the link of the open popup in place, and the popup stays. A reload that
	 * took the link away closes the popup, and the focus it held goes to the new link of the same template,
	 * or to its cell when the template has no link any more.
	 */
	#handleGridUpdated(): void
	{
		const anchor = getOpenStartPointsAnchor();
		let templateId = null;
		let focusWasInside = false;

		if (anchor && !anchor.isConnected)
		{
			// the removed row keeps its subtree, so the template is read off it
			templateId = anchor.closest('[data-template-id]')?.dataset.templateId ?? null;
			focusWasInside = closeStartPointsPopup();
		}

		this.collapseAll();

		if (!focusWasInside || !Type.isStringFilled(templateId))
		{
			return;
		}

		const link = document.getElementById(`${MORE_ID_PREFIX}${templateId}`);

		if (link)
		{
			link.focus();

			return;
		}

		const cell = document.querySelector(`${CELL_SELECTOR}[data-template-id="${CSS.escape(templateId)}"]`);

		if (cell)
		{
			Dom.attr(cell, 'tabindex', '-1');
			cell.focus();
		}
	}

	collapseAll(root: Document | HTMLElement = document): void
	{
		root.querySelectorAll(CELL_SELECTOR).forEach((cell) => collapseStartPointsCell(cell));
	}
}

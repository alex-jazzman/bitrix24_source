import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { Popup } from 'main.popup';
import { Reaction } from 'ui.reaction.item';

import {
	GRID_ROW_SIZE,
	getReactionTitle,
	getVisibleReactions,
	promoteReaction,
	QUICK_ROW_SIZE,
	REACTION_SEED,
	ReactionSource,
	resolveQuickList,
} from './reaction-catalog';

import './css/picker.css';

export type ReactionsPickerOptions = {
	bindElement: HTMLElement,
	// fullscreen container: a popup in document.body disappears in native fullscreen
	targetContainer: HTMLElement,
	// the c_element of analytics: which half of the picker the reaction came from;
	// false means the reaction was not sent, and the row does not lift it
	onSelect: (reactionId: string, source: string) => boolean | void,
	// the row of the first opening: the last known order, or the seed while there is none
	seed?: string[],
	// asked when the picker is built and after every closing; the answer is shown from the next opening
	loadQuickList?: () => Promise<string[]>,
	// sent earlier on this page, oldest first: an answer asked before the server recorded them
	// would take back what the user has just raised
	recentReactions?: string[],
	onOpen?: () => void,
	onClose?: () => void,
	// where the focus goes back when the bind element has left the document
	getFallbackFocusElement?: () => HTMLElement | null,
};

// Nested hooks of the panel button, the way call.view builds them: the item hook plus a suffix.
const TEST_ID = 'call-panel-reactions';
const QUICK_ICON_SIZE = 32;
const GRID_ICON_SIZE = 28;
// The popup stands above the panel, and there main.popup SUBTRACTS this offset from the top it
// computes: the larger the value, the higher the popup. Raised until the lower edge stops covering
// the unread counter of the chat button.
const POPUP_OFFSET_TOP = -2;
// Five rows of the catalogue, and what is left of them when the call window is short.
const GRID_MAX_HEIGHT_PX = 200;
const GRID_MIN_HEIGHT_PX = 96;
// Quick row plus the paddings and the gap the popup keeps from the top of the window.
const GRID_SPACE_RESERVE_PX = 56;

export class ReactionsPicker
{
	#options: ReactionsPickerOptions;
	#popup: Popup | null = null;
	#quickRow: string[];
	#gridId: string;
	#isExpanded: boolean = false;
	#gridButtons: HTMLElement[] = [];
	#activeGridIndex: number = 0;
	#quickListToken: number = 0;
	#recentReactions: string[];

	#elements: {
		root: HTMLElement | null,
		quick: HTMLElement | null,
		grid: HTMLElement | null,
		expand: HTMLElement | null,
	} = { root: null, quick: null, grid: null, expand: null };

	constructor(options: ReactionsPickerOptions)
	{
		this.#options = options;
		this.#recentReactions = options.recentReactions ?? [];
		this.#quickRow = this.#raiseRecentReactions(resolveQuickList(options.seed, REACTION_SEED));
		this.#gridId = `bx-call-reactions-grid-${Math.round(Math.random() * 1_000_000_000)}`;
		this.#requestQuickList();
	}

	getQuickRow(): string[]
	{
		return [...this.#quickRow];
	}

	getRecentReactions(): string[]
	{
		return [...this.#recentReactions];
	}

	toggle(): void
	{
		if (this.isShown())
		{
			this.close();

			return;
		}

		this.#getPopup().show();
	}

	close(): void
	{
		this.#popup?.close();
	}

	isShown(): boolean
	{
		return this.#popup?.isShown() === true;
	}

	destroy(): void
	{
		this.#popup?.destroy();
		this.#popup = null;
	}

	#getPopup(): Popup
	{
		if (this.#popup)
		{
			return this.#popup;
		}

		this.#popup = new Popup({
			className: 'bx-call-reactions-picker-popup',
			bindElement: this.#options.bindElement,
			targetContainer: this.#options.targetContainer,
			content: this.#renderContent(),
			cacheable: false,
			closeIcon: false,
			autoHide: true,
			autoHideHandler: (event: MouseEvent): boolean => this.#shouldAutoHide(event),
			closeByEsc: true,
			angle: false,
			// the popup keeps the palette of the call window; see css/picker.css
			contentBackground: 'unset',
			offsetTop: POPUP_OFFSET_TOP,
			// forceBindPosition is what makes adjustPosition() recalculate at all: without it the popup
			// keeps the top it was given while collapsed, and the opened grid grows downwards off screen
			bindOptions: { position: 'top', forceBindPosition: true },
			ariaLabel: Loc.getMessage('CALL_REACTIONS_PICKER_ARIA_LABEL') ?? '',
			// the panel button gets the focus back, the way the other layers of the panel return it
			focusTrap: {
				initialFocus: 'first-tabbable',
				restoreFocus: (): HTMLElement | null => this.#getRestoreFocusElement(),
			},
			events: {
				onShow: () => {
					this.#centerOverBindElement();
					this.#options.onOpen?.();
				},
				onClose: () => {
					this.#requestQuickList();
					this.#options.onClose?.();
				},
				// not cacheable: the next opening builds a new popup
				onDestroy: () => {
					this.#popup = null;
				},
			},
		});

		return this.#popup;
	}

	/** A button inside the "more" popup is gone once that popup closes, so the focus goes to the fallback. */
	#getRestoreFocusElement(): HTMLElement | null
	{
		const { bindElement, getFallbackFocusElement } = this.#options;
		if (bindElement.isConnected)
		{
			return bindElement;
		}

		return getFallbackFocusElement?.() ?? null;
	}

	/** The panel button owns the toggle: auto-hide would close on capture and the same click reopen on bubble. */
	#shouldAutoHide(event: MouseEvent): boolean
	{
		const target = event.target;
		if (!(target instanceof Node))
		{
			return true;
		}

		if (this.#options.bindElement.contains(target))
		{
			return false;
		}

		return this.#popup?.getPopupContainer()?.contains(target) !== true;
	}

	#centerOverBindElement(): void
	{
		if (!this.#popup)
		{
			return;
		}

		const container = this.#popup.getPopupContainer();
		container.style.display = 'block';

		const offsetLeft = (this.#options.bindElement.offsetWidth / 2) - (container.offsetWidth / 2);
		this.#popup.setOffset({ offsetLeft, offsetTop: POPUP_OFFSET_TOP });
		this.#popup.adjustPosition();
	}

	/** A taller grid would push the popup past the top and make it flip below the button. */
	#fitGridToSpaceAbove(): void
	{
		const grid = this.#elements.grid;
		if (!grid)
		{
			return;
		}

		const spaceAbove = this.#options.bindElement.getBoundingClientRect().top;
		const forChrome = (this.#elements.quick?.offsetHeight ?? 0) + GRID_SPACE_RESERVE_PX;
		const height = Math.min(GRID_MAX_HEIGHT_PX, spaceAbove - forChrome);

		grid.style.maxHeight = `${Math.max(GRID_MIN_HEIGHT_PX, Math.round(height))}px`;
	}

	#renderContent(): HTMLElement
	{
		// the popup is not cacheable, so every opening builds its own content: the grid state of the
		// previous one would otherwise point at nodes that are no longer in the document
		this.#gridButtons = [];
		this.#activeGridIndex = 0;
		this.#isExpanded = false;

		const quick: HTMLElement = Tag.render`<div class="bx-call-reactions-picker__quick" role="group"></div>`;
		Dom.attr(quick, {
			'aria-label': Loc.getMessage('CALL_REACTIONS_QUICK_ARIA_LABEL'),
			'data-testid': `${TEST_ID}-quick`,
		});

		const expand = this.#renderExpandButton();

		const grid: HTMLElement = Tag.render`<div class="bx-call-reactions-picker__grid" role="grid" hidden></div>`;
		Dom.attr(grid, {
			id: this.#gridId,
			'aria-label': Loc.getMessage('CALL_REACTIONS_GRID_ARIA_LABEL'),
			'data-testid': `${TEST_ID}-grid`,
		});
		Event.bind(grid, 'keydown', (event: KeyboardEvent) => this.#onGridKeyDown(event));

		const quickRow: HTMLElement = Tag.render`<div class="bx-call-reactions-picker__row"></div>`;
		Dom.append(quick, quickRow);
		Dom.append(expand, quickRow);

		const root: HTMLElement = Tag.render`<div class="bx-call-reactions-picker"></div>`;
		Dom.attr(root, 'data-testid', `${TEST_ID}-picker`);
		Dom.append(quickRow, root);
		Dom.append(grid, root);

		this.#elements = { root, quick, grid, expand };

		this.#renderQuickRow();

		return root;
	}

	#renderExpandButton(): HTMLElement
	{
		const button = Tag.render`
			<button type="button" class="bx-call-reactions-picker__expand" aria-expanded="false">
				<span class="bx-call-reactions-picker__expand-icon" aria-hidden="true"></span>
			</button>
		`;

		const label = Loc.getMessage('CALL_REACTIONS_EXPAND');
		Dom.attr(button, {
			'aria-controls': this.#gridId,
			'aria-label': label,
			title: label,
			'data-testid': `${TEST_ID}-expand`,
		});
		Event.bind(button, 'click', () => this.#toggleGrid());

		return button;
	}

	/** Built once per opening: an open row never changes, so the reactions do not jump under the pointer. */
	#renderQuickRow(): void
	{
		const quick = this.#elements.quick;
		if (!quick)
		{
			return;
		}

		Dom.clean(quick);
		this.#quickRow.forEach((reactionId) => {
			Dom.append(this.#createReactionButton(reactionId, QUICK_ICON_SIZE, ReactionSource.quickSet), quick);
		});
	}

	/** Built on the first expand, so a call that never opens it renders six reactions only. */
	#renderGrid(): void
	{
		const grid = this.#elements.grid;
		if (!grid || this.#gridButtons.length > 0)
		{
			return;
		}

		const reactions = getVisibleReactions();
		for (let start = 0; start < reactions.length; start += GRID_ROW_SIZE)
		{
			const row: HTMLElement = Tag.render`<div class="bx-call-reactions-picker__grid-row" role="row"></div>`;

			reactions.slice(start, start + GRID_ROW_SIZE).forEach((reactionId, offset) => {
				const cell: HTMLElement = Tag.render`<span class="bx-call-reactions-picker__cell" role="gridcell"></span>`;
				const button = this.#createReactionButton(reactionId, GRID_ICON_SIZE, ReactionSource.extendedList);
				// roving tabindex: a grid exposes one tab stop and moves the focus with the arrow keys
				button.tabIndex = start + offset === 0 ? 0 : -1;
				Dom.append(button, cell);
				Dom.append(cell, row);
				this.#gridButtons.push(button);
			});

			Dom.append(row, grid);
		}
	}

	#createReactionButton(reactionId: string, size: number, source: string): HTMLElement
	{
		const title = getReactionTitle(reactionId);
		const button = Tag.render`<button type="button" class="bx-call-reactions-picker__item"></button>`;

		Dom.attr(button, {
			'aria-label': title,
			title,
			'data-reaction-id': reactionId,
			'data-testid': `${TEST_ID}-item`,
		});

		const icon = new Reaction({
			name: reactionId,
			size,
			// static by default: dozens of looping Lottie players are too heavy for a picker
			animation: { animate: false, infinite: false },
		}).render();
		Dom.attr(icon, 'aria-hidden', 'true');
		Dom.append(icon, button);

		Event.bind(button, 'click', () => this.#onReactionClick(reactionId, source));

		return button;
	}

	/**
	 * Never closes the picker: sending several in a row is the point. The promoted order is not redrawn
	 * under the pointer; it shows on the next opening.
	 */
	#onReactionClick(reactionId: string, source: string): void
	{
		if (this.#options.onSelect(reactionId, source) === false)
		{
			return;
		}

		this.#quickRow = promoteReaction(this.#quickRow, reactionId);
		this.#recentReactions = [...this.#recentReactions.filter((id) => id !== reactionId), reactionId]
			.slice(-QUICK_ROW_SIZE);
	}

	#raiseRecentReactions(row: string[]): string[]
	{
		return this.#recentReactions.reduce((raised, reactionId) => promoteReaction(raised, reactionId), row);
	}

	#requestQuickList(): void
	{
		const load = this.#options.loadQuickList;
		if (!Type.isFunction(load))
		{
			return;
		}

		this.#quickListToken++;
		const token = this.#quickListToken;

		load()
			.then((items) => {
				// an answer to an earlier request must not overwrite a newer row
				if (token !== this.#quickListToken)
				{
					return;
				}

				this.#quickRow = this.#raiseRecentReactions(
					resolveQuickList(items, this.#options.seed ?? REACTION_SEED),
				);
			})
			.catch(() => {
				// the known row stays; a failed personalization is silent
			});
	}

	#toggleGrid(): void
	{
		const expand = this.#elements.expand;
		const grid = this.#elements.grid;
		if (!expand || !grid)
		{
			return;
		}

		this.#isExpanded = !this.#isExpanded;

		if (this.#isExpanded)
		{
			this.#renderGrid();
		}

		const label = Loc.getMessage(this.#isExpanded ? 'CALL_REACTIONS_COLLAPSE' : 'CALL_REACTIONS_EXPAND');
		Dom.attr(expand, {
			'aria-expanded': this.#isExpanded ? 'true' : 'false',
			'aria-label': label,
			title: label,
		});
		Dom.attr(grid, 'hidden', this.#isExpanded ? null : '');
		Dom.toggleClass(expand, '--expanded');

		if (this.#isExpanded)
		{
			this.#fitGridToSpaceAbove();
		}

		// the offsets first, the position second: adjustPosition() reads them
		this.#centerOverBindElement();

		if (this.#isExpanded)
		{
			this.#gridButtons[this.#activeGridIndex]?.focus();
		}
	}

	#onGridKeyDown(event: KeyboardEvent): void
	{
		const shift = {
			ArrowRight: 1,
			ArrowLeft: -1,
			ArrowDown: GRID_ROW_SIZE,
			ArrowUp: -GRID_ROW_SIZE,
		}[event.key];

		let next = null;
		if (Type.isNumber(shift))
		{
			next = this.#activeGridIndex + shift;
		}
		else if (event.key === 'Home')
		{
			next = 0;
		}
		else if (event.key === 'End')
		{
			next = this.#gridButtons.length - 1;
		}

		if (next === null || next < 0 || next >= this.#gridButtons.length)
		{
			return;
		}

		event.preventDefault();
		this.#gridButtons[this.#activeGridIndex].tabIndex = -1;
		this.#activeGridIndex = next;
		this.#gridButtons[next].tabIndex = 0;
		this.#gridButtons[next].focus();
	}
}

import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Icon, Outline } from 'ui.icon-set.api.core';

import { BITRIX_GPT_GRADIENT } from '../const';
import { ANCHOR_GAP, buildAiAnchorArea } from './ai-anchor';

const VIEWPORT_PADDING = 8;

/**
 * Overlay host of the page shell — the container the editor's own popovers are teleported to.
 *
 * The button has to live outside `.note-editor-root` and after it in document order, and that is not
 * cosmetics: leaving the document by keyboard goes through the editor's own escape (Esc arms it, Tab
 * follows), and that escape looks for the first focusable element FOLLOWING the root, skipping
 * everything inside it (extensions/tab-indent-extension.js). Rendered inside the root, the button
 * would be unreachable without a mouse.
 */
const OVERLAY_HOST_ID = 'note-editor-app';

// What the press opens. The trigger does not choose it - the mode of the document does, and that is
// known where the handler is chosen (note-editor.js), not here.
const POPUP_TYPE_DIALOG = 'dialog';
const POPUP_TYPE_MENU = 'menu';

/**
 * Whether there is anything but whitespace between the ends of the range. Asked of the text node
 * itself rather than of `Selection.toString()`, which serializes everything selected: the answer is
 * needed again on every selectionchange while a selection is being extended, and paying for the
 * whole selection each time makes extending it quadratic in its final size.
 *
 * A range that leaves its text node has crossed a boundary in the document and is taken as holding
 * text without being read. That is exactly the case this path is hot for, and the only way to know
 * better is the serialization this exists to avoid.
 */
function rangeHoldsText(range: Object): boolean
{
	const { startContainer, endContainer, startOffset, endOffset } = range;
	if (startContainer !== endContainer || !(startContainer instanceof Text))
	{
		return true;
	}

	return startContainer.data.slice(startOffset, endOffset).trim() !== '';
}

// Keys that can change what is selected. Shift + arrows and Mod+A come through here, so the button
// appears for a selection made without a mouse as well.
const SELECTION_KEYS = new Set([
	'ArrowLeft',
	'ArrowRight',
	'ArrowUp',
	'ArrowDown',
	'Home',
	'End',
	'PageUp',
	'PageDown',
	'a',
	'A',
]);

/**
 * Shows a button next to a finished selection inside the document and calls the handler it was given
 * when that button is pressed.
 *
 * The trigger does not know what the press does: in edit mode the host opens the full AI dialog, in
 * view mode ([P4.T1]) the same trigger gets a handler that opens the command menu. Knowing both
 * would drag the adapter and the view-mode menu into a service that only watches a selection.
 */
export class AiSelectionTrigger
{
	#getRoot: () => HTMLElement | null;
	#label: string;
	#popupType: string;
	#onInvoke: (options: { bindElement: HTMLElement, anchorArea: Object | null }) => mixed;
	#host: HTMLElement | null;
	#element: HTMLElement | null;
	#button: HTMLElement | null;
	#anchorRange: Object | null;
	#pending: boolean;
	#pinned: boolean;
	#repositionFrame: number | null;
	#boundSync: (event: MouseEvent) => void;
	#boundKeyUp: (event: KeyboardEvent) => void;
	#boundSelectionChange: () => void;
	#boundReposition: () => void;
	#boundClick: () => void;
	#boundMouseDown: (event: MouseEvent) => void;
	#boundKeyDown: (event: KeyboardEvent) => void;

	constructor({ getRoot, label, onInvoke, popupType = POPUP_TYPE_DIALOG, host = null }: {
		getRoot: () => HTMLElement | null,
		label: string,
		onInvoke: (options: { bindElement: HTMLElement, anchorArea: Object | null }) => mixed,
		popupType?: string,
		host?: HTMLElement | null,
	})
	{
		this.#getRoot = getRoot;
		this.#label = label;
		this.#popupType = popupType;
		this.#onInvoke = onInvoke;
		this.#host = host;
		this.#element = null;
		this.#button = null;
		this.#anchorRange = null;
		this.#pending = false;
		this.#pinned = false;
		this.#repositionFrame = null;
		this.#boundSync = (event: MouseEvent) => this.#handleGesture(event);
		this.#boundKeyUp = (event: KeyboardEvent) => this.#handleKeyUp(event);
		this.#boundSelectionChange = () => this.#handleSelectionChange();
		this.#boundReposition = () => this.#scheduleReposition();
		this.#boundClick = () => this.#invoke();
		this.#boundMouseDown = (event: MouseEvent) => this.#handleMouseDown(event);
		this.#boundKeyDown = (event: KeyboardEvent) => this.#handleKeyDown(event);
	}

	start(): void
	{
		Event.bind(document, 'mouseup', this.#boundSync);
		Event.bind(document, 'keyup', this.#boundKeyUp);
		Event.bind(document, 'selectionchange', this.#boundSelectionChange);
		Event.bind(document, 'keydown', this.#boundKeyDown);
		Event.bind(window, 'resize', this.#boundReposition, { passive: true });
	}

	stop(): void
	{
		Event.unbind(document, 'mouseup', this.#boundSync);
		Event.unbind(document, 'keyup', this.#boundKeyUp);
		Event.unbind(document, 'selectionchange', this.#boundSelectionChange);
		Event.unbind(document, 'keydown', this.#boundKeyDown);
		Event.unbind(window, 'resize', this.#boundReposition);
		this.hide();
	}

	hide(): void
	{
		this.#cancelReposition();
		Event.unbind(document, 'scroll', this.#boundReposition, true);

		if (this.#button)
		{
			Event.unbind(this.#button, 'mousedown', this.#boundMouseDown);
			Event.unbind(this.#button, 'click', this.#boundClick);
		}

		if (this.#element)
		{
			Dom.remove(this.#element);
		}

		this.#element = null;
		this.#button = null;
		this.#anchorRange = null;
		this.#pending = false;
		this.#pinned = false;
	}

	isShown(): boolean
	{
		return this.#element !== null;
	}

	/**
	 * What a press opens, for the button to announce. The right to edit can be revoked while the
	 * document is open, so the owner of the entry points says it again whenever the mode changes.
	 */
	setPopupType(popupType: string): void
	{
		this.#popupType = popupType;
		this.#syncPopupAttributes();
	}

	/**
	 * The surface this button opened is done with it. Called by the owner of the entry points: the
	 * trigger opens nothing itself and has no way of learning that a dialog it never built has closed.
	 */
	release(): void
	{
		this.#unpin();
	}

	// The nearest focusable thing to the selection, for a document that is not focusable itself.
	focusButton(): void
	{
		this.#button?.focus();
	}

	#handleKeyUp(event: KeyboardEvent): void
	{
		if (SELECTION_KEYS.has(event.key))
		{
			this.#handleGesture(event);
		}
	}

	/**
	 * A gesture made in the document itself outranks a card held for an open surface: the user has
	 * gone back to the text, so the fragment the surface was opened about is no longer the one being
	 * worked on. A gesture anywhere else — inside the dialog, on the button — leaves the card alone.
	 */
	#handleGesture(event: Event): void
	{
		if (this.#pinned)
		{
			const root = this.#getRoot();
			const target = event.target;
			if (!(root instanceof Node) || !(target instanceof Node) || !root.contains(target))
			{
				return;
			}

			this.#unpin();
		}

		this.#sync();
	}

	// Hide only: while the pointer drags a selection the button must not follow the cursor, it
	// appears once the selection is finished.
	#handleSelectionChange(): void
	{
		if (this.#pinned)
		{
			return;
		}

		if (this.#element && !this.#resolveSelectionRange())
		{
			this.hide();
		}
	}

	#reposition(): void
	{
		if (this.#element)
		{
			this.#position();
		}
	}

	// Keeps the caret and the selection in the document: a button that takes focus on press would
	// drop the very selection the request is about.
	#handleMouseDown(event: MouseEvent): void
	{
		event.preventDefault();
	}

	/**
	 * Esc takes the card away from where the user is standing: on the card itself, in the document
	 * whose selection raised it, or nowhere in particular. The card lies over the line above the
	 * selection and catches presses meant for that line, so the button alone is not enough.
	 *
	 * An Esc pressed on some other surface of the page belongs to that surface and is left to it,
	 * key and focus both: closing a dialog of one's own must not cost the user their place.
	 *
	 * Only a key nothing else has taken. Inside the editable area the first Esc is the editor's own
	 * escape arming itself (extensions/tab-indent-extension.js), and it says so with preventDefault —
	 * leaving that one alone is what keeps the card reachable by keyboard at all, since Esc arms the
	 * escape and Tab then lands on the card. The escape ignores a second Esc, and that one gets here.
	 *
	 * A pinned card is the anchor of an open surface and is not the user's to dismiss: the surface is.
	 */
	#handleKeyDown(event: KeyboardEvent): void
	{
		if (event.key !== 'Escape' || event.defaultPrevented || !this.#element || this.#pinned)
		{
			return;
		}

		const active = document.activeElement;
		const onCard = this.#element.contains(active);
		const nowhereInParticular = active === null || active === document.body;
		if (!onCard && !nowhereInParticular && !this.#isInsideRoot(active))
		{
			return;
		}

		event.preventDefault();

		// Focus standing on the card has to leave before the card does, or it falls to the page body
		// and the user loses the place they were reading.
		if (onCard)
		{
			this.#focusRoot();
		}

		this.hide();
	}

	#isInsideRoot(node: Node | null): boolean
	{
		const root = this.#getRoot();

		return root instanceof Node && node instanceof Node && root.contains(node);
	}

	/**
	 * A document that may be edited takes focus by itself. One that may only be read is
	 * `contenteditable="false"` and takes none, so it is lent the ability to take it — `-1`, because
	 * a block of text is not a stop on the way through the page — and gives it back on the way out:
	 * a tabindex left behind would take the document out of the tab order once it may be edited again.
	 */
	#focusRoot(): void
	{
		const root = this.#getRoot();
		if (!(root instanceof HTMLElement))
		{
			return;
		}

		if (!root.isContentEditable && !root.hasAttribute('tabindex'))
		{
			Dom.attr(root, 'tabindex', '-1');
			Event.bindOnce(root, 'blur', () => {
				Dom.attr(root, 'tabindex', null);
			});
		}

		root.focus();
	}

	/**
	 * The selection the button belongs to, or null when there is nothing to offer AI: an empty
	 * selection, or one that reaches outside the watched document area. Everything a document shows
	 * around itself — version history, comments — lies outside that area, so a selection made there
	 * gives no entry point by construction.
	 */
	#resolveSelectionRange(): Object | null
	{
		const root = this.#getRoot();
		const selection = document.getSelection();
		const hasSelection = selection && selection.rangeCount > 0 && !selection.isCollapsed;
		if (!(root instanceof HTMLElement) || !hasSelection)
		{
			return null;
		}

		const range = selection.getRangeAt(0);
		if (!root.contains(range.commonAncestorContainer) || !rangeHoldsText(range))
		{
			return null;
		}

		return range;
	}

	#sync(): void
	{
		const range = this.#resolveSelectionRange();
		if (!range)
		{
			this.hide();

			return;
		}

		this.#anchorRange = range;
		if (!this.#element)
		{
			// The card is placed in the same turn it is added: it defaults to the top left corner of the
			// window, and a frame spent there is a frame the user sees it there.
			this.#render();
			this.#position();

			return;
		}

		this.#scheduleReposition();
	}

	/**
	 * One geometry pass per frame, however many events asked for it. Both sources come in bursts —
	 * scrolling, and a selection being extended with the keyboard — and a pass reads
	 * `Range.getClientRects()`, which costs a rectangle per line of the selection and forces the
	 * layout the previous pass had just written. Same arrangement as the other floating surfaces of
	 * this editor: extensions/mention/mention-dialog.js:328-337, components/link-floating-popup.js.
	 */
	#scheduleReposition(): void
	{
		if (this.#repositionFrame !== null)
		{
			return;
		}

		this.#repositionFrame = requestAnimationFrame(() => {
			this.#repositionFrame = null;
			this.#reposition();
		});
	}

	#cancelReposition(): void
	{
		if (this.#repositionFrame !== null)
		{
			cancelAnimationFrame(this.#repositionFrame);
			this.#repositionFrame = null;
		}
	}

	#render(): void
	{
		this.#button = Tag.render`
			<button
				type="button"
				class="note-editor-popover-button"
				data-testid="note-editor-ai-selection-button"
			></button>
		`;
		// Attributes, not interpolation: the product name comes from the server and has no business
		// being parsed as markup. It is the button's accessible name and its tooltip both, because the
		// button carries an icon and no caption of its own.
		Dom.attr(this.#button, {
			title: this.#label,
			'aria-label': this.#label,
		});
		this.#syncPopupAttributes();
		Dom.append(new Icon({
			icon: Outline.BITRIX_GPT,
			size: 24,
			color: BITRIX_GPT_GRADIENT,
		}).render(), this.#button);

		// The card gets an identifier of its own, not only the button inside it: `note-editor-popover`
		// is the shared class of every floating surface of the editor, the link popup included, so it
		// says nothing about which one is on screen. The same pair the link popup carries.
		this.#element = Tag.render`
			<div class="note-editor-popover" data-testid="note-editor-ai-selection-popover">
				<div class="note-editor-popover-card">
					<div class="note-editor-popover-row">${this.#button}</div>
				</div>
			</div>
		`;

		Event.bind(this.#button, 'mousedown', this.#boundMouseDown);
		Event.bind(this.#button, 'click', this.#boundClick);
		// Only while there is a card to move. Capture, because scroll does not bubble and the fragment
		// may sit inside a scrollable of its own - a code block, a table, the side panel - so this
		// listener sees every scroll on the page and is not one to leave standing for nothing.
		Event.bind(document, 'scroll', this.#boundReposition, { passive: true, capture: true });

		Dom.append(this.#element, this.#resolveHost());
	}

	#resolveHost(): HTMLElement
	{
		if (this.#host instanceof HTMLElement)
		{
			return this.#host;
		}

		const host = document.getElementById(OVERLAY_HOST_ID);

		return host instanceof HTMLElement ? host : document.body;
	}

	/**
	 * The fragment line by line, in window coordinates. Read again at every call rather than kept:
	 * the card follows the fragment through a frame of its own (#scheduleReposition), and a press can
	 * arrive before that frame does.
	 */
	#resolveAnchorRects(): Array<Object>
	{
		return this.#anchorRange ? [...this.#anchorRange.getClientRects()] : [];
	}

	// The fragment the press was made about together with the card that was pressed, so that the
	// surface opening from it covers neither. The card is placed from the same rectangles but in
	// window coordinates, being `position: fixed` (editor.css), which is the system this reads it in.
	#buildAnchorArea(): Object | null
	{
		const rects = this.#resolveAnchorRects();

		return buildAiAnchorArea(rects[0], rects[rects.length - 1], this.#element?.getBoundingClientRect() ?? null);
	}

	/**
	 * Above the selection, flipped below when there is no room, clamped to the viewport. Scrolled out
	 * of sight the button is removed rather than pinned to an edge: it belongs to a fragment the user
	 * can see, and it does not come back on its own — it appears when a selection is finished, and
	 * something appearing mid-scroll is not that.
	 */
	#position(): void
	{
		const rects = this.#resolveAnchorRects();
		const first = rects[0];
		const last = rects[rects.length - 1];
		if (!first || !this.#element)
		{
			this.#hideUnlessPinned();

			return;
		}

		if (last.bottom < 0 || first.top > window.innerHeight)
		{
			this.#hideUnlessPinned();

			return;
		}

		const size = this.#element.getBoundingClientRect();
		let top = Math.round(first.top - size.height - ANCHOR_GAP);
		if (top < VIEWPORT_PADDING)
		{
			top = Math.round(last.bottom + ANCHOR_GAP);
		}

		const maxLeft = Math.max(window.innerWidth - size.width - VIEWPORT_PADDING, VIEWPORT_PADDING);
		const left = Math.round(Math.min(Math.max(first.left, VIEWPORT_PADDING), maxLeft));

		Dom.style(this.#element, '--note-editor-popover-top', `${top}px`);
		Dom.style(this.#element, '--note-editor-popover-left', `${left}px`);
	}

	#invoke(): void
	{
		if (this.#pending || !Type.isFunction(this.#onInvoke) || !this.#button)
		{
			return;
		}

		const anchorArea = this.#buildAnchorArea();

		// The card stays on screen while the surface is up: it is the anchor the surface falls back to,
		// and a selection made inside that surface must not take it away.
		this.#pin();
		void this.#runHandler(this.#button, anchorArea);
	}

	// The card is the anchor of whatever it opened, so a pinned card outlives the selection it was
	// raised for and stays where the surface expects to find it.
	#hideUnlessPinned(): void
	{
		if (!this.#pinned)
		{
			this.hide();
		}
	}

	#pin(): void
	{
		this.#pinned = true;
		this.#syncPopupAttributes();
	}

	#unpin(): void
	{
		this.#pinned = false;
		this.#syncPopupAttributes();
	}

	/**
	 * What the press opens, and - for the menu only - whether it is open. A dialog is a surface of its
	 * own rather than a state of the button that summoned it, so `aria-expanded` alongside
	 * `aria-haspopup="dialog"` would say nothing worth hearing and is not written at all.
	 */
	#syncPopupAttributes(): void
	{
		Dom.attr(this.#button, {
			'aria-haspopup': this.#popupType,
			'aria-expanded': this.#popupType === POPUP_TYPE_MENU ? String(this.#pinned) : null,
		});
	}

	async #runHandler(button: HTMLElement, anchorArea: Object | null): Promise<void>
	{
		this.#pending = true;
		Dom.attr(button, 'aria-busy', 'true');
		// aria-busy alone says nothing to a screen reader, and the button shows no loader of its own:
		// this is the only sign the press was taken while the surface is being fetched.
		LiveAnnouncer.announce(Loc.getMessage('NOTE_EDITOR_AI_LOADING'));

		try
		{
			await this.#onInvoke({ bindElement: button, anchorArea });
		}
		finally
		{
			this.#pending = false;
			Dom.attr(button, 'aria-busy', null);
		}
	}
}

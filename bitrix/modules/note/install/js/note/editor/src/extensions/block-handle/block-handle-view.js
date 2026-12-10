import { Dom, Event, Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { isFirefox, isMacOS, type Editor } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { type EditorView } from '@tiptap/pm/view';

import { copyHeadingAnchorLink } from '../../utils/heading-anchor-link';
import { headingAnchorSlug } from '../../utils/heading-slug';
import { isMobileApp, isMobileLayout } from '../../utils/open-link';
import {
	canDuplicate,
	createDeleteTransaction,
	createDuplicateTransaction,
	createFileViewTransaction,
	createBlockListMoveTransaction,
	createItemMoveTransaction,
	createMoveTransaction,
	dispatchHistoryStep,
	fileViewMenuTarget,
} from './block-handle-commands';
import { fileViewAnnouncement, getHtmlViewerMaxSize } from '../attachments/file-view-commands';
import {
	itemLevels,
	resolveBlockListTarget,
	resolveItemBlockTarget,
	resolveItemDropTarget,
	resolveItemKeyboardTarget,
	resolveListItem,
	resolveSelectedItem,
	type ItemTarget,
} from './block-handle-items';
import { BlockHandleMenu } from './block-handle-menu';
import {
	canDragCopy,
	isHandleEligible,
	isListItemNode,
	isListNode,
	resolveKeyboardMoveTarget,
	resolveMoveTarget,
	resolveTopLevelBlock,
	type BlockRef,
} from './block-handle-state';

const HANDLE_SIZE = 24;
const HANDLE_GAP = 4;
// Narrower than this the handle of a heading is not worth showing: the chevron took the field.
const HANDLE_MIN_WIDTH = 12;
// The handle of a framed block stands at the top edge of its frame: the dots of the icon, 7px below the top of
// the handle, start right under the line. The whole block is what the handle moves, not its first line.
const FRAME_TOP_OFFSET = -6;
// Blocks always drawn in a box or with a side bar. A file card shows its frame only while selected: its handle
// is centred on the icon of the file instead.
const FRAMED_BLOCKS = new Set(['blockquote', 'callout', 'codeBlock', 'table']);
// The side field of the document column; see .note-editor-document-content in editor.css.
const COLUMN_SELECTOR = '.note-editor-document-content';
// Floating controls of a block drawn outside the column, in the root of the app (the alignment bar and the
// menu of a table): the pointer over them has not left the block.
const BLOCK_OVERLAY_SELECTOR = '[data-block-overlay]';
// The toolbar stuck over the text of the editor while editing: what is under it is not seen.
const EDITOR_ROOT_SELECTOR = '.note-editor-root';
const TOOLBAR_SELECTOR = '.note-editor-toolbar-wrap';
// The keys of the block moves (blockMoveUp of the hotkey descriptor): Option+Shift selects by paragraph on macOS.
const MOVE_SHORTCUTS = 'Alt+Shift+ArrowUp Alt+Shift+ArrowDown';
const MAC_MOVE_SHORTCUTS = 'Control+Shift+ArrowUp Control+Shift+ArrowDown';
// A drag by the handle: the block taken, its DOM to find it again by, and the drag of ProseMirror.
type ActiveDrag = { source: BlockRef, dom: ?HTMLElement, dragging: Object };

const PHRASES = {
	block: {
		menu: 'NOTE_EDITOR_BLOCK_HANDLE_MENU',
		moved: 'NOTE_EDITOR_BLOCK_HANDLE_MOVED',
		duplicated: 'NOTE_EDITOR_BLOCK_HANDLE_DUPLICATED',
		deleted: 'NOTE_EDITOR_BLOCK_HANDLE_DELETED',
		up: { moved: 'NOTE_EDITOR_BLOCK_HANDLE_MOVED_UP', edge: 'NOTE_EDITOR_BLOCK_HANDLE_AT_START' },
		down: { moved: 'NOTE_EDITOR_BLOCK_HANDLE_MOVED_DOWN', edge: 'NOTE_EDITOR_BLOCK_HANDLE_AT_END' },
	},
	item: {
		menu: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_MENU',
		moved: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_MOVED',
		duplicated: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_DUPLICATED',
		deleted: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_DELETED',
		up: { moved: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_MOVED_UP', edge: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_AT_START' },
		down: { moved: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_MOVED_DOWN', edge: 'NOTE_EDITOR_BLOCK_HANDLE_ITEM_AT_END' },
	},
};
// The indent a nested list adds (the padding of a list in editor.css): half of it to the right of a level
// already counts as that level when an item is dropped.
const LEVEL_STEP = 20;
const NESTED_LIST_SELECTOR = ':scope > ul, :scope > ol, :scope > div > ul, :scope > div > ol';
// The drop indicator of ProseMirror is hidden while the handle takes the drag: it draws its own, in the side
// fields too and at the level of an item.
const HANDLE_DRAG_ATTRIBUTE = 'data-note-handle-drag';

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

// Made once for an editor: a MediaQueryList answers for every hover after that.
export function createPointerQuery(): ?MediaQueryList
{
	return Type.isFunction(window.matchMedia) ? window.matchMedia(FINE_POINTER_QUERY) : null;
}

export function isBlockHandleEnvironment(
	editor: Editor,
	{ pointer, pointerQuery = null }: { pointer: boolean, pointerQuery?: ?MediaQueryList },
): boolean
{
	if (!editor.isEditable || isMobileApp() || isMobileLayout())
	{
		return false;
	}

	return !pointer || pointerQuery?.matches === true;
}

export function announce(code: string): void
{
	const message = Loc.getMessage(code);
	if (Type.isStringFilled(message))
	{
		LiveAnnouncer.announce(message);
	}
}

// By the node: the node view of a task draws its li without the data-type of its HTML.
function isTaskDom(li: HTMLElement): boolean
{
	return li.pmViewDesc?.node?.type.name === 'taskItem';
}

function phrasesFor(block: BlockRef): Object
{
	return isListItemNode(block.node) ? PHRASES.item : PHRASES.block;
}

// The list item an li of the view stands for; null in a table cell or when the DOM went stale.
function itemFromDom(view: EditorView, dom: HTMLElement): BlockRef | null
{
	const desc = dom.pmViewDesc;
	if (!view.dom.contains(dom) || !Number.isInteger(desc.posBefore))
	{
		return null;
	}

	const item = resolveListItem(view.state.doc, desc.posBefore + 1);

	return item && item.pos === desc.posBefore && (item.node === desc.node || item.node.eq(desc.node)) ? item : null;
}

// The top-level block a direct child of view.dom stands for, or the list item of an li; null when the DOM
// went stale.
function blockFromDom(view: EditorView, dom: ?HTMLElement): BlockRef | null
{
	const desc = dom?.pmViewDesc;
	if (!desc?.node || !dom.isConnected)
	{
		return null;
	}

	if (isListItemNode(desc.node))
	{
		return itemFromDom(view, dom);
	}

	if (dom.parentElement !== view.dom)
	{
		return null;
	}

	// An atom's DOM resolves to the position after it, so the desc's own start is preferred.
	const pos = Number.isInteger(desc.posBefore) ? desc.posBefore : view.posAtDOM(dom, 0);
	const block = resolveTopLevelBlock(view.state.doc, pos);

	// The view may keep an equal node of an older doc on its desc (a collaborative update redraws nothing).
	return block && (block.node === desc.node || block.node.eq(desc.node)) ? block : null;
}

function topLevelDomOf(view: EditorView, element: ?Element): ?HTMLElement
{
	let current = element;
	while (current && current.parentElement !== view.dom)
	{
		current = current.parentElement;
	}

	return current?.pmViewDesc?.node ? current : null;
}

// The focus taken off the handle goes back to the text. A doc that may only be read takes no focus by itself:
// it is lent tabindex -1 until the focus leaves, as ai-selection-trigger does, so that it is not left on the body.
function focusText(dom: HTMLElement): void
{
	if (!dom.isContentEditable && !dom.hasAttribute('tabindex'))
	{
		Dom.attr(dom, 'tabindex', '-1');
		Event.bindOnce(dom, 'blur', () => {
			Dom.attr(dom, 'tabindex', null);
		});
	}

	dom.focus({ preventScroll: true });
}

// The index of the first of `children` that reaches down to `y` (their count when none does), by halves: the
// children stand down the page in their order. Null when a hidden child is met, the order says nothing then.
function firstReaching<T>(children: T[], rectOf: (child: T) => ?DOMRect, y: number): number | null
{
	let first = children.length;
	let low = 0;
	let high = children.length - 1;
	while (low <= high)
	{
		const middle = (low + high) >> 1;
		const rect = rectOf(children[middle]);
		if (!rect)
		{
			return null;
		}

		if (y <= rect.bottom)
		{
			first = middle;
			high = middle - 1;
		}
		else
		{
			low = middle + 1;
		}
	}

	return first;
}

export class BlockHandleView
{
	#view: EditorView;
	#editor: Editor;
	#element: HTMLButtonElement;
	#blockDom: ?HTMLElement = null;
	#locked: boolean = false;
	#hovered: boolean = false;
	#frame: ?number = null;
	#pointer: ?{ x: number, y: number } = null;
	#activeDrag: ?ActiveDrag = null;
	#documentId: mixed;
	#menu: BlockHandleMenu = new BlockHandleMenu();
	#hoverArea: ?HTMLElement = null;
	#pressed: boolean = false;
	// The handle was summoned from the keyboard: the pointer does not take it to another block meanwhile.
	#heldByKeyboard: boolean = false;
	#boundMouseMove: (event: MouseEvent) => void = (event) => this.onMouseMove(event);
	#boundMouseLeave: (event: MouseEvent) => void = (event) => this.onMouseLeave(event);
	#boundViewportChange: () => void = () => this.#closeMenuOnViewportChange();
	#overlay: ?Element = null;
	#boundOverlayLeave: (event: MouseEvent) => void = (event) => this.#onOverlayLeave(event);
	#scrollFrame: ?number = null;
	#boundScroll: () => void = () => this.#placeNextFrame();
	#dropLine: ?HTMLElement = null;
	// How far right of its marker the pointer took the item: a drag straight down keeps the level.
	#grabOffset: number = 0;
	#dragRoot: ?Element = null;
	#dragArea: ?Element = null;
	#boundDragOver: (event: DragEvent) => void = (event) => this.#onDragOver(event);
	#boundDragLeave: (event: DragEvent) => void = (event) => this.#onDragLeave(event);
	#boundDrop: (event: DragEvent) => void = (event) => this.#onDrop(event);
	#pointerQuery: ?MediaQueryList;
	#shownItem: boolean = false;
	#rowsCache: ?{ dom: HTMLElement, groups: Array<Object> } = null;
	#resizeObserver: ?ResizeObserver = null;
	#dragFrame: ?number = null;
	#clips: ?{ boxes: Element[], toolbar: ?Element } = null;
	#dragPoint: ?{ x: number, y: number } = null;
	#boundPointerChange: () => void = () => this.#onPointerChange();

	constructor({ view, editor, documentId = null, pointerQuery = createPointerQuery() }: {
		view: EditorView,
		editor: Editor,
		documentId?: mixed,
		pointerQuery?: ?MediaQueryList,
	})
	{
		this.#view = view;
		this.#editor = editor;
		this.#documentId = documentId;
		this.#pointerQuery = pointerQuery;
		// Safari before 14 has addListener only; there the handle follows the pointer type on the next hover.
		Event.bind(pointerQuery, 'change', this.#boundPointerChange);

		// A narrower column wraps the items anew: which of them are shown is asked again.
		if (Type.isFunction(window.ResizeObserver))
		{
			this.#resizeObserver = new ResizeObserver(() => {
				this.#rowsCache = null;
			});
			this.#resizeObserver.observe(view.dom);
		}

		this.#element = this.#createElement();
		this.#mount();
		this.#bindHoverArea();
	}

	getElement(): HTMLButtonElement
	{
		return this.#element;
	}

	getBlock(): BlockRef | null
	{
		return blockFromDom(this.#view, this.#blockDom);
	}

	isVisible(): boolean
	{
		return !this.#element.hidden;
	}

	isLocked(): boolean
	{
		return this.#locked;
	}

	lock(): void
	{
		this.#locked = true;
	}

	unlock(): void
	{
		this.#locked = false;
	}

	showFor(block: BlockRef): void
	{
		const dom = this.#view.nodeDOM(block.pos);
		if (!isHandleEligible(block.node) || !(dom instanceof HTMLElement) || !blockFromDom(this.#view, dom))
		{
			this.hide();

			return;
		}

		this.#mount();
		this.#blockDom = dom;
		this.#shownItem = isListItemNode(block.node);
		if (!this.#place(block, dom))
		{
			this.hide();

			return;
		}

		this.#element.hidden = false;
		Event.bind(window, 'scroll', this.#boundScroll, { passive: true, capture: true });
	}

	hide(): void
	{
		this.#element.hidden = true;
		this.#heldByKeyboard = false;
		this.#blockDom = null;
		this.#clips = null;
		this.#unfollowOverlay();
		Event.unbind(window, 'scroll', this.#boundScroll, true);
	}

	onMouseMove(event: MouseEvent): void
	{
		// An editor mounted after it was created is followed over view.dom until the column is found.
		this.#bindHoverArea();
		this.#pointer = { x: event.clientX, y: event.clientY };
		if (this.#frame !== null)
		{
			return;
		}

		this.#frame = requestAnimationFrame(() => {
			this.#frame = null;
			this.#hoverAt(this.#pointer);
		});
	}

	onMouseLeave(event: MouseEvent): void
	{
		if (!this.#keepsHover(event.relatedTarget))
		{
			this.#hideUnlessHeld();
		}
	}

	onKeyDown(): void
	{
		this.#hideUnlessHeld();
	}

	update(view: EditorView, prevState: Object): void
	{
		this.#rowsCache = null;
		this.#bindHoverArea();
		if (!isBlockHandleEnvironment(this.#editor, { pointer: false }))
		{
			const hadFocus = this.#hasFocus();
			this.#menu.close();
			this.unlock();
			this.hide();
			if (hadFocus)
			{
				focusText(view.dom);
			}

			return;
		}

		if (!this.isVisible() || prevState?.doc === view.state.doc)
		{
			return;
		}

		// The handle is placed again once a frame, however many transactions (a collaborator's) come in it.
		if (this.getBlock())
		{
			this.#placeNextFrame();

			return;
		}

		// The block of an open menu is gone (a collaborator deleted it): nothing is left to act on.
		this.#menu.close();
		if (this.#hasFocus())
		{
			// A move of its own gives the focused handle its block back within the frame (see moveBlock).
			this.#placeNextFrame();
		}
		else
		{
			this.hide();
		}
	}

	// The block a keyboard command acts on: the one of the focused handle, else the one with the caret.
	getKeyboardBlock(): BlockRef | null
	{
		if (!isBlockHandleEnvironment(this.#editor, { pointer: false }))
		{
			return null;
		}

		const { doc, selection } = this.#view.state;
		const block = this.#hasFocus()
			? this.getBlock()
			: resolveSelectedItem(doc, selection) ?? resolveTopLevelBlock(doc, selection.from)
		;

		return block && isHandleEligible(block.node) ? block : null;
	}

	focusFor(block: BlockRef): boolean
	{
		this.showFor(block);
		if (!this.isVisible())
		{
			return false;
		}

		this.#element.focus({ preventScroll: true });
		this.#heldByKeyboard = true;

		return true;
	}

	focusBlockHandle(): boolean
	{
		const block = this.getKeyboardBlock();

		return block ? this.focusFor(block) : false;
	}

	// One step over the visible top-level blocks, or over the items of the same list. At the edge nothing
	// moves, but the key is still taken: the move is what the key was pressed for, and the reader hears why
	// nothing happened.
	moveBlock(direction: 'up' | 'down'): boolean
	{
		const view = this.#view;
		const block = this.getKeyboardBlock();
		if (!block)
		{
			return false;
		}

		const phrases = phrasesFor(block)[direction];
		const tr = this.#keyboardMoveTransaction(block, direction);
		if (!tr)
		{
			announce(phrases.edge);

			return true;
		}

		const handleFocused = this.#hasFocus();
		dispatchHistoryStep(view, tr);
		announce(phrases.moved);
		if (handleFocused)
		{
			this.#followMovedBlock(block.node);
		}

		return true;
	}

	// The drop of a drag started on the handle; any other drag or drop stays with ProseMirror.
	handleDrop(event: DragEvent, moved: boolean): boolean
	{
		const active = this.#activeDrag;
		if (!active || !this.#isOwnDrag(active) || moved === false)
		{
			return false;
		}

		return this.#drop(active, event);
	}

	#drop(active: ActiveDrag, event: DragEvent): boolean
	{
		const view = this.#view;
		let tr = null;
		try
		{
			tr = this.#dropTransaction(active, event);
		}
		finally
		{
			this.#finishDrag();
		}

		view.focus();
		if (!tr)
		{
			return true;
		}

		dispatchHistoryStep(view, tr);
		announce(phrasesFor(active.source).moved);
		if (isFirefox())
		{
			// Firefox loses the caret after a drop it did not handle itself (Mozilla bug 1327834).
			requestAnimationFrame(() => {
				view.dom.contentEditable = 'false';
				view.dom.contentEditable = 'true';
			});
		}

		return true;
	}

	destroy(): void
	{
		Event.unbind(this.#pointerQuery, 'change', this.#boundPointerChange);
		this.#resizeObserver?.disconnect();
		this.#resizeObserver = null;
		this.#rowsCache = null;
		this.#menu.destroy();
		this.#unbindViewport();
		this.#unbindHoverArea();
		this.#finishDrag();
		if (this.#frame !== null)
		{
			cancelAnimationFrame(this.#frame);
			this.#frame = null;
		}

		if (this.#scrollFrame !== null)
		{
			cancelAnimationFrame(this.#scrollFrame);
			this.#scrollFrame = null;
		}

		this.#element.remove();
		this.#dropLine?.remove();
		this.#blockDom = null;
	}

	#keyboardMoveTransaction(block: BlockRef, direction: 'up' | 'down'): ?Object
	{
		const state = this.#view.state;
		if (isListItemNode(block.node))
		{
			const target = resolveItemKeyboardTarget(state.doc, block, direction);

			return target ? createItemMoveTransaction(state, block, target, { keepSelection: true }) : null;
		}

		const target = resolveKeyboardMoveTarget(state.doc, block, direction);

		return target === null ? null : createMoveTransaction(state, block, target, { keepSelection: true });
	}

	#dropTransaction(active: ActiveDrag, event: DragEvent): ?Object
	{
		const { state } = this.#view;
		const target = this.#dropTarget(active, { x: event.clientX, y: event.clientY });
		if (!target)
		{
			return null;
		}

		if (isListItemNode(active.source.node))
		{
			return createItemMoveTransaction(state, active.source, target);
		}

		return target.item || target.cut
			? createBlockListMoveTransaction(state, active.source, target)
			: createMoveTransaction(state, active.source, target.pos)
		;
	}

	// Where the drag lands with the pointer at `point`: an item finds its place and level, a block the place
	// between blocks or, across the rows of a list, between its items.
	#dropTarget(active: ActiveDrag, point: { x: number, y: number }): ?{ pos: number }
	{
		const source = this.#dragSource(active);
		if (!source)
		{
			return null;
		}

		const { dragging } = active;
		if (isListItemNode(source.node))
		{
			return this.#itemDropTarget(source, point);
		}

		const { doc } = this.#view.state;
		const place = this.#rowPlaceAt(point);
		if (place && place.root)
		{
			return resolveBlockListTarget(doc, source, place);
		}

		const insertPos = this.#insertPosAt(point, dragging.slice);
		const pos = insertPos === null ? null : resolveMoveTarget(doc, source, insertPos);

		return pos === null ? null : { pos };
	}

	// The place for `slice` across from the pointer: before or after the block there, by the half of it the
	// pointer is at. In a side field that is the top-level block across. Above the text it is its start, under
	// it its end.
	#insertPosAt({ x, y }: { x: number, y: number }, slice: Slice): number | null
	{
		const view = this.#view;
		const { doc } = view.state;
		const rect = view.dom.getBoundingClientRect();
		if (y < rect.top)
		{
			return 0;
		}

		if (y > rect.bottom)
		{
			return doc.content.size;
		}

		const content = this.#contentBox();
		const left = Math.min(Math.max(x, content.left + 1), content.right - 1);
		if (left !== x)
		{
			const block = this.#blockAt({ x: left, y });
			const dom = block ? view.nodeDOM(block.pos) : null;
			if (!(dom instanceof Element))
			{
				return null;
			}

			const box = dom.getBoundingClientRect();

			return y < (box.top + box.bottom) / 2 ? block.pos : block.pos + block.node.nodeSize;
		}

		const coords = view.posAtCoords({ left, top: y });
		const block = coords ? this.#blockUnder(coords, { x: left, y }) : this.#blockAt({ x: left, y });

		return block ? this.#halfPlace(block, y, slice) : null;
	}

	// The innermost block under the point: the one ProseMirror finds the point inside, else the textblock of
	// the position, else the top-level block there. In the gap between the children of a container it is the
	// child below, so that the gap is the same place from both sides. A list and a table are not entered.
	#blockUnder(coords: { pos: number, inside: number }, point: { x: number, y: number }): BlockRef | null
	{
		const { doc } = this.#view.state;
		const inside = coords.inside >= 0 ? doc.nodeAt(coords.inside) : null;
		const $pos = doc.resolve(coords.pos);
		let block = null;
		if (inside?.isBlock)
		{
			block = { pos: coords.inside, node: inside };
		}
		else if ($pos.depth > 0 && $pos.parent.isTextblock)
		{
			block = { pos: $pos.before(), node: $pos.parent };
		}
		else
		{
			block = resolveTopLevelBlock(doc, coords.pos);
		}

		for (let child = block; child; child = this.#childAt(child, point))
		{
			block = child;
		}

		// The rows of a list among the blocks of the doc have rules of their own: off them it is the list.
		const top = block ? doc.resolve(block.pos) : null;
		if (top && top.depth > 0 && isListNode(top.node(1)))
		{
			return { pos: top.before(1), node: top.node(1) };
		}

		// Nothing is dropped into a table: over it the place is above or below the whole table.
		for (let depth = 1; top && depth <= top.depth; depth++)
		{
			if (top.node(depth).type.name === 'table')
			{
				return { pos: top.before(depth), node: top.node(depth) };
			}
		}

		return block;
	}

	// The child of a container under the point, else the first one below it, else the last one. The children
	// stand down the page in their order (the cells of a row side by side), so only a few of them are measured.
	#childAt(block: BlockRef, { x, y }: { x: number, y: number }): BlockRef | null
	{
		const { node, pos } = block;
		const closed = isListNode(node) || node.type.name === 'table';
		if (node.isTextblock || node.isAtom || !node.firstChild?.isBlock || closed)
		{
			return null;
		}

		const children = [];
		node.forEach((child, offset) => {
			children.push({ pos: pos + 1 + offset, node: child });
		});
		const rects = new Map();
		const rectOf = (child) => {
			if (!rects.has(child.pos))
			{
				const dom = this.#view.nodeDOM(child.pos);
				const shown = dom instanceof Element && dom.getClientRects().length > 0;
				rects.set(child.pos, shown ? dom.getBoundingClientRect() : null);
			}

			return rects.get(child.pos);
		};
		const contains = (rect) => x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
		const ref = (child) => (child ? { pos: child.pos, node: child.node } : null);

		const first = firstReaching(children, rectOf, y);
		if (first === null)
		{
			// A hidden child breaks the order of the boxes: every child is measured.
			const shown = children.filter((child) => rectOf(child) !== null);

			return ref(shown.find((child) => contains(rectOf(child)))
				?? shown.find((child) => y <= rectOf(child).bottom)
				?? shown[shown.length - 1]);
		}

		// Across the pointer from there: the one under it, side by side as the cells of a row are.
		for (let index = first; index < children.length; index++)
		{
			const rect = rectOf(children[index]);
			if (rect && rect.top > y)
			{
				break;
			}

			if (rect && contains(rect))
			{
				return ref(children[index]);
			}
		}

		return ref(children[first] ?? children[children.length - 1]);
	}

	// Before or after `block` by the half of it the pointer is at, in the innermost container that takes
	// `slice` there: a quote, a callout or a cell as the schema allows. The place in the text says nothing.
	#halfPlace(block: BlockRef, y: number, slice: Slice): number
	{
		const view = this.#view;
		const { doc } = view.state;
		let { pos, node } = block;
		for (;;)
		{
			const dom = view.nodeDOM(pos);
			const rect = dom instanceof Element ? dom.getBoundingClientRect() : null;
			const after = rect !== null && y >= (rect.top + rect.bottom) / 2;
			const $pos = doc.resolve(pos);
			const index = $pos.index() + (after ? 1 : 0);
			if ($pos.depth === 0 || $pos.parent.canReplace(index, index, slice.content))
			{
				return after ? pos + node.nodeSize : pos;
			}

			pos = $pos.before();
			node = $pos.parent;
		}
	}

	#createElement(): HTMLButtonElement
	{
		const element = document.createElement('button');
		element.type = 'button';
		element.className = 'note-block-handle';
		element.dataset.testid = 'note-block-handle';
		element.tabIndex = -1;
		element.draggable = true;
		element.hidden = true;
		element.setAttribute('aria-haspopup', 'menu');
		element.setAttribute('aria-expanded', 'false');
		element.setAttribute('aria-keyshortcuts', isMacOS() ? MAC_MOVE_SHORTCUTS : MOVE_SHORTCUTS);
		// The tooltip is short; the accessible name also tells how to move the block.
		element.setAttribute('aria-label', Loc.getMessage('NOTE_EDITOR_BLOCK_HANDLE_LABEL') ?? '');
		element.title = Loc.getMessage('NOTE_EDITOR_BLOCK_HANDLE_HINT') ?? '';

		const glyph = document.createElement('span');
		glyph.className = 'ui-icon-set --drag-l';
		glyph.setAttribute('aria-hidden', 'true');
		Dom.append(glyph, element);

		// Unlike the heading gutter buttons, a press is not prevented: that would cancel the drag in every
		// browser. The focus the press takes is handed back to the text after a drop or a menu action.
		Event.bind(element, 'mouseenter', () => {
			this.#hovered = true;
		});
		Event.bind(element, 'mouseleave', (event) => {
			this.#hovered = false;
			this.#pressed = false;
			if (!this.#keepsHover(event.relatedTarget))
			{
				this.#hideUnlessHeld();
			}
		});
		// A press on the handle is not the end of a selection: whatever listens to the document for one (the
		// AI card over a selected fragment) must not take it for one. A press that started in the text keeps
		// its mouseup, ProseMirror waits for it.
		Event.bind(element, 'mousedown', () => {
			this.#pressed = true;
			this.#heldByKeyboard = false;
		});
		Event.bind(element, 'mouseup', (event) => {
			if (this.#pressed)
			{
				event.stopPropagation();
			}

			this.#pressed = false;
		});
		Event.bind(element, 'click', () => this.#onClick());
		Event.bind(element, 'keydown', (event) => this.#onHandleKeyDown(event));
		Event.bind(element, 'dragstart', (event) => this.#onDragStart(event));
		Event.bind(element, 'dragend', () => {
			const active = this.#activeDrag;
			const own = active ? this.#isOwnDrag(active) : false;
			this.#finishDrag();
			// ProseMirror clears it on a dragend of its own DOM only; the handle stands outside.
			if (own)
			{
				this.#view.dragging = null;
			}
		});
		Event.bind(element, 'focusout', (event) => {
			if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget))
			{
				return;
			}

			if (!this.#locked && !this.#hovered)
			{
				this.hide();
			}
		});

		return element;
	}

	// Enter and Space are left to the button: its native click opens the menu.
	#onHandleKeyDown(event: KeyboardEvent): void
	{
		// With the menu open the press is the menu's: it closes and gives the focus back to the handle.
		if (event.key === 'Escape' && !this.#menu.isOpen())
		{
			event.preventDefault();
			// The editor state kept its selection: focusing the view puts the caret back where it was.
			this.#view.focus();

			return;
		}

		const isMoveKey = event.shiftKey && !event.metaKey && (isMacOS()
			? event.ctrlKey && !event.altKey
			: event.altKey && !event.ctrlKey);
		const direction = { ArrowUp: 'up', ArrowDown: 'down' }[event.key];
		if (isMoveKey && direction && this.moveBlock(direction))
		{
			event.preventDefault();
		}
	}

	// The moved block got new DOM: the focused handle goes along with it.
	#followMovedBlock(node: Object): void
	{
		let moved = null;
		this.#view.state.doc.descendants((child, pos) => {
			if (child === node)
			{
				moved = { pos, node: child };
			}

			return moved === null;
		});

		if (!moved || !this.focusFor(moved))
		{
			return;
		}

		this.#blockDom?.scrollIntoView({ block: 'nearest' });
	}

	#onClick(): void
	{
		if (this.#menu.isOpen())
		{
			this.#menu.close();

			return;
		}

		const block = this.getBlock();
		if (!block)
		{
			return;
		}

		const phrases = phrasesFor(block);
		const canCopyLink = Number(this.#documentId) > 0 && headingAnchorSlug(this.#view.state.doc, block.pos) !== '';
		const fileView = fileViewMenuTarget(block.node, { limit: getHtmlViewerMaxSize(this.#editor) });
		this.lock();
		this.#menu.open(this.#element, {
			label: phrases.menu,
			canDuplicate: canDuplicate(block.node, { documentId: this.#documentId }),
			onDuplicate: () => this.#runMenuAction((state, source) => createDuplicateTransaction(
				state,
				source,
				{ documentId: this.#documentId },
			), phrases.duplicated),
			onCopyLink: canCopyLink ? () => this.#copyLink() : null,
			fileView: fileView && {
				view: fileView.view,
				onClick: () => this.#runMenuAction(
					(state, source) => createFileViewTransaction(state, source, fileView.view),
					fileViewAnnouncement(fileView.view),
				),
			},
			onDelete: () => this.#runMenuAction(createDeleteTransaction, phrases.deleted),
			onClose: () => {
				this.#unbindViewport();
				this.unlock();
			},
		});
		if (this.#menu.isOpen())
		{
			this.#bindViewport();
		}
	}

	// The menu hangs in the page, not in the scrolled column: a scroll would leave it behind the handle.
	// Same as the table menu of the editor, it closes instead of drifting off.
	#bindViewport(): void
	{
		Event.bind(window, 'scroll', this.#boundViewportChange, { passive: true, capture: true });
		Event.bind(window, 'resize', this.#boundViewportChange, { passive: true });
	}

	#unbindViewport(): void
	{
		Event.unbind(window, 'scroll', this.#boundViewportChange, true);
		Event.unbind(window, 'resize', this.#boundViewportChange);
	}

	#closeMenuOnViewportChange(): void
	{
		this.#menu.close();
		// The focus the press or the menu took goes back to the text, or it is left on a handle scrolled away.
		this.#view.focus();
	}

	// The slug is looked up again, like the block of any other item: the heading may have been retyped meanwhile.
	#copyLink(): void
	{
		const block = this.getBlock();
		const slug = block ? headingAnchorSlug(this.#view.state.doc, block.pos) : '';
		this.#view.focus();
		copyHeadingAnchorLink(Number(this.#documentId), slug);
	}

	// The block is looked up again: the document may have changed while the menu was open.
	#runMenuAction(createTransaction: Function, announcement: ?string): void
	{
		const view = this.#view;
		const block = this.getBlock();
		const tr = block ? createTransaction(view.state, block) : null;
		if (!tr)
		{
			return;
		}

		dispatchHistoryStep(view, tr);
		view.focus();
		if (announcement)
		{
			announce(announcement);
		}
	}

	// Starts the drag the way ProseMirror does for a draggable atom, only for the block of the handle.
	#onDragStart(event: DragEvent): void
	{
		// The block leaves for another place: a menu about it has nothing to stay for.
		this.#menu.close();
		this.#pressed = false;
		const view = this.#view;
		const block = this.getBlock();
		const dataTransfer = event.dataTransfer;
		if (!block || !dataTransfer)
		{
			event.preventDefault();

			return;
		}

		const selection = NodeSelection.create(view.state.doc, block.pos);
		view.dispatch(view.state.tr.setSelection(selection));
		const slice = selection.content();
		const dragging = { slice, move: true, node: selection };
		view.dragging = dragging;

		const { dom, text } = view.serializeForClipboard(slice);
		dataTransfer.clearData();
		dataTransfer.setData('text/html', dom.innerHTML);
		dataTransfer.setData('text/plain', text);
		// Copy stays allowed: a drop with the copy modifier is ProseMirror's, as for any other drag.
		dataTransfer.effectAllowed = canDragCopy(block.node) ? 'copyMove' : 'move';
		const blockDom = view.nodeDOM(block.pos);
		if (blockDom instanceof Element)
		{
			dataTransfer.setDragImage(blockDom, 0, 0);
		}

		const activeDrag = { source: block, dom: blockDom instanceof HTMLElement ? blockDom : null, dragging };
		this.#activeDrag = activeDrag;
		this.#followDrag(event, block, blockDom);

		this.#element.dataset.dragging = 'true';
		// Not within dragstart itself: a style change of the drag source there can cancel the drag.
		requestAnimationFrame(() => {
			if (this.#activeDrag === activeDrag)
			{
				Dom.style(this.#element, 'pointer-events', 'none');
			}
		});
	}

	#finishDrag(): void
	{
		this.#unfollowDrag();
		this.#activeDrag = null;
		delete this.#element.dataset.dragging;
		Dom.style(this.#element, 'pointer-events', null);
		this.hide();
	}

	// The editor may be created before it is mounted: the handle follows view.dom when it can.
	#mount(): void
	{
		const parent = this.#view.dom.parentElement;
		if (parent && this.#element.nextSibling !== this.#view.dom)
		{
			Dom.insertBefore(this.#element, this.#view.dom);
		}
	}

	// The handle stands in the side field of the column, outside view.dom: the pointer is followed over the
	// whole column, so the handle shows up as soon as the pointer is in the field next to a block.
	#bindHoverArea(): void
	{
		const area = this.#view.dom.closest(COLUMN_SELECTOR) ?? this.#view.dom;
		if (area === this.#hoverArea)
		{
			return;
		}

		this.#unbindHoverArea();
		this.#hoverArea = area;
		Event.bind(area, 'mousemove', this.#boundMouseMove);
		Event.bind(area, 'mouseleave', this.#boundMouseLeave);
	}

	#unbindHoverArea(): void
	{
		if (this.#hoverArea)
		{
			Event.unbind(this.#hoverArea, 'mousemove', this.#boundMouseMove);
			Event.unbind(this.#hoverArea, 'mouseleave', this.#boundMouseLeave);
			this.#hoverArea = null;
		}
	}

	// Where the pointer went is still the block's: the handle, the column, or an overlay of the block, which is
	// followed from then on, since the pointer leaves it outside the column.
	#keepsHover(target: ?EventTarget): boolean
	{
		if (!(target instanceof Element))
		{
			return false;
		}

		if (this.#element.contains(target) || this.#hoverArea?.contains(target))
		{
			return true;
		}

		const overlay = target.closest(BLOCK_OVERLAY_SELECTOR);
		if (!overlay)
		{
			return false;
		}

		this.#followOverlay(overlay);

		return true;
	}

	#followOverlay(overlay: Element): void
	{
		if (overlay !== this.#overlay)
		{
			this.#unfollowOverlay();
			this.#overlay = overlay;
			Event.bind(overlay, 'mouseleave', this.#boundOverlayLeave);
		}
	}

	#unfollowOverlay(): void
	{
		if (this.#overlay)
		{
			Event.unbind(this.#overlay, 'mouseleave', this.#boundOverlayLeave);
			this.#overlay = null;
		}
	}

	#onOverlayLeave(event: MouseEvent): void
	{
		this.#unfollowOverlay();
		if (!this.#keepsHover(event.relatedTarget))
		{
			this.#hideUnlessHeld();
		}
	}

	// A scroll can bring the first line of a tall block under the top edge, a change of the doc can move the
	// block: the handle is placed again, once a frame.
	#placeNextFrame(): void
	{
		if (this.#scrollFrame !== null)
		{
			return;
		}

		this.#scrollFrame = requestAnimationFrame(() => {
			this.#scrollFrame = null;
			if (!this.isVisible())
			{
				return;
			}

			const block = this.getBlock();
			if (block)
			{
				this.showFor(block);
			}
			else
			{
				this.#loseBlock();
			}
		});
	}

	// The block of the handle is gone, deleted by a collaborator: a focused handle gives the focus back to the
	// text and tells why, so that the keys do not go to nothing.
	#loseBlock(): void
	{
		const hadFocus = this.#hasFocus();
		const phrase = this.#shownItem ? PHRASES.item.deleted : PHRASES.block.deleted;
		this.hide();
		if (hadFocus)
		{
			focusText(this.#view.dom);
			announce(phrase);
		}
	}

	// A pointer that can no longer hover (a tablet taken off its keyboard) leaves the handle to the keyboard.
	#onPointerChange(): void
	{
		if (!this.#pointerQuery?.matches)
		{
			this.#hideUnlessHeld();
		}
	}

	#hasFocus(): boolean
	{
		return this.#element.contains(document.activeElement);
	}

	#hideUnlessHeld(): void
	{
		if (!this.#locked && !this.#hasFocus())
		{
			this.hide();
		}
	}

	#hoverAt(point: ?{ x: number, y: number }): void
	{
		// A handle taken by the keyboard, or one with its menu open, stays with its block: the next key acts on
		// the block the reader chose, not on the one the pointer happens to cross. The focus a press or the
		// Escape of a menu opened by the pointer leaves on the handle does not hold it.
		if (!point || this.#locked || (this.#heldByKeyboard && this.#hasFocus()))
		{
			return;
		}

		if (!isBlockHandleEnvironment(this.#editor, { pointer: true, pointerQuery: this.#pointerQuery }))
		{
			this.#hideUnlessHeld();

			return;
		}

		const block = this.#targetAt(point);
		if (block && isHandleEligible(block.node))
		{
			this.showFor(block);
		}
		else
		{
			this.#hideUnlessHeld();
		}
	}

	#blockAt({ x, y }: { x: number, y: number }): BlockRef | null
	{
		const view = this.#view;
		const rect = view.dom.getBoundingClientRect();
		if (y < rect.top || y > rect.bottom)
		{
			return null;
		}

		// Straight across the column: the side field and a float beside the text still count.
		const content = this.#contentBox();
		if (x > content.right)
		{
			return null;
		}

		const columnX = Math.min(Math.max(x, content.left + 1), content.right - 1);
		for (const element of document.elementsFromPoint(columnX, y))
		{
			if (element !== view.dom && view.dom.contains(element))
			{
				const block = blockFromDom(view, topLevelDomOf(view, element));
				if (block)
				{
					return block;
				}
			}
		}

		const coords = view.posAtCoords({ left: columnX, top: y });

		return coords ? resolveTopLevelBlock(view.state.doc, coords.inside >= 0 ? coords.inside : coords.pos) : null;
	}

	// The item of the row under the pointer, else the block (a list itself has no handle).
	#targetAt(point: { x: number, y: number }): BlockRef | null
	{
		const block = this.#blockAt(point);
		const { rows, index } = block ? this.#rowsAt(block, point.y) : { rows: [], index: -1 };

		return index === -1 ? block : blockFromDom(this.#view, rows[index].dom);
	}

	// The items of a block in document order, each with the outermost list it stands in. The items of a table
	// cell belong to the table, those of a quote or a callout are reached.
	// Kept until the doc changes, the view resizes or another block is asked for: the pointer crosses the rows
	// of one list many times a second.
	#itemRows(block: BlockRef): Array<{ root: HTMLElement, rows: Array<{ dom: HTMLElement, root: HTMLElement }> }>
	{
		const dom = this.#view.nodeDOM(block.pos);
		if (!(dom instanceof HTMLElement) || block.node.type.name === 'table')
		{
			return [];
		}

		if (this.#rowsCache?.dom !== dom)
		{
			this.#rowsCache = { dom, groups: this.#collectItemRows(dom) };
		}

		return this.#rowsCache.groups;
	}

	// The rows of `dom` in document order, grouped by the outermost list each stands in.
	#collectItemRows(dom: HTMLElement): Array<{ root: HTMLElement, rows: Array<Object> }>
	{
		const groups = [];
		dom.querySelectorAll('li').forEach((li) => {
			const cell = li.closest('td, th');
			const hidden = li.getClientRects().length === 0;
			if (!isListItemNode(li.pmViewDesc?.node) || (cell && dom.contains(cell)) || hidden)
			{
				return;
			}

			let root = null;
			for (let element = li.parentElement; element && dom.contains(element); element = element.parentElement)
			{
				if (element.matches('ul, ol'))
				{
					root = element;
				}
			}

			if (!root)
			{
				return;
			}

			let group = groups.find((candidate) => candidate.root === root);
			if (!group)
			{
				group = { root, rows: [] };
				groups.push(group);
			}

			group.rows.push({ dom: li, root });
		});

		return groups;
	}

	// The rows of the list under `y`: an item owns its row from its top down to the next item. The rows go
	// down the page in document order, so the one under `y` is found by halves.
	#rowsAt(block: BlockRef, y: number): { rows: Array<Object>, index: number }
	{
		const rows = [];
		this.#itemRows(block).forEach((group) => {
			const rect = group.root.getBoundingClientRect();
			if (y >= rect.top && y <= rect.bottom)
			{
				rows.push(...group.rows);
			}
		});

		let index = rows.length > 0 ? 0 : -1;
		let low = 0;
		let high = rows.length - 1;
		while (low <= high)
		{
			const middle = (low + high) >> 1;
			if (rows[middle].dom.getBoundingClientRect().top <= y)
			{
				index = middle;
				low = middle + 1;
			}
			else
			{
				high = middle - 1;
			}
		}

		return { rows, index };
	}

	// A drag by the handle keeps the pointer in a side field as often as over the text: the whole column takes
	// it, before ProseMirror does, so that the drop goes where the line of the handle shows. A drag with the copy
	// modifier is left to ProseMirror, as any drag that is not the handle's.
	#followDrag(event: DragEvent, block: BlockRef, dom: mixed): void
	{
		// The left edge of a block plays the marker of the item it may become across the rows of a list.
		const isItem = isListItemNode(block.node) && dom instanceof HTMLElement;
		const left = isItem ? this.#itemAnchorLeft(dom) : dom?.getBoundingClientRect?.().left;
		this.#grabOffset = Number.isFinite(left) ? event.clientX - left : 0;
		this.#dragRoot = this.#view.dom.offsetParent;
		this.#dragRoot?.setAttribute(HANDLE_DRAG_ATTRIBUTE, 'true');
		this.#dragArea = this.#view.dom.closest(COLUMN_SELECTOR) ?? this.#view.dom.parentElement ?? this.#view.dom;
		Event.bind(this.#dragArea, 'dragover', this.#boundDragOver, { capture: true });
		Event.bind(this.#dragArea, 'dragleave', this.#boundDragLeave, { capture: true });
		Event.bind(this.#dragArea, 'drop', this.#boundDrop, { capture: true });
	}

	#unfollowDrag(): void
	{
		if (this.#dragArea)
		{
			Event.unbind(this.#dragArea, 'dragover', this.#boundDragOver, true);
			Event.unbind(this.#dragArea, 'dragleave', this.#boundDragLeave, true);
			Event.unbind(this.#dragArea, 'drop', this.#boundDrop, true);
			this.#dragArea = null;
		}

		if (this.#dragFrame !== null)
		{
			cancelAnimationFrame(this.#dragFrame);
			this.#dragFrame = null;
		}

		this.#dragRoot?.removeAttribute(HANDLE_DRAG_ATTRIBUTE);
		this.#dragRoot = null;
		this.#dragPoint = null;
		this.#grabOffset = 0;
		this.#showDropLine(null);
	}

	// ProseMirror gives view.dragging anew on every change of the doc (a collaborator's too), keeping its slice:
	// the slice tells the drag of the handle from one ProseMirror started meanwhile.
	#isOwnDrag(active: ActiveDrag): boolean
	{
		return this.#view.dragging?.slice === active.dragging.slice;
	}

	// The block of the drag found again by its DOM: a remote update gives every node of the doc anew, so the one
	// taken at the start is not current any more. Null when the block is gone: the drop then moves nothing.
	#dragSource(active: ActiveDrag): BlockRef | null
	{
		const source = blockFromDom(this.#view, active.dom);
		if (source)
		{
			active.source = source;
		}

		return source;
	}

	// The active drag of the handle, unless the copy modifier hands it to ProseMirror.
	#handleDrag(event: DragEvent): ?ActiveDrag
	{
		const active = this.#activeDrag;
		if (!active || !this.#isOwnDrag(active))
		{
			return null;
		}

		const copies = (isMacOS() ? event.altKey : event.ctrlKey) && canDragCopy(active.source.node);
		if (copies)
		{
			this.#dragRoot?.removeAttribute(HANDLE_DRAG_ATTRIBUTE);
			this.#showDropLine(null);

			return null;
		}

		this.#dragRoot?.setAttribute(HANDLE_DRAG_ATTRIBUTE, 'true');

		return active;
	}

	#onDragOver(event: DragEvent): void
	{
		const active = this.#handleDrag(event);
		if (!active)
		{
			return;
		}

		// Taken at once, or the browser does not let the drop happen; the line follows once a frame: the first
		// dragover of a frame draws it, the last one is drawn on the next frame.
		event.preventDefault();
		event.stopPropagation();
		this.#dragPoint = { x: event.clientX, y: event.clientY };
		if (this.#dragFrame !== null)
		{
			return;
		}

		const drawn = this.#dragPoint;
		this.#showDropLine(this.#dropTarget(active, drawn));
		this.#dragFrame = requestAnimationFrame(() => {
			this.#dragFrame = null;
			const point = this.#dragPoint;
			const handled = this.#dragRoot?.hasAttribute(HANDLE_DRAG_ATTRIBUTE);
			if (this.#activeDrag === active && point && point !== drawn && handled)
			{
				this.#showDropLine(this.#dropTarget(active, point));
			}
		});
	}

	#onDragLeave(event: DragEvent): void
	{
		if (!(event.relatedTarget instanceof Node) || !this.#dragArea?.contains(event.relatedTarget))
		{
			this.#dragPoint = null;
			this.#showDropLine(null);
		}
	}

	#onDrop(event: DragEvent): void
	{
		const active = this.#handleDrag(event);
		if (!active)
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		// ProseMirror, which does not see this drop, would clear it after a drop of its own.
		this.#view.dragging = null;
		this.#drop(active, event);
	}

	// Between the rows of a list the level follows the pointer, as far right of a marker as the item was
	// taken; between other blocks the item gets a list of its own, wherever a list fits.
	// The rows are found straight across the column; the level is taken from the pointer itself.
	#itemDropTarget(source: BlockRef, point: { x: number, y: number }): ItemTarget | null
	{
		const { doc } = this.#view.state;
		const content = this.#contentBox();
		const across = { x: Math.min(Math.max(point.x, content.left + 1), content.right - 1), y: point.y };
		const block = this.#blockAt(across);
		const { rows, index } = block ? this.#rowsAt(block, point.y) : { rows: [], index: -1 };
		if (index !== -1)
		{
			return this.#rowDropTarget(source, rows, index, point);
		}

		const list = doc.resolve(source.pos).parent;
		if (!isListNode(list))
		{
			return null;
		}

		const slice = new Slice(Fragment.from(list.type.create(null, source.node)), 0, 0);
		const insertPos = this.#insertPosAt(point, slice);

		return insertPos === null ? null : resolveItemBlockTarget(doc, source, insertPos);
	}

	#rowDropTarget(source: BlockRef, rows: Array<Object>, index: number, point: { x: number, y: number }): ?ItemTarget
	{
		const place = this.#rowPlace(rows, index, point);

		return place ? resolveItemDropTarget(this.#view.state.doc, source, place) : null;
	}

	// The place between the rows of a list across from the pointer, the rows found straight across the column;
	// `root` tells a list among the blocks of the doc from one in a quote or a callout. Null off the rows.
	#rowPlaceAt(point: { x: number, y: number }): ?Object
	{
		const content = this.#contentBox();
		const across = { x: Math.min(Math.max(point.x, content.left + 1), content.right - 1), y: point.y };
		const block = this.#blockAt(across);
		const { rows, index } = block ? this.#rowsAt(block, point.y) : { rows: [], index: -1 };
		const place = index === -1 ? null : this.#rowPlace(rows, index, point);

		return place ? { ...place, root: place.list === block.pos } : null;
	}

	// Above the middle of its own row the line is under the row before; `after` is the lower half of the last row.
	#rowPlace(
		rows: Array<Object>,
		index: number,
		point: { x: number, y: number },
	): ?{ list: number, above: number | null, level: number, after: boolean }
	{
		const view = this.#view;
		const row = rows[index];
		const own = this.#ownRow(row.dom);
		const above = point.y < (own.top + own.bottom) / 2 ? rows[index - 1] ?? null : row;
		const aboveItem = above ? blockFromDom(view, above.dom) : null;
		const list = row.root.pmViewDesc;
		if ((above && !aboveItem) || !Number.isInteger(list?.posBefore))
		{
			return null;
		}

		return {
			list: list.posBefore,
			above: aboveItem?.pos ?? null,
			level: aboveItem ? this.#dropLevel(aboveItem, point.x) : 1,
			after: above === row && index === rows.length - 1,
		};
	}

	// The part of an item above its nested list: its own row.
	#ownRow(li: HTMLElement): { top: number, bottom: number }
	{
		const rect = li.getBoundingClientRect();
		const nested = li.querySelector(NESTED_LIST_SELECTOR);

		return { top: rect.top, bottom: nested ? nested.getBoundingClientRect().top : rect.bottom };
	}

	#dropLevel(above: BlockRef, x: number): number
	{
		const view = this.#view;
		const levels = itemLevels(view.state.doc, above.pos) ?? [];
		const left = x - this.#grabOffset + LEVEL_STEP / 2;
		let level = 1;
		levels.forEach(({ item }, index) => {
			const dom = view.nodeDOM(item.pos);
			if (dom instanceof HTMLElement && left >= this.#itemAnchorLeft(dom))
			{
				level = index + 1;
			}
		});

		const dom = view.nodeDOM(above.pos);
		if (dom instanceof HTMLElement && left >= this.#itemTextLeft(dom))
		{
			level = levels.length + 1;
		}

		return level;
	}

	// Where a dragged block would land: a line between blocks, for an item at the level it would take.
	#showDropLine(target: ?{ pos: number }): void
	{
		const rect = target ? this.#dropLineRect(target) : null;
		if (!rect)
		{
			if (this.#dropLine)
			{
				this.#dropLine.hidden = true;
			}

			return;
		}

		if (!this.#dropLine)
		{
			this.#dropLine = document.createElement('div');
			this.#dropLine.className = 'note-block-handle-drop-line';
			this.#dropLine.dataset.testid = 'note-block-handle-drop-line';
		}

		const line = this.#dropLine;
		const parent = this.#positionParent(line);
		const parentRect = parent.getBoundingClientRect();
		if (line.nextSibling !== this.#view.dom)
		{
			Dom.insertBefore(line, this.#view.dom);
		}

		line.hidden = false;
		Dom.style(line, {
			left: `${rect.left - (parentRect.left + parent.clientLeft - parent.scrollLeft)}px`,
			top: `${rect.top - (parentRect.top + parent.clientTop - parent.scrollTop)}px`,
			width: `${Math.max(0, rect.right - rect.left)}px`,
		});
	}

	#dropLineRect(target: { pos: number, cut?: boolean }): ?{ left: number, right: number, top: number }
	{
		const view = this.#view;
		const $pos = view.state.doc.resolve(target.pos);
		const before = $pos.nodeBefore ? view.nodeDOM(target.pos - $pos.nodeBefore.nodeSize) : null;
		const after = $pos.nodeAfter ? view.nodeDOM(target.pos) : null;
		// A block of a collapsed section is not drawn: the line stands at what is.
		const shown = (dom) => dom instanceof Element && dom.getClientRects().length > 0;
		const beforeRect = shown(before) ? before.getBoundingClientRect() : null;
		const afterRect = shown(after) ? after.getBoundingClientRect() : null;
		if (!beforeRect && !afterRect)
		{
			return null;
		}

		const top = beforeRect && afterRect
			? (beforeRect.bottom + afterRect.top) / 2
			: beforeRect?.bottom ?? afterRect.top
		;

		const neighbour = afterRect ? after : before;
		// A cut of a list puts the block among the blocks: the line stands at the list, not at its items.
		const list = target.cut ? view.nodeDOM($pos.before()) : null;
		const left = list instanceof Element ? list.getBoundingClientRect().left : this.#dropLineLeft($pos, neighbour);

		return { left, right: this.#contentBox().right, top };
	}

	// At the marker of the items of the list, at the text of the item a new nested list goes to, else at the
	// block next to the line.
	#dropLineLeft($pos: Object, neighbour: Element): number
	{
		const parent = $pos.depth > 0 ? this.#view.nodeDOM($pos.before()) : null;
		if (parent instanceof HTMLElement && isListItemNode($pos.parent))
		{
			return this.#itemTextLeft(parent);
		}

		if (neighbour instanceof HTMLElement && isListNode($pos.parent))
		{
			return this.#itemAnchorLeft(neighbour);
		}

		return neighbour.getBoundingClientRect().left;
	}

	// The left edge of the marker of an item: the checkbox of a task, else the padding of its list where the
	// bullet or the number stands.
	#itemAnchorLeft(li: HTMLElement): number
	{
		if (isTaskDom(li) || !li.parentElement)
		{
			return li.getBoundingClientRect().left;
		}

		return li.parentElement.getBoundingClientRect().left;
	}

	// The left edge of the text of an item, where its nested list starts.
	#itemTextLeft(li: HTMLElement): number
	{
		const content = isTaskDom(li) ? li.querySelector(':scope > div') : null;

		return (content ?? li).getBoundingClientRect().left;
	}

	#contentBox(): { left: number, right: number }
	{
		const dom = this.#view.dom;
		const rect = dom.getBoundingClientRect();
		const style = getComputedStyle(dom);

		return {
			left: rect.left + dom.clientLeft + (parseFloat(style.paddingLeft) || 0),
			right: rect.right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0),
		};
	}

	// Places the handle next to the block; false when it does not fit into the side field.
	#place(block: BlockRef, dom: HTMLElement): boolean
	{
		const node = block.node;
		const element = this.#element;
		const column = this.#view.dom.closest(COLUMN_SELECTOR) ?? element.offsetParent ?? document.body;
		const columnLeft = column.getBoundingClientRect().left + column.clientLeft;
		const anchor = isListItemNode(node) ? this.#itemAnchorLeft(dom) : this.#anchorLeft(node, dom);
		const room = anchor - HANDLE_GAP - columnLeft;

		let width = HANDLE_SIZE;
		const isHeading = node.type.name === 'heading';
		if (isHeading)
		{
			width = Math.min(HANDLE_SIZE, room);
			if (width < HANDLE_MIN_WIDTH)
			{
				return false;
			}
		}
		else if (room < HANDLE_SIZE)
		{
			return false;
		}

		// Every measure before the first write, so that placing the handle costs one layout.
		const top = this.#clampToVisible(this.#handleTop(block, dom), dom);
		const parent = this.#positionParent(element);
		const parentRect = parent.getBoundingClientRect();
		const originX = parentRect.left + parent.clientLeft - parent.scrollLeft;
		const originY = parentRect.top + parent.clientTop - parent.scrollTop;

		Dom.style(element, 'width', isHeading ? `${width}px` : null);
		element.hidden = false;
		Dom.style(element, {
			left: `${anchor - HANDLE_GAP - width - originX}px`,
			top: `${top - originY}px`,
		});

		return true;
	}

	// What an absolute element right before view.dom is placed against. A hidden one has no offsetParent: it
	// shares the ancestors of view.dom, so it has the one of view.dom.
	#positionParent(element: HTMLElement): Element
	{
		const parent = element.hidden || !element.isConnected ? this.#view.dom.offsetParent : element.offsetParent;

		return parent ?? document.body;
	}

	// The left edge the handle stands before: the gutter of a heading, a table aligned to the centre or to
	// the right, otherwise the text. A table scrolled wider than the column still keeps the edge of the text.
	#anchorLeft(node: Object, dom: HTMLElement): number
	{
		const contentLeft = this.#contentBox().left;
		if (node.type.name === 'heading')
		{
			const gutter = dom.querySelector(':scope > .note-heading__gutter');
			if (!gutter)
			{
				return contentLeft;
			}

			// Without the handle of the pointer (a coarse one) the link button keeps its place in the gutter: the
			// handle summoned from the keyboard stands over it, at the chevron, and its menu has the link too.
			const hash = gutter.querySelector(':scope > .note-heading__hash');
			const chevron = hash && hash.getClientRects().length > 0 ? hash.nextElementSibling : null;

			return (chevron ?? gutter).getBoundingClientRect().left;
		}

		const table = node.type.name === 'table' ? dom.querySelector('table[data-table-alignment]') : null;
		if (table && table.dataset.tableAlignment !== 'left')
		{
			return Math.max(contentLeft, table.getBoundingClientRect().left);
		}

		return contentLeft;
	}

	// A block taller than the screen may have its first line scrolled away, above the scroll box or under the
	// stuck toolbar: the handle then stays at the top of what is seen of the block, never below the block.
	#clampToVisible(top: number, dom: HTMLElement): number
	{
		const minTop = this.#visibleTop() + HANDLE_GAP;
		if (top >= minTop)
		{
			return top;
		}

		return Math.max(top, Math.min(minTop, dom.getBoundingClientRect().bottom - HANDLE_SIZE));
	}

	#visibleTop(): number
	{
		const { boxes, toolbar } = this.#clipBoxes();
		let top = 0;
		boxes.forEach((element) => {
			top = Math.max(top, element.getBoundingClientRect().top + element.clientTop);
		});

		return toolbar ? Math.max(top, toolbar.getBoundingClientRect().bottom) : top;
	}

	// The ancestors that clip the editor and the stuck toolbar over it, found once while the handle is shown.
	#clipBoxes(): { boxes: Element[], toolbar: ?Element }
	{
		if (!this.#clips)
		{
			const boxes = [];
			for (let element = this.#view.dom.parentElement; element; element = element.parentElement)
			{
				if (getComputedStyle(element).overflowY !== 'visible')
				{
					boxes.push(element);
				}
			}

			const toolbar = this.#view.dom.closest(EDITOR_ROOT_SELECTOR)?.querySelector(TOOLBAR_SELECTOR) ?? null;
			this.#clips = { boxes, toolbar };
		}

		return this.#clips;
	}

	// The viewport top of the handle. Over text it is centred on the first line of the text, wherever the
	// block puts that line (a paragraph, a list): the box of the block says nothing about it. A framed block
	// (a quote, a callout, a code block, a table) gets it at the top edge of its frame, a file card on its icon,
	// other atoms (media) at the top of their content, a divider on its line.
	#handleTop(block: BlockRef, dom: HTMLElement): number
	{
		const { node } = block;
		const rect = dom.getBoundingClientRect();
		const gutter = node.type.name === 'heading' ? dom.querySelector('.note-heading__gutter') : null;
		if (gutter)
		{
			const gutterRect = gutter.getBoundingClientRect();

			return gutterRect.top + (gutterRect.height - HANDLE_SIZE) / 2;
		}

		if (node.type.name === 'horizontalRule')
		{
			const ruleRect = (dom.querySelector('hr') ?? dom).getBoundingClientRect();

			return ruleRect.top + (ruleRect.height - HANDLE_SIZE) / 2;
		}

		const fileIcon = node.type.name === 'fileAttachment'
			? dom.querySelector('.note-editor-file-attachment-icon')
			: null;
		if (fileIcon)
		{
			const iconRect = fileIcon.getBoundingClientRect();

			return iconRect.top + (iconRect.height - HANDLE_SIZE) / 2;
		}

		if (FRAMED_BLOCKS.has(node.type.name))
		{
			// The wrapper of a table is wider and may hold controls above it: the frame is the table itself.
			const frame = node.type.name === 'table' ? (dom.querySelector('table') ?? dom) : dom;

			return frame.getBoundingClientRect().top + FRAME_TOP_OFFSET;
		}

		const line = node.isAtom ? null : this.#firstLineCoords(block);
		if (line)
		{
			return (line.top + line.bottom - HANDLE_SIZE) / 2;
		}

		return rect.top + dom.clientTop + (parseFloat(getComputedStyle(dom).paddingTop) || 0);
	}

	#firstLineCoords(block: BlockRef): ?{ top: number, bottom: number }
	{
		let start = block.node.isTextblock ? block.pos + 1 : null;
		block.node.descendants((child, offset) => {
			if (start !== null)
			{
				return false;
			}

			if (child.isTextblock)
			{
				start = block.pos + 1 + offset + 1;

				return false;
			}

			return true;
		});

		if (start === null)
		{
			return null;
		}

		try
		{
			return this.#view.coordsAtPos(start, 1);
		}
		catch
		{
			// The DOM of a node view may not hold the position yet.
			return null;
		}
	}
}

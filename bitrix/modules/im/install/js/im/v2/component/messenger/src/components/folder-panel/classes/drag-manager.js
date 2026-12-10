import { Runtime, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { Core } from 'im.v2.application.core';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelFolder } from 'im.v2.model';
import { FolderService } from 'im.v2.provider.service.folder';

import { FolderPanelAutoScroll } from './auto-scroll';
import {
	getDraggedMiddle,
	getDraggedTop,
	getLandingSlot,
	isInsideList,
	type ListRect,
	moveToSlot,
	type Point,
	readSlotGeometry,
	type SlotGeometry,
} from '../functions/drag-geometry';
import { isSameOrder, orderFolderIds } from '../functions/folder-order';

// The model of the gesture. The slots of the panel are its vertical places: measured at the press, they
// stand still until the drop, and the folders travel between them. Every slot the hand reaches reorders
// the registry at once, so a folder the hand is passing over moves because it has taken another place in
// the list. The folder in hand is the one exception: it is drawn away from the top of the slot it holds
// by a shift, so that it follows the hand instead of the place it has just taken. The list itself can
// scroll under the hand while all this happens, and it carries every slot along by one and the same
// distance - so the snapshot of the press keeps standing and the scroll is answered by that number.

const EVENT_NAMESPACE = 'BX.Messenger.v2.Component.FolderDragManager';
const DRAGGABLE_EXTENSION = 'ui.draganddrop.draggable';

// Neither the library nor its sensors carry a delay of their own: without one the gesture would begin
// on the very first press and take the plain opening of a folder with it.
const HOLD_DELAY = 200;

// What `indexOf` answers for a node outside the panel, kept as the idle value of a slot.
const NO_SLOT = -1;

// The idle value of the folder in hand: no folder of the registry carries it.
const NO_FOLDER = 0;

// The contract with `components/item.js`: an item of the panel is found by this selector and carries
// the id of its folder in `data-folder-id`. The markup of the item changes, this block changes with it.
const ITEM_SELECTOR = '.bx-im-messenger-folder-panel__item';

type FolderDragManagerOptions = {
	container: HTMLElement,
	canStart: () => boolean,
};

export type FolderDragStartEvent = BaseEvent<{
	folderId: number,
}>;

export type FolderDragMoveEvent = BaseEvent<{
	shift: number,
	isOrderChanged: boolean,
}>;

function getFolderId(element: HTMLElement): number
{
	return Number(element.dataset.folderId);
}

export class FolderDragManager extends EventEmitter
{
	static events = {
		start: 'start',
		move: 'move',
		end: 'end',
	};

	#container: ?HTMLElement;
	#canStart: () => boolean;
	#libraryHandlers: Map<string, Function>;
	#draggable = null;
	#autoScroll: ?FolderPanelAutoScroll;

	#slots: ?SlotGeometry = null;
	// The box of the list, read at the press along with the places. The list scrolls under the hand and
	// its content travels, the box of the list itself standing still - so one reading holds for the
	// whole gesture. It is read once for a second reason as well: `#followPointer` runs on every frame
	// of the scroll, right after the frame has written `scrollTop`, and a rect read there would have
	// the browser lay the page out again at every one of them.
	#listRect: ?ListRect = null;
	// The slot the folder in hand stands in now: the reorder carries it on from the slot the press
	// found it in, so this is where the shift of the folder is measured from.
	#draggedSlot: number = NO_SLOT;
	// The folder in hand by its id, which is how the list as it stands is asked where that folder is
	// now: a folder deleted next door mid-gesture carries every folder below it up a place, and the
	// slot of the press then names a neighbour of the one the hand holds.
	#draggedFolderId: number = NO_FOLDER;
	#initialIds: number[] = [];
	// The pointer as it was last seen, and the grip inside the item the library measured at the press.
	// Kept because the list scrolling under a hand that stands still gets no move of the pointer to
	// read the two off: the frames of the scroll settle the landing slot from these.
	#lastPointer: Point = { x: 0, y: 0 };
	#grabOffsetY: number = 0;

	constructor({ container, canStart }: FolderDragManagerOptions)
	{
		super();
		this.setEventNamespace(EVENT_NAMESPACE);

		this.#container = container;
		this.#canStart = canStart;
		this.#autoScroll = new FolderPanelAutoScroll({ container, onScroll: () => this.#followPointer() });
		// Bound once and kept: the library is handed the same reference on subscribing and unsubscribing.
		this.#libraryHandlers = new Map([
			['beforeStart', this.#handleBeforeStart.bind(this)],
			['start', this.#handleStart.bind(this)],
			['move', this.#handleMove.bind(this)],
			['end', this.#handleEnd.bind(this)],
		]);
	}

	async init(): Promise<void>
	{
		// The library takes a real node and throws on anything else.
		if (!Type.isDomNode(this.#container))
		{
			return;
		}

		const { Draggable } = await Runtime.loadExtension(DRAGGABLE_EXTENSION);

		// The panel can be gone by the time the extension arrives, and a live instance would leave the
		// sensors of the library listening on the document after the panel has left the screen.
		if (this.#container === null)
		{
			return;
		}

		// HEADLESS is the only mode that touches no markup: the items are drawn by `v-for` over the
		// folder registry, and every other mode hides the source of the gesture. `dragElement` is left
		// out on purpose - the library then falls back to the item, which carries no handle of its own.
		this.#draggable = new Draggable({
			container: this.#container,
			draggable: ITEM_SELECTOR,
			delay: HOLD_DELAY,
			type: Draggable.HEADLESS,
		});

		for (const [eventName, handler] of this.#libraryHandlers)
		{
			this.#draggable.subscribe(eventName, handler);
		}
	}

	destroy(): void
	{
		if (this.#draggable !== null)
		{
			for (const [eventName, handler] of this.#libraryHandlers)
			{
				this.#draggable.unsubscribe(eventName, handler);
			}
			this.#draggable.destroy();
			this.#draggable = null;
		}

		this.#container = null;
		this.#resetDrag();
		// Let go after the gesture has been given up, and not before: the frames of the scroll are
		// stopped through this very instance.
		this.#autoScroll = null;
	}

	#handleBeforeStart(event: BaseEvent): void
	{
		if (!this.#canStart())
		{
			event.preventDefault();
		}
	}

	// One snapshot of the items for both the slot of the source and the geometry, and the geometry is
	// read once: the slots are the places of the panel, and the reorder of the gesture only changes
	// which folder stands in each of them.
	#handleStart(event: BaseEvent): void
	{
		const { source } = event.getData();
		const items = this.#readItems();
		const draggedSlot = items.indexOf(source);
		if (draggedSlot === NO_SLOT)
		{
			return;
		}

		const { top, bottom, left, right } = this.#container.getBoundingClientRect();

		this.#slots = readSlotGeometry(items);
		this.#listRect = { top, bottom, left, right };
		this.#draggedSlot = draggedSlot;
		this.#draggedFolderId = getFolderId(source);
		this.#autoScroll.start();
		// Taken here and not on `beforeStart`: that one can be turned down, and the snapshot of a
		// gesture that never began would stay behind. This is where the gesture is known to have begun.
		this.#initialIds = this.#readFolderIds();

		this.emit(FolderDragManager.events.start, { folderId: this.#draggedFolderId });
	}

	#handleMove(event: BaseEvent): void
	{
		if (!this.#isDragging())
		{
			return;
		}

		const { clientX, clientY, pointerOffsetY: grabOffsetY } = event.getData();

		this.#lastPointer = { x: clientX, y: clientY };
		this.#grabOffsetY = grabOffsetY;

		this.#autoScroll.follow(this.#lastPointer);
		this.#followPointer();
	}

	// The landing slot is settled from the geometry and not from the `over` of the library: `over` is
	// sent only for an item other than the source, and the source is drawn away from its slot rather
	// than taken out of the flow. Called on a move of the pointer and again on every frame of the auto
	// scroll, which carries the slots under a pointer that stands still.
	#followPointer(): void
	{
		const { tops: slotTops, middles: slotMiddles, heights: slotHeights } = this.#slots;
		const draggedTop = getDraggedTop(this.#lastPointer.y, this.#grabOffsetY, this.#autoScroll.scrolled);

		// A slot is given up only while the hand stands over the list - the very box the scroll of the
		// gesture asks about. The library reports the pointer wherever it goes on the document, and off
		// the list there is nothing to reorder by: the run would go on following the up and down of a
		// hand that has left the panel, and in a strip too tall to show at once it would carry the
		// folder through slots the hand never stood over. The folder in hand goes on following the
		// pointer meanwhile, and a hand held at an edge inside the list still scrolls it - which is the
		// road the slots out of sight are reached by.
		if (isInsideList(this.#lastPointer, this.#listRect))
		{
			const draggedMiddle = getDraggedMiddle(draggedTop, slotHeights[this.#draggedSlot]);
			const landingSlot = getLandingSlot(draggedMiddle, slotMiddles, this.#draggedSlot);

			if (landingSlot !== this.#draggedSlot)
			{
				this.#reorderTo(landingSlot);
			}
		}

		// Measured off the slot the folder holds now, the landing one after the reorder above: the hand
		// is where it is, whatever place the folder has taken under it. The scrolled distance is in the
		// top of the item as well, so the item stays under the hand while its slot travels away.
		this.emit(FolderDragManager.events.move, {
			shift: draggedTop - slotTops[this.#draggedSlot],
			isOrderChanged: this.#isOrderChanged(this.#readFolderIds()),
		});
	}

	// The order of the gesture goes to the model and no further: the send waits for the drop, and the
	// panel redraws the run of folders from the registry as it stands.
	#reorderTo(landingSlot: number): void
	{
		const folderIds = this.#readFolderIds();
		// The place of the folder in hand in the list as it stands, and not the slot of the press: the
		// two part company the moment the list loses a folder above the one the hand holds.
		const draggedIndex = folderIds.indexOf(this.#draggedFolderId);
		// A folder deleted next door mid-gesture is none to move, and it leaves the list shorter than
		// the slots the press measured - a slot the list no longer reaches is no place to move one to.
		if (draggedIndex === NO_SLOT || landingSlot >= folderIds.length)
		{
			return;
		}

		void Core.getStore().dispatch('recent/folders/sort', moveToSlot(folderIds, draggedIndex, landingSlot));
		this.#draggedSlot = landingSlot;
	}

	#handleEnd(): void
	{
		if (!this.#isDragging())
		{
			return;
		}

		// Read before the state of the gesture is dropped: the order of the press is part of that
		// state. The way back is put against the folders as they stand, so a folder deleted or created
		// next door mid-gesture is not in it.
		const folderIds = this.#readFolderIds();
		const isOrderChanged = this.#isOrderChanged(folderIds);
		const previousIds = orderFolderIds(folderIds, this.#initialIds);

		// The panel gives up the shift of the folder in hand on this event, and the folder settles into
		// the slot it already holds.
		this.emit(FolderDragManager.events.end);
		this.#resetDrag();

		if (!isOrderChanged)
		{
			return;
		}

		// The library calls this handler and has nowhere to await it, and the refusal is answered
		// inside, so nothing of the send escapes.
		void this.#saveOrder(folderIds, previousIds);
	}

	// The one question the move and the drop both ask. Asked of the folders as they stand and not kept
	// as a flag: a folder carried away and brought back is where it began, and a flag would go on
	// saying it had been moved.
	#isOrderChanged(folderIds: number[]): boolean
	{
		return !isSameOrder(folderIds, orderFolderIds(folderIds, this.#initialIds));
	}

	// The order the gesture built stands in the model already, so the drop only takes it to the server -
	// and gives the model the order of the press back if the server turns it down.
	async #saveOrder(folderIds: number[], previousIds: number[]): Promise<void>
	{
		try
		{
			await (new FolderService()).sort(folderIds);
		}
		catch
		{
			// The way back is put only against the order this very send left behind: the gesture is over
			// the moment the folder is let go, and the next one can have moved the folders since.
			if (isSameOrder(this.#readFolderIds(), folderIds))
			{
				await Core.getStore().dispatch('recent/folders/sort', previousIds);
			}

			// The sort reports nothing of its own: left silent, a refusal would read as a folder that
			// simply travelled back on its own.
			Notifier.onDefaultError();
		}
	}

	#isDragging(): boolean
	{
		return this.#draggedSlot !== NO_SLOT;
	}

	#readItems(): HTMLElement[]
	{
		return [...this.#container.querySelectorAll(ITEM_SELECTOR)];
	}

	// The order of the registry and not of the markup: the panel is drawn from this very list, so a slot
	// number is the place of its folder here. Read off the items it would lag behind - the redraw of the
	// framework waits for the end of the task, and two moves of the pointer can share one.
	#readFolderIds(): number[]
	{
		return Core.getStore().getters['recent/folders/getVisibleList']
			.map((folder: ImModelFolder) => folder.id);
	}

	// The one place the state of a gesture is given up, and the frames of the auto scroll are part of
	// that state: both the drop and the panel going away come through here, and a frame left behind
	// would go on carrying the list after the hand has let the folder go.
	#resetDrag(): void
	{
		this.#autoScroll?.stop();
		this.#slots = null;
		this.#listRect = null;
		this.#draggedSlot = NO_SLOT;
		this.#draggedFolderId = NO_FOLDER;
		this.#initialIds = [];
		this.#lastPointer = { x: 0, y: 0 };
		this.#grabOffsetY = 0;
	}
}

import { Event, Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { Draggable, type DragMoveEvent, type DragOverEvent, type DragStartEvent } from 'ui.draganddrop.draggable';
import { Notifier } from 'ui.notification-manager';

import { Model } from 'booking.const';
import { resourceOrderFeature, type ResourceOrderSnapshot } from 'booking.feature.resource-order';
import { type MoveResourcePayload } from 'booking.model.interface';

import { findResourcePreviewTarget, ResourceDragPreview, type PreviewPointer } from './drag-preview';

const DragDelay = 200;
const AutoScrollEdgeThreshold = 48;
const AutoScrollMaxStep = 12;
const SaveErrorNotificationId = 'booking-resource-order-save-error';
// the resource panel and the grid are two halves of the same component: the copy of the column the
// gesture carries is built from the grid half
const BaseComponentSelector = '.booking-booking__base-component';

export type ResourceOrderDragParams = {
	store: Object,
	container: HTMLElement,
	scrollContainer: HTMLElement,
};

type DragStartEventData = PreviewPointer & {
	draggable: HTMLElement,
	source: HTMLElement,
};

export type AxisBounds = {
	from: number,
	to: number,
};

export type AxisRect = {
	top: number,
	bottom: number,
	left: number,
	right: number,
};

export const getAxisBounds = (rect: AxisRect, isVertical: boolean): AxisBounds => {
	return isVertical
		? { from: rect.top, to: rect.bottom }
		: { from: rect.left, to: rect.right };
};

export const isInsertAfter = (position: number, bounds: AxisBounds): boolean => {
	return position > (bounds.from + bounds.to) / 2;
};

export const calculateAutoScrollStep = (position: number, bounds: AxisBounds): number => {
	const { from, to } = bounds;
	if (to <= from)
	{
		return 0;
	}

	if (position < from)
	{
		return -AutoScrollMaxStep;
	}

	if (position > to)
	{
		return AutoScrollMaxStep;
	}

	const threshold = Math.min(AutoScrollEdgeThreshold, (to - from) / 2);
	const distanceToStart = position - from;
	const distanceToEnd = to - position;

	if (distanceToStart < threshold)
	{
		return -AutoScrollMaxStep * ((threshold - distanceToStart) / threshold);
	}

	if (distanceToEnd < threshold)
	{
		return AutoScrollMaxStep * ((threshold - distanceToEnd) / threshold);
	}

	return 0;
};

/**
 * The personal order as it lies on the grid: pinned columns and the ones pulled from bookings hold
 * no place in it, and the interface model refuses to move a resource relative to them.
 */
export const getOrderedResourcesIds = (store: Object): number[] => {
	const extraResourcesIds = store.getters[`${Model.Interface}/extraResourcesIds`];

	return store.getters[`${Model.Interface}/resourcesIds`]
		.filter((id: number) => !extraResourcesIds.includes(id));
};

const announceMovedResource = (store: Object, resourceId: number): void => {
	const resourcesIds = getOrderedResourcesIds(store);
	const position = resourcesIds.indexOf(resourceId);

	if (position === -1)
	{
		return;
	}

	LiveAnnouncer.announce(Loc.getMessage('BOOKING_BOOKING_RESOURCE_ORDER_MOVED', {
		'#NAME#': store.getters[`${Model.Resources}/getById`](resourceId).name,
		'#POSITION#': String(position + 1),
		'#TOTAL#': String(resourcesIds.length),
	}));
};

/**
 * Sends the order the user has just changed and tells how it went.
 */
export const saveResourceOrder = async (
	store: Object,
	snapshot: ResourceOrderSnapshot,
	resourceId: number,
): Promise<void> => {
	try
	{
		const isSaved = await resourceOrderFeature.save(snapshot, resourceId);

		// a gesture dropped behind a refused write moved nothing the server knows about, and the
		// refusal that dropped it has spoken for the whole series already
		if (isSaved)
		{
			announceMovedResource(store, resourceId);
		}
	}
	catch (error)
	{
		console.error('ResourceOrder: save order error', error);

		const text = Loc.getMessage('BOOKING_BOOKING_RESOURCE_ORDER_SAVE_ERROR');

		Notifier.notify({
			id: SaveErrorNotificationId,
			text,
		});

		// the notification balloon carries no live region of its own
		LiveAnnouncer.announce(text, 'assertive');
	}
};

export class ResourceOrderDrag
{
	#store: Object;
	#scrollContainer: HTMLElement;
	#draggable: Draggable;

	#preview: ?ResourceDragPreview = null;
	#isGestureRunning: boolean = false;
	#draggedResourceId: ?number = null;
	#orderSnapshot: ?ResourceOrderSnapshot = null;
	#lastOverKey: ?string = null;
	#scrollBounds: ?AxisBounds = null;
	#autoScrollStep: number = 0;
	#autoScrollFrameId: ?number = null;

	constructor(params: ResourceOrderDragParams)
	{
		this.#store = params.store;
		this.#scrollContainer = params.scrollContainer;

		this.#draggable = new Draggable({
			container: params.container,
			draggable: '.booking-booking-header-resource',
			elementsPreventingDrag: [
				'.booking-booking-header-resource-actions',
				'.booking-booking-header-resource-intersection-counter',
			],
			delay: DragDelay,
			type: Draggable.MOVE,
		});

		// undocumented field: built-in sorting ranks by the Y axis alone and moves the source node on
		// drop, both against the store-driven order; tests/e2e/resource-order.spec.ts guards its loss
		this.#draggable.stopMove = true;

		this.#draggable.subscribe('beforeStart', this.#handleBeforeStart);
		this.#draggable.subscribe('start', this.#handleStart);
		this.#draggable.subscribe('move', this.#handleMove);
		this.#draggable.subscribe('over', this.#handleOver);
		this.#draggable.subscribe('end', this.#handleEnd);
	}

	destroy(): void
	{
		this.#orderSnapshot = null;
		this.#endGesture();
		this.#draggable.destroy();
		this.#stopDragging();
	}

	/**
	 * The library takes its own marks off the page - the class on `body`, the floating copy of the
	 * header, the class on the source - in `onDragEnd` alone, while its `destroy()` drops the
	 * sensors and nothing else. A manager destroyed in the middle of a gesture ends it the way a
	 * pointer release does: the snapshot is gone by then, so the `end` it emits saves nothing.
	 */
	#endGesture(): void
	{
		if (!this.#isGestureRunning)
		{
			return;
		}

		// the handler takes the pointer position out of the event and puts it into `end`, which
		// nobody here reads
		this.#draggable.onDragEnd({ data: { clientX: 0, clientY: 0 } });
	}

	#handleBeforeStart = (event): void => {
		const resourceId = this.#getResourceId(event.getData().source);

		if (resourceId === null)
		{
			event.preventDefault();

			return;
		}

		this.#draggedResourceId = resourceId;
	};

	#handleStart = (event: DragStartEvent): void => {
		this.#isGestureRunning = true;
		this.#orderSnapshot = resourceOrderFeature.getSnapshot();
		// the box of the scroll container holds still for the whole gesture: scrolling inside it
		// does not move its own coordinates
		this.#scrollBounds = getAxisBounds(this.#scrollContainer.getBoundingClientRect(), this.#isVertical);
		this.#preview = this.#createPreview(event.getData());

		Event.bind(document, 'keydown', this.#handleKeyDown);

		void this.#store.dispatch(`${Model.Interface}/setIsResourceDragging`, true);
	};

	/**
	 * The gesture moves the whole column, so the whole column has to travel with the pointer: the
	 * library gives the floating copy of the header, and the rest of the column - its cells and its
	 * bookings - is put into that copy straight from the grid.
	 */
	#createPreview(data: DragStartEventData): ?ResourceDragPreview
	{
		const root = this.#scrollContainer.closest(BaseComponentSelector);
		const resourceId = this.#draggedResourceId;

		if (root === null || resourceId === null)
		{
			return null;
		}

		const target = findResourcePreviewTarget(root, resourceId, this.#isVertical);

		if (target === null)
		{
			return null;
		}

		return new ResourceDragPreview({
			...target,
			ghost: data.draggable,
			host: root,
			source: data.source,
			pointer: data,
			isVertical: this.#isVertical,
		});
	}

	/**
	 * The library ends the gesture on the pointer alone, so Escape takes back what the gesture has
	 * done rather than the gesture itself: the order returns, nothing is saved, and further moves
	 * stop until the pointer is released.
	 */
	#handleKeyDown = (event: KeyboardEvent): void => {
		if (event.key !== 'Escape' || this.#orderSnapshot === null)
		{
			return;
		}

		resourceOrderFeature.restore(this.#orderSnapshot);

		this.#orderSnapshot = null;
		this.#stopDragging();
	};

	#handleMove = (event: DragMoveEvent): void => {
		const data = event.getData();

		this.#preview?.follow(data);
		this.#updateAutoScroll(this.#isVertical ? data.clientY : data.clientX);
	};

	#handleOver = (event: DragOverEvent): void => {
		const { over, clientX, clientY } = event.getData();
		const targetResourceId = this.#getResourceId(over);

		if (this.#draggedResourceId === null || targetResourceId === null)
		{
			return;
		}

		const isVertical = this.#isVertical;
		const insertAfter = isInsertAfter(
			isVertical ? clientY : clientX,
			getAxisBounds(over.getBoundingClientRect(), isVertical),
		);

		// the library fires `over` on every mouse move the cursor spends above a target, while the
		// order changes only when the target or the side of it does
		const overKey = `${targetResourceId}:${String(insertAfter)}`;
		if (overKey === this.#lastOverKey)
		{
			return;
		}

		this.#lastOverKey = overKey;

		const payload: MoveResourcePayload = {
			resourceId: this.#draggedResourceId,
			targetResourceId,
			insertAfter,
		};

		resourceOrderFeature.moveResource(payload);
	};

	#handleEnd = (): void => {
		this.#isGestureRunning = false;

		const snapshot = this.#orderSnapshot;
		// the resource the server is told about; #stopDragging below forgets it
		const resourceId = this.#draggedResourceId;

		this.#orderSnapshot = null;
		this.#stopDragging();

		if (snapshot === null || resourceId === null || !this.#hasOrderChanged(snapshot))
		{
			return;
		}

		void saveResourceOrder(this.#store, snapshot, resourceId);
	};

	#hasOrderChanged(snapshot: ResourceOrderSnapshot): boolean
	{
		const currentIds = resourceOrderFeature.getSnapshot().favoritesIds;

		return currentIds.length !== snapshot.favoritesIds.length
			|| currentIds.some((id: number, index: number) => id !== snapshot.favoritesIds[index]);
	}

	#stopDragging(): void
	{
		this.#preview?.destroy();
		this.#preview = null;

		this.#stopAutoScroll();

		Event.unbind(document, 'keydown', this.#handleKeyDown);

		this.#lastOverKey = null;
		this.#scrollBounds = null;

		if (this.#draggedResourceId === null)
		{
			return;
		}

		this.#draggedResourceId = null;
		void this.#store.dispatch(`${Model.Interface}/setIsResourceDragging`, false);
	}

	#getResourceId(element: ?HTMLElement): ?number
	{
		const resourceId = Number.parseInt(element?.dataset?.id, 10);

		if (Number.isNaN(resourceId) || this.#extraResourcesIds.includes(resourceId))
		{
			return null;
		}

		return resourceId;
	}

	#updateAutoScroll(position: number): void
	{
		const bounds = this.#scrollBounds;

		if (bounds === null)
		{
			return;
		}

		this.#autoScrollStep = calculateAutoScrollStep(position, bounds);

		if (this.#autoScrollStep === 0)
		{
			this.#stopAutoScroll();

			return;
		}

		this.#requestAutoScrollFrame();
	}

	#requestAutoScrollFrame(): void
	{
		if (this.#autoScrollFrameId !== null)
		{
			return;
		}

		this.#autoScrollFrameId = requestAnimationFrame(this.#autoScroll);
	}

	#autoScroll = (): void => {
		this.#autoScrollFrameId = null;

		const current = this.#scrollPosition;
		const next = Math.min(Math.max(current + this.#autoScrollStep, 0), this.#maxScrollPosition);

		if (next === current)
		{
			this.#autoScrollStep = 0;

			return;
		}

		void this.#store.dispatch(`${Model.Interface}/setScroll`, next);

		this.#requestAutoScrollFrame();
	};

	#stopAutoScroll(): void
	{
		this.#autoScrollStep = 0;

		if (this.#autoScrollFrameId !== null)
		{
			cancelAnimationFrame(this.#autoScrollFrameId);
			this.#autoScrollFrameId = null;
		}
	}

	get #isVertical(): boolean
	{
		return this.#store.getters[`${Model.Interface}/isWeekMode`];
	}

	get #extraResourcesIds(): number[]
	{
		return this.#store.getters[`${Model.Interface}/extraResourcesIds`];
	}

	get #scrollPosition(): number
	{
		return this.#isVertical ? this.#scrollContainer.scrollTop : this.#scrollContainer.scrollLeft;
	}

	get #maxScrollPosition(): number
	{
		const { scrollHeight, clientHeight, scrollWidth, clientWidth } = this.#scrollContainer;
		const maxPosition = this.#isVertical ? scrollHeight - clientHeight : scrollWidth - clientWidth;

		return Math.max(maxPosition, 0);
	}
}

import { Dom, Event, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Draggable, type DragStartEvent } from 'ui.draganddrop.draggable';

import { Model } from 'tasks.v2.const';
import type { CheckListModel } from 'tasks.v2.model.check-list';

import type { CheckListManager } from './check-list-manager';
import { getFixedContainingBlockOffset } from './fixed-containing-block';

const AutoScrollEdgeThreshold = 48;
const AutoScrollMaxStep = 12;

type DragMoveData = {
	clientX?: number,
	clientY?: number,
	[key: string]: mixed,
};

export type Params = {
	store: any,
	checkListManager: CheckListManager,
	canAddItem?: boolean,
	stubItemId?: string,
	currentUserId?: string,
};

export class CheckListDragManager extends EventEmitter
{
	#store;
	#checkListManager;

	#stubItemId: string;

	#draggable: Draggable = null;
	#container: HTMLElement = null;
	#ghost: HTMLElement = null;
	#offsetFrameId: number = null;
	#offsetCompensationY: number = 0;
	#autoScrollFrameId: number = null;
	#autoScrollStep: number = 0;
	#lastDragMoveData: ?DragMoveData = null;
	#lastReplayedOver: ?HTMLElement = null;
	#lastReplayedInsertFromBottom: ?boolean = null;
	#isReplayingAutoScrollMove: boolean = false;

	#handleScroll = (): void => {
		if (this.#offsetFrameId !== null)
		{
			return;
		}

		this.#offsetFrameId = requestAnimationFrame(() => {
			this.#offsetFrameId = null;
			this.updateGhostOffset();
		});
	};

	#handleDragStart = (event: DragStartEvent): void => {
		const { type } = this.#draggable.getOptions();
		this.#ghost = (type === Draggable.HEADLESS ? null : event.getData().draggable);

		Event.bind(document, 'scroll', this.#handleScroll, { capture: true });
	};

	#handleDragMove = (event): void => {
		const data = event.getData();
		this.#lastDragMoveData = data;

		if (this.#isReplayingAutoScrollMove)
		{
			return;
		}

		this.updateAutoScroll(data.clientY, data.clientX);
	};

	#handleDragEnd = (): void => {
		this.stopGhostOffsetTracking();

		this.#offsetCompensationY = 0;
	};

	constructor(params: Params)
	{
		super();

		this.setEventNamespace('Tasks.V2.CheckList.CheckListDragManager');

		this.#store = params.store;
		this.#checkListManager = params.checkListManager;

		this.#stubItemId = params.stubItemId;
	}

	initGhostOffsetTracking(draggable: Draggable, container: HTMLElement): void
	{
		this.#draggable = draggable;
		this.#container = container;

		draggable.subscribe('start', this.#handleDragStart);
		draggable.subscribe('move', this.#handleDragMove);
		draggable.subscribe('end', this.#handleDragEnd);
	}

	stopGhostOffsetTracking(): void
	{
		Event.unbind(document, 'scroll', this.#handleScroll, { capture: true });
		this.stopAutoScroll();

		if (this.#offsetFrameId !== null)
		{
			cancelAnimationFrame(this.#offsetFrameId);
			this.#offsetFrameId = null;
		}

		this.#ghost = null;
	}

	updateAutoScroll(clientY: number, clientX: ?number): void
	{
		if (!this.#container || !Type.isNumber(clientY))
		{
			this.stopAutoScroll();

			return;
		}

		this.#autoScrollStep = this.#calculateAutoScrollStep(clientY, clientX);
		if (this.#autoScrollStep === 0 || this.#isAutoScrollEdgeReached())
		{
			this.stopAutoScroll();

			return;
		}

		if (this.#autoScrollFrameId !== null)
		{
			return;
		}

		this.#autoScrollFrameId = requestAnimationFrame(() => {
			this.#autoScrollFrameId = null;
			this.#autoScroll();
		});
	}

	stopAutoScroll(): void
	{
		this.#autoScrollStep = 0;
		this.#lastDragMoveData = null;
		this.#lastReplayedOver = null;
		this.#lastReplayedInsertFromBottom = null;

		if (this.#autoScrollFrameId !== null)
		{
			cancelAnimationFrame(this.#autoScrollFrameId);
			this.#autoScrollFrameId = null;
		}
	}

	#autoScroll(): void
	{
		if (this.#autoScrollStep === 0 || this.#isAutoScrollEdgeReached())
		{
			this.stopAutoScroll();

			return;
		}

		const scrollTop = this.#container.scrollTop;
		this.#container.scrollTop += this.#autoScrollStep;

		if (this.#container.scrollTop === scrollTop)
		{
			this.stopAutoScroll();

			return;
		}

		this.#replayDragMove();

		if (this.#isAutoScrollEdgeReached())
		{
			this.stopAutoScroll();

			return;
		}

		this.#autoScrollFrameId = requestAnimationFrame(() => {
			this.#autoScrollFrameId = null;
			this.#autoScroll();
		});
	}

	#replayDragMove(): void
	{
		if (this.#isReplayingAutoScrollMove || !this.#lastDragMoveData)
		{
			return;
		}

		const { clientX, clientY } = this.#lastDragMoveData;
		if (!Type.isNumber(clientX) || !Type.isNumber(clientY))
		{
			return;
		}

		const { x, y } = this.#getAutoScrollHitPoint(clientX, clientY);
		const over = document.elementFromPoint(x, y);
		const insertFromBottom = this.#getInsertFromBottom(over, clientY);
		if (over === this.#lastReplayedOver && insertFromBottom === this.#lastReplayedInsertFromBottom)
		{
			return;
		}

		this.#lastReplayedOver = over;
		this.#lastReplayedInsertFromBottom = insertFromBottom;
		this.#isReplayingAutoScrollMove = true;

		try
		{
			this.#draggable.onDragMove({
				data: {
					...this.#lastDragMoveData,
					over,
				},
				preventDefault: () => {},
			});
		}
		finally
		{
			this.#isReplayingAutoScrollMove = false;
		}
	}

	#getInsertFromBottom(over: ?HTMLElement, clientY: number): ?boolean
	{
		if (!Type.isElementNode(over))
		{
			return null;
		}

		const row = this.#draggable.getDraggableElementByChild(over) ?? over;
		if (!Type.isElementNode(row))
		{
			return null;
		}

		const { top, height } = row.getBoundingClientRect();

		return clientY > (top + height / 2);
	}

	#getAutoScrollHitPoint(clientX: number, clientY: number): { x: number, y: number }
	{
		const { left, top, right, bottom } = this.#container.getBoundingClientRect();
		const minX = left + 1;
		const maxX = right - 1;
		const minY = top + 1;
		const maxY = bottom - 1;

		return {
			x: maxX >= minX ? Math.min(Math.max(clientX, minX), maxX) : (left + right) / 2,
			y: maxY >= minY ? Math.min(Math.max(clientY, minY), maxY) : (top + bottom) / 2,
		};
	}

	#calculateAutoScrollStep(clientY: number, clientX: ?number): number
	{
		const { left, top, right, bottom } = this.#container.getBoundingClientRect();
		if (Type.isNumber(clientX))
		{
			const isOutsideHorizontalBand = (
				clientX < left - AutoScrollEdgeThreshold
				|| clientX > right + AutoScrollEdgeThreshold
			);
			if (isOutsideHorizontalBand)
			{
				return 0;
			}
		}

		const edgeThreshold = Math.min(AutoScrollEdgeThreshold, (bottom - top) / 2);
		const distanceToTop = clientY - top;
		const distanceToBottom = bottom - clientY;

		if (clientY < top)
		{
			return -AutoScrollMaxStep;
		}

		if (clientY > bottom)
		{
			return AutoScrollMaxStep;
		}

		if (distanceToTop >= 0 && distanceToTop < edgeThreshold)
		{
			return -this.#calculateAutoScrollSpeed(edgeThreshold - distanceToTop, edgeThreshold);
		}

		if (distanceToBottom >= 0 && distanceToBottom < edgeThreshold)
		{
			return this.#calculateAutoScrollSpeed(edgeThreshold - distanceToBottom, edgeThreshold);
		}

		return 0;
	}

	#calculateAutoScrollSpeed(distanceInsideEdge: number, edgeThreshold: number): number
	{
		return AutoScrollMaxStep * distanceInsideEdge / edgeThreshold;
	}

	#isAutoScrollEdgeReached(): boolean
	{
		if (this.#autoScrollStep < 0)
		{
			return this.#container.scrollTop <= 0;
		}

		if (this.#autoScrollStep > 0)
		{
			return this.#container.scrollTop + this.#container.clientHeight >= this.#container.scrollHeight;
		}

		return true;
	}

	setGhostOffsetCompensationY(compensationY: number): void
	{
		this.#offsetCompensationY = compensationY;
	}

	updateGhostOffset(): void
	{
		const { x, y } = getFixedContainingBlockOffset(this.#container);
		const offsetY = y + this.#offsetCompensationY;

		const { offset } = this.#draggable.getOptions();

		this.#shiftGhost(x - offset.x, offsetY - offset.y);

		offset.x = x;
		offset.y = offsetY;
	}

	#shiftGhost(x: number, y: number): void
	{
		if (!this.#ghost || (x === 0 && y === 0))
		{
			return;
		}

		const { top, left } = this.#ghost.style;
		const shiftedTop = Number.parseFloat(top) + y;
		const shiftedLeft = Number.parseFloat(left) + x;
		if (Number.isNaN(shiftedTop) || Number.isNaN(shiftedLeft))
		{
			return;
		}

		Dom.style(this.#ghost, {
			top: `${shiftedTop}px`,
			left: `${shiftedLeft}px`,
		});
	}

	moveDropPreview(
		draggedItem: CheckListModel,
		overedItem: CheckListModel,
		directionFromBottom: boolean,
		isSameLevelMove: boolean,
	): void
	{
		let tmpDraggedIndex = (
			directionFromBottom
				? this.#calculateAfterSortIndex(overedItem) - 0.5
				: this.#calculateBeforeSortIndex(overedItem) + 0.5
		);

		if (!isSameLevelMove)
		{
			const isDraggedItemHigher = this.#checkListManager.isFirstItemHigherLevelThan(draggedItem, overedItem);
			const isOverStubItem = overedItem.id === this.#stubItemId;
			if (!isDraggedItemHigher && !isOverStubItem)
			{
				tmpDraggedIndex = this.#calculateBeforeSortIndex(overedItem) + 0.5;

				void this.#store.dispatch(`${Model.CheckList}/update`, {
					id: overedItem.id,
					fields: { sortIndex: tmpDraggedIndex + 1 },
				});
			}
		}

		void this.#store.dispatch(`${Model.CheckList}/update`, {
			id: draggedItem.id,
			fields: {
				sortIndex: tmpDraggedIndex,
				parentId: overedItem.parentId,
			},
		});
	}

	resortLevelDependingOnPosition(
		draggedItem: CheckListModel,
		overedItem: CheckListModel,
		directionFromBottom: boolean,
		isSameLevelMove: boolean,
	): void
	{
		let newDraggedSortIndex = (
			directionFromBottom
				? this.#calculateAfterSortIndex(overedItem)
				: this.#calculateBeforeSortIndex(overedItem)
		);

		let levelResort = false;
		if (!isSameLevelMove)
		{
			const isDraggedItemHigher = this.#checkListManager.isFirstItemHigherLevelThan(draggedItem, overedItem);
			if (!isDraggedItemHigher)
			{
				newDraggedSortIndex = this.#calculateBeforeSortIndex(overedItem);

				levelResort = true;
			}
		}

		if (levelResort)
		{
			this.resortLevel(overedItem.parentId);

			return;
		}

		const updates: CheckListModel[] = [
			{
				...draggedItem,
				sortIndex: newDraggedSortIndex,
				parentId: overedItem.parentId,
			},
		];

		if (directionFromBottom)
		{
			this.#checkListManager.resortItemsAfterIndex(
				overedItem.parentId,
				newDraggedSortIndex,
				(resortUpdates: CheckListModel[]) => {
					this.#store.dispatch(`${Model.CheckList}/upsertMany`, [...updates, ...resortUpdates]);
				},
			);
		}
		else
		{
			this.#checkListManager.resortItemsBeforeIndex(
				overedItem.parentId,
				newDraggedSortIndex,
				(resortUpdates: CheckListModel[]) => {
					this.#store.dispatch(`${Model.CheckList}/upsertMany`, [...updates, ...resortUpdates]);
				},
			);
		}
	}

	resortLevel(parentId: number): void
	{
		this.#checkListManager.resortItemsOnLevel(
			parentId,
			(updates: CheckListModel[]) => {
				this.#store.dispatch(`${Model.CheckList}/upsertMany`, updates);
			},
		);
	}

	#calculateAfterSortIndex(item: CheckListModel): number
	{
		return item.sortIndex + 1;
	}

	#calculateBeforeSortIndex(item: CheckListModel): number
	{
		return item.sortIndex - 1;
	}
}

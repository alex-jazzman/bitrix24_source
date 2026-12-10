import { Event } from 'main.core';
import Sensor from '../sensor';
import { DragStartSensorEvent } from '../events/drag-start-sensor-event';
import { DragMoveSensorEvent } from '../events/drag-move-sensor-event';
import { DragEndSensorEvent } from '../events/drag-end-sensor-event';
import { DragDropSensorEvent } from '../events/drag-drop-sensor-event';
import { type SensorOptions } from '../../types';

type TouchPoint = {
	clientX: number,
	clientY: number,
	originalEvent: TouchEvent,
};

export default class TouchSensor extends Sensor
{
	declare originalDragStartEvent: TouchEvent | null;
	tapTimeoutId: ReturnType<typeof setTimeout> | null;
	touchMoved: boolean;
	touchIdentifier: number | null = null;
	lastTouchPoint: TouchPoint | null = null;

	constructor(container: HTMLElement | Array<HTMLElement>, options: SensorOptions)
	{
		super(container, options);

		this.tapTimeoutId = null;
		this.touchMoved = false;

		this.onTouchStart = this.onTouchStart.bind(this);
		this.onTouchEnd = this.onTouchEnd.bind(this);
		this.onTouchMove = this.onTouchMove.bind(this);
		this.onDragStart = this.onDragStart.bind(this);
	}

	enable(): void
	{
		Event.bind(this.getDocument(), 'touchstart', this.onTouchStart);
	}

	disable(): void
	{
		const wasDragging = this.isDragging();
		Event.unbind(this.getDocument(), 'touchstart', this.onTouchStart);
		this.resetGesture();

		if (wasDragging)
		{
			this.emit('drag:cancel');
		}
	}

	isTouchMoved(): boolean
	{
		return this.touchMoved;
	}

	startPreventContextMenu(): void
	{
		Event.bind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, { capture: true });
	}

	stopPreventContextMenu(): void
	{
		Event.unbind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, { capture: true });
	}

	startHandleTouchEvents(): void
	{
		// Not passive: the page must not scroll while an element is dragged
		Event.bind(this.getDocument(), 'touchmove', this.onTouchMove, { passive: false });
		Event.bind(this.getDocument(), 'touchend', this.onTouchEnd);
		Event.bind(this.getDocument(), 'touchcancel', this.onTouchEnd);
	}

	stopHandleTouchEvents(): void
	{
		Event.unbind(this.getDocument(), 'touchmove', this.onTouchMove);
		Event.unbind(this.getDocument(), 'touchend', this.onTouchEnd);
		Event.unbind(this.getDocument(), 'touchcancel', this.onTouchEnd);
	}

	/**
	 * Returns the touch of the finger that started the gesture, other fingers are ignored.
	 */
	getTrackedTouch(touches: TouchList | null | undefined): Touch | null
	{
		if (!touches || touches.length === 0)
		{
			return null;
		}

		if (this.touchIdentifier === null)
		{
			return touches[0];
		}

		return [...touches].find((touch: Touch) => touch.identifier === this.touchIdentifier) ?? null;
	}

	onTouchStart(event: TouchEvent): void
	{
		if (this.originalDragStartEvent !== null)
		{
			return;
		}

		const target = event.target as HTMLElement;
		const container = this.getContainerByChild(target);
		if (container)
		{
			const dragElement = this.getDragElementByChild(target);
			if (dragElement)
			{
				this.originalDragStartEvent = event;
				this.touchIdentifier = event.changedTouches?.[0]?.identifier ?? null;

				this.startHandleTouchEvents();
				this.startPreventContextMenu();

				this.tapTimeoutId = setTimeout(() => {
					this.tapTimeoutId = null;
					if (!this.isTouchMoved())
					{
						this.onDragStart();
					}
				}, this.options.delay);
			}
		}
	}

	onDragStart(): void
	{
		const originalDragStartEvent = this.originalDragStartEvent as TouchEvent;
		const touch = (
			this.getTrackedTouch(originalDragStartEvent.changedTouches)
			?? this.getTrackedTouch(originalDragStartEvent.touches)
		) as Touch;
		const originalSource = originalDragStartEvent.target as HTMLElement;
		const sourceContainer = this.getContainerByChild(originalSource) as HTMLElement;

		this.dragStartEvent = new DragStartSensorEvent({
			clientX: touch.clientX,
			clientY: touch.clientY,
			originalSource,
			originalEvent: originalDragStartEvent,
			sourceContainer,
		});

		this.emit('drag:start', this.dragStartEvent);

		if (this.isDragging())
		{
			this.lastTouchPoint = {
				clientX: touch.clientX,
				clientY: touch.clientY,
				originalEvent: originalDragStartEvent,
			};
			this.startHandleScroll();
		}
	}

	onTouchMove(originalEvent: TouchEvent): void
	{
		const touch = this.getTrackedTouch(originalEvent.changedTouches);
		if (touch === null)
		{
			return;
		}

		if (this.tapTimeoutId !== null && !this.options.delay)
		{
			// Without a delay a move is a drag: the browser may handle the move before the start timer
			clearTimeout(this.tapTimeoutId);
			this.tapTimeoutId = null;
			this.onDragStart();
		}

		this.touchMoved = true;

		if (this.isDragging())
		{
			this.preventDefaultEventAction(originalEvent);
			this.emitMove({ clientX: touch.clientX, clientY: touch.clientY, originalEvent });
		}
	}

	emitMove(point: TouchPoint): void
	{
		this.lastTouchPoint = point;

		const { clientX, clientY, originalEvent } = point;
		const over = this.getElementFromPoint(clientX, clientY);
		const overContainer = this.getContainerByChild(over);
		const { originalSource, sourceContainer } = (this.dragStartEvent as DragStartSensorEvent).data;

		const dragMoveEvent = new DragMoveSensorEvent({
			clientX,
			clientY,
			originalSource,
			sourceContainer,
			over,
			overContainer,
			originalEvent,
		});

		this.emit('drag:move', dragMoveEvent);
	}

	refreshAfterScroll(): void
	{
		if (this.lastTouchPoint)
		{
			this.emitMove(this.lastTouchPoint);
		}
	}

	onTouchEnd(originalEvent: TouchEvent): void
	{
		const touch = this.getTrackedTouch(originalEvent.changedTouches);
		if (touch === null)
		{
			return;
		}

		if (this.isDragging())
		{
			const { clientX, clientY } = touch;
			if (this.scrollRefreshScheduled)
			{
				// Apply the pending scroll before the drop
				this.cancelScrollRefresh();
				this.emitMove({ clientX, clientY, originalEvent });
			}

			const over = this.getElementFromPoint(clientX, clientY);
			const overContainer = this.getContainerByChild(over);
			const { originalSource, sourceContainer } = (this.dragStartEvent as DragStartSensorEvent).data;

			const dragEndEvent = new DragEndSensorEvent({
				clientX,
				clientY,
				originalSource,
				sourceContainer,
				over,
				overContainer,
				originalEvent,
			});

			this.emit('drag:end', dragEndEvent);

			if (!dragEndEvent.isDefaultPrevented())
			{
				const dropzone = this.getDropzoneByChild(over);

				if (dropzone)
				{
					const dragDropEvent = new DragDropSensorEvent({
						clientX,
						clientY,
						originalSource,
						sourceContainer,
						over,
						overContainer,
						originalEvent,
						dropzone,
					});

					this.emit('drag:drop', dragDropEvent);
				}
			}
		}

		this.resetGesture();
	}

	resetGesture(): void
	{
		if (this.tapTimeoutId !== null)
		{
			clearTimeout(this.tapTimeoutId);
			this.tapTimeoutId = null;
		}

		this.stopPreventContextMenu();
		this.stopHandleTouchEvents();
		this.stopHandleScroll();

		this.originalDragStartEvent = null;
		this.lastTouchPoint = null;
		this.dragStartEvent = null;
		this.touchMoved = false;
		this.touchIdentifier = null;
	}
}

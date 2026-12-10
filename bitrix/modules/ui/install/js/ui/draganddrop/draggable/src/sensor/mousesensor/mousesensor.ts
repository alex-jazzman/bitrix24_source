import { Event } from 'main.core';
import Sensor from '../sensor';
import { DragStartSensorEvent } from '../events/drag-start-sensor-event';
import { DragMoveSensorEvent } from '../events/drag-move-sensor-event';
import { DragEndSensorEvent } from '../events/drag-end-sensor-event';
import { DragDropSensorEvent } from '../events/drag-drop-sensor-event';
import { type SensorOptions } from '../../types';

export default class MouseSensor extends Sensor
{
	declare originalDragStartEvent: MouseEvent | null;
	mousedownTimeoutId: ReturnType<typeof setTimeout> | null;
	lastMouseMoveEvent: MouseEvent | null;

	constructor(container: HTMLElement | Array<HTMLElement>, options: SensorOptions)
	{
		super(container, options);

		this.mousedownTimeoutId = null;
		this.lastMouseMoveEvent = null;

		this.onMouseDown = this.onMouseDown.bind(this);
		this.onMouseMove = this.onMouseMove.bind(this);
		this.onMouseUp = this.onMouseUp.bind(this);
		this.onDragStart = this.onDragStart.bind(this);
	}

	enable(): void
	{
		Event.bind(this.getDocument(), 'mousedown', this.onMouseDown, { capture: true });
	}

	disable(): void
	{
		const wasDragging = this.isDragging();
		Event.unbind(this.getDocument(), 'mousedown', this.onMouseDown, { capture: true });

		if (this.mousedownTimeoutId !== null)
		{
			clearTimeout(this.mousedownTimeoutId);
			this.mousedownTimeoutId = null;
		}

		this.stopHandleMouseUp();
		this.stopPreventNativeDragAndDrop();
		this.stopPreventContextMenu();
		this.stopHandleMouseMove();

		this.originalDragStartEvent = null;
		this.dragStartEvent = null;

		if (wasDragging)
		{
			this.emit('drag:cancel');
		}
	}

	startHandleMouseUp(): void
	{
		Event.bind(this.getDocument(), 'mouseup', this.onMouseUp);
	}

	stopHandleMouseUp(): void
	{
		Event.unbind(this.getDocument(), 'mouseup', this.onMouseUp);
	}

	startHandleMouseMove(): void
	{
		Event.bind(this.getDocument(), 'mousemove', this.onMouseMove);
		this.startHandleScroll();
	}

	stopHandleMouseMove(): void
	{
		Event.unbind(this.getDocument(), 'mousemove', this.onMouseMove);
		this.stopHandleScroll();
		this.lastMouseMoveEvent = null;
	}

	refreshAfterScroll(): void
	{
		if (this.lastMouseMoveEvent)
		{
			this.onMouseMove(this.lastMouseMoveEvent);
		}
	}

	flushScrollRefresh(originalEvent: MouseEvent): void
	{
		if (!this.scrollRefreshScheduled)
		{
			return;
		}

		this.cancelScrollRefresh();
		this.onMouseMove(originalEvent);
	}

	startPreventContextMenu(): void
	{
		Event.bind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, { capture: true });
	}

	stopPreventContextMenu(): void
	{
		Event.unbind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, { capture: true });
	}

	startPreventNativeDragAndDrop(): void
	{
		Event.bind(this.getDocument(), 'dragstart', this.preventDefaultEventAction);
	}

	stopPreventNativeDragAndDrop(): void
	{
		Event.unbind(this.getDocument(), 'dragstart', this.preventDefaultEventAction);
	}

	onMouseDown(event: MouseEvent): void
	{
		if (event.button !== 0)
		{
			return;
		}

		if (this.isDragging())
		{
			// The release of the main button was lost (for example, outside the window): finish that drag first
			this.onMouseUp(event);
		}

		if (!event.ctrlKey && !event.metaKey)
		{
			this.originalDragStartEvent = event;
			const target = event.target as HTMLElement;
			const container = this.getContainerByChild(target);

			if (container)
			{
				const dragElement = this.getDragElementByChild(target);
				if (dragElement)
				{
					this.startHandleMouseUp();
					this.startPreventNativeDragAndDrop();

					this.mousedownTimeoutId = setTimeout(() => {
						this.mousedownTimeoutId = null;
						this.onDragStart();
					}, this.options.delay);
				}
			}
		}
	}

	onDragStart(): void
	{
		const originalDragStartEvent = this.originalDragStartEvent as MouseEvent;
		const originalSource = originalDragStartEvent.target as HTMLElement;
		const sourceContainer = this.getContainerByChild(originalSource) as HTMLElement;

		this.dragStartEvent = new DragStartSensorEvent({
			clientX: originalDragStartEvent.clientX,
			clientY: originalDragStartEvent.clientY,
			originalSource,
			originalEvent: originalDragStartEvent,
			sourceContainer,
		});

		this.emit('drag:start', this.dragStartEvent);

		if (this.isDragging())
		{
			this.lastMouseMoveEvent = originalDragStartEvent;
			this.startPreventContextMenu();
			this.startHandleMouseMove();
		}
	}

	onMouseMove(originalEvent: MouseEvent): void
	{
		if (this.isDragging())
		{
			this.lastMouseMoveEvent = originalEvent;
			const { clientX, clientY } = originalEvent;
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
	}

	onMouseUp(originalEvent: MouseEvent): void
	{
		if (this.mousedownTimeoutId !== null)
		{
			clearTimeout(this.mousedownTimeoutId);
			this.mousedownTimeoutId = null;
		}

		this.flushScrollRefresh(originalEvent);

		this.stopHandleMouseUp();
		this.stopPreventNativeDragAndDrop();

		if (this.isDragging())
		{
			const { clientX, clientY } = originalEvent;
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

			this.stopPreventContextMenu();
			this.stopHandleMouseMove();
		}

		this.originalDragStartEvent = null;
		this.dragStartEvent = null;
	}
}

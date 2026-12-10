import { Event } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { DragStartSensorEvent } from './events/drag-start-sensor-event';
import { normalizeElements } from '../internal/normalize-elements';
import { type SensorOptions } from '../types';

export default class Sensor extends EventEmitter
{
	containers: Array<HTMLElement>;
	dropzones: Array<HTMLElement>;
	options: SensorOptions;
	originalDragStartEvent: MouseEvent | TouchEvent | null = null;
	dragStartEvent: DragStartSensorEvent | null = null;
	scrollAnimationFrameId: number | null = null;
	scrollRefreshScheduled: boolean = false;

	constructor(
		container: HTMLElement | Array<HTMLElement>,
		options: SensorOptions,
	)
	{
		super();
		this.setEventNamespace('BX.UI.DragAndDrop.Draggable.Sensor');

		this.containers = normalizeElements(container);
		this.dropzones = normalizeElements(options.dropzone);
		this.options = { delay: 0, ...options };

		this.onScroll = this.onScroll.bind(this);
	}

	setOptions(options: SensorOptions): void
	{
		const isContextChanged = options.context !== this.options.context;
		if (isContextChanged)
		{
			this.disable();
		}

		this.options = { delay: 0, ...options };

		if (isContextChanged)
		{
			this.enable();
		}
	}

	getDocument(): Document
	{
		return this.options.context.document;
	}

	addContainer(...containers: Array<HTMLElement>): void
	{
		this.containers = [...this.containers, ...containers];
	}

	removeContainer(...containers: Array<HTMLElement>): void
	{
		this.containers = this.containers.filter((container: HTMLElement): boolean => {
			return !containers.includes(container);
		});
	}

	getContainerByChild(childElement: Node | null): HTMLElement | undefined
	{
		return this.containers.find((container: HTMLElement): boolean => {
			return container.contains(childElement);
		});
	}

	addDropzone(...dropzones: Array<HTMLElement>): void
	{
		this.dropzones = [...this.dropzones, ...dropzones];
	}

	removeDropzone(...dropzones: Array<HTMLElement>): void
	{
		this.dropzones = this.dropzones.filter((dropzone: HTMLElement): boolean => {
			return !dropzones.includes(dropzone);
		});
	}

	getDropzoneByChild(childElement: Node | null): HTMLElement | undefined
	{
		return this.dropzones.find((dropzone: HTMLElement): boolean => {
			return dropzone.contains(childElement);
		});
	}

	getElementFromPoint(x: number, y: number): HTMLElement | null
	{
		return this.getDocument().elementFromPoint(x, y) as HTMLElement | null;
	}

	preventDefaultEventAction(event: globalThis.Event): void
	{
		if (event.cancelable)
		{
			event.preventDefault();
		}
	}

	isDragging(): boolean
	{
		return Boolean(this.dragStartEvent && !this.dragStartEvent.isDefaultPrevented());
	}

	enable(): this | void
	{
		return this;
	}

	/**
	 * Stops listening. A sensor that drops an active gesture here emits drag:cancel,
	 * otherwise the draggable stays in the drag.
	 */
	disable(): this | void
	{
		return this;
	}

	/**
	 * A scroll moves the content under a still pointer, so the sensor repeats the last move after it.
	 * Listens in the capture phase to catch the scroll of any scrollable element, not only of the window.
	 */
	startHandleScroll(): void
	{
		Event.bind(this.getDocument(), 'scroll', this.onScroll, { capture: true });
		Event.bind(this.options.context, 'scroll', this.onScroll, { capture: true });
	}

	stopHandleScroll(): void
	{
		Event.unbind(this.getDocument(), 'scroll', this.onScroll, { capture: true });
		Event.unbind(this.options.context, 'scroll', this.onScroll, { capture: true });
		this.cancelScrollRefresh();
	}

	cancelScrollRefresh(): void
	{
		if (this.scrollAnimationFrameId !== null)
		{
			this.options.context.cancelAnimationFrame(this.scrollAnimationFrameId);
		}

		this.scrollAnimationFrameId = null;
		this.scrollRefreshScheduled = false;
	}

	onScroll(): void
	{
		if (!this.isDragging() || this.scrollRefreshScheduled)
		{
			return;
		}

		this.scrollRefreshScheduled = true;
		this.scrollAnimationFrameId = this.options.context.requestAnimationFrame(() => {
			this.scrollAnimationFrameId = null;
			this.scrollRefreshScheduled = false;

			if (this.isDragging())
			{
				this.refreshAfterScroll();
			}
		});
	}

	/**
	 * Repeats the last move of the pointer, a sensor overrides it.
	 */
	refreshAfterScroll(): void
	{}

	getDragElementByChild(child: HTMLElement | null): HTMLElement | null
	{
		if (child)
		{
			const { dragElement, elementsPreventingDrag } = this.options;

			if ((elementsPreventingDrag ?? []).some((selector: string) => child.closest(selector)))
			{
				return null;
			}

			return child.closest(dragElement as string) || null;
		}

		return null;
	}
}

import { Type, Dom, Cache, Tag, Text } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import Sensor from './sensor/sensor';
import MouseSensor from './sensor/mousesensor/mousesensor';
import TouchSensor from './sensor/touchsensor/touchsensor';

import { DragBeforeStartEvent } from './events/drag-before-start-event';
import { DragStartEvent } from './events/drag-start-event';
import { DragMoveEvent } from './events/drag-move-event';
import { DragOverEvent } from './events/drag-over-event';
import { DragOverContainerEvent } from './events/drag-over-container-event';
import { DragEnterEvent } from './events/drag-enter-event';
import { DragEnterContainerEvent } from './events/drag-enter-container-event';
import { DragOutEvent } from './events/drag-out-event';
import { DragOutContainerEvent } from './events/drag-out-container-event';
import { DragEndEvent } from './events/drag-end-event';
import { DragOverDropzoneEvent } from './events/drag-over-dropzone-event';
import { DragEnterDropzoneEvent } from './events/drag-enter-dropzone-event';
import { DragOutDropzoneEvent } from './events/drag-out-dropzone-event';
import { DragDropEvent } from './events/drag-drop-event';

import {
	type DraggableOptions,
	type DragDropSensorEventData,
	type DragEndSensorEventData,
	type DragMoveSensorEventData,
	type DragStartSensorEventData,
	type NormalizedDraggableOptions,
	type DepthOptions,
	type InsertType,
	type Point,
	type SensorClass,
	type SensorOptions,
} from './types';

import { AutoScroller } from './internal/auto-scroller';
import { cloneElement } from './internal/clone-element';
import { isElementsSource, normalizeElements } from './internal/normalize-elements';

import './css/style.css';

type SensorEventLike<T> = {
	data: T,
	preventDefault?: () => void,
};

type DragEndPointerData = Partial<DragEndSensorEventData> & Pick<DragEndSensorEventData, 'clientX' | 'clientY'>;

type AdjustDropPreviewOptions = {
	x?: boolean,
	y?: boolean,
	force?: boolean,
	skipOffset?: boolean,
	transition?: boolean,
};

type SensorListener = (event: BaseEvent) => void;

const defaultSensors: Array<SensorClass> = [
	MouseSensor,
	TouchSensor,
];

const defaultOptions: Partial<NormalizedDraggableOptions> = {
	delay: 0,
	sensors: [],
	draggable: '.ui-draggable--item',
	type: 'move',
	transitionDuration: 150,
	dropzone: [],
	context: window,
	offset: {
		x: 0,
		y: 0,
	},
	autoScroll: false,
};

/**
 * @namespace BX.UI.DragAndDrop
 */
export class Draggable extends EventEmitter
{
	static MOVE = 'move' as const;
	static CLONE = 'clone' as const;
	static DROP_PREVIEW = 'drop-preview' as const;
	static HEADLESS = 'headless' as const;

	#options: NormalizedDraggableOptions = { ...defaultOptions } as NormalizedDraggableOptions;

	#containers: Array<HTMLElement> = [];
	#dropzones: Array<HTMLElement> = [];
	#sensors: Array<Sensor> = [];
	#containerElementsCache: Map<HTMLElement, Array<HTMLElement>> = new Map();
	#finishedDragStartEvent: DragStartEvent | null = null;
	#stopMoveTimeoutId: ReturnType<typeof setTimeout> | null = null;
	#autoScroller: AutoScroller | null = null;

	cache: InstanceType<typeof Cache.MemoryCache> = new Cache.MemoryCache();
	dragStartEvent: DragStartEvent | null = null;
	moveAnimationFrameIds: Set<number> = new Set();

	childrenElements: Array<HTMLElement> = [];
	currentDepth: number | null = null;
	lastOver: HTMLElement | null = null;
	lastOverContainer: HTMLElement | null = null;
	lastOverDropzone: HTMLElement | null = null;
	insertType: InsertType | null = null;
	insertElement: HTMLElement | null = null;
	stopMove: boolean = false;

	constructor(options: DraggableOptions)
	{
		super();
		this.setEventNamespace('BX.UI.DragAndDrop.Draggable');

		this.onDragStart = this.onDragStart.bind(this);
		this.onDragMove = this.onDragMove.bind(this);
		this.onDragEnd = this.onDragEnd.bind(this);
		this.onDragDrop = this.onDragDrop.bind(this);
		this.onDragCancel = this.onDragCancel.bind(this);

		if (!isElementsSource(options.container))
		{
			throw new Error('Option container not a HTMLElement, Array of HTMLElement or NodeList');
		}

		this.addContainer(...normalizeElements(options.container));
		this.addDropzone(...normalizeElements(options.dropzone));

		this.setOptions({
			...this.getOptions(),
			...options,
		});

		const { sensors } = this.getOptions();
		this.addSensor(
			...defaultSensors,
			...sensors,
		);
	}

	getDocument(): Document
	{
		return this.getOptions().context.document;
	}

	getOptions(): NormalizedDraggableOptions
	{
		return this.#options;
	}

	setOptions(options: { [key: string]: any }): void
	{
		this.#options = { ...options } as NormalizedDraggableOptions;

		if (!Type.isString(this.#options.dragElement))
		{
			this.#options.dragElement = this.#options.draggable;
		}

		if (!Type.isPlainObject(this.#options.offset))
		{
			this.#options.offset = {
				x: 0,
				y: 0,
			};
		}

		if (!Type.isNumber(this.#options.offset.x))
		{
			this.#options.offset.x = 0;
		}

		if (!Type.isNumber(this.#options.offset.y))
		{
			this.#options.offset.y = 0;
		}

		this.invalidateCache();

		this.getSensors().forEach((sensor: Sensor) => {
			sensor.setOptions(this.#getSensorOptions());
		});
	}

	#getSensorOptions(): SensorOptions
	{
		return {
			...this.getOptions(),
			dropzone: this.getDropzones(),
		};
	}

	isDragging(): boolean
	{
		return Boolean(this.dragStartEvent && !this.dragStartEvent.isDefaultPrevented());
	}

	getSensors(): Array<Sensor>
	{
		return this.#sensors;
	}

	addSensor(...sensors: Array<SensorClass>): void
	{
		const initializedSensors = sensors.map((CurrentSensor: SensorClass): Sensor => {
			const instance = new CurrentSensor(
				this.getContainers(),
				this.#getSensorOptions(),
			);

			instance.subscribe('drag:start', this.onDragStart as SensorListener);
			instance.subscribe('drag:move', this.onDragMove as SensorListener);
			instance.subscribe('drag:end', this.onDragEnd as SensorListener);
			instance.subscribe('drag:drop', this.onDragDrop as SensorListener);
			instance.subscribe('drag:cancel', this.onDragCancel);

			instance.enable();

			return instance;
		});

		this.#sensors = [
			...this.getSensors(),
			...initializedSensors,
		];
	}

	destroy(): void
	{
		this.removeSensor(...this.getSensors());
		this.#cancelDrag();
		this.#finishedDragStartEvent = null;
	}

	removeSensor(...sensors: Array<Sensor>): void
	{
		const removedSensors = this.getSensors().filter((sensor: Sensor): boolean => {
			return sensors.includes(sensor);
		});

		removedSensors.forEach((sensor: Sensor) => {
			// Disabled first: the sensor reports the cancel of its gesture
			sensor.disable();
			sensor.unsubscribe('drag:start', this.onDragStart as SensorListener);
			sensor.unsubscribe('drag:move', this.onDragMove as SensorListener);
			sensor.unsubscribe('drag:end', this.onDragEnd as SensorListener);
			sensor.unsubscribe('drag:drop', this.onDragDrop as SensorListener);
			sensor.unsubscribe('drag:cancel', this.onDragCancel);
		});

		this.#sensors = this.getSensors().filter((sensor: Sensor): boolean => {
			return !removedSensors.includes(sensor);
		});
	}

	getContainers(): Array<HTMLElement>
	{
		return this.#containers;
	}

	getContainerByChild(childElement: Node | null): HTMLElement | undefined
	{
		return this.getContainers().find((container: HTMLElement): boolean => {
			return container.contains(childElement);
		});
	}

	addContainer(...containers: Array<HTMLElement>): void
	{
		this.#containers = [
			...this.getContainers(),
			...containers,
		];

		this.#containers.forEach((container: HTMLElement) => {
			Dom.addClass(container, 'ui-draggable--container');
		});

		this.getSensors().forEach((sensor: Sensor) => {
			sensor.addContainer(...containers);
		});

		this.invalidateContainersCache();
	}

	removeContainer(...containers: Array<HTMLElement>): void
	{
		this.#containers = this.getContainers().filter((container: HTMLElement): boolean => {
			return !containers.includes(container);
		});

		this.getSensors().forEach((sensor: Sensor) => {
			sensor.removeContainer(...containers);
		});

		this.invalidateContainersCache();
	}

	getDropzones(): Array<HTMLElement>
	{
		return this.#dropzones;
	}

	getDropzoneByChild(childElement: Node | null): HTMLElement | undefined
	{
		return this.getDropzones().find((dropzone: HTMLElement): boolean => {
			return dropzone.contains(childElement);
		});
	}

	addDropzone(...dropzones: Array<HTMLElement>): void
	{
		this.#dropzones = [
			...this.getDropzones(),
			...dropzones,
		];

		this.#dropzones.forEach((dropzone: HTMLElement) => {
			Dom.addClass(dropzone, 'ui-draggable--dropzone');
		});

		this.getSensors().forEach((sensor: Sensor) => {
			sensor.addDropzone(...dropzones);
		});
	}

	removeDropzone(...dropzones: Array<HTMLElement>): void
	{
		this.#dropzones = this.getDropzones().filter((dropzone: HTMLElement): boolean => {
			return !dropzones.includes(dropzone);
		});

		this.getSensors().forEach((sensor: Sensor) => {
			sensor.removeDropzone(...dropzones);
		});
	}

	getDraggableElements(): Array<HTMLElement>
	{
		return this.cache.remember('draggableElements', (): Array<HTMLElement> => {
			return this.getContainers().reduce((acc: Array<HTMLElement>, container: HTMLElement) => {
				return [...acc, ...this.getDraggableElementsOfContainer(container)];
			}, []);
		});
	}

	getDraggableElementsOfContainer(container: HTMLElement): Array<HTMLElement>
	{
		const cachedElements = this.#containerElementsCache.get(container);
		if (cachedElements)
		{
			return cachedElements;
		}

		const draggableSelector = this.getOptions().draggable;
		const notDraggable = ':not(.ui-draggable--draggable)';
		const notDropPreview = ':not(.ui-draggable--drop-preview)';

		const filter = `${notDraggable}${notDropPreview}`;
		const selector = `${draggableSelector}${filter}`;

		const elements = [...container.querySelectorAll<HTMLElement>(selector)].filter((element: HTMLElement) => {
			return element.parentElement === container;
		});

		this.#containerElementsCache.set(container, elements);

		return elements;
	}

	getLastDraggableElementOfContainer(container: HTMLElement): HTMLElement | null
	{
		const draggableElements = this.getDraggableElementsOfContainer(container);

		return draggableElements[draggableElements.length - 1] || null;
	}

	getElementIndex(element: HTMLElement): number
	{
		return this.getDraggableElements().indexOf(element);
	}

	getDropPreview(): HTMLElement
	{
		return this.cache.remember('dropPreview', (): HTMLElement => {
			const { type } = this.getOptions();
			const source = this.getSource();
			if (source === null)
			{
				return Tag.render`<div></div>` as HTMLElement;
			}

			const sourceRect = this.getSourceClientRect();
			let dropPreview: HTMLElement | null = null;

			if (type === Draggable.CLONE)
			{
				dropPreview = cloneElement(source);
				Dom.addClass(dropPreview, 'ui-draggable--drop-preview-clone');
			}
			else
			{
				dropPreview = Tag.render`<div></div>` as HTMLElement;
			}

			Dom.addClass(dropPreview, 'ui-draggable--drop-preview');
			Dom.style(dropPreview, {
				width: `${sourceRect.width}px`,
				height: `${sourceRect.height}px`,
			});

			return dropPreview;
		});
	}

	move(element: HTMLElement, { x = 0, y = 0 }: Partial<Point>): void
	{
		const { transitionDuration } = this.getOptions();

		this.#requestFrame(() => {
			Dom.style(element, {
				transform: `translate3d(${x}px, ${y}px, 0px)`,
				transition: `all ${transitionDuration}ms ease 0s`,
			});
		});
	}

	/**
	 * Requests a frame of the context window and keeps its id, so that the end of the drag cancels it.
	 */
	#requestFrame(callback: () => void): void
	{
		const { context } = this.getOptions();
		let animationFrameId: number | null = null;
		let animationFrameProcessed = false;

		animationFrameId = context.requestAnimationFrame(() => {
			animationFrameProcessed = true;
			if (animationFrameId !== null)
			{
				this.moveAnimationFrameIds.delete(animationFrameId);
			}

			callback();
		});

		if (!animationFrameProcessed)
		{
			this.moveAnimationFrameIds.add(animationFrameId);
		}
	}

	cancelPendingMoves(): void
	{
		const { context } = this.getOptions();

		this.moveAnimationFrameIds.forEach((animationFrameId: number) => {
			context.cancelAnimationFrame(animationFrameId);
		});
		this.moveAnimationFrameIds.clear();
	}

	/**
	 * @private
	 */
	setSource(element: HTMLElement | null): void
	{
		this.cache.set('source', element || null);
	}

	/**
	 * @private
	 */
	getSource(): HTMLElement | null
	{
		return this.cache.get<HTMLElement | null>('source') || null;
	}

	/**
	 * @private
	 */
	getSourceClientRect(): DOMRect
	{
		return this.cache.remember('sourceClientRect', (): DOMRect => {
			return (this.cache.get('source') as HTMLElement).getBoundingClientRect();
		});
	}

	/**
	 * @private
	 */
	adjustDropPreview(target: HTMLElement, options: AdjustDropPreviewOptions = {}): void
	{
		const { x = false, y = false, force = true, skipOffset = false, transition = true } = options;
		const dropPreview = this.getDropPreview();
		const targetRect = this.#getPositionInParent(target);
		const dropPreviewRect = this.#getPositionInParent(dropPreview);

		let offset = 0;

		if (dropPreviewRect.height !== 0 && !skipOffset)
		{
			if (targetRect.height > dropPreviewRect.height)
			{
				if (targetRect.top > dropPreviewRect.top)
				{
					offset = targetRect.height - dropPreviewRect.height;
				}
			}
			else if (targetRect.top > dropPreviewRect.top)
			{
				offset = -Math.abs(targetRect.height - dropPreviewRect.height);
			}
		}

		const { transitionDuration } = this.getOptions();
		const adjustPosition = () => {
			const style: Record<string, string> = {
				transition: transition ? `all ${transitionDuration}ms ease 0ms` : 'none',
			};

			if (y)
			{
				style.top = `${targetRect.top + offset}px`;
			}

			if (x)
			{
				style.left = `${targetRect.left}px`;
			}

			Dom.style(dropPreview, style);
		};

		if (force)
		{
			adjustPosition();
		}
		else
		{
			this.#requestFrame(adjustPosition);
		}
	}

	/**
	 * The position of an element in the content of its parent, as absolute positioning counts it:
	 * a scrolled container shifts the visible position by its scroll offset.
	 */
	#getPositionInParent(element: HTMLElement): DOMRect
	{
		const parent = element.parentElement;
		if (parent === null)
		{
			return new DOMRect();
		}

		const rect = Dom.getRelativePosition(element, parent);

		return new DOMRect(rect.x + parent.scrollLeft, rect.y + parent.scrollTop, rect.width, rect.height);
	}

	showDropPreviewAfter(element: HTMLElement): void
	{
		const elementRect = this.#getPositionInParent(element);
		const marginBottom = Text.toNumber(Dom.style(element, 'margin-bottom'));
		const marginTop = Text.toNumber(Dom.style(element, 'margin-top'));
		const bottom = elementRect.bottom + marginBottom + marginTop;

		const { transitionDuration } = this.getOptions();

		this.#requestFrame(() => {
			Dom.style(this.getDropPreview(), {
				top: `${bottom}px`,
				transition: `all ${transitionDuration}ms ease 0s`,
			});
		});
	}

	pushDraggableElementToContainer(element: HTMLElement, container: HTMLElement): void
	{
		const lastDraggableElement = this.getLastDraggableElementOfContainer(container);

		if (lastDraggableElement)
		{
			Dom.insertAfter(element, lastDraggableElement);
		}
		else
		{
			Dom.append(element, container);
		}

		this.invalidateContainersCache();
	}

	resetDraggableElementsPosition(
		container?: HTMLElement | null,
		{ transition = true }: { transition?: boolean } = {},
	): void
	{
		const draggableElements = container
			? this.getDraggableElementsOfContainer(container)
			: this.getDraggableElements();

		draggableElements.forEach((element: HTMLElement) => {
			Dom.style(element, 'transform', null);
			if (!transition)
			{
				Dom.style(element, 'transition', 'none');
			}
		});
	}

	resetDraggableElementsTransition(container?: HTMLElement | null): void
	{
		const draggableElements = container
			? this.getDraggableElementsOfContainer(container)
			: this.getDraggableElements();

		draggableElements.forEach((element: HTMLElement) => {
			Dom.style(element, 'transition', null);
		});
	}

	getSortOffsetY(): number
	{
		return this.cache.remember('sortOffsetY', (): number => {
			const source = this.getSource();
			const sourceRect = this.getSourceClientRect();
			const marginTop = Text.toNumber(Dom.style(source, 'margin-top'));
			const marginBottom = Text.toNumber(Dom.style(source, 'margin-bottom'));

			return Math.round(sourceRect.height + (marginTop + marginBottom));
		});
	}

	getSortOffsetX(): number
	{
		return this.cache.remember('sortOffsetX', (): number => {
			const source = this.getSource();
			const sourceRect = this.getSourceClientRect();
			const marginLeft = Text.toNumber(Dom.style(source, 'margin-left'));
			const marginRight = Text.toNumber(Dom.style(source, 'margin-right'));

			return sourceRect.width + (marginLeft + marginRight);
		});
	}

	getElementMiddlePoint(element: HTMLElement): Point
	{
		const elementRect = element.getBoundingClientRect();

		return {
			x: elementRect.left + (elementRect.width / 2),
			y: elementRect.top + (elementRect.height / 2),
		};
	}

	getDraggableElementByChild(child: HTMLElement): HTMLElement | null
	{
		return child.closest(this.getOptions().draggable);
	}

	splitDraggableElementsListByPoint(
		container: HTMLElement,
		point: Point,
	): [Array<HTMLElement>, Array<HTMLElement>]
	{
		let useRect = true;

		return this.getDraggableElementsOfContainer(container)
			.reduce((acc: [Array<HTMLElement>, Array<HTMLElement>], element: HTMLElement) => {
				if (useRect)
				{
					const elementMiddlePoint = this.getElementMiddlePoint(element);

					if (elementMiddlePoint.y < point.y)
					{
						acc[0].push(element);
					}
					else
					{
						acc[1].push(element);
						useRect = false;
					}
				}
				else
				{
					acc[1].push(element);
				}

				return acc;
			}, [[], []]);
	}

	invalidateContainersCache(): void
	{
		this.cache.delete('draggableElements');
		this.#containerElementsCache.clear();
	}

	invalidateCache(): void
	{
		this.cache.delete('source');
		this.cache.delete('sourceClientRect');
		this.cache.delete('dropPreview');
		this.cache.delete('sortOffsetY');
		this.cache.delete('sortOffsetX');
		this.cache.delete('sourceLeftOffset');
		this.cache.delete('sourceLeftMargin');
		this.invalidateContainersCache();
	}

	isDepthEditorEnabled(): boolean
	{
		const { depth, type } = this.getOptions();

		return (
			Type.isPlainObject(depth)
			&& (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE)
		);
	}

	getDepthProperty(): string
	{
		const depth = this.getOptions().depth as DepthOptions;

		return depth.property || 'margin-left';
	}

	getDepthMargin(): number
	{
		const depth = this.getOptions().depth as DepthOptions;

		return Text.toNumber(depth.margin) || 20;
	}

	getElementDepth(element: HTMLElement): number
	{
		return Text.toNumber(Dom.attr(element, 'data-depth'));
	}

	setElementDepth(element: HTMLElement, depth: number): void
	{
		Dom.attr(element, 'data-depth', depth);
		const depthMargin = this.getDepthMargin();
		const sourceMargin = this.getSourceLeftMargin();
		const margin = (depthMargin * depth) + sourceMargin;
		Dom.style(element, this.getDepthProperty(), `${margin}px`);
	}

	getStartSourceDepth(): number
	{
		return (this.dragStartEvent as DragStartEvent).data.sourceDepth;
	}

	getSourceWidth(): number
	{
		return this.getSourceClientRect().width;
	}

	getSourceLeftOffset(): number
	{
		return this.cache.remember('sourceLeftOffset', (): number => {
			const source = this.getSource() as HTMLElement;
			const sourceRect = this.#getPositionInParent(source);
			const sourceMargin = this.getStartSourceDepth() * this.getDepthMargin();

			return sourceRect.left - sourceMargin;
		});
	}

	getSourceLeftMargin(): number
	{
		return this.cache.remember('sourceLeftMargin', (): number => {
			const source = this.getSource();
			const sourceDepth = this.getStartSourceDepth();
			const depthMargin = this.getDepthMargin();
			const sourceDepthMargin = sourceDepth * depthMargin;
			const sourceMargin = Text.toNumber(Dom.style(source, this.getDepthProperty()));

			return sourceMargin - sourceDepthMargin;
		});
	}

	setDropPreviewDepth(depth: number): void
	{
		const sourceDepth = this.getStartSourceDepth();
		const sourceWidth = this.getSourceWidth();
		const depthMargin = this.getDepthMargin();
		const sourceLeftOffset = this.getSourceLeftOffset();

		const dropPreviewWidth = (() => {
			const depthDiff = Math.abs(sourceDepth - depth);
			if (depth > sourceDepth)
			{
				return sourceWidth - (depthDiff * depthMargin);
			}

			if (depth < sourceDepth)
			{
				return sourceWidth + (depthDiff * depthMargin);
			}

			return sourceWidth;
		})();

		Dom.style(this.getDropPreview(), {
			left: `${(depth * depthMargin) + sourceLeftOffset}px`,
			width: `${dropPreviewWidth}px`,
		});
	}

	calcDepthByOffset(offsetX: number): number
	{
		const startSourceDepth = this.getStartSourceDepth();
		const depthMargin = this.getDepthMargin();
		const sourceDepthMargin = startSourceDepth * depthMargin;

		return Math.max(0, Math.floor((offsetX + sourceDepthMargin) / depthMargin));
	}

	getChildren(parent: HTMLElement): Array<HTMLElement>
	{
		const parentDepth = this.getElementDepth(parent);
		const parentRect = parent.getBoundingClientRect();
		const container = this.getContainerByChild(parent) as HTMLElement;
		const [, nextElements] = this.splitDraggableElementsListByPoint(
			container,
			{ x: parentRect.left, y: parentRect.bottom },
		);

		let stop = false;

		return nextElements.reduce((acc: Array<HTMLElement>, element: HTMLElement) => {
			if (!stop)
			{
				const currentDepth = this.getElementDepth(element);
				if (currentDepth > parentDepth)
				{
					return [...acc, element];
				}

				stop = true;
			}

			return acc;
		}, []);
	}

	getPreviousElement(element: HTMLElement): HTMLElement | null
	{
		const elementRect = element.getBoundingClientRect();
		const container = this.getContainerByChild(element) as HTMLElement;
		const [prevElements] = this.splitDraggableElementsListByPoint(
			container,
			{ x: elementRect.left, y: elementRect.top },
		);

		if (prevElements.length > 0)
		{
			return prevElements.pop() as HTMLElement;
		}

		return null;
	}

	onDragStart(event: SensorEventLike<Omit<DragStartSensorEventData, 'originalEvent'>>): void
	{
		const { originalSource, sourceContainer, clientX, clientY } = event.data;

		const source = this.getDraggableElementByChild(originalSource);
		if (source === null || this.isDragging())
		{
			event.preventDefault?.();

			return;
		}

		this.#finishedDragStartEvent = null;

		const dragBeforeStartEvent = new DragBeforeStartEvent({
			clientX,
			clientY,
			source,
			sourceContainer,
			originalSource,
		});

		this.emit('beforeStart', dragBeforeStartEvent);

		if (dragBeforeStartEvent.isDefaultPrevented())
		{
			event.preventDefault?.();

			return;
		}

		this.setSource(source);

		const sourceDepth = this.getElementDepth(source);
		const sourceRect = this.getSourceClientRect();
		const pointerOffsetX = clientX - sourceRect.left;
		const pointerOffsetY = clientY - sourceRect.top;
		const { type } = this.getOptions();

		let draggable = source;
		if (type !== Draggable.HEADLESS)
		{
			const clone = cloneElement(source);

			Dom.style(clone, 'margin', 0);

			draggable = Tag.render`<div>${clone}</div>` as HTMLElement;

			Dom.style(draggable, {
				width: `${sourceRect.width}px`,
				height: `${sourceRect.height}px`,
				top: `${(clientY - pointerOffsetY) + this.getOptions().offset.y}px`,
				left: `${(clientX - pointerOffsetX) + this.getOptions().offset.x}px`,
			});

			Dom.addClass(draggable, 'ui-draggable--draggable');
			this.pushDraggableElementToContainer(draggable, sourceContainer);

			if (this.isDepthEditorEnabled())
			{
				const children = this.getChildren(source);

				this.childrenElements = children;

				if (children.length > 0)
				{
					Dom.append(cloneElement(clone), draggable);

					children.forEach((element: HTMLElement) => {
						Dom.style(element, 'display', 'none');
					});
				}
			}
		}

		const dropPreview = this.getDropPreview();

		if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE)
		{
			this.pushDraggableElementToContainer(dropPreview, sourceContainer);
			this.adjustDropPreview(source, { force: true, x: true, y: true, transition: false });
		}

		Dom.addClass(source, 'ui-draggable--source');
		Dom.addClass(this.getDocument().body, 'ui-draggable--disable-user-select');
		Dom.addClass(this.getDocument().body, `ui-draggable--type-${this.getOptions().type}`);

		const sourceIndex = this.getElementIndex(source);
		this.dragStartEvent = new DragStartEvent({
			clientX,
			clientY,
			pointerOffsetX,
			pointerOffsetY,
			draggable,
			dropPreview,
			source,
			sourceIndex,
			sourceContainer,
			sourceDepth,
			originalSource,
		});

		this.emit('start', this.dragStartEvent);

		if (this.dragStartEvent.isDefaultPrevented())
		{
			event.preventDefault?.();
			this.#cancelDrag();

			return;
		}

		this.#startAutoScroll(clientX, clientY, originalSource);
	}

	#startAutoScroll(clientX: number, clientY: number, over: HTMLElement): void
	{
		const { autoScroll, context } = this.getOptions();
		if (autoScroll !== true && !Type.isPlainObject(autoScroll))
		{
			return;
		}

		this.#autoScroller = new AutoScroller(context, Type.isPlainObject(autoScroll) ? autoScroll : {});
		this.#autoScroller.update(clientX, clientY, over);
	}

	// eslint-disable-next-line max-lines-per-function
	onDragMove(event: SensorEventLike<DragMoveSensorEventData>): void
	{
		if (!this.isDragging())
		{
			return;
		}

		const { clientX, clientY, sourceContainer, originalSource } = event.data;
		const {
			clientX: startClientX,
			clientY: startClientY,
			pointerOffsetX,
			pointerOffsetY,
			source,
			sourceIndex,
			draggable,
			dropPreview,
		} = (this.dragStartEvent as DragStartEvent).data;
		const offsetX = clientX - startClientX;
		const offsetY = clientY - startClientY;

		const dragMoveEvent = new DragMoveEvent({
			clientX,
			clientY,
			offsetX,
			offsetY,
			pointerOffsetX,
			pointerOffsetY,
			draggable,
			dropPreview,
			source,
			sourceIndex,
			sourceContainer,
			originalSource,
		});

		this.emit('move', dragMoveEvent);

		if (dragMoveEvent.isDefaultPrevented())
		{
			event.preventDefault?.();
		}

		this.#autoScroller?.update(clientX, clientY, Type.isDomNode(event.data.over) ? event.data.over : null);

		if (!Type.isDomNode(event.data.over))
		{
			return;
		}

		const originalOver = event.data.over as HTMLElement;
		const over = this.getDraggableElementByChild(originalOver);
		const overContainer = this.getContainerByChild(originalOver) ?? null;

		const { type } = this.getOptions();
		if (type !== Draggable.HEADLESS)
		{
			Dom.style(draggable, {
				top: `${(clientY - pointerOffsetY) + this.getOptions().offset.y}px`,
				left: `${(clientX - pointerOffsetX) + this.getOptions().offset.x}px`,
			});

			if (overContainer && overContainer.contains(source) && !this.stopMove)
			{
				const sortOffsetY = this.getSortOffsetY();
				const draggableElements = this.getDraggableElementsOfContainer(overContainer);
				const localSourceIndex = draggableElements.indexOf(source);
				let beforeTarget: HTMLElement | null = null;
				let afterTarget: HTMLElement | null = null;

				draggableElements.forEach((element: HTMLElement, index: number) => {
					if (element !== source)
					{
						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style
						const currentTransform = element.style.transform;
						const elementMiddlePoint = this.getElementMiddlePoint(element);

						if (elementMiddlePoint.y === 0)
						{
							return;
						}

						if (index < localSourceIndex && clientY < elementMiddlePoint.y && !beforeTarget)
						{
							beforeTarget = element;
						}

						if (index > localSourceIndex && clientY > elementMiddlePoint.y)
						{
							afterTarget = element;
						}

						if (
							index > localSourceIndex
							&& clientY > elementMiddlePoint.y
							&& currentTransform !== `translate3d(0px, ${-sortOffsetY}px, 0px)`
						)
						{
							this.adjustDropPreview(element, { y: true });
							this.move(element, { y: -sortOffsetY });
							this.insertType = 'after';
							this.insertElement = element;
						}

						if (
							index < localSourceIndex
							&& clientY < elementMiddlePoint.y
							&& currentTransform !== `translate3d(0px, ${sortOffsetY}px, 0px)`
						)
						{
							this.adjustDropPreview(element, { y: true });
							this.move(element, { y: sortOffsetY });
							this.insertType = 'before';
							this.insertElement = element;
						}

						if (
							((index < localSourceIndex && clientY > elementMiddlePoint.y)
							|| (index > localSourceIndex && clientY < elementMiddlePoint.y))
							&& currentTransform !== 'translate3d(0px, 0px, 0px)'
							&& currentTransform !== ''
						)
						{
							this.adjustDropPreview(element, { y: true });
							this.move(element, { y: 0 });

							this.insertElement = element;

							if (index < localSourceIndex && clientY > elementMiddlePoint.y)
							{
								this.insertType = 'after';
							}

							if (index > localSourceIndex && clientY < elementMiddlePoint.y)
							{
								this.insertType = 'before';
							}
						}
					}
				});

				if (beforeTarget)
				{
					this.insertType = 'before';
					this.insertElement = beforeTarget;
				}
				else if (afterTarget)
				{
					this.insertType = 'after';
					this.insertElement = afterTarget;
				}
				else if (draggableElements[localSourceIndex + 1])
				{
					this.insertType = 'before';
					this.insertElement = draggableElements[localSourceIndex + 1];
				}
				else if (draggableElements[localSourceIndex - 1])
				{
					this.insertType = 'after';
					this.insertElement = draggableElements[localSourceIndex - 1];
				}
			}
		}

		if (this.isDepthEditorEnabled())
		{
			let currentDepth = this.calcDepthByOffset(offsetX);
			const parentElement = this.getPreviousElement(dropPreview);

			if (parentElement)
			{
				const prevDepth = this.getElementDepth(parentElement);
				const minDepth = 0;
				const maxDepth = Math.max(minDepth, prevDepth + 1);
				currentDepth = Math.max(minDepth, Math.min(currentDepth, maxDepth));
			}
			else
			{
				currentDepth = 0;
			}

			this.setDropPreviewDepth(currentDepth);
			this.currentDepth = currentDepth;
		}

		if (Type.isDomNode(over) && source !== over)
		{
			const dragOverEvent = new DragOverEvent({
				...dragMoveEvent.data,
				over,
				originalOver,
				overContainer,
			});

			this.emit('over', dragOverEvent);

			if (!dragOverEvent.isDefaultPrevented())
			{
				Dom.addClass(over, 'ui-draggable--over');
			}

			if (over !== this.lastOver)
			{
				const dragEnterEvent = new DragEnterEvent({
					...dragMoveEvent.data,
					enter: over,
					enterContainer: overContainer,
				});

				this.emit('enter', dragEnterEvent);
			}
		}

		this.lastOver = this.lastOver || over;

		if (!over || over !== this.lastOver)
		{
			if (this.lastOver)
			{
				const outContainer = this.getContainerByChild(this.lastOver) ?? null;
				const dragOutEvent = new DragOutEvent({
					...dragMoveEvent.data,
					out: this.lastOver,
					outContainer,
				});

				this.emit('out', dragOutEvent);

				Dom.removeClass(this.lastOver, 'ui-draggable--over');
			}

			this.lastOver = over;
		}

		const sourceOver = this.getDocument().elementFromPoint(clientX, clientY);
		const dropzoneOver = this.getDropzoneByChild(sourceOver) ?? null;

		if (dropzoneOver)
		{
			const dragOverDropzoneEvent = new DragOverDropzoneEvent({
				...dragMoveEvent.data,
				dropzone: dropzoneOver,
			});

			this.emit('dropzone:over', dragOverDropzoneEvent);

			if (dropzoneOver !== this.lastOverDropzone)
			{
				const dragEnterDropzoneEvent = new DragEnterDropzoneEvent({
					...dragMoveEvent.data,
					dropzone: dropzoneOver,
				});

				this.emit('dropzone:enter', dragEnterDropzoneEvent);
			}
		}

		this.lastOverDropzone = this.lastOverDropzone || dropzoneOver;

		if (dropzoneOver !== this.lastOverDropzone)
		{
			const dragOutDropzoneEvent = new DragOutDropzoneEvent({
				...dragMoveEvent.data,
				dropzone: this.lastOverDropzone as HTMLElement,
			});

			this.emit('dropzone:out', dragOutDropzoneEvent);

			this.lastOverDropzone = dropzoneOver;
		}

		if (overContainer)
		{
			const dragOverContainerEvent = new DragOverContainerEvent({
				...dragMoveEvent.data,
				over: overContainer,
			});

			this.emit('container:over', dragOverContainerEvent);

			if (overContainer !== this.lastOverContainer)
			{
				const dragEnterContainerEvent = new DragEnterContainerEvent({
					...dragMoveEvent.data,
					enter: overContainer,
				});

				this.emit('container:enter', dragEnterContainerEvent);

				if (!overContainer.contains(source))
				{
					const lastContainer = this.getContainerByChild(source);
					const [beforeElements, afterElements] = this.splitDraggableElementsListByPoint(
						overContainer,
						{ x: clientX, y: clientY },
					);

					// The target of the previous container is not valid here, an empty container keeps none
					this.insertType = null;
					this.insertElement = null;

					if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE)
					{
						this.stopMove = true;
						if (this.#stopMoveTimeoutId !== null)
						{
							clearTimeout(this.#stopMoveTimeoutId);
						}

						this.#stopMoveTimeoutId = setTimeout(() => {
							this.#stopMoveTimeoutId = null;
							this.stopMove = false;
						}, 300);

						this.pushDraggableElementToContainer(this.getDropPreview(), overContainer);
					}

					if (type !== Draggable.HEADLESS)
					{
						this.pushDraggableElementToContainer(source, overContainer);
					}

					if (beforeElements.length > 0)
					{
						const lastElement = beforeElements[beforeElements.length - 1];

						if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE)
						{
							this.showDropPreviewAfter(lastElement);
						}

						this.insertType = 'after';
						this.insertElement = lastElement;
					}
					else if (afterElements.length > 0)
					{
						const firstElement = afterElements[0];

						if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE)
						{
							this.adjustDropPreview(firstElement, { y: true, skipOffset: true });
						}

						this.insertType = 'before';
						this.insertElement = firstElement;
					}

					this.resetDraggableElementsTransition(lastContainer);
					this.resetDraggableElementsPosition(lastContainer);

					if (type !== Draggable.HEADLESS && afterElements.length > 0)
					{
						const sortOffsetY = this.getSortOffsetY();
						afterElements.forEach((element: HTMLElement) => {
							this.move(element, { y: sortOffsetY });
						});
					}
				}
			}
		}

		this.lastOverContainer = this.lastOverContainer || overContainer;

		if (overContainer !== this.lastOverContainer)
		{
			const dragOutContainerEvent = new DragOutContainerEvent({
				...dragMoveEvent.data,
				out: this.lastOverContainer as HTMLElement,
			});

			this.emit('container:out', dragOutContainerEvent);

			this.lastOverContainer = overContainer;
		}
	}

	onDragEnd(event: SensorEventLike<DragEndPointerData>): void
	{
		if (!this.isDragging())
		{
			return;
		}

		const dragStartEvent = this.dragStartEvent as DragStartEvent;
		const dragEndEvent = new DragEndEvent({
			...dragStartEvent.data,
			clientX: event.data.clientX,
			clientY: event.data.clientY,
			end: this.lastOver,
			endContainer: this.lastOverContainer,
		});

		const { source } = dragStartEvent.data;

		this.#removeDragArtifacts();

		if (this.getOptions().type !== Draggable.HEADLESS && Type.isString(this.insertType))
		{
			if (this.insertType === 'after')
			{
				Dom.insertAfter(source, this.insertElement as HTMLElement);
			}
			else
			{
				Dom.insertBefore(source, this.insertElement as HTMLElement);
			}
		}

		if (this.isDepthEditorEnabled())
		{
			const startSourceDepth = this.getStartSourceDepth();
			const depthDiff = Type.isNumber(this.currentDepth) ? this.currentDepth - startSourceDepth : 0;

			let lastElement = source;
			this.childrenElements.forEach((element: HTMLElement) => {
				const currentDepth = this.getElementDepth(element);
				this.setElementDepth(element, currentDepth + depthDiff);
				Dom.insertAfter(element, lastElement);
				Dom.style(element, 'display', null);
				lastElement = element;
			});

			if (Type.isNumber(this.currentDepth))
			{
				this.setElementDepth(source, this.currentDepth);
			}
		}

		this.#resetDragState();
		this.#finishedDragStartEvent = dragStartEvent;

		this.emit('end', dragEndEvent);

		this.dragStartEvent = null;
	}

	onDragDrop(event: SensorEventLike<DragDropSensorEventData>): void
	{
		// The sensors report the drop after the end, when the drag state is already reset
		const dragStartEvent = this.dragStartEvent ?? this.#finishedDragStartEvent;
		if (dragStartEvent === null)
		{
			return;
		}

		const dragDropEvent = new DragDropEvent({
			...dragStartEvent.data,
			clientX: event.data.clientX,
			clientY: event.data.clientY,
			dropzone: event.data.dropzone,
		});

		this.emit('drop', dragDropEvent);
	}

	/**
	 * A sensor dropped its gesture without an end, for example when it was disabled.
	 */
	onDragCancel(): void
	{
		this.#cancelDrag();
	}

	/**
	 * Interrupts the current drag without moving the source and without the end event.
	 */
	#cancelDrag(): void
	{
		if (this.dragStartEvent === null)
		{
			return;
		}

		this.#removeDragArtifacts();

		this.childrenElements.forEach((element: HTMLElement) => {
			Dom.style(element, 'display', null);
		});

		this.#resetDragState();
		this.dragStartEvent = null;
	}

	#removeDragArtifacts(): void
	{
		this.cancelPendingMoves();

		const { source, draggable } = (this.dragStartEvent as DragStartEvent).data;

		if (this.getOptions().type !== Draggable.HEADLESS)
		{
			Dom.remove(draggable);
		}

		Dom.removeClass(source, 'ui-draggable--source');

		this.getDraggableElements().forEach((element: HTMLElement) => {
			Dom.removeClass(element, 'ui-draggable--draggable');
			Dom.removeClass(element, 'ui-draggable--over');
		});

		Dom.remove(this.getDropPreview());

		this.resetDraggableElementsPosition();
		this.resetDraggableElementsTransition();
	}

	#resetDragState(): void
	{
		if (this.#stopMoveTimeoutId !== null)
		{
			clearTimeout(this.#stopMoveTimeoutId);
			this.#stopMoveTimeoutId = null;
			this.stopMove = false;
		}

		this.lastOver = null;
		this.lastOverContainer = null;
		this.insertType = null;
		this.insertElement = null;
		this.lastOverDropzone = null;
		this.childrenElements = [];
		this.currentDepth = null;
		this.#autoScroller?.stop();
		this.#autoScroller = null;
		this.invalidateCache();
		Dom.removeClass(this.getDocument().body, 'ui-draggable--disable-user-select');
		Dom.removeClass(this.getDocument().body, `ui-draggable--type-${this.getOptions().type}`);
	}
}

export {
	DragBeforeStartEvent,
	DragStartEvent,
	DragMoveEvent,
	DragOutEvent,
	DragOutContainerEvent,
	DragEndEvent,
	DragOverEvent,
	DragOverContainerEvent,
	DragEnterEvent,
	DragEnterContainerEvent,
	DragOverDropzoneEvent,
	DragEnterDropzoneEvent,
	DragOutDropzoneEvent,
	DragDropEvent,
	Sensor,
	MouseSensor,
	TouchSensor,
};

export type * from './types';

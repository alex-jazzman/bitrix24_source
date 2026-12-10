/* eslint-disable */
declare global {
	namespace BX.UI.DragAndDrop {
		type DragStartEventData = {
			clientX: number;
			clientY: number;
			pointerOffsetX: number;
			pointerOffsetY: number;
			draggable: HTMLElement;
			dropPreview: HTMLElement;
			source: HTMLElement;
			sourceIndex: number;
			sourceContainer: HTMLElement;
			sourceDepth: number;
			originalSource: HTMLElement;
		};

		type InsertType = 'before' | 'after';

		type DraggableOptions = {
			container: ElementsSource;
			dropzone?: ElementsSource | null;
			draggable?: string;
			dragElement?: string;
			elementsPreventingDrag?: Array<string>;
			delay?: number;
			sensors?: Array<SensorClass>;
			transitionDuration?: number;
			context?: Window;
			offset?: {
				x?: number;
				y?: number;
			};
			type?: DraggableType | string;
			depth?: DepthOptions;
			/** Scrolls the scrollable elements and the window when the pointer is near their edges, off by default */
			autoScroll?: boolean | AutoScrollOptions;
		};

		type ElementsSource = HTMLElement | Array<HTMLElement> | NodeListOf<HTMLElement> | NodeList;

		type SensorClass = new (container: Array<HTMLElement>, options: SensorOptions) => Sensor;

		type SensorOptions = {
			delay?: number;
			context: Window;
			dragElement?: string;
			elementsPreventingDrag?: Array<string>;
			dropzone?: ElementsSource | null;
			[key: string]: any;
		};

		type DragStartSensorEventData = {
			clientX: number;
			clientY: number;
			originalSource: HTMLElement;
			originalEvent: MouseEvent | TouchEvent;
			sourceContainer: HTMLElement;
		};

		type DraggableType = 'move' | 'clone' | 'drop-preview' | 'headless';

		type DepthOptions = {
			property?: string;
			margin?: number;
		};

		type AutoScrollOptions = {
			/** The maximum speed in pixels per second, 900 by default */
			maxSpeed?: number;
		};

		type NormalizedDraggableOptions = Omit<DraggableOptions, 'offset'> & {
			delay: number;
			sensors: Array<SensorClass>;
			draggable: string;
			dragElement: string;
			type: DraggableType | string;
			transitionDuration: number;
			context: Window;
			offset: DraggableOffset;
		};

		type DraggableOffset = {
			x: number;
			y: number;
		};

		type Point = {
			x: number;
			y: number;
		};

		type DragMoveSensorEventData = {
			clientX: number;
			clientY: number;
			originalSource: HTMLElement;
			sourceContainer: HTMLElement;
			over: HTMLElement | null;
			overContainer?: HTMLElement | null;
			originalEvent?: MouseEvent | TouchEvent;
		};

		type DragEndSensorEventData = DragMoveSensorEventData;

		type DragDropSensorEventData = DragMoveSensorEventData & {
			dropzone: HTMLElement;
		};

		type DragBeforeStartEventData = {
			clientX: number;
			clientY: number;
			source: HTMLElement;
			sourceContainer: HTMLElement;
			originalSource: HTMLElement;
		};

		type DragMoveEventData = {
			clientX: number;
			clientY: number;
			offsetX: number;
			offsetY: number;
			pointerOffsetX: number;
			pointerOffsetY: number;
			draggable: HTMLElement;
			dropPreview: HTMLElement;
			source: HTMLElement;
			sourceIndex: number;
			sourceContainer: HTMLElement;
			originalSource: HTMLElement;
		};

		type DragOutEventData = DragMoveEventData & {
			out: HTMLElement;
			outContainer: HTMLElement | null;
		};

		type DragOutContainerEventData = DragMoveEventData & {
			out: HTMLElement;
		};

		type DragEndEventData = DragStartEventData & {
			end: HTMLElement | null;
			endContainer: HTMLElement | null;
		};

		type DragOverEventData = DragMoveEventData & {
			over: HTMLElement;
			originalOver: HTMLElement;
			overContainer: HTMLElement | null;
		};

		type DragOverContainerEventData = DragMoveEventData & {
			over: HTMLElement;
		};

		type DragEnterEventData = DragMoveEventData & {
			enter: HTMLElement;
			enterContainer: HTMLElement | null;
		};

		type DragEnterContainerEventData = DragMoveEventData & {
			enter: HTMLElement;
		};

		type DragDropzoneEventData = DragMoveEventData & {
			dropzone: HTMLElement;
		};

		type DragDropEventData = DragStartEventData & {
			dropzone: HTMLElement;
		};

		/**
		 * @namespace BX.UI.DragAndDrop
		 */
		class Draggable extends BX.Event.EventEmitter {
			static MOVE: 'move';
			static CLONE: 'clone';
			static DROP_PREVIEW: 'drop-preview';
			static HEADLESS: 'headless';
			cache: InstanceType<typeof BX.Cache.MemoryCache>;
			dragStartEvent: DragStartEvent | null;
			moveAnimationFrameIds: Set<number>;
			childrenElements: Array<HTMLElement>;
			currentDepth: number | null;
			lastOver: HTMLElement | null;
			lastOverContainer: HTMLElement | null;
			lastOverDropzone: HTMLElement | null;
			insertType: InsertType | null;
			insertElement: HTMLElement | null;
			stopMove: boolean;
			constructor(options: DraggableOptions);
			getDocument(): Document;
			getOptions(): NormalizedDraggableOptions;
			setOptions(options: {
				[key: string]: any;
			}): void;
			isDragging(): boolean;
			getSensors(): Array<Sensor>;
			addSensor(...sensors: Array<SensorClass>): void;
			destroy(): void;
			removeSensor(...sensors: Array<Sensor>): void;
			getContainers(): Array<HTMLElement>;
			getContainerByChild(childElement: Node | null): HTMLElement | undefined;
			addContainer(...containers: Array<HTMLElement>): void;
			removeContainer(...containers: Array<HTMLElement>): void;
			getDropzones(): Array<HTMLElement>;
			getDropzoneByChild(childElement: Node | null): HTMLElement | undefined;
			addDropzone(...dropzones: Array<HTMLElement>): void;
			removeDropzone(...dropzones: Array<HTMLElement>): void;
			getDraggableElements(): Array<HTMLElement>;
			getDraggableElementsOfContainer(container: HTMLElement): Array<HTMLElement>;
			getLastDraggableElementOfContainer(container: HTMLElement): HTMLElement | null;
			getElementIndex(element: HTMLElement): number;
			getDropPreview(): HTMLElement;
			move(element: HTMLElement, { x, y }: Partial<Point>): void;
			cancelPendingMoves(): void;
			/**
			 * @private
			 */
			setSource(element: HTMLElement | null): void;
			/**
			 * @private
			 */
			getSource(): HTMLElement | null;
			/**
			 * @private
			 */
			getSourceClientRect(): DOMRect;
			/**
			 * @private
			 */
			adjustDropPreview(target: HTMLElement, options?: AdjustDropPreviewOptions): void;
			showDropPreviewAfter(element: HTMLElement): void;
			pushDraggableElementToContainer(element: HTMLElement, container: HTMLElement): void;
			resetDraggableElementsPosition(container?: HTMLElement | null, { transition }?: {
				transition?: boolean;
			}): void;
			resetDraggableElementsTransition(container?: HTMLElement | null): void;
			getSortOffsetY(): number;
			getSortOffsetX(): number;
			getElementMiddlePoint(element: HTMLElement): Point;
			getDraggableElementByChild(child: HTMLElement): HTMLElement | null;
			splitDraggableElementsListByPoint(container: HTMLElement, point: Point): [Array<HTMLElement>, Array<HTMLElement>];
			invalidateContainersCache(): void;
			invalidateCache(): void;
			isDepthEditorEnabled(): boolean;
			getDepthProperty(): string;
			getDepthMargin(): number;
			getElementDepth(element: HTMLElement): number;
			setElementDepth(element: HTMLElement, depth: number): void;
			getStartSourceDepth(): number;
			getSourceWidth(): number;
			getSourceLeftOffset(): number;
			getSourceLeftMargin(): number;
			setDropPreviewDepth(depth: number): void;
			calcDepthByOffset(offsetX: number): number;
			getChildren(parent: HTMLElement): Array<HTMLElement>;
			getPreviousElement(element: HTMLElement): HTMLElement | null;
			onDragStart(event: SensorEventLike<Omit<DragStartSensorEventData, 'originalEvent'>>): void;
			onDragMove(event: SensorEventLike<DragMoveSensorEventData>): void;
			onDragEnd(event: SensorEventLike<DragEndPointerData>): void;
			onDragDrop(event: SensorEventLike<DragDropSensorEventData>): void;
			/**
			 * A sensor dropped its gesture without an end, for example when it was disabled.
			 */
			onDragCancel(): void;
		}

		class DragStartEvent extends BaseEvent$1<DragStartEventData> {
		}

		class Sensor extends BX.Event.EventEmitter {
			containers: Array<HTMLElement>;
			dropzones: Array<HTMLElement>;
			options: SensorOptions;
			originalDragStartEvent: MouseEvent | TouchEvent | null;
			dragStartEvent: DragStartSensorEvent | null;
			scrollAnimationFrameId: number | null;
			scrollRefreshScheduled: boolean;
			constructor(container: HTMLElement | Array<HTMLElement>, options: SensorOptions);
			setOptions(options: SensorOptions): void;
			getDocument(): Document;
			addContainer(...containers: Array<HTMLElement>): void;
			removeContainer(...containers: Array<HTMLElement>): void;
			getContainerByChild(childElement: Node | null): HTMLElement | undefined;
			addDropzone(...dropzones: Array<HTMLElement>): void;
			removeDropzone(...dropzones: Array<HTMLElement>): void;
			getDropzoneByChild(childElement: Node | null): HTMLElement | undefined;
			getElementFromPoint(x: number, y: number): HTMLElement | null;
			preventDefaultEventAction(event: globalThis.Event): void;
			isDragging(): boolean;
			enable(): this | void;
			/**
			 * Stops listening. A sensor that drops an active gesture here emits drag:cancel,
			 * otherwise the draggable stays in the drag.
			 */
			disable(): this | void;
			/**
			 * A scroll moves the content under a still pointer, so the sensor repeats the last move after it.
			 * Listens in the capture phase to catch the scroll of any scrollable element, not only of the window.
			 */
			startHandleScroll(): void;
			stopHandleScroll(): void;
			cancelScrollRefresh(): void;
			onScroll(): void;
			/**
			 * Repeats the last move of the pointer, a sensor overrides it.
			 */
			refreshAfterScroll(): void;
			getDragElementByChild(child: HTMLElement | null): HTMLElement | null;
		}

		class DragBeforeStartEvent extends BaseEvent$1<DragBeforeStartEventData> {
		}

		class DragMoveEvent extends BaseEvent$1<DragMoveEventData> {
		}

		class DragOutEvent extends BaseEvent$1<DragOutEventData> {
		}

		class DragOutContainerEvent extends BaseEvent$1<DragOutContainerEventData> {
		}

		class DragEndEvent extends BaseEvent$1<DragEndEventData> {
		}

		class DragOverEvent extends BaseEvent$1<DragOverEventData> {
		}

		class DragOverContainerEvent extends BaseEvent$1<DragOverContainerEventData> {
		}

		class DragEnterEvent extends BaseEvent$1<DragEnterEventData> {
		}

		class DragEnterContainerEvent extends BaseEvent$1<DragEnterContainerEventData> {
		}

		class DragOverDropzoneEvent extends BaseEvent$1<DragDropzoneEventData> {
		}

		class DragEnterDropzoneEvent extends BaseEvent$1<DragDropzoneEventData> {
		}

		class DragOutDropzoneEvent extends BaseEvent$1<DragDropzoneEventData> {
		}

		class DragDropEvent extends BaseEvent$1<DragDropEventData> {
		}

		class MouseSensor extends Sensor {
			originalDragStartEvent: MouseEvent | null;
			mousedownTimeoutId: ReturnType<typeof setTimeout> | null;
			lastMouseMoveEvent: MouseEvent | null;
			constructor(container: HTMLElement | Array<HTMLElement>, options: SensorOptions);
			enable(): void;
			disable(): void;
			startHandleMouseUp(): void;
			stopHandleMouseUp(): void;
			startHandleMouseMove(): void;
			stopHandleMouseMove(): void;
			refreshAfterScroll(): void;
			flushScrollRefresh(originalEvent: MouseEvent): void;
			startPreventContextMenu(): void;
			stopPreventContextMenu(): void;
			startPreventNativeDragAndDrop(): void;
			stopPreventNativeDragAndDrop(): void;
			onMouseDown(event: MouseEvent): void;
			onDragStart(): void;
			onMouseMove(originalEvent: MouseEvent): void;
			onMouseUp(originalEvent: MouseEvent): void;
		}

		class TouchSensor extends Sensor {
			originalDragStartEvent: TouchEvent | null;
			tapTimeoutId: ReturnType<typeof setTimeout> | null;
			touchMoved: boolean;
			touchIdentifier: number | null;
			lastTouchPoint: TouchPoint | null;
			constructor(container: HTMLElement | Array<HTMLElement>, options: SensorOptions);
			enable(): void;
			disable(): void;
			isTouchMoved(): boolean;
			startPreventContextMenu(): void;
			stopPreventContextMenu(): void;
			startHandleTouchEvents(): void;
			stopHandleTouchEvents(): void;
			/**
			 * Returns the touch of the finger that started the gesture, other fingers are ignored.
			 */
			getTrackedTouch(touches: TouchList | null | undefined): Touch | null;
			onTouchStart(event: TouchEvent): void;
			onDragStart(): void;
			onTouchMove(originalEvent: TouchEvent): void;
			emitMove(point: TouchPoint): void;
			refreshAfterScroll(): void;
			onTouchEnd(originalEvent: TouchEvent): void;
			resetGesture(): void;
		}
	}
}

type AdjustDropPreviewOptions = {
	x?: boolean;
	y?: boolean;
	force?: boolean;
	skipOffset?: boolean;
	transition?: boolean;
};

type SensorEventLike<T> = {
	data: T;
	preventDefault?: () => void;
};

type DragEndPointerData = Partial<BX.UI.DragAndDrop.DragEndSensorEventData> & Pick<BX.UI.DragAndDrop.DragEndSensorEventData, 'clientX' | 'clientY'>;

type TouchPoint = {
	clientX: number;
	clientY: number;
	originalEvent: TouchEvent;
};

declare class BaseEvent$1<DataType = Record<string, any>> extends BX.Event.BaseEvent<DataType> {
	data: DataType;
	constructor(data: DataType);
}

declare class DragStartSensorEvent extends BaseEvent$1<BX.UI.DragAndDrop.DragStartSensorEventData> {
}

export {};

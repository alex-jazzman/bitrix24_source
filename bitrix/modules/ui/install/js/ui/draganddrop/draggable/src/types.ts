import type Sensor from './sensor/sensor';

export type DraggableType = 'move' | 'clone' | 'drop-preview' | 'headless';

export type ElementsSource = HTMLElement | Array<HTMLElement> | NodeListOf<HTMLElement> | NodeList;

export type SensorClass = new (
	container: Array<HTMLElement>,
	options: SensorOptions,
) => Sensor;

export type DepthOptions = {
	property?: string,
	margin?: number,
};

export type AutoScrollOptions = {
	/** The maximum speed in pixels per second, 900 by default */
	maxSpeed?: number,
};

export type DraggableOffset = {
	x: number,
	y: number,
};

export type DraggableOptions = {
	container: ElementsSource,
	dropzone?: ElementsSource | null,
	draggable?: string,
	dragElement?: string,
	elementsPreventingDrag?: Array<string>,
	delay?: number,
	sensors?: Array<SensorClass>,
	transitionDuration?: number,
	context?: Window,
	offset?: {
		x?: number,
		y?: number,
	},
	type?: DraggableType | string,
	depth?: DepthOptions,
	/** Scrolls the scrollable elements and the window when the pointer is near their edges, off by default */
	autoScroll?: boolean | AutoScrollOptions,
};

export type NormalizedDraggableOptions = Omit<DraggableOptions, 'offset'> & {
	delay: number,
	sensors: Array<SensorClass>,
	draggable: string,
	dragElement: string,
	type: DraggableType | string,
	transitionDuration: number,
	context: Window,
	offset: DraggableOffset,
};

export type SensorOptions = {
	delay?: number,
	context: Window,
	dragElement?: string,
	elementsPreventingDrag?: Array<string>,
	dropzone?: ElementsSource | null,
	[key: string]: any,
};

export type Point = {
	x: number,
	y: number,
};

export type InsertType = 'before' | 'after';

export type DragBeforeStartEventData = {
	clientX: number,
	clientY: number,
	source: HTMLElement,
	sourceContainer: HTMLElement,
	originalSource: HTMLElement,
};

export type DragStartEventData = {
	clientX: number,
	clientY: number,
	pointerOffsetX: number,
	pointerOffsetY: number,
	draggable: HTMLElement,
	dropPreview: HTMLElement,
	source: HTMLElement,
	sourceIndex: number,
	sourceContainer: HTMLElement,
	sourceDepth: number,
	originalSource: HTMLElement,
};

export type DragMoveEventData = {
	clientX: number,
	clientY: number,
	offsetX: number,
	offsetY: number,
	pointerOffsetX: number,
	pointerOffsetY: number,
	draggable: HTMLElement,
	dropPreview: HTMLElement,
	source: HTMLElement,
	sourceIndex: number,
	sourceContainer: HTMLElement,
	originalSource: HTMLElement,
};

export type DragOverEventData = DragMoveEventData & {
	over: HTMLElement,
	originalOver: HTMLElement,
	overContainer: HTMLElement | null,
};

export type DragEnterEventData = DragMoveEventData & {
	enter: HTMLElement,
	enterContainer: HTMLElement | null,
};

export type DragOutEventData = DragMoveEventData & {
	out: HTMLElement,
	outContainer: HTMLElement | null,
};

export type DragOverContainerEventData = DragMoveEventData & {
	over: HTMLElement,
};

export type DragEnterContainerEventData = DragMoveEventData & {
	enter: HTMLElement,
};

export type DragOutContainerEventData = DragMoveEventData & {
	out: HTMLElement,
};

export type DragDropzoneEventData = DragMoveEventData & {
	dropzone: HTMLElement,
};

export type DragEndEventData = DragStartEventData & {
	end: HTMLElement | null,
	endContainer: HTMLElement | null,
};

export type DragDropEventData = DragStartEventData & {
	dropzone: HTMLElement,
};

export type DragStartSensorEventData = {
	clientX: number,
	clientY: number,
	originalSource: HTMLElement,
	originalEvent: MouseEvent | TouchEvent,
	sourceContainer: HTMLElement,
};

export type DragMoveSensorEventData = {
	clientX: number,
	clientY: number,
	originalSource: HTMLElement,
	sourceContainer: HTMLElement,
	over: HTMLElement | null,
	overContainer?: HTMLElement | null,
	originalEvent?: MouseEvent | TouchEvent,
};

export type DragEndSensorEventData = DragMoveSensorEventData;

export type DragDropSensorEventData = DragMoveSensorEventData & {
	dropzone: HTMLElement,
};

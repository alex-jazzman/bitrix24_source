/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	function isElementsSource(value) {
		return main_core.Type.isDomNode(value) || main_core.Type.isArray(value) || main_core.Type.isObjectLike(value) && main_core.Type.isArrayLike(value);
	}
	function normalizeElements(value) {
		if (main_core.Type.isDomNode(value)) {
			return [value];
		}
		if (!isElementsSource(value)) {
			return [];
		}
		return [...value].flat().filter(element => main_core.Type.isDomNode(element));
	}

	class Sensor extends main_core_events.EventEmitter {
		containers;
		dropzones;
		options;
		originalDragStartEvent = null;
		dragStartEvent = null;
		scrollAnimationFrameId = null;
		scrollRefreshScheduled = false;
		constructor(container, options) {
			super();
			this.setEventNamespace('BX.UI.DragAndDrop.Draggable.Sensor');
			this.containers = normalizeElements(container);
			this.dropzones = normalizeElements(options.dropzone);
			this.options = {
				delay: 0,
				...options
			};
			this.onScroll = this.onScroll.bind(this);
		}
		setOptions(options) {
			const isContextChanged = options.context !== this.options.context;
			if (isContextChanged) {
				this.disable();
			}
			this.options = {
				delay: 0,
				...options
			};
			if (isContextChanged) {
				this.enable();
			}
		}
		getDocument() {
			return this.options.context.document;
		}
		addContainer(...containers) {
			this.containers = [...this.containers, ...containers];
		}
		removeContainer(...containers) {
			this.containers = this.containers.filter(container => {
				return !containers.includes(container);
			});
		}
		getContainerByChild(childElement) {
			return this.containers.find(container => {
				return container.contains(childElement);
			});
		}
		addDropzone(...dropzones) {
			this.dropzones = [...this.dropzones, ...dropzones];
		}
		removeDropzone(...dropzones) {
			this.dropzones = this.dropzones.filter(dropzone => {
				return !dropzones.includes(dropzone);
			});
		}
		getDropzoneByChild(childElement) {
			return this.dropzones.find(dropzone => {
				return dropzone.contains(childElement);
			});
		}
		getElementFromPoint(x, y) {
			return this.getDocument().elementFromPoint(x, y);
		}
		preventDefaultEventAction(event) {
			if (event.cancelable) {
				event.preventDefault();
			}
		}
		isDragging() {
			return Boolean(this.dragStartEvent && !this.dragStartEvent.isDefaultPrevented());
		}
		enable() {
			return this;
		}
		disable() {
			return this;
		}
		startHandleScroll() {
			main_core.Event.bind(this.getDocument(), 'scroll', this.onScroll, {
				capture: true
			});
			main_core.Event.bind(this.options.context, 'scroll', this.onScroll, {
				capture: true
			});
		}
		stopHandleScroll() {
			main_core.Event.unbind(this.getDocument(), 'scroll', this.onScroll, {
				capture: true
			});
			main_core.Event.unbind(this.options.context, 'scroll', this.onScroll, {
				capture: true
			});
			this.cancelScrollRefresh();
		}
		cancelScrollRefresh() {
			if (this.scrollAnimationFrameId !== null) {
				this.options.context.cancelAnimationFrame(this.scrollAnimationFrameId);
			}
			this.scrollAnimationFrameId = null;
			this.scrollRefreshScheduled = false;
		}
		onScroll() {
			if (!this.isDragging() || this.scrollRefreshScheduled) {
				return;
			}
			this.scrollRefreshScheduled = true;
			this.scrollAnimationFrameId = this.options.context.requestAnimationFrame(() => {
				this.scrollAnimationFrameId = null;
				this.scrollRefreshScheduled = false;
				if (this.isDragging()) {
					this.refreshAfterScroll();
				}
			});
		}
		refreshAfterScroll() {}
		getDragElementByChild(child) {
			if (child) {
				const {
					dragElement,
					elementsPreventingDrag
				} = this.options;
				if ((elementsPreventingDrag ?? []).some(selector => child.closest(selector))) {
					return null;
				}
				return child.closest(dragElement) || null;
			}
			return null;
		}
	}

	class BaseEvent extends main_core_events.BaseEvent {
		constructor(data) {
			super({
				data
			});
		}
	}

	class DragStartSensorEvent extends BaseEvent {}

	class DragMoveSensorEvent extends BaseEvent {}

	class DragEndSensorEvent extends BaseEvent {}

	class DragDropSensorEvent extends BaseEvent {}

	class MouseSensor extends Sensor {
		mousedownTimeoutId;
		lastMouseMoveEvent;
		constructor(container, options) {
			super(container, options);
			this.mousedownTimeoutId = null;
			this.lastMouseMoveEvent = null;
			this.onMouseDown = this.onMouseDown.bind(this);
			this.onMouseMove = this.onMouseMove.bind(this);
			this.onMouseUp = this.onMouseUp.bind(this);
			this.onDragStart = this.onDragStart.bind(this);
		}
		enable() {
			main_core.Event.bind(this.getDocument(), 'mousedown', this.onMouseDown, {
				capture: true
			});
		}
		disable() {
			const wasDragging = this.isDragging();
			main_core.Event.unbind(this.getDocument(), 'mousedown', this.onMouseDown, {
				capture: true
			});
			if (this.mousedownTimeoutId !== null) {
				clearTimeout(this.mousedownTimeoutId);
				this.mousedownTimeoutId = null;
			}
			this.stopHandleMouseUp();
			this.stopPreventNativeDragAndDrop();
			this.stopPreventContextMenu();
			this.stopHandleMouseMove();
			this.originalDragStartEvent = null;
			this.dragStartEvent = null;
			if (wasDragging) {
				this.emit('drag:cancel');
			}
		}
		startHandleMouseUp() {
			main_core.Event.bind(this.getDocument(), 'mouseup', this.onMouseUp);
		}
		stopHandleMouseUp() {
			main_core.Event.unbind(this.getDocument(), 'mouseup', this.onMouseUp);
		}
		startHandleMouseMove() {
			main_core.Event.bind(this.getDocument(), 'mousemove', this.onMouseMove);
			this.startHandleScroll();
		}
		stopHandleMouseMove() {
			main_core.Event.unbind(this.getDocument(), 'mousemove', this.onMouseMove);
			this.stopHandleScroll();
			this.lastMouseMoveEvent = null;
		}
		refreshAfterScroll() {
			if (this.lastMouseMoveEvent) {
				this.onMouseMove(this.lastMouseMoveEvent);
			}
		}
		flushScrollRefresh(originalEvent) {
			if (!this.scrollRefreshScheduled) {
				return;
			}
			this.cancelScrollRefresh();
			this.onMouseMove(originalEvent);
		}
		startPreventContextMenu() {
			main_core.Event.bind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, {
				capture: true
			});
		}
		stopPreventContextMenu() {
			main_core.Event.unbind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, {
				capture: true
			});
		}
		startPreventNativeDragAndDrop() {
			main_core.Event.bind(this.getDocument(), 'dragstart', this.preventDefaultEventAction);
		}
		stopPreventNativeDragAndDrop() {
			main_core.Event.unbind(this.getDocument(), 'dragstart', this.preventDefaultEventAction);
		}
		onMouseDown(event) {
			if (event.button !== 0) {
				return;
			}
			if (this.isDragging()) {
				this.onMouseUp(event);
			}
			if (!event.ctrlKey && !event.metaKey) {
				this.originalDragStartEvent = event;
				const target = event.target;
				const container = this.getContainerByChild(target);
				if (container) {
					const dragElement = this.getDragElementByChild(target);
					if (dragElement) {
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
		onDragStart() {
			const originalDragStartEvent = this.originalDragStartEvent;
			const originalSource = originalDragStartEvent.target;
			const sourceContainer = this.getContainerByChild(originalSource);
			this.dragStartEvent = new DragStartSensorEvent({
				clientX: originalDragStartEvent.clientX,
				clientY: originalDragStartEvent.clientY,
				originalSource,
				originalEvent: originalDragStartEvent,
				sourceContainer
			});
			this.emit('drag:start', this.dragStartEvent);
			if (this.isDragging()) {
				this.lastMouseMoveEvent = originalDragStartEvent;
				this.startPreventContextMenu();
				this.startHandleMouseMove();
			}
		}
		onMouseMove(originalEvent) {
			if (this.isDragging()) {
				this.lastMouseMoveEvent = originalEvent;
				const {
					clientX,
					clientY
				} = originalEvent;
				const over = this.getElementFromPoint(clientX, clientY);
				const overContainer = this.getContainerByChild(over);
				const {
					originalSource,
					sourceContainer
				} = this.dragStartEvent.data;
				const dragMoveEvent = new DragMoveSensorEvent({
					clientX,
					clientY,
					originalSource,
					sourceContainer,
					over,
					overContainer,
					originalEvent
				});
				this.emit('drag:move', dragMoveEvent);
			}
		}
		onMouseUp(originalEvent) {
			if (this.mousedownTimeoutId !== null) {
				clearTimeout(this.mousedownTimeoutId);
				this.mousedownTimeoutId = null;
			}
			this.flushScrollRefresh(originalEvent);
			this.stopHandleMouseUp();
			this.stopPreventNativeDragAndDrop();
			if (this.isDragging()) {
				const {
					clientX,
					clientY
				} = originalEvent;
				const over = this.getElementFromPoint(clientX, clientY);
				const overContainer = this.getContainerByChild(over);
				const {
					originalSource,
					sourceContainer
				} = this.dragStartEvent.data;
				const dragEndEvent = new DragEndSensorEvent({
					clientX,
					clientY,
					originalSource,
					sourceContainer,
					over,
					overContainer,
					originalEvent
				});
				this.emit('drag:end', dragEndEvent);
				if (!dragEndEvent.isDefaultPrevented()) {
					const dropzone = this.getDropzoneByChild(over);
					if (dropzone) {
						const dragDropEvent = new DragDropSensorEvent({
							clientX,
							clientY,
							originalSource,
							sourceContainer,
							over,
							overContainer,
							originalEvent,
							dropzone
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

	class TouchSensor extends Sensor {
		tapTimeoutId;
		touchMoved;
		touchIdentifier = null;
		lastTouchPoint = null;
		constructor(container, options) {
			super(container, options);
			this.tapTimeoutId = null;
			this.touchMoved = false;
			this.onTouchStart = this.onTouchStart.bind(this);
			this.onTouchEnd = this.onTouchEnd.bind(this);
			this.onTouchMove = this.onTouchMove.bind(this);
			this.onDragStart = this.onDragStart.bind(this);
		}
		enable() {
			main_core.Event.bind(this.getDocument(), 'touchstart', this.onTouchStart);
		}
		disable() {
			const wasDragging = this.isDragging();
			main_core.Event.unbind(this.getDocument(), 'touchstart', this.onTouchStart);
			this.resetGesture();
			if (wasDragging) {
				this.emit('drag:cancel');
			}
		}
		isTouchMoved() {
			return this.touchMoved;
		}
		startPreventContextMenu() {
			main_core.Event.bind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, {
				capture: true
			});
		}
		stopPreventContextMenu() {
			main_core.Event.unbind(this.getDocument(), 'contextmenu', this.preventDefaultEventAction, {
				capture: true
			});
		}
		startHandleTouchEvents() {
			main_core.Event.bind(this.getDocument(), 'touchmove', this.onTouchMove, {
				passive: false
			});
			main_core.Event.bind(this.getDocument(), 'touchend', this.onTouchEnd);
			main_core.Event.bind(this.getDocument(), 'touchcancel', this.onTouchEnd);
		}
		stopHandleTouchEvents() {
			main_core.Event.unbind(this.getDocument(), 'touchmove', this.onTouchMove);
			main_core.Event.unbind(this.getDocument(), 'touchend', this.onTouchEnd);
			main_core.Event.unbind(this.getDocument(), 'touchcancel', this.onTouchEnd);
		}
		getTrackedTouch(touches) {
			if (!touches || touches.length === 0) {
				return null;
			}
			if (this.touchIdentifier === null) {
				return touches[0];
			}
			return [...touches].find(touch => touch.identifier === this.touchIdentifier) ?? null;
		}
		onTouchStart(event) {
			if (this.originalDragStartEvent !== null) {
				return;
			}
			const target = event.target;
			const container = this.getContainerByChild(target);
			if (container) {
				const dragElement = this.getDragElementByChild(target);
				if (dragElement) {
					this.originalDragStartEvent = event;
					this.touchIdentifier = event.changedTouches?.[0]?.identifier ?? null;
					this.startHandleTouchEvents();
					this.startPreventContextMenu();
					this.tapTimeoutId = setTimeout(() => {
						this.tapTimeoutId = null;
						if (!this.isTouchMoved()) {
							this.onDragStart();
						}
					}, this.options.delay);
				}
			}
		}
		onDragStart() {
			const originalDragStartEvent = this.originalDragStartEvent;
			const touch = this.getTrackedTouch(originalDragStartEvent.changedTouches) ?? this.getTrackedTouch(originalDragStartEvent.touches);
			const originalSource = originalDragStartEvent.target;
			const sourceContainer = this.getContainerByChild(originalSource);
			this.dragStartEvent = new DragStartSensorEvent({
				clientX: touch.clientX,
				clientY: touch.clientY,
				originalSource,
				originalEvent: originalDragStartEvent,
				sourceContainer
			});
			this.emit('drag:start', this.dragStartEvent);
			if (this.isDragging()) {
				this.lastTouchPoint = {
					clientX: touch.clientX,
					clientY: touch.clientY,
					originalEvent: originalDragStartEvent
				};
				this.startHandleScroll();
			}
		}
		onTouchMove(originalEvent) {
			const touch = this.getTrackedTouch(originalEvent.changedTouches);
			if (touch === null) {
				return;
			}
			if (this.tapTimeoutId !== null && !this.options.delay) {
				clearTimeout(this.tapTimeoutId);
				this.tapTimeoutId = null;
				this.onDragStart();
			}
			this.touchMoved = true;
			if (this.isDragging()) {
				this.preventDefaultEventAction(originalEvent);
				this.emitMove({
					clientX: touch.clientX,
					clientY: touch.clientY,
					originalEvent
				});
			}
		}
		emitMove(point) {
			this.lastTouchPoint = point;
			const {
				clientX,
				clientY,
				originalEvent
			} = point;
			const over = this.getElementFromPoint(clientX, clientY);
			const overContainer = this.getContainerByChild(over);
			const {
				originalSource,
				sourceContainer
			} = this.dragStartEvent.data;
			const dragMoveEvent = new DragMoveSensorEvent({
				clientX,
				clientY,
				originalSource,
				sourceContainer,
				over,
				overContainer,
				originalEvent
			});
			this.emit('drag:move', dragMoveEvent);
		}
		refreshAfterScroll() {
			if (this.lastTouchPoint) {
				this.emitMove(this.lastTouchPoint);
			}
		}
		onTouchEnd(originalEvent) {
			const touch = this.getTrackedTouch(originalEvent.changedTouches);
			if (touch === null) {
				return;
			}
			if (this.isDragging()) {
				const {
					clientX,
					clientY
				} = touch;
				if (this.scrollRefreshScheduled) {
					this.cancelScrollRefresh();
					this.emitMove({
						clientX,
						clientY,
						originalEvent
					});
				}
				const over = this.getElementFromPoint(clientX, clientY);
				const overContainer = this.getContainerByChild(over);
				const {
					originalSource,
					sourceContainer
				} = this.dragStartEvent.data;
				const dragEndEvent = new DragEndSensorEvent({
					clientX,
					clientY,
					originalSource,
					sourceContainer,
					over,
					overContainer,
					originalEvent
				});
				this.emit('drag:end', dragEndEvent);
				if (!dragEndEvent.isDefaultPrevented()) {
					const dropzone = this.getDropzoneByChild(over);
					if (dropzone) {
						const dragDropEvent = new DragDropSensorEvent({
							clientX,
							clientY,
							originalSource,
							sourceContainer,
							over,
							overContainer,
							originalEvent,
							dropzone
						});
						this.emit('drag:drop', dragDropEvent);
					}
				}
			}
			this.resetGesture();
		}
		resetGesture() {
			if (this.tapTimeoutId !== null) {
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

	class DragBeforeStartEvent extends BaseEvent {}

	class DragStartEvent extends BaseEvent {}

	class DragMoveEvent extends BaseEvent {}

	class DragOverEvent extends BaseEvent {}

	class DragOverContainerEvent extends BaseEvent {}

	class DragEnterEvent extends BaseEvent {}

	class DragEnterContainerEvent extends BaseEvent {}

	class DragOutEvent extends BaseEvent {}

	class DragOutContainerEvent extends BaseEvent {}

	class DragEndEvent extends BaseEvent {}

	class DragOverDropzoneEvent extends BaseEvent {}

	class DragEnterDropzoneEvent extends BaseEvent {}

	class DragOutDropzoneEvent extends BaseEvent {}

	class DragDropEvent extends BaseEvent {}

	const VERTICAL = {
		start: 'top',
		end: 'bottom',
		size: 'height',
		point: 'clientY',
		scroll: 'scrollTop',
		clientSize: 'clientHeight',
		scrollSize: 'scrollHeight',
		overflow: 'overflowY'
	};
	const HORIZONTAL = {
		start: 'left',
		end: 'right',
		size: 'width',
		point: 'clientX',
		scroll: 'scrollLeft',
		clientSize: 'clientWidth',
		scrollSize: 'scrollWidth',
		overflow: 'overflowX'
	};
	const EDGE_ZONE_PERCENTAGE = 0.25;
	const EDGE_ZONE_MAX_SIZE = 180;
	const MAX_SPEED_PERCENTAGE_OF_ZONE = 0.5;
	const TIME_DAMPENING_DURATION = 400;
	const DEFAULT_MAX_SPEED = 900;
	const FRAME_DURATION = 1000 / 60;
	const MAX_FRAME_DURATION = 100;
	const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'overlay']);
	const HIDDEN_OVERFLOW = new Set(['hidden', 'clip']);
	class AutoScroller {
		#context;
		#maxSpeed;
		#pointer = null;
		#over = null;
		#frameId = null;
		#lastFrameTime = null;
		#engagements = new Map();
		#intents = new Set();
		#styleCache = new Map();
		constructor(context, options = {}) {
			this.#context = context;
			this.#maxSpeed = options.maxSpeed && options.maxSpeed > 0 ? options.maxSpeed : DEFAULT_MAX_SPEED;
			this.onFrame = this.onFrame.bind(this);
		}
		update(clientX, clientY, over) {
			if (this.#pointer !== null) {
				this.#addIntent(HORIZONTAL, clientX - this.#pointer.clientX);
				this.#addIntent(VERTICAL, clientY - this.#pointer.clientY);
			}
			this.#pointer = {
				clientX,
				clientY
			};
			this.#over = over;
			if (this.#frameId === null) {
				this.#frameId = this.#context.requestAnimationFrame(this.onFrame);
			}
		}
		stop() {
			if (this.#frameId !== null) {
				this.#context.cancelAnimationFrame(this.#frameId);
			}
			this.#frameId = null;
			this.#lastFrameTime = null;
			this.#pointer = null;
			this.#over = null;
			this.#engagements.clear();
			this.#intents.clear();
			this.#styleCache.clear();
		}
		#addIntent(axis, delta) {
			if (delta < 0) {
				this.#intents.add(axis.start);
			} else if (delta > 0) {
				this.#intents.add(axis.end);
			}
		}
		onFrame(time) {
			this.#frameId = null;
			const pointer = this.#pointer;
			if (pointer === null) {
				return;
			}
			const elapsed = this.#lastFrameTime === null ? FRAME_DURATION : Math.min(Math.max(time - this.#lastFrameTime, 0), MAX_FRAME_DURATION);
			this.#lastFrameTime = time;
			const maxDistance = this.#maxSpeed / 1000 * elapsed;
			const engaged = new Set();
			const claimedAxes = new Set();
			this.#getScrollers().forEach(scroller => {
				const edges = this.#getEdges(scroller);
				if (!isInside(pointer, edges)) {
					return;
				}
				const speeds = [VERTICAL, HORIZONTAL].filter(axis => !claimedAxes.has(axis) && this.#canScrollAxis(scroller, axis)).map(axis => [axis, this.#getSpeed(scroller, edges, pointer, axis)]).filter(([, speed]) => speed !== 0);
				if (speeds.length === 0) {
					return;
				}
				engaged.add(scroller);
				if (!this.#engagements.has(scroller)) {
					this.#engagements.set(scroller, {
						time,
						remainders: new Map()
					});
				}
				const engagement = this.#engagements.get(scroller);
				const timeDampening = Math.min((time - engagement.time) / TIME_DAMPENING_DURATION, 1);
				speeds.forEach(([axis, speed]) => {
					claimedAxes.add(axis);
					const distance = (engagement.remainders.get(axis) ?? 0) + speed * timeDampening * maxDistance;
					const step = Math.trunc(distance);
					engagement.remainders.set(axis, distance - step);
					if (step !== 0) {
						scroller[axis.scroll] += step;
					}
				});
			});
			[...this.#engagements.keys()].forEach(scroller => {
				if (!engaged.has(scroller)) {
					this.#engagements.delete(scroller);
				}
			});
			if (engaged.size > 0) {
				this.#frameId = this.#context.requestAnimationFrame(this.onFrame);
			} else {
				this.#lastFrameTime = null;
			}
		}
		#getScrollers() {
			const document = this.#context.document;
			const root = document.scrollingElement ?? document.documentElement;
			const scrollers = [];
			let element = main_core.Type.isElementNode(this.#over) ? this.#over : null;
			while (element && element !== root && element !== document.body) {
				if (this.#isScrollable(element, VERTICAL) || this.#isScrollable(element, HORIZONTAL)) {
					scrollers.push(element);
				}
				element = element.parentElement;
			}
			scrollers.push(root);
			return scrollers;
		}
		#getStyle(element) {
			let style = this.#styleCache.get(element);
			if (!style) {
				style = this.#context.getComputedStyle(element);
				this.#styleCache.set(element, style);
			}
			return style;
		}
		#isRoot(element) {
			const document = this.#context.document;
			return element === (document.scrollingElement ?? document.documentElement);
		}
		#isScrollable(element, axis) {
			return SCROLLABLE_OVERFLOW.has(this.#getStyle(element)[axis.overflow]) && element[axis.scrollSize] > element[axis.clientSize];
		}
		#canScrollAxis(scroller, axis) {
			if (!this.#isRoot(scroller)) {
				return this.#isScrollable(scroller, axis);
			}
			const document = this.#context.document;
			const rootOverflow = this.#getStyle(document.documentElement)[axis.overflow];
			const overflow = rootOverflow === 'visible' && document.body ? this.#getStyle(document.body)[axis.overflow] : rootOverflow;
			return !HIDDEN_OVERFLOW.has(overflow) && scroller[axis.scrollSize] > scroller[axis.clientSize];
		}
		#getEdges(scroller) {
			if (this.#isRoot(scroller)) {
				const width = this.#context.innerWidth;
				const height = this.#context.innerHeight;
				return {
					top: 0,
					left: 0,
					bottom: height,
					right: width,
					width,
					height
				};
			}
			return scroller.getBoundingClientRect();
		}
		#getSpeed(scroller, edges, pointer, axis) {
			const zone = Math.min(edges[axis.size] * EDGE_ZONE_PERCENTAGE, EDGE_ZONE_MAX_SIZE);
			const fullSpeedZone = zone * MAX_SPEED_PERCENTAGE_OF_ZONE;
			const position = pointer[axis.point];
			const toStart = position - edges[axis.start];
			const toEnd = edges[axis.end] - position;
			const getShare = distance => {
				return Math.min((zone - distance) / (zone - fullSpeedZone), 1);
			};
			if (toStart < zone && this.#intents.has(axis.start) && scroller[axis.scroll] > 0) {
				return -getShare(toStart);
			}
			const maxScrollPosition = scroller[axis.scrollSize] - scroller[axis.clientSize];
			if (toEnd < zone && this.#intents.has(axis.end) && scroller[axis.scroll] < maxScrollPosition - 1) {
				return getShare(toEnd);
			}
			return 0;
		}
	}
	function isInside(pointer, edges) {
		return pointer.clientX >= edges.left && pointer.clientX <= edges.right && pointer.clientY >= edges.top && pointer.clientY <= edges.bottom;
	}

	function cloneElement(element) {
		const clone = main_core.Runtime.clone(element);
		const radios = clone.matches('input[type="radio"][name]') ? [clone] : [...clone.querySelectorAll('input[type="radio"][name]')];
		radios.forEach(radio => {
			radio.removeAttribute('name');
		});
		return clone;
	}

	const defaultSensors = [MouseSensor, TouchSensor];
	const defaultOptions = {
		delay: 0,
		sensors: [],
		draggable: '.ui-draggable--item',
		type: 'move',
		transitionDuration: 150,
		dropzone: [],
		context: window,
		offset: {
			x: 0,
			y: 0
		},
		autoScroll: false
	};
	class Draggable extends main_core_events.EventEmitter {
		static MOVE = 'move';
		static CLONE = 'clone';
		static DROP_PREVIEW = 'drop-preview';
		static HEADLESS = 'headless';
		#options = {
			...defaultOptions
		};
		#containers = [];
		#dropzones = [];
		#sensors = [];
		#containerElementsCache = new Map();
		#finishedDragStartEvent = null;
		#stopMoveTimeoutId = null;
		#autoScroller = null;
		cache = new main_core.Cache.MemoryCache();
		dragStartEvent = null;
		moveAnimationFrameIds = new Set();
		childrenElements = [];
		currentDepth = null;
		lastOver = null;
		lastOverContainer = null;
		lastOverDropzone = null;
		insertType = null;
		insertElement = null;
		stopMove = false;
		constructor(options) {
			super();
			this.setEventNamespace('BX.UI.DragAndDrop.Draggable');
			this.onDragStart = this.onDragStart.bind(this);
			this.onDragMove = this.onDragMove.bind(this);
			this.onDragEnd = this.onDragEnd.bind(this);
			this.onDragDrop = this.onDragDrop.bind(this);
			this.onDragCancel = this.onDragCancel.bind(this);
			if (!isElementsSource(options.container)) {
				throw new Error('Option container not a HTMLElement, Array of HTMLElement or NodeList');
			}
			this.addContainer(...normalizeElements(options.container));
			this.addDropzone(...normalizeElements(options.dropzone));
			this.setOptions({
				...this.getOptions(),
				...options
			});
			const {
				sensors
			} = this.getOptions();
			this.addSensor(...defaultSensors, ...sensors);
		}
		getDocument() {
			return this.getOptions().context.document;
		}
		getOptions() {
			return this.#options;
		}
		setOptions(options) {
			this.#options = {
				...options
			};
			if (!main_core.Type.isString(this.#options.dragElement)) {
				this.#options.dragElement = this.#options.draggable;
			}
			if (!main_core.Type.isPlainObject(this.#options.offset)) {
				this.#options.offset = {
					x: 0,
					y: 0
				};
			}
			if (!main_core.Type.isNumber(this.#options.offset.x)) {
				this.#options.offset.x = 0;
			}
			if (!main_core.Type.isNumber(this.#options.offset.y)) {
				this.#options.offset.y = 0;
			}
			this.invalidateCache();
			this.getSensors().forEach(sensor => {
				sensor.setOptions(this.#getSensorOptions());
			});
		}
		#getSensorOptions() {
			return {
				...this.getOptions(),
				dropzone: this.getDropzones()
			};
		}
		isDragging() {
			return Boolean(this.dragStartEvent && !this.dragStartEvent.isDefaultPrevented());
		}
		getSensors() {
			return this.#sensors;
		}
		addSensor(...sensors) {
			const initializedSensors = sensors.map(CurrentSensor => {
				const instance = new CurrentSensor(this.getContainers(), this.#getSensorOptions());
				instance.subscribe('drag:start', this.onDragStart);
				instance.subscribe('drag:move', this.onDragMove);
				instance.subscribe('drag:end', this.onDragEnd);
				instance.subscribe('drag:drop', this.onDragDrop);
				instance.subscribe('drag:cancel', this.onDragCancel);
				instance.enable();
				return instance;
			});
			this.#sensors = [...this.getSensors(), ...initializedSensors];
		}
		destroy() {
			this.removeSensor(...this.getSensors());
			this.#cancelDrag();
			this.#finishedDragStartEvent = null;
		}
		removeSensor(...sensors) {
			const removedSensors = this.getSensors().filter(sensor => {
				return sensors.includes(sensor);
			});
			removedSensors.forEach(sensor => {
				sensor.disable();
				sensor.unsubscribe('drag:start', this.onDragStart);
				sensor.unsubscribe('drag:move', this.onDragMove);
				sensor.unsubscribe('drag:end', this.onDragEnd);
				sensor.unsubscribe('drag:drop', this.onDragDrop);
				sensor.unsubscribe('drag:cancel', this.onDragCancel);
			});
			this.#sensors = this.getSensors().filter(sensor => {
				return !removedSensors.includes(sensor);
			});
		}
		getContainers() {
			return this.#containers;
		}
		getContainerByChild(childElement) {
			return this.getContainers().find(container => {
				return container.contains(childElement);
			});
		}
		addContainer(...containers) {
			this.#containers = [...this.getContainers(), ...containers];
			this.#containers.forEach(container => {
				main_core.Dom.addClass(container, 'ui-draggable--container');
			});
			this.getSensors().forEach(sensor => {
				sensor.addContainer(...containers);
			});
			this.invalidateContainersCache();
		}
		removeContainer(...containers) {
			this.#containers = this.getContainers().filter(container => {
				return !containers.includes(container);
			});
			this.getSensors().forEach(sensor => {
				sensor.removeContainer(...containers);
			});
			this.invalidateContainersCache();
		}
		getDropzones() {
			return this.#dropzones;
		}
		getDropzoneByChild(childElement) {
			return this.getDropzones().find(dropzone => {
				return dropzone.contains(childElement);
			});
		}
		addDropzone(...dropzones) {
			this.#dropzones = [...this.getDropzones(), ...dropzones];
			this.#dropzones.forEach(dropzone => {
				main_core.Dom.addClass(dropzone, 'ui-draggable--dropzone');
			});
			this.getSensors().forEach(sensor => {
				sensor.addDropzone(...dropzones);
			});
		}
		removeDropzone(...dropzones) {
			this.#dropzones = this.getDropzones().filter(dropzone => {
				return !dropzones.includes(dropzone);
			});
			this.getSensors().forEach(sensor => {
				sensor.removeDropzone(...dropzones);
			});
		}
		getDraggableElements() {
			return this.cache.remember('draggableElements', () => {
				return this.getContainers().reduce((acc, container) => {
					return [...acc, ...this.getDraggableElementsOfContainer(container)];
				}, []);
			});
		}
		getDraggableElementsOfContainer(container) {
			const cachedElements = this.#containerElementsCache.get(container);
			if (cachedElements) {
				return cachedElements;
			}
			const draggableSelector = this.getOptions().draggable;
			const notDraggable = ':not(.ui-draggable--draggable)';
			const notDropPreview = ':not(.ui-draggable--drop-preview)';
			const filter = `${notDraggable}${notDropPreview}`;
			const selector = `${draggableSelector}${filter}`;
			const elements = [...container.querySelectorAll(selector)].filter(element => {
				return element.parentElement === container;
			});
			this.#containerElementsCache.set(container, elements);
			return elements;
		}
		getLastDraggableElementOfContainer(container) {
			const draggableElements = this.getDraggableElementsOfContainer(container);
			return draggableElements[draggableElements.length - 1] || null;
		}
		getElementIndex(element) {
			return this.getDraggableElements().indexOf(element);
		}
		getDropPreview() {
			return this.cache.remember('dropPreview', () => {
				const {
					type
				} = this.getOptions();
				const source = this.getSource();
				if (source === null) {
					return main_core.Tag.render`<div></div>`;
				}
				const sourceRect = this.getSourceClientRect();
				let dropPreview = null;
				if (type === Draggable.CLONE) {
					dropPreview = cloneElement(source);
					main_core.Dom.addClass(dropPreview, 'ui-draggable--drop-preview-clone');
				} else {
					dropPreview = main_core.Tag.render`<div></div>`;
				}
				main_core.Dom.addClass(dropPreview, 'ui-draggable--drop-preview');
				main_core.Dom.style(dropPreview, {
					width: `${sourceRect.width}px`,
					height: `${sourceRect.height}px`
				});
				return dropPreview;
			});
		}
		move(element, {
			x = 0,
			y = 0
		}) {
			const {
				transitionDuration
			} = this.getOptions();
			this.#requestFrame(() => {
				main_core.Dom.style(element, {
					transform: `translate3d(${x}px, ${y}px, 0px)`,
					transition: `all ${transitionDuration}ms ease 0s`
				});
			});
		}
		#requestFrame(callback) {
			const {
				context
			} = this.getOptions();
			let animationFrameId = null;
			let animationFrameProcessed = false;
			animationFrameId = context.requestAnimationFrame(() => {
				animationFrameProcessed = true;
				if (animationFrameId !== null) {
					this.moveAnimationFrameIds.delete(animationFrameId);
				}
				callback();
			});
			if (!animationFrameProcessed) {
				this.moveAnimationFrameIds.add(animationFrameId);
			}
		}
		cancelPendingMoves() {
			const {
				context
			} = this.getOptions();
			this.moveAnimationFrameIds.forEach(animationFrameId => {
				context.cancelAnimationFrame(animationFrameId);
			});
			this.moveAnimationFrameIds.clear();
		}
		setSource(element) {
			this.cache.set('source', element || null);
		}
		getSource() {
			return this.cache.get('source') || null;
		}
		getSourceClientRect() {
			return this.cache.remember('sourceClientRect', () => {
				return this.cache.get('source').getBoundingClientRect();
			});
		}
		adjustDropPreview(target, options = {}) {
			const {
				x = false,
				y = false,
				force = true,
				skipOffset = false,
				transition = true
			} = options;
			const dropPreview = this.getDropPreview();
			const targetRect = this.#getPositionInParent(target);
			const dropPreviewRect = this.#getPositionInParent(dropPreview);
			let offset = 0;
			if (dropPreviewRect.height !== 0 && !skipOffset) {
				if (targetRect.height > dropPreviewRect.height) {
					if (targetRect.top > dropPreviewRect.top) {
						offset = targetRect.height - dropPreviewRect.height;
					}
				} else if (targetRect.top > dropPreviewRect.top) {
					offset = -Math.abs(targetRect.height - dropPreviewRect.height);
				}
			}
			const {
				transitionDuration
			} = this.getOptions();
			const adjustPosition = () => {
				const style = {
					transition: transition ? `all ${transitionDuration}ms ease 0ms` : 'none'
				};
				if (y) {
					style.top = `${targetRect.top + offset}px`;
				}
				if (x) {
					style.left = `${targetRect.left}px`;
				}
				main_core.Dom.style(dropPreview, style);
			};
			if (force) {
				adjustPosition();
			} else {
				this.#requestFrame(adjustPosition);
			}
		}
		#getPositionInParent(element) {
			const parent = element.parentElement;
			if (parent === null) {
				return new DOMRect();
			}
			const rect = main_core.Dom.getRelativePosition(element, parent);
			return new DOMRect(rect.x + parent.scrollLeft, rect.y + parent.scrollTop, rect.width, rect.height);
		}
		showDropPreviewAfter(element) {
			const elementRect = this.#getPositionInParent(element);
			const marginBottom = main_core.Text.toNumber(main_core.Dom.style(element, 'margin-bottom'));
			const marginTop = main_core.Text.toNumber(main_core.Dom.style(element, 'margin-top'));
			const bottom = elementRect.bottom + marginBottom + marginTop;
			const {
				transitionDuration
			} = this.getOptions();
			this.#requestFrame(() => {
				main_core.Dom.style(this.getDropPreview(), {
					top: `${bottom}px`,
					transition: `all ${transitionDuration}ms ease 0s`
				});
			});
		}
		pushDraggableElementToContainer(element, container) {
			const lastDraggableElement = this.getLastDraggableElementOfContainer(container);
			if (lastDraggableElement) {
				main_core.Dom.insertAfter(element, lastDraggableElement);
			} else {
				main_core.Dom.append(element, container);
			}
			this.invalidateContainersCache();
		}
		resetDraggableElementsPosition(container, {
			transition = true
		} = {}) {
			const draggableElements = container ? this.getDraggableElementsOfContainer(container) : this.getDraggableElements();
			draggableElements.forEach(element => {
				main_core.Dom.style(element, 'transform', null);
				if (!transition) {
					main_core.Dom.style(element, 'transition', 'none');
				}
			});
		}
		resetDraggableElementsTransition(container) {
			const draggableElements = container ? this.getDraggableElementsOfContainer(container) : this.getDraggableElements();
			draggableElements.forEach(element => {
				main_core.Dom.style(element, 'transition', null);
			});
		}
		getSortOffsetY() {
			return this.cache.remember('sortOffsetY', () => {
				const source = this.getSource();
				const sourceRect = this.getSourceClientRect();
				const marginTop = main_core.Text.toNumber(main_core.Dom.style(source, 'margin-top'));
				const marginBottom = main_core.Text.toNumber(main_core.Dom.style(source, 'margin-bottom'));
				return Math.round(sourceRect.height + (marginTop + marginBottom));
			});
		}
		getSortOffsetX() {
			return this.cache.remember('sortOffsetX', () => {
				const source = this.getSource();
				const sourceRect = this.getSourceClientRect();
				const marginLeft = main_core.Text.toNumber(main_core.Dom.style(source, 'margin-left'));
				const marginRight = main_core.Text.toNumber(main_core.Dom.style(source, 'margin-right'));
				return sourceRect.width + (marginLeft + marginRight);
			});
		}
		getElementMiddlePoint(element) {
			const elementRect = element.getBoundingClientRect();
			return {
				x: elementRect.left + elementRect.width / 2,
				y: elementRect.top + elementRect.height / 2
			};
		}
		getDraggableElementByChild(child) {
			return child.closest(this.getOptions().draggable);
		}
		splitDraggableElementsListByPoint(container, point) {
			let useRect = true;
			return this.getDraggableElementsOfContainer(container).reduce((acc, element) => {
				if (useRect) {
					const elementMiddlePoint = this.getElementMiddlePoint(element);
					if (elementMiddlePoint.y < point.y) {
						acc[0].push(element);
					} else {
						acc[1].push(element);
						useRect = false;
					}
				} else {
					acc[1].push(element);
				}
				return acc;
			}, [[], []]);
		}
		invalidateContainersCache() {
			this.cache.delete('draggableElements');
			this.#containerElementsCache.clear();
		}
		invalidateCache() {
			this.cache.delete('source');
			this.cache.delete('sourceClientRect');
			this.cache.delete('dropPreview');
			this.cache.delete('sortOffsetY');
			this.cache.delete('sortOffsetX');
			this.cache.delete('sourceLeftOffset');
			this.cache.delete('sourceLeftMargin');
			this.invalidateContainersCache();
		}
		isDepthEditorEnabled() {
			const {
				depth,
				type
			} = this.getOptions();
			return main_core.Type.isPlainObject(depth) && (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE);
		}
		getDepthProperty() {
			const depth = this.getOptions().depth;
			return depth.property || 'margin-left';
		}
		getDepthMargin() {
			const depth = this.getOptions().depth;
			return main_core.Text.toNumber(depth.margin) || 20;
		}
		getElementDepth(element) {
			return main_core.Text.toNumber(main_core.Dom.attr(element, 'data-depth'));
		}
		setElementDepth(element, depth) {
			main_core.Dom.attr(element, 'data-depth', depth);
			const depthMargin = this.getDepthMargin();
			const sourceMargin = this.getSourceLeftMargin();
			const margin = depthMargin * depth + sourceMargin;
			main_core.Dom.style(element, this.getDepthProperty(), `${margin}px`);
		}
		getStartSourceDepth() {
			return this.dragStartEvent.data.sourceDepth;
		}
		getSourceWidth() {
			return this.getSourceClientRect().width;
		}
		getSourceLeftOffset() {
			return this.cache.remember('sourceLeftOffset', () => {
				const source = this.getSource();
				const sourceRect = this.#getPositionInParent(source);
				const sourceMargin = this.getStartSourceDepth() * this.getDepthMargin();
				return sourceRect.left - sourceMargin;
			});
		}
		getSourceLeftMargin() {
			return this.cache.remember('sourceLeftMargin', () => {
				const source = this.getSource();
				const sourceDepth = this.getStartSourceDepth();
				const depthMargin = this.getDepthMargin();
				const sourceDepthMargin = sourceDepth * depthMargin;
				const sourceMargin = main_core.Text.toNumber(main_core.Dom.style(source, this.getDepthProperty()));
				return sourceMargin - sourceDepthMargin;
			});
		}
		setDropPreviewDepth(depth) {
			const sourceDepth = this.getStartSourceDepth();
			const sourceWidth = this.getSourceWidth();
			const depthMargin = this.getDepthMargin();
			const sourceLeftOffset = this.getSourceLeftOffset();
			const dropPreviewWidth = (() => {
				const depthDiff = Math.abs(sourceDepth - depth);
				if (depth > sourceDepth) {
					return sourceWidth - depthDiff * depthMargin;
				}
				if (depth < sourceDepth) {
					return sourceWidth + depthDiff * depthMargin;
				}
				return sourceWidth;
			})();
			main_core.Dom.style(this.getDropPreview(), {
				left: `${depth * depthMargin + sourceLeftOffset}px`,
				width: `${dropPreviewWidth}px`
			});
		}
		calcDepthByOffset(offsetX) {
			const startSourceDepth = this.getStartSourceDepth();
			const depthMargin = this.getDepthMargin();
			const sourceDepthMargin = startSourceDepth * depthMargin;
			return Math.max(0, Math.floor((offsetX + sourceDepthMargin) / depthMargin));
		}
		getChildren(parent) {
			const parentDepth = this.getElementDepth(parent);
			const parentRect = parent.getBoundingClientRect();
			const container = this.getContainerByChild(parent);
			const [, nextElements] = this.splitDraggableElementsListByPoint(container, {
				x: parentRect.left,
				y: parentRect.bottom
			});
			let stop = false;
			return nextElements.reduce((acc, element) => {
				if (!stop) {
					const currentDepth = this.getElementDepth(element);
					if (currentDepth > parentDepth) {
						return [...acc, element];
					}
					stop = true;
				}
				return acc;
			}, []);
		}
		getPreviousElement(element) {
			const elementRect = element.getBoundingClientRect();
			const container = this.getContainerByChild(element);
			const [prevElements] = this.splitDraggableElementsListByPoint(container, {
				x: elementRect.left,
				y: elementRect.top
			});
			if (prevElements.length > 0) {
				return prevElements.pop();
			}
			return null;
		}
		onDragStart(event) {
			const {
				originalSource,
				sourceContainer,
				clientX,
				clientY
			} = event.data;
			const source = this.getDraggableElementByChild(originalSource);
			if (source === null || this.isDragging()) {
				event.preventDefault?.();
				return;
			}
			this.#finishedDragStartEvent = null;
			const dragBeforeStartEvent = new DragBeforeStartEvent({
				clientX,
				clientY,
				source,
				sourceContainer,
				originalSource
			});
			this.emit('beforeStart', dragBeforeStartEvent);
			if (dragBeforeStartEvent.isDefaultPrevented()) {
				event.preventDefault?.();
				return;
			}
			this.setSource(source);
			const sourceDepth = this.getElementDepth(source);
			const sourceRect = this.getSourceClientRect();
			const pointerOffsetX = clientX - sourceRect.left;
			const pointerOffsetY = clientY - sourceRect.top;
			const {
				type
			} = this.getOptions();
			let draggable = source;
			if (type !== Draggable.HEADLESS) {
				const clone = cloneElement(source);
				main_core.Dom.style(clone, 'margin', 0);
				draggable = main_core.Tag.render`<div>${clone}</div>`;
				main_core.Dom.style(draggable, {
					width: `${sourceRect.width}px`,
					height: `${sourceRect.height}px`,
					top: `${clientY - pointerOffsetY + this.getOptions().offset.y}px`,
					left: `${clientX - pointerOffsetX + this.getOptions().offset.x}px`
				});
				main_core.Dom.addClass(draggable, 'ui-draggable--draggable');
				this.pushDraggableElementToContainer(draggable, sourceContainer);
				if (this.isDepthEditorEnabled()) {
					const children = this.getChildren(source);
					this.childrenElements = children;
					if (children.length > 0) {
						main_core.Dom.append(cloneElement(clone), draggable);
						children.forEach(element => {
							main_core.Dom.style(element, 'display', 'none');
						});
					}
				}
			}
			const dropPreview = this.getDropPreview();
			if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE) {
				this.pushDraggableElementToContainer(dropPreview, sourceContainer);
				this.adjustDropPreview(source, {
					force: true,
					x: true,
					y: true,
					transition: false
				});
			}
			main_core.Dom.addClass(source, 'ui-draggable--source');
			main_core.Dom.addClass(this.getDocument().body, 'ui-draggable--disable-user-select');
			main_core.Dom.addClass(this.getDocument().body, `ui-draggable--type-${this.getOptions().type}`);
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
				originalSource
			});
			this.emit('start', this.dragStartEvent);
			if (this.dragStartEvent.isDefaultPrevented()) {
				event.preventDefault?.();
				this.#cancelDrag();
				return;
			}
			this.#startAutoScroll(clientX, clientY, originalSource);
		}
		#startAutoScroll(clientX, clientY, over) {
			const {
				autoScroll,
				context
			} = this.getOptions();
			if (autoScroll !== true && !main_core.Type.isPlainObject(autoScroll)) {
				return;
			}
			this.#autoScroller = new AutoScroller(context, main_core.Type.isPlainObject(autoScroll) ? autoScroll : {});
			this.#autoScroller.update(clientX, clientY, over);
		}
		onDragMove(event) {
			if (!this.isDragging()) {
				return;
			}
			const {
				clientX,
				clientY,
				sourceContainer,
				originalSource
			} = event.data;
			const {
				clientX: startClientX,
				clientY: startClientY,
				pointerOffsetX,
				pointerOffsetY,
				source,
				sourceIndex,
				draggable,
				dropPreview
			} = this.dragStartEvent.data;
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
				originalSource
			});
			this.emit('move', dragMoveEvent);
			if (dragMoveEvent.isDefaultPrevented()) {
				event.preventDefault?.();
			}
			this.#autoScroller?.update(clientX, clientY, main_core.Type.isDomNode(event.data.over) ? event.data.over : null);
			if (!main_core.Type.isDomNode(event.data.over)) {
				return;
			}
			const originalOver = event.data.over;
			const over = this.getDraggableElementByChild(originalOver);
			const overContainer = this.getContainerByChild(originalOver) ?? null;
			const {
				type
			} = this.getOptions();
			if (type !== Draggable.HEADLESS) {
				main_core.Dom.style(draggable, {
					top: `${clientY - pointerOffsetY + this.getOptions().offset.y}px`,
					left: `${clientX - pointerOffsetX + this.getOptions().offset.x}px`
				});
				if (overContainer && overContainer.contains(source) && !this.stopMove) {
					const sortOffsetY = this.getSortOffsetY();
					const draggableElements = this.getDraggableElementsOfContainer(overContainer);
					const localSourceIndex = draggableElements.indexOf(source);
					let beforeTarget = null;
					let afterTarget = null;
					draggableElements.forEach((element, index) => {
						if (element !== source) {
							const currentTransform = element.style.transform;
							const elementMiddlePoint = this.getElementMiddlePoint(element);
							if (elementMiddlePoint.y === 0) {
								return;
							}
							if (index < localSourceIndex && clientY < elementMiddlePoint.y && !beforeTarget) {
								beforeTarget = element;
							}
							if (index > localSourceIndex && clientY > elementMiddlePoint.y) {
								afterTarget = element;
							}
							if (index > localSourceIndex && clientY > elementMiddlePoint.y && currentTransform !== `translate3d(0px, ${-sortOffsetY}px, 0px)`) {
								this.adjustDropPreview(element, {
									y: true
								});
								this.move(element, {
									y: -sortOffsetY
								});
								this.insertType = 'after';
								this.insertElement = element;
							}
							if (index < localSourceIndex && clientY < elementMiddlePoint.y && currentTransform !== `translate3d(0px, ${sortOffsetY}px, 0px)`) {
								this.adjustDropPreview(element, {
									y: true
								});
								this.move(element, {
									y: sortOffsetY
								});
								this.insertType = 'before';
								this.insertElement = element;
							}
							if ((index < localSourceIndex && clientY > elementMiddlePoint.y || index > localSourceIndex && clientY < elementMiddlePoint.y) && currentTransform !== 'translate3d(0px, 0px, 0px)' && currentTransform !== '') {
								this.adjustDropPreview(element, {
									y: true
								});
								this.move(element, {
									y: 0
								});
								this.insertElement = element;
								if (index < localSourceIndex && clientY > elementMiddlePoint.y) {
									this.insertType = 'after';
								}
								if (index > localSourceIndex && clientY < elementMiddlePoint.y) {
									this.insertType = 'before';
								}
							}
						}
					});
					if (beforeTarget) {
						this.insertType = 'before';
						this.insertElement = beforeTarget;
					} else if (afterTarget) {
						this.insertType = 'after';
						this.insertElement = afterTarget;
					} else if (draggableElements[localSourceIndex + 1]) {
						this.insertType = 'before';
						this.insertElement = draggableElements[localSourceIndex + 1];
					} else if (draggableElements[localSourceIndex - 1]) {
						this.insertType = 'after';
						this.insertElement = draggableElements[localSourceIndex - 1];
					}
				}
			}
			if (this.isDepthEditorEnabled()) {
				let currentDepth = this.calcDepthByOffset(offsetX);
				const parentElement = this.getPreviousElement(dropPreview);
				if (parentElement) {
					const prevDepth = this.getElementDepth(parentElement);
					const minDepth = 0;
					const maxDepth = Math.max(minDepth, prevDepth + 1);
					currentDepth = Math.max(minDepth, Math.min(currentDepth, maxDepth));
				} else {
					currentDepth = 0;
				}
				this.setDropPreviewDepth(currentDepth);
				this.currentDepth = currentDepth;
			}
			if (main_core.Type.isDomNode(over) && source !== over) {
				const dragOverEvent = new DragOverEvent({
					...dragMoveEvent.data,
					over,
					originalOver,
					overContainer
				});
				this.emit('over', dragOverEvent);
				if (!dragOverEvent.isDefaultPrevented()) {
					main_core.Dom.addClass(over, 'ui-draggable--over');
				}
				if (over !== this.lastOver) {
					const dragEnterEvent = new DragEnterEvent({
						...dragMoveEvent.data,
						enter: over,
						enterContainer: overContainer
					});
					this.emit('enter', dragEnterEvent);
				}
			}
			this.lastOver = this.lastOver || over;
			if (!over || over !== this.lastOver) {
				if (this.lastOver) {
					const outContainer = this.getContainerByChild(this.lastOver) ?? null;
					const dragOutEvent = new DragOutEvent({
						...dragMoveEvent.data,
						out: this.lastOver,
						outContainer
					});
					this.emit('out', dragOutEvent);
					main_core.Dom.removeClass(this.lastOver, 'ui-draggable--over');
				}
				this.lastOver = over;
			}
			const sourceOver = this.getDocument().elementFromPoint(clientX, clientY);
			const dropzoneOver = this.getDropzoneByChild(sourceOver) ?? null;
			if (dropzoneOver) {
				const dragOverDropzoneEvent = new DragOverDropzoneEvent({
					...dragMoveEvent.data,
					dropzone: dropzoneOver
				});
				this.emit('dropzone:over', dragOverDropzoneEvent);
				if (dropzoneOver !== this.lastOverDropzone) {
					const dragEnterDropzoneEvent = new DragEnterDropzoneEvent({
						...dragMoveEvent.data,
						dropzone: dropzoneOver
					});
					this.emit('dropzone:enter', dragEnterDropzoneEvent);
				}
			}
			this.lastOverDropzone = this.lastOverDropzone || dropzoneOver;
			if (dropzoneOver !== this.lastOverDropzone) {
				const dragOutDropzoneEvent = new DragOutDropzoneEvent({
					...dragMoveEvent.data,
					dropzone: this.lastOverDropzone
				});
				this.emit('dropzone:out', dragOutDropzoneEvent);
				this.lastOverDropzone = dropzoneOver;
			}
			if (overContainer) {
				const dragOverContainerEvent = new DragOverContainerEvent({
					...dragMoveEvent.data,
					over: overContainer
				});
				this.emit('container:over', dragOverContainerEvent);
				if (overContainer !== this.lastOverContainer) {
					const dragEnterContainerEvent = new DragEnterContainerEvent({
						...dragMoveEvent.data,
						enter: overContainer
					});
					this.emit('container:enter', dragEnterContainerEvent);
					if (!overContainer.contains(source)) {
						const lastContainer = this.getContainerByChild(source);
						const [beforeElements, afterElements] = this.splitDraggableElementsListByPoint(overContainer, {
							x: clientX,
							y: clientY
						});
						this.insertType = null;
						this.insertElement = null;
						if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE) {
							this.stopMove = true;
							if (this.#stopMoveTimeoutId !== null) {
								clearTimeout(this.#stopMoveTimeoutId);
							}
							this.#stopMoveTimeoutId = setTimeout(() => {
								this.#stopMoveTimeoutId = null;
								this.stopMove = false;
							}, 300);
							this.pushDraggableElementToContainer(this.getDropPreview(), overContainer);
						}
						if (type !== Draggable.HEADLESS) {
							this.pushDraggableElementToContainer(source, overContainer);
						}
						if (beforeElements.length > 0) {
							const lastElement = beforeElements[beforeElements.length - 1];
							if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE) {
								this.showDropPreviewAfter(lastElement);
							}
							this.insertType = 'after';
							this.insertElement = lastElement;
						} else if (afterElements.length > 0) {
							const firstElement = afterElements[0];
							if (type === Draggable.DROP_PREVIEW || type === Draggable.CLONE) {
								this.adjustDropPreview(firstElement, {
									y: true,
									skipOffset: true
								});
							}
							this.insertType = 'before';
							this.insertElement = firstElement;
						}
						this.resetDraggableElementsTransition(lastContainer);
						this.resetDraggableElementsPosition(lastContainer);
						if (type !== Draggable.HEADLESS && afterElements.length > 0) {
							const sortOffsetY = this.getSortOffsetY();
							afterElements.forEach(element => {
								this.move(element, {
									y: sortOffsetY
								});
							});
						}
					}
				}
			}
			this.lastOverContainer = this.lastOverContainer || overContainer;
			if (overContainer !== this.lastOverContainer) {
				const dragOutContainerEvent = new DragOutContainerEvent({
					...dragMoveEvent.data,
					out: this.lastOverContainer
				});
				this.emit('container:out', dragOutContainerEvent);
				this.lastOverContainer = overContainer;
			}
		}
		onDragEnd(event) {
			if (!this.isDragging()) {
				return;
			}
			const dragStartEvent = this.dragStartEvent;
			const dragEndEvent = new DragEndEvent({
				...dragStartEvent.data,
				clientX: event.data.clientX,
				clientY: event.data.clientY,
				end: this.lastOver,
				endContainer: this.lastOverContainer
			});
			const {
				source
			} = dragStartEvent.data;
			this.#removeDragArtifacts();
			if (this.getOptions().type !== Draggable.HEADLESS && main_core.Type.isString(this.insertType)) {
				if (this.insertType === 'after') {
					main_core.Dom.insertAfter(source, this.insertElement);
				} else {
					main_core.Dom.insertBefore(source, this.insertElement);
				}
			}
			if (this.isDepthEditorEnabled()) {
				const startSourceDepth = this.getStartSourceDepth();
				const depthDiff = main_core.Type.isNumber(this.currentDepth) ? this.currentDepth - startSourceDepth : 0;
				let lastElement = source;
				this.childrenElements.forEach(element => {
					const currentDepth = this.getElementDepth(element);
					this.setElementDepth(element, currentDepth + depthDiff);
					main_core.Dom.insertAfter(element, lastElement);
					main_core.Dom.style(element, 'display', null);
					lastElement = element;
				});
				if (main_core.Type.isNumber(this.currentDepth)) {
					this.setElementDepth(source, this.currentDepth);
				}
			}
			this.#resetDragState();
			this.#finishedDragStartEvent = dragStartEvent;
			this.emit('end', dragEndEvent);
			this.dragStartEvent = null;
		}
		onDragDrop(event) {
			const dragStartEvent = this.dragStartEvent ?? this.#finishedDragStartEvent;
			if (dragStartEvent === null) {
				return;
			}
			const dragDropEvent = new DragDropEvent({
				...dragStartEvent.data,
				clientX: event.data.clientX,
				clientY: event.data.clientY,
				dropzone: event.data.dropzone
			});
			this.emit('drop', dragDropEvent);
		}
		onDragCancel() {
			this.#cancelDrag();
		}
		#cancelDrag() {
			if (this.dragStartEvent === null) {
				return;
			}
			this.#removeDragArtifacts();
			this.childrenElements.forEach(element => {
				main_core.Dom.style(element, 'display', null);
			});
			this.#resetDragState();
			this.dragStartEvent = null;
		}
		#removeDragArtifacts() {
			this.cancelPendingMoves();
			const {
				source,
				draggable
			} = this.dragStartEvent.data;
			if (this.getOptions().type !== Draggable.HEADLESS) {
				main_core.Dom.remove(draggable);
			}
			main_core.Dom.removeClass(source, 'ui-draggable--source');
			this.getDraggableElements().forEach(element => {
				main_core.Dom.removeClass(element, 'ui-draggable--draggable');
				main_core.Dom.removeClass(element, 'ui-draggable--over');
			});
			main_core.Dom.remove(this.getDropPreview());
			this.resetDraggableElementsPosition();
			this.resetDraggableElementsTransition();
		}
		#resetDragState() {
			if (this.#stopMoveTimeoutId !== null) {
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
			main_core.Dom.removeClass(this.getDocument().body, 'ui-draggable--disable-user-select');
			main_core.Dom.removeClass(this.getDocument().body, `ui-draggable--type-${this.getOptions().type}`);
		}
	}

	exports.DragBeforeStartEvent = DragBeforeStartEvent;
	exports.DragDropEvent = DragDropEvent;
	exports.DragEndEvent = DragEndEvent;
	exports.DragEnterContainerEvent = DragEnterContainerEvent;
	exports.DragEnterDropzoneEvent = DragEnterDropzoneEvent;
	exports.DragEnterEvent = DragEnterEvent;
	exports.DragMoveEvent = DragMoveEvent;
	exports.DragOutContainerEvent = DragOutContainerEvent;
	exports.DragOutDropzoneEvent = DragOutDropzoneEvent;
	exports.DragOutEvent = DragOutEvent;
	exports.DragOverContainerEvent = DragOverContainerEvent;
	exports.DragOverDropzoneEvent = DragOverDropzoneEvent;
	exports.DragOverEvent = DragOverEvent;
	exports.DragStartEvent = DragStartEvent;
	exports.Draggable = Draggable;
	exports.MouseSensor = MouseSensor;
	exports.Sensor = Sensor;
	exports.TouchSensor = TouchSensor;

})(this.BX.UI.DragAndDrop = this.BX.UI.DragAndDrop || {}, BX, BX.Event);
//# sourceMappingURL=draggable.bundle.js.map

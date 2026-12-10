import {
	computed,
	toValue,
	useTemplateRef,
	onMounted,
	onUnmounted,
	ref,
	watch,
} from 'ui.vue3';
import { Event, Type } from 'main.core';
import { ActiveDescendant } from 'ui.a11y';
import {
	useActiveBlock,
	useBlockDiagram,
	useCanvasTransfrom,
	useCanvasSelection,
	clearSelection,
	type UseCanvasTransform,
} from '../../composables';
import { clearTextSelection, isInputEventTarget, isKeyboardBusyByOverlay, KEY_TOKEN } from '../../utils';
import { DRAG_START_THRESHOLD, MOUSE_BUTTON } from '../../constants';
import './canvas-transform.css';

type CanvasTransformSetup = {
	rootRef: ?HTMLElement,
	canvasRef: ?HTMLElement,
	transformLayoutRef: ?HTMLElement,
	canvasTransformClassNames: { [key: string]: boolean },
	onMouseDown: Pick<UseCanvasTransform, 'onMouseDown'>,
	onMouseMove: Pick<UseCanvasTransform, 'onMouseMove'>,
	onMouseUp: Pick<UseCanvasTransform, 'onMouseUp'>,
	onWheel: Pick<UseCanvasTransform, 'onWheel'>,
	isHandInert: boolean,
	isSelecting: boolean,
	selectionRect: { x: number, y: number, width: number, height: number },
	openContextMenu: (event: MouseEvent) => void,
};

const CAPTURE_LISTENER_OPTIONS = Object.freeze({ capture: true });

// Only the node the root refers to wears the mark of the active descendant.
const ACTIVE_BLOCK_SELECTOR = `[${ActiveDescendant.ELEMENT_ATTR}]`;

// The roots of the nodes the canvas renders - a backdrop and a pool among them - with their buttons inside.
const BLOCK_SELECTOR = '.ui-block-diagram-moveable-block, .ui-block-diagram-resizable-block';

// The layer a new connection is drawn on covers the whole transform layer, and it and the stubs of its ports
// stay empty between the drags.
const NEW_CONNECTION_LAYER_SELECTOR = '.ui-block-diagram-new-connection';

type ActiveBlockPress = {
	x: number,
	y: number,
	target: EventTarget | null,
};

const CANVAS_TRANSFORM_CLASS_NAMES = {
	base: 'ui-block-diagram-canvas-transform',
	dragging: '--dragging',
	grabbing: '--grabbing',
	grab: '--grab',
	hand: '--hand',
	pointerInert: '--pointer-inert',
};

/**
 * Drops the text selection the way the browser would on a press. The canvas suppresses the browser
 * action on mousedown - panning and the selection box both need it - and takes this with it, so
 * the component gives it back. Bound on the capture phase: a node starting its gesture stops the
 * press from propagating, so a bubbling handler on the root would never see such a press. A field
 * on the canvas owns its own selection and is left alone.
 */
function clearTextSelectionOnCanvasPress(event: MouseEvent): void
{
	if (isInputEventTarget(event))
	{
		return;
	}

	clearTextSelection();
}

// @vue/component
export const CanvasTransform = {
	name: 'canvas-transform',
	props: {
		canvasStyle: {
			type: Object,
			required: true,
		},
		zoomSensitivity: {
			type: Number,
			default: 0.01,
		},
		zoomSensitivityMouse: {
			type: Number,
			default: 0.04,
		},
		selectionEnabled: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['openContextMenu', 'requestHandModeExit'],
	// eslint-disable-next-line max-lines-per-function
	setup(props, { emit }): CanvasTransformSetup
	{
		const rootRef = useTemplateRef('rootRef');
		const canvasRef = useTemplateRef('canvasLayout');
		const transformLayoutRef = useTemplateRef('transformLayout');

		const isSpacePressed = ref(false);
		const isPanning = ref(false);
		// A drag started in the hand mode and not yet released. It outlives the mode: turned off in the
		// middle of a drag, the mode would otherwise hand the release to the node under the pointer, and
		// the node would take it for a click at the coordinates of the press. The mark of the mode
		// itself follows the consumer, the inertness of the layer follows this.
		const isHandPanPending = ref(false);

		const {
			inputState,
			highlitedBlockIds,
			isOpenContextMenu,
			isHandMode,
			blockDiagramRef,
			contextMenuLayerRef,
		} = useBlockDiagram();
		const { hasActiveBlock, clearActiveBlock } = useActiveBlock();

		const isHandInert = computed((): boolean => toValue(isHandMode) === true || toValue(isHandPanPending));

		const {
			isDragging,
			onMounted: onMountedCanvasTransform,
			onUnmounted: onUnmountedCanvasTransform,
			onMouseDown: onPanStart,
			onMouseMove: onPanMove,
			onMouseUp: onPanEnd,
			onWheel,
		} = useCanvasTransfrom({
			canvasRef,
			transformLayoutRef,
			canvasStyle: props.canvasStyle,
			zoomSensitivity: props.zoomSensitivity,
			zoomSensitivityMouse: props.zoomSensitivityMouse,
		});

		const {
			isSelecting,
			selectionRect,
			start: onSelectionStart,
			move: onSelectionMove,
			end: onSelectionEnd,
		} = useCanvasSelection({
			rootRef,
			transformLayoutRef,
		});

		const canvasTransformClassNames = computed((): { [string]: boolean } => ({
			[CANVAS_TRANSFORM_CLASS_NAMES.base]: true,
			[CANVAS_TRANSFORM_CLASS_NAMES.dragging]: toValue(isDragging),
			[CANVAS_TRANSFORM_CLASS_NAMES.grabbing]: toValue(isPanning),
			[CANVAS_TRANSFORM_CLASS_NAMES.grab]: (
				(toValue(isSpacePressed) || toValue(isHandInert)) && !toValue(isPanning)
			),
			[CANVAS_TRANSFORM_CLASS_NAMES.hand]: toValue(isHandMode) === true,
			[CANVAS_TRANSFORM_CLASS_NAMES.pointerInert]: toValue(isHandInert),
		}));

		let unsubscribeSpaceHold = () => {};

		let unsubscribeEscape = () => {};
		let pressListenerTarget = null;
		let activeBlockPress: ActiveBlockPress | null = null;

		onMounted(() => {
			onMountedCanvasTransform();

			pressListenerTarget = toValue(rootRef);
			Event.bind(
				pressListenerTarget,
				'mousedown',
				clearTextSelectionOnCanvasPress,
				CAPTURE_LISTENER_OPTIONS,
			);
			// The capture phase for the same reason: a node stops the press it takes for a gesture.
			Event.bind(pressListenerTarget, 'mousedown', onActiveBlockPressStart, CAPTURE_LISTENER_OPTIONS);
			Event.bind(pressListenerTarget, 'mouseup', onActiveBlockPressEnd, CAPTURE_LISTENER_OPTIONS);

			// A forced release - the window losing focus, the tab going away - arrives here as well,
			// so the panning cursor never outlives the hold that turned it on. Only the press is
			// ignored for a field: a release always applies, or the hold would stick.
			unsubscribeSpaceHold = inputState.onChange(KEY_TOKEN.SPACE, (
				isPressed: boolean,
				event: KeyboardEvent | PointerEvent | null,
			) => {
				if (isPressed && isInputEventTarget(event))
				{
					return;
				}

				isSpacePressed.value = isPressed;
			});

			// Plain, not exclusive: the component lives as long as the canvas is shown, so an exclusive
			// claim would hold Escape away from the layers above it even with nothing selected. On the
			// bubbling phase the key still reaches them, and an operation that claims Escape for itself
			// - a gesture, the search - runs before this handler is ever asked. The browser action is
			// left alone for the same reason: dropping a selection is not a claim on the key.
			unsubscribeEscape = inputState.on(KEY_TOKEN.ESCAPE, (event: KeyboardEvent) => {
				// A held key repeats, and a repeat is the same press: the selection drops once.
				if (event.repeat === true)
				{
					return;
				}

				// The canvas menu listens for Escape on its own, outside the input state, so one press
				// closes it - and the selection it was opened on has to survive that press.
				if (toValue(isOpenContextMenu))
				{
					return;
				}

				// The mode belongs to the consumer, so the canvas only asks to leave it. The press that
				// leaves the mode is spent on it: the selection the mode kept stays standing.
				if (toValue(isHandMode) === true && !isKeyboardBusyByOverlay() && !isInputEventTarget(event))
				{
					emit('requestHandModeExit');

					return;
				}

				// The active node goes before the selection, and the press is spent on it. The focus has
				// to stand on the root itself, and the target of the press tells it: the note mode of the
				// consumer hears Escape earlier and brings the focus back to the root within this press.
				if (toValue(hasActiveBlock) && isRootEventTarget(event) && !isKeyboardBusyByOverlay())
				{
					clearActiveBlock();

					return;
				}

				if (toValue(highlitedBlockIds).length === 0)
				{
					return;
				}

				clearSelection(highlitedBlockIds);
			}, { preventDefault: false });
		});

		// Entering the mode ends a selection box being drawn; leaving it stops the camera at once, while
		// the drag stays inert until the button is released.
		watch(() => toValue(isHandMode) === true, (handMode: boolean) => {
			if (handMode)
			{
				if (toValue(isSelecting))
				{
					onSelectionEnd();
				}

				return;
			}

			if (toValue(isHandPanPending) && toValue(isPanning))
			{
				isPanning.value = false;
				onPanEnd();
			}
		});

		onUnmounted(() => {
			Event.unbind(window, 'blur', onMouseUp);
			onUnmountedCanvasTransform();
			Event.unbind(
				pressListenerTarget,
				'mousedown',
				clearTextSelectionOnCanvasPress,
				CAPTURE_LISTENER_OPTIONS,
			);
			Event.unbind(pressListenerTarget, 'mousedown', onActiveBlockPressStart, CAPTURE_LISTENER_OPTIONS);
			Event.unbind(pressListenerTarget, 'mouseup', onActiveBlockPressEnd, CAPTURE_LISTENER_OPTIONS);
			resetActiveBlockPress();
			pressListenerTarget = null;
			unsubscribeSpaceHold();
			unsubscribeEscape();
		});

		function onMouseDown(event: MouseEvent): void
		{
			if (event.button === MOUSE_BUTTON.RIGHT)
			{
				return;
			}

			const isMiddleClick = event.button === MOUSE_BUTTON.MIDDLE;
			const isLeftClick = event.button === MOUSE_BUTTON.LEFT;
			const isSpace = toValue(isSpacePressed);
			const isHandPress = isLeftClick && toValue(isHandMode) === true;
			const shouldPan = isMiddleClick || (isLeftClick && (isSpace || isHandPress || !props.selectionEnabled));
			const shouldSelect = isLeftClick && !isSpace && !isHandPress && props.selectionEnabled;

			if (shouldPan)
			{
				startPan(event, {
					isHandPress,
					shouldPreventDefault: isMiddleClick || isHandPress || (isLeftClick && !props.selectionEnabled),
				});
			}
			else if (shouldSelect)
			{
				isPanning.value = false;
				event.preventDefault();
				onSelectionStart(event);
			}

			Event.bind(document, 'mouseup', onMouseUp);
		}

		function startPan(
			event: MouseEvent,
			{ isHandPress, shouldPreventDefault }: { isHandPress: boolean, shouldPreventDefault: boolean },
		): void
		{
			if (toValue(isSelecting))
			{
				onSelectionEnd();
			}

			isPanning.value = true;

			if (shouldPreventDefault)
			{
				event.preventDefault();
			}

			if (isHandPress)
			{
				isHandPanPending.value = true;
				// A release the page never sees - the window losing the focus mid-drag - ends the drag as
				// well, or the view would keep following a pointer with no button held.
				Event.bind(window, 'blur', onMouseUp);
			}

			onPanStart(event);
		}

		function onMouseMove(event: MouseEvent): void
		{
			if (toValue(isSelecting) && toValue(isSpacePressed))
			{
				onSelectionEnd();
				isPanning.value = true;
				onPanStart(event);
			}

			if (toValue(isSelecting))
			{
				onSelectionMove(event);
			}
			else if (toValue(isPanning))
			{
				onPanMove(event);
			}
		}

		function onMouseUp(): void
		{
			Event.unbind(document, 'mouseup', onMouseUp);
			Event.unbind(window, 'blur', onMouseUp);
			isHandPanPending.value = false;

			if (toValue(isSelecting))
			{
				onSelectionEnd();
			}

			if (toValue(isPanning))
			{
				isPanning.value = false;
				onPanEnd();
			}
		}

		function isRootEventTarget(event: KeyboardEvent): boolean
		{
			const root = toValue(blockDiagramRef) ?? null;

			return root !== null && event.target === root;
		}

		// A press that pans - in the hand mode, with the space held - leaves the active node alone.
		function isPointerPanMode(): boolean
		{
			return toValue(isHandInert) || toValue(isSpacePressed);
		}

		// The same distance a node takes for the start of its drag: below it the press is a click.
		function isBeyondClickDistance(press: ActiveBlockPress, event: MouseEvent): boolean
		{
			return Math.abs(event.clientX - press.x) >= DRAG_START_THRESHOLD
				|| Math.abs(event.clientY - press.y) >= DRAG_START_THRESHOLD;
		}

		// The empty place of the canvas is whatever its own layers show where nothing is drawn. The layer
		// of the context menu stretches over the whole transform layer under the nodes, and the layer of a
		// new connection over it, so a press on an empty place lands on one of them.
		function isEmptyCanvasTarget(target: Element): boolean
		{
			const isOwnLayer = [rootRef, canvasRef, transformLayoutRef, contextMenuLayerRef].some((elementRef) => {
				return toValue(elementRef) === target;
			});

			return isOwnLayer || isInsideCanvas(target.closest(NEW_CONNECTION_LAYER_SELECTOR));
		}

		function isInsideCanvas(element: Element | null): boolean
		{
			return element !== null && toValue(rootRef)?.contains(element) === true;
		}

		// Only the empty place and another node drop the active node. The node itself keeps it, and so do
		// the rest of the things drawn on the canvas: the frame of a group selection with its button, a
		// connection with its delete button.
		function doesPressDropActiveBlock(target: EventTarget | null): boolean
		{
			if (!Type.isElementNode(target) || isInsideCanvas(target.closest(ACTIVE_BLOCK_SELECTOR)))
			{
				return false;
			}

			return isEmptyCanvasTarget(target) || isInsideCanvas(target.closest(BLOCK_SELECTOR));
		}

		function resetActiveBlockPress(): void
		{
			if (activeBlockPress !== null)
			{
				Event.unbind(pressListenerTarget, 'mousemove', onActiveBlockPressMove, CAPTURE_LISTENER_OPTIONS);
				Event.unbind(window, 'mouseup', onActiveBlockPressOutsideEnd, CAPTURE_LISTENER_OPTIONS);
				Event.unbind(window, 'blur', resetActiveBlockPress);
			}

			activeBlockPress = null;
		}

		function onActiveBlockPressStart(event: MouseEvent): void
		{
			resetActiveBlockPress();

			if (event.button !== MOUSE_BUTTON.LEFT || !toValue(hasActiveBlock) || isPointerPanMode())
			{
				return;
			}

			activeBlockPress = { x: event.clientX, y: event.clientY, target: event.target };
			Event.bind(pressListenerTarget, 'mousemove', onActiveBlockPressMove, CAPTURE_LISTENER_OPTIONS);
			// A release the root never hears ends the press as well, or the next release on the canvas
			// would complete a click nobody made: the button let go outside the root, the window losing
			// the focus mid-press.
			Event.bind(window, 'mouseup', onActiveBlockPressOutsideEnd, CAPTURE_LISTENER_OPTIONS);
			Event.bind(window, 'blur', resetActiveBlockPress);
		}

		// A drag that comes back to where it started is still a drag.
		function onActiveBlockPressMove(event: MouseEvent): void
		{
			if (activeBlockPress !== null && isBeyondClickDistance(activeBlockPress, event))
			{
				resetActiveBlockPress();
			}
		}

		// Heard on the window before the root: a release inside the root is left to `onActiveBlockPressEnd`.
		function onActiveBlockPressOutsideEnd(event: MouseEvent): void
		{
			if (event.button === MOUSE_BUTTON.LEFT && !isInsideCanvas(event.target))
			{
				resetActiveBlockPress();
			}
		}

		function onActiveBlockPressEnd(event: MouseEvent): void
		{
			if (event.button !== MOUSE_BUTTON.LEFT)
			{
				return;
			}

			const press = activeBlockPress;
			resetActiveBlockPress();

			if (press === null || isBeyondClickDistance(press, event) || isPointerPanMode())
			{
				return;
			}

			if (doesPressDropActiveBlock(press.target))
			{
				clearActiveBlock();
			}
		}

		function openContextMenu(event: MouseEvent): void
		{
			if (toValue(isHandInert))
			{
				return;
			}

			if (
				event.target === toValue(canvasRef)
				|| event.target?.parentElement === toValue(transformLayoutRef)
			)
			{
				emit('openContextMenu', event);
			}
		}

		return {
			rootRef,
			canvasRef,
			transformLayoutRef,
			canvasTransformClassNames,
			onMouseDown,
			onMouseMove,
			onMouseUp,
			onWheel,
			openContextMenu,
			isHandInert,
			isSelecting,
			selectionRect,
		};
	},
	template: `
		<div
			ref="rootRef"
			:class="canvasTransformClassNames"
			@mousedown="onMouseDown"
			@mousemove="onMouseMove"
			@mouseup="onMouseUp"
			@wheel="onWheel"
			@contextmenu.prevent="openContextMenu"
		>
			<canvas
				ref="canvasLayout"
				class="ui-block-diagram-canvas-transform__canvas"
				aria-hidden="true"
			/>
			<div
				ref="transformLayout"
				class="ui-block-diagram-canvas-transform__transform"
			>
				<slot/>
			</div>
			<div v-if="isSelecting" class="ui-block-diagram-selection-rect"
				 :style="{
					left: selectionRect.x + 'px',
					top: selectionRect.y + 'px',
					width: selectionRect.width + 'px',
					height: selectionRect.height + 'px'
				}"
			>
			</div>
		</div>
	`,
};

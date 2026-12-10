import { Type } from 'main.core';
import { onMounted, onUnmounted, toValue, type Ref } from 'ui.vue3';

import { useActiveBlock, type UseActiveBlock } from './active-block';
import { useBlockDiagram } from './block-diagram';
import { useCanvas } from './canvas';
import {
	findEdgeBlock,
	findNearestBlock,
	getBlockCenter,
	isFocusOnAnyOf,
	isInputEventTarget,
	type InputState,
} from '../utils';
import { KEYBOARD_PAN_RAMP_DURATION, KEYBOARD_PAN_SPEED } from '../constants';
import { type DiagramBlock, type DiagramBlockId, type NavigationDirection, type Point } from '../types';

const PAN_KEYS = {
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
	ArrowDown: { x: 0, y: 1 },
};

const STEP_DIRECTIONS = {
	ArrowLeft: 'left',
	ArrowRight: 'right',
	ArrowUp: 'up',
	ArrowDown: 'down',
};

const EDGE_KEYS = {
	Home: 'first',
	End: 'last',
};

const MILLISECONDS_IN_SECOND = 1000;

// The spellings `InputState` normalizes a modifier to; `isModifierToken` accepts the same set.
const MODIFIER_TOKENS = ['ctrl', 'alt', 'shift', 'meta'];

// Who an arrow belongs to from its press to its release: the pan loop, the steps of the active node,
// or nobody - then the key is the page's.
type HoldOwner = 'pan' | 'step' | null;

type PanLoop = {
	start: () => void,
	stop: () => void,
};

type PanLoopOptions = {
	getTarget: () => Point,
	canRun: () => boolean,
	// Raised when `canRun` refuses in flight, just before the loop shuts down: whoever owns the target
	// gets to drop what it was aiming at. A loop that ends on its own - the soft stop having run out -
	// does not raise it, and must not: two opposite arrows also leave nothing to aim at, and the owner
	// still needs to know they are held.
	onCannotRun: () => void,
	panBy: (dxScreen: number, dyScreen: number) => void,
};

// Closes the gap to the target by at most `maxDelta` of the velocity's own length, so the speed ramps
// at a fixed rate instead of snapping. The vector is ramped as a whole and not axis by axis: ramped
// side by side, the axes of a diagonal reach full speed in the time one axis takes to cover a shorter
// distance, and a turn from one direction to another briefly carries the camera faster than the speed
// it was promised. Landing exactly on the target is what lets the loop tell a finished stop from a
// slow one.
function approachVector(velocity: Point, target: Point, maxDelta: number): Point
{
	const deltaX = target.x - velocity.x;
	const deltaY = target.y - velocity.y;
	const distance = Math.hypot(deltaX, deltaY);

	if (distance <= maxDelta)
	{
		return { x: target.x, y: target.y };
	}

	return {
		x: velocity.x + (deltaX / distance) * maxDelta,
		y: velocity.y + (deltaY / distance) * maxDelta,
	};
}

// Two arrows at once hold a vector of length sqrt(2), so without normalizing the diagonal would run
// some 40 per cent faster than an axis. What is normalized is the target speed, not the path the ramp
// takes to it: the axes ramp side by side, so a diagonal reaches full speed a little sooner than an
// axis does. Opposite arrows cancel out and hold nothing.
function getTargetDirection(heldKeys: Set<string>): Point
{
	let x = 0;
	let y = 0;

	heldKeys.forEach((key) => {
		x += PAN_KEYS[key].x;
		y += PAN_KEYS[key].y;
	});

	const length = Math.hypot(x, y);

	if (length === 0)
	{
		return { x: 0, y: 0 };
	}

	return { x: x / length, y: y / length };
}

// The rule about an editable surface is written once, in `isInputEventTarget`: it asks an event about
// its target, and the target here is whatever holds the focus at this very moment.
function isEditableActiveElement(): boolean
{
	return isInputEventTarget({ target: document.activeElement });
}

// An arrow under a modifier is somebody else's shortcut: the browser's, the system's or the screen
// reader's - VoiceOver reads by Ctrl+Option+arrow. The hold channel of the input state matches by the
// key token alone, so without this every one of them would read as a plain arrow.
function hasModifier(event: KeyboardEvent | PointerEvent | null): boolean
{
	return event?.ctrlKey === true
		|| event?.altKey === true
		|| event?.metaKey === true
		|| event?.shiftKey === true;
}

function hasAltOnly(event: KeyboardEvent | PointerEvent | null): boolean
{
	return event?.altKey === true
		&& event?.ctrlKey !== true
		&& event?.metaKey !== true
		&& event?.shiftKey !== true;
}

// A modifier pressed after the arrow finds no press edge to be refused at: the token of the arrow does
// not change, so the hold channel stays silent about it. Watching the modifiers themselves closes the
// other order of the same pair - the arrow stops moving the camera, and the combo goes back to the
// browser: `Ctrl+ArrowLeft` matches no record of ours, and `Alt+ArrowLeft` acts only for a hold that
// still has its owner.
function subscribeModifiers(inputState: InputState, onModifierDown: () => void): Array<() => void>
{
	return MODIFIER_TOKENS.map((token) => inputState.onChange(token, (isPressed: boolean) => {
		if (isPressed)
		{
			onModifierDown();
		}
	}));
}

/**
 * The frame loop of the pan: a constant speed with a short ramp at both ends of a hold. It knows
 * nothing about keys - where to go and whether it may go at all are asked through the callbacks, which
 * keeps the frame bookkeeping out of the subscription code.
 */
function createPanLoop(options: PanLoopOptions): PanLoop
{
	const { getTarget, canRun, onCannotRun, panBy } = options;

	let frameId = null;
	// The timestamp of the previous frame, so a frame moves the camera by the time it actually took.
	// Null until the loop has seen its first frame: there is nothing to measure against yet.
	let previousFrameTime = null;
	// The velocity the camera runs at right now, as a share of the full speed. It follows the target
	// through `approachVector`, which is what makes both ends of a hold gradual.
	let velocity = { x: 0, y: 0 };

	function stop(): void
	{
		if (frameId !== null)
		{
			cancelAnimationFrame(frameId);
			frameId = null;
		}

		previousFrameTime = null;
		velocity = { x: 0, y: 0 };
	}

	function step(now: number): void
	{
		if (!canRun())
		{
			onCannotRun();
			stop();

			return;
		}

		const elapsed = previousFrameTime === null ? 0 : now - previousFrameTime;
		previousFrameTime = now;

		const target = getTarget();
		const maxDelta = elapsed / KEYBOARD_PAN_RAMP_DURATION;
		velocity = approachVector(velocity, target, maxDelta);

		// The speed is per second, so a frame owes its own share of it. A fixed number of pixels per
		// frame would hand the speed over to the refresh rate of the monitor instead.
		const seconds = elapsed / MILLISECONDS_IN_SECOND;
		const dx = velocity.x * KEYBOARD_PAN_SPEED * seconds;
		const dy = velocity.y * KEYBOARD_PAN_SPEED * seconds;

		if (dx !== 0 || dy !== 0)
		{
			panBy(dx, dy);
		}

		// Nowhere to go and nothing left to slow down: the soft stop has finished.
		if (target.x === 0 && target.y === 0 && velocity.x === 0 && velocity.y === 0)
		{
			stop();

			return;
		}

		frameId = requestAnimationFrame(step);
	}

	function start(): void
	{
		if (frameId !== null)
		{
			return;
		}

		frameId = requestAnimationFrame(step);
	}

	return { start, stop };
}

type ArrowRightsOptions = {
	isDisabledBlockDiagram: Ref<boolean>,
	blockDiagramRef: Ref<HTMLElement | null>,
	canvasMapRef: Ref<HTMLElement | null>,
	getActiveBlockId: () => DiagramBlockId | null,
};

type ArrowRights = {
	isFocusOnRoot: () => boolean,
	canPan: () => boolean,
	isPanStoppedByActiveBlock: () => boolean,
	resolveHoldOwner: (event: KeyboardEvent | PointerEvent | null) => HoldOwner,
};

/**
 * Who may have an arrow right now: the pan, the steps of the active node, or nobody. Every answer is
 * read at the moment it is asked - the focus, `disabled` and the active node all change mid-hold.
 */
function createArrowRights(options: ArrowRightsOptions): ArrowRights
{
	const { isDisabledBlockDiagram, blockDiagramRef, canvasMapRef, getActiveBlockId } = options;

	// The keys of the active node answer on the root itself and nowhere else: not on the minimap, and not
	// on a control inside the root - a button or the title of a node, a lane of a pool. The focus there is
	// not the focus of the composite control, so the keys stay what they were before the active node.
	function isFocusOnRoot(): boolean
	{
		const root = toValue(blockDiagramRef) ?? null;

		return root !== null && document.activeElement === root;
	}

	function hasSurfaceRight(): boolean
	{
		return !toValue(isDisabledBlockDiagram)
			&& !isEditableActiveElement()
			&& isFocusOnAnyOf([toValue(blockDiagramRef), toValue(canvasMapRef)]);
	}

	// The right to pan, re-asked every frame and not only at the press: while the arrow is down the
	// diagram can be switched off, lose the focus, or hand it to a field - and no press edge says so.
	// On the root itself an active node takes the arrows away from the pan as well.
	function canPan(): boolean
	{
		return hasSurfaceRight() && (!isFocusOnRoot() || getActiveBlockId() === null);
	}

	// The pan was stopped by an active node and by nothing else: such a hold keeps its owner.
	function isPanStoppedByActiveBlock(): boolean
	{
		return hasSurfaceRight() && !canPan();
	}

	function resolveHoldOwner(event: KeyboardEvent | PointerEvent | null): HoldOwner
	{
		if (isInputEventTarget(event) || toValue(isDisabledBlockDiagram) || isEditableActiveElement())
		{
			return null;
		}

		if (!isFocusOnAnyOf([toValue(blockDiagramRef), toValue(canvasMapRef)]))
		{
			return null;
		}

		// The minimap and a control inside the root keep the arrows as they were: a plain one pans, and one
		// under a modifier is the browser's.
		if (!isFocusOnRoot())
		{
			return hasModifier(event) ? null : 'pan';
		}

		if (hasAltOnly(event))
		{
			return 'step';
		}

		if (hasModifier(event))
		{
			return null;
		}

		return getActiveBlockId() === null ? 'pan' : 'step';
	}

	return { isFocusOnRoot, canPan, isPanStoppedByActiveBlock, resolveHoldOwner };
}

function dropPanOwners(holdOwners: Map<string, HoldOwner>): void
{
	holdOwners.forEach((owner: HoldOwner, key: string) => {
		if (owner === 'pan')
		{
			holdOwners.delete(key);
		}
	});
}

function findModelBlock(blocks: Ref<Array<DiagramBlock>>, id: DiagramBlockId): DiagramBlock | null
{
	return (toValue(blocks) ?? []).find((block) => block.id === id) ?? null;
}

// The hook is the consumer's code: whatever it answers or throws, the active node only changes to a
// node of the model that passes the filter - `activateBlock` checks both.
function askNavigationOrder(
	order: Function,
	direction: NavigationDirection,
	activeId: DiagramBlockId | null,
): DiagramBlockId | null
{
	try
	{
		return order(direction, activeId) ?? null;
	}
	catch (error)
	{
		console.error('bizprocdesigner.block-diagram: the navigation order of the consumer failed', error);

		return null;
	}
}

type BlockStepsOptions = {
	isDisabledBlockDiagram: Ref<boolean>,
	blocks: Ref<Array<DiagramBlock>>,
	navigationOrder: Ref<Function | null> | null,
	holdOwners: Map<string, HoldOwner>,
	isFocusOnRoot: () => boolean,
	getActiveBlockId: () => DiagramBlockId | null,
	activeBlockApi: UseActiveBlock,
};

type BlockSteps = {
	handleStepKeyDown: (key: string, event: KeyboardEvent) => void,
	handleAltArrowKeyDown: (key: string, event: KeyboardEvent) => void,
	handleEdgeKeyDown: (key: string, event: KeyboardEvent) => void,
};

/**
 * The keys that move the active node: the arrows of a step hold, Alt with an arrow, Home and End. The
 * navigation order of the consumer, when given, answers instead of the geometry.
 */
function createBlockSteps(options: BlockStepsOptions): BlockSteps
{
	const {
		isDisabledBlockDiagram,
		blocks,
		navigationOrder,
		holdOwners,
		isFocusOnRoot,
		getActiveBlockId,
		activeBlockApi,
	} = options;
	const { getNavigableBlocks, getViewportCenter, activateBlock } = activeBlockApi;

	function hasNavigationOrder(): boolean
	{
		return Type.isFunction(toValue(navigationOrder));
	}

	function activateAnswer(id: DiagramBlockId | null): void
	{
		if (Type.isNil(id) || id === '')
		{
			return;
		}

		activateBlock(id);
	}

	function stepToNearest(direction: NavigationDirection): void
	{
		const activeId = getActiveBlockId();
		const activeBlock = activeId === null ? null : findModelBlock(blocks, activeId);
		const origin = (activeBlock === null ? null : getBlockCenter(activeBlock)) ?? getViewportCenter();
		const target = findNearestBlock(getNavigableBlocks(), origin, direction, activeId);

		if (target !== null)
		{
			activateBlock(target.id);
		}
	}

	// A step hold takes the key from the browser on every press, even with nowhere to go: the page must
	// not scroll, and Option+arrow or Alt+Left/Right must not reach Safari or Chrome either.
	function handleStepKeyDown(key: string, event: KeyboardEvent): void
	{
		if (!isFocusOnRoot())
		{
			return;
		}

		event.preventDefault();

		const activeId = getActiveBlockId();

		if (activeId === null || toValue(isDisabledBlockDiagram))
		{
			return;
		}

		if (hasNavigationOrder())
		{
			activateAnswer(askNavigationOrder(toValue(navigationOrder), STEP_DIRECTIONS[key], activeId));

			return;
		}

		stepToNearest(STEP_DIRECTIONS[key]);
	}

	function handleAltArrowKeyDown(key: string, event: KeyboardEvent): void
	{
		if (holdOwners.get(key) !== 'step' || !isFocusOnRoot())
		{
			return;
		}

		event.preventDefault();

		if (!toValue(isDisabledBlockDiagram))
		{
			stepToNearest(STEP_DIRECTIONS[key]);
		}
	}

	function handleEdgeKeyDown(key: string, event: KeyboardEvent): void
	{
		if (!isFocusOnRoot() || toValue(isDisabledBlockDiagram))
		{
			return;
		}

		event.preventDefault();

		const edge = EDGE_KEYS[key];

		if (hasNavigationOrder())
		{
			activateAnswer(askNavigationOrder(toValue(navigationOrder), edge, null));

			return;
		}

		const target = findEdgeBlock(getNavigableBlocks(), edge);

		if (target !== null)
		{
			activateBlock(target.id);
		}
	}

	return { handleStepKeyDown, handleAltArrowKeyDown, handleEdgeKeyDown };
}

type ArrowHoldsOptions = {
	heldKeys: Set<string>,
	holdOwners: Map<string, HoldOwner>,
	panLoop: PanLoop,
	rights: ArrowRights,
	onStepKeyDown: (key: string, event: KeyboardEvent) => void,
};

type ArrowHolds = {
	handleHold: (key: string, isPressed: boolean, event: KeyboardEvent | PointerEvent | null) => void,
	handleArrowKeyDown: (key: string, event: KeyboardEvent) => void,
};

/**
 * The holds of the plain arrows: the owner of an arrow is chosen on its press and kept until its release.
 */
function createArrowHolds(options: ArrowHoldsOptions): ArrowHolds
{
	const { heldKeys, holdOwners, panLoop, rights, onStepKeyDown } = options;
	const { canPan, isPanStoppedByActiveBlock, resolveHoldOwner } = rights;

	function handleHold(key: string, isPressed: boolean, event: KeyboardEvent | PointerEvent | null): void
	{
		if (isPressed)
		{
			const owner = resolveHoldOwner(event);
			holdOwners.set(key, owner);

			if (owner !== 'pan')
			{
				return;
			}

			heldKeys.add(key);
		}
		else
		{
			// A release always applies, whatever the focus is on and whatever state the diagram is in,
			// or the key would stick down and carry the camera away with it.
			holdOwners.delete(key);
			heldKeys.delete(key);
		}

		// A release can leave another arrow held: two opposite ones cancel out and end the loop, and
		// letting go of one of them has to bring it back - unless an active node has stopped the pan.
		if (heldKeys.size > 0 && canPan())
		{
			panLoop.start();
		}
		else if (isPanStoppedByActiveBlock())
		{
			heldKeys.clear();
		}
	}

	// Runs on every keydown of a plain arrow, auto repeat included. A step hold steps. A pan hold does
	// the two things the edge channel cannot. It answers the browser: edges alone would let the page
	// under the diagram keep scrolling through a hold, and the suppression is owed exactly while the
	// canvas may pan - an arrow the diagram does not use stays the property of the page. And it picks
	// up a hold that began without an owner: the focus came back to the canvas, or the diagram was
	// switched on, while the key was already down. No press edge is coming for that key, so without this
	// it would stay dead until released - taken from the page and moving nothing. A pan hold stopped by
	// an active node keeps the key from the page until released and is never picked up again. Modifiers
	// need no check here: a record is matched by the whole combo, so `Ctrl+ArrowLeft` never reaches one
	// made for `ArrowLeft`.
	function handleArrowKeyDown(key: string, event: KeyboardEvent): void
	{
		const owner = holdOwners.get(key) ?? null;

		if (owner === 'step')
		{
			onStepKeyDown(key, event);

			return;
		}

		if (owner === 'pan' && isPanStoppedByActiveBlock())
		{
			heldKeys.delete(key);
			event.preventDefault();

			return;
		}

		if (!canPan())
		{
			return;
		}

		event.preventDefault();

		if (owner === null && !heldKeys.has(key))
		{
			holdOwners.set(key, 'pan');
			heldKeys.add(key);
			panLoop.start();
		}
	}

	return { handleHold, handleArrowKeyDown };
}

/**
 * Arrow keys drive the camera while they are held: the loop runs on animation frames at a constant
 * speed, with a short pull away on press and a soft stop on release. The keys belong to the diagram
 * only while the focus stands on one of its surfaces - the root, or the minimap the consumer places on
 * its own - so the arrows of the surrounding page stay the page's own, and a popup rendered into `body`
 * keeps them too.
 *
 * This is also the single place the arrows are shared with the active node. The owner of an arrow is
 * chosen on its press and kept until its release: on the root itself a plain arrow pans while there
 * is no active node and steps while there is one, Alt with an arrow steps, and on the minimap or a
 * control inside the root a plain arrow always pans. A change of the active node mid-hold takes effect
 * from the next press. Home and End hold nothing and step on every press, on the root itself only.
 */
export function useKeyboardPan(): void
{
	const {
		isDisabledBlockDiagram,
		inputState,
		blockDiagramRef,
		canvasMapRef,
		blocks,
		navigationOrder,
	} = useBlockDiagram();
	const { panBy } = useCanvas();
	const activeBlockApi = useActiveBlock();

	const heldKeys: Set<string> = new Set();
	const holdOwners: Map<string, HoldOwner> = new Map();
	let unsubscribes: Array<() => void> = [];

	function getActiveBlockId(): DiagramBlockId | null
	{
		return toValue(activeBlockApi.activeBlockId) ?? null;
	}

	const rights = createArrowRights({ isDisabledBlockDiagram, blockDiagramRef, canvasMapRef, getActiveBlockId });

	function releaseAll(): void
	{
		heldKeys.clear();
		holdOwners.clear();
	}

	const panLoop = createPanLoop({
		getTarget: () => getTargetDirection(heldKeys),
		canRun: rights.canPan,
		// Switched off or left behind mid-hold, the camera stops where it stands - no coasting out of a
		// diagram that can no longer hear the key released. The held set goes with it: the arrow that is
		// still down belongs to whoever holds the focus now. Stopped by an active node, the arrow stays
		// the canvas's until released: it moves nothing and is not picked up by the pan again.
		onCannotRun: () => {
			if (!rights.isPanStoppedByActiveBlock())
			{
				dropPanOwners(holdOwners);
			}

			heldKeys.clear();
		},
		panBy,
	});

	const steps = createBlockSteps({
		isDisabledBlockDiagram,
		blocks,
		navigationOrder,
		holdOwners,
		isFocusOnRoot: rights.isFocusOnRoot,
		getActiveBlockId,
		activeBlockApi,
	});
	const holds = createArrowHolds({ heldKeys, holdOwners, panLoop, rights, onStepKeyDown: steps.handleStepKeyDown });

	onMounted(() => {
		// A modifier pressed after the arrow ends the hold of either owner: Alt in the middle of a step
		// hold stops it, and its auto repeat with altKey steps no more.
		unsubscribes = subscribeModifiers(inputState, releaseAll);
		unsubscribes.push(
			...Object.keys(PAN_KEYS).flatMap((key) => [
				// Edges only: the hold channel stays silent through the auto repeat of the keyboard, which
				// is what keeps the movement off the repeat rate of the operating system. A forced release -
				// the window losing focus, the tab going away, the input state being detached - arrives
				// here as a release as well.
				inputState.onChange(key, (isPressed, event) => holds.handleHold(key, isPressed, event)),
				// Subscribed directly, not through `useKeyboardShortcuts`, which could take this record as
				// it stands: the two channels are one mechanism and the adapter owns only one of them, so
				// declaring half of it there would split a pair between two lifecycle owners. Direct
				// subscriptions are how the extension already does it - canvas-transform.js, search-bar.js.
				inputState.on([key], (event) => holds.handleArrowKeyDown(key, event), { preventDefault: false }),
				inputState.on(
					['alt', key],
					(event) => steps.handleAltArrowKeyDown(key, event),
					{ preventDefault: false },
				),
			]),
			...Object.keys(EDGE_KEYS).map((key) => (
				inputState.on([key], (event) => steps.handleEdgeKeyDown(key, event), { preventDefault: false })
			)),
		);
	});

	onUnmounted(() => {
		unsubscribes.forEach((unsubscribe) => unsubscribe());
		unsubscribes = [];
		releaseAll();
		panLoop.stop();
	});
}

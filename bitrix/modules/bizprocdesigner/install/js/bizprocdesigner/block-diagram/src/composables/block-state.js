import { computed, isRef, toValue, watch, type ComputedRef, type Ref } from 'ui.vue3';
import { useBlockDiagram } from './block-diagram';
import { useTransientHighlightedBlocks } from './transient-highlighted-blocks';
import { useDisplacedBlocks } from './displaced-blocks';
import { getCanvasRect, getOwnRecord, shouldRetainGeometry, type CanvasRect } from '../utils';
import { BLOCK_INDEXES, BLOCK_LAYER_SLOT, BLOCK_LIFTED_BAND, BLOCK_RESTING_BANDS } from '../constants';
import { type DiagramBlock, type DiagramBlockId } from '../types';

export type UseBlockStateOptions = {
	block: DiagramBlock,
	blockRef: HTMLElement,
	// A step of its own for a block that must not follow hover and selection - the backdrop. Left
	// out, the block goes through the usual branches.
	restingZIndex?: number | null,
};

// Under culling an off-screen block never mounts, so waitAllBlocksMounted never
// resolves and the deferred updatePortSegmentSizes in onMountedPort never runs — the
// port keeps zero-length segments and its retained routing geometry stays empty. The
// block's ports mount before it (children before parent) and its rect is written just
// above, so compute the segments here directly, bypassing the global barrier (the same
// direct-compute precedent as connections-queue-transition.js). The promise path stays
// and recomputes idempotently if the barrier ever resolves. Order comes from the rect
// captured at port mount, matching the order the drawing path uses.
function measurePortSegments(
	blockId: DiagramBlockId,
	portsRectMap: { [DiagramBlockId]: Object },
	updatePortSegmentSizes: (blockId: DiagramBlockId, portId: string, order: number) => void,
): void
{
	const portsRect = portsRectMap[blockId];
	if (!portsRect)
	{
		return;
	}

	for (const portId of Object.keys(portsRect))
	{
		updatePortSegmentSizes(blockId, portId, portsRect[portId].order ?? 0);
	}
}

export type UseBlockState = {
	isHiglitedBlock: boolean;
	isDisplacedBlock: boolean;
	isPlacementRefusedBlock: boolean;
	isDisabled: boolean;
	isActiveBlock: boolean;
	blockZindex: number;
	updatePortsPositions: () => void;
	onMountedBlock: () => void;
	onUnmountedBlock: () => void;
};

// Whether the rect a mount just measured is the one already stored.
function isMeasuredAgain(blocksRectMap: Object, blockId: string, rect: CanvasRect): boolean
{
	const stored = getOwnRecord(blocksRectMap, blockId);

	return (
		stored?.x === rect.x
		&& stored.y === rect.y
		&& stored.width === rect.width
		&& stored.height === rect.height
	);
}

export type BlockZIndexState = {
	hoveredBlockId: DiagramBlockId | null;
	movingBlockId: DiagramBlockId | null;
	isHighlighted: boolean;
	isElevated?: boolean;
	// Whether a drag the canvas lifts leads the block (`liftsDraggedNodes`).
	isLifted?: boolean;
	restingZIndex?: number | null;
	// The layer slot of a node standing in a container (BLOCK_LAYER_SLOT); left out, the common layer.
	layerSlot?: number | null;
};

// Step of the container of a layer slot, null for a slot outside the backdrop band.
export function layerSlotZIndex(slot: number): number | null
{
	if (!Number.isInteger(slot) || slot < 0 || slot >= BLOCK_LAYER_SLOT.count)
	{
		return null;
	}

	return -BLOCK_LAYER_SLOT.size * (slot + 1);
}

// A node led by a lifting drag: over the overlay band, its own step kept as an order inside the band.
function resolveLiftedStep(step: number): number
{
	return Math.min(BLOCK_LIFTED_BAND.min + step - BLOCK_INDEXES.STANDING, BLOCK_LIFTED_BAND.max);
}

// A lifted container keeps its band: the nodes lifted with it stand over every band, so a backdrop
// dragged with a node never covers it, and a backdrop of the slots never reaches the common layer.
function resolveLiftedContainerStep(restingZIndex: number, raised: number): number
{
	if (restingZIndex <= BLOCK_RESTING_BANDS.BACKDROP.max)
	{
		return BLOCK_RESTING_BANDS.BACKDROP.max;
	}

	return Math.min(raised, BLOCK_RESTING_BANDS.OVERLAY.max);
}

// The node step inside its slot: one above the connections of the slot at rest.
function resolveSlotStep(step: number, layerSlot: ?number): number
{
	const container = layerSlotZIndex(layerSlot);

	return container === null ? step : container + 1 + step;
}

// The only place turning block state into a stacking step. Hover is checked before the drag: the
// node being dragged is under the cursor anyway and has to stand above the rest, so the hovered
// step replaces MOVABLE for it. The raise is one and the same addition for every participant, so
// the order inside a raised set is the order it already had.
export function resolveBlockZIndex(block: DiagramBlock, state: BlockZIndexState): number
{
	const elevation = state.isElevated === true ? BLOCK_INDEXES.ELEVATION_OFFSET : 0;

	// A block with a resting step of its own skips hover and selection: the backdrop passed through
	// them would cover the very nodes it stands behind on a plain move of the pointer.
	if (Number.isFinite(state.restingZIndex))
	{
		const raised = state.restingZIndex + elevation;

		return state.isLifted === true ? resolveLiftedContainerStep(state.restingZIndex, raised) : raised;
	}

	const step = resolveNodeStep(block, state);

	// The lift replaces the raise rather than adds to it: both put the node over its neighbours, the
	// lift over the backdrops raised above the nodes as well.
	return state.isLifted === true ? resolveLiftedStep(step) : resolveSlotStep(step, state.layerSlot) + elevation;
}

function resolveNodeStep(block: DiagramBlock, state: BlockZIndexState): number
{
	if (state.hoveredBlockId === block.id)
	{
		return BLOCK_INDEXES.HOVERED;
	}

	if (state.movingBlockId === block.id)
	{
		return BLOCK_INDEXES.MOVABLE;
	}

	if (state.isHighlighted)
	{
		return BLOCK_INDEXES.HIGHLITED;
	}

	return BLOCK_INDEXES.STANDING;
}

type ActiveBlockElementOptions = {
	block: DiagramBlock,
	blockRef: HTMLElement,
	diagram: {
		activeBlockId?: Ref<DiagramBlockId | null>,
		activeElementId?: Ref<string | null>,
	},
};

type ActiveBlockElement = {
	isActiveBlock: ComputedRef<boolean>,
	onMounted: () => void,
	onUnmounted: () => void,
};

// Whether the block is the active node, and the reference of the canvas root to its element while it
// is mounted and active.
function useActiveBlockElement(options: ActiveBlockElementOptions): ActiveBlockElement
{
	const { block, blockRef, diagram } = options;
	const {
		// A state without the fields of the active node (a double of an older test) has no active node.
		activeBlockId = null,
		activeElementId = null,
	} = diagram;

	const isActiveBlock = computed((): boolean => {
		const activeId = toValue(activeBlockId) ?? null;

		return activeId !== null && activeId === toValue(block)?.id;
	});

	// The reference of the canvas root is the id the consumer gave this element, read off the element
	// itself: the canvas writes no id. Kept to take back only its own reference - a node mounted under
	// a new id (`updateBlockId`) may have given its reference before the old element goes.
	let publishedElementId = null;
	let isMounted = false;

	function publishActiveElement(): void
	{
		const elementId = toValue(blockRef)?.id ?? '';

		if (!isRef(activeElementId) || elementId === '')
		{
			return;
		}

		publishedElementId = elementId;
		activeElementId.value = elementId;
	}

	function releaseActiveElement(): void
	{
		if (publishedElementId !== null && isRef(activeElementId) && activeElementId.value === publishedElementId)
		{
			activeElementId.value = null;
		}

		publishedElementId = null;
	}

	watch(isActiveBlock, (isActive: boolean) => {
		if (!isMounted)
		{
			return;
		}

		if (isActive)
		{
			publishActiveElement();
		}
		else
		{
			releaseActiveElement();
		}
	});

	function onMounted(): void
	{
		isMounted = true;
		if (toValue(isActiveBlock))
		{
			publishActiveElement();
		}
	}

	function onUnmounted(): void
	{
		isMounted = false;
		releaseActiveElement();
	}

	return {
		isActiveBlock,
		onMounted,
		onUnmounted,
	};
}

// eslint-disable-next-line max-lines-per-function
export function useBlockState(options: UseBlockStateOptions): UseBlockState
{
	const {
		block,
		blockRef,
		restingZIndex = null,
	} = options;
	const diagram = useBlockDiagram();
	const {
		blockElMap,
		blocksRectMap,
		isDisabledBlockDiagram,
		movingBlockId,
		hoveredBlockId,
		gestureBlockIds,
		isGestureElevated,
		isGestureLifted,
		blockMounted,
		isRenderOptimizationAvailable,
		blockIdsInModel,
		updatePortSegmentSizes,
		portsRectMap,
		resetHoveredBlock,
		isBlockHidden,
		getBlockLayerSlot,
	} = diagram;
	const { isBlockVisuallyHighlighted } = useTransientHighlightedBlocks();
	const { isBlockDisplaced, isBlockPlacementRefused } = useDisplacedBlocks();

	const isHiglitedBlock = computed(() => {
		return isBlockVisuallyHighlighted(toValue(block)?.id);
	});

	const isDisplacedBlock = computed(() => {
		return isBlockDisplaced(toValue(block)?.id);
	});

	const isPlacementRefusedBlock = computed(() => {
		return isBlockPlacementRefused(toValue(block)?.id);
	});

	const isDisabled = computed(() => {
		return toValue(isDisabledBlockDiagram);
	});

	const activeElement = useActiveBlockElement({ block, blockRef, diagram });

	// Both values it reads change twice per gesture - at the press and at the close - so a raise
	// costs two recomputes, not one per frame.
	const isElevatedBlock = computed(() => {
		return toValue(isGestureElevated) === true
			&& toValue(gestureBlockIds).has(toValue(block)?.id);
	});

	const isLiftedBlock = computed(() => {
		return toValue(isGestureLifted) === true
			&& toValue(gestureBlockIds).has(toValue(block)?.id);
	});

	// The step itself, not a style object: an unchanged number stops the change from spreading,
	// so a hover redraws only the nodes whose step actually moved. A fresh object literal never
	// compares equal and would redraw every mounted node of the canvas.
	// A block with a resting step of its own is a container: it takes no slot and reads no map.
	const layerSlot = computed((): number | null => {
		return Number.isFinite(toValue(restingZIndex)) ? null : getBlockLayerSlot?.(toValue(block)?.id) ?? null;
	});

	const blockZindex = computed(() => {
		return resolveBlockZIndex(toValue(block), {
			hoveredBlockId: toValue(hoveredBlockId),
			movingBlockId: toValue(movingBlockId),
			isHighlighted: toValue(isHiglitedBlock),
			isElevated: toValue(isElevatedBlock),
			isLifted: toValue(isLiftedBlock),
			restingZIndex: toValue(restingZIndex),
			layerSlot: toValue(layerSlot),
		});
	});

	function storeMeasuredRect(blockId: DiagramBlockId, rect: CanvasRect): void
	{
		// A remount under culling measures the very same rect; writing a new object anyway wakes
		// every reader of the measured geometry - the overview map rebuilds all of its rectangles.
		if (!isMeasuredAgain(blocksRectMap.value, blockId, rect))
		{
			blocksRectMap.value[blockId] = rect;
		}
	}

	// A consumer may change the size of a mounted block in the model without a remount - a container
	// collapsed into a plate and expanded back - and the rect measured on mount would keep the former
	// size for the selection, the snap and the map. The markup is measured once it has been redrawn.
	// A resize gesture stages its geometry and brings the rect to the model on its own, so the measure
	// finds that very rect and writes nothing.
	watch(
		[() => toValue(block)?.dimensions?.width, () => toValue(block)?.dimensions?.height],
		() => {
			const blockId = toValue(block)?.id;
			const element = toValue(blockRef);

			if (!element || toValue(blockElMap).get(blockId) !== element)
			{
				return;
			}

			const rect = getCanvasRect(element);

			if (rect)
			{
				storeMeasuredRect(blockId, rect);
			}
		},
		{ flush: 'post' },
	);

	function onMountedBlock()
	{
		const blockId = toValue(block).id;

		if (!toValue(blockElMap).has(blockId))
		{
			toValue(blockElMap).set(blockId, toValue(blockRef));
		}

		storeMeasuredRect(blockId, getCanvasRect(toValue(blockRef)) ?? { x: 0, y: 0, width: 0, height: 0 });

		if (toValue(isRenderOptimizationAvailable))
		{
			measurePortSegments(blockId, toValue(portsRectMap), updatePortSegmentSizes);
		}

		blockMounted(blockId);

		activeElement.onMounted();
	}

	function onUnmountedBlock()
	{
		const blockId = toValue(block).id;

		activeElement.onUnmounted();

		// The browser sends no mouseleave for an element taken out of the DOM, so a node unmounted
		// while raised (deleted, or culled off-screen) would keep the state and come back raised
		// with the cursor elsewhere. Guarded like the leave: only the raised node clears it.
		if (toValue(hoveredBlockId) === blockId)
		{
			resetHoveredBlock();
		}

		toValue(blockElMap).delete(blockId);

		// Retain measured rect while the node stays in the model under culling
		// (see onUnmountedPort). Real removal clears it via purgeBlockGeometry.
		// A block hidden behind a container keeps its geometry the way a culled one does.
		const retain = shouldRetainGeometry(
			toValue(isRenderOptimizationAvailable) || isBlockHidden?.(blockId) === true,
			toValue(blockIdsInModel),
			blockId,
		);
		if (!retain)
		{
			delete blocksRectMap.value[blockId];
		}
	}

	return {
		isHiglitedBlock,
		isDisplacedBlock,
		isPlacementRefusedBlock,
		isDisabled,
		isActiveBlock: activeElement.isActiveBlock,
		blockZindex,
		onMountedBlock,
		onUnmountedBlock,
	};
}

import { Type } from 'main.core';
import { computed, markRaw, onUnmounted, ref, toRaw, toValue, watch, type ComputedRef, type Ref } from 'ui.vue3';

import { useBlockDiagram } from './block-diagram';
import { useCanvas } from './canvas';
import { type ActiveBlockHolder, type DiagramBlock, type DiagramBlockId, type Point } from '../types';

export type UseActiveBlock = {
	activeBlockId: Ref<DiagramBlockId | null>,
	activeElementId: Ref<string | null>,
	hasActiveBlock: ComputedRef<boolean>,
	isNavigableBlock: (id: DiagramBlockId) => boolean,
	getNavigableBlocks: () => Array<DiagramBlock>,
	getViewportCenter: () => Point,
	activateBlock: (id: DiagramBlockId) => boolean,
	restoreActiveBlock: (id: DiagramBlockId | null) => void,
	clearActiveBlock: () => void,
};

type ActiveBlockFields = {
	activeBlockId: Ref<DiagramBlockId | null>,
	activeElementId: Ref<string | null>,
	navigableBlockFilter: Ref<Function | null>,
	holder: ActiveBlockHolder,
	clearActive: () => void,
};

// A state without the fields of the active node (a double of an older test) has no active node:
// the fields are taken from a fallback of its own then, and nothing else in the state is required.
function useActiveBlockFields(diagram): ActiveBlockFields
{
	const activeBlockId = diagram.activeBlockId ?? ref(null);
	const activeElementId = diagram.activeElementId ?? ref(null);
	const navigableBlockFilter = diagram.navigableBlockFilter ?? ref(null);
	const holder = toValue(diagram.activeBlockHolder) ?? markRaw({ block: null });

	function clearActive(): void
	{
		holder.block = null;
		activeBlockId.value = null;
	}

	return {
		activeBlockId,
		activeElementId,
		navigableBlockFilter,
		holder,
		clearActive,
	};
}

function findBlock(blocks, id: DiagramBlockId): DiagramBlock | null
{
	return (toValue(blocks) ?? []).find((block) => block.id === id) ?? null;
}

function passesNavigableFilter(navigableBlockFilter: Ref<Function | null>, block: DiagramBlock): boolean
{
	const filter = toValue(navigableBlockFilter);

	return !Type.isFunction(filter) || Boolean(filter(block));
}

/**
 * The active node of the canvas: the single path that changes it. A change moves the camera to the
 * node first and only then makes it active; the cancel of the search puts the previous one back
 * without the camera.
 */
export function useActiveBlock(): UseActiveBlock
{
	const diagram = useBlockDiagram();
	const {
		blocks,
		isAnimate,
		zoom,
		transformX,
		transformY,
		canvasWidth,
		canvasHeight,
	} = diagram;
	const { activeBlockId, activeElementId, navigableBlockFilter, holder, clearActive } = useActiveBlockFields(diagram);
	const { goToBlock } = useCanvas();

	const hasActiveBlock = computed((): boolean => {
		return toValue(activeBlockId) !== null;
	});

	function passesFilter(block: DiagramBlock): boolean
	{
		return passesNavigableFilter(navigableBlockFilter, block);
	}

	function isNavigableBlock(id: DiagramBlockId): boolean
	{
		const block = findBlock(blocks, id);

		return block !== null && passesFilter(block);
	}

	function getNavigableBlocks(): Array<DiagramBlock>
	{
		return (toValue(blocks) ?? []).filter((block) => passesFilter(block));
	}

	// The point of the canvas in the middle of the viewport. The camera maps the canvas in the coordinates of
	// the root, so the place of the root on the page does not enter it (unlike in `goToBlock`).
	function getViewportCenter(): Point
	{
		const currentZoom = toValue(zoom);

		return {
			x: toValue(transformX) + toValue(canvasWidth) / 2 / currentZoom,
			y: toValue(transformY) + toValue(canvasHeight) / 2 / currentZoom,
		};
	}

	function setActive(block: DiagramBlock): void
	{
		holder.block = toRaw(block);
		activeBlockId.value = block.id;
	}

	function activateBlock(id: DiagramBlockId): boolean
	{
		if (toValue(isAnimate) === true)
		{
			return false;
		}

		const block = findBlock(blocks, id);

		if (block === null || !passesFilter(block))
		{
			return false;
		}

		goToBlock(block);
		setActive(block);

		return true;
	}

	function restoreActiveBlock(id: DiagramBlockId | null): void
	{
		const block = Type.isNil(id) ? null : findBlock(blocks, id);

		if (block === null || !passesFilter(block))
		{
			clearActive();

			return;
		}

		setActive(block);
	}

	function clearActiveBlock(): void
	{
		clearActive();
	}

	return {
		activeBlockId,
		activeElementId,
		hasActiveBlock,
		isNavigableBlock,
		getNavigableBlocks,
		getViewportCenter,
		activateBlock,
		restoreActiveBlock,
		clearActiveBlock,
	};
}

/**
 * Keeps the active node in step with the model and with `disabled`. Called once by the canvas.
 *
 * The model is followed by the id first and by the object second: the undo of an unrelated edit
 * brings new objects under the same ids and keeps the node, while `updateBlockId` renames the very
 * object the node holds and the node follows it. Without both the node is gone. A node a container
 * hides has no markup: the container that stands for it becomes active instead, without the camera,
 * or no node at all when the filter keeps the container out.
 */
export function useActiveBlockSync(): void
{
	const diagram = useBlockDiagram();
	const { blocks, isDisabled, hiddenBlocks } = diagram;

	if (!diagram.activeBlockId)
	{
		return;
	}

	const { activeBlockId, navigableBlockFilter, holder, clearActive } = useActiveBlockFields(diagram);
	const { hooks } = diagram;
	let suspendedToken: number | null = null;

	function syncWithModel(): void
	{
		if (suspendedToken !== null)
		{
			return;
		}

		const activeId = toValue(activeBlockId);

		if (activeId === null)
		{
			return;
		}

		const sameId = findBlock(blocks, activeId);
		const proxyId = toValue(hiddenBlocks)?.get(activeId) ?? null;

		if (sameId !== null && proxyId !== null)
		{
			const proxy = findBlock(blocks, proxyId);
			if (proxy === null || !passesNavigableFilter(navigableBlockFilter, proxy))
			{
				clearActive();

				return;
			}

			holder.block = toRaw(proxy);
			activeBlockId.value = proxy.id;

			return;
		}

		if (sameId !== null)
		{
			holder.block = toRaw(sameId);

			return;
		}

		const held = holder.block;
		const renamed = held === null
			? null
			: (toValue(blocks) ?? []).find((block) => {
				const current = toRaw(block);

				return current === held
					|| (current.activity && current.node
						&& toRaw(current.activity) === toRaw(held.activity)
						&& toRaw(current.node) === toRaw(held.node));
			}) ?? null;

		if (renamed === null)
		{
			clearActive();

			return;
		}

		activeBlockId.value = renamed.id;
	}

	function onRevertStart(context): void
	{
		suspendedToken = context.token;
	}

	function onRevertEnd(context): void
	{
		if (suspendedToken !== context.token)
		{
			return;
		}

		suspendedToken = null;
		if (toValue(isDisabled) === true)
		{
			clearActive();

			return;
		}

		const resolvedId = Type.isFunction(context.resolveActiveId)
			? toValue(activeBlockId)
			: context.previousActiveId;
		activeBlockId.value = resolvedId;
		syncWithModel();
	}

	hooks?.historyRevertStart?.on(onRevertStart);
	hooks?.historyRevertEnd?.on(onRevertEnd);
	onUnmounted(() => {
		hooks?.historyRevertStart?.off(onRevertStart);
		hooks?.historyRevertEnd?.off(onRevertEnd);
	});

	// The ids are read only while a node is active: without one the model is not walked at all.
	watch(
		() => (toValue(activeBlockId) === null ? null : (toValue(blocks) ?? []).map((block) => block.id)),
		syncWithModel,
	);

	watch(() => toValue(hiddenBlocks), syncWithModel);

	// The animation keeps the node: only the canvas switched off by its consumer drops it.
	watch(() => toValue(isDisabled), (disabled: boolean) => {
		if (disabled === true)
		{
			clearActive();
		}
	});
}

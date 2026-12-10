import { useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { computed, inject, provide, toValue, type ComputedRef } from 'ui.vue3';

import type { BlockId } from '../../../shared/types';
import { buildFrameOwnership } from '../lib/frame-membership.ts';

/**
 * @typedef {{
 *     ownerOf: Map<BlockId, BlockId>,
 *     childrenOf: Map<BlockId, Array<BlockId>>,
 *     slotOf: Map<BlockId, number>,
 * }} FrameOwnership
 */

/**
 * The builder remembers its last answer: what a frame carried stays with it, whatever it is carried over.
 *
 * @returns {(blocks: Array<Block>) => FrameOwnership}
 */
export function createOwnershipBuilder()
{
	let previous = null;

	return (blocks) => {
		const ownership = buildFrameOwnership(blocks, previous);
		// An emptied model - a history step swaps the blocks through nothing - must not wipe the memory.
		if (blocks.length > 0)
		{
			previous = ownership;
		}

		return ownership;
	};
}

const FRAME_OWNERSHIP_KEY = Symbol('bizprocdesigner-frame-ownership');

/**
 * The ownership of the canvas model for the blocks below: computed once per change of the model,
 * however many blocks read it.
 *
 * @param {(() => Array<Block>) | { value: Array<Block> }} blocks
 * @returns {ComputedRef<FrameOwnership>}
 */
export function provideFrameOwnership(blocks): ComputedRef
{
	const build = createOwnershipBuilder();
	const ownership = computed(() => build(toValue(blocks) ?? []));
	provide(FRAME_OWNERSHIP_KEY, ownership);

	return ownership;
}

/**
 * The ownership an ancestor provides, or null: the editor provides it above the widget so the commands
 * outside the canvas read the same ownership as the canvas.
 *
 * @returns {ComputedRef<FrameOwnership> | null}
 */
export function injectFrameOwnership(): ComputedRef | null
{
	return inject(FRAME_OWNERSHIP_KEY, null);
}

/**
 * Outside the editor widget - a preview, a bare canvas - the ownership is taken from the canvas blocks.
 *
 * @returns {ComputedRef<FrameOwnership>}
 */
export function useFrameOwnership(): ComputedRef
{
	const provided = injectFrameOwnership();
	if (provided !== null)
	{
		return provided;
	}

	const { blocks } = useBlockDiagram();

	const build = createOwnershipBuilder();

	return computed(() => build(toValue(blocks) ?? []));
}

/**
 * Every block the frame owns, directly or through the frames it owns.
 *
 * @param {FrameOwnership} ownership
 * @param {BlockId} frameId
 * @returns {Array<BlockId>}
 */
export function collectOwnedSubtree(ownership, frameId: BlockId): Array<BlockId>
{
	const subtree = new Set([frameId]);
	const queue = [frameId];
	while (queue.length > 0)
	{
		for (const childId of ownership.childrenOf.get(queue.shift()) ?? [])
		{
			if (!subtree.has(childId))
			{
				subtree.add(childId);
				queue.push(childId);
			}
		}
	}

	subtree.delete(frameId);

	return [...subtree];
}

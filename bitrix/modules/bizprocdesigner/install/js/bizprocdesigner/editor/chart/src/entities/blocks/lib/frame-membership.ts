/**
 * Which frame owns a block and what a collapsed frame stands in for.
 *
 * Only a frame below the nodes (a holder) owns blocks; a frame raised above the nodes lies over them and
 * holds nothing. The candidates for a block are the holders containing it entirely, a collapsed one by its
 * expanded size. A candidate containing another candidate gives way to the nested one; of the rest, crossing
 * each other, the lower one in the stack wins, the earlier one in the model on a tie. A frame is never owned
 * by another frame: it is not grouped into one, whatever it is put over, and keeps its place and its content.
 * The lists of collapsed frames claim their blocks first. The result is a list of nodes per frame, every node
 * standing once; the server applies the same rule (FrameOwnership). A collapse takes the nodes of the frame,
 * and the canvas hides them behind the collapsed frame.
 */

import { BLOCK_TYPES, isBackdropBlockType } from '../../../shared/constants';
import { readFrameState } from '../utils/frame-state';

/**
 * @typedef {{ x: number, y: number, width: number, height: number }} FrameRect
 * @typedef {{
 *     id: BlockId,
 *     rect: FrameRect,
 *     zOrder: number,
 *     index: number,
 *     collapsedMembers: Array<BlockId> | null,
 * }} OwnershipFrame
 * @typedef {{
 *     ownerOf: Map<BlockId, BlockId>,
 *     childrenOf: Map<BlockId, Array<BlockId>>,
 *     slotOf: Map<BlockId, number>,
 * }} FrameOwnership
 */

/**
 * @param {Block} block
 * @returns {FrameRect}
 */
function blockRect(block)
{
	return {
		x: block.position?.x ?? 0,
		y: block.position?.y ?? 0,
		width: block.dimensions?.width ?? 0,
		height: block.dimensions?.height ?? 0,
	};
}

// Non-strict bounds: a block pressed against the edge counts as inside, as the capture of the canvas has it.
/**
 * @param {FrameRect} outer
 * @param {FrameRect} inner
 * @returns {boolean}
 */
function containsRect(outer, inner)
{
	return inner.x >= outer.x
		&& inner.y >= outer.y
		&& inner.x + inner.width <= outer.x + outer.width
		&& inner.y + inner.height <= outer.y + outer.height;
}

/**
 * @param {number} zOrder
 * @returns {boolean}
 */
function isRaised(zOrder)
{
	return zOrder > 0;
}

/**
 * @param {OwnershipFrame} first
 * @param {OwnershipFrame} second
 * @returns {boolean}
 */
function isBelow(first, second)
{
	return first.zOrder === second.zOrder ? first.index < second.index : first.zOrder < second.zOrder;
}

/**
 * Both rectangles keep their sizes and the block keeps its place against the owner.
 *
 * @param {FrameRect} rect
 * @param {FrameRect} holder
 * @param {FrameRect} before
 * @param {FrameRect} holderBefore
 * @returns {boolean}
 */
function isSameOffset(rect, holder, before, holderBefore)
{
	return rect.width === before.width
		&& rect.height === before.height
		&& holder.width === holderBefore.width
		&& holder.height === holderBefore.height
		&& rect.x - holder.x === before.x - holderBefore.x
		&& rect.y - holder.y === before.y - holderBefore.y;
}

/**
 * A frame created or resized around the block is a new candidate, and the rule picks the owner afresh;
 * a frame that only moved, like one the block was merely carried over, is not: a frame put down over
 * nodes that already stand on another frame does not take them. A plate expanded in place and a frame
 * lowered from above the nodes back under them keep the rectangle the rule sees, but have just become
 * open holders: one standing above the remembered owner in the stack is a new candidate too, or the node
 * would stay in the layer of the owner under its body. One below the owner, like a plate expanded under a
 * frame carried over it, does not cover the node and does not take it. A holder that has passed the owner
 * in the stack, either of them raised or lowered among the holders, is a new candidate as well: the rule
 * "the lower one wins" now reads the other way round.
 *
 * @param {Array<OwnershipFrame>} frames
 * @param {BlockId} ownerId
 * @param {FrameRect} rect
 * @param {Map<BlockId, FrameRect>} holderRectsBefore
 * @param {Map<BlockId, OwnershipFrame>} framesBefore
 * @returns {boolean}
 */
function hasNewCandidate(frames, ownerId, rect, holderRectsBefore, framesBefore)
{
	return frames.some((frame) => {
		if (frame.id === ownerId || frame.zOrder >= 0 || !containsRect(frame.rect, rect))
		{
			return false;
		}

		const before = holderRectsBefore.get(frame.id);
		if (!before || before.width !== frame.rect.width || before.height !== frame.rect.height)
		{
			return true;
		}

		const frameBefore = framesBefore?.get(frame.id);
		const owner = frames.find((candidate) => candidate.id === ownerId) ?? null;
		if (!frameBefore || owner === null)
		{
			return false;
		}

		const ownerBefore = framesBefore.get(ownerId);
		if (
			ownerBefore && ownerBefore.zOrder < 0 && frameBefore.zOrder < 0
			&& isBelow(ownerBefore, frameBefore) !== isBelow(owner, frame)
		)
		{
			return true;
		}

		if (!isBelow(owner, frame))
		{
			return false;
		}

		return isRaised(frameBefore.zOrder)
			|| (frameBefore.collapsedMembers !== null && frame.collapsedMembers === null);
	});
}

/**
 * @param {OwnershipFrame} outer
 * @param {OwnershipFrame} inner
 * @returns {boolean}
 */
function containsStrictly(outer, inner)
{
	return containsRect(outer.rect, inner.rect) && !containsRect(inner.rect, outer.rect);
}

/**
 * @param {Array<OwnershipFrame>} holders
 * @param {BlockId} blockId
 * @param {FrameRect} rect
 * @returns {OwnershipFrame | null}
 */
function findOwner(holders, blockId, rect)
{
	const self = holders.find((holder) => holder.id === blockId) ?? null;
	const candidates = holders.filter((holder) => {
		if (holder.id === blockId || !containsRect(holder.rect, rect))
		{
			return false;
		}

		// Frames of the same rectangle contain each other: the lower one holds the upper one, never both ways.
		return self === null || !containsRect(rect, holder.rect) || isBelow(holder, self);
	});

	// A collapsed plate holds a node by the size it will have expanded, a rectangle nobody sees: where an
	// open frame also holds the node, the open one is the owner, or the node would rest under it.
	const hasOpenCandidate = candidates.some((candidate) => candidate.collapsedMembers === null);
	const pool = hasOpenCandidate ? candidates.filter((candidate) => candidate.collapsedMembers === null) : candidates;

	let owner = null;
	for (const candidate of pool)
	{
		const isOuter = pool.some((other) => other !== candidate && containsStrictly(candidate, other));
		if (!isOuter && (owner === null || isBelow(candidate, owner)))
		{
			owner = candidate;
		}
	}

	return owner;
}

/**
 * Block id → the frame owning it; blocks outside every holder are absent. The rectangles of the frames are
 * given as the rule sees them: a collapsed frame by its expanded size. The frames themselves may be among
 * the blocks, and then find their parents by the same rule.
 *
 * A preferred owner (block id → frame id) is kept while that frame still holds the block entirely: the
 * block has not been moved by itself, so a frame carried over another one keeps its content.
 *
 * @param {Array<OwnershipFrame>} frames
 * @param {Map<BlockId, FrameRect>} blockRects
 * @param {Map<BlockId, BlockId> | null} preferred
 * @returns {Map<BlockId, BlockId>}
 */
export function assignFrameOwnership(frames, blockRects, preferred = null)
{
	const ownerOf = new Map();

	for (const frame of frames)
	{
		for (const memberId of frame.collapsedMembers ?? [])
		{
			if (memberId !== frame.id && blockRects.has(memberId) && !ownerOf.has(memberId))
			{
				ownerOf.set(memberId, frame.id);
			}
		}
	}

	const holders = frames.filter((frame) => frame.zOrder < 0);
	blockRects.forEach((rect, blockId) => {
		if (ownerOf.has(blockId))
		{
			return;
		}

		const keptId = preferred?.get(blockId);
		const kept = keptId === undefined ? null : holders.find((holder) => holder.id === keptId) ?? null;
		// A collapsed plate is remembered no longer than no open frame holds the node: a frame lowered
		// under the node takes it over from the rectangle nobody sees.
		const isKeptByPlateOnly = kept !== null && kept.collapsedMembers !== null
			&& holders.some((holder) => holder.collapsedMembers === null && holder.id !== blockId
				&& containsRect(holder.rect, rect));
		if (
			kept !== null && !isKeptByPlateOnly && kept.id !== blockId
			&& containsRect(kept.rect, rect) && !containsRect(rect, kept.rect)
		)
		{
			ownerOf.set(blockId, kept.id);

			return;
		}

		const owner = findOwner(holders, blockId, rect);
		if (owner !== null)
		{
			ownerOf.set(blockId, owner.id);
		}
	});

	return ownerOf;
}

/**
 * @param {Array<Block>} blocks
 * @returns {Array<OwnershipFrame>}
 */
function collectFrames(blocks)
{
	const frames = [];
	blocks.forEach((block, index) => {
		if (block.type !== BLOCK_TYPES.FRAME)
		{
			return;
		}

		const { collapsed, zOrder, expandedSize, collapsedMembers } = readFrameState(block.node);
		const rect = blockRect(block);
		frames.push({
			id: block.id,
			rect: collapsed && expandedSize !== null ? { ...rect, ...expandedSize } : rect,
			zOrder,
			index,
			collapsedMembers: collapsed ? collapsedMembers : null,
		});
	});

	return frames;
}

/**
 * The ownership tree of the model and the layer slots: a holder takes its rank from the top among the
 * holders (0 is the top one), a node the slot of its owner. Free nodes and raised frames have no slot.
 *
 * With the previous result given, a block that stayed in place against its owner (both moved by the same
 * step, neither resized) stays with it: carrying a frame never hands its content over to another frame.
 * A frame that appeared or changed its size around the block is a new candidate: the rule decides.
 * A frame that only moved over the block is not: it never takes nodes from the frame they stand on.
 *
 * @param {Array<Block>} blocks
 * @param {FrameOwnership | null} previous
 * @returns {FrameOwnership}
 */
export function buildFrameOwnership(blocks, previous = null)
{
	const frames = collectFrames(blocks);
	const blockRects = new Map();
	blocks.forEach((block) => {
		if (!isBackdropBlockType(block.type))
		{
			blockRects.set(block.id, blockRect(block));
		}
	});

	const holderRects = new Map(frames.map((frame) => [frame.id, frame.rect]));
	const preferred = new Map();
	previous?.ownerOf.forEach((ownerId, blockId) => {
		const rect = blockRects.get(blockId);
		const before = previous.rects.get(blockId);
		const holder = holderRects.get(ownerId);
		const holderBefore = previous.holderRects.get(ownerId);
		if (rect && before && holder && holderBefore && isSameOffset(rect, holder, before, holderBefore)
			&& !hasNewCandidate(frames, ownerId, rect, previous.holderRects, previous.frames))
		{
			preferred.set(blockId, ownerId);
		}
	});

	const ownerOf = assignFrameOwnership(frames, blockRects, preferred);

	const childrenOf = new Map();
	blockRects.forEach((rect, blockId) => {
		const ownerId = ownerOf.get(blockId);
		if (ownerId !== undefined)
		{
			childrenOf.set(ownerId, [...(childrenOf.get(ownerId) ?? []), blockId]);
		}
	});

	const holderSlots = new Map();
	frames
		.filter((frame) => frame.zOrder < 0)
		.sort((first, second) => (isBelow(first, second) ? 1 : -1))
		.forEach((frame, rank) => holderSlots.set(frame.id, rank));

	const slotOf = new Map(holderSlots);
	blockRects.forEach((rect, blockId) => {
		const slot = holderSlots.get(ownerOf.get(blockId));
		if (slot !== undefined)
		{
			slotOf.set(blockId, slot);
		}
	});

	return {
		ownerOf,
		childrenOf,
		slotOf,
		rects: blockRects,
		holderRects,
		frames: new Map(frames.map((frame) => [frame.id, frame])),
	};
}

/**
 * @param {Array<Block>} blocks
 * @param {BlockId} nodeId
 * @returns {BlockId | null}
 */
export function resolveNodeOwner(blocks, nodeId)
{
	const nodeBlock = blocks.find((block) => block.id === nodeId) ?? null;
	if (nodeBlock === null || isBackdropBlockType(nodeBlock.type))
	{
		return null;
	}

	return buildFrameOwnership(blocks).ownerOf.get(nodeId) ?? null;
}

/**
 * The subtree of the frame in the ownership tree, in model order. Blocks another collapsed frame already
 * hides stay with it. A frame raised above the nodes takes nothing.
 *
 * The ownership of the canvas, when given, decides instead of the area alone: a node carried in with
 * its frame over another one goes with the frame that carried it, as the canvas shows it.
 *
 * @param {Array<Block>} blocks
 * @param {BlockId} frameId
 * @param {FrameOwnership | null} ownership the result of buildFrameOwnership for these blocks
 * @returns {Array<BlockId>}
 */
export function collectCollapseMembers(blocks, frameId, ownership = null)
{
	const target = blocks.find((block) => block.id === frameId && block.type === BLOCK_TYPES.FRAME) ?? null;
	if (target === null || isRaised(readFrameState(target.node).zOrder))
	{
		return [];
	}

	const { childrenOf } = ownership ?? buildFrameOwnership(blocks);
	const subtree = new Set([frameId]);
	const queue = [frameId];
	while (queue.length > 0)
	{
		for (const childId of childrenOf.get(queue.shift()) ?? [])
		{
			if (!subtree.has(childId))
			{
				subtree.add(childId);
				queue.push(childId);
			}
		}
	}

	const hidden = buildHiddenBlocks(blocks);

	return blocks
		.filter((block) => block.id !== frameId && subtree.has(block.id) && !hidden.has(block.id))
		.map((block) => block.id);
}

/**
 * Hidden block id → the collapsed frame standing in for it: the outermost one when collapsed frames are
 * nested. Members missing from the model are left out.
 *
 * @param {Array<Block>} blocks
 * @returns {Map<BlockId, BlockId>}
 */
export function buildHiddenBlocks(blocks)
{
	const modelIds = new Set(blocks.map((block) => block.id));
	const hiddenBy = new Map();

	for (const block of blocks)
	{
		if (block.type !== BLOCK_TYPES.FRAME)
		{
			continue;
		}

		const { collapsed, collapsedMembers } = readFrameState(block.node);
		if (!collapsed)
		{
			continue;
		}

		for (const memberId of collapsedMembers)
		{
			if (memberId !== block.id && modelIds.has(memberId) && !hiddenBy.has(memberId))
			{
				hiddenBy.set(memberId, block.id);
			}
		}
	}

	const hidden = new Map();
	hiddenBy.forEach((frameId, blockId) => {
		let proxyId = frameId;
		const visited = new Set([blockId, proxyId]);
		while (hiddenBy.has(proxyId) && !visited.has(hiddenBy.get(proxyId)))
		{
			proxyId = hiddenBy.get(proxyId);
			visited.add(proxyId);
		}

		// A cycle of lists leaves no frame standing for the rest: none of them is hidden then.
		if (!hiddenBy.has(proxyId))
		{
			hidden.set(blockId, proxyId);
		}
	});

	return hidden;
}

/**
 * The blocks with every list of collapsed members trimmed to the blocks of the model: a member deleted
 * while hidden leaves the list. The same array comes back when no list changes.
 *
 * @param {Array<Block>} blocks
 * @returns {Array<Block>}
 */
export function withoutMissingCollapsedMembers(blocks)
{
	const modelIds = new Set(blocks.map((block) => block.id));
	let changed = false;

	const result = blocks.map((block) => {
		const members = block.type === BLOCK_TYPES.FRAME ? block.node?.frameCollapsedMembers : null;
		if (!Array.isArray(members) || members.every((id) => modelIds.has(id)))
		{
			return block;
		}

		changed = true;

		return {
			...block,
			node: { ...block.node, frameCollapsedMembers: members.filter((id) => modelIds.has(id)) },
		};
	});

	return changed ? result : blocks;
}

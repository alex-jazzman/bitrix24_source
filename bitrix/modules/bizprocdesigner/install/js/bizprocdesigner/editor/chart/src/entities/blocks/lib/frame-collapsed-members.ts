/**
 * The lists of collapsed members on the way through the clipboard.
 *
 * A collapsed plate stands in for the blocks it hides, so a copy of the plate carries them along. A
 * pasted plate lists only the blocks of the same copy: the rest of its list still names the original
 * blocks, and a plate standing in for blocks of another frame would hide them.
 */

import { BLOCK_TYPES } from '../../../shared/constants';
import { readFrameState } from '../utils/frame-state';

/**
 * The ids with the members of every collapsed frame among them added, the members of a collapsed
 * frame nested in one included. The ids come first, the members follow in the model order.
 *
 * @param {Array<Block>} blocks
 * @param {Array<BlockId>} ids
 * @returns {Array<BlockId>}
 */
export function withCollapsedMembersIncluded(blocks, ids)
{
	const blockById = new Map(blocks.map((block) => [block.id, block]));
	const included = new Set(ids);
	const pending = [...ids];

	while (pending.length > 0)
	{
		const block = blockById.get(pending.pop());
		if (block?.type !== BLOCK_TYPES.FRAME)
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
			if (blockById.has(memberId) && !included.has(memberId))
			{
				included.add(memberId);
				pending.push(memberId);
			}
		}
	}

	const added = blocks.filter((block) => included.has(block.id) && !ids.includes(block.id));

	return [...ids, ...added.map((block) => block.id)];
}

/**
 * The pasted blocks with every list of collapsed members naming the blocks of the same copy under their
 * new ids. A member the fragment did not carry leaves the list. The same array comes back when no list
 * changes.
 *
 * @param {Array<Block>} blocks
 * @param {Map<BlockId, BlockId>} blockIdMap the source id of every pasted block to its new id
 * @returns {Array<Block>}
 */
export function withCollapsedMembersRemapped(blocks, blockIdMap)
{
	const pastedIds = new Set(blocks.map((block) => block.id));
	let changed = false;

	const result = blocks.map((block) => {
		const members = block.type === BLOCK_TYPES.FRAME ? block.node?.frameCollapsedMembers : null;
		if (!Array.isArray(members))
		{
			return block;
		}

		// A list the fragment clone has already rewritten names the new ids; one it has not names the
		// source ones.
		const remapped = members
			.map((id) => blockIdMap.get(id) ?? id)
			.filter((id) => pastedIds.has(id) && id !== block.id)
		;
		if (remapped.length === members.length && remapped.every((id, index) => id === members[index]))
		{
			return block;
		}

		changed = true;

		return { ...block, node: { ...block.node, frameCollapsedMembers: remapped } };
	});

	return changed ? result : blocks;
}

/**
 * The inserted blocks with every collapsed frame whose list names a block outside them unfolded back to
 * its size, the list cleared. The server renames the nodes of a library fragment without telling the old
 * names, so such a list names the source blocks only: standing in for them, the plate would hide blocks
 * of the scheme. The members keep their places against the frame, so the unfolded frame covers them
 * again. The same array comes back when no frame is unfolded.
 *
 * @param {Array<Block>} blocks
 * @returns {Array<Block>}
 */
export function withForeignCollapsedFramesUnfolded(blocks)
{
	const insertedIds = new Set(blocks.map((block) => block.id));
	let changed = false;

	const result = blocks.map((block) => {
		if (block.type !== BLOCK_TYPES.FRAME)
		{
			return block;
		}

		const { collapsed, collapsedMembers, expandedSize } = readFrameState(block.node);
		if (!collapsed || collapsedMembers.every((id) => insertedIds.has(id) && id !== block.id))
		{
			return block;
		}

		changed = true;

		return {
			...block,
			dimensions: expandedSize ?? block.dimensions,
			node: { ...block.node, frameCollapsed: false, frameExpandedSize: null, frameCollapsedMembers: [] },
		};
	});

	return changed ? result : blocks;
}

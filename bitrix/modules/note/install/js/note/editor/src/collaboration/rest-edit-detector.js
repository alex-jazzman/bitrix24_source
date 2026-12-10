import * as Y from 'yjs';

export type RestEditBlock = {
	index: number,
	count: number,
	removed: number,
};

export type RestEditTargets = {
	inserted: Array<Y.AbstractType>,
	removedIndexes: number[],
	consistent: boolean,
};

// Top-level children are compared by identity: Yjs keeps the instance of every block a patch did not
// touch, so a block the patch replaced shows up as a new instance plus a missing old one. The server's
// own count of the blocks it changed only cross-checks the result - a concurrent structural edit makes
// the two disagree, and the caller then has no reliable targets to animate.
export function detectRestEditTargets(
	before: Array<Y.XmlElement | Y.XmlText>,
	after: Array<Y.XmlElement | Y.XmlText>,
	blocks: Array<RestEditBlock>,
): RestEditTargets
{
	const beforeSet = new Set(before);
	const afterSet = new Set(after);

	const inserted = after.filter((child) => !beforeSet.has(child));
	const removedIndexes = [];
	before.forEach((child, index) => {
		if (!afterSet.has(child))
		{
			removedIndexes.push(index);
		}
	});

	return {
		inserted,
		removedIndexes,
		consistent: isConsistent(blocks, inserted.length, removedIndexes.length),
	};
}

function isConsistent(blocks: mixed, insertedCount: number, removedCount: number): boolean
{
	if (!Array.isArray(blocks))
	{
		return false;
	}

	let count = 0;
	let removed = 0;
	for (const block of blocks)
	{
		const blockCount = Number(block?.count);
		const blockRemoved = Number(block?.removed);
		if (!Number.isInteger(blockCount) || !Number.isInteger(blockRemoved) || blockCount < 0 || blockRemoved < 0)
		{
			return false;
		}

		count += blockCount;
		removed += blockRemoved;
	}

	return count === insertedCount && removed === removedCount;
}

import { type ByteProgress } from './types';

/**
 * Progress is measured by data volume, not by file count (LBS section 12 item 13, the key
 * difference from legacy). These are pure helpers over byte aggregates; the store
 * feeds them the numbers (owner: live transport bytes + committed; other tabs and
 * restore: the contract aggregates readySize/uploadedSize).
 */

/** Integer percent in [0, 100]; 0 when there is nothing to upload. */
export function computePercent(progress: ByteProgress): number
{
	if (progress.total <= 0)
	{
		return 0;
	}

	return Math.max(0, Math.min(100, Math.round((progress.uploaded / progress.total) * 100)));
}

/**
 * Every byte has left, but the server has not confirmed the files yet: the bar stops one short
 * of the end, so "100%" is said only of what is really saved.
 */
export function holdUntilConfirmed(percent: number, isConfirmed: boolean): number
{
	return percent >= 100 && !isConfirmed ? 99 : percent;
}

/** Sum byte-progress parts (overall = sum of leaf bytes; folder = sum of descendant bytes). */
export function sumProgress(parts: ByteProgress[]): ByteProgress
{
	return parts.reduce(
		(acc, part) => ({ uploaded: acc.uploaded + part.uploaded, total: acc.total + part.total }),
		{ uploaded: 0, total: 0 },
	);
}

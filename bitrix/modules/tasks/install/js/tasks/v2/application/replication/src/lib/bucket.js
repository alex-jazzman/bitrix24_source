/**
 * Composition of a cell's stack strip by the projection bucket (COL-01, backend shape).
 * The strip is split into shares by status: completed (green), created (blue),
 * planned (gray). A failure does not take up the strip - it is marked with a red dot.
 *
 * Backend degradation: if `completed` is missing - the blue part absorbs all
 * past task instances (see the COL-01 contract).
 */
export const BucketPartColor = Object.freeze({
	Completed: 'var(--ui-color-accent-main-success)',
	Created: 'var(--ui-color-accent-main-primary)',
	Planned: 'var(--ui-color-base-5)',
});

/**
 * Strip shares by status, non-zero only (in the order completed -> created -> planned).
 *
 * @param {{ completed?: number, created?: number, planned?: number }} bucket
 * @returns {{ value: number, color: string }[]}
 */
export function bucketParts(bucket: Object): Object[]
{
	const completed = bucket?.completed ?? 0;
	const created = bucket?.created ?? 0;
	const planned = bucket?.planned ?? 0;

	return [
		{ value: completed, color: BucketPartColor.Completed },
		{ value: created, color: BucketPartColor.Created },
		{ value: planned, color: BucketPartColor.Planned },
	].filter((part: Object) => part.value > 0);
}

/**
 * Number of task instances in the bucket (`total = completed + created + planned`, COL-01).
 * Falls back to the sum of shares if the backend did not send `total`.
 *
 * @param {{ total?: number, completed?: number, created?: number, planned?: number }} bucket
 * @returns {number}
 */
export function bucketTotal(bucket: Object): number
{
	if (Number.isFinite(bucket?.total))
	{
		return bucket.total;
	}

	return (bucket?.completed ?? 0) + (bucket?.created ?? 0) + (bucket?.planned ?? 0);
}

/**
 * The bucket holds nothing to draw: neither an instance nor a failed attempt.
 *
 * @param {{ total?: number, completed?: number, created?: number, planned?: number, error?: number }} bucket
 * @returns {boolean}
 */
export function isBucketEmpty(bucket: Object): boolean
{
	return bucketTotal(bucket) + (bucket?.error ?? 0) === 0;
}

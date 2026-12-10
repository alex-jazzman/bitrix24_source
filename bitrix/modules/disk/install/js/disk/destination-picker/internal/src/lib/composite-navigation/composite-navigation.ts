export type CompositeNavigationKey =
	| 'ArrowDown'
	| 'ArrowUp'
	| 'ArrowLeft'
	| 'ArrowRight'
	| 'Home'
	| 'End'
	| 'PageDown'
	| 'PageUp';

// A copy of disk.disk-picker's function (its internal/ is off limits here). It deliberately differs
// in page normalization: a non-finite page or one below a row (NaN, Infinity, 0, 0.5) moves by one row.
export function resolveCompositeNavigationIndex(
	currentIndex: number,
	itemCount: number,
	key: CompositeNavigationKey,
	pageSize: number,
): number
{
	if (itemCount === 0)
	{
		return -1;
	}

	const lastIndex = itemCount - 1;
	const current = Math.min(Math.max(currentIndex, 0), lastIndex);
	const page = Number.isFinite(pageSize) && pageSize >= 1 ? Math.floor(pageSize) : 1;

	switch (key)
	{
		case 'ArrowDown':
		case 'ArrowRight':
			return Math.min(current + 1, lastIndex);
		case 'ArrowUp':
		case 'ArrowLeft':
			return Math.max(current - 1, 0);
		case 'Home':
			return 0;
		case 'End':
			return lastIndex;
		case 'PageDown':
			return Math.min(current + page, lastIndex);
		case 'PageUp':
			return Math.max(current - page, 0);
		default:
			return current;
	}
}

// Sub-pixel layout leaves fractions of a pixel behind the edge of the line.
const FIT_TOLERANCE = 1;

/**
 * How many of the actions, in their order, a line of `room` px holds with `gap` between them, null when it
 * holds them all. The button of the rest takes `moreWidth` after the last action shown.
 */
export function getFittingActions(widths: number[], room: number, gap: number, moreWidth: number): number | null
{
	const total = widths.reduce(
		(sum: number, width: number, index: number): number => sum + width + (index > 0 ? gap : 0),
		0,
	);
	if (total <= room + FIT_TOLERANCE)
	{
		return null;
	}

	let taken = moreWidth;
	let count = 0;
	for (const width of widths)
	{
		if (taken + gap + width > room + FIT_TOLERANCE)
		{
			break;
		}

		taken += gap + width;
		count++;
	}

	return count;
}

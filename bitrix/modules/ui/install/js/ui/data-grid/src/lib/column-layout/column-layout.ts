export function getStickyOffsets(widths: number[], start: number = 0): number[]
{
	let offset = start;

	return widths.map((width: number): number => {
		const current = offset;
		offset += width;

		return current;
	});
}

export function fitColumnWidth(contentWidths: number[], padding: number, minWidth: number): number
{
	const widest = Math.max(0, ...contentWidths);

	return Math.max(minWidth, Math.ceil(widest + padding));
}

export function clampColumnWidth(width: number, minWidth: number): number
{
	return Math.max(minWidth, Math.round(width));
}

/** The variable of the table that holds the offset of a pinned column by its place among the pinned ones. */
export function getStickyOffsetVariable(pinnedIndex: number): string
{
	return `--ui-data-grid-sticky-offset-${pinnedIndex}`;
}

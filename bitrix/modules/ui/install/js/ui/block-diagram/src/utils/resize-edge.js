export type EdgeBounds = {
	left?: number,
	top?: number,
	right?: number,
	bottom?: number,
};

type EdgeRect = { x: number, y: number, width: number, height: number };

// The dragged edge is snapped first, the opposite edge keeps its place; the minimum size wins
// over the grid node. An optional bound stops the edge on its way into the block before the
// minimum applies, so the stricter of the two wins and the bound wins over the grid node too.
export function getSizeByEndEdge(endEdge: number, fixedStart: number, minSize: number, minEnd?: number): number
{
	const boundedEdge = Number.isFinite(minEnd) ? Math.max(endEdge, minEnd) : endEdge;

	return Math.max(boundedEdge - fixedStart, minSize);
}

export function getBoundsByStartEdge(
	startEdge: number,
	fixedEnd: number,
	minSize: number,
	maxStart?: number,
): { position: number, size: number }
{
	const boundedEdge = Number.isFinite(maxStart) ? Math.min(startEdge, maxStart) : startEdge;
	const size = fixedEnd - boundedEdge;

	return size < minSize
		? { position: fixedEnd - minSize, size: minSize }
		: { position: boundedEdge, size };
}

// A bound lying outside the edge would pull the edge to itself on the first frame, so it is brought
// to the edge: the edge can then neither be squeezed past where it stands nor be stopped from growing.
export function clampEdgeBounds(bounds: ?EdgeBounds, rect: EdgeRect): EdgeBounds
{
	const clamped = {};

	if (!bounds)
	{
		return clamped;
	}

	if (Number.isFinite(bounds.left))
	{
		clamped.left = Math.max(bounds.left, rect.x);
	}

	if (Number.isFinite(bounds.top))
	{
		clamped.top = Math.max(bounds.top, rect.y);
	}

	if (Number.isFinite(bounds.right))
	{
		clamped.right = Math.min(bounds.right, rect.x + rect.width);
	}

	if (Number.isFinite(bounds.bottom))
	{
		clamped.bottom = Math.min(bounds.bottom, rect.y + rect.height);
	}

	return clamped;
}

import { isInsideList, type ListRect, type Point } from './drag-geometry';

// The band along either edge of the list where the gesture asks the list to scroll, and the largest
// step of one frame. Both in pixels.
const AUTO_SCROLL_EDGE_ZONE = 48;
const AUTO_SCROLL_MAX_STEP = 6;

// Half the height of the list at most: on a list shorter than two zones they would overlap, and the
// direction of the scroll would then fall to whichever edge is looked at first.
const getEdgeZoneHeight = (listRect: ListRect): number => {
	return Math.min(AUTO_SCROLL_EDGE_ZONE, (listRect.bottom - listRect.top) / 2);
};

// How deep the pointer stands inside an edge zone, and which edge it is: up the list at the top edge,
// down the list at the bottom one. The zones never overlap, so at most one of the two terms is left
// standing, and the place between them comes out as no depth at all.
const getEdgeDepth = (pointer: Point, listRect: ListRect, zoneHeight: number): number => {
	const topGap = pointer.y - listRect.top;
	const bottomGap = listRect.bottom - pointer.y;

	return Math.max(zoneHeight - bottomGap, 0) - Math.max(zoneHeight - topGap, 0);
};

// The step grows with the depth and keeps its sign. Whole pixels and never less than one: a list that
// did not move is how the end of the list is told, so a step small enough to be lost to rounding would
// stop the scroll instead of slowing it down.
const getStepForDepth = (depth: number, zoneHeight: number): number => {
	const ramp = (AUTO_SCROLL_MAX_STEP * Math.abs(depth)) / zoneHeight;

	return Math.sign(depth) * Math.max(Math.round(ramp), 1);
};

// How far the list travels in one frame while the pointer holds a folder near its edge.
export const getAutoScrollStep = (pointer: Point, listRect: ListRect): number => {
	// Outside the box there is nowhere for the list to carry the folder to, and this is what keeps the
	// gaps of the depth below from running negative - a place outside the list read as the deepest one
	// inside the zone.
	if (!isInsideList(pointer, listRect))
	{
		return 0;
	}

	const zoneHeight = getEdgeZoneHeight(listRect);
	// A panel that was never laid out measures as a list of no height, and no zone of it can be entered.
	if (zoneHeight <= 0)
	{
		return 0;
	}

	return getStepForDepth(getEdgeDepth(pointer, listRect, zoneHeight), zoneHeight);
};

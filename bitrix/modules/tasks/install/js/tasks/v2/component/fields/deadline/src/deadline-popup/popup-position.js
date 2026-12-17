export type PopupPosition = {
	left: number,
	top: number,
};

export type PopupSize = {
	width: number,
	height: number,
};

export type PopupViewport = {
	left: number,
	top: number,
	width: number,
	height: number,
};

const BASE_OFFSET_LEFT = -100;

export function getPopupOffsetLeft(bindRect: DOMRect, coordinates: ?{ x: number }): number
{
	return BASE_OFFSET_LEFT + (coordinates?.x ? coordinates.x - bindRect.left : 0);
}

// A popup larger than the viewport is pinned to its start, so the top and left edges stay visible.
function clampAxis(position: number, size: number, viewportStart: number, viewportSize: number): number
{
	if (size > viewportSize)
	{
		return viewportStart;
	}

	return Math.min(Math.max(position, viewportStart), viewportStart + viewportSize - size);
}

export function clampPopupPosition(
	position: PopupPosition,
	size: PopupSize,
	viewport: PopupViewport,
): PopupPosition
{
	return {
		left: clampAxis(position.left, size.width, viewport.left, viewport.width),
		top: clampAxis(position.top, size.height, viewport.top, viewport.height),
	};
}

// clientWidth and clientHeight leave out the scrollbars, which would otherwise cover the popup edge
export function getDocumentViewport(): PopupViewport
{
	return {
		left: window.scrollX,
		top: window.scrollY,
		width: document.documentElement.clientWidth,
		height: document.documentElement.clientHeight,
	};
}

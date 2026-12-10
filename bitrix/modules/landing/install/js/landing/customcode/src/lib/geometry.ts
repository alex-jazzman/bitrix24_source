import { type FrameRect } from '../protocol';

export type OverlayRect = {
	top: number,
	left: number,
	width: number,
	height: number,
	right: number,
	bottom: number,
};

export type Viewport = {
	width: number,
	height: number,
};

/**
 * Translates a rectangle measured inside the frame into the coordinates of the hosting viewport.
 *
 * The result is clipped by the box of the frame: content scrolled out of the frame must not be
 * outlined outside of it. Returns null when nothing of the rectangle is visible.
 */
export const composeOverlayRect = (
	frameRect: FrameRect,
	innerRect: FrameRect,
	viewport: Viewport,
): OverlayRect | null => {
	const top = Math.max(frameRect.top, frameRect.top + innerRect.top);
	const left = Math.max(frameRect.left, frameRect.left + innerRect.left);
	const bottom = Math.min(frameRect.top + frameRect.height, frameRect.top + innerRect.top + innerRect.height);
	const right = Math.min(frameRect.left + frameRect.width, frameRect.left + innerRect.left + innerRect.width);

	const width = right - left;
	const height = bottom - top;

	if (width <= 0 || height <= 0)
	{
		return null;
	}

	return {
		top,
		left,
		width,
		height,
		right: viewport.width - right,
		bottom: viewport.height - bottom,
	};
};

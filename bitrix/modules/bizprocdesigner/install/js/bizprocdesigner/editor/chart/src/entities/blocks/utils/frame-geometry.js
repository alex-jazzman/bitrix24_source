import { FRAME_TEXT_ALIGN_OPTIONS } from '../constants';
import { SEPARATOR_SIZE } from '../ui/content-separator/content-separator';

export const FRAME_MIN_CONTENT_SIZE = 380;

// Text on a side of the frame takes the separator next to the content, so that side grows by it.
export function getFrameMinSize(frameTextAlign: ?string): { width: number, height: number }
{
	const hasSideText = frameTextAlign === FRAME_TEXT_ALIGN_OPTIONS.LEFT
		|| frameTextAlign === FRAME_TEXT_ALIGN_OPTIONS.RIGHT;
	const hasVerticalText = frameTextAlign === FRAME_TEXT_ALIGN_OPTIONS.TOP
		|| frameTextAlign === FRAME_TEXT_ALIGN_OPTIONS.BOTTOM;

	return {
		width: hasSideText ? FRAME_MIN_CONTENT_SIZE + SEPARATOR_SIZE : FRAME_MIN_CONTENT_SIZE,
		height: hasVerticalText ? FRAME_MIN_CONTENT_SIZE + SEPARATOR_SIZE : FRAME_MIN_CONTENT_SIZE,
	};
}

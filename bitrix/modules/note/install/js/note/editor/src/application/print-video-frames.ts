import { Dom } from 'main.core';

export type CaptureVideoFramesOptions = Readonly<{
	isPrinted?: (element: Element) => boolean;
}>;

export const PRINT_FRAME_ATTRIBUTE = 'data-print-frame';
// A 4K frame would hold some 33 MB of canvas for every video of the article.
export const PRINT_FRAME_MAX_SIDE_PX = 1600;

const VIDEO_SELECTOR = 'video.note-editor-video-player';
const FRAME_SELECTOR = ':scope > canvas.note-editor-video-print-frame';
// The points of the frame, as fractions of its sides, read to tell a drawn frame from an empty one.
const FRAME_PROBES: ReadonlyArray<number> = [0.1, 0.5, 0.9];

// The browser prints no frame of a video. The frame the screen shows is drawn into the canvas beside the player,
// which the sheet prints instead; a canvas left unmarked prints as an icon. Drawing is synchronous, so it fits
// into beforeprint. A frame the browser has not decoded draws nothing, and the canvas is left unmarked too.
export function captureVideoFrames(root: Element, options: CaptureVideoFramesOptions = {}): () => void
{
	const isPrinted = options.isPrinted ?? (() => true);
	const canvases: Array<HTMLCanvasElement> = [];

	root.querySelectorAll<HTMLVideoElement>(VIDEO_SELECTOR).forEach((video) => {
		const canvas = video.parentElement?.querySelector<HTMLCanvasElement>(FRAME_SELECTOR);
		if (!canvas || !isPrinted(video))
		{
			return;
		}

		canvases.push(canvas);
		Dom.attr(canvas, PRINT_FRAME_ATTRIBUTE, drawFrame(video, canvas) ? '' : null);
	});

	// The frame gives its memory back after the print; a canvas left at 0x0 is never drawn from.
	return () => {
		canvases.forEach((canvas) => {
			Dom.attr(canvas, { [PRINT_FRAME_ATTRIBUTE]: null, width: 0, height: 0 });
		});
	};
}

function drawFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): boolean
{
	const { readyState, videoWidth, videoHeight } = video;
	if (readyState < HTMLMediaElement.HAVE_CURRENT_DATA || videoWidth <= 0 || videoHeight <= 0)
	{
		return false;
	}

	const scale = Math.min(1, PRINT_FRAME_MAX_SIDE_PX / Math.max(videoWidth, videoHeight));
	const width = Math.round(videoWidth * scale);
	const height = Math.round(videoHeight * scale);
	Dom.attr(canvas, { width, height });
	const context = canvas.getContext('2d');
	if (!context)
	{
		return false;
	}

	try
	{
		context.drawImage(video, 0, 0, width, height);
	}
	catch
	{
		return false;
	}

	return hasDrawnPixels(context, width, height);
}

// A video frame is opaque wherever it is drawn, so an empty canvas is told by a few transparent points.
export function hasDrawnPixels(context: CanvasRenderingContext2D, width: number, height: number): boolean
{
	try
	{
		return FRAME_PROBES.some((y) => FRAME_PROBES.some((x) => {
			const point = context.getImageData(Math.floor(width * x), Math.floor(height * y), 1, 1);

			return point.data[3] > 0;
		}));
	}
	catch
	{
		// A frame from another origin cannot be read back, but it is drawn.
		return true;
	}
}

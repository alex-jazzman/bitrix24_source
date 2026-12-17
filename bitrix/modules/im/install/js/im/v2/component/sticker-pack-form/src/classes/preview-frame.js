import { Dom, Event } from 'main.core';
import { createFileFromBlob, getExtensionFromType, getFilenameWithoutExtension } from 'ui.uploader.core';

import { PlaybackSurface, StickerFileLimit } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { playbackScheduler, releaseVideoElement } from 'im.v2.component.sticker';

import { WEBM_MIME_TYPE } from './sticker-format';

export const PreviewFrameErrorCode = Object.freeze({
	brokenFile: 'BROKEN_FILE',
	fileLimitExceeded: 'FILE_LIMIT_EXCEEDED',
	previewFailed: 'PREVIEW_FAILED',
	// the answer to nobody: the preparation was broken off, and the file it was for is gone with the form
	cancelled: 'CANCELLED',
});

class PreviewFrameError extends Error
{
	code: string;

	constructor(code: string, reason: string = '')
	{
		const details: string = reason === '' ? '' : ` (${reason})`;

		super(`Animated sticker is rejected: ${code}${details}`);
		this.code = code;
	}
}

export type VideoMetadata = {
	width: number,
	height: number,
	duration: number | null,
};

export type AnimatedStickerPair = {
	file: File,
	previewFile: File,
};

// A video element gives neither a ready nor an error event in some browsers,
// so every wait on it is bounded: a stuck file must not stall the upload queue.
const PREVIEW_TIMEOUT = 5000;
// The visible stickers hold their players for as long as they are on screen, and nothing takes one
// back on a timer: a preparation left behind every one of them has to give up rather than wait for
// a scroll that may never come.
const PLAYER_WAIT_TIMEOUT = 10000;
/**
 * The frame is a picture of a drawn sticker. Encoded in webp at a quality of 0.92 it keeps
 * the drawing and its transparency while weighing about a tenth of a lossless one, and a
 * lossless frame of such a sticker costs half a megabyte - as much as the whole upload
 * channel takes.
 *
 * Two sides have to agree on webp for the frame to be sent in it. The portal proves a raster
 * by decoding it, so a portal whose GD carries no webp decoder refuses such a frame whatever
 * it holds - it says beforehand whether it reads the format, and a portal that does not is
 * sent png. The browser is the other side: one that cannot encode webp answers png of its own
 * accord, and the frame is named after the type it came back as rather than the type asked for.
 *
 * The weight decides the size of the frame: a frame in webp stays at the full size, a png one
 * steps down the ladder until it fits the channel. The full ladder costs about 40 ms, so an
 * unused step is cheaper than a frame the uploader refuses.
 */
const WEBP_MIME_TYPE = 'image/webp';
const PNG_MIME_TYPE = 'image/png';
const PREVIEW_QUALITY = 0.92;
const PREVIEW_SCALES = [1, 0.75, 0.625, 0.5];

/**
 * Prepares an animated sticker for upload: checks the file against the limits and
 * extracts its first frame, which becomes the static representation of the sticker.
 *
 * The signal breaks the preparation off where it stands: a closed form leaves behind files that
 * would otherwise go on decoding video and encoding canvases with nobody left to take the frame.
 *
 * @throws PreviewFrameError with a code from PreviewFrameErrorCode
 */
export const prepareAnimatedSticker = async (
	file: File,
	signal: AbortSignal | null = null,
): Promise<AnimatedStickerPair> => {
	if (signal?.aborted === true)
	{
		throw new PreviewFrameError(PreviewFrameErrorCode.cancelled, 'before the file was opened');
	}

	// weight alone rejects a file without opening it: an oversize video is never worth decoding
	if (file.size > StickerFileLimit.webmMaxSize)
	{
		throw new PreviewFrameError(PreviewFrameErrorCode.fileLimitExceeded, `size ${file.size}`);
	}

	const frame: Blob = await readFirstFrame(asPlayableWebm(file), signal);

	return { file, previewFile: createFileFromBlob(frame, buildPreviewName(file, frame)) };
};

/**
 * A player takes the kind of the media from the object url, and the url takes it from the blob: a file
 * a system picker handed over with no type of its own would reach the player as bytes of no kind and be
 * refused unread. Only the copy given to the player is retyped - the file the form sends stays as it is,
 * and the server judges it by its content anyway.
 */
const asPlayableWebm = (file: File): File | Blob => {
	return file.type === WEBM_MIME_TYPE ? file : new Blob([file], { type: WEBM_MIME_TYPE });
};

export const exceedsAnimatedStickerLimits = (fileSize: number, metadata: VideoMetadata): boolean => {
	const { webmMaxSize, webmMaxResolution, webmMaxDuration } = StickerFileLimit;

	if (fileSize > webmMaxSize || Math.max(metadata.width, metadata.height) > webmMaxResolution)
	{
		return true;
	}

	// containers without a duration are left to the server, it reads the file itself
	return metadata.duration !== null && metadata.duration > webmMaxDuration;
};

/**
 * Reads the very first frame from a single element: one file costs one media player, and
 * the browser refuses to give more of them than it has. The player comes from the budget of
 * the page rather than from beside it - a hidden element decodes with the very decoder a
 * visible sticker plays with, so the form asks the scheduler for one as the stickers do, and
 * the reading starts on the player it is given.
 *
 * No seeking is involved: a freshly loaded element already stands at position zero, and
 * `loadeddata` means the frame of the current position is decoded and can be drawn.
 *
 * The limits are met on the metadata, before anything is drawn: the sides and the duration
 * are known by then, and a file the limits refuse is not worth a decoded picture of its own.
 */
const readFirstFrame = (file: File, signal: AbortSignal | null = null): Promise<Blob> => {
	return new Promise((resolve, reject) => {
		const video: HTMLVideoElement = document.createElement('video');
		const objectUrl: string = URL.createObjectURL(file);
		let metadata: VideoMetadata | null = null;
		let timeoutId = 0;
		let settled = false;
		let decoded = false;
		let stopWaitingForCancel: () => void = () => {};

		const fail = (reason: string, code: string | null = null): void => {
			if (settled)
			{
				return;
			}

			settled = true;
			clearTimeout(timeoutId);
			stopWaitingForCancel();
			playbackScheduler.release(player);
			releaseVideo(video, objectUrl);
			// a file readable up to its metadata is not a broken one, its frame just never came
			const readingCode = metadata === null
				? PreviewFrameErrorCode.brokenFile
				: PreviewFrameErrorCode.previewFailed
			;

			reject(new PreviewFrameError(code ?? readingCode, reason));
		};

		const succeed = (frame: Blob): void => {
			if (settled)
			{
				return;
			}

			settled = true;
			clearTimeout(timeoutId);
			stopWaitingForCancel();
			playbackScheduler.release(player);
			releaseVideo(video, objectUrl);
			resolve(frame);
		};

		const waitFor = (stage: string): void => {
			clearTimeout(timeoutId);
			timeoutId = setTimeout(() => fail(`timeout on ${stage}`), PREVIEW_TIMEOUT);
		};

		const waitForPlayer = (): void => {
			clearTimeout(timeoutId);
			timeoutId = setTimeout(() => fail('no player came for the preparation'), PLAYER_WAIT_TIMEOUT);
		};

		const startReading = (): void => {
			waitFor('load');
			video.src = objectUrl;
		};

		/**
		 * The player is gone and so is everything it had decoded, so the file is read again from
		 * the start once a player comes back. Past the decoded frame the element is let alone: the
		 * drawing is a short tail on it, and an element emptied in the middle of the ladder of
		 * scales would give an empty picture instead of the frame.
		 */
		const stopReading = (): void => {
			if (decoded)
			{
				return;
			}

			releaseVideoElement(video);
			waitForPlayer();
		};

		const player = {
			onPlaybackGranted: () => startReading(),
			onPlaybackRevoked: () => stopReading(),
		};

		if (signal)
		{
			// the player and its url go back on the spot: a cancelled preparation holds neither
			const cancel = (): void => fail('the preparation was cancelled', PreviewFrameErrorCode.cancelled);

			Event.bind(signal, 'abort', cancel);
			stopWaitingForCancel = () => Event.unbind(signal, 'abort', cancel);
		}

		Event.bind(video, 'loadedmetadata', () => {
			metadata = {
				width: video.videoWidth,
				height: video.videoHeight,
				duration: Number.isFinite(video.duration) ? video.duration * 1000 : null,
			};

			if (exceedsAnimatedStickerLimits(file.size, metadata))
			{
				fail(describeMetadata(metadata), PreviewFrameErrorCode.fileLimitExceeded);
			}
		});

		Event.bind(video, 'loadeddata', () => {
			decoded = true;
			// the data is here, so drawing gets a budget of its own instead of the leftovers
			waitFor('drawing');
			// a drawing refused by a limit names the limit; a drawing that broke down is the frame that never came
			drawFrame(video, signal)
				.then(succeed)
				.catch((error) => fail(
					`drawing failed: ${error?.message ?? error}`,
					error instanceof PreviewFrameError ? error.code : null,
				));
		});

		Event.bind(video, 'error', () => fail(describeMediaError(video)));

		video.preload = 'auto';
		// muted and inline is what lets the element decode without a user gesture
		video.muted = true;
		video.playsInline = true;
		Dom.style(video, 'display', 'none');
		// a detached element is what hangs the browsers, so it decodes inside the document
		document.body.append(video);

		// the five seconds of the reading are counted from the player, not from the queue for it
		if (playbackScheduler.acquire(player, PlaybackSurface.form))
		{
			startReading();

			return;
		}

		waitForPlayer();
	});
};

/**
 * Draws the decoded frame. The function is async on purpose: a throw from the canvas would
 * otherwise escape the event listener it is called from and leave the caller waiting for a
 * timeout instead of an answer.
 */
const drawFrame = async (video: HTMLVideoElement, signal: AbortSignal | null): Promise<Blob> => {
	const { width, height } = getFrameSize(video.videoWidth, video.videoHeight);
	if (width === 0 || height === 0)
	{
		throw new Error(`empty frame size ${video.videoWidth}x${video.videoHeight}`);
	}

	return encodeWithinLimit(video, width, height, PREVIEW_SCALES, signal);
};

/**
 * Encodes the frame at the largest scale it fits the upload channel in. A frame heavier than
 * the channel takes is refused here rather than sent: the server would refuse it anyway, and
 * the reason reaches the user only from this side.
 */
const encodeWithinLimit = async (
	video: HTMLVideoElement,
	width: number,
	height: number,
	scales: number[],
	signal: AbortSignal | null,
): Promise<Blob> => {
	// a step of the ladder is a canvas of its own: the walk stops where the preparation was broken off
	if (signal?.aborted === true)
	{
		throw new Error('the preparation was cancelled');
	}

	const [scale, ...smaller] = scales;
	const frame: Blob = await encodeFrame(video, Math.floor(width * scale), Math.floor(height * scale));

	if (frame.size <= StickerFileLimit.previewMaxSize)
	{
		return frame;
	}

	if (smaller.length === 0)
	{
		throw new PreviewFrameError(
			PreviewFrameErrorCode.fileLimitExceeded,
			`the frame stays heavier than the uploader takes: ${frame.size}`,
		);
	}

	return encodeWithinLimit(video, width, height, smaller, signal);
};

/** The format the portal reads. Asked of the server rather than guessed: only it knows its own decoders. */
const getPreviewMimeType = (): string => {
	return FeatureManager.isFeatureAvailable(Feature.stickerPreviewWebpSupported)
		? WEBP_MIME_TYPE
		: PNG_MIME_TYPE
	;
};

const encodeFrame = (video: HTMLVideoElement, width: number, height: number): Promise<Blob> => {
	return new Promise((resolve, reject) => {
		const canvas: HTMLCanvasElement = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;

		const context: CanvasRenderingContext2D | null = canvas.getContext('2d');
		if (context === null)
		{
			reject(new Error('the browser gave no 2d context'));

			return;
		}

		// nothing is painted under the frame, so its transparency survives
		context.drawImage(video, 0, 0, width, height);
		canvas.toBlob(
			(frame: Blob | null) => (frame === null ? reject(new Error('the frame gave no image')) : resolve(frame)),
			getPreviewMimeType(),
			PREVIEW_QUALITY,
		);
	});
};

const getFrameSize = (width: number, height: number): { width: number, height: number } => {
	const limit = StickerFileLimit.webmMaxResolution;
	// ratio is capped at 1: a sticker smaller than the limit is never blown up
	const ratio = Math.min(limit / width, limit / height, 1);

	return { width: Math.floor(width * ratio), height: Math.floor(height * ratio) };
};

// a browser without webp encoding silently answers png, so the name follows the bytes
const buildPreviewName = (file: File, frame: Blob): string => {
	// the frame is named by the type it came back as; the type asked for answers for a blob that has none
	const extension = getExtensionFromType(frame.type) || getExtensionFromType(getPreviewMimeType());

	return `${getFilenameWithoutExtension(file.name)}.${extension}`;
};

const describeMediaError = (video: HTMLVideoElement): string => {
	const error = video.error;

	return error === null ? 'the element reported an error' : `media error ${error.code}: ${error.message}`;
};

const describeMetadata = (metadata: VideoMetadata): string => {
	return `${metadata.width}x${metadata.height}, duration ${metadata.duration}`;
};

const releaseVideo = (video: HTMLVideoElement, objectUrl: string): void => {
	releaseVideoElement(video);
	video.remove();
	URL.revokeObjectURL(objectUrl);
};

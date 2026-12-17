import { ajax, Browser, Runtime, Type } from 'main.core';
import { type ResizeImageOptions, type createVideoPreview, type isSupportedVideo } from 'ui.uploader.core';

const ACTION = 'disk.api.file.attachVideoFrame';

const FRAME_OPTIONS: ResizeImageOptions = {
	width: 1280,
	height: 720,
	mode: 'contain',
	upscale: false,
	mimeType: 'image/jpeg',
	quality: 0.85,
};

const SEEK_TIME = 0;

// The part of ui.uploader.core the sender uses. Loaded on demand: the folder list includes
// disk.thumbnail for the ready listener alone and must not pay for the uploader core.
type UploaderCoreExports = {
	isSupportedVideo: typeof isSupportedVideo;
	createVideoPreview: typeof createVideoPreview;
};

// Contents the page has already tried, by file id and size: a frame is taken once, whatever the outcome.
// A new content of the same file is a new try.
const attempted: Set<string> = new Set();

/**
 * Sends the first frame of a just uploaded video, so the file gets its thumbnail without waiting for
 * the background conversion. Never throws: a failed frame leaves the file to the server.
 */
export class VideoFrameSender
{
	static send(file: File | Blob, fileName: string, fileId: number): Promise<boolean>
	{
		const attemptKey = `${fileId}:${file.size}`;
		if (!Type.isInteger(fileId) || fileId <= 0 || attempted.has(attemptKey))
		{
			return Promise.resolve(false);
		}

		if (Browser.isSafari())
		{
			return Promise.resolve(false);
		}

		// A known non-video type is refused before the uploader core is loaded: most uploads are not videos.
		if (Type.isStringFilled(file.type) && !/^video\//i.test(file.type))
		{
			return Promise.resolve(false);
		}

		attempted.add(attemptKey);

		return (Runtime.loadExtension('ui.uploader.core') as unknown as Promise<UploaderCoreExports>)
			.then((core: UploaderCoreExports): Promise<boolean> | boolean => {
				if (!core.isSupportedVideo(fileName, Type.isStringFilled(file.type) ? file.type : null))
				{
					return false;
				}

				return VideoFrameSender.#sendFrame(core, file, fileId);
			})
			.catch((error: unknown) => {
				// eslint-disable-next-line no-console
				console.warn('disk.thumbnail: video frame was not sent', error);

				return false;
			})
		;
	}

	static #sendFrame(core: UploaderCoreExports, file: File | Blob, fileId: number): Promise<boolean>
	{
		return core.createVideoPreview(file, FRAME_OPTIONS, SEEK_TIME)
			.then(({ preview }) => {
				const data = new FormData();
				data.append('fileId', String(fileId));
				// The server refuses the frame when the file has got another content meanwhile.
				data.append('size', String(file.size));
				data.append('frame', preview, 'frame.jpg');

				return ajax.runAction(ACTION, { data });
			})
			.then((response: { data?: { accepted?: unknown } }) => response?.data?.accepted === true)
		;
	}
}

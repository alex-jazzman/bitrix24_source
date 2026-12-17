import { Filter, UploaderError, UploaderEvent, type Uploader, type UploaderFile } from 'ui.uploader.core';

import { ErrorCode, StickerFileLimit, StickerType } from 'im.v2.const';
import { getFileLimitMessage, getUnreadableFileMessage, getUploadErrorMessage } from 'im.v2.lib.sticker';

import { prepareAnimatedSticker, PreviewFrameErrorCode } from './preview-frame';
import { resolveFileStickerFormat, WEBP_MIME_TYPE } from './sticker-format';

/**
 * A file over the limits is refused with the very text the server refusal gets: the same file
 * meets the same limits either way, so both sides name them from one source. Every other way
 * of failing here - a file that would not open, a frame that never came - means the same to
 * its owner and is told by the phrase of a file that could not be read.
 */
const getAnimatedRejectReason = (errorCode: string): string => {
	if (errorCode === PreviewFrameErrorCode.fileLimitExceeded)
	{
		return getFileLimitMessage(StickerType.webm);
	}

	return getUnreadableFileMessage();
};

/**
 * Preparing an animation decodes it in a hidden player and draws its frame on a canvas, and the
 * files reach the filter all at once: a file the user picked is loaded within the same tick, so
 * nothing above holds the fifty the widget takes apart. Two at a time keep the form responsive
 * while the rest wait their turn.
 */
const MAX_PARALLEL_PREPARATIONS = 2;

export type UploaderFilterOptions = {
	withAnimatedStickers?: boolean,
	onPreviewReady: (file: UploaderFile, previewFile: File) => void,
};

export class UploaderFilter extends Filter
{
	#withAnimatedStickers: boolean;
	#onPreviewReady: (file: UploaderFile, previewFile: File) => void;
	#preparationsInProgress: number = 0;
	#preparationsWaiting: Array<() => void> = [];
	#cancellation: AbortController = new AbortController();
	#isDestroyed: boolean = false;

	constructor(uploader: Uploader, filterOptions: UploaderFilterOptions)
	{
		super(uploader, filterOptions);

		this.#withAnimatedStickers = filterOptions.withAnimatedStickers === true;
		this.#onPreviewReady = filterOptions.onPreviewReady;
		uploader?.subscribe(UploaderEvent.DESTROY, () => this.#onUploaderDestroy());
	}

	/**
	 * The form is closed: the files it still held are not prepared any more. The one being prepared
	 * gives its player back at once, and the ones waiting for a slot are let go untouched - fifty
	 * files at two slots and five seconds of waiting each would go on decoding for minutes after
	 * the uploader that asked for them is gone.
	 */
	#onUploaderDestroy(): void
	{
		this.#isDestroyed = true;
		this.#cancellation.abort();

		const waiting: Array<() => void> = this.#preparationsWaiting;
		this.#preparationsWaiting = [];
		this.#preparationsInProgress = 0;
		waiting.forEach((resume: () => void) => resume());
	}

	// every file is judged by the rules of its own kind, whatever the rest of the pack is made of
	async apply(file: UploaderFile): Promise
	{
		// the one place the kind of a file is settled: the rest of the form goes by the answer left here
		const format: string | null = await resolveFileStickerFormat(file);

		// bytes of neither kind the form takes make no sticker, whatever the name and the type say of
		// them: sent, they would be refused by the server for what they are, only later and without a frame
		if (format === null)
		{
			throw new UploaderError(
				'UPLOADING_ERROR',
				getUploadErrorMessage(ErrorCode.sticker.wrongFileFormat),
			);
		}

		if (format === StickerType.webm)
		{
			// the kind of a file is settled by its content here, so the availability of animations is
			// met here too. Most of what would reach this line is stopped above: ui.uploader.core takes
			// apart every file whose name carries a picture extension and refuses the one whose bytes
			// are of another kind. It goes by the extension alone, though, so an animation the picker
			// gave a picture type to under a name of any other extension walks past it - and without
			// this it would be prepared and uploaded only to be refused by the server
			if (!this.#withAnimatedStickers)
			{
				throw new UploaderError(
					'UPLOADING_ERROR',
					getUploadErrorMessage(ErrorCode.sticker.wrongFileFormat),
				);
			}

			await this.#prepareAnimated(file);
		}
		// animation belongs to webm here, and a webp carrying one breaks no limit of a picture: it is
		// refused for what it is, by the very text the server refusal of such a file is told with
		else if (file.getType() === WEBP_MIME_TYPE && file.isAnimated())
		{
			throw new UploaderError(
				'UPLOADING_ERROR',
				getUploadErrorMessage(ErrorCode.sticker.wrongFileFormat),
			);
		}
		else if (!this.#isValid(file))
		{
			throw new UploaderError('UPLOADING_ERROR', getFileLimitMessage(StickerType.image));
		}
	}

	async #prepareAnimated(file: UploaderFile): Promise
	{
		// the form went away while the kind of the file was being settled: it never queues for a slot
		if (this.#isDestroyed)
		{
			return;
		}

		await this.#takePreparationSlot();

		try
		{
			// the form went away while the file waited its turn: no player is made for it at all
			if (this.#isDestroyed)
			{
				return;
			}

			await prepareAnimatedSticker(file.getBinary(), this.#cancellation.signal).then(
				({ previewFile }) => {
					// the tile shows the very frame the pack will get; ui makes none of its own in Safari
					file.setClientPreview(previewFile);
					this.#onPreviewReady(file, previewFile);
				},
				(error) => {
					// a preparation the closing of the form broke off is a refusal told to nobody
					if (this.#isDestroyed)
					{
						return;
					}

					throw new UploaderError('UPLOADING_ERROR', getAnimatedRejectReason(error.code));
				},
			);
		}
		finally
		{
			this.#releasePreparationSlot();
		}
	}

	#takePreparationSlot(): Promise
	{
		if (this.#preparationsInProgress < MAX_PARALLEL_PREPARATIONS)
		{
			this.#preparationsInProgress += 1;

			return Promise.resolve();
		}

		return new Promise((resolve) => {
			this.#preparationsWaiting.push(resolve);
		});
	}

	// the slot is handed over rather than given back: a file that waited for it starts on the spot
	#releasePreparationSlot(): void
	{
		// the queue is gone with the form, and the count of the slots along with it
		if (this.#isDestroyed)
		{
			return;
		}

		const next: (() => void) | void = this.#preparationsWaiting.shift();
		if (next)
		{
			next();

			return;
		}

		this.#preparationsInProgress -= 1;
	}

	/**
	 * A picture is held to the limits of a picture, whatever of the raster kinds it is: the server
	 * weighs and measures webp, png and jpeg alike, so a file stopped here is one the server would
	 * refuse anyway - and stopped here it is refused by the very text that refusal is told with,
	 * before a byte of it is sent. Animation is no limit of a picture and is settled before this.
	 */
	#isValid(file: UploaderFile): boolean
	{
		const isAllowedSize = file.getSize() <= StickerFileLimit.imageMaxSize;
		const isAllowedResolution = file.getWidth() <= StickerFileLimit.imageMaxResolution
			&& file.getHeight() <= StickerFileLimit.imageMaxResolution;

		return isAllowedSize && isAllowedResolution;
	}
}

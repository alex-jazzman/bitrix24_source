import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { FilterType, Uploader as FileUploader, UploaderError, UploaderEvent } from 'ui.uploader.core';

import { ErrorCode } from 'im.v2.const';
import { getUnreadableFileMessage, getUploadErrorMessage, isFileRefusal } from 'im.v2.lib.sticker';

import { getKnownFileStickerFormat, getStickerMimeTypes } from './sticker-format';
import { UploaderFilter } from './uploader-filter';

import type { RunActionError } from 'im.v2.lib.rest';
import type { UploaderFile, UploaderOptions } from 'ui.uploader.core';

const CONTROLLER_ACTION = 'im.v2.controller.sticker.stickerUploader';
const MAX_FILES_COUNT = 50;
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
/**
 * The option holds back the loading of the files, not their preparation: a file the user picked is
 * loaded within the same tick, and what the option spaces out is the previews ui.uploader.core makes
 * of the pictures itself. The burst of preparations is held back by the filter of its own.
 */
const MAX_PARALLEL_LOADS = 2;
// webp is what the frame is encoded in; png stays for browsers that cannot encode webp
const PREVIEW_FILE_TYPES = ['image/webp', 'image/png'];
const STICKER_FILE_ID = 'stickerFileId';
const UPLOAD_SIGNATURE_SEPARATOR = '.';

/**
 * The upload is identified by the guid of its file. The client holds the signed token the
 * uploader gave it - the guid followed by a signature - while the server names a refused file
 * by the guid alone, so both sides are cut down to it before they are compared.
 */
const getUploadGuid = (uuid: ?string): string | null => {
	return Type.isStringFilled(uuid) ? uuid.split(UPLOAD_SIGNATURE_SEPARATOR)[0] : null;
};

export type UploadedSticker = {
	uuid: string,
	previewUuid: string | null,
};

/**
 * What the form learns after every change: the stickers the pack is made of, and whether any file
 * is still on its way to the server.
 */
export type StickerUploadState = {
	stickers: UploadedSticker[],
	isUploading: boolean,
};

type StickerUpload = {
	file: UploaderFile,
	// the server stores the upload under a name of its own, and the answer to it renames the file
	fileName: string,
	uuid: string | null,
	previewFile: UploaderFile | null,
	previewUuid: string | null,
	isRefused: boolean,
};

export class Uploader extends EventEmitter
{
	// insertion order is the order of the stickers in the pack
	#stickers: Map<string, StickerUpload> = new Map();
	/**
	 * The stickers a save took to the server, by the id of their file. The server answers for their
	 * uploads from here on: until it does, nothing on this side drops them, or the pack could be written
	 * over uploads that are gone. What the save did not take comes back through takeBackStickers(), what
	 * it took leaves through acceptStickers().
	 */
	#lentStickerIds: Set<string> = new Set();
	#fileUploader: FileUploader = null;
	#previewUploader: FileUploader = null;
	#withAnimatedStickers: boolean;
	static UPLOAD_EVENT = 'uploadedFiles';
	static UPLOAD_ERROR_EVENT = 'uploadError';

	constructor({ withAnimatedStickers = false }: { withAnimatedStickers?: boolean } = {})
	{
		super();
		this.setEventNamespace('BX.Messenger.v2.Textarea.StickersUploader');
		this.#withAnimatedStickers = withAnimatedStickers;
	}

	getOptions(): UploaderOptions
	{
		return {
			controller: CONTROLLER_ACTION,
			multiple: true,
			maxFileCount: MAX_FILES_COUNT,
			maxParallelLoads: MAX_PARALLEL_LOADS,
			autoUpload: true,
			maxFileSize: MAX_FILE_SIZE,
			acceptedFileTypes: this.#getAcceptedFileTypes(),
			// the server judges a sticker by its content, so it has to receive the bytes itself
			serverOptions: { presignedChunkUpload: false },
			events: {
				[UploaderEvent.FILE_ADD_START]: (event) => this.#addSticker(event.getData().file, event.getTarget()),
				[UploaderEvent.FILE_COMPLETE]: (event) => this.#completeSticker(event.getData().file),
				[UploaderEvent.FILE_REMOVE]: (event) => this.#removeSticker(event.getData().file),
				[UploaderEvent.FILE_ERROR]: (event) => this.#failSticker(event.getData()),
			},
			filters: [
				{
					type: FilterType.PREPARATION,
					filter: UploaderFilter,
					options: {
						withAnimatedStickers: this.#withAnimatedStickers,
						onPreviewReady: (file: UploaderFile, previewFile: File) => this.#addPreview(file, previewFile),
					},
				},
			],
		};
	}

	destroy(): void
	{
		this.#previewUploader?.destroy();
		this.#previewUploader = null;
		// the widget owns this one and destroys it itself
		this.#fileUploader = null;
		this.#stickers.clear();
		this.#lentStickerIds.clear();
	}

	/**
	 * The server judges the uploads one by one and names the file of every refusal that belongs
	 * to one. Such a file keeps its tile, and the tile is marked with the refusal the same way a
	 * file the uploader itself stopped is - it is the only place the user sees which of the files
	 * the pack would not take - but the file leaves the pack: it has been uploaded and judged
	 * already, and sending it a second time would earn the same refusal.
	 *
	 * The reason is told from here too: the limits differ by kind of file, and this is the only
	 * side that knows which file the server named. A refusal about the pack as a whole names no
	 * file and is told about elsewhere.
	 *
	 * The answer of the server may close the form together with the tiles, and the notification is
	 * all that stays of the refusal then: it names the file, so the reason is not left without one.
	 */
	refuseStickers(refusals: RunActionError[]): void
	{
		refusals.forEach((refusal: RunActionError) => {
			if (!isFileRefusal(refusal))
			{
				return;
			}

			const sticker: StickerUpload | void = this.#findByUuid(refusal.customData.uuid);
			const reason: string = this.#getRefusalReason(refusal.code, sticker);
			this.#emitError(sticker ? this.#nameFileInReason(sticker, reason) : reason);
			if (sticker)
			{
				this.#markRefused(sticker, refusal.code, reason);
			}
		});

		this.#emitStickers();
	}

	/**
	 * The files the server took are in the pack, and the form has nothing left to do with them: their
	 * tiles leave the form, so that a save after a refused name sends the files that are still here and
	 * not the ones the pack already holds. The server is asked for nothing about them - the uploads
	 * became the files of the pack, and there is no upload left to drop.
	 */
	acceptStickers(uuids: string[]): void
	{
		uuids.forEach((uuid: string) => {
			const sticker: StickerUpload | void = this.#findByUuid(uuid);
			if (!sticker)
			{
				return;
			}

			this.#lentStickerIds.delete(sticker.file.getId());
			this.#leaveWithoutAWord(sticker);
		});

		this.#holdQuotaForRefused();
		this.#emitStickers();
	}

	/**
	 * A save takes the uploads of these stickers to the server, and the server answers for them from
	 * here on. The save names either half of a pair, and both halves belong to the same sticker.
	 */
	lendStickers(uuids: string[]): void
	{
		uuids.forEach((uuid: string) => {
			const sticker: StickerUpload | void = this.#findByUuid(uuid);
			if (sticker)
			{
				this.#lentStickerIds.add(sticker.file.getId());
			}
		});
	}

	/**
	 * The save has answered: the stickers it did not take are the form's again, and leave the way any
	 * sticker of the form does. The ones it took leave through acceptStickers().
	 */
	takeBackStickers(uuids: string[]): void
	{
		uuids.forEach((uuid: string) => {
			const sticker: StickerUpload | void = this.#findByUuid(uuid);
			if (sticker)
			{
				this.#lentStickerIds.delete(sticker.file.getId());
			}
		});
	}

	/**
	 * The form goes while a save is out with the uploads of some of its stickers. The widget drops
	 * every upload it still holds from the server when it goes, and these must not be among them: the
	 * server is writing them into the pack. They leave the widget with no word to the server, the way
	 * the accepted ones do, and the server answers for them.
	 */
	detachLentStickers(): void
	{
		this.#lentStickerIds.forEach((fileId: string) => {
			const sticker: StickerUpload | void = this.#stickers.get(fileId);
			if (sticker)
			{
				this.#leaveWithoutAWord(sticker);
			}
		});

		this.#lentStickerIds.clear();
	}

	#leaveWithoutAWord(sticker: StickerUpload): void
	{
		// the record goes first: the removal of the tile reports back, and the report must find no upload to drop
		this.#stickers.delete(sticker.file.getId());
		sticker.previewFile?.remove({ removeFromServer: false });
		sticker.file.remove({ removeFromServer: false });
	}

	#nameFileInReason(sticker: StickerUpload, reason: string): string
	{
		return Loc.getMessage('IM_STICKER_PACK_FORM_FILE_REFUSED', {
			'#FILE_NAME#': sticker.fileName,
			'#REASON#': reason,
		});
	}

	// a file the form no longer holds tells no kind, and limits of the wrong kind are worse than none
	#getRefusalReason(errorCode: string, sticker: StickerUpload | void): string
	{
		const stickerType: string | null = getKnownFileStickerFormat(sticker?.file);

		return getUploadErrorMessage(errorCode, stickerType)
			?? Loc.getMessage('IM_STICKER_PACK_FORM_UPLOADING_ERROR');
	}

	#getAcceptedFileTypes(): string[]
	{
		return getStickerMimeTypes(this.#withAnimatedStickers);
	}

	// the widget owns the uploader, and the events it sends are the only way from here to the quota it keeps
	#addSticker(file: UploaderFile, fileUploader: FileUploader): void
	{
		this.#fileUploader ??= fileUploader;

		this.#stickers.set(file.getId(), {
			file,
			fileName: file.getName(),
			uuid: null,
			previewFile: null,
			previewUuid: null,
			isRefused: false,
		});

		// the pack has not changed yet, but the form has something to wait for now
		this.#emitStickers();
	}

	#completeSticker(file: UploaderFile): void
	{
		const sticker: StickerUpload | void = this.#stickers.get(file.getId());
		if (!sticker)
		{
			return;
		}

		// the tile shows the name the user picked the file under, not the one the server stored it under
		file.setName(sticker.fileName);
		if (!file.getServerFileId())
		{
			return;
		}

		sticker.uuid = file.getServerFileId();
		// the frame may be refused while the file is still on its way, and only now there is an upload to drop
		if (sticker.isRefused)
		{
			this.#dropUpload(sticker);

			return;
		}

		this.#emitStickers();
	}

	#removeSticker(file: UploaderFile): void
	{
		this.#dropPreview(file.getId());
		this.#stickers.delete(file.getId());

		this.#holdQuotaForRefused();
		this.#emitStickers();
	}

	// the reason is told outside as well: the tile of ui shows it under the pointer only
	#failSticker({ file, error }: { file: UploaderFile, error: UploaderError }): void
	{
		this.#emitError(error?.getMessage() || Loc.getMessage('IM_STICKER_PACK_FORM_UPLOADING_ERROR'));
		this.#refuse(file);
	}

	/**
	 * The uploader has marked the tile itself by the time it tells of a refusal of its own, so the
	 * file is only taken out of the pack here.
	 */
	#refuse(file: UploaderFile): void
	{
		this.#refuseSticker(file.getId());

		this.#emitStickers();
	}

	/**
	 * The tile of the widget draws the errors of its file, and a refusal the uploader knows nothing
	 * about - the answer of the server, a frame that never reached it - is put there from here: an
	 * unmarked tile of an uploaded file looks accepted.
	 */
	#markRefused(sticker: StickerUpload, errorCode: string, reason: string): void
	{
		sticker.file.addError(new UploaderError(errorCode, reason));
		this.#refuseSticker(sticker.file.getId());
	}

	/**
	 * One answer to every refusal of a file: the tile stays - it is the only place the user sees
	 * which of the files the pack would not take - and the file leaves the pack, because a file
	 * judged once would earn the same refusal a second time.
	 */
	#refuseSticker(fileId: string): void
	{
		// the frame goes with it: left alone it would stay on the server for good
		this.#dropPreview(fileId);

		const sticker: StickerUpload | void = this.#stickers.get(fileId);
		if (sticker)
		{
			sticker.isRefused = true;
			this.#dropUpload(sticker);
		}

		this.#holdQuotaForRefused();
	}

	/**
	 * A file the pack refused is never named to the server again, so nothing on that side would ever
	 * remove it: the server is asked to drop it from here, the way the widget asks on a removed tile.
	 * The tile itself stays in the widget with the reason, so the widget is not the one to ask.
	 */
	#dropUpload(sticker: StickerUpload): void
	{
		// a file that never reached the server has nothing to drop there
		if (sticker.uuid === null)
		{
			return;
		}

		this.#fileUploader?.getServer().createRemoveController()?.remove(sticker.file);
	}

	/**
	 * The tile of a refused file stays, and the uploader counts every file it still holds against the
	 * limit: fifty refusals in a row would leave the user unable to pick a replacement until every tile
	 * is cleared by hand. The refused ones are kept out of the count instead - the limit is the fifty
	 * files a pack takes, not fifty attempts at them.
	 */
	#holdQuotaForRefused(): void
	{
		const refused: number = [...this.#stickers.values()]
			.filter((sticker: StickerUpload) => sticker.isRefused)
			.length
		;

		this.#fileUploader?.setMaxFileCount(MAX_FILES_COUNT + refused);
	}

	// the pair lives and dies together
	#dropPreview(fileId: string): void
	{
		const sticker: StickerUpload | void = this.#stickers.get(fileId);
		if (!sticker?.previewFile)
		{
			return;
		}

		this.#previewUploader.removeFile(sticker.previewFile);
		sticker.previewFile = null;
	}

	/**
	 * The frame goes to an uploader of its own: the widget shows a tile for every file of
	 * its uploader, and the user has added one sticker, not two files.
	 *
	 * Taking the frame takes seconds, and the file can leave the form meanwhile: a frame queued
	 * for a file that is gone would reach the server with nothing left to remove it by.
	 */
	#addPreview(file: UploaderFile, previewFile: File): void
	{
		const sticker: StickerUpload | void = this.#stickers.get(file.getId());
		if (!sticker)
		{
			return;
		}

		sticker.previewFile = this.#getPreviewUploader().addFile(previewFile);
		sticker.previewFile.setCustomData(STICKER_FILE_ID, file.getId());
	}

	#completePreview(previewFile: UploaderFile): void
	{
		const sticker: StickerUpload | void = this.#stickers.get(previewFile.getCustomData(STICKER_FILE_ID));
		if (!sticker)
		{
			return;
		}

		sticker.previewUuid = previewFile.getServerFileId();
		this.#emitStickers();
	}

	/**
	 * A frame has no tile of its own, and a sticker without the frame never becomes ready: left
	 * alone it would keep the form waiting forever, so the pair leaves the pack. The tile of the
	 * sticker stays and carries the refusal, as it does for a refusal of any other kind.
	 */
	#failPreview({ file }: { file: UploaderFile }): void
	{
		const reason: string = getUnreadableFileMessage();
		this.#emitError(reason);

		const sticker: StickerUpload | void = this.#stickers.get(file?.getCustomData(STICKER_FILE_ID));
		if (!sticker)
		{
			return;
		}

		// the same code the server refuses a sticker whose frame never came with
		this.#markRefused(sticker, ErrorCode.sticker.previewRequired, reason);
		this.#emitStickers();
	}

	// the server names either half of the pair, and both of them belong to the same sticker
	#findByUuid(uuid: ?string): StickerUpload | void
	{
		const guid = getUploadGuid(uuid);
		if (guid === null)
		{
			return undefined;
		}

		return [...this.#stickers.values()].find((sticker: StickerUpload) => {
			return getUploadGuid(sticker.uuid) === guid || getUploadGuid(sticker.previewUuid) === guid;
		});
	}

	#getPreviewUploader(): FileUploader
	{
		this.#previewUploader ??= new FileUploader({
			controller: CONTROLLER_ACTION,
			multiple: true,
			autoUpload: true,
			maxFileSize: MAX_FILE_SIZE,
			acceptedFileTypes: PREVIEW_FILE_TYPES,
			serverOptions: { presignedChunkUpload: false },
			events: {
				[UploaderEvent.FILE_COMPLETE]: (event) => this.#completePreview(event.getData().file),
				[UploaderEvent.FILE_ERROR]: (event) => this.#failPreview(event.getData()),
			},
		});

		return this.#previewUploader;
	}

	#emitStickers(): void
	{
		const stickers: StickerUpload[] = [...this.#stickers.values()];
		const state: StickerUploadState = {
			stickers: stickers
				.filter((sticker: StickerUpload) => this.#isReady(sticker))
				.map(({ uuid, previewUuid }: StickerUpload) => ({ uuid, previewUuid })),
			// a file still on its way is in no pack yet: saving now would leave it out silently
			isUploading: stickers.some((sticker: StickerUpload) => this.#isUploading(sticker)),
		};

		this.emit(Uploader.UPLOAD_EVENT, state);
	}

	#emitError(message: string): void
	{
		this.emit(Uploader.UPLOAD_ERROR_EVENT, { message });
	}

	// an animated sticker without its frame is refused by the server, so it waits for the pair
	#isReady(sticker: StickerUpload): boolean
	{
		if (sticker.isRefused || sticker.uuid === null)
		{
			return false;
		}

		return sticker.previewFile === null || sticker.previewUuid !== null;
	}

	#isUploading(sticker: StickerUpload): boolean
	{
		return !sticker.isRefused && !this.#isReady(sticker);
	}
}

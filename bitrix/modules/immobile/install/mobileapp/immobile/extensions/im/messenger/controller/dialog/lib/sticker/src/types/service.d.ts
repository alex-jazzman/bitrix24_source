import {RecentStickerState, StickerPackState, StickerState} from "../../../../../../model/sticker-pack/src/types";

export type UploadingStickerData = {
	stickerId: string,
	status: 'progress' | 'complete' | 'error',
	/** Reason this side refused the file; a file that reached the uploader carries none. */
	errorCode: AnimatedStickerErrorCode | null,
	isAnimated: boolean,
	/** Whether the tile can play the file itself; false for a picture and for an unreadable video. */
	isPlayable: boolean,
	serverFileId: string | null,
	previewLocalUrl: string | null,
	previewServerFileId: string | null,
	localUrl: string,
	/** Name the file was picked under: how a refusal calls it once the tile is gone. */
	name: string,
	width: number,
	height: number,
	progress: number,
}

/** A file the pack did not take, named the way the user picked it, and the reason it was refused. */
export type StickerRefusalNotice = {
	name: string,
	reason: string,
}

/** An uploaded sticker on the wire: an animated one goes together with its frame. */
export type StickerUploadItem = {
	uuid: string,
	previewUuid: string | null,
}

/**
 * A refusal of a single upload. `customData.uuid` names the file it belongs to; a refusal
 * about the pack as a whole carries none.
 */
export type StickerRefusal = {
	code: string,
	message?: string,
	customData?: { uuid?: string },
}

/** Answer of an action that judges the uploads file by file: data and refusals come together. */
export type StickerUploadOutcome = {
	data: StickerPackGetResult | null,
	refusals: Array<StickerRefusal>,
}

/** Outcome of an upload the server judged file by file, as the form sees it. */
export type StickerSaveResult = {
	isSaved: boolean,
	refusals: Array<StickerRefusal>,
}

declare type StickerPackLoadResult = {
	packs: Array<StickerPackState>,
	stickers: Array<StickerState>,
	recentStickers: Array<RecentStickerState>,
	hasNextPage: boolean
};

declare type StickerPackTailResult = {
	packs: Array<StickerPackState>,
	stickers: Array<StickerState>,
	hasNextPage: boolean
};

declare type StickerPackGetResult = {
	pack: StickerPackState,
	stickers: Array<StickerState>,
};
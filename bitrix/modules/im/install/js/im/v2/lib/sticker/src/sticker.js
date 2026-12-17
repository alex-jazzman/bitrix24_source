import { Loc, Type } from 'main.core';

import { ErrorCode, StickerFileLimit, StickerType } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';

import type { ImModelStickerPack, ImModelStickerPackIdentifier } from 'im.v2.model';

export const RecentPackId = 0;
export const RecentPackType = 'recent';

const BYTES_IN_KILOBYTE = 1024;
const MILLISECONDS_IN_SECOND = 1000;

/**
 * A file that could not be read is refused under several codes - damaged, of a codec nothing here
 * decodes - and told by one phrase. The codes differ where the checks differ; the phrase differs
 * only where the owner of the file has something different to do, and there is nothing to do with
 * either of them.
 */
const UNREADABLE_FILE_PHRASE = 'IM_LIB_STICKER_ERROR_UNREADABLE_FILE';

/**
 * The refusal by format names the formats that would pass, and animation belongs there only where the
 * portal takes animated stickers: with the feature off a webm is refused by this very code, and naming
 * webm in its own refusal sends the owner of the file back with the same file.
 */
const WRONG_FORMAT_PHRASE = 'IM_LIB_STICKER_ERROR_WRONG_FILE_FORMAT';
const WRONG_FORMAT_WITH_ANIMATION_PHRASE = 'IM_LIB_STICKER_ERROR_WRONG_FILE_FORMAT_ALL';

// Reasons the server refuses an uploaded file; every other error code is not about a file.
const UPLOAD_ERROR_PHRASE = {
	[ErrorCode.sticker.wrongFileFormat]: WRONG_FORMAT_PHRASE,
	[ErrorCode.sticker.wrongVideoCodec]: UNREADABLE_FILE_PHRASE,
	[ErrorCode.sticker.brokenFile]: UNREADABLE_FILE_PHRASE,
	// the animation itself was read: it is its frame that never came, and a second try is worth making
	[ErrorCode.sticker.previewRequired]: 'IM_LIB_STICKER_ERROR_PREVIEW_REQUIRED',
};

/**
 * An animation and a picture are weighed by rules of their own, and only an animation has a
 * duration and a frame rate at all, so the limits are named by a text of their kind.
 */
const FILE_LIMIT_PHRASE = {
	[StickerType.webm]: 'IM_LIB_STICKER_ERROR_FILE_LIMIT_EXCEEDED_WEBM',
	[StickerType.image]: 'IM_LIB_STICKER_ERROR_FILE_LIMIT_EXCEEDED_IMAGE',
};

// the limits are counted in bytes and milliseconds, and a text of a limit carries whole units only
const getFileLimitReplacements = (stickerType: string): { [placeholder: string]: number } => {
	if (stickerType === StickerType.webm)
	{
		return {
			'#RESOLUTION#': StickerFileLimit.webmMaxResolution,
			'#SIZE#': Math.floor(StickerFileLimit.webmMaxSize / BYTES_IN_KILOBYTE),
			'#DURATION#': Math.floor(StickerFileLimit.webmMaxDuration / MILLISECONDS_IN_SECOND),
			'#FRAME_RATE#': StickerFileLimit.webmMaxFrameRate,
		};
	}

	return {
		'#RESOLUTION#': StickerFileLimit.imageMaxResolution,
		'#SIZE#': Math.floor(StickerFileLimit.imageMaxSize / BYTES_IN_KILOBYTE),
	};
};

/**
 * Names the limits a file of the given kind is held to - the same text on both sides, whether
 * the file was stopped here or refused by the server. A file of an unknown kind gets the limits
 * named for none of them: numbers of the wrong kind would send the user to fix what fits already.
 */
export const getFileLimitMessage = (stickerType: ?string): string => {
	const phraseCode = FILE_LIMIT_PHRASE[stickerType];

	return phraseCode
		? Loc.getMessage(phraseCode, getFileLimitReplacements(stickerType))
		: Loc.getMessage('IM_LIB_STICKER_ERROR_FILE_LIMIT_EXCEEDED');
};

/**
 * Names a file the client could not read - the same text the server refusal of such a file is
 * told with, so a file stopped here and a file stopped there are refused by one phrase.
 */
export const getUnreadableFileMessage = (): string => {
	return Loc.getMessage(UNREADABLE_FILE_PHRASE);
};

/** A refusal that belongs to a file names it; the rest is about the pack or the request itself. */
export const isFileRefusal = (error: { customData?: { uuid?: string } }): boolean => {
	return Type.isStringFilled(error?.customData?.uuid);
};

export const getUploadErrorMessage = (errorCode: string, stickerType: ?string = null): string | null => {
	if (errorCode === ErrorCode.sticker.fileLimitExceeded)
	{
		return getFileLimitMessage(stickerType);
	}

	const phraseCode = UPLOAD_ERROR_PHRASE[errorCode];
	if (!phraseCode)
	{
		return null;
	}

	if (phraseCode === WRONG_FORMAT_PHRASE && FeatureManager.isFeatureAvailable(Feature.animatedStickersAvailable))
	{
		return Loc.getMessage(WRONG_FORMAT_WITH_ANIMATION_PHRASE);
	}

	return Loc.getMessage(phraseCode);
};

export const StickerManager = {
	getRecentPack(): ImModelStickerPack
	{
		return {
			id: RecentPackId,
			key: `${RecentPackId}:${RecentPackType}`,
			type: RecentPackType,
			name: Loc.getMessage('IM_LIB_STICKER_PACK_RECENT'),
			authorId: null,
		};
	},
	isRecentPack(pack: ImModelStickerPackIdentifier): boolean
	{
		return pack.id === RecentPackId && pack.type === RecentPackType;
	},
};

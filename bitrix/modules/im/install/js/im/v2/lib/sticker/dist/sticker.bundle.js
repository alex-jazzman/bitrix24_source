/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_const, im_v2_lib_feature) {
	'use strict';

	const RecentPackId = 0;
	const RecentPackType = 'recent';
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
		[im_v2_const.ErrorCode.sticker.wrongFileFormat]: WRONG_FORMAT_PHRASE,
		[im_v2_const.ErrorCode.sticker.wrongVideoCodec]: UNREADABLE_FILE_PHRASE,
		[im_v2_const.ErrorCode.sticker.brokenFile]: UNREADABLE_FILE_PHRASE,
		// the animation itself was read: it is its frame that never came, and a second try is worth making
		[im_v2_const.ErrorCode.sticker.previewRequired]: 'IM_LIB_STICKER_ERROR_PREVIEW_REQUIRED'
	};

	/**
	 * An animation and a picture are weighed by rules of their own, and only an animation has a
	 * duration and a frame rate at all, so the limits are named by a text of their kind.
	 */
	const FILE_LIMIT_PHRASE = {
		[im_v2_const.StickerType.webm]: 'IM_LIB_STICKER_ERROR_FILE_LIMIT_EXCEEDED_WEBM',
		[im_v2_const.StickerType.image]: 'IM_LIB_STICKER_ERROR_FILE_LIMIT_EXCEEDED_IMAGE'
	};

	// the limits are counted in bytes and milliseconds, and a text of a limit carries whole units only
	const getFileLimitReplacements = stickerType => {
		if (stickerType === im_v2_const.StickerType.webm) {
			return {
				'#RESOLUTION#': im_v2_const.StickerFileLimit.webmMaxResolution,
				'#SIZE#': Math.floor(im_v2_const.StickerFileLimit.webmMaxSize / BYTES_IN_KILOBYTE),
				'#DURATION#': Math.floor(im_v2_const.StickerFileLimit.webmMaxDuration / MILLISECONDS_IN_SECOND),
				'#FRAME_RATE#': im_v2_const.StickerFileLimit.webmMaxFrameRate
			};
		}
		return {
			'#RESOLUTION#': im_v2_const.StickerFileLimit.imageMaxResolution,
			'#SIZE#': Math.floor(im_v2_const.StickerFileLimit.imageMaxSize / BYTES_IN_KILOBYTE)
		};
	};

	/**
	 * Names the limits a file of the given kind is held to - the same text on both sides, whether
	 * the file was stopped here or refused by the server. A file of an unknown kind gets the limits
	 * named for none of them: numbers of the wrong kind would send the user to fix what fits already.
	 */
	const getFileLimitMessage = stickerType => {
		const phraseCode = FILE_LIMIT_PHRASE[stickerType];
		return phraseCode ? main_core.Loc.getMessage(phraseCode, getFileLimitReplacements(stickerType)) : main_core.Loc.getMessage('IM_LIB_STICKER_ERROR_FILE_LIMIT_EXCEEDED');
	};

	/**
	 * Names a file the client could not read - the same text the server refusal of such a file is
	 * told with, so a file stopped here and a file stopped there are refused by one phrase.
	 */
	const getUnreadableFileMessage = () => {
		return main_core.Loc.getMessage(UNREADABLE_FILE_PHRASE);
	};

	/** A refusal that belongs to a file names it; the rest is about the pack or the request itself. */
	const isFileRefusal = error => {
		return main_core.Type.isStringFilled(error?.customData?.uuid);
	};
	const getUploadErrorMessage = (errorCode, stickerType = null) => {
		if (errorCode === im_v2_const.ErrorCode.sticker.fileLimitExceeded) {
			return getFileLimitMessage(stickerType);
		}
		const phraseCode = UPLOAD_ERROR_PHRASE[errorCode];
		if (!phraseCode) {
			return null;
		}
		if (phraseCode === WRONG_FORMAT_PHRASE && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.animatedStickersAvailable)) {
			return main_core.Loc.getMessage(WRONG_FORMAT_WITH_ANIMATION_PHRASE);
		}
		return main_core.Loc.getMessage(phraseCode);
	};
	const StickerManager = {
		getRecentPack() {
			return {
				id: RecentPackId,
				key: `${RecentPackId}:${RecentPackType}`,
				type: RecentPackType,
				name: main_core.Loc.getMessage('IM_LIB_STICKER_PACK_RECENT'),
				authorId: null
			};
		},
		isRecentPack(pack) {
			return pack.id === RecentPackId && pack.type === RecentPackType;
		}
	};

	exports.RecentPackId = RecentPackId;
	exports.RecentPackType = RecentPackType;
	exports.StickerManager = StickerManager;
	exports.getFileLimitMessage = getFileLimitMessage;
	exports.getUnreadableFileMessage = getUnreadableFileMessage;
	exports.getUploadErrorMessage = getUploadErrorMessage;
	exports.isFileRefusal = isFileRefusal;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Messenger.v2.Const, BX.Messenger.v2.Lib);
//# sourceMappingURL=sticker.bundle.js.map

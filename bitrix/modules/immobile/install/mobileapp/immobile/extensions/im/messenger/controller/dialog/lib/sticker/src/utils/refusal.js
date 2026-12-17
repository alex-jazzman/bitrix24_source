/**
 * @module im/messenger/controller/dialog/lib/sticker/src/utils/refusal
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/utils/refusal', (require, exports, module) => {
	const { Type } = require('type');

	const { Loc } = require('im/messenger/loc');

	const { StickerLimit, AnimatedStickerError } = require('im/messenger/controller/dialog/lib/sticker/src/const');
	const { Feature } = require('im/messenger/lib/feature');

	const BYTES_IN_KILOBYTE = 1024;
	const MILLISECONDS_IN_SECOND = 1000;

	/**
	 * A file that could not be read is refused under several codes - damaged, of no known format,
	 * of a codec the native layer cannot decode - and told by one phrase. The codes differ where
	 * the checks differ; the phrase differs only where the owner of the file has something
	 * different to do, and here there is nothing to do with any of them.
	 */
	const FILE_NOT_READ_PHRASE = 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_UNREADABLE_FILE';

	/**
	 * A frame that never came is the one refusal of this kind worth trying again: the animation
	 * itself was read to the end, and the frame is taken beside it.
	 */
	const FRAME_NOT_TAKEN_PHRASE = 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_PREVIEW_REQUIRED';

	/**
	 * The refusal by format names the formats that would pass, and animation belongs there only where
	 * this build can make an animated sticker: otherwise a webm is refused by this very code, and
	 * naming webm in its own refusal sends the owner of the file back with the same file.
	 */
	const WRONG_FORMAT_PHRASE = 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_WRONG_FILE_FORMAT';
	const WRONG_FORMAT_WITH_ANIMATION_PHRASE = 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_WRONG_FILE_FORMAT_ALL';

	/**
	 * Reasons an upload is refused, by the code the server answers with. `IMAGE_LIMIT_EXCEEDED`
	 * and `UNKNOWN_FILE_LIMIT_EXCEEDED` are the client readings of `FILE_LIMIT_EXCEEDED` against
	 * the file it came for: a picture is weighed by limits of its own and has no duration to name,
	 * while a file this side can no longer find belongs to no known kind, so its phrase names the
	 * broken rule and no number at all. `PACK_IS_BUSY` is left out on purpose: a set changing
	 * under the hand is not about the picked file and breaks no rule its owner could learn from,
	 * so it is told by the common phrase of an upload that did not go through.
	 */
	const REFUSAL_PHRASE = {
		WRONG_FILE_FORMAT: WRONG_FORMAT_PHRASE,
		WRONG_VIDEO_CODEC: FILE_NOT_READ_PHRASE,
		FILE_LIMIT_EXCEEDED: 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_FILE_LIMIT_EXCEEDED',
		IMAGE_LIMIT_EXCEEDED: 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_IMAGE_LIMIT_EXCEEDED',
		UNKNOWN_FILE_LIMIT_EXCEEDED: 'IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_UNKNOWN_FILE_LIMIT_EXCEEDED',
		BROKEN_FILE: FILE_NOT_READ_PHRASE,
		UNRECOGNIZED_FILE: FILE_NOT_READ_PHRASE,
		UNREADABLE_FILE: FILE_NOT_READ_PHRASE,
		PREVIEW_REQUIRED: FRAME_NOT_TAKEN_PHRASE,
		PREVIEW_FAILED: FRAME_NOT_TAKEN_PHRASE,
		MAX_STICKERS_ERROR: 'IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_MAX_PACK_SIZE_TOAST',
	};

	/** Reasons about a raster file, told with the weight a raster is held to. */
	const IMAGE_REFUSAL_CODES = new Set([AnimatedStickerError.imageLimitExceeded]);

	/**
	 * The limits live in one place, so the phrase names them instead of spelling them out. Weight
	 * differs by kind of file, so the reason of a picture names the weight of a picture: a phrase
	 * quoting the animated limit would send its owner to shrink a file the pack would have taken.
	 * The rest of the map costs nothing: a phrase takes only the numbers it asks for, so the
	 * duration a picture never names does its reason no harm. The map holds every limit a reason
	 * may name in any language: a reason translated before the wording of the original shrank
	 * still asks for the numbers the original used to name.
	 *
	 * @param {?string} code
	 * @return {Object<string, number>}
	 */
	function getLimitReplacements(code)
	{
		const { maxAnimatedFileSize, maxImageFileSize, maxSide, maxDuration, maxFrameRate } = StickerLimit;
		const maxFileSize = IMAGE_REFUSAL_CODES.has(code) ? maxImageFileSize : maxAnimatedFileSize;

		return {
			'#MAX_SIDE#': maxSide,
			'#MAX_SIZE#': Math.floor(maxFileSize / BYTES_IN_KILOBYTE),
			'#MAX_DURATION#': Math.floor(maxDuration / MILLISECONDS_IN_SECOND),
			'#MAX_FRAME_RATE#': maxFrameRate,
		};
	}

	/**
	 * The texts of a refusal: the reason for a notification and for the line of the form. The
	 * tile of a refused file carries no text of its own - the reason is told by a toast of two
	 * lines, so it is written to fit into them in any language.
	 *
	 * @class StickerRefusalText
	 */
	class StickerRefusalText
	{
		/**
		 * The server refuses a file over the limits with one code for a file of any kind - it names
		 * the file instead, and this side sent that file and knows what it is. So a refusal is read
		 * against its own file before it is told to anyone: the limits of a picture are not those of
		 * an animation, and quoting the animated weight would send the owner of a picture to shrink
		 * a file the pack would have taken. When the file is not to be found - the form no longer
		 * holds it, or the refusal is about the pack as a whole - the limits belong to no known kind
		 * and the reason names none of them rather than naming the wrong ones. Refusals of any other
		 * kind mean the same for a file of either kind and are left as they came.
		 *
		 * @param {?string} code
		 * @param {?UploadingStickerData} [sticker]
		 * @return {?string}
		 */
		static readForFile(code, sticker = null)
		{
			if (code !== AnimatedStickerError.fileLimitExceeded)
			{
				return code;
			}

			if (Type.isNil(sticker))
			{
				return AnimatedStickerError.unknownFileLimitExceeded;
			}

			return sticker.isAnimated === false ? AnimatedStickerError.imageLimitExceeded : code;
		}

		/**
		 * @param {?string} code
		 * @param {string} [fallbackMessage] text of a refusal that carries no code of its own
		 * @return {string}
		 */
		static getMessage(code, fallbackMessage = '')
		{
			const phrase = REFUSAL_PHRASE[code];
			if (phrase)
			{
				const actual = phrase === WRONG_FORMAT_PHRASE && Feature.isAnimatedStickerUploadAvailable
					? WRONG_FORMAT_WITH_ANIMATION_PHRASE
					: phrase
				;

				return Loc.getMessage(actual, getLimitReplacements(code));
			}

			return Type.isStringFilled(fallbackMessage)
				? fallbackMessage
				: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_ERROR_UNKNOWN')
			;
		}

		/**
		 * Files the server refused are off the form by the time the reason reaches them, so the
		 * reason names the files themselves. Files refused for the same reason are named together:
		 * a pick of a dozen files of the wrong format is one rule broken, not a dozen. The names
		 * are sorted, because the order the refusals arrive in is the order the checks happened
		 * to finish in.
		 *
		 * @param {Array<StickerRefusalNotice>} notices
		 * @return {Array<string>}
		 */
		static getNoticeLines(notices)
		{
			const namesByReason = new Map();
			notices.forEach(({ name, reason }) => {
				namesByReason.set(reason, [...(namesByReason.get(reason) ?? []), name]);
			});

			return [...namesByReason].map(([reason, names]) => {
				const phrase = names.length > 1
					? 'IMMOBILE_MESSENGER_DIALOG_STICKER_REFUSED_FILES'
					: 'IMMOBILE_MESSENGER_DIALOG_STICKER_REFUSED_FILE';

				return Loc.getMessage(phrase, {
					'#FILES#': [...names].sort((first, second) => first.localeCompare(second)).join(', '),
					'#REASON#': reason,
				});
			});
		}
	}

	module.exports = { StickerRefusalText };
});

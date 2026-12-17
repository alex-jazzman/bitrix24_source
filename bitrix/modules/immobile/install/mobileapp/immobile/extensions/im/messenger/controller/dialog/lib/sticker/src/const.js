/**
 * @module im/messenger/controller/dialog/lib/sticker/src/const
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/const', (require, exports, module) => {

	const StickerEventType = {
		selector: {
			loadNextPage: 'selector:load-next-page',
		},
		widget: {
			reload: 'widget:reload',
			preventDismiss: 'widget:prevent-dismiss',
		},
		grid: {
			scrollTo: 'grid:scroll-to',
			scrollToSmoothly: 'grid:scroll-to-smoothly',
			scrollToBegin: 'grid:scroll-to-begin',
			scrollToBeginSmoothly: 'grid:scroll-to-begin-smoothly',
			rename: 'grid:rename',
		},
		navigation: {
			setActiveRecent: 'navigation:set-active-recent',
			setActivePack: 'navigation:set-active-pack',
			deletePack: 'navigation:delete-pack',
		},
		action: {
			deleteRecentSticker: 'action:delete-recent-sticker',
			clearHistory: 'action:clear-history',
			send: 'action:send',
			createPack: 'action:create-pack',
			createStickers: 'action:create-stickers',
			deletePack: 'action:delete-pack',
			deleteSticker: 'action:delete-sticker',
			linkPack: 'action:link-pack',
			unlinkPack: 'action:unlink-pack',
			cancelUpload: 'action:cancel-upload',
			rename: 'action:rename',
			edit: 'action:edit',
		},
		uploader: {
			setProgress: 'uploader:set-progress',
			complete: 'uploader:complete',
			error: 'uploader:error',
		},
		sticker: {
			click: 'sticker:click',
			updateState: 'sticker:updateState',
		},
	};

	const GridSection = {
		recent: 'recent',
		pack: 'pack',
	};

	const RowType = {
		shimmerHeader: 'shimmer-header',
		shimmerStickers: 'shimmer-stickers',
		stickerHeader: 'header',
		stickers: 'stickers',
	};

	const NavigationButtonType = {
		create: 'create',
		recent: 'recentButton',
		shimmer: 'shimmer',
		pack: 'pack',
	};

	const UploadStatus = {
		progress: 'progress',
		complete: 'complete',
		error: 'error',
	};

	const EditableElementType = {
		sticker: 'sticker',
		uploadingSticker: 'uploadingSticker',
		create: 'create',
	};

	const MenuActionEventType = {
		menuItemClick: 'menuItemClick',
		menuSectionClick: 'menuSectionClick',
	};

	const MenuSectionId = {
		main: 'main',
	};

	const MenuActionType = {
		send: 'send',
		deleteFromRecent: 'deleteFromRecent',
		delete: 'delete',
		clearHistory: 'clearHistory',
		rename: 'rename',
		edit: 'edit',
		unlink: 'unlink',
	};

	/**
	 * Which rules a picked file is judged by. The kind comes from the content the native layer
	 * reads, not from the type the picker filled in.
	 */
	const StickerKind = {
		animated: 'animated',
		image: 'image',
	};

	/** Container of an animated sticker, as the native layer names it. */
	const ANIMATED_STICKER_CONTAINER = 'webm';

	/**
	 * Reasons a sticker is rejected before upload. The values repeat the server codes (ERR-M1),
	 * so the form shows one phrase for a client and a server refusal alike. Four are of this side
	 * only: the server answers `FILE_LIMIT_EXCEEDED` for a file of any format, while this side
	 * reads that answer against the file it sent - `IMAGE_LIMIT_EXCEEDED` for a picture, which has
	 * a weight of its own and no duration to name, and `UNKNOWN_FILE_LIMIT_EXCEEDED` for a file it
	 * can no longer find, whose limits belong to no known kind and are named by no number at all.
	 * And the native layer refuses a file it cannot decode without telling a damaged file from an
	 * unsupported codec, so both `UNRECOGNIZED_FILE` and `UNREADABLE_FILE` name the two together.
	 * The stage tells them apart: nothing is known about a file the recognition could not read,
	 * while a file the frame is asked for is a known animation. Every file that could not be read
	 * is told by one phrase, whatever the code; the codes stay apart for the checks and the log.
	 */
	const AnimatedStickerError = {
		wrongFileFormat: 'WRONG_FILE_FORMAT',
		wrongVideoCodec: 'WRONG_VIDEO_CODEC',
		fileLimitExceeded: 'FILE_LIMIT_EXCEEDED',
		imageLimitExceeded: 'IMAGE_LIMIT_EXCEEDED',
		unknownFileLimitExceeded: 'UNKNOWN_FILE_LIMIT_EXCEEDED',
		brokenFile: 'BROKEN_FILE',
		unrecognizedFile: 'UNRECOGNIZED_FILE',
		unreadableFile: 'UNREADABLE_FILE',
		previewFailed: 'PREVIEW_FAILED',
	};

	/**
	 * Server limits of the sticker file itself; the size limit is compared inclusively. Side binds
	 * a sticker of either format, duration and frame rate belong to the animated one alone, and weight
	 * is the one limit that differs by kind of file: an animation is held to the weight of the requirements it
	 * came with, a raster keeps the weight it had before animated stickers existed. The preview
	 * frame is bound by none of them - the validator of the server does not weigh it - but by the
	 * channel it is uploaded by: `maxPreviewFileSize` repeats `StickerUploader::MAX_FILE_SIZE`,
	 * and a task over it is refused before a byte of the file is sent.
	 */
	const StickerLimit = {
		maxAnimatedFileSize: 262_144,
		maxImageFileSize: 512_000,
		maxPreviewFileSize: 512_000,
		maxSide: 512,
		maxDuration: 3000,
		maxFrameRate: 30,
	};

	/**
	 * The widest side the preview frame is asked for, not a limit of the sticker: a 512 px RGBA
	 * png weighs about half a megabyte and hits the ceiling of the upload channel. A detailed
	 * frame reaches that ceiling at this side too, so it is the first step of a ladder rather
	 * than a guarantee of its own.
	 */
	const ANIMATED_STICKER_PREVIEW_SIDE = 384;

	const MAX_STICKER_PACK_SIZE = 50;

	/**
	 * How many picked files are prepared at once. A pick brings up to MAX_STICKER_PACK_SIZE files,
	 * and every animation costs the native layer a video decoding and a temporary frame of about
	 * 300 KB, so a whole pick is never prepared side by side.
	 */
	const MAX_PARALLEL_STICKER_PREPARATIONS = 5;

	const NAVIGATION_BUTTON_WIDTH = 52;

	const DEVICE_WIDTH = device.screen.width;

	module.exports = {
		StickerEventType,
		GridSection,
		RowType,
		NavigationButtonType,
		UploadStatus,
		EditableElementType,
		MenuActionEventType,
		MenuSectionId,
		MenuActionType,
		StickerKind,
		AnimatedStickerError,
		StickerLimit,
		ANIMATED_STICKER_CONTAINER,
		ANIMATED_STICKER_PREVIEW_SIDE,
		MAX_STICKER_PACK_SIZE,
		MAX_PARALLEL_STICKER_PREPARATIONS,
		NAVIGATION_BUTTON_WIDTH,
		DEVICE_WIDTH,
	};
});

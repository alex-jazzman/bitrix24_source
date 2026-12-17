import {DeviceFile} from "../../../../../../provider/services/sending/types/sending";

declare type AnimatedStickerErrorCode =
	| 'WRONG_FILE_FORMAT'
	| 'WRONG_VIDEO_CODEC'
	| 'FILE_LIMIT_EXCEEDED'
	| 'IMAGE_LIMIT_EXCEEDED'
	| 'UNKNOWN_FILE_LIMIT_EXCEEDED'
	| 'BROKEN_FILE'
	| 'UNRECOGNIZED_FILE'
	| 'UNREADABLE_FILE'
	| 'PREVIEW_FAILED';

/** What a limit is compared against; an absent value is one the client could not measure. */
declare type StickerMeasurements = {
	fileSize?: number | null,
	width?: number | null,
	height?: number | null,
	duration?: number | null,
	frameRate?: number | null,
	frameRateIsExact?: boolean,
};

declare type NativeVideoMetadata = {
	width: number,
	height: number,
	duration: number,
	fileSize: number,
	container: string,
	videoCodec: string,
	hasAlpha: boolean | null,
	frameRate: number | null,
	frameRateIsExact?: boolean,
	mimeType?: string,
	hasAudio?: boolean,
	rotation?: number,
};

declare type AnimatedStickerFrame = {
	uri: string,
	type: string,
	size: number,
};

declare type AnimatedStickerPreparation = {
	file: DeviceFile,
	frame: AnimatedStickerFrame | null,
	errorCode: AnimatedStickerErrorCode | null,
	/** Whether the video element can be asked to play the file; always false for a picture. */
	isPlayable?: boolean,
	/** Filled by the service once it knows which preparer the file went through. */
	isAnimated?: boolean,
};

declare type AnimatedStickerNativeApi = {
	media?: {
		extractVideoFrame: (
			uri: string,
			options: { timeMs: number, format: string, maxWidth: number, maxHeight: number },
		) => Promise<string>,
	},
	readFile?: (uri: string) => Promise<{ getType: () => string, getSize: () => number }>,
};

/** Whose rules a picked file is judged by. */
declare type StickerKindName = 'animated' | 'image';

/**
 * What is known about a picked file before any rule is applied to it: the kind names the rules
 * that judge the file, and an animation carries the metadata they are applied to. A file the
 * native layer could not read belongs to no kind and carries the reason it was refused instead.
 */
declare type StickerRecognition = {
	kind: StickerKindName | null,
	metadata: NativeVideoMetadata | null,
	errorCode: AnimatedStickerErrorCode | null,
};

declare type StickerRecognizerOptions = {
	/** Whether this build can make an animated sticker at all; read by the form, never here. */
	isAnimationAvailable: boolean,
	media?: { getVideoMetadata: (uri: string) => Promise<NativeVideoMetadata> },
};

/** The steps of the preparation, each replaceable on its own. */
declare type StickerFilePreparerOptions = {
	isAnimationAvailable?: boolean,
	recognizer?: { recognize: (file: DeviceFile) => Promise<StickerRecognition> },
	animatedPreparer?: {
		prepare: (file: DeviceFile, metadata: NativeVideoMetadata) => Promise<AnimatedStickerPreparation>,
	},
	imagePreparer?: { prepare: (file: DeviceFile) => AnimatedStickerPreparation },
};

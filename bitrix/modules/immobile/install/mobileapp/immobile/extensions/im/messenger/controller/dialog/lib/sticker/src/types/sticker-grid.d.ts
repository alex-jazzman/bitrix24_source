import {
	PackWithStickers,
	StickerPackId, StickerPackState,
	StickerPackType,
	StickerState,
	StickerType
} from "../../../../../../model/sticker-pack/src/types";
import {BaseMethods} from "../../../../../../../../../../../../../mobile/dev/janative/types/elements/base-view";

declare type GridStickerState = {
	id: number
	packId: StickerPackId
	packType: string
	type: StickerType
	uri: string
	previewUri: string | null
	width: number
	height: number
	isUploading: boolean,
	uploadProgress: number,
}

declare type StickerGridProps = {
	isLoaded: boolean,
	packs: Array<PackWithStickers>,
	recentStickers: Array<StickerState>,
	hasNextPage: boolean,
	shouldRenderHeaders: boolean,
	shouldRenderTopStroke: boolean,
	canEditPack: boolean,
	ref: (ref: StickerGrid) => void,
	onLoadNextPage: (pack: StickerPackState) => void,
}

declare type StickerGridState = {
	isLoaded: boolean,
	packs: Array<PackWithStickers>,
	recentStickers: Array<StickerState>,
	hasNextPage: boolean,
	rows: Array<StickersRowProps>
}

declare type StickersRowProps = {
	stickers: Array<GridStickerState>,
	fakeItemCount: number,
	sectionType: string,
	sectionData: {
		packId?: StickerPackId,
		packType?: string,
		authorId?: number
	},
	isFirstPackRow: boolean,
	onStickerClick: (stickerId, pack?: {packId: StickerPackId, packType: StickerPackType}) => void
	onStickerLongClick: () => void;
	onCreateStickersClick: (pack?: { packId: StickerPackId, packType: StickerPackType }) => void

	type: string, // for ListView
	key: string, // for ListView
};

declare type StickersRowState = {
	// addresses of the stickers the native element refused to play
	playbackRefusals: Array<string>,
};

declare type StickerPackHeaderProps = {
	configurable: boolean,
	canEditPack: boolean,
	sectionData: {
		packId?: StickerPackId,
		packType?: string,
		authorId?: number,
	},
	sectionType: string,
	title: string,
	key: string, // for ListView
	type: string, // for ListView
};

declare type StickerPackHeaderState = {

};

declare type StickerViewProps = {
	id: number | string,
	packId: StickerPackId,
	packType: StickerPackType,
	onClick: (stickerData: StickerViewClickData, ref: object) => void,
	onLongClick: (stickerData: StickerViewClickData, ref: object) => void,
	uri: string,
	// the still frame of an animated sticker, absent for an image one
	previewUri: string | null,
	type: StickerType,
	// the verdict of the owning surface: animation is available in this build and this sticker has not refused to play
	canAnimate: boolean,
	onAnimationError: (uri: string) => void,
	width: number,
	height: number,
	ref(ref: object): BaseMethods;
	isUploading: boolean,
};

declare type StickerViewClickData = {
	id: number | string,
	packId: StickerPackId,
	packType: StickerPackType,
	uri: string,
	// the still frame of an animated sticker, absent for an image one
	previewUri: string | null,
	type: StickerType,
	width: number,
	height: number,
}

declare type StickerViewState = {};

declare type AnimatedStickerViewProps = {
	uri: string,
	size: number,
	testId: string,
	// follows the still frame underneath, which is dimmed while the file is not in the pack yet
	opacity?: number,
	onError: () => void,
};

declare type AttachedUploadStickerData = {
	id: number | string,
	uri: string,
};

declare type UploadStatus = 'progress' | 'complete' | 'error';


declare type UploadingStickerViewProps = {
	id: number | string,
	onClick: (id, ref) => void,
	onUploadCancelClick: (id) => void,
	onRetryUpload: (id) => void,
	// tells the full reason of a file this side refused
	onShowRefusal: (id) => void,
	onLongClick: (id, ref) => void,
	getUploadProgress: (id) => { uploadStatus: UploadStatus, progress: number }
	uploadStatus: UploadStatus,
	progress: number,
	// the still picture of the file: the frame of an animated one, the picture itself of a plain one
	uri: string | null,
	// the file itself, played over the still picture; absent for a picture and for an unreadable video
	animatedUri: string | null,
	// the verdict of the owning form: animation is available in this build and this file has not refused to play
	canAnimate: boolean,
	// reason this side refused the file; a file that reached the uploader carries none
	refusalCode: AnimatedStickerErrorCode | null,
	onAnimationError: (uri: string) => void,
};

declare type UploadingStickerViewState = {
	uploadStatus: UploadStatus,
	progress: number,
};

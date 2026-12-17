import {DialogId} from "../../../../../../types/common";
import {
	PackWithStickers,
	StickerPackId,
	StickerPackType
} from "../../../../../../model/sticker-pack/src/types";

declare type StickerPackViewerProps = {
	dialogId: DialogId,
	packId: StickerPackId,
	packType: StickerPackType,
	close: () => void,
	canEditPack: boolean,
	/** The widget the view lives in: a toast is drawn inside it, never under it. */
	parentWidget?: LayoutWidget,
};

declare type StickerPackViewerState = {
	pack: null | PackWithStickers,
	isPackLoaded: boolean,
	packAdded: boolean,
};
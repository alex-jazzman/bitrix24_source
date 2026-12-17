import {StickerPackState, StickerState} from "../../../../../../model/sticker-pack/src/types";
import {DialogLocator} from "../../../../types/dialog";
import {StickerRefusalNotice, UploadingStickerData} from "./service";

declare type StickerPackEditorProps = {
	pack: StickerPackState,
	stickers: Array<StickerState>,
	dialogLocator: DialogLocator,
	onClose: () => void,
	/** The widget the form lives in: a toast is drawn inside it, never under it. */
	parentWidget?: LayoutWidget,
};

declare type StickerPackEditorState = {
	pack: StickerPackState,
	stickers: Array<StickerState>,
	title: string,
	uploadingFiles: Array<UploadingStickerData>,
	/** Files the server did not take: they have no tile left, only a line naming them. */
	refusals: Array<StickerRefusalNotice>,
	deletedStickers: Array<number>,
	isEditButtonEnabled: boolean,
};

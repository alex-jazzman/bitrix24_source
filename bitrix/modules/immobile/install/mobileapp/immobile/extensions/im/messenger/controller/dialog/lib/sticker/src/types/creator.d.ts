import {DeviceFile} from "../../../../../../provider/services/sending/types/sending";
import {DialogLocator} from "../../../../types/dialog";
import {StickerRefusalNotice, UploadingStickerData} from "./service";

declare type StickerPackCreatorProps = {
	title: string,
	files: Array<DeviceFile>,
	dialogLocator: DialogLocator,
	onClose: () => void,
	/** The widget the form lives in: a toast is drawn inside it, never under it. */
	parentWidget?: LayoutWidget,
};

declare type StickerPackCreatorState = {
	title: string,
	stickers: Array<UploadingStickerData>,
	/** Files the server did not take: they have no tile left, only a line naming them. */
	refusals: Array<StickerRefusalNotice>,
	isContentReady: boolean,
	isEnabledCreationButton: boolean,
};
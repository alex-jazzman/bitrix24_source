import { DialogId } from '../../../types/common';

/**
 * Identifier of a sheet item. The dictionary itself lives as a runtime constant
 * (`AttachPickerId` in `im/messenger/const/attach-picker`) and is not duplicated here as an enum.
 */
type AttachSheetItemId = string;

/**
 * Where the sheet is opened from (`AttachSheetContext` of the sheet): `full` is the paperclip of the chat,
 * `device` is the paperclip over the preview of a set from the device. Without it the sheet is the full one.
 */
type AttachSheetContextId = 'full' | 'device';

type AttachSheetOptions = {
	context?: AttachSheetContextId,
	dialogId: DialogId,
	allowedItems: Array<AttachSheetItemId>,
	parentWidget?: PageManager | LayoutWidget,
	onItemSelected: (itemId: AttachSheetItemId) => void,
};

type AttachSheetProps = {
	items: Array<AttachSheetItemId>,
	layoutWidget: LayoutWidget,
	onItemSelected: (itemId: AttachSheetItemId) => void,
};

type AttachSheetTileProps = {
	testId: string,
	itemId: AttachSheetItemId,
	title: string,
	image: string,
	onClick: (itemId: AttachSheetItemId) => void,
	style?: ElementStyle,
};

export { AttachSheetItemId, AttachSheetContextId, AttachSheetOptions, AttachSheetProps, AttachSheetTileProps };

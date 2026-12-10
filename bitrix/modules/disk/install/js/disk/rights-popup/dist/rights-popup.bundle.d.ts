/* eslint-disable */
type RightsPopupParams = {
	mode: typeof BX.Disk.RightsPopupMode.Storage;
	storageId: number;
	isBitrix24: boolean;
	onClosed?: (result: RightsPopupClosedResult) => void;
} | {
	mode: typeof BX.Disk.RightsPopupMode.Object;
	storageId: number;
	objectId: number;
	objectName: string;
	isFolder: boolean;
	isBitrix24: boolean;
};

type RightsPopupClosedResult = {
	isExtendedRightsChanged: boolean;
};

type RightsPopupModeValue = (typeof BX.Disk.RightsPopupMode)[keyof typeof BX.Disk.RightsPopupMode];

declare namespace BX.Disk {
	/**
	 * The single entry point of the rights popup: the storage and the object are modes of one window.
	 * The dialog appears only after the rights are read, so an unsuccessful response leaves nothing
	 * on screen but the error notification.
	 */
	class RightsPopup {
		open(params: RightsPopupParams): Promise<void>;
		close(): void;
	}

	const RightsPopupMode: Readonly<{
		Storage: "storage";
		Object: "object";
	}>;
}

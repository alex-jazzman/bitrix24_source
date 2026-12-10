/** Single entry of the sidebar context menu, as UIMenu expects it. */
type SidebarMenuActionItem = {
	id: string,
	testId: string,
	title: string,
	iconName: string,
	onItemSelected: () => void,
	section: string,
	sort: number
}

type DownloadToDeviceActionParams = {
	testId: string,
	fileId: string | number,
	fileUrl: string,
	isVideoNote: boolean
}

type DownloadToDiskActionParams = {
	testId: string,
	fileId: string | number
}

type OpenMessageActionParams = {
	testId: string,
	openInDialogTitle: string,
	onClick: () => void
}

/** `sidebarFileId` is the id of the record of the tab, `fileId` - the id of the file behind it. */
type DeleteFileActionParams = {
	testId: string,
	chatId: number,
	sidebarFileId: number,
	fileId: string | number
}

export {
	DeleteFileActionParams,
	DownloadToDeviceActionParams,
	DownloadToDiskActionParams,
	OpenMessageActionParams,
	SidebarMenuActionItem,
};

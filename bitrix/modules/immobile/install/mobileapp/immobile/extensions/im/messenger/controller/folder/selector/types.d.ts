type FolderSelectorListProps = {
	folders: Array<FolderModelState>,
	selectedFolderIds: Array<number>,
	hiddenFolderIds: Array<number>,
	folderIconUri?: string,
	onComplete?: (folderIds: Array<number>) => void,
};

type FolderSelectorListState = {
	folders: Array<FolderSelectorRow>,
};

type FolderSelectorRow = FolderModelState & {
	isChecked: boolean,
	isHidden: boolean,
};

type FolderSelectorGroup = {
	testId: string,
	title?: string,
	note?: string,
	folders: Array<FolderSelectorRow>,
};

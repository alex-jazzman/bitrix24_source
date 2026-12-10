type FolderListViewProps = {
	layoutWidget: LayoutWidget,
	opener?: LayoutWidget | PageManager,
};

type FolderListViewState = {
	isChanged: boolean,
};

type FolderListSnapshot = {
	visible: Array<FolderModelState>,
	hidden: Array<FolderModelState>,
};

type FolderListModelDiff = {
	folders: FolderListSnapshot,
	visibilityChanged: Array<number>,
	gone: Array<number>,
};

type FolderCardProps = {
	title: string,
	description: string,
	isSystem: boolean,
	hasMenuEntry: boolean,
	// the folder stands under a notification rule and carries the mark of it beside its name
	isMuted: boolean,
	// the row carries the folder in its own locator, otherwise a list of several folders has no
	// locator that tells one row from another
	testId: string,
	onMorePress?: (moreButtonRef: TargetRef) => void,
};

declare type OpenlineHeaderMenuSectionCode = 'openline_actions' | 'openline_spam';

declare type OpenlineHeaderMenuItem = {
	action: OpenlineOperatorAction,
	locKey: string,
	testId: string,
	sectionCode: OpenlineHeaderMenuSectionCode,
	isDestructive: boolean,
};

declare type OpenlineHeaderMenuSpamConfirmParams = {
	title: string,
	destructionText: string,
	onDestruct: () => void,
	onCancel: () => void,
};

declare type OpenlineTransferLinesLoaderOptions = {
	loadActiveLines?: () => Promise<OpenlineActiveLinesResult>,
	setTimer?: (callback: () => void, ms: number) => number,
	clearTimer?: (timerId: number) => void,
};

declare interface IOpenlineTransferLinesLoader {
	prefetch(): void,
	wait(timeoutMs: number): Promise<OpenlineActiveLinesResult>,
}

declare type OpenlineHeaderMenuTransferSelectorParams = {
	dialogId: DialogId,
	onSelect: (transferId: number | string) => Promise<void>,
	getLinesResult: () => Promise<OpenlineActiveLinesResult>,
	showErrorToast: (message: string) => void,
};

declare type OpenlineHeaderMenuParams = {
	items: Array<PopupMenuActionItem>,
	sections: Array<{ id: OpenlineHeaderMenuSectionCode }>,
};

declare interface IOpenlineHeaderMenu {
	show(): void,
	hide(): void,
	setProvider(provider: () => Array<PopupMenuActionItem>): void,
}

declare type OpenlineHeaderMenuControllerOptions = {
	dialogId: DialogId,
	createMenu?: (params: OpenlineHeaderMenuParams) => IOpenlineHeaderMenu,
	confirm?: (params: OpenlineHeaderMenuSpamConfirmParams) => void,
	isOnline?: () => boolean,
	openTransferSelector?: (params: OpenlineHeaderMenuTransferSelectorParams) => Promise<void>,
	linesLoader?: IOpenlineTransferLinesLoader,
	showErrorToast?: (message: string) => void,
};

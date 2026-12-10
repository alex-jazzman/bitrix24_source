import {SelectionTabResult} from './src/result';

declare type NavigationApi = {
	setActiveTab: (tabId: string, options?: TabOptions) => Promise<SelectionTabResult>,
	closeAllWidgets: () => Promise<void>,
	isTopNestedNavigationForChat: (chatId: number) => boolean,
	openNestedNavigation: (chatId: number) => Promise<object>,
}

declare type NestedNavigationOpenFilterContext = {
	// parent chatId of the nested navigation being opened (a project parent)
	chatId: number,
}

// An item of the global tabs widget for a folder tab the app puts on the bar itself.
declare type FolderTabItem = {
	id: string,
	title: string,
	// name of the mark of the notification rule; empty when the folder carries none
	icon: string,
	selectable: boolean,
	widget: {
		name: string,
		code: string,
		settings: {
			useSearch: boolean,
			preload: boolean,
			titleParams: {
				useLargeTitleMode: boolean,
				text: string,
			},
			objectName: string,
		},
	},
	spotlightId: string,
}

declare global
{
	/** The search session of the selector, taken before a chat screen is pushed over the list */
	type ChatSearchRestoreSnapshot = {
		processedQuery: string,
		lastTypedText: string,
		searchItems: Array<string>,
		recentItems: Array<string>,
		isChatsExpanded: boolean,
	};
}

export {};

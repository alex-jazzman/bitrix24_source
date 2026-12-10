declare type VibeCodeCatalogOwner = {
	id: number | null,
	title: string,
};

declare type VibeCodeCatalogItemData = {
	id: number,
	kind: string,
	title: string,
	description?: string | null,
	iconUrl?: string | null,
	viewUrl?: string | null,
	chatId?: number | null,
	appChatId?: number | null,
	appChatAccessible?: boolean,
	externalId?: string | null,
	/** @deprecated Use owner.id instead. Kept for backward compatibility. */
	ownerId: number,
	owner: VibeCodeCatalogOwner,
	counter?: number | null,
	isNew?: boolean,
	usageCount?: number,
	reactionCount?: number,
	isReacted?: boolean,
	reactionPending?: boolean,
	isPinned: boolean,
	isFavorite: boolean,
	favoritePending?: boolean,
	isMine: boolean,
	isHidden: boolean,
	canShare?: boolean,
	isLast?: boolean,
};

declare type VibeCodeCatalogItemProps = {
	item: VibeCodeCatalogItemData,
	testId?: string,
	vertical?: boolean,
	width?: number,
	params?: {
		analyticsSelection?: 'all' | 'mine' | 'favorite' | 'archive'
			| 'department' | 'new' | 'popular' | 'search' | 'search_archive',
		contentBottomPadding?: number,
		actionButtonClickHandler?: Function,
		itemLongClickHandler?: Function,
		showHiddenBadge?: boolean,
		reactionReadOnly?: boolean,
		reactionClickHandler?: Function,
		favoriteReadOnly?: boolean,
		favoriteClickHandler?: Function,
	},
	itemDetailOpenHandler?: Function,
	onClick?: Function,
	onLayout?: Function,
};

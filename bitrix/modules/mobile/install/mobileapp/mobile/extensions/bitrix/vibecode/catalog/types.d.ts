declare type VibeCodeCatalogTab = 'shelves' | 'all' | 'mine' | 'favorite' | 'archive';
declare type VibeCodeCatalogSelection = 'all' | 'mine' | 'favorite' | 'archive'
	| 'department' | 'new' | 'popular' | 'search' | 'search_archive';

declare type VibeCodeCatalogPageParams = {
	cursor?: string | null,
	limit?: number,
};

declare type VibeCodeCatalogRequestOptions = VibeCodeCatalogPageParams & {
	tab?: VibeCodeCatalogTab,
	selection?: VibeCodeCatalogSelection | null,
	q?: string,
	searchQuery?: string,
	portal?: string,
	user?: string | number,
	previewUserId?: number | string | null,
	generation?: number | string,
	mutationRevision?: number,
};

declare type VibeCodeCatalogRequestContext = Readonly<{
	dtoVersion: string,
	portal: string,
	user: string,
	previewUserId: number | null,
	selection: VibeCodeCatalogSelection | null,
	q: string,
	generation: number | string,
	mutationRevision: number,
	cursor: string | null,
	limit: number,
}>;

declare type VibeCodeCatalogSelectionParams = {
	selection: VibeCodeCatalogSelection,
	q?: string,
	cursor?: string,
	limit: number,
	previewUserId?: number,
};

declare type VibeCodeCatalogCounts = Record<VibeCodeCatalogTab, number>;

declare type VibeCodeCatalogShelf = {
	key: 'department' | 'new' | 'popular',
	count: number,
};

declare type VibeCodeCatalogOverview = {
	counts: VibeCodeCatalogCounts,
	shelves: VibeCodeCatalogShelf[],
	defaultTab: 'shelves' | 'all',
};

declare type VibeCodeCatalogSelectionData = {
	items: (VibeCodeCatalogItemData & {
		usageCount: number,
		reactionCount: number,
		isReacted: boolean,
	})[],
	nextCursor: string | null,
	total: number,
	itemClickOpensChat?: boolean,
};

declare type VibeCodeCatalogSelectionPage = {
	data: VibeCodeCatalogSelectionData,
	// the context the page was read with: its cursor is null after a restart
	context: VibeCodeCatalogRequestContext,
	// an expired cursor made the loader read the selection from its first page
	restarted: boolean,
};

declare type VibeCodeCatalogErrorResponse = {
	status: 'error',
	data: null,
	errors: {
		code: string,
		message: string,
	}[],
};

declare type VibeCodeCatalogState = {
	catalogTab: VibeCodeCatalogTab,
	searchQuery: string,
	userPickedState: boolean,
	initialTabApplied: boolean,
	requestGeneration: number | string,
	overview: VibeCodeCatalogOverview | null,
	isLoading: boolean,
	loadError: VibeCodeCatalogErrorResponse | null,
	isAvailable: boolean,
};

declare type VibeCodeCatalogSearchResultsProps = {
	generation: number | string,
	renderer: any,
};

declare type VibeCodeCatalogSearchResultsState = {
	revision: number,
	loading: boolean,
};

declare type VibeCodeCatalogAppCreationSettings = {
	available: boolean,
	// the embedded creation; otherwise the external fallbackUrl
	createInIframe: boolean,
	vibecodeUrl: string,
	fallbackUrl: string,
};

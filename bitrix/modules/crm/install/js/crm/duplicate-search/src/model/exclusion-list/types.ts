export type ExclusionSort = 'id' | 'name';

export type ExclusionCursor = { entityId: number, titleValue?: string } | null;

export type ExclusionQuery = {
	filter: { entityId?: number, name?: string },
	sortBy: ExclusionSort,
	direction: 'asc' | 'desc',
	pageSize: 20 | 50 | 100,
	cursor: ExclusionCursor,
};

export type ExclusionItem = {
	entityId: number,
	title: string,
	detailUrl?: string,
	canRestore?: boolean,
};

export type ExclusionPage = {
	items: ExclusionItem[],
	hasMore: boolean,
	nextCursor: ExclusionCursor,
};

export type PreparedExclusionSelection = Readonly<{
	mode: 'page' | 'all',
	entityIds: readonly number[],
	filter: string,
}>;

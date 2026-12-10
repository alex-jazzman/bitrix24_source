export type ChecklistTreeFields = {
	id?: number | string,
	title?: string,
	isComplete?: boolean | 'Y' | 'N',
	sortIndex?: number | string,
};

export type ChecklistTreeNode = {
	fields: ChecklistTreeFields,
	descendants: ChecklistTreeNodeCollection,
};

export type ChecklistTreeNodeCollection =
	| ChecklistTreeNode[]
	| Record<string, ChecklistTreeNode>
;

export type ChecklistTreeInput = ChecklistTreeNode;

export type ChecklistProjectionMore = Readonly<{
	kind: 'more',
	key: string,
	count: number,
}>;

export type ChecklistProjectionChild = Readonly<{
	kind: 'item',
	key: string,
	title: string,
	isComplete: boolean,
}>;

export type ChecklistProjectionItem = Readonly<{
	key: string,
	title: string,
	isComplete: boolean,
	children: ReadonlyArray<ChecklistProjectionChild | ChecklistProjectionMore>,
	hiddenImmediateChildrenIncompleteCount: number,
}>;

export type ChecklistProjectionGroup = Readonly<{
	key: string,
	title: string,
	completedCount: number,
	totalCount: number,
	items: ReadonlyArray<ChecklistProjectionItem>,
	hiddenRootItemsIncompleteCount: number,
}>;

export type ChecklistProjection = Readonly<{
	groups: ReadonlyArray<ChecklistProjectionGroup>,
	hiddenGroupsIncompleteCount: number,
}>;

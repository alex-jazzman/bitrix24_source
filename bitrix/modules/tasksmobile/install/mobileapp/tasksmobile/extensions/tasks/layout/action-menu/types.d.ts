export type ActionMenuOptions = {
	actions: string[],
	layoutWidget?: LayoutWidget,
	task?: TaskReduxModel,
	taskId?: number | string,
	analyticsLabel?: object,
	shouldBackOnRemove?: boolean,
	allowSuccessToasts?: boolean,
	projectId?: number | string,
	isCurrentUser?: boolean,
	ownerId?: number | string,
	completionCallbacks?: TaskCompletionCallbacks,
	engine?: object,
};

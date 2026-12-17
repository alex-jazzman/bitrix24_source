import type { UserModel } from 'tasks.v2.model.users';

export type CheckListModelState = {
	collection: { [checkListId: string]: CheckListModel },
};

export type CheckListModel = {
	id: number | string,
	nodeId: number | string,
	copiedId: ?number,
	title: string,
	creator: ?UserModel,
	toggledBy: ?UserModel,
	toggledDate: ?string,
	accomplices: ?UserModel[],
	auditors: ?UserModel[],
	attachments: Attachment[],
	isComplete: ?boolean,
	isImportant: ?boolean,
	parentId: ?number,
	parentNodeId: ?string,
	sortIndex: ?number,
	actions: {
		modify: boolean,
		remove: boolean,
		toggle: boolean,
		createTask: boolean,
		unlink: boolean
	},
	link: ?CheckListItemLink,
	panelIsShown: boolean,
	myFilterActive: boolean,
	collapsed: boolean,
	expanded: boolean,
	localCompleteState: ?boolean,
	localCollapsedState: ?boolean,
	areCompletedCollapsed: boolean,
	hidden: boolean,
	groupMode: {
		active: boolean,
		selected: boolean,
	},
};

// A live link to a derived task. Every field is null when the reader has no right to read that task.
export type CheckListItemLink = {
	taskId: ?number,
	status: ?string,
	// Seconds, as it comes from the server.
	deadlineTs: ?number,
};

export type Attachment = {
	id: number | string,
	fileId: number | string,
};

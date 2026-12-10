export const Layout = {
	chat: 'chat',
	createChat: 'createChat',
	updateChat: 'updateChat',
	createFolder: 'createFolder',
	updateFolder: 'updateFolder',
	copyCollab: 'copyCollab',
	channel: 'channel',
	notification: 'notification',
	openlines: 'openlines',
	openlinesV2: 'openlinesV2',
	conference: 'conference',
	settings: 'settings',
	copilot: 'copilot',
	collab: 'collab',
	vibecodeApp: 'vibecodeApp',
	market: 'market',
	taskComments: 'tasksTask',
	// Named after the recent section of the meetings folder, like `taskComments` above: a layout
	// value must not repeat a folder code.
	meeting: 'calendar',
	folder: 'folder',
	// Distinct from the `all` server folder code on purpose: this value travels to the restored
	// layout in local storage and to analytics, so it must not collide with a folder code.
	folderAll: 'folderAll',
	folderAllSettings: 'folderAllSettings',
};

export type LayoutType = $Values<typeof Layout>;

// how a comment chat is shown next to its parent: as a channel overlay or as a thread side panel
export const CommentsLayout = {
	none: 'none',
	channelOverlay: 'channelOverlay',
	threadPanel: 'threadPanel',
};

export type CommentsLayoutType = $Values<typeof CommentsLayout>;

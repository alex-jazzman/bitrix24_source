export const GetParameter = {
	openNotifications: 'IM_NOTIFY',
	openHistory: 'IM_HISTORY',
	openChat: 'IM_DIALOG',
	openMessage: 'IM_MESSAGE',
	openLines: 'IM_LINES',
	openSettings: 'IM_SETTINGS',
	openCopilotChat: 'IM_COPILOT',
	openChannel: 'IM_CHANNEL',
	openCollab: 'IM_COLLAB',
	openSharedLink: 'IM_CODE',
	openTaskComments: 'IM_TASK',
	openThread: 'IM_THREAD',

	botContext: 'BOT_CONTEXT',

	desktopChatTabMode: 'IM_TAB',

	backgroundType: 'IM_BACKGROUND',
	legacyMode: 'IM_LEGACY',

	recentType: 'IM_RECENT_TYPE',
};

// LINK-01: the value of `IM_THREAD` that asks for the thread of `IM_MESSAGE` to be expanded over its
// parent chat. The format of the link is shared with the mobile client, so the flag is named here
// instead of being spelled out at every place that writes or reads it.
export const ThreadLinkFlag = 'Y';

export const SidebarDetailBlock = Object.freeze({
	main: 'main',
	members: 'members',
	link: 'link',
	favorite: 'favorite',
	task: 'task',
	brief: 'brief',
	media: 'media',
	file: 'file',
	audio: 'audio',
	document: 'document',
	fileUnsorted: 'fileUnsorted',
	meeting: 'meeting',
	market: 'market',
	messageSearch: 'messageSearch',
	chatsWithUser: 'chatsWithUser',
	multidialog: 'multidialog',
	sharedLink: 'sharedLink',
	scheduled: 'scheduled',
	thread: 'thread',
	threadDetail: 'threadDetail',
	none: '',
});

export const SidebarFileGroups = Object.freeze({
	media: 'media',
	audio: 'audio',
	file: 'file',
	brief: 'brief',
	fileUnsorted: 'fileUnsorted',
});

export const SidebarFileTabGroups = Object.freeze({
	[SidebarFileGroups.media]: SidebarFileGroups.media,
	[SidebarFileGroups.file]: SidebarFileGroups.file,
	[SidebarFileGroups.audio]: SidebarFileGroups.audio,
	[SidebarFileGroups.brief]: SidebarFileGroups.brief,
});

export const SidebarMainPanelBlock = {
	support: 'support',
	chat: 'chat',
	selfChat: 'selfChat',
	user: 'user',
	copilot: 'copilot',
	copilotInfo: 'copilotInfo',
	info: 'info',
	post: 'post',
	fileList: 'fileList',
	fileUnsortedList: 'fileUnsortedList',
	task: 'task',
	taskList: 'taskList',
	taskCommentsHistory: 'taskCommentsHistory',
	meetingList: 'meetingList',
	marketAppList: 'marketAppList',
	multidialog: 'multidialog',
	tariffLimit: 'tariffLimit',
	collabHelpdesk: 'collabHelpdesk',
	vibecodeAppBanner: 'vibecodeAppBanner',
};

export type SidebarMainPanelBlockType = $Keys<typeof SidebarMainPanelBlock>;

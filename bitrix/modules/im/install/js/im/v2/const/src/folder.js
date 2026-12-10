export const FolderType = {
	system: 'system',
	personal: 'personal',
};

export type FolderTypeItem = $Values<typeof FolderType>;

// Mirror of the system folder rest codes (`BaseFolder::getRestCode()`) - exactly what the server puts
// into the `code` field of a folder. Not the domain `CODE`: `OpenLineFolder` keeps `CODE = 'openlines'`
// but overrides `REST_CODE = 'lines'`, and the client only ever sees the rest code.
// Neither a subset nor a superset of recent sections: `all` has no section, while the `calendar`
// section backs two folders - the visible `meeting` and its hidden source `meetingRoot`.
export const SystemFolderCode = {
	default: 'default',
	chat: 'chat',
	channel: 'channel',
	openChannel: 'openChannel',
	copilot: 'copilot',
	collab: 'collab',
	tasksTask: 'tasksTask',
	tasksTaskRoot: 'tasksTaskRoot',
	meeting: 'meeting',
	meetingRoot: 'meetingRoot',
	openlines: 'lines',
	all: 'all',
	vibecodeApp: 'vibecodeApp',
};

export type SystemFolderCodeItem = $Values<typeof SystemFolderCode>;

// System folders the server never lets take a notification rule (`MuteService::setMuted()`): `all` owns
// no rule of its own, the open-channel showcase lists no section of the recent list for a rule to
// cover, and the list of open lines is drawn by imopenlines, which follows no rule of a folder.
// A rule such a folder still carries is ignored on the server, and the client ignores it too.
export const UnmutableSystemFolderCodes: SystemFolderCodeItem[] = Object.freeze([
	SystemFolderCode.all,
	SystemFolderCode.openChannel,
	SystemFolderCode.openlines,
]);

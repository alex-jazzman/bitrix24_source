import {
	UserRole,
	ChatActionGroup,
	type FolderTypeItem,
	type ChatTypeItem,
	type ParentChatIdType,
	type RecentTypeItem,
	type SystemFolderCodeItem,
} from 'im.v2.const';

type ActionGroupItem = $Keys<typeof ChatActionGroup>;
type RoleItem = $Keys<typeof UserRole>;

export type Chat = {
	dialogId: string,
	chatId: number,
	type: ChatTypeItem,
	name: string,
	description: string,
	avatar: string,
	color: string,
	extranet: boolean,
	containsCollaber: boolean,
	userCounter: number,
	guestCount: number,
	lastReadId: number,
	markedId: number,
	// the read-later mark of a chat without a recent row: the server has nowhere to keep one, so for a
	// discussion this is the only mark there is (CONTRACT-UNREAD-01)
	localMarkedId: number,
	lastMessageId: number,
	lastMessageViews: {
		countOfViewers: number,
		firstViewer?: {
			userId: number,
			userName: string,
			date: Date
		},
		messageId: number
	},
	savedPositionMessageId: number,
	managerList: number[],
	isMuted: boolean,
	quoteId: number,
	ownerId: number,
	entityLink: {
		id: string,
		type: string,
		url: string,
	},
	dateCreate: Date | null,
	public: {
		code: string,
		link: string
	},
	inited: boolean,
	loading: boolean,
	hasPrevPage: boolean,
	hasNextPage: boolean,
	isHistoryLimitExceeded: boolean,
	diskFolderId: number,
	role: RoleItem,
	permissions: Object<ActionGroupItem, RoleItem>,
	// Phase 0 (task 718250): superadmin project chat access
	hasManageCapability: boolean,
	tariffRestrictions: {
		isHistoryLimitExceeded: boolean,
	},
	parentChatId: number,
	backgroundId: string,
	isTextareaEnabled: boolean,
	canHaveThreads: boolean,
	threadsEnabled: boolean,
};

export type CollabInfo = {
	collabId: number,
	guestCount: number,
	entities: {
		tasks: CollabEntityInfo,
		files: CollabEntityInfo,
		calendar: CollabEntityInfo,
	};
};

export type CollabEntityInfo = {
	counter: number,
	url: string,
};

export type FolderChat = {
	chatId: number,
	dialogId: string,
};

// What the folder is made of. A folder carries the part that fits its kind: a section, a chat list or
// the codes of the folders it unites. parentChatId is the nesting frame of the section:
// 0 - root chats only, null - every nesting level.
export type FolderDefinition = {
	recentSection?: RecentTypeItem,
	chats?: FolderChat[],
	sourceFolders?: SystemFolderCodeItem[],
	parentChatId?: ParentChatIdType,
};

export type Folder = {
	id: number,
	sort: number,
	type: FolderTypeItem,
	title: string,
	displaysNestedInRoot: boolean,
	// Visibility of the folder, as the server publishes it: a service section the folder rail never shows
	// (hiddenBySystem), the decision of the person to hide a folder of their own (hiddenByUser) and the
	// permission to take that decision now (canHide). All three are optional: a folder normalized from a
	// snapshot of an older server carries none of them and is read as visible.
	hiddenBySystem?: boolean,
	hiddenByUser?: boolean,
	canHide?: boolean,
	// Whether the folder can be read as a whole by im.v2.Folder.readAll; a missing field reads as false.
	canReadAll?: boolean,
	// The rule of the folder: notifications of its chats are off. Optional, as the fields above are -
	// a folder normalized from a snapshot of an older server carries none of it and is read as sounding.
	isMuted?: boolean,
	description?: string,
	definition: FolderDefinition,
	code?: SystemFolderCodeItem,
};

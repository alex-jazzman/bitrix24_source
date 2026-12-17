import { Type } from 'main.core';

import { Core, type FolderLimits } from 'im.v2.application.core';
import {
	ChatType,
	Layout,
	FolderType,
	SystemFolderCode,
	type ChatTypeItem,
	type LayoutType,
	type SystemFolderCodeItem,
} from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { LayoutManager } from 'im.v2.lib.layout';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelFolder, type ImModelLayout } from 'im.v2.model';

import { getIconByFolderCode } from './functions/folder-icon';

const getFolderLimits = (): FolderLimits => Core.getApplicationData().folders.limits;

const LayoutBySystemFolderCode: Record<SystemFolderCodeItem, LayoutType> = {
	[SystemFolderCode.default]: Layout.chat,
	[SystemFolderCode.tasksTask]: Layout.taskComments,
	[SystemFolderCode.meeting]: Layout.meeting,
	[SystemFolderCode.copilot]: Layout.copilot,
	[SystemFolderCode.openChannel]: Layout.channel,
	[SystemFolderCode.collab]: Layout.collab,
	[SystemFolderCode.vibecodeApp]: Layout.vibecodeApp,
};

// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
const FolderCodeByChatType: { [ChatTypeItem]: SystemFolderCodeItem } = {
	[ChatType.taskComments]: SystemFolderCode.tasksTask,
	[ChatType.lines]: SystemFolderCode.openlines,
	[ChatType.calendar]: SystemFolderCode.meeting,
};

// The list is closed and manual: a new folder layout is added here on purpose.
const FolderLayouts: Set<LayoutType> = new Set([Layout.folder, Layout.folderAll]);

// Folders whose section stays under the person even when the folder is hidden, because the place of
// regular chats has nothing to draw their screen with: the open lines are drawn by the open-lines
// module, and an operator moved to the regular chats loses the header of the line, the panels of
// taking, transferring and closing the dialog and the textarea of an operator.
//
// Not the same question as FOLDER_CODES_WITHOUT_OWN_SOURCE_IN_ALL below, and the two sets are not
// meant to converge: this one asks what the regular chats cannot draw, that one asks what the
// composition of "All" carries. The open lines answer yes to both, and that is a coincidence of two
// reasons, not one reason twice (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
const FOLDER_CODES_KEEPING_SECTION_WHEN_HIDDEN: SystemFolderCodeItem[] = Object.freeze([
	SystemFolderCode.openlines,
]);

// Folders that give "All" no source of their own, so the notice of a hide must not promise their
// chats there. The sources "All" knows are written on the server once, at bootstrap
// ({@see AllFolder::getDefaultDefinition}), and the showcase of channels is not among them: hiding it
// leaves the person the channels they are in - those arrive through the source of channels - and
// takes away the rest of the open chats of the company, which the showcase alone carried.
//
// A hand-written list and not an answer read from data: the hide is what switches the source on, so
// the question is what the folder could contribute at all, and that definition stays on the server.
// Carrying the flag in the data of every folder was declined twice, 14 and 16 October 2026. The twin
// of this list lives in the mobile client, in controller/recent/service/lib/folder-composition.
//
// Not the same question as FOLDER_CODES_KEEPING_SECTION_WHEN_HIDDEN above: the showcase of channels
// belongs here and not there, because the regular chats draw a channel chat perfectly well.
const FOLDER_CODES_WITHOUT_OWN_SOURCE_IN_ALL: SystemFolderCodeItem[] = Object.freeze([
	SystemFolderCode.openlines,
	SystemFolderCode.openChannel,
]);

// The code is found by inverting the forward resolver, never by matching the two strings
// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
const findFolderCodeByLayoutName = (layoutName: LayoutType): ?SystemFolderCodeItem => {
	return Object.values(SystemFolderCode)
		.find((code: SystemFolderCodeItem) => FolderManager.getLayoutByFolderCode(code) === layoutName) ?? null;
};

export const FolderManager = {
	getMaxFolders(): number
	{
		return getFolderLimits().maxFolders;
	},
	getMaxChatsPerFolder(): number
	{
		return getFolderLimits().maxChatsPerFolder;
	},
	getMaxTitleLength(): number
	{
		return getFolderLimits().maxTitleLength;
	},
	getMaxPinnedChats(): number
	{
		return getFolderLimits().maxPinnedChats;
	},
	getAllowedChatTypes(): ChatTypeItem[]
	{
		const { folders } = Core.getApplicationData();

		return Type.isArrayFilled(folders.allowedTypes) ? folders.allowedTypes : [];
	},
	// Compared with chat.type of the chats model, which holds a narrower set of values than the server
	// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
	canChatBeInFolder(chatType: ChatTypeItem): boolean
	{
		return this.getAllowedChatTypes().includes(chatType);
	},
	// A property of the folder itself, not of the stored composition.
	hasOwnSourceInAll(folderCode: SystemFolderCodeItem): boolean
	{
		// An unknown code gets the old notice instead of a promise of chats: the set above is the only
		// thing that could answer for a folder of a newer server, and it does not list it.
		if (!Object.values(SystemFolderCode).includes(folderCode))
		{
			return false;
		}

		return !FOLDER_CODES_WITHOUT_OWN_SOURCE_IN_ALL.includes(folderCode);
	},
	// The stored composition, the pair of `hasOwnSourceInAll` above. The folder and its source in "All"
	// carry different codes and show one recent section (see SystemFolderCode), so the source is found by
	// that section - among the sections the list of "All" itself is built from.
	hasEnabledSourceInAll(folderCode: SystemFolderCodeItem): boolean
	{
		const folder: ?ImModelFolder = Core.getStore().getters['recent/folders/getByCode'](folderCode);
		const allFolder: ?ImModelFolder = Core.getStore().getters['recent/folders/getByCode'](SystemFolderCode.all);
		if (!folder || !allFolder)
		{
			return false;
		}

		const sectionsOfAll = Core.getStore().getters['recent/folders/getSourceSections'](allFolder.id);

		return sectionsOfAll.includes(folder.definition.recentSection);
	},
	isFolderLimitReached(): boolean
	{
		const personalFolderCount = Core.getStore().getters['recent/folders/getPersonalCount'];

		return personalFolderCount === this.getMaxFolders();
	},
	startCreation(): void
	{
		if (this.isFolderLimitReached())
		{
			Analytics.getInstance().folder.onFolderLimitException();
			Notifier.folder.onFolderLimitError(this.getMaxFolders());

			return;
		}

		void LayoutManager.getInstance().setLayout({ name: Layout.createFolder });
	},
	// Called while the folder is still in the registry: its layout is resolved from the folder itself.
	handleOpenedFolder(folderId: number): void
	{
		const folder: ?ImModelFolder = Core.getStore().getters['recent/folders/getById'](folderId);
		const folderLayout: ?ImModelLayout = folder ? this.getFolderLayout(folder) : null;
		if (!folderLayout)
		{
			return;
		}

		const layoutManager = LayoutManager.getInstance();
		const { name: layoutName, params: layoutParams } = layoutManager.getLayout();

		// The folder id tells personal folders apart and no other folder carries one, so everywhere else
		// the pair matches on the name alone - undefined stands on both sides.
		const isFolderOpened = layoutName === folderLayout.name
			&& layoutParams.folderId === folderLayout.params?.folderId;
		if (!isFolderOpened)
		{
			return;
		}

		void layoutManager.setLayout(this.getRegularChatsLayout());
	},
	// Codes left without a layout on purpose: `all` leaves earlier through the composite branch, and
	// `chat` / `channel` / `tasksTaskRoot` / `meetingRoot` are member folders the server marks invisible.
	getLayoutByFolderCode(folderCode: SystemFolderCodeItem): ?LayoutType
	{
		if (folderCode === SystemFolderCode.openlines)
		{
			return FeatureManager.isFeatureAvailable(Feature.openLinesV2) ? Layout.openlinesV2 : Layout.openlines;
		}

		return LayoutBySystemFolderCode[folderCode] ?? null;
	},
	// The only home of the rule: the visible and hidden lists of the folders model ask it too, so a new
	// reason for a folder to be out of sight is added here and nowhere else.
	isFolderVisible(folder: ?ImModelFolder): boolean
	{
		return Boolean(folder) && !folder.hiddenBySystem && !folder.hiddenByUser;
	},
	// The one question answered here: in which list the chat of this layout is shown. The folder of
	// its section while that folder is on the panel, the place of regular chats while it is not, and
	// the section as asked when the chat would be shown nowhere there. A layout carrying no chat has
	// nothing to place and comes back untouched - the section asked for is opened as named, and that
	// is the entry of a person into the section and not a chat taking them there
	// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
	resolveVisibleLayout(layout: ImModelLayout): ImModelLayout
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isChatFoldersWebAvailable))
		{
			return layout;
		}

		if (!Type.isStringFilled(layout.entityId))
		{
			return layout;
		}

		// An empty registry is the window before the folders arrive just as much as a portal that
		// publishes none, and neither may throw the person out of the section asked for.
		const folders: ImModelFolder[] = Core.getStore().getters['recent/folders/getList'];
		if (folders.length === 0)
		{
			return layout;
		}

		let folder: ?ImModelFolder = null;
		if (layout.name === Layout.folder)
		{
			// A personal folder is told apart by the section name, not by the id in the params
			// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
			folder = Core.getStore().getters['recent/folders/getById'](layout.params?.folderId);
		}
		else
		{
			const folderCode: ?SystemFolderCodeItem = findFolderCodeByLayoutName(layout.name);
			if (!folderCode)
			{
				return layout;
			}

			folder = Core.getStore().getters['recent/folders/getByCode'](folderCode);
		}

		if (this.isFolderVisible(folder))
		{
			return layout;
		}

		if (folder && FOLDER_CODES_KEEPING_SECTION_WHEN_HIDDEN.includes(folder.code))
		{
			return layout;
		}

		// (im/.ai/knowledge-base/notes/hidden-folder-sections.md)
		return {
			...this.getRegularChatsLayout(),
			entityId: layout.entityId,
			contextId: layout.contextId ?? 0,
		};
	},
	// The section a chat of such a type is shown in. Whether the person can reach that section is a
	// different question, answered by `resolveVisibleLayout` when the layout is written.
	getLayoutByChatType(chatType: ChatTypeItem): ?LayoutType
	{
		const folderCode = FolderCodeByChatType[chatType];

		return folderCode ? this.getLayoutByFolderCode(folderCode) : null;
	},
	// The section a chat opened by its type goes to from the section the person is in. A chat of a type with
	// a folder goes to the section of that folder, everything else where regular chats live now. The one
	// exception keeps a person in "All" while "All" shows chats of that folder: only the chat changes.
	// Not a rule of `resolveVisibleLayout` - it cannot tell this opening from the tile of Meetings, which
	// opens its section together with the chat opened there last.
	resolveLayoutByChatType(chatType: ChatTypeItem, currentLayout: ImModelLayout): ImModelLayout
	{
		const layoutName = this.getLayoutByChatType(chatType);
		if (!layoutName)
		{
			return this.getRegularChatsLayout();
		}

		const isAllOpen = currentLayout.name === Layout.folderAll;
		if (isAllOpen && this.hasEnabledSourceInAll(FolderCodeByChatType[chatType]))
		{
			return { name: Layout.folderAll };
		}

		return { name: layoutName };
	},
	getPersonalFolderLayout(folderId: number): ImModelLayout
	{
		return { name: Layout.folder, params: { folderId } };
	},
	// Layout params carry the folder id only for personal folders: there are many of them under one
	// layout name, and the id is what tells them apart.
	getFolderLayout(folder: ImModelFolder): ?ImModelLayout
	{
		if (folder.type === FolderType.personal)
		{
			return this.getPersonalFolderLayout(folder.id);
		}

		if (Core.getStore().getters['recent/folders/isComposite'](folder.id))
		{
			return { name: Layout.folderAll };
		}

		const layoutName = this.getLayoutByFolderCode(folder.code);

		return layoutName ? { name: layoutName } : null;
	},
	isFolderLayout(layoutName: LayoutType): boolean
	{
		return FolderLayouts.has(layoutName);
	},
	openPersonalFolder(folderId: number): void
	{
		void LayoutManager.getInstance().setLayout(this.getPersonalFolderLayout(folderId));
	},
	// No rule - folders off or nothing visible - means null, and the caller keeps its own fallback.
	getDefaultLayout(): ?ImModelLayout
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isChatFoldersWebAvailable))
		{
			return null;
		}

		// Invisible member folders take no part in navigation, so the default folder is the first
		// visible one and not the first one of the registry.
		const [firstFolder]: ImModelFolder[] = Core.getStore().getters['recent/folders/getVisibleList'];
		if (!firstFolder)
		{
			return null;
		}

		return this.getFolderLayout(firstFolder);
	},
	// Never looks at the current layout: the only question it answers is where a plain chat is shown.
	getRegularChatsLayout(): ImModelLayout
	{
		const allFolder: ?ImModelFolder = Core.getStore().getters['recent/folders/getByCode'](SystemFolderCode.all);
		// The composition of the All folder belongs to the server, so a folder left without one
		// resolves to nothing - the answer is then the same as with no folder at all.
		const folderLayout = allFolder ? this.getFolderLayout(allFolder) : null;

		return folderLayout ?? { name: Layout.chat };
	},
	getFolderIcon(folderCode: SystemFolderCodeItem): string
	{
		return getIconByFolderCode(folderCode);
	},
	// The right to open the screen is decided by the caller, not here.
	openAllFolderSettings(): void
	{
		void LayoutManager.getInstance().setLayout({ name: Layout.folderAllSettings });
	},
};

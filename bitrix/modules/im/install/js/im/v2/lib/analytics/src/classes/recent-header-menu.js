import { sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';
import { ChatType, RecentType, type ChatTypeItem } from 'im.v2.const';
import { type ImModelFolder } from 'im.v2.model';

import { AnalyticsCategory, AnalyticsTool, AnalyticsEvent, AnalyticsSection } from '../const';
import { getFolderSection } from '../helpers/get-folder-section';
import { getLayoutName } from '../helpers/get-layout-name';

type AnalyticsEventItem = $Values<typeof AnalyticsEvent>;
type AnalyticsSectionItem = $Values<typeof AnalyticsSection>;

type ReadAllFolderHandler = (section: AnalyticsSectionItem) => void;

export class RecentHeaderMenu
{
	#readAllFolderHandlers: { [recentSection: string]: ReadAllFolderHandler } = {
		[RecentType.default]: (section) => this.onReadAllChats(section),
		[RecentType.taskComments]: (section) => this.onReadAllTaskChats(section),
		[RecentType.collab]: (section) => this.onReadAllProjectTabChats(section),
		[RecentType.vibecodeApp]: (section) => this.onReadAllVibecodeAppChats(section),
		[RecentType.calendar]: (section) => this.onReadAllMeetingChats(section),
		[RecentType.copilot]: (section) => this.onReadAllCopilotChats(section),
	};

	onOpenUnreadMode(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.chat, AnalyticsEvent.openUnreadMode, section);
	}

	onReadAllChats(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.chat, AnalyticsEvent.readAllChats, section);
	}

	onOpenTasksUnreadMode(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.tasks, AnalyticsEvent.openUnreadMode, section);
	}

	onReadAllTaskChats(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.tasks, AnalyticsEvent.readAllChats, section);
	}

	onOpenVibecodeAppUnreadMode(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.vibecodeApp, AnalyticsEvent.openUnreadMode, section);
	}

	onReadAllVibecodeAppChats(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.vibecodeApp, AnalyticsEvent.readAllChats, section);
	}

	onReadAllMeetingChats(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.calendar, AnalyticsEvent.readAllChats, section);
	}

	onReadAllCopilotChats(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendListData(ChatType.copilot, AnalyticsEvent.readAllChats, section);
	}

	onOpenProjectUnreadMode(): void
	{
		this.#sendSectionData(AnalyticsEvent.openUnreadMode, AnalyticsSection.project);
	}

	onReadAllProjectChats(): void
	{
		this.#sendSectionData(AnalyticsEvent.readAllChats, AnalyticsSection.project);
	}

	onOpenProjectTabUnreadMode(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendSectionData(AnalyticsEvent.openUnreadMode, section ?? AnalyticsSection.projectTab);
	}

	onReadAllProjectTabChats(section: ?AnalyticsSectionItem = null): void
	{
		this.#sendSectionData(AnalyticsEvent.readAllChats, section ?? AnalyticsSection.projectTab);
	}

	onReadAllFolderFromButton(folder: ImModelFolder): void
	{
		this.#sendReadAllFolderData(folder, AnalyticsSection.readAllButton);
	}

	onReadAllFolderFromFolderMenu(folder: ImModelFolder): void
	{
		this.#sendReadAllFolderData(folder, AnalyticsSection.folderMenu);
	}

	// The read of a folder is reported by its recent section: a composite folder gathers several
	// sections, so it is reported as the chats list, a section not in the map sends nothing.
	#sendReadAllFolderData(folder: ImModelFolder, section: AnalyticsSectionItem): void
	{
		const isComposite = Core.getStore().getters['recent/folders/isComposite'](folder.id);
		const recentSection = isComposite ? RecentType.default : folder.definition?.recentSection;

		this.#readAllFolderHandlers[recentSection]?.(section);
	}

	#sendListData(type: ChatTypeItem, event: AnalyticsEventItem, section: ?AnalyticsSectionItem = null): void
	{
		const currentLayout = getLayoutName(Core.getStore().getters['application/getLayout'].name);

		this.#sendData({
			type,
			c_section: section ?? getFolderSection(currentLayout),
			event,
		});
	}

	#sendSectionData(event: AnalyticsEventItem, section: string): void
	{
		this.#sendData({
			c_section: section,
			event,
		});
	}

	#sendData(params: { event: AnalyticsEventItem, c_section: string, type?: ChatTypeItem }): void
	{
		sendData({
			tool: AnalyticsTool.im,
			category: AnalyticsCategory.messenger,
			...params,
		});
	}
}

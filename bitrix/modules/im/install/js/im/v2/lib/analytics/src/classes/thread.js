import { type JsonObject } from 'main.core';
import { type AnalyticsOptions, sendData } from 'ui.analytics';

import { Core } from 'im.v2.application.core';
import { ChatType } from 'im.v2.const';
import { type ImModelChat } from 'im.v2.model';

import {
	AnalyticsEvent,
	AnalyticsSection,
	AnalyticsSubSection,
	AnalyticsTool,
	ThreadOpenSource,
} from '../const';
import { getCategoryByChat } from '../helpers/get-category-by-chat-type';
import { getChatType } from '../helpers/get-chat-type';
import { getFolderSection } from '../helpers/get-folder-section';
import { getLayoutName } from '../helpers/get-layout-name';
import { getThreadEmptiness } from '../helpers/get-thread-emptiness';
import { getUserType } from '../helpers/get-user-type';

type SendDataHandler = (data: AnalyticsOptions) => void;
type OpenSource = $Values<typeof ThreadOpenSource>;

/**
 * The events of threads the client alone can send. Everything the server sees it sends itself
 * (\Bitrix\Im\V2\Analytics\ChatAnalytics): the creation of a discussion, the first reply, "read all",
 * the switch of threads and the change of their rules. What is left here never reaches the server -
 * the gestures made on a thread as a whole and the point the user entered it from.
 *
 * The category comes from the resolver of the parent everywhere: a thread has no category of its own,
 * it is counted where the chat it hangs on is counted (LBL-01, label-matrix.php rows 8-9).
 */
export class Thread
{
	#sendData: SendDataHandler;
	#announcedSource: ?OpenSource = null;

	constructor(sendDataHandler: SendDataHandler = sendData)
	{
		this.#sendData = sendDataHandler;
	}

	onOpenFromMessagePlate(): void
	{
		this.#announceOpen(ThreadOpenSource.messagePlate);
	}

	onOpenFromThreadList(): void
	{
		this.#announceOpen(ThreadOpenSource.threadList);
	}

	// Both a click inside the messenger and the address the page was loaded with: the gesture is the
	// same link, and the application the click happened in is no axis of the event.
	onOpenFromLink(): void
	{
		this.#announceOpen(ThreadOpenSource.link);
	}

	onOpenFromForwardedMessage(): void
	{
		this.#announceOpen(ThreadOpenSource.forwardedMessage);
	}

	/**
	 * The replies of a thread are on the screen. Sends the open a gesture announced, and nothing at all
	 * for replies that appeared without one - re-rendered rather than opened.
	 */
	onRepliesRendered(dialogId: string): void
	{
		const source = this.#takeAnnouncedSource();
		if (!source)
		{
			return;
		}

		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);

		this.#sendOpen(chat, source);
	}

	// The row that opens the thread list in the sidebar of a chat - the only source of data on
	// whether the section is used at all.
	onOpenThreadList(dialogId: string): void
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);

		this.#sendData({
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			event: AnalyticsEvent.openThreadList,
			c_section: AnalyticsSection.chatSidebar,
			p1: `chatType_${getChatType(chat)}`,
			p2: getUserType(),
		});
	}

	onCopyId(dialogId: string): void
	{
		this.#sendMenuData(dialogId, AnalyticsEvent.copyThreadId);
	}

	onGoToSourceMessage(dialogId: string): void
	{
		this.#sendMenuData(dialogId, AnalyticsEvent.openSourceMessage);
	}

	// The link of the thread as a whole, told apart from the link of a single reply by the sub-section.
	onCopyLink(dialogId: string): void
	{
		this.#sendMenuData(dialogId, AnalyticsEvent.copyLink);
	}

	// The read-later mark of the thread as a whole; the same gesture on a single reply keeps its own
	// emitter in the menu of a message.
	onMark(dialogId: string): void
	{
		this.#sendMenuData(dialogId, AnalyticsEvent.seeLater);
	}

	/**
	 * The two widths of the panel of a thread. Both take the dialog of the PARENT chat: the button of
	 * the width is on screen before the chat of the thread is loaded, and the category resolver reaches
	 * that very chat through a thread anyway.
	 */
	onExpandPanel(parentDialogId: string): void
	{
		this.#sendThreadData(parentDialogId, { event: AnalyticsEvent.expandThreadPanel });
	}

	onCollapsePanel(parentDialogId: string): void
	{
		this.#sendThreadData(parentDialogId, { event: AnalyticsEvent.collapseThreadPanel });
	}

	/**
	 * The open of a thread, reported as the open of any other chat: one event for the whole messenger,
	 * with the point the user entered from on c_sub_section. No id axis is filled - a thread cannot be
	 * reached from outside the chat it hangs on, so neither its own id nor its parent's places the row
	 * (ARD section 2.2). p5, free for that reason, carries the emptiness of the thread instead.
	 */
	#sendOpen(chat: ImModelChat, source: OpenSource): void
	{
		const store = Core.getStore();
		const currentLayout = getLayoutName(store.getters['application/getLayout'].name);

		const params = {
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			event: AnalyticsEvent.openExisting,
			type: getChatType(chat),
			c_section: getFolderSection(currentLayout),
			c_sub_section: source,
			p2: getUserType(),
		};

		// An open that read something apart from an open of a thread nobody has answered yet: the two
		// are the same gesture and different intents, and only this slot tells them apart.
		const emptiness = getThreadEmptiness(chat);
		if (emptiness)
		{
			params.p5 = emptiness;
		}

		// The parent of the comments of a channel counts here as well: p1 names the chat a discussion
		// grew from, whatever family it belongs to.
		const parentChat: ?ImModelChat = store.getters['chats/getByChatId'](chat.parentChatId);
		if (parentChat)
		{
			params.p1 = `chatType_${getChatType(parentChat)}`;
		}

		this.#sendData(params);
	}

	#sendMenuData(dialogId: string, event: $Values<typeof AnalyticsEvent>): void
	{
		this.#sendThreadData(dialogId, { event, c_sub_section: AnalyticsSubSection.threadContextMenu });
	}

	/**
	 * The axes every gesture made on a thread as a whole shares. The chat type is fixed rather than
	 * resolved: the label speaks about a discussion whichever chat of the pair answered for the
	 * category.
	 */
	#sendThreadData(dialogId: string, params: JsonObject): void
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);

		this.#sendData({
			tool: AnalyticsTool.im,
			category: getCategoryByChat(chat),
			c_section: AnalyticsSection.chatWindow,
			p1: `chatType_${ChatType.comment}`,
			...params,
		});
	}

	#announceOpen(source: OpenSource): void
	{
		this.#announcedSource = source;
	}

	// The announcement this render belongs to, taken once: a thread drawn a second time is no second
	// open. Age expires nothing - an open announced before the messenger finished loading is still an
	// open, and a deadline short enough to catch a stale announcement would drop those rows as well.
	#takeAnnouncedSource(): ?OpenSource
	{
		const source = this.#announcedSource;
		this.#announcedSource = null;

		return source;
	}
}

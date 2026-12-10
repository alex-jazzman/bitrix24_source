import { type EventEmitter } from 'main.core.events';
import { nextTick } from 'ui.vue3';

import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import { EventType, GetParameter, RecentType, SidebarDetailBlock, ThreadLinkFlag } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';
import { MessageService } from 'im.v2.provider.service.message';

type ThreadTarget = {
	parentDialogId: string,
	rootMessageId: number,
};

const ParentOpener = {
	[GetParameter.openChat]: (dialogId: string, messageId: number): Promise => {
		return Messenger.openChat(dialogId, messageId);
	},
	[GetParameter.openTaskComments]: (dialogId: string, messageId: number): Promise => {
		return Messenger.openTaskComments(dialogId, messageId);
	},
};

// The address of a thread asks for a panel of the sidebar, and the panels of the sidebar are asked
// for through the emitter of the application - which no static context has of itself. The root of the
// messenger hands it over before anything can be routed.
let emitter: ?EventEmitter = null;

export const Router = {
	bindEvents(context: { emitter: EventEmitter }): void
	{
		emitter = context.emitter;
	},

	handleGetParams(): void
	{
		const urlParams = new URLSearchParams(window.location.search);
		if (urlParams.has(GetParameter.openNotifications))
		{
			void Messenger.openNotifications();
		}
		else if (urlParams.has(GetParameter.openHistory))
		{
			const dialogId = urlParams.get(GetParameter.openHistory);
			void Messenger.openLinesHistory(dialogId);
		}
		else if (urlParams.has(GetParameter.openLines))
		{
			const dialogId = urlParams.get(GetParameter.openLines);
			void Messenger.openLines(dialogId, extractMessageId(urlParams));
		}
		else if (urlParams.has(GetParameter.botContext))
		{
			const dialogId = urlParams.get(GetParameter.openChat);
			const rawContext = urlParams.get(GetParameter.botContext);

			let context = {};
			try
			{
				context = JSON.parse(decodeURIComponent(rawContext));
			}
			catch
			{
				console.error('Router: incorrect bot context');
			}

			const cleanUrl = new URL(window.location.href);
			cleanUrl.searchParams.delete(GetParameter.botContext);
			window.history.replaceState(null, '', cleanUrl);

			void Messenger.openChatWithBotContext(dialogId, context);
		}
		// LINK-01 stands before the plain chat and task branches: the flag rides on the very same
		// address, and without this branch it would be read as a link to the root message alone.
		else if (isThreadLink(urlParams))
		{
			Analytics.getInstance().thread.onOpenFromLink();

			void Router.openThreadLink(urlParams);
		}
		else if (urlParams.has(GetParameter.openChat))
		{
			const dialogId = urlParams.get(GetParameter.openChat);
			void Router.openChatLink(dialogId, extractMessageId(urlParams));
		}
		else if (urlParams.has(GetParameter.openSettings))
		{
			const settingsSection = urlParams.get(GetParameter.openSettings);
			void Messenger.openSettings({ onlyPanel: settingsSection?.toLowerCase() });
		}
		else if (urlParams.has(GetParameter.openCopilotChat))
		{
			const dialogId = urlParams.get(GetParameter.openCopilotChat);
			void Messenger.openCopilot(dialogId);
		}
		else if (urlParams.has(GetParameter.openChannel))
		{
			const dialogId = urlParams.get(GetParameter.openChannel);
			void Messenger.openChannel(dialogId);
		}
		else if (urlParams.has(GetParameter.openCollab))
		{
			const dialogId = urlParams.get(GetParameter.openCollab) ?? '';
			const recentType = urlParams.get(GetParameter.recentType) ?? RecentType.collabDefault;
			void Messenger.openCollab(dialogId, { compactMode: false, recentType });
		}
		else if (urlParams.has(GetParameter.openSharedLink))
		{
			const code = urlParams.get(GetParameter.openSharedLink);
			void Messenger.joinChatByCode(code);
		}
		else if (urlParams.has(GetParameter.openTaskComments))
		{
			const dialogId = urlParams.get(GetParameter.openTaskComments);

			void Messenger.openTaskComments(dialogId ?? '', extractMessageId(urlParams));
		}
	},

	/**
	 * LINK-01: the address names the parent chat that carries the thread and, in `IM_MESSAGE`, the root
	 * message the thread hangs on. The parent of a thread can itself be the chat of a task, and then it
	 * is addressed by `IM_TASK` instead of `IM_DIALOG` - the flag applies over either addressing.
	 */
	async openThreadLink(urlParams: URLSearchParams): Promise<void>
	{
		const parentParameter = urlParams.has(GetParameter.openTaskComments)
			? GetParameter.openTaskComments
			: GetParameter.openChat;

		const parentDialogId = urlParams.get(parentParameter) ?? '';
		const rootMessageId = extractMessageId(urlParams);
		if (parentDialogId === '' || rootMessageId === 0)
		{
			return;
		}

		await openThread({ parentDialogId, rootMessageId }, ParentOpener[parentParameter]);
	},

	/**
	 * A thread has no screen of its own - it is shown as a panel of the sidebar of its parent chat. The copy-id action
	 * of the message menu hands out the address of the thread itself (AC-031), so such an address is
	 * resolved to the canonical form of LINK-01. The resolution stands beside the open and not in front
	 * of it: the address of an ordinary chat must not wait for a probing request that finds nothing, and
	 * a resolved thread replaces what was opened - the panel needs its parent chat anyway.
	 */
	async openChatLink(dialogId: string, messageId: number): Promise<void>
	{
		const openedChat = Messenger.openChat(dialogId, messageId);
		const threadTarget = await resolveThreadTarget(dialogId, messageId);
		if (!threadTarget)
		{
			await openedChat;

			return;
		}

		// the parent chat is opened after the first open has set the layout, and a refusal of an address
		// that turned out to be a thread must not keep the thread itself from opening
		await openedChat.catch(() => {});

		await openThread(threadTarget, ParentOpener[GetParameter.openChat]);
	},
};

const isThreadLink = (urlParams: URLSearchParams): boolean => {
	return urlParams.get(GetParameter.openThread) === ThreadLinkFlag;
};

const extractMessageId = (urlParams: URLSearchParams): number => {
	let messageId = urlParams.get(GetParameter.openMessage);
	messageId = messageId ? Number(messageId) : 0;

	return messageId;
};

const openThread = async (
	target: ThreadTarget,
	openParent: (dialogId: string, messageId: number) => Promise,
): Promise<void> => {
	const { parentDialogId, rootMessageId } = target;

	await openParent(parentDialogId, rootMessageId);

	// The sidebar of the parent chat has to be listening by then: the request is an event, and one sent
	// before the chat is on screen reaches nobody. The parent chat renders a tick after its layout is
	// set, and a chat that went to another tab instead leaves this one untouched.
	await nextTick();

	if (!Messenger.isChatOpened(parentDialogId))
	{
		return;
	}

	// the very request the plate under the message and the item of the menu make: the address names
	// the post, the panel discovers the rest
	emitter?.emit(EventType.sidebar.open, {
		panel: SidebarDetailBlock.threadDetail,
		dialogId: parentDialogId,
		entityId: String(rootMessageId),
	});
};

const resolveThreadTarget = async (dialogId: string, messageId: number): Promise<?ThreadTarget> => {
	// Only the bare address of a group-shaped chat can be the one the copy-id action produced. A link that
	// already names a message is a link to that message, and a user, an external openlines id or an
	// empty address cannot be a discussion at all - none of them is worth a probing request.
	if (messageId !== 0 || !dialogId || !Utils.dialog.isChatDialogId(dialogId))
	{
		return null;
	}

	const store = Core.getStore();
	if (!store.getters['chats/get'](dialogId))
	{
		// silent on purpose: the open running beside this probe reports a refusal of the very same address
		// itself, and the probe must not touch the loading flag that open has raised
		await (new ChatService()).loadChat(dialogId, { silent: true }).catch(() => {});
	}

	if (!ThreadManager.isThread(dialogId))
	{
		return null;
	}

	const { chatId: threadChatId }: ImModelChat = store.getters['chats/get'](dialogId, true);
	const parentChat: ImModelChat = store.getters['chats/getParent'](dialogId);
	const rootMessageId = await resolveRootMessageId(threadChatId, parentChat.chatId);

	if (!rootMessageId)
	{
		return null;
	}

	return { parentDialogId: parentChat.dialogId, rootMessageId };
};

const resolveRootMessageId = (threadChatId: number, parentChatId: number): Promise<number> => {
	const knownRootId = Core.getStore().getters['messages/comments/getMessageIdByChatId'](threadChatId);
	if (knownRootId)
	{
		return Promise.resolve(knownRootId);
	}

	return new MessageService({ chatId: parentChatId })
		.loadContextByChatId(threadChatId)
		.catch(() => 0);
};

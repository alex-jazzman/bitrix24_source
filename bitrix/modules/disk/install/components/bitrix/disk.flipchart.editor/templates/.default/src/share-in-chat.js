import { ajax, Loc, Page, Runtime, Text, Type } from 'main.core';

type CreatedChat = { dialogId: string, chatId: number };
type ChatDraft = { title: string, userIds: number[] };

type SelectorItem = { getId(): string | number, isSelected(): boolean, deselect(): void };
type SelectorEvent = { getData(): { item: SelectorItem } };
type SelectorDialog = { destroyed?: boolean, isOpen(): boolean, hide(): void };

// Read from the page at the call: ui.entity-selector, disk.chat-selector-create-chat and ui.notification.
type Dependencies = {
	Dialog: Function,
	adapter: { attachChatCreation: Function },
	notifications: { notify: Function },
};

const RECENT_ENTITY = 'im-recent-v2';
// The recent mode of the messenger offers every type of its recent list and ignores searchChatTypes: only closed
// and open group chats and persons stay, with a dialog or without.
const EXCLUDED_CHAT_TYPES = ['B', 'N', 'J', 'A', 'E', 'X'];
const SUCCESS_PHRASE = 'DISK_FLIPCHART_SHARE_IN_CHAT_SUCCESS';
const FAILURE_PHRASE = 'DISK_FLIPCHART_SHARE_IN_CHAT_FAILED';
const OPEN_CHAT_PHRASE = 'DISK_FLIPCHART_SHARE_IN_CHAT_OPEN_CHAT';
// The public page of the messenger opens the dialog named in its query; the host names the page of the account,
// this one of the portal stays for a host that names none.
const MESSENGER_PATH = '/online/';
const DIALOG_PARAMETER = 'IM_DIALOG';
// Load chat resources when the person chooses to share an element.
const EXTENSIONS = ['ui.entity-selector', 'ui.notification', 'disk.chat-selector-create-chat'];

/**
 * Shares the element of the board in a chat the person chooses: an existing chat or person gets the link of the
 * element as an ordinary message, a new group chat is created by Disk with its system message about the board.
 * Nothing is opened and the page stays; a confirmed share ends with one notification, whose action opens the chat of
 * that share in a new tab.
 *
 * @param fileId the board file of the page
 * @param encodedElementLink the link of the element as the board sends it (percent-encoded, with `elementId`);
 *        only its `elementId` is taken, the link itself is built by the server
 * @param baseUrl the page of the messenger the server prepared for the account, relative or absolute
 */
export async function shareInChat(fileId: number, encodedElementLink: string, baseUrl: ?string = null): Promise<void>
{
	const elementId = elementIdOf(encodedElementLink);
	if (!isPositiveInteger(fileId) || elementId === null)
	{
		return;
	}

	const dependencies = await loadDependencies();
	if (dependencies !== null)
	{
		const messengerUrl = Type.isStringFilled(baseUrl) ? baseUrl : MESSENGER_PATH;
		new ChatShare(dependencies, fileId, elementId, messengerUrl).open();
	}
}

class ChatShare
{
	#dependencies: Dependencies;
	#fileId: number;
	#elementId: string;
	#messengerUrl: string;
	// The chats created here already have their message about the element: they are not sent another one.
	#createdDialogIds: Set<string> = new Set();
	#partialChat: ?CreatedChat = null;
	#sending: boolean = false;

	constructor(dependencies: Dependencies, fileId: number, elementId: string, messengerUrl: string)
	{
		this.#dependencies = dependencies;
		this.#fileId = fileId;
		this.#elementId = elementId;
		this.#messengerUrl = messengerUrl;
	}

	open(): void
	{
		const dialog = new this.#dependencies.Dialog({
			id: `disk-flipchart-share-in-chat-${Text.getRandom()}`,
			context: 'DISK_FLIPCHART_SHARE_IN_CHAT',
			targetNode: null,
			multiple: false,
			cacheable: false,
			enableSearch: true,
			hideOnSelect: false,
			clearSearchOnSelect: true,
			autoHide: true,
			width: 400,
			height: 500,
			// The messenger lists its recent chats latest first; the tab keeps that order.
			recentTabOptions: { itemOrder: { sort: 'desc' } },
			popupOptions: { overlay: true, targetContainer: document.body },
			entities: [{
				id: RECENT_ENTITY,
				dynamicLoad: true,
				dynamicSearch: true,
				// The recent tab is the recent list of the messenger, not the items once chosen in this selector:
				// otherwise it holds colleagues only, or nothing once those items are gone.
				fillRecentItems: false,
				options: { fillDialogByRecent: true, excludeChatTypes: EXCLUDED_CHAT_TYPES },
			}],
			events: {
				'Item:onSelect': (event: SelectorEvent) => this.#handleSelect(event.getData().item, dialog),
			},
		});
		this.#dependencies.adapter.attachChatCreation(dialog, {
			allowCreateChat: true,
			createChat: (draft: ChatDraft) => this.#createChat(draft),
			onCreatedChat: (chat: CreatedChat) => this.#createdDialogIds.add(chat.dialogId),
		});
		dialog.show();
	}

	#handleSelect(item: SelectorItem, dialog: SelectorDialog): void
	{
		const dialogId = String(item.getId());
		if (this.#createdDialogIds.has(dialogId))
		{
			queueMicrotask(() => this.#closeSelector(dialog));

			return;
		}

		if (this.#sending)
		{
			item.deselect();

			return;
		}

		this.#sending = true;
		this.#send(dialogId, dialog, item);
	}

	async #send(dialogId: string, dialog: SelectorDialog, item: SelectorItem): Promise<void>
	{
		try
		{
			const url = await this.#resolveLink();
			if (url === null)
			{
				this.#notifyFailure();

				return;
			}

			const messageId = await ajax.runAction('im.v2.Chat.Message.send', {
				data: { dialogId, fields: { message: url } },
			}).then((response) => dataOf(response)?.id, () => null);
			if (isPositiveInteger(messageId))
			{
				this.#notifySuccess(dialogId);
				this.#closeSelector(dialog);

				return;
			}

			this.#notifyFailure();
		}
		finally
		{
			this.#sending = false;
			if (item.isSelected())
			{
				item.deselect();
			}
		}
	}

	#closeSelector(dialog: SelectorDialog): void
	{
		if (Object.getPrototypeOf(dialog) !== null && dialog.destroyed !== true && dialog.isOpen())
		{
			dialog.hide();
		}
	}

	async #resolveLink(): Promise<?string>
	{
		const url = await ajax.runAction('disk.integration.flipchart.getBoardElementLink', {
			data: { fileId: this.#fileId, elementId: this.#elementId },
		}).then((response) => dataOf(response)?.url, () => null);

		return Type.isStringFilled(url) ? url : null;
	}

	// The provider of the compact dialog: the chat counts as created only with its system message confirmed.
	async #createChat(draft: ChatDraft): Promise<CreatedChat>
	{
		if (this.#partialChat !== null)
		{
			throw partialChatError(this.#partialChat);
		}

		const response = await ajax.runAction('disk.integration.flipchart.createBoardChat', {
			data: { fileId: this.#fileId, elementId: this.#elementId, title: draft.title, userIds: draft.userIds },
		});
		const data = dataOf(response);
		const chatId = Number(data?.chatId);
		if (data?.status === 'partial' && isPositiveInteger(data?.chatId) && data?.dialogId === `chat${chatId}`)
		{
			this.#partialChat = { dialogId: data.dialogId, chatId };

			throw partialChatError(this.#partialChat);
		}

		const isComplete = data?.status === 'complete'
			&& isPositiveInteger(data?.chatId)
			&& isPositiveInteger(data?.systemMessageId)
			&& data?.dialogId === `chat${chatId}`
		;
		if (!isComplete)
		{
			throw new Error('The chat of the board is not created completely');
		}

		this.#notifySuccess(data.dialogId);

		return { dialogId: `chat${chatId}`, chatId };
	}

	// No id or category: a notification of a later share is a balloon of its own, not an update of this one.
	#notifySuccess(dialogId: string): void
	{
		this.#dependencies.notifications.notify({
			content: Text.encode(Loc.getMessage(SUCCESS_PHRASE) ?? ''),
			autoHide: true,
			actions: [{
				// The action of ui.notification encodes its title itself.
				title: Loc.getMessage(OPEN_CHAT_PHRASE) ?? '',
				events: {
					click: () => openChat(this.#messengerUrl, dialogId),
				},
			}],
		});
	}

	#notifyFailure(): void
	{
		this.#dependencies.notifications.notify({
			content: Text.encode(Loc.getMessage(FAILURE_PHRASE) ?? ''),
			autoHide: true,
		});
	}
}

/**
 * Opens the dialog on the public page of the messenger in a new tab, within the click itself: a browser lets a page
 * open a tab only on the gesture of the person. The page of the board stays. The page comes from the server, so
 * its origin is allowed, an external site on a domain of its own included.
 */
function openChat(messengerUrl: string, dialogId: string): void
{
	const url = new URL(messengerUrl, Page.getRootWindow().location.origin);
	url.searchParams.set(DIALOG_PARAMETER, dialogId);
	Page.redirect(url.toString(), { newTab: true, allowedOrigins: [url.origin] });
}

function partialChatError(chat: CreatedChat): Error
{
	return Object.assign(new Error('The chat was created without its system message'), {
		reason: 'partial',
		chatId: chat.chatId,
	});
}

/**
 * The `elementId` of the link the board sends; null when the link has none, or an empty or blank one.
 */
function elementIdOf(encodedElementLink: string): ?string
{
	try
	{
		const link = new URL(decodeURIComponent(String(encodedElementLink)), window.location.href);
		const elementId = link.searchParams.get('elementId') ?? '';

		return elementId.trim() === '' ? null : elementId;
	}
	catch
	{
		return null;
	}
}

async function loadDependencies(): Promise<?Dependencies>
{
	const loaded = readDependencies();
	if (loaded !== null)
	{
		return loaded;
	}

	try
	{
		await Runtime.loadExtension(EXTENSIONS);
	}
	catch
	{
		return null;
	}

	return readDependencies();
}

function readDependencies(): ?Dependencies
{
	const BX = window.BX;
	const Dialog = BX?.UI?.EntitySelector?.Dialog;
	const adapter = BX?.Disk?.ChatSelectorCreateChat;
	const notifications = BX?.UI?.Notification?.Center;
	if (!Type.isFunction(Dialog) || !Type.isFunction(adapter?.attachChatCreation) || !notifications)
	{
		return null;
	}

	return { Dialog, adapter, notifications };
}

function dataOf(response: any): ?{ [key: string]: any }
{
	return Type.isPlainObject(response) && Type.isPlainObject(response.data) ? response.data : null;
}

function isPositiveInteger(value: any): boolean
{
	return Number.isSafeInteger(value) && value > 0;
}

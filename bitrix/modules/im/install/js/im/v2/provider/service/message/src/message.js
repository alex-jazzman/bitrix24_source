import { Core } from 'im.v2.application.core';

import { LoadService } from './classes/load';
import { PreviewMessageLoader } from './classes/preview-load';
import { PinService } from './classes/pin';
import { PersonalPinService } from './classes/personal-pin';
import { EditService, type EditMessageFilesParams, type EditMessageFilesResult } from './classes/edit';
import { DeleteService } from './classes/delete';
import { MarkService } from './classes/mark';
import { FavoriteService } from './classes/favorite';
import { TranscribeService } from './classes/transcribe';
import { type EditMessageResult } from './types/message';

export { PinService } from './classes/pin';
export { canDeleteMessageCompletely } from './classes/delete';
export type { EditMessageResult } from './types/message';

export class MessageService
{
	static #previewLoader: PreviewMessageLoader;
	static #previewStore: Object;

	static getPreviewLoader(): PreviewMessageLoader
	{
		const store = Core.getStore();
		if (this.#previewStore !== store)
		{
			this.#previewLoader?.dispose();
			this.#previewStore = store;
			this.#previewLoader = new PreviewMessageLoader(store);
		}

		return this.#previewLoader;
	}

	#loadService: LoadService;
	#pinService: PinService;
	#personalPinService: PersonalPinService;
	#editService: EditService;
	#deleteService: DeleteService;
	#markService: MarkService;
	#favoriteService: FavoriteService;
	#transcribeService: TranscribeService;

	static getMessageRequestLimit(): number
	{
		return LoadService.MESSAGE_REQUEST_LIMIT;
	}

	constructor(params: {chatId: number})
	{
		const { chatId } = params;
		this.#initServices(chatId);
	}

	#initServices(chatId: number)
	{
		this.#loadService = new LoadService(chatId);
		this.#editService = new EditService();
		this.#deleteService = new DeleteService(chatId);
		this.#pinService = new PinService();
		this.#personalPinService = new PersonalPinService();
		this.#markService = new MarkService(chatId);
		this.#favoriteService = new FavoriteService(chatId);
		this.#transcribeService = new TranscribeService();
	}

	// region 'pagination'
	loadUnread(): Promise
	{
		return this.#loadService.loadUnread();
	}

	loadHistory(): Promise
	{
		return this.#loadService.loadHistory();
	}

	hasPreparedHistoryMessages(): boolean
	{
		return this.#loadService.hasPreparedHistoryMessages();
	}

	drawPreparedHistoryMessages(): Promise
	{
		return this.#loadService.drawPreparedHistoryMessages();
	}

	hasPreparedUnreadMessages(): boolean
	{
		return this.#loadService.hasPreparedUnreadMessages();
	}

	drawPreparedUnreadMessages(): Promise
	{
		return this.#loadService.drawPreparedUnreadMessages();
	}

	clearPreparedMessages(lastId: ?number): void
	{
		this.#loadService.clearPreparedMessages(lastId);
	}

	isLoading(): boolean
	{
		return this.#loadService.isLoading();
	}
	// endregion 'pagination'

	// region 'context'
	loadContext(messageId: number, options: { isActual?: () => boolean } = {}): Promise
	{
		return this.#loadService.loadContext(messageId, options);
	}

	loadContextByChatId(chatId: number): Promise<number>
	{
		return this.#loadService.loadContextByChatId(chatId);
	}

	loadFirstPage(): Promise
	{
		return this.#loadService.loadFirstPage();
	}
	// endregion 'context

	// region 'reload messages'
	reloadMessageList(): void
	{
		this.#loadService.reloadMessageList();
	}

	loadInitialMessages(): Promise
	{
		return this.#loadService.loadInitialMessages();
	}
	// endregion 'reload messages'

	// region 'pin'

	/**
	 * The four operations on a mark never reject: a refusal comes back as `false`. The optimistic
	 * write into the store is not the answer, so a notification of success waits for this one.
	 */
	pinMessage(chatId: number, messageId: number): Promise<boolean>
	{
		return this.#pinService.pinMessage(chatId, messageId);
	}

	unpinMessage(chatId: number, messageId: number): Promise<boolean>
	{
		return this.#pinService.unpinMessage(chatId, messageId);
	}

	loadPinsTail(chatId: number, dialogId: string, lastMessageId: ?number): Promise<void>
	{
		return this.#pinService.loadPinsTail(chatId, dialogId, lastMessageId);
	}
	// endregion 'pin'

	// region 'personal pin'
	pinMessagePersonally(chatId: number, messageId: number): Promise<boolean>
	{
		return this.#personalPinService.pinMessage(chatId, messageId);
	}

	unpinMessagePersonally(chatId: number, messageId: number): Promise<boolean>
	{
		return this.#personalPinService.unpinMessage(chatId, messageId);
	}
	// endregion 'personal pin'

	// region 'mark'
	markMessage(messageId: number): void
	{
		this.#markService.markMessage(messageId);
	}

	unreadFromMessage(messageId: number): void
	{
		this.#markService.unreadFromMessage(messageId);
	}
	// endregion 'mark'

	// region 'favorite'
	addMessageToFavorite(messageId: number): void
	{
		this.#favoriteService.addMessageToFavorite(messageId);
	}

	removeMessageFromFavorite(messageId: number): void
	{
		this.#favoriteService.removeMessageFromFavorite(messageId);
	}
	// endregion 'favorite'

	// region 'edit'
	editMessageText(messageId: number, text: string): Promise<EditMessageResult>
	{
		return this.#editService.editMessageText(messageId, text);
	}

	rollbackMessage(messageId: number, text: string, isEdited: boolean): void
	{
		this.#editService.rollbackMessage(messageId, text, isEdited);
	}

	editMessageFiles(messageId: number, params: EditMessageFilesParams): Promise<EditMessageFilesResult>
	{
		return this.#editService.editMessageFiles(messageId, params);
	}
	// endregion 'edit'

	// region 'delete'
	deleteMessages(messageIds: number[]): void
	{
		this.#deleteService.deleteMessages(messageIds);
	}
	// endregion 'delete'

	// region 'transcribe'
	transcribe(fileId: number, messageId: number): Promise
	{
		return this.#transcribeService.transcribe(fileId, messageId);
	}
	// endregion 'delete'
}

import { type RecentTypeItem, type ParentChatIdType } from 'im.v2.const';
import { type ImModelFolderDefinition } from 'im.v2.model';

import { DeleteService } from './classes/delete';
import { LoadService } from './classes/load';
import { CreateService } from './classes/create';
import { UpdateService } from './classes/update';
import { RenameService } from './classes/rename';
import { MuteService } from './classes/mute';
import { PinService } from './classes/pin';
import { ReadService } from './classes/read';
import { UserService } from './classes/user';
import { ClearChatHistoryService } from './classes/clear-chat';
import { MessagesAutoDeleteService } from './classes/messages-auto-delete';
import { type AddSelectionConfig } from './types/add-selection';
import { type LoadChatOptions } from './types/chat';
import { type ChatUpdateConfig, type GetMemberEntitiesConfig } from './types/update-chat';

export class ChatService
{
	#loadService: LoadService;
	#createService: CreateService;
	#updateService: UpdateService;
	#renameService: RenameService;
	#muteService: MuteService;
	#pinService: PinService;
	#readService: ReadService;
	#userService: UserService;
	#deleteService: DeleteService;
	#messagesAutoDeleteService: MessagesAutoDeleteService;
	#clearChatHistoryService: ClearChatHistoryService;

	constructor()
	{
		this.#initServices();
	}

	createLoadService(): LoadService
	{
		return new LoadService();
	}

	// region 'load'
	loadChat(dialogId: string, options: LoadChatOptions = {}): Promise
	{
		return this.#loadService.loadChat(dialogId, options);
	}

	loadChatByChatId(chatId: number): Promise
	{
		return this.#loadService.loadChatByChatId(chatId);
	}

	loadChatWithMessages(dialogId: string): Promise
	{
		return this.#loadService.loadChatWithMessages(dialogId);
	}

	loadChatWithContext(dialogId: string, messageId: number): Promise
	{
		return this.#loadService.loadChatWithContext(dialogId, messageId);
	}

	loadCopilotDraftChat(): Promise<{ dialogId: string, chatId: number }>
	{
		return this.#loadService.loadCopilotDraftChat();
	}

	loadComments(postId: number): Promise
	{
		return this.#loadService.loadComments(postId);
	}

	loadCommentInfo(channelDialogId: string): Promise
	{
		return this.#loadService.loadCommentInfo(channelDialogId);
	}

	prepareDialogId(dialogId: string): Promise<string>
	{
		return this.#loadService.prepareDialogId(dialogId);
	}

	clearChat(dialogId: string): Promise
	{
		return this.#loadService.clearChat(dialogId);
	}
	// endregion 'load'

	// region 'create'
	createChat(chatConfig): Promise<{ newDialogId: string, newChatId: number }>
	{
		return this.#createService.createChat(chatConfig);
	}

	createCollab(collabConfig): Promise<{ newDialogId: string, newChatId: number }>
	{
		return this.#createService.createCollab(collabConfig);
	}

	extendToGroupChat(chatConfig): Promise<{ newDialogId: string, newChatId: number }>
	{
		const config = {
			title: null,
			description: null,
			...chatConfig,
		};

		return this.#createService.createChat(config);
	}
	// endregion 'create'

	// region 'update'
	prepareAvatar(avatarFile: File): Promise<File>
	{
		return this.#updateService.prepareAvatar(avatarFile);
	}

	changeAvatar(chatId: number, avatarFile: File): Promise
	{
		return this.#updateService.changeAvatar(chatId, avatarFile);
	}

	updateCollab(dialogId: string, collabConfig): Promise<boolean>
	{
		return this.#updateService.updateCollab(dialogId, collabConfig);
	}

	updateChat(chatId: number, chatConfig: ChatUpdateConfig): Promise<boolean>
	{
		return this.#updateService.updateChat(chatId, chatConfig);
	}

	getMemberEntities(chatId: number): Promise<GetMemberEntitiesConfig>
	{
		return this.#updateService.getMemberEntities(chatId);
	}

	detachToParent(dialogId: string)
	{
		return this.#updateService.detachToParent(dialogId);
	}

	attachToParent(dialogId: string, parentChatId: number)
	{
		return this.#updateService.attachToParent(dialogId, parentChatId);
	}
	// endregion 'update'

	// region 'delete'
	deleteChat(dialogId: string): Promise
	{
		return this.#deleteService.deleteChat(dialogId);
	}

	deleteCollab(dialogId: string): Promise
	{
		return this.#deleteService.deleteCollab(dialogId);
	}
	// endregion 'delete'

	// region 'rename'
	renameChat(dialogId: string, newName: string): Promise
	{
		return this.#renameService.renameChat(dialogId, newName);
	}
	// endregion 'rename'

	// region 'mute'
	muteChat(dialogId: string): void
	{
		this.#muteService.muteChat(dialogId);
	}

	unmuteChat(dialogId: string): void
	{
		this.#muteService.unmuteChat(dialogId);
	}
	// endregion 'mute'

	// region 'pin'
	pinChat(dialogId: string, folderId: ?number = null): void
	{
		this.#pinService.pinChat(dialogId, folderId);
	}

	unpinChat(dialogId: string, folderId: ?number = null): void
	{
		this.#pinService.unpinChat(dialogId, folderId);
	}
	// endregion 'pin'

	// region 'read'
	readAll(): void
	{
		this.#readService.readAll();
	}

	readAllByRecentType(recentType: RecentTypeItem, parentChatId: ParentChatIdType): void
	{
		this.#readService.readAllByRecentType(recentType, parentChatId);
	}

	readAllByFolder(folderId: number, definitions: ImModelFolderDefinition[]): Promise<void>
	{
		return this.#readService.readAllByFolder(folderId, definitions);
	}

	readDialog(dialogId: string): void
	{
		this.#readService.readDialog(dialogId);
	}

	unreadDialog(dialogId: string): void
	{
		this.#readService.unreadDialog(dialogId);
	}

	readMessage(chatId: number, messageId: number): void
	{
		this.#readService.readMessage(chatId, messageId);
	}

	readChatQueuedMessages(chatId: number): void
	{
		this.#readService.readChatQueuedMessages(chatId);
	}

	clearDialogMark(dialogId: string): void
	{
		this.#readService.clearDialogMark(dialogId);
	}
	// endregion 'read'

	// region 'user'
	leaveChat(dialogId: string): void
	{
		this.#userService.leaveChat(dialogId);
	}

	leaveCollab(dialogId: string): void
	{
		this.#userService.leaveCollab(dialogId);
	}

	kickUserFromChat(dialogId: string, userId: number): void
	{
		this.#userService.kickUserFromChat(dialogId, userId);
	}

	kickUserFromCollab(dialogId: string, userId: number): void
	{
		this.#userService.kickUserFromCollab(dialogId, userId);
	}

	addToChat(addConfig: {chatId: number, members: Array<string | number>, showHistory: boolean}): Promise
	{
		return this.#userService.addToChat(addConfig);
	}

	addSelection(selectionConfig: AddSelectionConfig): Promise<boolean>
	{
		return this.#userService.addSelection(selectionConfig);
	}

	joinChat(dialogId: string): Promise<boolean>
	{
		return this.#userService.joinChat(dialogId);
	}

	addManager(dialogId: string, userId: number): void
	{
		this.#userService.addManager(dialogId, userId);
	}

	removeManager(dialogId: string, userId: number): void
	{
		this.#userService.removeManager(dialogId, userId);
	}
	// endregion 'user

	// region 'messages auto delete'
	setMessagesAutoDeleteDelay(dialogId: string, delay: number): void
	{
		this.#messagesAutoDeleteService.setDelay(dialogId, delay);
	}
	// endregion 'messages auto delete'

	clearChatHistoryForSelf(dialogId: string): Promise<void>
	{
		return this.#clearChatHistoryService.clearHistoryForSelf(dialogId);
	}

	clearChatHistoryForAll(dialogId: string): Promise<void>
	{
		return this.#clearChatHistoryService.clearHistoryForAll(dialogId);
	}

	#initServices()
	{
		this.#loadService = this.createLoadService();
		this.#createService = new CreateService();
		this.#updateService = new UpdateService();
		this.#renameService = new RenameService();
		this.#muteService = new MuteService();
		this.#pinService = new PinService();
		this.#readService = new ReadService();
		this.#userService = new UserService();
		this.#deleteService = new DeleteService();
		this.#clearChatHistoryService = new ClearChatHistoryService();
		this.#messagesAutoDeleteService = new MessagesAutoDeleteService();
	}
}

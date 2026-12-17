import { type Store } from 'ui.vue3.vuex';
import { Type } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import { ChatType, UserRole, UserType, type Relation, EventType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { CallManager } from 'im.v2.lib.call';
import { InputActionListener } from 'im.v2.lib.input-action';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { PlaybackQueue, PlaybackService } from 'im.v2.lib.playback';
import { getChatRoleForUser } from 'im.v2.lib.role-manager';
import { UserManager } from 'im.v2.lib.user';
import { type ImModelChat, type ImModelUser } from 'im.v2.model';
import { CommandService } from 'im.v2.provider.service.command';

import {
	type ChatOwnerParams,
	type ChatManagersParams,
	type ChatUserAddParams,
	type ChatUserLeaveParams,
	type InputActionNotifyParams,
	type ChatUnreadParams,
	type ChatMuteNotifyParams,
	type ChatRenameParams,
	type ChatAvatarParams,
	type ChatConvertParams,
	type ChatDeleteParams,
	type MessagesAutoDeleteDelayParams,
	type ChatHistoryDeletedParams,
} from '../../types/chat';
import { type RawUser, type RawChat } from '../../types/common';

// the server grants these chats by their own entity, so they stay readable without their parent chat
const CHAT_TYPES_WITH_OWN_ACCESS = new Set([ChatType.taskComments, ChatType.calendar]);

export class ChatPullHandler
{
	#store: Store;
	#commandService: CommandService;

	constructor()
	{
		this.#store = Core.getStore();
		this.#commandService = new CommandService();
	}

	handleChatOwner(params: ChatOwnerParams)
	{
		Logger.warn('ChatPullHandler: handleChatOwner', params);
		this.#store.dispatch('chats/update', {
			dialogId: params.dialogId,
			fields: {
				ownerId: params.userId,
			},
		});
	}

	handleChatManagers(params: ChatManagersParams)
	{
		Logger.warn('ChatPullHandler: handleChatManagers', params);
		this.#store.dispatch('chats/update', {
			dialogId: params.dialogId,
			fields: {
				managerList: params.list,
			},
		});

		const chat: ImModelChat = this.#store.getters['chats/get'](params.dialogId);
		if (!chat)
		{
			return;
		}

		const userInManagerList = params.list.includes(Core.getUserId());
		if (chat.role === UserRole.member && userInManagerList)
		{
			this.#store.dispatch('chats/update', {
				dialogId: params.dialogId,
				fields: {
					role: UserRole.manager,
				},
			});
		}

		if (chat.role === UserRole.manager && !userInManagerList)
		{
			this.#store.dispatch('chats/update', {
				dialogId: params.dialogId,
				fields: {
					role: UserRole.member,
				},
			});
		}
	}

	handleChatUserAdd(params: ChatUserAddParams)
	{
		Logger.warn('ChatPullHandler: handleChatUserAdd', params);
		this.#updateChatUsers(params);
		this.onChatMembershipChanged(
			params.dialogId,
			params.newUsers,
			(userId: number): boolean => params.users?.[userId]?.bot === true,
		);

		const { newUsers, dialogId, relations } = params;

		const currentUserId = Core.getUserId();
		if (newUsers.includes(currentUserId))
		{
			const currentUserRelation: Relation = relations.find((relation) => relation.userId === Core.getUserId());
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: { role: currentUserRelation.role },
			});
		}
	}

	handleChatUserLeave(params: ChatUserLeaveParams)
	{
		Logger.warn('ChatPullHandler: handleChatUserLeave', params);
		this.#updateChatUsers(params);
		this.onChatMembershipChanged(
			params.dialogId,
			[params.userId],
			// The leave payload carries no users, so the flag is read from the store. The bots
			// sub-model only holds records that arrived with bot data, while the user type is
			// filled for every hydrated participant - so ask the users model.
			(userId: number): boolean => this.#store.getters['users/isBot'](userId),
		);

		// chatUserLeave is single user event, so we can safely use first (and only) relation from array
		const { userId, dialogId, chatId, relations: [relation] } = params;
		const currentUserIsKicked = userId === Core.getUserId();
		if (relation?.isHidden || !currentUserIsKicked)
		{
			return;
		}

		// open channel and its comments stay readable after unsubscribe: keep them open and show the join CTA again
		if (this.#staysReadableAfterLeave(dialogId))
		{
			void this.#store.dispatch('chats/update', {
				dialogId,
				fields: { role: UserRole.guest },
			});

			return;
		}

		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { inited: false },
		});
		void this.#store.dispatch('messages/clearChatCollection', { chatId });
		void this.#store.dispatch('counters/clearByParentId', { parentChatId: chatId });

		// the server lets an internal user read an open chat without the membership, so the playback goes on
		if (this.#staysAccessibleAfterLeave(dialogId))
		{
			this.#closeChat(dialogId);

			return;
		}

		this.#onChatAccessLost(dialogId, chatId);
	}

	handleChatHistoryDeletedForSelf(params: ChatHistoryDeletedParams)
	{
		Logger.warn('ChatPullHandler: handleChatHistoryDeletedForSelf', params);

		this.#clearChat(params);
	}

	handleChatHistoryDeletedForAll(params: ChatHistoryDeletedParams)
	{
		Logger.warn('ChatPullHandler: handleChatHistoryDeletedForAll', params);

		this.#clearChat(params);
	}

	handleInputActionNotify(params: InputActionNotifyParams)
	{
		Logger.warn('ChatPullHandler: handleInputActionNotify', params);
		InputActionListener.getInstance().startAction(params);
		this.#store.dispatch('users/update', {
			id: params.userId,
			fields: { lastActivityDate: new Date() },
		});
	}

	handleChatUnread(params: ChatUnreadParams)
	{
		Logger.warn('ChatPullHandler: handleChatUnread', params);
		let markedId = 0;
		if (params.active === true)
		{
			markedId = params.markedId;
		}
		this.#store.dispatch('chats/update', {
			dialogId: params.dialogId,
			fields: { markedId },
		});
	}

	handleChatMuteNotify(params: ChatMuteNotifyParams)
	{
		if (params.muted)
		{
			this.#store.dispatch('chats/mute', {
				dialogId: params.dialogId,
			});

			return;
		}

		this.#store.dispatch('chats/unmute', {
			dialogId: params.dialogId,
		});
	}

	handleChatRename(params: ChatRenameParams)
	{
		const dialog = this.#store.getters['chats/getByChatId'](params.chatId);
		if (!dialog)
		{
			return;
		}

		if (dialog.type === ChatType.copilot)
		{
			const automatic = Type.isBoolean(params.isDefault);
			if (automatic && !this.#store.getters['copilot/chats/canApplyDefaultTitle'](dialog.dialogId))
			{
				if (params.isDefault === false)
				{
					this.#store.dispatch('copilot/chats/setTitleIsDefault', {
						dialogId: dialog.dialogId,
						titleIsDefault: false,
						confirmedTitle: params.name,
						titleIsAutomatic: true,
					});
				}

				return;
			}
			this.#store.dispatch('copilot/chats/setTitleIsDefault', {
				dialogId: dialog.dialogId,
				titleIsDefault: params.isDefault === true,
				titleIsCustom: true,
				...(params.isDefault === true ? {} : {
					confirmedTitle: params.name,
					titleIsAutomatic: automatic,
				}),
			});
		}

		this.#store.dispatch('chats/update', {
			dialogId: dialog.dialogId,
			fields: {
				name: params.name,
			},
		});
	}

	handleChatAvatar(params: ChatAvatarParams)
	{
		const dialog = this.#store.getters['chats/getByChatId'](params.chatId);
		if (!dialog)
		{
			return;
		}

		this.#store.dispatch('chats/update', {
			dialogId: dialog.dialogId,
			fields: {
				avatar: params.avatar,
			},
		});
	}

	handleChatConvert(params: ChatConvertParams)
	{
		Logger.warn('ChatPullHandler: handleChatConvert', params);
		const { dialogId, oldType, newType, newPermissions, newTypeParams } = params;
		const fields = {
			type: newType,
			permissions: newPermissions,
		};

		if ([newType, oldType].includes(ChatType.collab))
		{
			fields.diskFolderId = 0;
		}

		this.#store.dispatch('chats/update', {
			dialogId,
			fields,
		});

		const dialog = this.#store.getters['chats/get'](dialogId);
		if (newType === ChatType.collab && dialog?.chatId > 0)
		{
			this.#store.dispatch('chats/collabs/set', {
				chatId: dialog.chatId,
				collabInfo: newTypeParams.collabInfo,
			});
		}
	}

	handleChatUpdate(params: {chat: RawChat})
	{
		const { dialogId, parent_chat_id: newParentChatId } = params.chat;
		const { parentChatId: lastParentChatId }: ImModelChat = this.#store.getters['chats/get'](dialogId);

		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: {
				role: getChatRoleForUser(params.chat),
				...params.chat,
			},
		});

		if (lastParentChatId !== newParentChatId)
		{
			void this.#store.dispatch('recent/hide', { dialogId });
		}
	}

	handleChatFieldsUpdate(params: Partial<RawChat> & {dialogId: string, chatId: number})
	{
		void this.#store.dispatch('chats/update', {
			dialogId: params.dialogId,
			fields: {
				...params,
			},
		});
	}

	handleChatDelete(params: ChatDeleteParams)
	{
		Logger.warn('ChatPullHandler: handleChatDelete', params);
		const { userId, chatId, dialogId } = params;

		const currentUserId = Core.getUserId();
		if (userId === currentUserId)
		{
			return;
		}

		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { inited: false },
		});
		void this.#store.dispatch('recent/delete', { dialogId });
		void this.#store.dispatch('messages/clearChatCollection', { chatId });

		if (this.#isChatOpen(dialogId))
		{
			Analytics.getInstance().chatDelete.onChatDeletedNotification(dialogId);
			Notifier.chat.onNotFoundError();
		}

		this.#onChatAccessLost(dialogId, chatId);
	}

	handleMessagesAutoDeleteDelayChanged(params: MessagesAutoDeleteDelayParams)
	{
		Logger.warn('ChatPullHandler: handleMessagesAutoDeleteDelayChanged', params);

		const { chatId, delay } = params;

		void this.#store.dispatch('chats/autoDelete/set', {
			chatId,
			delay,
		});
	}

	// Command list depends only on the chat's bots, so rebuild the cached list (and close the open popup) only when a bot joins or leaves
	onChatMembershipChanged(dialogId: string, changedUserIds: number[], isBot: (userId: number) => boolean): void
	{
		if (!this.#store.getters['commands/isCached'](dialogId))
		{
			return;
		}

		if (!changedUserIds.some(isBot))
		{
			return;
		}

		EventEmitter.emit(EventType.textarea.closeSlashCommandPopup, { dialogId });
		void this.#commandService.loadCommands(dialogId, { silent: true });
	}

	#isChatOpen(dialogId: string): boolean
	{
		return this.#store.getters['application/isChatOpen'](dialogId);
	}

	#staysReadableAfterLeave(dialogId: string): boolean
	{
		const { type }: ImModelChat = this.#store.getters['chats/get'](dialogId, true);
		if (type === ChatType.openChannel)
		{
			return true;
		}

		if (type === ChatType.comment)
		{
			const parentChat: ?ImModelChat = this.#store.getters['chats/getParent'](dialogId);

			return parentChat?.type === ChatType.openChannel;
		}

		return false;
	}

	#staysAccessibleAfterLeave(dialogId: string): boolean
	{
		const { type }: ImModelChat = this.#store.getters['chats/get'](dialogId, true);
		if (type !== ChatType.open)
		{
			return false;
		}

		const currentUser: ?ImModelUser = this.#store.getters['users/get'](Core.getUserId());

		return currentUser?.type === UserType.user;
	}

	#onChatAccessLost(dialogId: string, chatId: number)
	{
		this.#closeChat(dialogId);
		this.#stopPlayback(dialogId, chatId);
	}

	#closeChat(dialogId: string)
	{
		if (this.#isChatOpen(dialogId))
		{
			void Messenger.openChat();
		}

		EventEmitter.emit(EventType.recent.closeNestedList, { dialogId });

		CallManager.getInstance().deleteRecentCall(dialogId);
		const chatHasCall = CallManager.getInstance().getCurrentCallDialogId() === dialogId;
		if (chatHasCall)
		{
			CallManager.getInstance().leaveCurrentCall();
		}
	}

	// the server reports the chat alone, while the chats nested in it lose the access through it as well
	#stopPlayback(dialogId: string, chatId: number)
	{
		const playbackService = PlaybackService.getInstanceIfCreated();
		const playbackQueue = PlaybackQueue.getInstanceIfCreated();
		if (!playbackService && !playbackQueue)
		{
			return;
		}

		[dialogId, ...this.#getNestedDialogIdsLostWith(chatId)].forEach((lostDialogId) => {
			playbackService?.handleChatAccessLost(lostDialogId);
			playbackQueue?.handleChatAccessLost(lostDialogId);
		});
	}

	#getNestedDialogIdsLostWith(chatId: number): string[]
	{
		const lostDialogIds = [];
		const visitedChatIds = new Set([chatId]);
		const parentChatIds = [chatId];

		while (parentChatIds.length > 0)
		{
			const parentChatId = parentChatIds.pop();
			const children: ImModelChat[] = this.#store.getters['chats/getCollectionByParentChatId'](parentChatId);
			children.forEach((child) => {
				if (visitedChatIds.has(child.chatId) || CHAT_TYPES_WITH_OWN_ACCESS.has(child.type))
				{
					return;
				}

				visitedChatIds.add(child.chatId);
				lostDialogIds.push(child.dialogId);
				parentChatIds.push(child.chatId);
			});
		}

		return lostDialogIds;
	}

	// lastId is the border the server cleared up to: a message that arrived above it is still there,
	// so it keeps its place in the collection and stays the last message of the chat.
	#clearChat(params: ChatHistoryDeletedParams)
	{
		const { chatId, dialogId, lastId, counter } = params;
		const chat: ImModelChat = this.#store.getters['chats/get'](dialogId, true);
		const keptLastMessageId = chat.lastMessageId > lastId ? chat.lastMessageId : 0;
		const chatIsEmptyNow = keptLastMessageId === 0;

		void this.#store.dispatch('chats/update', { dialogId, fields: { lastMessageId: keptLastMessageId } });

		this.#updateCounterAfterClear(chatId, counter, chatIsEmptyNow);

		void this.#store.dispatch('messages/clearChatCollection', { chatId, lastId });
		void this.#store.dispatch('messages/pin/clear', { chatId, lastId });
		void this.#store.dispatch('messages/anchors/removeChatAnchorsUpToBorder', { chatId, lastId });

		EventEmitter.emit(EventType.dialog.onHistoryCleared, { chatId, lastId });
	}

	/**
	 * The cleanup deletes the unread rows up to the border, so the counter of the event is what the
	 * recipient has left unread above it. Without the field - a recipient who has no counter row of
	 * their own - only an emptied chat is known to have nothing unread left.
	 */
	#updateCounterAfterClear(chatId: number, counter: ?number, chatIsEmptyNow: boolean)
	{
		if (Type.isNumber(counter))
		{
			void this.#store.dispatch('counters/setCounter', { chatId, counter });
		}
		else if (chatIsEmptyNow)
		{
			void this.#store.dispatch('counters/setCounter', { chatId, counter: 0 });
		}

		// the mark is put on the chat by hand and outlives its messages, so only an emptied chat drops it
		if (chatIsEmptyNow)
		{
			void this.#store.dispatch('counters/setUnreadStatus', { chatId, status: false });
		}
	}

	#updateChatUsers(params: {
		users?: {[userId: string]: RawUser},
		dialogId: string,
		userCount: number,
		guestCount: number,
		chatExtranet: boolean,
		containsCollaber: boolean,
	})
	{
		if (params.users)
		{
			const userManager = new UserManager();
			void userManager.setUsersToModel(Object.values(params.users));
		}

		void this.#store.dispatch('chats/update', {
			dialogId: params.dialogId,
			fields: {
				userCounter: params.userCount,
				guestCount: params.guestCount,
				extranet: params.chatExtranet,
				containsCollaber: params.containsCollaber,
			},
		});
	}
}

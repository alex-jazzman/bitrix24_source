import { EventEmitter } from 'main.core.events';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { EventType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { InputActionListener } from 'im.v2.lib.input-action';
import { Notifier } from 'im.v2.lib.notifier';
import { PlaybackQueue, PlaybackService } from 'im.v2.lib.playback';

import {
	type MessageDeletePreparedParams,
	type MessageDeleteCompletePreparedParams,
	type DialogUpdateFieldsParams,
} from '../../../types/message';

export class MessageDeleteManager
{
	#store: Store;

	constructor()
	{
		this.#store = Core.getStore();
	}

	deleteMessage(params: MessageDeletePreparedParams)
	{
		this.#stopWriting(params.dialogId, params.senderId);

		void this.#store.dispatch('messages/update', {
			id: params.id,
			fields: {
				text: '',
				isDeleted: true,
				files: [],
				attach: [],
				replyId: 0,
			},
		});

		this.#stopPlayback(params.id);
	}

	deleteMessageComplete(params: MessageDeleteCompletePreparedParams)
	{
		this.#stopWriting(params.dialogId, params.senderId);

		const areCommentsOpenedForPost = this.#store.getters['messages/comments/areOpenedForChannelPost'](params.id);
		if (areCommentsOpenedForPost)
		{
			this.#closeOpenedComments(params);
		}

		void this.#store.dispatch('messages/delete', {
			id: params.id,
		});

		const dialogUpdateFields = this.#prepareDialogUpdateFields(params);

		void this.#store.dispatch('chats/update', {
			dialogId: params.dialogId,
			fields: dialogUpdateFields,
		});

		this.#stopPlayback(params.id);
	}

	#stopWriting(dialogId: number, userId: number)
	{
		InputActionListener.getInstance().stopAction({ dialogId, userId });
	}

	#stopPlayback(messageId: number)
	{
		PlaybackService.getInstanceIfCreated()?.handleMessageDeleted(messageId);
		PlaybackQueue.getInstanceIfCreated()?.handleMessageDeleted(messageId);
	}

	#closeOpenedComments(params: MessageDeleteCompletePreparedParams)
	{
		if (this.#store.getters['messages/comments/isThreadPanelOpened'])
		{
			void this.#store.dispatch('messages/comments/setThreadPanelClosed');
		}
		else
		{
			EventEmitter.emit(EventType.dialog.closeComments);
		}

		Analytics.getInstance().messageDelete.onDeletedPostNotification({
			dialogId: params.dialogId,
		});

		Notifier.message.onNotFoundError();
	}

	#prepareDialogUpdateFields(params: MessageDeleteCompletePreparedParams): DialogUpdateFieldsParams
	{
		const dialogUpdateFields = {};

		const lastMessageWasDeleted = Boolean(params.newLastMessage);
		if (lastMessageWasDeleted)
		{
			dialogUpdateFields.lastMessageId = params.newLastMessage.id;
			dialogUpdateFields.lastMessageViews = params.lastMessageViews;

			void this.#store.dispatch('messages/store', params.newLastMessage);
		}

		return dialogUpdateFields;
	}
}

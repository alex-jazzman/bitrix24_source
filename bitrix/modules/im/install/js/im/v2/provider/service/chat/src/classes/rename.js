import { Type } from 'main.core';
import { type Store } from 'ui.vue3.vuex';
import { type RestClient } from 'rest.client';

import { Core } from 'im.v2.application.core';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { ChatType, RestMethod } from 'im.v2.const';

export class RenameService
{
	#store: Store;
	#restClient: RestClient;

	constructor()
	{
		this.#store = Core.getStore();
		this.#restClient = Core.getRestClient();
	}

	renameChat(dialogId: string, newName: string): Promise
	{
		Logger.warn('ChatService: renameChat', dialogId, newName);
		if (newName === '')
		{
			return Promise.resolve();
		}
		const dialog = this.#store.getters['chats/get'](dialogId);
		const oldName = dialog.name;
		const isCopilot = dialog.type === ChatType.copilot;
		const previousCopilot = isCopilot ? this.#store.state.copilot?.chats.collection[dialogId] : null;
		const previousFlags = {
			titleIsCustom: previousCopilot?.titleIsCustom ?? false,
			titleIsDefault: previousCopilot?.titleIsDefault ?? false,
		};
		let confirmedTitle = null;
		let hasConfirmedManualTitle = previousFlags.titleIsCustom && !previousFlags.titleIsDefault;
		let unsubscribe = () => {};

		this.#updateChatTitleInModel(dialogId, newName);
		const optimisticName = this.#store.getters['chats/get'](dialogId).name;
		if (isCopilot)
		{
			this.#store.dispatch('copilot/chats/setTitleIsDefault', { dialogId, titleIsDefault: false });
			unsubscribe = this.#store.subscribe((mutation) => {
				const payload = mutation.payload;
				if (payload?.dialogId !== dialogId)
				{
					return;
				}

				if (['copilot/chats/update', 'copilot/chats/add'].includes(mutation.type)
					&& Type.isString(payload.confirmedTitle)
					&& (!payload.titleIsAutomatic || !hasConfirmedManualTitle))
				{
					confirmedTitle = payload.confirmedTitle;
					hasConfirmedManualTitle ||= !payload.titleIsAutomatic;
				}
			});
		}

		return this.#restClient.callMethod(RestMethod.imChatUpdateTitle, {
			dialog_id: dialogId,
			title: newName,
		}).then((result) => {
			unsubscribe();

			return result;
		}, (result: RestResult) => {
			try
			{
				if (!isCopilot)
				{
					this.#updateChatTitleInModel(dialogId, oldName);
				}
				else if (this.#store.getters['chats/get'](dialogId)?.name === optimisticName)
				{
					this.#updateChatTitleInModel(dialogId, confirmedTitle ?? oldName);
					if (confirmedTitle === null)
					{
						const current = this.#store.state.copilot.chats.collection[dialogId];
						this.#store.commit('copilot/chats/delete', dialogId);
						this.#store.commit('copilot/chats/add', { dialogId, fields: { ...current, ...previousFlags } });
					}
				}
				console.error('ChatService: renameChat error', result.error());
				Notifier.chat.onRenameError();
			}
			finally
			{
				unsubscribe();
			}

			return null;
		});
	}

	#updateChatTitleInModel(dialogId: string, title: string)
	{
		this.#store.dispatch('chats/update', {
			dialogId,
			fields: { name: title },
		});
	}
}

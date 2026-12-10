import { Messenger } from 'im.public';
import { Core } from 'im.v2.application.core';
import { Layout } from 'im.v2.const';
import { LayoutManager } from 'im.v2.lib.layout';
import { runAction } from 'im.v2.lib.rest';
import { Logger } from 'im.v2.lib.logger';

import { RestMethod } from 'imopenlines.v2.const';

export class SessionFinishService
{
	markSpamChat(dialogId: string): Promise
	{
		return this.#runFinishAction(RestMethod.linesV2SessionMarkSpam, 'MarkSpam', dialogId);
	}

	finishChat(dialogId: string): Promise
	{
		return this.#runFinishAction(RestMethod.linesV2SessionFinish, 'Finish', dialogId);
	}

	finishAnotherChat(dialogId: string): Promise
	{
		return this.#runFinishAction(RestMethod.linesV2SessionFinishAnother, 'FinishAnother', dialogId);
	}

	#runFinishAction(restMethod: string, logMarker: string, dialogId: string): Promise
	{
		this.#updateModel(dialogId);

		const queryParams = {
			data: {
				dialogId,
			},
		};

		return runAction(restMethod, queryParams)
			.catch((error) => {
				Logger.error(`Imol.${logMarker}: request error`, error);

				throw error;
			});
	}

	#updateModel(dialogId: string)
	{
		void Core.getStore().dispatch('openLines/currentSession/set', {
			dialogId,
			data: { silentMode: false },
		});

		const chatIsOpened = Core.getStore().getters['application/isLinesChatOpen'](dialogId);
		const chatId = Core.getStore().getters['chats/get'](dialogId).chatId;
		const session = Core.getStore().getters['openLines/sessions/getByChatId'](chatId);

		if (chatIsOpened)
		{
			void Messenger.openLines();
			this.#clearLastOpenedElement();
		}

		void Core.getStore().dispatch('openLines/sessions/set', {
			...session,
			isClosed: true,
		});

		void Core.getStore().dispatch('openLines/recent/delete', {
			id: dialogId,
		});

		void Core.getStore().dispatch('recent/delete', { dialogId });
	}

	#clearLastOpenedElement(): void
	{
		LayoutManager.getInstance().setLastOpenedElement(Layout.openlinesV2, '');
	}
}

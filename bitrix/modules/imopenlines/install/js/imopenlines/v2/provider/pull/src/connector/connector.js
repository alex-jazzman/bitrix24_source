import { Core } from 'im.v2.application.core';

import { QuickReplyManager } from 'imopenlines.v2.lib.quick-reply';

import { type ConnectorUpdateParams } from '../types/connector';

export class ConnectorPullHandler
{
	constructor()
	{
		this.store = Core.getStore();
	}

	getModuleId(): string
	{
		return 'imopenlines';
	}

	handleUpdateConnector(params: ConnectorUpdateParams): void
	{
		const { chatId, dialogId, connector, lineSettings } = params;

		void this.store.dispatch('openLines/connector/set', {
			dialogId,
			data: connector,
		});

		// the element is self-describing, an empty payload is ignored by the model
		void this.store.dispatch('openLines/lineSettings/set', lineSettings);

		this.#applyLineToSession(chatId, connector?.lineId ?? 0);

		QuickReplyManager.getInstance().resetCache(dialogId);
	}

	// the event carries no session fields, while queueId of the session is the same line
	#applyLineToSession(chatId: number, lineId: number): void
	{
		if (lineId <= 0)
		{
			return;
		}

		const session = this.store.getters['openLines/sessions/getByChatId'](chatId);

		if (!session)
		{
			return;
		}

		void this.store.dispatch('openLines/sessions/set', {
			id: session.id,
			queueId: lineId,
		});
	}
}

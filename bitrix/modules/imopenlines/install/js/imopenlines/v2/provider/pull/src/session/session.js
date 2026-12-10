import { Core } from 'im.v2.application.core';

import { StatusGroup } from 'imopenlines.v2.const';

import type { RawSession } from 'imopenlines.v2.provider.service';
import type { SessionUpdateParams } from '../types/session';

export class SessionPullHandler
{
	constructor()
	{
		this.store = Core.getStore();
	}

	getModuleId(): string
	{
		return 'imopenlines';
	}

	handleUpdateSessionStatus(params: SessionUpdateParams): void
	{
		const sessionItem = params.session;

		// Closing a dialog produces intermediate status events (marking a dialog as spam first moves
		// the session to the "in work" status), while the final closing event never reaches the
		// operator - the relation is already dropped. So a status of the operator side group can not
		// revive a dialog we know to be finished: only client activity can.
		const isClosed = sessionItem.isClosedForOperator
			|| (this.#isClosedLocally(sessionItem) && sessionItem.status === StatusGroup.answered);

		if (isClosed)
		{
			void this.store.dispatch('openLines/recent/delete', { id: params.chat.dialogId });
			void this.store.dispatch('recent/delete', { dialogId: params.chat.dialogId });
		}
		else
		{
			void this.store.dispatch('openLines/recent/set', {
				id: params.chat.dialogId,
				messageId: params.message.id,
				sessionId: sessionItem.id,
			});
		}

		void this.store.dispatch('openLines/sessions/set', { ...sessionItem, isClosed });
	}

	#isClosedLocally(sessionItem: RawSession): boolean
	{
		const localSession = this.store.getters['openLines/sessions/getByChatId'](sessionItem.chatId);

		return Boolean(localSession?.id === sessionItem.id && localSession.isClosed);
	}

	handleUpdateSilentMode(params: { dialogId: string, silentMode: boolean }): void
	{
		void this.store.dispatch('openLines/currentSession/set', {
			dialogId: params.dialogId,
			data: { silentMode: params.silentMode },
		});
	}
}

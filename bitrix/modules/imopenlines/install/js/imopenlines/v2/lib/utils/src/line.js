import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';

/**
 * Resolves the line the dialog currently belongs to: the queue of its session wins,
 * the connector line is the fallback. Reads the store on every call and keeps no state:
 * callers need the line as it is at the moment of the call.
 *
 * @param {string} dialogId
 * @param {Store} [store] store to read, the application one by default
 * @returns {number} line id, 0 when the dialog has neither session nor connector
 */
export function resolveLineId(dialogId: string, store: Store = Core.getStore()): number
{
	const { chatId } = store.getters['chats/get'](dialogId, true);
	const session = store.getters['openLines/sessions/getByChatId'](chatId);
	const connector = store.getters['openLines/connector/getByDialogId'](dialogId);

	return session?.queueId ?? connector?.lineId ?? 0;
}

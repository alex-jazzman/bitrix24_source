import { Core } from 'im.v2.application.core';
import { type ImModelChat } from 'im.v2.model';

import { type CustomQuickAction } from '../types/quick-action';

// The key of the registry: whoever owns a kind of chat answers for it by a function of its own.
type ChatCheckFunction = (chat: ImModelChat) => boolean;

/**
 * Which actions the owner of a kind of chat adds to the bar of quick actions.
 *
 * The bar names no owner and no kind of chat: it hands over the chat it stands in and takes back
 * whatever answered for it. With nothing registered the row is the records of the messenger alone.
 *
 * The bar does not watch the registry and reads it while it builds its composition, so an owner
 * registers before the bar is drawn. A registration lives as long as the page, past the screen of
 * its owner.
 */
export class QuickActionsManager
{
	static #instance = null;

	#actionsByCallback: Map<ChatCheckFunction, CustomQuickAction[]> = new Map();

	static getInstance(): QuickActionsManager
	{
		if (!this.#instance)
		{
			this.#instance = new QuickActionsManager();
		}

		return this.#instance;
	}

	// The same owner registering anew replaces what it registered before and does not pile up next to it
	registerActions(callback: ChatCheckFunction, actions: CustomQuickAction[]): void
	{
		this.#actionsByCallback.set(callback, actions);
	}

	unregisterActions(callback: ChatCheckFunction): void
	{
		this.#actionsByCallback.delete(callback);
	}

	getActions(dialogId: string): CustomQuickAction[]
	{
		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);
		const preparedActions = [];

		// every owner that answers for this chat adds its own, in the order the owners registered
		for (const [callback, actions] of this.#actionsByCallback.entries())
		{
			if (callback(chat))
			{
				preparedActions.push(
					...actions.map((action: CustomQuickAction) => this.#prepareAction(action, dialogId)),
				);
			}
		}

		return preparedActions;
	}

	// A record is registered once and knows no chat of its own, while the bar presses it with the
	// control alone. So the chat the bar stands in reaches the handler here, as it is read.
	#prepareAction(action: CustomQuickAction, dialogId: string): CustomQuickAction
	{
		return {
			...action,
			clickHandler: (bindElement: HTMLElement) => action.clickHandler(bindElement, dialogId),
		};
	}
}

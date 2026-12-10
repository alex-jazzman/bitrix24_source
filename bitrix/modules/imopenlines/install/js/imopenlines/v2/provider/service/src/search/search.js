import { Core } from 'im.v2.application.core';
import { SearchService as SearchServiceIm } from 'im.v2.provider.service.search';
import { RecentType } from 'im.v2.const';

import { StoreUpdater } from 'imopenlines.v2.lib.search';

import type { ImRecentProviderItem, SearchResultItem } from 'im.v2.lib.search';
import type { ImModelChat } from 'im.v2.model';
import type { ImolModelSession } from 'imopenlines.v2.model';

const SEARCH_CONFIG = {
	entityId: 'imol-chat',
	contextId: 'IM_OPENLINES_SEARCH',
	searchDialogId: 'im-openlines-search',
	searchRecentSection: RecentType.openlines,
};

export class SearchService extends SearchServiceIm
{
	#storeUpdater: StoreUpdater;

	constructor()
	{
		super(SEARCH_CONFIG);
		this.#storeUpdater = new StoreUpdater();
	}

	updateCustomStore(items: ImRecentProviderItem[]): Promise
	{
		return this.#storeUpdater.update(items);
	}

	async loadLatestResults(): Promise<SearchResultItem[]>
	{
		const items = await super.loadLatestResults();

		return this.#withoutClosedDialogs(items);
	}

	searchLocal(query: string): SearchResultItem[]
	{
		return this.#withoutClosedDialogs(super.searchLocal(query));
	}

	#withoutClosedDialogs(items: SearchResultItem[]): SearchResultItem[]
	{
		return items.filter((item: SearchResultItem) => !this.#isClosedDialog(item.dialogId));
	}

	#isClosedDialog(dialogId: string): boolean
	{
		const store = Core.getStore();
		const chat: ?ImModelChat = store.getters['chats/get'](dialogId);
		if (!chat?.chatId)
		{
			return false;
		}

		const session: ?ImolModelSession = store.getters['openLines/sessions/getByChatId'](chat.chatId);

		return Boolean(session?.isClosed);
	}
}

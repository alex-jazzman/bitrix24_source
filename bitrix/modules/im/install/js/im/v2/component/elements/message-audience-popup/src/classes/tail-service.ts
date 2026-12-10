import { type JsonObject } from 'main.core';

import { RestMethod } from 'im.v2.const';
import { runAction } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';
import { Utils } from 'im.v2.lib.utils';

export type AudienceRow = {
	id: number,
	userId: number,
	date: Date,
	reaction: string | null,
};

type RawViewItem = {
	id: number,
	userId: number,
	messageId: number,
	dateView: string,
};

type RawReactionItem = {
	id: number,
	userId: number,
	messageId: number,
	reaction: string,
	dateCreate: string,
};

type RawTailItem = RawViewItem | RawReactionItem;

type TailFilter = JsonObject;

type TailResult = {
	hasNextPage: boolean,
	users: JsonObject[],
	views?: RawViewItem[],
	reactions?: RawReactionItem[],
};

// Describes how one audience source talks to REST and shapes its rows.
export type TailSourceDescriptor<Raw extends RawTailItem = RawTailItem> = {
	restMethod: string,
	messageIdParam: 'id' | 'messageId',
	extractItems: (result: TailResult) => Raw[],
	mapItem: (item: Raw) => AudienceRow,
};

const ITEMS_PER_PAGE = 20;

export const VIEWERS_DESCRIPTOR: TailSourceDescriptor<RawViewItem> = {
	restMethod: RestMethod.imV2ChatMessageTailViewers,
	messageIdParam: 'id',
	extractItems: (result: TailResult): RawViewItem[] => result.views ?? [],
	mapItem: (item: RawViewItem): AudienceRow => ({
		id: item.id,
		userId: item.userId,
		date: Utils.date.cast(item.dateView),
		reaction: null,
	}),
};

export const REACTIONS_DESCRIPTOR: TailSourceDescriptor<RawReactionItem> = {
	restMethod: RestMethod.imV2ChatMessageReactionTail,
	messageIdParam: 'messageId',
	extractItems: (result: TailResult): RawReactionItem[] => result.reactions ?? [],
	mapItem: (item: RawReactionItem): AudienceRow => ({
		id: item.id,
		userId: item.userId,
		date: Utils.date.cast(item.dateCreate),
		reaction: item.reaction,
	}),
};

// Paginates one audience source; the descriptor supplies its REST and mapping details.
export class TailService<Raw extends RawTailItem = RawTailItem>
{
	#descriptor: TailSourceDescriptor<Raw>;
	#isLoading: boolean = false;
	#hasMoreItemsToLoad: boolean = true;
	#lastId: number | null = null;

	constructor(descriptor: TailSourceDescriptor<Raw>)
	{
		this.#descriptor = descriptor;
	}

	getItemsPerPage(): number
	{
		return ITEMS_PER_PAGE;
	}

	hasMoreItemsToLoad(): boolean
	{
		return this.#hasMoreItemsToLoad;
	}

	getRequestFilter(firstPage: boolean): TailFilter
	{
		const filter: TailFilter = {};
		if (!firstPage && this.#lastId !== null)
		{
			filter.lastId = this.#lastId;
		}

		return filter;
	}

	loadFirstPage(messageId: number): Promise<AudienceRow[]>
	{
		this.#hasMoreItemsToLoad = true;
		this.#lastId = null;

		return this.#requestItems(messageId, true);
	}

	loadNextPage(messageId: number): Promise<AudienceRow[]>
	{
		if (this.#isLoading || !this.#hasMoreItemsToLoad)
		{
			return Promise.resolve([]);
		}

		return this.#requestItems(messageId, false);
	}

	async #requestItems(messageId: number, firstPage: boolean): Promise<AudienceRow[]>
	{
		this.#isLoading = true;

		try
		{
			const result: TailResult = await runAction(this.#descriptor.restMethod, {
				data: {
					[this.#descriptor.messageIdParam]: messageId,
					limit: this.getItemsPerPage(),
					filter: this.getRequestFilter(firstPage),
					includeViewedCount: 'N',
				},
			});

			const userManager = new UserManager();
			await userManager.setUsersToModel(Object.values(result.users ?? {}));

			const rows = this.#descriptor.extractItems(result).map((item) => this.#descriptor.mapItem(item));
			this.#hasMoreItemsToLoad = Boolean(result.hasNextPage);
			if (rows.length > 0)
			{
				this.#lastId = Math.min(...rows.map((row) => row.id));
			}

			return rows;
		}
		finally
		{
			this.#isLoading = false;
		}
	}
}

export type TailSource = {
	hasMoreItemsToLoad(): boolean,
	getItemsPerPage(): number,
	loadFirstPage(messageId: number): Promise<AudienceRow[]>,
	loadNextPage(messageId: number): Promise<AudienceRow[]>,
};

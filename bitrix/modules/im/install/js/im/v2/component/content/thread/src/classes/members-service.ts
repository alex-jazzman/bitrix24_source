import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { UserManager } from 'im.v2.lib.user';

const MEMBERS_PER_PAGE = 50;

type MembersCursor = Record<string, string | number>;

type RawMember = { id: number };

type MembersRestResult = {
	relations: { userId: number }[],
	users: RawMember[],
	nextCursor: MembersCursor | null,
	subscribersCount?: number,
};

type MembersPage = {
	ids: number[],
	subscribersCount: number | null,
};

// Keep pagination independent of the sidebar's member list.
export class ThreadMembersService
{
	#dialogId: string;
	#cursor: MembersCursor | null = null;
	#hasNextPage: boolean = true;
	#isLoading: boolean = false;
	#requestId: number = 0;
	#subscribersCount: number | null = null;

	constructor(dialogId: string)
	{
		this.#dialogId = dialogId;
	}

	loadFirstPage(): Promise<MembersPage | null>
	{
		return this.#requestPage(null);
	}

	loadNextPage(): Promise<MembersPage | null>
	{
		if (this.#isLoading || !this.#hasNextPage)
		{
			return Promise.resolve(null);
		}

		return this.#requestPage(this.#cursor);
	}

	hasMoreItemsToLoad(): boolean
	{
		return this.#hasNextPage;
	}

	async #requestPage(cursor: MembersCursor | null): Promise<MembersPage | null>
	{
		const requestId = ++this.#requestId;
		this.#isLoading = true;

		try
		{
			const response = await Core.getRestClient().callMethod(
				RestMethod.imV2ChatMemberTail,
				this.#getQueryParams(cursor),
			);
			if (requestId !== this.#requestId)
			{
				return null;
			}

			const { relations, users, nextCursor, subscribersCount }: MembersRestResult = response.data();

			await (new UserManager()).setUsersToModel(users);
			if (requestId !== this.#requestId)
			{
				return null;
			}

			this.#cursor = nextCursor ?? null;
			this.#hasNextPage = this.#cursor !== null;
			if (cursor === null)
			{
				this.#subscribersCount = subscribersCount ?? null;
			}

			return {
				ids: relations.map((relation) => relation.userId),
				subscribersCount: this.#subscribersCount,
			};
		}
		catch (error)
		{
			Logger.error('ThreadMembersService: member page request failed', this.#dialogId, error);

			return null;
		}
		finally
		{
			if (requestId === this.#requestId)
			{
				this.#isLoading = false;
			}
		}
	}

	#getQueryParams(cursor: MembersCursor | null): { dialogId: string, limit: number, cursor?: MembersCursor }
	{
		return {
			dialogId: this.#dialogId,
			limit: MEMBERS_PER_PAGE,
			...(cursor ? { cursor } : {}),
		};
	}
}

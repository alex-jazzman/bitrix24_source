import { RestMethod } from 'im.v2.const';
import { runAction } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';

type SendRequest = (action: string, config: { data: Object }) => Promise<Object>;

type MessageAudienceServiceOptions = {
	sendRequest?: SendRequest,
};

export type MessageAudienceTailResult = {
	userIds: number[],
	viewedCount: ?number,
};

export class MessageAudienceService
{
	#sendRequest: SendRequest;

	constructor(options: MessageAudienceServiceOptions = {})
	{
		this.#sendRequest = options.sendRequest ?? runAction;
	}

	async getMessageReadDate(messageId: number): Promise<?string>
	{
		const { views } = await this.#sendRequest(RestMethod.imV2ChatMessageTailViewers, {
			data: { id: messageId, limit: 1 },
		}).catch(([error]) => {
			console.error('MessageAudienceService: error loading message read date', error);

			return { views: [] };
		});

		return views?.[0]?.dateView ?? null;
	}

	getReactorUserIds(messageId: number, limit: number): Promise<MessageAudienceTailResult>
	{
		return this.#getTailUserIds(
			RestMethod.imV2ChatMessageReactionTail,
			'reactions',
			'messageId',
			messageId,
			limit,
		);
	}

	getViewerUserIds(messageId: number, limit: number): Promise<MessageAudienceTailResult>
	{
		return this.#getTailUserIds(RestMethod.imV2ChatMessageTailViewers, 'views', 'id', messageId, limit);
	}

	async #getTailUserIds(
		restMethod: string,
		itemsKey: string,
		messageIdParam: 'id' | 'messageId',
		messageId: number,
		limit: number,
	): Promise<MessageAudienceTailResult>
	{
		const result = await this.#sendRequest(restMethod, {
			data: {
				[messageIdParam]: messageId,
				limit,
				includeViewedCount: 'Y',
			},
		}).catch(([error]) => {
			console.error('MessageAudienceService: error loading message audience users', error);

			return null;
		});

		if (!result)
		{
			return { userIds: [], viewedCount: null };
		}

		const users = Object.values(result.users ?? {});
		if (users.length > 0)
		{
			await (new UserManager()).setUsersToModel(users);
		}

		const items = result[itemsKey] ?? [];
		const viewedCount = Number.isInteger(result.viewedCount) && result.viewedCount > 0
			? result.viewedCount
			: null;

		return {
			userIds: [...new Set(items.map((item) => item.userId))],
			viewedCount,
		};
	}
}

import { BackendVotedUser } from '../types';

export type OwnAnswerItem = {
	id: number,
	text: string,
	user: BackendVotedUser | null,
};

export type OwnAnswersPage = {
	items: OwnAnswerItem[],
	hasMore: boolean,
	nextAfterId: number | null,
};

export class VoteResultService
{
	#signedAttachId: number;
	#limit: number;

	constructor(signedAttachId: string, limit: number = 10)
	{
		this.#signedAttachId = signedAttachId;
		this.#limit = limit;
	}

	async loadAnswer(answerId: number, page: number = 1): Promise<BackendVotedUser[]>
	{
		const data = {
			signedAttachId: this.#signedAttachId,
			answerId,
		};

		const navigation = {
			size: this.#limit,
			page,
		};

		const response = await BX.ajax.runAction('vote.AttachedVote.getAnswerVoted', { data, navigation });

		return response?.data?.items ?? [];
	}

	async loadOwnAnswers(afterId: number = 0): Promise<OwnAnswersPage>
	{
		const data = {
			signedAttachId: this.#signedAttachId,
			afterId,
		};

		const response = await BX.ajax.runAction('vote.AttachedVote.getOwnAnswers', { data });

		return {
			items: response?.data?.items ?? [],
			hasMore: response?.data?.hasMore === true,
			nextAfterId: response?.data?.nextAfterId ?? null,
		};
	}
}

import { Notifier } from 'im.v2.lib.notifier';
import { runAction } from 'im.v2.lib.rest';
import { Logger } from 'im.v2.lib.logger';

import { RestMethod } from 'imopenlines.v2.const';

export type VoteHeadSaveParams = {
	sessionId: number,
	rating: number,
	comment: string,
	previousRating: number,
	previousComment: string,
};

export type VoteHeadSaveResult = {
	rating: boolean,
	comment: boolean,
};

export class VoteHeadService
{
	async save(params: VoteHeadSaveParams): Promise<VoteHeadSaveResult>
	{
		const outcomes = await Promise.allSettled([
			this.#saveRating(params),
			this.#saveComment(params),
		]);

		const failures = outcomes.filter((outcome) => outcome.status === 'rejected');
		failures.forEach((failure) => {
			Logger.error('Imol.VoteHead.save: request error', failure.reason);
		});
		if (failures.length > 0)
		{
			Notifier.onDefaultError();
		}

		const [rating, comment] = outcomes;

		return {
			rating: rating.status === 'fulfilled',
			comment: comment.status === 'fulfilled',
		};
	}

	#saveRating(params: VoteHeadSaveParams): Promise
	{
		if (params.rating === params.previousRating || params.rating <= 0)
		{
			return Promise.resolve();
		}

		return runAction(RestMethod.linesV2VoteHeadVote, {
			data: { sessionId: params.sessionId, rating: params.rating },
		});
	}

	#saveComment(params: VoteHeadSaveParams): Promise
	{
		if (params.comment === params.previousComment)
		{
			return Promise.resolve();
		}

		return runAction(RestMethod.linesV2VoteHeadComment, {
			data: { sessionId: params.sessionId, comment: params.comment },
		});
	}
}

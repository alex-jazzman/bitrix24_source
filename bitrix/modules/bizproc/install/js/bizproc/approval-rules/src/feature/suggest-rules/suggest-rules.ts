import { SUGGESTION_ANSWER_TIMEOUT } from '../../const/approval';
import { type RuleSuggestion, type SuggestionBatch, type SuggestionStatus } from '../../const/types';
import { Backend, BackendError } from '../../infrastructure/service/backend/backend';
import { type QueueWaiting, waitForQueueAnswer } from '../../infrastructure/service/queue-answer/queue-answer';

/**
 * Rules suggested by the decisions the employee already made on the opened type. The server answers
 * with the rules of its statistics at once and, when it asked the model too, with the hash of the queue
 * job the answer of the model arrives by on the pull channel. That answer is read by the server against
 * the signed candidates and, when it reduces to something, replaces the rules of the statistics.
 *
 * The model is a refinement, never a condition: a refused job, a silent model, a failed or empty
 * reading leave the rules of the statistics as they are, and nothing is asked a second time. The channel
 * is listened to before the request is sent, so an answer that outruns the http response is not lost.
 *
 * Nothing is written: the suggestions go into the form, and only the usual save stores them.
 */

export type SuggestOutcome = {
	/** what the server said of the history; null when there is no answer to tell */
	status: SuggestionStatus | null,
	suggestions: RuleSuggestion[],
	/** the employee stopped the request: the form stays as it was and nothing is said */
	cancelled: boolean,
	error: string,
};

export type SuggestRequest = {
	outcome: Promise<SuggestOutcome>,
	/** stops the request; any answer that comes later is ignored */
	cancel: () => void,
};

const CANCELLED: SuggestOutcome = { status: null, suggestions: [], cancelled: true, error: '' };

/** Only what the server said is worth repeating; a broken connection is named by the editor itself. */
function describeError(error: unknown): string
{
	return error instanceof BackendError ? (error.errors[0]?.message ?? '') : '';
}

/**
 * The answer of the model read into rules, or the rules of the statistics when the model gave nothing
 * usable. Any failure here is swallowed on purpose: the statistics are a complete answer on their own.
 */
async function refine(
	batch: SuggestionBatch,
	waiting: QueueWaiting,
	documentType: string,
	isCancelled: () => boolean,
): Promise<RuleSuggestion[] | null>
{
	try
	{
		const answer = await waiting.answerOf(batch.hash as string);
		if (isCancelled())
		{
			return null;
		}

		const reconciled = await Backend.reconcileSuggestions(answer, documentType, batch.package as string);

		return reconciled.length > 0 ? reconciled : batch.suggestions;
	}
	catch
	{
		return batch.suggestions;
	}
}

export function suggestRules(documentType: string): SuggestRequest
{
	const waiting: QueueWaiting = waitForQueueAnswer(SUGGESTION_ANSWER_TIMEOUT);
	let cancelled = false;
	const isCancelled = (): boolean => cancelled;

	const outcome = (async (): Promise<SuggestOutcome> => {
		try
		{
			const batch = await Backend.suggest(documentType);
			if (cancelled)
			{
				return CANCELLED;
			}

			if (batch.hash === null || batch.package === null)
			{
				return { status: batch.status, suggestions: batch.suggestions, cancelled: false, error: '' };
			}

			const suggestions = await refine(batch, waiting, documentType, isCancelled);

			return (cancelled || suggestions === null)
				? CANCELLED
				: { status: batch.status, suggestions, cancelled: false, error: '' }
			;
		}
		catch (error)
		{
			return cancelled ? CANCELLED : { status: null, suggestions: [], cancelled: false, error: describeError(error) };
		}
		finally
		{
			waiting.cancel();
		}
	})();

	return {
		outcome,
		cancel: (): void => {
			cancelled = true;
			waiting.cancel();
		},
	};
}

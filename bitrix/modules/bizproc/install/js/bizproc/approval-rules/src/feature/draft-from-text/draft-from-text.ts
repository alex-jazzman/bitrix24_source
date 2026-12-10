import { type RuleSet } from '../../const/types';
import { Backend, BackendError } from '../../infrastructure/service/backend/backend';
import {
	QueueCancelledError,
	type QueueWaiting,
	waitForQueueAnswer,
} from '../../infrastructure/service/queue-answer/queue-answer';

/**
 * A set of rules drafted from a description the employee wrote in their own words. The drafting takes
 * three steps, and the employee is shown the result of the third: the question goes into the queue of
 * the `ai` module, the answer of the model arrives on the pull channel, and the server reads it into
 * a set by the very checks a save goes through. The channel is listened to before the question is sent,
 * and an answer that does not come in time is a failed drafting.
 *
 * What comes back is a draft and nothing more: it is shown in the editor, changed there like any other
 * set and stored only by the usual save. A drafting that brought nothing - a refused question, a
 * silent model, a lost connection - leaves the employee the text they wrote.
 */

export type DraftOutcome = {
	/** the draft as the server read it; null when nothing came back */
	set: RuleSet | null,
	/** the employee stopped the waiting: there is nothing to say and nothing to show */
	cancelled: boolean,
	error: string,
};

export type DraftRequest = {
	outcome: Promise<DraftOutcome>,
	/** stops the waiting; the description of the employee is left untouched */
	cancel: () => void,
};

const CANCELLED: DraftOutcome = { set: null, cancelled: true, error: '' };

/**
 * What the employee is told. Only what the server said is worth repeating to them; anything else - a
 * broken connection, a page without a pull client - is failure the mode names in its own words.
 */
function describeError(error: unknown): string
{
	return error instanceof BackendError ? (error.errors[0]?.message ?? '') : '';
}

export function draftFromText(text: string, documentType: string): DraftRequest
{
	const waiting: QueueWaiting = waitForQueueAnswer();
	let cancelled = false;

	const outcome = (async (): Promise<DraftOutcome> => {
		try
		{
			const hash = await Backend.draftFromText(text, documentType);
			const answer = await waiting.answerOf(hash);
			const set = await Backend.normalizeDraft(answer, documentType);

			return cancelled ? CANCELLED : { set, cancelled: false, error: '' };
		}
		catch (error)
		{
			if (cancelled || error instanceof QueueCancelledError)
			{
				return CANCELLED;
			}

			return { set: null, cancelled: false, error: describeError(error) };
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

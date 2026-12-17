// Pure "last-pass errorCode -> loc key" table — companion to `lib/run-state-view`, but a separate
// file: `error-view.ts` already owns the *request*-error vocabulary (`const/error.ts`), and
// this is a different, server-fed vocabulary the run itself writes mid-poll (`SearchRunner.php`:
// `PASS_FAILED`, `ACCESS_DENIED`, `STALLED`) — mixing the two tables under one name would suggest
// they share a dictionary when they do not.
//
// `errorCode` in the response is the error of the run's *last pass*: it belongs in the progress
// panel and never interrupts polling. It was decoded into wire->model (model/run/run.ts) but never
// read again on the way to the screen.
const RUN_ERROR_MESSAGE_KEYS: Readonly<Record<string, string>> = Object.freeze({
	PASS_FAILED: 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_PASS_FAILED',
	ACCESS_DENIED: 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_ACCESS_DENIED',
	STALLED: 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_STALLED',
});

const FALLBACK_MESSAGE_KEY = 'CRM_DUPLICATE_SEARCH_PROGRESS_ERROR_GENERIC';

/** `null` means "nothing to show" (no error, or the run has already reached a final state, where
 * the state's own title already explains the outcome). An unrecognized non-null code still gets
 * the generic fallback rather than being swallowed silently — the dictionary is server-fed and may
 * grow before this file does. */
export function getRunErrorMessageKey(errorCode: string | null): string | null
{
	if (errorCode === null)
	{
		return null;
	}

	return RUN_ERROR_MESSAGE_KEYS[errorCode] ?? FALLBACK_MESSAGE_KEY;
}

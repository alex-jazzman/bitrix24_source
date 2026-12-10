import { Type } from 'main.core';
import { type NoteRequestError } from './request-error';

/**
 * The refusal surface of note.client, added for the public circuit and additive by design:
 * with no handler set the client behaves exactly as it did before, so the main interface is not
 * touched at all.
 *
 * The split of duties: the client publishes the refusal outwards in the form of `NoteRequestError`
 * and owns the repetition of the interrupted request; the decision of what the refusal means - and
 * which window to raise - belongs to the caller. The client knows nothing about windows.
 *
 * The handler is module-level and not per-instance on purpose: the panel builds a client of its own
 * (`createSidebarFeature`), the editor takes the module one, and small consumers call
 * `getNoteClient()`. A per-instance hook would leave the panel uncovered and would turn "one place
 * of interception" into "one place per client".
 */
export const REFUSAL_RETRY = 'retry';
export const REFUSAL_REJECT = 'reject';

export type RefusalVerdict = 'retry' | 'reject';

/**
 * The action name comes along with the error: a handler that raises a window over a refusal has to
 * be able to leave its own confirming request out, otherwise the window re-opens itself over its own
 * answer.
 */
export type RefusalHandler = (
	error: NoteRequestError,
	action: string,
) => Promise<RefusalVerdict> | RefusalVerdict;

let currentHandler: RefusalHandler | null = null;

export function setRefusalHandler(handler: RefusalHandler | null): void
{
	currentHandler = Type.isFunction(handler) ? handler : null;
}

export function getRefusalHandler(): RefusalHandler | null
{
	return currentHandler;
}

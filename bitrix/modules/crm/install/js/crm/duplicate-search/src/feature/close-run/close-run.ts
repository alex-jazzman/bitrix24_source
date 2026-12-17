// Use-case: remember that the user dismissed a *finished* run's progress panel. Once restore()
// starts asking for run state on every list load, a finished run's panel would otherwise reappear
// on every visit forever — the task brief calls this out as a required companion to that fix,
// with a `data-testid` and a dismissal that survives a page reload.
//
// Purely a client-side UI preference, not run state: nothing on the wire carries it, and
// no endpoint is warranted for it. Persisted with `main.core`'s `localStorage` — already scoped
// per user by its own key prefix — the same mechanism `crm/activity/todo-notification-skip`
// already uses for the same kind of "remember I dismissed this" need. Keyed by `runId`, not a
// single flag: a new run must always show again.
import { localStorage } from 'main.core';

const STORAGE_KEY_PREFIX = 'crm.duplicate-search.closedRun.';

// Matches the server's run retention window (a run is kept 30 days) — remembering a dismissal
// past the point the run itself stops being returned at all would be pointless.
const TTL_SECONDS = 30 * 24 * 60 * 60;

export function isRunClosed(runId: number): boolean
{
	return localStorage.get(STORAGE_KEY_PREFIX + runId) === true;
}

export function markRunClosed(runId: number): void
{
	localStorage.set(STORAGE_KEY_PREFIX + runId, true, TTL_SECONDS);
}

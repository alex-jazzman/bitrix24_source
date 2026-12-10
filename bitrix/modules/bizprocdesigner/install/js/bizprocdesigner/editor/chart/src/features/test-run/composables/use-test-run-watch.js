import { FeatureCode } from 'bizprocdesigner.feature';

import { diagramStore } from '../../../entities/blocks/stores';
import { debugBarApi, isNetworkFailure, isProtectedTestRunSession } from '../../../entities/debug-bar/api';
import { DEBUG_BAR_CONFIG } from '../../../entities/debug-bar/constants';
import { useTestRunStore } from '../../../entities/test-run';
import { useFeature } from '../../../shared/composables';
import { handleResponseError } from '../../../shared/utils';

type TestRunWatch = {
	startWatch: () => void;
	stopWatch: () => void;
	recheckRunVersion: () => Promise<void>;
};

// One watch per editor: every caller of the composable shares it.
let watchIntervalId = null;
let isRefreshing = false;
let isRecheckingRunVersion = false;
let watchGeneration = 0;

// A long journal is read over several ticks, so a tick never holds the status back for long
// and never chains requests without an end.
const MAX_TRACE_PAGES_PER_TICK = 4;
const TRACE_BATCH_BUDGET_MS = 1000;

// A link the server could not answer is asked for again on the next ticks, though not without an end: a finished
// session would be polled for good. After the last attempt the link is left the way a refusal leaves it. The list of
// the sessions and the snapshot are counted apart, by their failures in a row: the failures of one never use up the
// attempts of the other.
const MAX_LINK_ATTEMPTS = 5;

type LinkRequest = 'sessions' | 'snapshot';

const noFailedLinkAttempts = (): Object => ({
	sessions: { sessionId: null, count: 0 },
	snapshot: { sessionId: null, count: 0 },
});
let failedLinkAttempts = noFailedLinkAttempts();

export function canRestoreTestRun(): boolean
{
	return useFeature().isFeatureAvailable(FeatureCode.testRun) && diagramStore().canPublish;
}

function stopWatch(): void
{
	watchGeneration += 1;
	forgetFailedLinkAttempts();

	if (watchIntervalId === null)
	{
		return;
	}

	clearInterval(watchIntervalId);
	watchIntervalId = null;
}

function isWatchAlive(generation: number): boolean
{
	return generation === watchGeneration && !document.hidden;
}

/** @return whether the request of the link of the session may be sent once more after this failure */
function isLinkAttemptLeft(request: LinkRequest, sessionId: number): boolean
{
	if (failedLinkAttempts[request].sessionId !== sessionId)
	{
		failedLinkAttempts[request] = { sessionId, count: 0 };
	}

	failedLinkAttempts[request].count += 1;

	return failedLinkAttempts[request].count < MAX_LINK_ATTEMPTS;
}

function forgetFailedLinkAttempts(request: LinkRequest | null = null): void
{
	if (request === null)
	{
		failedLinkAttempts = noFailedLinkAttempts();

		return;
	}

	failedLinkAttempts[request] = { sessionId: null, count: 0 };
}

type LinkAnswer = {
	isPending: boolean;
	isProtected?: boolean | null;
	snapshot?: Object | null;
};

/** Whether the session is a protected run, by its metadata; null when the list told nothing about it. */
async function readSessionProtection(sessionId: number, isCurrent: () => boolean): Promise<LinkAnswer>
{
	let sessions = null;
	try
	{
		sessions = await debugBarApi.loadSessions({ templateId: diagramStore().templateId });
	}
	catch (error)
	{
		return { isPending: isNetworkFailure(error) && isLinkAttemptLeft('sessions', sessionId), isProtected: null };
	}

	forgetFailedLinkAttempts('sessions');
	if (sessions === null || !isCurrent())
	{
		return { isPending: false, isProtected: null };
	}

	const session = sessions.find((item) => Number(item.id) === sessionId);

	return { isPending: false, isProtected: isProtectedTestRunSession(session) };
}

/** Out of attempts, a snapshot the server could not give is taken for missing: no alias is linked to a block. */
async function readSnapshot(sessionId: number): Promise<LinkAnswer>
{
	try
	{
		return { isPending: false, snapshot: await debugBarApi.getNodeSnapshot(sessionId) };
	}
	catch
	{
		return { isPending: isLinkAttemptLeft('snapshot', sessionId), snapshot: null };
	}
}

/**
 * The metadata of the session tells a protected run, and only its snapshot links the aliases to the blocks.
 * The link is resolved once per session. The version of the run is confirmed anew for every load or save of the
 * canvas: a draft saved in place keeps its revision. A list or a snapshot the server could not give this time is
 * left to the next tick, a limited number of times; a refusal and a missing snapshot are final.
 *
 * @return whether a request got no answer, so the link waits for the next tick.
 */
async function ensureNodeLink(testRunStore: Object, sessionId: number, isAlive: () => boolean): Promise<boolean>
{
	const link = testRunStore.nodeLink?.sessionId === sessionId ? testRunStore.nodeLink : null;
	if (link !== null && !testRunStore.needsRunVersionCheck)
	{
		return false;
	}

	const isCurrent = (): boolean => isAlive() && testRunStore.tracedSessionId === sessionId;
	if (link === null)
	{
		const protection = await readSessionProtection(sessionId, isCurrent);
		if (protection.isProtected === false)
		{
			testRunStore.setNodeLink(sessionId, false);
		}

		if (protection.isProtected !== true)
		{
			return protection.isPending;
		}
	}

	// the answer tells about the draft as it is now, so it belongs to the canvas of the moment of the request
	const canvasGeneration = diagramStore().testRunCanvasGeneration;
	const { isPending, snapshot } = await readSnapshot(sessionId);
	if (isPending || !isCurrent())
	{
		return isPending;
	}

	forgetFailedLinkAttempts();
	if (link === null)
	{
		testRunStore.setNodeLink(sessionId, true, snapshot, canvasGeneration);
	}
	else
	{
		testRunStore.confirmRunVersion(sessionId, snapshot, canvasGeneration);
	}

	return false;
}

function isRunVersionRecheckDue(testRunStore: Object, checkedCanvasGeneration: number | null): boolean
{
	return watchIntervalId === null
		&& testRunStore.tracedSessionId !== null
		&& testRunStore.nodeLink?.sessionId === testRunStore.tracedSessionId
		&& testRunStore.needsRunVersionCheck
		&& diagramStore().testRunCanvasGeneration !== checkedCanvasGeneration
	;
}

/**
 * A load or a save of the canvas once the watch is over - the run finished, its journal read - has the version of
 * the run confirmed by a request of its own; a living watch confirms it on its next tick. The canvas loaded again
 * while the server answers is confirmed as well. A request that got no answer is left to the watch.
 */
async function recheckRunVersion(testRunStore: Object, startWatch: () => void): Promise<void>
{
	if (watchIntervalId !== null || isRecheckingRunVersion)
	{
		return;
	}

	const generation = watchGeneration;
	const isAlive = (): boolean => generation === watchGeneration;
	isRecheckingRunVersion = true;
	let isPending = false;
	let checkedCanvasGeneration = null;

	try
	{
		while (!isPending && isAlive() && isRunVersionRecheckDue(testRunStore, checkedCanvasGeneration))
		{
			checkedCanvasGeneration = diagramStore().testRunCanvasGeneration;
			// eslint-disable-next-line no-await-in-loop
			isPending = await ensureNodeLink(testRunStore, testRunStore.tracedSessionId, isAlive);
		}
	}
	finally
	{
		isRecheckingRunVersion = false;
	}

	if (isPending && isAlive())
	{
		startWatch();
	}
}

/** The watch is over; a canvas loaded during its last tick, after the link was looked at, is confirmed still. */
function finishWatch(testRunStore: Object, startWatch: () => void): void
{
	stopWatch();
	void recheckRunVersion(testRunStore, startWatch);
}

export function useTestRunWatch(): TestRunWatch
{
	const testRunStore = useTestRunStore();

	function lastTraceId(): number
	{
		return Number(testRunStore.traces.at(-1)?.id ?? 0);
	}

	/**
	 * @return the cursor of the next page, or null when the session has nothing more to tell.
	 */
	async function loadTracesAfter(sessionId: number, afterId: number, generation: number): Promise<number | null>
	{
		const traces = await debugBarApi.loadTraces({ debugSessionId: sessionId, afterId }) ?? [];
		if (!isWatchAlive(generation))
		{
			return null;
		}

		const newestId = Number(traces.at(-1)?.id ?? 0);

		// the run may have ended or changed while the page was loading
		if (testRunStore.tracedSessionId !== sessionId || newestId <= afterId)
		{
			return null;
		}

		testRunStore.appendTraces(traces);

		return traces.length < DEBUG_BAR_CONFIG.DEFAULT_TRACES_PAGE_SIZE ? null : newestId;
	}

	/**
	 * The journal is read in portions, a finished session included: the tick that follows goes on
	 * from the cursor, and the watch stops only once the session has nothing more to tell. A journal the server
	 * failed to give stops the watch of a finished session, unless its link still waits for an answer: then the
	 * next tick asks for both, and the limit of the attempts of the link ends the watch.
	 *
	 * @return whether the session may still have traces this tick did not read, or its link is still unanswered.
	 */
	async function loadTraces(sessionId: number, generation: number): Promise<boolean>
	{
		let afterId = lastTraceId();
		const deadline = performance.now() + TRACE_BATCH_BUDGET_MS;
		let isLinkPending = false;

		try
		{
			isLinkPending = await ensureNodeLink(testRunStore, sessionId, () => isWatchAlive(generation));

			for (let page = 0; afterId !== null; page++)
			{
				const isPortionOver = page > 0
					&& (page >= MAX_TRACE_PAGES_PER_TICK || performance.now() >= deadline)
				;

				if (isPortionOver || !isWatchAlive(generation) || testRunStore.tracedSessionId !== sessionId)
				{
					return true;
				}

				// eslint-disable-next-line no-await-in-loop
				afterId = await loadTracesAfter(sessionId, afterId, generation);
			}
		}
		catch (error)
		{
			handleResponseError(error);

			// a stop here would hand the link to a new check at once, with no pause before the next attempt
			return isLinkPending;
		}

		return isLinkPending || !isWatchAlive(generation) || testRunStore.tracedSessionId !== sessionId;
	}

	async function refresh(withStatus: boolean = true): Promise<void>
	{
		const sessionId = testRunStore.tracedSessionId;
		if (sessionId === null)
		{
			stopWatch();

			return;
		}

		if (isRefreshing || document.hidden)
		{
			return;
		}

		const generation = watchGeneration;
		isRefreshing = true;
		let hasUnreadTraces = false;

		try
		{
			const isStatusContextCurrent = (): boolean => (
				isWatchAlive(generation)
				&& testRunStore.activeRun?.sessionId === sessionId
			);

			if (withStatus && testRunStore.activeRun !== null && isStatusContextCurrent())
			{
				await testRunStore.loadStatus(isStatusContextCurrent);
			}

			const currentSessionId = testRunStore.tracedSessionId;
			if (currentSessionId !== null && isWatchAlive(generation))
			{
				hasUnreadTraces = await loadTraces(currentSessionId, generation);
			}
		}
		finally
		{
			isRefreshing = false;
		}

		if (generation === watchGeneration && testRunStore.activeRun === null && !hasUnreadTraces)
		{
			finishWatch(testRunStore, startWatch);
		}
	}

	function startWatch(): void
	{
		if (watchIntervalId !== null || testRunStore.tracedSessionId === null)
		{
			return;
		}

		void refresh(false);
		watchIntervalId = setInterval(refresh, DEBUG_BAR_CONFIG.REFRESH_INTERVAL);
	}

	return { startWatch, stopWatch, recheckRunVersion: () => recheckRunVersion(testRunStore, startWatch) };
}

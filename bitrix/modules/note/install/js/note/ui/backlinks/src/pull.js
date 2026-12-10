import { Event, Type } from 'main.core';
import { PullClient } from 'pull.client';

const BACKLINKS_PUSH_COMMAND = 'documentBacklinksChanged';
// The module's "your shared tree changed, refetch it" signal, sent on an ACL grant/revoke among the
// rest. It concerns us because the count is personal: a source the reader just lost access to has to
// leave their number and their list. It travels on the reader's own channel and names other
// documents, not this one, so it is never matched against documentId.
const ACCESS_CASCADE_PUSH_COMMAND = 'documentAccessCascade';

// One change of rights arrives as a burst of cascades, and none of them says whether it touches the
// sources of this document, so the burst is folded into one re-read: it runs this long after the last
// cascade...
const CASCADE_QUIET_MS = 1000;
// ...but never later than this after the first one, so a steady stream still gets an answer.
const CASCADE_CAP_MS = 5000;

type Timers = {
	setTimeout: (callback: () => void, delay: number) => any,
	clearTimeout: (timerId: any) => void,
	now: () => number,
};

type SubscribeOptions = {
	timers?: Timers,
	isPageVisible?: () => boolean,
	onVisible?: (callback: () => void) => () => void,
};

// Resolved on every call rather than captured at import, so a clock faked later still applies.
const defaultTimers: Timers = {
	setTimeout: (callback, delay) => setTimeout(callback, delay),
	clearTimeout: (timerId) => clearTimeout(timerId),
	now: () => Date.now(),
};

function isDocumentVisible(): boolean
{
	return document.visibilityState !== 'hidden';
}

function onDocumentVisible(callback: () => void): () => void
{
	const listener = () => {
		if (isDocumentVisible())
		{
			callback();
		}
	};
	Event.bind(document, 'visibilitychange', listener);

	return () => Event.unbind(document, 'visibilitychange', listener);
}

// Rations the re-reads of one subscription: a cascade burst becomes one re-read, a hidden tab only
// notes that it is stale and re-reads once when shown again, and signals that come while the Promise
// of the previous re-read is pending cost exactly one more re-read after it settles.
class RefreshScheduler
{
	#onChange: () => void | Promise<void>;
	#timers: Timers;
	#isPageVisible: () => boolean;
	#isDisposed = false;
	#isRunning = false;
	#isRerunNeeded = false;
	#isStaleWhileHidden = false;
	#cascadeTimer = null;
	#cascadeStartedAt = 0;

	constructor(onChange: () => void | Promise<void>, timers: Timers, isPageVisible: () => boolean)
	{
		this.#onChange = onChange;
		this.#timers = timers;
		this.#isPageVisible = isPageVisible;
	}

	signal(isCascade: boolean): void
	{
		if (this.#isRunning)
		{
			this.#isRerunNeeded = true;
		}
		else if (!this.#isPageVisible())
		{
			this.#isStaleWhileHidden = true;
		}
		else if (isCascade)
		{
			this.#scheduleCascade();
		}
		else
		{
			this.#run();
		}
	}

	pageShown(): void
	{
		if (this.#isStaleWhileHidden)
		{
			this.#isStaleWhileHidden = false;
			this.#run();
		}
	}

	stop(): void
	{
		this.#isDisposed = true;
		this.#cancelCascade();
	}

	#scheduleCascade(): void
	{
		const now = this.#timers.now();
		if (this.#cascadeTimer === null)
		{
			this.#cascadeStartedAt = now;
		}
		else
		{
			this.#timers.clearTimeout(this.#cascadeTimer);
		}

		const delay = Math.max(0, Math.min(CASCADE_QUIET_MS, this.#cascadeStartedAt + CASCADE_CAP_MS - now));
		this.#cascadeTimer = this.#timers.setTimeout(() => {
			this.#cascadeTimer = null;
			this.#run();
		}, delay);
	}

	#cancelCascade(): void
	{
		if (this.#cascadeTimer !== null)
		{
			this.#timers.clearTimeout(this.#cascadeTimer);
			this.#cascadeTimer = null;
		}
	}

	#run(): void
	{
		this.#cancelCascade();
		if (this.#isDisposed)
		{
			return;
		}

		if (this.#isRunning)
		{
			this.#isRerunNeeded = true;

			return;
		}

		if (!this.#isPageVisible())
		{
			this.#isStaleWhileHidden = true;

			return;
		}

		this.#isRunning = true;
		let result = null;
		try
		{
			result = this.#onChange();
		}
		catch
		{
			result = null;
		}

		// A rejected re-read is a finished one too.
		Promise.resolve(result)
			.catch(() => {})
			.finally(() => this.#finish());
	}

	#finish(): void
	{
		this.#isRunning = false;
		if (this.#isRerunNeeded)
		{
			this.#isRerunNeeded = false;
			this.#run();
		}
	}
}

// Subscribes to everything that can change what this reader sees as the backlinks of one
// document: the "backlinks changed" signal on the document's own channel and the ACL cascade on the
// reader's. `onChange()` takes no argument on purpose: the counter is personal, so no signal carries
// a value and a consumer re-reads its own number through BacklinksApi.getBacklinksCount. How often it
// is called is up to RefreshScheduler. Returns a disposer. Safe to call before BX.PULL exists (no-op
// disposer).
export function subscribeDocumentBacklinks(
	documentId: number,
	onChange: () => void | Promise<void>,
	{
		timers = defaultTimers,
		isPageVisible = isDocumentVisible,
		onVisible = onDocumentVisible,
	}: SubscribeOptions = {},
): () => void
{
	const id = Number(documentId);
	if (!Type.isFunction(BX?.PULL?.subscribe) || !(id > 0) || !Type.isFunction(onChange))
	{
		return () => {};
	}

	const scheduler = new RefreshScheduler(onChange, timers, isPageVisible);

	const handler = (data) => {
		const command = data?.command;
		const isOurBacklinkChange = command === BACKLINKS_PUSH_COMMAND
			&& Number(data?.params?.documentId) === id;
		const isCascade = command === ACCESS_CASCADE_PUSH_COMMAND;
		if (isOurBacklinkChange || isCascade)
		{
			scheduler.signal(isCascade);
		}
	};

	const unsubscribe = BX.PULL.subscribe({
		type: PullClient.SubscriptionType.Server,
		moduleId: 'note',
		callback: handler,
	});
	const stopWatchingVisibility = onVisible(() => scheduler.pageShown());

	return () => {
		scheduler.stop();
		if (Type.isFunction(stopWatchingVisibility))
		{
			stopWatchingVisibility();
		}

		if (typeof unsubscribe === 'function')
		{
			unsubscribe();
		}
	};
}

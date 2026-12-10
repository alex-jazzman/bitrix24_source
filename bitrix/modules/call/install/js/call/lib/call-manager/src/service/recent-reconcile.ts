type GetActiveResponse = {
	data?: {
		calls?: Record<string, Object>,
	},
};

type PullStatusData = {
	status?: string,
};

type RecentReconcileDeps = {
	// Subscribes to pull connection status; returns false when pull is unavailable on this page.
	subscribePullStatus: (handler: (data: PullStatusData) => void) => boolean,
	// Pull status values to compare against (BX.PullClient.PullStatus).
	pullStatus: { online: string, offline: string },
	// Fetches active calls: lean by default, full (USERS/USER_DATA) when withUserData is set.
	fetchActiveCalls: (withUserData: boolean) => Promise<GetActiveResponse>,
	// True when the snapshot holds a call recent does not know about.
	hasMissingActiveCalls: (calls: Object) => boolean,
	// Instantiates the calls missing from recent; additive, never removes.
	addMissingActiveCalls: (calls: Object) => void,
	// Injected clock, so the throttle window is testable without waiting it out.
	now: () => number,
	// Milliseconds since navigation start, i.e. the age of the activeCalls preload rendered with the page.
	pageAge: () => number,
	// How long the preload stands in for a reconcile on the first pull connect.
	freshPreloadMs: number,
	// Minimum interval between two server passes.
	minIntervalMs: number,
	onWarn: (message: string, ...args: unknown[]) => void,
};

// Reconciles recent with the server after a pull outage: while the socket was down the client
// missed the pull events that put active calls into recent, so a card can be absent with no
// event left to deliver it. Runs on the offline -> online front, and on the first connect only
// when the activeCalls preload is already stale; throttled.
export class RecentReconcile
{
	#deps: RecentReconcileDeps;
	// The first connect is not a recovery: the preload carries the snapshot the page was rendered
	// with. It only reconciles when pull reported Offline first or connected after the preload went
	// stale. Accepted gap: a call event published between rendering and the first connect (pull
	// starts on window.load) is not caught up. A SharedWorker hands a new tab no missed messages,
	// and without the worker the server replays them only for a session restored within 20 s.
	#pullOffline: boolean = false;
	#wasOnline: boolean = false;
	#inFlight: boolean = false;
	#pending: boolean = false;
	#lastRunAt: number = 0;

	constructor(deps: RecentReconcileDeps)
	{
		this.#deps = deps;
	}

	start(): void
	{
		if (!this.#deps.subscribePullStatus((data) => this.#onPullStatusChange(data)))
		{
			this.#deps.onWarn('RecentReconcile: pull is unavailable, skipping pull status subscription');
		}
	}

	#onPullStatusChange(data: PullStatusData): void
	{
		if (data.status === this.#deps.pullStatus.online)
		{
			// Reconcile on the offline -> online front (dedupes status jitter) or on a first connect
			// the preload no longer covers.
			const isFront = this.#pullOffline || (!this.#wasOnline && this.#isPreloadStale());
			this.#pullOffline = false;
			this.#wasOnline = true;

			if (isFront)
			{
				void this.reconcile();
			}

			return;
		}

		if (data.status === this.#deps.pullStatus.offline)
		{
			this.#pullOffline = true;
		}
	}

	#isPreloadStale(): boolean
	{
		const age = this.#deps.pageAge();

		return !Number.isFinite(age) || age > this.#deps.freshPreloadMs;
	}

	async reconcile(): Promise<void>
	{
		if (this.#inFlight)
		{
			// A pass is already running; remember to run once more after it settles so a front
			// arriving mid-flight is not lost.
			this.#pending = true;

			return;
		}

		const sinceLast = this.#deps.now() - this.#lastRunAt;
		if (sinceLast < this.#deps.minIntervalMs)
		{
			// Within the cooldown window: defer a single run for the remaining interval instead of
			// dropping this front.
			if (!this.#pending)
			{
				this.#pending = true;
				setTimeout(() => {
					this.#pending = false;
					void this.reconcile();
				}, this.#deps.minIntervalMs - sinceLast);
			}

			return;
		}

		this.#inFlight = true;

		try
		{
			// Lean first: the lightweight snapshot already carries UUID, enough to detect calls
			// missing from recent. Usually nothing is missing, so the heavy USERS/USER_DATA payload
			// is not pulled at all.
			const leanResponse = await this.#deps.fetchActiveCalls(false);
			const leanCalls = leanResponse?.data?.calls ?? {};

			if (this.#deps.hasMissingActiveCalls(leanCalls))
			{
				const fullResponse = await this.#deps.fetchActiveCalls(true);
				this.#deps.addMissingActiveCalls(fullResponse?.data?.calls ?? {});
			}

			// Advance the throttle only on a successful pass, so a failed request does not burn the
			// cooldown window.
			this.#lastRunAt = this.#deps.now();
		}
		catch (error)
		{
			this.#deps.onWarn('RecentReconcile: recent reconcile on pull online failed', error);
		}
		finally
		{
			this.#inFlight = false;

			// Handle at most one queued run per release to avoid an unbounded loop.
			if (this.#pending)
			{
				this.#pending = false;
				void this.reconcile();
			}
		}
	}
}

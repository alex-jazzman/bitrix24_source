// @flow
import { isQoSEnabled } from './qos-config';
import { worstState } from './qos-local-diagnostic';

/**
 * Default resolver / smoothing configuration (calibratable — Q-2).
 *
 * recoveryTicksRequired — number of consecutive ticks with an equal-or-better
 *   local state required before the smoothed local branch improves.
 *   Degradation is applied immediately (asymmetric smoothing).
 *
 * downlinkStaleTicks — number of statsTimeout intervals that form the freshness
 *   window for the last received server QoSState. Downlink is considered stale
 *   when no server state has been received within (statsTimeout × downlinkStaleTicks).
 *   Default: 3 (~9 s at statsTimeout = 3000 ms).
 *
 * uplinkSendFailThreshold — number of consecutive stats ticks on which #sendSignal
 *   must fail before the uplink is considered degraded for local-state escalation.
 *   A single transient failure is not escalated immediately.
 *   Default: 2.
 */
export const DEFAULT_RESOLVER_CONFIG = {
	// Consecutive ticks with better state before recovery is accepted (≥1).
	recoveryTicksRequired: 3,
	// Number of consecutive send-fail ticks before uplink is treated as degraded.
	uplinkSendFailThreshold: 2,
	// Downlink freshness window expressed as a multiple of statsTimeout.
	downlinkStaleTicks: 3,
};

/**
 * QoS composite resolver (ALG-01 NORMATIVE).
 *
 * Implements worst-of merging of server state and local diagnostic state for
 * the LOCAL participant only. Remote participants' states arrive from the
 * server and must NOT pass through this resolver.
 *
 * Algorithm:
 *   resolveSelfQos(serverState, serverReason, serverFresh, localState, localReason):
 *     candidates = [localState]
 *     if serverFresh: candidates.append(serverState)
 *     merged = worst(candidates)
 *     smoothed = smoothLocalBranch(merged)   ← asymmetric; degradation immediate, recovery delayed
 *     reason = serverReason if serverFresh else localReason
 *     return { state: smoothed, reason, source: serverFresh ? 'server' : 'local' }
 *
 * Smoothing applies ONLY to the merged/local branch (the server already smooths
 * its own assessments). Worsening is immediate; improvement requires
 * `recoveryTicksRequired` consecutive equal-or-better ticks.
 *
 * Reason priority (Q-5): fresh server reason takes precedence; otherwise local reason.
 *
 * State values: 'neutral' | 'medium' | 'bad'
 * Reason values: 'none' | 'network' | 'loss' | 'cpu' | 'bandwidth'
 */
export class QoSResolver
{
	#config: Object;

	// Smoothed state of the last resolved result (local branch).
	#smoothedState: string = 'neutral';

	// Counter of consecutive ticks where the candidate state was better than
	// the current smoothed state.
	#recoveryTicks: number = 0;

	// Last non-'none' reason seen; used as fallback when the smoothed state is
	// non-neutral but the current tick's reason is 'none' (recovery smoothing lag).
	#lastReason: string = 'none';

	/**
	 * @param {Object} [config] - Override smoothing parameters.
	 *   Merged with DEFAULT_RESOLVER_CONFIG.
	 */
	constructor(config: Object = {})
	{
		this.#config = { ...DEFAULT_RESOLVER_CONFIG, ...config };
	}

	/**
	 * Resolve the self (local participant) QoS state for one tick.
	 *
	 * @param {string}  serverState   - Server-supplied QoS state ('neutral'|'medium'|'bad').
	 * @param {string}  serverReason  - Server-supplied reason string ('none'|'network'|'loss'|'cpu'|'bandwidth').
	 * @param {boolean} serverFresh   - Whether the server state was received within the staleness window.
	 * @param {string}  localState    - Locally diagnosed state from QoSLocalDiagnostic.
	 * @param {string}  localReason   - Locally diagnosed reason.
	 * @returns {{ state: string, reason: string, source: string }}
	 */
	resolveSelfQos(
		serverState: string,
		serverReason: string,
		serverFresh: boolean,
		localState: string,
		localReason: string,
	): { state: string, reason: string, source: string }
	{
		if (!isQoSEnabled())
		{
			return { state: 'neutral', reason: 'none', source: 'local' };
		}

		// Build candidate list per ALG-01.
		const candidates = [localState || 'neutral'];
		if (serverFresh)
		{
			candidates.push(serverState || 'neutral');
		}

		// worst-of merge
		const merged = candidates.reduce((acc, s) => worstState(acc, s), 'neutral');

		// Asymmetric smoothing (local branch only).
		const smoothed = this.#smooth(merged);

		// Attribute source/reason to the branch that actually contributed the worse
		// candidate. Using 'server' for any fresh server tick (even when the worst
		// state came from local diagnostics) made the controller treat a locally
		// detected 'bad' as server-owned and suppress the local notification while the
		// server kept sending fresh 'neutral'/'medium' without notify=true.
		const serverCandidate = serverState || 'neutral';
		const localCandidate  = localState || 'neutral';
		const source = (serverFresh && worstState(serverCandidate, localCandidate) === serverCandidate)
			? 'server'
			: 'local';
		const rawReason = source === 'server'
			? (serverReason || 'none')
			: (localReason || 'none');

		let reason: string;

		if (smoothed === 'neutral')
		{
			// Clear last-reason memory on full recovery.
			this.#lastReason = 'none';
			reason = 'none';
		}
		else if (rawReason && rawReason !== 'none')
		{
			// Real reason for this tick — remember it for the local recovery fallback below.
			this.#lastReason = rawReason;
			reason = rawReason;
		}
		else if (source === 'local')
		{
			// Local recovery smoothing: the state is still non-neutral while the current
			// tick already reports 'none'. Fall back to the last local reason so the UI
			// never shows a coloured antenna with no label.
			reason = this.#lastReason !== 'none' ? this.#lastReason : 'network';
		}
		else
		{
			// Server-source but the server sent no reason: stay in the server domain and
			// use a generic network reason. Do NOT reuse #lastReason here — it may hold a
			// locally derived reason and must not be attributed to a server-source state.
			reason = 'network';
		}

		return { state: smoothed, reason, source };
	}

	/**
	 * Reset smoothing state (call on disconnect/reconnect).
	 */
	reset(): void
	{
		this.#smoothedState = 'neutral';
		this.#recoveryTicks = 0;
		this.#lastReason    = 'none';
	}

	// ─── private ─────────────────────────────────────────────────────────────

	/**
	 * Apply asymmetric smoothing to the merged candidate state.
	 *
	 * Degradation (worse state): applied immediately.
	 * Recovery (better state): applied only after recoveryTicksRequired
	 *   consecutive ticks with equal-or-better candidate.
	 *
	 * @param {string} candidate - The merged worst-of candidate for this tick.
	 * @returns {string} The smoothed state.
	 */
	#smooth(candidate: string): string
	{
		const STATE_RANK     = { neutral: 0, medium: 1, bad: 2 };
		const candidateRank  = STATE_RANK[candidate] ?? 0;
		const smoothedRank   = STATE_RANK[this.#smoothedState] ?? 0;

		if (candidateRank >= smoothedRank)
		{
			// Degradation or same level — apply immediately, reset recovery counter.
			this.#smoothedState = candidate;
			this.#recoveryTicks = 0;
		}
		else
		{
			// Candidate is better — count consecutive improvement ticks.
			this.#recoveryTicks += 1;
			if (this.#recoveryTicks >= this.#config.recoveryTicksRequired)
			{
				this.#smoothedState = candidate;
				this.#recoveryTicks = 0;
			}
			// Otherwise keep the current (worse) smoothed state.
		}

		return this.#smoothedState;
	}
}

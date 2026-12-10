/**
 * @module call/calls/qos/resolver
 *
 * Worst-of QoS resolver — port of the web qos-resolver.js logic to mobile.
 *
 * Implements ALG-01 (NORMATIVE, SDD P3.T3):
 *
 *   resolveSelfQos(serverState, serverReason, serverFresh, localState, localReason)
 *     candidates = [localState]
 *     if serverFresh: candidates.push(serverState)
 *     merged   = worst(candidates)
 *     smoothed = smoothLocalBranch(merged)
 *     reason   = serverReason (if fresh) else localReason   // Q-5 default: server wins
 *     return { state: smoothed, reason, source }
 *
 * Mobile-specific constraints:
 *   - 'cpu' and 'bandwidth' causes are never produced locally (mobile, ERR-006).
 *   - A server reason of 'cpu' is mapped to 'network' (or kept as-is and treated
 *     as opaque — UI in Phase 4 will render it generically per AC-012).
 *   - #lastReason fallback: when state is non-neutral the reason is never reset
 *     to 'none'; the last non-none reason is preserved (web parity).
 *
 * Smoothing (asymmetric, Q-2 — calibration deferred):
 *   - Degradation (neutral→medium, neutral→bad, medium→bad): immediate (0 ticks).
 *   - Recovery (bad→medium, bad→neutral, medium→neutral): delayed by
 *     RECOVERY_TICKS consecutive ticks of the better state.
 *
 * Staleness window (Q-2):
 *   QoS server state is considered "fresh" when it was received within
 *   SERVER_FRESHNESS_MS milliseconds of the current tick.
 *   Default: 3× the expected server delivery interval (~5 s) = 15 000 ms.
 */
jn.define('call/calls/qos/resolver', (require, exports, module) => {

	// ---------------------------------------------------------------------------
	// Configurable parameters (Q-2 — calibration deferred to Q-2 milestone)
	// ---------------------------------------------------------------------------

	/**
	 * Server QoS state is considered stale after this many milliseconds without
	 * a fresh update.  Default: 15 000 ms (~3× server delivery interval of 5 s).
	 */
	const SERVER_FRESHNESS_MS = 15000;

	/**
	 * Number of consecutive ticks with an improved state required before the
	 * smoothed result is allowed to recover to a better state.
	 * Degradation always happens in 0 ticks (immediate).
	 */
	const RECOVERY_TICKS = 3;

	// State/reason constants (mirror DTO-01 vocabulary).
	const STATE_NEUTRAL = 'neutral';
	const STATE_MEDIUM = 'medium';
	const STATE_BAD = 'bad';

	const REASON_NONE = 'none';
	const REASON_NETWORK = 'network';

	const SOURCE_SERVER = 'server';
	const SOURCE_LOCAL = 'local';

	/** Numeric rank for ordering states. */
	const STATE_RANK = Object.freeze({
		[STATE_NEUTRAL]: 0,
		[STATE_MEDIUM]: 1,
		[STATE_BAD]: 2,
	});

	// ---------------------------------------------------------------------------
	// Helpers
	// ---------------------------------------------------------------------------

	/**
	 * Returns the worse of two state strings (neutral < medium < bad).
	 *
	 * @param {string} a
	 * @param {string} b
	 * @returns {string}
	 */
	function worstState(a, b)
	{
		const ra = STATE_RANK[a] ?? 0;
		const rb = STATE_RANK[b] ?? 0;

		return ra >= rb ? a : b;
	}

	/**
	 * Returns true when `state` is strictly worse than `other`.
	 *
	 * @param {string} state
	 * @param {string} other
	 * @returns {boolean}
	 */
	function isWorse(state, other)
	{
		return (STATE_RANK[state] ?? 0) > (STATE_RANK[other] ?? 0);
	}

	/**
	 * Returns true when `state` is strictly better than `other`.
	 *
	 * @param {string} state
	 * @param {string} other
	 * @returns {boolean}
	 */
	function isBetter(state, other)
	{
		return (STATE_RANK[state] ?? 0) < (STATE_RANK[other] ?? 0);
	}

	// ---------------------------------------------------------------------------
	// QoSResolver class
	// ---------------------------------------------------------------------------

	/**
	 * Stateful worst-of QoS resolver for the local participant's own antenna.
	 *
	 * One instance is created per call session and reset on reconnect/call end.
	 *
	 * The resolver is NOT used for remote participants — their state comes from
	 * the server only (SDD P3.T3 constraint).
	 */
	class QoSResolver
	{
		constructor()
		{
			/**
			 * The smoothed state from the previous tick.  Starts neutral.
			 * @type {string}
			 * @private
			 */
			this._smoothedState = STATE_NEUTRAL;

			/**
			 * Number of consecutive ticks the merged state has been better than
			 * the current smoothed state (used for recovery delay).
			 * @type {number}
			 * @private
			 */
			this._recoveryCounter = 0;

			/**
			 * Last non-'none' reason emitted.  Used as fallback (#lastReason) to
			 * ensure reason is never empty while state is non-neutral.
			 * @type {string}
			 * @private
			 */
			this._lastReason = REASON_NONE;

			/**
			 * Timestamp (ms) of the most recent server QoSState update.
			 * 0 means no server state has arrived yet.
			 * @type {number}
			 * @private
			 */
			this._lastServerUpdateMs = 0;

			/**
			 * Cached last server state/reason received.
			 * @type {{ state: string, reason: string }}
			 * @private
			 */
			this._lastServerQoS = { state: STATE_NEUTRAL, reason: REASON_NONE };
		}

		/**
		 * Call this when a fresh QoSState arrives from the signaling server.
		 *
		 * Stores the server state so it can be used by the next resolve() call.
		 *
		 * @param {string} state   DTO-01 state ('neutral'|'medium'|'bad').
		 * @param {string} reason  DTO-01 reason.
		 */
		onServerQoSReceived(state, reason)
		{
			this._lastServerQoS = {
				state: state || STATE_NEUTRAL,
				reason: reason || REASON_NONE,
			};
			this._lastServerUpdateMs = Date.now();
		}

		/**
		 * Resets all internal state (call end / reconnect).
		 */
		reset()
		{
			this._smoothedState = STATE_NEUTRAL;
			this._recoveryCounter = 0;
			this._lastReason = REASON_NONE;
			this._lastServerUpdateMs = 0;
			this._lastServerQoS = { state: STATE_NEUTRAL, reason: REASON_NONE };
		}

		/**
		 * Computes the resolved QoS for the local participant's own antenna.
		 *
		 * Implements ALG-01 (NORMATIVE).
		 *
		 * @param {string} localState   Diagnosis from QoSLocalDiagnostic.
		 * @param {string} localReason  Reason from QoSLocalDiagnostic.
		 * @returns {{ state: string, reason: string, source: string }}
		 */
		resolve(localState, localReason)
		{
			const nowMs = Date.now();
			const serverFresh = this._lastServerUpdateMs > 0
				&& (nowMs - this._lastServerUpdateMs) <= SERVER_FRESHNESS_MS;

			const serverState = this._lastServerQoS.state;
			const serverReason = this._lastServerQoS.reason;

			// --- Worst-of merge (ALG-01) ---
			// Always include local; include server only when fresh.
			let merged = localState || STATE_NEUTRAL;
			if (serverFresh)
			{
				merged = worstState(merged, serverState);
			}

			// --- Asymmetric smoothing (local branch only — server is already
			//     smoothed on the backend per ALG-02 in backend SDD). ---
			const smoothed = this._applySmoothing(merged);

			// --- Source determination ---
			// 'server' when the server contribution is fresh and decisive.
			const source = serverFresh && !isBetter(serverState, smoothed)
				? SOURCE_SERVER
				: SOURCE_LOCAL;

			// --- Reason selection (Q-5 default: server reason wins when fresh) ---
			let reason = REASON_NONE;
			if (smoothed !== STATE_NEUTRAL)
			{
				if (serverFresh && serverReason && serverReason !== REASON_NONE)
				{
					reason = serverReason;
				}
				else if (localReason && localReason !== REASON_NONE)
				{
					reason = localReason;
				}
				else
				{
					// #lastReason fallback: keep last known non-neutral reason so the
					// reason field is never empty while state is non-neutral.
					reason = this._lastReason !== REASON_NONE
						? this._lastReason
						: REASON_NETWORK;
				}
			}

			// Update #lastReason cache.
			if (reason !== REASON_NONE)
			{
				this._lastReason = reason;
			}

			return { state: smoothed, reason, source };
		}

		/**
		 * Applies asymmetric smoothing to the merged state.
		 *
		 * Degradation: immediate (merged is worse → adopt immediately).
		 * Recovery:    delayed by RECOVERY_TICKS consecutive better ticks.
		 *
		 * @private
		 * @param {string} merged
		 * @returns {string}
		 */
		_applySmoothing(merged)
		{
			if (isWorse(merged, this._smoothedState))
			{
				// Degradation — adopt immediately, reset recovery counter.
				this._smoothedState = merged;
				this._recoveryCounter = 0;
			}
			else if (isBetter(merged, this._smoothedState))
			{
				// Recovery — increment counter; promote only after RECOVERY_TICKS.
				this._recoveryCounter += 1;
				if (this._recoveryCounter >= RECOVERY_TICKS)
				{
					this._smoothedState = merged;
					this._recoveryCounter = 0;
				}
			}
			else
			{
				// Same state — reset recovery counter (no partial credit).
				this._recoveryCounter = 0;
			}

			return this._smoothedState;
		}
	}

	module.exports = { QoSResolver, SERVER_FRESHNESS_MS, RECOVERY_TICKS };
});

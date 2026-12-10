/**
 * @module call/calls/qos/local-diagnostic
 *
 * Local QoS diagnostics — port of the web qos-local-diagnostic.js logic to mobile.
 *
 * Accepts either a snapshot (from native-stats-normalizer) or a ReportStats
 * report (from QoSCollector.collect()).  When the snapshot contains pre-averaged
 * `lossPercent` fields the diagnostic uses them directly (no noisy delta math).
 * Falls back to the legacy delta-based calcLossPercent() otherwise.
 *
 * Produced reasons: none | loss | network | bandwidth | cpu
 *
 *   loss     — packet loss above threshold (audio or video lossPercent).
 *   network  — high RTT or jitter.
 *   bandwidth — video qualityLimitationReason === 'bandwidth'; capped at 'medium'.
 *   cpu      — video qualityLimitationReason === 'cpu'; capped at 'medium'.
 *
 * Reason priority (highest → lowest):
 *   loss > network > bandwidth / cpu
 * When loss or network produce a 'bad' state that dominates, bandwidth/cpu are
 * still recorded if they are the only active signal (i.e., they can only push
 * to 'medium', never to 'bad').
 *
 * Thresholds (Q-2 — calibration TBD, values aligned with web/server defaults
 * CFG-01: loss 3%/10%, RTT 150/300 ms, jitter 50 ms):
 *
 *   medium state:
 *     loss%  >= LOSS_MEDIUM_PCT   (3 %)
 *     rtt    >= RTT_MEDIUM_MS     (150 ms)
 *     jitter >= JITTER_MEDIUM_MS  (50 ms)
 *
 *   bad state:
 *     loss%  >= LOSS_BAD_PCT      (10 %)
 *     rtt    >= RTT_BAD_MS        (300 ms)
 *
 * Thresholds are exported as THRESHOLDS so they can be overridden in tests or
 * recalibrated in Phase Q-2 without touching the logic.
 */
jn.define('call/calls/qos/local-diagnostic', (require, exports, module) => {

	// ---------------------------------------------------------------------------
	// Configurable thresholds (Q-2 — calibration deferred to Q-2 milestone)
	// ---------------------------------------------------------------------------

	/** @type {object} Network thresholds for local diagnostic. */
	const THRESHOLDS = Object.freeze({
		/** Packet-loss percentage at which quality becomes 'medium'. */
		LOSS_MEDIUM_PCT: 3,

		/** Packet-loss percentage at which quality becomes 'bad'. */
		LOSS_BAD_PCT: 10,

		/** Round-trip time (ms) at which quality becomes 'medium'. */
		RTT_MEDIUM_MS: 150,

		/** Round-trip time (ms) at which quality becomes 'bad'. */
		RTT_BAD_MS: 300,

		/** Jitter (ms) at which quality becomes 'medium'. */
		JITTER_MEDIUM_MS: 50,
	});

	// State/reason constants (mirror DTO-01 vocabulary).
	const STATE_NEUTRAL = 'neutral';
	const STATE_MEDIUM = 'medium';
	const STATE_BAD = 'bad';

	const REASON_NONE = 'none';
	const REASON_LOSS = 'loss';
	const REASON_NETWORK = 'network';
	const REASON_BANDWIDTH = 'bandwidth';
	const REASON_CPU = 'cpu';

	// ---------------------------------------------------------------------------
	// Helpers
	// ---------------------------------------------------------------------------

	/**
	 * Computes the packet-loss percentage for one stream (audio or video).
	 *
	 * @param {number} packetsLost     Delta lost packets in the interval.
	 * @param {number} packetsReceived Delta received packets in the interval.
	 * @returns {number} Loss percentage [0..100].
	 */
	function calcLossPercent(packetsLost, packetsReceived)
	{
		const total = packetsLost + packetsReceived;
		if (total <= 0)
		{
			return 0;
		}

		return (packetsLost / total) * 100;
	}

	/**
	 * Picks the worst of two state strings.
	 *
	 * Ordering: neutral < medium < bad.
	 *
	 * @param {string} a
	 * @param {string} b
	 * @returns {string}
	 */
	function worstState(a, b)
	{
		const rank = { [STATE_NEUTRAL]: 0, [STATE_MEDIUM]: 1, [STATE_BAD]: 2 };
		const ra = rank[a] ?? 0;
		const rb = rank[b] ?? 0;

		return ra >= rb ? a : b;
	}

	// ---------------------------------------------------------------------------
	// Core diagnostic function
	// ---------------------------------------------------------------------------

	/**
	 * Evaluates a stats snapshot (from native-stats-normalizer) or a ReportStats
	 * report (from QoSCollector.collect()) and returns a local diagnostic object.
	 *
	 * When the input contains pre-averaged `lossPercent` fields (produced by the
	 * normalizer from native `averagePacketLoss`), those are used directly.
	 * Otherwise falls back to the legacy delta-based calcLossPercent().
	 *
	 * Returns neutral when the input is null/invalid (e.g. first tick).
	 *
	 * @param {object|null} snapshot  Stats snapshot (preferred) or ReportStats payload.
	 * @returns {{ state: string, reason: string, metrics: object }}
	 */
	function diagnose(snapshot)
	{
		/** @type {{ state: string, reason: string, metrics: object }} */
		const neutral = { state: STATE_NEUTRAL, reason: REASON_NONE, metrics: {} };

		if (!snapshot || typeof snapshot !== 'object')
		{
			return neutral;
		}

		// Accept both snapshot format (from normalizer) and report format (from collector).
		const audio = snapshot.audio || {};
		const video = snapshot.video || {};

		// --- Loss percent ---
		// Use pre-averaged lossPercent when the native track provides it (snapshot path).
		// Fall back to delta-based calculation from cumulative wire counters (report path).
		let audioLoss;
		if (typeof audio.lossPercent === 'number')
		{
			audioLoss = audio.lossPercent;
		}
		else
		{
			audioLoss = calcLossPercent(audio.packetsLost || 0, audio.packetsReceived || 0);
		}

		let videoLoss;
		if (typeof video.lossPercent === 'number')
		{
			videoLoss = video.lossPercent;
		}
		else
		{
			videoLoss = calcLossPercent(video.packetsLost || 0, video.packetsReceived || 0);
		}

		// Pick worst loss source (audio or video).
		const lossPercent = Math.max(audioLoss, videoLoss);

		// RTT and jitter: take the worst across streams (mirrors lossPercent above and the
		// server-side compute). The normalizer always emits an audio object with rtt/jitter = 0
		// even when there is no outbound audio track, so `??` would treat those zeros as real
		// measurements and mask a degraded video stream (e.g. bad video RTT while the mic is muted).
		// Values are already in ms in both snapshot and report formats.
		const rtt = Math.max(audio.rtt || 0, video.rtt || 0);
		const jitter = Math.max(audio.jitter || 0, video.jitter || 0);

		// qualityLimitationReason lives on the video stream only.
		const qualityLimitationReason = video.qualityLimitationReason;

		const metrics = { lossPercent, rtt, jitter };

		// --- State & reason evaluation ---
		let state = STATE_NEUTRAL;
		let reason = REASON_NONE;

		// Loss-based state (reason 'loss' has highest priority — SDD Q-5).
		if (lossPercent >= THRESHOLDS.LOSS_BAD_PCT)
		{
			state = STATE_BAD;
			reason = REASON_LOSS;
		}
		else if (lossPercent >= THRESHOLDS.LOSS_MEDIUM_PCT)
		{
			state = STATE_MEDIUM;
			reason = REASON_LOSS;
		}

		// RTT-based state (reason 'network').
		let networkState = STATE_NEUTRAL;
		if (rtt >= THRESHOLDS.RTT_BAD_MS)
		{
			networkState = STATE_BAD;
		}
		else if (rtt >= THRESHOLDS.RTT_MEDIUM_MS)
		{
			networkState = STATE_MEDIUM;
		}

		// Jitter-based state (reason 'network').
		let jitterState = STATE_NEUTRAL;
		if (jitter >= THRESHOLDS.JITTER_MEDIUM_MS)
		{
			jitterState = STATE_MEDIUM;
		}

		const combinedNetworkState = worstState(networkState, jitterState);

		// Merge loss and network states; loss reason takes priority over network.
		const mergedLossNetwork = worstState(state, combinedNetworkState);

		if (mergedLossNetwork !== STATE_NEUTRAL && reason === REASON_NONE)
		{
			reason = REASON_NETWORK;
		}

		// --- qualityLimitationReason — capped at 'medium' (mirrors web behaviour) ---
		// bandwidth / cpu throttle can only produce 'medium', never 'bad'.
		// They are applied only when loss/network signal is not already dominant.
		let throttleState = STATE_NEUTRAL;
		let throttleReason = REASON_NONE;

		if (qualityLimitationReason === 'bandwidth')
		{
			throttleState = STATE_MEDIUM;
			throttleReason = REASON_BANDWIDTH;
		}
		else if (qualityLimitationReason === 'cpu')
		{
			throttleState = STATE_MEDIUM;
			throttleReason = REASON_CPU;
		}

		// Final merge: take the worst of (loss/network, throttle).
		// When loss or network already dominate, throttle cannot push state higher.
		const finalState = worstState(mergedLossNetwork, throttleState);

		// Reason priority: loss > network > bandwidth/cpu.
		let finalReason = reason;
		if (finalState !== STATE_NEUTRAL && finalReason === REASON_NONE)
		{
			// Only throttle active — no loss/network signal.
			finalReason = throttleReason;
		}

		// Guard: neutral state → no reason.
		if (finalState === STATE_NEUTRAL)
		{
			finalReason = REASON_NONE;
		}

		return { state: finalState, reason: finalReason, metrics };
	}

	module.exports = { diagnose, THRESHOLDS };
});

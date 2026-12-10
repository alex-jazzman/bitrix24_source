/**
 * @module call/calls/qos/collector
 *
 * Delta collector for WebRTC stats polled via native getStats methods.
 *
 * Each call to `collect(snapshot)` accepts a normalised snapshot produced by
 * `normaliseNativeStats()` (native-stats-normalizer module) and returns a
 * ReportStats payload conforming to API-01 (backend source of truth).
 *
 * The snapshot is obtained by periodic polling (every ~3 s) from:
 *   - Group calls: `call.getPeerConnectionStats()` → normalised via SENDER branch.
 *   - 1-on-1 calls: `call.peerConnection.getStats()` → normalised via flat branch.
 * The polling is started in `_startQoSStatsPolling()` when the local user joins
 * the call and QoSConfig.isSupported() is true.
 *
 * Wire field names are taken verbatim from API-01 — no mapping/renaming.
 *
 * Mobile-specific notes (per SDD §1):
 *   - cpu/encode metrics are omitted (unavailable on mobile, AC-019).
 *   - Collection runs independently of camera state (AC-002 / ERR-004).
 *   - video.freezeCount/freezeDuration are receive-side metrics; they are
 *     included only when present in the snapshot (sender has no local freeze).
 *   - Cumulative counters are delta'd; instantaneous values (jitter/RTT) are
 *     taken directly from the latest snapshot.
 */
jn.define('call/calls/qos/collector', (require, exports, module) => {

	/**
	 * Safely extracts a numeric value from a nested stats object.
	 *
	 * @param {object} obj
	 * @param {string} key
	 * @param {number} [defaultValue]
	 * @returns {number}
	 */
	function safeNum(obj, key, defaultValue = 0)
	{
		if (!obj || typeof obj[key] !== 'number' || !isFinite(obj[key]))
		{
			return defaultValue;
		}

		return obj[key];
	}

	/**
	 * Computes a non-negative delta between two cumulative counter values.
	 *
	 * A negative delta (counter reset) is treated as 0.
	 *
	 * @param {number} current
	 * @param {number} previous
	 * @returns {number}
	 */
	function positiveDelta(current, previous)
	{
		const d = current - previous;

		return d > 0 ? d : 0;
	}

	class QoSCollector
	{
		constructor()
		{
			/** @type {object|null} Previous raw stats snapshot */
			this._prevSnapshot = null;

			/** @type {number} Timestamp of previous snapshot (ms) */
			this._prevTimestamp = 0;

			/** @type {object|null} Last produced ReportStats payload */
			this._lastReport = null;
		}

		/**
		 * Returns the most recently produced ReportStats object (or null if
		 * not yet collected).
		 *
		 * @returns {object|null}
		 */
		getLastReport()
		{
			return this._lastReport;
		}

		/**
		 * Resets internal state (e.g. on call start / reconnect).
		 */
		reset()
		{
			this._prevSnapshot = null;
			this._prevTimestamp = 0;
			this._lastReport = null;
		}

		/**
		 * Processes a normalised stats snapshot (produced by normaliseNativeStats)
		 * and returns a ReportStats payload (API-01) or null when no baseline
		 * snapshot is available yet (first call always returns null).
		 *
		 * Expected snapshot shape (output of native-stats-normalizer):
		 * {
		 *   timestamp: number,          // ms, epoch
		 *   audio?: {
		 *     packetsLost: number,      // cumulative
		 *     packetsReceived: number,  // cumulative (= packetsSent for uplink — see normalizer)
		 *     rtt: number,              // ms
		 *     jitter: number,           // ms
		 *   },
		 *   video?: {
		 *     packetsLost: number,
		 *     packetsReceived: number,  // cumulative (= packetsSent for uplink — see normalizer)
		 *     rtt: number,
		 *     jitter: number,
		 *     freezeCount?: number,
		 *     freezeDurationMs?: number,
		 *     framesDecoded?: number,
		 *   },
		 * }
		 *
		 * @param {object} snapshot
		 * @returns {object|null} ReportStats payload or null
		 */
		collect(snapshot)
		{
			if (!snapshot || typeof snapshot !== 'object')
			{
				return null;
			}

			const now = safeNum(snapshot, 'timestamp', Date.now());

			if (!this._prevSnapshot)
			{
				// First sample — save baseline, nothing to delta yet.
				this._prevSnapshot = snapshot;
				this._prevTimestamp = now;

				return null;
			}

			const intervalMs = now - this._prevTimestamp;

			if (intervalMs <= 0)
			{
				// Clock skew or duplicate event — skip.
				return null;
			}

			const prev = this._prevSnapshot;
			const report = this._buildReport(snapshot, prev, intervalMs);

			this._prevSnapshot = snapshot;
			this._prevTimestamp = now;
			this._lastReport = report;

			return report;
		}

		/**
		 * Constructs the ReportStats wire payload (API-01).
		 *
		 * @private
		 * @param {object} cur  Current snapshot
		 * @param {object} prev Previous snapshot
		 * @param {number} intervalMs
		 * @returns {object}
		 */
		_buildReport(cur, prev, intervalMs)
		{
			const report = { intervalMs };

			// --- Audio ---
			const ca = cur.audio || {};
			const pa = prev.audio || {};

			report.audio = {
				packetsLost: positiveDelta(safeNum(ca, 'packetsLost'), safeNum(pa, 'packetsLost')),
				packetsReceived: positiveDelta(safeNum(ca, 'packetsReceived'), safeNum(pa, 'packetsReceived')),
				rtt: safeNum(ca, 'rtt'),
				jitter: safeNum(ca, 'jitter'),
			};

			// --- Video ---
			const cv = cur.video || {};
			const pv = prev.video || {};

			// Cumulative video counters are per RTP stream. The normalizer re-picks the
			// active simulcast layer each tick, so when the layer switches cur/prev belong
			// to different streams — delta'ing them yields garbage (zeroed or inflated
			// loss/packets) that can falsely move the participant's server QoS. On a switch
			// re-baseline: emit zero cumulative deltas this interval; the next tick deltas
			// against the same layer. Instantaneous rtt/jitter are read from cur regardless.
			const curLayerId = (cv.trackId === undefined) ? null : cv.trackId;
			const prevLayerId = (pv.trackId === undefined) ? null : pv.trackId;
			const layerSwitched = curLayerId !== prevLayerId;
			const videoDelta = (key) => (
				layerSwitched ? 0 : positiveDelta(safeNum(cv, key), safeNum(pv, key))
			);

			const videoStats = {
				packetsLost: videoDelta('packetsLost'),
				packetsReceived: videoDelta('packetsReceived'),
				rtt: safeNum(cv, 'rtt'),
				jitter: safeNum(cv, 'jitter'),
			};

			// Receive-side metrics: include only when present in the current
			// snapshot (sender does not have local freeze data, AC-019).
			if (typeof cv.freezeCount === 'number')
			{
				videoStats.freezeCount = videoDelta('freezeCount');
			}

			if (typeof cv.freezeDurationMs === 'number')
			{
				videoStats.freezeDurationMs = videoDelta('freezeDurationMs');
			}

			if (typeof cv.framesDecoded === 'number')
			{
				videoStats.framesDecoded = videoDelta('framesDecoded');
			}

			// Quality limitation (API-01 wire field `qualityLimitation`, values
			// none/cpu/bandwidth). The normalizer stores the native reason under
			// `qualityLimitationReason`; forward it so the server can raise cpu/bandwidth
			// state for other participants (local diagnostic alone is not enough — without
			// this the limitation is visible only to the local user). Encode metrics stay
			// desktop-only (AC-019).
			if (typeof cv.qualityLimitationReason === 'string')
			{
				// Wire contract allows only none|cpu|bandwidth; WebRTC may report
				// 'other', so normalize any value outside the contract to 'none'.
				const reason = cv.qualityLimitationReason;
				videoStats.qualityLimitation = (reason === 'cpu' || reason === 'bandwidth') ? reason : 'none';
			}

			report.video = videoStats;

			return report;
		}
	}

	module.exports = { QoSCollector };
});

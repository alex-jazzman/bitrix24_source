/**
 * @module call/calls/qos/native-stats-normalizer
 *
 * Normalises the raw native WebRTC stats object returned by
 * `call.getPeerConnectionStats()` (group call) or
 * `call.peerConnection.getStats()` (1-on-1 call) into the flat snapshot
 * format expected by QoSCollector.collect().
 *
 * Expected collector snapshot shape:
 * {
 *   timestamp: number,           // ms since epoch
 *   audio: {
 *     packetsLost:     number,   // cumulative
 *     packetsReceived: number,   // cumulative delivered (= packetsSent - packetsLost for uplink — see note below)
 *     rtt:             number,   // ms
 *     jitter:          number,   // ms
 *     lossPercent:     number,   // pre-averaged loss % [0..100] from native (averagePacketLoss)
 *   },
 *   video: {
 *     packetsLost:     number,
 *     packetsReceived: number,   // cumulative delivered (= packetsSent - packetsLost for uplink — see note below)
 *     rtt:             number,   // ms
 *     jitter:          number,   // ms
 *     lossPercent:     number,   // pre-averaged loss % [0..100] from native (averagePacketLoss)
 *     qualityLimitationReason?: string,
 *     trackId:         string|null, // stable id of the selected layer (see NOTE below)
 *   },
 * }
 *
 * NOTE — loss% denominator for uplink tracks:
 *   The collector (and the backend) compute loss% as
 *   packetsLost/(packetsLost+packetsReceived). For an outbound (sender) track
 *   packetsSent already counts lost packets, so the delivered count is
 *   packetsSent - packetsLost. We put that into the `packetsReceived` field so
 *   the arithmetic resolves to loss% = packetsLost / packetsSent (parity with
 *   the web collector and Util.calcLocalPacketsLost).
 *
 * NOTE — pre-averaged loss% (lossPercent):
 *   Native sender tracks expose `averagePacketLoss` and `packetLoss` as a fraction
 *   [0..1] (see the live-Android fixture in testing/tests/calls/monitoring), smoothed
 *   by the native engine over a sliding window; extractLossPercent scales them to %.
 *   The local diagnostic uses `lossPercent` directly when present, skipping the
 *   noisy per-interval delta calculation.  The wire fields (packetsLost /
 *   packetsReceived) are still populated for QoSCollector → ReportStats → backend.
 *
 * NOTE — active simulcast video layer selection:
 *   Group calls may carry multiple video tracks per simulcast rid ('q', 'h', 'f').
 *   We pick the ACTIVE layer with the highest resolution: kind='video' AND
 *   packetsSent>0 AND bitrate>0, then max(frameWidth*frameHeight).
 *   Falls back to the first video track when no active layer is found.
 */
jn.define('call/calls/qos/native-stats-normalizer', (require, exports, module) => {

	const MS_PER_SECOND = 1000;

	/**
	 * Safely reads a finite numeric property from an object.
	 *
	 * @param {object|null|undefined} obj
	 * @param {string} key
	 * @param {number} [fallback=0]
	 * @returns {number}
	 */
	function safeNum(obj, key, fallback = 0)
	{
		if (!obj || typeof obj[key] !== 'number' || !isFinite(obj[key]))
		{
			return fallback;
		}

		return obj[key];
	}

	/**
	 * Reads the first finite numeric value from a list of (obj, key) pairs.
	 * Returns `fallback` when none are found.
	 *
	 * @param {Array<[object|null|undefined, string]>} candidates
	 * @param {number} [fallback=0]
	 * @returns {number}
	 */
	function firstNum(candidates, fallback = 0)
	{
		for (const [obj, key] of candidates)
		{
			if (obj && typeof obj[key] === 'number' && isFinite(obj[key]))
			{
				return obj[key];
			}
		}

		return fallback;
	}

	/**
	 * Returns the first defined, non-null value (number or string) from a list of
	 * (obj, key) pairs, or undefined when none are present.
	 *
	 * @param {Array<[object|null|undefined, string]>} candidates
	 * @returns {number|string|undefined}
	 */
	function firstDefined(candidates)
	{
		for (const [obj, key] of candidates)
		{
			if (obj && obj[key] !== undefined && obj[key] !== null)
			{
				return obj[key];
			}
		}

		return undefined;
	}

	/**
	 * Derives a stable identifier for the selected video layer.
	 *
	 * Cumulative video counters (packetsLost/packetsSent/...) are per RTP stream.
	 * When the active simulcast layer changes between ticks the collector must not
	 * delta counters across two different streams, so it keys deltas on this id.
	 * Prefers a real stream identifier (ssrc/rid/trackIdentifier/id); falls back to
	 * a resolution signature that still separates simulcast layers (q/h/f) when the
	 * native stats expose none.
	 *
	 * @param {object|null} track
	 * @returns {string|null}
	 */
	function videoLayerId(track)
	{
		if (!track)
		{
			return null;
		}

		const explicit = firstDefined([
			[track, 'ssrc'],
			[track, 'rid'],
			[track, 'trackIdentifier'],
			[track, 'id'],
		]);
		if (explicit !== undefined)
		{
			return String(explicit);
		}

		const width  = safeNum(track, 'frameWidth');
		const height = safeNum(track, 'frameHeight');

		return `res:${width}x${height}`;
	}

	/**
	 * Extracts RTT in milliseconds from a sender track and/or peerConnectionStats.
	 * Native values are in seconds; result is converted to ms.
	 *
	 * @param {object|null} track   Sender track stats object
	 * @param {object|null} pcStats peerConnectionStats object
	 * @returns {number} RTT in ms
	 */
	function extractRttMs(track, pcStats)
	{
		// Prefer per-track RTT (most recent), fall back to averaged, then to PC-level.
		const rttSec = firstNum([
			[track, 'roundTripTime'],
			[track, 'averageRtt'],
			[pcStats, 'currentRoundTripTime'],
		], 0);

		return rttSec * MS_PER_SECOND;
	}

	/**
	 * Extracts jitter in milliseconds from a track.
	 * Native values are in seconds; result is converted to ms.
	 *
	 * @param {object|null} track
	 * @returns {number} Jitter in ms
	 */
	function extractJitterMs(track)
	{
		const jitterSec = firstNum([
			[track, 'jitter'],
			[track, 'averageJitter'],
		], 0);

		return jitterSec * MS_PER_SECOND;
	}

	/**
	 * Returns true when a track is an outbound (sender) track.
	 * Outbound tracks have `packetsSent` and no `packetsReceived`.
	 *
	 * @param {object} track
	 * @returns {boolean}
	 */
	function isOutboundTrack(track)
	{
		return typeof track.packetsSent === 'number' && typeof track.packetsReceived !== 'number';
	}

	/**
	 * Extracts the pre-averaged packet-loss percentage from a native sender track.
	 *
	 * Native fields `averagePacketLoss` and `packetLoss` are a fraction [0..1]
	 * (confirmed by the live-Android track fixture in testing/tests/calls/monitoring).
	 * Returns the value multiplied by 100 so the result is in percent [0..100].
	 * Returns undefined when neither field is present, allowing the diagnostic
	 * to fall back to the legacy delta-based calculation.
	 *
	 * @param {object|null} track
	 * @returns {number|undefined} Loss percentage [0..100] or undefined
	 */
	function extractLossPercent(track)
	{
		if (!track)
		{
			return undefined;
		}

		// Prefer averagePacketLoss (smoothed), then instantaneous packetLoss.
		// Use explicit loop instead of firstNum() to support a null sentinel.
		const candidates = [
			[track, 'averagePacketLoss'],
			[track, 'packetLoss'],
		];
		let raw = null;
		for (const [obj, key] of candidates)
		{
			if (obj && typeof obj[key] === 'number' && isFinite(obj[key]))
			{
				raw = obj[key];
				break;
			}
		}

		if (raw === null)
		{
			return undefined;
		}

		// Native value is a fraction [0..1] (confirmed by the live-Android fixture in
		// testing/tests/calls/monitoring); scale to percent for the diagnostic's pct
		// thresholds, then clamp to [0..100].
		return Math.max(0, Math.min(100, raw * 100));
	}

	/**
	 * Builds a per-kind stats entry for audio or video from a sender track.
	 *
	 * @param {object|null} track   Sender track (outbound)
	 * @param {object|null} pcStats peerConnectionStats
	 * @returns {object}
	 */
	function buildKindStats(track, pcStats)
	{
		if (!track)
		{
			return {
				packetsLost: 0,
				packetsReceived: 0,
				rtt: 0,
				jitter: 0,
			};
		}

		// See module NOTE: packetsSent already counts lost packets, so wire
		// packetsReceived (delivered) is sent - lost; loss% then resolves to
		// packetsLost / packetsSent instead of double-counting lost.
		const packetsLost = safeNum(track, 'packetsLost');
		const stats = {
			packetsLost,
			packetsReceived: Math.max(0, safeNum(track, 'packetsSent') - packetsLost),
			rtt: extractRttMs(track, pcStats),
			jitter: extractJitterMs(track),
		};

		// Pre-averaged loss percent from native engine (averagePacketLoss / packetLoss).
		// Present when the native track exposes smoothed loss fields; undefined otherwise.
		// The local diagnostic uses this directly, skipping the noisy delta calculation.
		const lossPercent = extractLossPercent(track);
		if (lossPercent !== undefined)
		{
			stats.lossPercent = lossPercent;
		}

		// Carry through qualityLimitationReason for the video sender if present.
		if (track.qualityLimitationReason !== undefined)
		{
			stats.qualityLimitationReason = track.qualityLimitationReason;
		}

		return stats;
	}

	/**
	 * Finds the audio sender track inside an array of track stats.
	 *
	 * For 1-on-1 calls the raw object has a flat `trackStats[]` that contains
	 * both outbound and inbound tracks for all kinds.
	 *
	 * @param {Array} trackStats  Flat array of track stats entries
	 * @returns {object|null} First outbound audio track, or null
	 */
	function findAudioSenderTrack(trackStats)
	{
		if (!Array.isArray(trackStats))
		{
			return null;
		}

		for (const track of trackStats)
		{
			if (track && track.kind === 'audio' && isOutboundTrack(track))
			{
				return track;
			}
		}

		return null;
	}

	/**
	 * Finds the best active video sender track inside an array of track stats.
	 *
	 * For simulcast group calls there may be multiple video tracks per simulcast
	 * layer (rid: 'q', 'h', 'f').  We pick the ACTIVE layer with the highest
	 * resolution: kind='video' AND packetsSent>0 AND bitrate>0, choosing the one
	 * with the largest frameWidth*frameHeight product.
	 * Falls back to the first outbound video track when no active layer is found.
	 *
	 * @param {Array} trackStats  Flat array of track stats entries
	 * @returns {object|null} Best outbound video track, or null
	 */
	function findVideoSenderTrack(trackStats)
	{
		if (!Array.isArray(trackStats))
		{
			return null;
		}

		let bestActive = null;
		let bestActivePixels = -1;
		let firstVideo = null;

		for (const track of trackStats)
		{
			if (!track || track.kind !== 'video' || !isOutboundTrack(track))
			{
				continue;
			}

			if (firstVideo === null)
			{
				firstVideo = track;
			}

			const sent = safeNum(track, 'packetsSent');
			const bitrate = safeNum(track, 'bitrate');

			if (sent > 0 && bitrate > 0)
			{
				const pixels = safeNum(track, 'frameWidth') * safeNum(track, 'frameHeight');
				if (pixels > bestActivePixels)
				{
					bestActivePixels = pixels;
					bestActive = track;
				}
			}
		}

		return bestActive !== null ? bestActive : firstVideo;
	}

	/**
	 * @deprecated Use findAudioSenderTrack / findVideoSenderTrack instead.
	 *
	 * Retained for reference; no longer called internally.
	 *
	 * Finds sender tracks by `kind` inside an array of track stats.
	 *
	 * For 1-on-1 calls the raw object has a flat `trackStats[]` that contains
	 * both outbound and inbound tracks for all kinds.
	 *
	 * @param {Array} trackStats  Flat array of track stats entries
	 * @param {string} kind       'audio' or 'video'
	 * @returns {object|null} First outbound track of the requested kind, or null
	 */
	function findSenderTrack(trackStats, kind)
	{
		if (!Array.isArray(trackStats))
		{
			return null;
		}

		for (const track of trackStats)
		{
			if (track && track.kind === kind && isOutboundTrack(track))
			{
				return track;
			}
		}

		return null;
	}

	/**
	 * Derives the snapshot timestamp in ms.
	 * Prefers `timestampUs` (microseconds) if available, falls back to Date.now().
	 *
	 * @param {object|null} track Any track from the stats snapshot
	 * @returns {number} Timestamp in ms
	 */
	function extractTimestampMs(track)
	{
		if (track && typeof track.timestampUs === 'number' && isFinite(track.timestampUs))
		{
			return track.timestampUs / 1000;
		}

		return Date.now();
	}

	/**
	 * Normalises the raw native stats from a GROUP call.
	 *
	 * Group call format:
	 * {
	 *   SENDER: { peerConnectionStats: {...}, trackStats: [...] },
	 *   RECEIVER: { peerConnectionStats: {...}, trackStats: [...] },
	 * }
	 *
	 * We take SENDER trackStats to represent our uplink quality (mirrors web).
	 *
	 * @param {object} raw
	 * @returns {object|null} Normalised snapshot or null if unusable
	 */
	function normaliseGroupStats(raw)
	{
		const sender = raw.SENDER;
		if (!sender || !Array.isArray(sender.trackStats))
		{
			return null;
		}

		const pcStats = sender.peerConnectionStats || null;
		const audioTrack = findAudioSenderTrack(sender.trackStats);
		// For group/simulcast calls pick the active video layer with highest resolution.
		const videoTrack = findVideoSenderTrack(sender.trackStats);

		const refTrack = audioTrack || videoTrack;

		const video = buildKindStats(videoTrack, pcStats);
		video.trackId = videoLayerId(videoTrack);

		return {
			timestamp: extractTimestampMs(refTrack),
			audio: buildKindStats(audioTrack, pcStats),
			video,
		};
	}

	/**
	 * Normalises the raw native stats from a 1-ON-1 call.
	 *
	 * 1-on-1 call format (from peerConnection.getStats()):
	 * {
	 *   peerConnectionStats: {...},
	 *   trackStats: [...],   // mixed inbound+outbound, both directions in one array
	 * }
	 *
	 * We select only the outbound (sender) tracks per kind.
	 *
	 * @param {object} raw
	 * @returns {object|null} Normalised snapshot or null if unusable
	 */
	function normaliseP2PStats(raw)
	{
		if (!Array.isArray(raw.trackStats))
		{
			return null;
		}

		const pcStats = raw.peerConnectionStats || null;
		const audioTrack = findAudioSenderTrack(raw.trackStats);
		// For 1-on-1 calls pick the first outbound video track (no simulcast layers).
		const videoTrack = findVideoSenderTrack(raw.trackStats);

		const refTrack = audioTrack || videoTrack;

		const video = buildKindStats(videoTrack, pcStats);
		video.trackId = videoLayerId(videoTrack);

		return {
			timestamp: extractTimestampMs(refTrack),
			audio: buildKindStats(audioTrack, pcStats),
			video,
		};
	}

	/**
	 * Normalises the raw native stats object returned by either
	 * `getPeerConnectionStats()` (group) or `peerConnection.getStats()` (1-on-1)
	 * into the flat snapshot format consumed by QoSCollector.
	 *
	 * Detection heuristic:
	 *   - If the object has a `SENDER` key → group call layout.
	 *   - Otherwise treat as 1-on-1 layout (flat `trackStats` array).
	 *
	 * Returns null when the raw object is structurally unusable or empty.
	 *
	 * @param {object} raw
	 * @returns {object|null}
	 */
	function normaliseNativeStats(raw)
	{
		if (!raw || typeof raw !== 'object')
		{
			return null;
		}

		if (raw.SENDER !== undefined)
		{
			return normaliseGroupStats(raw);
		}

		return normaliseP2PStats(raw);
	}

	module.exports = { normaliseNativeStats };
});

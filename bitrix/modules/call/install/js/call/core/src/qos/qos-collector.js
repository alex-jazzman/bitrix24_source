// @flow
import { isQoSEnabled } from './qos-config';
import { MediaStreamsKinds } from '../sdk/const';

// ─── Wire contract field names (NORMATIVE — matches backend SDD API-01 / DTO-01) ──
// Outbound stream keys (top-level keys of ReportStats payload):
const CONTRACT_AUDIO = 'audio';              // outbound audio stream
const CONTRACT_VIDEO = 'video';              // outbound video stream

// Common per-stream wire fields:
const CONTRACT_PACKETS_LOST     = 'packetsLost';       // Δ packets lost
const CONTRACT_PACKETS_RECEIVED = 'packetsReceived';   // Δ packets delivered on our uplink (sent - lost)
const CONTRACT_RTT              = 'rtt';               // round-trip time, ms
const CONTRACT_JITTER           = 'jitter';            // jitter, ms

// Video-only wire fields:
const CONTRACT_FREEZE_COUNT         = 'freezeCount';         // Δ freeze events
const CONTRACT_FREEZE_DURATION_MS   = 'freezeDurationMs';    // Δ freeze duration, ms
const CONTRACT_FRAMES_DECODED       = 'framesDecoded';       // Δ frames decoded
const CONTRACT_QUALITY_LIMITATION   = 'qualityLimitation';   // 'none'|'cpu'|'bandwidth'
const CONTRACT_ENCODE_TIME_MS       = 'encodeTimeMs';        // Δ encode time, ms (optional)
const CONTRACT_FRAMES_ENCODED       = 'framesEncoded';       // Δ frames encoded (optional)

// Top-level wire field for the interval duration:
const CONTRACT_INTERVAL_MS = 'intervalMs';             // measurement interval length, ms

// QoSState fields (received from server) — NORMATIVE (DTO-01):
export const CONTRACT_QOS_STATE_KEY                    = 'qosState';
export const CONTRACT_QOS_STATE_FIELD_PARTICIPANT_ID   = 'participantId';
export const CONTRACT_QOS_STATE_FIELD_STATE            = 'state';   // 'neutral'|'medium'|'bad'
export const CONTRACT_QOS_STATE_FIELD_REASON           = 'reason';  // 'none'|'network'|'loss'|'cpu'|'bandwidth'
export const CONTRACT_QOS_STATE_FIELD_NOTIFY           = 'notify';  // bool — server-throttled red notification flag

// WS signal key for sending stats to server (NORMATIVE):
export const CONTRACT_REPORT_STATS_SIGNAL_KEY = 'reportStats';

// ─── end contract ────────────────────────────────────────────────────────────

// Severity ranking for qualityLimitationReason, used when aggregating multiple
// outbound-rtp reports of the same kind (e.g. camera + screen share): the worst
// (highest-ranked) reason wins.
const QUALITY_LIMITATION_RANK = { none: 0, other: 1, bandwidth: 2, cpu: 3 };

function worstQualityLimitation(current: string, next: string): string
{
	const cur = current || 'none';
	const nxt = next || 'none';
	const curRank = QUALITY_LIMITATION_RANK[cur] ?? 0;
	const nxtRank = QUALITY_LIMITATION_RANK[nxt] ?? 0;

	return nxtRank > curRank ? nxt : cur;
}

// The wire contract allows only none|cpu|bandwidth. WebRTC may also report
// 'other' (kept in the aggregate for local ranking), so map any value outside
// the contract to 'none' before serialization.
const WIRE_QUALITY_LIMITATION = { none: true, cpu: true, bandwidth: true };

function toWireQualityLimitation(value: string): string
{
	return WIRE_QUALITY_LIMITATION[value] === true ? value : 'none';
}

/**
 * QoS metric collector.
 *
 * Collects per-tick metric deltas from already-processed stats reports produced
 * by Call#processPublisherStats and Call#processSubscriberStats.
 *
 * Does NOT duplicate any existing stat collection — reads only the enriched
 * report entries that Call has already computed.
 *
 * Usage (from Call#processStats):
 *   const { payload, diagnostics } = this.#qosCollector?.collectStats(processedStats) ?? {};
 *   if (payload) { this.#sendSignal({ reportStats: payload }, mediaServerId); }
 *   if (diagnostics) { this.#qosLocalDiagnostic?.diagnose(diagnostics); }
 */
export class QoSCollector
{
	// Per-report-id snapshots for computing outbound deltas.
	#prevOutboundSnapshots: { [reportId: string]: any } = {};

	// (Inbound snapshots are no longer part of the wire payload; kept for
	//  diagnostics computed from subscriber stats in future phases.)

	/**
	 * Compute a split { payload, diagnostics } from one stats-tick's processed data.
	 *
	 * @param {Object} processedStats - { publisher: Array, subscriber: Array }
	 * @returns {{ payload: Object|null, diagnostics: Object|null }}
	 *   payload    — wire-ready ReportStats matching backend API-01 (outbound only).
	 *   diagnostics — client-only fields consumed by QoSLocalDiagnostic.diagnose().
	 */
	collectStats(processedStats: any): { payload: Object | null, diagnostics: Object | null }
	{
		if (!isQoSEnabled())
		{
			return { payload: null, diagnostics: null };
		}

		// Collect outbound metrics from publisher stats.
		// The result object has { payloadAudio, payloadVideo, diagAudio, diagVideo }.
		const outbound = processedStats.publisher
			? this.#collectOutbound(processedStats.publisher)
			: { payloadAudio: null, payloadVideo: null, diagAudio: null, diagVideo: null };

		// Build the wire payload (ReportStats per API-01).
		// intervalMs is computed inside #collectOutbound; carried on the outbound result.
		const hasStream = outbound.payloadAudio || outbound.payloadVideo;
		const payload = hasStream
			? {
				[CONTRACT_INTERVAL_MS]: outbound.intervalMs,
				...(outbound.payloadAudio ? { [CONTRACT_AUDIO]: outbound.payloadAudio } : {}),
				...(outbound.payloadVideo ? { [CONTRACT_VIDEO]: outbound.payloadVideo } : {}),
			}
			: null;

		// Build diagnostics (client-only; consumed by QoSLocalDiagnostic).
		const hasDiag = outbound.diagAudio || outbound.diagVideo;
		const diagnostics = hasDiag
			? {
				...(outbound.diagAudio ? { audio: outbound.diagAudio } : {}),
				...(outbound.diagVideo ? { video: outbound.diagVideo } : {}),
			}
			: null;

		return { payload, diagnostics };
	}

	/**
	 * Reset all accumulated snapshots (call on disconnect/reconnect).
	 */
	reset(): void
	{
		this.#prevOutboundSnapshots = {};
	}

	// ─── private ─────────────────────────────────────────────────────────────

	/**
	 * Extract outbound audio/video metrics from publisher stats entries.
	 *
	 * Returns both wire-payload fields and diagnostic-only fields for each stream.
	 * Snapshot is updated ONCE per call (single tick boundary).
	 */
	#collectOutbound(publisherStats: any[]): {
		payloadAudio: Object | null,
		payloadVideo: Object | null,
		diagAudio: Object | null,
		diagVideo: Object | null,
		intervalMs: number,
	}
	{
		const outboundById: { [id: string]: any }          = {};
		const remoteInboundByLocalId: { [id: string]: any } = {};

		publisherStats.forEach((report) =>
		{
			if (report.type === 'outbound-rtp')
			{
				outboundById[report.id] = report;
			}
			else if (report.type === 'remote-inbound-rtp')
			{
				remoteInboundByLocalId[report.localId] = report;
			}
		});

		let payloadAudio: any = null;
		let payloadVideo: any = null;
		let diagAudio: any    = null;
		let diagVideo: any    = null;
		let intervalMs: number = 3000; // fallback interval

		// Per-kind accumulators. Several outbound-rtp reports of the same kind
		// (camera + screen share, microphone + screen audio) are aggregated instead
		// of overwritten, so no track is silently dropped from the report:
		//  - packet counters are summed (interval totals across tracks);
		//  - rtt/jitter take the worst (max) across tracks;
		//  - encodeTime/framesEncoded are summed;
		//  - qualityLimitation/ratios take the worst.
		let audioAcc: any = null;
		let videoAcc: any = null;

		// Snapshots to write at the end of this tick (updated once per tick).
		const nextSnapshots: { [id: string]: any } = {};

		Object.keys(outboundById).forEach((reportId) =>
		{
			const outbound      = outboundById[reportId];
			const remoteInbound = remoteInboundByLocalId[reportId] || null;
			const hasPrev       = Object.prototype.hasOwnProperty.call(this.#prevOutboundSnapshots, reportId);
			const prev          = hasPrev ? this.#prevOutboundSnapshots[reportId] : {};

			// ── Interval calculation ──────────────────────────────────────────
			const now      = Date.now();
			const prevNow  = prev.timestamp || 0;
			// Real interval between snapshots in ms; fallback to 3000 ms on first tick.
			const tickIntervalMs = prevNow > 0 ? Math.max(now - prevNow, 1) : 3000;
			// Only a report that actually emits deltas this tick may set the payload
			// interval. A first snapshot (hasPrev === false) is baseline-only and its
			// 3000 ms fallback must not overwrite the real interval of the tracks that do
			// emit — otherwise their rates would be computed against a wrong duration.
			if (hasPrev)
			{
				intervalMs = tickIntervalMs; // use last computed (single tick dominates)
			}

			// ── Cumulative → delta ────────────────────────────────────────────
			// Packets sent delta (used as "packetsReceived" by the server — these are our outbound).
			const packetsSentDelta = Math.max(0, (outbound.packetsSent || 0) - (prev.packetsSent || 0));

			// Packets-lost delta. Prefer computing it from the cumulative
			// remote-inbound-rtp counter with our own snapshot: Call#processPublisherStats
			// attaches packetsLostData to the outbound report only when the remote-inbound
			// report is processed first, so relying on it makes loss order-dependent and it
			// can be silently missing (reported as 0). Fall back to the pre-computed
			// packetsLostData when no remote-inbound report is available this tick.
			const lostCumulative = (remoteInbound && typeof remoteInbound.packetsLost === 'number')
				? Math.max(0, remoteInbound.packetsLost)
				: null;
			// After a remote-inbound gap the stored cumulative is null. Re-baseline to the
			// returned counter (emit 0 this tick) instead of delta'ing across the gap: the
			// multi-interval delta would overlap the per-tick fallback already reported in the
			// gap and inflate loss against a single-interval packetsReceived denominator.
			const prevLostCumulative = (typeof prev.packetsLostCumulative === 'number')
				? prev.packetsLostCumulative
				: null;
			const packetsLostDelta = (lostCumulative !== null)
				? (prevLostCumulative !== null ? Math.max(0, lostCumulative - prevLostCumulative) : 0)
				: Math.max(0, outbound.packetsLostData?.currentPacketsLost || 0);

			// Total encode time delta (cumulative seconds → delta seconds).
			const totalEncodeTimeDelta = Math.max(0, (outbound.totalEncodeTime || 0) - (prev.totalEncodeTime || 0));

			// Frames encoded delta (cumulative → delta).
			const framesEncodedDelta = Math.max(0, (outbound.framesEncoded || 0) - (prev.framesEncoded || 0));

			// ── Instantaneous metrics ─────────────────────────────────────────
			// RTT: remote-inbound-rtp.roundTripTime is in seconds → convert to ms.
			const rttMs     = remoteInbound ? (remoteInbound.roundTripTime || 0) * 1000 : 0;
			// Jitter: remote-inbound-rtp.jitter is in seconds → convert to ms.
			const jitterMs  = remoteInbound ? (remoteInbound.jitter || 0) * 1000 : 0;

			// qualityLimitation: instantaneous reason from outbound-rtp.
			const qualityLimitationReason = outbound.qualityLimitationReason || 'none';

			// ── Quality limitation duration ratios (video diagnostics only) ───
			// qualityLimitationDurations is cumulative seconds per category.
			const qld     = outbound.qualityLimitationDurations || null;
			const prevQld = prev.qualityLimitationDurations || null;
			const intervalSec = tickIntervalMs / 1000;

			let bandwidthRatio = 0;
			let cpuRatio       = 0;
			if (qld)
			{
				const dBandwidth = Math.max(0, (qld.bandwidth || 0) - (prevQld ? (prevQld.bandwidth || 0) : 0));
				const dCpu       = Math.max(0, (qld.cpu || 0) - (prevQld ? (prevQld.cpu || 0) : 0));
				bandwidthRatio   = Math.min(dBandwidth / Math.max(intervalSec, 0.001), 1);
				cpuRatio         = Math.min(dCpu / Math.max(intervalSec, 0.001), 1);
			}

			// Loss percent is computed per-kind after the loop from the aggregated
			// packet totals (see audioAcc/videoAcc), so no per-track value is needed here.

			// ── Save snapshot for next tick ───────────────────────────────────
			// One write per tick — cumulative fields + timestamp.
			nextSnapshots[reportId] = {
				packetsSent:       outbound.packetsSent || 0,
				// Store the cumulative lost counter when present, or null to mark a
				// remote-inbound gap so the next tick re-baselines instead of delta'ing
				// across it.
				packetsLostCumulative: (lostCumulative !== null) ? lostCumulative : null,
				totalEncodeTime:   outbound.totalEncodeTime || 0,
				framesEncoded:     outbound.framesEncoded || 0,
				qualityLimitationDurations: qld
					? { bandwidth: qld.bandwidth || 0, cpu: qld.cpu || 0, none: qld.none || 0, other: qld.other || 0 }
					: null,
				timestamp: now,
			};

			// First snapshot for this report ID (or after reset / new report ID):
			// store the baseline only, never emit it. Its cumulative counters would
			// otherwise be sent whole as a delta over the fallback interval and spike
			// the server-side QoS. The next tick deltas against this baseline
			// (mirrors the mobile collector, which returns null on the first sample).
			if (!hasPrev)
			{
				return;
			}

			// ── Build per-stream objects ──────────────────────────────────────
			const isAudio = outbound.kind === 'audio' || outbound.source === MediaStreamsKinds.Microphone;
			const isVideo = outbound.kind === 'video'
				|| outbound.source === MediaStreamsKinds.Camera
				|| outbound.source === MediaStreamsKinds.Screen;

			if (isAudio)
			{
				if (!audioAcc)
				{
					audioAcc = { packetsLost: 0, packetsSent: 0, rttMs: 0, jitterMs: 0 };
				}
				audioAcc.packetsLost += packetsLostDelta;
				audioAcc.packetsSent += packetsSentDelta;
				audioAcc.rttMs    = Math.max(audioAcc.rttMs, rttMs);
				audioAcc.jitterMs = Math.max(audioAcc.jitterMs, jitterMs);
			}
			else if (isVideo)
			{
				// encodeTimeMs: Δ total encode time in ms (converted from seconds).
				const encodeTimeMsDelta = Math.round(totalEncodeTimeDelta * 1000);

				if (!videoAcc)
				{
					videoAcc = {
						packetsLost: 0, packetsSent: 0, rttMs: 0, jitterMs: 0,
						encodeTimeMs: 0, framesEncoded: 0,
						qualityLimitation: 'none', bandwidthRatio: 0, cpuRatio: 0,
					};
				}
				videoAcc.packetsLost += packetsLostDelta;
				videoAcc.packetsSent += packetsSentDelta;
				videoAcc.rttMs             = Math.max(videoAcc.rttMs, rttMs);
				videoAcc.jitterMs          = Math.max(videoAcc.jitterMs, jitterMs);
				videoAcc.encodeTimeMs     += encodeTimeMsDelta;
				videoAcc.framesEncoded    += framesEncodedDelta;
				videoAcc.qualityLimitation = worstQualityLimitation(videoAcc.qualityLimitation, qualityLimitationReason);
				videoAcc.bandwidthRatio    = Math.max(videoAcc.bandwidthRatio, bandwidthRatio);
				videoAcc.cpuRatio          = Math.max(videoAcc.cpuRatio, cpuRatio);
			}
		});

		// ── Build per-kind payload/diagnostics from the aggregated accumulators ──
		if (audioAcc)
		{
			// Wire payload (API-01). packetsSent already counts every RTP packet put on
			// the wire, lost ones included (same basis as Util.calcLocalPacketsLost, which
			// divides by packetsSent). The wire field is packetsReceived — delivered
			// packets — so send sent - lost; the backend's lost / (lost + received) then
			// equals lost / sent instead of double-counting lost in the denominator.
			payloadAudio = {
				[CONTRACT_PACKETS_LOST]:     audioAcc.packetsLost,
				[CONTRACT_PACKETS_RECEIVED]: Math.max(0, audioAcc.packetsSent - audioAcc.packetsLost),
				[CONTRACT_RTT]:              audioAcc.rttMs,
				[CONTRACT_JITTER]:           audioAcc.jitterMs,
			};

			// Diagnostic fields (client-only): loss over packets sent (lost / sent).
			diagAudio = {
				lossPercent: audioAcc.packetsSent > 0
					? Math.round((audioAcc.packetsLost / audioAcc.packetsSent) * 100)
					: 0,
				rtt:    audioAcc.rttMs,
				jitter: audioAcc.jitterMs,
			};
		}

		if (videoAcc)
		{
			// freezeCount / freezeDurationMs / framesDecoded are receive-side metrics
			// (freezes and decoding happen on the receiver). They are N/A for the
			// sender's own outbound report, so we omit them entirely (backend confirmed
			// the sender may skip them; AC-019 - missing field = no escalation by it).
			// Wire payload (API-01, outbound video: sender-relevant fields only):
			// packetsReceived carries delivered packets (sent - lost); see payloadAudio.
			payloadVideo = {
				[CONTRACT_PACKETS_LOST]:       videoAcc.packetsLost,
				[CONTRACT_PACKETS_RECEIVED]:   Math.max(0, videoAcc.packetsSent - videoAcc.packetsLost),
				[CONTRACT_RTT]:                videoAcc.rttMs,
				[CONTRACT_JITTER]:             videoAcc.jitterMs,
				[CONTRACT_QUALITY_LIMITATION]: toWireQualityLimitation(videoAcc.qualityLimitation),
				[CONTRACT_ENCODE_TIME_MS]:     videoAcc.encodeTimeMs,
				[CONTRACT_FRAMES_ENCODED]:     videoAcc.framesEncoded,
			};

			// Diagnostic fields (client-only): loss over packets sent (lost / sent).
			diagVideo = {
				lossPercent: videoAcc.packetsSent > 0
					? Math.round((videoAcc.packetsLost / videoAcc.packetsSent) * 100)
					: 0,
				rtt:               videoAcc.rttMs,
				jitter:            videoAcc.jitterMs,
				freezeCount:       0,
				framesDecoded:     0,
				qualityLimitation: videoAcc.qualityLimitation,
				bandwidthRatio:    videoAcc.bandwidthRatio,
				cpuRatio:          videoAcc.cpuRatio,
			};
		}

		// Commit all snapshot updates at once (single write per tick).
		Object.assign(this.#prevOutboundSnapshots, nextSnapshots);

		return { payloadAudio, payloadVideo, diagAudio, diagVideo, intervalMs };
	}
}

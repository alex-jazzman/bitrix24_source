// @flow
import { isQoSEnabled } from './qos-config';

/**
 * Default diagnostic thresholds (calibratable — see Q-2).
 * All values are documented with their units.
 *
 * RTT, jitter — milliseconds.
 * Loss — percent (0–100 integer, as produced by QoSCollector).
 * freezeCount — absolute count per stats tick.
 */
export const DEFAULT_DIAGNOSTIC_CONFIG = {
	// Round-trip time thresholds (ms)
	rttMediumMs:  150,
	rttBadMs:     300,

	// Packet-loss thresholds (%)
	lossMediumPct: 3,
	lossBadPct:    10,

	// Jitter threshold — medium only (ms)
	jitterMediumMs: 50,

	// Video freeze events per tick that trigger medium
	freezeCountMedium: 1,

	// Quality limitation duration ratios (0..1) — Q-2: calibratable thresholds.
	// Fraction of the stats interval spent under encoder bandwidth/cpu throttling.
	// NOTE: limitation (bandwidth or cpu) escalates to 'medium' at most — never to 'bad'.
	// The codec compensates throttling by lowering bitrate, so video remains watchable.
	// Real 'bad' is reserved for actual degradation: high loss / RTT / freezes.
	limitationMediumRatio: 0.5,  // >= 50% of interval under limitation → medium (max)
};

/**
 * QoS state levels — ordered for worst-of comparison.
 * neutral < medium < bad
 */
const STATE_RANK  = { neutral: 0, medium: 1, bad: 2 };
const RANK_STATE  = ['neutral', 'medium', 'bad'];

/**
 * Returns the worse of two QoS state strings.
 * @param {string} a
 * @param {string} b
 * @returns {string}
 */
export function worstState(a: string, b: string): string
{
	const rankA = STATE_RANK[a] ?? 0;
	const rankB = STATE_RANK[b] ?? 0;
	return RANK_STATE[Math.max(rankA, rankB)];
}

/**
 * Local QoS diagnostic for the local participant's own streams.
 *
 * Evaluates outbound (uplink) diagnostic metrics from a single stats tick and
 * returns a local quality assessment.
 *
 * Only own streams are diagnosed here. Remote participants' states come from
 * the server and must NOT be touched.
 *
 * Reason priority (maps to backend DTO-01 reason enum):
 *   'cpu'       — only when qualityLimitationReason === 'cpu' confirmed on video-out.
 *   'bandwidth' — bandwidth quality limitation confirmed on video-out.
 *   'loss'      — high packet loss on audio or video.
 *   'network'   — high RTT / jitter — general network instability.
 *   'none'      — neutral, no issues detected.
 */
export class QoSLocalDiagnostic
{
	#config: Object;

	/**
	 * @param {Object} [config] - Override specific thresholds.
	 *   Merged with DEFAULT_DIAGNOSTIC_CONFIG; unknown keys are ignored.
	 */
	constructor(config: Object = {})
	{
		this.#config = { ...DEFAULT_DIAGNOSTIC_CONFIG, ...config };
	}

	/**
	 * Analyse one stats tick and return a local QoS assessment for the local
	 * participant's own streams.
	 *
	 * @param {Object|null} diagnostics - The diagnostics object produced by QoSCollector
	 *   for the current tick. May be null/empty when no streams are active.
	 *   Shape: { audio?: { lossPercent, rtt, jitter },
	 *            video?: { lossPercent, rtt, jitter, freezeCount, framesDecoded,
	 *                      qualityLimitation, bandwidthRatio, cpuRatio } }
	 * @returns {{ state: string, reason: string }}
	 *   state  is 'neutral'|'medium'|'bad',
	 *   reason is 'none'|'network'|'loss'|'cpu'|'bandwidth'.
	 */
	diagnose(diagnostics: ?Object): { state: string, reason: string }
	{
		if (!isQoSEnabled())
		{
			return { state: 'neutral', reason: 'none' };
		}

		if (!diagnostics)
		{
			return { state: 'neutral', reason: 'none' };
		}

		let state  = 'neutral';
		let reason = 'none';
		const cfg  = this.#config;

		// --- Outbound audio diagnostics ---
		const audioDiag = diagnostics.audio;
		if (audioDiag)
		{
			const { newState, newReason } = this.#evaluateStreamMetrics(audioDiag, cfg);
			state = worstState(state, newState);
			if (newState !== 'neutral')
			{
				reason = newReason;
			}
		}

		// --- Outbound video diagnostics ---
		// Resolve the video stream's own (state, reason) in isolation, then merge it
		// into the aggregate. The reason must follow whichever stream owns the final
		// worst state: video may override the reason only when it escalates to a
		// strictly heavier state; on an equal state the audio reason wins (audio-first
		// priority — audio degradation is the more critical signal in a call).
		const videoDiag = diagnostics.video;
		if (videoDiag)
		{
			const { newState, newReason } = this.#evaluateStreamMetrics(videoDiag, cfg);

			let videoState  = 'neutral';
			let videoReason = 'none';

			// CPU limitation is capped at 'medium' below, so only attribute the reason to
			// 'cpu' when the escalation itself is 'medium'. A 'bad' state driven by
			// loss/RTT must keep its network reason, not be mislabelled as CPU.
			if (newState !== 'neutral')
			{
				videoState  = newState;
				videoReason = (videoDiag.qualityLimitation === 'cpu' && newState === 'medium')
					? 'cpu'
					: newReason;
			}

			// Escalate by quality limitation duration ratios.
			// cpu throttling → 'cpu'; bandwidth throttling → 'bandwidth'.
			// These fire even when loss/RTT/jitter are in normal ranges (encoder adapts
			// bitrate so no packet loss is visible, but the stream is constrained).
			const cpuRatio       = videoDiag.cpuRatio;
			const bandwidthRatio = videoDiag.bandwidthRatio;

			// CPU limitation: capped at 'medium' — codec adapts bitrate so video stays watchable.
			// 'bad' is reserved for actual degradation (loss/RTT/freezes).
			if (cpuRatio !== undefined && cpuRatio !== null && cpuRatio >= cfg.limitationMediumRatio)
			{
				videoState  = worstState(videoState, 'medium');
				// cpu limitation wins over network/bandwidth within the video stream.
				videoReason = 'cpu';
			}

			// Bandwidth limitation: capped at 'medium' for the same reason (encoder compensates).
			if (bandwidthRatio !== undefined && bandwidthRatio !== null && bandwidthRatio >= cfg.limitationMediumRatio)
			{
				videoState = worstState(videoState, 'medium');
				// Only assign 'bandwidth' if cpu hasn't already claimed the reason.
				if (videoReason !== 'cpu')
				{
					videoReason = 'bandwidth';
				}
			}

			// Merge: override the aggregate reason only when video escalates the state.
			if (videoState !== 'neutral')
			{
				if (worstState(state, videoState) !== state)
				{
					reason = videoReason;
				}
				state = worstState(state, videoState);
			}
		}

		// Ensure reason is 'none' when state is neutral.
		if (state === 'neutral')
		{
			reason = 'none';
		}

		return { state, reason };
	}

	// ─── private ─────────────────────────────────────────────────────────────

	/**
	 * Evaluate a single stream's diagnostics object against configured thresholds.
	 *
	 * @param {Object} metrics - Diagnostics metrics for one stream.
	 * @param {Object} cfg     - Merged config.
	 * @returns {{ newState: string, newReason: string }}
	 */
	#evaluateStreamMetrics(metrics: Object, cfg: Object): { newState: string, newReason: string }
	{
		let newState  = 'neutral';
		let newReason = 'none';

		// RTT — only outbound streams carry this field.
		const rtt = metrics.rtt;
		if (rtt !== undefined && rtt !== null)
		{
			if (rtt >= cfg.rttBadMs)
			{
				newState  = worstState(newState, 'bad');
				newReason = 'network';
			}
			else if (rtt >= cfg.rttMediumMs)
			{
				newState  = worstState(newState, 'medium');
				newReason = 'network';
			}
		}

		// Packet loss — maps to reason 'loss'.
		const loss = metrics.lossPercent;
		if (loss !== undefined && loss !== null)
		{
			if (loss >= cfg.lossBadPct)
			{
				newState  = worstState(newState, 'bad');
				newReason = 'loss';
			}
			else if (loss >= cfg.lossMediumPct)
			{
				newState  = worstState(newState, 'medium');
				newReason = 'loss';
			}
		}

		// Jitter — maps to reason 'network'.
		const jitter = metrics.jitter;
		if (jitter !== undefined && jitter !== null && jitter >= cfg.jitterMediumMs)
		{
			newState = worstState(newState, 'medium');
			if (newReason === 'none')
			{
				newReason = 'network';
			}
		}

		// Freeze count delta (video only; ignored for audio streams).
		const freezeCount = metrics.freezeCount;
		if (freezeCount !== undefined && freezeCount !== null && freezeCount >= cfg.freezeCountMedium)
		{
			newState = worstState(newState, 'medium');
			if (newReason === 'none')
			{
				newReason = 'network';
			}
		}

		return { newState, newReason };
	}
}

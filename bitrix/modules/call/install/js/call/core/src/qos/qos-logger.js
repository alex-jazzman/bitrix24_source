// @flow

/**
 * Thin QoS logger. Logs are gated behind a debug flag (OFF by default) so the
 * browser console stays clean in production.
 *
 * Toggle at runtime from the dev-tools console (no page reload needed):
 *   localStorage.setItem('qos_debug', '1');   // enable
 *   localStorage.removeItem('qos_debug');      // disable
 * Or open the call page with ?qos_debug=1 in the URL.
 *
 * Usage:
 *   qosLogger.logStats(payload)               – wire payload sent to server (ReportStats)
 *   qosLogger.logSendStats(payload, ok)       – send result (ok = signal sent successfully)
 *   qosLogger.logServerState(state, reason)   – received QoSState from server
 *   qosLogger.logLocalDiagnostic(result, diag) – local diagnostic result with metrics
 *   qosLogger.logResolved(resolved)           – resolved composite state from QoSResolver
 *
 * IMPORTANT: Never log participant IDs, tokens, or other sensitive fields.
 */

/**
 * Read the debug flag once at module load time.
 * Checks URL parameter first, then localStorage.
 */
function readDebugFlag(): boolean
{
	try
	{
		if (typeof window === 'undefined')
		{
			return false;
		}

		if (typeof URLSearchParams !== 'undefined')
		{
			const params = new URLSearchParams(window.location.search);
			if (params.get('qos_debug') === '1')
			{
				return true;
			}
		}

		try
		{
			return window.localStorage?.getItem('qos_debug') === '1';
		}
		catch
		{
			return false;
		}
	}
	catch
	{
		return false;
	}
}

const PREFIX = '[QoS]';

/**
 * Returns true when QoS debug logging is currently active.
 * Evaluated live on every call so the flag can be toggled at runtime from the
 * dev-tools console via localStorage('qos_debug') without a page reload.
 */
export function isQoSDebugEnabled(): boolean
{
	return readDebugFlag();
}

/**
 * Log the wire ReportStats payload collected this tick before it is sent to the server.
 * Receives the payload object (the wire-ready ReportStats per API-01).
 *
 * @param {object|null} payload - The wire payload built by QoSCollector (payload field).
 */
export function logStats(payload: any): void
{
	if (!isQoSDebugEnabled() || !payload)
	{
		return;
	}

	// eslint-disable-next-line no-console
	console.info(PREFIX, 'Collected ReportStats payload:', JSON.parse(JSON.stringify(payload)));
}

/**
 * Log the result of sending ReportStats to the media server.
 *
 * @param {object|null} payload - The wire payload that was sent.
 * @param {boolean}     sent    - True when #sendSignal succeeded, false when it failed.
 */
export function logSendStats(payload: any, sent: boolean): void
{
	if (!isQoSDebugEnabled())
	{
		return;
	}

	// eslint-disable-next-line no-console
	console.info(PREFIX, `ReportStats send ${sent ? 'OK' : 'FAILED'}`, payload
		? {
			audio:             payload.audio,
			videoLimitation:   payload.video
				? {
					qualityLimitation: payload.video.qualityLimitation,
					encodeTimeMs:      payload.video.encodeTimeMs,
					framesEncoded:     payload.video.framesEncoded,
				}
				: undefined,
			intervalMs:        payload.intervalMs,
		}
		: null,
	);
}

/**
 * Log a QoSState received from the server for any participant.
 *
 * @param {object}  qosState - Raw QoSState DTO received from signaling.
 * @param {boolean} isSelf   - True when the state is for the local participant.
 */
export function logServerState(qosState: any, isSelf: boolean): void
{
	if (!isQoSDebugEnabled())
	{
		return;
	}

	// eslint-disable-next-line no-console
	console.info(PREFIX, `Server QoSState ${isSelf ? '(self)' : '(remote)'} (raw from backend):`, qosState);
}

/**
 * Log the local diagnostic result together with key per-stream diagnostics that
 * influenced it. Useful for calibrating thresholds by observing which signal
 * (loss / RTT / jitter / freeze / ratios) triggered a state change.
 *
 * @param {{ state: string, reason: string }} result      - Output of QoSLocalDiagnostic.diagnose().
 * @param {object|null}                       diagnostics - Full diagnostics object from QoSCollector (may be null or {}).
 */
export function logLocalDiagnostic(result: { state: string, reason: string }, diagnostics: any): void
{
	if (!isQoSDebugEnabled())
	{
		return;
	}

	// eslint-disable-next-line no-console
	console.info(PREFIX, 'Local diagnostic:', {
		result: { state: result.state, reason: result.reason },
		audio: {
			loss:   diagnostics?.audio?.lossPercent,
			rtt:    diagnostics?.audio?.rtt,
			jitter: diagnostics?.audio?.jitter,
		},
		video: {
			loss:             diagnostics?.video?.lossPercent,
			rtt:              diagnostics?.video?.rtt,
			jitter:           diagnostics?.video?.jitter,
			bwRatio:          diagnostics?.video?.bandwidthRatio,
			cpuRatio:         diagnostics?.video?.cpuRatio,
			qualityLimitation: diagnostics?.video?.qualityLimitation,
		},
	});
}

/**
 * Log the resolved composite QoS state produced by QoSResolver.
 *
 * @param {{ state: string, reason: string, source: string }} resolved
 */
export function logResolved(resolved: { state: string, reason: string, source: string }): void
{
	if (!isQoSDebugEnabled())
	{
		return;
	}

	// eslint-disable-next-line no-console
	console.info(PREFIX, 'Resolved QoS:', resolved);
}

/**
 * @module call/calls/qos/logger
 *
 * Console logger for QoS diagnostics.
 *
 * During development all logging is unconditional (decision point 7 from SDD).
 * Phase 4 (P4.T3) will gate it behind a debug flag controlled via QoSConfig
 * once the mechanism for mobile debug flags is agreed (open question Q-4).
 *
 * Log outputs:
 *   - Raw stats snapshot received from the native engine
 *   - Computed delta (ReportStats payload) ready to send
 *   - Outgoing ReportStats sent to signaling
 *   - Incoming raw QoSState from signaling (DTO-01)
 *   - [Phase 3] Local diagnostic result (state/reason + key metrics)
 *   - [Phase 3] Resolved (worst-of) state written to own UserModel
 */
jn.define('call/calls/qos/logger', (require, exports, module) => {
	const { QoSConfig } = require('call/calls/qos/config');

	const PREFIX = '[QoS]';

	class QoSLoggerClass
	{
		/**
		 * Logs a raw WebRTC stats snapshot received from the native engine.
		 *
		 * @param {object} snapshot
		 */
		logStatsSnapshot(snapshot)
		{
			if (!QoSConfig.isDebugLoggingEnabled())
			{
				return;
			}

			console.info(PREFIX, 'stats snapshot received:', JSON.stringify(snapshot));
		}

		/**
		 * Logs the ReportStats delta payload that is about to be sent.
		 *
		 * @param {object} report ReportStats payload (API-01)
		 */
		logReportStatsSent(report)
		{
			if (!QoSConfig.isDebugLoggingEnabled())
			{
				return;
			}

			console.info(PREFIX, 'ReportStats sent:', JSON.stringify(report));
		}

		/**
		 * Logs the raw QoSState received from signaling (DTO-01).
		 *
		 * @param {object} qosState Parsed DTO-01 object
		 */
		logQoSStateReceived(qosState)
		{
			if (!QoSConfig.isDebugLoggingEnabled())
			{
				return;
			}

			console.info(
				PREFIX,
				`QoSState received: participantId=${qosState.participantId}`,
				`state=${qosState.state}`,
				`reason=${qosState.reason}`,
				`notify=${qosState.notify}`,
			);
		}

		/**
		 * Logs the local diagnostic result for the own participant's streams.
		 * Called once per stats tick after Phase 3 local-diagnostic runs.
		 *
		 * @param {{ state: string, reason: string, metrics: object }} diagnostic
		 *   Result returned by QoSLocalDiagnostic.diagnose().
		 */
		logLocalDiagnostic(diagnostic)
		{
			if (!QoSConfig.isDebugLoggingEnabled())
			{
				return;
			}

			const m = diagnostic.metrics || {};
			console.info(
				PREFIX,
				`local diagnostic: state=${diagnostic.state} reason=${diagnostic.reason}`,
				`| lossPercent=${typeof m.lossPercent === 'number' ? m.lossPercent.toFixed(1) : '-'}%`,
				`rtt=${m.rtt ?? '-'}ms`,
				`jitter=${m.jitter ?? '-'}ms`,
			);
		}

		/**
		 * Logs the resolved (worst-of) QoS state that was written to the own
		 * UserModel after the resolver ran.
		 *
		 * @param {{ state: string, reason: string, source: string }} resolved
		 *   Result returned by QoSResolver.resolve().
		 */
		logResolved(resolved)
		{
			if (!QoSConfig.isDebugLoggingEnabled())
			{
				return;
			}

			console.info(
				PREFIX,
				`resolved (worst-of): state=${resolved.state}`,
				`reason=${resolved.reason}`,
				`source=${resolved.source}`,
			);
		}

		/**
		 * General-purpose debug message.
		 *
		 * @param {...*} args
		 */
		log(...args)
		{
			if (!QoSConfig.isDebugLoggingEnabled())
			{
				return;
			}

			console.info(PREFIX, ...args);
		}
	}

	const QoSLogger = new QoSLoggerClass();

	module.exports = { QoSLogger };
});

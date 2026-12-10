/**
 * @module call/calls/qos
 *
 * QoS (Quality of Service) indicator sub-package for callmobile.
 *
 * Phase 1: feature flag + capability gate, delta collector, logger.
 * Phase 3: local diagnostics (network-only causes), worst-of resolver with
 *           asymmetric smoothing and server-state staleness tracking.
 *
 * Re-exports the main primitives for callers that prefer a single import.
 */
jn.define('call/calls/qos', (require, exports, module) => {
	const { QoSConfig } = require('call/calls/qos/config');
	const { QoSCollector } = require('call/calls/qos/collector');
	const { normaliseNativeStats } = require('call/calls/qos/native-stats-normalizer');
	const { diagnose: qosDiagnose, THRESHOLDS: QoSThresholds } = require('call/calls/qos/local-diagnostic');
	const { QoSResolver } = require('call/calls/qos/resolver');
	const { QoSLogger } = require('call/calls/qos/logger');

	module.exports = {
		QoSConfig,
		QoSCollector,
		normaliseNativeStats,
		qosDiagnose,
		QoSThresholds,
		QoSResolver,
		QoSLogger,
	};
});

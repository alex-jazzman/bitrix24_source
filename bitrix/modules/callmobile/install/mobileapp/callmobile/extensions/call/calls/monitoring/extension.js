/**
 * @module call/calls/monitoring
 */
jn.define('call/calls/monitoring', (require, exports, module) => {
	const { MonitoringCollector } = require('call/calls/monitoring/monitoring-collector');
	const { MonitoringLogsCollector } = require('call/calls/monitoring/monitoring-logs-collector');
	const { MonitoringFormatter } = require('call/calls/monitoring/monitoring-formatter');
	const { MonitoringSender } = require('call/calls/monitoring/monitoring-sender');
	const {
		getClientPlatform,
		MonitoringConfig,
		MONITORING_METRICS,
		MONITORING_METRICS_PROMETHEUS,
		LOG_LEVEL,
		LOG_SEVERITY_NUMBER,
	} = require('call/calls/monitoring/const');

	module.exports = {
		MonitoringCollector,
		MonitoringLogsCollector,
		MonitoringFormatter,
		MonitoringSender,
		getClientPlatform,
		MonitoringConfig,
		MONITORING_METRICS,
		MONITORING_METRICS_PROMETHEUS,
		LOG_LEVEL,
		LOG_SEVERITY_NUMBER,
	};
});

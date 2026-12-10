/**
 * @module call/calls/monitoring/monitoring-logs-collector
 */
jn.define('call/calls/monitoring/monitoring-logs-collector', (require, exports, module) => {
	const {
		getClientPlatform,
		MonitoringConfig,
		LOG_LEVEL,
		LOG_SEVERITY_NUMBER,
		OTLP_LOG_SERVICE_NAME,
		OTLP_LOG_SERVICE_VERSION,
	} = require('call/calls/monitoring/const');
	const { MonitoringSender } = require('call/calls/monitoring/monitoring-sender');

	const MAX_LOGS_IN_BATCH = 500;

	class MonitoringLogsCollector
	{
		constructor(config)
		{
			this.config = config;
			this.logs = [];
			this.batchTimer = null;
			this.isCollecting = false;
		}

		start()
		{
			if (this.batchTimer)
			{
				clearTimeout(this.batchTimer);
				this.batchTimer = null;
			}

			this.clearLogs();
			this.isCollecting = true;

			this.batchTimer = setTimeout(() => {
				this.sendAndRestart();
			}, MonitoringConfig.MONITORING_DELAY_TIME);
		}

		stop()
		{
			this.isCollecting = false;
			if (this.batchTimer)
			{
				clearTimeout(this.batchTimer);
				this.batchTimer = null;
			}
		}

		addLog(logMessage, level = LOG_LEVEL.INFO)
		{
			if (!this.isCollecting)
			{
				return;
			}

			if (this.logs.length >= MAX_LOGS_IN_BATCH)
			{
				return;
			}

			const normalizedLevel = LOG_LEVEL[level] || LOG_LEVEL.INFO;
			const logObject = {
				timeUnixNano: `${Date.now()}000000`,
				severityNumber: LOG_SEVERITY_NUMBER[normalizedLevel],
				severityText: normalizedLevel,
				body: {
					stringValue: typeof logMessage === 'string' ? logMessage : JSON.stringify(logMessage),
				},
				attributes: {
					level: normalizedLevel,
					session_id: String(this.config.sessionId),
					peer_id: String(this.config.userId),
					platform: getClientPlatform(),
					env: String(this.config.env || ''),
					region: String(this.config.region || ''),
				},
			};

			this.logs.push(logObject);
		}

		sendAndRestart(restart = true)
		{
			const logs = this.logs;
			this.clearLogs();

			if (logs.length > 0)
			{
				const payload = {
					resourceLogs: [
						{
							resource: {
								attributes: {
									'service.name': OTLP_LOG_SERVICE_NAME,
									'service.version': OTLP_LOG_SERVICE_VERSION,
									platform: getClientPlatform(),
								},
							},
							scopeLogs: [{
								scope: {
									name: OTLP_LOG_SERVICE_NAME,
									version: OTLP_LOG_SERVICE_VERSION,
								},
								logRecords: logs,
							}],
						},
					],
				};

				const data = JSON.stringify(payload);
				MonitoringSender.send(data, this.config.logsServerUrl, this.config.token);
			}

			if (restart && this.isCollecting)
			{
				this.batchTimer = setTimeout(() => {
					this.sendAndRestart();
				}, MonitoringConfig.MONITORING_DELAY_TIME);
			}
		}

		clearLogs()
		{
			this.logs = [];
		}
	}

	module.exports = { MonitoringLogsCollector };
});

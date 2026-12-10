/**
 * @module call/calls/monitoring/monitoring-collector
 */
jn.define('call/calls/monitoring/monitoring-collector', (require, exports, module) => {
	const {
		MONITORING_METRICS,
		MONITORING_METRICS_PROMETHEUS,
		LOG_LEVEL,
		getClientPlatform,
		MonitoringConfig,
	} = require('call/calls/monitoring/const');
	const { MonitoringFormatter } = require('call/calls/monitoring/monitoring-formatter');
	const { MonitoringSender } = require('call/calls/monitoring/monitoring-sender');

	class MonitoringCollector
	{
		constructor(config)
		{
			this.config = config;
			this.currentBatch = {};
			this.pollCount = 0;
			this.batchTimer = null;
			this.pollTimer = null;
			this.isCollecting = false;
			this.call = config.call || null;
			this.logsCollector = null;
		}

		setLogsCollector(logsCollector)
		{
			this.logsCollector = logsCollector;
		}

		log(logMessage, level = LOG_LEVEL.INFO)
		{
			if (this.logsCollector)
			{
				this.logsCollector.addLog(logMessage, level);
			}
		}

		start()
		{
			if (this.batchTimer)
			{
				clearTimeout(this.batchTimer);
				this.batchTimer = null;
			}

			this.clearBatch();
			this.isCollecting = true;

			this.startPolling();
			this.batchTimer = setTimeout(() => {
				this.sendAndRestart();
			}, MonitoringConfig.MONITORING_DELAY_TIME);
		}

		stop()
		{
			this.isCollecting = false;
			this.stopPolling();
			if (this.batchTimer)
			{
				clearTimeout(this.batchTimer);
				this.batchTimer = null;
			}
		}

		startPolling()
		{
			this.stopPolling();
			this.pollTimer = setInterval(() => {
				this.collectStats();
			}, MonitoringConfig.STATS_POLL_INTERVAL);
		}

		stopPolling()
		{
			if (this.pollTimer)
			{
				clearInterval(this.pollTimer);
				this.pollTimer = null;
			}
		}

		collectStats()
		{
			if (!this.isCollecting || !this.call)
			{
				return;
			}

			if (this.pollCount >= MonitoringConfig.COUNT_METRICS_IN_INTERVAL)
			{
				return;
			}

			let stats = null;
			try
			{
				if (typeof this.call.getPeerConnectionStats === 'function')
				{
					stats = this.call.getPeerConnectionStats();
				}
			}
			catch (error)
			{
				this.log(`getPeerConnectionStats error: ${error && error.message ? error.message : error}`, LOG_LEVEL.ERROR);
				return;
			}

			if (!stats)
			{
				return;
			}

			this.pollCount++;
			this.processStats(stats);
		}

		processStats(stats)
		{
			let videoTracks = 0;
			let audioTracks = 0;

			const statsSections = [];
			if (stats.SENDER)
			{
				statsSections.push({ ...stats.SENDER, direction: 'sender' });
			}
			if (stats.RECEIVER)
			{
				statsSections.push({ ...stats.RECEIVER, direction: 'receiver' });
			}
			if (stats.peerConnectionStats && stats.trackStats)
			{
				statsSections.push({ peerConnectionStats: stats.peerConnectionStats, trackStats: stats.trackStats, direction: 'unknown' });
			}

			for (const section of statsSections)
			{
				const trackStats = section.trackStats || [];
				const direction = section.direction;

				for (const track of trackStats)
				{
					const kind = track.kind;
					if (kind === 'video')
					{
						videoTracks++;
					}
					else if (kind === 'audio')
					{
						audioTracks++;
					}

					const isSender = direction === 'sender' || (track.packetsSent !== undefined && track.bytesSent !== undefined);
					const isReceiver = direction === 'receiver' || (track.packetsReceived !== undefined && track.bytesReceived !== undefined);

					const bitrateValue = track.bitrate !== undefined ? track.bitrate : track.averageBitrate;
					if (bitrateValue !== undefined)
					{
						if (isSender)
						{
							this.addMetric(MONITORING_METRICS.BITRATE_OUT, bitrateValue);
						}
						if (isReceiver)
						{
							this.addMetric(MONITORING_METRICS.BITRATE_IN, bitrateValue);
						}
					}

					const packetLossValue = track.packetsLost !== undefined ? track.packetsLost : track.packetLoss;
					if (packetLossValue !== undefined)
					{
						if (isSender)
						{
							this.addMetric(MONITORING_METRICS.PACKET_LOST_SEND, packetLossValue);
						}
						if (isReceiver)
						{
							this.addMetric(MONITORING_METRICS.PACKET_LOST_RECEIVE, packetLossValue);
						}
					}

					const jitterValue = track.jitter !== undefined ? track.jitter : track.averageJitter;
					if (jitterValue !== undefined)
					{
						this.addMetric(MONITORING_METRICS.JITTER, jitterValue);
					}

					const rttValue = track.roundTripTime !== undefined ? track.roundTripTime : track.averageRtt;
					if (rttValue !== undefined)
					{
						this.addMetric(MONITORING_METRICS.ROUND_TRIP_TIME, rttValue);
					}

					if (kind === 'video')
					{
						if (track.framesReceived !== undefined)
						{
							this.addMetric(MONITORING_METRICS.FRAMES_RECEIVED, track.framesReceived);
						}
						if (track.framesDecoded !== undefined)
						{
							this.addMetric(MONITORING_METRICS.FRAMES_DECODED, track.framesDecoded);
						}
						if (track.framesDropped !== undefined)
						{
							this.addMetric(MONITORING_METRICS.FRAMES_DROPPED, track.framesDropped);
						}
						if (track.freezeCount !== undefined)
						{
							this.addMetric(MONITORING_METRICS.FREEZE_COUNT, track.freezeCount);
						}
						if (track.totalFreezesDuration !== undefined)
						{
							this.addMetric(MONITORING_METRICS.TOTAL_FREEZE_DURATION, track.totalFreezesDuration);
						}
					}
				}
			}

			this.addMetric(MONITORING_METRICS.COUNT_VIDEO_TRACKS, videoTracks);
			this.addMetric(MONITORING_METRICS.COUNT_AUDIO_TRACKS, audioTracks);
		}

		addMetric(metricKey, value)
		{
			if (!this.isCollecting)
			{
				return;
			}

			if (!this.currentBatch[metricKey])
			{
				this.currentBatch[metricKey] = {
					metric: {
						__name__: MONITORING_METRICS_PROMETHEUS[metricKey] || metricKey,
						user_id: String(this.config.userId),
						session_id: String(this.config.sessionId),
						platform: getClientPlatform(),
					},
					values: [],
					timestamps: [],
				};

				if (this.config.env)
				{
					this.currentBatch[metricKey].metric.env = this.config.env;
				}
				if (this.config.region)
				{
					this.currentBatch[metricKey].metric.region = this.config.region;
				}
			}

			this.currentBatch[metricKey].values.push(value);
			this.currentBatch[metricKey].timestamps.push(Date.now());
		}

		sendAndRestart(restart = true)
		{
			const batch = this.currentBatch;
			this.clearBatch();

			const metricCount = Object.keys(batch).length;

			if (metricCount > 0)
			{
				const formatted = MonitoringFormatter.format(batch);
				MonitoringSender.send(formatted, this.config.serverUrl, this.config.token);
			}

			if (restart && this.isCollecting)
			{
				this.batchTimer = setTimeout(() => {
					this.sendAndRestart();
				}, MonitoringConfig.MONITORING_DELAY_TIME);
			}
		}

		clearBatch()
		{
			this.currentBatch = {};
			this.pollCount = 0;
		}
	}

	module.exports = { MonitoringCollector };
});

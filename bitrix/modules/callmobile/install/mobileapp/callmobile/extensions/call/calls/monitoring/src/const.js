/**
 * @module call/calls/monitoring/const
 */
jn.define('call/calls/monitoring/const', (require, exports, module) => {
	const getClientPlatform = () => (typeof Application !== 'undefined' && Application.getPlatform ? Application.getPlatform() : 'unknown');

	const MonitoringConfig = {
		STATS_POLL_INTERVAL: 3000,
		MONITORING_DELAY_TIME: 30000,
		COUNT_METRICS_IN_INTERVAL: 10,
	};

	const MONITORING_METRICS = {
		COUNT_VIDEO_TRACKS: 'COUNT_VIDEO_TRACKS',
		COUNT_AUDIO_TRACKS: 'COUNT_AUDIO_TRACKS',
		PACKET_LOST_RECEIVE: 'PACKET_LOST_RECEIVE',
		PACKET_LOST_SEND: 'PACKET_LOST_SEND',
		BITRATE_IN: 'BITRATE_IN',
		BITRATE_OUT: 'BITRATE_OUT',
		JITTER: 'JITTER',
		ROUND_TRIP_TIME: 'ROUND_TRIP_TIME',
		FRAMES_RECEIVED: 'FRAMES_RECEIVED',
		FRAMES_DECODED: 'FRAMES_DECODED',
		FRAMES_DROPPED: 'FRAMES_DROPPED',
		FREEZE_COUNT: 'FREEZE_COUNT',
		TOTAL_FREEZE_DURATION: 'TOTAL_FREEZE_DURATION',
	};

	const MONITORING_METRICS_PROMETHEUS = {
		COUNT_VIDEO_TRACKS: 'webrtc_active_video_tracks',
		COUNT_AUDIO_TRACKS: 'webrtc_active_audio_tracks',
		PACKET_LOST_RECEIVE: 'webrtc_packets_lost_receive_total',
		PACKET_LOST_SEND: 'webrtc_packets_lost_send_total',
		BITRATE_IN: 'webrtc_bitrate_receive_bps',
		BITRATE_OUT: 'webrtc_bitrate_send_bps',
		JITTER: 'webrtc_jitter_seconds',
		ROUND_TRIP_TIME: 'webrtc_rtt_seconds',
		FRAMES_RECEIVED: 'webrtc_frames_received_total',
		FRAMES_DECODED: 'webrtc_frames_decoded_total',
		FRAMES_DROPPED: 'webrtc_frames_dropped_total',
		FREEZE_COUNT: 'webrtc_freeze_count_total',
		TOTAL_FREEZE_DURATION: 'webrtc_freeze_duration_seconds_total',
	};

	const LOG_LEVEL = {
		INFO: 'INFO',
		WARNING: 'WARNING',
		ERROR: 'ERROR',
	};

	const LOG_SEVERITY_NUMBER = {
		INFO: 9,
		WARNING: 13,
		ERROR: 17,
	};

	const OTLP_LOG_SERVICE_NAME = 'call-logs';
	const OTLP_LOG_SERVICE_VERSION = 'v0.0.1';

	module.exports = {
		getClientPlatform,
		MonitoringConfig,
		MONITORING_METRICS,
		MONITORING_METRICS_PROMETHEUS,
		LOG_LEVEL,
		LOG_SEVERITY_NUMBER,
		OTLP_LOG_SERVICE_NAME,
		OTLP_LOG_SERVICE_VERSION,
	};
});

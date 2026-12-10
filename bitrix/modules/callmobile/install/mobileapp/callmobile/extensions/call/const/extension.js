/**
 * @module call/const
 */
jn.define('call/const', (require, exports, module) => {
	const { Analytics, getRestrictAnalyticsEvent } = require('call/const/analytics');
	const { EventType } = require('call/const/event-type');
	const { DialogType } = require('call/const/dialog-type');
	const { CallLogType } = require('call/const/log-type');
	const { ConnectionType } = require('call/const/connection-type');
	const { RecordStatus } = require('call/const/record-status');
	const { GridUserCount } = require('call/const/grid-user-count');
	const { CallError } = require('call/const/call-error');
	const { WidgetLayerError } = require('call/const/widget-layer-error');
	const { CallStatus } = require('call/const/call-status');
	const { SignalsBehavior } = require('call/const/signals-behavior');
	const { ModerationAction } = require('call/const/moderation-action');
	const { CallPresence } = require('call/const/call-presence');
	const { StreamQuality } = require('call/const/stream-quality');
	const { MediaStreamKind } = require('call/const/media-stream-kind');
	const { ScalingType } = require('call/const/scaling-type');

	module.exports = {
		Analytics,
		getRestrictAnalyticsEvent,
		EventType,
		DialogType,
		CallLogType,
		ConnectionType,
		RecordStatus,
		GridUserCount,
		CallError,
		WidgetLayerError,
		CallStatus,
		SignalsBehavior,
		ModerationAction,
		CallPresence,
		StreamQuality,
		MediaStreamKind,
		ScalingType,
	};
});

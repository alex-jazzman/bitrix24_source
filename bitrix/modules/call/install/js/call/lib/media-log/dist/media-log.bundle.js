/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core) {
	'use strict';

	const MediaLogLevel = Object.freeze({
		Info: 'INFO',
		Warning: 'WARNING',
		Error: 'ERROR'
	});
	const MediaKind = Object.freeze({
		Microphone: 'microphone',
		Camera: 'camera',
		Screen: 'screen',
		ScreenAudio: 'screenAudio'
	});
	const MediaSource = Object.freeze({
		Button: 'button',
		Hotkey: 'hotkey',
		PushToTalk: 'push_to_talk',
		Pip: 'pip',
		DeviceMenu: 'device_menu',
		DesktopFloating: 'desktop_floating',
		Popup: 'popup',
		MutePopup: 'mute_popup',
		RemoteAdmin: 'remote_admin',
		RemoteAll: 'remote_all',
		RoomSettings: 'room_settings',
		Permission: 'permission',
		System: 'system',
		Join: 'join',
		Reconnect: 'reconnect',
		Leave: 'leave',
		Background: 'background',
		Quality: 'quality',
		Transfer: 'transfer'
	});
	const MediaReason = Object.freeze({
		Unspecified: 'unspecified',
		KeyUp: 'key_up',
		Silence60s: 'silence_60s',
		FocusLost: 'focus_lost',
		ConnectionLost: 'connection_lost',
		RightLost: 'right_lost',
		KeyLost: 'key_lost',
		ButtonDisabled: 'button_disabled',
		NoHardware: 'no_hardware',
		NoDevices: 'no_devices',
		NotRoomSpeaker: 'not_room_speaker',
		MutedBySystem: 'muted_by_system',
		NoPermission: 'no_permission',
		SafariNotReady: 'safari_not_ready',
		NotReady: 'not_ready',
		LocalVideoNotShown: 'local_video_not_shown',
		TariffLimit: 'tariff_limit',
		Disabled: 'disabled',
		Manual: 'manual',
		AutoAdded: 'auto_added',
		DeviceRemoved: 'device_removed',
		NoDevicesLeft: 'no_devices_left',
		ReconnectRestore: 'reconnect_restore',
		UserChoice: 'user_choice',
		AutoMuteManyParticipants: 'auto_mute_many_participants',
		MaxVideoUsers: 'max_video_users',
		ResetMediaState: 'reset_media_state',
		EmptyLocalStream: 'empty_local_stream',
		BackgroundInitFailed: 'background_init_failed',
		BackgroundRepublishFailed: 'background_republish_failed',
		UserButton: 'user_button',
		Hotkey: 'hotkey',
		Pip: 'pip',
		Popup: 'popup',
		Floating: 'floating',
		TrackEnded: 'track_ended',
		AdminPersonal: 'admin_personal',
		AdminAll: 'admin_all',
		RoomSettings: 'room_settings',
		PublishFailed: 'publish_failed',
		CaptureCancelled: 'capture_cancelled',
		SystemDenied: 'system_denied',
		PublishTimeout: 'publish_timeout',
		Hangup: 'hangup',
		CallTransfer: 'call_transfer',
		ReconnectFailed: 'reconnect_failed'
	});
	const MediaLogEvent = Object.freeze({
		LegacyText: 'legacy.text',
		MicToggleRequested: 'mic.toggle_requested',
		MicStateChanged: 'mic.state_changed',
		MicApiCommand: 'mic.api_command',
		MicCommandDropped: 'mic.command_dropped',
		MicPttRelease: 'mic.ptt_release',
		MicPttShortPress: 'mic.ptt_short_press',
		MicDeviceSwitch: 'mic.device_switch',
		MicDeviceSwitchResult: 'mic.device_switch_result',
		MicDeviceListChanged: 'mic.device_list_changed',
		MicNoiseSuppression: 'mic.noise_suppression',
		MicTrackEnded: 'mic.track_ended',
		MicTrackMutedByOs: 'mic.track_muted_by_os',
		MicTrackUnmutedByOs: 'mic.track_unmuted_by_os',
		MicSystemMute: 'mic.system_mute',
		MicPermissionState: 'mic.permission_state',
		MicGumFailed: 'mic.gum_failed',
		MicGumOverconstrainedRelaxed: 'mic.gum_overconstrained_relaxed',
		MicPublishFailed: 'mic.publish_failed',
		MicMuteIntentEnforced: 'mic.mute_intent_enforced',
		MicRepublish: 'mic.republish',
		MicForcedReset: 'mic.forced_reset',
		MicRemoteMuteReceived: 'mic.remote_mute_received',
		MicPermissionChanged: 'mic.permission_changed',
		MicJoinState: 'mic.join_state',
		MicTalkingWhileMuted: 'mic.talking_while_muted',
		CameraToggleRequested: 'camera.toggle_requested',
		CameraStateChanged: 'camera.state_changed',
		CameraApiCommand: 'camera.api_command',
		CameraToggleRejected: 'camera.toggle_rejected',
		CameraDeviceSwitch: 'camera.device_switch',
		CameraDeviceSwitchResult: 'camera.device_switch_result',
		CameraDeviceChanged: 'camera.device_changed',
		CameraDeviceListChanged: 'camera.device_list_changed',
		CameraQualityChanged: 'camera.quality_changed',
		CameraBackgroundChanged: 'camera.background_changed',
		CameraBackgroundFailed: 'camera.background_failed',
		CameraMirrorChanged: 'camera.mirror_changed',
		CameraTrackEnded: 'camera.track_ended',
		CameraTrackMuted: 'camera.track_muted',
		CameraTrackUnmuted: 'camera.track_unmuted',
		CameraForcedOff: 'camera.forced_off',
		CameraGumFailed: 'camera.gum_failed',
		CameraGumOverconstrainedRelaxed: 'camera.gum_overconstrained_relaxed',
		CameraPublishTimeout: 'camera.publish_timeout',
		CameraPublishFailed: 'camera.publish_failed',
		CameraPermissionChanged: 'camera.permission_changed',
		CameraPermissionLost: 'camera.permission_lost',
		CameraRemoteCommand: 'camera.remote_command',
		CameraInitialState: 'camera.initial_state',
		ScreenshareStartRequested: 'screenshare.start_requested',
		ScreenshareStartBlocked: 'screenshare.start_blocked',
		ScreenshareCaptureSucceeded: 'screenshare.capture_succeeded',
		ScreenshareCaptureCancelled: 'screenshare.capture_cancelled',
		ScreenshareCaptureFailed: 'screenshare.capture_failed',
		ScreenshareCaptureAbandoned: 'screenshare.capture_abandoned',
		ScreenshareDesktopSourceSelected: 'screenshare.desktop_source_selected',
		ScreensharePublishSucceeded: 'screenshare.publish_succeeded',
		ScreensharePublishFailed: 'screenshare.publish_failed',
		ScreenshareTransfer: 'screenshare.transfer',
		ScreenshareStopped: 'screenshare.stopped',
		ScreenshareTrackEnded: 'screenshare.track_ended',
		ScreenshareTrackMuted: 'screenshare.track_muted',
		ScreenshareTrackUnmuted: 'screenshare.track_unmuted',
		ScreensharePermissionLostWhileSharing: 'screenshare.permission_lost_while_sharing',
		ScreenshareRemoteMutedByAdmin: 'screenshare.remote_muted_by_admin',
		ScreenshareAdminActionSent: 'screenshare.admin_action_sent',
		ScreenshareRemoteTrack: 'screenshare.remote_track',
		ScreenshareFloatingWindowError: 'screenshare.floating_window_error',
		RemoteMediaAdded: 'remote_media.added',
		RemoteMediaRemoved: 'remote_media.removed'
	});
	const THROTTLED_EVENTS = Object.freeze([{
		event: MediaLogEvent.MicTrackMutedByOs
	}, {
		event: MediaLogEvent.MicTrackUnmutedByOs
	}, {
		event: MediaLogEvent.CameraTrackMuted
	}, {
		event: MediaLogEvent.CameraTrackUnmuted
	}, {
		event: MediaLogEvent.ScreenshareTrackMuted
	}, {
		event: MediaLogEvent.ScreenshareTrackUnmuted
	}, {
		event: MediaLogEvent.MicTalkingWhileMuted
	}, {
		event: MediaLogEvent.CameraQualityChanged,
		source: MediaSource.Quality
	}]);
	const THROTTLE_WINDOW_MS = 10000;
	const BUFFER_LIMIT = 300;

	const FNV_OFFSET_BASIS = 0x811C9DC5;
	const FNV_PRIME = 0x01000193;
	function hashFnv1a(value, salt) {
		if (!value) {
			return '';
		}
		const input = `${salt}:${value}`;
		let hash = FNV_OFFSET_BASIS;
		for (const char of input) {
			hash ^= char.codePointAt(0) ?? 0;
			hash = Math.imul(hash, FNV_PRIME) >>> 0;
		}
		return hash.toString(16).padStart(8, '0');
	}
	function describeDevice(device, salt) {
		const settings = main_core.Type.isFunction(device.getSettings) ? device.getSettings() : device;
		const description = {
			label: String(device.label ?? ''),
			deviceId: hashFnv1a(String(settings.deviceId ?? ''), salt),
			groupId: hashFnv1a(String(settings.groupId ?? ''), salt)
		};
		if (main_core.Type.isString(device.readyState)) {
			description.readyState = device.readyState;
			description.enabled = Boolean(device.enabled);
			description.muted = Boolean(device.muted);
		}
		return description;
	}
	const DEVICE_ID_KEYS = new Set(['deviceId', 'groupId']);
	function hashIds(value, salt) {
		if (main_core.Type.isString(value)) {
			return hashFnv1a(value, salt);
		}
		if (main_core.Type.isArray(value)) {
			return value.map(item => hashIds(item, salt));
		}
		if (main_core.Type.isPlainObject(value)) {
			return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, hashIds(item, salt)]));
		}
		return value;
	}
	function describeConstraints(constraints, salt) {
		return JSON.stringify(constraints, (key, value) => DEVICE_ID_KEYS.has(key) ? hashIds(value, salt) : value) ?? '';
	}

	class RecordBuffer {
		#limit;
		#records = [];
		#dropped = 0;
		constructor(limit = BUFFER_LIMIT) {
			this.#limit = limit;
		}
		push(record) {
			this.#records.push(record);
			this.#trim();
		}
		unshiftAll(records) {
			this.#records.unshift(...records);
			this.#trim();
		}
		drain() {
			const records = this.#records;
			this.#records = [];
			if (this.#dropped > 0 && records.length > 0) {
				records[0] = {
					...records[0],
					dropped: this.#dropped
				};
				this.#dropped = 0;
			}
			return records;
		}
		clear() {
			this.#records = [];
			this.#dropped = 0;
		}
		#trim() {
			const excess = this.#records.length - this.#limit;
			if (excess > 0) {
				this.#records.splice(0, excess);
				this.#dropped += excess;
			}
		}
	}

	const MAX_STRING_LENGTH = 2048;
	const MAX_DEPTH = 4;
	function truncateString(value) {
		if (value.length <= MAX_STRING_LENGTH) {
			return value;
		}
		return `${value.slice(0, MAX_STRING_LENGTH)}...[truncated, ${value.length} chars]`;
	}
	function limitStrings(value, depth = 0) {
		if (main_core.Type.isString(value)) {
			return truncateString(value);
		}
		if (depth >= MAX_DEPTH) {
			return value;
		}
		if (main_core.Type.isArray(value)) {
			return value.map(item => limitStrings(item, depth + 1));
		}
		if (main_core.Type.isPlainObject(value)) {
			return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, limitStrings(item, depth + 1)]));
		}
		return value;
	}

	class Throttle {
		#windowMs;
		#clock;
		#windows = new Map();
		constructor(windowMs = THROTTLE_WINDOW_MS, clock = Date.now) {
			this.#windowMs = windowMs;
			this.#clock = clock;
		}
		admit(record) {
			if (!this.#isThrottled(record)) {
				return record;
			}
			const key = `${record.event}|${record.kind ?? ''}`;
			const now = this.#clock();
			const current = this.#windows.get(key);
			if (current && now - current.startedAt < this.#windowMs) {
				current.suppressed++;
				return null;
			}
			this.#windows.set(key, {
				startedAt: now,
				suppressed: 0
			});
			return current && current.suppressed > 0 ? {
				...record,
				suppressed: current.suppressed
			} : record;
		}
		#isThrottled(record) {
			return THROTTLED_EVENTS.some(rule => {
				return rule.event === record.event && (rule.source === undefined || rule.source === record.source);
			});
		}
	}

	const UNKNOWN_ERROR_NAME = 'UnknownError';
	class MediaLogService {
		#buffer = new RecordBuffer();
		#throttle = new Throttle();
		#sinks = [];
		#context = {};
		#releasedContext = null;
		#isCollecting = true;
		#isConsoleMirrorEnabled = () => false;
		#deviceSalt = main_core.Text.getRandom(16);
		write(entry) {
			try {
				const record = {
					...this.#contextOfWriting(),
					...limitStrings(entry),
					level: entry.level ?? MediaLogLevel.Info,
					ts: main_core.Type.isNumber(entry.ts) ? entry.ts : Date.now()
				};
				this.#mirrorToConsole(record);
				if (!this.#isCollecting) {
					return;
				}
				const admitted = this.#throttle.admit(record);
				if (admitted) {
					this.#buffer.push(admitted);
					this.#flush();
				}
			} catch {
			}
		}
		attachSink(sink) {
			this.#sinks.push(sink);
			this.#flush();
			return () => {
				const index = this.#sinks.indexOf(sink);
				if (index !== -1) {
					this.#sinks.splice(index, 1);
				}
			};
		}
		requeue(records) {
			if (!this.#isCollecting || !Array.isArray(records) || records.length === 0) {
				return;
			}
			this.#buffer.unshiftAll(records);
			this.#flush();
		}
		setContext(context) {
			this.#releasedContext = null;
			this.#context = {
				...this.#context,
				...context
			};
		}
		releaseContext(callUuid) {
			if (this.#context.callUuid === callUuid) {
				this.#releasedContext = this.#context;
				this.#context = {};
			}
		}
		beginCall() {
			this.#releasedContext = null;
		}
		setRouteAvailable(available) {
			if (available) {
				this.resumeCollecting();
				return;
			}
			this.#isCollecting = false;
			this.#buffer.clear();
		}
		resumeCollecting() {
			this.#isCollecting = true;
		}
		setConsoleMirror(isEnabled) {
			this.#isConsoleMirrorEnabled = isEnabled;
		}
		describeDevice(infoOrTrack) {
			try {
				return describeDevice(infoOrTrack, this.#deviceSalt);
			} catch {
				return {
					label: '',
					deviceId: '',
					groupId: ''
				};
			}
		}
		describeDeviceId(deviceId) {
			try {
				return hashFnv1a(main_core.Type.isString(deviceId) ? deviceId : '', this.#deviceSalt);
			} catch {
				return '';
			}
		}
		describeConstraints(constraints) {
			try {
				return describeConstraints(constraints, this.#deviceSalt);
			} catch {
				return '';
			}
		}
		describeError(error) {
			if (main_core.Type.isString(error)) {
				return {
					name: UNKNOWN_ERROR_NAME,
					message: error,
					constraint: null
				};
			}
			const source = error ?? {};
			return {
				name: main_core.Type.isStringFilled(source.name) ? source.name : UNKNOWN_ERROR_NAME,
				message: main_core.Type.isString(source.message) ? source.message : '',
				constraint: main_core.Type.isString(source.constraint) ? source.constraint : null
			};
		}
		#contextOfWriting() {
			if (this.#releasedContext === null) {
				return this.#context;
			}
			return {
				...this.#releasedContext,
				callEnded: true
			};
		}
		#flush() {
			const sink = this.#sinks[this.#sinks.length - 1];
			if (!sink) {
				return;
			}
			this.#buffer.drain().forEach(record => {
				try {
					sink.deliver({
						...this.#context,
						...record
					});
				} catch {
				}
			});
		}
		#mirrorToConsole(record) {
			if (!this.#isConsoleMirrorEnabled()) {
				return;
			}
			switch (record.level) {
				case MediaLogLevel.Error:
					console.error('[MediaLog]', record);
					break;
				case MediaLogLevel.Warning:
					console.warn('[MediaLog]', record);
					break;
				default:
					console.log('[MediaLog]', record);
			}
		}
	}
	const MediaLog = new MediaLogService();

	const SYSTEM_DENIAL_MESSAGE = /\bsystem\b/i;
	function isSystemDeniedCaptureError(error) {
		const {
			name,
			message
		} = error ?? {};
		return name === 'NotAllowedError' && main_core.Type.isString(message) && SYSTEM_DENIAL_MESSAGE.test(message);
	}

	exports.BUFFER_LIMIT = BUFFER_LIMIT;
	exports.MediaKind = MediaKind;
	exports.MediaLog = MediaLog;
	exports.MediaLogEvent = MediaLogEvent;
	exports.MediaLogLevel = MediaLogLevel;
	exports.MediaReason = MediaReason;
	exports.MediaSource = MediaSource;
	exports.THROTTLED_EVENTS = THROTTLED_EVENTS;
	exports.THROTTLE_WINDOW_MS = THROTTLE_WINDOW_MS;
	exports.isSystemDeniedCaptureError = isSystemDeniedCaptureError;

})(this.BX.Call.Lib = this.BX.Call.Lib || {}, BX);
//# sourceMappingURL=media-log.bundle.js.map

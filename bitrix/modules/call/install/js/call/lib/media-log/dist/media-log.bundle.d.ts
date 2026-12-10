/* eslint-disable */
type ThrottleRule = {
	event: string;
	source?: string;
};

type MediaLogEntry = {
	event: string;
	level?: string;
	kind?: string;
	source?: string;
	reason?: string;
	ts?: number;
	message?: string;
	[field: string]: unknown;
};

type MediaLogSink = {
	deliver(record: MediaLogRecord): void;
};

type MediaLogRecord = {
	event: string;
	level: string;
	kind?: string;
	source?: string;
	reason?: string;
	ts?: number;
	message?: string;
	[field: string]: unknown;
};

type MediaLogContext = {
	callUuid: string;
	userId: number;
	engine: 'bitrix' | 'serverPlain' | 'legacy';
	isDesktop: boolean;
	desktopApi: number | null;
};

type DeviceDescription = {
	label: string;
	deviceId: string;
	groupId: string;
	readyState?: string;
	enabled?: boolean;
	muted?: boolean;
};

type ErrorDescription = {
	name: string;
	message: string;
	constraint: string | null;
};

type MediaLogLevelType = typeof BX.Call.Lib.MediaLogLevel[keyof typeof BX.Call.Lib.MediaLogLevel];

type MediaKindType = typeof BX.Call.Lib.MediaKind[keyof typeof BX.Call.Lib.MediaKind];

type MediaTrace = {
	source: string;
	reason?: string;
};

declare namespace BX.Call.Lib {
	const MediaLogLevel: Readonly<{
		Info: "INFO";
		Warning: "WARNING";
		Error: "ERROR";
	}>;

	const MediaKind: Readonly<{
		Microphone: "microphone";
		Camera: "camera";
		Screen: "screen";
		ScreenAudio: "screenAudio";
	}>;

	const MediaSource: Readonly<{
		Button: "button";
		Hotkey: "hotkey";
		PushToTalk: "push_to_talk";
		Pip: "pip";
		DeviceMenu: "device_menu";
		DesktopFloating: "desktop_floating";
		Popup: "popup";
		MutePopup: "mute_popup";
		RemoteAdmin: "remote_admin";
		RemoteAll: "remote_all";
		RoomSettings: "room_settings";
		Permission: "permission";
		System: "system";
		Join: "join";
		Reconnect: "reconnect";
		Leave: "leave";
		Background: "background";
		Quality: "quality";
		Transfer: "transfer";
	}>;

	const MediaReason: Readonly<{
		Unspecified: "unspecified";
		KeyUp: "key_up";
		Silence60s: "silence_60s";
		FocusLost: "focus_lost";
		ConnectionLost: "connection_lost";
		RightLost: "right_lost";
		KeyLost: "key_lost";
		ButtonDisabled: "button_disabled";
		NoHardware: "no_hardware";
		NoDevices: "no_devices";
		NotRoomSpeaker: "not_room_speaker";
		MutedBySystem: "muted_by_system";
		NoPermission: "no_permission";
		SafariNotReady: "safari_not_ready";
		NotReady: "not_ready";
		LocalVideoNotShown: "local_video_not_shown";
		TariffLimit: "tariff_limit";
		Disabled: "disabled";
		Manual: "manual";
		AutoAdded: "auto_added";
		DeviceRemoved: "device_removed";
		NoDevicesLeft: "no_devices_left";
		ReconnectRestore: "reconnect_restore";
		UserChoice: "user_choice";
		AutoMuteManyParticipants: "auto_mute_many_participants";
		MaxVideoUsers: "max_video_users";
		ResetMediaState: "reset_media_state";
		EmptyLocalStream: "empty_local_stream";
		BackgroundInitFailed: "background_init_failed";
		BackgroundRepublishFailed: "background_republish_failed";
		UserButton: "user_button";
		Hotkey: "hotkey";
		Pip: "pip";
		Popup: "popup";
		Floating: "floating";
		TrackEnded: "track_ended";
		AdminPersonal: "admin_personal";
		AdminAll: "admin_all";
		RoomSettings: "room_settings";
		PublishFailed: "publish_failed";
		CaptureCancelled: "capture_cancelled";
		SystemDenied: "system_denied";
		PublishTimeout: "publish_timeout";
		Hangup: "hangup";
		CallTransfer: "call_transfer";
		ReconnectFailed: "reconnect_failed";
	}>;

	const MediaLogEvent: Readonly<{
		LegacyText: "legacy.text";
		MicToggleRequested: "mic.toggle_requested";
		MicStateChanged: "mic.state_changed";
		MicApiCommand: "mic.api_command";
		MicCommandDropped: "mic.command_dropped";
		MicPttRelease: "mic.ptt_release";
		MicPttShortPress: "mic.ptt_short_press";
		MicDeviceSwitch: "mic.device_switch";
		MicDeviceSwitchResult: "mic.device_switch_result";
		MicDeviceListChanged: "mic.device_list_changed";
		MicNoiseSuppression: "mic.noise_suppression";
		MicTrackEnded: "mic.track_ended";
		MicTrackMutedByOs: "mic.track_muted_by_os";
		MicTrackUnmutedByOs: "mic.track_unmuted_by_os";
		MicSystemMute: "mic.system_mute";
		MicPermissionState: "mic.permission_state";
		MicGumFailed: "mic.gum_failed";
		MicGumOverconstrainedRelaxed: "mic.gum_overconstrained_relaxed";
		MicPublishFailed: "mic.publish_failed";
		MicMuteIntentEnforced: "mic.mute_intent_enforced";
		MicRepublish: "mic.republish";
		MicForcedReset: "mic.forced_reset";
		MicRemoteMuteReceived: "mic.remote_mute_received";
		MicPermissionChanged: "mic.permission_changed";
		MicJoinState: "mic.join_state";
		MicTalkingWhileMuted: "mic.talking_while_muted";
		CameraToggleRequested: "camera.toggle_requested";
		CameraStateChanged: "camera.state_changed";
		CameraApiCommand: "camera.api_command";
		CameraToggleRejected: "camera.toggle_rejected";
		CameraDeviceSwitch: "camera.device_switch";
		CameraDeviceSwitchResult: "camera.device_switch_result";
		CameraDeviceChanged: "camera.device_changed";
		CameraDeviceListChanged: "camera.device_list_changed";
		CameraQualityChanged: "camera.quality_changed";
		CameraBackgroundChanged: "camera.background_changed";
		CameraBackgroundFailed: "camera.background_failed";
		CameraMirrorChanged: "camera.mirror_changed";
		CameraTrackEnded: "camera.track_ended";
		CameraTrackMuted: "camera.track_muted";
		CameraTrackUnmuted: "camera.track_unmuted";
		CameraForcedOff: "camera.forced_off";
		CameraGumFailed: "camera.gum_failed";
		CameraGumOverconstrainedRelaxed: "camera.gum_overconstrained_relaxed";
		CameraPublishTimeout: "camera.publish_timeout";
		CameraPublishFailed: "camera.publish_failed";
		CameraPermissionChanged: "camera.permission_changed";
		CameraPermissionLost: "camera.permission_lost";
		CameraRemoteCommand: "camera.remote_command";
		CameraInitialState: "camera.initial_state";
		ScreenshareStartRequested: "screenshare.start_requested";
		ScreenshareStartBlocked: "screenshare.start_blocked";
		ScreenshareCaptureSucceeded: "screenshare.capture_succeeded";
		ScreenshareCaptureCancelled: "screenshare.capture_cancelled";
		ScreenshareCaptureFailed: "screenshare.capture_failed";
		ScreenshareCaptureAbandoned: "screenshare.capture_abandoned";
		ScreenshareDesktopSourceSelected: "screenshare.desktop_source_selected";
		ScreensharePublishSucceeded: "screenshare.publish_succeeded";
		ScreensharePublishFailed: "screenshare.publish_failed";
		ScreenshareTransfer: "screenshare.transfer";
		ScreenshareStopped: "screenshare.stopped";
		ScreenshareTrackEnded: "screenshare.track_ended";
		ScreenshareTrackMuted: "screenshare.track_muted";
		ScreenshareTrackUnmuted: "screenshare.track_unmuted";
		ScreensharePermissionLostWhileSharing: "screenshare.permission_lost_while_sharing";
		ScreenshareRemoteMutedByAdmin: "screenshare.remote_muted_by_admin";
		ScreenshareAdminActionSent: "screenshare.admin_action_sent";
		ScreenshareRemoteTrack: "screenshare.remote_track";
		ScreenshareFloatingWindowError: "screenshare.floating_window_error";
		RemoteMediaAdded: "remote_media.added";
		RemoteMediaRemoved: "remote_media.removed";
	}>;

	const THROTTLED_EVENTS: ReadonlyArray<ThrottleRule>;

	const THROTTLE_WINDOW_MS = 10000;

	const BUFFER_LIMIT = 300;

	const MediaLog: MediaLogService;

	class MediaLogService {
		write(entry: MediaLogEntry): void;
		attachSink(sink: MediaLogSink): () => void;
		requeue(records: MediaLogRecord[]): void;
		setContext(context: Partial<MediaLogContext>): void;
		/**
		 * Called by the engine whose call ends. Records written later, until the next call sets its context,
		 * are late echoes of the ended call (a device released after hangup): they keep its context, marked
		 * with `callEnded`, and never take on the next call's. The context of another, newer call (a transfer
		 * to a child call) is left in place.
		 */
		releaseContext(callUuid: string): void;
		/**
		 * Called where a new call starts, before its lobby and join write anything: the late echoes of an ended
		 * call stop here, so the new call's records go without a context until it sets its own. The context of
		 * a call still in progress is left in place.
		 */
		beginCall(): void;
		setRouteAvailable(available: boolean): void;
		resumeCollecting(): void;
		setConsoleMirror(isEnabled: () => boolean): void;
		describeDevice(infoOrTrack: MediaDeviceInfo | MediaStreamTrack): DeviceDescription;
		describeDeviceId(deviceId: unknown): string;
		describeConstraints(constraints: unknown): string;
		describeError(error: unknown): ErrorDescription;
	}

	function isSystemDeniedCaptureError(error: unknown): boolean;
}

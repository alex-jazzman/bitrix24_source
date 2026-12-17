import { Event, Loc, Type, Runtime } from 'main.core';

import {AbstractCall} from './abstract_call';
import { CallState, CallEvent, UserState, Provider, DisconnectReason, createReactionEnvelope, parseReactionEnvelope } from './types';
import { getPrimary } from './engine-registry';
import { MediaRenderer } from '../view/media-renderer';
import {SimpleVAD} from './simple_vad';
import {Hardware} from '../call_hardware';
import Util from '../util';
import {
	IceEscalationAction,
	decideConnectionStateAction,
	decideIceConnectionStateAction,
} from '../utils/ice-escalation-policy';
import {
	Call,
	CALL_STATE,
	MediaStreamsKinds,
	RecorderStatus,
	CloudRecordStatus,
	ConnectionType,
	LOG_LEVEL,
} from '../call_api.js';
import { CallLegacy, REPUBLISH_REASON } from '../call-api-legacy.js';
import { CallStreamManager, STREAM_MANAGER_SUPERSEDED, STREAM_MANAGER_WITHHELD } from '../media-stream-manager';
import { CallCommonRecordState, CallCommonRecordType } from '../call_common_record';
import { CallSettingsManager } from 'call.lib.settings-manager';
import {
	ReconnectOutcome,
	type ReconnectOutcomeType,
	ReconnectTarget,
	type ReconnectTargetType,
} from 'call.lib.reconnect-history';
import { toPeerUserId } from '../utils/to-peer-user-id';
import {
	MediaKind,
	MediaLog,
	MediaLogEvent,
	MediaLogLevel,
	MediaReason,
	MediaSource,
	isSystemDeniedCaptureError,
} from 'call.lib.media-log';

const ajaxActions = {
	decline: 'call.Call.decline',
	finish: 'call.CallManager.finish',
};

const clientEvents = {
	negotiationNeeded: 'Call::negotiationNeeded',
	connectionOffer: 'Call::connectionOffer',
	connectionAnswer: 'Call::connectionAnswer',
	iceCandidate: 'Call::iceCandidate',
	voiceStarted: 'Call::voiceStarted',
	voiceStopped: 'Call::voiceStopped',
	commonRecordState: 'Call::commonRecordState',
	microphoneState: 'Call::microphoneState',
	cameraState: 'Call::cameraState',
	videoPaused: 'Call::videoPaused',
	customMessage: 'Call::customMessage',
	reaction: 'Call::reaction',
	usersInvited: 'Call::usersInvited',
	userInviteTimeout: 'Call::userInviteTimeout',
};

const defaultConnectionOptions = {
	offerToReceiveVideo: true,
	offerToReceiveAudio: true
};

const signalingConnectionRefreshPeriod = 30000;
const signalingWaitReplyPeriod = 10000;
//var signalingWaitReplyPeriod = 5000;
const reinvitePeriod = 5500;
// Grace period before treating a stuck ICE 'disconnected' as a failure and escalating to the media server.
const disconnectedGracePeriod = 2000;

/**
 * Implements Call interface
 * Public methods:
 * - inviteUsers
 * - cancel
 * - answer
 * - decline
 * - hangup
 * - setMuted
 * - setVideoEnabled
 * - setCameraId
 * - setMicrophoneId
 *
 * Events:
 * - onCallStateChanged //not sure about this.
 * - onUserStateChanged
 * - onUserVoiceStarted
 * - onUserVoiceStopped
 * - onLocalMediaReceived
 * - onLocalMediaStopped
 * - onLocalMediaError
 * - onDeviceListUpdated
 * - onDestroy
 */

export class ServerPlainCall extends AbstractCall
{
	peers: { [key: number]: Peer };

	#isCloudRecordFeaturesEnabled: false;
	#cloudRecordState;

	#recorderState;
	#recorderStateHasChange;
	#copilotInitiator: boolean;

	#connectionType: boolean;

	#keepStreams: boolean;

	#screenShared: boolean;
	#screenSharedAt: ?number = null;

	// Set once the call has let go of its media, so a screen capture chosen after that is not taken up.
	#hasLeftCall: boolean = false;

	// Intent flags for sources whose capture is asynchronous (mic (re)capture, screen getDisplayMedia). They
	// hold the source in the media-switch expected set from the moment the user asks to broadcast it until the
	// capture settles, so a switch window cannot close subscribe-only mid-capture and leave the later offer
	// without the switch answer-timeout.
	#micUnmutePending: boolean = false;
	#screenSharePending: boolean = false;

	// Set while this engine keeps the camera button held for its own publishing. The button block is a
	// plain flag without a hold counter, so a release must be addressed: an unconditional one would also
	// clear blocks set for other reasons (legacy mobile peer, no access to the camera).
	#cameraPublishingHold: boolean;

	// Number of camera captures started by replaceLocalMediaStream() that have not settled yet. The captures
	// own the hold and give it up only when the last of them is over. They are not serialized - setCameraId()
	// on a device list change and onLocalVideoTrackUnmute() start their own - so counting them keeps the one
	// that finishes first from unblocking the button while another capture is still running.
	#cameraCaptureCount: number;

	// Per tag: the shared capture the published audio track was cloned from. A capture handing the same
	// source back leaves the publication alone, so a request that changed nothing about audio costs neither
	// a new track nor a swap in the sender.
	#publishedAudioSource: { [tag: string]: MediaStreamTrack };

	#onUnloadHandler: Function;
	#onOnlineHandler: Function;

	constructor(params)
	{
		super(params)

		this.invitePeriod = params.invitePeriod > 0 ? params.invitePeriod : Util.getCallInvitePeriod();

		this.callFromMobile = params.callFromMobile;
		this.state = params.state || '';

		this.peers = this.initPeers(this.users);

		this.signaling = new Signaling({
			call: this
		});

		this.deviceList = [];

		this.turnServer = Loc.getMessage('turn_server');
		this.turnServerLogin = Loc.getMessage('turn_server_login') || 'bitrix';
		this.turnServerPassword = Loc.getMessage('turn_server_password') || 'bitrix';

		this.iceServers = [
			{
				urls: `stun:${this.turnServer}`,
			},
			{
				urls: `turn:${this.turnServer}`,
				username: this.turnServerLogin,
				credential: this.turnServerPassword,
			},
		];

		this.userData = params.userData;

		this.#onUnloadHandler = this.#onUnload.bind(this);
		this.#onOnlineHandler = this.#onOnline.bind(this);

		this.enableMicAutoParameters = params.enableMicAutoParameters !== false;
		this.microphoneLevelInterval = null;
		this.mediaMutedBySystem = false;

		this.CallApi = null;
		this.#connectionType = ConnectionType.PeerToPeer;
		this.#keepStreams = false;
		this.#publishedAudioSource = {};

		this._reconnectionEventCount = 0;
		this.waitForAnswerTimeout = null;
		this.iceConnectionStateTimer = null;
		this.mediaSwitchWatchdogTimer = null;

		this.#isCloudRecordFeaturesEnabled = CallSettingsManager.plainCallCloudRecordingEnabled;

		this.#cloudRecordState = CloudRecordStatus.NONE;

		this.#recorderState = RecorderStatus.UNAVAILABLE;
		this.#copilotInitiator = false;

		this.#recorderStateHasChange = false;
		this._isCopilotFeaturesEnabled = CallSettingsManager.plainCallFollowUpEnabled;

		this.#screenShared = false;
		this.#cameraPublishingHold = false;
		this.#cameraCaptureCount = 0;

		Event.bind(window, 'unload', this.#onUnloadHandler);
		Event.bind(window, 'online', this.#onOnlineHandler);
	}

	get provider()
	{
		return Provider.Plain;
	}

	get hasConnectionData()
	{
		return Boolean(this.connectionData.mediaServerUrl && this.connectionData.roomData);
	}

	get isCopilotInitialized()
	{
		return this.#recorderState !== RecorderStatus.UNAVAILABLE || this.#recorderStateHasChange;
	}

	get isCopilotActive()
	{
		return this.#recorderState === RecorderStatus.ENABLED;
	}

	get isCopilotFeaturesEnabled()
	{
		return this._isCopilotFeaturesEnabled;
	}

	set isCopilotFeaturesEnabled(isCopilotFeaturesEnabled)
	{
		if (isCopilotFeaturesEnabled !== this._isCopilotFeaturesEnabled)
		{
			this._isCopilotFeaturesEnabled = isCopilotFeaturesEnabled;
		}
	}

	get isCopilotInitiator(): boolean
	{
		return this.#copilotInitiator;
	}

	/**
	 * @group CommonRecord
	 */
	get isCloudRecordFeaturesEnabled()
	{
		return this.#isCloudRecordFeaturesEnabled;
	}

	/**
	 * @group CommonRecord
	 */
	set isCloudRecordFeaturesEnabled(isCloudRecordFeaturesEnabled)
	{
		if (isCloudRecordFeaturesEnabled !== this.#isCloudRecordFeaturesEnabled)
		{
			this.#isCloudRecordFeaturesEnabled = isCloudRecordFeaturesEnabled;
		}
	}

	/**
	 * @group CommonRecord
	 */
	get isCloudRecordActive()
	{
		return this.#cloudRecordState === CloudRecordStatus.STARTED;
	}

	get useMediaServer(): boolean
	{
		return this.#connectionType === ConnectionType.MediaServer;
	}

	set keepStreams(keepStreams): void
	{
		this.#keepStreams = Boolean(keepStreams);
	}

	initPeers(userIds)
	{
		let peers = {};
		for (let i = 0; i < userIds.length; i++)
		{
			const userId = Number(userIds[i]);
			if (userId == this.userId)
			{
				continue;
			}

			peers[userId] = this.createPeer(userId);
		}
		return peers;
	};

	createPeer(userId)
	{
		return new Peer({
			call: this,
			userId: userId,
			ready: userId == this.initiatorId,
			signalingConnected: userId == this.initiatorId,
			isLegacyMobile: userId == this.initiatorId && this.callFromMobile,

			onMediaReceived: (e) =>
			{
				this.runCallback(CallEvent.onRemoteMediaReceived, e);
			},
			onMediaStopped: (e) =>
			{
				this.runCallback(CallEvent.onRemoteMediaStopped, e);
			},
			onStateChanged: this.#onPeerStateChanged.bind(this),
			onInviteTimeout: this.#onPeerInviteTimeout.bind(this),
			onRTCStatsReceived: this.#onPeerRTCStatsReceived.bind(this),
			onRTCQualityChanged: this.#onPeerRTCQualityChanged.bind(this),
			onNetworkProblem: (e) =>
			{
				this.runCallback(CallEvent.onNetworkProblem, e)
			},
			onReconnecting: (event) => {
				this.#onCallReconnecting(event);
			},
			onReconnected: (e) =>
			{
				this.#onCallReconnected(ReconnectTarget.Peer, e?.userId);
			},
			onReconnectSeriesOutcome: (e) => {
				this.#raisePeerSeriesOutcome(toPeerUserId(e.userId), e.outcome);
			},
			onUpdateLastUsedCameraId: () =>
			{
				this.runCallback(CallEvent.onUpdateLastUsedCameraId);
			}
		});
	};

	/**
	 * Returns call participants and their states
	 * @return {object} userId => user state
	 */
	getUsers()
	{
		let result = {};
		for (let userId in this.peers)
		{
			result[userId] = this.peers[userId].calculatedState;
		}
		return result;
	};

	isReady()
	{
		return this.ready;
	};

	setVideoEnabled = (event) => {
		if (this.videoEnabled == event.data.isCameraOn)
		{
			return;
		}

		const tag = 'main';
		this.videoEnabled = event.data.isCameraOn;
		this.#refreshMediaSwitchExpectedSources();
		const hasVideoTracks = this.localStreams[tag] && this.localStreams[tag].getVideoTracks().length > 0;
		this.#logMediaStateChanged(event.data, {
			event: MediaLogEvent.CameraStateChanged,
			kind: MediaKind.Camera,
			requested: event.data.isCameraOn,
			cameraReason: event.data.reason,
		}, this.ready ? null : MediaReason.NotReady);

		if (this.ready && hasVideoTracks !== this.videoEnabled)
		{
			if (!this.videoEnabled)
			{
				CallStreamManager.stopStream(MediaStreamsKinds.Camera);
			}

			this.replaceLocalMediaStream().then(() => {
				this.signaling.sendCameraState(this.users, this.videoEnabled);
			}).catch(() => {
				const kind = Util.MediaKind[MediaStreamsKinds.Camera];
				const mediaRenderer = new MediaRenderer({ kind });

				this.runCallback(CallEvent.onLocalMediaReceived, {
					tag,
					mediaRenderer,
					stream: mediaRenderer.stream,
				});
			});
		}
	};

	canChangeMediaDevices()
	{
		return !this.mediaMutedBySystem && !this.CallApi?.isMediaMutedBySystem;
	}

	#logMediaStateChanged(data, record, skipReason: ?string = null): void
	{
		// the initiator has already written the forced change or the join decision with its details
		const recordedByInitiator = [
			{ source: MediaSource.Background, reason: MediaReason.BackgroundRepublishFailed },
			{ source: MediaSource.Join, reason: MediaReason.UserChoice },
			{ source: MediaSource.Join, reason: MediaReason.AutoMuteManyParticipants },
			{ source: MediaSource.System, reason: MediaReason.ResetMediaState },
		];
		const isRecordedByInitiator = recordedByInitiator.some(
			({ source, reason }) => source === data.trace?.source && reason === data.trace?.reason,
		);
		if (isRecordedByInitiator)
		{
			return;
		}

		MediaLog.write({
			level: MediaLogLevel.Info,
			source: data.trace?.source ?? MediaSource.System,
			reason: data.trace?.reason ?? MediaReason.Unspecified,
			calledProgrammatically: Boolean(data.calledProgrammatically),
			applied: !skipReason,
			...(skipReason ? { skipped: true, skipReason } : {}),
			...record,
		});
	}

	setMuted = async (event) => {
		if (this.muted === event.data.isMicrophoneMuted)
		{
			return;
		}

		const tag = 'main';
		const audioTrack = this.localStreams[tag]?.getAudioTracks()?.[0];
		this.#logMediaStateChanged(event.data, {
			event: MediaLogEvent.MicStateChanged,
			kind: MediaKind.Microphone,
			requested: !event.data.isMicrophoneMuted,
		});

		if (!event.data.isMicrophoneMuted)
		{
			// Record the broadcast intent before the async (re)capture so an in-progress switch keeps its
			// window open for the microphone; a subscribe-only close during capture would send the later mic
			// offer without the switch answer-timeout and a lost answer would hang the latch again.
			this.#micUnmutePending = true;
			this.#refreshMediaSwitchExpectedSources();

			let permission;
			try
			{
				permission = await navigator.permissions.query({ name: 'microphone' });
			}
			catch (error)
			{
				// The Permissions API can be unavailable or reject; fall back to the capture path, which
				// settles the pending intent (clears the flag on success or failure). Leaving it set would keep
				// the microphone forever expected and hold the switch window open until the deadline recovers.
				await this.#tryUnmute(tag);

				return;
			}

			if (permission.state !== 'granted' || !audioTrack || audioTrack?.readyState === 'ended')
			{
				await this.#tryUnmute(tag);

				return;
			}
		}

		this.muted = event.data.isMicrophoneMuted;
		this.#micUnmutePending = false;

		if (this.muted && this.CallApi && this.CallApi.isAudioPublished())
		{
			this.CallApi.disableAudio({ calledFrom: 'setMuted' });
		}
		else if (!this.muted)
		{
			this.CallApi.enableAudio({ calledFrom: 'setMuted' });
		}

		if (audioTrack)
		{
			audioTrack.enabled = !this.muted;
		}

		this.signaling.sendMicrophoneState(this.users, this.getOutgoingMicrophoneState());
		this.sendTalkingState();
		this.#refreshMediaSwitchExpectedSources();
	};

	applyMicrophoneMutedBySystem(muted: boolean): void
	{
		// a media system mute keeps the microphone off for the peer whatever the device input does
		const mediaMutedBySystem = this.mediaMutedBySystem || Boolean(this.CallApi?.isMediaMutedBySystem);
		this.signaling.sendMicrophoneState(this.users, !mediaMutedBySystem && this.getOutgoingMicrophoneState());
		if (this.useMediaServer)
		{
			// Call from call_api.js (large rooms) is frozen and has no such method
			this.CallApi?.setMicrophoneMutedBySystem?.(muted);
		}
	}

	// While the call runs peer-to-peer the media server publication is not told about system mutes, so
	// it may hold a stale one either way: sync the current state once the call goes through the media
	// server again.
	#reapplyMicrophoneMutedBySystem(): void
	{
		if (this.useMediaServer)
		{
			this.CallApi?.setMicrophoneMutedBySystem?.(this.microphoneMutedBySystem);
		}
	}

	async #tryUnmute(tag)
	{
		try
		{
			await this.replaceLocalAudioStream(tag);
			this.muted = false;

			const audioTrack = this.localStreams[tag]?.getAudioTracks()?.[0];

			if (audioTrack)
			{
				audioTrack.enabled = true;
			}

			if (this.useMediaServer)
			{
				await this.CallApi.enableAudio({ calledFrom: 'setMuted' });
			}

			this.signaling.sendMicrophoneState(this.users, this.getOutgoingMicrophoneState());
			this.sendTalkingState();
			this.#micUnmutePending = false;
			this.#refreshMediaSwitchExpectedSources();
		}
		catch (error)
		{
			Hardware.isMicrophoneMuted = true;
			this.#micUnmutePending = false;
			this.#refreshMediaSwitchExpectedSources();
		}
	}


	setCameraId(cameraId)
	{
		if (this.cameraId === cameraId)
		{
			return;
		}

		this.cameraId = cameraId;
		void this.CallApi?.switchActiveVideoDevice(this.cameraId);

		if (this.ready && this.mediaMutedBySystem)
		{
			this.runCallback(CallEvent.onNeedResetMediaDevicesState);
			this.changedMediaMutedBySystem(false);
		}
		else if (this.ready && Hardware.isCameraOn)
		{
			this.runCallback('onUpdateLastUsedCameraId');
			Runtime.debounce(this.replaceLocalMediaStream, 100, this)();
		}
	}

	setMicrophoneId(microphoneId)
	{
		if (this.microphoneId === microphoneId)
		{
			return;
		}

		this.microphoneId = microphoneId;
		void this.CallApi?.switchActiveAudioDevice(this.microphoneId);

		if (this.ready)
		{
			if (this.mediaMutedBySystem)
			{
				return;
			}
			Runtime.debounce(this.replaceLocalAudioStream, 100, this)();
		}
	}

	setUseMediaServer(useMediaServer)
	{
		clearTimeout(this.iceConnectionStateTimer);
		let targetConnectionType;
		if (useMediaServer && !this.useMediaServer)
		{
			targetConnectionType = ConnectionType.MediaServer;
		}
		else if (!useMediaServer && this.useMediaServer)
		{
			targetConnectionType = ConnectionType.PeerToPeer;
		}
		else
		{
			return true;
		}

		this.CallApi?.setLog?.(
			`Starting connection type switch to ${targetConnectionType} (peers: ${Object.keys(this.peers).length})`,
			LOG_LEVEL.INFO,
		);

		// Announce the switch first. switchConnectionType is fire-and-forget over the signaling socket,
		// so if the socket is already down the peer would never learn about the switch. Abort before
		// destroying P2P to avoid a one-sided local latch; the caller retries instead.
		if (this.CallApi && this.CallApi.switchConnectionType(targetConnectionType) === false)
		{
			this.CallApi.setLog?.(
				`Connection type switch to ${targetConnectionType} aborted: signaling socket is down, P2P kept`,
				LOG_LEVEL.WARNING,
			);

			return false;
		}

		this.#connectionType = targetConnectionType;
		this.#reapplyMicrophoneMutedBySystem();

		if (useMediaServer)
		{
			this.CallApi?.setLog?.(
				`Tearing down ${Object.keys(this.peers).length} P2P connection(s) for the media server switch`,
				LOG_LEVEL.INFO,
			);

			this.#raisePeerSeriesEscalated();

			for (const peer of Object.values(this.peers))
			{
				peer._destroyPeerConnection();
			}

			// The negotiation that would have released a pending camera hold dies with these connections:
			// an answer to an already sent offer is dropped by the connection id guard.
			this.#releaseCameraPublishingHold();
		}

		this.#updateOutgoingTracks();

		if (useMediaServer && this.CallApi && !Hardware.isMicrophoneMuted && this.CallApi.isAudioPublished())
		{
			this.CallApi.setLog?.('Republishing the microphone after the media server switch', LOG_LEVEL.INFO);
			// On P2P->MediaServer switch the microphone was already published to CallApi during the P2P phase,
			// so isAudioPublished() stays true and #updateMediaServerTracks skips it. Republish it proactively;
			// otherwise it recovers only reactively after the peer's ~7.5s subscription timeout, delaying audio.
			// Gate on isAudioPublished(): if audio is not yet published, #updateMediaServerTracks->enableAudio()
			// establishes it, and a parallel republish would race that publication over the same source/cid.
			this.CallApi.republishTrack(MediaStreamsKinds.Microphone, REPUBLISH_REASON.mediaServerSwitch);
		}

		if (useMediaServer)
		{
			// Bound the whole switch: even if SDP answers arrive, the SFU media path may never come up
			// (e.g. UDP to TURN blocked, ICE stuck at 'new' rather than 'failed'), which the answer-latch
			// timeout does not catch. Escalate to the existing reconnect if it does not complete in time.
			// Arm after the outgoing tracks were queued above: the readiness check run when the window
			// opens must see the pending publications, otherwise it would read the still-empty publisher as
			// subscribe-only and release the deadline before the publication even negotiates. The window
			// flag is set synchronously here, before the queued offers reach their (async) answer-timer
			// arming, so those offers stay protected.
			this.#armMediaSwitchWatchdog();
		}
		else
		{
			this.#clearMediaSwitchWatchdog();
			this.setRecorderState(RecorderStatus.PAUSED);
		}

		return true;
	}

	#armMediaSwitchWatchdog()
	{
		this.#clearMediaSwitchWatchdog();
		// A fresh switch starts clean; a re-arm from #onCallReconnected has already consumed the flag.
		this.mediaSwitchInterrupted = false;

		// Bound the whole switch on real media connectivity, not on a publish acknowledgement. After the
		// P2P teardown the participant depends on the SFU path (publisher for what it broadcasts,
		// subscriber for incoming media), so arm unconditionally — a subscribe-only participant whose
		// subscriber path never comes up must be recovered too. Released on the MediaConnected signal
		// (publisher/subscriber ICE 'connected'); the deadline escalates to the existing reconnect otherwise.
		//
		// Arm the deadline before opening the window: setMediaSwitchInProgress(true) can synchronously emit
		// MediaConnected when the transport is already connected, and its handler clears the deadline. If
		// the timer were created afterwards it would outlive that release and fire a false reconnect.
		const deadlineMs = Util.getMediaSwitchParams().deadlineMs ?? 15000;
		this.mediaSwitchWatchdogTimer = setTimeout(() => this.#onMediaSwitchWatchdogTimeout(), deadlineMs);

		// Which sources this participant is about to publish. #updateOutgoingTracks() enables the live,
		// permitted sources asynchronously (camera/screen capture awaits getUserMedia/getDisplayMedia), so
		// their sender tracks are not visible yet when the window opens. Tell the CallApi the full set so
		// the switch counts as complete only once every expected source is actually published and
		// connected: a partial media path (mic up while camera still capturing) must not release the
		// deadline or close the window and leave the pending camera/screen offer without a lost-answer bound.
		this.CallApi?.setMediaSwitchInProgress?.(true, this.#computeMediaSwitchExpectedSources());
	}

	#computeMediaSwitchExpectedSources(): Array
	{
		const expectedSources = [];
		if ((!Hardware.isMicrophoneMuted && Util.havePermissionToBroadcast('mic')) || this.#micUnmutePending)
		{
			expectedSources.push(MediaStreamsKinds.Microphone);
		}
		if (Hardware.isCameraOn && Util.havePermissionToBroadcast('cam'))
		{
			expectedSources.push(MediaStreamsKinds.Camera);
		}
		if ((this.isScreenSharingStarted() && Util.havePermissionToBroadcast('screenshare')) || this.#screenSharePending)
		{
			expectedSources.push(MediaStreamsKinds.Screen);
		}

		return expectedSources;
	}

	#refreshMediaSwitchExpectedSources()
	{
		// The user changed what they broadcast (muted the mic, turned the camera off/on, started or stopped
		// sharing) while the P2P->SFU switch window is still open. Recompute the expected set from the current
		// hardware intent: a source the user deliberately dropped must leave the set so the switch can complete
		// instead of waiting out the deadline on a publication that will never come, while an internal
		// republication (hardware still on) keeps its source expected. A no-op unless a switch is in progress.
		if (!this.CallApi?.isMediaSwitchInProgress?.())
		{
			return;
		}

		this.CallApi?.setMediaSwitchInProgress?.(true, this.#computeMediaSwitchExpectedSources());
	}

	#onMediaSwitchConnected = () => {
		// The SFU media path is confirmed up (ICE 'connected'; the receiving path alone when nothing is
		// broadcast). Release the overall deadline, but keep the switch window — and with it the per-offer
		// answer timeout — open until the switch is fully over: a later offer in the same burst (e.g.
		// screen audio after screen video) still needs its lost-answer protection.
		this.#clearMediaSwitchDeadline();
		// The switch reached its media path, so a later reconnect is no longer "interrupting a switch".
		this.mediaSwitchInterrupted = false;
	};

	#clearMediaSwitchDeadline()
	{
		if (this.mediaSwitchWatchdogTimer)
		{
			clearTimeout(this.mediaSwitchWatchdogTimer);
			this.mediaSwitchWatchdogTimer = null;
		}
	}

	#clearMediaSwitchWatchdog()
	{
		this.CallApi?.setMediaSwitchInProgress?.(false);
		this.#clearMediaSwitchDeadline();
	}

	#onMediaSwitchWatchdogTimeout()
	{
		this.mediaSwitchWatchdogTimer = null;

		this.CallApi?.setLog?.(
			'Media switch watchdog: the switch to the media server did not complete within the deadline, recovering',
			LOG_LEVEL.WARNING,
		);

		this.CallApi?.reconnectAfterMediaSwitchTimeout?.();

		// reconnectAfterMediaSwitchTimeout emits Reconnecting synchronously, but the timer was already
		// nulled above, so #onCallReconnecting reads no armed switch and records mediaSwitchInterrupted =
		// false. The switch is in fact still unconfirmed, so mark it interrupted here (after that handler
		// ran) to have the watchdog re-armed once this recovery reconnects.
		this.mediaSwitchInterrupted = true;
	}

	getCurrentMicrophoneId()
	{
		if (!this.localStreams['main'])
		{
			return this.microphoneId;
		}

		const audioTracks = this.localStreams['main'].getAudioTracks();
		if (audioTracks.length > 0)
		{
			const audioTrackSettings = audioTracks[0].getSettings();
			return audioTrackSettings.deviceId;
		}
		else
		{
			return this.microphoneId;
		}
	};

	/**
	 * @param { Object } commonRecordState
	 * @param { string } commonRecordState.action
	 * @param { string } commonRecordState.type
	 * @param { Date } commonRecordState.date
	 */
	sendLocalRecordState(commonRecordState)
	{
		if (!this.updateCommonRecordState({ ...commonRecordState, senderId: this.userId }))
		{
			return;
		}

		const users = [this.userId, ...this.users];

		this.signaling.sendLocalRecordState(users, this.commonRecordState);
	}

	stopSendingStream(tag)
	{
		//todo: implement
	};

	allowVideoFrom(userList)
	{
		//todo: implement
	};

	/**
	 * The journal delivers to the last attached CallApi: one that is let go keeps receiving records
	 * nobody sends, so its sink is detached and the unsent queue goes back to the journal.
	 */
	#releaseMediaLogSink(): void
	{
		MediaLog.requeue(this.CallApi?.takeUnsentLogRecords?.());
	}

	#setMediaLogContext()
	{
		MediaLog.setContext({
			callUuid: this.uuid,
			userId: this.userId,
			engine: 'serverPlain',
			isDesktop: Util.isDesktop(),
			desktopApi: window.BXDesktopSystem?.ApiVersion?.() ?? null,
		});
	}

	/**
	 * Invites users to participate in the call.
	 *
	 * This engine sends no invite request of its own - only `sendUsersInvited` - so there is no
	 * refusal to report and the promise always resolves. The chain is returned all the same, to
	 * keep the declared type of the contract honest.
	 **/
	inviteUsers(config: {users: number[], localStream: MediaStream, show?: boolean} = {}): Promise
	{
		const users = Type.isArray(config.users) ? config.users : Object.keys(this.peers);
		// read before the entry into the conference, which marks the call connected
		const isFirstInvite = this.state !== CallState.Connected;
		this.beginParticipation();
		this.#setMediaLogContext();

		if (config.localStream instanceof MediaStream && !this.localStreams["main"])
		{
			this.localStreams["main"] = config.localStream;
		}

		this.subscribeHardwareChanges();

		return this.getLocalMediaStream("main", true)
			.then(() =>
			{
				return this.attachToConference();
			})
			.then(() =>
			{
				if (!this.ready)
				{
					this.#beforeLeaveCall();
					return;
				}

				clearTimeout(this.waitForAnswerTimeout);
				this.waitForAnswerTimeout = setTimeout(() =>
				{
					this.#onNoAnswer();
				}, this.invitePeriod);

				for (let i = 0; i < users.length; i++)
				{
					const userId = Number(users[i]);
					if (!this.peers[userId])
					{
						this.peers[userId] = this.createPeer(userId);
					}

					// The call shows up in the chat before the capture is over, so the user may have answered
					// already: his answer found nothing to send, and inviting him again would drop it. A later
					// invite of a user still marked ready is a way to bring back a lost connection - it goes on.
					if (isFirstInvite && this.peers[userId].isReady())
					{
						// An answer given after the capture has sent media already: the connection is up or, when
						// the other side leads it, the peer is waiting for its offer - asking again gets two offers.
						const peer = this.peers[userId];
						if (!peer.peerConnection && !peer.negotiationNeededReplyTimeout)
						{
							this.sendAllStreams(userId);
						}

						continue;
					}

					this.peers[userId].onInvited();
				}

				if (config.userData && config.show)
				{
					this.signaling.sendUsersInvited({
						users: config.userData,
					});
				}
			})
			.catch((e) =>
			{
				console.error(e);
				this.#beforeLeaveCall();
				this.runCallback(CallEvent.onCallFailure, e);
			});
	};

	attachToConference()
	{
		if (this.CallApi && this.CallApi.getState() === CALL_STATE.CONNECTED)
		{
			return Promise.resolve();
		}

		return new Promise((resolve, reject) =>
		{
			try
			{
				this.#releaseMediaLogSink();
				if (Util.canUseNewCallApi(this.connectionData.roomType))
				{
					this.CallApi = new Call(this.userId);
				}
				else
				{
					this.CallApi = new CallLegacy(this.userId);
				}
				this.CallApi.needToStopStreams = false;

				if (!this.CallApi)
				{
					this.log("Error: could not create Plain call");
					return reject({code: "PLAIN_NO_CALL"});
				}

				this.bindCallEvents();
				this.#reapplyMicrophoneMutedBySystem();

				this.CallApi.on('Connected', () => {
					if (this.isReconnecting && !this.#isAnyOneReconnecting())
					{
						this.isReconnecting = false;
					}
					// A join that took retries arrives as Connected: the SDK sends Reconnected only once
					// the call has been established. Left open, the series of such a join would be
					// continued by a real reconnect later in the call.
					this.reconnectHistory.updateLastEntry({
						target: ReconnectTarget.MediaServer,
						isSuccessful: true,
					});
					this.CallApi.on('Failed', this.#onCallDisconnected);

					this.state = CallState.Connected;
					this.runCallback(CallEvent.onJoin, {
						local: true
					});

					resolve();
				});

				this.CallApi.on('Failed', (e) =>
				{
					reject(e);
				});

				if (!this.ready)
				{
					return reject({code: "PLAIN_NO_CALL"});
				}

				this.CallApi.connect({
					roomId: this.uuid,
					userId: this.userId,
					videoBitrate: 1_000_000,
					videoSimulcast: true,
					audioDeviceId: this.microphoneId,
					videoDeviceId: this.cameraId,
					autoSubscribe: true,
					...this.connectionData,
				});
			}
			catch (e)
			{
				reject(e);
			}
		});
	};

	/**
	 * Kills a zombie media room whose call is already finished on the portal.
	 * An empty room is invisible to the call controller until someone joins,
	 * so the only reliable way to close it is to connect with a bare data
	 * channel and ask the media server to close the whole room.
	 */
	destroyZombieRoom(): Promise<void>
	{
		return new Promise((resolve, reject) =>
		{
			let closeTimeout = null;
			const finish = (error) =>
			{
				if (!closeTimeout)
				{
					return;
				}
				clearTimeout(closeTimeout);
				closeTimeout = null;

				if (this.CallApi)
				{
					try
					{
						// true asks the media server to close the whole room,
						// false just disconnects a half-established session
						this.CallApi.hangup(!error);
					}
					catch (hangupError)
					{
						this.log('Zombie room hangup error', hangupError);
					}
					this.CallApi.releaseGlobalSubscriptions?.();
					this.CallApi = null;
				}

				error ? reject(error) : resolve();
			};

			closeTimeout = setTimeout(() => finish(new Error('Zombie room close timeout')), 5000);

			try
			{
				this.CallApi = Util.canUseNewCallApi(this.connectionData.roomType)
					? new Call(this.userId)
					: new CallLegacy(this.userId);
				// a short session only to close the room: the journal records of the new call must not leave through it
				this.#releaseMediaLogSink();
				this.CallApi.needToStopStreams = false;

				this.CallApi.on('Connected', () => finish(null));
				this.CallApi.on('Failed', (error) => finish(error || new Error('Zombie room connect failed')));

				this.CallApi.connect({
					roomId: this.uuid,
					userId: this.userId,
					autoSubscribe: false,
					...this.connectionData,
				});
			}
			catch (error)
			{
				finish(error);
			}
		});
	}

	bindCallEvents(): void
	{
		this.CallApi.on('ParticipantJoined', this.#onParticipantJoined);
		this.CallApi.on('ParticipantLeaved', this.#onParticipantLeaved);
		this.CallApi.on('ParticipantReconnecting', this.#onParticipantReconnecting);
		this.CallApi.on('ParticipantReconnected', this.#onParticipantReconnected);
		this.CallApi.on('MessageReceived', this.#onCallMessageReceived);
		this.CallApi.on('PublishSucceed', this.#onLocalMediaRendererAdded);
		this.CallApi.on('MediaConnected', this.#onMediaSwitchConnected);
		this.CallApi.on('PublishPaused', this.#onLocalMediaRendererMuteToggled);
		this.CallApi.on('MediaMutedBySystem', this.#onMediaMutedBySystem);
		this.CallApi.on('ToggleRemoteParticipantVideo', this.#onToggleRemoteParticipantVideo);
		this.CallApi.on('TrackSubscriptionFailed', this.#onTrackSubscriptionFailed);
		this.CallApi.on('RemoteMediaAdded', this.#onRemoteMediaAdded);
		this.CallApi.on('RemoteMediaRemoved', this.#onRemoteMediaRemoved);
		this.CallApi.on('RemoteMediaMuted', this.#onRemoteMediaMuteToggled);
		this.CallApi.on('RemoteMediaUnmuted', this.#onRemoteMediaMuteToggled);
		this.CallApi.on('VoiceStarted', this.#onEndpointVoiceStart);
		this.CallApi.on('VoiceEnded', this.#onEndpointVoiceEnd);
		this.CallApi.on('RecorderStatusChanged', this.#onRecorderStatusChanged);
		this.CallApi.on('CloudRecordStatusChanged', this.#onCloudRecordStatusChanged);
		this.CallApi.on('Reconnecting', this.#onCallReconnecting);
		this.CallApi.on('Reconnected', this.#onSdkReconnected);
		this.CallApi.on('ReconnectingFailed', this.#onCallReconnectingFailed);
		this.CallApi.on('Disconnected', this.#onCallDisconnected);
		this.CallApi.on('CallStatsReceived', this.#onCallStatsReceived);
		this.CallApi.on('ConnectionQualityChanged', this.#onConnectionQualityChanged);
		this.CallApi.on('QoSStateChanged', this.#onQoSStateChanged);
		this.CallApi.on('QoSNotifyRequested', this.#onQoSNotifyRequested);
		this.CallApi.on('ConnectionTypeChanged', this.#onConnectionTypeChanged);
	}

	removeCallEvents(): void
	{
		if (this.CallApi)
		{
			this.CallApi.on('ParticipantJoined', BX.DoNothing);
			this.CallApi.on('ParticipantLeaved', BX.DoNothing);
			this.CallApi.on('ParticipantReconnecting', BX.DoNothing);
			this.CallApi.on('ParticipantReconnected', BX.DoNothing);
			this.CallApi.on('MessageReceived', BX.DoNothing);
			this.CallApi.on('PublishSucceed', BX.DoNothing);
			this.CallApi.on('MediaConnected', BX.DoNothing);
			this.CallApi.on('PublishPaused', BX.DoNothing);
			this.CallApi.on('MediaMutedBySystem', BX.DoNothing);
			this.CallApi.on('ToggleRemoteParticipantVideo', BX.DoNothing);
			this.CallApi.on('TrackSubscriptionFailed', BX.DoNothing);
			this.CallApi.on('RemoteMediaAdded', BX.DoNothing);
			this.CallApi.on('RemoteMediaRemoved', BX.DoNothing);
			this.CallApi.on('RemoteMediaMuted', BX.DoNothing);
			this.CallApi.on('RemoteMediaUnmuted', BX.DoNothing);
			this.CallApi.on('VoiceStarted', BX.DoNothing);
			this.CallApi.on('VoiceEnded', BX.DoNothing);
			this.CallApi.on('RecorderStatusChanged', BX.DoNothing);
			this.CallApi.on('CloudRecordStatusChanged', BX.DoNothing);
			this.CallApi.on('Reconnecting', BX.DoNothing);
			this.CallApi.on('Reconnected', BX.DoNothing);
			this.CallApi.on('ReconnectingFailed', BX.DoNothing);
			this.CallApi.on('Disconnected', BX.DoNothing);
			this.CallApi.on('CallStatsReceived', this.#onCallStatsReceived);
			this.CallApi.on('ConnectionQualityChanged', BX.DoNothing);
			this.CallApi.on('QoSStateChanged', BX.DoNothing);
			this.CallApi.on('QoSNotifyRequested', BX.DoNothing);
			this.CallApi.on('Failed', BX.DoNothing);
			this.CallApi.on('ConnectionTypeChanged', BX.DoNothing);
		}
	}

	subscribeHardwareChanges()
	{
		Hardware.subscribe(Hardware.Events.onChangeMicrophoneMuted, this.setMuted);
		Hardware.subscribe(Hardware.Events.onChangeCameraOn, this.setVideoEnabled);
	};

	unsubscribeHardwareChanges()
	{
		Hardware.unsubscribe(Hardware.Events.onChangeMicrophoneMuted, this.setMuted);
		Hardware.unsubscribe(Hardware.Events.onChangeCameraOn, this.setVideoEnabled);
	};

	getMediaConstraints(options = {})
	{
		const audio = options.audioEnabled === false ? false :  {};
		const video = options.videoEnabled ? {} : false;
		const hdVideo = !!options.hdVideo;
		const supportedConstraints = navigator.mediaDevices.getSupportedConstraints ? navigator.mediaDevices.getSupportedConstraints() : {};

		if (audio)
		{
			if (this.microphoneId)
			{
				audio.deviceId = { exact: this.microphoneId };
			}

			if (!this.enableMicAutoParameters)
			{
				if (supportedConstraints.echoCancellation)
				{
					audio.echoCancellation = false;
				}
				if (supportedConstraints.noiseSuppression)
				{
					audio.noiseSuppression = false;
				}
				if (supportedConstraints.autoGainControl)
				{
					audio.autoGainControl = false;
				}
			}
		}

		if (video)
		{
			//video.aspectRatio = 1.7777777778;
			if (this.cameraId)
			{
				video.deviceId = {exact: this.cameraId};
			}

			if (hdVideo)
			{
				video.width = {ideal: 1280};
				video.height = {ideal: 720};
			}
		}

		return {audio: audio, video: video};
	};

	/**
	 * Recursively tries to get user media stream with array of constraints
	 *
	 * @param constraintsArray array of constraints objects
	 * @param lastError error from navigator.mediaDevices.getUserMedia
	 * @returns {Promise}
	 */
	async getUserMedia(constraintsArray, lastError): Promise<{stream: MediaStream, error: ?Error}>
	{
		const currentConstraints = constraintsArray[0];

		try
		{
			const stream = await CallStreamManager.getUserMedia(currentConstraints);

			return { stream, error: lastError };
		}
		catch (error)
		{
			if (error?.name === STREAM_MANAGER_SUPERSEDED || error?.name === STREAM_MANAGER_WITHHELD)
			{
				// Superseded by a newer device selection, or withheld on purpose - neither is a media
				// failure. Don't fall back through the remaining constraints: after a supersession a
				// fallback capture would register behind the newest request and unseat the device it
				// selected, and after a withholding it would open the camera for an attempt that ends the
				// same way. Rethrow: callers already handle a getUserMedia rejection.
				throw error;
			}

			this.log('getUserMedia error: ', error);
			this.log('Current constraints', currentConstraints);

			if (constraintsArray.length > 1)
			{
				return this.getUserMedia(constraintsArray.slice(1), error);
			}

			this.log('Last fallback constraints used, failing');
			throw error;
		}
	}

	getLocalMediaStream(tag, fallbackToAudio)
	{
		if (!Type.isStringFilled(tag))
		{
			tag = 'main';
		}

		if (this.localStreams[tag])
		{
			if (tag === 'main')
			{
				// a stream handed over by config.localStream never passes the capture below
				this.watchLocalMicrophone(this.localStreams[tag].getAudioTracks()[0]);
			}
			const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
			const kind = Util.MediaKind[MediaStreamsKinds.Camera];
			const mediaRenderer = new MediaRenderer({ kind, track });

			this.runCallback(CallEvent.onLocalMediaReceived, {
				tag,
				mediaRenderer,
				stream: mediaRenderer.stream,
			});

			return Promise.resolve(this.localStreams[tag]);
		}

		this.log('Requesting access to media devices');

		return new Promise((resolve, reject) => {
			if (!Hardware.isCameraOn)
			{
				const constraintsArray = [this.getMediaConstraints({ videoEnabled: false })];

				this.getUserMedia(constraintsArray).then((result) => {
					this.log('Local media stream received');
					const stream = new MediaStream(result.stream.getVideoTracks().map((track) => track.clone()));
					this.localStreams[tag] = stream;

					// Audio goes through the single publication path: the call publishes a clone of its own, so a
					// local teardown never reaches the shared capture.
					result.stream.getAudioTracks().forEach((track) => this.#publishAudioTrack(tag, track));

					const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
					const kind = Util.MediaKind[MediaStreamsKinds.Camera];
					const mediaRenderer = new MediaRenderer({ kind, track });

					this.runCallback(CallEvent.onLocalMediaReceived, {
						tag,
						mediaRenderer,
						stream: mediaRenderer.stream,
					});
					this.setPublishingState(MediaStreamsKinds.Camera, true);

					if (tag === 'main')
					{
						this.attachVoiceDetection();
						this.watchLocalMicrophone(this.localStreams[tag].getAudioTracks()[0]);
						if (Hardware.isMicrophoneMuted)
						{
							const audioTracks = stream.getAudioTracks();
							if (audioTracks[0])
							{
								audioTracks[0].enabled = false;
							}
						}
					}

					if (this.deviceList.length === 0)
					{
						Hardware.getCurrentDeviceList().then((deviceList) => {
							this.deviceList = deviceList;
							this.runCallback(CallEvent.onDeviceListUpdated, {
								deviceList: this.deviceList,
							});
						});
					}

					resolve(this.localStreams[tag]);
				}).catch((error) => {
					this.log('Could not get local media stream.', error);
					this.log('Request constraints: .', constraintsArray);
					this.runCallback('onLocalMediaError', { tag, error });

					if (fallbackToAudio)
					{
						this.runCallback(CallEvent.onGetUserMediaFailed, {
							error,
							options: { audio: true },
						});

						reject(error);

						return;
					}

					const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
					const kind = Util.MediaKind[MediaStreamsKinds.Camera];
					const mediaRenderer = new MediaRenderer({ kind, track });

					this.localStreams[tag] = mediaRenderer.stream;

					this.runCallback(CallEvent.onLocalMediaReceived, {
						tag,
						mediaRenderer,
						stream: mediaRenderer.stream,
					});

					resolve(mediaRenderer.stream);
				}).finally(() => {
					if (!this.isAnyoneParticipating())
					{
						this.setPublishingState(MediaStreamsKinds.Camera, false);
					}
				});

				return;
			}

			const videoConstraintsArray = [
				this.getMediaConstraints({ videoEnabled: true, hdVideo: true, audioEnabled: false }),
				this.getMediaConstraints({ videoEnabled: true, hdVideo: false, audioEnabled: false }),
			];
			const audioConstraintsArray = [this.getMediaConstraints({ videoEnabled: false })];

			const videoPromise = this.getUserMedia(videoConstraintsArray)
				.catch((error) => ({ stream: null, error }));
			const audioPromise = this.getUserMedia(audioConstraintsArray)
				.catch((error) => ({ stream: null, error }));

			Promise.all([videoPromise, audioPromise]).then(([videoResult, audioResult]) => {
				if (!videoResult.stream && !audioResult.stream)
				{
					const error = videoResult.error || audioResult.error;
					this.log('Could not get local media stream.', error);
					this.runCallback('onLocalMediaError', { tag, error });
					this.runCallback(CallEvent.onGetUserMediaFailed, { error, options: { video: true } });
					if (fallbackToAudio)
					{
						this.runCallback(CallEvent.onGetUserMediaFailed, { error, options: { audio: true } });
					}
					reject(error);
					return;
				}

				this.log('Local media stream received');
				const stream = new MediaStream();

				if (videoResult.stream)
				{
					videoResult.stream.getVideoTracks().forEach((track) => stream.addTrack(track.clone()));
				}

				this.localStreams[tag] = stream;

				// Audio goes through the single publication path: the call publishes a clone of its own, so a
				// local teardown never reaches the shared capture.
				if (audioResult.stream)
				{
					audioResult.stream.getAudioTracks().forEach((track) => this.#publishAudioTrack(tag, track));
				}

				stream.getVideoTracks().forEach((track) => {
					track.addEventListener('ended', () => this.onLocalVideoTrackEnded(), { once: true });
					track.addEventListener('mute', () => this.onLocalVideoTrackMute());
					track.addEventListener('unmute', () => this.onLocalVideoTrackUnmute());
				});

				const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
				const kind = Util.MediaKind[MediaStreamsKinds.Camera];
				const mediaRenderer = new MediaRenderer({ kind, track });

				this.runCallback(CallEvent.onLocalMediaReceived, {
					tag,
					mediaRenderer,
					stream: mediaRenderer.stream,
				});
				// the camera can be the one kind the capture did not hand over - an effect that could not
				// start releases it and leaves the microphone - and then there is no publication to
				// announce: the interface would light a camera the call has no video for
				this.setPublishingState(MediaStreamsKinds.Camera, stream.getVideoTracks().length > 0);

				if (tag === 'main')
				{
					this.attachVoiceDetection();
					this.watchLocalMicrophone(this.localStreams[tag].getAudioTracks()[0]);
					if (Hardware.isMicrophoneMuted)
					{
						const audioTracks = stream.getAudioTracks();
						if (audioTracks[0])
						{
							audioTracks[0].enabled = false;
						}
					}
				}

				if (this.deviceList.length === 0)
				{
					Hardware.getCurrentDeviceList().then((deviceList) => {
						this.deviceList = deviceList;
						this.runCallback(CallEvent.onDeviceListUpdated, {
							deviceList: this.deviceList,
						});
					});
				}

				const hasActiveVideoTrack = stream.getVideoTracks()[0]?.readyState === 'live';
				if (!hasActiveVideoTrack && videoResult.error)
				{
					this.runCallback(CallEvent.onGetUserMediaFailed, {
						error: videoResult.error,
						options: { video: true },
					});
				}

				resolve(this.localStreams[tag]);
			}).catch((error) => {
				this.log('Could not get local media stream.', error);
				this.runCallback('onLocalMediaError', { tag, error });

				this.runCallback(CallEvent.onGetUserMediaFailed, {
					error,
					options: { video: true },
				});

				if (fallbackToAudio)
				{
					this.runCallback(CallEvent.onGetUserMediaFailed, {
						error,
						options: { audio: true },
					});
				}

				reject(error);
			}).finally(() => {
				if (!this.isAnyoneParticipating())
				{
					this.setPublishingState(MediaStreamsKinds.Camera, false);
				}
			});
		});
	}

	getLocalAudioStream(tag, forceCapture = false)
	{
		if (!Type.isStringFilled(tag))
		{
			tag = 'main';
		}

		if (!forceCapture)
		{
			const currentAudioTrack = this.localStreams[tag]?.getAudioTracks()?.[0];
			if (currentAudioTrack?.readyState === 'live')
			{
				return Promise.resolve(this.localStreams[tag]);
			}

			if (this.localStreams[tag] && this.localStreams[tag].getAudioTracks().length > 0)
			{
				Util.stopMediaStreamAudioTracks(this.localStreams[tag]);
			}
		}

		this.log("Requesting access to audio devices");

		return new Promise((resolve, reject) =>
		{
			let constraintsArray = [this.getMediaConstraints({videoEnabled: false})];

			this.getUserMedia(constraintsArray).then(({ stream }) =>
			{
				this.log("Local audio stream received");

				if (!this.localStreams[tag]) {
					this.localStreams[tag] = new MediaStream();
				}

				const publishedTrack = this.#publishAudioTrack(tag, stream.getAudioTracks()[0]);

				if (tag === 'main')
				{
					this.attachVoiceDetection();
					this.watchLocalMicrophone(publishedTrack);
					if (this.muted)
					{
						publishedTrack.enabled = false;
					}
				}

				if (this.deviceList.length === 0)
				{
					Hardware.getCurrentDeviceList().then((deviceList) =>
					{
						this.deviceList = deviceList;
						this.runCallback(CallEvent.onDeviceListUpdated, {
							deviceList: this.deviceList
						})
					});
				}

				resolve(this.localStreams[tag]);
			}).catch((error) => {
				this.log("Could not get local audio stream.", error);
				this.log("Request constraints: .", constraintsArray);
				this.runCallback("onLocalMediaError", { tag, error });
				this.runCallback(CallEvent.onGetUserMediaFailed, {
					error,
					options: { audio: true },
				});
				reject(error);
			});
		});
	}

	/**
	 * Puts the capture into localStreams and returns the track the call publishes from it. The published
	 * track belongs to the call, not to the capture: it is a clone, so tearing a local stream down never
	 * reaches the shared track StreamManager and the noise suppression graph hand out.
	 *
	 * A capture that brings the same shared source back changes nothing - the clone already published stays.
	 * A device change does rebuild the audio pipeline, so its capture is a different source: a new track is
	 * published and the peer hands it to the sender it already has.
	 */
	#publishAudioTrack(tag: string, capturedTrack: MediaStreamTrack): MediaStreamTrack
	{
		const stream = this.localStreams[tag];
		const publishedTrack = stream.getAudioTracks()[0];

		if (publishedTrack?.readyState === 'live' && this.#publishesCapture(tag, publishedTrack, capturedTrack))
		{
			return publishedTrack;
		}

		// Only now, with the new capture in hand, is the previous track released: a stopped track cannot be
		// revived, so tearing it down before the capture would leave the call mute on any failure.
		stream.getAudioTracks().forEach((track) => {
			track.stop();
			stream.removeTrack(track);
		});

		const trackToPublish = capturedTrack.clone();
		stream.addTrack(trackToPublish);
		this.#publishedAudioSource[tag] = capturedTrack;
		trackToPublish.addEventListener('ended', () => this.onLocalAudioTrackEnded(), { once: true });

		return trackToPublish;
	}

	#publishesCapture(tag: string, publishedTrack: MediaStreamTrack, capturedTrack: MediaStreamTrack): boolean
	{
		return publishedTrack === capturedTrack || this.#publishedAudioSource[tag] === capturedTrack;
	}

	setRecorderState(state)
	{
		if (!this.CallApi || this.#recorderState === state)
		{
			return;
		}

		if (state === RecorderStatus.ENABLED)
		{
			this.#copilotInitiator = true;
		}
		else if (state === RecorderStatus.DISABLED && state === RecorderStatus.DESTROYED)
		{
			this.#copilotInitiator = false;
		}

		if (state === RecorderStatus.ENABLED && !this.useMediaServer)
		{
			this.CallApi.setLog?.(
				`Follow-Up enabled: requesting switch to the media server (peers: ${Object.keys(this.peers).length})`,
				LOG_LEVEL.INFO,
			);
			this.setUseMediaServer(true);
		}

		this.CallApi.setRecorderState(state);
	}

	/**
	 * @group CommonRecord
	 */
	setCloudRecordState(state, kind = null)
	{
		if (!this.CallApi || this.#cloudRecordState === state)
		{
			return;
		}

		if (state === CloudRecordStatus.STARTED && !this.useMediaServer)
		{
			this.setUseMediaServer(true);
		}

		this.CallApi.setCloudRecordState(state, kind);
	}

	setPublishingState(deviceType, publishing)
	{
		if (deviceType === MediaStreamsKinds.Camera)
		{
			this.#cameraPublishingHold = publishing;
			this.runCallback(CallEvent.onCameraPublishing, {
				publishing
			});
		}
		else if (deviceType === MediaStreamsKinds.Microphone)
		{
			this.runCallback(CallEvent.onMicrophonePublishing, {
				publishing
			});
		}
	}

	#releaseCameraPublishingHold(): void
	{
		if (this.#cameraPublishingHold && this.#cameraCaptureCount === 0)
		{
			this.setPublishingState(MediaStreamsKinds.Camera, false);
		}
	}

	setMainStream(users)
	{
		if (!this.CallApi)
		{
			return;
		}

		if (users.userId && users.userId !== this.userId)
		{
			const participant = this.peers[users.userId]?.participant;
			const kind = participant?.screenSharingEnabled ? MediaStreamsKinds.Screen : MediaStreamsKinds.Camera;
			this.CallApi.setMainStream(users, kind);
		}
		else
		{
			this.CallApi.resetMainStream(users);
		}
	}

	startMediaCapture()
	{
		return this.getLocalMediaStream();
	};

	attachVoiceDetection()
	{
		if (this.voiceDetection)
		{
			this.voiceDetection.destroy();
		}
		if (this.microphoneLevelInterval)
		{
			clearInterval(this.microphoneLevelInterval);
		}

		try
		{
			this.voiceDetection = new SimpleVAD({
				mediaStream: this.localStreams['main'],
				onVoiceStarted: this.onLocalVoiceStarted.bind(this),
				onVoiceStopped: this.onLocalVoiceStopped.bind(this)
			})

			this.microphoneLevelInterval = setInterval(function ()
			{
				this.microphoneLevel = this.voiceDetection.currentVolume;
			}.bind(this), 200)
		} catch (e)
		{
			this.log('Could not attach voice detection to media stream');
		}
	};

	getDisplayMedia(): Promise<MediaStream>
	{
		return new Promise((resolve, reject) => {
			CallStreamManager.getUserScreen().then((stream) => {
				resolve(stream);
			}).catch((error) => {
				reject(error);
			});
		});
	}

	startScreenSharing(changeSource: boolean): void
	{
		if (this.localStreams.screen && !changeSource)
		{
			return;
		}

		// Record the broadcast intent before the async capture so an in-progress switch keeps its window open
		// for the screen source until getDisplayMedia settles.
		this.#screenSharePending = true;
		this.#refreshMediaSwitchExpectedSources();

		const captureStartedAt = Date.now();
		const cachedScreenTrack = CallStreamManager.getLocalStream(MediaStreamsKinds.Screen);
		this.getDisplayMedia().then((mediaStream) => {
			if (this.#hasLeftCall)
			{
				// The call ended while the user was still choosing what to share. A hand-over to a group
				// call adopts only a share that has started, so this capture has no other owner.
				MediaLog.write({
					event: MediaLogEvent.ScreenshareCaptureAbandoned,
					kind: MediaKind.Screen,
					source: MediaSource.System,
					level: MediaLogLevel.Info,
					reason: 'call_ended',
					captured: true,
				});
				this.#screenSharePending = false;
				Util.stopMediaStream(mediaStream);

				return;
			}

			this.#logScreenCaptured(mediaStream, captureStartedAt, cachedScreenTrack);
			this.#applyScreenStream(mediaStream.clone());
		}).catch((error) => {
			this.#logScreenCaptureFailed(error, captureStartedAt);
			this.#screenSharePending = false;
			this.#refreshMediaSwitchExpectedSources();
			this.log(error);
		});
	}

	#logScreenCaptured(stream: MediaStream, startedAt: number, cachedScreenTrack: ?MediaStreamTrack): void
	{
		const videoTrack = stream?.getVideoTracks?.()[0];
		// the stream manager hands out its live track without opening the picker
		const reused = Boolean(videoTrack) && videoTrack === cachedScreenTrack;
		let settings = {};
		try
		{
			settings = videoTrack?.getSettings?.() ?? {};
		}
		catch
		{
			// the record goes without the settings
		}

		MediaLog.write({
			event: MediaLogEvent.ScreenshareCaptureSucceeded,
			level: MediaLogLevel.Info,
			kind: MediaKind.Screen,
			source: MediaSource.System,
			displaySurface: settings.displaySurface ?? null,
			label: MediaLog.describeDeviceId(videoTrack?.label),
			width: settings.width ?? null,
			height: settings.height ?? null,
			frameRate: settings.frameRate ?? null,
			withAudio: (stream?.getAudioTracks?.().length ?? 0) > 0,
			captureApi: 'getDisplayMedia',
			...(reused ? { reused: true } : { durationMs: Date.now() - startedAt }),
		});
	}

	#logScreenCaptureFailed(error, startedAt: number): void
	{
		const isDeniedBySystem = isSystemDeniedCaptureError(error);
		const isCancelled = !isDeniedBySystem && (error?.name === 'NotAllowedError' || error?.name === 'AbortError');
		let level = isCancelled ? MediaLogLevel.Info : MediaLogLevel.Error;
		if (isDeniedBySystem)
		{
			level = MediaLogLevel.Warning;
		}

		MediaLog.write({
			event: isCancelled ? MediaLogEvent.ScreenshareCaptureCancelled : MediaLogEvent.ScreenshareCaptureFailed,
			level,
			kind: MediaKind.Screen,
			source: MediaSource.System,
			...(isDeniedBySystem ? { reason: MediaReason.SystemDenied } : {}),
			captureApi: 'getDisplayMedia',
			durationMs: Date.now() - startedAt,
			error: MediaLog.describeError(error),
		});
	}

	#applyScreenStream(stream: MediaStream): void
	{
		this.#screenSharedAt = Date.now();
		this.#screenShared = true;
		this.#screenSharePending = false;
		this.#refreshMediaSwitchExpectedSources();
		this.localStreams.screen = stream;

		stream.getVideoTracks().forEach((track) => {
			Event.bind(track, 'ended', () => this.stopScreenSharing({ reason: MediaReason.TrackEnded }));
		});

		this.runCallback(CallEvent.onUserScreenState, {
			userId: this.userId,
			screenState: true,
		});

		const screenTrack = stream.getVideoTracks()?.[0] || null;

		if (screenTrack)
		{
			this.#notifyScreenStreamChanged(screenTrack);
		}

		if (this.ready)
		{
			const peers = Object.values(this.peers);
			peers.forEach((peer) => {
				if (peer.calculatedState === UserState.Connected)
				{
					peer.sendMedia();
				}
			});
		}
	}

	#notifyScreenStreamChanged(track = null)
	{
		const kind = Util.MediaKind[MediaStreamsKinds.Screen];
		const mediaRenderer = new MediaRenderer({ kind, track });

		this.runCallback(CallEvent.onLocalMediaReceived, {
			mediaRenderer,
			tag: 'screen',
			stream: mediaRenderer.stream,
		});
	}

	onLocalVideoTrackEnded()
	{
		const tag = 'main';
		if (!this.localStreams[tag])
		{
			return;
		}

		this.#screenShared = false;
		Util.stopMediaStreamVideoTracks(this.localStreams[tag]);

		const kind = Util.MediaKind[MediaStreamsKinds.Camera];
		const mediaRenderer = new MediaRenderer({ kind });

		this.runCallback(CallEvent.onLocalMediaReceived, {
			tag,
			mediaRenderer,
			stream: mediaRenderer.stream,
		});

		if (this.localStreams[tag].getAudioTracks().length === 0)
		{
			this.localStreams[tag] = null;
		}

		for (let userId in this.peers)
		{
			if (this.peers[userId].calculatedState === UserState.Connected)
			{
				this.peers[userId].sendMedia();
			}
		}
	}

	onLocalAudioTrackEnded()
	{
		// the local audio is gone without a new capture: nothing is left to watch
		this.stopMicrophoneWatch();

		if (!this.localStreams.main)
		{
			return;
		}

		Util.stopMediaStreamAudioTracks(this.localStreams.main);

		if (this.localStreams.main.getVideoTracks().length === 0)
		{
			this.localStreams.main = null;
		}

		Object.values(this.peers).forEach((peer) => {
			if (peer.calculatedState === UserState.Connected)
			{
				peer.sendMedia();
			}
		});
	}

	onLocalVideoTrackMute()
	{
		this.changedMediaMutedBySystem(true);
		this.prevMainStream = this.localStreams['main'];

		if (this.ready)
		{
			this.localStreams['main'] = null;
			for (let userId in this.peers)
			{
				if (this.peers[userId].isReady())
				{
					this.peers[userId].replaceMediaStream('main');
				}
			}
		}
	};

	onLocalVideoTrackUnmute()
	{
		this.changedMediaMutedBySystem(false);

		if (this.prevMainStream)
		{
			Util.stopMediaStream(this.prevMainStream);
			this.prevMainStream = null;
		}

		this.replaceLocalMediaStream().catch(() =>
		{
			const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
			const kind = Util.MediaKind[MediaStreamsKinds.Camera];
			const mediaRenderer = new MediaRenderer({ kind, track });

			this.runCallback(CallEvent.onLocalMediaReceived, {
				tag: 'main',
				mediaRenderer,
				stream: mediaRenderer.stream,
			});
		});
	};

	changedMediaMutedBySystem(muted)
	{
		if (muted === this.mediaMutedBySystem)
		{
			return;
		}

		this.mediaMutedBySystem = muted;
		this.#onMediaMutedBySystem(muted);
	}

	transferScreenStream(): ?MediaStream
	{
		const tag = 'screen';
		const stream = this.localStreams[tag];

		if (!stream)
		{
			return null;
		}

		this.#screenShared = false;
		this.localStreams[tag] = null;

		return stream;
	}

	clearScreenStream(): void
	{
		this.localStreams.screen = null;

		if (this.CallApi)
		{
			this.CallApi.clearScreenStream();
		}
		// The group call receives the copy of the engine; the capture itself would keep the browser sharing.
		CallStreamManager.stopStream(MediaStreamsKinds.Screen);
		CallStreamManager.stopStream(MediaStreamsKinds.ScreenAudio);
	}

	stopScreenSharing({ reason } = {})
	{
		const tag = 'screen';
		const stream = this.localStreams[tag];

		if (!stream)
		{
			return;
		}

		this.#logScreenShareStopped(reason ?? MediaReason.Unspecified, stream);
		this.#screenShared = false;
		this.#refreshMediaSwitchExpectedSources();
		Util.stopMediaStream(stream);
		CallStreamManager.stopStream(MediaStreamsKinds.Screen);
		CallStreamManager.stopStream(MediaStreamsKinds.ScreenAudio);

		this.localStreams[tag] = null;
		this.runCallback(CallEvent.onUserScreenState, {
			userId: this.userId,
			screenState: false,
		});

		this.#notifyScreenStreamChanged();

		Object.values(this.peers).forEach((peer: Peer) => {
			if (peer.calculatedState === UserState.Connected)
			{
				peer.sendMedia();
			}
		});
	}

	isScreenSharingStarted(): boolean
	{
		return this.#screenShared;
	}

	#logScreenShareStopped(reason: string, stream: ?MediaStream): void
	{
		const sources = {
			[MediaReason.UserButton]: MediaSource.Button,
			[MediaReason.Hotkey]: MediaSource.Hotkey,
			[MediaReason.Pip]: MediaSource.Pip,
			[MediaReason.Popup]: MediaSource.Popup,
			[MediaReason.Floating]: MediaSource.DesktopFloating,
			[MediaReason.AdminPersonal]: MediaSource.RemoteAdmin,
			[MediaReason.AdminAll]: MediaSource.RemoteAll,
			[MediaReason.RoomSettings]: MediaSource.RoomSettings,
			[MediaReason.Hangup]: MediaSource.Leave,
			[MediaReason.CallTransfer]: MediaSource.Transfer,
			[MediaReason.Unspecified]: null,
		};

		MediaLog.write({
			event: MediaLogEvent.ScreenshareStopped,
			level: MediaLogLevel.Info,
			kind: MediaKind.Screen,
			source: reason in sources ? sources[reason] : MediaSource.System,
			reason,
			sharedForMs: this.#screenSharedAt === null ? null : Date.now() - this.#screenSharedAt,
			withAudio: (stream?.getAudioTracks?.().length ?? 0) > 0,
			pending: !this.#screenShared,
		});
		this.#screenSharedAt = null;
	}

	onLocalVoiceStarted()
	{
		this.talking = true;
		this.sendTalkingState();
	};

	onLocalVoiceStopped()
	{
		this.talking = false;
		this.sendTalkingState();
	};

	sendTalkingState()
	{
		if (this.talking && !Hardware.isMicrophoneMuted)
		{
			this.runCallback(CallEvent.onUserVoiceStarted, {
				userId: this.userId,
				local: true
			});
			this.signaling.sendVoiceStarted({
				userId: this.users
			});
		}
		else
		{
			this.runCallback(CallEvent.onUserVoiceStopped, {
				userId: this.userId,
				local: true
			});
			this.signaling.sendVoiceStopped({
				userId: this.users
			});
		}
	}

	/**
	 * @group CommonRecord
	 * @param { Object } commonRecordState
	 * @param { string } commonRecordState.action
	 * @param { string } commonRecordState.type
	 * @param { Date } commonRecordState.date
	 * @param { boolean } force
	 */
	sendLocalRecordState(commonRecordState, force = false)
	{
		if (!force && !this.updateCommonRecordState({ ...commonRecordState, senderId: this.userId }))
		{
			return;
		}

		this.signaling.sendLocalRecordState(this.userId, this.commonRecordState);
	}

	sendCustomMessage(message)
	{
		this.signaling.sendCustomMessage({
			userId: this.users,
			message: message
		});
	}

	sendReaction(reactionId)
	{
		const author = Util.getUserCached(this.userId) ?? {};

		this.signaling.sendReaction(createReactionEnvelope(reactionId, {
			userId: this.userId,
			firstName: author.first_name,
			lastName: author.last_name,
		}));
	}

	/**
	 * @param {Object} config
	 * @param {bool} [config.useVideo]
	 * @param {bool} [config.enableMicAutoParameters]
	 * @param {MediaStream} [config.localStream]
	 */
	answer(config)
	{
		if (!Type.isPlainObject(config))
		{
			config = {};
		}
		/*if(this.direction !== Direction.Incoming)
		{
			throw new Error('Only incoming call could be answered');
		}*/

		this.beginParticipation();
		this.#setMediaLogContext();
		this.videoEnabled = Hardware.isCameraOn;
		this.muted = Hardware.isMicrophoneMuted;
		this.enableMicAutoParameters = (config.enableMicAutoParameters !== false);

		if (config.localStream instanceof MediaStream)
		{
			this.localStreams["main"] = config.localStream;
		}

		return new Promise((resolve, reject) => {
			this.subscribeHardwareChanges();

			this.getLocalMediaStream("main", true)
				.then(() =>
				{
					return this.attachToConference();
				})
				.then(() =>
				{
					if (!this.ready)
					{
						this.#beforeLeaveCall();
						return;
					}

					resolve();
				})
				.catch((e) =>
				{
					this.#beforeLeaveCall();
					this.runCallback(CallEvent.onCallFailure, e);
					reject(e);
				});
		});
	};

	decline(code, reason)
	{
		this.ready = false;

		let data = {
			callUuid: this.uuid,
			callInstanceId: this.instanceId,
			ringingDeviceId: this.ringingDeviceId,
		};

		if (typeof (code) != 'undefined')
		{
			data.code = code;
		}
		if (typeof (reason) != 'undefined')
		{
			data.reason = reason;
		}

		getPrimary().getRestClient().callMethod(ajaxActions.decline, data).then(() =>
		{
			this.destroy();
		});
	};

	hangup(force: boolean = false, _reason: string = '', finishCall: boolean = false): Promise<void>
	{
		if (!this.ready && !force)
		{
			const error = new Error('Hangup in wrong state');
			this.log(error);

			return Promise.reject(error);
		}

		const tempError = new Error();
		tempError.name = 'Call stack:';
		this.log(`Hangup received \n${tempError.stack}`);

		this.ready = false;
		this.state = CallState.Proceeding;
		this.connectionData = {};
		if (this.#screenShared)
		{
			this.#logScreenShareStopped(MediaReason.Hangup, this.localStreams.screen);
		}
		this.#screenShared = false;

		// Explicitly finish the call on the backend when "finish for all" was
		// requested, or when there is at most one remote participant (typical
		// 1-on-1 Plain call — a fast cancel before the callee answers must
		// end the call rather than leave a zombie that the backend only
		// cleans up by the long-running stale-call agent). Legacy multi-user
		// Plain calls (3+ participants over TURN mesh) must NOT be escalated
		// to finish-for-all on a plain leave. Kept out of #beforeLeaveCall()
		// to avoid a duplicate on Call::finish pull event, which also funnels
		// through #beforeLeaveCall() via destroy().
		if (this.uuid && (finishCall || this.users.length <= 1))
		{
			BX.ajax.runAction(ajaxActions.finish, {
				data: {
					callUuid: this.uuid,
				},
			});
		}

		return new Promise((resolve, reject) => {
			const peers = Object.values(this.peers);
			peers.forEach((peer) => {
				peer.disconnect();
			});

			// Propagate finishCall so CallApi.hangup(finishCall) asks the media
			// server to close the whole room instead of just leaving.
			this.#beforeLeaveCall(finishCall);

			// Finalize locally instead of waiting for Call::finish pull. That pull
			// may never arrive (e.g. finishAction hit an already-finished call and
			// early-returned without broadcasting, or the balancer returned stale
			// data and the "call" was a zombie from the start). destroy() is
			// idempotent, so the pull-driven #onPullEventFinish will no-op later.
			this.destroy(finishCall);

			resolve();
		});
	}

	getState()
	{

	};

	replaceLocalMediaStream(tag: string = "main")
	{
		this.setPublishingState(MediaStreamsKinds.Camera, true);
		this.#cameraCaptureCount++;
		if (this.localStreams[tag])
		{
			Util.stopMediaStream(this.localStreams[tag]);
			this.localStreams[tag] = null;
		}

		return new Promise((resolve, reject) =>
		{
			this.getLocalMediaStream(tag).then(() =>
			{
				if (this.ready)
				{
					for (let userId in this.peers)
					{
						if (this.peers[userId].isReady())
						{
							this.peers[userId].replaceMediaStream(tag);
							if (this.mediaMutedBySystem)
							{
								this.changedMediaMutedBySystem(false);
							}
						}
					}
				}

				resolve();
			}).catch((error) => {
				console.error('Could not get access to hardware; don\'t really know what to do. error:', error);
				reject(error);
			}).finally(() => {
				this.#cameraCaptureCount--;

				// Publishing through the media server sends no offer, so no answer ever arrives to release
				// the hold taken for this replacement - it would stay on the camera button until the call ends.
				if (this.useMediaServer)
				{
					this.#releaseCameraPublishingHold();
				}
			});
		});
	}

	replaceLocalAudioStream(tag: string = "main")
	{
		return new Promise((resolve, reject) =>
		{
			// Nothing is torn down up front: a stopped track cannot be revived, so a failed capture would
			// leave the call without audio for good. getLocalAudioStream drops the previous track once the
			// new one is in hand - and only when it is a different one.
			this.getLocalAudioStream(tag, true).then(() =>
			{
				if (this.ready)
				{
					for (let userId in this.peers)
					{
						if (this.peers[userId].isReady())
						{
							this.peers[userId].replaceMediaStream(tag);
						}
					}
				}
				resolve();
			}).catch((error) => {
				console.error('Could not get access to hardware; don\'t really know what to do. error:', error);
				reject(error);
			});
		});
	}

	sendAllStreams(userId)
	{
		if (!this.peers[userId])
		{
			return;
		}

		if (!this.peers[userId].isReady())
		{
			return;
		}

		for (let tag in this.localStreams)
		{
			if (this.localStreams[tag])
			{
				this.peers[userId].sendMedia();
			}
		}
	};

	#updateOutgoingTracks(): void
	{
		if (!this.ready)
		{
			return;
		}

		for (const peer of Object.values(this.peers))
		{
			if (this.useMediaServer && peer.calculatedState === UserState.Connecting)
			{
				peer.updateCalculatedState();
			}

			if (peer.calculatedState === UserState.Connected)
			{
				peer.sendMedia();
			}
		}
	}

	isAnyoneParticipating()
	{
		for (let userId in this.peers)
		{
			if (this.peers[userId].isParticipating())
			{
				return true;
			}
		}

		return false;
	};

	#isAnyOneReconnecting()
	{
		return Object.values(this.peers).some((peer) => peer.isReconnecting);
	}

	getParticipatingUsers()
	{
		let result = [];
		for (let userId in this.peers)
		{
			if (this.peers[userId].isParticipating())
			{
				result.push(userId);
			}
		}
		return result;
	};

	/**
	 * Adds users, invited by you or someone else
	 * @param {Number[]} users
	 */
	addJoinedUsers(users)
	{
		for (let i = 0; i < users.length; i++)
		{
			const userId = Number(users[i]);
			if (userId == this.userId || this.peers[userId])
			{
				continue;
			}

			this.peers[userId] = this.createPeer(userId);
			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}
		}
	};

	/**
	 * Adds users, invited by you or someone else
	 * @param {Object} users
	 */
	addInvitedUsers(users)
	{
		for (let id in users)
		{
			const userId = Number(id);
			if (userId == this.userId)
			{
				continue;
			}

			if (!this.peers[userId])
			{
				this.peers[userId] = this.createPeer(userId);
				this.runCallback(CallEvent.onUserInvited, {
					userId: userId,
					userData: {[userId]: users[id]},
				});
			}

			if (this.peers[userId].calculatedState !== UserState.Calling)
			{
				this.peers[userId].onInvited();
			}

			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}
		}
	};

	#onNoAnswer()
	{
		if (this.ready && !this.isAnyoneParticipating())
		{
			this.destroy(true);
		}
	}

	__onPullEvent(command, params, extra)
	{
		const handlers = {
			'Call::answer': this.#onPullEventAnswer.bind(this),
			'Call::usersAnswered': this.#onPullEventUsersAnswered.bind(this),
			'Call::hangup': this.#onPullEventHangup.bind(this),
			'Call::usersJoined': this.#onPullEventUsersJoined.bind(this),
			'Call::associatedEntityReplaced': this.#onPullEventAssociatedEntityReplaced.bind(this),
			'Call::finish': this.#onPullEventFinish.bind(this),
			'Call::customMessage': this.#onPullEventCallCustomMessage.bind(this),
			'Call::reaction': this.#onReaction.bind(this),
		};

		if (handlers[command])
		{
			if (command !== 'Call::ping')
			{
				this.log("Signaling: " + command + "; Parameters: " + JSON.stringify(params));
			}
			handlers[command].call(this, params, extra);
		}
	};

	#onPullEventUsersJoined(params)
	{
		if (!this.ready)
		{
			return;
		}
		const users = params.users;

		this.addJoinedUsers(users);
	};

	#onPullEventUsersInvited(params)
	{
		if (!this.ready)
		{
			return;
		}
		const users = params.users;

		this.addInvitedUsers(users);
	};

	// Aggregated counterpart of Call::answer — server emits one Pull event for
	// a batch of senders (userStatusAction connectedUsers path) instead of N
	// per-user events. Reuses the existing per-sender pipeline so no behavior
	// diverges between the two paths.
	#onPullEventUsersAnswered(params)
	{
		const senders = Array.isArray(params?.senders) ? params.senders : [];
		const sharedCall = params?.call;
		const callId = params?.callId;
		senders.forEach((sender) => {
			this.#onPullEventAnswer({
				call: sharedCall,
				callId,
				senderId: sender.senderId,
				callInstanceId: sender.callInstanceId,
				isLegacyMobile: sender.isLegacyMobile,
			});
		});
	};

	#onPullEventAnswer(params)
	{
		const senderId = Number(params.senderId);

		if (senderId == this.userId)
		{
			return this.#onPullEventAnswerSelf(params);
		}

		if (!this.ready)
		{
			return;
		}

		if (!this.peers[senderId])
		{
			return;
		}

		if (this.peers[senderId].isReady())
		{
			this.log("Received answer for user " + senderId + " in ready state, ignoring");
			return;
		}

		this.peers[senderId].setSignalingConnected(true);
		this.peers[senderId].setReady(true);
		this.peers[senderId].isLegacyMobile = params.isLegacyMobile === true;
		if (this.ready)
		{
			this.sendAllStreams(senderId);
		}
	};

	#onPullEventAnswerSelf(params)
	{
		this.runCallback('onGetUserMediaEnded', {});
		// The echo of our own answer, from this episode or from one we have already left, is not
		// an answer from another device.
		if (this.isOwnInstanceId(params.callInstanceId))
		{
			return;
		}

		if (this.ready)
		{
			this.log("Received remote self-answer in ready state, ignoring");
			return;
		}

		// call was answered elsewhere
		this.log("Call was answered elsewhere");
		this.runCallback(CallEvent.onJoin, {
			local: false
		});
	};

	#onPullEventHangup(params, extra)
	{
		const senderId = Number(params.senderId);

		// Handled before the peer registry: it is built without the current user (initPeers), so
		// an event about ourselves would fall through it and be taken for a stranger leaving.
		if (this.userId === senderId)
		{
			this.#onPullEventHangupSelf(params.callInstanceId, extra);

			return;
		}

		if (!this.peers[senderId])
		{
			this.hangup().then(() => this.destroy()).catch(() => this.destroy());
			return;
		}

		if (this.peers[senderId].participant && params.code != 603)
		{
			return;
		}

		this.peers[senderId].disconnect(params.code);
		this.peers[senderId].setReady(false);

		if (params.code == 603)
		{
			this.peers[senderId].setDeclined(true);
		}

		if (!this.isAnyoneParticipating() && this.ready)
		{
			this.hangup().then(() => this.destroy()).catch(() => this.destroy());
		}
	};

	/**
	 * A hangup the server addressed to us. Eviction by the server and the echo of our own leave
	 * are identical in shape, so the decision needs three traits: the session the event is about,
	 * the participation episode it belongs to, and whose decision it was (`ready`).
	 *
	 * @param {string|undefined} callInstanceId
	 * @param {object|undefined} extra pull envelope, carries the age of the event
	 */
	#onPullEventHangupSelf(callInstanceId, extra)
	{
		// An event with no session id is about the user as a whole, and the path that leaves it
		// empty is a forced disconnect (`CallController::disconnectUser`), where leaving is
		// correct - the user keeps their place among the recipients, only their state changes.
		// Removal from the chat is not such a path: there the hangup is addressed after the user
		// is dropped from the call, so it never reaches them, and their client is taken out of
		// the call by `im` instead (ChatUserLeave -> onChatAccessLost -> leaveCurrentCall).
		const isOwnSession = this.isOwnInstanceId(callInstanceId);

		if (!this.ready)
		{
			if (isOwnSession)
			{
				// Echo of our own leave.
				return;
			}

			if (this.associatedEntity?.isDeviceScoped === true)
			{
				// Device-scoped (private 1-1 TYPE_INSTANT): a decline on another device must not pull
				// this still-ringing device out of the call - ending is driven solely by Call::finish
				// (backend device-aware gate). Defense in depth.
				return;
			}

			// self hangup elsewhere
			this.runCallback(CallEvent.onLeave, {local: false});

			return;
		}

		if (!this.isCurrentInstanceId(callInstanceId))
		{
			// Another device of ours, or an episode of ours that has already ended: either way the
			// decision is not about the episode we are in now, and this one stays.
			return;
		}

		if (this.isOlderThanCurrentParticipation(extra))
		{
			return;
		}

		// The server evicted this session: leave through the regular disconnect scenario, which
		// takes the peers down, resets `ready` - making repeated copies of the event idempotent -
		// and only then reports the leave upwards.
		this.#onCallDisconnected();
	}

	#onPullEventNegotiationNeeded(params)
	{
		if (!this.ready)
		{
			return;
		}

		const peer: Peer = this.peers[params.senderId];
		if (!peer)
		{
			return;
		}

		peer.setReady(true);
		if (params.restart)
		{
			peer.reconnect({ reconnectionReason: 'GOT_PULL_EVENT_NEGOTIATION_NEEDED' });
		}
		else
		{
			peer.onNegotiationNeeded();
		}
	};

	#onPullEventConnectionOffer(params)
	{
		if (!this.ready)
		{
			return;
		}
		const peer = this.peers[params.senderId];
		if (!peer)
		{
			return;
		}

		peer.setReady(true);
		peer.setUserAgent(params.userAgent);
		peer.setConnectionOffer(params.connectionId, params.sdp, params.tracks);
	};

	#onPullEventConnectionAnswer(params)
	{
		if (!this.ready)
		{
			return;
		}
		const peer = this.peers[params.senderId];
		if (!peer)
		{
			return;
		}

		const connectionId = params.connectionId;

		peer.setUserAgent(params.userAgent);
		peer.setConnectionAnswer(connectionId, params.sdp, params.tracks);
	};

	#onPullEventIceCandidate(params)
	{
		if (!this.ready)
		{
			return;
		}
		const peer = this.peers[params.senderId];
		let candidates;
		if (!peer)
		{
			return;
		}

		try
		{
			candidates = params.candidates;
			for (let i = 0; i < candidates.length; i++)
			{
				peer.addIceCandidate(params.connectionId, candidates[i]);
				this.log("User: " + params.senderId + "; Added remote ICE candidate: ", JSON.stringify(candidates[i]));
			}

		} catch (e)
		{
			this.log('Error parsing serialized candidate: ', e);
		}
	};

	#onPullEventVoiceStarted(params)
	{
		this.runCallback(CallEvent.onUserVoiceStarted, {
			userId: params.senderId
		})
	};

	#onPullEventVoiceStopped(params)
	{
		this.runCallback(CallEvent.onUserVoiceStopped, {
			userId: params.senderId
		})
	};

	#onPullEventMicrophoneState(params)
	{
		if (params.senderId == this.userId)
		{
			return;
		}

		this.runCallback(CallEvent.onUserMicrophoneState, {
			userId: params.senderId,
			microphoneState: params.microphoneState,
		});
	}

	#onPullEventCameraState(params)
	{
		this.runCallback(CallEvent.onUserCameraState, {
			userId: params.senderId,
			cameraState: params.cameraState
		})
	};

	#onPullEventVideoPaused(params)
	{
		const peer = this.peers[params.senderId];
		if (!peer)
		{
			return;
		}

		this.runCallback(CallEvent.onUserVideoPaused, {
			userId: params.senderId,
			videoPaused: params.videoPaused
		});

		peer.holdOutgoingVideo(!!params.videoPaused);
	};

	#onPullEventRecordState(params)
	{
		this.runCallback(CallEvent.onUserCommonRecordState, {
			userId: params.senderId,
			commonRecordState: params.commonRecordState
		});
	}

	#onPullEventAssociatedEntityReplaced(params)
	{
		if (params.call && params.call.ASSOCIATED_ENTITY)
		{
			this.associatedEntity = params.call.ASSOCIATED_ENTITY;
		}
	};

	#onPullEventFinish()
	{
		this.destroy();
	};

	#onPullEventCallCustomMessage(params)
	{
		this.runCallback(CallEvent.onCustomMessage, {message: params.message});
	}

	// Reactions arrive over the media server and over pull alike, exactly like custom messages do.
	#onReaction(message)
	{
		const reaction = parseReactionEnvelope(message);
		if (!reaction)
		{
			return;
		}

		this.runCallback(CallEvent.onUserReaction, {
			senderId: message.senderId,
			...reaction,
		});
	}

	#onPeerStateChanged(e)
	{
		this.runCallback(CallEvent.onUserStateChanged, e);

		if (e.state == UserState.Failed || e.state == UserState.Unavailable)
		{
			if (!this.isAnyoneParticipating())
			{
				this.hangup().then(this.destroy.bind(this)).catch(() =>
					{
						//this.runCallback(Event.onCallFailure, e);
						this.destroy();
					}
				);
			}
		}
		else if (e.state == UserState.Connected)
		{
			this.signaling.sendMicrophoneState([e.userId], this.getOutgoingMicrophoneState());
			this.signaling.sendCameraState(e.userId, Hardware.isCameraOn);
			this.wasConnected = true;

			// media server publication is not a part of the P2P handshake, so it must not depend on isInitiator()
			if (this.useMediaServer)
			{
				this.peers[e.userId]?.sendMedia();
			}
		}
	};

	#onPeerInviteTimeout(e)
	{
		if (!this.ready)
		{
			return;
		}
	};

	#onPeerRTCStatsReceived(event)
	{
		if (this.useMediaServer)
		{
			return;
		}

		const remoteReportsToShow = {};
		const localReportsToShow = {};

		event.stats.forEach((report) => {
			if (report.type === 'inbound-rtp' && (report.kind === 'video' || report.kind === 'audio') && report.source)
			{
				remoteReportsToShow[report.source] = report;
			}

			if (report.type === 'outbound-rtp' && (report.kind === 'video' || report.kind === 'audio') && report.source)
			{
				localReportsToShow[report.source] = report;
			}
		});

		this.runCallback(CallEvent.onUserStatsReceived, {
			userId: event.userId,
			report: remoteReportsToShow,
		});

		this.runCallback(CallEvent.onUserStatsReceived, {
			userId: this.userId,
			report: localReportsToShow,
		});

		this.runCallback(CallEvent.onRTCStatsReceived, event);
	}

	#onPeerRTCQualityChanged(e)
	{
		this.runCallback(CallEvent.onConnectionQualityChanged, {
			userId: e.userId,
			score: e.score,
		});
	}

	#getPeerForMedia(participant, track): ?Peer
	{
		let peer = null;

		if (!participant || !track)
		{
			return peer;
		}

		const userId = participant.userId;
		const kind = Util.MediaKind[track.source];

		if (!kind)
		{
			this.log(`Unknown kind for mediaRenderer: ${track.source} for user: ${userId}`);

			return peer;
		}

		peer = this.peers[userId];

		return peer;
	}

	#onParticipantJoined = (participant) => {
		clearTimeout(this.waitForAnswerTimeout);
		const userId = parseInt(participant.userId, 10);
		let peer = this.peers[userId];

		if (!peer)
		{
			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}

			peer = this.createPeer(userId);
			peer.participant = participant;
			this.peers[userId] = peer;
		}

		this.runCallback(CallEvent.onUserJoined, {
			userId,
			userData: {
				[userId]: {
					name: participant.name,
					avatar_hr: participant.image,
					avatar: participant.image,
				},
			},
		});

		peer.setSignalingConnected(true);
		peer.setReady(true);

		// A peer of an incoming call is born ready, so in media server mode it is already Connected
		// and setReady() produces no state transition - #onPeerStateChanged never fires for it.
		if (this.useMediaServer && peer.calculatedState === UserState.Connected)
		{
			peer.sendMedia();
		}

		if (this.ready && !peer.isInitiator())
		{
			this.log('waiting for the other side to send connection offer');
			peer.sendNegotiationNeeded(false);
		}

		if (this.commonRecordState.state !== CallCommonRecordState.Stopped && this.commonRecordState.userId === this.userId)
		{
			this.signaling.sendLocalRecordState(this.userId, this.commonRecordState);
		}

		this.iceConnectionStateTimer = setTimeout(() => {
			const state = peer.peerConnection?.iceConnectionState;
			if (state === 'new')
			{
				this.setUseMediaServer(true);
			}
		}, 4000);
	};

	#onParticipantLeaved = (participant) => {
		const peer = this.peers[participant.userId];

		if (peer)
		{
			peer.setReady(false);
		}
	};

	#onParticipantReconnecting = (participant) => {
		const peer = this.peers[participant.userId];

		if (peer)
		{
			peer.reconnecting = true;
			peer.updateCalculatedState();
		}

		this.runCallback(CallEvent.onParticipantReconnecting, { participant });
	};

	#onParticipantReconnected = (participant) => {
		const peer = this.peers[participant.userId];

		if (peer && peer.reconnecting)
		{
			peer.reconnecting = false;
			peer.participant = participant;
			peer.updateCalculatedState();
		}

		this.#onEndpointVoiceEnd({ userId: participant.userId });

		this.runCallback(CallEvent.onParticipantReconnected, { participant });
	};

	#onCallMessageReceived = (event) => {
		const message = Util.deepParseJSON(event.content);

		const eventName = message.eventName;

		switch (eventName)
		{
			case clientEvents.connectionOffer:
				this.#onPullEventConnectionOffer(message);
				break;

			case clientEvents.connectionAnswer:
				this.#onPullEventConnectionAnswer(message);
				break;

			case clientEvents.negotiationNeeded:
				this.#onPullEventNegotiationNeeded(message);
				break;

			case clientEvents.iceCandidate:
				this.#onPullEventIceCandidate(message);
				break;

			case clientEvents.microphoneState:
				this.#onPullEventMicrophoneState(message);
				break;

			case clientEvents.cameraState:
				this.#onPullEventCameraState(message);
				break;

			case clientEvents.voiceStarted:
				this.#onPullEventVoiceStarted(message);
				break;

			case clientEvents.voiceStopped:
				this.#onPullEventVoiceStopped(message);
				break;

			case clientEvents.videoPaused:
				this.#onPullEventVideoPaused(message);
				break;

			case clientEvents.commonRecordState:
				this.#onPullEventRecordState(message);
				break;

			case clientEvents.usersInvited:
				this.#onPullEventUsersInvited(message);
				break;

			case clientEvents.customMessage:
				this.runCallback(CallEvent.onCustomMessage, {
					message: message.message,
				});
				break;

			case clientEvents.reaction:
				this.#onReaction(message);
				break;

			default:
				this.log(`Unknown scenario event ${eventName}`);
		}
	};

	#onLocalMediaRendererAdded = (event) => {
		const kind = Util.MediaKind[event];

		if (!kind || this.useMediaServer)
		{
			return;
		}

		switch (event)
		{
			case MediaStreamsKinds.Microphone:
				this.CallApi.disableAudio({ calledFrom: 'onLocalMediaRendererAdded' });
				break;

			case MediaStreamsKinds.Camera:
				this.CallApi.disableVideo({ calledFrom: 'onLocalMediaRendererAdded' });
				break;

			default:
		}
	};

	#onLocalMediaRendererMuteToggled = (source, muted) => {
		if (source === MediaStreamsKinds.Microphone)
		{
			// this.#setPublishingState(MediaStreamsKinds.Microphone, false);
			this.signaling.sendMicrophoneState(this.users, !muted);
		}
		else if (source === MediaStreamsKinds.Camera)
		{
			// this.#setPublishingState(MediaStreamsKinds.Camera, false);
		}
	};

	#onMediaMutedBySystem = (muted) => {
		const microphoneState = muted ? false : this.getOutgoingMicrophoneState();
		const cameraState = muted ? false : Hardware.isCameraOn;
		this.signaling.sendMicrophoneState(this.users, microphoneState);
		this.signaling.sendCameraState(this.users, cameraState);
	};

	#onToggleRemoteParticipantVideo = (isVideoShown) => {
		this.runCallback(
			CallEvent.onToggleRemoteParticipantVideo,
			{ isVideoShown },
		);
	};

	#onTrackSubscriptionFailed = (params) => {
		this.runCallback(CallEvent.onTrackSubscriptionFailed, params);
	};

	#onRemoteMediaAdded = (participant, track) => {
		if (!this.useMediaServer)
		{
			return;
		}

		const peer = this.#getPeerForMedia(participant, track);

		if (!peer)
		{
			this.log(`Unknown user: ${participant.userId}`);
		}

		peer.addMediaRenderer({ track: track.track });
		this.log(`[RemoteMediaAdded]: UserId: ${participant.userId}, source: ${Util.MediaKind[track.source]}`);
	};

	#onRemoteMediaRemoved = (participant, track) => {
		if (!this.useMediaServer)
		{
			return;
		}

		const peer = this.#getPeerForMedia(participant, track);

		if (!peer)
		{
			this.log(`Unknown user: ${participant.userId}`);
		}

		peer.removeMediaRenderer({ track: track.track });
		this.log(`[RemoteMediaRemoved]: UserId: ${participant.userId}, source: ${Util.MediaKind[track.source]}`);
	};

	#onRemoteMediaMuteToggled = (participant, track) => {
		if (!this.useMediaServer)
		{
			return;
		}

		if (track.source === MediaStreamsKinds.Microphone)
		{
			const userId = parseInt(participant.userId, 10);
			const peer = this.peers[userId];
			if (peer)
			{
				peer.addMediaRenderer({ track: track.track });
			}

			this.runCallback(CallEvent.onUserMicrophoneState, {
				userId,
				microphoneState: !participant.isMutedAudio,
			});
		}
	};

	#onEndpointVoiceStart = (participant) => {
		const userId = participant.userId;

		// for local user we need to send extra signal to show unmute hint
		if (userId === this.userId)
		{
			this.runCallback(CallEvent.onUserVoiceStarted, { userId, local: true });
		}

		this.runCallback(CallEvent.onUserVoiceStarted, { userId });
	};

	#onEndpointVoiceEnd = (participant) => {
		this.runCallback(CallEvent.onUserVoiceStopped, { userId: participant.userId });
	};

	/**
	 * @param {Object} status
	 * @param {RecorderStatus} status.code
	 * @param {string} status.errMsg
	 */
	#onRecorderStatusChanged = ({ code, errMsg }) => {
		const ignoreError = [RecorderStatus.DESTROYED, RecorderStatus.UNAVAILABLE].includes(code);
		const error = ignoreError ? '' : errMsg;
		this.#recorderState = error ? this.#recorderState : code;
		const isCopilotActive = this.#recorderState === RecorderStatus.ENABLED;
		this.#recorderStateHasChange = true;

		if ([RecorderStatus.DISABLED, RecorderStatus.DESTROYED, RecorderStatus.UNAVAILABLE].includes(code))
		{
			this.#copilotInitiator = false;
		}

		this.runCallback(CallEvent.onRecorderStatusChanged, {
			code,
			error,
			isCopilotActive,
		});
	};

	/**
	 * @group CommonRecord
	 */

	/**
	 * @typedef { Object } CloudRecordStatusPause
	 * @property { string } start
	 * @property { string } end
	 */

	/**
	 * @typedef { Object } CloudRecordStatusDate
	 * @property { string } start
	 * @property { CloudRecordStatusPause[] } pauses
	 */

	/**
	 * @param {Object} status
	 * @param {number} status.code
	 * @param {string} status.errMsg
	 * @param {string} status.initiatorUserID
	 * @param {string} status.userID
	 * @param {number} status.kind
	 * @param {boolean} status.justJoined
	 * @param {CloudRecordStatusDate} status.date
	 */
	#onCloudRecordStatusChanged = (status) => {
		if (Util.isCloudRecordLogEnabled())
		{
			console.warn(`CloudRecord: videoRecorderStatus`, status);
		}

		const { code, errMsg, initiatorUserID, userID, kind, date, justJoined } = status;

		const userId = Number(userID);
		const initiatorId = Number(initiatorUserID);
		const pauses = (date.pauses ?? []).map(({ start, end }) => ({ start: new Date(start), finish: end ? new Date(end) : null }));
		const recordType = kind === 1 ? CallCommonRecordType.Audio : CallCommonRecordType.Video;

		this.#cloudRecordState = errMsg ? this.#cloudRecordState : code;

		if (errMsg)
		{
			if (Util.isCloudRecordLogEnabled())
			{
				console.error(`CloudRecord: videoRecorderStatus errMsg`, errMsg);
			}

			this.runCallback(CallEvent.onCloudRecordStatusChanged, {
				code: CloudRecordStatus.STOPPED,
				userId,
				initiatorId,
				justJoined,
				commonRecordState: { ...this.commonRecordState },
			});
		}
		else
		{
			switch (code)
			{
				case CloudRecordStatus.STARTED:
				case CloudRecordStatus.PAUSED:
				{
					this.commonRecordState.state = code === CloudRecordStatus.STARTED
						? CallCommonRecordState.Started
						: CallCommonRecordState.Paused;
					this.commonRecordState.type = recordType;
					this.commonRecordState.userId = initiatorId;
					this.commonRecordState.date.start = new Date(date.start);
					this.commonRecordState.date.pause = pauses;

					break;
				}

				case CloudRecordStatus.STOPPED:
				case CloudRecordStatus.DESTROYED:
				{
					this.commonRecordState.state = code === CloudRecordStatus.STOPPED
						? CallCommonRecordState.Stopped
						: CallCommonRecordState.Destroyed;
					this.commonRecordState.type = CallCommonRecordType.None;
					this.commonRecordState.userId = 0;
					this.commonRecordState.date.start = null;
					this.commonRecordState.date.pause = [];

					break;
				}

				default:
				{
					if (Util.isCloudRecordLogEnabled())
					{
						console.error(`Unknown record status: ${status}`);
					}

					break;
				}
			}

			this.runCallback(CallEvent.onCloudRecordStatusChanged, {
				code,
				userId,
				initiatorId,
				justJoined,
				commonRecordState: { ...this.commonRecordState },
			});
		}
	};

	#onCallReconnecting = (event): void => {
		// A reconnect that interrupts an unconfirmed switch must re-arm protection after it completes: the
		// post-reconnect republish happens outside this window, and a media path that still fails to come
		// up would otherwise hang unrecovered. "Unconfirmed" means the deadline is still armed OR the switch
		// window is still open on the CallApi — MediaConnected can release the deadline while publications
		// (e.g. a pending camera/screen offer) are still in flight. Keep the flag sticky (OR): a reconnect
		// chain (a second Reconnecting before Reconnected) must not clear an interruption already recorded.
		this.mediaSwitchInterrupted = this.mediaSwitchInterrupted
			|| this.mediaSwitchWatchdogTimer !== null
			|| Boolean(this.CallApi?.isMediaSwitchInProgress?.());
		this.#clearMediaSwitchWatchdog();
		this.isReconnecting = true;
		this._reconnectionEventCount++;
		const data = Type.isObject(event) ? event : {};
		// Only a peer forwards the participant it reconnects to, the SDK path carries no user id.
		const isPeerTarget = data.userId !== undefined;
		const target = isPeerTarget ? ReconnectTarget.Peer : ReconnectTarget.MediaServer;
		const seriesUserId = isPeerTarget ? toPeerUserId(data.userId) : null;

		this.reconnectHistory.startEntry({
			target,
			userId: seriesUserId,
			reason: data.reconnectionReason ?? null,
		});

		this.runCallback(CallEvent.onReconnecting, {
			reconnectionEventCount: this._reconnectionEventCount,
			reconnectionReason: data.reconnectionReason,
			reconnectionReasonInfo: data.reconnectionReasonInfo,
			reconnectionTarget: target,
			userId: seriesUserId,
			hasEverConnected: Boolean(data.hasEverConnected),
		});
	};

	#onSdkReconnected = (): void => {
		this.#onCallReconnected(ReconnectTarget.MediaServer);
	};

	#onCallReconnected = (target: ReconnectTargetType, userId: ?number = null): void => {
		if (this.CallApi.isConnected() || !this.#isAnyOneReconnecting())
		{
			this.isReconnecting = false;
		}
		this._reconnectionEventCount = 0;

		const isPeerTarget = target === ReconnectTarget.Peer;
		const seriesUserId = isPeerTarget ? toPeerUserId(userId) : null;
		// The peer callback answers for the connection that came back; only the SDK path has to ask
		// the call, whose isReconnecting says nothing about a particular interlocutor.
		const isSuccessful = isPeerTarget || !this.isReconnecting;

		this.reconnectHistory.updateLastEntry({ target, userId: seriesUserId, isSuccessful });
		this.runCallback(CallEvent.onReconnected, { reconnectionTarget: target, userId: seriesUserId });

		if (this.useMediaServer)
		{
			this.#updateOutgoingTracks();

			if (this.mediaSwitchInterrupted)
			{
				// The reconnect interrupted an unconfirmed switch; the republish above is outside the
				// original window. Re-arm so a media path that still fails to come up stays bounded.
				this.#armMediaSwitchWatchdog();
			}
		}

		this.mediaSwitchInterrupted = false;

		if (this.commonRecordState.userId === this.userId)
		{
			this.sendLocalRecordState({ action: this.commonRecordState.state, userId: this.userId }, true);
		}
	};

	#raisePeerSeriesOutcome(userId: number | null, outcome: ReconnectOutcomeType): void
	{
		this.runCallback(CallEvent.onReconnectSeriesOutcome, {
			reconnectionTarget: ReconnectTarget.Peer,
			userId,
			reconnectionOutcome: outcome,
		});
	}

	/**
	 * The switch to the media server tears down every peer connection for good, so the open series of
	 * every interlocutor still in the call ends here. Two kinds of series are left alone: the one of an
	 * interlocutor who has already left, because the switch tears down nothing of his and `escalated`
	 * would drop a connection that never came back out of the failure count; and the one of the media
	 * server, whose socket the switch does not touch.
	 */
	#raisePeerSeriesEscalated(): void
	{
		this.reconnectHistory.getOpenSeries()
			.filter((series) => {
				if (series.target !== ReconnectTarget.Peer)
				{
					return false;
				}

				// `ready` follows the signaling of an interlocutor rather than his ICE: it is already true
				// while his connection has never come up, and false once he has left the call.
				const { userId } = series;

				return userId !== null && userId !== undefined && this.peers[userId]?.isReady() === true;
			})
			.forEach((series) => this.#raisePeerSeriesOutcome(series.userId, ReconnectOutcome.Escalated));
	}

	#onCallReconnectingFailed = (e, error) => {
		this.runCallback(CallEvent.onReconnectingFailed, { error });
	};

	#onCallDisconnected = (e) => {
		if (e?.leaveInformation?.reason === DisconnectReason.SecurityKeyChanged)
		{
			this.#releaseScreenShare();
			this.#beforeLeaveCall();
			this.runCallback(CallEvent.onCallFailure, { name: e.leaveInformation.reason });
			return;
		}

		this.destroy();
	};

	/**
	 * The controller unsubscribes as soon as it hears about the failure, so the event that hides
	 * the "you are sharing your screen" popup has to go out before onCallFailure.
	 */
	#releaseScreenShare(): void
	{
		if (!this.#screenShared)
		{
			return;
		}

		this.#screenShared = false;
		this.runCallback(CallEvent.onUserScreenState, {
			userId: this.userId,
			screenState: false,
		});
	}

	#onCallStatsReceived = (stats) => {
		if (!this.useMediaServer)
		{
			return;
		}

		const usersToSendReports = {};
		const statsIndexByRid = { f: 2, h: 1, q: 0 };

		const processReport = (report) => {
			const { userId, kind, source, rid } = report;

			if (!userId || !['video', 'audio'].includes(kind))
			{
				return;
			}

			if (!usersToSendReports[userId])
			{
				usersToSendReports[userId] = {};
			}

			if (kind === 'audio')
			{
				usersToSendReports[userId][source] = report;

				return;
			}

			if (!usersToSendReports[userId][source])
			{
				usersToSendReports[userId][source] = [];
			}

			const index = statsIndexByRid[rid] || 0;
			usersToSendReports[userId][source][index] = report;
		};

		stats.publisher?.forEach((report) => {
			processReport(report);
		});

		stats.subscriber?.forEach((report) => {
			processReport(report);
		});

		for (const [userId, report] of Object.entries(usersToSendReports))
		{
			this.runCallback(CallEvent.onUserStatsReceived, { userId, report });
		}
	};

	#onConnectionQualityChanged = (participants) => {
		Object.keys(participants).forEach((participantId) => {
			this.runCallback(
				CallEvent.onConnectionQualityChanged,
				{
					userId: Number(participantId),
					score: participants[participantId],
				},
			);
		});
	};

	// Forward server-evaluated QoS state to the view layer (QoS feature, Phase 1).
	#onQoSStateChanged = (event) => {
		this.runCallback(
			CallEvent.onQoSStateChanged,
			{
				userId: event.participantId,
				qosState: event.qosState,
				qosReason: event.qosReason,
				source: event.source,
			},
		);
	};

	// Forward server-requested QoS notification trigger to the controller.
	#onQoSNotifyRequested = (event) => {
		this.runCallback(
			CallEvent.onQoSNotifyRequested,
			{ userId: event.participantId },
		);
	};

	#onConnectionTypeChanged = (event) => {
		clearTimeout(this.iceConnectionStateTimer);
		const userId = Number(event.fromUserId);
		const connectionType = Number(event.type);

		if (userId === this.userId || connectionType === this.#connectionType)
		{
			return;
		}

		this.CallApi?.setLog?.(
			`Received connection type switch to ${connectionType} from user ${userId}`,
			LOG_LEVEL.INFO,
		);

		this.#connectionType = connectionType;
		this.#reapplyMicrophoneMutedBySystem();

		if (connectionType === ConnectionType.MediaServer)
		{
			this.#raisePeerSeriesEscalated();
		}

		// A camera hold taken before the switch can no longer be released by the P2P negotiation it was
		// waiting for, so drop it here as well.
		this.#releaseCameraPublishingHold();

		if (connectionType === ConnectionType.PeerToPeer)
		{
			this.#clearMediaSwitchWatchdog();
		}

		this.#updateOutgoingTracks();

		if (
			connectionType === ConnectionType.MediaServer
			&& this.CallApi
			&& !Hardware.isMicrophoneMuted
			&& this.CallApi.isAudioPublished()
		)
		{
			// The receiving side transitions to MediaServer here (not via setUseMediaServer), so its microphone
			// is not proactively republished either; do it so the peer hears it without the ~7.5s reactive delay.
			// Gate on isAudioPublished(): #updateOutgoingTracks() above runs enableAudio() when audio is not yet
			// published, so republishing here too would race that fresh publication over the same source/cid.
			this.CallApi.republishTrack(MediaStreamsKinds.Microphone, REPUBLISH_REASON.mediaServerSwitch);
		}

		// The receiving side takes the switch here rather than through setUseMediaServer(), so bound it with
		// the same watchdog, released on the way back to P2P above. Arm after the outgoing tracks were
		// queued so the readiness check sees the pending publications instead of reading the still-empty
		// publisher as subscribe-only; the window flag is set synchronously before the queued offers reach
		// their async answer-timer arming, so they stay protected.
		if (connectionType === ConnectionType.MediaServer)
		{
			this.#armMediaSwitchWatchdog();
		}

		if (this.#recorderState === RecorderStatus.ENABLED && !this.useMediaServer)
		{
			this.setRecorderState(RecorderStatus.PAUSED);
		}
	};

	#onUnload()
	{
		if (!this.ready)
		{
			return;
		}

		for (let userId in this.peers)
		{
			this.peers[userId].disconnect();
		}
	};

	#onOnline()
	{
		const peers = Object.values(this.peers);
		peers.forEach((peer) => {
			peer.reconnect({ reconnectionReason: 'GOT_ONLINE_EVENT_FROM_BROWSER' });
		});
	}

	#beforeLeaveCall(finishCall = false)
	{
		this.#hasLeftCall = true;
		this.removeCallEvents();
		if (this.CallApi)
		{
			this.CallApi.hangup(finishCall);
			this.#releaseMediaLogSink();
			this.CallApi = null;
		}
		MediaLog.releaseContext(this.uuid);

		// stop media streams
		this.unsubscribeHardwareChanges();

		for (const tag of Object.keys(this.localStreams))
		{
			if (this.localStreams[tag])
			{
				Util.stopMediaStream(this.localStreams[tag]);
				this.localStreams[tag] = null;
			}
		}

		if (this.prevMainStream)
		{
			Util.stopMediaStream(this.prevMainStream);
			this.prevMainStream = null;
		}

		if (!this.#keepStreams)
		{
			CallStreamManager.stopStream(MediaStreamsKinds.Microphone);
			CallStreamManager.stopStream(MediaStreamsKinds.Camera);
			CallStreamManager.stopStream(MediaStreamsKinds.Screen);
			CallStreamManager.stopStream(MediaStreamsKinds.ScreenAudio);
		}

		if (this.voiceDetection)
		{
			this.voiceDetection.destroy();
			this.voiceDetection = null;
		}

		// remove all event listeners
		Event.unbind(window, 'unload', this.#onUnloadHandler);
		Event.unbind(window, 'online', this.#onOnlineHandler);

		clearTimeout(this.iceConnectionStateTimer);
		clearInterval(this.statsInterval);
		clearInterval(this.microphoneLevelInterval);
	}

	testReconnect(): void
	{
		const peer: Peer = Object.values(this.peers)[0];
		peer?.reconnect({ reconnectionReason: 'TEST_RECONNECTION' });
	}

	destroy(finishCall)
	{
		// Idempotent: hangup() also triggers destroy locally so that engine.calls
		// gets a CallStub even if the Call::finish pull never reaches us.
		if (this.destroyed)
		{
			return;
		}
		this.destroyed = true;

		this.#clearMediaSwitchWatchdog();
		this.ready = false;
		const tempError = new Error();
		tempError.name = "Call stack:";
		this.log("Call destroy \n" + tempError.stack);

		// stop sending media streams
		for (let userId in this.peers)
		{
			if (this.peers[userId])
			{
				this.peers[userId].destroy();
			}
		}

		this.#beforeLeaveCall(finishCall);
		this.runCallback(CallEvent.onLeave, { local: true });

		return super.destroy();
	}
}

class Signaling
{
	constructor(params)
	{
		this.call = params.call;
	};

	isIceTricklingAllowed()
	{
		return getPrimary().getPullClient().isPublishingSupported();
	};

	sendUsersInvited(data)
	{
		this.#sendMessage(clientEvents.usersInvited, data);
	};

	sendConnectionOffer(data)
	{
		return this.#sendMessage(clientEvents.connectionOffer, data);
	};

	sendConnectionAnswer(data)
	{
		return this.#sendMessage(clientEvents.connectionAnswer, data);
	};

	sendIceCandidate(data)
	{
		return this.#sendMessage(clientEvents.iceCandidate, data);
	};

	sendNegotiationNeeded(data)
	{
		return this.#sendMessage(clientEvents.negotiationNeeded, data);
	};

	sendVoiceStarted(data)
	{
		return this.#sendMessage(clientEvents.voiceStarted, data);
	};

	sendVoiceStopped(data)
	{
		return this.#sendMessage(clientEvents.voiceStopped, data);
	};

	sendMicrophoneState(users, microphoneState)
	{
		return this.#sendMessage(clientEvents.microphoneState, {
			userId: users,
			microphoneState: microphoneState
		});
	};

	sendCameraState(users, cameraState)
	{
		return this.#sendMessage(clientEvents.cameraState, {
			userId: users,
			cameraState: cameraState
		});
	};

	sendVideoPaused(users, videoPaused)
	{
		return this.#sendMessage(clientEvents.videoPaused, {
			userId: users,
			videoPaused: videoPaused
		});
	};

	sendUseMediaServer(users, useMediaServer)
	{
		return this.#sendMessage(clientEvents.useMediaServer, {
			useMediaServer,
			userId: users,
		});
	}

	sendLocalRecordState(users, commonRecordState)
	{
		return this.#sendMessage(clientEvents.commonRecordState, {
			userId: users,
			commonRecordState,
		});
	}

	sendCustomMessage(data)
	{
		return this.#sendMessage(clientEvents.customMessage, data);
	};

	sendReaction(reaction)
	{
		return this.#sendMessage(clientEvents.reaction, reaction);
	};

	#sendMessage(eventName, data)
	{
		if (!this.call.CallApi)
		{
			return;
		}

		const message = {
			eventName,
			requestId: Util.getUuidv4(),
			senderId: this.call.userId,
			...(Type.isPlainObject(data) ? data : {}),
		};

		this.call.CallApi.sendMessage(JSON.stringify(message));
	}

	#runRestAction(signalName, data)
	{
		if (!Type.isPlainObject(data))
		{
			data = {};
		}

		data.callUuid = this.call.uuid;
		data.callInstanceId = this.call.instanceId;
		data.requestId = Util.getUuidv4();

		this.call.log('Sending ajax-based signaling event ' + signalName + '; ' + JSON.stringify(data));
		return getPrimary().getRestClient().callMethod(signalName, data).catch(function (e) {console.error(e)});
	};
}

class Peer
{
	call: ServerPlainCall;
	peerConnection: ?RTCPeerConnection;
	peerConnectionId: ?string;
	videoSender: ?RTCRtpSender;
	audioSender: ?RTCRtpSender;
	screenSender: ?RTCRtpSender;
	screenAudioSender: ?RTCRtpSender;
	calculatedState: string;

	constructor(params)
	{
		this.call = params.call;
		this.userId = params.userId;

		this.ready = params.ready === true;
		this.calling = false;
		this.inviteTimeout = false;
		this.declined = false;
		this.busy = false;
		this.reconnecting = false;
		this.isCreatingOffer = false;
		this.pendingLocalOfferConfig = null;
		this.signalingConnected = params.signalingConnected === true;
		this.failureReason = '';
		this.isReconnecting = false;

		this.userAgent = '';
		this.isFirefox = false;
		this.isChrome = false;
		this.isLegacyMobile = params.isLegacyMobile === true;

		/*sums up from signaling, ready and connection states*/
		this.calculatedState = this.calculateState();

		this.localStreams = {
			main: null,
			screen: null
		};

		this.pendingIceCandidates = {};
		this.localIceCandidates = [];

		this.trackList = {};

		this.callbacks = {
			onStateChanged: Type.isFunction(params.onStateChanged) ? params.onStateChanged : BX.DoNothing,
			onInviteTimeout: Type.isFunction(params.onInviteTimeout) ? params.onInviteTimeout : BX.DoNothing,
			onMediaReceived: Type.isFunction(params.onMediaReceived) ? params.onMediaReceived : BX.DoNothing,
			onMediaStopped: Type.isFunction(params.onMediaStopped) ? params.onMediaStopped : BX.DoNothing,
			onRTCStatsReceived: Type.isFunction(params.onRTCStatsReceived) ? params.onRTCStatsReceived : BX.DoNothing,
			onRTCQualityChanged: Type.isFunction(params.onRTCQualityChanged) ? params.onRTCQualityChanged : BX.DoNothing,
			onNetworkProblem: Type.isFunction(params.onNetworkProblem) ? params.onNetworkProblem : BX.DoNothing,
			onReconnecting: Type.isFunction(params.onReconnecting) ? params.onReconnecting : BX.DoNothing,
			onReconnected: Type.isFunction(params.onReconnected) ? params.onReconnected : BX.DoNothing,
			onReconnectSeriesOutcome: Type.isFunction(params.onReconnectSeriesOutcome)
				? params.onReconnectSeriesOutcome
				: BX.DoNothing,
			onUpdateLastUsedCameraId: Type.isFunction(params.onUpdateLastUsedCameraId) ? params.onUpdateLastUsedCameraId : BX.DoNothing,
		};

		// intervals and timeouts
		this.answerTimeout = null;
		this.callingTimeout = null;
		this.connectionTimeout = null;
		this.signalingConnectionTimeout = null;
		this.candidatesTimeout = null;

		this.statsInterval = null;

		this.connectionOfferReplyTimeout = null;
		this.negotiationNeededReplyTimeout = null;
		this.reconnectAfterDisconnectTimeout = null;
		this.disconnectedGraceTimeout = null;

		this.connectionAttempt = 0;
		this.hasEverConnected = false;

		this._outgoingVideoTrack = null;
		Object.defineProperty(this, 'outgoingVideoTrack', {
			get: function ()
			{
				return this._outgoingVideoTrack;
			},
			set: function (track)
			{
				if (this._outgoingVideoTrack)
				{
					this._outgoingVideoTrack.stop();
				}
				this._outgoingVideoTrack = track;
				if (this._outgoingVideoTrack)
				{
					this._outgoingVideoTrack.enabled = !this.outgoingVideoHoldState;
				}
			}
		});
		this._outgoingScreenTrack = null;
		Object.defineProperty(this, 'outgoingScreenTrack', {
			get: function ()
			{
				return this._outgoingScreenTrack;
			},
			set: function (track)
			{
				if (this._outgoingScreenTrack)
				{
					this._outgoingScreenTrack.stop();
				}
				this._outgoingScreenTrack = track;
				if (this._outgoingScreenTrack)
				{
					this._outgoingScreenTrack.enabled = !this.outgoingVideoHoldState;
				}
			}
		});

		this._incomingAudioTrack = null;
		this._incomingScreenAudioTrack = null;
		this._incomingVideoTrack = null;
		this._incomingScreenTrack = null;
		Object.defineProperty(this, 'incomingAudioTrack', {
			get: this._mediaGetter('_incomingAudioTrack'),
			set: this._mediaSetter('_incomingAudioTrack', 'audio')
		});
		Object.defineProperty(this, 'incomingVideoTrack', {
			get: this._mediaGetter('_incomingVideoTrack'),
			set: this._mediaSetter('_incomingVideoTrack', 'video')
		});
		Object.defineProperty(this, 'incomingScreenTrack', {
			get: this._mediaGetter('_incomingScreenTrack'),
			set: this._mediaSetter('_incomingScreenTrack', 'screen')
		});
		Object.defineProperty(this, 'incomingScreenAudioTrack', {
			get: this._mediaGetter('_incomingScreenAudioTrack'),
			set: this._mediaSetter('_incomingScreenAudioTrack', 'sharingAudio')
		});

		this.outgoingVideoHoldState = false;

		// event handlers
		this._onPeerConnectionIceCandidateHandler = this._onPeerConnectionIceCandidate.bind(this);
		this._onPeerConnectionConnectionStateChangeHandler = this.#onPeerConnectionConnectionStateChange.bind(this);
		this._onPeerConnectionIceGatheringStateChangeHandler = this.#onPeerConnectionIceGatheringStateChange.bind(this);
		this._onPeerConnectionSignalingStateChangeHandler = this.#onPeerConnectionSignalingStateChange.bind(this);
		this._onPeerConnectionNegotiationNeededHandler = this.#onPeerConnectionNegotiationNeeded.bind(this);
		this._onPeerConnectionTrackHandler = this.#onPeerConnectionTrack.bind(this);
		this._onPeerConnectionRemoveStreamHandler = this.#onPeerConnectionRemoveStream.bind(this);
		this._onPeerConnectionIceCandidateErrorHandler = this.#onPeerConnectionIceCandidateError.bind(this);
		this._onPeerConnectionIceConnectionStateChangeHandler = this.#onPeerConnectionIceConnectionStateChange.bind(this);

		this._updateTracksDebounced = Runtime.debounce(this.#updateTracks.bind(this), 50);

		this._waitTurnCandidatesTimeout = null;

		this.prevPercentPacketLostList = {
			incomingPacketLost: [],
			outgoingPacketLost: [],
		};
		this.reportsForIncomingTracks = {};
		this.reportsForOutgoingTracks = {};
		this.packetLostThreshold = 7;
		this.videoBitrate = 1000000;
		this.screenShareBitrate = 1500000;
		this.maxConnectionScore = 5;
		this.incomingConnectionScore = 0;
		this.outgoingConnectionScore = 0;
	};

	_mediaGetter(trackVariable)
	{
		return function ()
		{
			return this[trackVariable]
		}.bind(this)
	};

	_mediaSetter(trackVariable, kind)
	{
		return function (track)
		{
			if (this[trackVariable] != track)
			{
				this[trackVariable] = track;
				if (track)
				{
					this.callbacks.onMediaReceived({
						userId: this.userId,
						kind: kind,
						track: track
					})
				}
				else
				{
					this.callbacks.onMediaStopped({
						userId: this.userId,
						kind: kind
					})
				}
			}
		}.bind(this)
	};

	sendMedia(skipOffer: boolean): void
	{
		if (!this.peerConnection && !this.call.useMediaServer)
		{
			if (!this.isInitiator())
			{
				this.log('waiting for the other side to send connection offer');
				this.sendNegotiationNeeded(false);

				return;
			}

			const connectionId = Util.getUuidv4();
			this.#createPeerConnection(connectionId);
		}

		this.updateOutgoingTracks();

		if (!skipOffer && !this.call.useMediaServer)
		{
			this.applyResolutionScale();
			this.createAndSendOffer();
		}
	};

	updateOutgoingTracks()
	{
		this.#updateDirectTracks();
		this.#updateMediaServerTracks();
	}

	#updateDirectTracks()
	{
		if (!this.peerConnection)
		{
			return;
		}

		const audioTrack = this.call.localStreams?.main?.getAudioTracks()?.[0];
		const videoTrack = this.call.localStreams?.main?.getVideoTracks()?.[0];
		const screenTrack = this.call.localStreams?.screen?.getVideoTracks()?.[0];
		const screenAudioTrack = this.call.localStreams?.screen?.getAudioTracks()?.[0];

		this.outgoingVideoTrack = videoTrack ? videoTrack.clone() : null;
		this.outgoingScreenTrack = screenTrack ? screenTrack.clone() : null;

		const tracksToSend = [];
		if (audioTrack?.readyState === 'live')
		{
			tracksToSend.push(`${audioTrack.id} (audio)`);
		}

		if (screenAudioTrack?.readyState === 'live')
		{
			tracksToSend.push(`${screenAudioTrack.id} (sharingAudio)`);
		}

		if (videoTrack)
		{
			tracksToSend.push(`${videoTrack.id} (${videoTrack.kind})`);
		}

		if (screenTrack)
		{
			tracksToSend.push(`${screenTrack.id} (${screenTrack.kind})`);
		}

		console.log(`User: ${this.userId}; Sending media streams. Tracks: ${tracksToSend.join('; ')}`);

		// if video sender found - replace track
		// if not found - add track
		if (this.videoSender && this.outgoingVideoTrack)
		{
			this.outgoingVideoTrack.enabled = !this.call.useMediaServer;
			void this.videoSender.replaceTrack(this.outgoingVideoTrack);
		}
		else if (!this.videoSender && this.outgoingVideoTrack)
		{
			this.outgoingVideoTrack.enabled = !this.call.useMediaServer;
			this.videoSender = this.peerConnection.addTrack(this.outgoingVideoTrack);
		}
		else if (this.videoSender && !this.outgoingVideoTrack)
		{
			this.peerConnection.removeTrack(this.videoSender);
			this.videoSender = null;
		}

		// if screen sender found - replace track
		// if not found - add track
		if (this.screenSender && this.outgoingScreenTrack)
		{
			this.outgoingScreenTrack.enabled = !this.call.useMediaServer;
			void this.screenSender.replaceTrack(this.outgoingScreenTrack);
		}
		else if (!this.screenSender && this.outgoingScreenTrack)
		{
			this.outgoingScreenTrack.enabled = !this.call.useMediaServer;
			this.screenSender = this.peerConnection.addTrack(this.outgoingScreenTrack);
		}
		else if (this.screenSender && !this.outgoingScreenTrack)
		{
			this.peerConnection.removeTrack(this.screenSender);
			this.screenSender = null;
		}

		// if screen sender audio found - replace track
		// if not found - add track
		if (this.screenAudioSender && screenAudioTrack)
		{
			screenAudioTrack.enabled = !this.call.useMediaServer;
			void this.screenAudioSender.replaceTrack(screenAudioTrack);
		}
		else if (!this.screenAudioSender && screenAudioTrack)
		{
			screenAudioTrack.enabled = !this.call.useMediaServer;
			this.screenAudioSender = this.peerConnection.addTrack(screenAudioTrack);
		}
		else if (this.screenAudioSender && !screenAudioTrack)
		{
			this.peerConnection.removeTrack(this.screenAudioSender);
			this.screenAudioSender = null;
		}

		// if audio sender found - replace track
		// if not found - add track
		if (this.audioSender && audioTrack)
		{
			audioTrack.enabled = !Hardware.isMicrophoneMuted && !this.call.useMediaServer;
			void this.audioSender.replaceTrack(audioTrack);
		}
		else if (!this.audioSender && audioTrack)
		{
			audioTrack.enabled = !Hardware.isMicrophoneMuted && !this.call.useMediaServer;
			this.audioSender = this.peerConnection.addTrack(audioTrack);
		}
		else if (this.audioSender && !audioTrack)
		{
			this.peerConnection.removeTrack(this.audioSender);
			this.audioSender = null;
		}
	}

	#updateMediaServerTracks(): void
	{
		// Without a media server the room publication is idle: the peer connection carries the media, while
		// publishing here starts a second capture of the same devices and a publish/unpublish loop on every
		// update. Only the disable branches stay unconditional - they take the publication down when the call
		// falls back from the media server to a direct connection.
		if (Hardware.isCameraOn && this.call.useMediaServer && !this.call.CallApi.isVideoPublished())
		{
			void this.call.CallApi.enableVideo({ calledFrom: 'updateOutgoingTracks' });
		}
		else if ((!this.call.useMediaServer || !Hardware.isCameraOn))
		{
			void this.call.CallApi.disableVideo({ calledFrom: 'updateOutgoingTracks' });
		}

		if (!Hardware.isMicrophoneMuted && this.call.useMediaServer && !this.call.CallApi.isAudioPublished())
		{
			void this.call.CallApi.enableAudio({ calledFrom: 'updateOutgoingTracks' });
		}
		else if ((!this.call.useMediaServer || Hardware.isMicrophoneMuted))
		{
			void this.call.CallApi.disableAudio({ calledFrom: 'updateOutgoingTracks' });
		}

		if (this.call.isScreenSharingStarted() && this.call.useMediaServer && !this.call.CallApi.isScreenPublished())
		{
			void this.call.CallApi.startScreenShare();
		}
		else if ((!this.call.useMediaServer || !this.call.isScreenSharingStarted()))
		{
			void this.call.CallApi.stopScreenShare();
		}
	}

	getSenderMid(rtpSender: RTCRtpSender): string
	{
		if (!rtpSender || !this.peerConnection)
		{
			return null;
		}
		const transceiver = this.peerConnection.getTransceivers().find(transceiver => {
			if (transceiver.sender.track && rtpSender.track)
			{
				return transceiver.sender.track.id === rtpSender.track.id
			}
			return false
		});

		return transceiver ? transceiver.mid : null;
	};

	applyResolutionScale(factor)
	{
		if (this.videoSender)
		{
			const scaleFactor = factor || (this.screenSender ? 2 : 1);
			const rate = this.videoBitrate / scaleFactor;
			const videoParams = this.videoSender.getParameters();

			if (videoParams.encodings && videoParams.encodings.length > 0)
			{
				videoParams.encodings[0].scaleResolutionDownBy = scaleFactor;
				videoParams.encodings[0].maxBitrate = rate;
				this.videoSender.setParameters(videoParams);
			}
		}

		if (this.screenSender)
		{
			const screenParams = this.screenSender.getParameters();
			if (screenParams.encodings && screenParams.encodings.length > 0)
			{
				screenParams.encodings[0].maxBitrate = this.screenShareBitrate;
				this.screenSender.setParameters(screenParams);
			}
		}
	};

	replaceMediaStream(tag: string)
	{
		if (this.isRenegotiationSupported())
		{
			this.sendMedia();
		}
		else
		{
			this.localStreams[tag] = this.call.getLocalStream(tag);
			this.reconnect({
				reconnectionReason: 'PEER_MEDIA_STREAM_REPLACED',
				reconnectionReasonInfo: 'Reconnect by replaceMediaStream',
			});
		}
	}

	holdOutgoingVideo(holdState)
	{
		if (this.outgoingVideoHoldState == holdState)
		{
			return;
		}

		this.outgoingVideoHoldState = holdState;
		if (this._outgoingVideoTrack)
		{
			this._outgoingVideoTrack.enabled = !this.outgoingVideoHoldState;
		}
	};

	isInitiator()
	{
		return this.call.userId < this.userId;
	};

	isRenegotiationSupported()
	{
		return true;
		// return (Browser.isChrome() && this.isChrome);
	};

	setReady(ready)
	{
		this.ready = ready;
		if (this.ready)
		{
			this.declined = false;
			this.busy = false;
		}
		if (this.calling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
		}
		this.updateCalculatedState();
	};

	isReady()
	{
		return this.ready;
	};

	onInvited()
	{
		this.ready = false;
		this.inviteTimeout = false;
		this.declined = false;
		this.calling = true;

		if (this.callingTimeout)
		{
			clearTimeout(this.callingTimeout);
		}
		this.callingTimeout = setTimeout(function ()
		{
			this.onInviteTimeout(true);
		}.bind(this), this.call.invitePeriod);
		this.updateCalculatedState();
	};

	onInviteTimeout(internal)
	{
		clearTimeout(this.callingTimeout);
		this.calling = false;
		this.inviteTimeout = true;
		if (internal)
		{
			this.callbacks.onInviteTimeout({
				userId: this.userId
			});
		}
		this.updateCalculatedState();
	};

	setUserAgent(userAgent)
	{
		this.userAgent = userAgent;
		this.isFirefox = userAgent.toLowerCase().indexOf('firefox') != -1;
		this.isChrome = userAgent.toLowerCase().indexOf('chrome') != -1;
		this.isLegacyMobile = userAgent === 'Bitrix Legacy Mobile';
	};

	getUserAgent()
	{
		return this.userAgent;
	};

	isParticipating()
	{
		if (this.calling || this.calculatedState === UserState.Connected)
		{
			return true;
		}

		if (this.declined || this.busy)
		{
			return false;
		}

		if (this.peerConnection)
		{
			// todo: maybe we should check iceConnectionState as well.
			const iceConnectionState = this.peerConnection.iceConnectionState;
			if (iceConnectionState == 'checking' || iceConnectionState == 'connected' || iceConnectionState == 'completed')
			{
				return true;
			}
		}

		return false;
	};

	setSignalingConnected(signalingConnected)
	{
		this.signalingConnected = signalingConnected;
		this.updateCalculatedState();

		if (this.signalingConnected)
		{
			this.refreshSignalingTimeout();
		}
		else
		{
			this.stopSignalingTimeout();
		}
	};

	isSignalingConnected()
	{
		return this.signalingConnected;
	};

	setDeclined(declined)
	{
		this.declined = declined;
		if (this.calling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
		}
		this.updateCalculatedState();
	};

	setBusy(busy)
	{
		this.busy = busy;
		if (this.calling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
		}
		this.updateCalculatedState();
	};

	isDeclined()
	{
		return this.declined;
	};

	updateCalculatedState()
	{
		const calculatedState = this.calculateState();

		if (this.calculatedState != calculatedState)
		{
			this.callbacks.onStateChanged({
				userId: this.userId,
				state: calculatedState,
				previousState: this.calculatedState,
				isLegacyMobile: this.isLegacyMobile,
			});
			this.calculatedState = calculatedState;
		}
	};

	calculateState()
	{
		if (this.reconnecting)
		{
			return UserState.Connecting;
		}

		if (this.call.useMediaServer && this.ready)
		{
			return UserState.Connected;
		}
		else if (this.peerConnection)
		{
			if (this.failureReason !== '')
			{
				return UserState.Failed;
			}

			if (this.peerConnection.iceConnectionState === 'connected' || this.peerConnection.iceConnectionState === 'completed')
			{
				return UserState.Connected;
			}

			return UserState.Connecting;
		}

		if (this.calling)
		{
			return UserState.Calling;
		}

		if (this.inviteTimeout)
		{
			return UserState.Unavailable;
		}

		if (this.declined)
		{
			return UserState.Declined;
		}

		if (this.busy)
		{
			return UserState.Busy;
		}

		if (this.ready)
		{
			return UserState.Ready;
		}

		return UserState.Idle;
	};

	getSignaling()
	{
		return this.call.signaling;
	};

	startStatisticsGathering()
	{
		clearInterval(this.statsInterval);

		this.statsInterval = setInterval(function ()
		{
			if (!this.peerConnection)
			{
				return false;
			}

			this.peerConnection.getStats().then(function (stats)
			{
				// stats gathering in new format like in the Bitrix24 calls
				const statsOutput = [];
				const codecs = {};
				const reportsWithoutCodecs = {};
				const remoteReports = {};
				const reportsWithoutRemoteInfo = {};
				let incomingDataLoss = 0;
				let outgoingDataLoss = 0;

				stats.forEach((report) => {
					statsOutput.push(report);

					const needCheckInputPacketLost = (report?.trackIdentifier
						&& report?.type === 'inbound-rtp'
						&& report.hasOwnProperty('packetsLost')
						&& report.hasOwnProperty('packetsReceived'));

					if (needCheckInputPacketLost || report.type === 'outbound-rtp')
					{
						switch (this.trackList[report.mid])
						{
							case 'video':
								report.source = MediaStreamsKinds.Camera;
								break;
							case 'screen':
								report.source = MediaStreamsKinds.Screen;
								break;
							case 'audio':
								report.source = MediaStreamsKinds.Microphone;
								break;
							default:
								return;
						}
					}

					if (needCheckInputPacketLost)
					{
						report.bitrate = Util.calcBitrate(report, this.reportsForIncomingTracks[report.source]);
						const packetsLostData = Util.calcRemotePacketsLost(report, this.reportsForIncomingTracks[report.source]);
						report.packetsLostExtended = Util.formatPacketsLostData(packetsLostData);
						if (!Util.setCodecToReport(report, codecs, reportsWithoutCodecs))
						{
							Util.saveReportWithoutCodecs(report, reportsWithoutCodecs);
						}

						this.reportsForIncomingTracks[report.source] = report;

						if (report.source === MediaStreamsKinds.Camera)
						{
							incomingDataLoss = packetsLostData.currentPercentPacketLost;
						}
					}

					if (report.type === 'codec')
					{
						Util.processReportsWithoutCodecs(report, codecs, reportsWithoutCodecs);
					}

					if (report.type === 'remote-inbound-rtp')
					{
						const reportId = report.localId;
						if (reportsWithoutRemoteInfo[reportId])
						{
							const packetsLostData = Util.calcLocalPacketsLost(reportsWithoutRemoteInfo[reportId], this.reportsForOutgoingTracks[reportId], report);
							reportsWithoutRemoteInfo[reportId].packetsLostData = packetsLostData;
							reportsWithoutRemoteInfo[reportId].packetsLost = packetsLostData.totalPacketsLost;
							reportsWithoutRemoteInfo[reportId].packetsLostExtended = Util.formatPacketsLostData(packetsLostData);
							this.reportsForOutgoingTracks[reportId] = reportsWithoutRemoteInfo[reportId];
							delete reportsWithoutRemoteInfo[reportId];

							if (this.reportsForOutgoingTracks[reportId].source === MediaStreamsKinds.Camera)
							{
								outgoingDataLoss = report.packetsLost;
							}
							return;
						}

						remoteReports[reportId] = report;
					}

					if (report.type === 'outbound-rtp')
					{
						report.bitrate = Util.calcBitrate(report, this.reportsForOutgoingTracks[report.id], true);
						report.userId = this.call.userId;

						if (!Util.setCodecToReport(report, codecs, reportsWithoutCodecs))
						{
							Util.saveReportWithoutCodecs(report, reportsWithoutCodecs);
						}
						if (Util.setLocalPacketsLostOrSaveReport(report, remoteReports, reportsWithoutRemoteInfo))
						{
							this.reportsForOutgoingTracks[report.id] = report;
							if (report.source === MediaStreamsKinds.Camera)
							{
								outgoingDataLoss = report.packetsLostData.currentPercentPacketLost;
							}
						}
					}
				});

				if (this.prevPercentPacketLostList.incomingPacketLost.push(incomingDataLoss) > 10)
				{
					this.prevPercentPacketLostList.incomingPacketLost.shift();
				}

				const newIncomingConnectionDataLoss = this.prevPercentPacketLostList.incomingPacketLost.reduce(
					(acc, number) => acc + number, 0
				) / this.prevPercentPacketLostList.incomingPacketLost.length;
				const newIncomingConnectionScore = this.calcNewConnectionScore(newIncomingConnectionDataLoss);
				if (!this.incomingConnectionScore || this.incomingConnectionScore !== newIncomingConnectionScore)
				{
					this.incomingConnectionScore = newIncomingConnectionScore;
					this.callbacks.onRTCQualityChanged({
						userId: this.userId,
						score: this.incomingConnectionScore
					});
				}

				if (this.prevPercentPacketLostList.outgoingPacketLost.push(outgoingDataLoss) > 10)
				{
					this.prevPercentPacketLostList.outgoingPacketLost.shift();
				}

				const newOutgoingConnectionDataLoss = this.prevPercentPacketLostList.outgoingPacketLost.reduce(
					(acc, number) => acc + number, 0
				) / this.prevPercentPacketLostList.outgoingPacketLost.length;
				const newOutgoingConnectionScore = this.calcNewConnectionScore(newOutgoingConnectionDataLoss);
				if (!this.outgoingConnectionScore || this.outgoingConnectionScore !== newOutgoingConnectionScore)
				{
					this.outgoingConnectionScore = newOutgoingConnectionScore;
					this.callbacks.onRTCQualityChanged({
						userId: this.call.userId,
						score: this.outgoingConnectionScore
					});
				}

				this.callbacks.onRTCStatsReceived({
					userId: this.userId,
					stats: statsOutput
				});
			}.bind(this));
		}.bind(this), 1000);
	};

	calcNewConnectionScore(dataLoss)
	{
		let connectionQuality;
		if (dataLoss < 10)
		{
			connectionQuality = 4;
		}

		if (dataLoss > 10 && dataLoss <= 20)
		{
			connectionQuality = 3;
		}

		if (dataLoss > 20 && dataLoss <= 30)
		{
			connectionQuality = 2;
		}

		if (dataLoss > 30)
		{
			connectionQuality = 1;
		}

		return connectionQuality;
	}

	stopStatisticsGathering()
	{
		clearInterval(this.statsInterval);
		this.statsInterval = null;
	};

	updateCandidatesTimeout()
	{
		if (this.candidatesTimeout)
		{
			clearTimeout(this.candidatesTimeout);
		}

		this.candidatesTimeout = setTimeout(this.sendIceCandidates.bind(this), 500);
	};

	sendIceCandidates()
	{
		this.log("User " + this.userId + ": sending ICE candidates due to the timeout");

		this.candidatesTimeout = null;
		if (this.localIceCandidates.length > 0)
		{
			this.getSignaling().sendIceCandidate({
				userId: this.userId,
				connectionId: this.peerConnectionId,
				candidates: this.localIceCandidates
			});
			this.localIceCandidates = [];
		}
		else
		{
			this.log("User " + this.userId + ": ICE candidates pool is empty");
		}
	};

	#createPeerConnection(id)
	{
		if (this.call.useMediaServer)
		{
			return;
		}

		const iceServers = this.call.CallApi?.iceServers || this.call.iceServers;
		const connectionConfig = { iceServers };

		this.log(`User ${this.userId}: Creating peer connection with config ${JSON.stringify(connectionConfig, null, 2)}`);

		this.localIceCandidates = [];
		this.peerConnection = new RTCPeerConnection(connectionConfig);
		this.peerConnectionId = id;

		this.peerConnection.addEventListener("icecandidate", this._onPeerConnectionIceCandidateHandler);
		this.peerConnection.addEventListener("connectionstatechange", this._onPeerConnectionConnectionStateChangeHandler);
		this.peerConnection.addEventListener("icegatheringstatechange", this._onPeerConnectionIceGatheringStateChangeHandler);
		this.peerConnection.addEventListener("signalingstatechange", this._onPeerConnectionSignalingStateChangeHandler);
		this.peerConnection.addEventListener("negotiationneeded", this._onPeerConnectionNegotiationNeededHandler);
		this.peerConnection.addEventListener("track", this._onPeerConnectionTrackHandler);
		this.peerConnection.addEventListener("removestream", this._onPeerConnectionRemoveStreamHandler);
		this.peerConnection.addEventListener("icecandidateerror", this._onPeerConnectionIceCandidateErrorHandler);
		this.peerConnection.addEventListener("iceconnectionstatechange", this._onPeerConnectionIceConnectionStateChangeHandler);

		this.failureReason = '';
		this.updateCalculatedState();

		this.startStatisticsGathering();
	};

	_destroyPeerConnection()
	{
		if (!this.peerConnection)
		{
			return;
		}

		clearTimeout(this.reconnectAfterDisconnectTimeout);
		clearTimeout(this.disconnectedGraceTimeout);

		this.log("User " + this.userId + ": Destroying peer connection " + this.peerConnectionId);
		this.stopStatisticsGathering();

		this.peerConnection.removeEventListener("icecandidate", this._onPeerConnectionIceCandidateHandler);
		this.peerConnection.removeEventListener("connectionstatechange", this._onPeerConnectionConnectionStateChangeHandler);
		this.peerConnection.removeEventListener("icegatheringstatechange", this._onPeerConnectionIceGatheringStateChangeHandler);
		this.peerConnection.removeEventListener("signalingstatechange", this._onPeerConnectionSignalingStateChangeHandler);
		this.peerConnection.removeEventListener("negotiationneeded", this._onPeerConnectionNegotiationNeededHandler);
		this.peerConnection.removeEventListener("track", this._onPeerConnectionTrackHandler);
		this.peerConnection.removeEventListener("removestream", this._onPeerConnectionRemoveStreamHandler);
		this.peerConnection.removeEventListener("icecandidateerror", this._onPeerConnectionIceCandidateErrorHandler);
		this.peerConnection.removeEventListener("iceconnectionstatechange", this._onPeerConnectionIceConnectionStateChangeHandler);

		this.localIceCandidates = [];
		if (this.pendingIceCandidates[this.peerConnectionId])
		{
			delete this.pendingIceCandidates[this.peerConnectionId];
		}

		this.peerConnection.close();
		this.peerConnection = null;
		this.peerConnectionId = null;
		this.videoSender = null;
		this.audioSender = null;
		this.screenSender = null;
		this.screenAudioSender = null;
		this.incomingAudioTrack = null;
		this.incomingScreenAudioTrack = null;
		this.incomingVideoTrack = null;
		this.incomingScreenTrack = null;
	};

	_onPeerConnectionIceCandidate(e)
	{
		const candidate = e.candidate;
		this.log("User " + this.userId + ": ICE candidate discovered (local). Candidate: " + (candidate ? candidate.candidate : candidate));

		if (candidate)
		{
			if (this.getSignaling().isIceTricklingAllowed())
			{
				this.getSignaling().sendIceCandidate({
					userId: this.userId,
					connectionId: this.peerConnectionId,
					candidates: [candidate.toJSON()]
				});
			}
			else
			{
				this.localIceCandidates.push(candidate.toJSON());
				this.updateCandidatesTimeout();
			}
		}
	};

	#onPeerConnectionConnectionStateChange()
	{
		this.log("User " + this.userId + ": peer connection state changed. New state: " + this.peerConnection.connectionState);

		if (this.peerConnection.connectionState === "connected" || this.peerConnection.connectionState === "completed")
		{
			this.isReconnecting = false;
			this.connectionAttempt = 0;
			this.hasEverConnected = true;
			this.callbacks.onReconnected({ userId: this.userId });
			clearTimeout(this.reconnectAfterDisconnectTimeout);
			this._updateTracksDebounced();
		}
		else if (decideConnectionStateAction(this.peerConnection.connectionState) === IceEscalationAction.EscalateNow)
		{
			clearTimeout(this.disconnectedGraceTimeout);

			// Terminal ICE failure: switch to the media server (SFU) and stay there for the rest of the
			// call. The switch is announced through a fire-and-forget CallApi signal (switchConnectionType),
			// so it only sticks while the socket is up. setUseMediaServer returns false if the socket
			// closed in the race window between isConnected() and the actual send, in which case the peer
			// was never notified and we must not latch one-sidedly.
			if (this.call.CallApi?.isConnected() && this.call.setUseMediaServer(true))
			{
				this.log('Peer connection failed. Escalated to the media server');
			}
			else
			{
				// Signaling is down (or went down mid-switch): retry P2P instead (bounded by reconnect());
				// once the socket is back, a repeated failure escalates.
				this.log('Peer connection failed while signaling is down. Retrying instead of a one-sided escalation');
				this.reconnect({ reconnectionReason: 'PEER_CONNECTION_FAILED_SIGNALING_DOWN' });
			}
		}
		// else if (this.peerConnection.connectionState === "disconnected")
		// {
		// 	// we can ignore a 'disconnected' state because it can provoke frequent reconnects,
		// 	// besides that, iceConnectionState can can be changed back to 'connected' state by itself
		// 	this.log("peer connection lost. Waiting 5 seconds before trying to restore it");
		// 	clearTimeout(this.reconnectAfterDisconnectTimeout);
		// 	this.reconnectAfterDisconnectTimeout = setTimeout(() => this.reconnect(), 5000);
		// }

		this.updateCalculatedState();
	};

	#onPeerConnectionIceGatheringStateChange(e)
	{
		const connection = e.target;
		this.log("User " + this.userId + ": ICE gathering state changed to : " + connection.iceGatheringState);

		if (connection.iceGatheringState === 'complete')
		{
			this.log("User " + this.userId + ": ICE gathering complete");

			if (!this.getSignaling().isIceTricklingAllowed())
			{
				if (this.localIceCandidates.length > 0)
				{
					this.getSignaling().sendIceCandidate({
						userId: this.userId,
						connectionId: this.peerConnectionId,
						candidates: this.localIceCandidates
					});
					this.localIceCandidates = [];
				}
				else
				{
					this.log("User " + this.userId + ": ICE candidates already sent");
				}
			}
		}
	};

	#onPeerConnectionSignalingStateChange()
	{
		this.log("User " + this.userId + " PC signalingState: " + this.peerConnection.signalingState);
		if (this.peerConnection.signalingState === "stable")
		{
			this._updateTracksDebounced();
		}
	};

	// this event is unusable in the current version of desktop (cef 64) and leads to signaling cycling
	// todo: reconsider using it after new version is released
	#onPeerConnectionNegotiationNeeded(e)
	{
		this.log("User " + this.userId + ": needed negotiation for peer connection");
		this.log("User " + this.userId + ": signaling state: ", e.target.signalingState);
		this.log("User " + this.userId + ": ice connection state: ", e.target.iceConnectionState);
		this.log("User " + this.userId + ": pendingRemoteDescription: ", e.target.pendingRemoteDescription);

		if (e.target.iceConnectionState !== "new" && e.target.iceConnectionState !== "connected" && e.target.iceConnectionState !== "completed")
		{
			this.log("User " + this.userId + ": wrong connection state");
			return;
		}

		/*if (this.isInitiator())
		{
			this.createAndSendOffer();
		}
		else
		{
			this.sendNegotiationNeeded(this.peerConnection._forceReconnect === true);
		}*/
	};

	addMediaRenderer(trackData)
	{
		this.#addTrack(trackData);
	}

	removeMediaRenderer(trackData)
	{
		this.log(`Removing media renderer for user ${this.userId} ${trackData.track.source}`);

		switch (trackData.track.source)
		{
			case MediaStreamsKinds.Camera:
				this.incomingVideoTrack = null;
				break;

			case MediaStreamsKinds.Microphone:
				this.incomingAudioTrack = null;
				break;

			case MediaStreamsKinds.Screen:
			case MediaStreamsKinds.ScreenAudio:
				this.incomingScreenTrack = null;
				this.incomingScreenAudioTrack = null;
				break;

			default:
		}
	}

	#onPeerConnectionTrack(e): void
	{
		if (this.call.useMediaServer)
		{
			return;
		}

		this.#addTrack(e);
	}

	#addTrack(event)
	{
		this.log(`User ${this.userId}: media track received: ${event.track.id} (${event.track.kind})`);

		if (event.track.kind === 'video')
		{
			Event.bind(event.track, 'mute', this.#onVideoTrackMuted.bind(this));
			Event.bind(event.track, 'unmute', this.#onVideoTrackUnMuted.bind(this));
			Event.bind(event.track, 'ended', this.#onVideoTrackEnded.bind(this));

			const isScreenVideo = this.call.useMediaServer
				? event.track.source === MediaStreamsKinds.Screen
				: this.trackList[event.transceiver?.mid] === 'screen';

			if (isScreenVideo)
			{
				this.incomingScreenTrack = event.track;
			}
			else
			{
				this.incomingVideoTrack = event.track;
			}
		}
		else if (event.track.kind === 'audio')
		{
			const isScreenAudio = this.call.useMediaServer
				? event.track.source === MediaStreamsKinds.ScreenAudio
				: this.trackList[event.transceiver?.mid] === 'screenAudio';

			if (isScreenAudio)
			{
				this.incomingScreenAudioTrack = event.track;
			}
			else
			{
				this.incomingAudioTrack = event.track;
			}
		}
	}

	#onPeerConnectionRemoveStream(e)
	{
		this.log("User: " + this.userId + "_onPeerConnectionRemoveStream: ", e);
	};

	#onPeerConnectionIceCandidateError(e)
	{
		this.log("User: " + this.userId + "_onPeerConnectionIceCandidateError: ", JSON.stringify(e));
	};

	#onPeerConnectionIceConnectionStateChange(e)
	{
		if (!this.peerConnection)
		{
			return;
		}

		const state = this.peerConnection.iceConnectionState;
		this.log(`User ${this.userId} #onPeerConnectionIceConnectionStateChange [ICE State]: ${state}`);

		const action = decideIceConnectionStateAction(state);
		if (action === IceEscalationAction.StartGrace)
		{
			// 'disconnected' often self-heals; give ICE a grace window before escalating to the SFU.
			clearTimeout(this.disconnectedGraceTimeout);
			const graceConnection = this.peerConnection;
			const escalateOrWait = () =>
			{
				// Bail if the connection recovered, was rebuilt/destroyed, or already moved to the SFU.
				if (
					this.peerConnection !== graceConnection
					|| this.peerConnection.iceConnectionState !== 'disconnected'
					|| this.call.useMediaServer
				)
				{
					return;
				}

				if (this.call.CallApi?.isConnected() && this.call.setUseMediaServer(true))
				{
					this.log('ICE disconnected grace expired. Escalated to the media server');
				}
				else
				{
					// Signaling socket is down (or closed mid-switch): escalating now would be a lost
					// one-sided switch, and 'disconnected' won't re-emit on its own. Re-arm and escalate
					// once the socket is back.
					this.disconnectedGraceTimeout = setTimeout(escalateOrWait, disconnectedGracePeriod);
				}
			};
			this.disconnectedGraceTimeout = setTimeout(escalateOrWait, disconnectedGracePeriod);
		}
		else if (action === IceEscalationAction.ClearGrace)
		{
			clearTimeout(this.disconnectedGraceTimeout);
		}
	};

	#onVideoTrackMuted()
	{
		console.log("Video track muted");
		//this._updateTracksDebounced();
	};

	#onVideoTrackUnMuted()
	{
		console.log("Video track unmuted");
		//this._updateTracksDebounced();
	};

	#onVideoTrackEnded()
	{
		console.log("Video track ended");
	};

	#updateTracks()
	{
		if (!this.peerConnection || this.call.useMediaServer)
		{
			return null;
		}

		let audioTrack = null;
		let videoTrack = null;
		let screenTrack = null;
		let screenAudioTrack = null;
		this.peerConnection.getTransceivers().forEach((tr) =>
		{
			this.call.log("[debug] tr direction: " + tr.direction + " currentDirection: " + tr.currentDirection);
			if (tr.currentDirection === "sendrecv" || tr.currentDirection === "recvonly")
			{
				if (tr.receiver && tr.receiver.track)
				{
					const track = tr.receiver.track;
					if (track.kind === 'audio')
					{
						if (this.trackList[tr.mid] === 'sharingAudio')
						{
							screenAudioTrack = track;
						}
						else
						{
							audioTrack = track;
						}
					}
					else if (track.kind === 'video')
					{
						if (this.trackList[tr.mid] === 'screen')
						{
							screenTrack = track;
						}
						else
						{
							videoTrack = track;
						}
					}
				}
			}
		});
		this.incomingAudioTrack = audioTrack;
		this.incomingVideoTrack = videoTrack;
		this.incomingScreenTrack = screenTrack;
		this.incomingScreenAudioTrack = screenAudioTrack;
	};

	stopSignalingTimeout()
	{
		clearTimeout(this.signalingConnectionTimeout);
	};

	refreshSignalingTimeout()
	{
		clearTimeout(this.signalingConnectionTimeout);
		this.signalingConnectionTimeout = setTimeout(this.#onLostSignalingConnection.bind(this), signalingConnectionRefreshPeriod);
	};

	#onLostSignalingConnection()
	{
		this.setSignalingConnected(false);
	};

	_onConnectionOfferReplyTimeout(connectionId)
	{
		const logMessage = `Did not receive connection answer for connection ${connectionId}`;
		this.log(logMessage);
		this.call.setPublishingState(MediaStreamsKinds.Camera, false);
		this.reconnect({
			reconnectionReason: 'PEER_OFFER_REPLY_TIMEOUT',
			reconnectionReasonInfo: logMessage,
		});
	}

	_onNegotiationNeededReplyTimeout()
	{
		const logMessage = 'Did not receive connection offer in time';
		this.log(logMessage);
		this.reconnect({
			reconnectionReason: 'PEER_NEGOTIATION_REPLY_TIMEOUT',
			reconnectionReasonInfo: logMessage,
		});
	}

	setConnectionOffer(connectionId, sdp, trackList)
	{
		this.log("User " + this.userId + ": applying connection offer for connection " + connectionId);

		clearTimeout(this.negotiationNeededReplyTimeout);
		this.negotiationNeededReplyTimeout = null;

		if (!this.call.isReady())
		{
			return;
		}

		if (!this.isReady())
		{
			return;
		}

		if (trackList)
		{
			this.trackList = BX.util.array_flip(trackList);
		}

		if (this.peerConnection)
		{
			if (this.peerConnectionId !== connectionId)
			{
				this._destroyPeerConnection();
				this.#createPeerConnection(connectionId);
			}
		}
		else
		{
			this.#createPeerConnection(connectionId);
		}

		this.applyOfferAndSendAnswer(sdp);
	};

	createAndSendOffer(config: any): void
	{
		if (this.isCreatingOffer || this.peerConnection.signalingState === 'have-local-offer')
		{
			this.pendingLocalOfferConfig = Type.isPlainObject(config) ? config : {};

			return;
		}

		this.isCreatingOffer = true;

		const connectionConfig = defaultConnectionOptions;
		const configKeys = Type.isPlainObject(config) ? Object.keys(config) : [];

		for (const key of configKeys)
		{
			connectionConfig[key] = config[key];
		}

		this.peerConnection.createOffer(connectionConfig)
			.then((offer) => {
				this.log(`User ${this.userId}: Created connection offer.`);
				this.log('Applying local description');

				return this.peerConnection.setLocalDescription(offer);
			})
			.then(() => {
				this.sendOffer();
			})
			.catch((error) => {
				this.failureReason = error.toString();
				const logMessage = `Could not create offer: ${this.failureReason}`;
				this.log(logMessage);
				Util.sendLog(`[call] ${logMessage}`);
				this.reconnect({
					reconnectionReason: 'PEER_OFFER_CREATE_FAILED',
					reconnectionReasonInfo: logMessage,
				});
			})
			.finally(() => {
				this.isCreatingOffer = false;
			});
	}

	sendOffer()
	{
		clearTimeout(this.connectionOfferReplyTimeout);
		this.connectionOfferReplyTimeout = setTimeout(
			() => this._onConnectionOfferReplyTimeout(this.peerConnectionId),
			signalingWaitReplyPeriod
		);

		this.getSignaling().sendConnectionOffer({
			userId: this.userId,
			connectionId: this.peerConnectionId,
			sdp: this.peerConnection.localDescription.sdp,
			tracks: {
				audio: this.getSenderMid(this.audioSender),
				video: this.getSenderMid(this.videoSender),
				screen: this.getSenderMid(this.screenSender),
				sharingAudio: this.getSenderMid(this.screenAudioSender),
			},
			userAgent: navigator.userAgent
		})
	};

	sendNegotiationNeeded(restart: boolean)
	{
		restart = restart === true;
		clearTimeout(this.negotiationNeededReplyTimeout);
		this.negotiationNeededReplyTimeout = setTimeout(
			() => this._onNegotiationNeededReplyTimeout(),
			signalingWaitReplyPeriod
		);

		const params = {
			userId: this.userId
		};
		if (restart)
		{
			params.restart = true;
		}

		this.getSignaling().sendNegotiationNeeded(params);
	};

	applyOfferAndSendAnswer(sdp)
	{
		const sessionDescription = new RTCSessionDescription({
			sdp,
			type: 'offer',
		});

		if (this.pendingRemoteSdpDelay)
		{
			this.pendingRemoteSdp = sdp;

			return;
		}

		this.log(`User: ${this.userId}; Applying remote offer`);
		this.log(JSON.stringify(sessionDescription));
		this.log(`User: ${this.userId}; Peer ice connection state ${this.peerConnection.iceConnectionState}`);

		const haveLocalOffer = this.peerConnection.signalingState === 'have-local-offer';

		if (this.isInitiator() && haveLocalOffer)
		{
			return;
		}

		const initDescription = haveLocalOffer
			? new Promise((resolve) => {
				clearTimeout(this.connectionOfferReplyTimeout);
				resolve(this.peerConnection.setLocalDescription());
			})
			: Promise.resolve();

		this.pendingRemoteSdpDelay = true;

		initDescription
			.then(() => {
				return this.peerConnection
					.setRemoteDescription(sessionDescription);
			})
			.then(() => {
				if (this.peerConnection.iceConnectionState === 'new')
				{
					this.sendMedia(true);
				}

				return this.peerConnection.createAnswer();
			})
			.then((answer) => {
				this.log('Created connection answer.');
				this.log('Applying local description.');

				return this.peerConnection.setLocalDescription(answer);
			})
			.then(() => {
				this.applyResolutionScale();
				this.applyPendingIceCandidates();
				this.getSignaling().sendConnectionAnswer({
					userId: this.userId,
					connectionId: this.peerConnectionId,
					sdp: this.peerConnection.localDescription.sdp,
					tracks: {
						audio: this.getSenderMid(this.audioSender),
						video: this.getSenderMid(this.videoSender),
						screen: this.getSenderMid(this.screenSender),
						sharingAudio: this.getSenderMid(this.screenAudioSender),
					},
					userAgent: navigator.userAgent,
				});
			})
			.catch((error) => {
				this.failureReason = error.toString();
				const logMessage = `Could not apply remote offer: ${this.failureReason}`;
				this.log(logMessage);
				Util.sendLog(`[call] ${logMessage}`);
				this.reconnect({
					reconnectionReason: 'PEER_OFFER_APPLY_FAILED',
					reconnectionReasonInfo: logMessage,
				});
			})
			.finally(() => {
				this.pendingRemoteSdpDelay = false;
				if (this.pendingRemoteSdp)
				{
					this.applyOfferAndSendAnswer(this.pendingRemoteSdp);
					this.pendingRemoteSdp = null;
				}

				const activeTransceivers = this.peerConnection?.getTransceivers()
					.reduce((sum, transceiver) => {
						return transceiver.mid === null ? sum : sum + 1;
					}, 0);

				let activeTracks = 0;
				Object.values(this.call.localStreams).forEach((stream) => {
					stream?.getTracks().forEach((track) => {
						if (track.readyState === 'live')
						{
							activeTracks++;
						}
					});
				});

				if (activeTransceivers < activeTracks)
				{
					Object.values(this.call.peers).forEach((peer) => {
						peer.sendMedia();
					});
				}
			});
	}

	setConnectionAnswer(connectionId, sdp, trackList)
	{
		if (!this.peerConnection || this.peerConnectionId != connectionId)
		{
			this.log("Could not apply answer, for unknown connection " + connectionId);
			return;
		}

		if (this.peerConnection.signalingState !== 'have-local-offer')
		{
			this.log("Could not apply answer, wrong peer connection signaling state " + this.peerConnection.signalingState);
			return;
		}

		if (trackList)
		{
			this.trackList = BX.util.array_flip(trackList);
		}

		const sessionDescription = new RTCSessionDescription({
			type: "answer",
			sdp: sdp
		});

		clearTimeout(this.connectionOfferReplyTimeout);

		this.log("User: " + this.userId + "; Applying remote answer");
		this.log(JSON.stringify(sessionDescription));
		this.peerConnection
			.setRemoteDescription(sessionDescription)
			.then(() =>
			{
				this.applyPendingIceCandidates();

				if (this.pendingLocalOfferConfig)
				{
					const config = this.pendingLocalOfferConfig;
					this.pendingLocalOfferConfig = null;
					this.createAndSendOffer(config);
				}
			})
			.catch((error) => {
				this.failureReason = error.toString();
				const logMessage = `Could not apply remote answer: ${this.failureReason}`;
				this.log(logMessage);
				Util.sendLog(`[call] ${logMessage}`);
				this.reconnect({
					reconnectionReason: 'PEER_ANSWER_APPLY_FAILED',
					reconnectionReasonInfo: logMessage,
				});
			})
			.finally(() =>
			{
				this.call.setPublishingState(MediaStreamsKinds.Camera, false);
			})
		;
	};

	addIceCandidate(connectionId, candidate)
	{
		if (!this.peerConnection)
		{
			return;
		}

		if (this.peerConnectionId != connectionId)
		{
			this.log("Error: Candidate for unknown connection " + connectionId);
			return;
		}

		if (this.peerConnection.remoteDescription && this.peerConnection.remoteDescription.type)
		{
			this.peerConnection
				.addIceCandidate(candidate)
				.then(() =>
				{
					this.log("User: " + this.userId + "; Added remote ICE candidate: " + (candidate ? candidate.candidate : candidate));
				})
				.catch((e) =>
				{
					this.log(e);
				})
			;
		}
		else
		{
			if (!this.pendingIceCandidates[connectionId])
			{
				this.pendingIceCandidates[connectionId] = [];
			}
			this.pendingIceCandidates[connectionId].push(candidate);
		}
	};

	applyPendingIceCandidates()
	{
		if (!this.peerConnection || !this.peerConnection.remoteDescription.type)
		{
			return;
		}

		if (Type.isArray(this.pendingIceCandidates[this.peerConnectionId]))
		{
			this.pendingIceCandidates[this.peerConnectionId].forEach((candidate) =>
			{
				this.peerConnection.addIceCandidate(candidate).then(() =>
				{
					this.log("User: " + this.userId + "; Added remote ICE candidate: " + (candidate ? candidate.candidate : candidate));
				});
			});

			this.pendingIceCandidates[this.peerConnectionId] = [];
		}
	};

	onNegotiationNeeded()
	{
		if (this.peerConnection)
		{
			if (this.peerConnection.signalingState == "have-local-offer")
			{
				this.sendOffer();
			}
			else
			{
				this.createAndSendOffer({iceRestart: true});
			}
		}
		else
		{
			this.sendMedia();
		}
	};

	reconnect(event): void
	{
		if (this.call.useMediaServer)
		{
			return;
		}
		clearTimeout(this.reconnectAfterDisconnectTimeout);

		this.isReconnecting = true;
		this.connectionAttempt++;
		const maxConnectionAttempt = 3;
		const connectionAttempt = this.connectionAttempt;
		this.pendingLocalOfferConfig = null;
		this.isCreatingOffer = false;

		if (connectionAttempt > maxConnectionAttempt)
		{
			this.log('Error: Too many reconnection attempts, giving up');
			this.failureReason = this.failureReason || 'Could not connect to user in time';
			this.updateCalculatedState();
			this.callbacks.onReconnectSeriesOutcome({
				userId: this.userId,
				outcome: this.hasEverConnected ? ReconnectOutcome.NotRecovered : ReconnectOutcome.NotConnected,
			});

			return;
		}

		this.callbacks.onReconnecting({
			...event,
			userId: this.userId,
			hasEverConnected: this.hasEverConnected,
		});

		this.log(`Trying to restore ICE connection. Attempt ${this.connectionAttempt}`);
		if (this.isInitiator())
		{
			this._destroyPeerConnection();
			this.sendMedia();
		}
		else
		{
			this.sendNegotiationNeeded(true);
		}
	}

	disconnect()
	{
		this._destroyPeerConnection();

		this.outgoingVideoTrack = null;
		this.outgoingScreenTrack = null;
		this.outgoingVideoHoldState = false;

		this.incomingAudioTrack = null;
		this.incomingScreenAudioTrack = null;
		this.incomingVideoTrack = null;
		this.incomingScreenTrack = null;
	};

	log()
	{
		this.call.log.apply(this.call, ['SPC: ', ...arguments]);
	};

	destroy()
	{
		this.disconnect();

		if (this.voiceDetection)
		{
			this.voiceDetection.destroy();
			this.voiceDetection = null;
		}

		for (let tag in this.localStreams)
		{
			this.localStreams[tag] = null;
		}

		clearTimeout(this.answerTimeout);
		this.answerTimeout = null;

		clearTimeout(this.connectionTimeout);
		this.connectionTimeout = null;

		clearTimeout(this.signalingConnectionTimeout);
		this.signalingConnectionTimeout = null;

		clearTimeout(this.disconnectedGraceTimeout);
		this.disconnectedGraceTimeout = null;

		this.callbacks.onStateChanged = BX.DoNothing;
		this.callbacks.onMediaReceived = BX.DoNothing;
		this.callbacks.onMediaStopped = BX.DoNothing;
	};
}

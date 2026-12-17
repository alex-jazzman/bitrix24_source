import { Type, Browser, Event } from 'main.core';

import {AbstractCall} from './abstract_call';
import { getPrimary } from './engine-registry';
import {
	EndpointDirection,
	UserState,
	Quality,
	UserMnemonic,
	CallEvent,
	CallState,
	CallType,
	Provider,
	DisconnectReason,
	createReactionEnvelope,
	parseReactionEnvelope,
} from './types';
import {
	Call,
	CALL_STATE,
	MediaStreamsKinds,
	RecorderStatus,
	CloudRecordStatus,
} from '../call_api.js';
import { CallLegacy } from '../call-api-legacy.js';
import { MediaRenderer } from '../view/media-renderer';
import {SimpleVAD} from './simple_vad'
import { CameraStateReason, Hardware } from '../call_hardware';
import Util from '../util'

import { UnsupportedBrowserFeatures } from './unsupported_features_in_browsers';
import { CallCommonRecordState, CallCommonRecordType, CallCloudRecord } from '../call_common_record';
import { CallStreamManager } from '../media-stream-manager';
import { SpeakerManager } from './speaker-manager';
import { ReconnectTarget } from 'call.lib.reconnect-history';
import { isQoSEnabled } from '../qos/qos-config';
import {
	MediaKind,
	MediaLog,
	MediaLogEvent,
	MediaLogLevel,
	MediaReason,
	MediaSource,
} from 'call.lib.media-log';

/**
 * Implements Call interface
 * Public methods:
 * - inviteUsers
 * - answer
 * - decline
 * - hangup
 *
 * Events:
 * - onCallStateChanged //not sure about this.
 * - onUserStateChanged
 * - onStreamReceived
 * - onStreamRemoved
 * - onDestroy
 */

const ajaxActions = {
	invite: 'call.Call.invite',
	decline: 'call.Call.decline',
	finish: 'call.CallManager.finish',
};

const clientEvents = {
	voiceStarted: 'Call::voiceStarted',
	voiceStopped: 'Call::voiceStopped',
	microphoneState: 'Call::microphoneState',
	cameraState: 'Call::cameraState',
	videoPaused: 'Call::videoPaused',
	screenState: 'Call::screenState',
	commonRecordState: 'Call::commonRecordState',
	emotion: 'Call::emotion',
	reaction: 'Call::reaction',
	customMessage: 'Call::customMessage',
	usersInvited: 'Call::usersInvited',
	userInviteTimeout: 'Call::userInviteTimeout',
	showUsers: 'Call::showUsers',
	showAll: 'Call::showAll',
	hideAll: 'Call::hideAll',
};

const scenarioEvents = {
	viewerJoined: 'Call::viewerJoined',
	viewerLeft: 'Call::viewerLeft',
};

const BitrixCallEvent = {
	onCallConference: 'BitrixCall::onCallConference'
};

const reinvitePeriod = 5500;

// ALG-01: the finite recovery series. Long enough for the previous capture to be released, short
// enough for the user not to decide the camera is broken.
const CAMERA_RECOVERY_MAX_ATTEMPTS = 3;
const CAMERA_RECOVERY_DELAYS = [2000, 5000, 10000];

// Capture errors that are an answer rather than an accident: a refused permission, and no camera at all -
// the fallback capture drops the device id, so a camera it cannot find does not exist. Another attempt
// gets the same answer; only the person can change it. The legacy names are what older Chromium throws.
const CAMERA_CAPTURE_REFUSALS = new Set([
	'NotAllowedError',
	'PermissionDeniedError',
	'SecurityError',
	'NotFoundError',
	'DevicesNotFoundError',
]);

/** What woke the recovery up. Both answers are the same; the name reaches the journal only. */
const CameraRecoverySource = Object.freeze({
	PublishFailed: 'PublishFailed',
	PublishEnded: 'PublishEnded',
});

// const MAX_USERS_WITHOUT_SIMULCAST = 6;

export class BitrixCall extends AbstractCall
{
	static Event = BitrixCallEvent
	peers: { [key: number]: Peer };
	localVAD: ?SimpleVAD;

	#isCloudRecordFeaturesEnabled: false;
	#cloudRecordState;

	#recorderState;
	#recorderStateHasChange;

	#isFirefox: Boolean;

	#pendingUserData = null;

	// The invited users that have neither reached the room nor refused the call, each mapped to
	// whether they are a guest of the chat. Kept apart from the peer registry on purpose: a peer
	// counts as participating from the state `calling` on, so a peer per invited user would make
	// isAnyoneParticipating() true for anyone invited and #onNoAnswer() would stop finishing calls
	// at all. The organizer of a chat call holds no peer for anyone the server invited, so this
	// ledger is the only thing that tells a dial still in progress from a call nobody is left in.
	#unresolvedInvitees: Map<number, boolean> = new Map();

	// The single rearm of the no-answer timer the wait of the lobby is worth. Never reset, so the
	// hard boundary of the dial is the invite period plus the lobby wait, no matter how many guests
	// the roster has and how many times the roster is invited again.
	#guestLobbyWaitRearmed: boolean = false;

	// ALG-01 state. It belongs to this connection and dies with it: the counter and the timer are
	// dropped in destroy(), and every connection point starts a new incident.
	#cameraRecoveryAttempt = 0;
	#cameraRecoveryNotified = false;
	#cameraRecoveryTimeout = null;
	// A recovery attempt reaches setVideoEnabled as a User change, exactly like the button does. This
	// marks the synchronous window of the attempt so its own event does not reset the series it belongs to.
	#cameraRecoveryInProgress = false;
	#screenSharedAt = null;
	// The name of the refusal the last camera capture ended with. The client API reports the error and
	// the failed publication as two separate events; this carries the first over to the second.
	#cameraCaptureRefusal: ?string = null;
	// Set while a published camera is captured again and its "off" has not been sent for that capture.
	#cameraOffHeldForRecapture = false;
	// Set while this engine keeps the camera button held for its own publishing. The block the hold asks
	// for is a plain flag in the view, shared with every other reason that blocks the same button - a
	// missing right to broadcast video, a legacy mobile peer, a camera the browser will not give. An
	// unconditional release would clear those blocks too, and the outcomes of one publication arrive
	// more than once: a first capture ends with GetUserMediaEnded and then with PublishSucceed.
	#cameraPublishingHold: boolean = false;
	// Number of camera captures started by setCameraId() that have not settled yet. A capture owns the
	// hold for as long as it runs: the client reports the outcomes of the switch itself - a
	// GetUserMediaEnded, then a PublishSucceed - and one of them arriving mid-switch would unblock the
	// button while the capture behind it is still going. A second setCameraId() during a running switch
	// does not start a second capture: the client puts the device aside and hands back the very promise
	// of the switch in flight, so both callers wake on one settlement, and the count is what makes the
	// last of them the only one allowed to let the hold go.
	#cameraCaptureCount: number = 0;

	constructor(config)
	{
		super(config);

		this.invitePeriod = config.invitePeriod > 0 ? config.invitePeriod : Util.getCallInvitePeriod();

		this.videoQuality = Quality.VeryHigh; // initial video quality. will drop on new peers connecting

		this.CallApi = null;

		this.signaling = new Signaling({
			call: this
		});

		this.peers = {};
		this.peersWithBadConnection = new Set();
		this.joinedAsViewer = false;
		this.localVideoShown = false;
		this._localUserState = UserState.Idle;
		this.clientEventsBound = false;
		this._screenShared = false;
		this.waitingLocalScreenShare = false;
		this.videoAllowedFrom = UserMnemonic.all;
		this.direction = EndpointDirection.SendRecv;
		this.floorRequestActive = false;

		this.vads = {};
		this.getUserMediaFulfilled = {
			video: true,
			audio: true,
		};

		this.microphoneLevelInterval = null;

		this.initPeers();

		this.reinviteTimeout = null;

		this._reconnectionEventCount = 0;
		this.waitForAnswerTimeout = null;

		this.pullEventHandlers = {
			'Call::answer': this.#onPullEventAnswer,
			'Call::hangup': this.#onPullEventHangup,
			'Call::usersAnswered': this.#onPullEventUsersAnswered,
			'Call::usersHangup': this.#onPullEventUsersHangup,
			'Call::usersInvited': this.#onPullEventUsersInvited,
			'Call::finish': this.#onPullEventFinish,
			'Call::switchTrackRecordStatus': this.#onPullEventSwitchTrackRecordStatus,
		};

		this.#isCloudRecordFeaturesEnabled = true;

		this.#recorderState = RecorderStatus.UNAVAILABLE;
		this.#recorderStateHasChange = false;
		this._isCopilotFeaturesEnabled = true;
		this._isBoostExpired = false;

		this.#isFirefox = BX.browser.IsFirefox();

		this.#cloudRecordState = CloudRecordStatus.NONE;

		this.speakerManager = new SpeakerManager({
			onSpeakerConfirmed: (deviceId) => {
				this.runCallback(CallEvent.onSpeakerConfirmed, { deviceId });
			},
			onSpeakerFallback: (deviceId) => {
				this.runCallback(CallEvent.onSpeakerFallback, { deviceId });
			},
		});
	}

	get provider()
	{
		return Provider.Bitrix;
	}

	get screenShared()
	{
		return this._screenShared;
	}

	get isCopilotInitialized()
	{
		return this.#recorderState !== RecorderStatus.UNAVAILABLE || this.#recorderStateHasChange;
	}

	get isCopilotActive()
	{
		return this.#recorderState === RecorderStatus.ENABLED;
	}

	get isCopilotDisabled()
	{
		return this.#recorderState === RecorderStatus.DESTROYED;
	}

	get isBoostExpired()
	{
		return this._isBoostExpired;
	}

	set isBoostExpired(isBoostExpired)
	{
		if (isBoostExpired !== this._isBoostExpired)
		{
			this._isBoostExpired = isBoostExpired;
		}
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

	set screenShared(screenShared)
	{
		if (screenShared !== this._screenShared)
		{
			this._screenShared = screenShared;
			this.signaling.sendScreenState(this._screenShared);
		}
	}

	get localUserState()
	{
		return this._localUserState
	}

	set localUserState(state)
	{
		if (state === this._localUserState)
		{
			return;
		}
		this.runCallback(CallEvent.onUserStateChanged, {
			userId: this.userId,
			state: state,
			previousState: this._localUserState,
			direction: this.direction,
		});
		this._localUserState = state;
	}

	get reconnectionEventCount()
	{
		return this._reconnectionEventCount;
	}

	set reconnectionEventCount(newValue)
	{
		if (newValue === 0 && this._reconnectionEventCount > 0)
		{
			this.runCallback(CallEvent.onReconnected);
		}
		this._reconnectionEventCount = newValue;
	}

	get hasConnectionData()
	{
		return Boolean(this.connectionData.mediaServerUrl && this.connectionData.roomData);
	}

	initPeers()
	{
		this.users.forEach((userId) =>
		{
			userId = Number(userId);
			this.peers[userId] = this.createPeer(userId);
		});
	};

	reinitPeers()
	{
		for (let userId in this.peers)
		{
			if (this.peers.hasOwnProperty(userId) && this.peers[userId])
			{
				this.peers[userId].destroy();
				this.peers[userId] = null;
			}
		}

		this.initPeers();
	};

	createPeer(userId)
	{
		let incomingVideoAllowed;
		if (this.videoAllowedFrom === UserMnemonic.all)
		{
			incomingVideoAllowed = true;
		}
		else if (this.videoAllowedFrom === UserMnemonic.none)
		{
			incomingVideoAllowed = false;
		}
		else if (Type.isArray(this.videoAllowedFrom))
		{
			incomingVideoAllowed = this.videoAllowedFrom.some(allowedUserId => allowedUserId == userId);
		}
		else
		{
			incomingVideoAllowed = true;
		}

		return new Peer({
			call: this,
			userId: userId,
			ready: userId == this.initiatorId,
			isIncomingVideoAllowed: incomingVideoAllowed,

			onMediaReceived: (e) =>
			{
				this.runCallback(CallEvent.onRemoteMediaReceived, e);
				if (e.kind === 'video')
				{
					this.runCallback(CallEvent.onUserVideoPaused, {
						userId: userId,
						videoPaused: false
					});
				}
			},
			onMediaRemoved: (e) =>
			{
				this.runCallback(CallEvent.onRemoteMediaStopped, e);
			},
			onStateChanged: this.#onPeerStateChanged,
			onInviteTimeout: this.#onPeerInviteTimeout,

		})
	};

	getUsers()
	{
		let result = {};
		for (let userId in this.peers)
		{
			result[userId] = this.peers[userId].calculatedState;
		}

		return result;
	};

	getUserCount()
	{
		return Object.keys(this.peers).length;
	};

	canChangeMediaDevices()
	{
		return !this.CallApi?.isMediaMutedBySystem;
	};

	applyMicrophoneMutedBySystem(muted: boolean): void
	{
		// The media server pause is what the others see; the microphoneState signal is ignored by them.
		// Call from call_api.js (large rooms) is frozen and has no such method.
		this.CallApi?.setMicrophoneMutedBySystem?.(muted);
	}

	// A new CallApi, or one that lost its session, knows nothing of the system mute: sync the current
	// state both ways, so neither a missed mute nor a stale pause survives.
	#syncMicrophoneMutedBySystem(): void
	{
		this.CallApi?.setMicrophoneMutedBySystem?.(this.microphoneMutedBySystem);
	}

	setMuted = (event) =>
	{
		if (this.muted === event.data.isMicrophoneMuted)
		{
			return;
		}

		this.muted = event.data.isMicrophoneMuted;

		if (this.CallApi)
		{
			// Safari: skip audio operations when call is inactive
			// This prevents permission re-prompt after hangup
			if (Browser.isSafari() && !this.ready)
			{
				this.#logMicrophoneStateChanged(event.data, MediaReason.SafariNotReady);

				return;
			}

			this.#logMicrophoneStateChanged(event.data);

			if (!event.data.calledProgrammatically && this.muted)
			{
				this.signaling.sendMicrophoneState(!this.muted);
			}

			if (this.muted)
			{
				this.CallApi.disableAudio({ calledFrom: 'setMuted' });
			}
			else
			{
				if (!this.CallApi.isAudioPublished())
				{
					this.#setPublishingState(MediaStreamsKinds.Microphone, true);
				}
				this.CallApi.enableAudio({ calledFrom: 'setMuted' });
			}
		}
	};

	setVideoEnabled = (event) =>
	{
		if (this.videoEnabled === event.data.isCameraOn)
		{
			return;
		}

		this.videoEnabled = event.data.isCameraOn;
		this.logCameraState('setVideoEnabled', event.data.reason);

		// A decision closes the incident: the button - the notification action included - and a room
		// policy both make whatever the series was chasing irrelevant. A failure must not, it is the
		// very thing the series exists for.
		if (event.data.reason !== CameraStateReason.Failure && !this.#cameraRecoveryInProgress)
		{
			this.#resetRecovery();
		}

		if (this.CallApi)
		{
			// Safari: skip audio operations when call is inactive
			// This prevents permission re-prompt after hangup
			if (Browser.isSafari() && !this.ready)
			{
				this.#logCameraStateChanged(event.data, MediaReason.SafariNotReady);

				return;
			}

			this.#logCameraStateChanged(
				event.data,
				!this.videoEnabled && !this.localVideoShown ? MediaReason.LocalVideoNotShown : null,
			);

			if (!event.data.calledProgrammatically)
			{
				this.signaling.sendCameraState(this.videoEnabled);
				if (!this.videoEnabled)
				{
					this.#cameraOffHeldForRecapture = false;
				}
			}

			if (this.videoEnabled)
			{
				if (!this.CallApi.isVideoPublished())
				{
					this.#setPublishingState(MediaStreamsKinds.Camera, true);
				}
				this.localVideoShown = true;
				this.CallApi.enableVideo({calledFrom: 'setVideoEnabled'});
			}
			else
			{
				if (this.localVideoShown)
				{
					this.localVideoShown = false;
					this.CallApi.disableVideo({calledFrom: 'setVideoEnabled'});
				}
			}
		}
	};

	/**
	 * The journal of the call object is the only client journal that reaches the log dump, and the camera
	 * state was not written to any of them. One flat greppable line per transition, no state dumps.
	 */
	logCameraState(source: string, reason: ?string)
	{
		const fact = Hardware.isCameraOn ? 'on' : 'off';
		const intent = Hardware.cameraIntent ? 'on' : 'off';

		this.log(`[camera] engine=jwt, source=${source}, reason=${reason ?? 'unknown'}, fact=${fact}, intent=${intent}, api=${this.getCallApiName()}`);
	}

	#logMicrophoneStateChanged(data, skipReason: ?string = null): void
	{
		this.#logMediaStateChanged(data, {
			event: MediaLogEvent.MicStateChanged,
			kind: MediaKind.Microphone,
			requested: !data.isMicrophoneMuted,
		}, skipReason);
	}

	#logCameraStateChanged(data, skipReason: ?string = null): void
	{
		this.#logMediaStateChanged(data, {
			event: MediaLogEvent.CameraStateChanged,
			kind: MediaKind.Camera,
			requested: data.isCameraOn,
			cameraReason: data.reason,
		}, skipReason);
	}

	#logMediaStateChanged(data, record, skipReason: ?string): void
	{
		if (this.#isChangeRecordedByInitiator(data.trace))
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

	/**
	 * Forced changes whose initiator has already written the decision with its details: the state change
	 * they cause is the same event, and a second record would describe it twice.
	 */
	#isChangeRecordedByInitiator(trace): boolean
	{
		const recordedByInitiator = [
			{ source: MediaSource.Background, reason: MediaReason.BackgroundRepublishFailed },
			{ source: MediaSource.Join, reason: MediaReason.MaxVideoUsers },
			{ source: MediaSource.Join, reason: MediaReason.UserChoice },
			{ source: MediaSource.Join, reason: MediaReason.AutoMuteManyParticipants },
			{ source: MediaSource.System, reason: MediaReason.ResetMediaState },
			{ source: MediaSource.Join, reason: MediaReason.NoPermission },
		];

		return recordedByInitiator.some(({ source, reason }) => source === trace?.source && reason === trace?.reason);
	}

	getCallApiName(): string
	{
		if (!this.CallApi)
		{
			return 'none';
		}

		return this.CallApi instanceof CallLegacy ? 'legacy' : 'new';
	}

	/**
	 * Brings the actual camera state back to what the user asked for at a connection point: a technical
	 * failure clears the fact and keeps the intent, so the camera has to come back together with the sound.
	 * Publication is left to the regular path - the hardware event this raises reaches setVideoEnabled - so
	 * the caller must not enable video again after a true answer, or the camera is published twice.
	 */
	recoverCameraByIntent(source: string): boolean
	{
		if (!Hardware.cameraIntent || Hardware.isCameraOn)
		{
			return false;
		}

		// The room can forbid video in the middle of the call, and the intent outlives that ban: bringing
		// the camera back would light the button over a camera publishing nothing. The ban is a decision,
		// so it takes the intent down here the same way the connection points do.
		if (!Util.havePermissionToBroadcast('cam'))
		{
			this.logCameraState(`${source}.recoveryForbidden`, CameraStateReason.Policy);
			Hardware.setIsCameraOn({ isCameraOn: false, reason: CameraStateReason.Policy });

			return false;
		}

		this.logCameraState(`${source}.recovery`, CameraStateReason.User);
		Hardware.setIsCameraOn({ isCameraOn: true, reason: CameraStateReason.User });

		return Hardware.isCameraOn;
	}

	/**
	 * ALG-01 `resetRecovery()`: a successful publication, a decision of the user or of the room, and a
	 * new connection all close the incident - the counter, the notification and any pending attempt.
	 */
	#resetRecovery()
	{
		if (this.#cameraRecoveryTimeout)
		{
			clearTimeout(this.#cameraRecoveryTimeout);
			this.#cameraRecoveryTimeout = null;
		}

		this.#cameraRecoveryAttempt = 0;
		this.#cameraRecoveryNotified = false;
	}

	/**
	 * ALG-01 `onTrigger(source)`: resolves the discrepancy "the user wants video, nothing is published"
	 * with a finite series of attempts. An attempt is nothing but the intent applied to the actual state
	 * again - `recoverCameraByIntent` - so publication stays in the one queue the regular path uses and
	 * no operation of this method ever touches a track or the client API.
	 *
	 * `isVideoPublished()` is the only gate here on purpose: the series keeps no state of its own, and a
	 * camera published by anyone closes it. A republication in flight is not such a camera - its window
	 * reads as an unpublished one and an attempt is spent on it - but a second publication cannot come
	 * out of that attempt either: an attempt is nothing but `recoverCameraByIntent`, which returns at
	 * once while the intent is already applied, and `enableVideo` is suppressed for the whole window.
	 */
	#onCameraRecoveryTrigger(source: string)
	{
		if (!Hardware.cameraIntent)
		{
			return;
		}

		if (this.CallApi?.isVideoPublished())
		{
			return;
		}

		if (this.#cameraRecoveryAttempt >= CAMERA_RECOVERY_MAX_ATTEMPTS)
		{
			if (!this.#cameraRecoveryNotified)
			{
				this.#cameraRecoveryNotified = true;
				this.logCameraState('cameraRecovery.exhausted', CameraStateReason.Failure);
				this.runCallback(CallEvent.onCameraRecoveryFailed, { attempts: this.#cameraRecoveryAttempt });
			}

			return;
		}

		// One attempt in flight at a time: several triggers describing the same discrepancy - a failure
		// arriving right after a connection point - would otherwise spend the whole series at once.
		if (this.#cameraRecoveryTimeout)
		{
			return;
		}

		this.#cameraRecoveryAttempt += 1;
		this.log(`[camera] engine=jwt, source=${source}, recoveryAttempt=${this.#cameraRecoveryAttempt}`);

		this.#cameraRecoveryTimeout = setTimeout(() => {
			this.#cameraRecoveryTimeout = null;

			if (!Hardware.cameraIntent || this.CallApi?.isVideoPublished())
			{
				return;
			}

			this.#cameraRecoveryInProgress = true;
			try
			{
				this.recoverCameraByIntent(`cameraRecovery.attempt${this.#cameraRecoveryAttempt}`);
			}
			finally
			{
				this.#cameraRecoveryInProgress = false;
			}
		}, CAMERA_RECOVERY_DELAYS[this.#cameraRecoveryAttempt - 1]);
	}

	setCameraId(cameraId)
	{
		if (this.cameraId === cameraId)
		{
			return;
		}

		const canSwitchDevice = Boolean(this.cameraId);
		this.cameraId = cameraId;

		if (this.CallApi)
		{
			if (!cameraId)
			{
				this.#onBeforeLocalMediaRendererRemoved(MediaStreamsKinds.Camera);

				return;
			}

			if (!canSwitchDevice)
			{
				return;
			}

			if (this.CallApi.isVideoPublished())
			{
				this.#setPublishingState(MediaStreamsKinds.Camera, true);
			}

			this.#cameraCaptureCount++;

			this.CallApi.switchActiveVideoDevice(this.cameraId)
				.then(() => {
					// The capture is over before anything below it runs: the branches that follow are the
					// ones that give the hold up, and a count still standing would make them no-op.
					this.#endCameraCapture();

					try
					{
						if (Hardware.isCameraOn)
						{
							this.runCallback('onUpdateLastUsedCameraId');

							if (this.CallApi.isVideoPublished() && this.canChangeMediaDevices())
							{
								const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);
								const kind = Util.MediaKind[MediaStreamsKinds.Camera];
								const mediaRenderer = new MediaRenderer({ kind, track });

								this.runCallback(CallEvent.onLocalMediaReceived, {
									mediaRenderer,
									tag: 'main',
									stream: mediaRenderer.stream,
								});

								if (this.CallApi.isVideoPublished())
								{
									this.#releaseCameraPublishingHold();
								}
							}
							else if (!this.canChangeMediaDevices())
							{
								this.runCallback(CallEvent.onNeedResetMediaDevicesState);
							}
							else
							{
								this.#setPublishingState(MediaStreamsKinds.Camera, true);
								this.localVideoShown = true;
								this.CallApi.enableVideo({calledFrom: 'switchActiveVideoDevice', skipUnpause: true});
							}
						}
						else
						{
							this.#releaseCameraPublishingHold();
						}
					}
					catch (error)
					{
						this.#onCameraSwitchFailed(error);
					}
				}, (error) => {
					this.#endCameraCapture();
					this.#onCameraSwitchFailed(error);
				});
		}
	};

	setMicrophoneId(microphoneId)
	{
		if (this.microphoneId === microphoneId)
		{
			return;
		}

		const hadMicrophoneId = Boolean(this.microphoneId);
		this.microphoneId = microphoneId;

		if (this.CallApi)
		{
			if (!microphoneId)
			{
				this.#onBeforeLocalMediaRendererRemoved(MediaStreamsKinds.Microphone);

				return;
			}

			// Until the call is connected the initial capture is done by CallApi.connect({ audioDeviceId }),
			// so switching here would grab the microphone too early. Once the call is connected that capture
			// has already happened, and every pick - including the very first one, when the call started
			// without a microphone id - has to be applied to the live audio track.
			if (!hadMicrophoneId && this.localUserState !== UserState.Connected)
			{
				return;
			}

			this.#setPublishingState(MediaStreamsKinds.Microphone, true);
			this.#onEndpointVoiceEnd({ userId: this.userId });

			this.CallApi.switchActiveAudioDevice(this.microphoneId)
				.then(() => {
					const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Microphone);
					if (!track)
					{
						// The switch only recorded the device and captured nothing (nothing is published yet),
						// so there is no track to listen to. The microphone stays exactly as it was, and the
						// first publication applies the device and reports its own track through
						// onLocalMediaRendererAdded. Building a MediaStream out of null here would throw and
						// the catch below would show the microphone as turned off.
						this.log('setMicrophoneId: no local audio track, the device applies on the first publication');

						return;
					}

					this.#onMicAccessResult({
						result: true,
						stream: new MediaStream([track]),
					});
				})
				.catch((error) => {
					this.log(error);
					MediaLog.write({
						event: MediaLogEvent.MicDeviceSwitchResult,
						level: MediaLogLevel.Error,
						kind: MediaKind.Microphone,
						result: 'failed',
						to: MediaLog.describeDevice({ deviceId: this.microphoneId }),
						shownAsMuted: true,
						error: MediaLog.describeError(error),
					});
					this.runCallback(CallEvent.onUserMicrophoneState, {
						userId: this.userId,
						microphoneState: false,
					});
				})
				.finally(() => {
					this.#setPublishingState(MediaStreamsKinds.Microphone, false);

					if (Hardware.isMicrophoneMuted && !this.canChangeMediaDevices())
					{
						this.CallApi.disableAudio({ calledFrom: 'setMicrophoneId' });
					}
				});
		}
	};

	setRecorderState(state)
	{
		if (!this.CallApi || this.#recorderState === state)
		{
			return;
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

		this.CallApi.setCloudRecordState(state, kind);
	}

	#setPublishingState(deviceType, publishing)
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

	/**
	 * One capture less, and never fewer than none. The guard of the hold asks for a count back at zero,
	 * so a decrement past it would keep the button blocked for the rest of the call. The count is
	 * raised once per capture, but the continuations that lower it run on wake-up, where a throw of
	 * their own can meet the one the client reports - a floor keeps the guard reachable from both.
	 */
	#endCameraCapture(): void
	{
		this.#cameraCaptureCount = Math.max(0, this.#cameraCaptureCount - 1);
	}

	/**
	 * The one way a camera switch ends badly, wherever the throw comes from: the client refusing the
	 * switch, or a branch of the continuation reaching for a call that is already gone. Both owe the
	 * log the error and the view a teardown, and the teardown is what gives the hold up.
	 */
	#onCameraSwitchFailed(error): void
	{
		this.log(error);
		this.#onBeforeLocalMediaRendererRemoved(MediaStreamsKinds.Camera);
	}

	/**
	 * Drops what the previous connection left behind, as the next CallApi is built. Both fields belong
	 * to the client that is gone: a hold kept here would be given up by the first outcome of the new
	 * connection, which never took it, and a count kept here would answer the guard forever. No
	 * continuation of the old client wakes up to lower the count itself: the promise of a client
	 * that is gone settles for nobody, which is why the count is stuck in the first place. Should one
	 * ever wake, it would run its whole body against the new client, and the floor in
	 * #endCameraCapture() is what keeps the count of that from going below zero.
	 */
	#resetCameraPublishingState(): void
	{
		this.#cameraPublishingHold = false;
		this.#cameraCaptureCount = 0;
	}

	/**
	 * Ends the camera publishing hold, once. Every outcome of a publication releases it, and a single
	 * publication brings more than one: the capture of a camera that is not live yet ends with
	 * GetUserMediaEnded, the publication that follows it with PublishSucceed, and a teardown can arrive
	 * on top of both. The hold answers which of them is the one that releases - the first, whichever it
	 * turns out to be - so the button is unblocked once and the outcomes after it cost nothing.
	 *
	 * It also keeps the release addressed: the view keeps one blocked flag per button, so a release with
	 * no hold of this engine behind it would lift a block another reason still holds.
	 *
	 * A capture still running holds on to it whatever the outcome says: the events of a device switch
	 * arrive while the switch is in the middle of it, and the switch gives the hold up itself once it
	 * is over.
	 */
	#releaseCameraPublishingHold(): void
	{
		if (this.#cameraPublishingHold && this.#cameraCaptureCount === 0)
		{
			this.#setPublishingState(MediaStreamsKinds.Camera, false);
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

	setVideoQualityForStreams(params)
	{
		if (!this.CallApi)
		{
			return;
		}

		this.CallApi.setVideoQualityForStreams(params);
	}

	requestFloor(requestActive)
	{
		if (this.floorRequestActive === requestActive)
		{
			return;
		}
		this.floorRequestActive = requestActive;
		this.CallApi.raiseHand(requestActive);
	};

	updateUserData(userData: Object): void
	{
		if (!this.#canSendToRoom())
		{
			// Not attached to the room yet, or reconnecting: keep the data and send it
			// once the room is reachable again.
			this.#pendingUserData = { ...this.#pendingUserData, ...userData };

			return;
		}

		this.CallApi.updateUserData(userData);
	}

	// Data reaches the room only through an open socket: #sendSignal silently returns false
	// while readyState !== 1, and the CallApi object outlives a closed socket on reconnect.
	#canSendToRoom(): boolean
	{
		return Boolean(this.CallApi && this.CallApi.getState() === CALL_STATE.CONNECTED);
	}

	// Declared without a hash on purpose: this is the only seam a unit test can reach,
	// the callers are #onCallConnected and #onCallReconnected only.
	publishUserData(): void
	{
		const ownUserName = getPrimary()?.getOwnUserName?.();
		const userData = {
			...(ownUserName ? { name: ownUserName } : {}),
			...this.#pendingUserData,
		};

		if (Object.keys(userData).length === 0)
		{
			return;
		}

		this.CallApi.updateUserData(userData);
		this.#pendingUserData = null;
	}

	turnOffAllParticipansStream(options)
	{
		this.CallApi.turnOffAllParticipansStream(options);
	};

	turnOffParticipantStream(options)
	{
		this.CallApi.turnOffParticipantStream(options);
	};

	allowSpeakPermission(options)
	{
		this.CallApi.allowSpeakPermission(options);
	};

	changeSettings(options)
	{
		this.CallApi.changeSettings(options);
	};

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

	sendCustomMessage(message, repeatOnConnect)
	{
		this.signaling.sendCustomMessage(message, repeatOnConnect);
	};

	sendReaction(reactionId)
	{
		const author = Util.getUserCached(this.userId) ?? {};

		this.signaling.sendReaction(createReactionEnvelope(reactionId, {
			userId: this.userId,
			firstName: author.first_name,
			lastName: author.last_name,
		}));
	};

	/**
	 * Updates list of users,
	 */
	allowVideoFrom(userList: $Keys<typeof UserMnemonic> | number[])
	{
		if (this.videoAllowedFrom == userList)
		{
			return;
		}
		this.videoAllowedFrom = userList;

		if (userList === UserMnemonic.all)
		{
			this.signaling.sendShowAll();
			userList = Object.keys(this.peers);
		}
		else if (userList === UserMnemonic.none)
		{
			this.signaling.sendHideAll();
			userList = [];
		}
		else if (Type.isArray(userList))
		{
			this.signaling.sendShowUsers(userList)
		}
		else
		{
			throw new Error("userList is in wrong format");
		}

		let users = {};
		userList.forEach(userId => users[userId] = true);

		for (let userId in this.peers)
		{
			if (!this.peers.hasOwnProperty(userId))
			{
				continue;
			}
			if (users[userId])
			{
				this.peers[userId].allowIncomingVideo(true);
			}
			else
			{
				this.peers[userId].allowIncomingVideo(false);
			}
		}
	};

	startScreenSharing()
	{
		this.#applyScreenSharing();
	}

	startScreenSharingWithStream(stream: MediaStream)
	{
		stream.getVideoTracks().forEach((track) => {
			Event.bind(track, 'ended', () => {
				this.stopScreenSharing({ reason: MediaReason.TrackEnded });
			}, { once: true });
		});
		this.#applyScreenSharing(stream);
	}

	#applyScreenSharing(stream = null)
	{
		if (!this.CallApi)
		{
			return;
		}

		this.waitingLocalScreenShare = true;
		this.runCallback(CallEvent.onUserScreenState, {
			userId: this.userId,
			screenState: true,
		});

		if (stream)
		{
			this.CallApi.startScreenShareWithStream(stream);
		}
		else
		{
			this.CallApi.startScreenShare();
		}
	}

	stopScreenSharing({ reason } = {})
	{
		this.#onBeforeLocalMediaRendererRemoved(MediaStreamsKinds.Screen, reason ?? MediaReason.Unspecified);
	};

	isScreenSharingStarted()
	{
		return this.screenShared || this.waitingLocalScreenShare;
	};

	isGetUserMediaFulfilled(kind: string): Boolean
	{
		return Boolean(this.getUserMediaFulfilled[kind]);
	}

	/**
	 * Invites users to participate in the call.
	 */
	inviteUsers(config: { users?: number[], userData?: Object, show?: boolean, manualInvite?: boolean } = {}): Promise
	{
		this.beginParticipation();
		const usersToInvite = Type.isArray(config.users) ? config.users : this.users;
		this.videoEnabled = Hardware.isCameraOn;
		this.muted = Hardware.isMicrophoneMuted;

		return this.attachToConference()
			.then(() => {
				if (this.type === CallType.Instant)
				{
					clearTimeout(this.waitForAnswerTimeout);
					this.waitForAnswerTimeout = setTimeout(() => {
						this.#onNoAnswer();
					}, this.invitePeriod);
				}

				this.state = CallState.Connected;
				this.runCallback(CallEvent.onJoin, {
					local: true,
				});

				usersToInvite.forEach((user) => {
					const userId = parseInt(user, 10);
					if (!this.users.includes(userId))
					{
						this.users.push(userId);
					}

					if (!this.peers[userId])
					{
						this.peers[userId] = this.createPeer(userId);
					}

					this.peers[userId].onInvited();
				});

				if (this.pendingHangups?.length > 0)
				{
					// A pending hangup is superseded if the user is being re-invited
					const usersToInviteSet = new Set(
						usersToInvite.map((user) => parseInt(user, 10)),
					);
					const pendingHangups = this.pendingHangups;
					this.pendingHangups = [];
					pendingHangups.forEach((hangupParams) => {
						if (usersToInviteSet.has(parseInt(hangupParams.senderId, 10)))
						{
							return;
						}
						this.#onPullEventHangup(hangupParams);
					});
				}

				return config.show && this.type === CallType.Instant && usersToInvite.length > 0;
			})
			// Covers the preparation only: a refused invite request is not a failure of the call,
			// and the handler below keeps it out of the fatal path.
			.catch((e) => {
				this.#onFatalError(e);

				return false;
			})
			.then((shouldSendInvite) => {
				if (!shouldSendInvite)
				{
					return undefined;
				}

				const inviteParams = {
					users: usersToInvite,
					video: Hardware.isCameraOn ? 'Y' : 'N',
					manualInvite: config.manualInvite === true ? 'Y' : 'N',
					inviteGenerationId: this.startInviteGeneration(),
				};

				return this.signaling.inviteUsers(inviteParams)
					.then(() => this.scheduleRepeatInvite())
					.catch((error) => this.#onInviteRejected(usersToInvite, error))
				;
			})
		;
	}

	/**
	 * The server refused the request, so nobody was called: the peers created for it go back to
	 * Idle and no repeat is planned. The refusal is passed on - the caller decides what to show.
	 */
	#onInviteRejected(userIds, error)
	{
		this.log('Invite request refused', error);

		userIds.forEach((user) => {
			this.peers[parseInt(user, 10)]?.onInviteRejected();
		});

		throw error;
	}

	/**
	 * A repeat only keeps an invite that already went through alive, so its refusal says nothing
	 * about the peers: they are still being called and stay in Calling until they answer or time
	 * out. Taking them back to Idle here would leave the call without a single participating peer
	 * and `#onNoAnswer()` would then destroy it under the user.
	 */
	#onRepeatInviteRejected(error)
	{
		this.log('Repeated invite request refused', error);

		throw error;
	}

	scheduleRepeatInvite()
	{
		clearTimeout(this.reinviteTimeout);
		// Nothing awaits the repeat, and its refusal is already reported by the handler.
		this.reinviteTimeout = setTimeout(() => this.repeatInviteUsers().catch(() => {}), reinvitePeriod)
	};

	repeatInviteUsers(): Promise
	{
		clearTimeout(this.reinviteTimeout);
		if (!this.ready)
		{
			return Promise.resolve();
		}
		let usersToRepeatInvite = [];
		for (let userId in this.peers)
		{
			if (this.peers.hasOwnProperty(userId) && this.peers[userId].calculatedState === UserState.Calling)
			{
				usersToRepeatInvite.push(userId);
			}
		}

		if (usersToRepeatInvite.length === 0)
		{
			return Promise.resolve();
		}
		const inviteParams = {
			users: usersToRepeatInvite,
			video: Hardware.isCameraOn ? 'Y' : 'N',
			repeated: 'Y',
			inviteGenerationId: this.getInviteGenerationId(),
		}

		return this.signaling.inviteUsers(inviteParams)
			.then(() => this.scheduleRepeatInvite())
			.catch((error) => this.#onRepeatInviteRejected(error))
		;
	};

	/**
	 * @param {Object} config
	 * @param {bool?} [config.useVideo]
	 * @param {bool?} [config.joinAsViewer]
	 */
	answer(config = {})
	{
		this.beginParticipation();
		const joinAsViewer = config.joinAsViewer === true;
		this.videoEnabled = Hardware.isCameraOn;
		this.muted = Hardware.isMicrophoneMuted;

		this.attachToConference({joinAsViewer: joinAsViewer})
			.then(() =>
			{
				this.log("Attached to conference");
				this.state = CallState.Connected;
				this.runCallback(CallEvent.onJoin, {
					local: true
				});
			})
			.catch((err) =>
			{
				this.#onFatalError(err);
			})
		;
	};

	endParticipation()
	{
		super.endParticipation();

		for (let userId in this.vads)
		{
			if (this.vads[userId])
			{
				this.vads[userId].destroy();
				delete this.vads[userId];
			}
		}

		if (this.localVAD)
		{
			this.localVAD.destroy();
			this.localVAD = null;
		}

		clearInterval(this.microphoneLevelInterval);
		this.microphoneLevelInterval = null;

		this.#releaseScreenShare();
	}

	/**
	 * Bypasses the setter, which would signal the share state to the other participants.
	 * The event closes the "you are sharing your screen" popup.
	 */
	#releaseScreenShare()
	{
		if (!this._screenShared && !this.waitingLocalScreenShare)
		{
			return;
		}

		this._screenShared = false;
		this.waitingLocalScreenShare = false;
		this.runCallback(CallEvent.onUserScreenState, {
			userId: this.userId,
			screenState: false,
		});
	}

	decline(code)
	{
		this.endParticipation();
		const data = {
			callUuid: this.uuid,
			callInstanceId: this.instanceId,
		};

		if (code)
		{
			data.code = code;
		}

		BX.ajax.runAction(ajaxActions.decline, { data });
	}

	hangup(code, reason, finishCall = false)
	{
		if (!this.ready)
		{
			const error = new Error("Hangup in wrong state");
			this.log(error);
			return;
		}

		const tempError = new Error();
		tempError.name = "Call stack:";
		this.log("Hangup received \n" + tempError.stack);

		let data = {};
		this.endParticipation();
		if (typeof (code) != 'undefined')
		{
			data.code = code;
		}
		if (typeof (reason) != 'undefined')
		{
			data.reason = reason;
		}
		this.state = CallState.Proceeding;

		//clone users and append current user id to send event to all participants of the call
		data.userId = this.users.slice(0).concat(this.userId);

		if (reason !== 'SIGNALING_DUPLICATE_PARTICIPANT') {
			// for future reconnections
			this.reinitPeers();
		}

		this.#logScreenShareStopped(MediaReason.Hangup);
		if (this.CallApi)
		{
			this.CallApi._replaceVideoSharing = false;
			this.CallApi.hangup(!!finishCall);
			this.#releaseMediaLogSink();
			MediaLog.releaseContext(this.uuid);
			this.CallApi = null;
		}
		else
		{
			this.log("Tried to hangup, but this.CallApi points nowhere");
			console.error("Tried to hangup, but this.CallApi points nowhere");
		}

		// Explicitly finish the call on the backend only when "finish for all"
		// was requested. A plain "leave" must not end the call for the other
		// participants. 1-on-1 cancel is handled in server_plain_call.js,
		// where any hangup unambiguously means finishing the whole call.
		if (this.uuid && finishCall)
		{
			BX.ajax.runAction(ajaxActions.finish, {
				data: {
					callUuid: this.uuid,
				},
			});
		}

		this.connectionData = {};

		this.localVideoShown = false;
		this.floorRequestActive = false;
	};

	attachToConference(options: { joinAsViewer: ?boolean } = {})
	{
		const joinAsViewer = options.joinAsViewer === true;
		if (this.CallApi && this.CallApi.getState() === CALL_STATE.CONNECTED)
		{
			if (this.joinedAsViewer === joinAsViewer)
			{
				return Promise.resolve();
			}
			else
			{
				return Promise.reject("Already joined call in another mode");
			}
		}

		return new Promise((resolve, reject) =>
		{
			this.direction = joinAsViewer ? EndpointDirection.RecvOnly : EndpointDirection.SendRecv;
			this.sendTelemetryEvent("call");

			try
			{
				this.localUserState = UserState.Connecting;
				this.#releaseMediaLogSink();
				this.#setMediaLogContext();
				if (Util.canUseNewCallApi(this.connectionData.roomType))
				{
					this.CallApi = new Call(this.userId);
				}
				else
				{
					this.CallApi = new CallLegacy(this.userId);
				}

				this.#resetCameraPublishingState();

				/*if (Hardware.isCameraOn) // transfered to #onCallConnected
				{
					this.localVideoShown = true;
				}*/

				this.joinedAsViewer = joinAsViewer;

				if (!this.CallApi)
				{
					this.log("Error: could not create Call API instance");
					return reject({code: "BITRIX_NO_CALL"});
				}

				this.runCallback(BitrixCallEvent.onCallConference, {
					call: this
				});

				this.bindCallEvents();
				this.#syncMicrophoneMutedBySystem();
				this.subscribeHardwareChanges();

				this.CallApi.on('Connected', () => {
					this.#onCallConnected();
					resolve();
				})
				this.CallApi.on('Failed', (e) =>
				{
					this.#onCallFailed(e);
					reject(e);
				});

				if (!this.ready)
				{
					// for rare cases with fast quit
					return reject({code: "BITRIX_NO_CALL"});
				}

				this.CallApi.connect({
					roomId: this.uuid,
					roomType: this.roomType,
					userId: this.userId,
					userRole: this.userRole,
					videoBitrate: 1_000_000,
					videoSimulcast: true,
					audioDeviceId: this.microphoneId,
					videoDeviceId: this.cameraId,
					...this.connectionData,
				});
			}
			catch (e)
			{
				this.#onFatalError(e);
			}
		});
	};

	#onCallConnected()
	{
		this.reconnectionEventCount = 0;
		this.log("Call connected");
		this.sendTelemetryEvent("connect");
		this.localUserState = UserState.Connected;

		const MAX_USERS_WITH_VIDEO = Util.countDisableCameraNewJoinedUsersFeature();

		// Both are decisions, and both run before the intent is reconciled below: a camera the room put out
		// must not be brought back by the recovery.
		if (Util.isDisableCameraNewJoinedUsersFeatureEnabled() && this.CallApi.remoteParticipantsCount >= MAX_USERS_WITH_VIDEO) // task-596223
		{
			this.#logCameraForcedOff(MediaReason.MaxVideoUsers, {
				maxUsersWithVideo: MAX_USERS_WITH_VIDEO,
				remoteParticipantsCount: this.CallApi.remoteParticipantsCount,
			});
			Hardware.setIsCameraOn({
				isCameraOn: false,
				reason: CameraStateReason.Policy,
				trace: { source: MediaSource.Join, reason: MediaReason.MaxVideoUsers },
			});
		}

		if (!Util.havePermissionToBroadcast('cam'))
		{
			this.#logCameraForcedOff(MediaReason.NoPermission);
			Hardware.setIsCameraOn({
				isCameraOn: false,
				reason: CameraStateReason.Policy,
				trace: { source: MediaSource.Join, reason: MediaReason.NoPermission },
			});
		}

		if (!Util.havePermissionToBroadcast('mic'))
		{
			// an already muted microphone is not changed here: the entry record of the initiator stays the only one
			if (!Hardware.isMicrophoneMuted)
			{
				MediaLog.write({
					event: MediaLogEvent.MicJoinState,
					level: MediaLogLevel.Info,
					kind: MediaKind.Microphone,
					source: MediaSource.Join,
					reason: MediaReason.NoPermission,
					requested: false,
					previous: true,
				});
			}
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: true,
				trace: { source: MediaSource.Join, reason: MediaReason.NoPermission },
			});
		}

		this.CallApi.on('Failed', this.#onCallDisconnected);

		//this.signaling.sendCameraState(Hardware.isCameraOn);

		if (!this.CallApi.isAudioPublished())
		{
			this.#setPublishingState(MediaStreamsKinds.Microphone, true);
		}
		this.CallApi.enableAudio({ calledFrom: 'onCallConnected', disabled: Hardware.isMicrophoneMuted });

		// ALG-01, the Connected and Reconnected triggers: a new connection is a new incident. The attempt
		// they carry is the reconciliation right below, which is the one initiator of publication this
		// point may have - a second, delayed one would publish the camera twice.
		this.#resetRecovery();

		const cameraRecovered = this.recoverCameraByIntent('onCallConnected');

		if (!cameraRecovered && Hardware.isCameraOn)
		{
			this.localVideoShown = true;

			if (!this.CallApi.isVideoPublished())
			{
				this.#setPublishingState(MediaStreamsKinds.Camera, true);
			}
			this.CallApi.enableVideo({ calledFrom: 'onCallConnected' });
		}

		if (this.videoAllowedFrom == UserMnemonic.none)
		{
			this.signaling.sendHideAll();
		}
		else if (Type.isArray(this.videoAllowedFrom))
		{
			this.signaling.sendShowUsers(this.videoAllowedFrom);
		}

		this.publishUserData();
	};

	#logCameraForcedOff(reason: string, details: Object = {}): void
	{
		if (!Hardware.isCameraOn)
		{
			return;
		}

		MediaLog.write({
			event: MediaLogEvent.CameraForcedOff,
			level: MediaLogLevel.Warning,
			kind: MediaKind.Camera,
			source: MediaSource.Join,
			reason,
			...details,
		});
	}

	#onCallFailed(e)
	{
		this.log("Could not attach to conference", e);
		this.sendTelemetryEvent("connect_failure");
		this.localUserState = UserState.Failed;

		MediaLog.requeue(this.CallApi.takeUnsentLogRecords());
		this.CallApi.setLoggerCallback(null);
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
			engine: 'bitrix',
			isDesktop: Util.isDesktop(),
			desktopApi: window.BXDesktopSystem?.ApiVersion?.() ?? null,
		});
	}

	bindCallEvents()
	{
		this.CallApi.on('PublishSucceed', this.#onLocalMediaRendererAdded);
		this.CallApi.on('PublishPaused', this.#onLocalMediaRendererMuteToggled);
		this.CallApi.on('MediaMutedBySystem', this.#onMediaMutedBySystem);
		this.CallApi.on('PublishFailed', this.#onLocalMediaRendererEnded);
		this.CallApi.on('PublishEnded', this.#onLocalMediaRendererEnded);
		this.CallApi.on('PublishSkipped', this.#onLocalMediaPublishSkipped);
		this.CallApi.on('GetUserMediaStarted', this.#onGetUserMediaStarted.bind(this));
		this.CallApi.on('GetUserMediaEnded', this.#onGetUserMediaEnded);
		this.CallApi.on('GetUserMediaFailed', this.#onGetUserMediaFailed);
		this.CallApi.on('GetUserMediaSuccess', this.#onGetUserMediaSuccess.bind(this));
		this.CallApi.on('RemoteMediaAvailable', this.#onRemoteMediaAvailable);
		this.CallApi.on('RemoteMediaUnavailable', this.#onRemoteMediaUnavailable);
		this.CallApi.on('RemoteMediaAdded', this.#onRemoteMediaAdded);
		this.CallApi.on('RemoteMediaRemoved', this.#onRemoteMediaRemoved);
		this.CallApi.on('RemoteMediaMuted', this.#onRemoteMediaMuteToggled);
		this.CallApi.on('RemoteMediaUnmuted', this.#onRemoteMediaMuteToggled);
		this.CallApi.on('AwaitedRemoteMediaMuted', this.#onAwaitedRemoteMediaMuted);
		this.CallApi.on('ParticipantJoined', this.#onParticipantJoined);
		this.CallApi.on('ParticipantStateUpdated', this.#onParticipantStateUpdated);
		this.CallApi.on('ParticipantReconnecting', this.#onParticipantReconnecting);
		this.CallApi.on('ParticipantReconnected', this.#onParticipantReconnected);
		this.CallApi.on('ParticipantLeaved', this.#onParticipantLeaved);
		this.CallApi.on('MessageReceived', this.#onCallMessageReceived);
		this.CallApi.on('HandRaised', this.#onCallHandRaised);
		this.CallApi.on('VoiceStarted', this.#onEndpointVoiceStart);
		this.CallApi.on('TurnOnCamera', this.#onTurnOnCamera);
		this.CallApi.on('AllParticipantsAudioMuted', this.#onAllParticipantsAudioMuted);
		this.CallApi.on('AllParticipantsVideoMuted', this.#onAllParticipantsVideoMuted);
		this.CallApi.on('AllParticipantsScreenshareMuted', this.#onAllParticipantsScreenshareMuted);
		this.CallApi.on('YouMuteAllParticipants', this.#onYouMuteAllParticipants);
		this.CallApi.on('RoomSettingsChanged', this.#onRoomSettingsChanged);
		this.CallApi.on('UserPermissionsChanged', this.#onUserPermissionsChanged);
		this.CallApi.on('UserRoleChanged', this.#onUserRoleChanged);
		this.CallApi.on('ParticipantMuted', this.#onParticipantMuted);
		this.CallApi.on('VoiceEnded', this.#onEndpointVoiceEnd);
		this.CallApi.on('RecorderStatusChanged', this.#onRecorderStatusChanged);
		this.CallApi.on('CloudRecordStatusChanged', this.#onCloudRecordStatusChanged);
		this.CallApi.on('Reconnecting', this.#onCallReconnecting);
		this.CallApi.on('Reconnected', this.#onCallReconnected);
		this.CallApi.on('ReconnectingFailed', this.#onCallReconnectingFailed);
		this.CallApi.on('Disconnected', this.#onCallDisconnected);
		// if (Util.shouldCollectStats())
		// {
		this.CallApi.on('CallStatsReceived', this.#onCallStatsReceived);
		// }
		this.CallApi.on('UpdatePacketLoss', this.#onUpdatePacketLoss);
		this.CallApi.on('ConnectionQualityChanged', this.#onConnectionQualityChanged);
		this.CallApi.on('QoSStateChanged', this.#onQoSStateChanged);
		this.CallApi.on('QoSNotifyRequested', this.#onQoSNotifyRequested);
		this.CallApi.on('ToggleRemoteParticipantVideo', this.#onToggleRemoteParticipantVideo);
		this.CallApi.on('TrackSubscriptionFailed', this.#onTrackSubscriptionFailed);
	};

	removeCallEvents()
	{
		if (this.CallApi)
		{
			this.CallApi.on('Failed', BX.DoNothing);
			this.CallApi.on('PublishSucceed', BX.DoNothing);
			this.CallApi.on('PublishFailed', BX.DoNothing);
			this.CallApi.on('PublishEnded', BX.DoNothing);
			this.CallApi.on('PublishSkipped', BX.DoNothing);
			this.CallApi.on('GetUserMediaEnded', BX.DoNothing);
			this.CallApi.on('RemoteMediaAvailable',  BX.DoNothing);
			this.CallApi.on('RemoteMediaUnavailable',  BX.DoNothing);
			this.CallApi.on('RemoteMediaAdded', BX.DoNothing);
			this.CallApi.on('RemoteMediaRemoved', BX.DoNothing);
			this.CallApi.on('ParticipantJoined', BX.DoNothing);
			this.CallApi.on('ParticipantStateUpdated', BX.DoNothing);
			this.CallApi.on('ParticipantReconnecting', BX.DoNothing);
			this.CallApi.on('ParticipantReconnected', BX.DoNothing);
			this.CallApi.on('ParticipantLeaved', BX.DoNothing);
			this.CallApi.on('MessageReceived', BX.DoNothing);
			this.CallApi.on('HandRaised', BX.DoNothing);
			this.CallApi.on('AllParticipantsAudioMuted', BX.DoNothing);
			this.CallApi.on('AllParticipantsVideoMuted', BX.DoNothing);
			this.CallApi.on('AllParticipantsScreenshareMuted', BX.DoNothing);
			this.CallApi.on('YouMuteAllParticipants', BX.DoNothing);
			this.CallApi.on('VoiceStarted', BX.DoNothing);
			this.CallApi.on('VoiceEnded', BX.DoNothing);
			this.CallApi.on('RecorderStatusChanged', BX.DoNothing);
			this.CallApi.on('CloudRecordStatusChanged', BX.DoNothing);
			this.CallApi.on('Reconnecting', BX.DoNothing);
			this.CallApi.on('Reconnected', BX.DoNothing);
			this.CallApi.on('ReconnectingFailed', BX.DoNothing);
			this.CallApi.on('Disconnected', BX.DoNothing);
			// if (Util.shouldCollectStats())
			// {
			this.CallApi.on('CallStatsReceived', BX.DoNothing);
			// }
			this.CallApi.on('UpdatePacketLoss', BX.DoNothing);
			this.CallApi.on('ConnectionQualityChanged', BX.DoNothing);
			this.CallApi.on('QoSStateChanged', BX.DoNothing);
			this.CallApi.on('QoSNotifyRequested', BX.DoNothing);
			this.CallApi.on('ToggleRemoteParticipantVideo', BX.DoNothing);
			this.CallApi.on('TrackSubscriptionFailed', BX.DoNothing);
		}
	};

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

			if (this.type === CallType.Instant && this.peers[userId].calculatedState !== UserState.Calling)
			{
				this.peers[userId].onInvited();
			}

			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}
		}
	};

	toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle = false) {
		if (this.CallApi) {
			this.CallApi.toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle)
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
	 * The chat guests the call is still waiting for. A copy: the ledger is not a handle for callers.
	 */
	getUnresolvedGuests(): number[]
	{
		return [...this.#unresolvedInvitees].filter(([, isGuest]) => isGuest).map(([userId]) => userId);
	}

	/**
	 * Whether a guest of the chat is still on the wait. Only a guest is worth the rearm of the
	 * no-answer timer: the silence of an invited employee has never held a dial, and the wait of
	 * the lobby must not start holding one.
	 */
	#isWaitingForGuest(): boolean
	{
		return [...this.#unresolvedInvitees.values()].some((isGuest) => isGuest);
	}

	/**
	 * How long an invite to this user may stay unanswered. A guest the call still waits for keeps
	 * the invite for the whole lobby wait: otherwise the organizer would call them unavailable
	 * while the call itself is still waiting for the room to be reached. Public because the rule
	 * belongs to the call, not to the peer that reads it.
	 */
	getPeerInvitePeriod(userId: number): number
	{
		if (this.#unresolvedInvitees.get(Number(userId)) === true)
		{
			return this.invitePeriod + Util.getGuestLobbyWaitPeriod();
		}

		return this.invitePeriod;
	}

	/**
	 * Takes an invited user off the wait - they reached the room, refused the call or left it.
	 *
	 * @return {boolean} whether a guest of the chat was on the wait until now
	 */
	#resolveInvitee(userId: number): boolean
	{
		const id = Number(userId);
		const wasGuestOnTheWait = this.#unresolvedInvitees.get(id) === true;
		this.#unresolvedInvitees.delete(id);

		return wasGuestOnTheWait;
	}

	// Mirrors backend Call::hasActiveUsers TYPE_PERMANENT/TYPE_LANGE rule:
	//  - 2+ participating users → conference is alive regardless of roles;
	//  - exactly 1 → alive only if that user is privileged (initiator,
	//    chat owner / ADMIN, chat manager / MANAGER);
	//  - 0 → not alive.
	// The local user is always counted as participating while ready, so
	// "participating count" = 1 (self) + number of participating peers.
	#shouldKeepConferenceAlive()
	{
		let participatingCount = 1; // self
		let hasPrivileged = this.#isPrivilegedUser(this.userId);

		for (const userId in this.peers)
		{
			if (!this.peers[userId].isParticipating())
			{
				continue;
			}
			participatingCount++;
			if (!hasPrivileged && this.#isPrivilegedUser(userId))
			{
				hasPrivileged = true;
			}
			if (participatingCount >= 2 && hasPrivileged)
			{
				break;
			}
		}

		if (participatingCount >= 2)
		{
			return true;
		}

		return hasPrivileged;
	}

	#isPrivilegedUser(userId)
	{
		const id = Number(userId);
		if (id <= 0)
		{
			return false;
		}
		if (this.initiatorId && id === Number(this.initiatorId))
		{
			return true;
		}

		const ownerId = Number(this.associatedEntity?.ownerId) || 0;
		if (ownerId > 0 && id === ownerId)
		{
			return true;
		}

		if (Array.isArray(this.associatedEntity?.managerIds))
		{
			for (let i = 0; i < this.associatedEntity.managerIds.length; i++)
			{
				if (Number(this.associatedEntity.managerIds[i]) === id)
				{
					return true;
				}
			}
		}

		const role = Util.getUserRoleByUserId(id);
		return role === Util.UsersRoles.ADMIN || role === Util.UsersRoles.MANAGER;
	}

	#onPeerStateChanged = (e) =>
	{
		this.runCallback(CallEvent.onUserStateChanged, e);

		if (!this.ready)
		{
			return;
		}
		if (e.state === UserState.Failed || e.state === UserState.Unavailable || e.state === UserState.Declined || e.state === UserState.Idle)
		{
			if (this.type == CallType.Instant && !this.isAnyoneParticipating())
			{
				// this.hangup();
			}
		}
	};

	#onPeerInviteTimeout = (e) =>
	{
		if (!this.ready)
		{
			return;
		}
		this.signaling.sendUserInviteTimeout({
			userId: this.users,
			failedUserId: e.userId
		})
	};

	#onNoAnswer()
	{
		if (!this.ready || this.isAnyoneParticipating())
		{
			return;
		}

		// A guest of the chat may still be in the lobby: the answer never reaches the organizer and
		// the room is reached only after the person confirms the name. Wait once more instead of
		// finishing the call - the second firing finishes it by the rule that has always applied.
		if (this.#isWaitingForGuest() && !this.#guestLobbyWaitRearmed)
		{
			this.#guestLobbyWaitRearmed = true;
			this.waitForAnswerTimeout = setTimeout(() => {
				this.#onNoAnswer();
			}, Util.getGuestLobbyWaitPeriod());

			return;
		}

		this.destroy(true);
	}

	__onPullEvent(command, params, extra)
	{
		if (this.pullEventHandlers[command])
		{
			if (command !== 'Call::ping')
			{
				this.log("Signaling: " + command + "; Parameters: " + JSON.stringify(params));
			}
			this.pullEventHandlers[command].call(this, params, extra);
		}
	};

	#onPullEventAnswer = (params) =>
	{
		const senderId = Number(params.senderId);

		if (senderId == this.userId)
		{
			return this.__onPullEventAnswerSelf(params);
		}
	};

	__onPullEventAnswerSelf(params)
	{
		// The echo of our own answer, from this episode or from one we have already left, is not
		// an answer from another device.
		if (this.isOwnInstanceId(params.callInstanceId))
		{
			return;
		}

		if (this.ready)
		{
			// Received remote self-answer in ready state, ignoring
			return;
		}

		// call was answered elsewhere
		this.runCallback(CallEvent.onJoin, { local: false });
	}

	#onPullEventHangup = (params, extra) => {
		const senderId = Number(params.senderId);
		const callInstanceId = params.callInstanceId;

		// Handled before the peer registry: it is built without the current user
		// (abstract_call.js), so an event about ourselves would fall through into pendingHangups
		// and never come back.
		if (this.userId === senderId)
		{
			this.#onPullEventHangupSelf(callInstanceId, extra);

			return;
		}

		const peer = this.peers[senderId];

		if (params.code === 603 && (peer?.calculatedState === UserState.Connected || peer?.calculatedState === UserState.Connecting))
		{
			return;
		}

		// The refusal and the leave are the other two occasions an invited user leaves the wait; the
		// first one is the join into the room (#onParticipantJoined). After the guard above, so that
		// a stale decline the call ignores does not take anybody off the wait either.
		const leftTheGuestWait = this.#resolveInvitee(senderId);

		if (params.code === 603)
		{
			this.runCallback(CallEvent.onUserStateChanged, { userId: senderId, callId: params.callId, state: UserState.Declined });
		}

		if (!peer)
		{
			// A guest of the chat has no peer at the organizer - the roster is invited by the server -
			// so there is nothing for a later peer to supersede and the event has no reason to wait in
			// pendingHangups. The dial ends right here, by the same rule a refusal has always ended it,
			// but only once nobody else is waited for: the rest of the roster has no peer at the
			// organizer either, so isAnyoneParticipating() says nothing about those still being called.
			if (leftTheGuestWait)
			{
				Util.sendLog({
					params,
					description: 'GOT A #onPullEventHangup from user',
					pullEvent: '#onPullEventHangup',
				});

				if (this.ready && this.#unresolvedInvitees.size === 0 && !this.isAnyoneParticipating())
				{
					this.hangup();
				}

				return;
			}

			if (this.ready)
			{
				(this.pendingHangups ??= []).push(params);
			}
			return;
		}

		if (peer.participant && !callInstanceId)
		{
			return;
		}

		Util.sendLog({
			params,
			description: 'GOT A #onPullEventHangup from user',
			pullEvent: '#onPullEventHangup',
		});

		if (!peer.participant)
		{
			if (params.code == 603)
			{
				peer.calculatedState = UserState.Declined;//suppress onUserStateChanged event with UserState.Declined
				peer.setDeclined(true);
			}
			else if (params.code == 486)
			{
				peer.setBusy(true);
				console.warn(`user ${senderId} is busy`);
			}

			// Auto-hangup policy depends on the call type:
			// - Instant (1-1 / group): leave when nobody else is participating.
			// - Conferences (Permanent / Large): mirror backend
			//   Call::hasActiveUsers — keep the room while there are 2+
			//   participating users regardless of roles, or exactly 1
			//   participating user if that user is privileged. Only auto-hangup
			//   when the room would be considered dead by the backend anyway.
			if (this.ready)
			{
				const shouldAutoHangup = this.type === CallType.Instant
					? !this.isAnyoneParticipating()
					: !this.#shouldKeepConferenceAlive();

				if (shouldAutoHangup)
				{
					this.hangup();
				}
			}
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
				// this still-ringing device out of the call. Ending is driven solely by Call::finish,
				// which the backend emits once no ringing devices remain. Mirrors the mobile client.
				return;
			}

			// Call declined by the same user elsewhere
			this.runCallback(CallEvent.onLeave, { local: false });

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
		// stops the media, resets `ready` - making repeated copies of the event idempotent - and
		// only then reports the leave upwards.
		//
		// Its other callers are CallApi's own 'Disconnected' and 'Failed', where the transport has
		// already gone. Here it is alive, and the scenario takes it down itself through `hangup()`
		// - but `CallApi.hangup()` fires 'Disconnected' synchronously, which would re-enter this
		// very scenario and report the leave, the telemetry and the peer reset a second time. The
		// handlers go first so that echo has nowhere to land.
		this.removeCallEvents();
		this.#onCallDisconnected();
	}

	// Aggregated counterpart of Call::answer — server emits one Pull event for
	// a batch of senders (userStatusAction connectedUsers path) instead of N
	// per-user events. Reuses the existing per-sender pipeline so no behavior
	// diverges between the legacy and aggregated paths.
	#onPullEventUsersAnswered = (params) =>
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

	// The roster of an instant chat call is invited by the server, so this event is the only place
	// the organizer learns who was called and which of them is a guest of the chat. For an invite of
	// its own it creates no peer and does not touch the peer registry - see #unresolvedInvitees.
	// Neither the call type nor `ready` is checked, and that is not an oversight: everything the
	// ledger is read for needs a guest on the wait, and a guest of a conference arrives with
	// isGuest === false, so no kind of call other than a chat call changes behaviour by filling it.
	#onPullEventUsersInvited = (params) =>
	{
		const users = Type.isArray(params?.users) ? params.users : [];
		const invitedUserData = {};

		users.forEach((user) => {
			const userId = Number(user);
			// The payload carries the flag for every invited user (Call::prepareUserData); the cache
			// of Util answers for a payload that lost the record on its way.
			const isGuest = params.userData?.[userId]?.isGuest ?? Util.getUserCached(userId)?.isGuest;

			if (userId !== this.userId && !this.peers[userId]?.participant)
			{
				this.#unresolvedInvitees.set(userId, isGuest === true);
				invitedUserData[userId] = params.userData?.[userId] ?? {};
			}
		});

		// Somebody else invited users into the call this user takes part in. The server lists only the
		// users it has really called, so their tiles come from here and not from the data channel of
		// the inviter, who cannot know which of the selected users the server took.
		const isInvitedByOtherParticipant = Number(params?.senderId) !== this.userId;
		if (
			this.type === CallType.Instant
			&& this.ready
			&& isInvitedByOtherParticipant
			&& Object.keys(invitedUserData).length > 0
		)
		{
			this.addInvitedUsers(invitedUserData);
		}
	};

	// Aggregated counterpart of Call::hangup for userStatusAction
	// disconnectedUsers — same fan-out reduction as #onPullEventUsersAnswered.
	#onPullEventUsersHangup = (params, extra) =>
	{
		const users = Array.isArray(params?.users) ? params.users : [];
		const sharedCall = params?.call;
		const callId = params?.callId;
		const sharedCode = params?.code;

		for (const user of users)
		{
			const wasParticipating = this.ready;

			this.#onPullEventHangup({
				call: sharedCall,
				callId,
				senderId: user.senderId ?? user.userId,
				callInstanceId: user.callInstanceId,
				code: user.code ?? sharedCode,
			}, extra);

			if (wasParticipating && !this.ready)
			{
				// The entry took the call apart - our own eviction, or an auto-hangup once nobody
				// else was left. The rest of the list would be parsed on a disposed call.
				break;
			}
		}
	};

	#onPullEventFinish = () =>
	{
		this.destroy();
	};

	#onPullEventSwitchTrackRecordStatus = (e) =>
	{
		this.runCallback(CallEvent.onSwitchTrackRecordStatus, {
			isTrackRecordOn: e.isTrackRecordOn,
			errorCode: e.errorCode,
		});
	}

	#onLocalMediaRendererAdded = (mediaStreamsKind) => {
		const kind = Util.MediaKind[mediaStreamsKind];
		if (!kind)
		{
			this.log(`Wrong kind for local mediaRenderer: ${mediaStreamsKind}`);

			return;
		}

		this.log('__onLocalMediaRendererAdded', kind);

		const isNotSupportDevicesListBeforeStream = UnsupportedBrowserFeatures.isNotSupportDevicesListBeforeStream;
		let track = null;
		let mediaRenderer = null;

		switch (mediaStreamsKind)
		{
			case MediaStreamsKinds.Camera:
				// The discrepancy the series chases is gone: the camera is published again.
				this.#resetRecovery();

				// An outcome of the publication ends the hold whatever the intent is by now, so the
				// release stands before the early return and not after it.
				this.#releaseCameraPublishingHold();

				if (!this.videoEnabled)
				{
					return;
				}

				track = CallStreamManager.getLocalStream(mediaStreamsKind);
				mediaRenderer = new MediaRenderer({ kind, track });

				this.runCallback(CallEvent.onLocalMediaReceived, {
					mediaRenderer,
					tag: 'main',
					stream: mediaRenderer.stream,
				});

				if (isNotSupportDevicesListBeforeStream)
				{
					this.runCallback(CallEvent.onGetUserMediaEnded, {});
				}
				break;

			case MediaStreamsKinds.Screen:
				this.log('Screen shared');
				this.#screenSharedAt = Date.now();
				this.screenShared = true;
				this.waitingLocalScreenShare = false;

				track = CallStreamManager.getLocalStream(mediaStreamsKind);
				mediaRenderer = new MediaRenderer({ kind, track });

				this.runCallback(CallEvent.onLocalMediaReceived, {
					mediaRenderer,
					tag: 'screen',
					stream: mediaRenderer.stream,
				});
				break;

			case MediaStreamsKinds.Microphone:
				this.signaling.sendMicrophoneState(true);
				this.#setPublishingState(mediaStreamsKind, false);

				track = CallStreamManager.getLocalStream(mediaStreamsKind);
				this.#onMicAccessResult({
					result: true,
					stream: new MediaStream([track]),
				});

				if (isNotSupportDevicesListBeforeStream)
				{
					this.runCallback(CallEvent.onGetUserMediaEnded, {});
				}

				if (Hardware.isMicrophoneMuted) // task-597518
				{
					this.CallApi?.disableAudio({ calledFrom: 'onLocalMediaRendererAdded' });
				}
				break;

			default:
		}
	};

	#onLocalMediaRendererMuteToggled = (source, muted) => {
		if (source === MediaStreamsKinds.Microphone)
		{
			this.#setPublishingState(MediaStreamsKinds.Microphone, false);
			this.signaling.sendMicrophoneState(!muted);
		}
		else if (source === MediaStreamsKinds.Camera)
		{
			this.#releaseCameraPublishingHold();
		}
	};

	#onMediaMutedBySystem = (muted) =>
	{
		const microphoneState = muted ? false : !Hardware.isMicrophoneMuted;
		const cameraState = muted ? false : Hardware.isCameraOn;
		this.signaling.sendMicrophoneState(microphoneState);
		this.signaling.sendCameraState(cameraState);
	}

	#onLocalMediaRendererEnded = (e, interrupted) =>
	{
		const kind = Util.MediaKind[e];
		if (!kind)
		{
			this.log(`Wrong kind for mediaRenderer: ${e}`);
			return;
		}

		if (!this.CallApi)
		{
			return;
		}

		switch (e)
		{
			case MediaStreamsKinds.Camera:
			case MediaStreamsKinds.Microphone:
				if (!interrupted)
				{
					this.#onBeforeLocalMediaRendererRemoved(e);
					this.#confirmCameraRevocation(e, interrupted);
					this.#onCameraPublicationLost(e, interrupted);
				}
				break;
			case MediaStreamsKinds.Screen:
				this.#onBeforeLocalMediaRendererRemoved(e, this.#pendingScreenShareEndReason());
				break;
		}
	}

	/**
	 * The publication never started: the client left enableVideo before any capture or publication, so no
	 * outcome of a publication follows and the hold taken for that attempt has nothing else to release it.
	 * The hold is all this handler answers for - the track was never touched, which leaves the teardown,
	 * the recovery series and the camera intent to the outcomes that do touch it.
	 */
	#onLocalMediaPublishSkipped = (mediaStreamsKind, reason) => {
		if (mediaStreamsKind !== MediaStreamsKinds.Camera)
		{
			return;
		}

		this.log('__onLocalMediaPublishSkipped', reason);

		this.#releaseCameraPublishingHold();
	};

	/**
	 * The camera half of the shared teardown handler: the microphone and the screen keep their behaviour
	 * untouched. The two events differ only in the flag they carry - a failed publication has none at
	 * all - and the difference reaches nothing but the journal, since the answer to both is the same.
	 *
	 * The one exception is a capture refused outright: the attempts of the series would light the button
	 * over a camera the browser will not give, and report the same refusal again each time. It takes the
	 * intent down like any other decision, and the person turns the camera on once the answer changes.
	 */
	#onCameraPublicationLost(kind, interrupted)
	{
		if (kind !== MediaStreamsKinds.Camera)
		{
			return;
		}

		const refusal = this.#cameraCaptureRefusal;
		this.#cameraCaptureRefusal = null;

		if (refusal && interrupted !== false)
		{
			this.#resetRecovery();
			this.logCameraState(`publishFailed.captureRefused.${refusal}`, CameraStateReason.Policy);
			Hardware.setIsCameraOn({ isCameraOn: false, reason: CameraStateReason.Policy });

			return;
		}

		this.#onCameraRecoveryTrigger(
			interrupted === false ? CameraRecoverySource.PublishEnded : CameraRecoverySource.PublishFailed,
		);
	}

	/**
	 * The teardown above is always a failure: `interrupted === false` proves nothing by itself, the flag
	 * reads the same when the browser has no Permissions API and when the query is rejected - whole
	 * browser families reject the camera descriptor. A revoked permission is a decision and has to take
	 * the intent down with it, but only once it is positively confirmed, one query after the teardown.
	 */
	#confirmCameraRevocation(kind, interrupted)
	{
		// The camera switched off by the user tears down the same way, and the decision has already
		// cleared the intent by then: there is nothing left for the query to reclassify.
		if (kind !== MediaStreamsKinds.Camera || interrupted !== false || !Hardware.cameraIntent)
		{
			return;
		}

		this.#isCameraPermissionRevoked().then((revoked) => {
			// Only the state the teardown left behind is reclassified; anything that moved the camera
			// meanwhile owns it now.
			if (!revoked || Hardware.isCameraOn || !Hardware.cameraIntent)
			{
				return;
			}

			this.logCameraState('publishEnded.permissionRevoked', CameraStateReason.Policy);
			Hardware.setIsCameraOn({ isCameraOn: false, reason: CameraStateReason.Policy });
		});
	}

	#isCameraPermissionRevoked(): Promise<boolean>
	{
		if (typeof navigator?.permissions?.query !== 'function')
		{
			return Promise.resolve(false);
		}

		try
		{
			return navigator.permissions.query({ name: 'camera' })
				.then((result) => typeof result?.state === 'string' && result.state !== 'granted')
				.catch(() => false);
		}
		catch (error)
		{
			return Promise.resolve(false);
		}
	}

	#onGetUserMediaStarted = (options) => {
		if (options.video)
		{
			this.#cameraCaptureRefusal = null;
			this.getUserMediaFulfilled.video = false;
			// A re-capture holds the "off" back until it ends without a camera, see CallLegacy.#getUserMedia.
			if (options.recapture)
			{
				this.#cameraOffHeldForRecapture = true;
			}
			else
			{
				this.signaling.sendCameraState(false);
			}
		}

		if (options.audio)
		{
			this.getUserMediaFulfilled.audio = false;
			this.signaling.sendMicrophoneState(false);
		}
	};

	#onGetUserMediaSuccess = (options) => {
		// A camera switched off during the re-capture keeps the "off" held: GetUserMediaEnded reports it.
		if (options.video && Hardware.isCameraOn)
		{
			this.#cameraOffHeldForRecapture = false;
			this.getUserMediaFulfilled.video = false;
			this.signaling.sendCameraState(true);
		}

		if (options.audio)
		{
			this.getUserMediaFulfilled.audio = false;
			if (!Hardware.isMicrophoneMuted)
			{
				this.signaling.sendMicrophoneState(true);
			}
		}
	};

	#onGetUserMediaEnded = (options) => {
		if (options.video && this.#cameraOffHeldForRecapture)
		{
			// The re-capture ended without a camera on, so nothing is published any more.
			this.#cameraOffHeldForRecapture = false;
			this.signaling.sendCameraState(false);
		}

		if (options.video)
		{
			this.#releaseCameraPublishingHold();
			this.getUserMediaFulfilled.video = true;
		}

		if (options.audio)
		{
			this.getUserMediaFulfilled.audio = true;
			this.#logMicrophoneCapture(options);
		}
	};

	// The log a bug report carries is the one this logger writes. CallApi.setLog does not reach it while
	// the monitoring server is configured, so the stage breakdown is written here as well.
	#logMicrophoneCapture(options: Object): void
	{
		if (!Type.isNumber(options.captureMs))
		{
			return;
		}

		const stages = options.stages;
		if (!stages)
		{
			// A microphone already live was handed over without a capture. The wait itself is real - the
			// request may have queued behind another one - but there are no stages of its own to name.
			this.log(`Microphone capture took ${options.captureMs} ms (microphone reused)`);

			return;
		}

		const effect = stages.applied ? '' : ', raw device';

		this.log(
			`Microphone capture took ${options.captureMs} ms`
			+ ` (getUserMedia ${stages.gumMs} ms, noise suppression ${stages.noiseSuppressionMs} ms`
			+ `: context resume ${stages.resumeMs} ms, worklet ${stages.workletMs} ms${effect})`,
		);
	}

	#onGetUserMediaFailed = (data: any): void => {
		// Only the final answer counts: an event outside the fallback mode reports a fallback that succeeded.
		if (data.options.video && data.fallbackMode && CAMERA_CAPTURE_REFUSALS.has(data.error?.name))
		{
			this.#cameraCaptureRefusal = data.error.name;
		}

		// An attempt of the series repeats a capture whose failure the person has already been told about in
		// this incident; the outcome of the whole series is reported once, when it runs out. A refusal is news
		// all the same: it ends the series, and the person has to learn why.
		if (data.options.video && this.#cameraRecoveryAttempt > 0 && !this.#cameraCaptureRefusal)
		{
			this.log(`[camera] engine=jwt, source=getUserMediaFailed, recoveryAttempt=${this.#cameraRecoveryAttempt}, error=${data.error?.name ?? 'unknown'}, notification=skipped`);
		}
		else
		{
			this.runCallback(CallEvent.onGetUserMediaFailed, data);
		}

		if (data.options.video)
		{
			this.getUserMediaFulfilled.video = true;
		}

		if (data.options.audio)
		{
			this.getUserMediaFulfilled.audio = true;
		}
	};

	// a picker the user closed ends the pending share just like a failed publication, but it is no failure
	#pendingScreenShareEndReason(): string
	{
		if (this.screenShared)
		{
			return MediaReason.TrackEnded;
		}

		if (this.CallApi?.isScreenCaptureDeniedBySystem?.())
		{
			return MediaReason.SystemDenied;
		}

		return this.CallApi?.isScreenCaptureCancelled?.() ? MediaReason.CaptureCancelled : MediaReason.PublishFailed;
	}

	#logScreenShareStopped(reason: string): void
	{
		if (!this.screenShared && !this.waitingLocalScreenShare)
		{
			return;
		}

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
			withAudio: Boolean(CallStreamManager.getLocalStream(MediaStreamsKinds.ScreenAudio)),
			pending: !this.screenShared,
		});
		this.#screenSharedAt = null;
	}

	#onBeforeLocalMediaRendererRemoved = (e, screenStopReason = MediaReason.Unspecified) => {
		const kind = Util.MediaKind[e];
		if (!kind)
		{
			this.log(`Wrong kind for mediaRenderer: ${e}`);
			return;
		}

		if (!this.CallApi)
		{
			return;
		}

		this.log("__onBeforeLocalMediaRendererRemoved", kind);

		const mediaRenderer = new MediaRenderer({
			kind,
		});

		switch (e) {
			case MediaStreamsKinds.Camera:
				this.runCallback(CallEvent.onLocalMediaReceived, {
					mediaRenderer,
					tag: 'main',
					stream: new MediaStream(),
					removed: true,
				});
				this.#releaseCameraPublishingHold();
				break;
			case MediaStreamsKinds.Microphone:
				this.runCallback(CallEvent.onLocalMediaStopped, { kind });
				this.#setPublishingState(MediaStreamsKinds.Microphone, false);
				this.signaling.sendMicrophoneState(false);
				break;
			case MediaStreamsKinds.Screen:
				this.#logScreenShareStopped(screenStopReason);
				this.CallApi.stopScreenShare();
				this.log("Screen is no longer shared");
				this.runCallback(CallEvent.onUserScreenState, {
					userId: this.userId,
					screenState: false,
				});
				this.screenShared = false;
				this.waitingLocalScreenShare = false;
				this.runCallback(CallEvent.onLocalMediaReceived, {
					mediaRenderer,
					tag: 'screen',
					stream: new MediaStream(),
					removed: true,
				});
				break;
		}
	};

	#onRemoteMediaAvailable = (p, t) =>
	{
		const kind = Util.MediaKind[t.source];
		if (!kind)
		{
			this.log(`Wrong kind for mediaRenderer: ${t.source}`);
			return;

		}

		this.runCallback(CallEvent.onRemoteMediaAvailable, {
			userId: parseInt(p.userId),
			kind: kind,
			available: true,
		});
	};

	#onRemoteMediaUnavailable = (p, t) =>
	{
		const kind = Util.MediaKind[t.source];
		if (!kind)
		{
			this.log(`Wrong kind for mediaRenderer: ${t.source}`);
			return;

		}

		this.runCallback(CallEvent.onRemoteMediaUnavailable, {
			userId: parseInt(p.userId),
			kind: kind,
			available: false,
		});
	};

	#onRemoteMediaAdded = (p, t) =>
	{
		if (p && t)
		{
			const kind = Util.MediaKind[t.source];
			if (!kind)
			{
				this.log(`Wrong kind for mediaRenderer: ${t.source}`);
				return;
			}

			const e = {
				mediaRenderer: new MediaRenderer({
					kind,
					track: t.track
				})
			};

			const peer = this.peers[p.userId];
			if (peer)
			{
				if (kind === 'audio')
				{
					if (this.vads[p.userId])
					{
						this.vads[p.userId].destroy();
					}

					this.vads[p.userId] = new SimpleVAD({
						mediaStream: e.mediaRenderer.stream,
						onVoiceStarted: () =>
						{
							this.#onEndpointVoiceStart({userId: p.userId});
						},
						onVoiceStopped: () =>
						{
							this.#onEndpointVoiceEnd({userId: p.userId});
						},
					});
				}

				// temporary solution to play new streams
				// todo: need to find what cause the problem itself
				if (!peer.participant)
				{
					peer.participant = p;
					peer.updateCalculatedState();
				}
				peer.addMediaRenderer(e.mediaRenderer);
			}

			const cameraState = !p.isMutedVideo;
			if (t.source === MediaStreamsKinds.Camera)
			{
				this.runCallback(CallEvent.onUserCameraState, {
					userId: p.userId,
					cameraState,
				});
			}

			if (t.source === MediaStreamsKinds.Microphone)
			{
				this.runCallback(CallEvent.onUserMicrophoneState, {
					userId: p.userId,
					microphoneState: !p.isMutedAudio,
				});

				// 	TODO: Maybe we can process it here too in the future?
				// case MediaStreamsKinds.Screen:
				// 	this.runCallback(CallEvent.onUserScreenState, {
				// 		userId: p.userId,
				// 		screenState: p.videoEnabled,
				// 	});
				// 	break;
			}

			// sid and mediaTrackId join this record with the renderer roles of the participant card
			const mediaInfo = `, sid: ${t.id}, mediaTrackId: ${t.track?.id ?? null}`;
			console.log(`[RemoteMediaAdded]: UserId: ${p.userId}, source: ${Util.MediaKind[t.source]}${mediaInfo}`);
			const cameraStateInfo = t.source === MediaStreamsKinds.Camera ? `, cameraState: ${cameraState}` : '';
			Util.sendLog({
				event: MediaLogEvent.RemoteMediaAdded,
				level: MediaLogLevel.Info,
				kind: this.#mediaKindOf(t.source),
				participantUserId: p.userId,
				trackSid: t.id,
				mediaTrackId: t.track?.id ?? null,
				...(t.source === MediaStreamsKinds.Camera ? { cameraState } : {}),
				description: `[RemoteMediaAdded]: UserId: ${p.userId}, source: ${Util.MediaKind[t.source]}${mediaInfo}${cameraStateInfo}`,
			});

			// P2.T3: Flush any buffered QoS state now that camera subscription is active.
			// The server may have sent QoSState before the subscription was established.
			if (isQoSEnabled() && t.source === MediaStreamsKinds.Camera && p.qosState)
			{
				this.runCallback(CallEvent.onQoSStateChanged, {
					userId: p.userId,
					qosState: p.qosState,
					qosReason: p.qosReason || '',
				});
			}
		}
	};

	#onRemoteMediaRemoved = (participant, media) => {
		if (participant && media) // sometimes media could be 'undefined'
		{
			const { userId } = participant;
			const { id: sid, source, track } = media;

			const kind = Util.MediaKind[source];
			if (!kind)
			{
				this.log(`Wrong kind for mediaRenderer: ${source}`);

				return;
			}

			if (kind === 'audio' && this.vads[userId])
			{
				this.vads[userId].destroy();
				delete this.vads[userId];
			}

			const e = {
				mediaRenderer: new MediaRenderer({ kind, track }),
			};

			const peer = this.peers[userId];
			peer?.removeMediaRenderer(e.mediaRenderer);

			if (source === MediaStreamsKinds.Camera)
			{
				this.runCallback(CallEvent.onUserCameraState, {
					userId,
					cameraState: false,
				});
			}

			const mediaInfo = `, sid: ${sid}, mediaTrackId: ${track?.id ?? null}`;
			console.log(`[RemoteMediaRemoved]: UserId: ${userId}, source: ${Util.MediaKind[source]}${mediaInfo}`);
			const cameraStateInfo = source === MediaStreamsKinds.Camera ? ', cameraState: false' : '';
			Util.sendLog({
				event: MediaLogEvent.RemoteMediaRemoved,
				level: MediaLogLevel.Info,
				kind: this.#mediaKindOf(source),
				participantUserId: userId,
				trackSid: sid,
				mediaTrackId: track?.id ?? null,
				...(source === MediaStreamsKinds.Camera ? { cameraState: false } : {}),
				description: `[RemoteMediaRemoved]: UserId: ${userId}, source: ${Util.MediaKind[source]}${mediaInfo}${cameraStateInfo}`,
			});
		}
	};

	#mediaKindOf(mediaStreamKind): string
	{
		const kinds = {
			[MediaStreamsKinds.Camera]: MediaKind.Camera,
			[MediaStreamsKinds.Microphone]: MediaKind.Microphone,
			[MediaStreamsKinds.Screen]: MediaKind.Screen,
			[MediaStreamsKinds.ScreenAudio]: MediaKind.ScreenAudio,
		};

		return kinds[mediaStreamKind] ?? String(mediaStreamKind);
	}

	#onAwaitedRemoteMediaMuted = (p, t) =>
	{
		if (t.source === MediaStreamsKinds.Camera)
		{
			this.runCallback(CallEvent.onUserCameraState, {
				userId: p.userId,
				cameraState: !t.muted,
			});
		}
	}

	#onRemoteMediaMuteToggled = (participant, track) => {
		const { userId, isMutedAudio, isMutedVideo } = participant;
		if (track.source === MediaStreamsKinds.Microphone)
		{
			const vad = this.vads[userId];
			if (vad && isMutedAudio)
			{
				vad.pause();
			}
			else if (vad && !isMutedAudio)
			{
				vad.resume();
			}

			this.runCallback(CallEvent.onUserMicrophoneState, {
				userId,
				microphoneState: !isMutedAudio,
			});
		}
		else if (track.source === MediaStreamsKinds.Camera)
		{
			this.runCallback(CallEvent.onUserCameraState, {
				userId,
				cameraState: !isMutedVideo,
			});
		}
	};

	#onUsersInvited = (params) =>
	{
		this.log('__onUsersInvited', params);
		const users = params.users;
		const show = params.show;

		if (this.type === CallType.Instant)
		{
			this.addInvitedUsers(users, show);
		}
	};

	#onUserInviteTimeout = (params) =>
	{
		this.log('__onUserInviteTimeout', params);
		const failedUserId = params.failedUserId;

		if (this.peers[failedUserId])
		{
			this.peers[failedUserId].onInviteTimeout(false);
		}
	};

	#onParticipantJoined = (p) => {
		this.#resolveInvitee(p.userId);
		clearTimeout(this.waitForAnswerTimeout);
		let peer = this.peers[p.userId];

		if (!peer)
		{
			const userId = parseInt(p.userId, 10);
			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}

			peer = this.createPeer(userId);
			this.peers[userId] = peer;
		}

		this.runCallback(CallEvent.onUserJoined, {
			userId: p.userId,
			userData: {
				[p.userId]: {
					name: p.name,
					avatar_hr: p.image,
					avatar: p.image,
					gender: p.gender,
				},
			},
		});

		if (!p.audioEnabled || p.isMutedAudio)
		{
			this.runCallback(CallEvent.onUserMicrophoneState, {
				userId: p.userId,
				microphoneState: false,
			});
		}

		if (!p.videoEnabled || p.isMutedVideo)
		{
			this.runCallback(CallEvent.onUserCameraState, {
				userId: p.userId,
				cameraState: false,
			});
		}

		if (p.isHandRaised)
		{
			this.runCallback(CallEvent.onUserFloorRequest, {
				userId: p.userId,
				requestActive: p.isHandRaised,
			});
		}

		peer.reconnecting = false;
		peer.participant = p;
		peer.setReady(true);
		peer.updateCalculatedState();

		if (this.commonRecordState.state !== CallCommonRecordState.Stopped && this.commonRecordState.userId === this.userId)
		{
			this.signaling.sendLocalRecordState(this.userId, this.commonRecordState);
		}
	};

	// A participant already known to the media client and announced again: listed by the response of
	// our own reconnect, or joined in a new session. The participantReconnected that would clear the
	// reconnecting flag may never come in either case.
	#onParticipantStateUpdated = (participant) => {
		const peer = this.peers[participant.userId];

		if (!peer)
		{
			this.#onParticipantJoined(participant);

			return;
		}

		peer.reconnecting = false;
		peer.participant = participant;
		peer.updateCalculatedState();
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

	#onParticipantLeaved = (participant) => {
		const peer = this.peers[participant.userId];

		if (!peer)
		{
			return;
		}

		this.#resetPeer(participant.userId);
	};

	#resetPeer = (userId) => {
		const peer = this.peers[userId];

		if (!peer)
		{
			return;
		}

		peer.reconnecting = false;

		for (const type in MediaStreamsKinds) {
			const source = MediaStreamsKinds[type];
			const kind = Util.MediaKind[source];
			peer.removeMediaRenderer(new MediaRenderer({ kind }));
		}

		peer.participant = null;
		peer.setReady(false);
	};

	#onMicAccessResult = (e) =>
	{
		if (e.result)
		{
			if (e.stream.getAudioTracks().length > 0)
			{
				if (this.localVAD)
				{
					this.localVAD.destroy();
				}
				this.localVAD = new SimpleVAD({
					mediaStream: e.stream,
					onVoiceStarted: () =>
					{
						if (!Hardware.isMicrophoneMuted)
						{
							this.requestFloor(false);
						}
						this.#onEndpointVoiceStart({userId: this.userId});
					},
					onVoiceStopped: () =>
					{
						this.#onEndpointVoiceEnd({userId: this.userId});
					},
				});

				clearInterval(this.microphoneLevelInterval);
				this.microphoneLevelInterval = setInterval(
					() =>this.microphoneLevel = this.localVAD.currentVolume,
					200
				);
				this.watchLocalMicrophone(e.stream.getAudioTracks()[0]);
			}
		}
	};

	#onCallReconnecting = (params): void => {
		this.isReconnecting = true;

		const data = Type.isObject(params) ? params : {};
		this.reconnectHistory.startEntry({
			target: ReconnectTarget.MediaServer,
			reason: data.reconnectionReason ?? null,
		});

		if (this._reconnectionEventCount === 0)
		{
			this.runCallback(CallEvent.onReconnecting, {
				...data,
				reconnectionEventCount: this.reconnectionEventCount + 1,
				reconnectionTarget: ReconnectTarget.MediaServer,
			});
		}

		// One event per incident, not per attempt: the counter is what closes the condition above and
		// is reset to zero once the call is connected again.
		this.reconnectionEventCount++;
	}

	#onCallReconnected = (): void => {
		this.isReconnecting = false;
		this.reconnectionEventCount = 0;
		this.reconnectHistory.updateLastEntry({ target: ReconnectTarget.MediaServer, isSuccessful: true });
		this.log("Call reconnected");
		this.sendTelemetryEvent("reconnect");
		this.localUserState = UserState.Connected;

		if (this.screenShared || this.waitingLocalScreenShare)
		{
			this.CallApi.startScreenShare();
		}

		if (!this.CallApi.isAudioPublished())
		{
			this.#setPublishingState(MediaStreamsKinds.Microphone, true);
		}
		// before enableAudio, so a system mute keeps the republished microphone paused
		this.#syncMicrophoneMutedBySystem();
		this.CallApi.enableAudio({ calledFrom: 'onCallReconnected', disabled: Hardware.isMicrophoneMuted });

		// A new connection is a new incident, and the attempt it carries is the reconciliation below.
		this.#resetRecovery();

		//this.signaling.sendCameraState(Hardware.isCameraOn);
		const cameraRecovered = this.recoverCameraByIntent('onCallReconnected');

		if (!cameraRecovered && Hardware.isCameraOn)
		{
			if (!this.CallApi.isVideoPublished())
			{
				this.#setPublishingState(MediaStreamsKinds.Camera, true);
			}
			this.CallApi.enableVideo({calledFrom: 'onCallReconnected'});
		}

		if (this.videoAllowedFrom == UserMnemonic.none)
		{
			this.signaling.sendHideAll();
		}
		else if (Type.isArray(this.videoAllowedFrom))
		{
			this.signaling.sendShowUsers(this.videoAllowedFrom);
		}

		if (this.commonRecordState.userId === this.userId)
		{
			this.sendLocalRecordState({ action: this.commonRecordState.state, userId: this.userId }, true);
		}

		this.CallApi.raiseHand(this.floorRequestActive);

		this.publishUserData();
	};

	#onCallReconnectingFailed = (e, error) => {
		this.runCallback(CallEvent.onReconnectingFailed, { error });
	};

	#onCallDisconnected = (e) =>
	{
		let logData = {};

		const evt = e && typeof e === 'object' ? e : {}
		const {headers, leaveInformation} = evt;

		if (headers) {
			logData = {
				...logData,
				headers,
			}
		}

		if (leaveInformation) {
			logData = {
				...logData,
				leaveInformation,
			}
		}

		this.log("__onCallDisconnected", (Object.keys(logData).length ? logData : null));

		if (this.ready && leaveInformation?.reason !== DisconnectReason.SecurityKeyChanged)
		{
			this.hangup(leaveInformation?.code, leaveInformation?.reason);
		}

		this.sendTelemetryEvent("disconnect");

		this.localUserState = UserState.Idle;

		this.endParticipation();
		this.joinedAsViewer = false;
		this.reinitPeers();

		this.localVideoShown = false;
		// The series belongs to the connection that has just gone: an attempt armed before the break
		// would publish into a dead API and be repeated by the reconnect right after.
		this.#resetRecovery();
		this.removeCallEvents();
		this.unsubscribeHardwareChanges();

		this.state = CallState.Proceeding;

		if (leaveInformation?.reason === DisconnectReason.SecurityKeyChanged)
		{
			this.#onFatalError(leaveInformation.reason);

			return;
		}

		if (leaveInformation?.reason === DisconnectReason.RoomClosed)
		{
			this.destroy();

			return;
		}

		this.runCallback(CallEvent.onLeave, {
			local: true
		});
	};

	#onFatalError = (error) =>
	{
		if (error && error.call)
		{
			delete error.call;
		}
		this.log("onFatalError", error);

		this.endParticipation();
		this.localUserState = UserState.Failed;
		this.reinitPeers();

		this.localVideoShown = false;
		if (this.CallApi)
		{
			this.removeCallEvents();
			this.unsubscribeHardwareChanges();
			try
			{
				this.CallApi.hangup();
			} catch (e)
			{
				this.log("Bitrix hangup error: ", e);
				console.error("Bitrix hangup error: ", e);
			}
			this.#releaseMediaLogSink();
			MediaLog.releaseContext(this.uuid);
			this.CallApi = null;
		}

		if (!error && typeof error !== 'string')
		{
			return;
		}

		// runCallback swaps anything but an object for an empty one, so a primitive would lose its code.
		const failure = typeof error === 'object' ? error : { name: String(error) };
		this.runCallback(CallEvent.onCallFailure, failure);
	};

	#onTrackSubscriptionFailed = (params) =>
	{
		this.runCallback(CallEvent.onTrackSubscriptionFailed, params);
	}

	#onCallStatsReceived = (stats) =>
	{
		const usersToSendReports = {};
		// to order local stats by track quality
		const statsIndexByRid = { f: 2, h: 1, q: 0 };
		const mediaServers = {};

		stats.publisher?.forEach((report) =>
		{
			if (report.userId && (report.kind === 'video' || report.kind === 'audio'))
			{
				if (!usersToSendReports[report.userId])
				{
					usersToSendReports[report.userId] = {};
				}

				if (report.kind === 'video')
				{
					if (!usersToSendReports[report.userId][report.source])
					{
						usersToSendReports[report.userId][report.source] = [];
					}

					const index = statsIndexByRid[report.rid] || 0;
					usersToSendReports[report.userId][report.source][index] = report;
				}
				else if (report.kind === 'audio')
				{
					usersToSendReports[report.userId][report.source] = report;
				}
				mediaServers[report.userId] = report.mediaServerId;
			}
		});

		stats?.subscriber?.forEach((report) =>
		{
			if (report.userId && (report.kind === 'video' || report.kind === 'audio'))
			{
				if (!usersToSendReports[report.userId])
				{
					usersToSendReports[report.userId] = {};
				}
				usersToSendReports[report.userId][report.source] = report;
				mediaServers[report.userId] = report.mediaServerId;
			}
		});

		for (let userId in usersToSendReports)
		{
			this.runCallback(CallEvent.onUserStatsReceived, {
				userId,
				report: usersToSendReports[userId],
				mediaServerId: mediaServers[userId],
			});
		}

		// todo: need to correct stats format
		// if (this.logger)
		// {
		// 	this.logger.sendStat(transformVoxStats(e.stats, this.CallApi));
		// }
	}

	#onUpdatePacketLoss = (participants) =>
	{
		const prevPeersWithBadConnection = new Set([...this.peersWithBadConnection.values()]);
		participants.forEach(userId =>
		{
			const peer = this.peers[userId];
			if (peer)
			{
				if (!prevPeersWithBadConnection.has(userId))
				{
					this.peersWithBadConnection.add(userId);
				}
				else
				{
					prevPeersWithBadConnection.delete(userId);
				}
			}
		});
	}

	#onConnectionQualityChanged = participants =>
	{
		Object.keys(participants).forEach(participantId => {
			this.runCallback(
				CallEvent.onConnectionQualityChanged,
				{
					userId: Number(participantId),
					score: participants[participantId],
				}
			);
		})
	}

	// Forward server-evaluated QoS state to the view layer (QoS feature, Phase 1).
	#onQoSStateChanged = (event) =>
	{
		this.runCallback(
			CallEvent.onQoSStateChanged,
			{
				userId:    event.participantId,
				qosState:  event.qosState,
				qosReason: event.qosReason,
				// Forward source so the controller can distinguish server vs local origin.
				source: event.source,
			}
		);
	}

	// Forward server-requested QoS notification trigger to the controller.
	// Fired when the server sends qosState.notify=true for the local participant.
	#onQoSNotifyRequested = (event) =>
	{
		this.runCallback(
			CallEvent.onQoSNotifyRequested,
			{ userId: event.participantId }
		);
	}

	#onToggleRemoteParticipantVideo = isVideoShown =>
	{
		this.runCallback(
			CallEvent.onToggleRemoteParticipantVideo,
			{ isVideoShown }
		);
	}

	#onCallMessageReceived = (event) =>
	{
		const message = event.content;
		let peer;

		const eventName = message.eventName;
		if (eventName === clientEvents.cameraState)
		{
			// todo: remove sending this event
		}
		else if (eventName === clientEvents.videoPaused)
		{
			if (message.senderId === this.userId)
			{
				return;
			}
			this.runCallback(CallEvent.onUserVideoPaused, {
				userId: message.senderId,
				videoPaused: message.videoPaused === "Y"
			});
		}
		else if (eventName === clientEvents.screenState)
		{
			this.runCallback(CallEvent.onUserScreenState, {
				userId: message.senderId,
				screenState: message.screenState === "Y"
			});
		}
		else if (eventName === clientEvents.commonRecordState)
		{
			this.runCallback(CallEvent.onUserCommonRecordState, {
				userId: message.senderId,
				commonRecordState: message.commonRecordState,
			});
		}
		else if (eventName === clientEvents.emotion)
		{
			this.runCallback(CallEvent.onUserEmotion, {
				userId: message.senderId,
				toUserId: message.toUserId,
				emotion: message.emotion
			})
		}
		else if (eventName === clientEvents.reaction)
		{
			const reaction = parseReactionEnvelope(message);
			if (reaction)
			{
				this.runCallback(CallEvent.onUserReaction, {
					senderId: message.senderId,
					...reaction,
				});
			}
		}
		else if (eventName === clientEvents.usersInvited)
		{
			this.#onUsersInvited(message);
		}
		else if (eventName === clientEvents.userInviteTimeout)
		{
			this.#onUserInviteTimeout(message);
		}
		else if (eventName === clientEvents.customMessage)
		{
			this.runCallback(CallEvent.onCustomMessage, {
				message: message.message
			})
		}
		else if (eventName === scenarioEvents.viewerJoined)
		{
			console.log("viewer " + message.senderId + " joined");
			peer = this.peers[message.senderId];
			if (peer)
			{
				peer.setDirection(EndpointDirection.RecvOnly);
				peer.setReady(true);
			}
		}
		else if (eventName === scenarioEvents.viewerLeft)
		{
			console.log("viewer " + message.senderId + " left");
			peer = this.peers[message.senderId];
			if (peer)
			{
				peer.setReady(false);
			}
		}
		else if (eventName === clientEvents.microphoneState)
		{
			// do nothing
		}
		else
		{
			this.log("Unknown scenario event " + eventName);
		}
	};

	#onCallHandRaised = (p) =>
	{
		this.runCallback(CallEvent.onUserFloorRequest, {
			userId: p.userId,
			requestActive: p.isHandRaised
		})
	}

	#onAllParticipantsAudioMuted = (p) =>
	{
		this.runCallback(CallEvent.onAllParticipantsAudioMuted, {
			userId: p.fromUserId,
			reason: p.reason,
		})
	}

	#onTurnOnCamera = (p) =>
	{
		this.runCallback(CallEvent.onTurnOnCamera);
	}

	#onAllParticipantsVideoMuted = (p) =>
	{
		this.runCallback(CallEvent.onAllParticipantsVideoMuted, {
			userId: p.fromUserId,
			reason: p.reason,
		})
	}

	#onAllParticipantsScreenshareMuted = (p) =>
	{
		this.runCallback(CallEvent.onAllParticipantsScreenshareMuted, {
			userId: p.fromUserId,
			reason: p.reason,
		})
	}

	#onYouMuteAllParticipants = (p) =>
	{
		this.runCallback(CallEvent.onYouMuteAllParticipants, {
			data: p
		})
	}

	#onRoomSettingsChanged = (p) =>
	{
		this.runCallback(CallEvent.onRoomSettingsChanged, {
			data: p
		})
	}

	#onUserPermissionsChanged = (p) =>
	{
		this.runCallback(CallEvent.onUserPermissionsChanged, {
			data: p
		})
	}

	#onUserRoleChanged = (p) =>
	{
		this.runCallback(CallEvent.onUserRoleChanged, {
			data: p
		})
	}

	#onParticipantMuted = (p) =>
	{
		this.runCallback(CallEvent.onParticipantMuted, {
			data: p
		})
	}

	#onEndpointVoiceStart = (p) =>
	{
		// for local user we need to send extra signal to show unmute hint
		if (p.userId === this.userId)
		{
			this.runCallback(CallEvent.onUserVoiceStarted, {
				userId: p.userId,
				local: true,
			});

			if (Hardware.isMicrophoneMuted)
			{
				return;
			}
		}

		this.runCallback(CallEvent.onUserVoiceStarted, {
			userId: p.userId,
		});
	};

	#onEndpointVoiceEnd = (p) => {
		this.runCallback(CallEvent.onUserVoiceStopped, {
			userId: p.userId,
		});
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

	sendTelemetryEvent(eventName)
	{
		Util.sendTelemetryEvent({
			call_id: this.id,
			user_id: this.userId,
			kind: "Bitrix",
			event: eventName,
		})
	};

	testReconnect(): void
	{
		if (!this.CallApi)
		{
			return;
		}

		this.CallApi.testReconnect();
	}

	destroy(finishCall = false)
	{
		if (this.destroyed)
		{
			return;
		}
		this.destroyed = true;

		this.endParticipation();
		this.joinedAsViewer = false;
		this.localVideoShown = false;
		this.floorRequestActive = false;

		if (this.speakerManager)
		{
			this.speakerManager.destroy();
		}

		// The series belongs to this connection: nothing may fire after it is torn down.
		this.#resetRecovery();
		if (this.CallApi)
		{
			this.removeCallEvents();
			this.unsubscribeHardwareChanges();
			this.CallApi.hangup(finishCall);
			this.#releaseMediaLogSink();
			MediaLog.releaseContext(this.uuid);
			this.CallApi = null;
		}

		for (let userId in this.peers)
		{
			if (this.peers.hasOwnProperty(userId) && this.peers[userId])
			{
				this.peers[userId].destroy();
			}
		}

		this.runCallback(CallEvent.onLeave, { local: true });

		return super.destroy();
	};
}

class Signaling
{
	constructor(params)
	{
		this.call = params.call;
	};

	inviteUsers(data)
	{
		return this.#runRestAction(ajaxActions.invite, data);
	};

	sendUsersInvited(data)
	{
		this.#sendMessage(clientEvents.usersInvited, {
			users: data.users,
		});
	}

	sendCameraState(cameraState)
	{
		return this.#sendMessage(clientEvents.cameraState, {
			cameraState: cameraState ? "Y" : "N"
		});
	};

	sendVideoPaused(videoPaused)
	{
		return this.#sendMessage(clientEvents.videoPaused, {
			videoPaused: videoPaused ? "Y" : "N"
		});
	};

	sendMicrophoneState(microphoneState)
	{
		return this.#sendMessage(clientEvents.microphoneState, {
			microphoneState: microphoneState ? "Y" : "N"
		});
	};

	sendScreenState(screenState)
	{
		return this.#sendMessage(clientEvents.screenState, {
			screenState: screenState ? "Y" : "N"
		});
	};

	/**
	 * @group CommonRecord
	 */
	sendLocalRecordState(userId, commonRecordState)
	{
		this.#sendMessage(clientEvents.commonRecordState, {
			senderId: userId,
			commonRecordState,
		});
	}

	sendCustomMessage(message, repeatOnConnect)
	{
		return this.#sendMessage(clientEvents.customMessage, {
			message: message,
			repeatOnConnect: !!repeatOnConnect
		});
	};

	sendReaction(reaction)
	{
		return this.#sendMessage(clientEvents.reaction, reaction);
	};

	sendShowUsers(users)
	{
		return this.#sendMessage(clientEvents.showUsers, {
			users: users
		});
	};

	sendShowAll()
	{
		return this.#sendMessage(clientEvents.showAll, {});
	};

	sendHideAll()
	{
		return this.#sendMessage(clientEvents.hideAll, {});
	};

	sendUserInviteTimeout(data)
	{
		return this.#sendMessage(clientEvents.userInviteTimeout, {data});
	};

	#sendMessage(eventName, data)
	{
		if (!this.call.CallApi)
		{
			return;
		}

		if (!Type.isPlainObject(data))
		{
			data = {};
		}
		data.eventName = eventName;
		data.requestId = Util.getUuidv4();
		data.senderId = this.call.userId;

		this.call.CallApi.sendMessage(JSON.stringify(data));
	};

	#runRestAction(signalName, data)
	{
		if (!Type.isPlainObject(data))
		{
			data = {};
		}

		data.callUuid = this.call.uuid;
		data.callInstanceId = this.call.instanceId;
		data.requestId = Util.getUuidv4();

		return BX.ajax.runAction(signalName, { data });
	}
}

// MediaRenderer wraps the medium it was given into a stream of its own and keeps no reference to the
// track, so the medium behind the stream is the only thing two renderers can be matched by.
const getRendererMedia = (mediaRenderer) => mediaRenderer?.stream?.getTracks()[0] ?? null;

class Peer
{
	calculatedState: string

	constructor(params)
	{
		this.userId = params.userId;
		this.call = params.call;

		this.ready = !!params.ready;
		this.calling = false;
		this.declined = false;
		this.busy = false;
		this.reconnecting = false;
		this.inviteTimeout = false;
		this.direction = params.direction || EndpointDirection.SendRecv;

		this.stream = null;
		this.mediaRenderers = [];

		this.isIncomingVideoAllowed = params.isIncomingVideoAllowed !== false;

		this.callingTimeout = 0;

		this.callbacks = {
			onStateChanged: Type.isFunction(params.onStateChanged) ? params.onStateChanged : BX.DoNothing,
			onInviteTimeout: Type.isFunction(params.onInviteTimeout) ? params.onInviteTimeout : BX.DoNothing,
			onMediaReceived: Type.isFunction(params.onMediaReceived) ? params.onMediaReceived : BX.DoNothing,
			onMediaRemoved: Type.isFunction(params.onMediaRemoved) ? params.onMediaRemoved : BX.DoNothing,
		};

		this.calculatedState = this.calculateState();
	};

	setReady(ready)
	{
		ready = !!ready;
		if (this.ready === ready)
		{
			return;
		}
		this.ready = ready;
		if (this.calling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
			this.inviteTimeout = false;
		}
		if (this.ready)
		{
			this.declined = false;
			this.busy = false;
		}

		this.updateCalculatedState();
	}

	setDirection(direction)
	{
		if (this.direction === direction)
		{
			return;
		}
		this.direction = direction;
	}

	setDeclined(declined)
	{
		this.declined = declined;
		if (this.calling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
		}
		if (this.declined)
		{
			this.ready = false;
			this.busy = false;
		}
		this.updateCalculatedState();
	}

	setBusy(busy)
	{
		this.busy = busy;
		if (this.calling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
		}
		if (this.busy)
		{
			this.ready = false;
			this.declined = false;
		}
		this.updateCalculatedState();
	}

	allowIncomingVideo(isIncomingVideoAllowed)
	{
		if (this.isIncomingVideoAllowed == isIncomingVideoAllowed)
		{
			return;
		}

		this.isIncomingVideoAllowed = !!isIncomingVideoAllowed;
	}

	addMediaRenderer(mediaRenderer)
	{
		this.log('Adding media renderer for user' + this.userId, mediaRenderer);

		const sameKindIndex = this.mediaRenderers.findIndex((el) => el.kind === mediaRenderer.kind);
		if (sameKindIndex === -1)
		{
			this.mediaRenderers.push(mediaRenderer);
		}
		else
		{
			this.mediaRenderers.splice(sameKindIndex, 1, mediaRenderer);
		}

		this.callbacks.onMediaReceived({
			userId: this.userId,
			kind: mediaRenderer.kind,
			mediaRenderer: mediaRenderer
		});
		this.updateCalculatedState();
	}

	removeMediaRenderer(mediaRenderer)
	{
		this.log('Removing media renderer for user' + this.userId, mediaRenderer);

		// A removal is addressed by the medium it names, and only a removal without a medium addresses
		// the kind itself -- which is how #resetPeer clears a leaving peer of every kind at once.
		const index = this.mediaRenderers.findIndex((el) => el.kind === mediaRenderer.kind);
		const media = getRendererMedia(mediaRenderer);
		if (media && index >= 0 && getRendererMedia(this.mediaRenderers[index]) !== media)
		{
			this.log(`Media renderer of kind ${mediaRenderer.kind} holds another medium, keeping it`);

			return;
		}

		if (index >= 0)
		{
			this.mediaRenderers.splice(index, 1);
		}
		this.callbacks.onMediaRemoved({
			userId: this.userId,
			kind: mediaRenderer.kind,
			mediaRenderer: mediaRenderer
		});
		this.updateCalculatedState();
	}

	calculateState()
	{
		if (this.reconnecting)
		{
			return UserState.Connecting;
		}

		if (this.participant)
		{
			return UserState.Connected;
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
	}

	updateCalculatedState()
	{
		const calculatedState = this.calculateState();

		if (this.calculatedState !== calculatedState)
		{
			this.callbacks.onStateChanged({
				userId: this.userId,
				state: calculatedState,
				previousState: this.calculatedState,
				direction: this.direction,
			});
			this.calculatedState = calculatedState;
		}
	}

	isParticipating()
	{
		return ((this.calling || this.ready || this.participant) && !this.declined);
	}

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
		this.callingTimeout = setTimeout(() => this.onInviteTimeout(true), this.call.getPeerInvitePeriod(this.userId));
		this.updateCalculatedState();
	}

	/**
	 * The server refused the invite request itself, so the peer was never called: it goes back to
	 * where it stood before the invite. `onInviteTimeout()` is the other half of this pair and does
	 * not fit here - it reports the invited user as unavailable, which nobody asked about.
	 */
	onInviteRejected()
	{
		clearTimeout(this.callingTimeout);
		this.calling = false;
		this.inviteTimeout = false;
		this.updateCalculatedState();
	}

	onInviteTimeout(internal)
	{
		clearTimeout(this.callingTimeout);
		if (!(this.calling))
		{
			return;
		}
		this.calling = false;
		this.inviteTimeout = true;
		if (internal)
		{
			this.callbacks.onInviteTimeout({
				userId: this.userId
			});
		}
		this.updateCalculatedState();
	}

	log()
	{
		this.call.log.apply(this.call, arguments);
	}

	destroy()
	{
		if (this.stream)
		{
			Util.sendLog({ description: 'Stop peer media stream' });
			Util.stopMediaStream(this.stream);
			this.stream = null;
		}

		this.callbacks.onStateChanged = BX.DoNothing;
		this.callbacks.onInviteTimeout = BX.DoNothing;
		this.callbacks.onMediaReceived = BX.DoNothing;
		this.callbacks.onMediaRemoved = BX.DoNothing;

		clearTimeout(this.callingTimeout);
		this.callingTimeout = null;
	}
}

const transformVoxStats = function (s, CallApi)
{
	let result = {
		connection: s.connection,
		outboundAudio: [],
		outboundVideo: [],
		inboundAudio: [],
		inboundVideo: [],
	}

	let endpoints = {};
	if (CallApi.getEndpoints)
	{
		CallApi.getEndpoints().forEach(endpoint => endpoints[endpoint.id] = endpoint)
	}

	if (!result.connection.timestamp)
	{
		result.connection.timestamp = Date.now();
	}
	for (let trackId in s.outbound)
	{
		if (!s.outbound.hasOwnProperty(trackId))
		{
			continue;
		}
		const statGroup = s.outbound[trackId];
		for (let i = 0; i < statGroup.length; i++)
		{
			let stat = statGroup[i];
			stat.trackId = trackId;
			if ('audioLevel' in stat)
			{
				result.outboundAudio.push(stat)
			}
			else
			{
				result.outboundVideo.push(stat)
			}
		}
	}
	for (let trackId in s.inbound)
	{
		if (!s.inbound.hasOwnProperty(trackId))
		{
			continue;
		}
		let stat = s.inbound[trackId];
		if (!('endpoint' in stat))
		{
			continue;
		}
		stat.trackId = trackId;
		if ('audioLevel' in stat)
		{
			result.inboundAudio.push(stat)
		}
		else
		{
			if (endpoints[stat.endpoint])
			{
				let videoRenderer = endpoints[stat.endpoint].mediaRenderers.find(r => r.id == stat.trackId)
				if (videoRenderer && videoRenderer.element)
				{
					stat.actualHeight = videoRenderer.element.videoHeight;
					stat.actualWidth = videoRenderer.element.videoWidth;
				}
			}

			result.inboundVideo.push(stat)
		}
	}
	return result;

}

import {Type} from 'main.core';

import {AbstractCall} from './abstract_call';
import { EndpointDirection, UserState, Quality, UserMnemonic, CallEvent, CallState, CallType, Provider, createReactionEnvelope, parseReactionEnvelope } from './types';
import { getLegacy } from './engine-registry';
import { CALL_STATE, MediaStreamsKinds } from '../call_api.js';
import { CallLegacy } from '../call-api-legacy.js';
import { MediaRenderer } from '../view/media-renderer';
import {SimpleVAD} from './simple_vad'
import { CameraStateReason, Hardware } from '../call_hardware';
import Util from '../util'

import {Event} from 'main.core';
import { CallCommonRecordState } from '../call_common_record';
import { CallStreamManager } from '../media-stream-manager';
import { ReconnectTarget } from 'call.lib.reconnect-history';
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
	invite: 'call.CallManager.invite',
	answer: 'call.CallManager.answer',
	decline: 'call.CallManager.decline',
	hangup: 'call.CallManager.hangup',
	ping: 'call.CallManager.ping',
	finish: 'call.CallManager.finish',
};

const pullEvents = {
	ping: 'Call::ping',
	answer: 'Call::answer',
	hangup: 'Call::hangup',
	userInviteTimeout: 'Call::userInviteTimeout',
	repeatAnswer: 'Call::repeatAnswer',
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
	showUsers: 'Call::showUsers',
	showAll: 'Call::showAll',
	hideAll: 'Call::hideAll',
};

const scenarioEvents = {
	viewerJoined: 'Call::viewerJoined',
	viewerLeft: 'Call::viewerLeft',
};

// `SenderType.Client` of the pull client: the mark pull puts on a message another client sent
// through `PullClient.sendMessage`. A decision of the server never carries it. Declared here
// rather than imported, because call.core does not depend on the pull extension.
const PULL_SENDER_TYPE_CLIENT = 1;

const BitrixCallEvent = {
	onCallConference: 'BitrixCall::onCallConference'
};

const pingPeriod = 5000;
const backendPingPeriod = 25000;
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

export class BitrixCallLegacy extends AbstractCall
{
	static Event = BitrixCallEvent
	peers: { [key: number]: Peer }
	localVAD: ?SimpleVAD
	// The reconnect event is sent by the reconnectionEventCount setter, which sees no reason of its own.
	#reconnectionReason: ?string = null;
	#reconnectionReasonInfo: ?string = null;

	// ALG-01 state. It belongs to this connection and dies with it: the counter and the timer are
	// dropped in destroy(), and every connection point starts a new incident.
	#cameraRecoveryAttempt = 0;
	#cameraRecoveryNotified = false;
	#cameraRecoveryTimeout = null;
	// A recovery attempt reaches setVideoEnabled as a User change, exactly like the button does. This
	// marks the synchronous window of the attempt so its own event does not reset the series it belongs to.
	#cameraRecoveryInProgress = false;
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
	#screenSharedAt = null;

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
		this.joinedElsewhere = false;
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

		window.addEventListener("unload", this.#onWindowUnload);

		this.initPeers();

		this.pingUsersInterval = setInterval(this.pingUsers.bind(this), pingPeriod);
		this.pingBackendInterval = setInterval(this.pingBackend.bind(this), backendPingPeriod);

		this.lastPingReceivedTimeout = null;
		this.lastSelfPingReceivedTimeout = null;

		this.reinviteTimeout = null;

		this._reconnectionEventCount = 0;

		this.pullEventHandlers = {
			'Call::answer': this.#onPullEventAnswer,
			'Call::hangup': this.#onPullEventHangup,
			'Call::usersJoined': this.#onPullEventUsersJoined,
			'Call::usersInvited': this.#onPullEventUsersInvited,
			'Call::userInviteTimeout': this.#onPullEventUserInviteTimeout,
			'Call::ping': this.#onPullEventPing,
			'Call::finish': this.#onPullEventFinish,
			'Call::repeatAnswer': this.#onPullEventRepeatAnswer,
			'Call::switchTrackRecordStatus': this.#onPullEventSwitchTrackRecordStatus,
		};

		this._isCopilotActive = config.isCopilotActive;
		this._isCopilotFeaturesEnabled = true;
		this._isRecordWhenCopilotActivePopupAlreadyShow = false;
		this._isBoostExpired = false;
	};

	get provider()
	{
		return Provider.Bitrix;
	}

	get screenShared()
	{
		return this._screenShared;
	}

	get isCopilotActive()
	{
		return this._isCopilotActive;
	}

	set isCopilotActive(isCopilotActive)
	{
		if (isCopilotActive !== this._isCopilotActive)
		{
			this._isCopilotActive = isCopilotActive;
		}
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

	get isRecordWhenCopilotActivePopupAlreadyShow()
	{
		return this._isRecordWhenCopilotActivePopupAlreadyShow;
	}

	set isRecordWhenCopilotActivePopupAlreadyShow(isRecordWhenCopilotActivePopupAlreadyShow)
	{
		if (isRecordWhenCopilotActivePopupAlreadyShow !== this._isRecordWhenCopilotActivePopupAlreadyShow)
		{
			this._isRecordWhenCopilotActivePopupAlreadyShow = isRecordWhenCopilotActivePopupAlreadyShow;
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
		if (this._reconnectionEventCount === 0 && newValue > 0)
		{
			this.runCallback(CallEvent.onReconnecting, {
				reconnectionEventCount: newValue,
				reconnectionReason: this.#reconnectionReason,
				reconnectionReasonInfo: this.#reconnectionReasonInfo,
				reconnectionTarget: ReconnectTarget.MediaServer,
			});
		}
		if (newValue === 0)
		{
			this.runCallback(CallEvent.onReconnected);
		}
		this._reconnectionEventCount = newValue;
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

	pingUsers()
	{
		if (this.ready)
		{
			const users = this.users.concat(this.userId);
			this.signaling.sendPingToUsers({userId: users}, true);
		}
	};

	pingBackend()
	{
		if (this.ready)
		{
			this.signaling.sendPingToBackend();
		}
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

	setMuted = (event) =>
	{
		if (this.muted === event.data.isMicrophoneMuted)
		{
			return;
		}

		this.muted = event.data.isMicrophoneMuted;

		if (this.CallApi)
		{
			this.#logMicrophoneStateChanged(event.data);

			if (!event.data.calledProgrammatically)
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
				this.CallApi.enableVideo({ calledFrom: 'setVideoEnabled' });
			}
			else
			{
				if (this.localVideoShown)
				{
					this.localVideoShown = false;
					this.CallApi.disableVideo({ calledFrom: 'setVideoEnabled' });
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

		this.log(`[camera] engine=classic, source=${source}, reason=${reason ?? 'unknown'}, fact=${fact}, intent=${intent}, api=legacy`);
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
		];

		return recordedByInitiator.some(({ source, reason }) => source === trace?.source && reason === trace?.reason);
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
		this.log(`[camera] engine=classic, source=${source}, recoveryAttempt=${this.#cameraRecoveryAttempt}`);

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
		this.cameraId = cameraId;

		if (this.CallApi)
		{
			if (!cameraId)
			{
				this.#onBeforeLocalMediaRendererRemoved(MediaStreamsKinds.Camera);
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

		this.microphoneId = microphoneId;

		if (this.CallApi)
		{
			if (!microphoneId)
			{
				this.#onBeforeLocalMediaRendererRemoved(MediaStreamsKinds.Microphone);
				return;
			}

			this.#setPublishingState(MediaStreamsKinds.Microphone, true);
			this.#onEndpointVoiceEnd({ userId: this.userId });

			this.CallApi.switchActiveAudioDevice(this.microphoneId)
				.then(() => {
					const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Microphone);
					this.#onMicAccessResult({
						result: true,
						stream: new MediaStream([track]),
					});
				})
				.catch((error) => {
					this.log(error);
					console.error(error);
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
		console.error(error);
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

	requestFloor(requestActive)
	{
		if (this.floorRequestActive === requestActive)
		{
			return;
		}
		this.floorRequestActive = requestActive;
		this.CallApi.raiseHand(requestActive);
	};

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
		if (!this.CallApi)
		{
			return;
		}

		this.waitingLocalScreenShare = true;
		this.runCallback(CallEvent.onUserScreenState, {
			userId: this.userId,
			screenState: true,
		});

		this.CallApi.startScreenShare();
	};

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
	inviteUsers(config: { users: number[], show?: boolean, manualInvite?: boolean } = {}): Promise
	{
		if (!this.ready)
		{
			// The classic scheme has no join preparation, so the episode is signed here, before its
			// first signal. An invite in the middle of a call opens no episode and keeps the value.
			this.rotateInstanceId(Util.getUuidv4());
		}

		this.beginParticipation();
		let users = Type.isArray(config.users) ? config.users : this.users;

		// The fatal handler is bound to the attach alone: a `.catch` closing the whole chain would
		// take a refused invite request into the fatal path as well.
		return this.attachToConference().then(
			() => this.#sendInvite(users, config),
			(error) => this.#onFatalError(error),
		);
	};

	#sendInvite(users, config)
	{
		this.signaling.sendPingToUsers({userId: users});

		if (users.length === 0)
		{
			return this.#finishInvite(users);
		}

		// The chain is entered through a native promise: the signaling of this engine answers with
		// `BX.Promise`, which keeps neither the outcome nor the settling to a chain built on it.
		return Promise.resolve(this.signaling.inviteUsers({
			userIds: users,
			video: Hardware.isCameraOn ? 'Y' : 'N',
			show: config.show === true ? 'Y' : 'N',
			manualInvite: config.manualInvite === true ? 'Y' : 'N',
			inviteGenerationId: this.startInviteGeneration(),
		}))
			.then(
				() => this.#finishInvite(users),
				(error) => this.#onInviteRejected(error),
			)
		;
	}

	/**
	 * Everything past the answer of the server belongs to the fatal path of the call, not to the
	 * refusal of the request: the caller must not read a call that half assembled itself as a server
	 * that turned the invite down.
	 */
	#finishInvite(users)
	{
		try
		{
			this.#onUsersInvited(users);
		}
		catch (error)
		{
			this.#onFatalError(error);
		}
	}

	#onUsersInvited(users)
	{
		this.state = CallState.Connected;
		this.runCallback(CallEvent.onJoin, {
			local: true
		});
		for (let i = 0; i < users.length; i++)
		{
			const userId = parseInt(users[i]);
			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}
			if (!this.peers[userId])
			{
				this.peers[userId] = this.createPeer(userId);

				if (this.type === CallType.Instant)
				{
					this.runCallback(CallEvent.onUserInvited, {
						userId: userId
					});
				}
			}
			if (this.type === CallType.Instant)
			{
				this.peers[userId].onInvited();
				this.scheduleRepeatInvite();
			}
		}
	}

	/**
	 * The server refused the request: no repeat is planned and the refusal is passed on - the caller
	 * decides what to show. The peers are left as they stand. On the first invite there is nothing
	 * to roll back, as they are created only once the server has accepted it; on a repeated one
	 * they are already being called, and a peer of this engine dropped back to Idle takes
	 * `#onPeerStateChanged` into `hangup()` as soon as nobody else is participating - which would
	 * end the very call the refusal must leave alone.
	 */
	#onInviteRejected(error)
	{
		this.log('Invite request refused', error);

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
			userIds: usersToRepeatInvite,
			video: Hardware.isCameraOn ? 'Y' : 'N',
			repeated: 'Y',
			inviteGenerationId: this.getInviteGenerationId(),
		}

		return Promise.resolve(this.signaling.inviteUsers(inviteParams))
			.then(
				() => this.scheduleRepeatInvite(),
				(error) => this.#onInviteRejected(error),
			)
		;
	};

	/**
	 * @param {Object} config
	 * @param {bool?} [config.useVideo]
	 * @param {bool?} [config.joinAsViewer]
	 */
	answer(config = {})
	{
		if (!this.ready)
		{
			this.rotateInstanceId(Util.getUuidv4());
		}

		this.beginParticipation();
		const joinAsViewer = config.joinAsViewer === true;
		this.videoEnabled = Hardware.isCameraOn;
		this.muted = Hardware.isMicrophoneMuted;

		clearTimeout(this.lastSelfPingReceivedTimeout);

		if (!joinAsViewer)
		{
			this._outgoingAnswer = this.signaling.sendAnswer();
		}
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
			callId: this.id,
			callInstanceId: this.instanceId,
		};
		if (code)
		{
			data.code = code
		}

		getLegacy().getRestClient().callMethod(ajaxActions.decline, data);
	};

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
		this.runCallback(CallEvent.onLeave, {local: true});

		//clone users and append current user id to send event to all participants of the call
		data.userId = this.users.slice(0).concat(this.userId);
		if (this._outgoingAnswer && !finishCall)
		{
			this._outgoingAnswer.then(() => this.signaling.sendHangup(data));
		}
		else if (finishCall)
		{
			this.signaling.sendFinish(data);
		}
		else if (reason !== 'SIGNALING_DUPLICATE_PARTICIPANT')
		{
			this.signaling.sendHangup(data)
		}

		if (reason !== 'SIGNALING_DUPLICATE_PARTICIPANT') {
			// for future reconnections
			this.reinitPeers();
		}

		this.#logScreenShareStopped(MediaReason.Hangup);
		if (this.CallApi)
		{
			this.CallApi._replaceVideoSharing = false;
			this.CallApi.hangup();
			this.#releaseMediaLogSink();
			MediaLog.releaseContext(this.uuid);
			this.CallApi = null;
		}
		else
		{
			this.log("Tried to hangup, but this.CallApi points nowhere");
			console.error("Tried to hangup, but this.CallApi points nowhere");
		}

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
				this.CallApi = new CallLegacy(this.userId);

				this.#resetCameraPublishingState();

				/*if (Hardware.isCameraOn) // transfered to #onCallConnected
				{
					this.localVideoShown = true;
				}*/

				this.joinedAsViewer = joinAsViewer;

				if (!this.CallApi)
				{
					this.log("Error: could not create Bitrix call");
					return reject({code: "BITRIX_NO_CALL"});
				}

				this.runCallback(BitrixCallEvent.onCallConference, {
					call: this
				});

				this.bindCallEvents();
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
					roomId: this.id,
					userId: this.userId,
					isLegacy: true,
					endpoint: this.connectionData.endpoint,
					jwt: this.connectionData.jwt,
					videoBitrate: 1000000,
					videoSimulcast: true,
					audioDeviceId: this.microphoneId,
					videoDeviceId: this.cameraId,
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

		// A decision, and it runs before the intent is reconciled below: a camera the room put out must not
		// be brought back by the recovery.
		if (Util.isDisableCameraNewJoinedUsersFeatureEnabled() && this.CallApi.remoteParticipantsCount >= MAX_USERS_WITH_VIDEO) // task-596223
		{
			if (Hardware.isCameraOn)
			{
				MediaLog.write({
					event: MediaLogEvent.CameraForcedOff,
					level: MediaLogLevel.Warning,
					kind: MediaKind.Camera,
					source: MediaSource.Join,
					reason: MediaReason.MaxVideoUsers,
					maxUsersWithVideo: MAX_USERS_WITH_VIDEO,
					remoteParticipantsCount: this.CallApi.remoteParticipantsCount,
				});
			}
			Hardware.setIsCameraOn({
				isCameraOn: false,
				reason: CameraStateReason.Policy,
				trace: { source: MediaSource.Join, reason: MediaReason.MaxVideoUsers },
			});
		}

		this.CallApi.on('Failed', this.#onCallDisconnected);

		this.signaling.sendMicrophoneState(!Hardware.isMicrophoneMuted);
		this.signaling.sendCameraState(Hardware.isCameraOn);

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
	};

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
			engine: 'legacy',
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
		this.CallApi.on('GetUserMediaSuccess', this.#onGetUserMediaSuccess.bind(this));
		this.CallApi.on('GetUserMediaFailed', this.#onGetUserMediaFailed);
		this.CallApi.on('RemoteMediaAvailable', this.#onRemoteMediaAvailable);
		this.CallApi.on('RemoteMediaUnavailable', this.#onRemoteMediaUnavailable);
		this.CallApi.on('RemoteMediaAdded', this.#onRemoteMediaAdded);
		this.CallApi.on('RemoteMediaRemoved', this.#onRemoteMediaRemoved);
		this.CallApi.on('RemoteMediaMuted', this.#onRemoteMediaMuteToggled);
		this.CallApi.on('RemoteMediaUnmuted', this.#onRemoteMediaMuteToggled);
		this.CallApi.on('ParticipantJoined', this.#onParticipantJoined);
		this.CallApi.on('ParticipantStateUpdated', () => console.log('handleParticipantStateUpdated'));
		this.CallApi.on('ParticipantLeaved', this.#onParticipantLeaved);
		this.CallApi.on('MessageReceived', this.#onCallMessageReceived);
		this.CallApi.on('HandRaised', this.#onCallHandRaised);
		this.CallApi.on('VoiceStarted', this.#onEndpointVoiceStart);
		this.CallApi.on('AllParticipantsAudioMuted', this.#onAllParticipantsAudioMuted);
		this.CallApi.on('AllParticipantsVideoMuted', this.#onAllParticipantsVideoMuted);
		this.CallApi.on('AllParticipantsScreenshareMuted', this.#onAllParticipantsScreenshareMuted);
		this.CallApi.on('YouMuteAllParticipants', this.#onYouMuteAllParticipants);
		this.CallApi.on('RoomSettingsChanged', this.#onRoomSettingsChanged);
		this.CallApi.on('UserPermissionsChanged', this.#onUserPermissionsChanged);
		this.CallApi.on('UserRoleChanged', this.#onUserRoleChanged);
		this.CallApi.on('ParticipantMuted', this.#onParticipantMuted);
		this.CallApi.on('VoiceEnded', this.#onEndpointVoiceEnd);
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
			this.CallApi.on('ParticipantLeaved', BX.DoNothing);
			this.CallApi.on('MessageReceived', BX.DoNothing);
			this.CallApi.on('HandRaised', BX.DoNothing);
			this.CallApi.on('AllParticipantsAudioMuted', BX.DoNothing);
			this.CallApi.on('AllParticipantsVideoMuted', BX.DoNothing);
			this.CallApi.on('AllParticipantsScreenshareMuted', BX.DoNothing);
			this.CallApi.on('YouMuteAllParticipants', BX.DoNothing);
			this.CallApi.on('RoomSettingsChanged', BX.DoNothing);
			this.CallApi.on('UserPermissionsChanged', BX.DoNothing);
			this.CallApi.on('ParticipantMuted', BX.DoNothing);
			this.CallApi.on('VoiceStarted', BX.DoNothing);
			this.CallApi.on('VoiceEnded', BX.DoNothing);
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
	 * Adds new users to call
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
			this.runCallback(CallEvent.onUserInvited, {
				userId: userId
			});
		}
	};

	/**
	 * Adds users, invited by you or someone else
	 * @param {Number[]} users
	 */
	addInvitedUsers(users, show)
	{
		for (let i = 0; i < users.length; i++)
		{
			const userId = Number(users[i]);
			if (userId == this.userId)
			{
				continue;
			}

			if (!this.peers[userId])
			{
				this.peers[userId] = this.createPeer(userId);
				this.runCallback(CallEvent.onUserInvited, {
					userId: userId
				});
			}

			if (this.type === CallType.Instant && this.peers[userId].calculatedState !== UserState.Calling)
			{
				this.peers[userId].onInvited(show);
			}

			if (!this.users.includes(userId))
			{
				this.users.push(userId);
			}
		}
	};

	toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle = false)
	{
		if (this.CallApi)
		{
			this.CallApi.toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle);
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
				this.hangup();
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

		if (!this.peers[senderId])
		{
			this.peers[senderId] = this.createPeer(senderId);
			this.runCallback(CallEvent.onUserInvited, {
				userId: senderId
			});
		}

		if (!this.users.includes(senderId))
		{
			this.users.push(senderId);
		}

		this.peers[senderId].setReady(true);
	};

	__onPullEventAnswerSelf(params)
	{
		// The echo of our own answer, from this episode or from one we have already left, is not
		// an answer from another device.
		if (this.isOwnInstanceId(params.callInstanceId))
		{
			return;
		}

		// call was answered elsewhere
		this.joinedElsewhere = true;
		this.runCallback(CallEvent.onJoin, {
			local: false
		});
	};

	#onPullEventHangup = (params, extra) =>
	{
		const senderId = Number(params.senderId);

		// Handled before the peer registry: it is built without the current user
		// (abstract_call.js), so an event about ourselves would fall through it and never come
		// back.
		if (this.userId === senderId)
		{
			this.#onPullEventHangupSelf(params.callInstanceId, extra);

			return;
		}

		if (!this.peers[senderId])
		{
			return;
		}

		Util.sendLog({'description': 'GOT A #onPullEventHangup from user', 'pullEvent': '#onPullEventHangup', params: params});

		this.peers[senderId].participant = null;
		this.peers[senderId].setReady(false);

		if (params.code == 603)
		{
			this.peers[senderId].setDeclined(true);
		}
		else if (params.code == 486)
		{
			this.peers[senderId].setBusy(true);
			console.error("user " + senderId + " is busy");
		}

		if (this.ready && this.type == CallType.Instant && !this.isAnyoneParticipating())
		{
			this.hangup();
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

		// Only the decision to throw out an active session of ours is the server's alone. This
		// engine is fed by client-sent pull events as well (`onPullClientEvent-im` in
		// engine_legacy.js), and a leaving client does publish `Call::hangup` itself when pull
		// publishing is on (@see sendHangup) - addressed to the other participants and to its own
		// other sessions, which is what the branches above live on. Here, though, a client-sent
		// copy could only be a forged one: any participant can address us an event carrying our own
		// id and knock us out of a call we are in.
		if (extra?.sender?.type === PULL_SENDER_TYPE_CLIENT)
		{
			this.log('Ignored a client-sent Call::hangup addressed to this active session');

			return;
		}

		if (this.isOlderThanCurrentParticipation(extra))
		{
			return;
		}

		// The server evicted this session: leave through the regular disconnect scenario, which
		// resets `ready` - making repeated copies of the event idempotent - and reports the leave
		// upwards. Its other callers are CallApi's own 'Disconnected' and 'Failed', where the link
		// is already gone, so it takes the transport down only when the transport itself reported
		// `leaveInformation`. Here the link is alive and has to be released explicitly.
		this.#releaseMediaTransport();
		this.#onCallDisconnected();
	}

	/**
	 * Drops the transport on an eviction without the leave signaling: the server has already told
	 * the others, and a live `CallApi` could reconnect into the call this client was thrown out of.
	 */
	#releaseMediaTransport()
	{
		this.removeCallEvents();

		if (this.CallApi)
		{
			this.CallApi.hangup();
			this.#releaseMediaLogSink();
			MediaLog.releaseContext(this.uuid);
			this.CallApi = null;
		}

		// A local surface the object would carry into its next use: `localVideoShown` is reset by
		// `#onCallDisconnected()` right after us, this one is not.
		this.floorRequestActive = false;
	}

	#onPullEventUsersJoined = (params) =>
	{
		this.log('__onPullEventUsersJoined', params);
		const users = params.users;

		this.addJoinedUsers(users);
	};

	#onPullEventUsersInvited = (params) =>
	{
		this.log('__onPullEventUsersInvited', params);
		const users = params.users;
		const show = params.show;

		if (this.type === CallType.Instant)
		{
			this.addInvitedUsers(users, show);
		}
	};

	#onPullEventUserInviteTimeout = (params) =>
	{
		this.log('__onPullEventUserInviteTimeout', params);
		const failedUserId = params.failedUserId;

		if (this.peers[failedUserId])
		{
			this.peers[failedUserId].onInviteTimeout(false);
		}
	};

	#onPullEventPing = (params) =>
	{
		// An episode of ours that has already ended pings no less than the current one: its echo
		// is not an entry somewhere else. A ping that names no episode at all is left to the
		// sender check below, the way it was before.
		if (params.callInstanceId && this.isOwnInstanceId(params.callInstanceId))
		{
			// ignore self ping
			return;
		}

		const senderId = Number(params.senderId);

		if (senderId == this.userId)
		{
			if (!this.joinedElsewhere)
			{
				this.runCallback(CallEvent.onJoin, {
					local: false
				});
				this.joinedElsewhere = true;
			}
			clearTimeout(this.lastSelfPingReceivedTimeout);
			this.lastSelfPingReceivedTimeout = setTimeout(this.#onNoSelfPingsReceived, pingPeriod * 2.1);
		}
		clearTimeout(this.lastPingReceivedTimeout);
		this.lastPingReceivedTimeout = setTimeout(this.#onNoPingsReceived, pingPeriod * 2.1);
		if (this.peers[senderId])
		{
			this.peers[senderId].setReady(true);
		}
	};

	#onNoPingsReceived = () =>
	{
		if (!this.ready)
		{
			this.destroy();
		}
	};

	#onNoSelfPingsReceived = () =>
	{
		this.runCallback(CallEvent.onLeave, {
			local: false
		});
		this.joinedElsewhere = false;
	};

	#onPullEventFinish = () =>
	{
		this.destroy();
	};

	#onPullEventRepeatAnswer = () =>
	{
		if (this.ready)
		{
			this.signaling.sendAnswer({userId: this.userId}, true);
		}
	}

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
		}
	};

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
			this.log(`[camera] engine=classic, source=getUserMediaFailed, recoveryAttempt=${this.#cameraRecoveryAttempt}, error=${data.error?.name ?? 'unknown'}, notification=skipped`);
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
	}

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
	}

	#onRemoteMediaAdded = (p, t) =>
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

		switch (t.source)
		{
			case MediaStreamsKinds.Camera:
				this.runCallback(CallEvent.onUserCameraState, {
					userId: p.userId,
					cameraState: !p.isMutedVideo
				});
				break;

			case MediaStreamsKinds.Microphone:
				this.runCallback(CallEvent.onUserMicrophoneState, {
					userId: p.userId,
					microphoneState: !p.isMutedAudio
				});
				break;
		}

		console.log(`[RemoteMediaAdded]: UserId: ${p.userId}, source: ${kind}`)
	};

	#onRemoteMediaRemoved = (p, t) =>
	{
		const kind = Util.MediaKind[t.source];
		if (!kind)
		{
			this.log(`Wrong kind for mediaRenderer: ${t.source}`);
			return;
		}

		if (kind === 'audio')
		{
			if (this.vads[p.userId])
			{
				this.vads[p.userId].destroy();
				delete this.vads[p.userId];
			}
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
			peer.removeMediaRenderer(e.mediaRenderer);
		}

		if (t.source === MediaStreamsKinds.Camera)
		{
			this.runCallback(CallEvent.onUserCameraState, {
				userId: p.userId,
				cameraState: false
			});
		}

		console.log(`[RemoteMediaRemoved]: UserId: ${p.userId}, source: ${kind}`)
	};

	#onRemoteMediaMuteToggled = (p, t) =>
	{
		if (t.source === MediaStreamsKinds.Microphone)
		{
			const vad = this.vads[p.userId];
			if (vad && p.isMutedAudio)
			{
				vad.pause();
			}
			else if (vad && !p.isMutedAudio)
			{
				vad.resume();
			}

			this.runCallback(CallEvent.onUserMicrophoneState, {
				userId: p.userId,
				microphoneState: !p.isMutedAudio
			});
		}
	}

	#onParticipantJoined = (p) =>
	{
		const peer = this.peers[p.userId];
		if (peer)
		{
			if (!p.audioEnabled || p.isMutedAudio)
			{
				this.runCallback(CallEvent.onUserMicrophoneState, {
					userId: p.userId,
					microphoneState: false
				});
			}

			if (!p.videoEnabled || p.isMutedVideo)
			{
				this.runCallback(CallEvent.onUserCameraState, {
					userId: p.userId,
					cameraState: false
				});
			}

			if (p.isHandRaised)
			{
				this.runCallback(CallEvent.onUserFloorRequest, {
					userId: p.userId,
					requestActive: p.isHandRaised
				})
			}

			peer.participant = p;
			peer.setReady(true);

			if (this.commonRecordState.state !== CallCommonRecordState.Stopped
				&& this.commonRecordState.userId === this.userId)
			{
				this.signaling.sendLocalRecordState(this.userId, this.commonRecordState);
			}
		}
	};

	#onParticipantLeaved = (p) =>
	{
		const peer = this.peers[p.userId];
		if (peer)
		{
			peer.participant = null;
			for (let type in MediaStreamsKinds)
			{
				const source = MediaStreamsKinds[type];
				const kind = Util.MediaKind[source];
				const e = {
					mediaRenderer: new MediaRenderer({
						kind,
					}),
				};
				peer.removeMediaRenderer(e.mediaRenderer);
			}
			peer.updateCalculatedState();
		}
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
			}
		}
	};

	#onCallReconnecting = (params): void => {
		this.isReconnecting = true;

		const data = Type.isObject(params) ? params : {};
		this.#reconnectionReason = data.reconnectionReason ?? null;
		this.#reconnectionReasonInfo = data.reconnectionReasonInfo ?? null;
		this.reconnectHistory.startEntry({
			target: ReconnectTarget.MediaServer,
			reason: this.#reconnectionReason,
		});

		if (this.reconnectionEventCount++)
		{
			return;
		}

		for (let userId in this.peers)
		{
			if (userId !== this.userId && this.peers.hasOwnProperty(userId) && this.peers[userId].calculatedState === UserState.Connected)
			{
				for (let type in MediaStreamsKinds)
				{
					const source = MediaStreamsKinds[type];
					const kind = Util.MediaKind[source];
					const e = {
						mediaRenderer: new MediaRenderer({
							kind,
						}),
					};
					this.peers[userId].removeMediaRenderer(e.mediaRenderer);
				}
			}
		}
	}

	#onCallReconnected = (): void => {
		this.isReconnecting = false;
		this.reconnectionEventCount = 0;
		this.reconnectHistory.updateLastEntry({ target: ReconnectTarget.MediaServer, isSuccessful: true });
		this.log("Call reconnected");
		this.sendTelemetryEvent("reconnect");
		this.localUserState = UserState.Connected;

		this.signaling.sendMicrophoneState(!Hardware.isMicrophoneMuted);
		if (!this.CallApi.isAudioPublished())
		{
			this.#setPublishingState(MediaStreamsKinds.Microphone, true);
		}
		this.CallApi.enableAudio({ calledFrom: 'onCallReconnected', disabled: Hardware.isMicrophoneMuted });

		// A new connection is a new incident, and the attempt it carries is the reconciliation below.
		this.#resetRecovery();

		const cameraRecovered = this.recoverCameraByIntent('onCallReconnected');

		if (!cameraRecovered)
		{
			this.signaling.sendCameraState(Hardware.isCameraOn);

			if (Hardware.isCameraOn)
			{
				if (!this.CallApi.isVideoPublished())
				{
					this.#setPublishingState(MediaStreamsKinds.Camera, true);
				}
				this.CallApi.enableVideo({ calledFrom: 'onCallReconnected' });
			}
		}

		if (this.screenShared || this.waitingLocalScreenShare)
		{
			this.CallApi.startScreenShare();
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

		if (this.ready && leaveInformation) {
			this.hangup(leaveInformation.code, leaveInformation.reason)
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
		this.runCallback(CallEvent.onLeave, {
			local: true
		});
	};

	#onWindowUnload = () =>
	{
		if (this.ready && this.CallApi)
		{
			this.signaling.sendHangup({
				userId: this.users
			});
		}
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
				source: event.source,
			}
		);
	}

	// Forward server-requested QoS notification trigger to the controller.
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
			this.runCallback(CallEvent.onUserCameraState, {
				userId: message.senderId,
				cameraState: message.cameraState === "Y"
			});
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
				commonRecordState: message.commonRecordState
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

	#onEndpointVoiceEnd = (p) =>
	{
		this.runCallback(CallEvent.onUserVoiceStopped, {
			userId: p.userId,
		});
	}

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

	destroy()
	{
		this.endParticipation();
		this.joinedAsViewer = false;
		this.localVideoShown = false;
		this.floorRequestActive = false;

		// The series belongs to this connection: nothing may fire after it is torn down.
		this.#resetRecovery();
		if (this.CallApi)
		{
			this.removeCallEvents();
			this.unsubscribeHardwareChanges();
			this.CallApi.hangup();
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

		clearTimeout(this.lastPingReceivedTimeout);
		clearTimeout(this.lastSelfPingReceivedTimeout);
		clearInterval(this.pingUsersInterval);
		clearInterval(this.pingBackendInterval);

		window.removeEventListener("unload", this.#onWindowUnload);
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

	sendAnswer(data, repeated)
	{
		if (repeated && getLegacy().getPullClient().isPublishingEnabled())
		{
			this.#sendPullEvent(pullEvents.answer, data);
		}
		else
		{
			return this.#runRestAction(ajaxActions.answer, data);
		}
	};

	sendHangup(data)
	{
		if (getLegacy().getPullClient().isPublishingEnabled())
		{
			this.#sendPullEvent(pullEvents.hangup, data);
			data.retransmit = false;
			this.#runRestAction(ajaxActions.hangup, data);
		}
		else
		{
			data.retransmit = true;
			this.#runRestAction(ajaxActions.hangup, data);
		}
	};

	sendFinish(data)
	{
		if (getLegacy().getPullClient().isPublishingEnabled())
		{
			this.#sendPullEvent(pullEvents.hangup, data);
			data.retransmit = false;
			this.#runRestAction(ajaxActions.finish, data);
		}
		else
		{
			data.retransmit = true;
			this.#runRestAction(ajaxActions.finish, data);
		}
	};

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

	sendLocalRecordState(userId, commonRecordState)
	{
		this.#sendMessage(clientEvents.commonRecordState, {
			senderId: userId,
			commonRecordState
		});
	};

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

	sendPingToUsers(data)
	{
		if (getLegacy().getPullClient().isPublishingEnabled())
		{
			this.#sendPullEvent(pullEvents.ping, data, 0);
		}
	};

	sendPingToBackend()
	{
		this.#runRestAction(ajaxActions.ping, {retransmit: false});
	};

	sendUserInviteTimeout(data)
	{
		if (getLegacy().getPullClient().isPublishingEnabled())
		{
			this.#sendPullEvent(pullEvents.userInviteTimeout, data, 0);
		}
	};

	#sendPullEvent(eventName, data, expiry)
	{
		expiry = expiry || 5;
		if (!data.userId)
		{
			throw new Error('userId is not found in data');
		}

		if (!Type.isArray(data.userId))
		{
			data.userId = [data.userId];
		}
		if (data.userId.length === 0)
		{
			// nobody to send, exit
			return;
		}

		data.callInstanceId = this.call.instanceId;
		data.senderId = this.call.userId;
		data.callId = this.call.id;
		data.requestId = Util.getUuidv4();

		this.call.log('Sending p2p signaling event ' + eventName + '; ' + JSON.stringify(data));
		getLegacy().getPullClient().sendMessage(data.userId, 'im', eventName, data, expiry);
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

		data.callId = this.call.id;
		data.callInstanceId = this.call.instanceId;
		data.requestId = Util.getUuidv4();
		return getLegacy().getRestClient().callMethod(signalName, data);
	};
}

class Peer
{
	calculatedState: string

	constructor(params)
	{
		this.userId = params.userId;
		this.call = params.call;

		this.ready = !!params.ready;
		this.calling = false;
		this.backgroundCalling = false;
		this.declined = false;
		this.busy = false;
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
		if (this.calling || this.backgroundCalling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
			this.backgroundCalling = false;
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
		if (this.calling || this.backgroundCalling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
			this.backgroundCalling = false;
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
		if (this.calling || this.backgroundCalling)
		{
			clearTimeout(this.callingTimeout);
			this.calling = false;
			this.backgroundCalling = false;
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

		this.mediaRenderers.push(mediaRenderer);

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

		let i
		this.mediaRenderers.forEach((el, index) => {
			if (el.kind === mediaRenderer.kind) {
				i = index;
			}
		})

		if (i >= 0)
		{
			this.mediaRenderers.splice(i, 1);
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
		return ((this.calling || this.backgroundCalling || this.ready || this.participant) && !this.declined);
	}

	onInvited(showUser = false)
	{
		this.ready = false;
		this.inviteTimeout = false;
		this.declined = false;
		if (showUser)
		{
			this.calling = true;
		}
		else
		{
			this.backgroundCalling = true;
		}

		if (this.callingTimeout)
		{
			clearTimeout(this.callingTimeout);
		}
		this.callingTimeout = setTimeout(() => this.onInviteTimeout(true), this.call.invitePeriod);
		this.updateCalculatedState();
	}

	onInviteTimeout(internal)
	{
		clearTimeout(this.callingTimeout);
		if (!(this.calling || this.backgroundCalling))
		{
			return;
		}
		this.calling = false;
		this.backgroundCalling = false;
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

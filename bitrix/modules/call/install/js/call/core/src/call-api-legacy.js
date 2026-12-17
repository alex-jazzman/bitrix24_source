// @flow
import { STREAM_QUALITY, LOCAL_STREAM_QUALITY_HEIGHT } from './stream_quality';
import { Event, Type } from 'main.core';

import Util from './util';
import { RoomType } from './engine/types';
import { Hardware } from './call_hardware';
import { CallStreamManager, STREAM_MANAGER_SUPERSEDED, STREAM_MANAGER_WITHHELD } from './media-stream-manager';
import { NetworkQualityEvaluator } from './network-quality-evaluator.js';
import { backgroundBlurService } from 'call.lib.background-blur';

import {
	ClientPlatform,
	ClientVersion,
	MediaStreamsKinds,
	CALL_STATE,
	VIDEO_QUEUE,
	AUDIO_QUEUE,
	MONITORING_METRICS,
	MONITORING_METRICS_PROMETHEUS,
	RecorderStatus,
	CloudRecordStatus,
	CloudRecordKind,
	JoinRequestFailedCodes,
	ConnectionType,
	CloseCode,
	CallApiEvent,
	LOG_LEVEL,
	MONITORING_EVENTS_NAME_LIST,
	ReconnectionReason,
} from './sdk/const';
import { createMessage } from './sdk/mappers';
import { JoinResponseError } from './sdk/errors';
import { Track } from './sdk/models';
import { calcBitrateSumFromArray, fillDefaultValueMonitoringMetrics, sendMonitoringData } from './sdk/helpers/monitoring';
import { isNoiseSuppressionInputTrackOff, buildMediaConstraints, getStreamQualityFromHeight } from './sdk/helpers/media';
import { selectAudioQueueOperation, isOwnInflightPublication, addBoundedInflightCid, isCurrentPublication, selectDisableAudioReconciliation } from './sdk/helpers/audio-queue';
import { deviceMismatch } from './sdk/helpers/device';
import { removeUdpFromSdp, addOpusInbandFec } from './sdk/helpers/sdp';
import { setAudioSenderParams, clampAudioBitrate, AUDIO_MAX_BITRATE } from './sdk/helpers/rtp';
import { isQoSEnabled } from './qos/qos-config';
import { QoSCollector, CONTRACT_REPORT_STATS_SIGNAL_KEY, CONTRACT_QOS_STATE_KEY, CONTRACT_QOS_STATE_FIELD_PARTICIPANT_ID, CONTRACT_QOS_STATE_FIELD_STATE, CONTRACT_QOS_STATE_FIELD_REASON, CONTRACT_QOS_STATE_FIELD_NOTIFY } from './qos/qos-collector';
import { QoSLocalDiagnostic } from './qos/qos-local-diagnostic';
import { QoSResolver, DEFAULT_RESOLVER_CONFIG } from './qos/qos-resolver';
import * as qosLogger from './qos/qos-logger';
import { isRepublishAllowed } from './utils/is-republish-allowed';
import { resolveRoomSender } from './utils/resolve-room-sender';
import {
	FORCED_REPUBLICATION_LIMIT,
	resolveSubscriptionFailedAction,
	SubscriptionFailedAction,
} from './utils/subscription-failed-policy';
import {
	MediaLog,
	MediaLogEvent,
	MediaLogLevel,
	MediaKind,
	MediaSource,
	MediaReason,
	BUFFER_LIMIT,
	isSystemDeniedCaptureError,
} from 'call.lib.media-log';

// Distinct result from getLocalAudio when the microphone capture was superseded by a newer request.
// Returned per-call so each caller reads the status of its own capture, never a shared instance field.
const GET_LOCAL_AUDIO_SUPERSEDED = Symbol('GetLocalAudioSuperseded');

// How long a single microphone capture may hold the device switch before the switch stops waiting for it.
const SWITCH_AUDIO_DEVICE_LOCK_TIMEOUT = 15000;

// How a switch of the video device ended for a published camera: production logs are searched by these lines.
const VIDEO_SWITCH_OUTCOME = Object.freeze({
	switched: 'switched',
	released: 'released',
	withheld: 'withheld',
});
const VIDEO_SWITCH_RESULT_LOG = Object.freeze({
	[VIDEO_SWITCH_OUTCOME.switched]: 'Switching a video device succeeded',
	[VIDEO_SWITCH_OUTCOME.released]: 'Switching a video device ended with the camera released: it is switched off',
	[VIDEO_SWITCH_OUTCOME.withheld]: 'Switching a video device ended without a camera: the effect could not start',
});
// The result the media log records for each outcome.
const VIDEO_SWITCH_RESULT = Object.freeze({
	[VIDEO_SWITCH_OUTCOME.switched]: 'succeeded',
	[VIDEO_SWITCH_OUTCOME.released]: 'released',
	[VIDEO_SWITCH_OUTCOME.withheld]: 'withheld',
});

// Why a track is being republished: production logs are read by this value to tell a recovery from a loop.
const REPUBLISH_REASON = Object.freeze({
	subscriptionFailed: 'subscriptionFailed',
	streamQuality: 'streamQuality',
	mediaServerSwitch: 'mediaServerSwitch',
	unknown: 'unknown',
});

// Track kinds accepted from outside: a SubscriptionFailed message carries the kind, and an unknown
// one must never reach the republication state - `__proto__` there would resolve to Object.prototype.
const KNOWN_MEDIA_STREAM_KINDS = Object.freeze(Object.values(MediaStreamsKinds));

function isKnownMediaStreamKind(mediaStreamKind): boolean
{
	return KNOWN_MEDIA_STREAM_KINDS.includes(mediaStreamKind);
}

// Kinds a republication can hand a track back for: exactly the ones getTrack has a branch of its own
// for. ScreenAudio has none - the sound of a shared screen comes with the capture of the screen - so a
// republication of it unpublishes the sound, gets no track and ends in #releaseStream, which releases
// the screen capture both kinds share and stops the video of the share with it. Keep this list and the
// branches of getTrack in step.
const REPUBLISHABLE_MEDIA_STREAM_KINDS = new Set([
	MediaStreamsKinds.Camera,
	MediaStreamsKinds.Microphone,
	MediaStreamsKinds.Screen,
]);

function isRepublishableMediaStreamKind(mediaStreamKind): boolean
{
	return REPUBLISHABLE_MEDIA_STREAM_KINDS.has(mediaStreamKind);
}

// Where the capture of a kind is kept. The sound of a shared screen belongs to the capture of the
// screen itself, so both screen kinds read the same slot.
const STREAM_SLOT_BY_KIND = Object.freeze({
	[MediaStreamsKinds.Camera]: 'cameraStream',
	[MediaStreamsKinds.Microphone]: 'microphoneStream',
	[MediaStreamsKinds.Screen]: 'screenStream',
	[MediaStreamsKinds.ScreenAudio]: 'screenStream',
});

// Why a source goes back on the wire after a republication window ended. Only the journal line depends on
// the reason: whether to publish at all is decided by the state of the source at that moment.
const RESTORE_REASON = Object.freeze({
	suppressedEnable: 'suppressedEnable',
	windowEnded: 'windowEnded',
	captureLeftUnpublished: 'captureLeftUnpublished',
});

const RESTORE_REASON_LOG = Object.freeze({
	[RESTORE_REASON.suppressedEnable]: Object.freeze({
		[MediaStreamsKinds.Microphone]: 'Applying the microphone enable a republication window suppressed',
		[MediaStreamsKinds.Camera]: 'Applying the camera enable a republication window suppressed',
	}),
	[RESTORE_REASON.windowEnded]: Object.freeze({
		[MediaStreamsKinds.Microphone]: 'Restoring the microphone publication a republication window left behind',
		[MediaStreamsKinds.Camera]: 'Restoring the camera publication a republication window left behind',
	}),
	[RESTORE_REASON.captureLeftUnpublished]: Object.freeze({
		[MediaStreamsKinds.Microphone]: 'Publishing the microphone capture a republication left unpublished in its slot',
		[MediaStreamsKinds.Camera]: 'Publishing the camera capture a republication left unpublished in its slot',
	}),
});

function createRepublicationState()
{
	const state = Object.create(null);

	KNOWN_MEDIA_STREAM_KINDS.forEach((mediaStreamKind) => {
		state[mediaStreamKind] = {
			tries: 0,
			isActive: false,
			// Deadline of the window: both awaits inside it can hang for good.
			deadline: null,
			// An enable the window suppressed and nobody repeats.
			enableSuppressed: false,
			// Tells one window of this kind from the next: a republication whose window was closed under
			// it must not publish on top of the republication that replaced it.
			generation: 0,
		};
	});

	return state;
}

// Republications the room has forced on us with SubscriptionFailed, counted per kind for the whole
// media session: unlike the attempt budget above, regular actions never refund this one. The media
// session, and not the call, is the real boundary - the counter lives with this api instance, and a
// fresh attachToConference builds a new one, so a re-entry into the conference starts from zero.
function createForcedRepublicationState()
{
	const state = Object.create(null);

	KNOWN_MEDIA_STREAM_KINDS.forEach((mediaStreamKind) => {
		state[mediaStreamKind] = 0;
	});

	return state;
}

// How many stats ticks in a row a remote microphone may bring no data before the episode is opened.
// A default, not a measured value: no distribution of real traffic to pick it from.
const FREEZE_TICKS = 2;

export {
	ClientPlatform,
	ClientVersion,
	MediaStreamsKinds,
	CALL_STATE,
	VIDEO_QUEUE,
	RecorderStatus,
	CloudRecordStatus,
	CloudRecordKind,
	JoinRequestFailedCodes,
	ConnectionType,
	LOG_LEVEL,
	MONITORING_EVENTS_NAME_LIST,
	JoinResponseError,
	REPUBLISH_REASON,
};

export class CallLegacy
{
	// the journal tells a cancelled screen picker from a failed publication by it
	#screenCaptureCancelled = false;
	#screenCaptureDeniedBySystem = false;

	sender = null;
	recipient = null;
	#peerConnectionAbortController = null;

	// QoS collector instance; null when feature flag is off.
	#qosCollector: ?QoSCollector = null;

	// Local diagnostic and composite resolver instances; null when flag is off.
	#qosLocalDiagnostic: ?QoSLocalDiagnostic = null;
	#qosResolver: ?QoSResolver = null;

	// Timestamp (ms) of the last received server QoSState for the local participant.
	// Used to determine downlink staleness (same pattern as new Call API).
	#qosLastServerStateTs: number = 0;

	// Whether a reconnect is currently in progress — uplink is stale during reconnection.
	#qosUplinkStale: boolean = false;

	// Counter of consecutive stats ticks on which #sendSignal failed (uplink send-fail path).
	#qosUplinkSendFailCount: number = 0;

	#privateProperties = {
		codec: 'vp8',
		canReconnect: true,
		logs: {},
		isloggingEnable: true,
		isLogRouteKnown: false,
		detachLogSink: null,
		loggerCallback: null,
		abortController: new AbortController(),
		isWaitAnswer: false,
		answerTimer: null,
		duringMediaSwitch: false,
		expectedMediaSwitchSources: [],
		reportsForIncomingTracks: {},
		outgoingTracksReports: {},
		prevParticipantsWithLargeDataLoss: new Set(),
		tracksDataFromSocket: {},
		realTracksIds: {}, // todo: check why track ids are different in a stream and in the track itself
		mediaServerUrl: null,
		monitoringServerUrl: '',
		monitoringLogsServerUrl: '',
		monitoringJwtToken: '',
		monitoringEnvironment: '',
		monitoringRegion: '',
		roomData: null,
		roomType: RoomType.Small,
		roomId: null,
		isLegacy: false,
		token: null,
		endpoint: null,
		jwt: null,
		options: null,
		iceServers: null,
		socketConnect: null,
		peerConnectionFailed: false,
		pendingOffer: null,
		pendingCandidates: {
			recipient: [],
			sender: [],
		},
		pendingPublications: {},
		ownInflightPublicationCids: new Set(),
		latestPublicationCidBySource: {},
		pendingSubscriptions: {},
		publicationTimeout: 10000,
		republicationTries: 3,
		republication: createRepublicationState(),
		forcedRepublications: createForcedRepublicationState(),
		forcedRepublicationLimit: FORCED_REPUBLICATION_LIMIT,
		subscriptionTimeout: 1500,
		subscriptionTries: 5,
		cameraStream: null,
		microphoneStream: null,
		screenStream: null,
		needToStopStreams: true,
		mediaMutedBySystem: false,
		needToEnableAudioAfterSystemMuted: false,
		needToDisableAudioAfterPublish: false,
		microphonePausedOnServer: false,
		microphoneMutedBySystem: false,
		microphonePausedBySystem: false,
		cameraPausedOnServer: false,
		microphoneDiscrepancyLogged: false,
		localTracks: {},
		localConnectionQuality: 0,
		minimalConnectionQuality: 2,
		rtt: 0,
		pingIntervalDuration: 0,
		pingTimeoutDuration: 0,
		ontrackData: {},
		remoteTracks: {},
		remoteAudioWatchers: {},
		remoteAudioWatchersByUser: {},
		freezeWatchers: {},
		remoteParticipants: {},
		participantsToUpdateTrackAvailability: {},
		mainStream: {},
		pingPongTimeout: null,
		pingPongInterval: null,
		userId: '',
		localParticipantSid: '',
		defaultVideoResolution: {
			width: 1280,
			height: 720
		},
		defaultSimulcastBitrate: {
			q: 120000,
			h: 300000,
			f: 1000000
		},
		defaultRemoteStreamsQuality: STREAM_QUALITY.MEDIUM,
		audioBitrate: 70000,
		videoBitrate: 1500000,
		screenBitrate: 1500000,
		videoSimulcast: true,
		screenSimulcast: false,
		events: new Map(),
		offersStack: 0,
		audioDeviceId: '',
		switchActiveAudioDeviceInProgress: null,
		switchActiveAudioDevicePending: null,
		switchActiveAudioDeviceTimeout: null,
		switchActiveAudioDeviceGeneration: 0,
		switchActiveAudioDeviceStream: null,
		videoDeviceId: '',
		switchActiveVideoDeviceInProgress: null,
		switchActiveVideoDevicePending: null,
		recapturingPublishedCamera: false,
		isReconnecting: false,
		reconnectionAttempt: 0,
		reconnectionTimeout: null,
		lastReconnectionReason: null,
		fastReconnectionDelay: 1000,
		reconnectionDelay: 5000,
		callStatsInterval: null,
		callState: '',
		wasConnected: false,
		packetLostThreshold: 7,
		statsTimeout: 3000,
		videoQueue: VIDEO_QUEUE.INITIAL,
		audioQueue: AUDIO_QUEUE.INITIAL,
		videoStreamSetupErrorList: {},
		// QoS server state for the local participant (populated from server QoSState events).
		localQosState: 'neutral',
		localQosReason: 'none',
		nqe: null, // Network Quality Evaluator instance.
	};

	constructor() {
		this.sendLeaveBound = this.#sendLeave.bind(this);
		this.beforeDisconnectBound = this.#beforeDisconnect.bind(this, {
			initiatedByUser: true,
			destroySocket: true,
		});

		this.monitoringEvents = [];
		this.monitoringDelayTime = 30000;
		this.monitoringIntervalTime = 5000;
		this.countMetricsInMetricsInterval = this.monitoringDelayTime / this.#privateProperties.statsTimeout;
		this.monitoringInterval = null;

		this.currentMonitoringEventsObject =
		{
			metrics: fillDefaultValueMonitoringMetrics(),
			events: [],
			logs: [],
			increasingEvents: [],
		};

		this.currentMonitoringRtcStatsObject = {};

		this.prevInboundRtpStatsSum = {
			freezeCount: 0,
			totalFreezesDuration: 0,
			jitter: 0,
			framesDecoded: 0,
			framesDropped: 0,
			framesReceived: 0,
		};

		this.#privateProperties.detachLogSink = MediaLog.attachSink({
			deliver: (record) => this.setLog(record, record.level),
		});

		this.initConnectionEvent();

		Hardware.maxLocalStreamQualityHeight = LOCAL_STREAM_QUALITY_HEIGHT.HIGH;

		if (qosLogger.isQoSDebugEnabled())
		{
			// eslint-disable-next-line no-console
			console.info('[QoS] init (legacy): enabled=' + isQoSEnabled());
		}

		// Initialise QoS collector — no-op when feature flag is off.
		if (isQoSEnabled())
		{
			this.#qosCollector = new QoSCollector();
			this.#qosLocalDiagnostic = new QoSLocalDiagnostic();
			this.#qosResolver = new QoSResolver();
		}
	}

	get iceServers()
	{
		return this.#privateProperties.iceServers;
	}

	get remoteParticipantsCount()
	{
		return Object.keys(this.#privateProperties.remoteParticipants).length;
	}

	get isMediaMutedBySystem()
	{
		return this.#privateProperties.mediaMutedBySystem;
	}

	// Audio-loss resilience (Opus FEC + capped audio params) targets group rooms only.
	// Group SFU rooms are Small (ROOM_TYPE_SMALL) and Large (ROOM_TYPE_BIG); only Personal
	// (ROOM_TYPE_1TO1) is a 1-on-1 call and is excluded from the feature.
	#isGroupRoom()
	{
		return this.#privateProperties.roomType !== RoomType.Personal;
	}

	set needToStopStreams(needToStopStreams)
	{
		this.#privateProperties.needToStopStreams = Boolean(needToStopStreams);
	}

	onChangeConnection(connection)
	{
		const rtt = connection.rtt;

		const isConnectionLost = rtt === null || rtt === undefined;

		if (isConnectionLost && !this.#privateProperties.isReconnecting)
		{
			this.#beforeDisconnect();
			this.#reconnect({
				reconnectionReason: 'ON_CHANGE_CONNECTION',
				reconnectionReasonInfo: `RTT: ${rtt}`,
			});
		}
	}

	initConnectionEvent()
	{
		const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

		if (!connection)
		{
			return;
		}

		this.observedConnection = connection;
		this.connectionChangeHandler = () =>
		{
			this.onChangeConnection(connection);
		};
		connection.addEventListener('change', this.connectionChangeHandler);
	}

	#releaseConnectionEvent()
	{
		if (this.observedConnection && this.connectionChangeHandler)
		{
			this.observedConnection.removeEventListener('change', this.connectionChangeHandler);
		}
		this.observedConnection = null;
		this.connectionChangeHandler = null;
	}

	// Detaches the handlers the constructor put on global emitters and stops
	// the self-restarting monitoring timers so a short-lived instance (e.g.
	// a zombie-room close session) can be garbage collected instead of
	// living and reporting as long as the page.
	releaseGlobalSubscriptions()
	{
		this.#forgetRemoteAudioTracks('global-release');

		MediaLog.requeue(this.takeUnsentLogRecords());

		this.#releaseConnectionEvent();

		clearInterval(this.monitoringInterval);
		this.monitoringInterval = null;
		clearTimeout(this.monitoringTimeout);
		this.monitoringTimeout = null;
	}

	clearMonitoringEvents()
	{
		this.monitoringEvents = [];
	}

	addValidatedMonitoringMetric({ additionalData, metricValue, metricKey })
	{
		if (!this.currentMonitoringRtcStatsObject[metricKey])
		{
			this.currentMonitoringRtcStatsObject[metricKey] = {
				metric:
					{	__name__: MONITORING_METRICS_PROMETHEUS[metricKey] || metricKey,
						user_id: String(this.#privateProperties.userId),
						session_id: String(this.#privateProperties.roomId),
						env: String(this.#privateProperties.monitoringEnvironment),
						region: String(this.#privateProperties.monitoringRegion),
						platform: ClientPlatform,
					},
				values: [],
				timestamps: [],
			};
		}

		this.currentMonitoringRtcStatsObject[metricKey].values.push(metricValue);
		this.currentMonitoringRtcStatsObject[metricKey].timestamps.push(Date.now());

		if (this.currentMonitoringEventsObject.metrics[metricKey])
		{
			this.currentMonitoringEventsObject.metrics[metricKey].push(metricValue);
		}
	}

	addMonitoringEvents({ name, value = 1, withCounter = false })
	{
		const currentEventIndex = this.currentMonitoringEventsObject.events.findIndex(evt => evt.name === name);

		if (withCounter)
		{
			const currentIncreasingEventIndex = this.currentMonitoringEventsObject.increasingEvents.findIndex(evt => evt.name === name);

			if (currentIncreasingEventIndex === -1)
			{
				this.currentMonitoringEventsObject.increasingEvents.push({name, value});
			}
			else
			{
				this.currentMonitoringEventsObject.increasingEvents[currentIncreasingEventIndex].value += 1;
				value = this.currentMonitoringEventsObject.increasingEvents[currentIncreasingEventIndex].value;
			}
		}

		this.addValidatedMonitoringMetric({
			metricKey: name,
			metricValue: value,
		});
	}

	#onAutoQuality(currentQuality, previousQuality)
	{
		// currentQuality is a numeric level (STREAM_QUALITY.LOW..STREAM_QUALITY.HIGH) coming from NQE
		if (typeof currentQuality !== 'number' || !Number.isInteger(currentQuality) || currentQuality < STREAM_QUALITY.LOW || currentQuality > STREAM_QUALITY.HIGH)
		{
			return;
		}

		// NQE logging.
		this.setLog(`NQE: auto-quality changed from ${previousQuality} to ${currentQuality}`, LOG_LEVEL.INFO);

		// Monitoring events.
		if (previousQuality !== null && currentQuality < previousQuality)
		{
			this.addMonitoringEvents({
				name: MONITORING_EVENTS_NAME_LIST.AUTO_QUALITY_DEGRADED,
				withCounter: true,
			});
		}
		else if (previousQuality !== null && currentQuality > previousQuality)
		{
			this.addMonitoringEvents({
				name: MONITORING_EVENTS_NAME_LIST.AUTO_QUALITY_IMPROVED,
				withCounter: true,
			});
		}

		// Prepare params for changing both incoming and outgoing streams quality.
		// Collect users with subscribed camera tracks.
		const users = {
			userId: this.#privateProperties.mainStream?.userId || null,
			otherUsers: [],
		};

		Object.entries(this.#privateProperties.remoteParticipants || {}).forEach(([userId, participant]) => {
			try {
				const track = participant?.getTrack?.(MediaStreamsKinds.Camera);
				const subscribed = track && (track.subscribed === true || track.subscribed === 1 || track.subscribed === '1' || track.subscribed === 'true');
				if (track && subscribed && !participant.isMutedVideo && !participant.isLocalVideoMute) {
					users.otherUsers.push(Number(userId) || userId);
				}
			} catch (e) {
				// defensive: ignore malformed participant entries.
			}
		});

		// Change quality for both incoming and outgoing streams.
		// The setVideoQualityForStreams handles:
		// - defaultRemoteStreamsQuality (for incoming streams)
		// - Hardware.maxLocalStreamQualityHeight (for local capture resolution)
		// - mediaServer.updateVideoEncodings() (for outgoing stream)
		this.setVideoQualityForStreams({
			users,
			videoQuality: currentQuality,
			auto: true,
		});
	}

	setClearValuesForCurrentMonitoringEventsObject()
	{
		this.currentMonitoringEventsObject.events = [];
		this.currentMonitoringEventsObject.logs = [];
		this.currentMonitoringEventsObject.metrics = fillDefaultValueMonitoringMetrics();
	}

	getCountRemoteTracks()
	{
		let countVideoTracks = 0;
		let countAudioTracks = 0;

		Object.values(this.#privateProperties.remoteParticipants).forEach(participant =>
		{
			if (participant.getTrack(MediaStreamsKinds.Camera) && !participant.isMutedVideo && !participant.isLocalVideoMute)
			{
				countVideoTracks += 1;
			}

			if (participant.getTrack(MediaStreamsKinds.Microphone) && !participant.isMutedAudio)
			{
				countAudioTracks += 1;
			}

			if (participant.getTrack(MediaStreamsKinds.Screen))
			{
				countVideoTracks += 1;
			}

			if (participant.getTrack(MediaStreamsKinds.ScreenAudio))
			{
				countAudioTracks += 1;
			}
		});

		return {
			countVideoTracks,
			countAudioTracks,
		}
	}

	startAggregateMonitoringEvents()
	{
		// connect() restarts the loop on every reconnection, while the previous one may still be running.
		clearInterval(this.monitoringInterval);
		this.monitoringInterval = null;
		clearTimeout(this.monitoringTimeout);
		this.monitoringTimeout = null;

		this.setClearValuesForCurrentMonitoringEventsObject();

		if (this.#privateProperties.monitoringServerUrl)
		{
			this.monitoringInterval = setInterval(() => {
				const { countVideoTracks, countAudioTracks } = this.getCountRemoteTracks();

				this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.COUNT_TRACKS] = {
					video: countVideoTracks,
					audio: countAudioTracks,
				};
			}, this.monitoringIntervalTime);
		}

		this.monitoringTimeout = setTimeout(() => {
			clearTimeout(this.monitoringTimeout);
			this.monitoringTimeout = null;

			if (this.#privateProperties.isReconnecting)
			{
				return;
			}

			this.sendMonitoringEvents();
		}, this.monitoringDelayTime);

	}

	sendLogMonitoringRtcStats()
	{
		if (this.#privateProperties.monitoringServerUrl)
		{
			const isRtcStatsNotEmpty = !!Object.keys(this.currentMonitoringRtcStatsObject);

			let metricsResultString = '';

			if (isRtcStatsNotEmpty)
			{
				for (let key in this.currentMonitoringRtcStatsObject)
				{
					if (this.currentMonitoringRtcStatsObject.hasOwnProperty(key))
					{
						metricsResultString += JSON.stringify(this.currentMonitoringRtcStatsObject[key]) + '\r\n';
					}
				}
			}

			for (let key in this.currentMonitoringEventsObject.events)
			{
				if (this.currentMonitoringEventsObject.events.hasOwnProperty(key))
				{
					metricsResultString += JSON.stringify(this.currentMonitoringEventsObject.events[key]) + '\r\n';
				}
			}

			if (metricsResultString)
			{
				sendMonitoringData(
					metricsResultString,
					this.#privateProperties.monitoringServerUrl,
					this.#privateProperties.monitoringJwtToken,
				);
			}
		}

		if (this.#privateProperties.monitoringLogsServerUrl && this.currentMonitoringEventsObject.logs.length)
		{
			const otplLogsStructure =
				{
					resourceLogs:
						[
							{
								resource: {
									attributes:
										{
											'service.name': 'call-logs',
											'service.version': 'v0.0.1',
											platform: ClientPlatform,
										},
								},
								scopeLogs:
									[{
										scope:
											{
												name: 'call-logs',
												version: 'v0.0.1',
											},
										logRecords: this.currentMonitoringEventsObject.logs,
									}],
							},
						],
				};

			const resultLogsStr = JSON.stringify(otplLogsStructure);

			sendMonitoringData(
				resultLogsStr,
				this.#privateProperties.monitoringLogsServerUrl,
				this.#privateProperties.monitoringJwtToken,
			);
		}

		this.currentMonitoringRtcStatsObject = {};
	}

	sendMonitoringEvents(withRestart = true)
	{
		this.sendLogMonitoringRtcStats();

		clearInterval(this.monitoringInterval);
		this.monitoringInterval = null;
		clearTimeout(this.monitoringTimeout);
		this.monitoringTimeout = null;

		if (withRestart)
		{
			this.startAggregateMonitoringEvents();
		}
	}

	onPublishFailed(kind, { finalCaptureFailure = true } = {})
	{
		// Read before the state is reset. This is the ending of a republication window that brings no
		// confirmation with it, so an enable suppressed inside the window has nothing else left to apply it.
		const suppressedIntent = this.#takeSuppressedPublicationIntent(kind);
		this.#updateRepublicationState(kind);
		// A source whose capture/track is genuinely gone (getUserMedia rejected, no track, addTrack rejected)
		// will not come up for this switch, so it must stop blocking the media-path readiness check. A mere
		// signaling timeout (trackCreated ack lost) is NOT final: the track was sent and may still arrive, and
		// this is exactly the lost-answer hang the watchdog exists to recover — dropping it there would emit a
		// false MediaConnected and cancel the protection, so keep the source expected and let the deadline recover.
		if (finalCaptureFailure)
		{
			this.#dropExpectedMediaSwitchSource(kind);
		}
		this.triggerEvents('PublishFailed', [kind]);
		let eventName;
		if (kind === MediaStreamsKinds.Camera)
		{
			eventName = MONITORING_EVENTS_NAME_LIST.LOCAL_VIDEO_STREAM_PUBLICATION_FAILED;
		}
		else if (kind === MediaStreamsKinds.Microphone)
		{
			eventName = MONITORING_EVENTS_NAME_LIST.LOCAL_MICROPHONE_STREAM_PUBLICATION_FAILED;
		}
		else if (kind === MediaStreamsKinds.Screen)
		{
			eventName = MONITORING_EVENTS_NAME_LIST.LOCAL_SCREEN_STREAM_PUBLICATION_FAILED;
		}
		if (this.#privateProperties.monitoringServerUrl)
		{
			this.addMonitoringEvents({
				name: eventName,
				withCounter: true,
			});
		}

		if (suppressedIntent)
		{
			// Only what the window suppressed: repeating an enable on every refused publication would be a
			// cycle of its own, enable -> publication refused -> enable.
			this.#restorePublicationByCurrentIntent(kind, RESTORE_REASON.suppressedEnable);
		}
	}

	async connect(options) {
		MediaLog.resumeCollecting();
		this.setLog(`Connecting to the call (desktop: ${Util.isDesktop()})`, LOG_LEVEL.INFO);
		this.#privateProperties.callState = CALL_STATE.PROGRESSING;

		for (let key in options) {
			this.#privateProperties[`${key}`] = options[key]
		}

		if (this.#privateProperties.isLegacy)
		{
			if (!this.#privateProperties.endpoint)
			{
				this.setLog(`Missing required param 'endpoint' from backend, disconnecting`, LOG_LEVEL.ERROR);
				this.triggerEvents('Failed', [{name: 'AUTHORIZE_ERROR', message: `Missing required param 'endpoint'`}]);
				return;
			}
			if (!this.#privateProperties.jwt)
			{
				this.setLog(`Missing required param 'jwt' from backend, disconnecting`, LOG_LEVEL.ERROR);
				this.triggerEvents('Failed', [{name: 'AUTHORIZE_ERROR', message: `Missing required param 'jwt'`}]);
				return;
			}

			this.#privateProperties.endpoint = this.#privateProperties.endpoint.replace(/\/+$/, '');
		}

		const canConnect = this.#privateProperties.mediaServerUrl && this.#privateProperties.roomData;

		if (!canConnect)
		{
			try
			{
				const mediaServerInfo = await this.getMediaServerInfo();

				this.#privateProperties.mediaServerUrl = mediaServerInfo.mediaServerUrl;
				this.#privateProperties.roomData = mediaServerInfo.roomData;
				this.#privateProperties.roomType = mediaServerInfo.roomType;
				this.#privateProperties.monitoringServerUrl = mediaServerInfo.monitoringServerUrl;
				this.#privateProperties.monitoringLogsServerUrl = mediaServerInfo.monitoringLogsServerUrl;
				this.#privateProperties.monitoringJwtToken = mediaServerInfo.monitoringJwtToken;
				this.#privateProperties.monitoringEnvironment = mediaServerInfo.monitoringEnvironment;
				this.#privateProperties.monitoringRegion = mediaServerInfo.monitoringRegion;
				MediaLog.setRouteAvailable(
					Boolean(this.#privateProperties.monitoringLogsServerUrl) || Boolean(Util.isKibanaLogsEnabled()),
				);
			}
			catch (error)
			{
				if (error.name !== 'AbortError' && !this.#privateProperties.abortController.signal.aborted)
				{
					this.#reconnect({
						reconnectionReason: 'GET_MEDIASERVER_INFO',
						reconnectionReasonInfo: error?.name || '',
					});
				}
				else if (this.#privateProperties.abortController.signal.aborted)
				{
					this.triggerEvents('Failed', [error]);
				}

				return;
			}
		}

		if (this.#privateProperties.abortController.signal.aborted)
		{
			this.#applyLogRoute();
			this.#beforeDisconnect({ destroySocket: true });

			return;
		}

		if (this.#privateProperties.monitoringServerUrl || this.#privateProperties.monitoringLogsServerUrl)
		{
			this.startAggregateMonitoringEvents();
		}

		// after the aggregation reset, otherwise records moved to the OTLP batch are wiped
		this.#applyLogRoute();

		this.#privateProperties.abortController.signal.addEventListener('abort', this.beforeDisconnectBound);
		this.#privateProperties.socketConnect?.close(CloseCode.Reconnect);

		this.#privateProperties.socketConnect = new WebSocket(
			`${this.#privateProperties.mediaServerUrl}?auto_subscribe=1&sdk=js&version=1.6.7&protocol=8`
			+`&roomData=${this.#privateProperties.roomData}`
			+`&clientVersion=${ClientVersion}`
			+`&clientPlatform=${ClientPlatform}`);

		this.#privateProperties.socketConnect.onmessage = (e) => this.socketOnMessageHandler(e);
		this.#privateProperties.socketConnect.onopen = () => this.socketOnOpenHandler();
		this.#privateProperties.socketConnect.onerror = () => this.socketOnErrorHandler();
		this.#privateProperties.socketConnect.onclose = (e) => this.socketOnCloseHandler(e);
	};

	#reconnect(reconnectInfo): void
	{
		const data: any = Type.isObject(reconnectInfo) ? reconnectInfo : {};
		const reason = data.reconnectionReason || null;

		this.#privateProperties.isReconnecting = true;
		this.#privateProperties.callState = CALL_STATE.PROGRESSING;
		this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
		this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
		// Cancel the previous media session's publication timers and clear correlation state before the
		// new session starts. A surviving timer would later fire the publish-timeout handler and reset the
		// new session's audioQueue/needToDisableAudioAfterPublish, discarding a fresh mute/unmute intent.
		Object.values(this.#privateProperties.pendingPublications).forEach((timeout) => clearTimeout(timeout));
		this.#privateProperties.pendingPublications = {};
		this.#privateProperties.ownInflightPublicationCids.clear();
		this.#privateProperties.latestPublicationCidBySource = {};
		this.#privateProperties.needToDisableAudioAfterPublish = false;

		// Transport is broken — mark uplink as stale so the resolver raises antenna immediately.
		if (isQoSEnabled())
		{
			this.#qosUplinkStale = true;
		}

		const reasonText = reason ? `, reason: ${reason}` : '';
		const detailsText = data.reconnectionReasonInfo ? `, details: ${data.reconnectionReasonInfo}` : '';
		const reconnectLog = `Starting reconnection attempt #${++this.#privateProperties.reconnectionAttempt}${reasonText}${detailsText}`;
		this.setLog(reconnectLog, LOG_LEVEL.WARNING);

		const reconnectionDelay = this.#privateProperties.lastReconnectionReason !== ReconnectionReason.JoinResponseError
			? this.#privateProperties.fastReconnectionDelay
			: this.#privateProperties.reconnectionDelay;
		// Not every entry point into the reconnection is guarded by isReconnecting: a pending timer of the
		// previous attempt would run connect() a second time, with its own join request and socket.
		clearTimeout(this.#privateProperties.reconnectionTimeout);
		this.#privateProperties.reconnectionTimeout = setTimeout(this.connect.bind(this), reconnectionDelay);

		if (this.#privateProperties.monitoringServerUrl)
		{
			this.addMonitoringEvents({
				name: MONITORING_EVENTS_NAME_LIST.USER_RECONNECTED,
				withCounter: true,
			});
		}

		this.triggerEvents('Reconnecting', [data]);
	};

	#beforeDisconnect(options: Object): void
	{
		const disconnectOptions = Type.isObject(options) ? options : {};
		window.removeEventListener('unload', this.sendLeaveBound);
		this.#clearPingInterval();
		this.#clearPingTimeout();
		this.#clearAnswerTimer();
		clearInterval(this.#privateProperties.callStatsInterval);

		// Reset QoS delta snapshots so the next session starts fresh.
		this.#qosCollector?.reset();
		this.#qosResolver?.reset();
		// Reset server-state staleness tracking (mirrors new Call API).
		this.#qosLastServerStateTs = 0;
		this.#qosUplinkStale = false;
		this.#qosUplinkSendFailCount = 0;

		this.#updateRepublicationState(MediaStreamsKinds.Camera);
		this.#updateRepublicationState(MediaStreamsKinds.Microphone);
		this.#updateRepublicationState(MediaStreamsKinds.Screen);
		this.#updateRepublicationState(MediaStreamsKinds.ScreenAudio);

		this.#privateProperties.mediaServerUrl = '';
		this.#privateProperties.roomData = '';
		this.#privateProperties.pendingOffer = null;
		this.#privateProperties.pendingCandidates = { recipient: [], sender: [] };

		this.#privateProperties.localTracks = {};
		this.#privateProperties.ownInflightPublicationCids.clear();
		this.#privateProperties.isWaitAnswer = false;

		if (this.#privateProperties.socketConnect)
		{
			const closeCode = disconnectOptions.initiatedByUser ? CloseCode.Normal : CloseCode.Reconnect;
			this.#privateProperties.socketConnect.onmessage = null;
			this.#privateProperties.socketConnect.onopen = null;
			this.#privateProperties.socketConnect.onerror = null;
			this.#privateProperties.socketConnect.onclose = null;

			if (disconnectOptions.destroySocket)
			{
				this.#privateProperties.socketConnect.close(closeCode);
				this.#privateProperties.socketConnect = null;
			}
		}
	}

	testReconnect()
	{
		this.#beforeDisconnect({ initiatedByUser: true });
		this.#reconnect({ reconnectionReason: 'TEST_RECONNECTION' });
	}

	reconnectAfterMediaSwitchTimeout()
	{
		if (this.#privateProperties.isReconnecting)
		{
			return;
		}

		this.setLog('Media switch deadline exceeded, reconnecting', LOG_LEVEL.WARNING);
		this.#beforeDisconnect();
		this.#reconnect({ reconnectionReason: 'MEDIA_SWITCH_DEADLINE' });
	}

	getMediaServerInfo()
	{
		let request = null;

		if (this.#privateProperties.isLegacy)
		{
			let url = `${this.#privateProperties.endpoint}/join`;
			url += `?token=${this.#privateProperties.jwt}`;
			url += `&clientVersion=${ClientVersion}`;
			url += `&clientPlatform=${ClientPlatform}`;

			request = new Promise((resolve, reject) => {
				fetch(url, {
					method: 'GET',
					signal: this.#privateProperties.abortController.signal,
				})
					.then((response) => {
						return response.json();
					})
					.then((data) => {
						resolve(data);
					})
					.catch((error) => {
						reject(error);
					});
			});
		}
		else
		{
			request = Util.getCallConnectionDataById(this.#privateProperties.roomId);
		}

		return new Promise((resolve, reject) => {
			const isErrorPreventingReconnection = (code) => {
				const reconnectionStoppableCodeNames = new Set(['InputError', 'AccessDenied', 'RoomNotFound', 'MalfunctioningSignaling', 'CanNotCreateRoom']);

				return Object.entries(JoinRequestFailedCodes)
					.some(([failedName, failedCode]) => reconnectionStoppableCodeNames.has(failedName) && failedCode === code);
			};

			request
				.then((data) => {
					if (data.error)
					{
						throw data.error;
					}
					else if (!data?.result?.mediaServerUrl || !data?.result?.roomData)
					{
						throw {
							name: 'MEDIASERVER_MISSING_PARAMS',
							message: 'Incorrect signaling response',
						};
					}

					const {
						mediaServerUrl,
						roomData,
						roomType,
					} = data.result;

					const monitoringServerUrl = data.result.monitoring?.metricsServerUrl;
					const monitoringLogsServerUrl = data.result.monitoring?.logsServerUrl;
					const monitoringJwtToken = data.result.monitoring?.token;
					const monitoringEnvironment = data.result.monitoring?.env;
					const monitoringRegion = data.result.monitoring?.region;

					resolve(
						{
							mediaServerUrl,
							roomData,
							roomType,
							monitoringServerUrl,
							monitoringLogsServerUrl,
							monitoringJwtToken,
							monitoringEnvironment,
							monitoringRegion,
						});
				})
				.catch((error) => {
					if (
						(error.code && isErrorPreventingReconnection(error.code))
						|| error.name === 'AbortError'
						|| error.name === 'SyntaxError'
					)
					{
						this.#privateProperties.abortController.abort();

						this.triggerEvents('ReconnectingFailed', [null, {
							code: Util.getCallConnectionErrorCode(error),
							message: error?.message,
							wasConnected: this.wasConnected === true,
						}]);

						reject({
							name: 'MEDIASERVER_UNEXPECTED_ANSWER',
							message: error?.message,
						});
					}
					else
					{
						// Every failure of this request is a join failure: a transport failure of the request
						// itself already arrives as a coded JoinResponseError. The fast reconnection delay
						// belongs to a lost transport (closed socket, missed ping), not here.
						this.#privateProperties.lastReconnectionReason = ReconnectionReason.JoinResponseError;

						reject({
							name: 'MEDIASERVER_ERROR',
							message: `Reason: ${error?.message}`,
						});
					}
				});
		});
	}

	async sendOffer() {
		if (this.#privateProperties.offersStack > 0 && !this.#privateProperties.isWaitAnswer) {
			this.setLog('Start sending an offer', LOG_LEVEL.INFO);
			this.#privateProperties.isWaitAnswer = true;
			this.#privateProperties.offersStack--;

			const sender = this.sender;

			try {
				let offer = await sender.createOffer();
				if (Util.useTcpSdp())
				{
					offer = {
						type: offer.type,
						sdp: removeUdpFromSdp(offer.sdp),
					};
				}

				// Recovery may have replaced or torn down the connection while createOffer() was pending.
				// Drop this stale negotiation instead of applying it to the current connection.
				if (this.#privateProperties.isReconnecting
					|| this.#privateProperties.peerConnectionFailed
					|| this.sender !== sender)
				{
					this.setLog('Dropping a stale offer: the connection was recovered while it was prepared', LOG_LEVEL.INFO);

					return;
				}

				if (Util.isAudioLossResilienceEnabled() && this.#isGroupRoom())
				{
					offer = {
						type: offer.type,
						sdp: addOpusInbandFec(offer.sdp),
					};
				}

				await sender.setLocalDescription(offer);
				this.#sendSignal({ offer });
				this.setLog('Sending an offer succeeded', LOG_LEVEL.INFO);

				// Arm the answer-wait timeout only after the offer is actually on the wire: a slow local
				// createOffer/setLocalDescription must not consume the answer budget and trip a reconnect
				// before the server could even reply.
				if (this.#privateProperties.duringMediaSwitch)
				{
					this.#startAnswerTimer();
				}
			}
			catch (e)
			{
				this.setLog(`Sending an offer failed: ${e}`, LOG_LEVEL.ERROR);
				this.#beforeDisconnect();
				this.#reconnect({
					reconnectionReason: 'SENDING_OFFER',
					reconnectionReasonInfo: `Sending an offer failed: ${e}`,
				});
			}
		}
	}

	setMediaSwitchInProgress(inProgress: boolean, expectedSources: Array = []): void
	{
		this.#privateProperties.duringMediaSwitch = inProgress;
		if (inProgress)
		{
			this.#privateProperties.expectedMediaSwitchSources = Array.isArray(expectedSources) ? expectedSources : [];
			// The ICE transport may already be connected when the switch opens (CallApi connected during
			// the P2P phase, microphone published there), and a republication need not emit a fresh
			// connectionstatechange. Confirm the current state now so an already-complete media path
			// releases the watchdog without waiting out the deadline, and close the window right away for a
			// subscribe-only path so a later ordinary publication is not caught by the switch timeout.
			this.#checkMediaSwitchConnected();
			this.#maybeCloseMediaSwitchWindow();
		}
		else
		{
			// The switch window closed; drop any answer-latch timer still pending so a later
			// post-switch renegotiation is not caught by it.
			this.#clearAnswerTimer();
		}
	}

	#startAnswerTimer()
	{
		this.#clearAnswerTimer();
		const { answerTimeoutMs } = Util.getMediaSwitchParams();
		this.#privateProperties.answerTimer = setTimeout(() => this.#onAnswerTimeout(), answerTimeoutMs ?? 10000);
	}

	#clearAnswerTimer()
	{
		if (this.#privateProperties.answerTimer)
		{
			clearTimeout(this.#privateProperties.answerTimer);
			this.#privateProperties.answerTimer = null;
		}
	}

	#onAnswerTimeout()
	{
		this.#clearAnswerTimer();
		this.#privateProperties.isWaitAnswer = false;

		const logMessage = 'Answer timeout on media switch, reconnecting';
		this.setLog(logMessage, LOG_LEVEL.WARNING);

		if (this.#privateProperties.isReconnecting || this.#privateProperties.peerConnectionFailed)
		{
			return;
		}
		this.#privateProperties.peerConnectionFailed = true;

		if (this.#privateProperties.monitoringServerUrl)
		{
			this.addMonitoringEvents({
				name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_REFUSED,
				withCounter: true,
			});
		}

		this.#beforeDisconnect({ destroySocket: true });
		if (this.#privateProperties.canReconnect)
		{
			this.#privateProperties.lastReconnectionReason = ReconnectionReason.PeerConnectionFailed;
			this.#reconnect({
				reconnectionReason: 'ANSWER_TIMEOUT',
				reconnectionReasonInfo: logMessage,
			});
		}
	}

	async startStream() {
		const videoTrack = await this.getLocalVideo();
		if (videoTrack) {
			await this.publishTrack(MediaStreamsKinds.Camera, videoTrack);
		} else {
			this.#releaseStream(MediaStreamsKinds.Camera);
			this.onPublishFailed(MediaStreamsKinds.Camera);
		}

		const audioTrack = await this.getLocalAudio();
		if (audioTrack === GET_LOCAL_AUDIO_SUPERSEDED) {
			// A newer capture superseded this one; it will publish the microphone.
		} else if (audioTrack) {
			await this.publishTrack(MediaStreamsKinds.Microphone, audioTrack);
		} else {
			this.#releaseStream(MediaStreamsKinds.Microphone);
			this.onPublishFailed(MediaStreamsKinds.Microphone);
		}
	}

	async socketOnMessageHandler(event) {
		if (typeof event.data !== 'string') return;

		let data

		try
		{
			data = JSON.parse(event.data);
		}
		catch (err)
		{
			this.setLog(`Could not parse a socket message: ${event.data}`, LOG_LEVEL.WARNING);
			return;
		}

		if (data?.answer){
			await this.#answerHandler(data);
		}
		else if (data?.offer)
		{
			await this.#offerHandler(data);
		}
		else if (data?.joinResponse) {
			if (data.joinResponse.role)
			{
				Util.setCurrentUserRole(data.joinResponse.role);
			}

			this.#privateProperties.abortController.signal.removeEventListener('abort', this.beforeDisconnectBound);

			this.#privateProperties.iceServers = data.joinResponse.iceServers;
			this.#privateProperties.localParticipantSid = data.joinResponse.localParticipant.sid;

			try
			{
				this.#createPeerConnection();
			}
			catch (error)
			{
				console.error(error);
				this.#beforeDisconnect();
				this.#reconnect({
					reconnectionReason: 'CREATE_PEER_CONNECTION_ERROR',
					reconnectionReasonInfo: `Creating an RTCPeerConnection failed: ${error.message}`,
				});

				return;
			}

			const isReconnect = this.#privateProperties.isReconnecting && this.wasConnected;
			const connectedEvent = isReconnect ? CallApiEvent.Reconnected : CallApiEvent.Connected;

			this.#privateProperties.callState = CALL_STATE.CONNECTED;
			this.wasConnected = true;
			this.setLog(`${connectedEvent} to the call ${this.#privateProperties.roomId} on the mediaserver after ${this.#privateProperties.reconnectionAttempt} attempts`, LOG_LEVEL.INFO);
			this.#privateProperties.isReconnecting = false;
			this.#privateProperties.reconnectionAttempt = 0;
			// The join succeeded, so the reason of the previous failure must not outlive it: kept here, it
			// would hand the join delay to the next reconnection of a lost transport, which asks for the fast one.
			this.#privateProperties.lastReconnectionReason = null;

			// Transport restored — clear uplink staleness flag.
			if (isQoSEnabled())
			{
				this.#qosUplinkStale = false;
			}

			if (data.joinResponse.oneToOneType)
			{
				this.triggerEvents('ConnectionTypeChanged', [{
					type: data.joinResponse.oneToOneType,
				}]);
			}

			if (data.joinResponse.permissions && !isReconnect)
			{
				this.#setUserPermissions(data.joinResponse.permissions);
			}

			if (data.joinResponse.roomState && !isReconnect)
			{
				Util.setRoomPermissions(data.joinResponse.roomState);
				Util.setUserPermissionsByRoomPermissions(data.joinResponse.roomState);
			}

			if (this.#privateProperties.monitoringServerUrl)
			{
				if (isReconnect && this.monitoringEvents.length)
				{
					this.sendMonitoringEvents();
				}
			}

			const participantsToDelete = { ...this.#privateProperties.remoteParticipants };
			Object.values(data.joinResponse.otherParticipants).forEach((p) => {
				if (participantsToDelete[p.userId])
				{
					delete participantsToDelete[p.userId];
				}
				this.setLog(`Adding an early connected participant with id ${p.userId} (sid: ${p.sid})`, LOG_LEVEL.INFO);
				this.#setRemoteParticipant(p);
			});

			if (isReconnect)
			{
				for (let userId in participantsToDelete)
				{
					const participant = this.#privateProperties.remoteParticipants[userId];
					this.setLog(`Deleting a missing participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
					this.#forgetRemoteAudioTracksOfUser(userId, 'reconnect-cleanup');
					this.triggerEvents('ParticipantLeaved', [participant]);
					delete this.#privateProperties.remoteTracks[userId];
					delete this.#privateProperties.remoteParticipants[userId];
				}
			}

			if ('recorderStatus' in data.joinResponse)
			{
				const recorderStatus = { code: data.joinResponse.recorderStatus };
				if (data.joinResponse.recorderRespStatus)
				{
					recorderStatus.errMsg = data.joinResponse.recorderRespStatus;
				}

				this.triggerEvents('RecorderStatusChanged', [recorderStatus]);
			}

			this.#privateProperties.pingIntervalDuration = data.joinResponse.pingInterval * 1000;
			this.#privateProperties.pingTimeoutDuration = this.#privateProperties.pingIntervalDuration * 2.5;

			// Logged on join, not when the timeout is armed: the log leaves through a channel of
			// its own and dies together with the connection the watchdog exists for, while the
			// join happens while the link is known to be alive. It also keeps the log readable -
			// the timeout is re-armed on every pong.
			if (this.#privateProperties.pingIntervalDuration)
			{
				this.setLog(
					`Ping watchdog armed: interval ${this.#privateProperties.pingIntervalDuration}ms, `
					+ `deadline ${this.#privateProperties.pingTimeoutDuration}ms`,
					LOG_LEVEL.INFO,
				);
			}
			else
			{
				this.setLog('Ping watchdog is not armed: the server sent no ping interval', LOG_LEVEL.WARNING);
			}

			this.#startPingInterval();

			this.triggerEvents(connectedEvent);
		} else if (data?.participantJoined) {
			this.setLog(`Adding a new participant with id ${data.participantJoined.participant.userId} (sid: ${data.participantJoined.participant.sid})`, LOG_LEVEL.INFO);
			this.#setRemoteParticipant(data.participantJoined.participant);
		}
		else if (data?.participantLeft)
		{
			const participantId = data.participantLeft.userId;
			const participant = this.#privateProperties.remoteParticipants[participantId];

			// A late signal of a session the participant has already come back from
			if (participant?.sid && data.participantLeft.sid && participant.sid !== data.participantLeft.sid)
			{
				this.setLog(`Ignoring participantLeft of a previous session of a participant with id ${participantId} (sid: ${data.participantLeft.sid}, current sid: ${participant.sid})`, LOG_LEVEL.WARNING);

				return;
			}

			const pendingSubscriptions = this.#privateProperties.pendingSubscriptions[participantId];

			this.#forgetRemoteAudioTracksOfUser(participantId, 'participant-left');

			if (pendingSubscriptions)
			{
				for (let trackId in pendingSubscriptions)
				{
					clearTimeout(pendingSubscriptions[trackId].timeout);
					this.setLog(`A participant with id ${participantId} (sid: ${data.participantLeft.sid}) left during subscription attempt, cancel it`, LOG_LEVEL.WARNING);
				}

				delete this.#privateProperties.pendingSubscriptions[participantId];
			}

			if (participant)
			{
				this.setLog(`Deleting a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
				this.triggerEvents('ParticipantLeaved', [participant]);
				delete this.#privateProperties.remoteTracks[participantId];
				delete this.#privateProperties.remoteParticipants[participantId];
			}
			else
			{
				this.setLog(`Got participantLeft signal for a non-existent participant with id ${participantId} (sid: ${data.participantLeft.sid})`, LOG_LEVEL.WARNING);
			}
		}
		else if (data?.participantReconnecting)
		{
			const participantId = data.participantReconnecting.userId;
			const participant = this.#privateProperties.remoteParticipants[participantId];

			if (participant)
			{
				this.setLog(`Participant with id ${participantId} is reconnecting`, LOG_LEVEL.INFO);
				this.triggerEvents('ParticipantReconnecting', [participant]);
			}
			else
			{
				this.setLog(`Got participantReconnecting signal for a non-existent participant with id ${participantId}`, LOG_LEVEL.WARNING);
			}
		}
		else if (data?.participantReconnected)
		{
			const participantId = data.participantReconnected.userId;
			const participant = this.#privateProperties.remoteParticipants[participantId];

			if (participant)
			{
				// Neither signal of a reconnection carries a sid: once the composition has arrived,
				// sidChanged is the only thing that writes the sid of a participant.
				this.setLog(`Participant with id ${participantId} is reconnected`, LOG_LEVEL.INFO);
				this.triggerEvents('ParticipantReconnected', [participant]);
			}
			else
			{
				this.setLog(`Got participantReconnected signal for a non-existent participant with id ${participantId}`, LOG_LEVEL.WARNING);
			}
		}
		else if (data?.trackCreated)
		{
			const participantId = data.trackCreated.userId;
			const cid = data.trackCreated.cid;
			const track = data.trackCreated.track;
			const trackId = track.sid;
			track.userId = participantId;

			if (participantId == this.#privateProperties.userId)
			{
				const timeout = this.#privateProperties.pendingPublications[cid];
				const isOwnPublication = isOwnInflightPublication(
					cid,
					this.#privateProperties.pendingPublications,
					this.#privateProperties.ownInflightPublicationCids,
				);

				// Read before the deadline is disarmed. The kind comes from the media server, and everything
				// below is keyed by it, so a confirmation of our own publication carrying an unknown one has
				// to leave - and leaves without closing the republication window. The deadline is the only
				// ending left able to close it, and it carries the known kind we published ourselves.
				if (isOwnPublication && !isKnownMediaStreamKind(track.source))
				{
					this.setLog(`Ignoring a trackCreated with an unknown track kind ${track.source} (sid: ${trackId})`, LOG_LEVEL.WARNING);

					return;
				}

				if (timeout)
				{
					clearTimeout(timeout);
					delete this.#privateProperties.pendingPublications[cid];
				}

				if (isOwnPublication)
				{
					this.#privateProperties.ownInflightPublicationCids.delete(cid);

					if (!isCurrentPublication(cid, track.source, this.#privateProperties.latestPublicationCidBySource))
					{
						// A newer publication for this source already started; this is a late response from a
						// superseded (timed-out) publication. Drop it without touching localTracks, otherwise
						// mute/unmute would target the stale sid.
						this.setLog(`Ignoring a superseded trackCreated (cid: ${cid}) for kind ${track.source} (sid: ${trackId})`, LOG_LEVEL.WARNING);

						return;
					}

					this.setLog(`Publishing a local track with kind ${track.source} (sid: ${trackId}) succeeded`, LOG_LEVEL.INFO);
					this.#privateProperties.localTracks[track.source] = track;
					this.triggerEvents('PublishSucceed', [track.source]);
					// Re-arm the watchdog on confirmed success by closing only the window (so a later
					// SubscriptionFailed can republish again). Keep the attempt budget (tries) so a persistent
					// SubscriptionFailed->republish loop stays capped by republicationTries.
					this.#closeRepublicationWindow(track.source);

					if (track.source === MediaStreamsKinds.Microphone)
					{
						this.#processTrackPublishedAudio();
						this.#reconcilePublishedMicrophoneState();
					}
					else if (track.source === MediaStreamsKinds.Camera)
					{
						if (this.#privateProperties.videoQueue)
						{
							this.#processVideoQueue();
						}
						this.#reconcilePublishedCameraState();
					}

					return;
				}

				this.setLog(`Got trackCreated signal for a non-existent local track with kind ${track.source} (sid: ${trackId})`, LOG_LEVEL.WARNING);
			}
			else {
				this.#privateProperties.tracksDataFromSocket[trackId] = track;
				const participant = this.#privateProperties.remoteParticipants[participantId];
				if (participant)
				{
					this.setLog(`Got a track info with kind ${track.source} (sid: ${data.trackCreated.track.sid}) for a participant with id ${participantId} (sid: ${participant.sid}), waiting for it`, LOG_LEVEL.INFO);
					switch (track.source)
					{
						case MediaStreamsKinds.Camera:
							participant.videoEnabled = true;
							break;
						case MediaStreamsKinds.Microphone:
							participant.audioEnabled = true;
							break;
						case MediaStreamsKinds.Screen:
							participant.screenSharingEnabled = true;
							break;
					}

					const ontrackData = this.#privateProperties.ontrackData[trackId];
					delete this.#privateProperties.ontrackData[trackId];

					if (ontrackData)
					{
						this.#createRemoteTrack(trackId, ontrackData);
					}
					else
					{
						this.#addPendingSubscription(participant, track);
					}
				}
				else
				{
					this.setLog(`Got a track info with kind ${track.source} (sid: ${data.trackCreated.track.sid}) for a non-existent participant with id ${participantId}`, LOG_LEVEL.WARNING);
				}
			}
		} else if (data?.trackDeleted) {
			try
			{
				const participantId = data.trackDeleted.publisher;
				const trackId = data.trackDeleted.shortId;
				const pendingSubscription = this.#privateProperties.pendingSubscriptions[participantId]?.[trackId];

				if (pendingSubscription)
				{
					clearTimeout(pendingSubscription.timeout);
					delete this.#privateProperties.pendingSubscriptions[participantId][trackId];
					this.setLog(`Track with id ${trackId} was deleted during subscription attempt, cancel it`, LOG_LEVEL.WARNING);
				}

				if (participantId == this.#privateProperties.userId) return;
				this.#forgetRemoteAudioTrack(trackId, 'track-deleted');
				this.setLog(`Start deleting a track with id ${trackId} from a participant with id ${participantId} `, LOG_LEVEL.INFO);
				const participant = this.#privateProperties.remoteParticipants[participantId];
				if (!participant)
				{
					this.setLog(`Deleting a track with id ${trackId} failed: can't find a participant with id ${participantId}`, LOG_LEVEL.WARNING);
					return
				}
				const track = Object.values(participant.tracks)?.find(track => track?.id === trackId);
				delete this.#privateProperties.tracksDataFromSocket[trackId];

				if (track)
				{
					if (track.source === MediaStreamsKinds.Microphone)
					{
						participant.audioEnabled = false;
					}
					else if (track.source === MediaStreamsKinds.Camera)
					{
						participant.videoEnabled = false;
					}
					else if (track.source === MediaStreamsKinds.Screen)
					{
						participant.screenSharingEnabled = false;
					}
					participant.removeTrack(track.source);
					this.setLog(`Deleting a track with id ${trackId} from a participant with id ${participantId} (sid: ${participant.sid}) succeeded`, LOG_LEVEL.INFO);
					this.triggerEvents('RemoteMediaRemoved', [participant, track]);
				}
				else
				{
					this.setLog(`Deleting a track with id ${trackId} from a participant with id ${participantId} (sid: ${participant.sid}) failed: can't find a track`, LOG_LEVEL.WARNING);
				}
			}
			catch (e)
			{
				this.setLog(`Deleting a track with id ${trackId} from a participant with id ${participantId} failed: ${e}`, LOG_LEVEL.ERROR);
			}
		}
		else if (data?.trackMuted)
		{
			this.#trackMutedHandler(data.trackMuted);
		}
		else if (data.recorderStatus)
		{
			this.triggerEvents('RecorderStatusChanged', [data.recorderStatus]);
		}
		else if (data?.videoRecorderStatus)
		{
			this.triggerEvents('CloudRecordStatusChanged', [data.videoRecorderStatus]);
		}
		else if (data?.trickle) {
			this.#addIceCandidate(data.trickle);
		}
		else if (data?.newMessage)
		{
			this.#processMessage(data.newMessage);
		}
		else if (data?.handRaised) {
			const participant = this.#privateProperties.remoteParticipants[data.handRaised.participantId];
			if (participant)
			{
				participant.isHandRaised = data.handRaised.isHandRaised;
				this.triggerEvents('HandRaised', [participant]);
			}
		} else if (data?.speakersChanged) {
			this.#speakerChangedHandler(data)
		} else if (data?.connectionQuality) {
			if (!data.connectionQuality.updates)
			{
				return;
			}
			const participants = {};
			const participantsToUpdate = { ...this.#privateProperties.remoteParticipants };

			data.connectionQuality.updates.forEach(participant => {
				Object.values(participantsToUpdate).forEach(remoteParticipant => {

					const hasGoodQuality = participant.score > this.#privateProperties.minimalConnectionQuality;

					// QoS: show connection quality regardless of camera mute state when QoS is enabled.
					const remoteNeedToSetScore = isQoSEnabled()
						? participant.participantSid === remoteParticipant.sid && !remoteParticipant.screenSharingEnabled
						: participant.participantSid === remoteParticipant.sid
							&& (!remoteParticipant.isMutedVideo || !remoteParticipant.connectionQuality)
							&& !remoteParticipant.screenSharingEnabled;

					if (remoteNeedToSetScore) {
						participants[remoteParticipant.userId] = participant.score;
						// commented out for now, since a lot of log generated by this
						//this.setLog(`Quality of connection with a participant with id ${remoteParticipant.userId} (sid: ${remoteParticipant.sid}) changed to ${participant.score}`, hasGoodQuality ? LOG_LEVEL.INFO : LOG_LEVEL.WARNING);
						this.#privateProperties.remoteParticipants[remoteParticipant.userId].connectionQuality = participant.score;
					}

					const isLocalVideoMuted = this.#privateProperties.localTracks[MediaStreamsKinds.Camera]
						&& this.#privateProperties.localTracks[MediaStreamsKinds.Camera].muted;

					if (this.#privateProperties.monitoringServerUrl)
					{
						if (participant.participantSid === this.#privateProperties.localParticipantSid)
						{
							this.addValidatedMonitoringMetric({
								metricKey: MONITORING_METRICS.CONN_SCORE_CURRENT,
								metricValue: participant.score,
							});
						}
					}

					// QoS: show local quality regardless of camera mute state when QoS is enabled.
					const localNeedToSetScore = isQoSEnabled()
						? participant.participantSid === this.#privateProperties.localParticipantSid
							&& !this.#privateProperties.localTracks[MediaStreamsKinds.Screen]
						: participant.participantSid === this.#privateProperties.localParticipantSid
							&& (!isLocalVideoMuted || !this.#privateProperties.localConnectionQuality)
							&& !this.#privateProperties.localTracks[MediaStreamsKinds.Screen];

					if (localNeedToSetScore)
					{
						participants[this.#privateProperties.userId] = participant.score;
						this.#privateProperties.localConnectionQuality = participant.score;
						// commented out for now, since a lot of log generated by this
						//this.setLog(`Quality of connection with a mediaserver changed to ${participant.score}`, hasGoodQuality ? LOG_LEVEL.INFO : LOG_LEVEL.WARNING);
						// this.#toggleRemoteParticipantVideo(Object.keys(participantsToUpdate), hasGoodQuality);
					}
				});
			});
			this.triggerEvents('ConnectionQualityChanged', [participants]);
		}
		// QoSState: server-evaluated quality state per participant (QoS feature, DTO-01 NORMATIVE).
		// state: 'neutral'|'medium'|'bad'; reason: 'none'|'network'|'loss'|'cpu'|'bandwidth'.
		// participantId is the sessionID and used directly as userId for tile addressing.
		else if (isQoSEnabled() && data?.[CONTRACT_QOS_STATE_KEY])
		{
			const qosStateData  = data[CONTRACT_QOS_STATE_KEY];
			// participantId from the server is the sessionID; used as-is for participant lookup.
			const participantId = qosStateData[CONTRACT_QOS_STATE_FIELD_PARTICIPANT_ID];
			const remoteParticipant = this.#privateProperties.remoteParticipants[participantId];

			if (remoteParticipant)
			{
				// Store QoS state on the participant — same pattern as connectionQuality.
				remoteParticipant.qosState  = qosStateData[CONTRACT_QOS_STATE_FIELD_STATE]  || 'neutral';
				remoteParticipant.qosReason = qosStateData[CONTRACT_QOS_STATE_FIELD_REASON] || 'none';

				// Log received server state for remote participant.
				qosLogger.logServerState(qosStateData, false);

				// Emit QoSStateChanged for remote participant directly from server data (no resolver needed).
				this.triggerEvents('QoSStateChanged', [{
					participantId,
					qosState:  remoteParticipant.qosState,
					qosReason: remoteParticipant.qosReason,
				}]);
			}
			else if (String(participantId) === String(this.#privateProperties.userId))
			{
				// Local participant: parse state/reason/notify per DTO-01.
				const serverState  = qosStateData[CONTRACT_QOS_STATE_FIELD_STATE]  || 'neutral';
				const serverReason = qosStateData[CONTRACT_QOS_STATE_FIELD_REASON] || 'none';
				const serverNotify = Boolean(qosStateData[CONTRACT_QOS_STATE_FIELD_NOTIFY]);

				this.#privateProperties.localQosState  = serverState;
				this.#privateProperties.localQosReason = serverReason;

				// Log received server state for self.
				qosLogger.logServerState(qosStateData, true);

				// Record timestamp for downlink-staleness detection.
				this.#qosLastServerStateTs = Date.now();

				// server notify=true: trigger notification immediately (server-throttled, no local anti-spam).
				if (serverNotify)
				{
					this.triggerEvents('QoSNotifyRequested', [{ participantId }]);
				}

				// The resolver will emit QoSStateChanged on the next stats tick.
				// If stats loop is not yet running, run the resolver once immediately so state is not lost.
				if (this.#qosResolver && !this.#privateProperties.callStatsInterval)
				{
					const resolved = this.#qosResolver.resolveSelfQos(
						serverState,
						serverReason,
						true, // freshly received — server state is definitely fresh
						'neutral',
						'none',
					);
					this.triggerEvents('QoSStateChanged', [{
						participantId,
						qosState:  resolved.state,
						qosReason: resolved.reason,
						source:    resolved.source,
					}]);
				}
			}
		} else if (data.pongResp) {
			this.#privateProperties.rtt = Date.now() - data.pongResp.lastPingTimestamp
			this.#resetPingTimeout()
		}
		else if (data?.sidChanged)
		{
			// The server may move a session to another sid outside a reconnection. The own sid tells the
			// local speaker from a remote one, and the sid of a participant addresses his subscriptions
			// and is matched in participantLeft - so both sides of the signal are written here.
			const participantId = data.sidChanged.participantId;
			const newSid = data.sidChanged.newSid;

			this.setLog(`Got sidChanged for a participant with id ${participantId} (new sid: ${newSid})`, LOG_LEVEL.INFO);

			// The id arrives as the server printed it, and the own one is kept as a string, so the
			// comparison stays loose - as it is everywhere else this file matches an id against our own.
			// eslint-disable-next-line eqeqeq
			if (participantId == this.#privateProperties.userId)
			{
				if (newSid)
				{
					this.#privateProperties.localParticipantSid = newSid;
				}

				return;
			}

			this.#refreshParticipantSid(participantId, newSid);
		} else if (data.leave) {
			this.setLog(`Got leave signal with ${data.leave.reason} reason`, LOG_LEVEL.WARNING);
			this.#beforeDisconnect({
				initiatedByUser: true,
				destroySocket: true,
			});

			const reasonsToReconnect = ['CHANGING_MEDIA_SERVER', 'FULL_RECONNECT_NEEDED', 'STATE_MISMATCH'];

			if (
				(data.leave.canReconnect || reasonsToReconnect.includes(data.leave.reason)) &&
				data.leave.reason !== "SIGNALING_DUPLICATE_PARTICIPANT")
			{
				this.#privateProperties.lastReconnectionReason = ReconnectionReason.LeaveCommand;
				this.#reconnect({
					reconnectionReason: 'GOT_LEAVE_SIGNAL',
					reconnectionReasonInfo: `Leave reason ${data.leave.reason}`,
				});
			}
			else
			{
				this.#privateProperties.canReconnect = false;
				this.triggerEvents('Failed', [
					{
						name: data.leave.reason,
						leaveInformation: {code: data.leave.code, reason: data.leave.reason}
					}]);
			}
		}
		else if (data?.onErrorResponse)
		{
			this.setLog(`Got signaling error: ${data.onErrorResponse.message}`, LOG_LEVEL.ERROR);
		}
		else if (data?.onActionSent)
		{
			if (data?.onActionSent.changeSettings)
			{
				this.#settingsChangedHandler(data.onActionSent.changeSettings);
			}
			else if (data?.onActionSent.givePermissions)
			{
				this.#userPermissionsChanged(data.onActionSent.givePermissions);
			}
			else if (data?.onActionSent.participantMuted)
			{
				this.#participantMutedHandler(data.onActionSent.participantMuted);
			}
			else if (data?.onActionSent.allParticipantsMuted)
			{
				this.#allParticipantsMutedHandler(data.onActionSent.allParticipantsMuted);
			}
			else if (data?.onActionSent.updateRole)
			{
				this.#updateRoleHandler(data.onActionSent.updateRole);
			}
			else if (data?.onActionSent.switchConnectionType)
			{
				this.triggerEvents('ConnectionTypeChanged', [data?.onActionSent.switchConnectionType]);
			}
		}
	};

	socketOnOpenHandler() {
		window.addEventListener('unload', this.sendLeaveBound);
	};

	socketOnCloseHandler(e) {
		this.#beforeDisconnect();

		if (e?.code && e?.code !== 1005)
		{
			this.setLog(`Socket closed with a code ${e.code}, reconnecting`, LOG_LEVEL.ERROR);
			this.#privateProperties.lastReconnectionReason = ReconnectionReason.WsTransportClosed;
			this.#reconnect({
				reconnectionReason: 'WS_CONNECTION_CLOSED',
				reconnectionReasonInfo: `Socket closed with a code ${e.code}`,
			});
		}
		else
		{
			this.setLog(`Socket closed with a code ${e.code}`, LOG_LEVEL.ERROR);
		}
	};
	socketOnErrorHandler() {
		this.setLog(`Got a socket error`, LOG_LEVEL.ERROR);
	};
	async onIceCandidate(target, event) {
		if (!event.candidate) return;

		if (Util.useTcpSdp() && event.candidate.protocol !== 'tcp')
		{
			return;
		}

		const trickle = {
			candidateInit: JSON.stringify({
				candidate: event.candidate.candidate,
				sdpMid: event.candidate?.sdpMid,
				sdpMLineIndex: event.candidate?.sdpMLineIndex,
				usernameFragment: event.candidate?.usernameFragment
			})
		};

		if (target) {
			trickle.target = target;
		}

		const pcType = target
			? 'RECEPIENT'
			: 'SENDER';

		this.setLog('pcType: '+pcType+' Send local ICE candidate', LOG_LEVEL.INFO);
		this.setLog(JSON.stringify(trickle), LOG_LEVEL.INFO);

		this.#sendSignal({ trickle });
	};
	onConnectionStateChange(subscriber) {
		const state = subscriber
			? this.recipient.connectionState
			: this.sender.connectionState

		if (state === 'failed' && !this.#privateProperties.isReconnecting)
		{
			this.setLog(`State of ${subscriber ? 'recipient' : 'sender'} peer connection changed to ${state}, reconnecting`, LOG_LEVEL.WARNING);
			if (this.#privateProperties.peerConnectionFailed)
			{
				return;
			}

			this.#privateProperties.peerConnectionFailed = true;

			if (this.#privateProperties.monitoringServerUrl)
			{
				this.addMonitoringEvents({
					name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_REFUSED,
					withCounter: true,
				});
			}
			this.#beforeDisconnect({ destroySocket: true });
			if (this.#privateProperties.canReconnect)
			{
				this.#privateProperties.lastReconnectionReason = ReconnectionReason.PeerConnectionFailed;
				this.#reconnect({
					reconnectionReason: 'ON_CONNECTION_STATE_CHANGED',
					reconnectionReasonInfo: `State of ${subscriber ? 'recipient' : 'sender'} peer connection changed to ${state}`,
				});
			}
		}
		else if (state === 'failed' || state === 'disconnected')
		{
			const logMessage = `State of ${subscriber ? 'recipient' : 'sender'} PEER CONNECTION changed to ${state}`;
			this.setLog(logMessage, LOG_LEVEL.WARNING);
		}
		else if (state === 'connected')
		{
			this.#checkMediaSwitchConnected();
			this.#maybeCloseMediaSwitchWindow();
		}
	}

	#isMediaPathConnected()
	{
		// The switch is complete only when the receiving (recipient) path is up AND every source the engine
		// said this participant would publish is actually published and its sending (sender) path is up.
		// Keying on the full expected set — not just "any outgoing track" — keeps the deadline and the
		// window in place while a slower source (camera/screen still capturing) has not published yet, so
		// its later offer is still bounded. With no expected sources the path is subscribe-only: the
		// recipient being up is enough.
		const recipientIsUp = this.recipient?.connectionState === 'connected';
		if (!recipientIsUp)
		{
			return false;
		}

		const expectedSources = this.#privateProperties.expectedMediaSwitchSources;
		if (!expectedSources || expectedSources.length === 0)
		{
			return true;
		}

		const senderIsUp = this.sender?.connectionState === 'connected';
		if (!senderIsUp)
		{
			return false;
		}

		const publishedSources = new Set(
			(this.sender?.getSenders?.() || [])
				.map((sender) => sender.track?.source)
				.filter((source) => source !== undefined && source !== null),
		);

		return expectedSources.every((source) => publishedSources.has(source));
	}

	#checkMediaSwitchConnected()
	{
		// The switch watchdog is released on real media connectivity, not on a publish acknowledgement.
		if (this.#privateProperties.duringMediaSwitch && this.#isMediaPathConnected())
		{
			this.triggerEvents('MediaConnected', []);
		}
	}

	isMediaSwitchInProgress(): boolean
	{
		return this.#privateProperties.duringMediaSwitch === true;
	}

	#dropExpectedMediaSwitchSource(source)
	{
		if (!this.#privateProperties.duringMediaSwitch)
		{
			return;
		}

		const expected = this.#privateProperties.expectedMediaSwitchSources;
		if (!expected || !expected.includes(source))
		{
			return;
		}

		// The source will not publish for this switch (capture failed or the user turned it off), so it no
		// longer blocks readiness: the remaining healthy path, subscribe-only included, must not be held to
		// the deadline waiting for a sender that will never appear.
		this.#privateProperties.expectedMediaSwitchSources = expected.filter((entry) => entry !== source);
		this.#checkMediaSwitchConnected();
		this.#maybeCloseMediaSwitchWindow();
	}

	#maybeCloseMediaSwitchWindow()
	{
		// The switch window (and its per-offer answer timeout) must cover the whole initial renegotiation
		// series, but no longer: once the media path is connected and the offer queue has drained, close
		// it so ordinary later renegotiation (camera/screen toggles on an established SFU call) is not
		// subjected to the switch answer-timeout and a false reconnect.
		if (!this.#privateProperties.duringMediaSwitch
			|| this.#privateProperties.offersStack > 0
			|| this.#privateProperties.isWaitAnswer)
		{
			return;
		}

		if (!this.#isMediaPathConnected())
		{
			return;
		}

		this.#privateProperties.duringMediaSwitch = false;
		this.#clearAnswerTimer();
	}

	onIceConnectionStateChange(subscriber)
	{
		const state = subscriber
			? this.recipient.iceConnectionState
			: this.sender.iceConnectionState;

		const logMessage = `State of ${subscriber ? 'recipient' : 'sender'} ICE connection changed to ${state}`;

		if (state === 'failed' || state === 'disconnected')
		{
			this.setLog(logMessage, LOG_LEVEL.WARNING);
		}
		else
		{
			this.setLog(logMessage, LOG_LEVEL.INFO);
		}
	}

	#resetPingTimeout() {
		this.#clearPingTimeout()
		if (!this.#privateProperties.pingTimeoutDuration) {
			return;
		}
		this.#privateProperties.pingTimeout = setTimeout(() => {
			this.setLog('Ping signal was not received, reconnecting', LOG_LEVEL.WARNING);
			this.#beforeDisconnect();
			this.#privateProperties.lastReconnectionReason = ReconnectionReason.PingPongMissed;
			this.#reconnect({
				reconnectionReason: 'PING_SIGNAL_NOT_RECEIVED',
				reconnectionReasonInfo: ``,
			});
		}, this.#privateProperties.pingTimeoutDuration);
	}


	#clearPingTimeout() {
		if (this.#privateProperties.pingTimeout) {
			clearTimeout(this.#privateProperties.pingTimeout);
		}
	}

	#startPingInterval() {
		this.#clearPingInterval()
		this.#resetPingTimeout()
		if (!this.#privateProperties.pingIntervalDuration) {
			return;
		}
		this.#privateProperties.pingPongInterval = setInterval(() => {
			this.#sendPing();
		}, this.#privateProperties.pingIntervalDuration);
	}

	#clearPingInterval() {
		this.#clearPingTimeout();
		if (this.#privateProperties.pingPongInterval) {
			clearInterval(this.#privateProperties.pingPongInterval);
		}
	}

	#sendPing() {
		this.#sendSignal({
			pingReq: {
				timestamp: Date.now(),
				rtt: this.#privateProperties.rtt
			}
		});
	}

	on(eventType, handler) {
		this.#privateProperties.events.set(eventType, handler)
		return this
	}
	off(eventType) {
		if (this.#privateProperties.events.has(eventType)) {
			return this.#privateProperties.events.delete(eventType)
		}
		return this
	}

	triggerEvents(eventType, args) {
		if (this.#privateProperties.events.has(eventType)) {
			const event = this.#privateProperties.events.get(eventType)
			try {
				if (args) {
					event(...args)
				} else {
					event()
				}
			} catch (error) {
				// String() and not error.message: a listener may throw anything, and message would be
				// undefined for everything that is not an Error
				this.setLog(`${eventType} callback error: ${String(error)}`, LOG_LEVEL.ERROR)
			}
		}
	}

	isRecordable() {
		console.log('isRecordable')
	}

	setBitrate(bitrate, MediaStreamKind) {
		this.setLog('Start setting bitrate', LOG_LEVEL.INFO);
		let track;
		let isSimulcast;
		switch (MediaStreamKind) {
			case MediaStreamsKinds.Camera:
				track = this.#privateProperties.cameraStream.getVideoTracks[0];
				isSimulcast = this.#privateProperties.videoSimulcast;
				break;
			case MediaStreamsKinds.Microphone:
				track = this.#privateProperties.microphoneStream.getAudioTracks[0];
				break;
			case MediaStreamsKinds.Screen:
				track = this.#privateProperties.screenStream.getVideoTracks[0];
				break;
		}
		const senders = this.sender.getSenders()

		// Keep the microphone soft ceiling durable: a video quality switch iterates all senders and
		// must not lift it. Clamp the passed bitrate only when this call targets the mic; otherwise
		// clamp the mic sender's existing ceiling so an incidental pass leaves it unchanged.
		const protectAudio = Util.isAudioLossResilienceEnabled() && this.#isGroupRoom();
		const micSender = protectAudio ? this.#getSender(MediaStreamsKinds.Microphone) : null;

		senders.forEach( (sender) => {
			const params = sender.getParameters();
			if(!params || !params.encodings || params.encodings.length === 0)
			{
				this.setLog('Setting bitrate failed: has no encodings in the sender parameters', LOG_LEVEL.WARNING);
			}
			else
			{
				params.encodings.forEach(encoding => {
					if (protectAudio && sender === micSender) {
						encoding.maxBitrate = clampAudioBitrate(MediaStreamKind === MediaStreamsKinds.Microphone ? bitrate : encoding.maxBitrate)
						// Reassert audio priority alongside every mic setBitrate: legacy has no #updateSender
						// queue, so a concurrent setBitrate would otherwise drop the priority until re-publish.
						encoding.networkPriority = 'high'
						encoding.priority = 'high'
					} else if (isSimulcast) {
						encoding.maxBitrate = bitrate < this.#privateProperties.defaultSimulcastBitrate[encoding.rid] ? bitrate : this.#privateProperties.defaultSimulcastBitrate[encoding.rid]
					} else {
						encoding.maxBitrate = bitrate
					}
				})
				// Handle the rejection and log success only once it resolves: the mic branch now sets
				// priority/networkPriority, which a browser may reject even when maxBitrate is fine, and an
				// unhandled rejection plus a premature success log would otherwise hide that silent back-off.
				sender.setParameters(params)
					.then(() => this.setLog('Setting bitrate succeeded', LOG_LEVEL.INFO))
					.catch((e) => this.setLog(`Setting bitrate failed: ${e}`, LOG_LEVEL.WARNING));
			}
		});
	}

	async #setAudioSenderParams()
	{
		await setAudioSenderParams(
			this.#getSender(MediaStreamsKinds.Microphone),
			AUDIO_MAX_BITRATE,
			(message, level) => this.setLog(message, level),
		);
	}

	#addPendingPublication(trackId, source)
	{
		addBoundedInflightCid(this.#privateProperties.ownInflightPublicationCids, trackId);
		// Track the latest publication cid per source so a late signal from an earlier, superseded
		// publication can be dropped instead of clobbering the current one.
		this.#privateProperties.latestPublicationCidBySource[source] = trackId;
		// Cancel any timer still armed for the same trackId before replacing it, so a stale one can't
		// later fire and delete the new entry / reset shared state.
		clearTimeout(this.#privateProperties.pendingPublications[trackId]);
		this.#privateProperties.pendingPublications[trackId] = setTimeout(() =>
		{
			delete this.#privateProperties.pendingPublications[trackId];

			// A newer publication for this source has superseded us: leave the shared audio state and the
			// failure reporting to it, only clean up our own entry above.
			if (!isCurrentPublication(trackId, source, this.#privateProperties.latestPublicationCidBySource))
			{
				return;
			}

			if (source === MediaStreamsKinds.Microphone)
			{
				// On timeout no track was created, so no server signal will drain the audio queue. Reset
				// both deferred states, otherwise a deferred disable re-arms audioQueue on DISABLE with no
				// known sid and it stays stuck until reconnect.
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
			}

			// Signaling timeout (no trackCreated), not a final capture failure: keep the source expected so the
			// switch watchdog recovers instead of falsely completing on a publication that was never confirmed.
			this.onPublishFailed(source, { finalCaptureFailure: false });
		}, this.#privateProperties.publicationTimeout);
	}

	#addPendingSubscription(participant, track, tries)
	{
		clearTimeout(this.#privateProperties.pendingSubscriptions[participant.userId]?.[track.sid]?.timeout);
		if (!this.#privateProperties.pendingSubscriptions[participant.userId])
		{
			this.#privateProperties.pendingSubscriptions[participant.userId] = {};
		}

		if (tries === undefined)
		{
			tries = this.#privateProperties.subscriptionTries;
		}

		const timeout = setTimeout(() => {
			this.setLog(`Track ${track.sid} with kind ${track.source} for a participant with id ${participant.userId} (sid: ${participant.sid}) was not received, trying to subscribe to it`, LOG_LEVEL.WARNING);
			if (this.#privateProperties.monitoringServerUrl)
			{
				this.addMonitoringEvents({
					name: MONITORING_EVENTS_NAME_LIST.TRACK_SUBSCRIPTION_DELAY,
					withCounter: true,
				});
			}

			if (tries > 0)
			{
				this.#addPendingSubscription(participant, track, tries - 1)
				this.#changeSubscriptionToTrack(track.sid, participant.sid, true);
			}
			else
			{
				this.setLog(`Subscription to track ${track.sid} with kind ${track.source} for a participant with id ${participant.userId} (sid: ${participant.sid}) failed`, LOG_LEVEL.ERROR);
				if (this.#privateProperties.monitoringServerUrl)
				{
					this.addMonitoringEvents({
						name: MONITORING_EVENTS_NAME_LIST.TRACK_SUBSCRIPTION_FAILED,
						withCounter: true,
					});
				}

				if (!participant.hasFailedSubscription(track.source))
				{
					const data = {
						eventName: 'SubscriptionFailed',
						trackSource: track.source,
						trackId: track.id,
						userId: participant.userId,
					};

					this.sendMessage(JSON.stringify(data));
				}

				this.triggerEvents('TrackSubscriptionFailed', [{participant: participant, track: track}]);
			}
		}, this.#privateProperties.subscriptionTimeout);

		this.#privateProperties.pendingSubscriptions[participant.userId][track.sid] = {
			timeout,
			tries,
		};
	}

	setCodec(transceiver)
	{
		if (!('getCapabilities' in RTCRtpReceiver)) {
			return;
		}
		const cap = RTCRtpReceiver.getCapabilities('video');
		if (!cap) return;
		const matched = [];
		const partialMatched = [];
		const unmatched = [];
		cap.codecs.forEach((c) => {
			const codec = c.mimeType.toLowerCase();
			if (codec === 'audio/opus') {
				matched.push(c);
				return;
			}
			const matchesVideoCodec = codec === `video/${this.#privateProperties.codec}`;
			if (!matchesVideoCodec) {
				unmatched.push(c);
				return;
			}
			// for h264 codecs that have sdpFmtpLine available, use only if the
			// profile-level-id is 42e01f for cross-browser compatibility
			if (this.#privateProperties.codec === 'h264') {
				if (c.sdpFmtpLine && c.sdpFmtpLine.includes('profile-level-id=42e01f')) {
					matched.push(c);
				} else {
					partialMatched.push(c);
				}
				return;
			}

			matched.push(c);
		});

		if ('setCodecPreferences' in transceiver) {
			// console.log('setCodecPreferences', this.#privateProperties.codec, matched, partialMatched, unmatched);
			transceiver.setCodecPreferences(matched.concat(partialMatched, unmatched));
		}
	}

	async publishTrack(MediaStreamKind, MediaStreamTrack, StreamQualityOptions = {}) {
		if (!this.sender)
		{
			this.setLog(`Publishing a track before a peer connection was created, ignoring`, LOG_LEVEL.WARNING);
			if (MediaStreamKind === MediaStreamsKinds.Microphone)
			{
				// No peer connection: no addTrack signal is sent and no timeout is armed, so nothing
				// will drain the audio queue for this publish - free it to keep mute/unmute working.
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
			}
			else if (MediaStreamKind === MediaStreamsKinds.Camera)
			{
				// Same for the camera queue; the capture is kept, the engine publishes it on connecting.
				this.setLog(
					'Publishing the camera deferred until the peer connection exists: releasing the video queue',
					LOG_LEVEL.INFO,
				);
				this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
			}
			// Same reason as the queues above: no publication started, so neither a confirmation nor a
			// deadline will ever report a result - a republication that ends here would leave its window
			// open and every enable* of this kind suppressed until the call ends. Only the window is
			// closed: the attempt it spent is not bought back by an ending that published nothing.
			this.#closeRepublicationWindow(MediaStreamKind);
			return;
		}

		this.setLog(`Start publishing a track with kind ${MediaStreamKind}`, LOG_LEVEL.INFO);

		try {
			for (let keys in StreamQualityOptions ) {
				this.#privateProperties[`${keys}`] = StreamQualityOptions[keys]
			}

			const source = MediaStreamKind;
			MediaStreamTrack.source = source;
			if (source === MediaStreamsKinds.Camera) {
				if( this.#privateProperties.videoSimulcast) {
					const { width, height } = this.#getPublishedVideoSize(MediaStreamTrack);

					const sender = this.#getSender(MediaStreamsKinds.Camera);
					if (sender)
					{
						await sender.replaceTrack(MediaStreamTrack);
						this.#updateVideoEncodings(sender, MediaStreamTrack);
						this.setLog(`Publishing a track with kind ${MediaStreamKind} via replace track succeeded`, LOG_LEVEL.INFO);
						this.triggerEvents('PublishSucceed', [MediaStreamsKinds.Camera]);
						return;
					}
					else
					{
						const encodings = this.#getEncodingsFromVideoWidth(width);

						this.setLog('Add sender transceiver - direction: sendonly', LOG_LEVEL.INFO);
						const transceiver = this.sender.addTransceiver(MediaStreamTrack, {
							direction: 'sendonly',
							streams: [this.#privateProperties.cameraStream],
							sendEncodings: MediaStreamTrack.sendEncodings || encodings,
						});

						this.setCodec(transceiver)

						this.#addPendingPublication(MediaStreamTrack.id, source);

						this.#sendSignal({
							"addTrack":  {
								"cid":  MediaStreamTrack.id,
								"type":  "VIDEO",
								"width":  width,
								"height":  height,
								"source":  source,
								"layers":  this.#getLayersFromEncodings(width, height, encodings),
							}
						});
					}
				} else {
					const sender = this.#getSender(MediaStreamsKinds.Camera);
					if (sender)
					{
						await sender.replaceTrack(MediaStreamTrack);
						this.setLog(`Publishing a track with kind ${MediaStreamKind} via replace track succeeded`, LOG_LEVEL.INFO);
						this.triggerEvents('PublishSucceed', [MediaStreamsKinds.Camera]);
						return;
					}
					else
					{
						this.setLog('Add sender transceiver - direction: sendonly', LOG_LEVEL.INFO);
						this.sender.addTransceiver(MediaStreamTrack, {
							direction: 'sendonly'
						});
						this.setBitrate(this.#privateProperties.videoBitrate, MediaStreamsKinds.Camera)

						const width = MediaStreamTrack.getSettings().width
						const height = MediaStreamTrack.getSettings().height

						this.#addPendingPublication(MediaStreamTrack.id, source);

						this.#sendSignal({
							"addTrack":  {
								"cid":  MediaStreamTrack.id,
								"type":  "VIDEO",
								"width":  width,
								"height":  height,
								"source":  source,
							}
						});
					}
				}
			} else if (source === MediaStreamsKinds.Microphone) {
				const sender = this.#getSender(MediaStreamsKinds.Microphone);
				const hasKnownSid = Boolean(this.#privateProperties.localTracks[MediaStreamsKinds.Microphone]?.sid);
				if (sender && hasKnownSid)
				{
					await sender.replaceTrack(MediaStreamTrack);
					this.setLog(`Publishing a track with kind ${MediaStreamKind} via replace track succeeded`, LOG_LEVEL.INFO);
					this.triggerEvents('PublishSucceed', [MediaStreamsKinds.Microphone]);
					return;
				}

				if (sender)
				{
					// Sender alive but sid unknown - reuse transceiver and re-signal to obtain a fresh sid
					await sender.replaceTrack(MediaStreamTrack);
					this.setLog(`Re-signaling microphone publication to restore a lost sid`, LOG_LEVEL.INFO);
				}
				else
				{
					this.sender.addTransceiver(MediaStreamTrack, {
						direction: 'sendonly'
					});
				}

				this.#addPendingPublication(MediaStreamTrack.id, source);

				this.#sendSignal({
					"addTrack":  {
						"cid" : MediaStreamTrack.id,
						"source":  source
					}
				});
			} else if (source === MediaStreamsKinds.Screen) {
				const sender = this.#getSender(source);
				const hasKnownSid = Boolean(this.#privateProperties.localTracks[source]?.sid);
				if (sender && hasKnownSid)
				{
					await sender.replaceTrack(MediaStreamTrack);
					this.setLog(`Publishing a track with kind ${MediaStreamKind} via replace track succeeded`, LOG_LEVEL.INFO);
					// The sharing case of #onLocalMediaRendererAdded is subscribed to this event, so it is
					// what rebuilds the local preview around the new track and clears waitingLocalScreenShare.
					this.triggerEvents('PublishSucceed', [source]);

					return;
				}

				if (sender)
				{
					// Sender alive but sid unknown - reuse transceiver and re-signal to obtain a fresh sid
					await sender.replaceTrack(MediaStreamTrack);
					this.setLog(`Re-signaling screen publication to restore a lost sid`, LOG_LEVEL.INFO);
				}
				else
				{
					this.sender.addTransceiver(MediaStreamTrack, {
						direction: 'sendonly'
					});
				}

				const width = MediaStreamTrack.getSettings().width
				const height = MediaStreamTrack.getSettings().height

				this.#addPendingPublication(MediaStreamTrack.id, source);

				this.#sendSignal({
					"addTrack":  {
						"cid":  MediaStreamTrack.id,
						"type":  "VIDEO",
						"width":  width,
						"height":  height,
						"source":  source,
					}
				});
			} else if (source === MediaStreamsKinds.ScreenAudio) {
				const sender = this.#getSender(source);
				const hasKnownSid = Boolean(this.#privateProperties.localTracks[source]?.sid);
				if (sender && hasKnownSid)
				{
					await sender.replaceTrack(MediaStreamTrack);
					this.setLog(`Publishing a track with kind ${MediaStreamKind} via replace track succeeded`, LOG_LEVEL.INFO);
					// No PublishSucceed for this kind: every subscriber of the event ignores sharing audio,
					// only the sharing video track has a local renderer to rebuild.

					return;
				}

				if (sender)
				{
					// Sender alive but sid unknown - reuse transceiver and re-signal to obtain a fresh sid
					await sender.replaceTrack(MediaStreamTrack);
					this.setLog(`Re-signaling screen audio publication to restore a lost sid`, LOG_LEVEL.INFO);
				}
				else
				{
					this.sender.addTransceiver(MediaStreamTrack, {
						direction: 'sendonly'
					});
				}

				this.#addPendingPublication(MediaStreamTrack.id, source);

				this.#sendSignal({
					"addTrack":  {
						"cid" : MediaStreamTrack.id,
						"source":  source
					}
				});
			}

			this.#privateProperties.offersStack++;
			await this.sendOffer();
			if (source === MediaStreamsKinds.Microphone && Util.isAudioLossResilienceEnabled() && this.#isGroupRoom())
			{
				await this.#setAudioSenderParams();
			}
		}
		catch (e)
		{
			if (MediaStreamKind === MediaStreamsKinds.Microphone)
			{
				// Immediate publish failure: cancel any armed publication timeout and free the audio
				// queue. No trackCreated/timeout will drain it otherwise, so a later mute/unmute would
				// only overwrite the occupied queue and early-return via hasQueue.
				clearTimeout(this.#privateProperties.pendingPublications[MediaStreamTrack.id]);
				delete this.#privateProperties.pendingPublications[MediaStreamTrack.id];
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
			}
			this.setLog(`Publishing a track with kind ${MediaStreamKind} failed: ${e}`, LOG_LEVEL.ERROR);
			this.#releaseStream(MediaStreamKind);
			this.onPublishFailed(MediaStreamKind);
		}
	}

	#getMaxEncodingsByVideoWidth(width)
	{
		// https://source.chromium.org/chromium/chromium/src/+/main:third_party/webrtc/video/config/simulcast.cc;l=76;
		if (width >= 960)
		{
			return 3;
		}
		else if (width >= 480)
		{
			return 2;
		}

		return 1;
	}

	/**
	 * The frame size of a track about to be published. Normally the track's own settings, except
	 * that a track carrying the background effect is a MediaStreamTrackGenerator, and a generator
	 * reports no width or height at all - it is a sink the worker writes into, not a capture.
	 * Published on its own settings it looked like a sub-480p source, which buys a single 120 kbps
	 * simulcast layer where the same camera unprocessed gets three and a megabit.
	 *
	 * So the capture behind the effect is asked instead. Anything that is not a composed track is
	 * unaffected, and a size that cannot be established is left to the caller to default.
	 */
	#getPublishedVideoSize(track)
	{
		return backgroundBlurService.getTrackFrameSize(track);
	}

	#getEncodingsFromVideoWidth(width)
	{
		const maxEncodings = this.#getMaxEncodingsByVideoWidth(width);
		const rids = ['q', 'h', 'f'];
		const encodings = [];

		const aspectRation = 16 / 9;
		const maxWidthLimited = Math.ceil(Hardware.maxLocalStreamQualityHeight * aspectRation);
		const maxEncodingsLimited = maxWidthLimited < width
			? this.#getMaxEncodingsByVideoWidth(maxWidthLimited)
			: maxEncodings;

		for (let i = 0; i < 3; i++)
		{
			const rid = rids[i];
			encodings.push({
				rid,
				active: i < maxEncodingsLimited,
				maxBitrate: this.#privateProperties.defaultSimulcastBitrate[rid],
				scaleResolutionDownBy: 2 ** Math.max(0, (maxEncodings - 1 - i)),
			});
		}

		return encodings;
	};

	#getLayersFromEncodings(width, height, encodings)
	{
		return encodings.map((encoding, index) =>
		{
			return {
				quality: index,
				width: width / encoding.scaleResolutionDownBy,
				height: height / encoding.scaleResolutionDownBy,
				bitrate: this.#privateProperties.defaultSimulcastBitrate[encoding.rid],
			}
		});
	}

	#updateVideoEncodings(sender, track)
	{
		const params = sender.getParameters();
		const width = this.#getPublishedVideoSize(track).width || Hardware.maxLocalStreamQualityHeight;
		const encodings = this.#getEncodingsFromVideoWidth(width);

		if (params && params.encodings && params.encodings.length)
		{
			params.encodings.forEach((encoding) =>
			{
				const encodingByRid = encodings.find(el => el.rid === encoding.rid);
				if (encodingByRid)
				{
					encoding.active = encodingByRid.active;
					encoding.maxBitrate = encodingByRid.maxBitrate;
					encoding.scaleResolutionDownBy = encodingByRid.scaleResolutionDownBy;
				}
			});
			sender.setParameters(params);
		}
	}

	async changeStreamQuality(StreamQualityOptions) {
		for (let key in StreamQualityOptions) {
			if (this.#privateProperties[`${key}`] !== StreamQualityOptions[key]) {
				this.#privateProperties[`${key}`] = StreamQualityOptions[key]

				if (key === 'videoSimulcast' || (key === 'screenSimulcast' && this.#privateProperties.screenStream)) {
					const kind = key === 'videoSimulcast'
						? MediaStreamsKinds.Camera
						: MediaStreamsKinds.Screen

					if (this.#getSender(kind)) {
						await this.republishTrack(kind, REPUBLISH_REASON.streamQuality)
					}
				} else if ( ['videoBitrate', 'audioBitrate', 'screenBitrate'].includes(key)) {
					const kind = key === 'videoBitrate'
						? MediaStreamsKinds.Camera
						: key === 'screenBitrate'
							? MediaStreamsKinds.Screen
							: MediaStreamsKinds.Microphone

					await this.setBitrate(StreamQualityOptions[key], kind)
				}
			}
		}
	}

	async republishTrack(MediaStreamKind, reason = REPUBLISH_REASON.unknown)
	{
		if (!isKnownMediaStreamKind(MediaStreamKind))
		{
			this.setLog(`Skip republishing a track with an unknown kind ${MediaStreamKind}`, LOG_LEVEL.WARNING);

			return;
		}

		const { tries, isActive } = this.#privateProperties.republication[MediaStreamKind];
		if (tries >= this.#privateProperties.republicationTries || isActive)
		{
			return;
		}

		if (!isRepublishAllowed(MediaStreamKind, Hardware.isCameraOn))
		{
			this.setLog(`Skip republishing a track with kind ${MediaStreamKind}: camera is turned off by user`, LOG_LEVEL.INFO);

			return;
		}

		this.#updateRepublicationState(MediaStreamKind, true);
		this.#chargeForcedRepublication(MediaStreamKind, reason);
		const generation = this.#privateProperties.republication[MediaStreamKind].generation;
		this.setLog(`Start republishing a track with kind ${MediaStreamKind} (reason: ${reason})`, LOG_LEVEL.INFO);
		// Kept outside the try so every ending that lost the window can hand back what this attempt took.
		let capturedTrack = null;
		try {
			await this.unpublishTrack(MediaStreamKind);

			if (!this.#ownsRepublicationWindow(MediaStreamKind, generation))
			{
				return;
			}

			if (this.#abortRepublishing(MediaStreamKind))
			{
				return;
			}

			const track = await this.getTrack(MediaStreamKind);
			capturedTrack = track === GET_LOCAL_AUDIO_SUPERSEDED ? null : track;
			if (!this.#ownsRepublicationWindow(MediaStreamKind, generation))
			{
				this.#settleLostWindowCapture(MediaStreamKind, capturedTrack);

				return;
			}

			if (track === GET_LOCAL_AUDIO_SUPERSEDED) {
				// A newer microphone capture superseded this republish; it owns the device now. Cancel
				// neutrally - no release, no onPublishFailed - and free the republication slot.
				this.setLog(`Republishing a track with kind ${MediaStreamKind} cancelled: capture superseded`, LOG_LEVEL.INFO);
				this.#updateRepublicationState(MediaStreamKind);
				return;
			}
			if (track) {
				if (this.#abortRepublishing(MediaStreamKind))
				{
					return;
				}

				// From here the publication has a deadline of its own: publishTrack arms one and reports
				// through onPublishFailed, which ends the window and applies what it suppressed. Two deadlines
				// over one window would both report the same ending.
				this.#disarmRepublicationDeadline(MediaStreamKind);
				await this.publishTrack(MediaStreamKind, track);
				return;
			}

			this.setLog(`Republishing a track with kind ${MediaStreamKind} failed: has no track`, LOG_LEVEL.ERROR);
		} catch (error) {
			this.setLog(`Republishing a track with kind ${MediaStreamKind} failed: ${error}`, LOG_LEVEL.ERROR);
		}

		if (!this.#ownsRepublicationWindow(MediaStreamKind, generation))
		{
			this.#settleLostWindowCapture(MediaStreamKind, capturedTrack);

			return;
		}

		this.#updateRepublicationState(MediaStreamKind);
		this.#releaseStream(MediaStreamKind);
		this.onPublishFailed(MediaStreamKind);
	}

	// A republication that lost its window publishes nothing itself, so what becomes of the capture it came
	// back with depends on where that capture ended up. The two places another owner can reach a track
	// through are the capture slot of the kind and the sender transmitting it, and the three answers they
	// give are different: transmitted - somebody published it and owns it; in the slot and transmitted by
	// nobody - the kind has a capture and no publication, which is a lit device indicator with nothing on
	// the wire; in neither - nothing points at the track any more and it is this attempt's alone.
	#settleLostWindowCapture(mediaStreamKind, track): void
	{
		if (typeof track?.stop !== 'function')
		{
			return;
		}

		const sender = this.#getSender(mediaStreamKind);
		if (sender?.track === track)
		{
			return;
		}

		const capture = this.#privateProperties[STREAM_SLOT_BY_KIND[mediaStreamKind]];
		if (!capture?.getTracks?.()?.includes(track))
		{
			// #releaseStream is not the way to let this one go: it works on the capture slot of the kind, and
			// by now that slot holds the capture of somebody who is still using it.
			this.setLog(
				`Releasing the capture a republication with kind ${mediaStreamKind} took before it lost its window`,
				LOG_LEVEL.INFO,
			);
			track.onended = null;
			track.stop();

			return;
		}

		if (sender?.track?.readyState === 'live' || this.#isSourceFlowInProgress(mediaStreamKind))
		{
			// The source is on the wire with another capture, or an enable, a mute or a device switch of this
			// kind is still running - and such a flow ends by either publishing what is in the slot or
			// releasing it. Either way the slot has an owner who will settle it.
			return;
		}

		// Nobody else is coming for this one: the deadline of the window has already made its restore, and
		// that restore may well have found no track exactly because this capture had not returned yet. So the
		// source is brought to the state the user holds it in - published if it is on, let go if it is not.
		if (!this.#isSourceOnByUser(mediaStreamKind))
		{
			this.setLog(
				`Releasing the capture with kind ${mediaStreamKind} a republication left unpublished: the source is off`,
				LOG_LEVEL.INFO,
			);
			this.#releaseStream(mediaStreamKind);

			return;
		}

		this.#restorePublicationByCurrentIntent(mediaStreamKind, RESTORE_REASON.captureLeftUnpublished);
	}

	// A flow of this kind that is still running holds the capture slot for as long as it runs, so a
	// republication that lost its window has nothing to decide about what is in the slot.
	#isSourceFlowInProgress(mediaStreamKind): boolean
	{
		if (mediaStreamKind === MediaStreamsKinds.Microphone)
		{
			return this.#privateProperties.audioQueue !== AUDIO_QUEUE.INITIAL
				|| Boolean(this.#privateProperties.switchActiveAudioDeviceInProgress);
		}

		if (mediaStreamKind === MediaStreamsKinds.Camera)
		{
			return this.#privateProperties.videoQueue !== VIDEO_QUEUE.INITIAL
				|| Boolean(this.#privateProperties.switchActiveVideoDeviceInProgress);
		}

		return false;
	}

	#abortRepublishing(mediaStreamKind): boolean
	{
		if (isRepublishAllowed(mediaStreamKind, Hardware.isCameraOn))
		{
			return false;
		}

		this.setLog(`Abort republishing a track with kind ${mediaStreamKind}: camera is turned off by user`, LOG_LEVEL.INFO);
		// The camera is off, so an enable this window suppressed is no longer what the user wants: the marker
		// ends with the window it was made in, or the next onPublishFailed would take it for a fresh press.
		this.#takeSuppressedPublicationIntent(mediaStreamKind);
		this.#updateRepublicationState(mediaStreamKind);
		this.#releaseStream(mediaStreamKind);

		return true;
	}

	// unpublishTrack takes the track out of localTracks before the replacement is confirmed, so every
	// is*Published() reads false in that window. Callers that publish on that answer would race the
	// republication over the same source.
	#isRepublishing(mediaStreamKind): boolean
	{
		return this.#privateProperties.republication[mediaStreamKind]?.isActive === true;
	}

	// The window a republication opened can be closed under it - by the deadline, by a reconnect, by an
	// abort - and by then another republication of the same kind may already own the source. Publishing
	// after that puts a second capture on the wire next to the one that replaced it, so a republication
	// that lost its window stops where it stands and leaves the state to whoever owns it now.
	#ownsRepublicationWindow(mediaStreamKind, generation): boolean
	{
		const entry = this.#privateProperties.republication[mediaStreamKind];
		if (entry?.isActive === true && entry.generation === generation)
		{
			return true;
		}

		this.setLog(
			`Republishing a track with kind ${mediaStreamKind} lost its window and stops without publishing`,
			LOG_LEVEL.WARNING,
		);

		return false;
	}

	#updateRepublicationState(mediaStreamKind, addTry): void
	{
		if (addTry)
		{
			this.#privateProperties.republication[mediaStreamKind].tries++
			this.#privateProperties.republication[mediaStreamKind].isActive = true;
			this.#privateProperties.republication[mediaStreamKind].generation++;
			this.#armRepublicationDeadline(mediaStreamKind);

			return;
		}

		this.#privateProperties.republication[mediaStreamKind].tries = 0;
		this.#closeRepublicationWindow(mediaStreamKind);
	}

	// The budget of forced republications pays for windows that opened, not for messages that asked for
	// one: republishTrack returns without opening a window while a republication of the kind is in
	// flight, while its attempt budget is spent and while the camera is off. Charged on the verdict
	// instead, a burst arriving in any of those states would spend the whole budget on nothing and
	// leave the source without recovery for the rest of the media session.
	#chargeForcedRepublication(mediaStreamKind, reason): void
	{
		if (reason !== REPUBLISH_REASON.subscriptionFailed)
		{
			return;
		}

		this.#privateProperties.forcedRepublications[mediaStreamKind]++;
	}

	// The third statement of the three: this one says only that no republication of this kind is in
	// flight any more, leaving the attempt budget where it is. Taken by the endings that report no
	// result of their own - a confirmed publication and a publication that never reached the transport.
	#closeRepublicationWindow(mediaStreamKind): void
	{
		this.#privateProperties.republication[mediaStreamKind].isActive = false;
		this.#disarmRepublicationDeadline(mediaStreamKind);
	}

	// Inside the window republishTrack awaits a renegotiation and a capture, and either can hang for
	// good. Nothing else would close the window then: every enable* of this kind reads isActive, so a
	// window left open costs a dead source until the call ends. The attempt stays spent - an expired
	// window is not a reason to buy another one.
	#armRepublicationDeadline(mediaStreamKind): void
	{
		this.#disarmRepublicationDeadline(mediaStreamKind);
		this.#privateProperties.republication[mediaStreamKind].deadline = setTimeout(() => {
			this.#privateProperties.republication[mediaStreamKind].deadline = null;
			if (!this.#isRepublishing(mediaStreamKind))
			{
				return;
			}

			this.setLog(
				`Republishing a track with kind ${mediaStreamKind} reported no result in time, closing its window`,
				LOG_LEVEL.WARNING,
			);
			// The ending of a window that brings no confirmation with it, and the only one that has to
			// restore the publication without being asked: the republication took the track off the wire
			// before it hung, and nothing else is coming - neither its own confirmation nor an
			// onPublishFailed, and an enable the user pressed meanwhile is not repeated by the engine. So
			// the restore goes by the state of this moment, which is what a suppressed enable was applied
			// against anyway; whether one was suppressed only tells the journal why it happened.
			const suppressedIntent = this.#takeSuppressedPublicationIntent(mediaStreamKind);
			this.#closeRepublicationWindow(mediaStreamKind);
			this.#restorePublicationByCurrentIntent(
				mediaStreamKind,
				suppressedIntent ? RESTORE_REASON.suppressedEnable : RESTORE_REASON.windowEnded,
			);
		}, this.#privateProperties.publicationTimeout);
	}

	#disarmRepublicationDeadline(mediaStreamKind): void
	{
		clearTimeout(this.#privateProperties.republication[mediaStreamKind].deadline);
		this.#privateProperties.republication[mediaStreamKind].deadline = null;
	}

	// An enable that met the guard changed nothing, and nobody repeats it: the engine drops a second
	// press of the same button as an unchanged state. Remembered here so the ending of the window can
	// bring the source to it.
	#markSuppressedPublicationIntent(mediaStreamKind): void
	{
		this.#privateProperties.republication[mediaStreamKind].enableSuppressed = true;
	}

	#takeSuppressedPublicationIntent(mediaStreamKind): boolean
	{
		const entry = this.#privateProperties.republication[mediaStreamKind];
		const suppressed = entry?.enableSuppressed === true;
		if (entry)
		{
			entry.enableSuppressed = false;
		}

		return suppressed;
	}

	// Goes by the intent of this moment, not by the one that was suppressed: the user may have reversed it
	// while the window was open, and a source they switched off is not brought back here. A source that is
	// still published is not published twice either - publishTrack replaces the track of an existing
	// sender.
	#restorePublicationByCurrentIntent(mediaStreamKind, reason): void
	{
		if (!this.#isSourceOnByUser(mediaStreamKind))
		{
			return;
		}

		this.setLog(RESTORE_REASON_LOG[reason][mediaStreamKind], LOG_LEVEL.INFO);
		if (mediaStreamKind === MediaStreamsKinds.Microphone)
		{
			void this.enableAudio({ calledFrom: 'republicationWindowClosed' });
		}
		else
		{
			void this.enableVideo({ calledFrom: 'republicationWindowClosed' });
		}
	}

	// Screen sharing is deliberately absent: it is never brought back on its own, because a repeat would
	// reopen the system picker.
	#isSourceOnByUser(mediaStreamKind): boolean
	{
		if (this.#privateProperties.mediaMutedBySystem)
		{
			return false;
		}

		if (mediaStreamKind === MediaStreamsKinds.Microphone)
		{
			return !Hardware.isMicrophoneMuted;
		}

		return mediaStreamKind === MediaStreamsKinds.Camera && Hardware.isCameraOn;
	}

	// Giving the attempt budget back and declaring the republication over are two different statements,
	// and making both by one operation is the mistake this whole branch is about. A device change makes
	// only the first: the republication it overlaps publishes this very source and keeps its window
	// until it reports a result of its own.
	#restoreRepublicationBudget(mediaStreamKind): void
	{
		this.#privateProperties.republication[mediaStreamKind].tries = 0;
	}

	async unpublishTrack(MediaStreamKind) {
		this.removeTrack(MediaStreamKind);
		this.setLog(`Start unpublishing a track with kind ${MediaStreamKind}`, LOG_LEVEL.INFO);
		const sender = this.#getSender(MediaStreamKind);

		if (sender) {
			this.sender.removeTrack(sender);
			this.#privateProperties.offersStack++;
			await this.sendOffer();
			this.setLog(`Unpublishing a track with kind ${MediaStreamKind} succeeded`, LOG_LEVEL.INFO);
		}
		else
		{
			this.setLog(`Unpublishing a track with kind ${MediaStreamKind} failed: has no sender for a track`, LOG_LEVEL.ERROR);
		}
	}

	toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle = false) {
		this.#toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle);
	}

	#changeSubscriptionToTrack(trackId, participantId, subscribe)
	{
		this.#sendSignal({
			subscription: {
				trackSids: [trackId],
				subscribe,
				participantTracks: [
					{
						participantSid: participantId,
						trackSids: [trackId],
					},
				],
			}
		});
	}

	#pauseRemoteTrack(userId, trackId, trackSource, pause)
	{
		const participant = this.#privateProperties.remoteParticipants[userId];
		if (!participant)
		{
			this.setLog(`Trying to pause a track with kind ${trackSource} (sid: ${trackId}) for a non-existent participant with id ${userId}`, LOG_LEVEL.WARNING);
			return;
		}

		participant.videoPaused = pause;
		this.#sendSignal({
			trackSetting: {
				trackSids: [trackId],
				disabled: pause,
				quality: this.#calculateVideoQualityForUser(userId, trackSource),
			}
		});
	}

	#calculateVideoQualityForUser(userId, source)
	{
		const participant = this.#privateProperties.remoteParticipants[userId];
		const exactUser = this.#privateProperties.mainStream.userId == userId;
		const exactTrack = this.#privateProperties.mainStream.kind === source;

		let quality = STREAM_QUALITY.LOW;
		if (exactUser && (exactTrack || !participant.screenSharingEnabled))
		{
			quality = STREAM_QUALITY.HIGH;
		}
		else if (!this.#privateProperties.mainStream.userId)
		{
			quality = this.#privateProperties.defaultRemoteStreamsQuality;
		}

		const qualityFromHeight = getStreamQualityFromHeight();
		quality = Math.min(quality, qualityFromHeight);

		return quality;
	}

	#changeRoomStreamsQuality(users, kind)
	{
		this.setLog(`Changing quality of streams; main stream: ${users.userId}, other users: ${users.otherUsers}`, LOG_LEVEL.INFO);

		const mainStreamUserId = users.userId;

		if (mainStreamUserId)
		{
			const participant = this.#privateProperties.remoteParticipants[users.userId];
			if (participant)
			{
				const qualityFromHeight = getStreamQualityFromHeight();
				const quality = kind === MediaStreamsKinds.Camera
					? Math.min(qualityFromHeight, STREAM_QUALITY.HIGH)
					: this.#privateProperties.defaultRemoteStreamsQuality;
				this.#privateProperties.mainStream = { userId: users.userId, kind };
				this.#setStreamQualityFoParticipant(participant, quality);
			}
		}
		else
		{
			this.#privateProperties.mainStream = {};
		}

		users.otherUsers?.forEach((userId) => {
			const participant = this.#privateProperties.remoteParticipants[userId];
			if (participant && (!mainStreamUserId || mainStreamUserId != userId))
			{
				const quality = this.#calculateVideoQualityForUser(userId, MediaStreamsKinds.Camera);
				this.#setStreamQualityFoParticipant(participant, quality);
			}
		});
	}

	#setStreamQualityFoParticipant(participant, quality)
	{
		if (!participant.setStreamQuality(quality))
		{
			return;
		}

		const signalSent = this.#sendSignal({
			trackSetting: {
				quality,
				trackSids: [participant.getTrack(MediaStreamsKinds.Camera).id],
			},
		}, participant.mediaServerId);
		if (signalSent)
		{
			participant.confirmStreamQuality(quality);
		}
	}

	#toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle = false)
	{
		participants.forEach((participant) => {
			const participantId = participant.userId;
			const remoteParticipant = this.#privateProperties.remoteParticipants[participantId];
			const cameraTrack = remoteParticipant?.tracks?.[MediaStreamsKinds.Camera];
			const trackSubscribed = cameraTrack?.subscribed === true;
			const needChangeLocalVideoMute = remoteParticipant?.isLocalVideoMute === showVideo;

			if (
				trackSubscribed
				&& showVideo
				&& !remoteParticipant.isLocalVideoMute
				&& !remoteParticipant.isMutedVideo
			)
			{
				const quality = this.#calculateVideoQualityForUser(participantId, MediaStreamsKinds.Camera);
				this.#setStreamQualityFoParticipant(remoteParticipant, quality);
			}
			else if (trackSubscribed && needChangeLocalVideoMute)
			{
				remoteParticipant.isLocalVideoMute = !showVideo;

				if (remoteParticipant.isMutedVideo)
				{
					return;
				}

				this.#pauseRemoteTrack(
					remoteParticipant.userId,
					remoteParticipant.tracks[MediaStreamsKinds.Camera].id,
					remoteParticipant.tracks[MediaStreamsKinds.Camera].source,
					remoteParticipant.isLocalVideoMute,
				);
			}
			else if (
				remoteParticipant
				&& cameraTrack
				&& !trackSubscribed
				&& showVideo
				&& needChangeLocalVideoMute
			)
			{
				remoteParticipant.isLocalVideoMute = !showVideo;

				if (remoteParticipant.isMutedVideo)
				{
					return;
				}

				this.#changeSubscriptionToTrack(
					remoteParticipant.tracks[MediaStreamsKinds.Camera].id,
					remoteParticipant.sid,
					!remoteParticipant.isLocalVideoMute,
					remoteParticipant.mediaServerId,
				);
			}
			else if (remoteParticipant && !showVideo)
			{
				remoteParticipant.isLocalVideoMute = !showVideo;
			}
			else if (!remoteParticipant || !remoteParticipant.tracks[MediaStreamsKinds.Camera])
			{
				this.#privateProperties.participantsToUpdateTrackAvailability[participantId] = showVideo;
			}
		});

		if (!isPaginateToggle)
		{
			this.triggerEvents('ToggleRemoteParticipantVideo', [showVideo]);
		}
	}

	/*
	#toggleRemoteParticipantVideo(participantIds, showVideo, isPaginateToggle = false)
	{
		participantIds.forEach(participantId => {
			const remoteParticipant = this.#privateProperties.remoteParticipants[participantId];
			if (remoteParticipant && remoteParticipant.tracks[MediaStreamsKinds.Camera] && remoteParticipant.isLocalVideoMute === showVideo)
			{
				remoteParticipant.isLocalVideoMute = !showVideo;

				if (remoteParticipant.isMutedVideo)
				{
					return;
				}

				this.#pauseRemoteTrack(
					remoteParticipant.userId,
					remoteParticipant.tracks[MediaStreamsKinds.Camera].id,
					remoteParticipant.tracks[MediaStreamsKinds.Camera].source,
					remoteParticipant.isLocalVideoMute
				);
			}
		});

		if (!isPaginateToggle)
		{
			this.triggerEvents('ToggleRemoteParticipantVideo', [showVideo]);
		}
	}*/

	hangup(closeRoom = false) {
		if (this.#privateProperties.callState === CALL_STATE.TERMINATED)
		{
			return;
		}

		this.#privateProperties.abortController.signal.removeEventListener('abort', this.beforeDisconnectBound);
		this.#privateProperties.abortController.abort();

		// above the TERMINATED assignment on purpose: once isConnected() is false the closing records
		// of the registries no longer leave through the socket
		this.#forgetRemoteAudioTracks('hangup');

		this.#privateProperties.callState = CALL_STATE.TERMINATED;
		// the instance is never reused after hangup, and a network change must not reconnect it
		this.#releaseConnectionEvent();

		this.setLog(`Disconnecting from the call`, LOG_LEVEL.INFO);
		if (closeRoom)
		{
			this.#sendSignal({
				closeRoom: {
					timestamp: Math.floor(Date.now() / 1000)
				}
			});
		}
		else
		{
			this.#sendLeave();
		}
		this.#beforeDisconnect({
			initiatedByUser: true,
			destroySocket: true,
		});
		this.#destroyPeerConnection();

		clearTimeout(this.#privateProperties.reconnectionTimeout);
		this.#resetAudioDeviceSwitch();

		for (let trackId in this.#privateProperties.pendingPublications)
		{
			clearTimeout(this.#privateProperties.pendingPublications[trackId]);
		}
		this.#privateProperties.pendingPublications = {};

		for (let userId in this.#privateProperties.pendingSubscriptions)
		{
			for (let trackId in this.#privateProperties.pendingSubscriptions[userId])
			{
				clearTimeout(this.#privateProperties.pendingSubscriptions[userId][trackId].timeout);
			}
		}
		this.#privateProperties.pendingSubscriptions = {};

		this.#privateProperties.options = null;
		this.#privateProperties.iceServers = null;
		this.#privateProperties.lastReconnectionReason = null;

		this.#releaseStream(MediaStreamsKinds.Camera);
		this.#releaseStream(MediaStreamsKinds.Microphone);
		this.#releaseStream(MediaStreamsKinds.Screen);
		this.#releaseStream(MediaStreamsKinds.ScreenAudio);

		this.#privateProperties.rtt = 0;
		this.#privateProperties.remoteTracks = {};
		this.#privateProperties.isReconnecting = false;
		this.#privateProperties.reconnectionAttempt = 0;
		this.#privateProperties.mainStream = {};

		this.#stopMonitoring();

		this.triggerEvents('Disconnected');
	}

	// #sendLeave() stops the monitoring loop only when metrics are collected and only
	// on a plain leave, so a closed room or a logs-only route would keep the loop
	// (and the instance) alive and reporting after the call is over.
	#stopMonitoring()
	{
		if (this.monitoringTimeout || this.monitoringInterval)
		{
			this.sendMonitoringEvents(false);
		}
	}

	isConnected() {
		return this.#privateProperties.callState === CALL_STATE.CONNECTED
	}

	setVideoStreamSetupErrorList(userId, kind)
	{
		const errorInVideoStreamSetupErrorList = this.#privateProperties.videoStreamSetupErrorList[userId];
		const kindInListKinds = !!errorInVideoStreamSetupErrorList && errorInVideoStreamSetupErrorList.includes(kind);
		const kindsArray = errorInVideoStreamSetupErrorList || [];

		if (!kindInListKinds)
		{
			this.#privateProperties.videoStreamSetupErrorList[userId] = [kind, ...kindsArray];
		}
	}

	/*
		setMainStream(userId, kind)
		{
			// userId always exists, check in bitrix_call
			if (!this.#privateProperties.remoteParticipants[userId])
			{
				this.setVideoStreamSetupErrorList(userId, kind);
				this.setLog(`Setting main stream error (No remoteParticipant with ID - ${userId} in list)`, LOG_LEVEL.ERROR);
				return;
			}

			this.setLog(`Setting main stream for a participant width id ${userId} (sid: ${this.#privateProperties.remoteParticipants[userId].sid})`, LOG_LEVEL.INFO);
			this.#changeRoomStreamsQuality(userId, kind);
		}

		*/

	setMainStream(users, kind)
	{
		// userId always exists, check in bitrix_call
		const participant = this.#privateProperties.remoteParticipants[users.userId];
		if (!participant)
		{
			this.setVideoStreamSetupErrorList(users.userId, kind);
			this.setLog(`Setting main stream error (No remoteParticipant with ID - ${users.userId} in list)`, LOG_LEVEL.ERROR);

			return;
		}

		this.#changeRoomStreamsQuality(users, kind);
	}

	setVideoQualityForStreams(params)
	{
		switch (params.videoQuality)
		{
			case STREAM_QUALITY.HIGH:
				Hardware.maxLocalStreamQualityHeight = LOCAL_STREAM_QUALITY_HEIGHT.HIGH;
				break;
			case STREAM_QUALITY.MEDIUM:
				Hardware.maxLocalStreamQualityHeight = LOCAL_STREAM_QUALITY_HEIGHT.MEDIUM;
				break;
			case STREAM_QUALITY.LOW:
				Hardware.maxLocalStreamQualityHeight = LOCAL_STREAM_QUALITY_HEIGHT.LOW;
				break;
		}

		this.#changeRoomStreamsQuality(params.users, MediaStreamsKinds.Camera);

		if (params.videoQuality === STREAM_QUALITY.NO_VIDEO)
		{
			this.disableVideo({calledFrom: 'setVideoQuality'});
			Hardware.maxLocalStreamQualityHeight = LOCAL_STREAM_QUALITY_HEIGHT.NO_VIDEO;
			return;
		}

		if (params.isCameraWasEnabledBeforeQualityChanged && params.videoQuality !== STREAM_QUALITY.NO_VIDEO)
		{
			this.triggerEvents('TurnOnCamera');
		}

		// Only a manual quality change updates the NQE target; auto changes come from the NQE itself.
		if (!params.auto && this.#privateProperties.nqe && params.videoQuality !== STREAM_QUALITY.NO_VIDEO)
		{
			this.#privateProperties.nqe.setManualTarget(params.videoQuality);
			this.setLog(`NQE: manual target set to ${params.videoQuality}`, LOG_LEVEL.INFO);
		}

		// Only re-tune a camera that is already captured: getLocalVideo() would capture one the user switched off.
		const videoTrack = this.#privateProperties.cameraStream?.getVideoTracks()[0];
		if (videoTrack?.readyState !== 'live')
		{
			this.setLog('Updating video encodings skipped: no live camera capture', LOG_LEVEL.INFO);

			return;
		}

		const sender = this.#getSender(MediaStreamsKinds.Camera);
		if (sender)
		{
			this.#updateVideoEncodings(sender, videoTrack);
		}
	}

	resetMainStream(users) {
		this.setLog(`Resetting main stream`, LOG_LEVEL.INFO);
		this.#changeRoomStreamsQuality(users)
	}

	removeTrack(mediaStreamKind) {
		const trackSid = this.#privateProperties.localTracks[mediaStreamKind]?.sid
		if (trackSid)
		{
			this.setLog(`Sending removeTrack signal for a track with kind ${mediaStreamKind} (sid: ${trackSid})`, LOG_LEVEL.INFO);
			delete this.#privateProperties.localTracks[mediaStreamKind];
			this.#sendSignal({
				removeTrack: {
					sid: trackSid
				}
			});
		}
		else
		{
			this.setLog(`Sending removeTrack signal for a non-existent track with kind ${mediaStreamKind}`, LOG_LEVEL.WARNING);
		}
	}

	/**
	 * The device input of the microphone is muted by the system (OS mute, hardware switch, revoked
	 * access). The publication is paused on the server so the others see the microphone off, while the
	 * track itself is kept running and enabled: only its unmute brings the sound back. Separate from
	 * mediaMutedBySystem, which comes from the camera track and switches off both kinds of media.
	 */
	setMicrophoneMutedBySystem(muted: boolean): void
	{
		const isMuted = Boolean(muted);
		if (this.#privateProperties.microphoneMutedBySystem === isMuted)
		{
			return;
		}

		this.#privateProperties.microphoneMutedBySystem = isMuted;
		const publishedTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Microphone];

		if (isMuted)
		{
			const shouldPause = Boolean(publishedTrack?.sid) && !this.#privateProperties.microphonePausedOnServer;
			this.#logMicrophoneMutedBySystem({ muted: true, paused: shouldPause });
			if (shouldPause)
			{
				this.#privateProperties.microphonePausedBySystem = true;
				this.pauseTrack(MediaStreamsKinds.Microphone, true);
			}

			return;
		}

		const shouldUnpause = this.#privateProperties.microphonePausedBySystem
			&& !Hardware.isMicrophoneMuted
			&& !this.#privateProperties.mediaMutedBySystem
			&& Boolean(publishedTrack?.sid)
			&& this.#privateProperties.microphonePausedOnServer;
		this.#privateProperties.microphonePausedBySystem = false;
		this.#logMicrophoneMutedBySystem({ muted: false, unpaused: shouldUnpause });
		if (shouldUnpause)
		{
			this.unpauseTrack(MediaStreamsKinds.Microphone);
		}
	}

	// The user wants the microphone on, but its input is muted by the system: the publication stays
	// paused, and the pause is now the one the system unmute takes back.
	#keepMicrophonePausedBySystem(): void
	{
		if (!this.#privateProperties.localTracks[MediaStreamsKinds.Microphone]?.sid)
		{
			return;
		}

		this.#privateProperties.microphonePausedBySystem = true;
		if (!this.#privateProperties.microphonePausedOnServer)
		{
			this.pauseTrack(MediaStreamsKinds.Microphone, true);
		}
	}

	#logMicrophoneMutedBySystem(details: Object): void
	{
		MediaLog.write({
			...details,
			event: MediaLogEvent.MicSystemMute,
			kind: MediaKind.Microphone,
			source: MediaSource.System,
			level: MediaLogLevel.Info,
			mutedByUser: Hardware.isMicrophoneMuted,
			calledFrom: 'setMicrophoneMutedBySystem',
		});
	}

	pauseTrack(mediaStreamKind, keepTrack) {
		const trackSid = this.#privateProperties.localTracks[mediaStreamKind]?.sid;
		if (trackSid)
		{
			this.setLog(`Sending pause signal (keep: ${keepTrack}) for a track with kind ${mediaStreamKind} (sid: ${trackSid})`, LOG_LEVEL.INFO);
			if (!keepTrack)
			{
				delete this.#privateProperties.localTracks[mediaStreamKind];
			}
			if (mediaStreamKind === MediaStreamsKinds.Microphone)
			{
				this.#privateProperties.microphonePausedOnServer = true;
			}
			if (mediaStreamKind === MediaStreamsKinds.Camera)
			{
				this.#privateProperties.cameraPausedOnServer = true;
			}
			this.#sendSignal({
				mute: {
					sid: trackSid,
					muted: true
				}
			});
		}
		else
		{
			this.setLog(`Sending pause signal for a non-existent track with kind ${mediaStreamKind}`, LOG_LEVEL.WARNING);
		}
	}

	unpauseTrack(mediaStreamKind) {
		const trackSid = this.#privateProperties.localTracks[mediaStreamKind]?.sid;
		if (trackSid)
		{
			this.setLog(`Sending unpause signal for a track with kind ${mediaStreamKind} (sid: ${trackSid})`, LOG_LEVEL.INFO);
			if (mediaStreamKind === MediaStreamsKinds.Microphone)
			{
				this.#privateProperties.microphonePausedOnServer = false;
			}
			if (mediaStreamKind === MediaStreamsKinds.Camera)
			{
				this.#privateProperties.cameraPausedOnServer = false;
			}
			this.#sendSignal({
				mute: {
					sid: trackSid,
					muted: false
				}
			});
		}
		else
		{
			this.setLog(`Sending unpause signal for a non-existent track with kind ${mediaStreamKind}`, LOG_LEVEL.WARNING);
		}
	}

	disableAudio(options) {
		const bySystem = options?.bySystem || false;
		const calledFrom = options?.calledFrom || '';
		const hasQueue = this.#privateProperties.audioQueue !== AUDIO_QUEUE.INITIAL;

		if (this.#privateProperties.mediaMutedBySystem)
		{
			return;
		}

		this.setLog(`Start disabling audio - calledFrom: ${calledFrom}, isReconnecting: ${this.#privateProperties.isReconnecting}, bySystem: ${bySystem}, hasQueue: ${hasQueue}, audioQueue: ${this.#privateProperties.audioQueue}`);

		if (bySystem && this.#privateProperties.audioQueue === AUDIO_QUEUE.ENABLE)
		{
			// A system mute is interrupting a pending unmute. Record the restore intent so the
			// system-unmute handler re-enables audio; overwriting the queue to DISABLE would lose it.
			this.#privateProperties.needToEnableAudioAfterSystemMuted = true;
		}

		this.#privateProperties.audioQueue = AUDIO_QUEUE.DISABLE;
		if (hasQueue)
		{
			// Security: a mute arriving during an in-flight enable must stop transmission immediately.
			// Otherwise the still-running enableAudio() keeps the local track live (and unpaused) until
			// the next server signal - or forever if it is lost - while the UI already shows the mic off.
			const inflightTrack = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
			if (inflightTrack)
			{
				inflightTrack.enabled = false;
			}

			const publishedTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Microphone];
			if (publishedTrack?.sid && !this.#privateProperties.microphonePausedOnServer)
			{
				publishedTrack.muted = true;
				this.pauseTrack(MediaStreamsKinds.Microphone, true);
			}
			else if (!publishedTrack?.sid)
			{
				// Publish in flight, sid not assigned yet - no track to pause. Arm the deferred disable so
				// the eventual trackCreated pauses it on the server; otherwise processTrackPublishedAudio
				// clears the DISABLE queue with no pause and the server keeps the mic unmuted.
				this.#privateProperties.needToDisableAudioAfterPublish = true;
			}

			return;
		}

		const track = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
		if (track)
		{
			this.#privateProperties.needToEnableAudioAfterSystemMuted = bySystem ? track.enabled : false;
			track.enabled = false;
			const publishedTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Microphone];
			if (publishedTrack)
			{
				publishedTrack.muted = true;
			}

			const inflightCid = this.#privateProperties.latestPublicationCidBySource[MediaStreamsKinds.Microphone];
			const reconciliation = selectDisableAudioReconciliation({
				hasSid: Boolean(publishedTrack?.sid),
				hasInflightPublication: Boolean(inflightCid && this.#privateProperties.pendingPublications[inflightCid]),
			});

			if (reconciliation === 'pause')
			{
				this.pauseTrack(MediaStreamsKinds.Microphone, true);
			}
			else if (reconciliation === 'defer')
			{
				// No sid to pause yet, but a publication is in flight: defer the disable so its
				// trackCreated pauses it on the server.
				this.#privateProperties.needToDisableAudioAfterPublish = true;
			}
			else
			{
				// No sid and nothing in flight to produce a draining signal - free the queue so a later
				// enable/disable is not wedged with the mic off until reconnect.
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
			}
		}
		else
		{
			this.setLog('Disabling audio failed: has no track', LOG_LEVEL.ERROR);
			this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
		}
	}

	async enableAudio(options)
	{
		const disabled = options?.disabled || false;
		const calledFrom = options?.calledFrom || '';

		if (!Util.havePermissionToBroadcast('mic'))
		{
			return;
		}

		if (this.#isRepublishing(MediaStreamsKinds.Microphone))
		{
			// The republication publishes this very source; the mute intent is applied to its result when
			// the track is confirmed (needToDisableAudioAfterPublish and the reconciliation after it).
			// Nothing repeats this call, so a window that ends without a confirmation has to apply it.
			this.#markSuppressedPublicationIntent(MediaStreamsKinds.Microphone);
			this.setLog(
				`Enabling audio skipped: the microphone is being republished - calledFrom: ${calledFrom}`,
				LOG_LEVEL.INFO,
			);

			return;
		}

		const hasQueue = this.#privateProperties.audioQueue !== AUDIO_QUEUE.INITIAL;
		this.setLog(`Start enabling audio - calledFrom: ${calledFrom}, isReconnecting: ${this.#privateProperties.isReconnecting}, disabled: ${disabled}, hasQueue: ${hasQueue}, audioQueue: ${this.#privateProperties.audioQueue}`);

		this.#privateProperties.needToEnableAudioAfterSystemMuted = false;
		this.#privateProperties.audioQueue = disabled ? AUDIO_QUEUE.DISABLE : AUDIO_QUEUE.ENABLE;
		if (hasQueue)
		{
			return;
		}

		if (this.#privateProperties.switchActiveAudioDeviceInProgress)
		{
			try
			{
				await this.#privateProperties.switchActiveAudioDeviceInProgress;
			}
			catch (e)
			{
				this.onPublishFailed(MediaStreamsKinds.Microphone);
			}
		}
		let track = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
		const audioDeviceId = this.#privateProperties.audioDeviceId;
		// With noise suppression the published track is the WebAudio output, which usually has no
		// deviceId; check the selected device against the capture source instead (the raw input feeding
		// noise suppression), falling back to the track itself when there is no separate input stream.
		const deviceCheckTrack = Hardware.noiseSuppressionInputStream?.getAudioTracks?.()[0] ?? track;
		const hasDeviceMismatch = Boolean(audioDeviceId) && deviceMismatch(deviceCheckTrack, audioDeviceId);
		const needToGetNewTrack = !track
			|| track.readyState !== 'live'
			|| isNoiseSuppressionInputTrackOff()
			|| hasDeviceMismatch;

		if (needToGetNewTrack)
		{
			if (hasDeviceMismatch)
			{
				// A device selected while muted only updates audioDeviceId; the live stream still runs
				// on the old device. Release it so getLocalAudio performs a fresh getUserMedia with the
				// selected deviceId, otherwise getTrack keeps the existing stream and the change is lost.
				this.#releaseStream(MediaStreamsKinds.Microphone);
			}
			track = await this.getLocalAudio();

			if (track === GET_LOCAL_AUDIO_SUPERSEDED)
			{
				// A newer device selection superseded this capture. End as a neutral cancellation - no
				// failure event, no stream release, no onPublishFailed - so the newer switch's success is
				// not torn down. Free the single-slot queue so a later enable/disable is not wedged.
				this.setLog('Enabling audio cancelled: microphone capture superseded by a newer request', LOG_LEVEL.INFO);
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;

				return;
			}
		}

		if (!track)
		{
			this.setLog('Enabling audio failed: has no track', LOG_LEVEL.ERROR);
			this.#privateProperties.needToDisableAudioAfterPublish = false;
			this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
			this.#releaseStream(MediaStreamsKinds.Microphone);
			this.onPublishFailed(MediaStreamsKinds.Microphone);

			return;
		}

		// A mute may have superseded this enable while awaiting (see disableAudio's in-flight path).
		// Consult the authoritative mute flags, not only audioQueue: a reconnect during the await resets
		// audioQueue to INITIAL, losing the DISABLE a mute wrote, so relying on the queue alone would
		// re-enable and publish while muted (audio leak). Both flags are false before a legitimate user or
		// system-unmute restore reaches enableAudio, so this does not suppress a real unmute.
		const isSupersededByMute = () => !disabled
			&& (Hardware.isMicrophoneMuted
				|| this.#privateProperties.mediaMutedBySystem
				|| this.#privateProperties.audioQueue === AUDIO_QUEUE.DISABLE);

		if (this.#privateProperties.localTracks[MediaStreamsKinds.Microphone])
		{
			const superseded = isSupersededByMute();
			this.setLog(`Enabling audio via unpause signal - supersededByMute: ${superseded}`, LOG_LEVEL.INFO);
			track.enabled = !superseded;
			this.#privateProperties.localTracks[MediaStreamsKinds.Microphone].muted = superseded;
			await this.publishTrack(MediaStreamsKinds.Microphone, track);

			if (isSupersededByMute())
			{
				// Honour the newer mute: pause instead of unpausing so audio is not transmitted; the
				// pause signal's trackMuted response drains the DISABLE queue. Guard against a redundant
				// pause - the in-flight disableAudio (hasQueue branch) may have already paused this sid.
				track.enabled = false;
				this.#privateProperties.localTracks[MediaStreamsKinds.Microphone].muted = true;
				if (!this.#privateProperties.microphonePausedOnServer)
				{
					this.pauseTrack(MediaStreamsKinds.Microphone, true);
				}
				else
				{
					// Already paused on the server: no pause signal is sent, so no trackMuted will arrive to
					// drain the DISABLE queue. Free the slot locally so a later mute/unmute is not wedged.
					this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
					this.#privateProperties.needToDisableAudioAfterPublish = false;
				}
			}
			else if (this.#privateProperties.microphoneMutedBySystem)
			{
				// The input is muted by the system: the user choice is kept, the publication stays paused.
				// No unpause signal goes out, so no trackMuted drains the queue - free the slot here.
				this.#keepMicrophonePausedBySystem();
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
			}
			else
			{
				this.unpauseTrack(MediaStreamsKinds.Microphone);
			}
		}
		else
		{
			const effectiveDisabled = disabled || isSupersededByMute();
			this.setLog(`Enabling audio via publish - effectiveDisabled: ${effectiveDisabled}`, LOG_LEVEL.INFO);
			track.enabled = !effectiveDisabled;
			this.#privateProperties.needToDisableAudioAfterPublish = effectiveDisabled;

			if (this.#privateProperties.localTracks[MediaStreamsKinds.Microphone])
			{
				this.#privateProperties.localTracks[MediaStreamsKinds.Microphone].muted = false;
			}

			await this.publishTrack(MediaStreamsKinds.Microphone, track);

			if (isSupersededByMute())
			{
				// A mute arrived during publication: keep the track off. Only defer the disable while the
				// sid is still unknown - if trackCreated already processed during the await (sid obtained,
				// pause already sent), re-arming would leave a stale flag that wrongly disables a later
				// republication.
				track.enabled = false;
				if (!this.#privateProperties.localTracks[MediaStreamsKinds.Microphone]?.sid)
				{
					this.#privateProperties.needToDisableAudioAfterPublish = true;
				}
			}
		}
	}

	async disableVideo(options)
	{
		const bySystem = options?.bySystem || false;
		const calledFrom = options?.calledFrom || '';
		const hasQueue = this.#privateProperties.videoQueue !== VIDEO_QUEUE.INITIAL;

		this.setLog(`Start disabling video - calledFrom: ${calledFrom}, isReconnecting: ${this.#privateProperties.isReconnecting}, bySystem: ${bySystem}, mediaMutedBySystem: ${this.#privateProperties.mediaMutedBySystem}, hasQueue: ${hasQueue}, videoQueue: ${this.#privateProperties.videoQueue} `, LOG_LEVEL.INFO);
		if (this.#privateProperties.isReconnecting)
		{
			// No session to signal on - a pause would target a sid of the session being torn down - but the
			// capture still has to go: a reconnect deliberately keeps it alive in order to republish it, so
			// nothing else releases a camera the user switched off, and the device would stay lit until the
			// next manual on/off. The new session does not bring it back: republication is guarded by
			// Hardware.isCameraOn. A system mute keeps the capture, as everywhere else.
			if (!bySystem)
			{
				this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
				// Releasing the capture kills the only thing that could ever clear a system mute - the
				// track's onunmute - and the flag is shared with the microphone, so it would go on muting
				// both until the next manual camera toggle. Clear it here, as the ordinary disable does.
				const wasMutedBySystem = this.#privateProperties.mediaMutedBySystem;
				this.#privateProperties.mediaMutedBySystem = false;

				this.#releaseStream(MediaStreamsKinds.Camera);
				if (this.#privateProperties.monitoringServerUrl)
				{
					this.addMonitoringEvents({
						name: MONITORING_EVENTS_NAME_LIST.USER_CAMERA_DISABLED,
						withCounter: true,
					});
				}
				this.triggerEvents('PublishEnded', [MediaStreamsKinds.Camera]);
				if (wasMutedBySystem)
				{
					this.triggerEvents('MediaMutedBySystem', [false]);
				}
			}

			return;
		}

		this.#privateProperties.videoQueue = VIDEO_QUEUE.DISABLE;

		if (hasQueue)
		{
			// Privacy: stop transmitting at once, before the in-flight enable finishes publishing. The server
			// side is not this branch's business - the publication result reconciles it.
			const inflightTrack = this.#privateProperties.cameraStream?.getVideoTracks()[0];
			if (inflightTrack)
			{
				inflightTrack.enabled = false;
			}

			return;
		}

		const track = this.#privateProperties.cameraStream?.getVideoTracks()[0];
		const trackInfo = this.#privateProperties.localTracks[MediaStreamsKinds.Camera];

		if (track || trackInfo)
		{
			const stopTrack = () => {
				this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;

				this.setLog(`Video disabling stops track - bySystem: ${bySystem}, mediaMutedBySystem: ${this.#privateProperties.mediaMutedBySystem}`);
				track?.stop();
				if (this.#privateProperties.needToStopStreams)
				{
					CallStreamManager.stopStream(MediaStreamsKinds.Camera);
				}
				if (this.#privateProperties.monitoringServerUrl)
				{
					this.addMonitoringEvents({
						name: MONITORING_EVENTS_NAME_LIST.USER_CAMERA_DISABLED,
						withCounter: true,
					});
				}

				this.triggerEvents('PublishEnded', [MediaStreamsKinds.Camera]);
			};

			if (this.#privateProperties.mediaMutedBySystem)
			{
				this.#privateProperties.mediaMutedBySystem = false;
				stopTrack();
				this.triggerEvents('MediaMutedBySystem', [false]);
				this.#restoreAudioAfterSystemMute();

				return;
			}

			this.setLog(`Video disabling pauses track - bySystem: ${bySystem}, mediaMutedBySystem: ${this.#privateProperties.mediaMutedBySystem}`);
			if (trackInfo)
			{
				trackInfo.muted = true;
				this.pauseTrack(MediaStreamsKinds.Camera, true);
			}


			if (!bySystem)
			{
				stopTrack();
			}
		}
		else
		{
			this.setLog(`Disabling video failed - track: ${Boolean(track)}, localTracks: ${Boolean(trackInfo)}`, LOG_LEVEL.ERROR);
			this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
		}
	}

	// A camera-off may have superseded an enableVideo that is awaiting a device switch or a capture.
	// Hardware.isCameraOn is the only durable truth here: it survives a reconnect, which resets the
	// queue, and it separates a user switching the camera off from a system mute - which the queue
	// alone cannot, since a system mute writes DISABLE into it while the camera stays switched on.
	#cancelEnableVideoIfCameraOff(stage)
	{
		if (Hardware.isCameraOn)
		{
			return false;
		}

		this.setLog(`Enabling video cancelled: the camera was switched off while ${stage}`, LOG_LEVEL.INFO);
		this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;

		const hasCapture = Boolean(this.#privateProperties.cameraStream?.getVideoTracks()[0]);
		const hasPublication = Boolean(this.#privateProperties.localTracks[MediaStreamsKinds.Camera]);
		if (hasCapture || hasPublication)
		{
			// Hand the cleanup to disableVideo: it pauses the publication and releases the capture, so a
			// cancelled enable never leaves a half-captured camera behind. Guarded so a cancellation with
			// nothing captured does not log a disabling failure.
			this.disableVideo({ calledFrom: 'enableVideo.cameraSwitchedOff' });
		}

		return true;
	}

	async enableVideo(options) /* {calledFrom: 'processVideoQueue', skipUnpause: true} */
	{
		const skipUnpause = options?.skipUnpause || false;
		const calledFrom = options?.calledFrom || '';
		const hasQueue = this.#privateProperties.videoQueue !== VIDEO_QUEUE.INITIAL;

		this.setLog(`Start enabling video - calledFrom: ${calledFrom}, isReconnecting: ${this.#privateProperties.isReconnecting}, skipUnpause: ${skipUnpause}, mediaMutedBySystem: ${this.#privateProperties.mediaMutedBySystem}, hasQueue: ${hasQueue}, videoQueue: ${this.#privateProperties.videoQueue} `, LOG_LEVEL.INFO);
		//console.warn(`Start enabling video - calledFrom: ${calledFrom}, isReconnecting: ${this.#privateProperties.isReconnecting}, skipUnpause: ${skipUnpause}, mediaMutedBySystem: ${this.#privateProperties.mediaMutedBySystem}, hasQueue: ${hasQueue}, videoQueue: ${this.#privateProperties.videoQueue} `, LOG_LEVEL.INFO);

		// These two returns leave before any capture or publication, so no publication outcome follows them.
		// PublishSkipped is that outcome: whoever took a hold on the camera for this attempt is waiting for one.
		if (this.#privateProperties.isReconnecting)
		{
			this.triggerEvents('PublishSkipped', [MediaStreamsKinds.Camera, 'reconnecting']);

			return;
		}

		if (!Util.havePermissionToBroadcast('cam'))
		{
			this.triggerEvents('PublishSkipped', [MediaStreamsKinds.Camera, 'noBroadcastPermission']);

			return;
		}

		// Reached with the button off from onunmute or the queue: writing ENABLE would overwrite the pending
		// camera-off, and the capture would outlive it.
		if (!Hardware.isCameraOn)
		{
			this.setLog('Enabling video skipped: the camera is switched off', LOG_LEVEL.INFO);
			if (!hasQueue && this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState === 'live')
			{
				this.disableVideo({ calledFrom: 'enableVideo.cameraSwitchedOff' });
			}

			return;
		}

		if (this.#isRepublishing(MediaStreamsKinds.Camera))
		{
			// The republication publishes this very source; the camera intent is applied to its result when
			// the track is confirmed. Nothing repeats this call, so the ending of the window has to apply it.
			this.#markSuppressedPublicationIntent(MediaStreamsKinds.Camera);
			this.setLog(
				`Enabling video skipped: the camera is being republished - calledFrom: ${calledFrom}`,
				LOG_LEVEL.INFO,
			);

			return;
		}

		this.#privateProperties.videoQueue = VIDEO_QUEUE.ENABLE;
		if (hasQueue)
		{
			return;
		}
		if (this.#privateProperties.switchActiveVideoDeviceInProgress)
		{
			try
			{
				await this.#privateProperties.switchActiveVideoDeviceInProgress;
			}
			catch (e)
			{
				this.onPublishFailed(MediaStreamsKinds.Camera);
			}
		}

		let hasTrack = !!this.#privateProperties.cameraStream?.getVideoTracks()[0];
		let track = await this.getLocalVideo();

		if (this.#cancelEnableVideoIfCameraOff('awaiting the camera capture'))
		{
			return;
		}

		if (track)
		{
			// The capture may still be muted by a disable that caught it in flight. Restore it here: a
			// republish through replaceTrack succeeds without ever producing a publication result, so the
			// reconciliation above would never see it.
			track.enabled = true;
		}

		if (track && hasTrack && this.#privateProperties.localTracks[MediaStreamsKinds.Camera])
		{
			if (this.#privateProperties.mediaMutedBySystem)
			{
				this.#privateProperties.mediaMutedBySystem = false;
				this.triggerEvents('MediaMutedBySystem', [false]);
			}
			if (skipUnpause)
			{
				this.setLog('Re-enabling video after automatic camera change', LOG_LEVEL.INFO);
			}
			else
			{
				this.setLog('Enabling video via unpause signal', LOG_LEVEL.INFO);
			}
			this.#privateProperties.localTracks[MediaStreamsKinds.Camera].muted = false;
			await this.publishTrack(MediaStreamsKinds.Camera, track);
			if (skipUnpause)
			{
				this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
			}
			else
			{
				this.#privateProperties.localTracks[MediaStreamsKinds.Camera].muted = false;
				this.unpauseTrack(MediaStreamsKinds.Camera);
			}
		}
		else if (track)
		{
			if (this.#privateProperties.localTracks[MediaStreamsKinds.Camera])
			{
				this.#privateProperties.localTracks[MediaStreamsKinds.Camera].muted = false;
			}

			this.setLog('Enabling video via publish', LOG_LEVEL.INFO);
			await this.publishTrack(MediaStreamsKinds.Camera, track);
		}
		else
		{
			this.setLog('Enabling video failed: has no track', LOG_LEVEL.ERROR);
			this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
			this.#releaseStream(MediaStreamsKinds.Camera);
			this.onPublishFailed(MediaStreamsKinds.Camera);
		}
	}

	// The camera track's onunmute is what brings back a microphone silenced by a system mute. Once that
	// capture is stopped the event never comes, so the restore has to happen here - for a microphone the
	// user left on only.
	#restoreAudioAfterSystemMute()
	{
		if (!this.#privateProperties.needToEnableAudioAfterSystemMuted)
		{
			return;
		}

		this.#privateProperties.needToEnableAudioAfterSystemMuted = false;
		if (!Hardware.isMicrophoneMuted)
		{
			this.enableAudio({ calledFrom: 'disableVideo.systemMuteReleased' });
		}
	}

	#processVideoQueue()
	{
		const videoQueue = this.#privateProperties.videoQueue;
		this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
		if (videoQueue === VIDEO_QUEUE.ENABLE && this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState !== 'live')
		{
			this.enableVideo({calledFrom: 'processVideoQueue'});
		}
		else if (
			videoQueue === VIDEO_QUEUE.DISABLE
			&& this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState === 'live'
			// a system mute keeps the capture for onunmute, but only while the user still wants the camera
			&& !(this.#privateProperties.mediaMutedBySystem && Hardware.isCameraOn)
		)
		{
			this.disableVideo({calledFrom: 'processVideoQueue'});
		}
	}

	#processAudioQueue()
	{
		const queue = this.#privateProperties.audioQueue;
		this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;

		const track = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
		const isTrackLive = track?.readyState === 'live' && track?.enabled === true;
		const operation = selectAudioQueueOperation({
			queue,
			isTrackLive,
			mutedBySystem: this.#privateProperties.mediaMutedBySystem,
		});

		if (operation === AUDIO_QUEUE.ENABLE)
		{
			this.enableAudio({ calledFrom: 'processAudioQueue' });
		}
		else if (operation === AUDIO_QUEUE.DISABLE)
		{
			this.disableAudio({ calledFrom: 'processAudioQueue' });
		}
	}

	#reconcilePublishedMicrophoneState()
	{
		// Make a late publish success robust even if the audio queue was already reset (e.g. by the
		// publish-timeout reset when a publish/mute/unmute race times out). Sync the freshly published
		// microphone's transmit/server state to the authoritative mute intent so it never transmits while
		// muted (or stays silent/paused while unmuted). Guarded and idempotent - no redundant pause/unpause.
		const localTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Microphone];
		if (!localTrack?.sid)
		{
			return;
		}

		const audioTrack = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
		// The intent an open window suppressed is what the sync below applies, so it is answered here.
		this.#takeSuppressedPublicationIntent(MediaStreamsKinds.Microphone);

		// Honour system mute too, not only user mute. Under system mute disableAudio() runs before
		// mediaMutedBySystem is set and the publication may still lack a sid, so a late trackCreated would
		// otherwise land here and re-enable/unpause the mic - transmitting despite the system mute.
		if (Hardware.isMicrophoneMuted || this.#privateProperties.mediaMutedBySystem)
		{
			if (audioTrack)
			{
				audioTrack.enabled = false;
			}
			localTrack.muted = true;
			if (!this.#privateProperties.microphonePausedOnServer)
			{
				this.pauseTrack(MediaStreamsKinds.Microphone, true);
			}
		}
		else
		{
			if (audioTrack)
			{
				audioTrack.enabled = true;
			}
			localTrack.muted = false;
			if (this.#privateProperties.microphoneMutedBySystem)
			{
				this.#keepMicrophonePausedBySystem();
			}
			else if (this.#privateProperties.microphonePausedOnServer)
			{
				this.unpauseTrack(MediaStreamsKinds.Microphone);
			}
		}
	}

	// Mirror of #reconcilePublishedMicrophoneState for the camera. Whatever raced while the publication
	// was in flight - a camera-off with no sid to pause yet, an off/on pair, a system mute - the freshly
	// published track is brought to the authoritative intent here. Guarded and idempotent: no redundant
	// pause/unpause, and nothing to remember between calls.
	#reconcilePublishedCameraState()
	{
		const localTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Camera];
		if (!localTrack?.sid)
		{
			return;
		}

		const videoTrack = this.#privateProperties.cameraStream?.getVideoTracks()[0];
		const hasLiveCapture = videoTrack?.readyState === 'live';
		// Honour a system mute too: under it the capture stays alive for onunmute, but it must not
		// transmit, and a late publication result would otherwise re-enable it.
		const shouldTransmit = Hardware.isCameraOn && !this.#privateProperties.mediaMutedBySystem;
		// Answering the marker and applying it are two statements, and a confirmed publication answers it
		// whatever the outcome: with a live capture the enable is already satisfied, and a camera the user
		// switched off or a system mute has made it stale. Taking it inside the condition below would leave
		// it set in exactly those cases, and the next onPublishFailed reads a leftover marker as a fresh
		// press - one publication attempt nobody asked for, and a new camera request when the capture is gone.
		const suppressedIntent = this.#takeSuppressedPublicationIntent(MediaStreamsKinds.Camera);

		if (hasLiveCapture)
		{
			videoTrack.enabled = shouldTransmit;
		}
		// A publication whose capture has ended transmits nothing, whatever the camera button says, and
		// isVideoPublished() reads this flag: claiming otherwise would tell callers that a track is going
		// out when there is nothing left to send, and a re-capture never gets started.
		localTrack.muted = !(shouldTransmit && hasLiveCapture);

		if (suppressedIntent && shouldTransmit && !hasLiveCapture)
		{
			// An enable arrived while the window was open and was suppressed; the capture it would have
			// taken is gone by now, so there is nothing here to bring to the intent. Left alone this is a
			// dark camera under a camera button that is on.
			this.setLog('Applying the camera enable a republication window suppressed', LOG_LEVEL.INFO);
			void this.enableVideo({ calledFrom: 'reconcilePublishedCameraState' });
		}

		if (!shouldTransmit && !this.#privateProperties.cameraPausedOnServer)
		{
			this.pauseTrack(MediaStreamsKinds.Camera, true);
		}
		else if (shouldTransmit && hasLiveCapture && this.#privateProperties.cameraPausedOnServer)
		{
			// Never unpause a camera that is not being captured: enableVideo owns bringing it back, and
			// unpausing ahead of it would have the server forward a sender whose track is stopped.
			this.unpauseTrack(MediaStreamsKinds.Camera);
		}
	}

	#processTrackPublishedAudio()
	{
		if (this.#privateProperties.audioQueue === AUDIO_QUEUE.ENABLE)
		{
			// the latest intent is unmuted; a stale "disable after publish" must not override it
			this.#privateProperties.needToDisableAudioAfterPublish = false;
		}

		if (this.#privateProperties.audioQueue !== AUDIO_QUEUE.INITIAL)
		{
			this.#processAudioQueue();
		}

		if (this.#privateProperties.needToDisableAudioAfterPublish)
		{
			this.#privateProperties.needToDisableAudioAfterPublish = false;
			this.disableAudio({ calledFrom: 'data.trackCreated' });
		}
		else if (
			!Hardware.isMicrophoneMuted
			&& !this.#privateProperties.mediaMutedBySystem
			&& !this.#privateProperties.microphoneMutedBySystem
			&& this.#privateProperties.localTracks[MediaStreamsKinds.Microphone]?.sid
			&& this.#privateProperties.microphonePausedOnServer
		)
		{
			// Keep the server in sync when a freshly published track is meant to be live, but only when it
			// is actually paused on the server (avoid a redundant unpause per publish). Also honour system
			// mute - never unpause/transmit while mediaMutedBySystem.
			this.unpauseTrack(MediaStreamsKinds.Microphone);
		}
		else if (this.#privateProperties.microphoneMutedBySystem && !Hardware.isMicrophoneMuted)
		{
			this.#keepMicrophonePausedBySystem();
		}
	}

	async startScreenShare()
	{
		if (!Util.havePermissionToBroadcast('screenshare'))
		{
			return;
		}

		if (this.#isRepublishing(MediaStreamsKinds.Screen))
		{
			// A second getDisplayMedia would both race the republication and ask the user to pick a screen
			// again; the republication brings the shared screen back on its own.
			this.setLog('Enabling screen sharing skipped: the screen is being republished', LOG_LEVEL.INFO);

			return;
		}

		this.setLog('Start enabling screen sharing', LOG_LEVEL.INFO);
		const tracks = await this.getLocalScreen();
		await this.#applyScreenShare(tracks?.video, tracks?.audio, 'has no track');
	}

	async startScreenShareWithStream(stream: MediaStream)
	{
		if (!stream)
		{
			return;
		}

		if (this.#isRepublishing(MediaStreamsKinds.Screen))
		{
			// The stream is already captured here, so there is no second picker - but the publication
			// this leads to would still race the republication over the same source.
			this.setLog(
				'Enabling screen sharing with an existing stream skipped: the screen is being republished',
				LOG_LEVEL.INFO,
			);

			return;
		}

		this.setLog('Start enabling screen sharing with existing stream', LOG_LEVEL.INFO);
		this.#screenCaptureCancelled = false;
		this.#screenCaptureDeniedBySystem = false;
		this.#privateProperties.screenStream = stream;

		const videoTrack = stream.getVideoTracks()[0];
		const audioTrack = stream.getAudioTracks()[0];

		if (videoTrack)
		{
			CallStreamManager.setLocalStream(MediaStreamsKinds.Screen, videoTrack);
		}

		if (audioTrack)
		{
			CallStreamManager.setLocalStream(MediaStreamsKinds.ScreenAudio, audioTrack);
		}

		await this.#applyScreenShare(videoTrack, audioTrack);
	}

	async #applyScreenShare(
		videoTrack?: MediaStreamTrack,
		audioTrack?: MediaStreamTrack,
		failReason: string = 'track is not live',
	)
	{
		if (!videoTrack || videoTrack.readyState !== 'live')
		{
			const isCancelled = !videoTrack && this.#screenCaptureCancelled;
			if (!videoTrack && this.#screenCaptureDeniedBySystem)
			{
				this.setLog('Enabling screen sharing skipped: screen capture is denied by the system', LOG_LEVEL.WARNING);
			}
			else
			{
				this.setLog(
					isCancelled ? 'Enabling screen sharing skipped: the screen picker was cancelled' : `Enabling screen sharing failed: ${failReason}`,
					isCancelled ? LOG_LEVEL.INFO : LOG_LEVEL.ERROR,
				);
			}
			this.#releaseStream(MediaStreamsKinds.Screen);
			this.onPublishFailed(MediaStreamsKinds.Screen);
			this.onPublishFailed(MediaStreamsKinds.ScreenAudio);

			return;
		}

		await this.publishTrack(MediaStreamsKinds.Screen, videoTrack);

		if (audioTrack)
		{
			await this.publishTrack(MediaStreamsKinds.ScreenAudio, audioTrack);
		}
	}

	clearScreenStream()
	{
		this.#privateProperties.screenStream?.getTracks().forEach((track) => track.stop());
		this.#privateProperties.screenStream = null;
	}

	async stopScreenShare(){
		this.setLog('Start disabling screen sharing', LOG_LEVEL.INFO);
		this.#updateRepublicationState(MediaStreamsKinds.Screen);
		this.#updateRepublicationState(MediaStreamsKinds.ScreenAudio);
		this.#releaseStream(MediaStreamsKinds.Screen);
		this.#releaseStream(MediaStreamsKinds.ScreenAudio);
		await this.unpublishTrack(MediaStreamsKinds.Screen);
		await this.unpublishTrack(MediaStreamsKinds.ScreenAudio);
	}

	sendMessage(message) {
		this.#sendSignal({ sendMessage: { message } });
	}

	switchConnectionType(type)
	{
		// Returns whether the switch was actually delivered to the server, so callers can avoid
		// a one-sided local switch when the signaling socket has already gone down.
		const delivered = this.#sendSignal({ switchConnectionType: { type } });
		this.setLog(
			`Switching connection type to ${type}: signal ${delivered ? 'sent' : 'not delivered (signaling socket is down)'}`,
			delivered ? LOG_LEVEL.INFO : LOG_LEVEL.WARNING,
		);

		return delivered;
	}

	raiseHand(raised) {
		this.#sendSignal({ raiseHand: { raised } });
	}

	updateUserData(data: Object): void
	{
		this.#sendSignal({ updateUserData: data });
	}

	changeSettings(options)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}

		let settingsObj = {};

		switch (options.typeOfSetting){
			case 'mic':
				settingsObj =  { 'audioMutedEvent': { 'muted': !options.settingEnabled } };
				break;
			case 'cam':
				this.setLog(`Settings changes send videoMutedEvent (act: 'change_settings') - muted: ${!options.settingEnabled}`, LOG_LEVEL.INFO);
				settingsObj =  { 'videoMutedEvent': { 'muted': !options.settingEnabled } };
				break;
			case 'screenshare':
				settingsObj =  { 'screenShareMutedEvent': { 'muted': !options.settingEnabled } };
				break;
		}

		this.#sendSignal( { sendAction: {
				act: 'change_settings',
				changeSettingsPayload: settingsObj
			}});
	}

	turnOffAllParticipansStream(options)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}

		if(options?.data)
		{
			if(options.data?.typeOfStream)
			{
				switch (options.data.typeOfStream)
				{
					case 'mic':
						this.#sendSignal(
							{	sendAction:
									{
										act: 'mute_others',
										muteAllParticipantPayload:
											{
												audioMutedEvent:
													{
														'muted': true
													}
											},
									}
							});


						break;

					case 'cam':
						this.setLog('turnOffAllParticipansStream send videoMutedEvent (act: \'mute_others\') - muted: true', LOG_LEVEL.INFO);
						this.#sendSignal(
							{	sendAction:
									{
										act: 'mute_others',
										muteAllParticipantPayload:
											{
												videoMutedEvent:
													{
														'muted': true
													}
											},
									}
							});


						break;

					case 'screenshare':
						this.#sendSignal(
							{	sendAction:
									{
										act: 'mute_others',
										muteAllParticipantPayload:
											{
												screenShareMutedEvent:
													{
														'muted': true
													}
											},
									}
							});


						break;
				}
			}
		}
	}

	turnOffParticipantStream(options)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}

		if(!options.typeOfStream)
		{
			return;
		}

		switch (options.typeOfStream)
		{
			case 'mic':
				this.#sendSignal({
					sendAction:
						{
							act: 'mute_others',
							muteParticipantPayload:
								{
									'participantID': String(options.userId), // must be a String type
									'audioMutedEvent': { 'muted': true }
								},
						}
				});

				break;
			case 'cam':
				this.setLog(`turnOffParticipantStream send videoMutedEvent (act: 'mute_others') - muted: true, participantID: ${options.userId}`, LOG_LEVEL.INFO);
				this.#sendSignal({
					sendAction:
						{
							act: 'mute_others',
							muteParticipantPayload:
								{
									'participantID': String(options.userId), // must be a String type
									'videoMutedEvent': { 'muted': true }
								},
						}
				});

				break;
			case 'screenshare':
				this.#sendSignal({
					sendAction:
						{
							act: 'mute_others',
							muteParticipantPayload:
								{
									'participantID': String(options.userId), // must be a String type
									'screenShareMutedEvent': { 'muted': true }
								},
						}
				});
				break;
		}
	}

	allowSpeakPermission(options)
	{
		if (Util.canControlGiveSpeakPermission())
		{
			this.#sendSignal( { sendAction: {
					'act': 'give_permissions',
					'givePermissionsPayload':
						{
							'forUserId': String(options.userId),
							'allow': options.allow,
						},
				}});
		}
	}

	async getLocalVideo(): Promise<?MediaStreamTrack>
	{
		const readyState = this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState;
		const readyStateInfo = readyState ? ` - readyState: ${readyState}` : '';
		this.setLog(`Local video getting${readyStateInfo}`, LOG_LEVEL.INFO);
		if (readyState !== 'live')
		{
			await this.getTrack(MediaStreamsKinds.Camera);
		}

		return this.#privateProperties.cameraStream?.getVideoTracks()[0];
	}

	async getLocalAudio(): Promise<?MediaStreamTrack>
	{
		const track = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
		if (!track || track.readyState !== 'live' || isNoiseSuppressionInputTrackOff())
		{
			const result = await this.getTrack(MediaStreamsKinds.Microphone);
			if (result === GET_LOCAL_AUDIO_SUPERSEDED)
			{
				return GET_LOCAL_AUDIO_SUPERSEDED;
			}
		}

		return this.#privateProperties.microphoneStream?.getAudioTracks()[0];
	}

	async getLocalScreen(): Promise<?MediaStreamTrack[]>
	{
		if (!this.#privateProperties.screenStream)
		{
			await this.getTrack(MediaStreamsKinds.Screen);
		}

		return {
			video: this.#privateProperties.screenStream?.getVideoTracks()[0],
			audio: this.#privateProperties.screenStream?.getAudioTracks()[0],
		};
	}

	async #getUserMedia(options, fallbackMode = false): Promise<?MediaStream>
	{
		// The camera stays on for the others through a re-capture: the engines would otherwise report it
		// off for as long as the capture takes, and a background effect starting up takes seconds.
		if (options.video && this.#privateProperties.recapturingPublishedCamera)
		{
			options = { ...options, recapture: true };
		}

		this.setLog(`Start getting user media with options: ${JSON.stringify(options)}`);
		this.triggerEvents('GetUserMediaStarted', [options]);
		const constraints = buildMediaConstraints(
			options,
			fallbackMode,
			{
				videoDeviceId: this.#privateProperties.videoDeviceId,
				audioDeviceId: this.#privateProperties.audioDeviceId,
				defaultVideoResolution: this.#privateProperties.defaultVideoResolution,
			},
		);

		try
		{
			const mediaStream = await CallStreamManager.getUserMedia(constraints);
			const stream = mediaStream.clone();
			// clone() answers with track objects of its own, and the size of the capture behind the
			// effect is reachable only from the track the pipeline knows: hand the copy over, or the
			// publication ends up sizing a composed track by a generator that reports no size at all
			backgroundBlurService.adoptTrackClone(mediaStream.getVideoTracks()[0], stream.getVideoTracks()[0]);

			if (options.video && stream.getVideoTracks()[0])
			{
				this.#addTrackMuteHandlers(stream.getVideoTracks()[0]);
				this.triggerEvents('GetUserMediaSuccess', [{ video: true }]);
			}

			if (options.audio && stream.getAudioTracks()[0])
			{
				this.triggerEvents('GetUserMediaSuccess', [{ audio: true }]);
			}
			const trackMuteHandlersAreAddedInfo = options.video ? ' - trackMuteHandlersAreAdded: true' : '';
			this.setLog(`Getting user media with constraints: ${MediaLog.describeConstraints(constraints)} succeeded${trackMuteHandlersAreAddedInfo}`);
			this.triggerEvents('GetUserMediaEnded', [options]);

			return stream;
		}
		catch (error)
		{
			if (error?.name === STREAM_MANAGER_WITHHELD)
			{
				// The capture layer had the device and did not hand it over: the background effect that
				// could not start leaves the camera off rather than publishing the room untouched. There
				// is nothing to fall back to and nothing to retry - the next attempt opens the camera for
				// an effect that fails the same way - and no media failure to report either: the device
				// answered, the effect did not, and the person has already been told so.
				this.setLog('Getting user media ended: the capture layer withheld the media', LOG_LEVEL.INFO);
				this.triggerEvents('GetUserMediaEnded', [options]);

				return null;
			}

			if (error?.name === STREAM_MANAGER_SUPERSEDED)
			{
				// The request was superseded by a newer device selection - not a media failure. Don't fall
				// back: a fallback capture would register after the newest request and unseat the selected
				// device. Mark it so the caller can end as a neutral cancellation, and balance the
				// GetUserMediaStarted emitted above so getUserMediaFulfilled state stays consistent.
				this.setLog('Getting user media skipped: superseded by a newer request', LOG_LEVEL.INFO);
				this.triggerEvents('GetUserMediaEnded', [options]);

				return options.audio ? GET_LOCAL_AUDIO_SUPERSEDED : null;
			}

			this.setLog(`Getting user media with constraints: ${MediaLog.describeConstraints(constraints)} failed (fallbackMode: ${fallbackMode}): ${error}`, LOG_LEVEL.ERROR);

			if (!fallbackMode)
			{
				let monitoringEvent = '';

				if (options.video)
				{
					monitoringEvent = MONITORING_EVENTS_NAME_LIST.LOCAL_VIDEO_STREAM_RECEIVING_FAILED;
				}
				else if (options.audio)
				{
					monitoringEvent = MONITORING_EVENTS_NAME_LIST.LOCAL_MICROPHONE_STREAM_RECEIVING_FAILED;
				}

				if (monitoringEvent)
				{
					if (this.#privateProperties.monitoringServerUrl)
					{
						this.addMonitoringEvents({
							name: monitoringEvent,
							withCounter: true,
						});
					}
				}

				const stream = await this.#getUserMedia(options, true);

				if (stream !== null)
				{
					this.triggerEvents('GetUserMediaFailed', [{error, options, fallbackMode}]);
				}

				return stream;
			}

			this.setLog(`Getting user media with constraints: ${MediaLog.describeConstraints(constraints)} failed: ${error}`, LOG_LEVEL.ERROR);
			this.triggerEvents('GetUserMediaFailed', [{error, options, fallbackMode}]);
			this.triggerEvents('GetUserMediaEnded', [options]);

			return null;
		}
	}

	async #getDisplayMedia(): Promise<?MediaStream>
	{
		this.setLog('Start getting display media');
		const startedAt = Date.now();
		this.#screenCaptureCancelled = false;
		this.#screenCaptureDeniedBySystem = false;

		try
		{
			const mediaStream = await CallStreamManager.getUserScreen();
			const stream = mediaStream.clone();
			this.setLog('Getting display media succeeded');

			return stream;
		}
		catch (error)
		{
			this.#screenCaptureDeniedBySystem = isSystemDeniedCaptureError(error);
			this.#screenCaptureCancelled = !this.#screenCaptureDeniedBySystem
				&& (error?.name === 'NotAllowedError' || error?.name === 'AbortError');
			if (this.#screenCaptureDeniedBySystem)
			{
				this.setLog(`Getting display media denied by the system: ${error}`, LOG_LEVEL.WARNING);
			}
			else
			{
				this.setLog(
					this.#screenCaptureCancelled
						? `Getting display media cancelled by the user: ${error}`
						: `Getting display media failed: ${error}`,
					this.#screenCaptureCancelled ? LOG_LEVEL.INFO : LOG_LEVEL.ERROR,
				);
			}

			this.#logScreenCaptureFailure(error, startedAt);

			if (this.#privateProperties.monitoringServerUrl)
			{
				this.addMonitoringEvents({
					name: MONITORING_EVENTS_NAME_LIST.LOCAL_SCREEN_STREAM_RECEIVING_FAILED,
					withCounter: true,
				});
			}

			return null;
		}
	}

	#logScreenCaptureFailure(error, startedAt)
	{
		MediaLog.write({
			event: this.#screenCaptureCancelled
				? MediaLogEvent.ScreenshareCaptureCancelled
				: MediaLogEvent.ScreenshareCaptureFailed,
			kind: MediaKind.Screen,
			source: MediaSource.System,
			...(this.#screenCaptureDeniedBySystem ? { reason: MediaReason.SystemDenied } : {}),
			level: this.#screenCaptureFailureLevel(),
			captureApi: this.#screenCaptureApi(),
			durationMs: Date.now() - startedAt,
			error: MediaLog.describeError(error),
		});
	}

	#screenCaptureFailureLevel(): string
	{
		if (this.#screenCaptureCancelled)
		{
			return MediaLogLevel.Info;
		}

		return this.#screenCaptureDeniedBySystem ? MediaLogLevel.Warning : MediaLogLevel.Error;
	}

	#screenCaptureApi()
	{
		try
		{
			return window?.BXDesktopSystem?.GetProperty('versionParts')?.[3] < 78
				? 'chromeMediaSource'
				: 'getDisplayMedia';
		}
		catch
		{
			return null;
		}
	}

	// The kinds this method has a branch of its own for are the ones REPUBLISHABLE_MEDIA_STREAM_KINDS
	// names: a kind it answers nothing for must never be asked for a republication.
	async getTrack(MediaStreamKind) {
		if (MediaStreamKind === MediaStreamsKinds.Camera)
		{
			const readyState = this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState;
			const readyStateInfo = readyState ? ` - readyState: ${readyState}` : '';
			this.setLog(`Video track getting ${readyStateInfo}`, LOG_LEVEL.INFO);
		}

		if (MediaStreamKind === MediaStreamsKinds.Camera && this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState !== 'live')
		{
			this.#privateProperties.cameraStream = await this.#getUserMedia({video: true});
		}
		else if (MediaStreamKind === MediaStreamsKinds.Microphone && !this.#privateProperties.microphoneStream)
		{
			const media = await this.#getUserMedia({audio: true});
			if (media === GET_LOCAL_AUDIO_SUPERSEDED)
			{
				return GET_LOCAL_AUDIO_SUPERSEDED;
			}
			// The slot was free when this capture started, but the await is long enough for a switch to put
			// its stream back into it, or for another capture to land there. Whoever holds the slot by now
			// keeps it, and the stream that lost is stopped instead of being dropped on the floor.
			this.#restoreMicrophoneStream(media);
		}
		else if (MediaStreamKind === MediaStreamsKinds.Screen && !this.#privateProperties.screenStream)
		{
			this.#privateProperties.screenStream = await this.#getDisplayMedia();
		}

		if (this.#privateProperties.abortController.signal.aborted)
		{
			this.#releaseStream(MediaStreamKind);
			if (MediaStreamKind === MediaStreamsKinds.Screen)
			{
				// the sound of a shared tab belongs to the same capture and keeps it running on its own
				this.#releaseStream(MediaStreamsKinds.ScreenAudio);
			}

			return;
		}

		let track;

		if (MediaStreamKind === MediaStreamsKinds.Screen)
		{
			track = this.#privateProperties.screenStream?.getVideoTracks()[0];
			if (track && track.readyState !== 'live')
			{
				this.#privateProperties.screenStream = null;
				track = this.getLocalScreen();
			}
		}
		else if (MediaStreamKind === MediaStreamsKinds.Camera)
		{
			track = this.#privateProperties.cameraStream?.getVideoTracks()[0];
			const readyState = track?.readyState;
			const readyStateInfo = readyState ? ` - readyState: ${readyState}` : '';
			this.setLog(`New video track getting${readyStateInfo}`, LOG_LEVEL.INFO);
			if (track && track.readyState !== 'live')
			{
				this.#privateProperties.cameraStream = null;
				track = this.getLocalVideo();
			}
		}
		else if (MediaStreamKind === MediaStreamsKinds.Microphone)
		{
			track = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
			if (track && (track.readyState !== 'live' || isNoiseSuppressionInputTrackOff()))
			{
				this.#privateProperties.microphoneStream = null;
				track = this.getLocalAudio();
			}

			const noInputTrackEndHandler = Hardware.noiseSuppressionInputStream
				&& Hardware.noiseSuppressionInputStream.getAudioTracks().length > 0
				&& !Hardware.noiseSuppressionInputStream.getAudioTracks()[0].onended;
			if (track && noInputTrackEndHandler)
			{
				Hardware.noiseSuppressionInputStream.getAudioTracks()[0].onended = () => {
					track.onended();
				};
			}
		}

		this.#addOnEndedHandler(track, MediaStreamKind);

		return track;
	}

	#addOnEndedHandler(track, mediaStreamKind)
	{
		if (track && !track.onended)
		{
			track.onended = () => {
				let interrupted = false;
				let permissionDescriptor = null;

				if (mediaStreamKind === MediaStreamsKinds.Microphone)
				{
					permissionDescriptor = 'microphone';
				}
				else if (mediaStreamKind === MediaStreamsKinds.Camera)
				{
					permissionDescriptor = 'camera';
				}

				if (this.#privateProperties.localTracks[mediaStreamKind])
				{
					this.#privateProperties.localTracks[mediaStreamKind].muted = true;

					if (mediaStreamKind === MediaStreamsKinds.Camera)
					{
						this.setLog('Video track is ended - muted: true', LOG_LEVEL.INFO);
					}
				}

				const permissionPromise = navigator?.permissions?.query
					? navigator.permissions.query({ name: permissionDescriptor })
					: Promise.resolve();

				permissionPromise
					.then((result) => {
						interrupted = result?.state === 'granted';
					})
					.catch(() => {
						// no need to do anything
					})
					.finally(() => {
						this.triggerEvents('PublishEnded', [mediaStreamKind, interrupted]);
					});
			};
		}
	}

	#releaseAudioDeviceSwitchLock(promise): boolean
	{
		if (this.#privateProperties.switchActiveAudioDeviceInProgress !== promise)
		{
			return false;
		}

		this.#privateProperties.switchActiveAudioDeviceInProgress = null;

		return true;
	}

	// A switch handed over to a newer one keeps running - its capture can still land much later. The id it
	// took at the start stops matching from that moment on, which is how the late arrival learns that the
	// microphone is no longer its to publish to, and that its stream is no longer the one to put back. Only
	// a newer owner cancels: a capture the watchdog stopped waiting for with nobody behind it keeps its id
	// and publishes itself when it lands.
	#cancelAudioDeviceSwitch(switchId: number): void
	{
		if (this.#privateProperties.switchActiveAudioDeviceGeneration === switchId)
		{
			this.#privateProperties.switchActiveAudioDeviceGeneration++;
		}
	}

	#isAudioDeviceSwitchCancelled(switchId: number): boolean
	{
		return this.#privateProperties.switchActiveAudioDeviceGeneration !== switchId;
	}

	// Armed around the capture of every switch, including each link of a pending chain, so that what is given
	// up on is a single capture that never settles and not a long but perfectly healthy chain of switches.
	// Settling the switch is part of the job: a capture that never returns leaves the promise pending, and
	// enableAudio awaits that very promise after it has already taken audioQueue - every later mute/unmute
	// would then end on the "queue is busy" early return, and setMicrophoneId would never report its result.
	#armAudioDeviceSwitchWatchdog(
		switchId: number,
		deviceId: string,
		prevStream: ?MediaStream,
		settle: (value?: any) => void,
	): number
	{
		const watchdog = setTimeout(() => {
			this.#privateProperties.switchActiveAudioDeviceTimeout = null;
			const message = `Switching an audio device to ${MediaLog.describeDeviceId(deviceId)} did not finish in time, releasing the lock`;
			this.setLog(message, LOG_LEVEL.WARNING);

			this.#privateProperties.switchActiveAudioDeviceInProgress = null;

			const pendingDeviceId = this.#privateProperties.switchActiveAudioDevicePending;
			this.#privateProperties.switchActiveAudioDevicePending = null;

			if (pendingDeviceId)
			{
				// The parked switch takes the microphone out of the slot itself, so it has to be there for it
				// to take - and the capture given up on is cancelled, because the device it was to publish is
				// no longer the one chosen. This switch ends here rather than on the parked one: the device it
				// was asked for is not the device that will be applied, so its caller is told it is over.
				this.#cancelAudioDeviceSwitch(switchId);
				this.#restoreMicrophoneStream(prevStream);
				this.#applyMicrophoneMuteIntent();
				settle();
				this.switchActiveAudioDevice(pendingDeviceId).catch(() => {
					// the switch reports its own failure
				});

				return;
			}

			// Nobody is waiting for the microphone, so the capture this switch stopped waiting for is still
			// the only claim on it: leave the slot free and the switch uncancelled, and it publishes itself
			// whenever it lands.
			this.#applyMicrophoneMuteIntent(prevStream);
			settle();
		}, SWITCH_AUDIO_DEVICE_LOCK_TIMEOUT);

		this.#privateProperties.switchActiveAudioDeviceTimeout = watchdog;

		return watchdog;
	}

	#disarmAudioDeviceSwitchWatchdog(watchdog: ?number): void
	{
		if (!watchdog)
		{
			return;
		}

		clearTimeout(watchdog);
		// A capture that lands after its own watchdog has fired must not disarm the watchdog of the switch
		// running by then.
		if (this.#privateProperties.switchActiveAudioDeviceTimeout === watchdog)
		{
			this.#privateProperties.switchActiveAudioDeviceTimeout = null;
		}
	}

	#resetAudioDeviceSwitch(): void
	{
		clearTimeout(this.#privateProperties.switchActiveAudioDeviceTimeout);
		this.#privateProperties.switchActiveAudioDeviceTimeout = null;
		this.#privateProperties.switchActiveAudioDeviceInProgress = null;
		this.#privateProperties.switchActiveAudioDevicePending = null;
		this.#privateProperties.switchActiveAudioDeviceGeneration++;

		// While a switch is capturing, the microphone it took out of the call is held by nothing else:
		// microphoneStream is empty, so releaseStream finds nothing, and the stream is a clone of its own
		// (see #getUserMedia), so StreamManager cannot reach it either. Left alone it keeps the device
		// captured until the tab is reloaded, with the browser still showing the recording indicator.
		const stream = this.#privateProperties.switchActiveAudioDeviceStream;
		this.#privateProperties.switchActiveAudioDeviceStream = null;
		this.#releaseMicrophoneStream(stream);
	}

	// The single place that decides who owns the microphone slot: a stream goes in only while the slot is
	// free, so neither a switch putting its previous stream back nor a capture landing late can overwrite
	// the device somebody newer has already published. The stream that is not taken is released.
	#restoreMicrophoneStream(stream): void
	{
		if (!stream || stream === this.#privateProperties.microphoneStream)
		{
			return;
		}

		if (this.#privateProperties.microphoneStream)
		{
			this.#releaseMicrophoneStream(stream);

			return;
		}

		this.#privateProperties.microphoneStream = stream;
	}

	// A stream that stays out of the slot has to be stopped explicitly: it is a clone of its own (see
	// #getUserMedia), so neither StreamManager nor #releaseStream can ever reach it and the device would
	// stay captured until the tab is reloaded.
	#releaseMicrophoneStream(stream): void
	{
		if (!stream || stream === this.#privateProperties.microphoneStream)
		{
			return;
		}

		stream.getTracks?.().forEach((track) => {
			track.onended = null;
			track.stop();
		});
	}

	// A mute can arrive while a device is being switched, and disableAudio cannot act on it: microphoneStream
	// is nulled for the duration of the capture, so it takes the "has no track" branch and neither disables
	// the track nor pauses the publication. Re-apply the current intent to whatever is left publishing - on
	// success, on a failed capture and on a superseded one alike - or the old device keeps transmitting while
	// the UI, the other participants and the server all show the microphone off.
	#applyMicrophoneMuteIntent(publishingStream: ?MediaStream = null): void
	{
		if (!Hardware.isMicrophoneMuted && !this.#privateProperties.mediaMutedBySystem)
		{
			return;
		}

		const localTrack = this.#privateProperties.microphoneStream?.getAudioTracks()[0]
			?? publishingStream?.getAudioTracks()[0];
		if (localTrack)
		{
			localTrack.enabled = false;
		}

		const publishedTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Microphone];
		if (publishedTrack?.sid && !this.#privateProperties.microphonePausedOnServer)
		{
			publishedTrack.muted = true;
			this.pauseTrack(MediaStreamsKinds.Microphone, true);
		}
	}

	async switchActiveAudioDevice(deviceId, force) {
		if (this.#privateProperties.switchActiveAudioDeviceInProgress && !force)
		{
			this.setLog(`Got another request to switch an audio device to ${MediaLog.describeDeviceId(deviceId)}, saving it`, LOG_LEVEL.INFO);
			this.#privateProperties.switchActiveAudioDevicePending = deviceId;
			return;
		}

		// A device change is the only thing that gives the republication budget back: it is rare, it is
		// always the user, and the new device is a reason for automatic recovery to try again. The budget
		// is all it gives back - a republication in flight keeps its window.
		// "Rare" holds only for a device that really changes, and the check belongs here rather than in the
		// callers: every engine has one before setMicrophoneId/setCameraId, but not every caller is an
		// engine - applying a background effect calls the video switch with the very same deviceId, at the
		// tempo of the interface.
		if (deviceId !== this.#privateProperties.audioDeviceId)
		{
			this.#restoreRepublicationBudget(MediaStreamsKinds.Microphone);
		}

		let error = null;
		let fulfilled = false;
		const switchId = ++this.#privateProperties.switchActiveAudioDeviceGeneration;
		this.setLog(`Start switching an audio device to ${MediaLog.describeDeviceId(deviceId)}`, LOG_LEVEL.INFO);

		const promise = new Promise(async (resolve, reject) => {
			this.#privateProperties.audioDeviceId = deviceId;
			// The slot stands empty while a capture is in flight, and the watchdog leaves it empty for a
			// capture it stopped waiting for. The stream that capture took out of the call is the one still
			// publishing, so a switch starting on an empty slot takes it over: whoever publishes next is the
			// one that has to stop it, or nothing but a hangup ever does and the device stays captured.
			const prevStream = this.#privateProperties.microphoneStream
				?? this.#privateProperties.switchActiveAudioDeviceStream;
			let watchdog = null;

			try
			{
				const sender = this.#getSender(MediaStreamsKinds.Microphone);

				if (!sender)
				{
					// No sender yet (e.g. joined muted) - keep the recorded audioDeviceId
					// and apply it on the first publication (see enableAudio / deviceMismatch).
					this.setLog('Switching an audio device deferred - no sender, will apply on first publication', LOG_LEVEL.INFO);

					return;
				}

				watchdog = this.#armAudioDeviceSwitchWatchdog(switchId, deviceId, prevStream, resolve);
				const prevTrack = prevStream?.getAudioTracks()[0];
				// Releasing the stream reference is what makes getLocalAudio capture the new device. The
				// previous track is not stopped until the new one is published, so a capture that delivers
				// nothing leaves the call transmitting from the old device instead of silencing it.
				this.#privateProperties.microphoneStream = null;
				// Out of the slot means out of reach of releaseStream - keep the stream where a hangup can
				// still find it, or the device stays captured when the call ends mid-capture. A switch that
				// starts on an empty slot has nothing of its own to put here, and must not erase what an
				// earlier switch is still holding: the watchdog leaves the slot free exactly like that.
				if (prevStream)
				{
					this.#privateProperties.switchActiveAudioDeviceStream = prevStream;
				}
				let prevTrackEnabledState = true;
				let prevTrackId = '';
				if (prevTrack)
				{
					prevTrackEnabledState = prevTrack.enabled;
					prevTrackId = prevTrack.id;
				}
				const audioTrack = await this.getLocalAudio();
				if (this.#isAudioDeviceSwitchCancelled(switchId))
				{
					// A newer switch owns the microphone by now - either one that started while this capture
					// was running, or the one the watchdog took out of pending. Publishing here would take the
					// sender away from the device chosen since, and putting prevStream back would overwrite a
					// newer capture with a stale stream. The recorded audioDeviceId survives, so the next
					// publication still applies the device (see enableAudio / deviceMismatch).
					this.setLog('Switching an audio device cancelled: a newer switch owns the microphone', LOG_LEVEL.WARNING);

					return;
				}
				if (audioTrack === GET_LOCAL_AUDIO_SUPERSEDED)
				{
					// A newer device switch superseded this capture; leave it to apply its own device. The
					// previous stream is released rather than put back: the winner brings its own, and the
					// supersede has already silenced the track this one would restore.
					this.setLog('Switching an audio device cancelled: superseded by a newer switch', LOG_LEVEL.INFO);
					this.#releaseMicrophoneStream(prevStream);

					return;
				}
				if (!audioTrack)
				{
					throw new Error('capturing a new audio track failed');
				}
				audioTrack.source = MediaStreamsKinds.Microphone;
				// A mute may have arrived while the new device was captured. disableAudio could not pause
				// because microphoneStream was temporarily nulled above, so honour the current mute intent
				// instead of restoring the stale enabled state - never hand the sender an enabled track
				// while the UI shows mute.
				const muteIntent = Boolean(Hardware.isMicrophoneMuted || this.#privateProperties.mediaMutedBySystem);
				audioTrack.enabled = muteIntent ? false : prevTrackEnabledState;
				if ((this.isAudioPublished() || sender.track?.id !== audioTrack.id || audioTrack.id !== prevTrackId))
				{
					this.setLog('Have sender for audio, start replacing track', LOG_LEVEL.INFO);
					await sender.replaceTrack(audioTrack);
				}
				if (prevTrack)
				{
					// The previous device is released only once the new track has taken its place in the
					// sender. The capture can never hand the published track back - #getUserMedia returns a
					// clone, so its track is a new object with an id of its own - and microphoneStream holds
					// the new stream by now, so nothing can reach the previous track.
					prevTrack.stop();
				}
				this.setLog('Switching an audio device succeeded', LOG_LEVEL.INFO);
			}
			catch (e)
			{
				error = e;
				this.setLog(`Switching an audio device failed: ${e}`, LOG_LEVEL.ERROR);
				if (!this.#isAudioDeviceSwitchCancelled(switchId))
				{
					this.#restoreMicrophoneStream(prevStream);
				}
			}
			finally
			{
				this.#disarmAudioDeviceSwitchWatchdog(watchdog);
				// Identity alone is not enough: the switch the watchdog started after this one takes the very
				// same stream out of the slot and records it here, so a capture that lands after being handed
				// over would clear a field that is no longer its own - and a hangup would then find nothing to
				// stop, leaving the device captured until the tab is reloaded.
				const ownsSwitchStream = !this.#isAudioDeviceSwitchCancelled(switchId)
					&& this.#privateProperties.switchActiveAudioDeviceStream === prevStream;
				if (ownsSwitchStream)
				{
					this.#privateProperties.switchActiveAudioDeviceStream = null;
				}
				this.#applyMicrophoneMuteIntent();

				// A switch a newer one has taken over does not take the queue over either: whoever holds the
				// lock by now runs the parked device itself.
				const pendingDeviceId = this.#isAudioDeviceSwitchCancelled(switchId)
					? null
					: this.#privateProperties.switchActiveAudioDevicePending;
				if (pendingDeviceId)
				{
					this.#privateProperties.switchActiveAudioDevicePending = null;
					resolve(this.switchActiveAudioDevice(pendingDeviceId, true));
				}
				else
				{
					fulfilled = true;
					return error ? reject(error) : resolve();
				}
			}
		});

		if (!force && !fulfilled)
		{
			this.#privateProperties.switchActiveAudioDeviceInProgress = promise;

			// The lock is released by whichever comes first: the switch settling, or the watchdog armed around
			// its capture. Without the watchdog a capture that never settles holds the lock forever, and every
			// later switch is only written into switchActiveAudioDevicePending and never run.
			promise
				.finally(() => {
					this.#releaseAudioDeviceSwitchLock(promise);
				})
				.catch(() => {
					// the rejection belongs to the caller of switchActiveAudioDevice
				});
		}

		return promise;
	}

	/**
	 * Clears what a capture that came back without a camera would otherwise leave publishing.
	 *
	 * The capture layer switches the camera off on its way out, and the camera-off that follows
	 * from it pauses the publication - through the hardware state and the engine, several steps
	 * away from here. What that leaves behind when it does not run is a publication whose track
	 * is the one the switch stopped: the far side then keeps the last frame it got instead of
	 * seeing the video go off. The check below is already false once the ordinary path has done
	 * its work, so it only ever fires when nothing else did.
	 */
	async #dropWithheldVideoPublication(sender)
	{
		// Nothing more is going out of this sender, and it has to be told so: the track it still
		// holds is the one the switch stopped, and an ended track is not an off camera - the far
		// side simply keeps the last frame it received.
		await sender.replaceTrack(null);

		if (!this.isVideoPublished())
		{
			return;
		}

		this.setLog('Switching a video device ended without a camera while the publication was still live: disabling video', LOG_LEVEL.WARNING);
		await this.disableVideo({ calledFrom: 'switchActiveVideoDevice.cameraWithheld' });
	}

	async switchActiveVideoDevice(deviceId, force) {
		if (this.#privateProperties.switchActiveVideoDeviceInProgress && !force)
		{
			this.setLog(`Got another request to switch a video device to ${MediaLog.describeDeviceId(deviceId)}, saving it`, LOG_LEVEL.INFO);
			this.#privateProperties.switchActiveVideoDevicePending = deviceId;

			// The switch running now takes this one on when it settles, so what is handed back is that
			// whole chain - not an empty promise that resolves at once. A caller that goes on to take
			// the camera itself, as the background republish does, would otherwise start a second
			// capture next to a switch still in flight: two of them over one device, and whichever
			// lands last is what the call publishes.
			return this.#privateProperties.switchActiveVideoDeviceInProgress;
		}

		// Same as for the microphone: only a camera that really changes restores the republication budget.
		if (deviceId !== this.#privateProperties.videoDeviceId)
		{
			this.#restoreRepublicationBudget(MediaStreamsKinds.Camera);
		}

		let error = null;
		let fulfilled = false;
		this.setLog(`Start switching a video device to ${MediaLog.describeDeviceId(deviceId)}`, LOG_LEVEL.INFO);

		const promise = new Promise(async (resolve, reject) => {
			this.#privateProperties.videoDeviceId = deviceId;
			const prevStream = this.#privateProperties.cameraStream;
			const switchedFrom = this.#describeTrack(prevStream?.getVideoTracks()[0]);
			let outcome = VIDEO_SWITCH_OUTCOME.switched;

			try
			{
				const sender = this.#getSender(MediaStreamsKinds.Camera);

				if (!sender)
				{
					this.setLog('Switching a video device skipped - no sender', LOG_LEVEL.WARNING);
					error = 'No sender for video';

					return;
				}

				const videoPublished = this.isVideoPublished();
				// A camera switched off before the server confirmed its unpause still reads as published: there is
				// nothing to capture for it, and whatever it still holds has to go.
				if (videoPublished && !Hardware.isCameraOn)
				{
					this.setLog(
						'Switching a video device: the camera is switched off, releasing it without a new capture',
						LOG_LEVEL.INFO,
					);
					this.#releaseStream(MediaStreamsKinds.Camera);
					outcome = VIDEO_SWITCH_OUTCOME.released;
				}
				else if (videoPublished)
				{
					outcome = await this.#recapturePublishedCamera(sender);
				}
				this.setLog(VIDEO_SWITCH_RESULT_LOG[outcome], LOG_LEVEL.INFO);
				this.#logVideoDeviceSwitch(switchedFrom, deviceId, VIDEO_SWITCH_RESULT[outcome]);
			}
			catch (e)
			{
				error = e;
				this.setLog(`Switching a video device failed: ${e}`, LOG_LEVEL.ERROR);
				this.#logVideoDeviceSwitch(switchedFrom, deviceId, 'failed', e);
				// and only if there is still something to go back to: the previous track was stopped
				// before the new capture, so a stream kept for it would point at a track that is over
				if (!this.#privateProperties.cameraStream && prevStream?.getVideoTracks()[0]?.readyState === 'live')
				{
					this.#privateProperties.cameraStream = prevStream;
				}
			}
			finally
			{
				if (this.#privateProperties.switchActiveVideoDevicePending)
				{
					const deviceId = this.#privateProperties.switchActiveVideoDevicePending;
					this.#privateProperties.switchActiveVideoDevicePending = null;
					resolve(this.switchActiveVideoDevice(deviceId , true));
				}
				else
				{
					fulfilled = true;
					this.#privateProperties.switchActiveVideoDeviceInProgress = null;
					return error ? reject(error) : resolve();
				}
			}
		});

		if (!force && !fulfilled)
		{
			this.#privateProperties.switchActiveVideoDeviceInProgress = promise;
		}

		return promise;
	}

	#logVideoDeviceSwitch(switchedFrom, deviceId, result, error = null)
	{
		const levels = {
			succeeded: MediaLogLevel.Info,
			released: MediaLogLevel.Info,
			withheld: MediaLogLevel.Warning,
			failed: MediaLogLevel.Error,
		};

		MediaLog.write({
			event: MediaLogEvent.CameraDeviceSwitchResult,
			kind: MediaKind.Camera,
			level: levels[result],
			from: switchedFrom,
			to: MediaLog.describeDevice({ deviceId }),
			result,
			error: error ? MediaLog.describeError(error) : null,
		});
	}

	#describeTrack(track)
	{
		return track ? MediaLog.describeDevice(track) : null;
	}

	async #recapturePublishedCamera(sender): Promise<string>
	{
		this.setLog('Have sender for video, start replacing track', LOG_LEVEL.INFO);
		this.#privateProperties.cameraStream?.getVideoTracks()[0]?.stop();
		this.#privateProperties.cameraStream = null;

		let videoTrack;
		this.#privateProperties.recapturingPublishedCamera = true;
		try
		{
			videoTrack = await this.getLocalVideo();
		}
		finally
		{
			this.#privateProperties.recapturingPublishedCamera = false;
		}
		// The capture can come back without a camera: an effect that could not start releases it,
		// and the layer hands the stream back without a video track - the camera state already says
		// off and the user has already been told why. There is nothing to give the sender, and
		// nothing to put back either: the track this switch stopped above is over.
		if (videoTrack && !Hardware.isCameraOn)
		{
			// A camera-off during the capture found nothing to release, so this capture is the only
			// place left to honour it. The call holds a clone: the capture layer has to let go too.
			this.setLog(
				'Switching a video device: the camera was switched off during the capture, releasing it',
				LOG_LEVEL.INFO,
			);
			this.#releaseStream(MediaStreamsKinds.Camera);

			return VIDEO_SWITCH_OUTCOME.released;
		}

		if (videoTrack)
		{
			videoTrack.source = MediaStreamsKinds.Camera;
			await sender.replaceTrack(videoTrack);
			this.#updateVideoEncodings(sender, videoTrack);

			return VIDEO_SWITCH_OUTCOME.switched;
		}

		await this.#dropWithheldVideoPublication(sender);

		return VIDEO_SWITCH_OUTCOME.withheld;
	}

	isAudioPublished(): boolean
	{
		return this.#isTrackPublished(MediaStreamsKinds.Microphone);
	}

	isScreenCaptureCancelled(): boolean
	{
		return this.#screenCaptureCancelled;
	}

	isScreenCaptureDeniedBySystem(): boolean
	{
		return this.#screenCaptureDeniedBySystem;
	}

	isVideoPublished(): boolean
	{
		return this.#isTrackPublished(MediaStreamsKinds.Camera);
	}

	isScreenPublished(): boolean
	{
		return this.#isTrackPublished(MediaStreamsKinds.Screen);
	}

	#isTrackPublished(kind: number): boolean
	{
		return this.#privateProperties.localTracks[kind] && this.#privateProperties.localTracks[kind]?.muted !== true;
	}

	#addTrackMuteHandlers(track)
	{
		track.onmute = (event) =>
		{
			this.setLog('Video track event "mute" was triggered', LOG_LEVEL.INFO);
			this.#privateProperties.mediaMutedBySystem = false;
			this.disableVideo({ calledFrom: 'track.onmute', bySystem: true });
			this.disableAudio({ calledFrom: 'track.onmute', bySystem: true });
			this.#privateProperties.mediaMutedBySystem = true;
			this.triggerEvents('MediaMutedBySystem', [true]);
		};

		track.onunmute = (event) =>
		{
			this.setLog('Video track event "unmute" was triggered', LOG_LEVEL.INFO);
			if (this.#privateProperties.mediaMutedBySystem)
			{
				this.#privateProperties.mediaMutedBySystem = false;
				this.triggerEvents('MediaMutedBySystem', [false]);
			}
			this.enableVideo({calledFrom: 'track.onunmute'});
			if (this.#privateProperties.needToEnableAudioAfterSystemMuted)
			{
				this.enableAudio();
			}
		};
	}

	getParticipants() {
		return this.#privateProperties.remoteParticipants
	}

	getState() {
		return this.#privateProperties.callState
	}

	setRecorderState(status)
	{
		if (!Object.values(RecorderStatus).includes(status))
		{
			return;
		}

		const signal = {
			recorderControl: {
				status: status,
			}
		};

		return this.isConnected() ? this.#sendSignal(signal) : false;
	}

	/**
	 * @param {number} status
	 * @param {CloudRecordKind | null} kind
	 */
	setCloudRecordState(status, kind = null) {
		if (!Object.values(CloudRecordStatus).includes(status))
		{
			return;
		}

		const signal = {
			videoRecorderControl: {
				status,
				kind,
			},
		};

		if (Util.isCloudRecordLogEnabled())
		{
			console.warn(`CloudRecord: videoRecorderControl`, signal);
		}

		if (this.isConnected())
		{
			this.#sendSignal(signal);
		}
	}

	setLog(log, level) {
		level = LOG_LEVEL[level] || LOG_LEVEL.INFO;

		const desktopVersion = window['BXDesktopSystem']?.ApiVersion?.();
		const version = ClientVersion + (desktopVersion ? ` (desktopApi: ${desktopVersion})` : '');
		const currentTime = Type.isPlainObject(log) && Type.isNumber(log.ts) ? log.ts : Date.now();
		const data = {
			timestamp: Math.floor(currentTime / 1000),
			timestampMS: currentTime,
			event: this.#getLogEvent(log),
			client: ClientPlatform,
			appVersion: version,
		};

		if (Util.isConsoleLogsEnabled() && console)
		{
			let a = ['Call API log [' + Util.getTimeForLog() + ']: '];
			console.log.apply(this, a.concat(Array.prototype.slice.call(arguments)));
		}

		if (this.#privateProperties.monitoringLogsServerUrl)
		{
			return this.#sendLog(data, level);
		}

		if (this.#privateProperties.isloggingEnable)
		{
			const queue = Object.values(this.#privateProperties.logs);
			queue.push({
				level,
				data,
				record: this.#toLogRecord(log, level, currentTime),
			});
			this.#privateProperties.logs = queue.slice(-BUFFER_LIMIT);
			this.#flushLogQueue();

			if (this.#privateProperties.loggerCallback) {
				this.#privateProperties.loggerCallback();
			}
		}
	}

	// Kibana indexes the fields of a record object, a text record stays a string
	#getLogEvent(log)
	{
		if (!Type.isPlainObject(log))
		{
			return Util.logToString(log);
		}

		if (log.event === MediaLogEvent.LegacyText && !Type.isUndefined(log.message))
		{
			return Util.logToString(log.message);
		}

		return log;
	}

	#toLogRecord(log, level, ts)
	{
		if (Type.isPlainObject(log))
		{
			return { ...log, level: log.level ?? level, ts: Type.isNumber(log.ts) ? log.ts : ts };
		}

		return { event: MediaLogEvent.LegacyText, message: Util.logToString(log), level, ts };
	}

	#flushLogQueue()
	{
		const queue = Object.values(this.#privateProperties.logs);
		let sentCount = 0;
		while (sentCount < queue.length && this.#sendLog(queue[sentCount].data, queue[sentCount].level))
		{
			sentCount++;
		}

		if (sentCount > 0)
		{
			this.#privateProperties.logs = queue.slice(sentCount);
		}
	}

	#applyLogRoute()
	{
		this.#privateProperties.isLogRouteKnown = true;

		if (!this.#privateProperties.monitoringLogsServerUrl)
		{
			this.#flushLogQueue();

			return;
		}

		Object.values(this.#privateProperties.logs).forEach(({ data, level }) => this.#sendLog(data, level));
		this.#privateProperties.logs = [];
	}

	takeUnsentLogRecords()
	{
		const records = Object.values(this.#privateProperties.logs).map(({ record }) => record);
		this.#privateProperties.logs = [];
		this.#privateProperties.isloggingEnable = false;
		this.#privateProperties.detachLogSink?.();
		this.#privateProperties.detachLogSink = null;

		return records;
	}

	prepareMetricsLogs({logData, level})
	{
		const logObject =
			{
				timeUnixNano: logData.timestampMS * 1000000, // ms -> nanoseconds
				severityNumber: 9,
				severityText: 'INFO',
				body:
					{
						stringValue: logData.event,
					},
				attributes:
					{
						level: level,
						session_id: String(this.#privateProperties.roomId),
						peer_id: String(this.#privateProperties.userId),
						app_version: logData.appVersion,
						env: String(this.#privateProperties.monitoringEnvironment),
						region: String(this.#privateProperties.monitoringRegion),
					},
				//traceId: '',
				//spanId: '',
			};

		this.currentMonitoringEventsObject.logs.push(logObject);
	}

	#sendLog(logData, level)
	{
		if (this.#privateProperties.monitoringLogsServerUrl)
		{
			return this.prepareMetricsLogs({
				logData: { ...logData, event: Util.logToString(logData.event) },
				level,
			});
		}
		if (!Util.isKibanaLogsEnabled())
		{
			return this.#privateProperties.isLogRouteKnown;
		}

		const signal = {
			sendLog: {
				userName: `${this.#privateProperties.userId}`,
				data: Util.logToString(logData),
				msgLevel: level,
			}
		};

		return this.isConnected() ? this.#sendSignal(signal) : false;
	}

	setLoggerCallback(callback) {
		this.#privateProperties.loggerCallback = callback;
	}

	enableSilentLogging(enable) {
		this.#privateProperties.isloggingEnable = enable;
	}

	async #answerHandler(data) {
		this.#clearAnswerTimer();
		this.setLog('pcType: SENDER; Start handling a remote answer', LOG_LEVEL.INFO);
		this.setLog(JSON.stringify(data.answer), LOG_LEVEL.INFO);

		let hasError = false;
		try
		{
			if (Util.useTcpSdp())
			{
				data.answer.sdp = removeUdpFromSdp(data.answer.sdp);
			}
			await this.sender.setRemoteDescription(data.answer);
			this.#privateProperties.pendingCandidates.sender.forEach((candidate) =>
			{
				this.sender.addIceCandidate(candidate);
				this.setLog('pcType: SENDER; Added a deferred ICE candidate', LOG_LEVEL.INFO);
				this.setLog(JSON.stringify(candidate));
			});
			this.#privateProperties.pendingCandidates.sender = [];
		}
		catch (e)
		{
			this.setLog(`Handling a remote answer failed: ${e}`, LOG_LEVEL.ERROR);
			hasError = true;
			this.#beforeDisconnect();
			this.#reconnect({
				reconnectionReason: 'HANDLING_ANSWER',
				reconnectionReasonInfo: `Handling a remote answer failed: ${e}`,
			});

			if (this.#privateProperties.monitoringServerUrl)
			{
				this.addMonitoringEvents({
					name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_ISSUES_HANDLING_ANSWER,
				});
			}
		}
		finally
		{
			if (!hasError)
			{
				this.setLog('Handling a remote answer succeeded', LOG_LEVEL.INFO);
				this.#privateProperties.isWaitAnswer = false;
				await this.sendOffer();
				// The last expected source can finish publishing here while both peers were already 'connected',
				// so no connectionstatechange fires. Re-check readiness before closing: the engine deadline is
				// released only on MediaConnected, otherwise the switch closes yet the deadline fires a false
				// reconnect ~15s later.
				this.#checkMediaSwitchConnected();
				this.#maybeCloseMediaSwitchWindow();
			}
		}
	}

	async #offerHandler(data)
	{
		this.setLog('pcType: RECEPIENT; Handling a remote offer:', LOG_LEVEL.INFO);


		if (!this.recipient)
		{
			this.setLog('Handling a remote offer deferred');
			this.#privateProperties.pendingOffer = data;

			return;
		}

		try
		{
			if (Util.useTcpSdp())
			{
				data.offer.sdp = removeUdpFromSdp(data.offer.sdp);
			}
			this.setLog(JSON.stringify(data.offer));
			await this.recipient.setRemoteDescription(data.offer);
			this.#privateProperties.pendingCandidates.recipient.forEach((candidate) => {
				this.recipient.addIceCandidate(candidate);
				this.setLog('pcType: RECEPIENT; Added a deferred ICE candidate', LOG_LEVEL.INFO);
				this.setLog(JSON.stringify(candidate));
			});
			this.#privateProperties.pendingCandidates.recipient = [];
			let answer = await this.recipient.createAnswer();
			if (Util.useTcpSdp())
			{
				answer = {
					type: answer.type,
					sdp: removeUdpFromSdp(answer.sdp),
				};
			}

			if (Util.isAudioLossResilienceEnabled() && this.#isGroupRoom())
			{
				answer = {
					type: answer.type,
					sdp: addOpusInbandFec(answer.sdp),
				};
			}

			await this.recipient.setLocalDescription(answer);
			this.#sendSignal({ answer });
			this.setLog('pcType: RECEPIENT;Handling a remote offer succeeded, send answer:', LOG_LEVEL.INFO);
			this.setLog(JSON.stringify(answer), LOG_LEVEL.INFO);
		}
		catch (e)
		{
			this.setLog(`pcType: RECEPIENT; Handling a remote offer failed: ${e}`, LOG_LEVEL.ERROR);
			this.#beforeDisconnect();

			this.#reconnect({
				reconnectionReason: 'HANDLING_OFFER',
				reconnectionReasonInfo: `Handling a remote offer failed: ${e}`,
			});
			if (this.#privateProperties.monitoringServerUrl)
			{
				this.addMonitoringEvents({
					name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_ISSUES_HANDLING_OFFER,
				});
			}
		}
	}

	#addIceCandidate(trickle)
	{

		this.setLog('pcType: '+(trickle.target ? 'RECEPIENT' : 'SENDER')+'; Start adding an ICE candidate', LOG_LEVEL.INFO);
		try
		{
			const candidate = JSON.parse(trickle.candidateInit);

			if (Util.useTcpSdp() && !candidate.candidate.includes('tcp'))
			{
				return;
			}

			if (trickle.target)
			{
				if (this.recipient?.remoteDescription)
				{
					this.recipient.addIceCandidate(candidate);
					this.setLog('pcType: RECEPIENT; Adding an ICE candidate succeeded', LOG_LEVEL.INFO);
					this.setLog(candidate, LOG_LEVEL.INFO);

					return;
				}

				this.#privateProperties.pendingCandidates.recipient.push(candidate);
				this.setLog('pcType: RECEPIENT; Adding an ICE candidate deferred: has no remote description', LOG_LEVEL.INFO);

			}
			else
			{
				if (this.sender?.remoteDescription)
				{
					this.sender.addIceCandidate(candidate);
					this.setLog('pcType: SENDER; Adding an ICE candidate succeeded', LOG_LEVEL.INFO);
					this.setLog(candidate, LOG_LEVEL.INFO);

					return;
				}

				this.#privateProperties.pendingCandidates.sender.push(candidate);
				this.setLog('pcType: SENDER; Adding an ICE candidate deferred: has no remote description', LOG_LEVEL.INFO);
			}
		}
		catch (e)
		{
			this.setLog(`Adding an ICE candidate failed: ${e}`, LOG_LEVEL.ERROR);
			if (this.#privateProperties.monitoringServerUrl)
			{
				this.addMonitoringEvents({
					name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_ISSUES_ADDING_ICE_CANDIDATE,
					value: 3,
				});
			}
		}
	}

	#processMessage(messageData): void
	{
		const message = createMessage(messageData);

		if (message.error || !message.content)
		{
			this.setLog(`Could not new message: ${messageData.message} ${message.error.message}`, LOG_LEVEL.WARNING);

			return;
		}

		if (message.content?.eventName === 'SubscriptionFailed')
		{
			this.#processSubscriptionFailed(message);

			return;
		}

		this.triggerEvents('MessageReceived', [message]);
	}

	// The message is sent by the subscriber whose subscription broke, so one event name carries two
	// different things: a request to republish our own track, and the echo of our own request. Each is
	// honoured only for the sender entitled to it - the policy decides, this method executes.
	#processSubscriptionFailed(message): void
	{
		const { userId, trackSource, trackId } = message.content;

		if (!isKnownMediaStreamKind(trackSource))
		{
			this.setLog(`Ignoring a SubscriptionFailed with an unknown track kind ${trackSource}`, LOG_LEVEL.WARNING);

			return;
		}

		const {
			userId: ownUserId,
			remoteParticipants,
			pendingSubscriptions,
			forcedRepublications,
			forcedRepublicationLimit,
		} = this.#privateProperties;
		const targetParticipant = Object.hasOwn(remoteParticipants, userId) ? remoteParticipants[userId] : null;
		const sender = resolveRoomSender(message.senderUserId, {
			ownUserId,
			participants: remoteParticipants,
		});

		const { action, reason } = resolveSubscriptionFailedAction({
			sender,
			content: message.content,
			ownUserId,
			targetParticipant,
			hasPendingSubscription: Boolean(pendingSubscriptions[userId]?.[trackId]),
			isSourceRepublishable: isRepublishableMediaStreamKind(trackSource),
			isSourcePublished: this.#isSourcePublished(trackSource),
			forcedRepublications: forcedRepublications[trackSource],
			forcedRepublicationLimit,
		});

		if (action === SubscriptionFailedAction.Republish)
		{
			this.republishTrack(trackSource, REPUBLISH_REASON.subscriptionFailed);

			return;
		}

		if (action === SubscriptionFailedAction.MarkFailed)
		{
			targetParticipant.addFailedSubscription(trackSource);

			return;
		}

		this.setLog(
			`Ignoring a SubscriptionFailed about a track with kind ${trackSource} of a participant with id ${userId} (sender: ${message.senderUserId}, reason: ${reason})`,
			LOG_LEVEL.WARNING,
		);
	}

	#setUserPermissions(_permissionsJSON)
	{
		try
		{
			let permissions = JSON.parse(_permissionsJSON);

			Util.setUserPermissions(permissions);
		}
		catch (err)
		{
			this.setLog(`Could not parse a permissions JSON: ${_permissionsJSON}  ${err.message}`, LOG_LEVEL.WARNING);
		}
	}

	// Do we publish this source at all - the question every caller of republishTrack has to answer
	// before asking for one, because a republication of a source we are silent on starts with a
	// capture of it. Two independent answers, because neither alone is enough: the publication record
	// survives the window where republishTrack has emptied the sender, and the sender is there from
	// the moment the track is handed to the peer connection, before the server confirms it.
	#isSourcePublished(mediaStreamKind): boolean
	{
		if (this.#privateProperties.localTracks[mediaStreamKind])
		{
			return true;
		}

		return Boolean(this.#getSender(mediaStreamKind));
	}

	// The server announces a new sid for a single leg of the participant and tells everybody in the
	// room about it. The sid addresses subscriptions and names the speaker, so the composition has to
	// carry the announced one.
	#refreshParticipantSid(participantId, sid: ?string): void
	{
		const { remoteParticipants } = this.#privateProperties;

		if (!sid || !Object.hasOwn(remoteParticipants, participantId))
		{
			return;
		}

		remoteParticipants[participantId].updateSid(sid);
	}

	#setRemoteParticipant(participant: any): void
	{
		const userId = participant.userId;
		const previousParticipantState: Participant = this.#privateProperties.remoteParticipants[userId];
		const previousTrackSources = previousParticipantState?.tracks ? Object.keys(previousParticipantState.tracks) : [];
		const newTrackSources = participant.participantTracks
			? Object.values(participant.participantTracks).map((track) => track.source)
			: [];
		const participantEvent = previousParticipantState
			? 'ParticipantStateUpdated'
			: 'ParticipantJoined';

		// only what the new composition no longer names: such a track is never visited by the loop
		// below, and nothing else in this method clears it. A track that stayed in the composition
		// is alive on the participantJoined path and keeps its watcher
		this.#forgetRemoteAudioTracksMissingFrom(userId, participant.participantTracks, 'participant-refreshed');
		this.#cancelPendingSubscriptionsMissingFrom(userId, participant.participantTracks);

		const remoteParticipant = new Participant(participant);
		this.#privateProperties.remoteParticipants[userId] = remoteParticipant;

		this.triggerEvents(participantEvent, [remoteParticipant]);

		// before the loop below: a track of the new composition may already be waiting in ontrackData,
		// and a removal announced after its addition would turn the camera of the tile off
		const removedSources = previousTrackSources.filter((source) => !newTrackSources.includes(source));
		removedSources.forEach((source) => {
			const prevTrack = previousParticipantState.getTrack(source);
			this.triggerEvents('RemoteMediaRemoved', [participant, prevTrack]);
		});

		if (participant.participantTracks)
		{
			Object.values(participant.participantTracks).forEach((track) =>
			{
				track.userId = userId;
				this.#privateProperties.tracksDataFromSocket[track.sid] = track;
				if (track.muted && track.source === MediaStreamsKinds.Microphone)
				{
					remoteParticipant.isMutedAudio = true;
				}

				if (track.muted && track.source === MediaStreamsKinds.Camera)
				{
					remoteParticipant.isMutedVideo = true;
				}

				switch (track.source)
				{
					case MediaStreamsKinds.Camera:
						remoteParticipant.videoEnabled = true;
						break;
					case MediaStreamsKinds.Microphone:
						remoteParticipant.audioEnabled = true;
						break;
					case MediaStreamsKinds.Screen:
						remoteParticipant.screenSharingEnabled = true;
						break;
				}

				this.setLog(`A participant with id ${userId} (sid: ${participant.sid}) has a track info with kind ${track.source} (sid: ${track.sid}, waiting for it`, LOG_LEVEL.INFO);

				const ontrackData = this.#privateProperties.ontrackData[track.sid];
				delete this.#privateProperties.ontrackData[track.sid];

				if (ontrackData)
				{
					this.#createRemoteTrack(track.sid, ontrackData);
				}
				else
				{
					this.#addPendingSubscription(remoteParticipant, track);
				}
			});
		}

		if (this.#privateProperties.videoStreamSetupErrorList[userId])
		{
			const kindArray = [...this.#privateProperties.videoStreamSetupErrorList[userId]];
			delete this.#privateProperties.videoStreamSetupErrorList[userId];

			kindArray.forEach((kind) => {
				this.setMainStream(userId, kind);
			});
		}
	};

	#createRemoteTrack(trackId, ontrackData)
	{
		const trackData = this.#privateProperties.tracksDataFromSocket[trackId];
		const userId = trackData.userId;
		const participant = this.#privateProperties.remoteParticipants[userId];
		const track = ontrackData.track;
		const trackMuted = !!trackData.muted;

		this.#privateProperties.realTracksIds[track.id] = trackId;
		track.source = trackData.source;
		track.layers = trackData.layers || null;

		if (!this.#privateProperties.remoteTracks?.[userId])
		{
			this.#privateProperties.remoteTracks[userId] = {}
		}
		const remoteTrack = new Track(trackId, track.source, track);
		this.#privateProperties.remoteTracks[userId][trackId] = remoteTrack;

		const streams = ontrackData.streams;
		this.setLog(
			`Remote ${remoteTrack.source} track attached with ${streams.length} stream(s), `
			+ `first stream id ${streams[0].id} (sid: ${trackId}) `
			+ `for a participant with id ${userId}`,
			LOG_LEVEL.INFO,
		);

		if (remoteTrack.source === MediaStreamsKinds.Camera)
		{
			participant.isMutedVideo = trackMuted;
		}
		else if (remoteTrack.source === MediaStreamsKinds.Microphone)
		{
			this.#watchRemoteAudioTrack(trackId, track, participant);
			participant.isMutedAudio = trackMuted;
			if (trackMuted)
			{
				this.setLog(`Trigger mute signal (${trackMuted}) for received audio from a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
				this.triggerEvents('RemoteMediaMuted', [participant, remoteTrack]);
			}
		}

		if (this.#privateProperties.pendingSubscriptions[userId]?.[trackId]?.timeout)
		{
			clearTimeout(this.#privateProperties.pendingSubscriptions[userId][trackId].timeout);
			delete this.#privateProperties.pendingSubscriptions[userId][trackId];
		}

		this.setLog(`Got an expected track with kind ${remoteTrack.source} (sid: ${trackId}) for a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
		participant.addTrack(remoteTrack.source, remoteTrack);
		participant.deleteFailedSubscription(remoteTrack.source);
		if (remoteTrack.source !== MediaStreamsKinds.Camera || !participant.isMutedVideo)
		{
			this.triggerEvents('RemoteMediaAdded', [participant, remoteTrack]);
		}

		if (remoteTrack.source === MediaStreamsKinds.Camera)
		{
			const quality = this.#calculateVideoQualityForUser(userId, remoteTrack.source);
			this.setLog(`Quality of video for a participant with id ${participant.userId} (sid: ${participant.sid}) was changed to ${quality} after receiving`, LOG_LEVEL.INFO);
			this.#setStreamQualityFoParticipant(participant, quality);
		}

		const streamRemovingId = Util.getUuidv4();
		participant.streamRemovingId[remoteTrack.source] = streamRemovingId;

		ontrackData.streams[0].onremovetrack = () => {
			// above the streamRemovingId check: the handler occupies the single slot of the stream,
			// so for the tracks sharing it this is the only run it ever gets
			this.#forgetRemoteAudioTrack(trackId, 'track-removed');

			// we need to check if a participant is still exists
			// otherwise tracks were deleted when participant left room
			const participant = this.#privateProperties.remoteParticipants[userId];
			if (participant)
			{
				if (participant.streamRemovingId[remoteTrack.source] === streamRemovingId)
				{
					this.setLog(`Track with kind ${track.source} (sid: ${track.id}) for a participant with id ${userId} (sid: ${participant.sid || 'unknown'}) was removed from peer connection`, LOG_LEVEL.WARNING);
					participant.removeTrack(remoteTrack.source);
					this.triggerEvents('RemoteMediaRemoved', [participant, remoteTrack]);
				}
			}
			else
			{
				this.setLog(`Track with kind ${track.source} (sid: ${track.id}) was removed from a disconnected participant with id ${userId} (sid: unknown) before it was removed from peer connection`, LOG_LEVEL.WARNING);
			}
		};
	}

	// Keyed by the sid the room addresses a track with, not by MediaStreamTrack.id: the two are
	// different identifiers. The userId index is what the removal points that know only the
	// participant address the registry by.
	#watchRemoteAudioTrack(trackId, track, participant)
	{
		const userId = participant.userId;
		// the whole participant, not this key alone: a new subscription supersedes the previous
		// watchers of that participant whether the sid is new or the same one is delivered again by
		// a peer connection built on a reconnect, and trackDeleted is not guaranteed on either path
		this.#forgetRemoteAudioTracksOfUser(userId, 'track-resubscribed');

		// the sid is taken now, not at event time: the Participant object is rebuilt by
		// #setRemoteParticipant, and participantLeft deletes it before the late events arrive
		const trackAddress = `(sid: ${trackId}) for a participant with id ${userId} (sid: ${participant.sid})`;

		const handlers = {
			mute: () => this.setLog(`Remote audio track muted ${trackAddress}`, LOG_LEVEL.WARNING),
			unmute: () => this.setLog(`Remote audio track unmuted ${trackAddress}`, LOG_LEVEL.INFO),
			ended: () => this.setLog(`Remote audio track ended ${trackAddress}`, LOG_LEVEL.WARNING),
		};

		Object.entries(handlers).forEach(([eventName, handler]) => {
			Event.bind(track, eventName, handler);
		});

		const watcher = { track, userId, handlers };
		this.#privateProperties.remoteAudioWatchers[trackId] = watcher;
		if (!this.#privateProperties.remoteAudioWatchersByUser[userId])
		{
			this.#privateProperties.remoteAudioWatchersByUser[userId] = {};
		}
		this.#privateProperties.remoteAudioWatchersByUser[userId][trackId] = watcher;

		// the freeze episode of this track lives here and not on the socket track data: that object is
		// rewritten by #setRemoteParticipant and deleted on trackDeleted, so an open episode would
		// vanish without its closing record
		this.#privateProperties.freezeWatchers[trackId] = {
			userId,
			growthSeen: false,
			zeroTicks: 0,
			firstZeroAt: null,
			lastNonZeroAt: null,
			episodeOpen: false,
		};

		if (track.readyState === 'ended')
		{
			handlers.ended();
		}
		else
		{
			// a track that is already flowing sends no unmute of its own
			this.setLog(`Remote audio track initial state muted=${track.muted} ${trackAddress}`, LOG_LEVEL.INFO);
		}
	}

	#forgetRemoteAudioTrack(trackId, reason)
	{
		this.#closeAudioFreezeEpisode(trackId, reason);
		delete this.#privateProperties.freezeWatchers[trackId];

		const watcher = this.#privateProperties.remoteAudioWatchers[trackId];
		if (!watcher)
		{
			return;
		}

		Object.entries(watcher.handlers).forEach(([eventName, handler]) => {
			Event.unbind(watcher.track, eventName, handler);
		});

		delete this.#privateProperties.remoteAudioWatchers[trackId];

		const userWatchers = this.#privateProperties.remoteAudioWatchersByUser[watcher.userId];
		if (userWatchers)
		{
			delete userWatchers[trackId];
			if (Object.keys(userWatchers).length === 0)
			{
				delete this.#privateProperties.remoteAudioWatchersByUser[watcher.userId];
			}
		}
	}

	#forgetRemoteAudioTracksOfUser(userId, reason)
	{
		const userWatchers = this.#privateProperties.remoteAudioWatchersByUser[userId];
		if (!userWatchers)
		{
			return;
		}

		Object.keys(userWatchers).forEach((trackId) => this.#forgetRemoteAudioTrack(trackId, reason));
	}

	#cancelPendingSubscriptionsMissingFrom(userId, participantTracks)
	{
		const userSubscriptions = this.#privateProperties.pendingSubscriptions[userId];
		if (!userSubscriptions)
		{
			return;
		}

		const keptTrackIds = participantTracks
			? Object.values(participantTracks).map((track) => track.sid)
			: [];

		Object.keys(userSubscriptions)
			.filter((trackId) => !keptTrackIds.includes(trackId))
			.forEach((trackId) => {
				clearTimeout(userSubscriptions[trackId].timeout);
				delete userSubscriptions[trackId];
				this.setLog(`Track with id ${trackId} is gone from a participant with id ${userId}, cancel the subscription attempt`, LOG_LEVEL.WARNING);
			})
		;
	}

	#forgetRemoteAudioTracksMissingFrom(userId, participantTracks, reason)
	{
		const userWatchers = this.#privateProperties.remoteAudioWatchersByUser[userId];
		if (!userWatchers)
		{
			return;
		}

		const keptTrackIds = participantTracks
			? Object.values(participantTracks).map((track) => track.sid)
			: [];

		Object.keys(userWatchers)
			.filter((trackId) => !keptTrackIds.includes(trackId))
			.forEach((trackId) => this.#forgetRemoteAudioTrack(trackId, reason))
		;
	}

	#forgetRemoteAudioTracks(reason)
	{
		Object.keys(this.#privateProperties.remoteAudioWatchers).forEach((trackId) => {
			this.#forgetRemoteAudioTrack(trackId, reason);
		});
	}

	// Runs once per stats tick over the whole accumulated collection, never inside the loop that
	// builds it: report.inRemoteTracks is assigned at the end of that loop, and otherMediaAlive
	// cannot be answered before every report of the tick is parsed.
	#checkIncomingAudioFreeze(reports)
	{
		// only the source discriminates here: an own track never gets a watcher, and a report carries
		// no source unless the parsing loop found packetsReceived on it. The other two are defensive
		const ownUserId = Number(this.#privateProperties.userId);
		const incoming = reports.filter((report) => (
			Number(report.userId) !== ownUserId
			&& report.source === MediaStreamsKinds.Microphone
			&& Object.hasOwn(report, 'packetsReceived')
		));

		incoming.forEach((report) => {
			const trackId = this.#privateProperties.realTracksIds[report.trackIdentifier];
			const watcher = this.#privateProperties.freezeWatchers[trackId];
			if (!watcher)
			{
				return;
			}

			// by the report, not by the camera track: the participant found by trackIdentifier below
			// in the parsing loop is the one owning the camera, and for an audio report it points elsewhere
			const participant = this.#privateProperties.remoteParticipants[report.userId];
			if (!participant)
			{
				this.#closeAudioFreezeEpisode(trackId, 'participant-gone');

				return;
			}

			if (participant.isMutedAudio)
			{
				this.#closeAudioFreezeEpisode(trackId, 'muted');

				return;
			}

			if (report.inRemoteTracks !== 'Y')
			{
				this.#closeAudioFreezeEpisode(trackId, 'unsubscribed');

				return;
			}

			// ICE and not isConnected(): ticks in the PROGRESSING state do not happen at all, while the
			// window between a disconnected ICE and the failed connection is exactly where the zero is lawful.
			// The optional chaining is required: the check runs after an await, and #destroyPeerConnection
			// may have nulled the connection by then
			const iceState = this.recipient?.iceConnectionState;
			if (iceState !== 'connected' && iceState !== 'completed')
			{
				this.#closeAudioFreezeEpisode(trackId, 'reconnecting');

				return;
			}

			if (report.bitrate > 0)
			{
				watcher.growthSeen = true;
				watcher.zeroTicks = 0;
				watcher.lastNonZeroAt = report.timestamp;
				if (watcher.episodeOpen)
				{
					const durationMs = Math.round(report.timestamp - watcher.firstZeroAt);
					this.setLog(
						`Incoming audio recovered after ${durationMs} ms (sid: ${trackId}) `
						+ `for a participant with id ${report.userId}`,
						LOG_LEVEL.INFO,
					);
					watcher.episodeOpen = false;
				}

				return;
			}

			// a track that never carried data has nothing to lose: on the first tick prevReport is empty,
			// the divider is the epoch time and calcBitrate returns zero for every track alike
			if (!watcher.growthSeen)
			{
				return;
			}

			if (watcher.zeroTicks === 0)
			{
				watcher.firstZeroAt = watcher.lastNonZeroAt || report.timestamp;
			}
			watcher.zeroTicks++;

			if (watcher.zeroTicks < FREEZE_TICKS || watcher.episodeOpen)
			{
				return;
			}

			watcher.episodeOpen = true;
			const elapsedMs = Math.round(report.timestamp - watcher.firstZeroAt);
			const otherMediaAlive = this.#hasOtherMediaAlive(reports, report, trackId);
			this.setLog(
				`Incoming audio frozen for ${elapsedMs} ms (sid: ${trackId}) `
				+ `for a participant with id ${report.userId}; `
				+ `bytesReceived=${report.bytesReceived}, packetsReceived=${report.packetsReceived}, `
				+ `otherMediaAlive=${otherMediaAlive}, pageHidden=${document.hidden}`,
				LOG_LEVEL.WARNING,
			);
		});
	}

	// the ids are compared as numbers: trackCreated keeps the userId of the socket message as it is,
	// while participantJoined takes it from the participant, so two tracks of one participant can
	// carry it as different types
	#hasOtherMediaAlive(reports, report, trackId)
	{
		const userId = Number(report.userId);

		return reports.some((other) => (
			other.bitrate > 0
			&& Number(other.userId) === userId
			&& this.#privateProperties.realTracksIds[other.trackIdentifier] !== trackId
		));
	}

	// Date.now() and not report.timestamp: the removal points call this outside the stats tick, where
	// no report exists. RTCStats timestamps are on the same epoch scale, so the two never disagree.
	#closeAudioFreezeEpisode(trackId, reason)
	{
		const watcher = this.#privateProperties.freezeWatchers[trackId];
		if (!watcher)
		{
			return;
		}

		if (watcher.episodeOpen)
		{
			const durationMs = Math.round(Date.now() - watcher.firstZeroAt);
			this.setLog(
				`Incoming audio freeze closed after ${durationMs} ms by ${reason} (sid: ${trackId}) `
				+ `for a participant with id ${watcher.userId}`,
				LOG_LEVEL.INFO,
			);
		}

		watcher.episodeOpen = false;
		watcher.zeroTicks = 0;
		// the mark is meaningful only inside an uninterrupted series of ticks: kept across a closing,
		// it would date the next episode by the moment before a ten-minute mute
		watcher.lastNonZeroAt = null;
	}

	#speakerChangedHandler(data) {
		data.speakersChanged.speakers.forEach((speaker) => {
			const participant = Object.values(this.#privateProperties.remoteParticipants).find(p => p.sid === speaker.sid)
			if (participant && participant?.userId != this.#privateProperties.userId) {
				participant.isSpeaking = speaker?.active || false
				if (speaker?.active) {
					this.triggerEvents('VoiceStarted', [participant]);
				} else {
					this.triggerEvents('VoiceEnded', [participant]);
				}
			}
		})
	}

	#trackMutedHandler(data) {
		const participant = this.#privateProperties.remoteParticipants[data.track.publisher];
		const trackId = data.track.shortId;
		this.setLog(`Got socket message "trackMuted" - trackId: ${trackId}, muted: ${data?.muted}`, LOG_LEVEL.INFO);

		if (data.track.publisher == this.#privateProperties.userId)
		{
			const track = Object.values(this.#privateProperties.localTracks)?.find(track => track?.sid === trackId);
			if (track)
			{
				if (track.source === MediaStreamsKinds.Camera)
				{
					this.setLog(`Got mute self video signal (${data.muted}) - trackId: ${trackId}`, LOG_LEVEL.INFO);

					if (!data.muted && track.muted && !this.#privateProperties.mediaMutedBySystem)
					{
						this.triggerEvents('PublishSucceed', [track.source]);
					}
					else if (!this.#privateProperties.mediaMutedBySystem)
					{
						this.triggerEvents('PublishPaused', [track.source]);
					}

					if (this.#privateProperties.videoQueue)
					{
						this.#processVideoQueue();
					}

					// A mute/unmute confirmation is the other publication-state event: an off/on pair that raced
					// an in-flight unpause lands here and never produces a trackCreated, so this is the only
					// place left to bring the published camera back to the current intent.
					this.#reconcilePublishedCameraState();
				}
				else if(track.source === MediaStreamsKinds.Microphone)
				{
					if (data?.muted && !Hardware.isMicrophoneMuted)
					{
						// Server reports the mic muted while the local intent is unmuted - log the mismatch;
						// the actual unmute is applied below by draining the queue (enableAudio unpauses)
						this.setLog(`Microphone mute state mismatch: server muted, local intent unmuted (trackId: ${trackId})`, LOG_LEVEL.WARNING);
					}
					else
					{
						this.triggerEvents('PublishPaused', [track.source, data.muted]);
					}

					if (this.#privateProperties.audioQueue !== AUDIO_QUEUE.INITIAL)
					{
						this.#processAudioQueue();
					}
				}
			}
			else
			{
				this.setLog(`Mute self signal (${data.muted}) getting failed - trackId: ${trackId}`, LOG_LEVEL.WARNING);
			}

			return;
		}

		if (!participant) {
			if (data.track.publisher != this.#privateProperties.userId)
			{
				this.setLog(`Got mute signal (${data.muted}) for a non-existent participant with id ${data.track.publisher}`, LOG_LEVEL.WARNING);
			}
			return;
		}

		const track = Object.values(participant.tracks)?.find(track => track?.id === trackId);
		const awaitedTrack = this.#privateProperties.tracksDataFromSocket[trackId];
		if (awaitedTrack && !track)
		{
			this.#privateProperties.tracksDataFromSocket[trackId].muted = data.muted;
			this.setLog(`Got mute signal (${data.muted}) for a non-received track with id ${trackId}`, LOG_LEVEL.WARNING);
			participant.isMutedVideo = data.muted;
			this.triggerEvents('AwaitedRemoteMediaMuted', [participant, this.#privateProperties.tracksDataFromSocket[trackId]]);

			return;
		}
		else if (!track)
		{
			this.setLog(`Got mute signal (${data.muted}) for a non-existent track with id ${trackId}`, LOG_LEVEL.WARNING);
			return;
		}

		if (track.source === MediaStreamsKinds.Microphone)
		{
			this.#microphoneMuteUnmuteHandler({track: track, isMuted: data.muted, participant: participant});
			this.setLog(`Got mute signal (${data.muted}) for audio from a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
		}
		else if (track.source === MediaStreamsKinds.Camera)
		{
			this.#cameraMuteUnmuteHandler({track: track, isMuted: data.muted, participant: participant});
			this.setLog(`Got mute signal (${data.muted}) for video from a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);

		}
	}

	#microphoneMuteUnmuteHandler(options) {
		options.participant.isMutedAudio = options.isMuted;

		const eventName = options.isMuted
			? 'RemoteMediaMuted'
			: 'RemoteMediaUnmuted';

		this.triggerEvents(eventName, [options.participant, options.track]);
	}

	#cameraMuteUnmuteHandler(options) {
		this.setLog(`Camera muting was changed (${options?.isMuted}) - trackSid: ${options?.track?.sid}, participantUserId: ${options?.participant?.userId}, trackSource: ${options?.track?.source}`, LOG_LEVEL.INFO);

		options.participant.isMutedVideo = options.isMuted;

		const eventName = options.isMuted
			? 'RemoteMediaRemoved'
			: 'RemoteMediaAdded';

		if (this.#privateProperties.tracksDataFromSocket[options.track.sid])
		{
			this.#privateProperties.tracksDataFromSocket[options.track.sid].muted = options.isMuted;
		}

		this.triggerEvents(eventName, [options.participant, options.track]);
	}

	#participantMutedHandler(data)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}

		if (data.toUserId === data.fromUserId) // we not accept mute participant by himself by this method
		{
			return;
		}

		if (data.toUserId != this.#privateProperties.userId)
		{
			const participant = this.#privateProperties.remoteParticipants[data.toUserId];

			if (!participant)
			{
				this.setLog(`Got a onParticipantMuted event for non-existent user (toUserId: ${data.toUserId})`, LOG_LEVEL.WARNING);
				return;
			}

			if (data?.track.muted) // tbh always should be in "true"..
			{
				if (data.track.type === 0 && participant.audioEnabled)
				{ // audio
					participant.audioEnabled = false;

					const track = Object.values(participant.tracks)?.find(track => track?.source === MediaStreamsKinds.Microphone);

					this.#microphoneMuteUnmuteHandler({track: track, isMuted: true, participant: participant});
				}
				else if (data.track.type === 1 && participant.videoEnabled)
				{ // video
					this.setLog(`Mute participant video - from: ${data?.fromUserId}, to: ${data?.toUserId}`, LOG_LEVEL.INFO);
					participant.videoEnabled = false;
					const track = Object.values(participant.tracks)?.find(track => track?.source === MediaStreamsKinds.Camera);

					this.#cameraMuteUnmuteHandler({track: track, isMuted: true, participant: participant});
				}
				else if (data.track.type === 1 && !participant.videoEnabled)
				{
					this.setLog(`Cancel participant video muting - from: ${data?.fromUserId}, to: ${data?.toUserId}`, LOG_LEVEL.INFO);
				}
				else if (data.track.type === 2 && participant.screenSharingEnabled)
				{ // screenshare
					participant.screenSharingEnabled = false;

					const track = Object.values(participant.tracks)?.find(track => track?.source === MediaStreamsKinds.Screen);
					const screenAudioTrack = participant.getTrack(MediaStreamsKinds.ScreenAudio);

					this.#cameraMuteUnmuteHandler({track: track, isMuted: true, participant: participant});

					if (screenAudioTrack)
					{
						this.#microphoneMuteUnmuteHandler({track: screenAudioTrack, isMuted: true, participant: participant});
					}
				}
			}
		}

		this.triggerEvents('ParticipantMuted', [data]);
	}

	#allParticipantsMutedHandler(data)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}
		if (data.fromUserId == this.#privateProperties.userId)
		{
			if (!data.reason || (data.reason && data.reason != 'settings'))
			{
				this.triggerEvents('YouMuteAllParticipants', [data]);
			}
		}
		else
		{
			if (data?.track.type === 0)
			{
				this.triggerEvents('AllParticipantsAudioMuted', [data]);
			}
			else if (data.track.type === 1)
			{
				this.setLog(`Try to mute all participant videos - from: ${data?.fromUserId}`, LOG_LEVEL.INFO);
				this.triggerEvents('AllParticipantsVideoMuted', [data]);
			}
			else if (data.track.type === 2)
			{
				this.triggerEvents('AllParticipantsScreenshareMuted', [data]);
			}
		}

		if (data?.track.muted) // tbh always should be in "true"..
		{
			for (let i in this.#privateProperties.remoteParticipants)
			{
				if (this.#privateProperties.remoteParticipants.hasOwnProperty(i))
				{
					let  participant = this.#privateProperties.remoteParticipants[i];

					if (participant.userId != data.fromUserId && Util.isRegularUser(Util.getUserRoleByUserId(participant.userId)))
					{
						if (data.track.type === 0 && participant.audioEnabled)
						{ // audio
							participant.audioEnabled = false;

							const track = participant.getTrack(MediaStreamsKinds.Microphone);

							this.#microphoneMuteUnmuteHandler({track: track, isMuted: true, participant: participant});
						}
						else if(data.track.type === 1 && participant.videoEnabled)
						{ // video
							participant.videoEnabled = false;

							this.setLog(`Mute participant video - from: ${data?.fromUserId}, to: ${participant?.userId}`, LOG_LEVEL.INFO);

							const track = participant.getTrack(MediaStreamsKinds.Camera);

							this.#cameraMuteUnmuteHandler({track: track, isMuted: true, participant: participant});
						}
						else if (data.track.type === 1 && !participant.videoEnabled)
						{
							this.setLog(`Cancel participant video muting - from: ${data?.fromUserId}, to: ${participant?.userId}`, LOG_LEVEL.INFO);
						}
						else if (data.track.type === 2 && participant.screenSharingEnabled)
						{ // screenshare
							participant.screenSharingEnabled = false;

							const track = participant.getTrack(MediaStreamsKinds.Screen);
							const screenAudioTrack = participant.getTrack(MediaStreamsKinds.ScreenAudio);

							this.#cameraMuteUnmuteHandler({track: track, isMuted: true, participant: participant});
							if (screenAudioTrack)
							{
								this.#microphoneMuteUnmuteHandler({track: screenAudioTrack, isMuted: true, participant: participant});
							}

						}
					}
				}
			}
		}
	}

	#updateRoleHandler(data)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}
		if (
			Number(data.toUserId) == this.#privateProperties.userId
			&& Util.getCurrentUserRole() != data.role.toUpperCase()
		)
		{
			Util.setCurrentUserRole(data.role);
			this.#setUserPermissions(data.permissions);
			this.triggerEvents('UserRoleChanged', [data]);
		}
	}

	#userPermissionsChanged(data)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}
		if (data.allow === true && Util.isRegularUser(Util.getCurrentUserRole()))
		{
			let permissions = Util.getUserPermissions();

			permissions.audio = data.allow;
			permissions.video = data.allow;
			permissions.screen_share = data.allow;

			Util.setUserPermissions(permissions);
		}

		this.triggerEvents('UserPermissionsChanged', [data]);
	}

	#settingsChangedHandler(data)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}
		data.calledFrom = 'settingsChanged';

		let newRoomSettings = Util.getRoomPermissions();
		let options = {reason: 'settings', eft: data.eft, fromUserId: data.fromUserId, track: {type: 0}};

		switch (data.act)
		{
			case 'audio':
				options.track.type = 0;
				newRoomSettings.AudioEnabled = data.roomState.AudioEnabled;
				break
			case 'video':
				options.track.type = 1;
				newRoomSettings.VideoEnabled = data.roomState.VideoEnabled;
				break
			case 'screen_share':
				options.track.type = 2;
				newRoomSettings.ScreenShareEnabled = data.roomState.ScreenShareEnabled;
				break
		}

		Util.setRoomPermissions(newRoomSettings);
		Util.updateUserPermissionByNewRoomPermission(data.act, !data.eft);

		if (data.eft === true)
		{
			this.#allParticipantsMutedHandler(options);
		}

		this.triggerEvents('RoomSettingsChanged', [data]);
	}


	onIceGatheringStateChange(subscriber, e)
	{
		const pcType = subscriber
			? 'RECEPIENT'
			: 'SENDER';

		const connection = e.target;
		this.setLog(`User ${this.#privateProperties.userId}: pcType: ${pcType}; ICE gathering state changed to : ` + connection.iceGatheringState);
	};

	onSignalingStateChange(subscriber, e)
	{
		const pcType = subscriber
			? 'RECEPIENT'
			: 'SENDER';

		const state = subscriber
			? this.recipient.signalingState
			: this.sender.signalingState;

		this.setLog(`User ${this.#privateProperties.userId}: pcType: ${pcType}; PC signalingState: ` + state);
	};

	onIceCandidateError(subscriber, e)
	{
		const pcType = subscriber
			? 'RECEPIENT'
			: 'SENDER';

		this.setLog(`User ${this.#privateProperties.userId}: pcType: ${pcType}; onIceCandidateError: `, JSON.stringify(e));
	};

	onNegotiationNeeded(subscriber, e)
	{
		const pcType = subscriber
			? 'RECEPIENT'
			: 'SENDER';

		this.setLog(`User ${this.#privateProperties.userId}: pcType: ${pcType}; onNegotiationNeeded: `, e);
	};

	#createPeerConnection()
	{
		this.#destroyPeerConnection();

		// reset audio-queue state for the fresh connection (initial join / rejoin / reconnect):
		// stale queue or in-flight cids from a dropped connection would otherwise wedge audio publishing
		this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
		this.#privateProperties.microphonePausedOnServer = false;
		this.#privateProperties.cameraPausedOnServer = false;
		this.#privateProperties.ownInflightPublicationCids.clear();

		this.#peerConnectionAbortController = new AbortController();

		const nqeParams = Util.getNqeParams();
		if (nqeParams.autoBalanceEnabled)
		{
			this.#privateProperties.nqe = new NetworkQualityEvaluator(nqeParams);
		}
		else
		{
			this.#privateProperties.nqe = null;
		}

		const config = {};
		if (this.#privateProperties.iceServers)
		{
			config.iceServers = this.#privateProperties.iceServers;
		}

		this.setLog(`Creating peer connection with config ${JSON.stringify(config, null, 2)}`);

		this.sender = new RTCPeerConnection(config);
		this.sender.addEventListener('icecandidate', e => this.onIceCandidate(null, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.sender.addEventListener('connectionstatechange', e => this.onConnectionStateChange(), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.sender.addEventListener('iceconnectionstatechange', e => this.onIceConnectionStateChange(), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.sender.addEventListener('icegatheringstatechange', e => this.onIceGatheringStateChange(null, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.sender.addEventListener('signalingstatechange', e => this.onSignalingStateChange(null, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.sender.addEventListener('icecandidateerror', e => this.onIceCandidateError(null, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.sender.addEventListener('negotiationneeded', e => this.onNegotiationNeeded(null, e), {
			signal: this.#peerConnectionAbortController.signal,
		});

		this.recipient = new RTCPeerConnection(config);
		this.recipient.ontrack = (event) => {
			const ids = event.streams[0].id.split('|');
			const trackId = ids[1];
			const userId = this.#privateProperties.tracksDataFromSocket[trackId]?.userId;

			if (this.#privateProperties.remoteParticipants[userId] && this.#privateProperties.tracksDataFromSocket[trackId])
			{
				this.#createRemoteTrack(trackId, event);
			}
			else
			{
				this.setLog(`Got a track with kind ${event.track.kind} (sid: ${trackId}) without a participant, saving it`, LOG_LEVEL.WARNING);
				this.#privateProperties.ontrackData[trackId] = event;
			}
		};
		this.recipient.addEventListener('icecandidate', e => this.onIceCandidate('SUBSCRIBER', e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.recipient.addEventListener('connectionstatechange', e => this.onConnectionStateChange(true), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.recipient.addEventListener('iceconnectionstatechange', e => this.onIceConnectionStateChange(true), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.recipient.addEventListener('icegatheringstatechange', e => this.onIceGatheringStateChange(true, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.recipient.addEventListener('signalingstatechange', e => this.onSignalingStateChange(true, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.recipient.addEventListener('icecandidateerror', e => this.onIceCandidateError(true, e), {
			signal: this.#peerConnectionAbortController.signal,
		});
		this.recipient.addEventListener('negotiationneeded', e => this.onNegotiationNeeded(true, e), {
			signal: this.#peerConnectionAbortController.signal,
		});

		if (this.#privateProperties.pendingOffer)
		{
			this.#offerHandler(this.#privateProperties.pendingOffer);
			this.#privateProperties.pendingOffer = null;
		}

		const getStatsHandle = async () => {
			try
			{
				const statsAll = {};
				let packetLostEventAdded = false;
				await this.sender.getStats(null).then((stats) => {
					const statsOutput = [];
					const codecs = {};
					const reportsWithoutCodecs = {};
					const remoteReports = {};
					const reportsWithoutRemoteInfo = {};
					let isQualityLimitationSent = false;
					const totalBitrateOut = [];

					stats.forEach((rawReport) => {
						// Intentionally mutate a shallow copy of RTCStatsReport.
						// Safe because browser creates a fresh report object for each getStats() call
						// and we only use it within this callback scope.
						const report = { ...rawReport };
						statsOutput.push(report);

						if (report.type === 'codec')
						{
							Util.processReportsWithoutCodecs(report, codecs, reportsWithoutCodecs);
						}

						if (report.type === 'remote-inbound-rtp')
						{
							const reportId = report.localId;
							if (!reportsWithoutRemoteInfo[reportId])
							{
								remoteReports[reportId] = report;

								return;
							}

							if (reportsWithoutRemoteInfo[reportId] && Type.isBoolean(reportsWithoutRemoteInfo[reportId].active))
							{
								report.active = reportsWithoutRemoteInfo[reportId].active;
							}

							if (!this.#privateProperties.outgoingTracksReports[reportId])
							{
								this.#privateProperties.outgoingTracksReports[reportId] = {};
							}

							const prevReport = this.#privateProperties.outgoingTracksReports[reportId];
							const packetsLostData = Util.calcLocalPacketsLost(reportsWithoutRemoteInfo[reportId], prevReport, report);
							const { currentPercentPacketLost } = packetsLostData;

							if (this.#privateProperties.monitoringServerUrl)
							{
								this.addValidatedMonitoringMetric({
									additionalData: {
										currentReportPacketsSent: reportsWithoutRemoteInfo[reportId]?.packetsSent,
										prevReportPacketsSent: this.#privateProperties.outgoingTracksReports[reportId]?.packetsSent,
										prevReportPacketsLost: this.#privateProperties.outgoingTracksReports[reportId]?.packetsLost,
										remoteReportPacketsLost: report?.packetsLost,
									},
									metricKey: MONITORING_METRICS.PACKET_LOST_SEND,
									metricValue: currentPercentPacketLost,
								});
							}

							if (!packetLostEventAdded && currentPercentPacketLost > this.#privateProperties.packetLostThreshold)
							{
								packetLostEventAdded = true;
								if (this.#privateProperties.monitoringServerUrl)
								{
									this.addMonitoringEvents({
										name: MONITORING_EVENTS_NAME_LIST.HIGH_PACKET_LOSS_SEND,
										withCounter: true,
									});
								}
							}

							prevReport.packetsLostData = packetsLostData;
							prevReport.packetsLost = packetsLostData.totalPacketsLost;
							prevReport.packetsLostExtended = Util.formatPacketsLostData(packetsLostData);

							delete reportsWithoutRemoteInfo[reportId];
						}

						if (report.type === 'outbound-rtp')
						{
							const reportId = report.id;

							if (!this.#privateProperties.outgoingTracksReports[reportId])
							{
								this.#privateProperties.outgoingTracksReports[reportId] = {};
							}

							const prevReport = this.#privateProperties.outgoingTracksReports[reportId];
							report.bitrate = Util.calcBitrate(report, prevReport, true);

							this.#privateProperties.outgoingTracksReports[reportId] = {
								...prevReport,
								...report,
							};

							report.userId = this.#privateProperties.userId;

							if (report.kind === 'audio')
							{
								report.source = MediaStreamsKinds.Microphone;
							}
							else if (report.kind === 'video')
							{
								report.source = report.contentType === 'screenshare'
									? MediaStreamsKinds.Screen
									: MediaStreamsKinds.Camera;
							}

							if (remoteReports[reportId] && Type.isBoolean(report.active))
							{
								remoteReports[reportId].active = report.active;
							}

							totalBitrateOut.push({
								bitrate: report.bitrate,
								kind: report.kind,
								contentType: report.contentType,
							});

							if (report.qualityLimitationReason && report.qualityLimitationReason !== 'none' && !isQualityLimitationSent)
							{
								if (this.#privateProperties.monitoringServerUrl)
								{
									if (report.qualityLimitationReason === 'cpu')
									{
										this.addMonitoringEvents({
											name: MONITORING_EVENTS_NAME_LIST.CPU_ISSUES,
											withCounter: true,
										});
									}

									if (report.qualityLimitationReason === 'bandwidth')
									{
										this.addMonitoringEvents({
											name: MONITORING_EVENTS_NAME_LIST.NETWORK_ISSUES,
											withCounter: true,
										});
									}
								}

								isQualityLimitationSent = true;
								const limitations = Object.entries(report.qualityLimitationDurations).reduce(
									(accumulator, value, index) => `${accumulator}${index ? ', ' : ''}${value[0]}: ${value[1]}`,
									'',
								);
								this.setLog(`Local user have problems with sending video: ${report.qualityLimitationReason} (${limitations})`, LOG_LEVEL.WARNING);
							}

							if (!Util.setCodecToReport(report, codecs, reportsWithoutCodecs))
							{
								Util.saveReportWithoutCodecs(report, reportsWithoutCodecs);
							}

							Util.setLocalPacketsLostOrSaveReport(report, remoteReports, reportsWithoutRemoteInfo);
						}
					});

					if (this.#privateProperties.monitoringServerUrl)
					{
						const bitrateSumOut = calcBitrateSumFromArray({ bitrateArray: totalBitrateOut });
						const formattedBitrateOut = Number.parseFloat((bitrateSumOut / 1_000_000).toFixed(2));

						if (this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.BITRATE_OUT].length < this.countMetricsInMetricsInterval)
						{
							this.addValidatedMonitoringMetric({
								additionalData: {
									bitrateList: totalBitrateOut,
									bitrateSumOut,
									formattedBitrateOut,
								},
								metricKey: MONITORING_METRICS.BITRATE_OUT,
								metricValue: bitrateSumOut,
							});
						}
					}

					statsAll.publisher = statsOutput;
				});

				await this.recipient.getStats(null).then((stats) =>
				{
					let statsOutput = [];
					const participantsWithLargeDataLoss = new Map();
					const codecs = {};
					const reportsWithoutCodecs = {};
					let totalBitrateIn = [];
					let currentPacketLostReceiveCount = 0;

					const inboundRtpStatsArray = {
						freezeCount: [],
						totalFreezesDuration: [],
						jitter: [],
						framesDecoded: [],
						framesDropped: [],
						framesReceived: [],
						framesLoss: [],
					};

					stats.forEach((rawReport) =>
					{
						// Intentionally mutate a shallow copy of RTCStatsReport.
						// Safe because browser creates a fresh report object for each getStats() call
						// and we only use it within this callback scope.
						const report = { ...rawReport };

						if (report.type === 'inbound-rtp' && report.kind === 'video')
						{
							const { freezeCount, totalFreezesDuration, jitter, framesDecoded, framesDropped, framesReceived } = report;

							inboundRtpStatsArray.jitter.push(jitter);
							inboundRtpStatsArray.totalFreezesDuration.push(totalFreezesDuration);
							inboundRtpStatsArray.freezeCount.push(freezeCount);
							inboundRtpStatsArray.framesDecoded.push(framesDecoded);
							inboundRtpStatsArray.framesDropped.push(framesDropped);
							inboundRtpStatsArray.framesReceived.push(framesReceived);
							inboundRtpStatsArray.framesLoss.push((framesDropped / framesReceived) * 100);
						}

						statsOutput.push(report);

						const needCheckPacketLosts = (report?.trackIdentifier
							&& report.hasOwnProperty('packetsLost')
							&& report.hasOwnProperty('packetsReceived'));

						if (needCheckPacketLosts)
						{
							const packetsLostData = Util.calcRemotePacketsLost(report, this.#privateProperties.reportsForIncomingTracks[report.trackIdentifier]);
							report.packetsLostData = packetsLostData;
							report.packetsLostExtended = Util.formatPacketsLostData(packetsLostData);

							this.#privateProperties.reportsForIncomingTracks[report.trackIdentifier] = report;

							const realTrackId = this.#privateProperties.realTracksIds[report.trackIdentifier];
							const track = this.#privateProperties.tracksDataFromSocket[realTrackId];
							if (track)
							{
								const prevReport = track.report || {};
								track.report = report;

								report.bitrate = Util.calcBitrate(report, prevReport);
								report.userId = track.userId;
								report.source = track.source;

								const { currentPercentPacketLost } = packetsLostData;

								if (track.source === MediaStreamsKinds.Camera)
								{
									currentPacketLostReceiveCount = currentPercentPacketLost;
								}

								totalBitrateIn.push({
									bitrate: report.bitrate,
									kind: report.kind,
									contentType: report.contentType,
								});

								if (!Util.setCodecToReport(report, codecs, reportsWithoutCodecs))
								{
									Util.saveReportWithoutCodecs(report, reportsWithoutCodecs);
								}

								report.inRemoteTracks = (!!(this.#privateProperties.remoteTracks[track.userId] && this.#privateProperties.remoteTracks[track.userId][realTrackId]) ? 'Y' : 'N');
							}

							if (packetsLostData.currentPercentPacketLost > this.#privateProperties.packetLostThreshold)
							{
								const participant = Object.values(this.#privateProperties.remoteParticipants)
									.find(p => p?.tracks?.[MediaStreamsKinds.Camera]?.track?.id === report.trackIdentifier);
								if (participant && participant.userId != this.#privateProperties.userId)
								{
									participantsWithLargeDataLoss.set(participant.userId, `userId: ${ participant.userId} (${packetsLostData.currentPercentPacketLost}%)`);
									this.#privateProperties.prevParticipantsWithLargeDataLoss.delete(participant.userId);
								}
							}
						}

						if (report.type === 'codec')
						{
							Util.processReportsWithoutCodecs(report, codecs, reportsWithoutCodecs);
						}
					});

					if (this.#privateProperties.monitoringServerUrl)
					{
						const { countVideoTracks, countAudioTracks } = this.getCountRemoteTracks();

						const round = (number, decimal) => Math.round(number * Math.pow(10, decimal)) / Math.pow(10, decimal);

						const addValueInboundRTCStatsToMetrics = ({ key, metricsKey, isSum, decimal = 0, interval }) =>
						{
							if (this.currentMonitoringEventsObject.metrics[MONITORING_METRICS[metricsKey]].length >= this.countMetricsInMetricsInterval)
							{
								return;
							}

							const inboundRtpStatsArraySumByKey = inboundRtpStatsArray[key].reduce((acc, number) => acc + number, 0) / (interval ? (this.#privateProperties.statsTimeout / 1000) : 1);
							const prevInboundRtpStatsArraySumByKey = this.prevInboundRtpStatsSum[key];
							const diffInboundRtpStatsArraySumByKey = prevInboundRtpStatsArraySumByKey && !!isSum ? inboundRtpStatsArraySumByKey - prevInboundRtpStatsArraySumByKey : inboundRtpStatsArraySumByKey;
							const metricValue = !!countVideoTracks ? diffInboundRtpStatsArraySumByKey / countVideoTracks : 0;

							this.addValidatedMonitoringMetric({
								additionalData: {
									inboundRtpStatsArrayByKey: inboundRtpStatsArray[key],
									inboundRtpStatsArraySumByKey,
									prevInboundRtpStatsArraySumByKey: prevInboundRtpStatsArraySumByKey,
									diffInboundRtpStatsArraySumByKey,
									metricValue,
								},
								metricKey: metricsKey,
								metricValue: round(metricValue, decimal),
							});
							this.prevInboundRtpStatsSum[key] = inboundRtpStatsArraySumByKey;
						}

						addValueInboundRTCStatsToMetrics({ key: 'jitter', metricsKey: MONITORING_METRICS.JITTER, isSum: false, decimal: 3 });
						addValueInboundRTCStatsToMetrics({ key: 'freezeCount', metricsKey: MONITORING_METRICS.FREEZE_COUNT, isSum: true, interval: true });
						addValueInboundRTCStatsToMetrics({ key: 'totalFreezesDuration', metricsKey: MONITORING_METRICS.TOTAL_FREEZE_DURATION, isSum: true, decimal: 3, interval: true });
						addValueInboundRTCStatsToMetrics({ key:'framesDecoded', metricsKey:MONITORING_METRICS.FRAMES_DECODED, isSum:true, interval: true });
						addValueInboundRTCStatsToMetrics({ key:'framesReceived', metricsKey:MONITORING_METRICS.FRAMES_RECEIVED, isSum:true, interval: true });
						addValueInboundRTCStatsToMetrics({ key:'framesDropped', metricsKey: MONITORING_METRICS.FRAMES_DROPPED, isSum: true, interval: true });
						// addValueInboundRTCStatsToMetrics({ key: 'framesLoss', metricsKey: 'FRAMES_LOSS', isSum: true });

						this.addValidatedMonitoringMetric({
							metricKey: MONITORING_METRICS.COUNT_VIDEO_TRACKS,
							metricValue: countVideoTracks,
						});

						this.addValidatedMonitoringMetric({
							metricKey: MONITORING_METRICS.COUNT_AUDIO_TRACKS,
							metricValue: countAudioTracks,
						});

						if (this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.FRAMES_LOSS].length < this.countMetricsInMetricsInterval)
						{
							const currentFramesReceivedArray = this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.FRAMES_RECEIVED];
							const currentFramesDroppedArray = this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.FRAMES_DROPPED];
							const currentFramesReceived = currentFramesReceivedArray.slice(-1)[0];
							const currentFramesDropped = currentFramesDroppedArray.slice(-1)[0];
							const currentFramesLoss = !!currentFramesReceived ? currentFramesDropped / currentFramesReceived : 0;

							this.addValidatedMonitoringMetric({
								additionalData: {
									currentFramesReceivedArray,
									currentFramesDroppedArray,
									currentFramesReceived,
									currentFramesDropped,
									currentFramesLoss,
								},
								metricKey: MONITORING_METRICS.FRAMES_LOSS,
								metricValue: currentFramesLoss > 0 ? round(currentFramesLoss * 100, 0)  : 0,
							});
						}
						const bitrateSumIn = calcBitrateSumFromArray({ bitrateArray: totalBitrateIn });
						const formattedBitrateIn = Number.parseFloat((bitrateSumIn / 1000000).toFixed(2));

						if (this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.BITRATE_IN].length < this.countMetricsInMetricsInterval)
						{
							this.addValidatedMonitoringMetric({
								additionalData: {
									bitrateList: totalBitrateIn,
									bitrateSumIn,
									formattedBitrateIn,
								},
								metricKey: MONITORING_METRICS.BITRATE_IN,
								metricValue: bitrateSumIn,
							});
						}

						if (this.currentMonitoringEventsObject.metrics[MONITORING_METRICS.PACKET_LOST_RECEIVE].length < this.countMetricsInMetricsInterval)
						{
							this.addValidatedMonitoringMetric({
								metricKey: MONITORING_METRICS.PACKET_LOST_RECEIVE,
								metricValue: currentPacketLostReceiveCount,
							});
						}

						if (currentPacketLostReceiveCount > this.#privateProperties.packetLostThreshold)
						{
							this.addMonitoringEvents({name: MONITORING_EVENTS_NAME_LIST.HIGH_PACKET_LOSS_RECEIVE, withCounter: true} )
						}
					}

					statsAll.subscriber = statsOutput;

					// its own try/catch on purpose: the catch of getStatsHandle swallows silently, so an
					// exception thrown here would take the rest of the tick with it every three seconds
					// and leave no trace at all
					try
					{
						this.#checkIncomingAudioFreeze(statsOutput);
					}
					catch (error)
					{
						this.setLog(`Checking incoming audio for a freeze failed: ${String(error)}`, LOG_LEVEL.ERROR);
					}

					if (participantsWithLargeDataLoss.size || this.#privateProperties.prevParticipantsWithLargeDataLoss.size)
					{
						if (participantsWithLargeDataLoss.size)
						{
							this.setLog(`Have high packetsLost on users: ${[...participantsWithLargeDataLoss.values()]}`, LOG_LEVEL.WARNING);
						}
						this.triggerEvents('UpdatePacketLoss', [[...participantsWithLargeDataLoss.keys()]] );
					}
					this.#privateProperties.prevParticipantsWithLargeDataLoss = participantsWithLargeDataLoss;
				});

				if (this.#privateProperties.nqe)
				{
					const action = this.#privateProperties.nqe.processStats(statsAll.publisher, statsAll.subscriber);
					if (action === 'downgrade' || action === 'upgrade')
					{
						const currentQuality = this.#privateProperties.nqe.getCurrentQuality();
						const previousQuality = this.#privateProperties.nqe.getPreviousQuality();
						this.#onAutoQuality(currentQuality, previousQuality);
					}
				}

				this.triggerEvents('CallStatsReceived', [statsAll]);

				// QoS pipeline: collect stats → send ReportStats to server → local diagnostic → worst-of resolver → antenna event.
				// statsAll already contains enriched publisher/subscriber arrays built above,
				// matching the { publisher: Array, subscriber: Array } shape collectStats expects.
				if (this.#qosCollector)
				{
					// Collector returns { payload, diagnostics }:
					//   payload     — wire-ready ReportStats (API-01); sent to server.
					//   diagnostics — client-only fields consumed by QoSLocalDiagnostic.
					const { payload, diagnostics } = this.#qosCollector.collectStats(statsAll);

					if (payload)
					{
						// Log the wire payload before sending.
						qosLogger.logStats(payload);

						// Send ReportStats to the server via the same socket transport as other signals.
						// Only send when the socket is open (readyState === 1, i.e. isConnected()-equivalent).
						const sent = this.#sendSignal({ [CONTRACT_REPORT_STATS_SIGNAL_KEY]: payload });
						if (sent === false)
						{
							this.#qosUplinkSendFailCount += 1;
						}
						else
						{
							// Successful send — reset the consecutive-fail counter.
							this.#qosUplinkSendFailCount = 0;
						}

						// Log send outcome.
						qosLogger.logSendStats(payload, sent !== false);
					}

					// Run local diagnostic and composite resolver for own antenna.
					if (this.#qosLocalDiagnostic && this.#qosResolver)
					{
						// Diagnose own streams from this tick's diagnostics.
						const { state: localState, reason: localReason } = this.#qosLocalDiagnostic.diagnose(diagnostics);

						qosLogger.logLocalDiagnostic({ state: localState, reason: localReason }, diagnostics);

						// Determine downlink staleness: server state is fresh if received within the downlink window.
						const downlinkWindowMs = this.#privateProperties.statsTimeout * DEFAULT_RESOLVER_CONFIG.downlinkStaleTicks;
						const serverFresh = this.#qosLastServerStateTs > 0
							&& (Date.now() - this.#qosLastServerStateTs) <= downlinkWindowMs;

						// Uplink staleness: reconnect in progress or consecutive send-fail threshold exceeded.
						const sendFailDegraded = this.#qosUplinkSendFailCount >= DEFAULT_RESOLVER_CONFIG.uplinkSendFailThreshold;
						const uplinkStale = sendFailDegraded || this.#qosUplinkStale;

						// When uplink or downlink is stale, escalate local state to at least 'medium' / 'network'.
						let effectiveLocalState  = localState;
						let effectiveLocalReason = localReason;
						if (uplinkStale || (!serverFresh && this.#qosLastServerStateTs > 0))
						{
							if (localState === 'neutral')
							{
								effectiveLocalState  = 'medium';
								effectiveLocalReason = 'network';
							}
						}

						// Composite resolver — worst-of server + local, with smoothing.
						// Falls back to neutral/none when no server state has been received yet (serverFresh=false).
						const serverState  = this.#privateProperties.localQosState  || 'neutral';
						const serverReason = this.#privateProperties.localQosReason || 'none';
						const resolved = this.#qosResolver.resolveSelfQos(
							serverState,
							serverReason,
							serverFresh,
							effectiveLocalState,
							effectiveLocalReason,
						);

						qosLogger.logResolved(resolved);

						this.triggerEvents('QoSStateChanged', [{
							participantId: this.#privateProperties.userId,
							qosState:  resolved.state,
							qosReason: resolved.reason,
							source:    resolved.source,
						}]);
					}
				}
			}
			catch (e)
			{
				this.#privateProperties.nqe?.resetPendingWindow();

				// if we're here it's almost okay
				// we tried to get stats during reconnection
			}
		};

		getStatsHandle().finally(() => {
			this.#privateProperties.callStatsInterval = setInterval( async () => {
				await getStatsHandle()
				this.#logMicrophoneStateDiscrepancy();
			}, this.#privateProperties.statsTimeout);
		});
	}

	#logMicrophoneStateDiscrepancy()
	{
		const localTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Microphone];
		if (!localTrack?.sid)
		{
			return;
		}

		const intentMuted = Boolean(Hardware.isMicrophoneMuted);
		const stateMuted = Boolean(localTrack.muted);
		const hasDiscrepancy = intentMuted !== stateMuted;

		if (hasDiscrepancy && !this.#privateProperties.microphoneDiscrepancyLogged)
		{
			// Edge-triggered: log only the transition into the discrepancy, not once per stats tick
			// while it persists (that produced ~1200 identical warnings/hour).
			this.#privateProperties.microphoneDiscrepancyLogged = true;
			this.setLog(`Microphone state discrepancy metric - intentMuted: ${intentMuted}, publishedMuted: ${stateMuted}, sid: ${localTrack.sid}`, LOG_LEVEL.WARNING);
		}
		else if (!hasDiscrepancy && this.#privateProperties.microphoneDiscrepancyLogged)
		{
			this.#privateProperties.microphoneDiscrepancyLogged = false;
			this.setLog(`Microphone state discrepancy resolved - sid: ${localTrack.sid}`, LOG_LEVEL.INFO);
		}
	}

	#destroyPeerConnection()
	{
		if (this.#peerConnectionAbortController)
		{
			this.#peerConnectionAbortController.abort();
			this.#peerConnectionAbortController = null;
		}

		if (this.sender)
		{
			this.sender.close();
			this.sender = null;
		}

		if (this.recipient)
		{
			this.recipient.ontrack = null;
			this.recipient.close();
			this.recipient = null;
		}

		this.#privateProperties.peerConnectionFailed = false;
	}

	#releaseStream(mediaStreamKind): void
	{
		const streamType = STREAM_SLOT_BY_KIND[mediaStreamKind];

		if (streamType)
		{
			this.#privateProperties[streamType]?.getTracks?.()?.forEach((track) => {
				track.onended = null;
				track.stop();
			});
			this.#privateProperties[streamType] = null;
			if (this.#privateProperties.needToStopStreams)
			{
				CallStreamManager.stopStream(mediaStreamKind);
			}
		}
	}

	#getSender(kind) {
		const senders = this.sender?.getSenders?.();
		let sender = null;

		if (senders?.length > 0) {
			for (const s of senders) {
				if (s.track?.source === kind) {
					sender = s
					break;
				}
			}
		}

		return sender;
	}

	#sendSignal(signal)
	{
		if (this.#privateProperties.socketConnect?.readyState === 1)
		{
			this.#privateProperties.socketConnect.send(JSON.stringify(signal));
			return true;
		}

		return false;
	}

	#sendLeave()
	{
		if (this.#privateProperties.monitoringServerUrl)
		{
			this.sendMonitoringEvents(false);
		}
		if (this.#privateProperties.socketConnect?.readyState === 1)
		{
			this.#sendSignal({
				leave:  {
					reason: 'CLIENT_INITIATED',
				}
			});
		}
	}
}

class Participant
{
	#failedSubscriptions;

	name = '';
	image = '';
	userId = '';
	videoEnabled = false;
	audioEnabled = false;
	screenSharingEnabled = false;
	isSpeaking = false;
	tracks = {};
	sid = '';
	isMutedVideo = false;
	isMutedAudio = false;
	isHandRaised = false;
	videoPaused = false;
	isLocalVideoMute = false;
	streamRemovingId = {};
	cameraStreamQuality: STREAM_QUALITY.MEDIUM;
	#confirmedCameraStreamQualityTrackId = null;
	#confirmedCameraStreamQuality = null;

	constructor(participant) {
		this.name = participant?.name || '';
		this.image = participant?.image || '';
		this.userId = participant?.userId || '';
		this.sid = participant?.sid || '';
		this.videoEnabled = participant?.videoEnabled || false;
		this.audioEnabled = participant?.audioEnabled || false;
		this.screenSharingEnabled = participant?.screenSharingEnabled || false;
		this.isSpeaking = participant?.isSpeaking || false;
		this.isHandRaised = participant?.isHandRaised || false;
		this.#failedSubscriptions = {};
	}

	subscribeTrack(MediaStreamKind) {};

	unsubscribeTrack(MediaStreamKind) {};

	attachTrack(MediaStreamKind) {};

	detachTrack(MediaStreamKind) {};

	disableAudio() {
		this.tracks[MediaStreamsKinds.Microphone].track.enabled = false;
		this.isMutedAudio = true;
	};

	enableAudio() {
		this.tracks[MediaStreamsKinds.Microphone].track.enabled = true;
		this.isMutedAudio = false;
	};

	disableVideo() {
		this.tracks[MediaStreamsKinds.Camera].track.enabled = false;
		this.isMutedVideo = true;
	};

	enableVideo() {
		this.tracks[MediaStreamsKinds.Camera].track.enabled = true;
		this.isMutedVideo = false;
	};

	addTrack(MediaStreamKind, Track) {
		this.tracks[MediaStreamKind] = Track;
	};

	removeTrack(MediaStreamKind, Track) {
		delete this.tracks[MediaStreamKind];
	};

	getTrack(MediaStreamKind) {
		return this.tracks?.[MediaStreamKind]
	}

	// A signal that carries no sid says nothing about the participant, so it leaves the known one alone.
	updateSid(sid): void
	{
		if (!sid)
		{
			return;
		}

		this.sid = sid;
	}

	addFailedSubscription(mediaStreamKind): void
	{
		this.#failedSubscriptions[mediaStreamKind] = true;
	}

	deleteFailedSubscription(mediaStreamKind): void
	{
		delete this.#failedSubscriptions[mediaStreamKind];
	}

	hasFailedSubscription(mediaStreamKind): boolean
	{
		return Boolean(this.#failedSubscriptions[mediaStreamKind]);
	}

	setStreamQuality(quality) {
		const cameraTrack = this.getTrack(MediaStreamsKinds.Camera);
		if (!cameraTrack?.subscribed || this.videoPaused)
		{
			return false;
		}

		return this.#confirmedCameraStreamQualityTrackId !== cameraTrack.id
			|| this.#confirmedCameraStreamQuality !== quality;
	}

	confirmStreamQuality(quality) {
		const cameraTrack = this.getTrack(MediaStreamsKinds.Camera);
		if (cameraTrack)
		{
			this.cameraStreamQuality = quality;
			this.#confirmedCameraStreamQualityTrackId = cameraTrack.id;
			this.#confirmedCameraStreamQuality = quality;
			cameraTrack.track.currentVideoQuality = quality;
		}
	}
}

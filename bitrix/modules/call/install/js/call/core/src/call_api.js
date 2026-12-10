// @flow
import { STREAM_QUALITY, LOCAL_STREAM_QUALITY_HEIGHT } from './stream_quality';
import { Event, Type } from 'main.core';

import Util from './util';
import { RoomType } from './engine/types';
import { Hardware } from './call_hardware';
import { MediaServer } from './media-server';
import { CallStreamManager, STREAM_MANAGER_SUPERSEDED, STREAM_MANAGER_WITHHELD } from './media-stream-manager';
import { processCallStats } from './call-stats-processor';

import { type LayersAvailability, type SubscribedQuality } from 'call.const';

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
import { attachRemoteMedia, releaseRemoteMedia, Track } from './sdk/models';
import { calcBitrateSumFromArray, fillDefaultValueMonitoringMetrics, sendMonitoringData } from './sdk/helpers/monitoring';
import { buildMediaConstraints, isNoiseSuppressionInputTrackOff, getStreamQualityFromHeight } from './sdk/helpers/media';
import { selectAudioQueueOperation, isCurrentPublication, selectDisableAudioReconciliation, isOwnInflightPublication, addBoundedInflightCid } from './sdk/helpers/audio-queue';
import { deviceMismatch } from './sdk/helpers/device';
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
import { backgroundBlurService } from 'call.lib.background-blur';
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

// When a local track was muted by the OS, to report how long the mute lasted.
const trackMutedAt = new WeakMap();

// How long an audio device switch may hold its lock before later switches are allowed to run again.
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

// The state a participant is kept in for every kind of media that has a state of its own. It is read
// by the connection quality report and by the choice of quality, so a freed kind has to leave it
// wherever a record of that kind is released.
const PARTICIPANT_MEDIA_STATE_FIELD = {
	[MediaStreamsKinds.Camera]: 'videoEnabled',
	[MediaStreamsKinds.Microphone]: 'audioEnabled',
	[MediaStreamsKinds.Screen]: 'screenSharingEnabled',
};

function setParticipantMediaState(participant, source, enabled)
{
	const field = PARTICIPANT_MEDIA_STATE_FIELD[source];
	if (participant && field)
	{
		// eslint-disable-next-line no-param-reassign -- the state belongs to the participant itself
		participant[field] = enabled;
	}
}

export {
	ClientPlatform,
	ClientVersion,
	MediaStreamsKinds,
	CALL_STATE,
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

/**
 * @deprecated Only instantiated for large rooms (see Util.canUseNewCallApi), and the large calls project was cancelled.
 * Regular calls run on CallLegacy from call-api-legacy.js: make runtime changes there, this class is frozen.
 */
export class Call
{
	// the journal tells a cancelled screen picker from a failed publication by it
	#screenCaptureCancelled = false;
	#screenCaptureDeniedBySystem = false;

	#privateProperties = {
		canReconnect: true,
		logs: {},
		isloggingEnable: true,
		isLogRouteKnown: false,
		detachLogSink: null,
		isDeliveringMediaLogRecord: false,
		loggerCallback: null,
		abortController: new AbortController(),
		mediaServers: new Map(),
		previousMediaServers: null,
		duringMediaSwitch: false,
		expectedMediaSwitchSources: [],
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
		autoSubscribe: false,
		endpoint: null,
		jwt: null,
		options: null,
		publishingMediaServerIdForSmallRoom: 0,
		publishingMediaServerId: null,
		socketConnection: null,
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
		cameraPausedOnServer: false,
		localTracks: {},
		localConnectionQuality: 0,
		minimalConnectionQuality: 2,
		rtt: {},
		pings: {},
		pingIntervalDuration: 0,
		pingTimeoutDuration: 0,
		awaitedPings: new Set(),
		ontrackData: {},
		remoteParticipants: {},
		participantsToUpdateTrackAvailability: {},
		tracksToProcess: [],
		mainStream: {},
		pingPongIntervals: {},
		userId: '',
		localParticipantSid: {},
		defaultVideoResolution: {
			width: 1280,
			height: 720
		},
		defaultSimulcastBitrate: {
			q: 120000,
			h: 300000,
			f: 1000000
		},
		useLayersAccurateControl: false,
		defaultRemoteStreamsQuality: STREAM_QUALITY.MEDIUM,
		audioBitrate: 70000,
		videoBitrate: 1500000,
		screenBitrate: 1000000,
		videoSimulcast: true,
		screenSimulcast: false,
		events: new Map(),
		audioDeviceId: '',
		switchActiveAudioDeviceInProgress: null,
		switchActiveAudioDevicePending: null,
		switchActiveAudioDeviceTimeout: null,
		switchActiveAudioDeviceGeneration: 0,
		switchActiveAudioDeviceStream: null,
		videoDeviceId: '',
		switchActiveVideoDeviceInProgress: null,
		switchActiveVideoDevicePending: null,
		isReconnecting: false,
		reconnectionAttempt: 0,
		reconnectionTimeout: null,
		lastReconnectionReason: null,
		fastReconnectionDelay: 1000,
		reconnectionDelay: 5000,
		callStatsInterval: null,
		callState: '',
		wasConnected: false,
		allMediaServersConnected: false,
		mediaServersConnected: {},
		packetLostThreshold: 7,
		statsTimeout: 3000,
		outgoingTracksReports: {},
		reportsForIncomingTracks: {},
		stats: {},
		videoQueue: VIDEO_QUEUE.INITIAL,
		audioQueue: AUDIO_QUEUE.INITIAL,
		videoStreamSetupErrorList: {},
		// QoS state for local participant (populated from server QoSState events).
		localQosState: 'neutral',
		localQosReason: 'none',
		mediaServersCurrentQuality: new Map(),
	};

	// QoS collector instance; null when feature flag is off.
	#qosCollector: ?QoSCollector = null;

	// P3: Local diagnostic and composite resolver instances; null when flag is off.
	#qosLocalDiagnostic: ?QoSLocalDiagnostic = null;
	#qosResolver: ?QoSResolver = null;

	// P3.T2: Timestamp (ms) of the last received server QoSState for the local participant.
	// Used to determine downlink staleness.
	#qosLastServerStateTs: number = 0;

	// Last self QoS state emitted via QoSStateChanged. Used to skip redundant emits
	// on every stats tick when the resolved state/reason/source has not changed.
	#lastEmittedSelfQos: ?{ state: string, reason: string, source: string } = null;

	// P3.T2: Whether a reconnect / ping-timeout is currently in progress.
	// Tracked via Reconnecting / Reconnected events to raise uplink staleness.
	#qosUplinkStale: boolean = false;

	// P3.T2: Counter of consecutive stats ticks on which #sendSignal failed.
	// Uplink is treated as degraded only after reaching uplinkSendFailThreshold.
	#qosUplinkSendFailCount: number = 0;

	constructor()
	{
		this.sendLeaveBound = this.#sendLeave.bind(this);
		this.beforeDisconnectBound = this.#beforeDisconnect.bind(this, {
			initiatedByUser: true,
			destroySocket: true,
		});

		this.setLogBound = this.setLog.bind(this);
		this.sendSignalBound = this.#sendSignal.bind(this);
		this.onAddTrackBound = this.#onAddTrack.bind(this);
		this.onTrackBound = this.#onTrack.bind(this);
		this.processStatsBound = this.#processStats.bind(this);
		this.onPeerConnectionIssueBound = this.#onPeerConnectionIssue.bind(this);
		this.onMediaServerDownBound = this.#onMediaServerDown.bind(this);
		this.onMediaServerUpBound = this.#onMediaServerUp.bind(this);
		this.onMediaServerSwitchWindowClosedBound = this.#onMediaServerSwitchWindowClosed.bind(this);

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

		MediaLog.setConsoleMirror(Util.isConsoleLogsEnabled);
		this.#privateProperties.detachLogSink = MediaLog.attachSink({
			deliver: (record) => this.#deliverMediaLogRecord(record),
		});

		this.initConnectionEvent();

		Hardware.maxLocalStreamQualityHeight = LOCAL_STREAM_QUALITY_HEIGHT.HIGH;

		if (qosLogger.isQoSDebugEnabled())
		{
			// eslint-disable-next-line no-console
			console.info('[QoS] init: enabled=' + isQoSEnabled());
		}

		// Initialise QoS collector — no-op when feature flag is off.
		if (isQoSEnabled())
		{
			this.#qosCollector = new QoSCollector();
			// P3: local diagnostic and composite resolver.
			this.#qosLocalDiagnostic = new QoSLocalDiagnostic();
			this.#qosResolver = new QoSResolver();
		}
	}

	get iceServers(): Array<RTCIceServer> | null
	{
		const mediaServer = this.#getPublishingMediaServer();
		const iceServers = mediaServer?.iceServers ?? null;

		// an empty list would leave a P2P connection without STUN and TURN, so the caller falls back to its own
		return Type.isArrayFilled(iceServers) ? iceServers : null;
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

	// Detaches the handlers the constructor put on global emitters and stops
	// the self-restarting monitoring timers so a short-lived instance (e.g.
	// a zombie-room close session) can be garbage collected instead of
	// living and reporting as long as the page.
	releaseGlobalSubscriptions()
	{
		MediaLog.requeue(this.takeUnsentLogRecords());

		if (this.observedConnection && this.connectionChangeHandler)
		{
			this.observedConnection.removeEventListener('change', this.connectionChangeHandler);
		}
		this.observedConnection = null;
		this.connectionChangeHandler = null;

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

	sendMonitoringHandler(data, url, token)
	{
		if (!url)
		{
			return;
		}

		const xhr = new XMLHttpRequest();
		xhr.open('POST', url, true);
		xhr.setRequestHeader('Content-Type', 'application/json');

		if (token)
		{
			xhr.setRequestHeader('Authorization', 'Bearer ' + token);
		}

		xhr.send(data);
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
		// A source whose capture/track is genuinely gone will not come up for this switch, so it must stop
		// blocking the media-path readiness check. A mere signaling timeout (trackCreated ack lost) is NOT
		// final: the track was sent and may still arrive, and this is exactly the lost-answer hang the watchdog
		// recovers — dropping it there would emit a false MediaConnected and cancel the protection.
		if (finalCaptureFailure)
		{
			this.#dropExpectedMediaSwitchSource(kind);
		}
		this.#triggerEvents('PublishFailed', [kind]);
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

	async connect(options)
	{
		MediaLog.resumeCollecting();
		this.setLog(`Connecting to the call (desktop: ${Util.isDesktop()})`, LOG_LEVEL.INFO);
		this.#privateProperties.callState = CALL_STATE.PROGRESSING;

		for (let key in options) {
			this.#privateProperties[`${key}`] = options[key];
		}

		if (this.#privateProperties.isLegacy)
		{
			if (!this.#privateProperties.endpoint)
			{
				this.setLog(`Missing required param 'endpoint' from backend, disconnecting`, LOG_LEVEL.ERROR);
				this.#triggerEvents('Failed', [{name: 'AUTHORIZE_ERROR', message: `Missing required param 'endpoint'`}]);
				return;
			}
			if (!this.#privateProperties.jwt)
			{
				this.setLog(`Missing required param 'jwt' from backend, disconnecting`, LOG_LEVEL.ERROR);
				this.#triggerEvents('Failed', [{name: 'AUTHORIZE_ERROR', message: `Missing required param 'jwt'`}]);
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

				const roomTypes = Object.values(RoomType);

				if (!roomTypes.includes(this.#privateProperties.roomType))
				{
					this.#triggerEvents('Failed', [{
						name: 'UNSUPPORTED_ROOM_TYPE',
						message: `Got unknown room type ${this.#privateProperties.roomType}`,
					}]);

					return;
				}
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
					this.#triggerEvents('Failed', [error]);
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
		this.#privateProperties.socketConnection?.close(CloseCode.Reconnect);

		const autoSubscribe = this.#privateProperties.autoSubscribe ? 1 : 0;

		this.#privateProperties.socketConnection = new WebSocket(
			`${this.#privateProperties.mediaServerUrl}?auto_subscribe=${autoSubscribe}&sdk=js&version=1.6.7&protocol=8`
			+`&roomData=${this.#privateProperties.roomData}`
			+`&clientVersion=${ClientVersion}`
			+`&clientPlatform=${ClientPlatform}`);

		this.#privateProperties.socketConnection.onmessage = (e) => this.socketOnMessageHandler(e);
		this.#privateProperties.socketConnection.onopen = () => this.socketOnOpenHandler();
		this.#privateProperties.socketConnection.onerror = () => this.socketOnErrorHandler();
		this.#privateProperties.socketConnection.onclose = (e) => this.socketOnCloseHandler(e);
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

		// P3.T2: Transport is broken — mark uplink as stale so the resolver
		// raises own antenna to a network-degraded state immediately.
		if (isQoSEnabled())
		{
			this.#qosUplinkStale = true;
		}

		const reasonText = reason ? `, reason: ${reason}` : '';
		const detailsText = data.reconnectionReasonInfo ? `, details: ${data.reconnectionReasonInfo}` : '';
		const reconnectLog = `Starting reconnection attempt #${++this.#privateProperties.reconnectionAttempt}${reasonText}${detailsText}`;
		this.setLog(reconnectLog, LOG_LEVEL.WARNING);

		const reconnectionDelay = this.#privateProperties.lastReconnectionReason === ReconnectionReason.JoinResponseError
			? this.#privateProperties.reconnectionDelay
			: this.#privateProperties.fastReconnectionDelay;
		// Not every entry point into the reconnection is guarded by isReconnecting: a pending timer of the
		// previous attempt would run connect() a second time, with its own join request and socket.
		clearTimeout(this.#privateProperties.reconnectionTimeout);
		this.#privateProperties.reconnectionTimeout = setTimeout(this.connect.bind(this), reconnectionDelay);

		this.#privateProperties.previousMediaServers = this.#privateProperties.mediaServers;
		this.#privateProperties.mediaServers = new Map();

		if (this.#privateProperties.monitoringServerUrl)
		{
			this.addMonitoringEvents({
				name: MONITORING_EVENTS_NAME_LIST.USER_RECONNECTED,
				withCounter: true,
			});
		}

		this.#triggerEvents('Reconnecting', [data]);
	}

	#beforeDisconnect(options: Object): void
	{
		const disconnectOptions = Type.isObject(options) ? options : {};
		window.removeEventListener('unload', this.sendLeaveBound);
		this.#clearPingInterval();

		// Reset QoS delta snapshots so next session starts fresh.
		this.#qosCollector?.reset();
		// P3: reset resolver smoothing state and staleness flags.
		this.#qosResolver?.reset();
		this.#qosLastServerStateTs = 0;
		this.#lastEmittedSelfQos = null;
		this.#qosUplinkStale = false;
		this.#qosUplinkSendFailCount = 0;
		this.#clearPingTimeout();
		clearInterval(this.#privateProperties.callStatsInterval);

		this.#updateRepublicationState(MediaStreamsKinds.Camera);
		this.#updateRepublicationState(MediaStreamsKinds.Microphone);
		this.#updateRepublicationState(MediaStreamsKinds.Screen);
		this.#updateRepublicationState(MediaStreamsKinds.ScreenAudio);

		this.#privateProperties.mediaServerUrl = '';
		this.#privateProperties.roomData = '';
		this.#privateProperties.allMediaServersConnected = false;
		this.#privateProperties.mediaServersConnected = {};
		this.#privateProperties.localTracks = {};

		if (this.#privateProperties.socketConnection)
		{
			const closeCode = disconnectOptions.initiatedByUser ? CloseCode.Normal : CloseCode.Reconnect;
			this.#privateProperties.socketConnection.onmessage = null;
			this.#privateProperties.socketConnection.onopen = null;
			this.#privateProperties.socketConnection.onerror = null;
			this.#privateProperties.socketConnection.onclose = null;

			if (disconnectOptions.destroySocket)
			{
				this.#privateProperties.socketConnection.close(closeCode);
				this.#privateProperties.socketConnection = null;
			}
		}
	}

	testReconnect()
	{
		this.#beforeDisconnect({ initiatedByUser: true });
		this.#reconnect({ reconnectionReason: 'TEST_RECONNECTION' });
	}

	setMediaSwitchInProgress(inProgress: boolean, expectedSources: Array = []): void
	{
		this.#privateProperties.duringMediaSwitch = inProgress;
		const sources = Array.isArray(expectedSources) ? expectedSources : [];

		for (const mediaServer of this.#privateProperties.mediaServers.values())
		{
			mediaServer.duringMediaSwitch = inProgress;
			mediaServer.expectedMediaSwitchSources = inProgress ? sources : [];
			if (!inProgress)
			{
				// The switch window closed; drop any answer-latch timer still pending so a later
				// post-switch renegotiation is not caught by it.
				mediaServer.clearPendingAnswerTimer();
			}
		}

		if (inProgress)
		{
			this.#privateProperties.expectedMediaSwitchSources = sources;
			// The SFU transport may already be connected when the switch opens (no fresh 'up' event will
			// fire), so confirm the current state now instead of waiting out the deadline, and close the
			// window right away for a subscribe-only path so a later ordinary publication is not caught by
			// the switch timeout.
			this.#checkMediaSwitchConnected();
			this.#getPublishingMediaServer()?.closeMediaSwitchWindowIfConnected?.();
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
		// longer blocks readiness. Update both the aggregate set and the publishing media server's copy so
		// the deadline is not held waiting for a sender that will never appear.
		const next = expected.filter((entry) => entry !== source);
		this.#privateProperties.expectedMediaSwitchSources = next;
		const mediaServer = this.#getPublishingMediaServer();
		if (mediaServer)
		{
			mediaServer.expectedMediaSwitchSources = next;
		}
		this.#checkMediaSwitchConnected();
		mediaServer?.closeMediaSwitchWindowIfConnected?.();
	}

	#onMediaServerSwitchWindowClosed(mediaServerId)
	{
		// Only the publishing media server's window governs the aggregate switch: in RoomType.Large a
		// secondary (subscribe-only) server can connect its subscriber first and close its own window, and
		// clearing the shared duringMediaSwitch on that event would drop the switch before the publishing
		// server confirms — no MediaConnected would follow and the deadline would fire a false reconnect.
		if (Number(mediaServerId) !== Number(this.#privateProperties.publishingMediaServerId))
		{
			return;
		}

		// The window closes only on a connected media path, and that readiness can be reached only at close
		// time (the last expected source published after both peers were already 'connected', with no fresh
		// 'up' event). The engine deadline is released solely on MediaConnected, which #onMediaServerUp emits
		// on connection events but not in this close-time case, so re-check here before clearing the switch,
		// otherwise the switch completes yet the deadline fires a false reconnect.
		this.#checkMediaSwitchConnected();

		// The publishing media server closed its own switch window once every expected source published;
		// mirror that on the aggregate Call state, otherwise isMediaSwitchInProgress() keeps reporting a switch
		// in progress and a later ordinary reconnect would falsely re-arm the watchdog or put a freshly created
		// media server into switch mode.
		this.#privateProperties.duringMediaSwitch = false;
		this.#privateProperties.expectedMediaSwitchSources = [];
	}

	#checkMediaSwitchConnected()
	{
		if (!this.#privateProperties.duringMediaSwitch)
		{
			return;
		}

		const mediaServer = this.#getPublishingMediaServer();
		if (mediaServer && this.#isMediaPathConnected(mediaServer))
		{
			this.#triggerEvents('MediaConnected', []);
		}
	}

	#isMediaPathConnected(mediaServer)
	{
		// Complete only when the subscriber path is up AND every source the engine said would publish is
		// actually published with its publisher path up. Gating on the full expected set keeps the deadline
		// and the window in place while a slower source (camera/screen still capturing) has not published
		// yet. With no expected sources the path is subscribe-only: the subscriber being up is enough.
		const subscriberIsUp = mediaServer.subscriberPeerConnection?.connectionState === 'connected';
		if (!subscriberIsUp)
		{
			return false;
		}

		const expectedSources = this.#privateProperties.expectedMediaSwitchSources;
		if (!expectedSources || expectedSources.length === 0)
		{
			return true;
		}

		const publisherIsUp = mediaServer.publisherPeerConnection?.connectionState === 'connected';
		if (!publisherIsUp)
		{
			return false;
		}

		const publishedSources = new Set(
			(mediaServer.publisherPeerConnection?.getSenders?.() || [])
				.map((sender) => sender.track?.source)
				.filter((source) => source !== undefined && source !== null),
		);

		return expectedSources.every((source) => publishedSources.has(source));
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

	#processMediaServers(mediaServersToProcess: Array<[number, any]>): void
	{
		for (const [id: number, iceServers: any] of mediaServersToProcess)
		{
			const mediaServerId: number = Number(id);
			const isPublishing: boolean = mediaServerId === this.#privateProperties.publishingMediaServerId;
			const mediaServer: MediaServer = this.#getOrSetMediaServer(mediaServerId);
			mediaServer.updateConfig({ iceServers, isPublishing });
			mediaServer.connect();
		}

		if (this.#privateProperties.previousMediaServers)
		{
			const mediaServersToRemove: Map<number, MediaServer> = new Map(this.#privateProperties.previousMediaServers);
			this.#privateProperties.previousMediaServers = null;

			for (const mediaServer of mediaServersToRemove.values())
			{
				mediaServer.disconnect();
				this.#privateProperties.mediaServersCurrentQuality.delete(mediaServer.id);
			}

			mediaServersToRemove.clear();
		}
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

						this.#triggerEvents('ReconnectingFailed', [null, {
							code: Util.getCallConnectionErrorCode(error),
							message: error?.message,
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

	async startStream()
	{
		const videoTrack = await this.getLocalVideo();
		if (videoTrack)
		{
			await this.publishTrack(MediaStreamsKinds.Camera, videoTrack, this.#getStreamQualityOptions(MediaStreamsKinds.Camera));
		}
		else
		{
			this.#logPublishFailed(MediaStreamsKinds.Camera, 'no_track');
			this.#releaseStream(MediaStreamsKinds.Camera);
			this.onPublishFailed(MediaStreamsKinds.Camera);
		}

		const microphoneTrack = this.#privateProperties.microphoneStream?.getAudioTracks()[0];
		const deviceCheckTrack = Hardware.noiseSuppressionInputStream?.getAudioTracks?.()[0] ?? microphoneTrack;
		const audioDeviceId = this.#privateProperties.audioDeviceId;
		if (audioDeviceId && deviceMismatch(deviceCheckTrack, audioDeviceId))
		{
			// The same contract enableAudio follows: a device chosen while nothing was published only
			// updated audioDeviceId, the live stream still runs on the old one. Release it, or getLocalAudio
			// keeps the existing stream and the selected device is lost.
			MediaLog.write({
				event: MediaLogEvent.MicRepublish,
				kind: MediaKind.Microphone,
				source: MediaSource.System,
				level: MediaLogLevel.Info,
				trigger: 'device_mismatch',
				calledFrom: 'startStream',
			});
			this.#releaseStream(MediaStreamsKinds.Microphone);
		}

		const audioTrack = await this.getLocalAudio();
		if (audioTrack === GET_LOCAL_AUDIO_SUPERSEDED)
		{
			// A newer capture superseded this one; it will publish the microphone.
		}
		else if (audioTrack)
		{
			await this.publishTrack(MediaStreamsKinds.Microphone, audioTrack, this.#getStreamQualityOptions(MediaStreamsKinds.Microphone));
		}
		else
		{
			this.#logPublishFailed(MediaStreamsKinds.Microphone, 'no_track');
			this.#releaseStream(MediaStreamsKinds.Microphone);
			this.onPublishFailed(MediaStreamsKinds.Microphone);
		}
	}

	async socketOnMessageHandler(event)
	{
		if (typeof event.data !== 'string') return;

		let signal;
		let data;
		let mediaServerId;

		try
		{
			if (this.#privateProperties.roomType === RoomType.Small)
			{
				data = JSON.parse(event.data);
				mediaServerId = this.#privateProperties.publishingMediaServerIdForSmallRoom;
				this.#privateProperties.publishingMediaServerId = mediaServerId;
			}
			else if (this.#privateProperties.roomType === RoomType.Large)
			{
				signal = JSON.parse(event.data);
				data = signal?.event;
				mediaServerId = signal?.mediaServerId;
			}
		}
		catch (err)
		{
			this.setLog(`Could not parse a socket message: ${event.data}`, LOG_LEVEL.WARNING);
			return;
		}

		if (!data)
		{
			return;
		}

		if (data?.joinResponse)
		{
			if (this.isConnected())
			{
				this.setLog(`Got extra joinResponse signal after connection, ignoring it`, LOG_LEVEL.WARNING);
				return;
			}

			if (data.joinResponse.role)
			{
				Util.setCurrentUserRole(data.joinResponse.role);
			}

			this.#privateProperties.abortController.signal.removeEventListener('abort', this.beforeDisconnectBound);

			this.#privateProperties.localParticipantSid = this.#privateProperties.roomType === RoomType.Large
				? data.joinResponse.localParticipant.sids
				: { [this.#privateProperties.publishingMediaServerId]: data.joinResponse.localParticipant.sid };

			this.#privateProperties.publishingMediaServerId = this.#privateProperties.roomType === RoomType.Large
				? data.joinResponse.publishingMediaServerId
				: this.#privateProperties.publishingMediaServerIdForSmallRoom;

			const mediaServersToProcess = this.#privateProperties.roomType === RoomType.Large
				? Object.entries(data.joinResponse.iceServers)
				: [[this.#privateProperties.publishingMediaServerId, data.joinResponse.iceServer]];

			this.#processMediaServers(mediaServersToProcess);

			// reset audio-queue and publication-correlation state for the fresh media session (initial join
			// / rejoin / reconnect): stale queue or correlation from a dropped connection would otherwise
			// wedge audio publishing or accept a late trackCreated from the previous session.
			this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
			this.#privateProperties.microphonePausedOnServer = false;
			this.#privateProperties.cameraPausedOnServer = false;
			this.#privateProperties.ownInflightPublicationCids.clear();
			this.#privateProperties.latestPublicationCidBySource = {};

			const isReconnect = this.#privateProperties.isReconnecting && this.wasConnected;
			const connectedEvent = isReconnect ? CallApiEvent.Reconnected : CallApiEvent.Connected;

			this.#privateProperties.callState = CALL_STATE.CONNECTED;
			this.wasConnected = true;
			this.setLog(`${connectedEvent} to the call ${this.#privateProperties.roomId} (type: ${this.#privateProperties.roomType}) on the media server after ${this.#privateProperties.reconnectionAttempt} attempts`, LOG_LEVEL.INFO);
			this.#privateProperties.isReconnecting = false;
			this.#privateProperties.reconnectionAttempt = 0;
			// The join succeeded, so the reason of the previous failure must not outlive it: kept here, it
			// would hand the join delay to the next reconnection of a lost transport, which asks for the fast one.
			this.#privateProperties.lastReconnectionReason = null;

			// P3.T2: Transport restored — clear uplink staleness flag.
			if (isQoSEnabled())
			{
				this.#qosUplinkStale = false;
			}

			if (data.joinResponse.oneToOneType)
			{
				this.#triggerEvents('ConnectionTypeChanged', [{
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
				if (isReconnect && this.monitoringEvents.length > 1)
				{
					this.sendMonitoringEvents();
				}
			}

			this.#processParticipants(data.joinResponse.otherParticipants, isReconnect);

			if ('recorderStatus' in data.joinResponse)
			{
				const recorderStatus = { code: data.joinResponse.recorderStatus };
				if (data.joinResponse.recorderRespStatus)
				{
					recorderStatus.errMsg = data.joinResponse.recorderRespStatus;
				}

				this.#triggerEvents('RecorderStatusChanged', [recorderStatus]);
			}

			this.#privateProperties.pingIntervalDuration = data.joinResponse.pingInterval * 1000;
			this.#privateProperties.pingTimeoutDuration = this.#privateProperties.pingIntervalDuration * 2.5;

			// Logged on join, not when the timeout is armed: the log leaves through a channel of
			// its own and dies together with the connection the watchdog exists for, while the
			// join happens while the link is known to be alive. It also keeps the log readable -
			// the timeout is re-armed on every pong. One line per joinResponse, not per media
			// server: the configuration comes once for the room and the deadline is shared.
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

			for (let id of this.#privateProperties.mediaServers.keys())
			{
				this.#startPingInterval(id);
			}

			this.#triggerEvents(connectedEvent);
		}
		else if (data?.participantJoined)
		{
			const participant = data.participantJoined.participant;
			this.setLog(`Adding a new participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
			this.#setRemoteParticipant(participant);
		}
		else if (data?.participantLeft)
		{
			const participantId = data.participantLeft.userId;
			const participant = this.#privateProperties.remoteParticipants[participantId];
			this.#clearPendingSubscriptions(participantId);

			if (participant)
			{
				this.setLog(`Deleting a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);

				Object.values(participant.tracks).forEach((track) => {
					delete this.#privateProperties.tracksDataFromSocket[track.id];
				});

				delete this.#privateProperties.remoteParticipants[participantId];
				this.#triggerEvents('ParticipantLeaved', [participant]);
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
			this.#clearPendingSubscriptions(participantId);

			if (participant)
			{
				this.setLog(`Participant with id ${participantId} is reconnecting`, LOG_LEVEL.INFO);
				Object.values(participant.tracks).forEach((track) => {
					delete this.#privateProperties.tracksDataFromSocket[track.id];
				});
				this.#triggerEvents('ParticipantReconnecting', [participant]);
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
			this.#clearPendingSubscriptions(participantId);

			if (participant)
			{
				// Neither signal of a reconnection carries a sid: once the composition has arrived,
				// sidChanged is the only thing that writes the sid of a participant.
				this.setLog(`Participant with id ${participantId} is reconnected`, LOG_LEVEL.INFO);
				this.#triggerEvents('ParticipantReconnected', [participant]);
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
			const source = track.source;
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
				if (isOwnPublication && !isKnownMediaStreamKind(source))
				{
					this.setLog(`Ignoring a trackCreated with an unknown track kind ${source} (sid: ${trackId})`, LOG_LEVEL.WARNING);

					return;
				}

				clearTimeout(this.#privateProperties.pendingPublications[cid]);
				delete this.#privateProperties.pendingPublications[cid];

				if (!timeout)
				{
					this.setLog(`Got trackCreated signal for local track with kind ${source} (sid: ${trackId}) without active timeout`, LOG_LEVEL.WARNING);
				}

				if (!isOwnPublication)
				{
					// Not one of our current-session in-flight publications (e.g. a late trackCreated from a
					// session that was reset on reconnect). Ignore it so a dead sid can't land in localTracks.
					this.setLog(`Ignoring a trackCreated for an unknown publication (cid: ${cid}) for kind ${source} (sid: ${trackId})`, LOG_LEVEL.WARNING);

					return;
				}

				this.#privateProperties.ownInflightPublicationCids.delete(cid);

				if (!isCurrentPublication(cid, source, this.#privateProperties.latestPublicationCidBySource))
				{
					// A newer publication for this source already started; this is a late response from a
					// superseded (timed-out) publication. Drop it without touching localTracks, otherwise
					// mute/unmute would target the stale sid.
					this.setLog(`Ignoring a superseded trackCreated (cid: ${cid}) for kind ${source} (sid: ${trackId})`, LOG_LEVEL.WARNING);

					return;
				}

				if (source === MediaStreamsKinds.Screen || source === MediaStreamsKinds.ScreenAudio)
				{
					MediaLog.write({
						event: MediaLogEvent.ScreensharePublishSucceeded,
						kind: this.#mediaKindName(source),
						source: MediaSource.System,
						level: MediaLogLevel.Info,
						trackSid: trackId,
					});
				}
				else
				{
					this.setLog(`Publishing a local track with kind ${this.#mediaKindName(source)} (sid: ${trackId}) succeeded`, LOG_LEVEL.INFO);
				}
				this.#privateProperties.localTracks[source] = track;
				this.#triggerEvents('PublishSucceed', [source]);
				// Re-arm the watchdog on confirmed success by closing only the window (so a later
				// SubscriptionFailed can republish again). Keep the attempt budget (tries) so a persistent
				// SubscriptionFailed->republish loop stays capped by republicationTries.
				this.#closeRepublicationWindow(source);
				this.#onTrackPublishResult(trackId, source, 'trackCreated');

				if (source === MediaStreamsKinds.Microphone)
				{
					this.#reconcilePublishedMicrophoneState();
				}
				else if (source === MediaStreamsKinds.Camera)
				{
					this.#reconcilePublishedCameraState();
				}
			}
			else
			{
				this.#privateProperties.tracksDataFromSocket[trackId] = track;
				const participant = this.#privateProperties.remoteParticipants[participantId];
				if (participant)
				{
					this.#processTrack(data.trackCreated);
				}
				else
				{
					if (!this.#privateProperties.allMediaServersConnected)
					{
						this.#privateProperties.tracksToProcess.push(data.trackCreated);
					}
					else
					{
						this.setLog(`Got a track info with kind ${track.source} (sid: ${data.trackCreated.track.sid}) for a non-existent participant with id ${participantId}`, LOG_LEVEL.WARNING);
					}
				}
			}
		}
		else if (data.trackSubscribed)
		{
			// disabled because of switching to per layer subscription
			// this.#changeTrackActivity(data.trackSubscribed.trackSid, true);
		}
		else if (data.trackNoSubscribed)
		{
			// disabled because of switching to per layer subscription
			// this.#changeTrackActivity(data.trackNoSubscribed.trackSid, false);
		}
		else if (data.trackReSubscribed)
		{
			// disabled because of switching to per layer subscription
			// this.#changeTrackActivity(data.trackReSubscribed.trackSid, true);
		}
		else if (data?.trackDeleted)
		{
			const participantId = data.trackDeleted.publisher;
			if (participantId == this.#privateProperties.userId)
			{
				return;
			}

			const trackId = data.trackDeleted.shortId;
			try
			{
				const pendingSubscription = this.#privateProperties.pendingSubscriptions[participantId]?.[trackId];
				delete this.#privateProperties.tracksDataFromSocket[trackId];

				if (pendingSubscription)
				{
					clearTimeout(pendingSubscription.timeout);
					delete this.#privateProperties.pendingSubscriptions[participantId][trackId];
					this.setLog(`Track with id ${trackId} was deleted during subscription attempt, cancel it`, LOG_LEVEL.WARNING);
				}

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
					setParticipantMediaState(participant, track.source, false);
					releaseRemoteMedia({ tracks: participant.tracks, source: track.source });
					this.setLog(`Deleting a track with id ${trackId} from a participant with id ${participantId} (sid: ${participant.sid}) succeeded`, LOG_LEVEL.INFO);
					this.#triggerEvents('RemoteMediaRemoved', [participant, track]);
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
		else if (data.trackPublicationError)
		{
			this.#trackPublicationErrorHandler(data.trackPublicationError);
		}
		else if (data?.subscribedQualityUpdate)
		{
			const { trackSid, subscribedQualities } = data.subscribedQualityUpdate;
			this.#changeLayersAvailability(trackSid, subscribedQualities);
		}
		else if (data?.subscriptionResponse)
		{
			this.#subscriptionResponseHandler(data.subscriptionResponse);
		}
		else if (data?.offer)
		{
			const mediaServer = this.#getOrSetMediaServer(mediaServerId);
			mediaServer.addOffer(data);
		}
		else if (data?.answer)
		{
			const mediaServer = this.#getOrSetMediaServer(mediaServerId);
			mediaServer.addAnswer(data);
		}
		else if (data?.trickle)
		{
			const mediaServer = this.#getOrSetMediaServer(mediaServerId);
			mediaServer.addIceCandidate(data);
		}
		else if (data.recorderStatus)
		{
			this.#triggerEvents('RecorderStatusChanged', [data.recorderStatus]);
		}
		else if (data?.videoRecorderStatus)
		{
			this.#triggerEvents('CloudRecordStatusChanged', [data.videoRecorderStatus]);
		}
		else if (data?.newMessage)
		{
			this.#processMessage(data.newMessage);
		}
		else if (data?.handRaised)
		{
			const participant = this.#privateProperties.remoteParticipants[data.handRaised.participantId];
			if (participant)
			{
				participant.isHandRaised = data.handRaised.isHandRaised;
				this.#triggerEvents('HandRaised', [participant]);
			}
		}
		else if (data?.connectionQuality)
		{
			if (!data.connectionQuality.updates)
			{
				return;
			}
			const participants = {};
			const participantsToUpdate = { ...this.#privateProperties.remoteParticipants };

			data.connectionQuality.updates.forEach(participant => {
				Object.values(participantsToUpdate).forEach(remoteParticipant => {

					const hasGoodQuality = participant.score > this.#privateProperties.minimalConnectionQuality;
					if (
						participant.participantSid === remoteParticipant.sid
						&& (
							isQoSEnabled()
							|| !remoteParticipant.isMutedVideo
							|| !remoteParticipant.connectionQuality
						)
						&& !remoteParticipant.screenSharingEnabled
					) {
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
				});
			});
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

				// Emit QoSStateChanged for the remote participant directly from server data.
				// QoS must be visible even when the viewer has no active camera subscription
				// to this participant (camera off / audio-only) — the antenna is independent
				// of the video subscription (matches the legacy branch).
				this.#triggerEvents('QoSStateChanged', [{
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

				// P3.T2: record timestamp so downlink-staleness detector can check freshness.
				this.#qosLastServerStateTs = Date.now();

				// server notify=true: show red notification immediately (server-throttled path).
				// No local anti-spam applied — trust the server's throttling decision.
				if (serverNotify)
				{
					this.#triggerEvents('QoSNotifyRequested', [{ participantId }]);
				}

				// P3.T3: the resolver will emit QoSStateChanged on the next stats tick.
				// Do NOT emit here — the resolver is the single source of truth for own antenna.
				// (The resolver runs in #processStats and emits the resolved composite state.)

				// Fallback: if no media server is connected the stats event loop is not
				// running, so #processStats will never fire and the UI would miss this update.
				// In that case run the resolver once directly so the state is not lost.
				if (this.#qosResolver && this.#privateProperties.mediaServers.size === 0)
				{
					const resolved = this.#qosResolver.resolveSelfQos(
						serverState,
						serverReason,
						true, // freshly received — server state is definitely fresh
						'neutral',
						'none',
					);
					this.#triggerEvents('QoSStateChanged', [{
						participantId,
						qosState:  resolved.state,
						qosReason: resolved.reason,
						source:    resolved.source,
					}]);
				}
			}
		}
		else if (data.pongResp)
		{
			this.#privateProperties.rtt[mediaServerId] = Date.now() - data.pongResp.lastPingTimestamp;
			this.#resetPingTimeout(mediaServerId);
		}
		else if (data.addMediaServer)
		{
			const mediaServer = this.#getOrSetMediaServer(data.addMediaServer.id);
			mediaServer.updateConfig({iceServers: data.addMediaServer.iceServers});
			mediaServer.connect();
			this.#startPingInterval(data.addMediaServer.id);
		}
		else if (data.removeMediaServer)
		{
			const mediaServer = this.#getMediaServer(data.removeMediaServer.id);
			if (mediaServer)
			{
				this.#clearPingInterval(mediaServer.id);
				this.#clearPingTimeout(mediaServer.id);
				mediaServer.disconnect();
				this.#privateProperties.mediaServers.delete(mediaServer.id);
				this.#privateProperties.mediaServersCurrentQuality.delete(mediaServer.id);
			}
		}
		else if (data.reconnectMediaServer)
		{
			this.setLog(`Got reconnectMediaServer signal for ${data.reconnectMediaServer}`, LOG_LEVEL.WARNING);
			if (this.#privateProperties.isReconnecting)
			{
				return;
			}

			const mediaServer = this.#getMediaServer(data.reconnectMediaServer);
			if (!mediaServer)
			{
				return;
			}

			if (data.reconnectMediaServer == this.#privateProperties.publishingMediaServerId)
			{
				// Reconnecting the PUBLISHING server recreates the peer connection without going through
				// joinResponse, so the join-response audio-state reset never runs. The expected trackMuted is
				// lost and audioQueue would stay occupied with no timeout, wedging later mute/unmute. Reset
				// the publication state here, gated to the publishing server so a subscriber-only reconnect
				// never wipes it.
				Object.values(this.#privateProperties.pendingPublications).forEach((timeout) => clearTimeout(timeout));
				this.#privateProperties.pendingPublications = {};
				this.#privateProperties.ownInflightPublicationCids.clear();
				this.#privateProperties.latestPublicationCidBySource = {};
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
				this.#privateProperties.microphonePausedOnServer = false;
				this.#privateProperties.cameraPausedOnServer = false;
			}

			mediaServer.disconnect();
			mediaServer.connect();
		}
		else if (data.sidChanged)
		{
			const userId = data.sidChanged.participantId;

			if (userId == this.#privateProperties.userId)
			{
				this.#beforeDisconnect();
				this.#reconnect({
					reconnectionReason: 'GOT_SID_CHANGED_SIGNAL',
					reconnectionReasonInfo: '',
				});

				return;
			}

			const participant = this.#privateProperties.remoteParticipants[userId];
			participant?.updateSid(data.sidChanged.newSid);
		}
		else if (data.leave)
		{
			this.setLog(`Got leave signal with ${data.leave.reason} reason`, LOG_LEVEL.WARNING);
			this.#beforeDisconnect({
				initiatedByUser: true,
				destroySocket: true,
			});

			const canReconnectSmallRoom = this.#privateProperties.roomType === RoomType.Small
				&& (data.leave.canReconnect || data.leave.reason === 'CHANGING_MEDIA_SERVER')
				&& data.leave.reason !== 'SIGNALING_DUPLICATE_PARTICIPANT';
			const canReconnectBigRoom = this.#privateProperties.roomType === RoomType.Large
				&& (data.leave.reason === 'FULL_RECONNECT_NEEDED' || data.leave.reason === 'JOIN_FAILURE');

			if (canReconnectSmallRoom || canReconnectBigRoom)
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
				this.#triggerEvents('Failed', [{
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
				this.#triggerEvents('ConnectionTypeChanged', [data?.onActionSent.switchConnectionType]);
			}
		}
	};

	socketOnOpenHandler()
	{
		window.addEventListener('unload', this.sendLeaveBound)
	};

	socketOnCloseHandler(e)
	{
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

	socketOnErrorHandler()
	{
		this.setLog(`Got a socket error`, LOG_LEVEL.ERROR);
	};

	#getMediaServer(id: number | string): MediaServer | null
	{
		return this.#privateProperties.mediaServers.get(Number(id)) || null;
	}

	#getOrSetMediaServer(id): MediaServer
	{
		return this.#getMediaServer(id) || this.#createMediaServer({ id });
	}

	#getPublishingMediaServer(): MediaServer | null
	{
		return this.#getMediaServer(this.#privateProperties.publishingMediaServerId);
	}

	#createMediaServer(config: any): MediaServer
	{
		const mediaServer: MediaServer = new MediaServer({
			...config,
			...Util.getNqeParams(),
			audioLossResilienceEnabled: Util.isAudioLossResilienceEnabled() && this.#isGroupRoom(),
			...Util.getMediaSwitchParams(),
			duringMediaSwitch: this.#privateProperties.duringMediaSwitch,
			// A media server created while a switch is active must inherit the already computed expected set,
			// not start empty: an empty set makes a connected subscriber look like a ready subscribe-only path
			// and closes the window before the real sources publish, leaving the later offers unprotected.
			expectedMediaSwitchSources: this.#privateProperties.duringMediaSwitch
				? this.#privateProperties.expectedMediaSwitchSources
				: [],
		});
		this.#privateProperties.mediaServers.set(mediaServer.id, mediaServer);

		mediaServer.on('log', this.setLogBound);
		mediaServer.on('signal', this.sendSignalBound);
		mediaServer.on('addTrack', this.onAddTrackBound);
		mediaServer.on('track', this.onTrackBound);
		mediaServer.on('stats', this.processStatsBound);
		mediaServer.on('peerConnectionIssue', this.onPeerConnectionIssueBound);
		mediaServer.on('down', this.onMediaServerDownBound);
		mediaServer.on('up', this.onMediaServerUpBound);
		mediaServer.on('mediaSwitchWindowClosed', this.onMediaServerSwitchWindowClosedBound);

		return mediaServer;
	}

	#removeMediaServerEvents(mediaServer)
	{
		mediaServer.off('log', this.setLogBound);
		mediaServer.off('signal', this.sendSignalBound);
		mediaServer.off('track', this.onTrackBound );
		mediaServer.off('stats', this.processStatsBound);
		mediaServer.off('peerConnectionIssue', this.onPeerConnectionIssueBound);
		mediaServer.off('down', this.onMediaServerDownBound);
		mediaServer.off('up', this.onMediaServerUpBound);
		mediaServer.off('mediaSwitchWindowClosed', this.onMediaServerSwitchWindowClosedBound);
	};

	#onPeerConnectionIssue(mediaServerId, issue)
	{
		if (this.#privateProperties.monitoringServerUrl)
		{
			this.addMonitoringEvents(issue);
		}
	}

	#onMediaServerDown(mediaServerId, additionalData)
	{
		if (!this.#privateProperties.isReconnecting)
		{
			if (this.#privateProperties.roomType === RoomType.Small)
			{
				this.setLog(`Media server with id ${mediaServerId} is down, reconnecting`, LOG_LEVEL.WARNING);
				this.#beforeDisconnect();
				this.#reconnect(additionalData);
			}
			else if (this.#privateProperties.roomType === RoomType.Large)
			{
				this.setLog(`Media server with id ${mediaServerId} is down, waiting for reconnectMediaServer signal`, LOG_LEVEL.WARNING);
			}
		}
	};

	#onMediaServerUp(mediaServerId, subscriber)
	{
		if (!this.#privateProperties.isReconnecting && !this.#privateProperties.allMediaServersConnected)
		{
			if (!this.#privateProperties.mediaServersConnected[mediaServerId])
			{
				this.#privateProperties.mediaServersConnected[mediaServerId] = {};
			}

			const peerConnectionType = subscriber ? 'subscriber' : 'publisher';
			this.#privateProperties.mediaServersConnected[mediaServerId][peerConnectionType] = true;

			const connectedMediaServers = Object.keys(this.#privateProperties.mediaServersConnected).length;
			const mediaServer = this.#getPublishingMediaServer();
			const allMediaServersConnected = connectedMediaServers === this.#privateProperties.mediaServers.size;
			const subscriberConnectionIsUp = mediaServer?.subscriber;
			const publisherConnectionIsUp = mediaServer?.publisher;
			const publishIsDisabled = Util.isBroadcastDisabled();

			if (allMediaServersConnected && subscriberConnectionIsUp && (publisherConnectionIsUp || publishIsDisabled))
			{
				this.#privateProperties.allMediaServersConnected = true;
				this.#privateProperties.tracksToProcess.forEach((data) => this.#processTrack(data));
				this.#privateProperties.tracksToProcess = [];
			}
		}

		// A peer connection reached 'connected'. During a media switch, re-evaluate real ICE readiness
		// (from the peer-connection states, not the always-true legacy flags) and release the watchdog
		// once the media path is up.
		this.#checkMediaSwitchConnected();
	}

	#onAutoQuality(currentQuality, previousQuality, mediaServerId)
	{
		// currentQuality is a numeric level (STREAM_QUALITY.LOW..STREAM_QUALITY.HIGH) coming from NQE
		if (typeof currentQuality !== 'number' || !Number.isInteger(currentQuality) || currentQuality < STREAM_QUALITY.LOW || currentQuality > STREAM_QUALITY.HIGH)
		{
			return;
		}

		// Save current quality for this media server
		this.#privateProperties.mediaServersCurrentQuality.set(mediaServerId, currentQuality);

		// Get minimal quality from all saved values
		const allQualities = Array.from(this.#privateProperties.mediaServersCurrentQuality.values());
		const minimalQuality = Math.min(...allQualities);

		// If current quality exceeds minimal, exit
		if (currentQuality > minimalQuality)
		{
			return;
		}

		MediaLog.write({
			event: MediaLogEvent.CameraQualityChanged,
			kind: MediaKind.Camera,
			source: MediaSource.Quality,
			level: MediaLogLevel.Info,
			reason: this.#autoQualityReason(currentQuality, previousQuality),
			previous: this.#qualityName(previousQuality),
			current: this.#qualityName(currentQuality),
			maxHeight: this.#qualityHeight(currentQuality),
			applied: true,
		});

		// Monitoring events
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
				// defensive: ignore malformed participant entries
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

	#processStats(stats, mediaServerId)
	{
		const mediaServer = this.#getMediaServer(mediaServerId);

		processCallStats({
			stats,
			mediaServer,
			processPublisherStats: (publisherStats) => this.#processPublisherStats(publisherStats, mediaServerId),
			processSubscriberStats: (subscriberStats) => this.#processSubscriberStats(subscriberStats, mediaServerId),
			onAutoQuality: (currentQuality, previousQuality) => {
				this.#onAutoQuality(currentQuality, previousQuality, mediaServerId);
			},
			onError: (error) => {
				this.setLog(`NQE: auto-quality processing failed: ${error}`, LOG_LEVEL.WARNING);
			},
			onStatsReceived: (processedStats) => {
				this.#triggerEvents('CallStatsReceived', [processedStats]);

				// Send QoS report to server on every stats tick (fire-and-forget).
				// Collector now returns { payload, diagnostics }:
				//   payload     — wire-ready ReportStats (API-01); sent to server.
				//   diagnostics — client-only fields consumed by QoSLocalDiagnostic.
				if (this.#qosCollector)
				{
					const { payload, diagnostics } = this.#qosCollector.collectStats(processedStats);

					// P3.T2 uplink-staleness: #sendSignal returns false when socket is closed.
					// The uplink-stale flag is also set by #reconnect when transport breaks.
					// A single transient send failure is not escalated immediately — only after
					// uplinkSendFailThreshold consecutive failed ticks (see DEFAULT_RESOLVER_CONFIG).
					if (payload)
					{
						// Log the wire payload before sending.
						qosLogger.logStats(payload);

						const sent = this.#sendSignal({ [CONTRACT_REPORT_STATS_SIGNAL_KEY]: payload }, mediaServerId);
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

					// P3: Run local diagnostic and composite resolver for own antenna.
					// Self QoS reflects the user's UPLINK, which lives only on the publishing media
					// server. In Large rooms the client holds several media servers (one publishing +
					// subscriber-only servers for remote streams) and #processStats fires once per
					// server per tick. The resolver is a single shared instance with a stateful,
					// tick-counted smoothing window (#recoveryTicks / #smoothedState): running it for
					// every server let each server feed a different local state into the same window,
					// so the calibrated recovery window collapsed to ~1/N of its intended duration and
					// latched onto the worst server. Gate the self resolver to the publishing server so
					// it runs exactly once per stats interval. Small/1-1 rooms have a single server that
					// is also the publishing one, so their behaviour is unchanged.
					const publishingMediaServerId = this.#privateProperties.publishingMediaServerId;
					const isPublishingServer = publishingMediaServerId !== null
						&& Number(mediaServerId) === Number(publishingMediaServerId);

					if (this.#qosLocalDiagnostic && this.#qosResolver && isPublishingServer)
					{
						// P3.T1: Diagnose own streams from this tick's diagnostics.
						// diagnose() receives the client-only diagnostics object (not the wire payload).
						const { state: localState, reason: localReason } = this.#qosLocalDiagnostic.diagnose(diagnostics);

						qosLogger.logLocalDiagnostic({ state: localState, reason: localReason }, diagnostics);

						// P3.T2: Determine downlink staleness.
						// Downlink window = downlinkStaleTicks × statsTimeout (from DEFAULT_RESOLVER_CONFIG).
						const downlinkWindowMs = this.#privateProperties.statsTimeout * DEFAULT_RESOLVER_CONFIG.downlinkStaleTicks;
						const serverFresh = this.#qosLastServerStateTs > 0
							&& (Date.now() - this.#qosLastServerStateTs) <= downlinkWindowMs;

						// P3.T2: Uplink staleness — reconnect in progress (#qosUplinkStale, set by #reconnect,
						// remains an immediate signal). Send-fail path uses a consecutive-fail threshold so
						// a single transient failure does not escalate the antenna.
						const sendFailDegraded = this.#qosUplinkSendFailCount >= DEFAULT_RESOLVER_CONFIG.uplinkSendFailThreshold;
						const uplinkStale = sendFailDegraded || this.#qosUplinkStale;

						// When uplink or downlink is stale, override local state to at least 'medium'
						// with network cause (smoothing in resolver will handle rapid fluctuations).
						let effectiveLocalState  = localState;
						let effectiveLocalReason = localReason;
						if (uplinkStale || (!serverFresh && this.#qosLastServerStateTs > 0))
						{
							// Only escalate if current local assessment is not already worse.
							if (localState === 'neutral')
							{
								effectiveLocalState  = 'medium';
								effectiveLocalReason = 'network';
							}
						}

						// P3.T3: Composite resolver — worst-of server + local, with smoothing.
						const serverState  = this.#privateProperties.localQosState  || 'neutral';
						const serverReason = this.#privateProperties.localQosReason || 'none';
						const resolved = this.#qosResolver.resolveSelfQos(
							serverState,
							serverReason,
							serverFresh,
							effectiveLocalState,
							effectiveLocalReason,
						);

						// Log resolver decision.
						qosLogger.logResolved(resolved);

						// Emit resolved state via the same pipeline as Phase 2, but only when it
						// actually changed — the resolver runs every stats tick and re-emitting an
						// unchanged state would trigger redundant view/store/DOM updates.
						const last = this.#lastEmittedSelfQos;
						if (!last
							|| last.state !== resolved.state
							|| last.reason !== resolved.reason
							|| last.source !== resolved.source)
						{
							this.#lastEmittedSelfQos = {
								state:  resolved.state,
								reason: resolved.reason,
								source: resolved.source,
							};

							const participantId = this.#privateProperties.userId;
							this.#triggerEvents('QoSStateChanged', [{
								participantId,
								qosState:  resolved.state,
								qosReason: resolved.reason,
								source:    resolved.source,
							}]);
						}
					}
				}
			},
		});
	};

	#processPublisherStats(stats, mediaServerId)
	{
		const statsOutput = [];
		const codecs = {};
		const reportsWithoutCodecs = {};
		const remoteReports = {};
		const reportsWithoutRemoteInfo = {};
		const dataLoss = [];
		let isQualityLimitationSent = false;
		const totalBitrateOut = [];
		let packetLostEventAdded = false;

		if (!this.#privateProperties.outgoingTracksReports[mediaServerId])
		{
			this.#privateProperties.outgoingTracksReports[mediaServerId] = {};
		}

		stats.forEach((rawReport) => {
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

				if (!this.#privateProperties.outgoingTracksReports[mediaServerId][reportId])
				{
					this.#privateProperties.outgoingTracksReports[mediaServerId][reportId] = {};
				}

				const prevReport = this.#privateProperties.outgoingTracksReports[mediaServerId][reportId];
				const packetsLostData = Util.calcLocalPacketsLost(reportsWithoutRemoteInfo[reportId], prevReport, report);
				const { currentPercentPacketLost } = packetsLostData;

				if (this.#privateProperties.monitoringServerUrl)
				{
					this.addValidatedMonitoringMetric({
						additionalData: {
							currentReportPacketsSent: reportsWithoutRemoteInfo[reportId]?.packetsSent,
							prevReportPacketsSent: this.#privateProperties.outgoingTracksReports[mediaServerId][reportId]?.packetsSent,
							prevReportPacketsLost: this.#privateProperties.outgoingTracksReports[mediaServerId][reportId]?.packetsLost,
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
				prevReport.packetsLost = { ...packetsLostData };
				prevReport.packetsLostExtended = Util.formatPacketsLostData(packetsLostData);

				delete reportsWithoutRemoteInfo[reportId];

				if (this.#privateProperties.outgoingTracksReports[mediaServerId][reportId].source === MediaStreamsKinds.Camera)
				{
					dataLoss.push(report.packetsLost);
				}
			}

			if (report.type === 'outbound-rtp')
			{
				const reportId = report.id;

				if (!this.#privateProperties.outgoingTracksReports[mediaServerId][reportId])
				{
					this.#privateProperties.outgoingTracksReports[mediaServerId][reportId] = {};
				}

				const prevReport = this.#privateProperties.outgoingTracksReports[mediaServerId][reportId];
				report.bitrate = Util.calcBitrate(report, prevReport, true);

				this.#privateProperties.outgoingTracksReports[mediaServerId][reportId] = {
					...prevReport,
					...report,
				};

				report.userId = this.#privateProperties.userId;
				report.mediaServerId = mediaServerId;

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

				if (Util.setLocalPacketsLostOrSaveReport(report, remoteReports, reportsWithoutRemoteInfo) && report.source === MediaStreamsKinds.Camera)
				{
					dataLoss.push(report.packetsLostData.currentPercentPacketLost);
				}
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

		if (!this.#privateProperties.stats[this.#privateProperties.userId])
		{
			this.#privateProperties.stats[this.#privateProperties.userId] = [];
		}

		const maxDataLoss = Math.max(0, ...dataLoss);

		if (this.#privateProperties.stats[this.#privateProperties.userId].push(maxDataLoss) > 10)
		{
			this.#privateProperties.stats[this.#privateProperties.userId].shift();
		}

		const connectionDataLoss = this.#privateProperties.stats[this.#privateProperties.userId].reduce(
			(acc, number) => acc + number, 0
		) / this.#privateProperties.stats[this.#privateProperties.userId].length;
		const connectionScore = Util.calcConnectionScore(connectionDataLoss);
		this.#setConnectionQuality(this.#privateProperties.userId, connectionScore);

		return statsOutput;
	}

	#processSubscriberStats(stats, mediaServerId)
	{
		const statsOutput = [];
		const participantsWithLargeDataLoss = new Map();
		const codecs = {};
		const reportsWithoutCodecs = {};
		let dataLoss = {};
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

		if (!this.#privateProperties.reportsForIncomingTracks[mediaServerId])
		{
			this.#privateProperties.reportsForIncomingTracks[mediaServerId] = {};
		}

		stats.forEach((report) =>
		{
			statsOutput.push(report);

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

			const needCheckPacketLosts = (report?.trackIdentifier
				&& report.hasOwnProperty('packetsLost')
				&& report.hasOwnProperty('packetsReceived'));

			if (needCheckPacketLosts)
			{
				const packetsLostData = Util.calcRemotePacketsLost(report, this.#privateProperties.reportsForIncomingTracks[mediaServerId][report.trackIdentifier]);
				report.packetsLostData = packetsLostData;
				report.packetsLostExtended = Util.formatPacketsLostData(packetsLostData);
				this.#privateProperties.reportsForIncomingTracks[mediaServerId][report.trackIdentifier] = report;

				const realTrackId = this.#privateProperties.realTracksIds[report.trackIdentifier];
				const track = this.#privateProperties.tracksDataFromSocket[realTrackId];

				if (!track)
				{
					return;
				}

				const participant = this.#privateProperties.remoteParticipants[track.userId];

				if (!participant)
				{
					return;
				}

				const prevReport = track.report || {};
				track.report = report;
				report.bitrate = Util.calcBitrate(report, prevReport);
				report.userId = track.userId;
				report.source = track.source;
				report.mediaServerId = mediaServerId;

				const { currentPercentPacketLost } = packetsLostData;

				totalBitrateIn.push({
					bitrate: report.bitrate,
					kind: report.kind,
					contentType: report.contentType,
				});

				if (!Util.setCodecToReport(report, codecs, reportsWithoutCodecs))
				{
					Util.saveReportWithoutCodecs(report, reportsWithoutCodecs);
				}

				if (report.source === MediaStreamsKinds.Camera)
				{
					currentPacketLostReceiveCount = currentPercentPacketLost;
					dataLoss[report.userId] = currentPercentPacketLost;
				}

				if (participant.userId != this.#privateProperties.userId)
				{
					report.inRemoteTracks = participant.getTrack(track.source)?.sid === realTrackId ? 'Y' : 'N';

					if (currentPercentPacketLost > this.#privateProperties.packetLostThreshold)
					{
						participantsWithLargeDataLoss.set(participant.userId, `userId: ${participant.userId} (${currentPercentPacketLost}%)`);
						this.#privateProperties.prevParticipantsWithLargeDataLoss.delete(participant.userId);
					}
				}
			}
			else if (report.type === 'codec')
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

		for (let userId in dataLoss)
		{
			if (!this.#privateProperties.stats[userId])
			{
				this.#privateProperties.stats[userId] = [];
			}

			if (this.#privateProperties.stats[userId].push(dataLoss[userId]) > 10)
			{
				this.#privateProperties.stats[userId].shift();
			}

			const connectionDataLoss = this.#privateProperties.stats[userId].reduce(
				(acc, number) => acc + number, 0
			) / this.#privateProperties.stats[userId].length;
			const connectionScore = Util.calcConnectionScore(connectionDataLoss);
			this.#setConnectionQuality(userId, connectionScore);
		}

		if (participantsWithLargeDataLoss.size || this.#privateProperties.prevParticipantsWithLargeDataLoss.size)
		{
			if (participantsWithLargeDataLoss.size)
			{
				this.setLog(`Have high packetsLost on users: ${[...participantsWithLargeDataLoss.values()]}`, LOG_LEVEL.WARNING);
			}
			this.#triggerEvents('UpdatePacketLoss', [[...participantsWithLargeDataLoss.keys()]]);
		}
		this.#privateProperties.prevParticipantsWithLargeDataLoss = participantsWithLargeDataLoss;

		return statsOutput;
	}

	#setConnectionQuality(userId, score)
	{
		const localParticipant = userId === this.#privateProperties.userId;
		const remoteParticipant = this.#privateProperties.remoteParticipants[userId];
		const hasGoodQuality = score > this.#privateProperties.minimalConnectionQuality;
		let needToSetScore;
		let prevScore;

		if (localParticipant)
		{
			prevScore = this.#privateProperties.localConnectionQuality;
			this.#privateProperties.localConnectionQuality = score;
			if (isQoSEnabled())
			{
				// QoS: show quality regardless of camera mute state.
				needToSetScore = !this.#privateProperties.localTracks[MediaStreamsKinds.Screen];
			}
			else
			{
				needToSetScore = (!this.#privateProperties.localTracks[MediaStreamsKinds.Camera]?.muted || !prevScore)
					&& !this.#privateProperties.localTracks[MediaStreamsKinds.Screen];
			}
		}
		else if (remoteParticipant)
		{
			prevScore = remoteParticipant.connectionQuality;
			remoteParticipant.connectionQuality = score;
			if (isQoSEnabled())
			{
				// QoS: show quality regardless of remote camera mute state.
				needToSetScore = !remoteParticipant.screenSharingEnabled;
			}
			else
			{
				needToSetScore = (!remoteParticipant.isMutedVideo || !prevScore) && !remoteParticipant.screenSharingEnabled;
			}
		}

		if (needToSetScore)
		{
			if (prevScore !== score)
			{
				const logMessage = localParticipant
					? `Quality of connection with a media server changed to ${score}`
					: `Quality of connection with a participant with id ${userId} (sid: ${remoteParticipant.sid}) changed to ${score}`;
				const logLevel = hasGoodQuality ? LOG_LEVEL.INFO : LOG_LEVEL.WARNING;

				this.setLog(logMessage, logLevel);
			}

			// this.#toggleRemoteParticipantVideo([userId], hasGoodQuality);
			this.#triggerEvents('ConnectionQualityChanged', [{ [userId]: score }]);
		}
	}

	#onAddTrack(mediaServerId: number, signal: any, mediaStreamTrackId: string, mediaStreamKind: string): void
	{
		this.#addPendingPublication(mediaStreamTrackId, mediaStreamKind);
		this.#sendSignal({ addTrack: signal }, mediaServerId);
	}

	#onTrack(event)
	{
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

	#resetPingTimeout(mediaServerId)
	{
		this.#clearPingTimeout(mediaServerId);

		if (!this.#privateProperties.pingTimeoutDuration)
		{
			return;
		}

		if (mediaServerId && this.#privateProperties.awaitedPings.size)
		{
			return;
		}

		this.#privateProperties.pingTimeout = setTimeout(() =>
		{
			this.setLog(`Ping signal was not received from ${[...this.#privateProperties.awaitedPings]}, reconnecting`, LOG_LEVEL.WARNING);
			this.#beforeDisconnect();
			this.#privateProperties.lastReconnectionReason = ReconnectionReason.PingPongMissed;
			this.#reconnect({
				reconnectionReason: 'PING_SIGNAL_NOT_RECEIVED',
				reconnectionReasonInfo: ``,
			});
		}, this.#privateProperties.pingTimeoutDuration);
	};

	#clearPingTimeout(mediaServerId)
	{
		if (mediaServerId)
		{
			this.#privateProperties.awaitedPings.delete(mediaServerId);
			if (this.#privateProperties.awaitedPings.size)
			{
				return;
			}

			clearTimeout(this.#privateProperties.pingTimeout);
		}
		else
		{
			this.#privateProperties.awaitedPings = new Set();
			clearTimeout(this.#privateProperties.pingTimeout);
		}
	}

	#startPingInterval(mediaServerId)
	{
		this.#clearPingInterval(mediaServerId);
		this.#resetPingTimeout(mediaServerId);
		if (!this.#privateProperties.pingIntervalDuration)
		{
			return;
		}
		this.#privateProperties.pingPongIntervals[mediaServerId] = setInterval(() =>
		{
			this.#sendPing(mediaServerId);
		}, this.#privateProperties.pingIntervalDuration);
	}

	#clearPingInterval(mediaServerId)
	{
		this.#clearPingTimeout(mediaServerId);
		if (mediaServerId)
		{
			if (this.#privateProperties.pingPongIntervals[mediaServerId])
			{
				clearInterval(this.#privateProperties.pingPongIntervals[mediaServerId]);
				delete this.#privateProperties.pingPongIntervals[mediaServerId];
			}
		}
		else
		{
			for (let mediaServerId in this.#privateProperties.pingPongIntervals)
			{
				this.#clearPingInterval(mediaServerId);
			}
		}
	}

	#sendPing(mediaServerId)
	{
		this.#privateProperties.awaitedPings.add(mediaServerId);
		this.#sendSignal({
			pingReq: {
				timestamp: Date.now(),
				rtt: this.#privateProperties.rtt[mediaServerId] || 0,
			}
		}, mediaServerId);
	}

	on(eventType, handler)
	{
		this.#privateProperties.events.set(eventType, handler)
		return this;
	}

	off(eventType)
	{
		if (this.#privateProperties.events.has(eventType))
		{
			return this.#privateProperties.events.delete(eventType)
		}
		return this;
	}

	#triggerEvents(eventType, args)
	{
		if (this.#privateProperties.events.has(eventType))
		{
			const event = this.#privateProperties.events.get(eventType)
			if (args)
			{
				event(...args);
			}
			else
			{
				event();
			}
		}
	}

	isRecordable()
	{
		// console.log('isRecordable')
	}

	#needSubscribeToTrack(track, participant, processAudio)
	{
		// for the simplicity of logic we will immediately subscribe to all screen share streams
		return (track.source === MediaStreamsKinds.Microphone && processAudio && !participant.isMutedAudio)
			|| track.source === MediaStreamsKinds.Screen
			|| (track.source === MediaStreamsKinds.Camera && ((!participant.isLocalVideoMute && !participant.isMutedVideo) || this.#privateProperties.participantsToUpdateTrackAvailability[participant.userId]));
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
				this.#logMuteIntentEnforced('publish_result', true);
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
			if (this.#privateProperties.microphonePausedOnServer)
			{
				this.#logMuteIntentEnforced('publish_result', false);
				this.unpauseTrack(MediaStreamsKinds.Microphone);
			}
		}
	}

	#logMuteIntentEnforced(trigger, muted, details = {})
	{
		MediaLog.write({
			...details,
			event: MediaLogEvent.MicMuteIntentEnforced,
			kind: MediaKind.Microphone,
			source: MediaSource.System,
			level: MediaLogLevel.Warning,
			trigger,
			muted,
			mutedByUser: Hardware.isMicrophoneMuted,
			mutedBySystem: this.#privateProperties.mediaMutedBySystem,
		});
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

	#onTrackPublishResult(trackId: string, source: number, calledFrom: string): void
	{
		if (source === MediaStreamsKinds.Microphone)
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
				this.disableAudio({ calledFrom });
			}
			else if (
				!Hardware.isMicrophoneMuted
				&& !this.#privateProperties.mediaMutedBySystem
				&& this.#privateProperties.localTracks[MediaStreamsKinds.Microphone]?.sid
				&& this.#privateProperties.microphonePausedOnServer
			)
			{
				// Keep the server in sync when a freshly published track is meant to be live, but only when
				// it is actually paused on the server (avoid a redundant unpause per publish). Also honour
				// system mute - never unpause/transmit while mediaMutedBySystem.
				this.unpauseTrack(MediaStreamsKinds.Microphone);
			}
		}
		else if (source === MediaStreamsKinds.Camera && this.#privateProperties.videoQueue)
		{
			this.#processVideoQueue();
		}

		if (source === MediaStreamsKinds.Camera || source === MediaStreamsKinds.Screen)
		{
			this.#changeLayersAvailability(trackId);
		}
	}

	#addPendingPublication(trackId: string, source: number): void
	{
		// Record this cid as one of our own in-flight publications so a trackCreated is only accepted for a
		// publication that belongs to the current session (the set is cleared on every session reset).
		addBoundedInflightCid(this.#privateProperties.ownInflightPublicationCids, trackId);
		// Track the latest publication cid per source so a late signal from an earlier, superseded
		// publication can be dropped instead of clobbering the current one.
		this.#privateProperties.latestPublicationCidBySource[source] = trackId;
		// Cancel any timer still armed for the same trackId before replacing it, so a stale one can't
		// later fire and delete the new entry / reset shared state.
		clearTimeout(this.#privateProperties.pendingPublications[trackId]);
		this.#privateProperties.pendingPublications[trackId] = setTimeout(() => {
			delete this.#privateProperties.pendingPublications[trackId];

			// A newer publication for this source has superseded us: leave the shared state and the
			// failure reporting to it, only clean up our own entry above.
			if (!isCurrentPublication(trackId, source, this.#privateProperties.latestPublicationCidBySource))
			{
				return;
			}

			MediaLog.write({
				event: source === MediaStreamsKinds.Camera
					? MediaLogEvent.CameraPublishTimeout
					: this.#publishFailedEvent(source),
				kind: this.#mediaKindName(source),
				source: MediaSource.System,
				level: MediaLogLevel.Warning,
				phase: 'timeout',
				timeoutMs: this.#privateProperties.publicationTimeout,
			});

			if (source === MediaStreamsKinds.Camera && this.#privateProperties.videoQueue)
			{
				this.#onTrackPublishResult(trackId, source, '#addPendingPublication');
			}
			else if (source === MediaStreamsKinds.Microphone)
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
				this.#changeSubscriptionToTrack(track.sid, participant.sid, true, participant.mediaServerId);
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

				this.#triggerEvents('TrackSubscriptionFailed', [{participant: participant, track: track}]);
			}
		}, this.#privateProperties.subscriptionTimeout);

		this.#privateProperties.pendingSubscriptions[participant.userId][track.sid] = {
			timeout,
			tries,
		};
	}

	#clearPendingSubscriptions(participantId: number): void
	{
		const pendingSubscriptions = this.#privateProperties.pendingSubscriptions[participantId];
		if (!pendingSubscriptions)
		{
			return;
		}

		Object.values(pendingSubscriptions).forEach(subscription => {
			clearTimeout(subscription.timeout);
		});

		delete this.#privateProperties.pendingSubscriptions[participantId];
	}

	async publishTrack(mediaStreamKind, mediaStreamTrack, streamQualityOptions = {})
	{
		const mediaServer: MediaServer = this.#getPublishingMediaServer();
		if (mediaServer)
		{
			const hasKnownSid = Boolean(this.#privateProperties.localTracks[mediaStreamKind]?.sid);
			mediaServer.addTrack(mediaStreamKind, mediaStreamTrack, streamQualityOptions, hasKnownSid)
				.then((publicationResult) => {
					if (publicationResult)
					{
						this.#triggerEvents('PublishSucceed', [mediaStreamKind]);
					}
				})
				.catch((error) => {
					this.#logPublishFailed(mediaStreamKind, 'addTrack', error);
					clearTimeout(this.#privateProperties.pendingPublications[mediaStreamTrack.id]);
					delete this.#privateProperties.pendingPublications[mediaStreamTrack.id];
					if (mediaStreamKind === MediaStreamsKinds.Microphone)
					{
						// Immediate publish failure: no trackCreated will arrive and the timeout is
						// cleared above, so free the audio queue. Otherwise it stays occupied and every
						// later mute/unmute only overwrites it and early-returns via hasQueue.
						this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
						this.#privateProperties.needToDisableAudioAfterPublish = false;
					}
					this.#releaseStream(mediaStreamKind);
					// A definitive publish failure, reported the way the rest of the class reports one: the
					// bare event drops the expected media-switch source and nothing else, while a republication
					// waits for onPublishFailed to close its window and every later enable* of this kind reads
					// that window.
					this.onPublishFailed(mediaStreamKind);
				});
		}
		else
		{
			// the camera capture is kept and published on connecting, so for it this is no failure
			this.#logPublishFailed(mediaStreamKind, 'no_server', null, mediaStreamKind === MediaStreamsKinds.Camera);
			if (mediaStreamKind === MediaStreamsKinds.Microphone)
			{
				// No media server: nothing will ever drain the audio queue for this publish, free it.
				this.#privateProperties.audioQueue = AUDIO_QUEUE.INITIAL;
				this.#privateProperties.needToDisableAudioAfterPublish = false;
			}
			else if (mediaStreamKind === MediaStreamsKinds.Camera)
			{
				// Same for the camera queue; the capture is kept, the engine publishes it on connecting.
				this.setLog(
					'Publishing the camera deferred until the session is established: releasing the video queue',
					LOG_LEVEL.INFO,
				);
				this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
			}
			// Same reason as the queues above: no publication started, so neither a confirmation nor a
			// deadline will ever report a result - a republication that ends here would leave its window
			// open and every enable* of this kind suppressed until the call ends. Only the window is
			// closed: the attempt it spent is not bought back by an ending that published nothing.
			this.#closeRepublicationWindow(mediaStreamKind);
		}
	}

	async changeStreamQuality(streamQualityOptions)
	{
		const mediaServer = this.#getPublishingMediaServer();

		for (let key in streamQualityOptions)
		{
			if (this.#privateProperties[`${key}`] !== streamQualityOptions[key])
			{
				this.#privateProperties[`${key}`] = streamQualityOptions[key]

				if (key === 'videoSimulcast' || (key === 'screenSimulcast' && this.#privateProperties.screenStream))
				{
					let kind;
					let trackPublished;
					if (key === 'videoSimulcast')
					{
						kind = MediaStreamsKinds.Camera;
						trackPublished = this.isVideoPublished();
					}
					else if (key === 'screenSimulcast')
					{
						kind = MediaStreamsKinds.Screen;
						trackPublished = this.isScreenSharePublished();
					}

					if (mediaServer && trackPublished)
					{
						this.setLog('Add sender transceiver - direction: sendonly', LOG_LEVEL.INFO);
						await this.republishTrack(kind, REPUBLISH_REASON.streamQuality);
					}
				}
				else if ( ['videoBitrate', 'audioBitrate', 'screenBitrate'].includes(key))
				{
					const kind = key === 'videoBitrate'
						? MediaStreamsKinds.Camera
						: key === 'screenBitrate'
							? MediaStreamsKinds.Screen
							: MediaStreamsKinds.Microphone;

					if (mediaServer)
					{
						await mediaServer.setBitrate(streamQualityOptions[key], kind);
					}
				}
			}
		}
	}

	async republishTrack(mediaStreamKind, reason = REPUBLISH_REASON.unknown)
	{
		if (!isKnownMediaStreamKind(mediaStreamKind))
		{
			this.setLog(`Skip republishing a track with an unknown kind ${mediaStreamKind}`, LOG_LEVEL.WARNING);

			return;
		}

		const { tries, isActive } = this.#privateProperties.republication[mediaStreamKind];
		if (tries >= this.#privateProperties.republicationTries || isActive)
		{
			return;
		}

		if (!isRepublishAllowed(mediaStreamKind, Hardware.isCameraOn))
		{
			this.setLog(`Skip republishing a track with kind ${this.#mediaKindName(mediaStreamKind)}: camera is turned off by user`, LOG_LEVEL.INFO);

			return;
		}

		this.#updateRepublicationState(mediaStreamKind, true);
		this.#chargeForcedRepublication(mediaStreamKind, reason);
		const generation = this.#privateProperties.republication[mediaStreamKind].generation;
		if (mediaStreamKind === MediaStreamsKinds.Microphone)
		{
			MediaLog.write({
				event: MediaLogEvent.MicRepublish,
				kind: MediaKind.Microphone,
				source: MediaSource.System,
				level: MediaLogLevel.Warning,
				trigger: 'publish_retry',
				tries: tries + 1,
				reason,
			});
		}
		else
		{
			this.setLog(`Start republishing a track with kind ${this.#mediaKindName(mediaStreamKind)} (reason: ${reason})`, LOG_LEVEL.INFO);
		}

		// Kept outside the try so every ending that lost the window can hand back what this attempt took.
		let capturedTrack = null;
		try
		{
			await this.unpublishTrack(mediaStreamKind);

			if (!this.#ownsRepublicationWindow(mediaStreamKind, generation))
			{
				return;
			}

			if (this.#abortRepublishing(mediaStreamKind))
			{
				return;
			}

			const track = await this.getTrack(mediaStreamKind);
			capturedTrack = track === GET_LOCAL_AUDIO_SUPERSEDED ? null : track;
			if (!this.#ownsRepublicationWindow(mediaStreamKind, generation))
			{
				this.#settleLostWindowCapture(mediaStreamKind, capturedTrack);

				return;
			}

			if (track === GET_LOCAL_AUDIO_SUPERSEDED)
			{
				// A newer microphone capture superseded this republish; it owns the device now. Cancel
				// neutrally - no release, no onPublishFailed - and free the republication slot.
				this.setLog(`Republishing a track with kind ${this.#mediaKindName(mediaStreamKind)} cancelled: capture superseded`, LOG_LEVEL.INFO);
				this.#updateRepublicationState(mediaStreamKind);

				return;
			}

			if (track)
			{
				if (this.#abortRepublishing(mediaStreamKind))
				{
					return;
				}

				// From here the publication has a deadline of its own: publishTrack arms one and reports
				// through onPublishFailed, which ends the window and applies what it suppressed. Two deadlines
				// over one window would both report the same ending.
				this.#disarmRepublicationDeadline(mediaStreamKind);
				await this.publishTrack(mediaStreamKind, track, this.#getStreamQualityOptions(mediaStreamKind));

				return;
			}

			this.#logPublishFailed(mediaStreamKind, 'republish_no_track');
			this.setLog(`Republishing a track with kind ${this.#mediaKindName(mediaStreamKind)} failed: track not found`, LOG_LEVEL.ERROR);
		}
		catch (error)
		{
			// Both awaits above can reject, and no caller waits for this promise: a rejection leaving here
			// is an unhandled one on top of a republication window that nobody else would ever close.
			this.#logPublishFailed(mediaStreamKind, 'republish_error', error);
			this.setLog(`Republishing a track with kind ${this.#mediaKindName(mediaStreamKind)} failed: ${error}`, LOG_LEVEL.ERROR);
		}

		if (!this.#ownsRepublicationWindow(mediaStreamKind, generation))
		{
			this.#settleLostWindowCapture(mediaStreamKind, capturedTrack);

			return;
		}

		this.#updateRepublicationState(mediaStreamKind);
		this.#releaseStream(mediaStreamKind);
		this.onPublishFailed(mediaStreamKind);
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

		if (this.#isTransmittedTrack(track))
		{
			return;
		}

		const capture = this.#privateProperties[STREAM_SLOT_BY_KIND[mediaStreamKind]];
		if (!capture?.getTracks?.()?.includes(track))
		{
			// #releaseStream is not the way to let this one go: it works on the capture slot of the kind, and
			// by now that slot holds the capture of somebody who is still using it.
			this.setLog(
				`Releasing the capture a republication with kind ${this.#mediaKindName(mediaStreamKind)} took before it lost its window`,
				LOG_LEVEL.INFO,
			);
			track.onended = null;
			track.stop();

			return;
		}

		if (this.#privateProperties.localTracks[mediaStreamKind] || this.#isSourceFlowInProgress(mediaStreamKind))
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
				`Releasing the capture with kind ${this.#mediaKindName(mediaStreamKind)} a republication left unpublished: the source is off`,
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

	#isTransmittedTrack(track): boolean
	{
		const senders = this.#getPublishingMediaServer()?.publisherPeerConnection?.getSenders?.() ?? [];

		return senders.some((sender) => sender.track === track);
	}

	#abortRepublishing(mediaStreamKind): boolean
	{
		if (isRepublishAllowed(mediaStreamKind, Hardware.isCameraOn))
		{
			return false;
		}

		this.setLog(`Abort republishing a track with kind ${this.#mediaKindName(mediaStreamKind)}: camera is turned off by user`, LOG_LEVEL.INFO);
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

	async unpublishTrack(mediaStreamKind)
	{
		this.removeTrack(mediaStreamKind);
		this.setLog(`Start unpublishing a track with kind ${mediaStreamKind}`, LOG_LEVEL.INFO);

		const mediaServer = this.#getPublishingMediaServer();
		if (mediaServer)
		{
			// Wait for the unpublish renegotiation so republishTrack does not race publish against it.
			await mediaServer.removeTrack(mediaStreamKind);
		}
		else
		{
			this.setLog(`Media server for publishing not found`, LOG_LEVEL.ERROR);
		}
	}

	toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle = false)
	{
		this.#toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle);
	}

	#changeTrackActivity(trackSid: string, isActive: boolean): void
	{
		const localTracks: any[] = Object.values(this.#privateProperties.localTracks);
		let mediaStreamKind: ?number = null;

		for (const track of localTracks)
		{
			if (track.sid === trackSid)
			{
				mediaStreamKind = track.source;
				break;
			}
		}

		if (!mediaStreamKind)
		{
			return;
		}

		const mediaServer = this.#getPublishingMediaServer();
		mediaServer?.changeTrackActivity(mediaStreamKind, isActive);
	}

	#changeLayersAvailability(trackSid: string, subscribedQualities?: Array<SubscribedQuality>): Promise<void>
	{
		const mediaServer = this.#getPublishingMediaServer();
		if (!mediaServer)
		{
			return;
		}

		const localTrack = this.#getLocalTrackBySid(trackSid);
		if (!localTrack)
		{
			return;
		}

		const isVideoTrack = [MediaStreamsKinds.Camera, MediaStreamsKinds.Screen].includes(localTrack.source);
		if (!isVideoTrack)
		{
			return;
		}

		const track: MediaStreamTrack | undefined = localTrack.source === MediaStreamsKinds.Camera
			? this.#privateProperties.cameraStream?.getVideoTracks()?.[0]
			: this.#privateProperties.screenStream?.getVideoTracks()?.[0];
		if (!track)
		{
			return;
		}

		const layers: LayersAvailability = this.#getLayersInUse(subscribedQualities);
		mediaServer.changeLayersAvailability(layers, track);
	}

	#getLayersInUse(subscribedQualities: Array<SubscribedQuality> = []): LayersAvailability
	{
		const qualityToRid = { HIGH: 'f', MEDIUM: 'h', LOW: 'q' };
		const layersInUse: LayersAvailability = { f: false, h: false, q: false };

		if (subscribedQualities?.length === 0)
		{
			return layersInUse;
		}

		for (const layer of subscribedQualities)
		{
			const rid = qualityToRid[layer?.quality] || 'q';
			layersInUse[rid] = Boolean(layer?.enabled);
		}

		return layersInUse;
	}

	#getStreamQualityOptions(mediaStreamKind)
	{
		let options = {};
		switch (mediaStreamKind)
		{
			case MediaStreamsKinds.Camera:
				const bitrate = this.#privateProperties.videoSimulcast
					? this.#privateProperties.defaultSimulcastBitrate
					: this.#privateProperties.videoBitrate;
				options = {
					videoSimulcast: this.#privateProperties.videoSimulcast,
					videoBitrate: bitrate,
				};
				break;
			case MediaStreamsKinds.Microphone:
				options = {
					audioBitrate: this.#privateProperties.audioBitrate,
				};
				break;
			case MediaStreamsKinds.Screen:
				options = {
					screenSimulcast: this.#privateProperties.screenSimulcast,
					screenBitrate: this.#privateProperties.screenBitrate,
				};
				break;
		}
		return options;
	};

	#changeSubscriptionToTrack(trackId, participantId, subscribe, mediaServerId)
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
		}, mediaServerId);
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
		}, participant.mediaServerId);
	}

	#calculateVideoQualityForUser(userId, source): Number
	{
		const participant = this.#privateProperties.remoteParticipants[userId];
		const exactUser = this.#privateProperties.mainStream.userId == userId;
		const exactTrack = this.#privateProperties.mainStream.kind === source;

		let quality = this.#privateProperties.defaultRemoteStreamsQuality;
		if (exactUser && (exactTrack || !participant.screenSharingEnabled))
		{
			quality = STREAM_QUALITY.HIGH;
		}
		else if (!this.#privateProperties.mainStream.userId && participant.videoWidth)
		{
			quality = STREAM_QUALITY.LOW;

			if (participant.videoWidth >= (640 * 1.5))
			{
				quality = STREAM_QUALITY.HIGH;
			}
			else if (participant.videoWidth >= (320 * 1.5))
			{
				quality = STREAM_QUALITY.MEDIUM;
			}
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

		if (this.#privateProperties.useLayersAccurateControl)
		{
			this.#sendSignal({
				requestLayers: {
					targetUserId: participant.userId,
					layers: {
						q: quality === STREAM_QUALITY.LOW,
						h: quality === STREAM_QUALITY.MEDIUM,
						f: quality === STREAM_QUALITY.HIGH,
					},
				},
			});
		}

		this.#sendSignal({
			trackSetting: {
				quality,
				trackSids: [participant.getTrack(MediaStreamsKinds.Camera).id],
			},
		}, participant.mediaServerId);
	}

	#toggleRemoteParticipantVideo(participants, showVideo, isPaginateToggle = false)
	{
		participants.forEach((participant) => {
			const participantId = participant.userId;
			const remoteParticipant = this.#privateProperties.remoteParticipants[participantId];
			const cameraTrack = remoteParticipant?.tracks?.[MediaStreamsKinds.Camera];
			const trackSubscribed = cameraTrack?.subscribed === true;
			const needChangeLocalVideoMute = remoteParticipant?.isLocalVideoMute === showVideo;

			remoteParticipant?.setVideoWidth(participant.videoWidth);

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
			else if (remoteParticipant && needChangeLocalVideoMute)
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
			this.#triggerEvents('ToggleRemoteParticipantVideo', [showVideo]);
		}
	}

	hangup(closeRoom = false)
	{
		if (this.#privateProperties.callState === CALL_STATE.TERMINATED)
		{
			return;
		}

		this.#privateProperties.abortController.signal.removeEventListener('abort', this.beforeDisconnectBound);
		this.#privateProperties.abortController.abort();

		this.#privateProperties.callState = CALL_STATE.TERMINATED;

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
		for (let mediaServer of this.#privateProperties.mediaServers.values())
		{
			this.#removeMediaServerEvents(mediaServer);
			mediaServer.disconnect();
		}
		this.#privateProperties.mediaServers.clear();
		this.#privateProperties.mediaServersCurrentQuality.clear();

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

		this.#privateProperties.url = null;
		this.#privateProperties.endpoint = null;
		this.#privateProperties.jwt = null;
		this.#privateProperties.options = null;
		this.#privateProperties.lastReconnectionReason = null;

		this.#releaseStream(MediaStreamsKinds.Camera);
		this.#releaseStream(MediaStreamsKinds.Microphone);
		this.#releaseStream(MediaStreamsKinds.Screen);
		this.#releaseStream(MediaStreamsKinds.ScreenAudio);

		this.#privateProperties.rtt = {};
		this.#privateProperties.isReconnecting = false;
		this.#privateProperties.reconnectionAttempt = 0;
		this.#privateProperties.mainStream = {};

		this.#triggerEvents('Disconnected');
	}

	isConnected()
	{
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
		if (!params.auto)
		{
			MediaLog.write({
				event: MediaLogEvent.CameraQualityChanged,
				kind: MediaKind.Camera,
				source: MediaSource.Button,
				level: MediaLogLevel.Info,
				reason: MediaReason.Manual,
				current: this.#qualityName(params.videoQuality),
				maxHeight: this.#qualityHeight(params.videoQuality),
			});
		}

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
			this.#triggerEvents('TurnOnCamera');
		}


		// Only a manual quality change updates the NQE target; auto changes come from the NQE itself.
		if (!params.auto && params.videoQuality !== STREAM_QUALITY.NO_VIDEO)
		{
			for (const mediaServer of this.#privateProperties.mediaServers.values())
			{
				if (mediaServer.nqe)
				{
					mediaServer.nqe.setManualTarget(params.videoQuality);
				}
			}
		}

		const mediaServer = this.#getPublishingMediaServer();
		mediaServer?.updateVideoEncodings();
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

		MediaLog.write({
			event: bySystem ? MediaLogEvent.MicSystemMute : MediaLogEvent.MicApiCommand,
			kind: MediaKind.Microphone,
			level: MediaLogLevel.Info,
			requested: false,
			calledFrom,
			isReconnecting: this.#privateProperties.isReconnecting,
			bySystem,
			hasQueue,
			audioQueue: this.#privateProperties.audioQueue,
		});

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
				// the eventual trackCreated pauses it on the server; otherwise #onTrackPublishResult clears
				// the DISABLE queue with no pause and the server keeps the mic unmuted.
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
			MediaLog.write({
				event: MediaLogEvent.MicCommandDropped,
				kind: MediaKind.Microphone,
				source: MediaSource.System,
				level: MediaLogLevel.Warning,
				reason: MediaReason.NoPermission,
				calledFrom,
			});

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
		MediaLog.write({
			event: MediaLogEvent.MicApiCommand,
			kind: MediaKind.Microphone,
			level: MediaLogLevel.Info,
			requested: true,
			calledFrom,
			isReconnecting: this.#privateProperties.isReconnecting,
			disabled,
			hasQueue,
			audioQueue: this.#privateProperties.audioQueue,
		});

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
		// deviceId; check the selected device against the capture source (the raw input feeding noise
		// suppression), falling back to the track when there is no input.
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
			this.#logPublishFailed(MediaStreamsKinds.Microphone, 'no_track');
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
			await this.publishTrack(MediaStreamsKinds.Microphone, track, this.#getStreamQualityOptions(MediaStreamsKinds.Microphone));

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

			await this.publishTrack(MediaStreamsKinds.Microphone, track, this.#getStreamQualityOptions(MediaStreamsKinds.Microphone));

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

		MediaLog.write({
			event: MediaLogEvent.CameraApiCommand,
			kind: MediaKind.Camera,
			level: MediaLogLevel.Info,
			requested: false,
			calledFrom,
			isReconnecting: this.#privateProperties.isReconnecting,
			bySystem,
			mediaMutedBySystem: this.#privateProperties.mediaMutedBySystem,
			hasQueue,
			videoQueue: this.#privateProperties.videoQueue,
		});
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
				// PublishEnded, not onPublishFailed: the local renderer is torn down either way (both events
				// share one handler), but a user switching the camera off is not a publication failure and
				// must not land in that metric. The republication watchdog is already updated at the top of
				// this method.
				this.#triggerEvents('PublishEnded', [MediaStreamsKinds.Camera]);
				if (wasMutedBySystem)
				{
					this.#triggerEvents('MediaMutedBySystem', [false]);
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

				this.onPublishFailed(MediaStreamsKinds.Camera);
			};

			if (this.#privateProperties.mediaMutedBySystem)
			{
				this.#privateProperties.mediaMutedBySystem = false;
				stopTrack();
				this.#triggerEvents('MediaMutedBySystem', [false]);
				this.#restoreAudioAfterSystemMute();

				return;
			}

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
		MediaLog.write({
			event: MediaLogEvent.MicSystemMute,
			kind: MediaKind.Microphone,
			source: MediaSource.System,
			level: MediaLogLevel.Info,
			restored: !Hardware.isMicrophoneMuted,
			...(Hardware.isMicrophoneMuted ? { skipped: true, skipReason: 'microphone_muted' } : {}),
			calledFrom: 'disableVideo.systemMuteReleased',
		});
		if (!Hardware.isMicrophoneMuted)
		{
			this.enableAudio({ calledFrom: 'disableVideo.systemMuteReleased' });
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

		MediaLog.write({
			event: MediaLogEvent.CameraApiCommand,
			kind: MediaKind.Camera,
			level: MediaLogLevel.Info,
			requested: true,
			calledFrom,
			isReconnecting: this.#privateProperties.isReconnecting,
			skipUnpause,
			mediaMutedBySystem: this.#privateProperties.mediaMutedBySystem,
			hasQueue,
			videoQueue: this.#privateProperties.videoQueue,
		});
		//console.warn(`Start enabling video - calledFrom: ${calledFrom}, isReconnecting: ${this.#privateProperties.isReconnecting}, skipUnpause: ${skipUnpause}, mediaMutedBySystem: ${this.#privateProperties.mediaMutedBySystem}, hasQueue: ${hasQueue}, videoQueue: ${this.#privateProperties.videoQueue} `, LOG_LEVEL.INFO);

		if (this.#privateProperties.isReconnecting)
		{
			return;
		}

		if (!Util.havePermissionToBroadcast('cam'))
		{
			MediaLog.write({
				event: MediaLogEvent.CameraToggleRejected,
				kind: MediaKind.Camera,
				source: MediaSource.System,
				level: MediaLogLevel.Warning,
				reason: MediaReason.NoPermission,
				calledFrom,
			});

			return;
		}

		// Reached with the button off from onunmute or the queue: writing ENABLE would overwrite the pending
		// camera-off, and the capture would outlive it.
		if (!Hardware.isCameraOn)
		{
			this.setLog('Enabling video skipped: the camera is switched off', LOG_LEVEL.INFO);
			const releasesCapture = !hasQueue
				&& this.#privateProperties.cameraStream?.getVideoTracks()[0]?.readyState === 'live';
			MediaLog.write({
				event: MediaLogEvent.CameraToggleRejected,
				kind: MediaKind.Camera,
				source: MediaSource.System,
				level: MediaLogLevel.Info,
				requested: true,
				skipped: true,
				skipReason: 'camera_switched_off',
				releasesCapture,
				calledFrom,
			});
			if (releasesCapture)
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

		let hasTrack = this.#privateProperties.localTracks[MediaStreamsKinds.Camera];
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

		if (track && hasTrack)
		{
			if (this.#privateProperties.mediaMutedBySystem)
			{
				this.#privateProperties.mediaMutedBySystem = false;
				this.#triggerEvents('MediaMutedBySystem', [false]);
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
			await this.publishTrack(MediaStreamsKinds.Camera, track, this.#getStreamQualityOptions(MediaStreamsKinds.Camera));
			if (skipUnpause)
			{
				this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
			}
			else
			{
				this.unpauseTrack(MediaStreamsKinds.Camera);
			}
		}
		else if (track)
		{
			this.setLog('Enabling video via publish', LOG_LEVEL.INFO);
			await this.publishTrack(MediaStreamsKinds.Camera, track, this.#getStreamQualityOptions(MediaStreamsKinds.Camera));
		}
		else
		{
			this.#logPublishFailed(MediaStreamsKinds.Camera, 'no_track');
			this.#privateProperties.videoQueue = VIDEO_QUEUE.INITIAL;
			this.#releaseStream(MediaStreamsKinds.Camera);
			// A definitive publish failure: the camera will not come up for an in-flight switch.
			this.#dropExpectedMediaSwitchSource(MediaStreamsKinds.Camera);
			this.#triggerEvents('PublishFailed', [MediaStreamsKinds.Camera]);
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

	async startScreenShare()
	{
		if (!Util.havePermissionToBroadcast('screenshare'))
		{
			MediaLog.write({
				event: MediaLogEvent.ScreenshareStartBlocked,
				kind: MediaKind.Screen,
				source: MediaSource.System,
				level: MediaLogLevel.Warning,
				reason: MediaReason.NoPermission,
			});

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
		this.#watchScreenStream(stream);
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
			// a capture without a track has already been logged by the capture itself
			if (videoTrack || failReason !== 'has no track')
			{
				this.#logPublishFailed(MediaStreamsKinds.Screen, videoTrack ? 'track_not_live' : 'no_track');
			}
			this.#releaseStream(MediaStreamsKinds.Screen);
			this.onPublishFailed(MediaStreamsKinds.Screen);
			this.onPublishFailed(MediaStreamsKinds.ScreenAudio);

			return;
		}

		await this.publishTrack(
			MediaStreamsKinds.Screen,
			videoTrack,
			this.#getStreamQualityOptions(MediaStreamsKinds.Screen),
		);

		if (audioTrack)
		{
			await this.publishTrack(MediaStreamsKinds.ScreenAudio, audioTrack);
		}
	}

	clearScreenStream()
	{
		this.#privateProperties.screenStream = null;
	}

	async stopScreenShare()
	{
		this.#updateRepublicationState(MediaStreamsKinds.Screen);
		this.#updateRepublicationState(MediaStreamsKinds.ScreenAudio);
		this.#releaseStream(MediaStreamsKinds.Screen);
		this.#releaseStream(MediaStreamsKinds.ScreenAudio);
		await this.unpublishTrack(MediaStreamsKinds.Screen);
		await this.unpublishTrack(MediaStreamsKinds.ScreenAudio);
	}

	sendMessage(message)
	{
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
				this.#logScreenshareAdminAction('change_settings', !options.settingEnabled);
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
						this.#logScreenshareAdminAction('mute_all', true);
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
				this.#logScreenshareAdminAction('mute_participant', true, options.userId);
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

	#logScreenshareAdminAction(action, muted, toUserId = null)
	{
		MediaLog.write({
			event: MediaLogEvent.ScreenshareAdminActionSent,
			kind: MediaKind.Screen,
			level: MediaLogLevel.Info,
			action,
			muted,
			toUserId,
		});
	}

	allowSpeakPermission(options)
	{
		const canGivePermission = Util.canControlGiveSpeakPermission();
		MediaLog.write({
			event: MediaLogEvent.MicPermissionChanged,
			kind: MediaKind.Microphone,
			source: MediaSource.Permission,
			level: MediaLogLevel.Info,
			forUserId: options?.userId,
			allowed: options?.allow,
			skipped: !canGivePermission,
		});
		if (canGivePermission)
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

	#getLocalTrackBySid(trackSid: string): any | null
	{
		if (!trackSid)
		{
			return null;
		}

		const localTracks = this.#privateProperties.localTracks || {};
		const localTrack = Object.values(localTracks).find(track => track?.sid === trackSid || track?.cid === trackSid);

		if (!localTrack)
		{
			return null;
		}

		return localTrack;
	}

	async #getUserMedia(options, fallbackMode = false): Promise<?MediaStream>
	{
		this.setLog(`Start getting user media with options: ${JSON.stringify(options)}`);
		this.#triggerEvents('GetUserMediaStarted', [options]);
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
			const captureStartedAt = performance.now();
			const micCaptureSeqBefore = Hardware.lastMicCaptureTimings.seq;
			const mediaStream = await CallStreamManager.getUserMedia(constraints);
			const captureMs = Math.round(performance.now() - captureStartedAt);
			const stream = mediaStream.clone();
			// clone() answers with track objects of its own, and the size of the capture behind the
			// effect is reachable only from the track the pipeline knows: hand the copy over, or the
			// publication ends up sizing a composed track by a generator that reports no size at all
			backgroundBlurService.adoptTrackClone(mediaStream.getVideoTracks()[0], stream.getVideoTracks()[0]);

			if (options.video && stream.getVideoTracks()[0])
			{
				this.#addTrackMuteHandlers(stream.getVideoTracks()[0]);
				this.#triggerEvents('GetUserMediaSuccess', [{ video: true }]);
			}

			if (options.audio && stream.getAudioTracks()[0])
			{
				this.#watchTrackMute(stream.getAudioTracks()[0], MediaKind.Microphone);
				this.#triggerEvents('GetUserMediaSuccess', [{ audio: true }]);
			}
			const trackMuteHandlersAreAddedInfo = options.video ? ' - trackMuteHandlersAreAdded: true' : '';
			this.setLog(`Getting user media with constraints: ${MediaLog.describeConstraints(constraints)} succeeded${trackMuteHandlersAreAddedInfo}`);
			const micCaptureTimings = Hardware.lastMicCaptureTimings;
			this.#triggerEvents('GetUserMediaEnded', [{
				...options,
				captureMs,
				// Only the microphone chain is measured by stage, see Hardware.lastMicCaptureTimings. A live
				// microphone the stream manager serves from its cache never reaches that layer, and the stages
				// still standing there belong to the capture that created the track - not to this request.
				stages: options.audio && micCaptureTimings.seq !== micCaptureSeqBefore ? micCaptureTimings : null,
			}]);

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
				this.#triggerEvents('GetUserMediaEnded', [options]);

				return null;
			}

			if (error?.name === STREAM_MANAGER_SUPERSEDED)
			{
				// The request was superseded by a newer device selection - not a media failure. Don't fall
				// back: a fallback capture would register after the newest request and unseat the selected
				// device. Mark it so the caller can end as a neutral cancellation, and balance the
				// GetUserMediaStarted emitted above so getUserMediaFulfilled state stays consistent.
				this.setLog('Getting user media skipped: superseded by a newer request', LOG_LEVEL.INFO);
				this.#triggerEvents('GetUserMediaEnded', [options]);

				return options.audio ? GET_LOCAL_AUDIO_SUPERSEDED : null;
			}

			MediaLog.write({
				event: options.video ? MediaLogEvent.CameraGumFailed : MediaLogEvent.MicGumFailed,
				kind: options.video ? MediaKind.Camera : MediaKind.Microphone,
				source: MediaSource.System,
				level: fallbackMode ? MediaLogLevel.Error : MediaLogLevel.Warning,
				fallbackMode,
				constraints: MediaLog.describeConstraints(constraints),
				error: MediaLog.describeError(error),
			});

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
					this.#triggerEvents('GetUserMediaFailed', [{error, options, fallbackMode}]);
				}

				return stream;
			}

			this.#triggerEvents('GetUserMediaFailed', [{error, options, fallbackMode}]);
			this.#triggerEvents('GetUserMediaEnded', [options]);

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
			this.#logScreenCaptured(stream, startedAt);
			this.#watchScreenStream(stream);

			return stream;
		}
		catch (error)
		{
			const isDeniedBySystem = isSystemDeniedCaptureError(error);
			const isCancelled = !isDeniedBySystem && (error?.name === 'NotAllowedError' || error?.name === 'AbortError');
			this.#screenCaptureCancelled = isCancelled;
			this.#screenCaptureDeniedBySystem = isDeniedBySystem;
			MediaLog.write({
				event: isCancelled ? MediaLogEvent.ScreenshareCaptureCancelled : MediaLogEvent.ScreenshareCaptureFailed,
				kind: MediaKind.Screen,
				source: MediaSource.System,
				...(isDeniedBySystem ? { reason: MediaReason.SystemDenied } : {}),
				level: this.#screenCaptureFailureLevel(isCancelled, isDeniedBySystem),
				captureApi: this.#screenCaptureApi(),
				durationMs: Date.now() - startedAt,
				error: MediaLog.describeError(error),
			});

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

	#logScreenCaptured(stream, startedAt)
	{
		const videoTrack = stream.getVideoTracks()[0];
		let settings = {};
		try
		{
			settings = videoTrack?.getSettings?.() ?? {};
		}
		catch
		{
			// the description goes without the settings
		}

		MediaLog.write({
			event: MediaLogEvent.ScreenshareCaptureSucceeded,
			kind: MediaKind.Screen,
			source: MediaSource.System,
			level: MediaLogLevel.Info,
			displaySurface: settings.displaySurface ?? null,
			label: MediaLog.describeDeviceId(videoTrack?.label),
			width: settings.width ?? null,
			height: settings.height ?? null,
			frameRate: settings.frameRate ?? null,
			withAudio: stream.getAudioTracks().length > 0,
			captureApi: this.#screenCaptureApi(),
			durationMs: Date.now() - startedAt,
		});
	}

	#watchScreenStream(stream)
	{
		const videoTrack = stream.getVideoTracks()[0];
		if (videoTrack)
		{
			this.#watchTrackMute(videoTrack, MediaKind.Screen);
		}

		const audioTrack = stream.getAudioTracks()[0];
		if (audioTrack)
		{
			Event.bind(audioTrack, 'ended', () => {
				MediaLog.write({
					event: MediaLogEvent.ScreenshareTrackEnded,
					kind: MediaKind.ScreenAudio,
					source: MediaSource.System,
					level: MediaLogLevel.Info,
					label: MediaLog.describeDeviceId(audioTrack.label),
					readyState: audioTrack.readyState,
				});
			});
		}
	}

	// The kinds this method has a branch of its own for are the ones REPUBLISHABLE_MEDIA_STREAM_KINDS
	// names: a kind it answers nothing for must never be asked for a republication.
	async getTrack(MediaStreamKind)
	{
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
			if (MediaStreamKind === MediaStreamsKinds.Screen)
			{
				MediaLog.write({
					event: MediaLogEvent.ScreenshareCaptureAbandoned,
					kind: MediaKind.Screen,
					source: MediaSource.System,
					level: MediaLogLevel.Info,
					reason: 'call_ended',
					captured: Boolean(this.#privateProperties.screenStream),
				});
			}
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
				let permissionState = null;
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
				}

				const hadPublication = Boolean(this.#privateProperties.localTracks[mediaStreamKind]);

				const permissionPromise = navigator?.permissions?.query
					? navigator.permissions.query({ name: permissionDescriptor })
					: Promise.resolve();

				permissionPromise
					.then((result) => {
						interrupted = result?.state === 'granted';
						permissionState = result?.state ?? null;
					})
					.catch(() => {
						// no need to do anything
					})
					.finally(() => {
						this.#logTrackEnded(track, mediaStreamKind, {
							interrupted,
							permissionState,
							hadPublication,
						});
						this.#triggerEvents('PublishEnded', [mediaStreamKind, interrupted]);
					});
			};
		}
	}

	#logTrackEnded(track, mediaStreamKind, details)
	{
		const events = {
			[MediaStreamsKinds.Microphone]: MediaLogEvent.MicTrackEnded,
			[MediaStreamsKinds.Camera]: MediaLogEvent.CameraTrackEnded,
		};

		const kind = this.#mediaKindName(mediaStreamKind);

		MediaLog.write({
			...details,
			event: events[mediaStreamKind] ?? MediaLogEvent.ScreenshareTrackEnded,
			kind,
			source: MediaSource.System,
			level: events[mediaStreamKind] ? MediaLogLevel.Warning : MediaLogLevel.Info,
			label: this.#trackLabel(track, kind),
			readyState: track.readyState,
		});
	}

	// Is the microphone published at all - the question a switch asks before deciding whether a re-capture
	// has anywhere to go. Two independent answers, because neither alone is enough: the publication record
	// survives the window where republishTrack has emptied the sender, and the sender is there from the
	// moment the track is handed to the peer connection, before the server confirms the publication.
	#hasPublishedMicrophone(): boolean
	{
		if (this.#hasTrackPublication(MediaStreamsKinds.Microphone))
		{
			return true;
		}

		const senders = this.#getPublishingMediaServer()?.publisherPeerConnection?.getSenders?.() ?? [];

		return senders.some((sender) => sender.track?.source === MediaStreamsKinds.Microphone);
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
	// the UI, the other participants and the server all show the microphone off. The stream left publishing
	// is not always the one in the slot: the watchdog leaves the slot free for a capture it stopped waiting
	// for, and the device to silence is then the stream that switch took out of the call.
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
		this.#logMuteIntentEnforced('device_switch', true, {
			hasLocalTrack: Boolean(localTrack),
			hasPublication: Boolean(publishedTrack?.sid),
			alreadyPaused: this.#privateProperties.microphonePausedOnServer,
		});
		if (publishedTrack?.sid && !this.#privateProperties.microphonePausedOnServer)
		{
			publishedTrack.muted = true;
			this.pauseTrack(MediaStreamsKinds.Microphone, true);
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
				// no longer the one chosen. The finally of a capture that never settles does neither, so the
				// old device would keep transmitting while the UI, the other participants and the server all
				// show the microphone off. This switch ends here rather than on the parked one: the device it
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
			// whenever it lands. Putting the previous stream back here would make getTrack throw that capture
			// away as a loser of the slot, while the publication stays on a stream whose AudioContext noise
			// suppression closes the moment the new raw input arrives - silence for the rest of the call,
			// which no later enableAudio undoes: the device check then matches the new input.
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

	async switchActiveAudioDevice(deviceId, force)
	{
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
				if (!this.#hasPublishedMicrophone())
				{
					// Nothing is published yet (e.g. joined muted) - keep the recorded audioDeviceId and let the
					// first publication apply it (see enableAudio / deviceMismatch). Re-capturing here would
					// release the live microphone into a publication that does not exist.
					this.setLog(
						'Switching an audio device deferred - nothing published, will apply on first publication',
						LOG_LEVEL.INFO,
					);

					return;
				}

				watchdog = this.#armAudioDeviceSwitchWatchdog(switchId, deviceId, prevStream, resolve);
				const prevTrack = prevStream?.getAudioTracks()[0];
				// Releasing the stream reference is what makes getLocalAudio capture the new device. The
				// previous track is not stopped until the new one is published, so a capture that delivers
				// nothing leaves the call transmitting from the old device. With noise suppression on (the
				// default) that guarantee ends the moment the new raw stream arrives: addNoiseSuppression
				// closes the AudioContext the previous track is fed from, and keeping the track alive past
				// that point no longer keeps it audible.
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
					// A newer switch owns the microphone by now - either one that started while this capture was
					// running, or the one the watchdog took out of pending. Publishing here would take the
					// sender away from the device chosen since, and putting prevStream back would overwrite a
					// newer capture with a stale stream. The recorded audioDeviceId survives, so the next
					// publication still applies the device (see enableAudio / deviceMismatch). A capture the
					// watchdog stopped waiting for with nobody behind it is not cancelled and does not end here.
					this.setLog('Switching an audio device cancelled: a newer switch owns the microphone', LOG_LEVEL.WARNING);

					return;
				}
				if (audioTrack === GET_LOCAL_AUDIO_SUPERSEDED)
				{
					// The microphone belongs to the capture that superseded this one, and that capture has not
					// landed yet - the mic request chain rejects the loser before the winner starts. Putting the
					// previous stream back into the free slot would make the winner lose to it and leave the call
					// on a track the supersede has already silenced, so release it instead: the winner brings its
					// own stream and the recorded audioDeviceId is applied by whoever publishes next.
					this.setLog('Switching an audio device cancelled: superseded by a newer switch', LOG_LEVEL.INFO);
					this.#releaseMicrophoneStream(prevStream);

					return;
				}
				if (!audioTrack)
				{
					throw new Error('capturing a new audio track failed');
				}
				audioTrack.source = MediaStreamsKinds.Microphone;
				// Never hand the sender an enabled track while the UI shows mute: a mute that arrived
				// during the capture wins over the stale enabled state. The intent is applied once more
				// on the way out, for the exits that publish nothing.
				const muteIntent = Boolean(Hardware.isMicrophoneMuted || this.#privateProperties.mediaMutedBySystem);
				audioTrack.enabled = muteIntent ? false : prevTrackEnabledState;
				const mediaServer = this.#getPublishingMediaServer();
				const isNewTrack = audioTrack.id !== prevTrackId;
				if (mediaServer && (this.isAudioPublished() || isNewTrack))
				{
					await mediaServer.replaceTrack(MediaStreamsKinds.Microphone, audioTrack);
				}
				if (prevTrack)
				{
					// The previous device is released once nothing is left for it to feed: either the new track
					// has taken its place in the sender, or the media server went away during the capture and
					// there is no publication at all. The capture can never hand the published track back -
					// #getUserMedia returns a clone, so its track is a new object with an id of its own - and
					// microphoneStream holds the new stream by now, so nothing can reach the previous track.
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
				// same stream out of the slot and records it here, so a capture that lands after being given up
				// on would clear a field that is no longer its own - and a hangup would then find nothing to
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
	 * from it pauses this publication - through the hardware state and the engine, several steps
	 * away from here. What that leaves behind when it does not run is a publication whose track
	 * is the one the switch stopped just above: the far side then keeps the last frame it got
	 * instead of seeing the video go off. The check is already false once the ordinary path has
	 * done its work, so this only ever fires when nothing else did.
	 */
	async #dropWithheldVideoPublication()
	{
		if (!this.isVideoPublished())
		{
			return;
		}

		this.setLog('Switching a video device ended without a camera while the publication was still live: disabling video', LOG_LEVEL.WARNING);
		await this.disableVideo({ calledFrom: 'switchActiveVideoDevice.cameraWithheld' });
	}

	async switchActiveVideoDevice(deviceId, force)
	{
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

		const promise = new Promise(async (resolve, reject) => {
			this.#privateProperties.videoDeviceId = deviceId;
			const prevStream = this.#privateProperties.cameraStream;
			const switchedFrom = this.#describeTrack(prevStream?.getVideoTracks()[0]);
			let outcome = VIDEO_SWITCH_OUTCOME.switched;

			try
			{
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
					outcome = await this.#recapturePublishedCamera();
				}
				this.setLog(VIDEO_SWITCH_RESULT_LOG[outcome], LOG_LEVEL.INFO);
				this.#logVideoDeviceSwitch(switchedFrom, deviceId, VIDEO_SWITCH_RESULT[outcome]);
			}
			catch (e)
			{
				error = e;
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

	isScreenCaptureCancelled(): boolean
	{
		return this.#screenCaptureCancelled;
	}

	isScreenCaptureDeniedBySystem(): boolean
	{
		return this.#screenCaptureDeniedBySystem;
	}

	#screenCaptureFailureLevel(isCancelled: boolean, isDeniedBySystem: boolean): string
	{
		if (isCancelled)
		{
			return MediaLogLevel.Info;
		}

		return isDeniedBySystem ? MediaLogLevel.Warning : MediaLogLevel.Error;
	}

	async #recapturePublishedCamera(): Promise<string>
	{
		this.#privateProperties.cameraStream?.getVideoTracks()[0]?.stop();
		this.#privateProperties.cameraStream = null;

		const videoTrack = await this.getLocalVideo();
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
			const mediaServer = this.#getPublishingMediaServer();
			await mediaServer?.replaceTrack(MediaStreamsKinds.Camera, videoTrack);

			return VIDEO_SWITCH_OUTCOME.switched;
		}

		await this.#dropWithheldVideoPublication();

		return VIDEO_SWITCH_OUTCOME.withheld;
	}

	isAudioPublished(): boolean
	{
		return this.#isTrackPublished(MediaStreamsKinds.Microphone);
	}

	isVideoPublished(): boolean
	{
		return this.#isTrackPublished(MediaStreamsKinds.Camera);
	}

	isScreenPublished(): boolean
	{
		return this.#isTrackPublished(MediaStreamsKinds.Screen);
	}

	// Published and transmitting, which is what every caller of isAudioPublished / isVideoPublished asks
	// about: a paused publication answers false here. Whether a publication exists at all is a different
	// question - #hasTrackPublication - and the two must not be confused.
	#isTrackPublished(kind: number): boolean
	{
		return this.#hasTrackPublication(kind) && this.#privateProperties.localTracks[kind].muted !== true;
	}

	#hasTrackPublication(kind: number): boolean
	{
		return Boolean(this.#privateProperties.localTracks[kind]);
	}

	#watchTrackMute(track, mediaKind)
	{
		const events = {
			[MediaKind.Microphone]: [MediaLogEvent.MicTrackMutedByOs, MediaLogEvent.MicTrackUnmutedByOs],
			[MediaKind.Screen]: [MediaLogEvent.ScreenshareTrackMuted, MediaLogEvent.ScreenshareTrackUnmuted],
		}[mediaKind];

		Event.bind(track, 'mute', () => this.#logTrackMute(track, mediaKind, events[0], true));
		Event.bind(track, 'unmute', () => this.#logTrackMute(track, mediaKind, events[1], false));
	}

	#logTrackMute(track, mediaKind, event, muted)
	{
		const mutedAt = trackMutedAt.get(track);
		if (muted)
		{
			trackMutedAt.set(track, Date.now());
		}
		else
		{
			trackMutedAt.delete(track);
		}

		MediaLog.write({
			event,
			kind: mediaKind,
			source: MediaSource.System,
			level: MediaLogLevel.Warning,
			label: this.#trackLabel(track, mediaKind),
			readyState: track.readyState,
			visibilityState: document.visibilityState,
			durationMs: !muted && mutedAt ? Date.now() - mutedAt : null,
		});
	}

	#addTrackMuteHandlers(track)
	{
		track.onmute = (event) =>
		{
			this.#logTrackMute(track, MediaKind.Camera, MediaLogEvent.CameraTrackMuted, true);
			this.#privateProperties.mediaMutedBySystem = false;
			this.disableVideo({ calledFrom: 'track.onmute', bySystem: true });
			this.disableAudio({ calledFrom: 'track.onmute', bySystem: true });
			this.#privateProperties.mediaMutedBySystem = true;
			this.#triggerEvents('MediaMutedBySystem', [true]);
		};

		track.onunmute = (event) =>
		{
			this.#logTrackMute(track, MediaKind.Camera, MediaLogEvent.CameraTrackUnmuted, false);
			if (this.#privateProperties.mediaMutedBySystem)
			{
				this.#privateProperties.mediaMutedBySystem = false;
				this.#triggerEvents('MediaMutedBySystem', [false]);
			}
			this.enableVideo({calledFrom: 'track.onunmute'});
			if (this.#privateProperties.needToEnableAudioAfterSystemMuted)
			{
				MediaLog.write({
					event: MediaLogEvent.MicSystemMute,
					kind: MediaKind.Microphone,
					source: MediaSource.System,
					level: MediaLogLevel.Info,
					restored: true,
					calledFrom: 'track.onunmute',
				});
				this.enableAudio();
			}
		};
	}

	getParticipants()
	{
		return this.#privateProperties.remoteParticipants;
	}

	getState()
	{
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

	setLog(log, level)
	{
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

		// the media log has already mirrored its own records to the console
		if (Util.isConsoleLogsEnabled() && console && !this.#privateProperties.isDeliveringMediaLogRecord)
		{
			let a = ['Call API log [' + Util.getTimeForLog() + ']: '];
			console.warn.apply(this, a.concat(Array.prototype.slice.call(arguments)));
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

			if (this.#privateProperties.loggerCallback)
			{
				this.#privateProperties.loggerCallback();
			}
		}
	}

	#deliverMediaLogRecord(record)
	{
		this.#privateProperties.isDeliveringMediaLogRecord = true;
		try
		{
			this.setLog(record, record.level);
		}
		finally
		{
			this.#privateProperties.isDeliveringMediaLogRecord = false;
		}
	}

	#mediaKindName(mediaStreamKind)
	{
		switch (mediaStreamKind)
		{
			case MediaStreamsKinds.Camera:
				return MediaKind.Camera;
			case MediaStreamsKinds.Microphone:
				return MediaKind.Microphone;
			case MediaStreamsKinds.Screen:
				return MediaKind.Screen;
			case MediaStreamsKinds.ScreenAudio:
				return MediaKind.ScreenAudio;
			default:
				return String(mediaStreamKind);
		}
	}

	#publishFailedEvent(mediaStreamKind)
	{
		switch (mediaStreamKind)
		{
			case MediaStreamsKinds.Camera:
				return MediaLogEvent.CameraPublishFailed;
			case MediaStreamsKinds.Microphone:
				return MediaLogEvent.MicPublishFailed;
			default:
				return MediaLogEvent.ScreensharePublishFailed;
		}
	}

	#logPublishFailed(mediaStreamKind, phase, error = null, deferred = false)
	{
		MediaLog.write({
			event: this.#publishFailedEvent(mediaStreamKind),
			kind: this.#mediaKindName(mediaStreamKind),
			source: MediaSource.System,
			level: deferred ? MediaLogLevel.Info : MediaLogLevel.Error,
			phase,
			...(deferred ? { deferred: true } : {}),
			error: error ? MediaLog.describeError(error) : null,
		});
	}

	#autoQualityReason(currentQuality, previousQuality)
	{
		if (previousQuality === null || previousQuality === undefined || currentQuality === previousQuality)
		{
			return 'unchanged';
		}

		return currentQuality < previousQuality ? 'degraded' : 'improved';
	}

	#qualityName(quality)
	{
		const entry = Object.entries(STREAM_QUALITY).find(([, value]) => value === quality);

		return entry ? entry[0] : null;
	}

	#qualityHeight(quality)
	{
		const name = this.#qualityName(quality);

		return name ? LOCAL_STREAM_QUALITY_HEIGHT[name] ?? null : null;
	}

	#describeTrack(track)
	{
		return track ? MediaLog.describeDevice(track) : null;
	}

	// the label of a captured screen is a tab, window or document title: only its hash goes to the log
	#trackLabel(track, mediaKind)
	{
		const isScreen = mediaKind === MediaKind.Screen || mediaKind === MediaKind.ScreenAudio;

		return isScreen ? MediaLog.describeDeviceId(track.label) : track.label;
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

	setLoggerCallback(callback)
	{
		this.#privateProperties.loggerCallback = callback;
	}

	enableSilentLogging(enable)
	{
		this.#privateProperties.isloggingEnable = enable;
	}

	#processParticipants(participants: any, isReconnect: boolean): void
	{
		const participantsToProcess: any[] = Object.values(participants);
		const participantsToDelete: Set<number> = new Set(Object.keys(this.#privateProperties.remoteParticipants));

		participantsToProcess.forEach((participant) => {
			if (participantsToDelete.has(participant.userId))
			{
				participantsToDelete.delete(participant.userId);
			}
			this.setLog(`Adding an early connected participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
			this.#setRemoteParticipant(participant);
		});

		if (!isReconnect)
		{
			return;
		}

		for (const participantId: number of participantsToDelete)
		{
			const participant: Participant = this.#privateProperties.remoteParticipants[participantId];
			delete this.#privateProperties.remoteParticipants[participant.userId];

			participantsToDelete.delete(participant.userId);
			this.setLog(`Deleting a missing participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
			this.#triggerEvents('ParticipantLeaved', [participant]);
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

		this.#triggerEvents('MessageReceived', [message]);
	}

	// A SubscriptionFailed acts by the right of its sender: the server confirms who sent the message,
	// and the policy decides what that sender may ask for.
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
		const sender = resolveRoomSender(message.senderUserId, { ownUserId, participants: remoteParticipants });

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

	// Do we publish this source at all - the question every caller of republishTrack has to answer
	// before asking for one, because a republication of a source we are silent on starts with a
	// capture of it. Two independent answers, because neither alone is enough: the publication record
	// survives the window where republishTrack has emptied the sender, and the sender is there from
	// the moment the track is handed to the peer connection, before the server confirms it.
	#isSourcePublished(mediaStreamKind): boolean
	{
		if (this.#hasTrackPublication(mediaStreamKind))
		{
			return true;
		}

		const senders = this.#getPublishingMediaServer()?.publisherPeerConnection?.getSenders?.() ?? [];

		return senders.some((sender) => sender.track?.source === mediaStreamKind);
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

	#setRemoteParticipant(participant: any): void
	{
		const userId = participant.userId;
		const previousParticipantState: Participant = this.#privateProperties.remoteParticipants[userId];
		const previousTrackSources = previousParticipantState?.tracks ? Object.keys(previousParticipantState.tracks) : [];
		const newTrackSources = [];
		const participantEvent = previousParticipantState
			? 'ParticipantStateUpdated'
			: 'ParticipantJoined';
		const remoteParticipant = new Participant(participant, STREAM_QUALITY.HIGH);
		remoteParticipant.setVideoWidth(previousParticipantState?.videoWidth);
		this.#privateProperties.remoteParticipants[userId] = remoteParticipant;

		if (userId in this.#privateProperties.participantsToUpdateTrackAvailability)
		{
			remoteParticipant.isLocalVideoMute = !this.#privateProperties.participantsToUpdateTrackAvailability[userId];
			delete this.#privateProperties.participantsToUpdateTrackAvailability[userId];
		}
		else if (previousParticipantState)
		{
			remoteParticipant.isLocalVideoMute = previousParticipantState.isLocalVideoMute;
		}

		this.#triggerEvents(participantEvent, [remoteParticipant]);

		if (participant.participantTracks)
		{
			Object.values(participant.participantTracks).forEach(track =>
			{
				newTrackSources.push(track.source);
				track.userId = userId
				this.#privateProperties.tracksDataFromSocket[track.sid] = track

				switch (track.source)
				{
					case MediaStreamsKinds.Camera:
						remoteParticipant.isMutedVideo = !!track.muted;
						remoteParticipant.videoEnabled = true;
						break;
					case MediaStreamsKinds.Microphone:
						remoteParticipant.isMutedAudio = !!track.muted;
						remoteParticipant.audioEnabled = true;
						break;
					case MediaStreamsKinds.Screen:
						remoteParticipant.screenSharingEnabled = true;
						break;
				}

				remoteParticipant.mediaServerId = track.mediaServerId;

				this.setLog(`A participant with id ${userId} (sid: ${remoteParticipant.sid}) has a track info with kind ${track.source} (sid: ${track.sid}, waiting for it`, LOG_LEVEL.INFO);

				const ontrackData = this.#privateProperties.ontrackData[track.sid];
				delete this.#privateProperties.ontrackData[track.sid];

				if (ontrackData)
				{
					this.#createRemoteTrack(track.sid, ontrackData);
				}
				else if (this.#needSubscribeToTrack(track, remoteParticipant, true))
				{
					this.#changeSubscriptionToTrack(track.sid, remoteParticipant.sid, true, remoteParticipant.mediaServerId);
					this.#addPendingSubscription(remoteParticipant, track);
				}
				else if (track.source === MediaStreamsKinds.Camera)
				{
					const remoteTrack = new Track(track.sid, track.source);
					remoteParticipant.addTrack(remoteTrack.source, remoteTrack);
					if (!remoteParticipant.isMutedVideo)
					{
						this.#triggerEvents('RemoteMediaAvailable', [participant, remoteTrack]);
					}
				}
			});
		}

		const removedSources = previousTrackSources.filter(source => !newTrackSources.includes(source));
		removedSources.forEach((source) => {
			const prevTrack = previousParticipantState.getTrack(source);
			this.#triggerEvents('RemoteMediaRemoved', [participant, prevTrack]);
		});

		if (this.#privateProperties.videoStreamSetupErrorList[userId])
		{
			const kindArray = [...this.#privateProperties.videoStreamSetupErrorList[userId]];
			delete this.#privateProperties.videoStreamSetupErrorList[userId];

			kindArray.forEach((kind) => {
				this.setMainStream(userId, kind);
			});
		}
	};

	#processTrack(data)
	{
		const participantId = data.userId;
		const participant = this.#privateProperties.remoteParticipants[participantId];
		const track = data.track;
		const trackId = track.sid;
		track.userId = participantId;

		this.setLog(`Got a track info with kind ${track.source} (sid: ${trackId}) for a participant with id ${participantId} (sid: ${participant.sid}), waiting for it`, LOG_LEVEL.INFO);
		setParticipantMediaState(participant, track.source, true);
		participant.mediaServerId = data.mediaServerId;

		const ontrackData = this.#privateProperties.ontrackData[trackId];
		delete this.#privateProperties.ontrackData[trackId];

		if (ontrackData)
		{
			this.#createRemoteTrack(trackId, ontrackData);
		}
		else if (this.#needSubscribeToTrack(track, participant))
		{
			this.#changeSubscriptionToTrack(track.sid, participant.sid, true, participant.mediaServerId);
			this.#addPendingSubscription(participant, track);
		}
		else if (track.source === MediaStreamsKinds.Camera)
		{
			const remoteTrack = new Track(trackId, track.source);
			participant.addTrack(remoteTrack.source, remoteTrack);
			this.#triggerEvents('RemoteMediaAvailable', [participant, remoteTrack]);
		}
	}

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

		// The kind of the arrived media comes from the signaling only: the Track that carries it lives
		// on while its media object is replaced, so its own source may already be stale.
		const { track: remoteTrack, detached } = attachRemoteMedia({
			tracks: participant.tracks,
			sid: trackId,
			source: trackData.source,
			mediaTrack: track,
		});

		detached.forEach(({ source: detachedSource, track: detachedTrack, reason }) => {
			// The stream of the detached media keeps its onremovetrack: without dropping the removing id
			// of the freed kind, a later removal of that stream would free the kind a second time.
			delete participant.streamRemovingId[detachedSource];
			setParticipantMediaState(participant, detachedSource, false);
			this.#logRemoteMediaCrossing({
				userId,
				sid: trackId,
				source: trackData.source,
				detachedSource,
				mediaTrackId: track.id,
				reason,
			});
			this.#triggerEvents('RemoteMediaRemoved', [participant, detachedTrack]);
		});

		if (remoteTrack.source === MediaStreamsKinds.Camera)
		{
			participant.isMutedVideo = trackMuted;
		}
		else if (remoteTrack.source === MediaStreamsKinds.Microphone)
		{
			participant.isMutedAudio = trackMuted;
			if (trackMuted)
			{
				this.setLog(`Trigger mute signal (${trackMuted}) for received audio from a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
				this.#triggerEvents('RemoteMediaMuted', [participant, remoteTrack]);
			}
		}

		if (this.#privateProperties.pendingSubscriptions[userId]?.[trackId]?.timeout)
		{
			clearTimeout(this.#privateProperties.pendingSubscriptions[userId][trackId].timeout);
			delete this.#privateProperties.pendingSubscriptions[userId][trackId];
		}

		if (remoteTrack.source === MediaStreamsKinds.Screen || remoteTrack.source === MediaStreamsKinds.ScreenAudio)
		{
			MediaLog.write({
				event: MediaLogEvent.ScreenshareRemoteTrack,
				kind: this.#mediaKindName(remoteTrack.source),
				level: MediaLogLevel.Info,
				participantUserId: participant.userId,
				trackSid: trackId,
				muted: trackMuted,
			});
		}
		else
		{
			this.setLog(`Got an expected track with kind ${this.#mediaKindName(remoteTrack.source)} (sid: ${trackId}) for a participant with id ${participant.userId} (sid: ${participant.sid})`, LOG_LEVEL.INFO);
		}
		participant.addTrack(remoteTrack.source, remoteTrack);
		participant.deleteFailedSubscription(remoteTrack.source);
		if (remoteTrack.source !== MediaStreamsKinds.Camera || !participant.isMutedVideo)
		{
			this.#triggerEvents('RemoteMediaAdded', [participant, remoteTrack]);
		}

		if (remoteTrack.source === MediaStreamsKinds.Camera)
		{
			const quality = this.#calculateVideoQualityForUser(userId, remoteTrack.source);
			this.#setStreamQualityFoParticipant(participant, quality);
		}

		const streamRemovingId = Util.getUuidv4();
		participant.streamRemovingId[remoteTrack.source] = streamRemovingId;

		ontrackData.streams[0].onremovetrack = () => {
			// we need to check if a participant is still exists
			// otherwise tracks were deleted when participant left room
			const participant = this.#privateProperties.remoteParticipants[userId];
			if (participant)
			{
				if (participant.streamRemovingId[remoteTrack.source] === streamRemovingId)
				{
					this.setLog(`Track with kind ${track.source} (sid: ${track.id}) for a participant with id ${userId} (sid: ${participant.sid || 'unknown'}) was removed from peer connection`, LOG_LEVEL.WARNING);
					delete participant.streamRemovingId[remoteTrack.source];
					releaseRemoteMedia({ tracks: participant.tracks, source: remoteTrack.source });
					this.#triggerEvents('RemoteMediaRemoved', [participant, remoteTrack]);
				}
			}
			else
			{
				this.setLog(`Track with kind ${track.source} (sid: ${track.id}) was removed from a disconnected participant with id ${userId} (sid: unknown) before it was removed from peer connection`, LOG_LEVEL.WARNING);
			}
		};
	}

	// mediaTrackId joins this record with the renderer roles of the participant card, so a crossing
	// can be followed from the signaling down to what the card was given.
	#logRemoteMediaCrossing({ userId, sid, source, detachedSource, mediaTrackId, reason })
	{
		// One channel: Util.sendLog hands the record to the media log, which delivers it to the
		// CallApi sink; the level is taken from the payload.
		Util.sendLog({
			description: 'remote media source crossed',
			level: LOG_LEVEL.WARNING,
			userId,
			sid,
			source,
			detachedSource,
			mediaTrackId,
			reason,
		});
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

	#trackMutedHandler(data)
	{
		const trackId = data.track.shortId;
		const isMuted = data.muted;
		this.setLog(`Got socket message "trackMuted" - trackId: ${trackId}, muted: ${isMuted}`);

		if (data.track.publisher == this.#privateProperties.userId)
		{
			const track = this.#getLocalTrackBySid(trackId);
			if (track)
			{
				if (track.source === MediaStreamsKinds.Camera)
				{
					this.setLog(`Got mute self video signal (${isMuted}) - trackId: ${trackId}`, LOG_LEVEL.INFO);

					if (!isMuted && track.muted && !this.#privateProperties.mediaMutedBySystem)
					{
						this.#triggerEvents('PublishSucceed', [track.source]);
					}
					else if (!this.#privateProperties.mediaMutedBySystem)
					{
						this.#triggerEvents('PublishPaused', [track.source]);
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
				else if (track.source === MediaStreamsKinds.Microphone)
				{
					if (data?.muted && !Hardware.isMicrophoneMuted)
					{
						// Server reports the mic muted while the local intent is unmuted - log the mismatch;
						// the actual unmute is applied below by draining the queue (enableAudio unpauses)
						this.setLog(`Microphone mute state mismatch: server muted, local intent unmuted (trackId: ${trackId})`, LOG_LEVEL.WARNING);
					}
					else
					{
						this.#triggerEvents('PublishPaused', [track.source, data.muted]);
					}

					if (this.#privateProperties.audioQueue !== AUDIO_QUEUE.INITIAL)
					{
						this.#processAudioQueue();
					}
				}
			}
			else
			{
				this.setLog(`Mute self signal (${isMuted}) getting failed - trackId: ${trackId}`, LOG_LEVEL.WARNING);
			}

			return;
		}

		const participant = this.#privateProperties.remoteParticipants[data.track.publisher];
		if (!participant)
		{
			this.setLog(`Got mute signal (${isMuted}) for a non-existent participant with id ${data.track.publisher}`, LOG_LEVEL.WARNING);

			return;
		}

		const track = Object.values(participant.tracks)?.find((track) => track?.id === trackId);
		const awaitedTrack = this.#privateProperties.tracksDataFromSocket[trackId];

		if (awaitedTrack)
		{
			awaitedTrack.muted = isMuted;

			if (awaitedTrack.source === MediaStreamsKinds.Camera)
			{
				participant.isMutedVideo = isMuted;
			}
			else if (awaitedTrack.source === MediaStreamsKinds.Microphone)
			{
				participant.isMutedAudio = isMuted;
			}
		}

		if (awaitedTrack && !track)
		{
			if (
				awaitedTrack.source === MediaStreamsKinds.Microphone
				&& !this.#privateProperties.pendingSubscriptions?.[participant.userId]?.[trackId]
				&& !isMuted
			)
			{
				this.#changeSubscriptionToTrack(trackId, participant.sid, true, participant.mediaServerId);
				this.#addPendingSubscription(participant, awaitedTrack);
			}

			this.setLog(`Got mute signal (${isMuted}) for a non-received track with id ${trackId}`, LOG_LEVEL.WARNING);
			this.#triggerEvents('AwaitedRemoteMediaMuted', [participant, awaitedTrack]);

			return;
		}

		if (!track)
		{
			this.setLog(`Got mute signal (${isMuted}) for a non-existent track with id ${trackId}`, LOG_LEVEL.WARNING);

			return;
		}

		if (track.source === MediaStreamsKinds.Microphone)
		{
			this.#microphoneMuteUnmuteHandler({ track, isMuted, participant });
			this.setLog(`Got mute signal (${isMuted}) for audio from a participant with id ${participant.userId} (sid: ${participant.sid})`);
		}
		else if (track.source === MediaStreamsKinds.Camera)
		{
			this.#cameraMuteUnmuteHandler({ track, isMuted, participant });
			this.setLog(`Got mute signal (${isMuted}) for video from a participant with id ${participant.userId} (sid: ${participant.sid})`);
		}
	}

	#microphoneMuteUnmuteHandler(options)
	{
		options.participant.isMutedAudio = options.isMuted;

		const eventName = options.isMuted
			? 'RemoteMediaMuted'
			: 'RemoteMediaUnmuted';

		this.#triggerEvents(eventName, [options.participant, options.track]);
	}

	#cameraMuteUnmuteHandler(options)
	{
		this.setLog(`Camera muting was changed (${options?.isMuted}) - trackSid: ${options?.track?.sid}, participantUserId: ${options?.participant?.userId}, trackSource: ${options?.track?.source}`, LOG_LEVEL.INFO);

		options.participant.isMutedVideo = options.isMuted;

		if (options.track.subscribed)
		{
			const eventName = options.isMuted
				? 'RemoteMediaRemoved'
				: 'RemoteMediaAdded';
			this.#triggerEvents(eventName, [options.participant, options.track]);
			return;
		}

		if (this.#privateProperties.tracksDataFromSocket[options.track.sid])
		{
			this.#privateProperties.tracksDataFromSocket[options.track.sid].muted = options.isMuted;
		}

		const eventName = options.isMuted
			? 'RemoteMediaUnavailable'
			: 'RemoteMediaAvailable';
		this.#triggerEvents(eventName, [options.participant, options.track]);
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
		else
		{
			this.#logRemoteMediaCommand(data, MediaSource.RemoteAdmin, MediaReason.AdminPersonal);
		}

		this.#triggerEvents('ParticipantMuted', [data]);
	}

	#logRemoteMediaCommand(data, source, reason)
	{
		const events = [
			[MediaLogEvent.MicRemoteMuteReceived, MediaKind.Microphone],
			[MediaLogEvent.CameraRemoteCommand, MediaKind.Camera],
			[MediaLogEvent.ScreenshareRemoteMutedByAdmin, MediaKind.Screen],
		][data?.track?.type];
		if (!events)
		{
			return;
		}

		MediaLog.write({
			event: events[0],
			kind: events[1],
			source,
			level: MediaLogLevel.Info,
			reason,
			fromUserId: data.fromUserId,
			muted: data.track.muted,
		});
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
				this.#triggerEvents('YouMuteAllParticipants', [data]);
			}
		}
		else
		{
			const isRoomSettings = data.reason === 'settings';
			this.#logRemoteMediaCommand(
				data,
				isRoomSettings ? MediaSource.RoomSettings : MediaSource.RemoteAll,
				isRoomSettings ? MediaReason.RoomSettings : MediaReason.AdminAll,
			);

			if (data?.track.type === 0)
			{
				this.#triggerEvents('AllParticipantsAudioMuted', [data]);
			}
			else if (data.track.type === 1)
			{
				this.#triggerEvents('AllParticipantsVideoMuted', [data]);
			}
			else if (data.track.type === 2)
			{
				this.#triggerEvents('AllParticipantsScreenshareMuted', [data]);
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
						else if(data.track.type === 2)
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

	#subscriptionResponseHandler({ trackSid, err }: { trackSid: string; err?: string }): void
	{
		this.setLog(`Got an error  from the media server during subscription to ${trackSid}: ${err || 'unknowError'}`, LOG_LEVEL.ERROR);

		const trackData = this.#privateProperties.tracksDataFromSocket[trackSid];
		delete this.#privateProperties.tracksDataFromSocket[trackSid];

		if (!trackData)
		{
			return;
		}

		const participant = this.#privateProperties.remoteParticipants[trackData.userId];
		if (!participant)
		{
			return;
		}

		const remoteTrack = Object.values(participant.tracks).find((track) => track.id === trackSid);
		if (!remoteTrack)
		{
			return;
		}

		this.#triggerEvents('RemoteMediaRemoved', [participant, remoteTrack]);
	}

	#trackPublicationErrorHandler(data: { trackSid?: string; err?: string; reason?: string }): void
	{
		const trackSid = data.trackSid;
		const error = data.err;
		const reason = data.reason;

		const message = `Got trackPublicationError for track ${trackSid}: ${error} (${reason})`;
		this.setLog(message, LOG_LEVEL.WARNING);
		console.warn(message);

		if (!trackSid)
		{
			this.setLog(`trackPublicationError has no trackSid`, LOG_LEVEL.ERROR);
			return;
		}

		const localTrack = this.#getLocalTrackBySid(trackSid);

		if (localTrack)
		{
			this.onPublishFailed(localTrack.source);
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
			MediaLog.write({
				event: MediaLogEvent.MicPermissionChanged,
				kind: MediaKind.Microphone,
				source: MediaSource.Permission,
				level: MediaLogLevel.Info,
				role: data.role,
				fromUserId: data.fromUserId,
				allowed: data.permissions?.audio ?? null,
			});
			Util.setCurrentUserRole(data.role);
			this.#setUserPermissions(data.permissions);
			this.#triggerEvents('UserRoleChanged', [data]);
		}
	}

	#userPermissionsChanged(data)
	{
		if (!Util.isUserControlFeatureEnabled())
		{
			return;
		}
		MediaLog.write({
			event: MediaLogEvent.MicPermissionChanged,
			kind: MediaKind.Microphone,
			source: MediaSource.Permission,
			level: MediaLogLevel.Info,
			allowed: data.allow,
			fromUserId: data.fromUserId,
			toUserId: data.toUserId,
		});
		if (data.allow === true && Util.isRegularUser(Util.getCurrentUserRole()))
		{
			let permissions = Util.getUserPermissions();

			permissions.audio = data.allow;
			permissions.video = data.allow;
			permissions.screen_share = data.allow;

			Util.setUserPermissions(permissions);
		}

		this.#triggerEvents('UserPermissionsChanged', [data]);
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

		this.#triggerEvents('RoomSettingsChanged', [data]);
	}

	#sendSignal(signal, mediaServerId = null)
	{
		if (this.#privateProperties.socketConnection?.readyState === 1)
		{
			if (this.#privateProperties.roomType === RoomType.Small)
			{
				this.#privateProperties.socketConnection.send(JSON.stringify(signal));
			}
			else if (this.#privateProperties.roomType === RoomType.Large)
			{
				const data = {
					event: signal,
				};
				if (mediaServerId)
				{
					data.mediaServerId = mediaServerId;
				}
				this.#privateProperties.socketConnection.send(JSON.stringify(data));
			}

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

		if (this.#privateProperties.socketConnection?.readyState === 1)
		{
			this.#sendSignal({
				leave: {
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
	isLocalVideoMute = true;
	streamRemovingId = {};

	constructor(participant, cameraStreamQuality)
	{
		this.name = participant?.name || '';
		this.image = participant?.image || '';
		this.userId = participant?.userId || '';
		this.sid = participant?.sid || '';
		this.mediaServerId = null;
		this.videoEnabled = participant?.videoEnabled || false;
		this.audioEnabled = participant?.audioEnabled || false;
		this.screenSharingEnabled = participant?.screenSharingEnabled || false;
		this.isSpeaking = participant?.isSpeaking || false;
		this.isHandRaised = participant?.isHandRaised || false;
		this.cameraStreamQuality = cameraStreamQuality || STREAM_QUALITY.HIGH;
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

	setStreamQuality(quality)
	{
		if (this.tracks?.[MediaStreamsKinds.Camera] && this.tracks?.[MediaStreamsKinds.Camera]?.subscribed && !(this.cameraStreamQuality === quality || this.videoPaused))
		{
			this.cameraStreamQuality = quality;
			this.tracks[MediaStreamsKinds.Camera].track.currentVideoQuality = quality;
			return true;
		}

		return false;
	}

	setVideoWidth(videoWidth)
	{
		if (videoWidth)
		{
			this.videoWidth = videoWidth;
		}
	}

	// A signal that carries no sid says nothing about the participant, so it leaves the known one alone.
	updateSid(sid)
	{
		if (!sid)
		{
			return;
		}

		this.sid = sid;
	}
}

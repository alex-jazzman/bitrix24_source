/**
 * Bitrix Im
 * Conference application
 *
 * @package bitrix
 * @subpackage mobile
 * @copyright 2001-2021 Bitrix
 */

// call
import { Loc, Reflection, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import 'main.date';
import 'promise';
import 'ui.buttons';
import { Center as NotificationCenter } from 'ui.notification';
import { Notifier } from 'ui.notification-manager';
import 'ui.progressround';
import 'ui.viewer';
import { VueVendorV2 } from 'ui.vue';
import { VuexBuilder } from 'ui.vue.vuex';

import 'im.application.launch';
import { EventType } from 'im.const';
import { Controller } from 'im.controller';
import 'im.debug';
import { Clipboard } from 'im.lib.clipboard';
import { Cookie } from 'im.lib.cookie';
import { LocalStorage } from 'im.lib.localstorage';
import { Logger } from 'im.lib.logger';
import { Utils } from 'im.lib.utils';
import { ImCallPullHandler } from 'im.provider.pull';
import { DesktopApi } from 'im.v2.lib.desktop-api';
import { Utils as ImUtils } from 'im.v2.lib.utils';
import { PullClient } from 'pull.client';

import { ConferenceChannel } from 'call.application.conference-channel';
import 'call.legacy.component.conference.conference-public';
import {
	ConferenceErrorCode,
	ConferenceRightPanelMode as RightPanelMode,
	ParticipantTrackType,
	RenameOutcome,
	classifyRenameFailure,
} from 'call.const';
import * as Call from 'call.core';
import { ViewEvent, ViewLayout, ViewUiState } from 'call.mapping';
import {
	BackgroundPublication,
	canPublishProcessedVideo,
	Util,
	Hardware,
	ParticipantsPermissionPopup,
	LayoutService,
	NotificationService,
	HangupOptionsUiService,
	ButtonStateService,
	PictureInPictureService,
	ReactionsUiService,
	RecordingUiService,
	CopilotUiService,
	CopilotPopup,
	CallAI,
	FeedbackUiService,
	FloatingWindowService,
	ReconnectSeriesReporter,
	CALL_ALREADY_FINISHED_EVENT,
	CameraBlockCause,
	CameraRefusalReason,
	CameraRefusalSource,
	writeCameraRefusal,
} from 'call.core';
import { Analytics, shouldSendToggleMicrophone } from 'call.lib.analytics';
import { CallTokenManager } from 'call.lib.call-token-manager';
import { MediaKind, MediaLog, MediaLogEvent, MediaLogLevel, MediaReason, MediaSource } from 'call.lib.media-log';
import { CallLogContextRegistry, CallSettingsManager } from 'call.lib.settings-manager';
import { ConferenceModel, CallModel } from 'call.model';

import { CallRestClient } from './utils/restclient';

import './css/view.css';

/**
 * A rename that gets no answer stops holding the queue after this. The REST transport sets
 * `xhr.timeout = 0` (rest.client.js), so a hung request settles neither way, and without a
 * ceiling every later rename would wait for it forever.
 */
const RENAME_REQUEST_TIMEOUT_MS = 15000;

const RENAME_ANSWER_LATE = Symbol('rename answer late');

// The join helper raises CALL_ALREADY_FINISHED_EVENT for a closed room, and the call controller of the page,
// if there is one, answers it with the balloon about the ended call. Listeners that belong to conferences are
// kept here, so that the call controller can be told apart from them.
const conferenceListeners = new WeakSet();

class ConferenceApplication
{
	/* region 01. Initialize */
	constructor(params = {})
	{
		this.inited = false;
		this.hardwareInited = false;
		this.dialogInited = false;
		this.initPromise = new BX.Promise();

		this.params = params;
		this.params.userId = this.params.userId ? parseInt(this.params.userId) : 0;
		this.params.siteId = this.params.siteId || '';
		this.params.chatId = this.params.chatId ? parseInt(this.params.chatId) : 0;
		this.params.dialogId = this.params.chatId ? `chat${this.params.chatId.toString()}` : '0';
		this.params.passwordRequired = Boolean(this.params.passwordRequired);
		this.params.isBroadcast = Boolean(this.params.isBroadcast);

		BX.Messenger.Lib.Logger.setConfig(params.loggerConfig);

		this.messagesQueue = [];

		this.template = null;
		this.rootNode = this.params.node || document.createElement('div');

		this.event = new VueVendorV2();
		this.callContainer = null;
		this.viewPort = null;
		this.preCall = null;
		this.currentCall = null;
		// Everything the effect says to the call and back: the effect reaching the participants,
		// a pipeline that failed, a machine that could not be measured in time, the numbers for
		// the call log. The same unit the call window runs - a conference carries the effect on
		// the same terms, and only the voice is this window's.
		this.backgroundPublication = new BackgroundPublication({
			getCall: () => this.currentCall,
			log: (...args) => Logger.warn('conference: background publication:', ...args),
			notify: (message) => this.notificationService?.showNotification(message),
		});
		// Calls where the user explicitly picked a microphone - hot-plug auto-switch must not override it.
		this.callsWithManualMicrophone = new WeakSet();
		this.callToken = this.params.callToken ?? null;
		this.videoStrategy = null;
		this.callDetails = {};
		this.showFeedback = true;
		this.callScheme = null;

		this.promotedToAdminTimeoutValue = 10 * 1000; // 10 sec
		this.promotedToAdminTimeout = null;

		this.featureConfig = {};
		(params.featureConfig || []).forEach((limit) => {
			this.featureConfig[limit.id] = limit;
		});

		this.localVideoStream = null;

		// save reconnect camera
		this.lastUsedCameraId = null;
		this.reconnectingCameraId = null;

		this.conferencePageTagInterval = null;

		this.#initHandlers();

		CallLogContextRegistry.registerProvider(this.#provideCallLogContext);
		conferenceListeners.add(this.#onCallAlreadyFinished);
		EventEmitter.subscribe(CALL_ALREADY_FINISHED_EVENT, this.#onCallAlreadyFinished);

		this.waitingForCallStatus = false;
		this.waitingForCallStatusTimeout = null;
		this.callEventReceived = false;

		this.commonRecord = this.#getDefaultCommonRecord();

		this.screenShareStartTime = null;
		// The end of a share can outlive the call that carried it, and by then this.currentCall is
		// either gone or already the next one.
		this.screenShareCallId = null;

		this.loopTimers = {};

		this.resizeObserver = new BX.ResizeObserver(() => {});

		if (DesktopApi.isDesktop())
		{
			ConferenceChannel.getInstance().setExecuter((callUuid) => {
				const currentCallUuid = this.params.alias;
				const hasView = Boolean(this.viewPort);

				const hasActiveCall = currentCallUuid === callUuid && hasView;
				if (hasActiveCall)
				{
					BXDesktopSystem.SetActiveTab();
				}

				return hasActiveCall;
			});
		}

		this.initDesktopEvents()
			.then(() => this.initAdditionalEvents())
			.then(() => this.initRestClient())
			.then(() => this.subscribePreCallChanges())
			.then(() => this.subscribeNotifierEvents())
			.then(() => this.initPullClient())
			.then(() => this.initCore())
			.then(() => this.setModelData())
			.then(() => this.initComponent())
			.then(() => this.initCallInterface())
			.then(() => this.initHardware())
			.then(() => this.initUserComplete())
			.catch((error) => {
				console.error('Init error', error);
			});
	}

	/**
	 * The identifier of the current user, the same one the rest of the client reads. `params.userId`
	 * does not answer it: a guest joins with a zero there and gets the real one only through
	 * `registerGuestUser`, which hands it to the controller and to the store.
	 */
	get userId()
	{
		return this.controller?.getUserId();
	}

	#startingCallLogContext = null;

	// A refusal of the balancer met by the join of the reconnection, kept until the terminal point of the
	// call shows it: the failure before Connected or the leave after it.
	#pendingServerRefusal = null;

	// Rooms the user has already been told are closed, by this window or by the call controller of the page.
	#closedRoomToldUuids = new Set();

	#onCallAlreadyFinished = (event) => {
		const { callUuid } = event.getData() || {};
		if (callUuid && this.#isCallControllerListening())
		{
			this.#closedRoomToldUuids.add(callUuid);
		}
	};

	// The page of a conference outside the desktop has no call controller, so the balloon is left to it only
	// when it is there to show it: of everyone listening to the event, only the call controller does.
	#isCallControllerListening()
	{
		const listeners = EventEmitter.getListeners(EventEmitter.GLOBAL_TARGET, CALL_ALREADY_FINISHED_EVENT);

		return [...listeners.keys()].some((listener) => !conferenceListeners.has(listener));
	}

	// One analytics event per reconnect series on each end of it; the engines limit reconnect events
	// differently, so the decision belongs here.
	#reconnectSeriesReporter = new ReconnectSeriesReporter({
		getCall: () => this.currentCall,
		getCallId: () => Util.getAnalyticsCallIdentifier(this.currentCall),
		getCallType: () => this.getCallType(),
		isVpnActive: () => this.#isVpnConnected(),
	});

	#reactionsUiService = new ReactionsUiService({
		getCall: () => this.currentCall,
		getViewPort: () => this.viewPort,
		getContainer: () => this.callContainer,
		getUserId: () => this.userId,
		log: (...args) => Logger.warn('conference: reactions:', ...args),
	});

	// Not limited by the local feature flag: a participant who cannot send still sees reactions.
	#onCallUserReaction = (e) => {
		this.viewPort?.showReaction({
			senderId: e.senderId,
			reactionId: e.reactionId,
			userId: e.userId,
			firstName: e.firstName,
			lastName: e.lastName,
		});
	};

	// Live snapshot for accident log records; chatId is known before the call is created
	#provideCallLogContext = () => {
		const call = this.currentCall;
		const startingContext = this.#startingCallLogContext;

		// A mid-join to a different room must win over a call still lingering in currentCall
		if (Type.isStringFilled(startingContext?.roomId) && call?.uuid !== startingContext.roomId)
		{
			return startingContext;
		}

		if (call)
		{
			return {
				roomId: Type.isStringFilled(call.uuid) ? call.uuid : undefined,
				callId: this.#toCallLogNumber(call.id),
				chatId: this.#toCallLogNumber(this.params.chatId),
			};
		}

		// Before the call is bound, keep the ids known from join arguments; chatId is always known
		return startingContext ?? {
			chatId: this.#toCallLogNumber(this.params.chatId),
		};
	};

	#toCallLogNumber(value)
	{
		const numericValue = Number(value);

		return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : undefined;
	}

	#beginStartingCallLogContext(context)
	{
		this.#startingCallLogContext = context;

		return context;
	}

	#endStartingCallLogContext(context)
	{
		if (this.#startingCallLogContext === context)
		{
			this.#startingCallLogContext = null;
		}
	}

	#initHandlers()
	{
		this.#initCallHandlers();
		this.#initAuxHandlers();
	}

	#initCallHandlers()
	{
		this.onCallUserInvitedHandler = this.onCallUserInvited.bind(this);
		this.onCallUserJoinedHandler = this.onCallUserJoined.bind(this);
		this.onCallDestroyHandler = this.onCallDestroy.bind(this);
		this.onCallUserStateChangedHandler = this.onCallUserStateChanged.bind(this);
		this.onCallUserMicrophoneStateHandler = this.onCallUserMicrophoneState.bind(this);
		this.onCallUserCameraStateHandler = this.onCallUserCameraState.bind(this);
		this.onNeedResetMediaDevicesStateHandler = this.onNeedResetMediaDevicesState.bind(this);
		this.onCallUserVideoPausedHandler = this.onCallUserVideoPaused.bind(this);
		this.onCallLocalMediaReceivedHandler = this.#onCallLocalMediaReceived.bind(this);
		this.onCallLocalMediaStoppedHandler = this.onCallLocalMediaStopped.bind(this);
		this.onCallRemoteMediaReceivedHandler = this.onCallRemoteMediaReceived.bind(this);
		this.onCallRemoteMediaStoppedHandler = this.onCallRemoteMediaStopped.bind(this);
		this.onCallRemoteMediaAvailableHandler = this.onCallRemoteMediaAvailable.bind(this);
		this.onCallRemoteMediaUnavailableHandler = this.onCallRemoteMediaUnavailable.bind(this);
		this.onCallUserVoiceStartedHandler = this.onCallUserVoiceStarted.bind(this);
		this.onCallUserVoiceStoppedHandler = this.onCallUserVoiceStopped.bind(this);
		this.onUserStatsReceivedHandler = this.onUserStatsReceived.bind(this);
		this.onCallUserScreenStateHandler = this.onCallUserScreenState.bind(this);
		this.onCallUserCommonRecordStateHandler = this.#onCallUserCommonRecordState.bind(this);
		this.onCloudRecordStatusChangedHandler = this.onCloudRecordStatusChanged.bind(this);
		this.onCallUserFloorRequestHandler = this.onCallUserFloorRequest.bind(this);
		this.onMicrophoneLevelHandler = this.onMicrophoneLevel.bind(this);
		this.onCallFailureHandler = this.#onCallFailure.bind(this);
	}

	#initAuxHandlers()
	{
		this._onCallJoinHandler = this.onCallJoin.bind(this);
		this.onCallLeaveHandler = this.onCallLeave.bind(this);
		this.onReconnectingHandler = this.onReconnecting.bind(this);
		this.onReconnectedHandler = this.onReconnected.bind(this);
		this.onReconnectingFailedHandler = this.onReconnectingFailed.bind(this);
		this.onReconnectSeriesOutcomeHandler = this.onReconnectSeriesOutcome.bind(this);
		this._onParticipantReconnectingHandler = this._onParticipantReconnecting.bind(this);
		this._onParticipantReconnectedHandler = this._onParticipantReconnected.bind(this);
		this.onUpdateLastUsedCameraIdHandler = this.onUpdateLastUsedCameraId.bind(this);
		this.onCallConnectionQualityChangedHandler = this.onCallConnectionQualityChanged.bind(this);
		this.onCallQoSStateChangedHandler = this.onCallQoSStateChanged.bind(this);
		this.onCallQoSNotifyRequestedHandler = this.onCallQoSNotifyRequested.bind(this);
		// QoS 'bad' notification anti-spam for the local-resolver (no server notify) path,
		// mirroring the main CallController: min 60 s between notifications, max 3 per call.
		this._qosNotifyMinIntervalMs = 60000;
		this._qosNotifyMaxPerCall = 3;
		this._qosNotifyLastTs = 0;
		this._qosNotifyCount = 0;
		this.onCallToggleRemoteParticipantVideoHandler = this.onCallToggleRemoteParticipantVideo.bind(this);
		this._onGetUserMediaEndedHandler = this.updateMediaDevices.bind(this);
		this._onGetUserMediaFailedHandler = this.onGetUserMediaFailed.bind(this);
		this._onSwitchTrackRecordStatusHandler = this.onUpdateCallCopilotState.bind(this);
		this.onCameraPublishingHandler = this.onCameraPublishing.bind(this);
		this.onMicrophonePublishingdHandler = this.onMicrophonePublishingd.bind(this);
		this._onTurnOnCameraHandler = this.onTurnOnCamera.bind(this);
		this._onAllParticipantsAudioMutedHandler = this.onAllParticipantsAudioMuted.bind(this);
		this._onAllParticipantsVideoMutedHandler = this.onAllParticipantsVideoMuted.bind(this);
		this._onAllParticipantsScreenshareHandler = this.onAllParticipantsScreenshareMuted.bind(this);
		this.onRoomSettingsChangedHandler = this.onRoomSettingsChanged.bind(this);
		this.onUserPermissionsChangedHandler = this.onUserPermissionsChanged.bind(this);
		this.onUserRoleChangedHandler = this.onUserRoleChanged.bind(this);
		this._onYouMuteAllParticipantsHandler = this.onYouMuteAllParticipants.bind(this);
		this.onInputFocusHandler = this.onInputFocus.bind(this);
		this.onInputBlurHandler = this.onInputBlur.bind(this);
		this.onPreCallDestroyHandler = this.onPreCallDestroy.bind(this);
		this.onPreCallUserStateChangedHandler = this.updatePreCallCounter.bind(this);
	}

	#onCallLocalMediaReceived(e)
	{
		if (this.viewPort)
		{
			const flipVideo = e.tag === 'main' || e.mediaRenderer ? Call.Hardware.enableMirroring : false;

			this.viewPort.setLocalStream(e);
			this.viewPort.flipLocalVideo(flipVideo);
			this.#syncScreenSharingState();

			if (!this.currentCall.callFromMobile && !this.isViewerMode())
			{
				this.checkAvailableCamera();
				this.checkAvailableMicrophone();
			}
		}

		if (this.currentCall && Call.Hardware.isCameraOn && e.tag === 'main' && e.stream.getVideoTracks().length === 0)
		{
			Call.Hardware.setIsCameraOn({
				isCameraOn: false,
				trace: { source: MediaSource.System, reason: MediaReason.EmptyLocalStream },
			});
		}
	}

	#onCallUserCommonRecordState(e)
	{
		if (this.#canCloudRecord())
		{
			return;
		}

		this.commonRecord.state = e.commonRecordState.state;
		this.commonRecord.initiatorId = e.commonRecordState.userId;

		if (Util.isCommonRecordStateInactive(e.commonRecordState.state))
		{
			this.commonRecord.info = null;
			this.commonRecord.initiatorId = null;
		}
		else
		{
			this.commonRecord.info = e.commonRecordState;
		}

		this.recordingUiService?.handleCommonRecordState({
			state: e.commonRecordState.state,
			initiatorId: e.commonRecordState.userId,
			currentUserId: this.userId,
			commonRecordState: e.commonRecordState,
			callId: this.currentCall.uuid,
			callType: Analytics.AnalyticsType.videoconf,
		});

		if (this.#canLocalRecord() && e.userId === this.userId)
		{
			if (
				e.commonRecordState.state === Call.CallCommonRecordState.Started
				&& e.commonRecordState.userId === this.userId
			)
			{
				this.recordingUiService?.handleLocalRecordStart({
					callId: this.currentCall.uuid,
					desktopCallId: Call.Util.getCallIdentifier(this.currentCall),
					callType: Analytics.AnalyticsType.videoconf,
					callApiId: this.currentCall.id,
					callUuid: this.currentCall.uuid,
					dialogId: this.params.dialogId,
					dialogName: this.params.conferenceTitle,
					formatRecordDate: this.params.formatRecordDate || 'd.m.Y',
					recordType: this.commonRecord.type,
					isMicrophoneMuted: Call.Hardware.isMicrophoneMuted,
					// The conference lives in a window of its own, and the client puts no id into it.
					windowId: window.bxdWindowId || window.document.title,
				});
			}
			else if (e.commonRecordState.state === Call.CallCommonRecordState.Stopped)
			{
				this.#stopCommonRecord();
			}
		}
	}

	#onCallFailure(e)
	{
		const refusal = this.#takeServerRefusal(e?.call ?? this.currentCall);
		if (refusal && this.#showServerRefusal(refusal) === 'roomClosed')
		{
			this.#endCallOnClosedRoom();

			return;
		}

		this.viewPort?.notifyConnectionLost();

		if (!refusal)
		{
			const errorCode = e.code || e.name || e.error;
			this.notificationService?.handleCallFailure({ errorCode, isHttps: true, viewPort: this.viewPort });
		}

		this.#destroyFailedCall();
	}

	#destroyFailedCall()
	{
		this.autoCloseCallView = false;

		if (this.currentCall)
		{
			// Above removeCallEvents(): this branch destroys the call itself, so neither onLeave nor
			// onDestroy reaches the conference afterwards.
			this.#reconnectSeriesReporter.reportCallLost();

			this.removeCallEvents();
			this.removeVideoStrategy();
			this.currentCall.destroy();
			this.currentCall = null;
		}

		// the call is already destroyed, so no engine is left to write the change of the microphone
		MediaLog.write({
			event: MediaLogEvent.MicForcedReset,
			kind: MediaKind.Microphone,
			source: MediaSource.System,
			reason: MediaReason.ConnectionLost,
			level: MediaLogLevel.Warning,
			requested: true,
			cameraOffToo: false,
			microphoneMuted: Call.Hardware.isMicrophoneMuted,
		});
		Call.Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: false,
			trace: { source: MediaSource.System, reason: MediaReason.ConnectionLost },
		});
	}

	#rememberServerRefusal(e)
	{
		const code = e?.error?.code;
		const kind = Call.classifyServerRefusal(code);
		const wasConnected = e?.error?.wasConnected;
		if (!kind || !Type.isBoolean(wasConnected))
		{
			return;
		}

		this.#pendingServerRefusal = {
			callId: Util.getCallIdentifier(e.call),
			kind,
			wasConnected,
			isLegacy: Call.isLegacyRefusalCode(code),
		};
	}

	#takeServerRefusal(call)
	{
		const refusal = this.#pendingServerRefusal;
		this.#pendingServerRefusal = null;

		return refusal && refusal.callId === Util.getCallIdentifier(call) ? refusal : null;
	}

	/**
	 * @returns {'screen'|'roomClosed'}
	 */
	#showServerRefusal({ kind, wasConnected, isLegacy })
	{
		if (this.notificationService)
		{
			return this.notificationService.handleReconnectRefusal({
				kind,
				wasConnected,
				isLegacy,
				viewPort: this.viewPort,
			});
		}

		// No interface to show a screen in; a closed room still ends the call, the same rule as the service.
		return kind === Call.ServerRefusalKind.roomClosed && (wasConnected || !isLegacy) ? 'roomClosed' : 'screen';
	}

	/**
	 * The room is closed: the conference ends the way an ordinary leave ends it. The desktop window closes
	 * with anything it could show, so the balloon is left to the main window.
	 */
	#endCallOnClosedRoom(callUuid = this.currentCall?.uuid)
	{
		if (Utils.platform.isBitrixDesktop())
		{
			DesktopApi.emitToMainWindow(Call.CONFERENCE_ROOM_CLOSED_DESKTOP_EVENT, [callUuid]);
		}
		else
		{
			this.#showCallAlreadyFinishedToast(callUuid);
		}

		this.endCall();
	}

	#showCallAlreadyFinishedToast(callUuid)
	{
		if (callUuid)
		{
			if (this.#closedRoomToldUuids.has(callUuid))
			{
				return;
			}

			this.#closedRoomToldUuids.add(callUuid);
		}

		NotificationCenter.notify({
			content: Text.encode(Loc.getMessage('CALL_ALREADY_FINISHED_NOTIFICATION')),
			position: 'top-right',
			autoHideDelay: 5000,
			closeButton: true,
		});
	}

	/* region 01. Initialize methods */
	initDesktopEvents()
	{
		if (!DesktopApi.isDesktop())
		{
			return Promise.resolve();
		}

		DesktopApi.subscribe('BXScreenMediaSharing', (id, title, x, y, width, height, app) => this.floatingWindowService?.showScreenShareWindow({ title, x, y, width, height, app }));
		DesktopApi.subscribe('bxImUpdateCounterMessage', (counter) => {
			if (!this.controller)
			{
				return false;
			}
			this.controller.getStore().commit('conference/common', { messageCount: counter });
		});
		DesktopApi.subscribe('BXVpnStatusChange', (status) => {
			if (status)
			{
				this.notificationService?.showVpnIsActiveNotification();
			}
		});

		EventEmitter.subscribe(EventType.textarea.focus, this.onInputFocusHandler);
		EventEmitter.subscribe(EventType.textarea.blur, this.onInputBlurHandler);
		EventEmitter.subscribe(EventType.conference.userRenameFocus, this.onInputFocusHandler);
		EventEmitter.subscribe(EventType.conference.userRenameBlur, this.onInputBlurHandler);

		return Promise.resolve();
	}

	initAdditionalEvents()
	{
		// The effect is chosen in the gallery and has to reach the participants of this conference.
		// Here rather than among the desktop events: a conference in a browser is where the web
		// effect is used at all.
		this.backgroundPublication.attach();
		// and the item is offered only while this call is able to carry a composed track
		Hardware.setProcessedVideoCarrierCheck(() => canPublishProcessedVideo(this.currentCall));

		// todo: fix it during refactoring
		window.addEventListener('focus', () => this.onWindowFocus());
		window.addEventListener('blur', () => this.onWindowBlur());
		document.body.addEventListener('click', (evt) => this.onDocumentBodyClick(evt));

		return Promise.resolve();
	}

	initRestClient()
	{
		this.restClient = new CallRestClient({ endpoint: `${this.getHost()}/rest` });
		this.restClient.setConfId(this.params.conferenceId);

		return Promise.resolve();
	}

	subscribePreCallChanges()
	{
		BX.addCustomEvent(window, 'CallEvents::callCreated', this.onCallCreated.bind(this));
	}

	subscribeNotifierEvents()
	{
		Notifier.subscribe('click', (event) => {
			const { id } = event.getData();
			if (id.startsWith('im-videconf'))
			{
				this.toggleChat();
			}
		});
	}

	initPullClient()
	{
		if (!this.params.isIntranetOrExtranet)
		{
			this.pullClient = new PullClient({
				serverEnabled: true,
				userId: this.params.userId,
				siteId: this.params.siteId,
				restClient: this.restClient,
				skipStorageInit: true,
				configTimestamp: 0,
				skipCheckRevision: true,
				getPublicListMethod: 'call.channel.public.list',
			});

			return Promise.resolve();
		}
		this.pullClient = BX.PULL;

		return this.pullClient.start().then(() => {
			return Promise.resolve();
		});
	}

	initCore()
	{
		this.controller = new Controller({
			host: this.getHost(),
			siteId: this.params.siteId,
			userId: this.params.userId,
			languageId: this.params.language,
			pull: { client: this.pullClient },
			rest: { client: this.restClient },
			vuexBuilder: {
				database: !Utils.browser.isIe(),
				databaseName: 'imol/call',
				databaseType: VuexBuilder.DatabaseType.localStorage,
				models: [ConferenceModel.create(), CallModel.create()],
			},
		});

		window.BX.Messenger.Application.Core = {
			controller: this.controller,
		};

		return new Promise((resolve, reject) => {
			this.controller.ready().then(() => {
				resolve();
			});
		});
	}

	setModelData()
	{
		this.controller.getStore().commit('application/set', {
			dialog: {
				chatId: this.getChatId(),
				dialogId: this.getDialogId(),
			},
			options: {
				darkBackground: true,
			},
		});

		// set presenters ID list
		const presentersIds = this.params.presenters.map((presenter) => presenter.id);
		this.controller.getStore().dispatch('conference/setBroadcastMode', { broadcastMode: this.params.isBroadcast });
		this.controller.getStore().dispatch('conference/setPresenters', { presenters: presentersIds });

		// set presenters info in users model
		this.params.presenters.forEach((presenter) => {
			this.controller.getStore().dispatch('users/set', presenter);
		});

		if (this.params.passwordRequired)
		{
			this.controller.getStore().commit('conference/common', {
				passChecked: false,
			});
		}

		if (this.params.conferenceTitle)
		{
			this.controller.getStore().dispatch('conference/setConferenceTitle', {
				conferenceTitle: this.params.conferenceTitle,
			});
		}

		if (this.params.alias)
		{
			this.controller.getStore().commit('conference/setAlias', {
				alias: this.params.alias,
			});
		}

		return Promise.resolve();
	}

	initComponent()
	{
		if (this.getStartupErrorCode())
		{
			this.setError(this.getStartupErrorCode());
		}

		return new Promise((resolve, reject) => {
			this.controller
				.createVue(this, {
					el: this.rootNode,
					data: () => {
						return {
							dialogId: this.getDialogId(),
						};
					},
					template: '<bx-im-component-conference-public :dialogId="dialogId"/>',
				})
				.then((vue) => {
					this.template = vue;
					resolve();
				})
				.catch((error) => reject(error));
		});
	}

	async initCallInterface()
	{
		try
		{
			this.callContainer = document.getElementById('bx-im-component-call-container');

			let hiddenButtons = ['camera', 'microphone', 'document'];
			if (this.isViewerMode())
			{
				hiddenButtons = ['screen', 'record', 'floorRequest', 'document'];
			}

			if (!this.params.isIntranetOrExtranet)
			{
				hiddenButtons.push('record');
			}

			if (!Util.isConferenceChatEnabled())
			{
				hiddenButtons.push('chat');
			}

			// the view is built before the call exists: the button follows the flag until the call can tell more
			const reactionsViewOptions = this.#reactionsUiService.getViewOptions();
			const [{ View: LegacyView, LegacyCallViewAdapter }] = await Promise.all([
				BX.Runtime.loadExtension('call.view'),
				this.#reactionsUiService.loadExtension(),
			]);
			this.viewPort = new LegacyCallViewAdapter(
				new LegacyView({
					...reactionsViewOptions,
					container: this.callContainer,
					showChatButtons: true,
					showUsersButton: true,
					showShareButton:
						this.getFeatureState('screenSharing') !== ConferenceApplication.FeatureState.Disabled,
					showRecordButton:
						this.getFeatureState('record') !== ConferenceApplication.FeatureState.Disabled,
					userLimit: Util.getUserLimit(),
					isIntranetOrExtranet: Boolean(this.params.isIntranetOrExtranet),
					language: this.params.language,
					layout: Utils.device.isMobile() ? ViewLayout.Mobile : ViewLayout.Centered,
					uiState: ViewUiState.Preparing,
					blockedButtons: ['camera', 'microphone', 'floorRequest', 'screen', 'copilot'],
					localUserState: Call.UserState.Idle,
					hiddenTopButtons:
						!this.isBroadcast() || this.getBroadcastPresenters().length > 1 ? [] : ['grid'],
					hiddenButtons,
					broadcastingMode: this.isBroadcast(),
					broadcastingPresenters: this.getBroadcastPresenters(),
					isCopilotFeaturesEnabled: false,
					isCopilotActive: false,
					isWindowFocus: this.layoutService?.isWindowFocus ?? true,
					isVideoconf: true,
				}),
			);

			this.viewPort.subscribe(ViewEvent.onButtonClick, this.onCallButtonClick.bind(this));
			this.viewPort.subscribe(ViewEvent.onReplaceCamera, (event) => {
				const cameraId = event.data.deviceId;
				if (this.reconnectingCameraId)
				{
					this.setReconnectingCameraId(null);
				}
				Call.Hardware.defaultCamera = cameraId;
				if (this.currentCall)
				{
					this.currentCall.setCameraId(cameraId);
				}
				else
				{
					this.template.$emit('cameraSelected', cameraId);
				}
			});
			this.viewPort.subscribe(ViewEvent.onReplaceMicrophone, (event) => {
				const microphoneId = event.data.deviceId;
				Call.Hardware.defaultMicrophone = microphoneId;
				if (this.viewPort)
				{
					this.viewPort.setMicrophoneId(microphoneId);
				}

				if (this.currentCall)
				{
					this.callsWithManualMicrophone.add(this.currentCall);
					this.currentCall.setMicrophoneId(microphoneId);
				}
				else
				{
					this.template.$emit('micSelected', event.data.deviceId);
				}
			});
			this.viewPort.subscribe(ViewEvent.onReplaceSpeaker, (event) => {
				Call.Hardware.defaultSpeaker = event.data.deviceId;
			});
			this.viewPort.subscribe(ViewEvent.onHasMainStream, (event) => {
				if (this.currentCall && this.currentCall.provider === Call.Provider.Bitrix)
				{
					this.currentCall.setMainStream(event.data);
				}
			});
			this.viewPort.subscribe(ViewEvent.onChangeNoiseSuppression, (event) => {
				Call.Hardware.switchNoiseSuppression(event.data.allowNoiseSuppression).catch((error) => {
					console.error('Noise suppression switch failed', error);
				});
			});
			this.viewPort.subscribe(ViewEvent.onChangeMicAutoParams, (event) => {
				Call.Hardware.enableMicAutoParameters = event.data.allowMicAutoParams;
			});
			this.viewPort.subscribe(ViewEvent.onChangeFaceImprove, (event) => {
				if (DesktopApi.isDesktop())
				{
					DesktopApi.setCameraSmoothingStatus(event.data.faceImproveEnabled);
				}
			});
			this.viewPort.subscribe(ViewEvent.onUserRename, (event) => {
				if (!this.isExternalUser())
				{
					return;
				}
				// Neither branch is awaited, so a rejection here would surface as an unhandled one.
				const renaming = Utils.device.isMobile()
					? this.renameGuestMobile(event.data.newName)
					: this.renameGuest(event.data.newName);

				renaming.catch((error) => Logger.error('guest rename failed', error));
			});
			this.viewPort.subscribe(ViewEvent.onUserPinned, (event) => {
				if (event.data.userId)
				{
					this.updateCallUser(event.data.userId, { pinned: true });

					return;
				}
				this.controller.getStore().dispatch('call/unpinUser');
			});
			this.viewPort.subscribe(ViewEvent.onToggleSubscribe, (e) => {
				if (this.currentCall && this.currentCall.provider === Call.Provider.Bitrix && e.data)
				{
					this.currentCall.toggleRemoteParticipantVideo(e.data.participants, e.data.showVideo, true);
				}
			});
			this.viewPort.subscribe(ViewEvent.onCommonRecordMenu, (event) => {
				const isPlainCall = this.currentCall?.provider === Call.Provider.Plain;
				const isBitrixCall = this.currentCall?.provider === Call.Provider.Bitrix;
				this.recordingUiService?.onCommonRecordMenu(event.data, {
					commonRecordState: this.commonRecord,
					cloudRecordEnabled:
						(isPlainCall && this.currentCall?.isCloudRecordFeaturesEnabled) || isBitrixCall,
					isCloudRecordFeaturesEnabled: this.currentCall?.isCloudRecordFeaturesEnabled ?? false,
					callId: this.currentCall?.id,
				});
			});

			// the panel builds its buttons while it renders, so this is the first moment the record
			// button exists: a kind told to the view before it was created was skipped
			this.viewPort.subscribe(ViewEvent.onShow, () => this.#syncRecordButtonPopupKind());

			this.viewPort.setCallback(ViewEvent.onChangeVideoQuality, (event) => {
				if (this.currentCall && this.currentCall.provider === Call.Provider.Bitrix)
				{
					this.currentCall.setVideoQualityForStreams({
						isCameraWasEnabledBeforeQualityChanged: event.isCameraWasEnabledBeforeQualityChanged,
						videoQuality: event.videoQuality,
						otherUsers: this.currentCall.users,
					});
				}
			});
			this.viewPort.setCallback(ViewEvent.onTurnOffParticipantMic, (e) => this._onCallViewTurnOffParticipantStream(e, 'mic'));
			this.viewPort.setCallback(ViewEvent.onTurnOffParticipantCam, (e) => this._onCallViewTurnOffParticipantStream(e, 'cam'));
			this.viewPort.setCallback(ViewEvent.onTurnOffParticipantScreenshare, (e) => this._onCallViewTurnOffParticipantStream(e, 'screenshare'));
			this.viewPort.setCallback(ViewEvent.onAllowSpeakPermission, (e) => this._onCallViewChangeSpeakPermission(e, true));
			this.viewPort.setCallback(ViewEvent.onDisallowSpeakPermission, (e) => this._onCallViewChangeSpeakPermission(e, false));
			this.viewPort.setCallback(ViewEvent.onPushToTalkShortPress, () => this.onPushToTalkShortPress());

			this.viewPort.blockAddUser();
			this.viewPort.blockHistoryButton();

			if (!Utils.device.isMobile())
			{
				this.viewPort.show();
			}

			this._initUiServices();
		}
		catch (error)
		{
			Logger.error('creating call interface conference', error);

			let errorCode = 'UNKNOWN_ERROR';
			if (Type.isString(error))
			{
				errorCode = error;
			}
			else if (Type.isPlainObject(error) && error.code)
			{
				errorCode = error.code == 'access_denied' ? 'ACCESS_DENIED' : error.code;
			}

			this.#onCallFailure({
				code: errorCode,
				message: error.message || '',
			});

			throw new Error('call interface error');
		}
	}

	_initUiServices()
	{
		this.buttonStateService = new ButtonStateService({
			viewPort: this.viewPort,
			logSource: CameraRefusalSource.Conference,
		});

		this.layoutService = new LayoutService({
			viewPort: this.viewPort,
			container: this.callContainer.parentElement ?? this.callContainer,
			resizeObserver: this.resizeObserver,
		});

		this.notificationService = new NotificationService({
			viewPort: this.viewPort,
			container: this.callContainer,
			onAskSpeakButtonClicked: () => this.onCallViewFloorRequestButtonClick(),
			onUnmuteMicButtonClicked: () => this.onCallViewToggleMuteButtonClick({
				data: { muted: false, origin: MediaSource.MutePopup },
			}),
		});

		this.pipService = new PictureInPictureService({
			viewPort: this.viewPort,
		});

		this.layoutService.subscribe('LayoutService::onFold', () => {
			this.copilotUiService?.closeNotify();
			this.pipService?.toggle({
				hasActiveCall: Boolean(this.currentCall),
				isFolded: this.layoutService.isFolded,
				isScreenSharing: this.currentCall?.isScreenSharingStarted() ?? false,
				enableAutoPip: this.viewPort?.enableAutoPip,
			});
			this.notificationService?.onFolded();
		});
		this.layoutService.subscribe('LayoutService::onUnfold', ({ data }) => {
			const { fromPiP } = data;
			this.pipService?.toggle({
				isForceClose: fromPiP,
				hasActiveCall: Boolean(this.currentCall),
				isFolded: false,
				isScreenSharing: false,
			});
		});

		this.layoutService.subscribe('LayoutService::onUnfoldDetached', () => {
			this.floatingWindowService?.hide();
			this.floatingWindowService?.hideScreenShareWindow();
		});

		this.layoutService.subscribe('LayoutService::onShowChat', () => this.layoutService.fold(this.params.name ?? ''));

		this.layoutService.subscribe('LayoutService::onShowWebScreenSharePopup', () => {
			this.layoutService?.showWebScreenSharePopup(
				Call.WebScreenSharePopup,
				this.viewPort?.getButtonElement('screen'),
				() => this.onCallViewToggleScreenSharingButtonClick({ data: { origin: MediaSource.Popup } }),
				this.viewPort?.container,
			);
		});

		this.layoutService.subscribe('LayoutService::onHideScreenShare', () => {
			this.floatingWindowService?.hideScreenShareWindow();
		});

		this.layoutService.subscribe('LayoutService::onTogglePiP', () => {
			this.togglePictureInPictureCallWindow();
		});

		this.hangupOptionsUiService = new HangupOptionsUiService({
			viewPort: this.viewPort,
			container: this.callContainer,
		});

		this.feedbackUiService = new FeedbackUiService({
			viewPort: this.viewPort,
			container: this.callContainer,
		});

		this.hangupOptionsUiService.subscribe('HangupOptionsUiService::onFinishForAll', ({ data }) => {
			const { callId, callType, chatId, callUsersCount, callLength } = data;
			Analytics.getInstance().onFinishCall({
				callId,
				callType,
				status: Analytics.AnalyticsStatus.finishedForAll,
				chatId,
				callUsersCount,
				callLength,
			});
			this.endCall(true, true);
		});
		this.hangupOptionsUiService.subscribe('HangupOptionsUiService::onLeaveCall', ({ data }) => {
			const { callId, callType } = data;
			Analytics.getInstance().onDisconnectCall({
				callId,
				callType,
				subSection: Analytics.AnalyticsSubSection.contextMenu,
				mediaParams: {
					video: Call.Hardware.isCameraOn,
					audio: !Call.Hardware.isMicrophoneMuted,
				},
			});
			this.stopLocalVideoStream();
			this.endCall();
		});

		this.recordingUiService = new RecordingUiService({
			viewPort: this.viewPort,
		});

		this.recordingUiService.subscribe('RecordingUiService::onStartRecord', ({ data }) => {
			const { recordType, isCloud } = data;

			this.commonRecord.type = recordType;

			if (isCloud)
			{
				const kind =					recordType === Call.CallCommonRecordType.Audio
					? Call.CloudRecordKind.AUDIO
					: Call.CloudRecordKind.VIDEO;
				this.buttonStateService?.blockRecordButton();
				this.currentCall.setCloudRecordState(Call.CloudRecordStatus.STARTED, kind);
			}
			else
			{
				this.commonRecord.state = Call.CallCommonRecordState.Started;
				this.buttonStateService?.activateRecordButton(true);
				this.currentCall.sendLocalRecordState({
					action: Call.CallCommonRecordState.Started,
					type: this.commonRecord.type,
					date: new Date(),
				});
			}
		});

		this.recordingUiService.subscribe('RecordingUiService::onStopRecord', ({ data }) => {
			const { state, isCloud } = data;

			if (isCloud)
			{
				const cloudStatusMap = {
					[Call.CallCommonRecordState.Paused]: Call.CloudRecordStatus.PAUSED,
					[Call.CallCommonRecordState.Resumed]: Call.CloudRecordStatus.STARTED,
					[Call.CallCommonRecordState.Stopped]: Call.CloudRecordStatus.STOPPED,
				};
				this.currentCall.setCloudRecordState(cloudStatusMap[state]);
				this.commonRecord.state = state;

				return;
			}

			if (state === Call.CallCommonRecordState.Paused && this.#canLocalRecord())
			{
				BXDesktopSystem.CallRecordPause(true);
			}
			else if (state === Call.CallCommonRecordState.Resumed && this.#canLocalRecord())
			{
				BXDesktopSystem.CallRecordPause(false);
			}

			this.currentCall.sendLocalRecordState({
				action: state,
				type: this.commonRecord.type,
				date: new Date(),
			});

			this.commonRecord.state = state;
		});

		this.recordingUiService.subscribe('RecordingUiService::onDestroyRecord', ({ data }) => {
			const { isCloud } = data;

			if (isCloud)
			{
				this.currentCall.setCloudRecordState(Call.CloudRecordStatus.DESTROYED);
				this.commonRecord.state = Call.CallCommonRecordState.Destroyed;

				return;
			}

			this.currentCall.sendLocalRecordState({
				action: Call.CallCommonRecordState.Destroyed,
				type: this.commonRecord.type,
				date: new Date(),
			});

			this.commonRecord.state = Call.CallCommonRecordState.Destroyed;
		});

		this.recordingUiService.subscribe('RecordingUiService::onLocalRecordStartFailed', () => {
			this.notificationService?.showLocalRecordStartFailed();
			this.#stopCommonRecord();
		});

		this.copilotUiService = new CopilotUiService({
			viewPort: this.viewPort,
			container: this.callContainer,
			CopilotPopupClass: CopilotPopup,
			onTariffGate: () => Util.openArticle(CallAI.helpSlider),
		});

		this.copilotUiService.subscribe('CopilotUiService::onChangeStateCopilot', ({ data }) => {
			const { desiredState } = data;
			const actionMap = {
				enabled: 'call.Track.start',
				paused: 'call.Track.stop',
				destroyed: 'call.Track.destroy',
			};
			const action = actionMap[desiredState];

			if (!action)
			{
				return;
			}

			BX.ajax
				.runAction(action, {
					data: { callId: this.currentCall?.id },
				})
				.then(() => {
					const isCopilotActive = desiredState === 'enabled';

					this.onUpdateCallCopilotState({ isTrackRecordOn: isCopilotActive });
					this.copilotUiService?.updateState({
						isCopilotActive,
						callId: Util.getAnalyticsCallIdentifier(this.currentCall),
					});
				});
		});

		if (DesktopApi.isDesktop())
		{
			this.floatingWindowService = new FloatingWindowService({
				floatingVideo: false,
				floatingScreenShare: true,
				darkMode: false,
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onBackToCall', () => {
				DesktopApi.activateWindow();
				DesktopApi.changeTab('im');
				this.layoutService?.unfold();
			});
			this.floatingWindowService.subscribe('FloatingWindowService::onStopSharing', () => {
				DesktopApi.activateWindow();
				DesktopApi.changeTab('im');
				this.onCallViewToggleScreenSharingButtonClick({ data: { origin: MediaSource.DesktopFloating } });
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onChangeScreen', () => {
				if (this.currentCall)
				{
					this.#logScreenShareStartRequested(MediaSource.DesktopFloating, true);
					this.currentCall.startScreenSharing(true);
				}
			});
		}

		// the services are built after the panel has been shown, so the first onShow found nobody to
		// answer it: the button is already rendered and is told its layer here
		this.#syncRecordButtonPopupKind();

		// the camera starts blocked by the button list of the view config, which leaves no record;
		// the call is idempotent for the view and exists for the journal
		this.buttonStateService.blockCameraButton({ cause: CameraBlockCause.InitialState });
	}

	initUserComplete()
	{
		return new Promise((resolve, reject) => {
			this.initUser()
				.then(() => this.tryJoinExistingCall())
				.then(() => this.initCall())
				.then(() => this.startPageTagInterval())
				.then(() => this.initPullHandlers())
				.then(() => this.subscribeToStoreChanges())
				.then(() => this.initComplete())
				.then(() => resolve)
				.catch((error) => reject(error));
		});
	}
	/* endregion 01. Initialize methods */

	/* region 02. initUserComplete methods */
	initUser()
	{
		return new Promise((resolve, reject) => {
			if (this.getStartupErrorCode() || !this.getConference().common.passChecked)
			{
				return reject();
			}

			if (this.params.userId > 0)
			{
				this.controller.setUserId(this.params.userId);

				if (this.params.isIntranetOrExtranet)
				{
					this.switchToSessAuth();

					this.controller.getStore().commit('conference/user', {
						id: this.params.userId,
					});
				}
				else
				{
					const hashFromCookie = this.getUserHashCookie();
					if (hashFromCookie)
					{
						this.restClient.setAuthId(hashFromCookie);
						this.restClient.setChatId(this.getChatId());
						// The guest has no usable session for REST: the token manager must load
						// through the client that carries the conference credentials.
						CallTokenManager.setRestClient(this.restClient);
						this.controller.getStore().commit('conference/user', {
							id: this.params.userId,
							hash: hashFromCookie,
							hasCustomName: this.params.hasCustomName,
						});

						this.pullClient.start();
					}
				}

				return resolve();
			}

			return this.registerGuestUser(resolve);
		});
	}

	registerGuestUser(resolve)
	{
		this.restClient.setAuthId('guest');
		this.restClient.setChatId(this.getChatId());

		if (typeof BX.SidePanel !== 'undefined')
		{
			BX.SidePanel.Instance.disableAnchorBinding();
		}

		// Taken before the request: the answer carries a JWT minted for the name known at this
		// moment, and a rename landing while it flies must leave that JWT undated, not fresh.
		const tokenEpoch = CallTokenManager.getUserTokenEpoch();

		return this.restClient
			.callMethod('call.user.register', {
				alias: this.params.alias,
				user_hash: this.getUserHashCookie() || '',
			})
			.then((result) => {
				const { id, hash, hasCustomName, userToken, created } = result.data();

				Loc.setMessage('USER_ID', String(id));
				this.controller.getStore().commit('conference/user', {
					id,
					hash,
					hasCustomName,
				});

				this.controller.setUserId(id);
				this.viewPort.setLocalUserId(id);

				Call.Engine.setCurrentUserId(this.controller.getUserId());
				Call.EngineLegacy.setCurrentUserId(this.controller.getUserId());

				CallTokenManager.setUserToken(userToken, tokenEpoch);

				if (created)
				{
					this.params.userCount++;
				}

				this.restClient.setAuthId(hash);
				// The guest has no usable session for REST: the token manager must load
				// through the client that carries the conference credentials.
				CallTokenManager.setRestClient(this.restClient);
				void this.pullClient.start();

				return resolve();
			});
	}

	startPageTagInterval()
	{
		return new Promise((resolve) => {
			clearInterval(this.conferencePageTagInterval);
			this.conferencePageTagInterval = setInterval(() => {
				LocalStorage.set(
					this.params.siteId,
					this.params.userId,
					this.callEngine.getConferencePageTag(this.params.dialogId),
					'Y',
					2,
				);
			}, 1000);
			resolve();
		});
	}

	tryJoinExistingCall()
	{
		return new Promise((resolve, reject) => {
			const url = CallSettingsManager.jwtCallsEnabled ? 'call.Call.tryJoinCall' : 'call.CallManager.tryJoinCall';

			const callTypeKey = CallSettingsManager.jwtCallsEnabled ? 'callType' : 'type';

			BX.ajax
				.runAction(url, {
					data: {
						entityType: 'chat',
						entityId: this.params.dialogId,
						provider: Call.Provider.Bitrix,
						[callTypeKey]: Call.Type.Permanent,
					},
				})
				.then((result) => {
					const data = result.data;
					Logger.warn('tryJoinCall', data);

					if (data.success)
					{
						this.waitingForCallStatus = true;
						this.callScheme = data.call.SCHEME;

						if (this.callScheme === Call.CallScheme.jwt)
						{
							this.callToken = data.callToken;
							Call.Engine.instantiateCall(data.call, data.callToken, data.logToken, data.userData);
						}
						else
						{
							Call.EngineLegacy.instantiateCall(
								data.call,
								data.users,
								data.logToken,
								data.connectionData,
								data.userData,
							);
						}
						this.waitingForCallStatusTimeout = setTimeout(() => {
							this.waitingForCallStatus = false;
							if (!this.callEventReceived)
							{
								this.setConferenceStatus(false);
							}
							this.callEventReceived = false;
						}, 5000);
					}
					else
					{
						this.setConferenceStatus(false);
					}

					resolve();
				})
				.catch(() => {
					this.setConferenceStatus(false);
					resolve();
				});
		});
	}

	initCall()
	{
		return new Promise((resolve) => {
			if (this.callScheme)
			{
				this.callEngine = this.callScheme === Call.CallScheme.jwt ? Call.Engine : Call.EngineLegacy;
			}
			else
			{
				this.callEngine = CallSettingsManager.jwtCallsEnabled ? Call.Engine : Call.EngineLegacy;
			}

			Call.Engine.setRestClient(this.restClient);
			Call.Engine.setPullClient(this.pullClient);

			// this is a workaround to use actual parameters for conference guests in Util
			// since we don't know if a call is legacy or not when we make a REST request
			Call.EngineLegacy.setRestClient(this.restClient);
			Call.EngineLegacy.setPullClient(this.pullClient);
			this.viewPort.unblockButtons(['chat']);

			this.controller.getStore().commit('conference/common', { inited: true });

			resolve();
		});
	}

	initPullHandlers()
	{
		this.pullClient.subscribe(
			new ImCallPullHandler({
				store: this.controller.getStore(),
				application: this,
				controller: this.controller,
			}),
		);

		return Promise.resolve();
	}

	subscribeToStoreChanges()
	{
		this.controller.getStore().subscribe((mutation, state) => {
			const { payload, type } = mutation;
			if (type === 'users/update' && payload.fields.name)
			{
				// Notification texts resolve the name through Util.getUser. Merge into an existing record
				// only: a { name } stub would block the portal fetch for the fields it does not carry.
				if (Util.getUserCached(payload.id))
				{
					Util.setUserData({ [payload.id]: { name: payload.fields.name } });
				}

				if (!this.viewPort)
				{
					return false;
				}

				this.layoutService?.setAuthoritativeUserName(payload.id, payload.fields.name);
				this.viewPort.updateUserData({ [payload.id]: { name: payload.fields.name } });
			}
			else if (type === 'dialogues/set')
			{
				if (payload[0].dialogId !== this.getDialogId())
				{
					return false;
				}

				if (!Utils.platform.isBitrixDesktop())
				{
					if (Number.isNaN(parseInt(payload[0].counter, 10)))
					{
						Util.sendLog(`[conf] setButtonCounter chat: payload[0].counter = ${payload[0].counter} (NaN)`);
					}
					this.buttonStateService?.setChatCounter(payload[0].counter);
				}
			}
			else if (type === 'dialogues/update')
			{
				if (payload.dialogId !== this.getDialogId())
				{
					return false;
				}

				if (typeof payload.fields.counter === 'number' && this.viewPort)
				{
					if (Utils.platform.isBitrixDesktop())
					{
						if (
							payload.actionName === 'decreaseCounter'
							&& !payload.dialogMuted
							&& typeof payload.fields.previousCounter === 'number'
						)
						{
							let counter = payload.fields.counter;
							if (this.getConference().common.messageCount)
							{
								counter =									this.getConference().common.messageCount
									- (payload.fields.previousCounter - counter);
								if (counter < 0)
								{
									counter = 0;
								}
							}

							if (Number.isNaN(parseInt(counter, 10)))
							{
								Util.sendLog(`[conf] setButtonCounter chat: counter = ${counter} (NaN)`);
							}
							this.buttonStateService?.setChatCounter(counter);
						}
					}
					else
					{
						if (Number.isNaN(parseInt(payload.fields.counter, 10)))
						{
							Util.sendLog(
								`[conf] setButtonCounter chat:  payload.fields.counter = ${payload.fields.counter} (NaN)`,
							);
						}
						this.buttonStateService?.setChatCounter(payload.fields.counter);
					}
				}

				if (typeof payload.fields.name !== 'undefined')
				{
					document.title = payload.fields.name.toString();
				}
			}
			else if (type === 'conference/common' && typeof payload.messageCount === 'number' && this.viewPort)
			{
				if (Number.isNaN(parseInt(payload.messageCount, 10)))
				{
					Util.sendLog(
							`[conf] setButtonCounter chat: payload.messageCount = ${payload.messageCount} (NaN)`,
					);
				}
				this.buttonStateService?.setChatCounter(payload.messageCount);
			}
		});
	}

	initComplete()
	{
		if (this.isExternalUser())
		{
			if (this.viewPort.localUser)
			{
				this.viewPort.localUser.userModel.allowRename = true;
			}
		}

		if (this.getConference().common.inited)
		{
			this.inited = true;
			this.initPromise.resolve(this);
		}

		if (DesktopApi.isDesktop())
		{
			DesktopApi.emitToMainWindow('bxConferenceLoadComplete', []);
		}

		return Promise.resolve();
	}
	/* endregion 02. initUserComplete methods */
	/* endregion 01. Initialize */

	/* region 02. Methods */

	/* region 01. Call methods */
	initHardware()
	{
		return new Promise((resolve, reject) => {
			Call.Hardware.init()
				.then(() => {
					if (this.hardwareInited)
					{
						resolve();

						return true;
					}

					if (Object.values(Call.Hardware.microphoneList).length === 0)
					{
						this.setError(ConferenceErrorCode.missingMicrophone);
					}

					if (!this.isViewerMode())
					{
						this.checkAvailableCamera();
						this.checkAvailableMicrophone();
						this.viewPort.enableMediaSelection();
					}

					Call.Hardware.subscribe(Call.Hardware.Events.deviceChanged, this._onDeviceChange.bind(this));

					this.hardwareInited = true;
					resolve();
				})
				.catch((error) => {
					if (error === 'NO_WEBRTC' && this.isHttps())
					{
						this.setError(ConferenceErrorCode.unsupportedBrowser);
					}
					else if (error === 'NO_WEBRTC' && !this.isHttps())
					{
						this.setError(ConferenceErrorCode.unsafeConnection);
					}
					Logger.error('Init hardware error', error);
					reject(error);
				});
		});
	}

	_onDeviceChange(e)
	{
		if (!this.currentCall || !this.currentCall.ready)
		{
			this.checkAvailableCamera();
			this.checkAvailableMicrophone();

			return;
		}

		const allAddedDevice = e.data.added;
		const allRemovedDevice = e.data.removed;
		const removed = Call.Hardware.getRemovedUsedDevices(e.data.removed, {
			microphoneId: this.currentCall.microphoneId,
			cameraId: this.currentCall.cameraId,
			speakerId: this.viewPort.speakerId,
		});

		if (allAddedDevice)
		{
			setTimeout(() => this.useDevicesInCurrentCall(allAddedDevice), 500);
		}

		this.notificationService?.showDevicesDetachedNotification(removed);

		if (allRemovedDevice)
		{
			setTimeout(() => this.removeDevicesFromCurrentCall(allRemovedDevice), 500);
		}
	}

	#setDefaultDeviceIfNeeded(type)
	{
		const hasDevice = type === 'camera' ? Call.Hardware.hasCamera() : Call.Hardware.hasMicrophone();
		const defaultKey = type === 'camera' ? 'defaultCamera' : 'defaultMicrophone';
		const listKey = type === 'camera' ? 'cameraList' : 'microphoneList';

		const defaultDevice = Call.Hardware[defaultKey];
		const deviceList = Call.Hardware[listKey];

		if (
			!hasDevice
			|| (defaultDevice && defaultDevice in deviceList)
		)
		{
			return;
		}

		if (!defaultDevice && Object.keys(deviceList).length > 0)
		{
			Call.Hardware[defaultKey] = Object.keys(deviceList)[0];

			return;
		}

		Call.Hardware[defaultKey] = '';
	}

	checkAvailableCamera()
	{
		const isCameraButtonHasBlocked = this.viewPort.isButtonBlocked('camera');

		if (!this.currentCall && !Call.Hardware.hasCamera())
		{
			this.buttonStateService?.blockCameraButton();
		}
		else
		{
			this.buttonStateService?.unblockCameraButton({ cause: CameraBlockCause.CameraDevicesChecked });
		}

		this.#setDefaultDeviceIfNeeded('camera');

		const isActiveState = Call.Hardware.hasCamera() && Call.Hardware.defaultCamera;

		if (!this.currentCall && isCameraButtonHasBlocked)
		{
			this.template.$emit('setCameraState', isActiveState);
			this.template.$emit('cameraSelected', Call.Hardware.defaultCamera);
		}

		this.viewPort.updateButtons();
	}

	checkAvailableMicrophone()
	{
		if (!this.currentCall && !Call.Hardware.hasMicrophone())
		{
			this.buttonStateService?.blockMicrophoneButton();
		}
		else
		{
			this.buttonStateService?.unblockMicrophoneButton();
		}

		this.#setDefaultDeviceIfNeeded('microphone');

		const isActiveState = Call.Hardware.hasMicrophone();

		if (!this.currentCall)
		{
			this.template.$emit('setMicState', isActiveState);
			this.template.$emit('micSelected', Call.Hardware.defaultCamera);
		}

		this.viewPort.updateButtons();
	}

	useDevicesInCurrentCall(deviceList, isForceUse = false)
	{
		if (!this.currentCall || !this.currentCall.ready)
		{
			return;
		}

		// All outputs of one change resolve to a single target, so the view applies it once.
		let speakerTarget = null;
		// the stored choice itself: defaultSpeaker would stand in the first output for a choice missing from the list
		const savedSpeaker = Call.Hardware.savedSpeaker;

		for (const deviceInfo of deviceList)
		{
			switch (deviceInfo.kind)
			{
				case 'audioinput':
				{
					// Pick up any plugged-in microphone, but never override an explicit manual choice.
					const microphoneManuallySelected = this.callsWithManualMicrophone.has(this.currentCall);
					if (isForceUse || !microphoneManuallySelected)
					{
						const newDeviceId = Call.Hardware.getDefaultDeviceIdByGroupId(deviceInfo.groupId, 'audioinput');
						this.currentCall.setMicrophoneId(newDeviceId);
						this.viewPort.setMicrophoneId(newDeviceId);
					}

					this.checkAvailableMicrophone();

					break;
				}
				case 'videoinput':
					if (deviceInfo.deviceId === 'default' || isForceUse)
					{
						this.currentCall.setCameraId(deviceInfo.deviceId);
					}

					if (this.reconnectingCameraId === deviceInfo.deviceId && !Call.Hardware.isCameraOn)
					{
						this.updateCameraSettingsInCurrentCallAfterReconnecting(deviceInfo.deviceId);
					}

					this.checkAvailableCamera();

					break;
				case 'audiooutput':
					if ((this.viewPort && deviceInfo.deviceId === 'default') || isForceUse)
					{
						speakerTarget = Call.Hardware.getDefaultDeviceIdByGroupId(
							deviceInfo.groupId,
							'audiooutput',
						);
					}
					else if (
						deviceInfo.deviceId === this.viewPort?.speakerId
						|| (savedSpeaker !== '' && deviceInfo.deviceId === savedSpeaker)
					)
					{
						speakerTarget = deviceInfo.deviceId;
					}
					else if (speakerTarget === null && this.viewPort && !this.viewPort.speakerId)
					{
						speakerTarget = deviceInfo.deviceId;
					}

					break;
			}
		}

		if (speakerTarget !== null && this.viewPort)
		{
			// The same id means the device came back: its sink has to be applied again.
			this.viewPort.setSpeakerId(speakerTarget, { force: speakerTarget === this.viewPort.speakerId });
		}
	}

	removeDevicesFromCurrentCall(deviceList)
	{
		if (!this.currentCall || !this.currentCall.ready)
		{
			return;
		}

		for (const deviceInfo of deviceList)
		{
			switch (deviceInfo.kind)
			{
				case 'audioinput':
					if (this.currentCall.microphoneId == deviceInfo.deviceId)
					{
						const microphoneIds = Object.keys(Call.Hardware.microphoneList);
						let deviceId;

						if (microphoneIds.includes('default'))
						{
							const deviceGroup = Call.Hardware.getDeviceGroupIdByDeviceId('default', 'audioinput');
							deviceId = Call.Hardware.getDefaultDeviceIdByGroupId(deviceGroup, 'audioinput');
						}

						if (!deviceId)
						{
							deviceId = microphoneIds.length > 0 ? microphoneIds[0] : '';
						}

						this.currentCall.setMicrophoneId(deviceId);

						if (this.currentCall.provider === Call.Provider.Bitrix)
						{
							this.viewPort.setMicrophoneId(deviceId);
						}
					}

					this.checkAvailableMicrophone();

					break;
				case 'videoinput':
					if (this.currentCall.cameraId == deviceInfo.deviceId)
					{
						const cameraIds = Object.keys(Call.Hardware.cameraList);
						this.currentCall.setCameraId(cameraIds.length > 0 ? cameraIds[0] : '');
					}

					this.checkAvailableCamera();

					break;
				case 'audiooutput':
					if (this.viewPort && this.viewPort.speakerId == deviceInfo.deviceId)
					{
						const speakerIds = Object.keys(Call.Hardware.audioOutputList);
						let deviceId;

						if (speakerIds.includes('default'))
						{
							const deviceGroup = Call.Hardware.getDeviceGroupIdByDeviceId('default', 'audiooutput');
							deviceId = Call.Hardware.getDefaultDeviceIdByGroupId(deviceGroup, 'audiooutput');
						}

						if (!deviceId)
						{
							deviceId = speakerIds.length > 0 ? speakerIds[0] : '';
						}

						this.viewPort.setSpeakerId(deviceId);
					}

					break;
			}
		}
	}

	startCall(videoEnabled, viewerMode = false, withCopilot)
	{
		if (this.initCallPromise)
		{
			return;
		}

		if (Utils.device.isMobile())
		{
			this.viewPort.show();
			if (Number.isNaN(parseInt(this.getDialogData().counter, 10)))
			{
				Util.sendLog(
					`[conf] setButtonCounter chat: this.getDialogData().counter = ${this.getDialogData().counter} (NaN)`,
				);
			}
			this.buttonStateService?.setChatCounter(this.getDialogData().counter);
		}
		else
		{
			this.viewPort.setLayout(ViewLayout.Grid);
		}

		this.viewPort.setUiState(ViewUiState.Calling);

		if (videoEnabled && !Call.Hardware.hasCamera())
		{
			this.notificationService?.showNotification(BX.message('IM_CALL_NO_CAMERA_ERROR'));
			videoEnabled = false;
		}

		if (this.localVideoStream && !videoEnabled)
		{
			this.stopLocalVideoStream();
		}
		this.controller.getStore().commit('conference/startCall');

		let createdCall = null;
		let cameraBeforeEntry = null;
		let callTokenPromise = Promise.resolve(this.callToken);
		if (CallSettingsManager.jwtCallsEnabled && !this.callToken)
		{
			callTokenPromise = CallTokenManager.getToken(this.params.chatId);
		}

		callTokenPromise
			.then((callToken) => {
				this.callToken = callToken;
				CallTokenManager.setToken(this.params.chatId, this.callToken);
				cameraBeforeEntry = Call.Hardware.isCameraOn;

				return this.callEngine.createCall(this.getCallConfig(videoEnabled)).then((e) => {
					Logger.warn('call created', e);
					this.#logCameraInitialState({ requested: videoEnabled, previous: cameraBeforeEntry, joinResult: e });

					this.currentCall = e.call;
					createdCall = e.call;

					if (this.promotedToAdminTimeout)
					{
						clearTimeout(this.promotedToAdminTimeout);
					}

					if (!CallSettingsManager.jwtCallsEnabled)
					{
						this.onUpdateCallCopilotState({
							isTrackRecordOn: this.currentCall.isCopilotActive,
						});
					}

					if (Call.Hardware.defaultMicrophone)
					{
						this.currentCall.setMicrophoneId(Call.Hardware.defaultMicrophone);
					}

					if (Call.Hardware.defaultCamera)
					{
						this.currentCall.setCameraId(Call.Hardware.defaultCamera);
					}

					this.checkAvailableMicrophone();
					this.checkAvailableCamera();

					if (!Utils.device.isMobile())
					{
						this.viewPort.setLayout(ViewLayout.Grid);
					}

					if (CallSettingsManager.jwtCallsEnabled)
					{
						const userData = this.controller
							.getStore()
							.getters['users/get'](this.controller.getUserId(), true);
						this.viewPort.appendUsers([userData.id]);
						this.viewPort.updateUserData({ [userData.id]: userData });
					}
					else
					{
						this.viewPort.appendUsers(this.currentCall.getUsers());
						Util.getUsers(this.currentCall.id, this.getCallUsers(true)).then((userData) => {
							this.updateCallViewUsers(userData);
						});
					}

					this.releasePreCall();
					this.bindCallEvents();
					this.updateCallUser(this.currentCall.userId, {
						microphoneState: !Call.Hardware.isMicrophoneMuted && !this.currentCall.microphoneMutedBySystem,
					});
					if (e.isNew)
					{
						Analytics.getInstance().onStartVideoconf({
							callId: this.currentCall?.uuid,
							withVideo: videoEnabled,
							mediaParams: {
								video: Call.Hardware.isCameraOn,
								audio: !Call.Hardware.isMicrophoneMuted,
							},
							status: Analytics.AnalyticsStatus.success,
							isCopilotActive: this.currentCall.isCopilotActive,
							isVpnActive: this.#isVpnConnected(),
							userCounter: this.currentCall.associatedEntity?.userCounter,
						});

						this.currentCall.inviteUsers().catch((error) => Logger.error('invite users failed', error));
					}
					else
					{
						this.currentCall.answer({
							joinAsViewer: viewerMode,
						});
						Analytics.getInstance().onJoinVideoconf({
							callId: this.currentCall?.uuid,
							withVideo: videoEnabled,
							mediaParams: {
								video: Call.Hardware.isCameraOn,
								audio: !Call.Hardware.isMicrophoneMuted,
							},
							status: Analytics.AnalyticsStatus.success,
							isVpnActive: this.#isVpnConnected(),
						});
					}

					this.checkVpnStatus();

					this.onUpdateLastUsedCameraId();
				});
			})
			.catch((error) => {
				Logger.error('creating call error', error);
				let errorCode = Call.Util.getCallConnectionErrorCode(error);
				const errorMessage = Call.Util.getCallConnectionErrorMessage(error);
				const errorName = Call.Util.getCallConnectionErrorClass(error);

				if (errorCode === 'CLIENT_UNCLASSIFIED' && error?.message)
				{
					errorCode = Call.getUnknownErrorType(error?.message);
				}

				const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
				void accidentLogger?.addLog(error, errorCode);

				Analytics.getInstance().onStartCallError({
					callType: Analytics.AnalyticsType.videoconf,
					// The room of this attempt, not this.currentCall: a failure before the room
					// exists sends no identifier rather than the one of a call still running.
					callId: Util.getAnalyticsCallIdentifier(createdCall),
					errorCode,
					errorMessage,
					errorName,
					isVpnActive: this.#isVpnConnected(),
					isOffline: Util.isOfflineJoinFailure(errorCode, navigator.onLine),
				});
				this.notificationService?.handleServerSideStartFailure({
					errorCode,
					viewPort: this.viewPort,
					mustCreate: true,
				});

				this.initCallPromise = null;
			});
	}

	/**
	 * @param {int} callUuid
	 * @param {object} options
	 */
	joinCall(callId, callUuid, options)
	{
		if (this.initCallPromise)
		{
			return;
		}

		const video = BX.prop.getBoolean(options, 'video', false);
		const joinAsViewer = BX.prop.getBoolean(options, 'joinAsViewer', false);
		const cameraBeforeEntry = Call.Hardware.isCameraOn;
		Call.Hardware.setIsCameraOn({
			isCameraOn: Boolean(video),
			trace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
		});
		this.#logCameraInitialState({ requested: video, previous: cameraBeforeEntry });

		if (Utils.device.isMobile())
		{
			this.viewPort.show();
		}
		else
		{
			this.viewPort.setLayout(ViewLayout.Grid);
		}

		if (joinAsViewer)
		{
			this.viewPort.setLocalUserDirection(Call.EndpointDirection.RecvOnly);
		}
		else
		{
			this.viewPort.setLocalUserDirection(Call.EndpointDirection.SendRecv);
		}

		this.viewPort.setUiState(ViewUiState.Calling);

		const isLegacyCall =			Boolean(callId)
			|| this.callScheme === Call.CallScheme.classic
			|| (!this.callScheme && !CallSettingsManager.jwtCallsEnabled);

		// Preserve ids known from join arguments until currentCall is bound: an early
		// connection error must still carry roomId/callId, not only chatId
		const startingCallLogContext = this.#beginStartingCallLogContext({
			roomId: Type.isStringFilled(callUuid) ? callUuid : undefined,
			callId: this.#toCallLogNumber(callId),
			chatId: this.#toCallLogNumber(this.params.chatId),
		});

		this.initCallPromise = Promise.resolve(this.callToken);
		if (!isLegacyCall && !this.callToken)
		{
			this.initCallPromise = CallTokenManager.getToken(this.params.chatId);
		}

		this.initCallPromise
			.then((callToken) => {
				if (isLegacyCall)
				{
					return Call.EngineLegacy.getCallWithId(callId, this.getCallConfig(video, true));
				}

				this.callToken = callToken;
				CallTokenManager.setToken(this.params.chatId, this.callToken);

				return Call.Engine.getCallWithId(callUuid, this.getCallConfig(video, true, callUuid));
			})
			.then((result) => {
				this.currentCall = result.call;
				this.releasePreCall();
				this.bindCallEvents();

				if (this.promotedToAdminTimeout)
				{
					clearTimeout(this.promotedToAdminTimeout);
				}

				if (this.currentCall?.scheme === Call.CallScheme.classic || !CallSettingsManager.jwtCallsEnabled)
				{
					this.onUpdateCallCopilotState({
						isTrackRecordOn: this.currentCall.isCopilotActive,
					});
				}

				this.controller.getStore().commit('conference/startCall');

				if (this.currentCall?.scheme === Call.CallScheme.jwt)
				{
					const userData = this.controller.getStore().getters['users/get'](this.controller.getUserId(), true);
					this.viewPort.appendUsers([userData.id]);
					this.viewPort.updateUserData({ [userData.id]: userData });
				}
				else
				{
					this.viewPort.appendUsers(this.currentCall.getUsers());
					Util.getUsers(this.currentCall.id, this.getCallUsers(true)).then((userData) => {
						this.updateCallViewUsers(userData);
					});
				}

				if (!joinAsViewer)
				{
					if (Call.Hardware.defaultMicrophone)
					{
						this.currentCall.setMicrophoneId(Call.Hardware.defaultMicrophone);
					}

					if (Call.Hardware.defaultCamera)
					{
						this.currentCall.setCameraId(Call.Hardware.defaultCamera);
					}

					this.checkAvailableMicrophone();
					this.checkAvailableCamera();

					this.updateCallUser(this.currentCall.userId, {
						microphoneState: !Call.Hardware.isMicrophoneMuted && !this.currentCall.microphoneMutedBySystem,
					});
				}

				this.currentCall.answer({
					joinAsViewer,
				});

				Analytics.getInstance().onJoinVideoconf({
					callId: this.currentCall?.uuid,
					withVideo: Call.Hardware.isCameraOn,
					mediaParams: {
						video: Call.Hardware.isCameraOn,
						audio: !Call.Hardware.isMicrophoneMuted,
					},
					status: Analytics.AnalyticsStatus.success,
					isVpnActive: this.#isVpnConnected(),
				});

				this.checkVpnStatus();

				this.onUpdateLastUsedCameraId();
			})
			.catch((error) => {
				let errorCode = Call.Util.getCallConnectionErrorCode(error);
				const errorMessage = Call.Util.getCallConnectionErrorMessage(error);
				const errorName = Call.Util.getCallConnectionErrorClass(error);

				if (errorCode === 'CLIENT_UNCLASSIFIED' && error?.message)
				{
					errorCode = Call.getUnknownErrorType(error?.message);
				}

				// addLog captures the call context synchronously, so nothing has to be awaited here:
				// the starting context is released by finally, on this outcome as on every other one.
				const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
				void accidentLogger?.addLog(error, errorCode);

				Analytics.getInstance().onJoinCallError({
					callType: Analytics.AnalyticsType.videoconf,
					errorCode,
					callId: callUuid,
					errorMessage,
					errorName,
					isVpnActive: this.#isVpnConnected(),
					isRoomClosed: error?.isRoomClosed === true,
					isOffline: Util.isOfflineJoinFailure(errorCode, navigator.onLine),
				});

				this.initCallPromise = null;

				// a finished conference is refused with a server code too, but it is not a failure on our side
				if (error?.isRoomClosed === true)
				{
					this.#endCallOnClosedRoom(callUuid);
				}
				else
				{
					this.notificationService?.handleServerSideStartFailure({ errorCode, viewPort: this.viewPort });
				}
			})
			.finally(() => this.#endStartingCallLogContext(startingCallLogContext));
	}

	endCall(finishCall = false, stopLocalVideoOnClose = false)
	{
		if (this.#isLocalRecordStarted())
		{
			Analytics.getInstance().onRecordStop({
				callId: this.currentCall.uuid,
				callType: Analytics.AnalyticsType.videoconf,
				subSection: finishCall
					? Analytics.AnalyticsSubSection.contextMenu
					: Analytics.AnalyticsSubSection.window,
				element: finishCall
					? Analytics.AnalyticsElement.finishForAllButton
					: Analytics.AnalyticsElement.disconnectButton,
				recordTime: Util.getRecordTimeText(this.commonRecord.info, true),
				storageType: Analytics.AnalyticsStorageType.local,
			});
		}
		// Conference is always a group call: an ordinary leave does not stop the shared cloud
		// recording for the others, so report record_stop on disconnect only on finish-for-all.
		else if (finishCall && this.#canCloudRecord() && this.#isCommonRecordStarted())
		{
			this.recordingUiService?.trackCloudRecordStopOnDisconnect(
				this.currentCall.uuid,
				Analytics.AnalyticsType.videoconf,
				this.commonRecord.info,
				finishCall,
			);
		}

		this.#stopCommonRecord();

		this.setConferenceHasErrorInCall(false);
		this.showFeedback = Boolean(this.currentCall?.wasConnected);
		if (this.currentCall)
		{
			this.callDetails = {
				id: this.currentCall.uuid,
				provider: this.currentCall.provider,
				userCount: this.currentCall.users.length,
				browser: Util.getBrowserForStatistics(),
				isMobile: BX.browser.IsMobile(),
				isConference: true,
			};

			// Every user-driven exit from a conference goes through here, and removeCallEvents() below
			// silences both onLeave and onDestroy, so this is the last moment an open series is heard.
			this.#reconnectSeriesReporter.reportCallLost();

			this.removeCallEvents();
			this.removeAdditionalEvents();

			if (this.currentCall.isScreenSharingStarted())
			{
				this.currentCall.stopScreenSharing({ reason: MediaReason.Hangup });
			}

			this.currentCall.hangup(false, '', finishCall);
		}

		if (Utils.platform.isBitrixDesktop())
		{
			if (stopLocalVideoOnClose)
			{
				this.stopLocalVideoStream();
			}

			this.floatingWindowService?.destroy();
			this.floatingWindowService = null;

			this.closeDesktopWindow();
		}
		else
		{
			const closeConferenceView = () => {
				if (stopLocalVideoOnClose)
				{
					this.stopLocalVideoStream();
				}

				this.viewPort.releaseLocalMedia();
				this.viewPort.close();
				this.notificationService?.closeReconnectingBalloon();
			};

			const showWaitingPage = () => {
				this.setError(ConferenceErrorCode.userLeftCall);
				this.controller.getStore().commit('conference/endCall');
			};

			if (this.isFullScreen())
			{
				closeConferenceView();
				showWaitingPage();
				const destroyAfterFullScreenExit = () => this.#waitForFullScreenExitPaint()
					.then(() => this.#destroyUiServices());

				// The legacy call view has its own dark background. Remove it before Vue paints the waiting page,
				// otherwise it stays above the page for a frame while the browser leaves fullscreen.
				void this.#waitForFullScreenExitPaint()
					.then(() => this.exitFullScreen())
					.then(destroyAfterFullScreenExit, destroyAfterFullScreenExit);
			}
			else
			{
				closeConferenceView();
				this.#destroyUiServices();
				showWaitingPage();
			}
		}

		this.notificationService?.closeRiseYouHandToTalkPopup();
		this.layoutService?.closeWebScreenSharePopup();

		this.backgroundPublication.detach();
		Hardware.setProcessedVideoCarrierCheck(null);

		EventEmitter.unsubscribe(EventType.textarea.focus, this.onInputFocusHandler);
		EventEmitter.unsubscribe(EventType.textarea.blur, this.onInputBlurHandler);
		EventEmitter.unsubscribe(EventType.conference.userRenameFocus, this.onInputFocusHandler);
		EventEmitter.unsubscribe(EventType.conference.userRenameBlur, this.onInputBlurHandler);
	}

	closeDesktopWindow(): void
	{
		const ownWindowName = ImUtils.conference.getWindowNameByCode(this.params.alias);
		// the server resolves the alias case-insensitively, so the code of the link may differ in case
		if (ownWindowName && window.name.toLowerCase() === ownWindowName.toLowerCase())
		{
			// the conference window is created natively, so "window.close();" is ignored in it
			DesktopApi.closeWindow();

			return;
		}

		window.close();
		// if the conference was opened incorrectly, then "window.close();" may not work in some cases
		// as a workaround, we can redirect the user back to the portal's front page.
		this.redirectToPortalFrontPage();
	}

	redirectToPortalFrontPage(): void
	{
		location.href = '/';
	}

	restart() {
		if (this.currentCall)
		{
			this.removeCallEvents();
			this.currentCall = null;
		}

		if (this.promotedToAdminTimeout)
		{
			clearTimeout(this.promotedToAdminTimeout);
		}

		if (this.viewPort)
		{
			this.viewPort.releaseLocalMedia();
			this.viewPort.close();
			this.notificationService?.closeReconnectingBalloon();
			this.viewPort.destroy();
			this.#destroyUiServices();
			this.viewPort = null;
		}
		this.initCallInterface();
		this.initCall();
		this.controller.getStore().commit('conference/endCall');
	}

	#destroyUiServices()
	{
		const services = [
			'buttonStateService',
			'layoutService',
			'notificationService',
			'hangupOptionsUiService',
			'feedbackUiService',
			'pipService',
			'recordingUiService',
			'copilotUiService',
			'floatingWindowService',
		];

		for (const name of services)
		{
			this[name]?.destroy();
			this[name] = null;
		}

		// kept for the next view: only the picker and the feed of this one go
		this.#reactionsUiService.destroy();
	}

	kickFromCall()
	{
		this.setError(ConferenceErrorCode.kickedFromCall);
		this.pullClient.disconnect();
		this.endCall();
	}

	getCallUsers(includeSelf) {
		if (!this.currentCall)
		{
			return [];
		}

		const result = Object.keys(this.currentCall.getUsers());
		if (includeSelf)
		{
			result.push(this.currentCall.userId);
		}

		return result;
	}

	updateCallViewUsers(userData)
	{
		userData = userData ?? {};

		const resolvedUserData = this.layoutService?.updateUsers(
			this.currentCall,
			userData,
			Object.keys(userData),
			{
				forceFetch: true,
				getCurrentName: (userId) => this.controller
					.getStore()
					.getters['users/get'](userId, true)?.name,
			},
		) ?? userData;

		this.updateConferenceUsers(resolvedUserData);

		if (!this.layoutService)
		{
			this.viewPort.updateUserData(resolvedUserData);
		}
	}

	updateConferenceUsers(userData)
	{
		if (!userData || Object.keys(userData).length === 0)
		{
			return;
		}

		this.controller.getStore().dispatch('users/set', Object.values(userData));
		this.controller.getStore().dispatch('conference/setUsers', { users: Object.keys(userData) });
	}

	getActiveCallUsers()
	{
		const userStates = this.currentCall.getUsers();
		const activeUsers = [];

		for (const userId in userStates)
		{
			if (userStates.hasOwnProperty(userId) && (
				userStates[userId] === Call.UserState.Connected
					|| userStates[userId] === Call.UserState.Connecting
					|| userStates[userId] === Call.UserState.Calling
			))
			{
				activeUsers.push(userId);
			}
		}

		return activeUsers;
	}

	setLocalVideoStream(stream)
	{
		this.localVideoStream = stream;
	}

	updateMediaDevices()
	{
		Call.Hardware.getCurrentDeviceList();
	}

	stopLocalVideoStream()
	{
		if (this.localVideoStream)
		{
			this.localVideoStream.getTracks().forEach((tr) => tr.stop());
		}
		this.localVideoStream = null;
	}

	setSelectedCamera(cameraId)
	{
		if (this.viewPort)
		{
			this.viewPort.setCameraId(cameraId);
		}
	}

	setSelectedMic(micId)
	{
		if (this.viewPort)
		{
			this.viewPort.setMicrophoneId(micId);
		}
	}

	getFeature(id)
	{
		if (typeof this.featureConfig[id] === 'undefined')
		{
			return {
				id,
				state: ConferenceApplication.FeatureState.Enabled,
				articleCode: '',
			};
		}

		return this.featureConfig[id];
	}

	getFeatureState(id)
	{
		return this.getFeature(id).state;
	}

	#canLocalRecord()
	{
		const isDesktop = Utils.platform.isBitrixDesktop();
		const isValidApi = Utils.platform.getDesktopVersion() >= 54;

		// It's a desktop with the right API version.
		if (!isDesktop || !isValidApi)
		{
			return false;
		}

		// If cloud recording is disabled, can record local
		if (!Call.CallCloudRecord.serviceEnabled)
		{
			return true;
		}

		// If the cloud recording tariff is not available, can record local
		if (!Call.CallCloudRecord.tariffAvailable)
		{
			return true;
		}

		// If the cloud recording is active, and it is a paid plan, then we turn it on only in plain
		return this.currentCall.provider === Call.Provider.Plain;
	}

	#canCloudRecord()
	{
		return Call.CallCloudRecord.serviceEnabled && Call.CallCloudRecord.tariffAvailable;
	}

	#canCommonRecord()
	{
		return this.#canLocalRecord() || this.#canCloudRecord();
	}

	/**
	 * What the record button opens and what it announces are decided from one set of flags: two sets
	 * would let the announcement and the click disagree.
	 */
	#getRecordButtonState()
	{
		return {
			isCloudRecordFeaturesEnabled: this.currentCall?.isCloudRecordFeaturesEnabled ?? false,
			callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			isServiceEnabled: Call.CallCloudRecord.serviceEnabled,
			// the announcement is synchronised before the conference is joined, and the local record
			// asks the provider of a call that does not exist yet
			canRecord: Boolean(this.currentCall) && this.#canCommonRecord(),
			isRecordLimitReached: this.#isRecordLimitReached(),
		};
	}

	/**
	 * The recording limit is applied by the view before the click ever reaches this controller
	 * (`onClickButtonWithLimit`): the button opens the limit article instead of the menu, so it must
	 * announce no layer either. Read from the portal features, the same source the view reads, down to
	 * its default: a limit the portal said nothing about restricts nothing.
	 */
	#isRecordLimitReached()
	{
		const recordLimit = Util.getCallFeatures()?.call_record;

		return Boolean(recordLimit) && !recordLimit.enable;
	}

	/**
	 * Tells the record button which layer it opens. Called when a reason of the route changes, not on
	 * every update of the recording: the route does not depend on the state of the recording at all.
	 */
	#syncRecordButtonPopupKind()
	{
		this.recordingUiService?.syncRecordButtonPopupKind(this.#getRecordButtonState());
	}

	#isLocalRecordStarted()
	{
		return (
			this.#canLocalRecord()
			&& this.commonRecord.state != Call.CallCommonRecordState.Stopped
			&& this.commonRecord.state != Call.CallCommonRecordState.Destroyed
		);
	}

	#isCommonRecordStarted()
	{
		return (
			this.#canCommonRecord()
			&& this.commonRecord.state != Call.CallCommonRecordState.Stopped
			&& this.commonRecord.state != Call.CallCommonRecordState.Destroyed
		);
	}

	showFeatureLimitSlider(id)
	{
		const articleCode = this.getFeature(id).articleCode;
		if (!articleCode || !window.BX.UI.InfoHelper)
		{
			console.warn('Limit article not found', id);

			return false;
		}

		window.BX.UI.InfoHelper.show(articleCode);

		return true;
	}

	#isVpnConnected()
	{
		if (
			DesktopApi.isDesktop()
			&& typeof BXDesktopSystem?.IsVpnConnected === 'function'
			&& BXDesktopSystem.IsVpnConnected()
		)
		{
			return true;
		}

		return false;
	}

	checkVpnStatus()
	{
		if (this.#isVpnConnected())
		{
			this.notificationService?.showVpnIsActiveNotification();
		}
	}

	isViewerMode()
	{
		let viewerMode = false;
		const isBroadcast = this.isBroadcast();
		if (isBroadcast)
		{
			const presenters = this.getBroadcastPresenters();
			const currentUserId = this.controller.getStore().state.application.common.userId;
			const isCurrentUserPresenter = presenters.includes(currentUserId);
			viewerMode = isBroadcast && !isCurrentUserPresenter;
		}

		return viewerMode;
	}

	onCallCreated(e)
	{
		Logger.warn('we got event onCallCreated', e);
		if (this.preCall || this.currentCall)
		{
			return;
		}
		const call = e.call;
		if (call.associatedEntity.type === 'chat' && call.associatedEntity.id === this.params.dialogId)
		{
			this.preCall = e.call;
			this.updatePreCallCounter();
			this.preCall.addEventListener(Call.Event.onUserStateChanged, this.onPreCallUserStateChangedHandler);
			this.preCall.addEventListener(Call.Event.onDestroy, this.onPreCallDestroyHandler);

			if (this.waitingForCallStatus)
			{
				this.callEventReceived = true;
			}
			this.setConferenceStatus(true);
			this.setConferenceStartDate(e.call.startDate);
		}

		const userReadyToJoin = this.getConference().common.userReadyToJoin;
		if (userReadyToJoin)
		{
			const viewerMode = this.isViewerMode();

			const videoEnabled = this.getConference().common.joinWithVideo;
			Logger.warn('ready to join call after waiting', videoEnabled, viewerMode);
			setTimeout(() => {
				Call.Hardware.init().then(() => {
					if (viewerMode && this.preCall)
					{
						this.joinCall(this.preCall.id, this.preCall.uuid, {
							joinAsViewer: true,
						});
					}
					else
					{
						this.joinCall(this.preCall.id, this.preCall.uuid, {
							video: videoEnabled,
						});
					}
				});
			}, 1000);
		}
	}

	releasePreCall()
	{
		if (this.preCall)
		{
			this.preCall.removeEventListener(Call.Event.onUserStateChanged, this.onPreCallUserStateChangedHandler);
			this.preCall.removeEventListener(Call.Event.onDestroy, this.onPreCallDestroyHandler);
			this.preCall = null;
		}
	}

	onPreCallDestroy(e)
	{
		if (this.waitingForCallStatusTimeout)
		{
			clearTimeout(this.waitingForCallStatusTimeout);
		}
		this.setConferenceStatus(false);

		this.releasePreCall();
	}

	updatePreCallCounter()
	{
		if (this.preCall)
		{
			const count = this.preCall.getParticipatingUsers().length;
			this.controller.getStore().commit('conference/common', {
				userInCallCount: count,
			});
		}
		else
		{
			this.controller.getStore().commit('conference/common', {
				userInCallCount: 0,
			});
		}
	}

	createVideoStrategy()
	{
		if (this.videoStrategy)
		{
			this.videoStrategy.destroy();
		}

		const strategyType = Utils.device.isMobile() ? VideoStrategy.Type.OnlySpeaker : VideoStrategy.Type.AllowAll;

		this.videoStrategy = new VideoStrategy({
			call: this.currentCall,
			callView: this.viewPort,
			strategyType,
		});
	}

	removeVideoStrategy()
	{
		if (this.videoStrategy)
		{
			this.videoStrategy.destroy();
		}
		this.videoStrategy = null;
	}

	_onCallViewTurnOffParticipantStream(e, typeOfStream)
	{
		this.currentCall.turnOffParticipantStream({
			typeOfStream,
			userId: e.userId,
			fromUserId: this.callEngine.getCurrentUserId(),
		});

		Analytics.getInstance().onTurnOffParticipantStream({
			callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			callType: this.getCallType(),
			typeOfSetting: typeOfStream,
		});
	}

	_onCallViewChangeSpeakPermission(e, allow)
	{
		this.currentCall.allowSpeakPermission({ allow, userId: e.userId });

		if (allow)
		{
			Analytics.getInstance().onAllowPermissionToSpeakResponse({
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				callType: this.getCallType(),
			});
		}
		else
		{
			Analytics.getInstance().onDisallowPermissionToSpeakResponse({
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				callType: this.getCallType(),
			});
		}
	}

	/**
	 * Renames are serialised. The editor closes on $nextTick without awaiting, so a second rename
	 * can be requested while the first is still in flight; with both on the wire at once the order
	 * the server writes them in is its own business, and no client-side counter can stand in for
	 * the server's version of the state. One request at a time makes the order the server sees the
	 * order the user asked for. The user waits for nothing either way — the editor never awaited.
	 *
	 * The guarantee has one hole, and it is deliberate: a request that gets no answer within
	 * RENAME_REQUEST_TIMEOUT_MS releases the queue while still being on the wire, so the next
	 * rename can overlap with it. Holding the queue instead would wedge renaming for good, since
	 * the transport can neither time out nor be aborted. Closing the hole properly needs a way to
	 * cancel the request or a version from the server; neither exists today.
	 */
	async renameGuest(newName)
	{
		const previous = this.renamePending ?? Promise.resolve();
		const mine = previous.catch(() => {}).then(() => this.applyGuestRename(newName));

		// A failed rename must not break the chain for the next one.
		this.renamePending = mine.catch(() => {});

		return mine;
	}

	async applyGuestRename(newName)
	{
		if (this.viewPort?.localUser)
		{
			this.viewPort.localUser.userModel.renameRequested = true;
		}

		try
		{
			// The token is minted at the start of the round trip and applied at its end: a rename
			// landing in between must not be silenced by the token we are about to apply.
			// Our own rename echoes back to us as well — the server sends `callUserNameUpdate` to the
			// author too — and either order converges: whichever of the two lands first, the token
			// ends up not fresh and the next join reloads it. The cost is one extra `getCallToken`,
			// the price of the client not telling its own echo from a foreign one. (Which order is
			// the likely one is not worth stating: pull is only flushed after the answer is built,
			// but the delivery times are not ours to predict.)
			const tokenEpoch = CallTokenManager.getUserTokenEpoch();
			// The same idea for the name, on a counter of its own. The token epoch cannot stand in for
			// it: a portal key rotation moves the epoch as well and confirms no name, so gating the name
			// on it would drop a name the server has just confirmed.
			const nameGeneration = Call.Engine.getOwnNameGeneration();

			let response = null;
			let timer = null;
			try
			{
				response = await Promise.race([
					this.setUserName(newName),
					new Promise((resolve) => {
						timer = setTimeout(() => resolve(RENAME_ANSWER_LATE), RENAME_REQUEST_TIMEOUT_MS);
					}),
				]);
			}
			catch (error)
			{
				Logger.error('error setting name', error);
				// `rest.client` rejects a refusal and a broken transport the same way; only the code
				// separates them. A transport failure says nothing about what the server did.

				return classifyRenameFailure(error);
			}
			finally
			{
				clearTimeout(timer);
			}

			if (response === RENAME_ANSWER_LATE)
			{
				// Nothing local is applied: there is no answer to take a token from, and announcing a
				// name the server may not hold would be a guess. The request is still on the wire, so
				// the outcome is unknown rather than refused — pull carries the authoritative name.
				Logger.warn('no answer for the rename in time, leaving the name as requested', newName);

				return RenameOutcome.unknown;
			}

			// The server has accepted the name, so the result is already true: a failure of a local
			// side effect must not roll the name back in the UI, and must not reject either — the
			// callers treat this method as a plain boolean.
			try
			{
				const result = response?.answer?.result;
				if (Type.isString(result?.userToken) && result.userToken.length > 0)
				{
					// An older answer would put back a JWT minted for the previous name, and the next
					// /v2/join after a reconnect would announce it — the very defect this task fixes.
					CallTokenManager.setUserToken(result.userToken, tokenEpoch);
				}

				// A rename the server confirmed while ours was on the wire has already applied both
				// effects below, with the name the server holds — and that rename may well be someone
				// else's, made by the owner of the conference. Applying ours on top would put the name
				// of the previous round back into the room and into the engine. Our own echo moves the
				// counter too, and skipping on it costs nothing: it carries the very name we are holding.
				if (Call.Engine.getOwnNameGeneration() === nameGeneration)
				{
					// Only the new BitrixCall carries updateUserData; the legacy engine call has no such method.
					this.currentCall?.updateUserData?.({ name: newName });
					// updateUserData reaches the room only once: it is either sent now or held until the
					// room is reachable, and is dropped after the first publish. The name republished on
					// every later reconnect comes from the engine, which otherwise learns of a rename only
					// by pull — so a reconnect in that window would put the previous name back.
					Call.Engine.setOwnUserName(newName);
				}

				if (this.viewPort?.localUser)
				{
					this.viewPort.localUser.userModel.wasRenamed = true;
				}
				Logger.log('setting name to', newName);
			}
			catch (error)
			{
				Logger.error('error applying the new name locally', error);
			}

			return RenameOutcome.accepted;
		}
		finally
		{
			// The flag means "a request of ours is in flight", so every way out withdraws it — the
			// successful one included. It used to stay raised after a success, and the tile then
			// refused every later rename; an unexpected throw before the request left it raised too.
			if (this.viewPort?.localUser)
			{
				this.viewPort.localUser.userModel.renameRequested = false;
			}
		}
	}

	async renameGuestMobile(newName)
	{
		const outcome = await this.renameGuest(newName);
		// The slider closes on success only. A refusal or an unknown outcome leaves it open with
		// the name the guest typed, so there is something to retry from — and the confirm button
		// has to stop claiming a request is still running, or there is nothing to retry with.
		if (outcome !== RenameOutcome.accepted)
		{
			this.viewPort?.toggleRenameSliderInputLoader?.(false);

			return;
		}

		// The wait above is a long one — a round trip, or the whole ceiling of it — and the guest
		// may have left the conference meanwhile. Everything below is optional for that reason,
		// the way the rest of this method's neighbourhood treats the view port.
		this.viewPort?.renameSlider?.close();
	}

	onCallButtonClick(event)
	{
		const buttonName = event.data.buttonName;
		Logger.warn('Button clicked!', buttonName);

		const handlers = {
			hangup: () => {
				Analytics.getInstance().onDisconnectCall({
					callId: this.currentCall?.uuid,
					callType: Analytics.AnalyticsType.videoconf,
					subSection: Analytics.AnalyticsSubSection.finishButton,
					mediaParams: { video: Call.Hardware.isCameraOn, audio: !Call.Hardware.isMicrophoneMuted },
				});
				this.stopLocalVideoStream();
				this.endCall();
			},
			hangupOptions: () => this.hangupOptionsUiService.show(this.viewPort.getButtonElement('hangupOptions'), {
				callId: this.currentCall?.uuid,
				callType: Analytics.AnalyticsType.videoconf,
				chatId: this.currentCall?.associatedEntity.id,
				callUsersCount: this.getCallUsers(true).length,
				callLength: Util.getTimeInSeconds(this.currentCall?.startDate),
			}),
			close: () => {
				this.stopLocalVideoStream();
				this.endCall();
			},
			toggleMute: this.onCallViewToggleMuteButtonClick.bind(this),
			toggleScreenSharing: this.onCallViewToggleScreenSharingButtonClick.bind(this),
			record: () => {
				Analytics.getInstance().onRecordBtnClick({
					callId: this.currentCall?.uuid,
					callType: Analytics.AnalyticsType.videoconf,
				});

				this.recordingUiService?.onRecordButtonClick(this.#getRecordButtonState());
			},
			toggleVideo: (event) => {
				event.data.video = Boolean(event.data.video);

				MediaLog.write({
					event: MediaLogEvent.CameraToggleRequested,
					kind: MediaKind.Camera,
					...this.#getMediaTrace(event.data),
					requested: event.data.video,
				});

				Analytics.getInstance().onToggleCamera({
					video: event.data.video,
					callId: this.currentCall ? this.currentCall.uuid : 0,
					callType: Analytics.AnalyticsType.videoconf,
				});
				this.#onCallViewToggleVideoButtonClickHandler(event.data);
			},
			toggleSpeaker: (event) => {
				this.viewPort.muteSpeaker(!event.data.speakerMuted);
				if (event.data.fromHotKey)
				{
					this.notificationService?.showSpeakerToggleNotification(this.viewPort.speakerMuted);
				}
			},
			showChat: () => {
				Analytics.getInstance().onShowChat({
					callId: this.currentCall?.uuid,
					callType: Analytics.AnalyticsType.videoconf,
				});
				this.toggleChat();
			},
			toggleUsers: () => this.toggleUserList(),
			share: () => {
				const w =					Utils.device.isMobile() && document.body.clientWidth < 400 ? document.body.clientWidth - 40 : 400;
				this.notificationService?.showLinkCopiedNotification(
					Loc.getMessage('BX_IM_VIDEOCONF_LINK_COPY_DONE'),
					w,
				);
				Clipboard.copy(this.getDialogData().public.link);
			},
			fullscreen: () => this.toggleFullScreen(),
			floorRequest: this.onCallViewFloorRequestButtonClick.bind(this),
			reactions: () => this.#reactionsUiService.onButtonClick(event.data),
			feedback: () => this.feedbackUiService?.onButtonClick({
				callId: this.currentCall?.uuid,
				instanceId: this.currentCall?.instanceId,
				provider: this.currentCall?.provider,
				userCount: (this.currentCall?.users.length ?? 0) + 1,
				userId: this.params?.userId,
			}),
			callcontrol: this._onCallcontrolButtonClick.bind(this),
			onUserClick: (e) => Analytics.getInstance().onClickUser({
				callId: this.currentCall.uuid,
				callType: Analytics.AnalyticsType.videoconf,
				layout: Object.keys(ViewLayout).find((key) => ViewLayout[key] === e.layout),
			}),
			copilot: () => this.copilotUiService?.onButtonClick({
				isCopilotActive: this.currentCall?.isCopilotActive ?? false,
				isCopilotFeaturesEnabled: this.currentCall?.isCopilotFeaturesEnabled ?? false,
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			}),
		};

		if (handlers[buttonName])
		{
			handlers[buttonName](event);
		}
		else
		{
			Logger.error('Button handler not found!', buttonName);
		}
	}

	/**
	 * Second trigger of the mute hint: the hold policy reports a short press that led to nothing. The
	 * anchor is resolved exactly as the first trigger resolves it, and whether the hint is due at all
	 * is answered by the notification service.
	 */
	onPushToTalkShortPress()
	{
		if (!this.notificationService?.allowMutePopup)
		{
			return;
		}

		this.notificationService?.showPushToTalkHint(
			this.layoutService?.isFolded ? null : this.viewPort?.buttons?.microphone?.elements?.icon,
		);
	}

	onCallViewToggleMuteButtonClick(event)
	{
		MediaLog.write({
			event: MediaLogEvent.MicToggleRequested,
			kind: MediaKind.Microphone,
			...this.#getMediaTrace(event.data),
			requested: !event.data.muted,
		});

		// while the system holds the input muted, a toggle would only flip a choice the user cannot hear
		// the effect of; push-to-talk still reaches the choice
		if (this.currentCall?.microphoneMutedBySystem === true && event.data.origin !== MediaSource.PushToTalk)
		{
			this.#logMicCommandDropped(this.#getMediaTrace(event.data), MediaReason.MutedBySystem, !event.data.muted);
			this.notificationService?.showMicrophoneMutedBySystem();

			return;
		}

		// the report goes out after the command, not before it: the handler applies the state
		// synchronously, but leaves silently when there is no microphone and when the user is
		// not the room speaker, and an unapplied command must not reach analytics
		this.#onCallViewToggleMuteHandler(event.data);

		const applied = Hardware.isMicrophoneMuted === event.data.muted;

		// ahead of the analytics gate: the gate also lets a mute through, and a mute must not count as
		// having used the mode. Only a successful use stops the hint, hence the applied command
		if (applied && !event.data.muted && event.data.source === Analytics.AnalyticsElement.pushToTalk)
		{
			this.notificationService?.onPushToTalkUsed();
		}

		if (!shouldSendToggleMicrophone({ source: event.data.source, muted: event.data.muted, applied }))
		{
			return;
		}

		Analytics.getInstance().onToggleMicrophone({
			muted: event.data.muted,
			source: event.data.source,
			callId: this.currentCall ? this.currentCall.uuid : 0,
			callType: Analytics.AnalyticsType.videoconf,
		});
	}

	#onCallViewToggleMuteHandler(e)
	{
		const trace = this.#getMediaTrace(e);

		if (!e.muted && !Hardware?.hasMicrophone())
		{
			this.#logMicCommandDropped(trace, MediaReason.NoDevices);

			return;
		}

		const currentRoom = this.currentCall && this.currentCall.currentRoom && this.currentCall.currentRoom();
		if (currentRoom && currentRoom.speaker != this.userId && !e.muted)
		{
			this.#logMicCommandDropped(trace, MediaReason.NotRoomSpeaker);
			this.currentCall.requestRoomSpeaker();

			return;
		}

		if (this.currentCall && !this.currentCall.microphoneId && !e.muted)
		{
			this.currentCall.setMicrophoneId(Hardware.defaultMicrophone);
		}

		Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: e.muted,
			calledProgrammatically: Boolean(e.calledProgrammatically),
			trace,
		});

		this.notificationService?.closeMutePopup();

		if (!e.muted)
		{
			if (Util.havePermissionToBroadcast('mic'))
			{
				if (this.notificationService)
				{
					this.notificationService.allowMutePopup = true;
				}
			}
			else
			{
				this.notificationService?.showRiseYouHandToTalkNotification({
					initiatorName: this.lastCalledChangeSettingsUserName,
					initiatorGender: this.lastCalledChangeSettingsUserGender,
					bindElement: this.viewPort?.buttons?.microphone?.elements?.icon ?? null,
				});
			}
		}

		if (this.#isCommonRecordStarted() && this.#canLocalRecord())
		{
			BXDesktopSystem.CallRecordMute(e.muted);
		}

		if (this.currentCall?.userId)
		{
			this.updateCallUser(this.currentCall.userId, {
				microphoneState: !e.muted && !this.currentCall.microphoneMutedBySystem,
			});
		}

		if (!this.currentCall)
		{
			this.template.$emit('setMicState', !e.muted);
		}
	}

	/**
	 * A command carries its trace when the conference itself issues it; a command of the view names
	 * only its origin, and one without either is programmatic.
	 */
	#getMediaTrace(data)
	{
		if (data?.trace)
		{
			return data.trace;
		}

		return {
			source: data?.origin ?? MediaSource.System,
			reason: data?.origin ? MediaReason.UserChoice : MediaReason.Unspecified,
		};
	}

	#logMicCommandDropped(trace, reason, requested = true)
	{
		MediaLog.write({
			event: MediaLogEvent.MicCommandDropped,
			kind: MediaKind.Microphone,
			source: trace.source,
			reason,
			requested,
		});
	}

	#logCameraToggleRejected(trace, reason, requested)
	{
		MediaLog.write({
			event: MediaLogEvent.CameraToggleRejected,
			kind: MediaKind.Camera,
			source: trace.source,
			reason,
			requested,
		});
	}

	/**
	 * The only record of the camera on entry: the engine applies the state under the trace passed in
	 * cameraTrace and leaves the record to this entry.
	 */
	#logCameraInitialState({ requested, previous, joinResult = null })
	{
		MediaLog.write({
			event: MediaLogEvent.CameraInitialState,
			kind: MediaKind.Camera,
			source: MediaSource.Join,
			reason: MediaReason.UserChoice,
			requested: Boolean(requested),
			applied: Call.Hardware.isCameraOn,
			previous,
			...(Type.isBoolean(joinResult?.isNew) ? { attachedToExisting: !joinResult.isNew } : {}),
		});
	}

	onCallViewToggleScreenSharingButtonClick(event)
	{
		if (!event?.calledProgrammatically)
		{
			Analytics.getInstance().onScreenShareBtnClick({
				callId: this.currentCall.uuid,
				callType: Analytics.AnalyticsType.videoconf,
			});
		}

		const trace = this.#getMediaTrace(event?.data);

		if (this.getFeatureState('screenSharing') === ConferenceApplication.FeatureState.Limited)
		{
			this.#logScreenShareStartBlocked(trace, MediaReason.TariffLimit);
			this.showFeatureLimitSlider('screenSharing');

			return;
		}

		if (this.getFeatureState('screenSharing') === ConferenceApplication.FeatureState.Disabled)
		{
			this.#logScreenShareStartBlocked(trace, MediaReason.Disabled);

			return;
		}

		if (this.currentCall.isScreenSharingStarted())
		{
			this.currentCall.stopScreenSharing({ reason: this.#getScreenShareStopReason(trace) });

			if (this.#isCommonRecordStarted() && this.#canLocalRecord())
			{
				BXDesktopSystem.CallRecordStopSharing();
			}

			this.floatingWindowService?.hideScreenShareWindow();
			this.layoutService?.closeWebScreenSharePopup();
		}
		else
		{
			this.#logScreenShareStartRequested(trace.source, false);
			BX.ajax.runAction('call.Call.onShareScreen', { data: { callUuid: this.currentCall.uuid } });
			this.currentCall.startScreenSharing();
			this.togglePictureInPictureCallWindow({ isForceOpen: true });
		}
	}

	#getScreenShareStopReason(trace)
	{
		const reasonsBySource = {
			[MediaSource.Button]: MediaReason.UserButton,
			[MediaSource.Hotkey]: MediaReason.Hotkey,
			[MediaSource.Pip]: MediaReason.Pip,
			[MediaSource.Popup]: MediaReason.Popup,
			[MediaSource.DesktopFloating]: MediaReason.Floating,
		};

		return reasonsBySource[trace.source] ?? trace.reason;
	}

	#logScreenShareStartRequested(source, changeSource)
	{
		MediaLog.write({
			event: MediaLogEvent.ScreenshareStartRequested,
			kind: MediaKind.Screen,
			source,
			changeSource,
			cameraOn: Hardware.isCameraOn,
		});
	}

	#logScreenShareStartBlocked(trace, reason)
	{
		MediaLog.write({
			event: MediaLogEvent.ScreenshareStartBlocked,
			kind: MediaKind.Screen,
			source: trace.source,
			reason,
		});
	}

	togglePictureInPictureCallWindow(config = {})
	{
		this.pipService?.toggle({
			...config,
			hasActiveCall: Boolean(this.currentCall),
			isFolded: this.layoutService.isFolded,
			isScreenSharing: this.currentCall?.isScreenSharingStarted() ?? false,
			enableAutoPip: this.viewPort?.enableAutoPip,
		});
	}

	#startCommonRecord(type)
	{
		const isPlainCall = this.currentCall.provider === Call.Provider.Plain;

		this.commonRecord.type = type;

		if (Call.CallCloudRecord.serviceEnabled && !isPlainCall)
		{
			const kind = type === 'audio' ? Call.CloudRecordKind.AUDIO : Call.CloudRecordKind.VIDEO;
			this.buttonStateService?.blockRecordButton();
			this.currentCall.setCloudRecordState(Call.CloudRecordStatus.STARTED, kind);

			return;
		}

		this.buttonStateService?.activateRecordButton(true);

		this.currentCall.sendLocalRecordState({
			action: Call.CallCommonRecordState.Started,
			type: this.commonRecord.type,
			date: new Date(),
		});

		this.commonRecord.state = Call.CallCommonRecordState.Started;
	}

	#stopCommonRecord()
	{
		const initiatorId = this.commonRecord.initiatorId;
		const state = this.commonRecord.state;

		this.commonRecord = this.#getDefaultCommonRecord();

		// The desktop gate says nothing about the record commands: a client without them refuses
		// the start, and the rollback has to survive that instead of failing on the same absence.
		if (this.#canLocalRecord() && Type.isFunction(window.BXDesktopSystem?.CallRecordStop))
		{
			window.BXDesktopSystem.CallRecordStop();
		}

		if (this.viewPort)
		{
			this.viewPort.setCommonRecordState(this.viewPort.getDefaultCommonRecordState());
			this.buttonStateService?.activateRecordButton(false);
		}

		if (
			state !== Call.CallCommonRecordState.Stopped
			&& this.currentCall
			&& this.currentCall.isAnyoneParticipating()
			&& initiatorId === this.currentCall.userId
		)
		{
			this.currentCall.sendLocalRecordState({
				action: Call.CallCommonRecordState.Stopped,
				userId: this.currentCall.userId,
			});
		}
	}

	/**
	 * @param { Object } event
	 * @param { string } event.data.state
	 * @param { string } event.data.kind
	 * @param { boolean } event.data.hotkey
	 */
	#onCallViewToggleVideoButtonClickHandler(e)
	{
		// the camera has been decided on since the effect failed to start, so there is nothing
		// left for a late measurement to give back
		this.backgroundPublication.forgetCameraTakenByFailure();

		const trace = this.#getMediaTrace(e);

		if (!Hardware.initialized)
		{
			this.#logCameraToggleRejected(trace, MediaReason.NoHardware, Boolean(e.video));
			writeCameraRefusal({
				reason: CameraRefusalReason.HardwareNotInitialized,
				source: CameraRefusalSource.Conference,
			});

			return;
		}

		if (e.video && Object.values(Hardware.cameraList).length === 0)
		{
			this.#logCameraToggleRejected(trace, MediaReason.NoDevices, true);
			writeCameraRefusal({
				reason: CameraRefusalReason.NoCameraDevices,
				source: CameraRefusalSource.Conference,
			});
			this.notificationService?.showCameraNotFound();

			return;
		}

		Hardware.setIsCameraOn({
			isCameraOn: e.video,
			calledProgrammatically: Boolean(e.calledProgrammatically),
			trace,
		});

		if (this.currentCall && !e.video && !this.currentCall.isScreenSharingStarted())
		{
			this.viewPort.releaseLocalMedia();
		}

		if (this.currentCall && !this.currentCall.cameraId && e.video)
		{
			this.currentCall.setCameraId(Hardware.defaultCamera);
		}

		if (!this.currentCall)
		{
			this.template.$emit('setCameraState', e.video);
		}
	}

	clearPictureInPictureDebounceForOpen()
	{
		this.pipService?.clearDebounceForOpen();
	}

	onInputFileOpenedStateUpdate(isActive)
	{
		this.pipService?.onInputFileOpenedStateUpdate(isActive, {
			hasActiveCall: Boolean(this.currentCall),
			isFolded: this.layoutService.isFolded,
			isScreenSharing: this.currentCall?.isScreenSharingStarted() ?? false,
			enableAutoPip: this.viewPort?.enableAutoPip,
		});
	}

	onDocumentBodyClick(event)
	{
		const { target } = event;

		if (target.matches('input[type="file"]'))
		{
			this.onInputFileOpenedStateUpdate(true);
		}
	}

	onWindowFocus()
	{
		if (DesktopApi.isDesktop())
		{
			this.floatingWindowService?.hideScreenShareWindow();
		}

		if (DesktopApi.isDesktop() && this.pipService?.isFileChooserActive)
		{
			this.onInputFileOpenedStateUpdate(false);
		}

		this.layoutService?.updateWindowFocusState(true);
	}

	onWindowBlur()
	{
		if (DesktopApi.isDesktop() && this.currentCall && this.currentCall.isScreenSharingStarted())
		{
			this.floatingWindowService?.showScreenShareWindow(null);
		}

		this.layoutService?.updateWindowFocusState(false);
	}

	fold(foldedCallTitle)
	{
		if (this.layoutService.isFolded)
		{
			return;
		}

		this.layoutService.fold(foldedCallTitle ?? this.params.name ?? '');
		BX.onCustomEvent(this, 'ConferenceApplication::onFold', {});
	}

	unfold(options = {})
	{
		this.layoutService.unfold(options);
		BX.onCustomEvent(this, 'ConferenceApplication::onUnfold', {});
	}

	showChat()
	{
		this.layoutService.showChat();
	}

	isFullScreen()
	{
		return this.layoutService?.isFullScreen() ?? false;
	}

	toggleFullScreen()
	{
		this.layoutService.toggleFullScreen();
	}

	enterFullScreen()
	{
		this.layoutService.enterFullScreen();
	}

	exitFullScreen()
	{
		return this.layoutService.exitFullScreen();
	}

	#waitForFullScreenExitPaint()
	{
		return new Promise((resolve) => {
			window.requestAnimationFrame(() => {
				window.requestAnimationFrame(resolve);
			});
		});
	}

	_onCallcontrolButtonClick(e)
	{
		if (!Util.canControlChangeSettings())
		{
			return;
		}

		if (this.participantsPermissionPopup)
		{
			this.participantsPermissionPopup.close();

			return;
		}

		this.participantsPermissionPopup = new ParticipantsPermissionPopup({
			targetContainer: this.viewPort.container,
			turnOffAllParticipansStream: (options) => {
				if (this.currentCall)
				{
					this.currentCall.turnOffAllParticipansStream(options);
				}

				Analytics.getInstance().onTurnOffAllParticipansStream({
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
					callType: this.getCallType(),
					typeOfStream: options.data?.typeOfStream,
				});
			},
			onPermissionChanged: (options) => {
				this.currentCall.changeSettings(options);

				if (!options.settingEnabled)
				{
					// send only when it turned off
					Analytics.getInstance().onCallSettingsChanged({
						callId: Util.getAnalyticsCallIdentifier(this.currentCall),
						callType: this.getCallType(),
						typeOfSetting: options.typeOfSetting,
						settingEnabled: options.settingEnabled,
					});
				}
			},
			onClose: () => {
				this.participantsPermissionPopup = null;
				this.notificationService?.setCallControlPanelOpen(false);
			},
			onOpen: () => {
				this.notificationService?.setCallControlPanelOpen(true);

				Analytics.getInstance().onOpenCallSettings({
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
					callType: this.getCallType(),
				});
			},
		});

		if (this.participantsPermissionPopup)
		{
			this.participantsPermissionPopup.toggle();
		}
	}

	onUpdateCallCopilotState({ isTrackRecordOn })
	{
		// The legacy engine stores this state, the JWT one derives it from its recorder and
		// exposes a getter only, so reading the portal setting here writes into a call the JWT
		// engine still owns: pull withdraws the setting under a running call
		// (Engine#onCallV2AvailabilityChanged). Ask the engine initCall() chose, and the call
		// itself: the page keeps that engine between calls, while a classic call is always served
		// by the legacy engine and always keeps the property writable.
		const callEngineStoresCopilotState = this.callEngine === Call.EngineLegacy
			|| this.currentCall?.scheme === Call.CallScheme.classic;

		if (callEngineStoresCopilotState)
		{
			this.currentCall.isCopilotActive = isTrackRecordOn;
		}

		// The view follows the announced state, not the call: the JWT engine moves its getter from
		// the recorder of this very client only (BitrixCall#onRecorderStatusChanged), while the
		// pull event about somebody else's switch merely republishes itself
		// (BitrixCall#onPullEventSwitchTrackRecordStatus). Reading the call back would leave the
		// mark of CoPilot on its previous state, the way Controller#onUpdateCallCopilotState of an
		// ordinary call never does.
		this.viewPort.updateCopilotState(isTrackRecordOn);
	}

	onCallViewFloorRequestButtonClick()
	{
		Analytics.getInstance().onFloorRequest({
			callId: this.currentCall.uuid,
			callType: Analytics.AnalyticsType.videoconf,
		});

		const floorState = this.viewPort.getUserFloorRequestState(this.callEngine.getCurrentUserId());
		const talkingState = this.viewPort.getUserTalking(this.callEngine.getCurrentUserId());

		this.viewPort.setUserFloorRequestState(this.callEngine.getCurrentUserId(), !floorState);

		if (this.currentCall)
		{
			this.currentCall.requestFloor(!floorState);
		}

		clearTimeout(this.viewPortFloorRequestTimeout);
		if (talkingState && !floorState)
		{
			this.viewPortFloorRequestTimeout = setTimeout(() => {
				if (this.currentCall)
				{
					this.currentCall.requestFloor(false);
				}
			}, 1500);
		}

		if (!floorState)
		{
			this.notificationService?.closeRiseYouHandToTalkPopup();
		}
	}

	bindCallEvents()
	{
		// Reset the QoS notification anti-spam budget at call start, not only in
		// removeCallEvents(): the legacy conference teardown (onCallDestroy sets
		// currentCall = null, then restart()) can skip removeCallEvents(), which would
		// leak a reached per-call limit into the next call in this app instance.
		this._qosNotifyLastTs = 0;
		this._qosNotifyCount = 0;
		// A share of the previous call leaks along the same path. Reporting it late is still better
		// than dropping it: the identifier it carries is that of the call it belongs to, and the state
		// left behind would turn the first local stream of the next call into the end of a share
		// nobody started.
		this.#reportScreenShareStopped();

		this.currentCall.addEventListener(Call.Event.onUserInvited, this.onCallUserInvitedHandler);
		this.currentCall.addEventListener(Call.Event.onUserJoined, this.onCallUserJoinedHandler);
		this.currentCall.addEventListener(Call.Event.onDestroy, this.onCallDestroyHandler);
		this.currentCall.addEventListener(Call.Event.onUserStateChanged, this.onCallUserStateChangedHandler);
		this.currentCall.addEventListener(Call.Event.onUserMicrophoneState, this.onCallUserMicrophoneStateHandler);
		this.currentCall.addEventListener(Call.Event.onUserCameraState, this.onCallUserCameraStateHandler);
		this.currentCall.addEventListener(Call.Event.onNeedResetMediaDevicesState, this.onNeedResetMediaDevicesStateHandler);
		this.currentCall.addEventListener(Call.Event.onUserVideoPaused, this.onCallUserVideoPausedHandler);
		this.currentCall.addEventListener(Call.Event.onLocalMediaReceived, this.onCallLocalMediaReceivedHandler);
		this.currentCall.addEventListener(Call.Event.onLocalMediaStopped, this.onCallLocalMediaStoppedHandler);
		this.currentCall.addEventListener(Call.Event.onRemoteMediaReceived, this.onCallRemoteMediaReceivedHandler);
		this.currentCall.addEventListener(Call.Event.onRemoteMediaStopped, this.onCallRemoteMediaStoppedHandler);
		this.currentCall.addEventListener(Call.Event.onRemoteMediaAvailable, this.onCallRemoteMediaAvailableHandler);
		this.currentCall.addEventListener(Call.Event.onRemoteMediaUnavailable, this.onCallRemoteMediaUnavailableHandler);
		this.currentCall.addEventListener(Call.Event.onUserVoiceStarted, this.onCallUserVoiceStartedHandler);
		this.currentCall.addEventListener(Call.Event.onUserVoiceStopped, this.onCallUserVoiceStoppedHandler);
		this.currentCall.addEventListener(Call.Event.onUserStatsReceived, this.onUserStatsReceivedHandler);
		this.currentCall.addEventListener(Call.Event.onUserScreenState, this.onCallUserScreenStateHandler);
		this.currentCall.addEventListener(Call.Event.onUserCommonRecordState, this.onCallUserCommonRecordStateHandler);
		this.currentCall.addEventListener(Call.Event.onCloudRecordStatusChanged, this.onCloudRecordStatusChangedHandler);
		this.currentCall.addEventListener(Call.Event.onUserFloorRequest, this.onCallUserFloorRequestHandler);
		this.currentCall.addEventListener(Call.Event.onMicrophoneLevel, this.onMicrophoneLevelHandler);
		this.currentCall.addEventListener(Call.Event.onCallFailure, this.onCallFailureHandler);
		this.currentCall.addEventListener(Call.Event.onJoin, this._onCallJoinHandler);
		this.currentCall.addEventListener(Call.Event.onLeave, this.onCallLeaveHandler);
		this.currentCall.addEventListener(Call.Event.onReconnecting, this.onReconnectingHandler);
		this.currentCall.addEventListener(Call.Event.onReconnected, this.onReconnectedHandler);
		this.currentCall.addEventListener(Call.Event.onReconnectingFailed, this.onReconnectingFailedHandler);
		this.currentCall.addEventListener(Call.Event.onReconnectSeriesOutcome, this.onReconnectSeriesOutcomeHandler);
		this.currentCall.addEventListener(Call.Event.onParticipantReconnecting, this._onParticipantReconnectingHandler);
		this.currentCall.addEventListener(Call.Event.onParticipantReconnected, this._onParticipantReconnectedHandler);
		this.currentCall.addEventListener(Call.Event.onUpdateLastUsedCameraId, this.onUpdateLastUsedCameraIdHandler);
		this.currentCall.addEventListener(Call.Event.onConnectionQualityChanged, this.onCallConnectionQualityChangedHandler);
		this.currentCall.addEventListener(Call.Event.onQoSStateChanged, this.onCallQoSStateChangedHandler);
		this.currentCall.addEventListener(Call.Event.onQoSNotifyRequested, this.onCallQoSNotifyRequestedHandler);
		this.currentCall.addEventListener(Call.Event.onToggleRemoteParticipantVideo, this.onCallToggleRemoteParticipantVideoHandler);
		this.currentCall.addEventListener(Call.Event.onGetUserMediaEnded, this._onGetUserMediaEndedHandler);
		this.currentCall.addEventListener(Call.Event.onGetUserMediaFailed, this._onGetUserMediaFailedHandler);
		this.currentCall.addEventListener(Call.Event.onSwitchTrackRecordStatus, this._onSwitchTrackRecordStatusHandler);
		this.currentCall.addEventListener(Call.Event.onCameraPublishing, this.onCameraPublishingHandler);
		this.currentCall.addEventListener(Call.Event.onMicrophonePublishing, this.onMicrophonePublishingdHandler);
		this.currentCall.addEventListener(Call.Event.onMicrophoneMutedBySystem, this.#onCallMicrophoneMutedBySystem);
		this.currentCall.addEventListener(Call.Event.onMicrophoneSilent, this.#onCallMicrophoneSilent);
		// a call bound after its capture may already hold the system mute, and its event has gone by;
		// the balloon is left alone: it belongs to the moment the system muted the input
		if (this.currentCall.microphoneMutedBySystem)
		{
			this.viewPort?.setMicrophoneMutedBySystem?.(true);
		}
		this.currentCall.addEventListener(Call.Event.onTurnOnCamera, this._onTurnOnCameraHandler);
		this.currentCall.addEventListener(Call.Event.onAllParticipantsAudioMuted, this._onAllParticipantsAudioMutedHandler);
		this.currentCall.addEventListener(Call.Event.onAllParticipantsVideoMuted, this._onAllParticipantsVideoMutedHandler);
		this.currentCall.addEventListener(Call.Event.onAllParticipantsScreenshareMuted, this._onAllParticipantsScreenshareHandler);
		this.currentCall.addEventListener(Call.Event.onRoomSettingsChanged, this.onRoomSettingsChangedHandler);
		this.currentCall.addEventListener(Call.Event.onUserPermissionsChanged, this.onUserPermissionsChangedHandler);
		this.currentCall.addEventListener(Call.Event.onUserRoleChanged, this.onUserRoleChangedHandler);
		this.currentCall.addEventListener(Call.Event.onYouMuteAllParticipants, this._onYouMuteAllParticipantsHandler);
		this.currentCall.addEventListener(Call.Event.onParticipantMuted, this.#onParticipantMuted);
		this.currentCall.addEventListener(Call.Event.onUserReaction, this.#onCallUserReaction);

		// what can be recorded is known only once the call and its provider are: until then the button
		// announces the route of a call that does not exist yet
		this.#syncRecordButtonPopupKind();
		// the same goes for reactions: only the call knows whether its engine can send them
		void this.#reactionsUiService.syncButton();
	}

	removeCallEvents()
	{
		// A share still running when the call ends has ended with it, and left behind it turns the
		// first local stream of the next call into the end of a share nobody started.
		this.#reportScreenShareStopped();

		this.currentCall.removeEventListener(Call.Event.onUserInvited, this.onCallUserInvitedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserJoined, this.onCallUserJoinedHandler);
		this.currentCall.removeEventListener(Call.Event.onDestroy, this.onCallDestroyHandler);
		this.currentCall.removeEventListener(Call.Event.onUserStateChanged, this.onCallUserStateChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserMicrophoneState, this.onCallUserMicrophoneStateHandler);
		this.currentCall.removeEventListener(Call.Event.onUserCameraState, this.onCallUserCameraStateHandler);
		this.currentCall.removeEventListener(Call.Event.onNeedResetMediaDevicesState, this.onNeedResetMediaDevicesStateHandler);
		this.currentCall.removeEventListener(Call.Event.onUserVideoPaused, this.onCallUserVideoPausedHandler);
		this.currentCall.removeEventListener(Call.Event.onLocalMediaReceived, this.onCallLocalMediaReceivedHandler);
		this.currentCall.removeEventListener(Call.Event.onLocalMediaStopped, this.onCallLocalMediaStoppedHandler);
		this.currentCall.removeEventListener(Call.Event.onRemoteMediaReceived, this.onCallRemoteMediaReceivedHandler);
		this.currentCall.removeEventListener(Call.Event.onRemoteMediaStopped, this.onCallRemoteMediaStoppedHandler);
		this.currentCall.removeEventListener(Call.Event.onRemoteMediaAvailable, this.onCallRemoteMediaAvailableHandler);
		this.currentCall.removeEventListener(Call.Event.onRemoteMediaUnavailable, this.onCallRemoteMediaUnavailableHandler);
		this.currentCall.removeEventListener(Call.Event.onUserVoiceStarted, this.onCallUserVoiceStartedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserVoiceStopped, this.onCallUserVoiceStoppedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserStatsReceived, this.onUserStatsReceivedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserScreenState, this.onCallUserScreenStateHandler);
		this.currentCall.removeEventListener(Call.Event.onUserCommonRecordState, this.onCallUserCommonRecordStateHandler);
		this.currentCall.removeEventListener(Call.Event.onCloudRecordStatusChanged, this.onCloudRecordStatusChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserFloorRequest, this.onCallUserFloorRequestHandler);
		this.currentCall.removeEventListener(Call.Event.onMicrophoneLevel, this.onMicrophoneLevelHandler);
		this.currentCall.removeEventListener(Call.Event.onCallFailure, this.onCallFailureHandler);
		this.currentCall.removeEventListener(Call.Event.onJoin, this._onCallJoinHandler);
		this.currentCall.removeEventListener(Call.Event.onLeave, this.onCallLeaveHandler);
		this.currentCall.removeEventListener(Call.Event.onReconnecting, this.onReconnectingHandler);
		this.currentCall.removeEventListener(Call.Event.onReconnected, this.onReconnectedHandler);
		this.currentCall.removeEventListener(Call.Event.onReconnectingFailed, this.onReconnectingFailedHandler);
		this.currentCall.removeEventListener(Call.Event.onReconnectSeriesOutcome, this.onReconnectSeriesOutcomeHandler);
		this.currentCall.removeEventListener(Call.Event.onParticipantReconnecting, this._onParticipantReconnectingHandler);
		this.currentCall.removeEventListener(Call.Event.onParticipantReconnected, this._onParticipantReconnectedHandler);
		this.currentCall.removeEventListener(Call.Event.onUpdateLastUsedCameraId, this.onUpdateLastUsedCameraIdHandler);
		this.currentCall.removeEventListener(Call.Event.onConnectionQualityChanged, this.onCallConnectionQualityChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onQoSStateChanged, this.onCallQoSStateChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onQoSNotifyRequested, this.onCallQoSNotifyRequestedHandler);
		this._qosNotifyLastTs = 0;
		this._qosNotifyCount = 0;
		this.currentCall.removeEventListener(Call.Event.onToggleRemoteParticipantVideo, this.onCallToggleRemoteParticipantVideoHandler);
		this.currentCall.removeEventListener(Call.Event.onGetUserMediaEnded, this._onGetUserMediaEndedHandler);
		this.currentCall.removeEventListener(Call.Event.onGetUserMediaFailed, this._onGetUserMediaFailedHandler);
		this.currentCall.removeEventListener(Call.Event.onSwitchTrackRecordStatus, this._onSwitchTrackRecordStatusHandler);
		this.currentCall.removeEventListener(Call.Event.onCameraPublishing, this.onCameraPublishingHandler);
		this.currentCall.removeEventListener(Call.Event.onMicrophonePublishing, this.onMicrophonePublishingdHandler);
		this.currentCall.removeEventListener(Call.Event.onMicrophoneMutedBySystem, this.#onCallMicrophoneMutedBySystem);
		this.currentCall.removeEventListener(Call.Event.onMicrophoneSilent, this.#onCallMicrophoneSilent);
		// the next call starts with its own watch, and the reset of this one never reaches us once unbound
		if (this.currentCall.microphoneMutedBySystem)
		{
			this.#onCallMicrophoneMutedBySystem({ muted: false });
		}
		this.currentCall.removeEventListener(Call.Event.onTurnOnCamera, this._onTurnOnCameraHandler);
		this.currentCall.removeEventListener(Call.Event.onAllParticipantsAudioMuted, this._onAllParticipantsAudioMutedHandler);
		this.currentCall.removeEventListener(Call.Event.onAllParticipantsVideoMuted, this._onAllParticipantsVideoMutedHandler);
		this.currentCall.removeEventListener(Call.Event.onAllParticipantsScreenshareMuted, this._onAllParticipantsScreenshareHandler);
		this.currentCall.removeEventListener(Call.Event.onRoomSettingsChanged, this.onRoomSettingsChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserPermissionsChanged, this.onUserPermissionsChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onUserRoleChanged, this.onUserRoleChangedHandler);
		this.currentCall.removeEventListener(Call.Event.onYouMuteAllParticipants, this._onYouMuteAllParticipantsHandler);
		this.currentCall.removeEventListener(Call.Event.onParticipantMuted, this.#onParticipantMuted);
		this.currentCall.removeEventListener(Call.Event.onUserReaction, this.#onCallUserReaction);
	}

	onCallUserInvited(e)
	{
		this.layoutService?.handleUserJoinEvent('onUserInvited', e, this.currentCall);
	}

	onCallUserJoined(e)
	{
		this.layoutService?.handleUserJoinEvent('onUserJoined', e, this.currentCall);
	}

	onCallUserStateChanged(e)
	{
		if (e.state !== Call.UserState.Connected && this.loopTimers[e.userId] === undefined)
		{
			this.loopConnectionQuality(e.userId, 1);
		}

		if (e.state === Call.UserState.Connected)
		{
			this.clearConnectionQualityTimer(e.userId);
			this.viewPort?.setUserConnectionQuality(e.userId, 5);
		}

		if (
			e.state === Call.UserState.Idle
			&& e.previousState === Call.UserState.Connected
			&& !this.#canCloudRecord()
			&& e.userId === this.commonRecord.initiatorId
		)
		{
			this.#stopCommonRecord();
		}

		this.viewPort?.setUserState(e.userId, e.state);
		this.updateCallUser(e.userId, { state: e.state });

		if (e.state === Call.UserState.Idle && e.previousState === Call.UserState.Connected)
		{
			this.layoutService?.handleUserEvent('onUserLeft', e);
		}

		if (!this.#isCommonRecordStarted())
		{
			this.buttonStateService?.unblockRecordButton();
		}
	}

	onCallUserMicrophoneState(e)
	{
		this.layoutService?.handleUserEvent('onUserMicrophoneState', e);
	}

	onCallUserCameraState(e)
	{
		this.layoutService?.handleUserEvent('onUserCameraState', e);
	}

	onNeedResetMediaDevicesState()
	{
		const trace = { source: MediaSource.System, reason: MediaReason.ResetMediaState };
		MediaLog.write({
			event: MediaLogEvent.MicForcedReset,
			kind: MediaKind.Microphone,
			...trace,
			level: MediaLogLevel.Warning,
			cameraOffToo: true,
			microphoneMuted: Call.Hardware.isMicrophoneMuted,
			cameraOn: Call.Hardware.isCameraOn,
		});
		Call.Hardware.setIsMicrophoneMuted({ isMicrophoneMuted: true, trace });
		Call.Hardware.setIsCameraOn({ isCameraOn: false, trace });
		this.notificationService?.showMediaDevicesResetStateHint();
	}

	onCallUserVideoPaused(e)
	{
		this.layoutService?.handleUserEvent('onUserVideoPaused', e);
	}

	// Every local stream of the call arrives here, a camera switch included, so the share is
	// reported by the change of its state and not by the stream that carried the news.
	#syncScreenSharingState()
	{
		const isScreenSharing = this.currentCall.isScreenSharingStarted();
		const wasScreenSharingReported = this.screenShareStartTime !== null;

		this.viewPort.setButtonActive('screen', isScreenSharing);

		if (isScreenSharing)
		{
			if (!wasScreenSharingReported)
			{
				this.screenShareStartTime = new Date();
				this.screenShareCallId = this.currentCall.uuid;
				Analytics.getInstance().onScreenShareStarted({
					callId: this.screenShareCallId,
					callType: Analytics.AnalyticsType.videoconf,
				});
			}

			this.togglePictureInPictureCallWindow({ mediaReceived: true });

			if (!DesktopApi.isDesktop())
			{
				this.layoutService?.showWebScreenSharePopup(
					Call.WebScreenSharePopup,
					this.viewPort.getButtonElement('screen'),
					() => this.onCallViewToggleScreenSharingButtonClick({ data: { origin: MediaSource.Popup } }),
					this.viewPort.container,
				);
			}

			this.viewPort.updateButtons();

			return;
		}

		this.#reportScreenShareStopped();

		this.togglePictureInPictureCallWindow({ mediaReceived: true });
		this.floatingWindowService?.hideScreenShareWindow();
		this.layoutService?.closeWebScreenSharePopup();
	}

	/**
	 * The end of a share is reported from every path a share can end on, and each of them has to
	 * report it rather than forget it: the time of the start is the only state of a share there is,
	 * and the analytics sends whatever it is told. Hence the guard - without it a path that never
	 * saw a share begin would report its end anyway.
	 */
	#reportScreenShareStopped()
	{
		if (this.screenShareStartTime === null)
		{
			return;
		}

		Analytics.getInstance().onScreenShareStopped({
			callId: this.screenShareCallId,
			callType: Analytics.AnalyticsType.videoconf,
			status: Analytics.AnalyticsStatus.success,
			screenShareLength: Util.getTimeInSeconds(this.screenShareStartTime),
		});

		this.screenShareStartTime = null;
		this.screenShareCallId = null;
	}

	onCallLocalMediaStopped(e)
	{
		if (this.viewPort && e.kind === 'audio')
		{
			Call.Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: true,
				trace: { source: MediaSource.System, reason: MediaReason.TrackEnded },
			});
		}
	}

	onCallRemoteMediaReceived(e)
	{
		this.layoutService?.handleMediaEvent(e);
	}

	onCallRemoteMediaStopped(e)
	{
		this.layoutService?.handleMediaEvent({ ...e, stopped: true });
	}

	onCallUserVoiceStarted(e)
	{
		// before the local branch: it returns unconditionally, and the silence limit must see every
		// signal - otherwise the countdown stops being reset and the limit cuts off real speech
		this.viewPort?.notifySpeechSignal({ userId: e.userId, local: e.local }, true);

		if (e.local)
		{
			if (this.currentCall.muted && this.notificationService?.allowMutePopup)
			{
				this.notificationService?.showMicMutedNotification(
					this.layoutService?.isFolded
						? null
						: this.viewPort?.buttons?.microphone?.elements?.icon,
				);
			}

			return;
		}

		this.layoutService?.handleUserEvent('onUserVoiceStarted', e);

		if (e.userId === this.viewPort?.localUser?.id)
		{
			this.viewPort?.setUserFloorRequestState(e.userId, false);
		}

		this.updateCallUser(e.userId, { talking: true, floorRequestState: false });
	}

	onCallUserVoiceStopped(e)
	{
		this.viewPort?.notifySpeechSignal({ userId: e.userId, local: e.local }, false);

		if (!e.local)
		{
			this.updateCallUser(e.userId, { talking: false });
		}

		this.layoutService?.handleUserEvent('onUserVoiceStopped', e);
	}

	onUserStatsReceived(e)
	{
		this.viewPort?.setUserStats(e.userId, e.report, e.mediaServerId);
	}

	onCallUserScreenState(e)
	{
		this.layoutService?.handleScreenStateEvent(e, this.currentCall);
		this.updateCallUser(e.userId, { screenState: e.screenState });
	}

	onCloudRecordStatusChanged(event)
	{
		this.recordingUiService?.trackCloudRecordStateChange({
			currentUserId: this.controller.getUserId(),
			eventUserId: event.userId,
			newState: event.commonRecordState.state,
			recordType: event.commonRecordState.type,
			previousState: this.commonRecord.state,
			commonRecordInfo: this.commonRecord.info,
			callId: this.currentCall.uuid,
			callType: Analytics.AnalyticsType.videoconf,
		});

		this.commonRecord.state = event.commonRecordState.state;
		this.commonRecord.initiatorId = event.initiatorId;

		if (Util.isCommonRecordStateInactive(event.commonRecordState.state))
		{
			this.commonRecord.info = null;
			this.commonRecord.initiatorId = null;
		}
		else
		{
			this.commonRecord.info = structuredClone(event.commonRecordState);
		}

		this.recordingUiService?.updateView(event.commonRecordState, {
			type: 'cloudRecord',
			userId: event.userId,
			currentUserId: this.controller.getUserId(),
			justJoined: event.justJoined,
			eventRecordState: event.commonRecordState,
		});
	}

	onCallUserFloorRequest(e)
	{
		this.layoutService?.handleUserEvent('onUserFloorRequest', e);
	}

	onMicrophoneLevel(e)
	{
		this.layoutService?.handleUserEvent('onMicrophoneLevel', e);
	}

	onCallConnectionQualityChanged(e)
	{
		this.layoutService?.handleUserEvent('onConnectionQualityChanged', e);
	}

	onCallQoSStateChanged(e)
	{
		this.layoutService?.handleUserEvent('onQoSStateChanged', e);

		// Local 'bad' from the local resolver (no server notify): show the bad-connection
		// notification with per-call anti-spam, mirroring the main CallController. Server-sourced
		// notifications arrive via onCallQoSNotifyRequested (notify=true) instead.
		if (Call.isQoSEnabled()
			&& Number(e.userId) === Number(this.params.userId)
			&& e.qosState === 'bad'
			&& e.source !== 'server'
			&& this.notificationService)
		{
			const now = Date.now();
			const withinInterval = this._qosNotifyLastTs > 0
				&& (now - this._qosNotifyLastTs) < this._qosNotifyMinIntervalMs;
			const reachedLimit = this._qosNotifyCount >= this._qosNotifyMaxPerCall;
			if (!withinInterval && !reachedLimit)
			{
				this.notificationService.showQoSBadNotification();
				this._qosNotifyLastTs = now;
				this._qosNotifyCount += 1;
			}
		}
	}

	onCallQoSNotifyRequested(e)
	{
		this.notificationService?.showQoSBadNotification();
	}

	onCallToggleRemoteParticipantVideo(e)
	{
		this.notificationService?.handleRemoteParticipantVideoToggle(e.isVideoShown);
	}

	onGetUserMediaFailed(data)
	{
		this.notificationService?.showGetUserMediaFailedNotification(data);
	}

	onCameraPublishing(e)
	{
		// the view keeps one blocked flag per button, so releasing our hold must not lift a block
		// another reason still holds: a missing right to broadcast video blocks this button too
		if (e.publishing || Util.havePermissionToBroadcast('cam'))
		{
			this.buttonStateService?.updatePublishingState('camera', e.publishing);
		}

		this.viewPort?.updateButtons();
	}

	onMicrophonePublishingd(e)
	{
		if (e.publishing)
		{
			this.buttonStateService?.blockMicrophoneButton();
		}
		else
		{
			this.buttonStateService?.unblockMicrophoneButton();
		}

		this.viewPort?.updateButtons();
	}

	onTurnOnCamera()
	{
		this.#onCallViewToggleVideoButtonClickHandler({
			video: true,
			calledProgrammatically: true,
			trace: { source: MediaSource.Quality, reason: MediaReason.Unspecified },
		});
	}

	onAllParticipantsAudioMuted(e)
	{
		this._onAllParticipantsMuted(e, 'audio');
	}

	onAllParticipantsVideoMuted(e)
	{
		this._onAllParticipantsMuted(e, 'video');
	}

	onAllParticipantsScreenshareMuted(e)
	{
		this._onAllParticipantsMuted(e, 'screenshare');
	}

	onRoomSettingsChanged(e)
	{
		const result = this.notificationService?.showRoomSettingsChangedNotification(e.data, this.userId);

		if (this.viewPort && !result?.isAllow)
		{
			this.viewPort.setAllUserPermissionToSpeakState(false);
		}

		if (this.participantsPermissionPopup)
		{
			this.participantsPermissionPopup.updateStatePermissions();
		}

		if (e.data?.eft === true && e.data?.act === 'audio' && !Util.havePermissionToBroadcast('mic'))
		{
			this.lastCalledChangeSettingsUserName = result?.initiatorName ?? '';
			this.lastCalledChangeSettingsUserGender = result?.initiatorGender ?? 'M';
			this.notificationService?.showRiseYouHandToTalkNotification({
				initiatorName: this.lastCalledChangeSettingsUserName,
				initiatorGender: this.lastCalledChangeSettingsUserGender,
				bindElement: this.viewPort?.buttons?.microphone?.elements?.icon,
			});
		}

		this.viewPort?.updateButtons();
		this.#updateCamMicButtonsPermissions();
	}

	onUserPermissionsChanged(e)
	{
		if (!e.data?.allow)
		{
			const floorState = this.viewPort?.getUserFloorRequestState(this.callEngine?.getCurrentUserId());

			if (floorState)
			{
				this.onCallViewFloorRequestButtonClick();
			}
		}

		this.notificationService?.showPermissionsChangedNotification(e.data);

		if (this.viewPort)
		{
			this.viewPort.setUserPermissionToSpeakState(e.data?.toUserId, e.data?.allow);
		}

		this.viewPort?.updateButtons();
		this.#updateCamMicButtonsPermissions();
	}

	onUserRoleChanged(e)
	{
		const content = this.notificationService?.getRoleChangedNotificationContent(e.data, this.userId);

		if (content)
		{
			this.notificationService?.showNotification(content);
		}

		if (this.viewPort)
		{
			this.viewPort.updateButtons();
			this.viewPort.updateFloorRequestNotification();
		}

		this.#updateCamMicButtonsPermissions();
	}

	#updateCamMicButtonsPermissions()
	{
		const canBroadcastMic = Util.havePermissionToBroadcast('mic');

		this.buttonStateService?.updatePermissionButtons(Util.havePermissionToBroadcast('cam'), canBroadcastMic);

		if (!canBroadcastMic)
		{
			// all three ways the right can be revoked - permissions, role, room settings - end up
			// here, and none of them touches the state of the microphone
			this.viewPort?.notifyBroadcastRightLost();
		}
	}

	onYouMuteAllParticipants(e)
	{
		this.notificationService?.showYouMuteAllNotification(e);
	}

	#onParticipantMuted = (e) => {
		const { data } = e;
		const { toUserId, track } = data || {};

		this.notificationService?.showParticipantMutedNotification(data, this.params.userId);

		const isMutedForMe = Number(toUserId) === this.params.userId && track?.muted === true;
		const isRegularUser = Util.isRegularUser(Util.getCurrentUserRole());
		const trace = { source: MediaSource.RemoteAdmin, reason: MediaReason.AdminPersonal };
		if (!isMutedForMe || !isRegularUser)
		{
			return;
		}

		switch (track?.type)
		{
			case ParticipantTrackType.AUDIO:
				this.#onCallViewToggleMuteHandler({ muted: true, calledProgrammatically: true, trace });
				break;
			case ParticipantTrackType.VIDEO:
				this.#onCallViewToggleVideoButtonClickHandler({ video: false, calledProgrammatically: true, trace });
				break;
			case ParticipantTrackType.SCREENSHARE:
				if (this.currentCall?.isScreenSharingStarted())
				{
					this.onCallViewToggleScreenSharingButtonClick({ calledProgrammatically: true, data: { trace } });
				}
				break;
			default:
				break;
		}
	};

	#onCallMicrophoneMutedBySystem = ({ muted }) => {
		this.viewPort?.setMicrophoneMutedBySystem?.(muted);

		if (muted)
		{
			this.notificationService?.showMicrophoneMutedBySystem();
		}
		else
		{
			this.notificationService?.closeMicrophoneMutedBySystem();
		}

		// the own row of the participant list shows what the button shows
		if (this.currentCall?.userId)
		{
			this.updateCallUser(this.currentCall.userId, {
				microphoneState: !Call.Hardware.isMicrophoneMuted && !muted,
			});
		}
	};

	#onCallMicrophoneSilent = () => {
		this.notificationService?.showNotification(Loc.getMessage('CALL_MICROPHONE_NO_SIGNAL'));
	};

	removeAdditionalEvents()
	{
		window.removeEventListener('focus', () => this.onWindowFocus());
		window.removeEventListener('blur', () => this.onWindowBlur());
		document.body.removeEventListener('click', (evt) => this.onDocumentBodyClick(evt));
	}

	onCallRemoteMediaAvailable(e)
	{
		this.viewPort?.trackAvailabilityChanged(e.userId, e.kind, e.available);
	}

	onCallRemoteMediaUnavailable(e)
	{
		this.viewPort?.trackAvailabilityChanged(e.userId, e.kind, e.available);
	}

	// Kept as public surface of the application: the rule itself lives in Util.isLegacyCall.
	isLegacyCall(provider, scheme = null): boolean
	{
		return Util.isLegacyCall(provider, scheme);
	}

	getCallType()
	{
		return Analytics.AnalyticsType.videoconf;
	}

	loopConnectionQuality(userId, quality, timeout = 200)
	{
		if (this.viewPort)
		{
			this.loopTimers[userId] = setTimeout(() => {
				this.viewPort.setUserConnectionQuality(userId, quality);
				const newQuality = quality >= 4 ? 1 : quality + 1;
				this.loopConnectionQuality(userId, newQuality, timeout);
			}, timeout);
		}
	}

	clearConnectionQualityTimer(userId)
	{
		if (this.loopTimers[userId] !== undefined)
		{
			clearTimeout(this.loopTimers[userId]);
			delete this.loopTimers[userId];
		}
	}

	_onAllParticipantsMuted(e, type)
	{
		this.notificationService?.showAllParticipantsMutedNotification(e, type);

		const trace = e?.reason === 'settings'
			? { source: MediaSource.RoomSettings, reason: MediaReason.RoomSettings }
			: { source: MediaSource.RemoteAll, reason: MediaReason.AdminAll };
		if (!Util.isRegularUser(Util.getCurrentUserRole()))
		{
			return;
		}

		if (type === 'audio')
		{
			this.#onCallViewToggleMuteHandler({ muted: true, calledProgrammatically: true, trace });
		}
		else if (type === 'video')
		{
			this.#onCallViewToggleVideoButtonClickHandler({ video: false, calledProgrammatically: true, trace });
		}
		else if (type === 'screenshare' && this.currentCall.isScreenSharingStarted())
		{
			this.onCallViewToggleScreenSharingButtonClick({ calledProgrammatically: true, data: { trace } });
		}
	}

	onCallJoin(e)
	{
		if (!e.local)
		{
			return;
		}

		if (!this.isViewerMode())
		{
			this.buttonStateService?.unblockFloorRequestAndScreenButtons();
			this.checkAvailableCamera();
			this.checkAvailableMicrophone();
		}

		if (this.viewPort.getConnectedUserCount(false))
		{
			this.buttonStateService?.unblockRecordButton();
		}

		this.viewPort.setUiState(ViewUiState.Connected);
	}

	onCallLeave(e)
	{
		if (!e.local)
		{
			return;
		}

		const refusal = this.#takeServerRefusal(e.call);
		const outcome = refusal ? this.#showServerRefusal(refusal) : null;
		if (outcome === 'screen')
		{
			// The screen of the refusal stays: the call is taken down without the leave closing the window.
			// The destroy removes the listeners, so the regular teardown of the leave never comes.
			this.viewPort?.notifyConnectionLost();
			this.notificationService?.closeReconnectingBalloon();
			this.#stopRecordOnLeave();
			this.#destroyFailedCall();

			return;
		}

		this.layoutService?.closeWebScreenSharePopup();

		this.#stopRecordOnLeave();

		this.togglePictureInPictureCallWindow({ isForceClose: true });

		if (this.getActiveCallUsers().length === 0)
		{
			Analytics.getInstance().onFinishCall({
				callId: this.currentCall?.uuid,
				callType: Analytics.AnalyticsType.videoconf,
				status: Analytics.AnalyticsStatus.lastUserLeft,
				chatId: this.currentCall?.associatedEntity.id,
				callUsersCount: this.getCallUsers(true).length,
				callLength: Util.getTimeInSeconds(this.currentCall.startDate),
			});
		}

		if (outcome === 'roomClosed')
		{
			this.#endCallOnClosedRoom();

			return;
		}

		this.endCall();
	}

	#stopRecordOnLeave()
	{
		// Best-effort record_stop for cloud recording when this leave actually ends the call:
		// on last-user-left the engine auto-hangups and emits onLeave (onDestroy sees no record state).
		// No Plain branch here: a conference is always a group call (never a Plain 1-on-1).
		if (
			this.currentCall
			&& this.#canCloudRecord()
			&& this.#isCommonRecordStarted()
			&& this.getActiveCallUsers().length === 0
		)
		{
			this.recordingUiService?.trackCloudRecordStopOnDisconnect(
				this.currentCall.uuid,
				Analytics.AnalyticsType.videoconf,
				this.commonRecord.info,
				false,
			);
		}

		this.#stopCommonRecord();

		this.commonRecord.state = Call.CallCommonRecordState.Stopped;
		this.commonRecord.type = Call.CallCommonRecordType.None;
	}

	onCallDestroy(e)
	{
		// At the very top: currentCall is cleared below, and with it the identifier of the series.
		// Only CallLegacy reaches the conference by this event alone: its destroy() raises no onLeave.
		this.#reconnectSeriesReporter.reportCallLost();

		// Best-effort record_stop for cloud recording when the call is destroyed externally.
		// Must run before currentCall is cleared, as the call uuid is read below.
		if (
			this.#canCloudRecord()
			&& this.#isCommonRecordStarted()
			&& this.commonRecord.initiatorId === this.userId
		)
		{
			this.recordingUiService?.trackCloudRecordStopOnDisconnect(
				this.currentCall.uuid,
				Analytics.AnalyticsType.videoconf,
				this.commonRecord.info,
				false,
			);
		}

		// Also before currentCall is cleared: this path skips removeCallEvents() entirely, because
		// restart() below reads the call this line empties.
		this.#reportScreenShareStopped();

		this.#pendingServerRefusal = null;
		this.currentCall = null;

		if (this.promotedToAdminTimeout)
		{
			clearTimeout(this.promotedToAdminTimeout);
		}

		this.floatingWindowService?.hideScreenShareWindow();
		this.layoutService?.closeWebScreenSharePopup();
		this.notificationService?.closeRiseYouHandToTalkPopup();

		this.#stopCommonRecord();

		this.restart();
	}

	onCheckDevicesSave(changedValues)
	{
		if (changedValues.camera)
		{
			Call.Hardware.defaultCamera = changedValues.camera;
		}

		if (changedValues.microphone)
		{
			Call.Hardware.defaultMicrophone = changedValues.microphone;
		}

		if (changedValues.audioOutput)
		{
			Call.Hardware.defaultSpeaker = changedValues.audioOutput;
		}

		if (changedValues.enableMicAutoParameters)
		{
			Call.Hardware.enableMicAutoParameters = changedValues.enableMicAutoParameters;
		}
	}

	setCameraState(state)
	{
		Call.Hardware.setIsCameraOn({
			isCameraOn: state,
			trace: { source: MediaSource.Join, reason: MediaReason.Unspecified },
		});
	}
	/* endregion 01. Call methods */

	/* region 02. Component methods */
	/* region 01. General actions */
	isChatShowed()
	{
		return this.getConference().common.showChat;
	}

	toggleChat()
	{
		const rightPanelMode = this.getConference().common.rightPanelMode;

		switch (rightPanelMode)
		{
			case RightPanelMode.hidden: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.chat });
				this.viewPort.setButtonActive('chat', true);

				break;
			}

			case RightPanelMode.chat: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.hidden });
				this.viewPort.setButtonActive('chat', false);

				break;
			}

			case RightPanelMode.users: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.split });
				this.viewPort.setButtonActive('chat', true);

				break;
			}

			case RightPanelMode.split: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.users });
				this.viewPort.setButtonActive('chat', false);

				break;
			}
		// No default
		}
	}

	toggleUserList()
	{
		const rightPanelMode = this.getConference().common.rightPanelMode;

		switch (rightPanelMode)
		{
			case RightPanelMode.hidden: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.users });
				this.viewPort.setButtonActive('users', true);

				break;
			}

			case RightPanelMode.users: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.hidden });
				this.viewPort.setButtonActive('users', false);

				break;
			}

			case RightPanelMode.chat: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.split });
				this.viewPort.setButtonActive('users', true);

				break;
			}

			case RightPanelMode.split: {
				this.controller.getStore().dispatch('conference/changeRightPanelMode', { mode: RightPanelMode.chat });
				this.viewPort.setButtonActive('users', false);

				break;
			}
		// No default
		}
	}

	pinUser(user)
	{
		if (!this.viewPort)
		{
			return false;
		}
		this.viewPort.pinUser(user.id);
		this.viewPort.setLayout(ViewLayout.Centered);
	}

	unpinUser()
	{
		if (!this.viewPort)
		{
			return false;
		}
		this.viewPort.unpinUser();
	}

	changeBackground()
	{
		if (!Call.Hardware)
		{
			return false;
		}
		Call.BackgroundDialog.open();
	}

	openChat(user)
	{
		DesktopApi.emitToMainWindow('bxConferenceOpenChat', [user.id]);
	}

	openProfile(user)
	{
		DesktopApi.emitToMainWindow('bxConferenceOpenProfile', [user.id]);
	}

	setDialogInited()
	{
		this.dialogInited = true;
		const dialogData = this.getDialogData();
		document.title = dialogData.name;
	}

	changeVideoconfUrl(newUrl)
	{
		window.history.pushState('', '', newUrl);
	}

	sendNewMessageNotify(params)
	{
		const MAX_LENGTH = 40;
		const AUTO_HIDE_TIME = 4000;

		if (!this.checkIfMessageNotifyIsNeeded(params))
		{
			return false;
		}
		const text = Utils.text.purify(params.message.text, params.message.params, params.files);
		let avatar = '';
		let userName = '';

		// avatar and username only for non-system messages
		if (params.message.senderId > 0 && params.message.system !== 'Y')
		{
			const messageAuthor = this.controller.getStore().getters['users/get'](params.message.senderId, true);
			userName = messageAuthor.name;
			avatar = messageAuthor.avatar;
		}

		Notifier.notify({
			id: `im-videconf-${params.message.id}`,
			title: userName,
			icon: avatar,
			text,
		});

		return true;
	}

	checkIfMessageNotifyIsNeeded(params)
	{
		if (!Util.isConferenceChatEnabled())
		{
			return false;
		}

		const rightPanelMode = this.getConference().common.rightPanelMode;

		return (
			!Utils.device.isMobile()
			&& params.chatId === this.getChatId()
			&& (rightPanelMode !== RightPanelMode.chat || rightPanelMode !== RightPanelMode.split)
			&& params.message.senderId !== this.controller.getUserId()
			&& !this.getConference().common.error
		);
	}

	onInputFocus(e)
	{
		this.viewPort.setHotKeyTemporaryBlock(true);
	}

	onInputBlur(e)
	{
		this.viewPort.setHotKeyTemporaryBlock(false);
	}

	setReconnectingCameraId(id)
	{
		this.reconnectingCameraId = id;

		if (id)
		{
			this.updateCameraSettingsInCurrentCallAfterReconnecting(id);
		}
	}

	updateCameraSettingsInCurrentCallAfterReconnecting(cameraId) {
		if (this.currentCall.cameraId === cameraId)
		{
			return;
		}

		const devicesList = Call.Hardware.getCameraList();

		if (!devicesList.find((device) => device.deviceId === cameraId))
		{
			return;
		}

		this.currentCall.setCameraId(cameraId);
		this.setReconnectingCameraId(null);
	}

	onUpdateLastUsedCameraId()
	{
		const cameraId = this.currentCall.cameraId;
		if (cameraId)
		{
			this.lastUsedCameraId = cameraId;
		}
	}

	onReconnecting(e)
	{
		// before the provider check below: the connection is lost whatever the provider is
		this.viewPort?.notifyConnectionLost();

		if (
			!(this.currentCall.provider === Call.Provider.Bitrix || this.currentCall.provider === Call.Provider.Plain)
		)
		{
			return false;
		}

		this.notificationService?.showReconnectingBalloon();

		// The report goes last: the interface tells the user about every attempt, the report wants one
		// event per series, and a failure of the report must not cost the user the notice.
		this.#reconnectSeriesReporter.reportSeriesStarted(e);
	}

	onReconnected(e)
	{
		this.setReconnectingCameraId(this.lastUsedCameraId);
		if (
			!(this.currentCall.provider === Call.Provider.Bitrix || this.currentCall.provider === Call.Provider.Plain)
		)
		{
			// todo: restore after fixing balloon resurrection issue
			// related to multiple simultaneous calls to the balloon manager
			// now it's enabled for Bitrix24 calls as a temp solution
			return false;
		}

		// noinspection UnreachableCodeJS
		this.notificationService?.closeReconnectingBalloon();

		// The report goes last: a failure of the telemetry must not cost the user the picture back.
		this.#reconnectSeriesReporter.reportSeriesRecovered(e);
	}

	onReconnectingFailed(e)
	{
		this.#reconnectSeriesReporter.reportSeriesFailed(e?.error);
		this.#rememberServerRefusal(e);
	}

	// No provider check, unlike the handlers above: those gate the balloon, and this one has no
	// interface of its own. Only a plain engine raises the event, and an outcome of a series the
	// reporter never saw start goes nowhere.
	onReconnectSeriesOutcome(e)
	{
		this.#reconnectSeriesReporter.reportSeriesOutcome(e);
	}

	_onParticipantReconnecting(e)
	{
	}

	_onParticipantReconnected(e)
	{
		if (e?.participant?.userId && this.viewPort?.wrappedView?.users)
		{
			const callUser = this.viewPort.wrappedView.users[e.participant.userId];
			if (callUser)
			{
				callUser.showLastVideoFrame();
			}
		}
	}

	setUserWasRenamed()
	{
		if (this.viewPort)
		{
			if (this.viewPort.localUser)
			{
				this.viewPort.localUser.userModel.wasRenamed = true;
			}
		}
	}
	/* endregion 01. General actions */

	/* region 02. Store actions */
	setError(errorCode)
	{
		const currentError = this.getConference().common.error;
		// if user kicked from call - dont show him end of call form
		if (currentError && currentError === ConferenceErrorCode.kickedFromCall)
		{
			return;
		}

		this.controller.getStore().commit('conference/setError', { errorCode });
	}

	toggleSmiles()
	{
		this.controller.getStore().commit('conference/toggleSmiles');
	}

	setJoinType(joinWithVideo)
	{
		this.controller.getStore().commit('conference/setJoinType', { joinWithVideo });
	}

	setConferenceStatus(conferenceStarted)
	{
		this.controller.getStore().commit('conference/setConferenceStatus', { conferenceStarted });
	}

	setConferenceHasErrorInCall(hasErrorInCall)
	{
		this.controller.getStore().commit('conference/setConferenceHasErrorInCall', { hasErrorInCall });
	}

	setConferenceStartDate(conferenceStartDate)
	{
		this.controller.getStore().commit('conference/setConferenceStartDate', { conferenceStartDate });
	}

	setUserReadyToJoin()
	{
		this.controller.getStore().commit('conference/setUserReadyToJoin');
	}

	updateCallUser(userId, fields)
	{
		this.controller.getStore().dispatch('call/updateUser', { id: userId, fields });
	}
	/* endregion 02. Store actions */

	/* region 03. Rest actions */
	setUserName(name)
	{
		return new Promise((resolve, reject) => {
			this.restClient
				.callMethod('call.user.update', {
					name,
					chat_id: this.getChatId(),
				})
				.then(resolve)
				.catch((error) => {
					reject(error);
				});
		});
	}

	checkPassword(password)
	{
		return new Promise((resolve, reject) => {
			this.restClient
				.callMethod('call.videoconf.password.check', { password, alias: this.params.alias })
				.then((result) => {
					if (result.data() === true)
					{
						this.restClient.setPassword(password);
						this.controller.getStore().commit('conference/common', {
							passChecked: true,
						});

						this.initUserComplete();
						resolve();
					}
					else
					{
						reject();
					}
				})
				.catch((result) => {
					console.error('Password check error', result);
				});
		});
	}

	changeLink()
	{
		return new Promise((resolve, reject) => {
			this.restClient
				.callMethod('call.videoconf.share.change', {
					dialog_id: this.getDialogId(),
				})
				.then(() => {
					resolve();
				})
				.catch((error) => {
					reject(error);
				});
		});
	}
	/* endregion 03. Rest actions */
	/* endregion 02. Component methods */

	/* endregion 02. Methods */

	/* region 03. Utils */
	ready()
	{
		if (this.inited)
		{
			const promise = new BX.Promise();
			promise.resolve(this);

			return promise;
		}

		return this.initPromise;
	}

	getConference()
	{
		return this.controller.getStore().state.conference;
	}

	isBroadcast()
	{
		return this.getConference().common.isBroadcast;
	}

	getBroadcastPresenters()
	{
		return this.getConference().common.presenters;
	}

	isExternalUser()
	{
		return Boolean(this.getUserHash());
	}

	getCallConfig(videoEnabled: Boolean, joinExisting: Boolean, callUuid: String): Object
	{
		const dialogData = this.getDialogData() ?? {};
		const ownerId = Number(dialogData.ownerId ?? dialogData.owner ?? 0) || 0;
		const managerIds = Array.isArray(dialogData.managerList) ? dialogData.managerList.map(Number) : [];

		const callConfig = {
			videoEnabled,
			type: Call.Type.Permanent,
			entityType: 'chat',
			entityId: this.getDialogId(),
			provider: Call.Provider.Bitrix,
			enableMicAutoParameters: Call.Hardware.enableMicAutoParameters,
			joinExisting: Boolean(joinExisting),
			token: this.callToken,
			cameraTrace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
			chatInfo: {
				advanced: {
					chatType: 'videoconf',
					entityData1: '',
					entityData2: '',
					entityData3: '',
					entityId: this.getDialogId(),
					entityType: 'VIDEOCONF',
				},
				avatar: '/bitrix/js/im/images/blank.gif',
				avatarColor: '#ab7761',
				id: this.getDialogId(),
				chatId: this.getChatId(),
				name: this.params.conferenceTitle,
				type: 'chat',
				userCounter: dialogData.userCounter,
				ownerId,
				managerIds,
			},
		};

		if (callUuid)
		{
			callConfig.roomId = callUuid;
		}

		return callConfig;
	}

	getChatId()
	{
		return parseInt(this.params.chatId);
	}

	getDialogId()
	{
		return this.params.dialogId;
	}

	getDialogData()
	{
		if (!this.dialogInited)
		{
			return false;
		}

		return this.controller.getStore().getters['dialogues/get'](this.getDialogId());
	}

	getHost()
	{
		return location.origin || '';
	}

	getStartupErrorCode()
	{
		return this.params.startupErrorCode ? this.params.startupErrorCode : '';
	}

	isHttps()
	{
		return location.protocol === 'https:';
	}

	getUserHash()
	{
		return this.getConference().user.hash;
	}

	getUserHashCookie()
	{
		let userHash = '';

		const cookie = Cookie.get(null, 'BITRIX_CALL_HASH');
		if (typeof cookie === 'string' && /^[\da-f]{32}$/.test(cookie))
		{
			userHash = cookie;
		}

		return userHash;
	}

	switchToSessAuth()
	{
		this.restClient.restClient.queryParams = undefined;

		return true;
	}

	#getDefaultCommonRecord()
	{
		return {
			state: Call.CallCommonRecordState.Stopped,
			type: Call.CallCommonRecordType.None,
			initiatorId: null,
			info: null,
		};
	}

	/* endregion 03. Utils */
}

ConferenceApplication.FeatureState = {
	Enabled: 'enabled',
	Disabled: 'disabled',
	Limited: 'limited',
};

export { ConferenceApplication };

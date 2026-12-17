import { Loc, Browser, Dom, Type, Text, Tag, Reflection, ZIndexManager, Extension } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { Center as NotificationCenter } from 'ui.notification';

import { LocalStorage } from 'im.lib.localstorage';
import { SoundType, DesktopBroadcastAction } from 'im.v2.const';
import { DesktopBroadcastManager } from 'im.v2.lib.desktop';
import { DesktopApi, DesktopFeature } from 'im.v2.lib.desktop-api';

import { resolveCallWindowName } from 'call.lib.a11y';
import { Analytics, shouldSendToggleMicrophone, toAnalyticsErrorStatus } from 'call.lib.analytics';
import { CallTokenManager } from 'call.lib.call-token-manager';
import {
	MediaKind,
	MediaLog,
	MediaLogEvent,
	MediaLogLevel,
	MediaReason,
	MediaSource,
	type MediaTrace,
} from 'call.lib.media-log';
import { CallLogContextRegistry, CallSettingsManager, type CallLogContext } from 'call.lib.settings-manager';

import { CallAI } from './call_ai';
import {
	MediaStreamsKinds,
	RecorderStatus,
	CloudRecordKind,
	CloudRecordStatus,
	JoinResponseError,
} from './call_api.js';
import { CallCloudRecord, CallCommonRecordState, CallCommonRecordType } from './call_common_record';
import { CameraStateReason, Hardware } from './call_hardware';
import { BroadcastRequestChannel } from 'call.infrastructure.broadcast-channel';
import { BackgroundDialog } from 'call.lib.background-dialog';
import { IncomingCall } from 'call.application.incoming';
import { BitrixCallLegacy } from './engine/bitrix_call_legacy';
import {
	CallEngine,
	UserState,
	Provider,
	CallState,
	CallEvent,
	DisconnectReason,
	CallScheme,
	StartCallErrorCode,
} from './engine/engine';
import { CallEngineLegacy } from './engine/engine_legacy';
import { PlainCall } from './engine/plain_call';
import { SimpleVAD } from './engine/simple_vad';
import { UnsupportedBrowserFeatures } from './engine/unsupported_features_in_browsers';
import { VoximplantCall } from './engine/voximplant_call';
import { BackgroundPublication, canPublishProcessedVideo } from './background-publication';
import { CallStreamManager } from './media-stream-manager';
import { ButtonStateService } from './services/button-state-service';
import { decideSlotAction, SlotDecision } from './services/call-slot-policy';
import { CopilotUiService } from './services/copilot-ui-service';
import { DocumentEditorService } from './services/document-editor-service';
import { FeedbackUiService } from './services/feedback-ui-service';
import { FloatingWindowService } from './services/floating-window-service';
import { HangupOptionsUiService } from './services/hangup-options-ui-service';
import { LayoutService } from './services/layout-service';
import { NotificationService } from './services/notification-service';
import { PictureInPictureService } from './services/picture-in-picture-service';
import { ReactionsUiService } from './services/reactions-ui-service';
import { RecordingUiService } from './services/recording-ui-service';
import { TabBlinker } from './services/tab-blinker.js';
import { CallTabNotifier } from './services/call-tab-notifier.js';
import Util, { CALL_ALREADY_FINISHED_EVENT } from './util';
import {
	CameraBlockCause,
	CameraRefusalReason,
	CameraRefusalSource,
	writeCameraRefusal,
} from './utils/camera-refusal-log';
import { CopilotAttemptDirection } from './utils/copilot-attempt-direction';
import { CopilotAutostartWindow } from './utils/copilot-autostart-window';
import { CopilotOwnAttempt } from './utils/copilot-own-attempt';
import { getUnknownErrorType } from './utils/get-unknown-error-type';
import { isBusinessLeaveReason } from './utils/is-business-leave-reason';
import { isOwnInvite } from './utils/is-own-invite';
import { isUserCancellation, UserCancellationCode } from './utils/is-user-cancellation';
import { resolveCallEngineClass } from './utils/reactions-availability';
import { ReconnectSeriesReporter } from './utils/reconnect-series-reporter';
import {
	classifyServerRefusal,
	CONFERENCE_ROOM_CLOSED_DESKTOP_EVENT,
	isLegacyRefusalCode,
	ServerRefusalKind,
} from './utils/server-refusal';
import { shouldMuteMicrophoneOnPermissionChange } from './utils/should-mute-microphone-on-permission-change';
import { VideoStrategy } from './video_strategy';
import { type CallView } from 'call.lib.view-contract';
import { CopilotNotifyType } from './view/copilot-notify';
import { CopilotPopup } from './view/copilot-popup';
import {
	ViewEvent,
	ViewLayout,
	ViewUiState,
	ViewSize,
	ViewRoomState,
	ControllerEvent,
} from 'call.mapping';
import { MediaRenderer } from './view/media-renderer';
import { ParticipantsPermissionPopup } from './view/participants-permission-popup';
import { LobbyManager } from 'call.component.lobby';
import { WebScreenSharePopup } from './web_screenshare_popup';
import { isQoSEnabled } from './qos/qos-config';

import './css/call-overlay.css';

// onOpenVideoConference/onPromoViewed come from call.mapping's ControllerEvent — they are the
// only two events call.lib.call-manager wires up via #buildEngineContext's ControllerEvent
// listener map. onViewStateChanged/onCallJoined/onCallLeft/onCallDestroyed are call.core-internal
// and stay local string literals; they are not part of that cross-extension contract.
const Events = {
	onViewStateChanged: 'onViewStateChanged',
	onOpenVideoConference: ControllerEvent.onOpenVideoConference,
	onPromoViewed: ControllerEvent.onPromoViewed,
	onCallJoined: 'onCallJoined',
	onCallLeft: 'onCallLeft',
	onCallDestroyed: 'onCallDestroyed',
};

const ViewState = {
	Opened: 'Opened',
	Closed: 'Closed',
	Folded: 'Folded',
};

const DocumentType = {
	Resume: 'resume',
	Blank: 'blank',
};

const FeatureState = {
	Enabled: 'enabled',
	Disabled: 'disabled',
	Limited: 'limited',
};

const DOC_CREATED_EVENT = 'CallController::documentCreated';

const DEFAULT_GENDER = 'M';

const CallControllerBroadcastAction = {
	stopIncomingRingtone: 'stopIncomingRingtone',
	claimIncomingRingtone: 'claimIncomingRingtone',
	checkIncomingRingtoneOwner: 'checkIncomingRingtoneOwner',
	releaseIncomingRingtone: 'releaseIncomingRingtone',
};

const IncomingCallHandledReason = {
	declined: 'declined',
};

const INCOMING_CALL_HANDLED_STORAGE_PREFIX = 'call_controller_handled_';
const INCOMING_CALL_GENERATION_STORAGE_PREFIX = 'call_controller_generation_';
const INCOMING_RINGTONE_OWNER_STORAGE_PREFIX = 'call_controller_ringtone_owner_';
const INCOMING_CALL_HANDLED_STORAGE_TTL = 24 * 60 * 60;
const INCOMING_RINGTONE_OWNER_STORAGE_TTL = 60;
const INCOMING_RINGTONE_OWNER_SETTLE_DELAY = 50;
const INCOMING_RINGTONE_BROADCAST_RECLAIM_DELAY = 1000;

type IncomingCallGeneration = {
	inviteId: string,
	inviteTimestamp: number,
};

// Suppress per-user state notifications (declined/busy/failed) in large chats
// to avoid spamming the screen on group calls.
const LARGE_CHAT_NOTIFICATION_THRESHOLD = 20;

const ANSWER_CALL_TOKEN_TIMEOUT_MS = 10000;

export function shouldUnblockAddUserOnAnswer(
	provider,
	isGroupCall,
	isLegacyMobile,
	canShowUserSelector,
	isGuest = false,
): boolean
{
	return !isGroupCall && shouldUnblockAddUserOnConnected(
		provider,
		isLegacyMobile,
		canShowUserSelector,
		isGuest,
	);
}

// The one-to-one call hands the button back once the peer connects or answers; for a guest it must stay
// blocked, otherwise the denial holds only until the call is answered.
export function shouldUnblockAddUserOnConnected(
	provider,
	isLegacyMobile,
	canShowUserSelector,
	isGuest = false,
): boolean
{
	return provider === Provider.Plain && !isLegacyMobile && canShowUserSelector && !isGuest;
}

type UserData = {
	id: number,
	name: string,
	avatar: string,
	avatar_hr: string,
	role: string,
	gender: string,
};

type InviteParams = {
	viewElement: HTMLElement,
	bindElement: HTMLElement,
	zIndex: number,
	darkMode: boolean,
	idleUsers: number[],
	allowNewUsers: boolean,
	onDestroy: () => void,
	onSelect: ({ user: UserData }) => void,
};

type Closer = {
	close: () => void,
};

type MessengerFacade = {
	getDefaultZIndex: () => number,
	isThemeDark: () => boolean,
	getContainer: () => HTMLElement,
	openMessenger: (dialogId: string) => Promise,
	openHistory: (dialogId: string) => Promise,
	openSettings: (params: any) => void,
	openHelpArticle: (string) => void,
	isPromoRequired: (string) => boolean,
	isMessengerOpen: () => boolean,
	isSliderFocused: () => boolean,
	showUserSelector?: (params: InviteParams) => Promise<Closer>,

	getMessageCount: () => number,
	getCurrentDialogId: () => string,

	repeatSound: (string, number, boolean) => void,
	stopRepeatSound: (string, boolean) => void,
};

export class CallController extends EventEmitter
{
	currentCall: BitrixCallLegacy | PlainCall | VoximplantCall | null;
	currentCallIsNew: false;
	callNotification: ?IncomingCall;
	viewPort: ?CallView;
	incomingCallIds: Set<string | number>;
	finishedIncomingCallIds: Set<string | number>;
	incomingCallGenerations: Map<string | number, IncomingCallGeneration>;
	incomingCallGenerationByCall: WeakMap<object, IncomingCallGeneration>;
	ringingCallId: ?(string | number);
	incomingRingtoneOwnerId: string;
	language: string;
	incomingVideoStrategyType: string;
	formatRecordDate: string;
	messengerFacade: MessengerFacade;

	#onCallUserCommonRecordStateHandler;
	#onCloudRecordStatusChangedHandler;

	#onSwitchTrackRecordStatusHandler;
	#onRecorderStatusChangedHandler;
	#onFullScreenChangeHandler;
	#onChangeMicrophonePermissionHandler;
	// serializes the one-time effect republish against rapid mode switching in the dialog
	// what the camera publishes against what the user chose; shared with the conference so both
	// screens carry the effect the same way
	#backgroundPublication;

	// True while a plain-JWT createCall is in flight; keeps leaveCurrentCall from aborting v2/join.
	#pendingCreateCallIsPlainJwt = false;

	// The element that held focus when the call gesture happened; the window returns focus to it on close.
	#pendingOpener = null;

	// last seen broadcast rights, so a loss is written once and not on every rights update
	#hadBroadcastRight = { cam: true, screenshare: true };

	#onCallFailureHandler;
	#onReconnectSeriesOutcomeHandler;
	#onCameraRecoveryFailedHandler;
	#onCommonRecordMenuHandler;
	#onPiPViewBodyClickHandler;
	#onPushToTalkShortPressHandler;

	// Calls where the user explicitly picked a microphone; hot-plug must not override that choice.
	#callsWithManualMicrophone = new WeakSet();

	// A recorder status arriving without a mark answers somebody else's command and is not reported
	// as ours.
	#copilotOwnAttempt = new CopilotOwnAttempt();
	#copilotAutostartWindow = new CopilotAutostartWindow();

	// One analytics event per reconnect series on each end of it; the engines limit reconnect events
	// differently, so the decision belongs here.
	#reconnectSeriesReporter = new ReconnectSeriesReporter({
		getCall: () => this.currentCall,
		getCallId: () => Util.getAnalyticsCallIdentifier(this.currentCall),
		getCallType: () => this.getCallType(),
		isVpnActive: () => this.#isVpnConnected(),
	});

	#tabBlinker = new TabBlinker();
	#callTabNotifier = new CallTabNotifier(this.#tabBlinker, {
		blinkTitle: (name) => Loc.getMessage('CALL_MULTI_TAB_BLINK_TITLE', { '#CALL_NAME#': name }),
		notificationTitle: (name) => Loc.getMessage('CALL_MULTI_TAB_NOTIFICATION_TITLE', { '#CALL_NAME#': name }),
		notificationBody: Loc.getMessage('CALL_MULTI_TAB_NOTIFICATION_BODY'),
	});

	#alreadyFinishedShownUuids = new Set();

	// A stop code of the balancer comes twice: as ReconnectingFailed, then as the failure or the leave it turns
	// into. It is kept from the first to be shown at the second, once.
	#pendingServerRefusal: ?{
		callId: string | number,
		callUuid: string | number,
		kind: string,
		wasConnected: boolean,
		isLegacy: boolean,
	} = null;

	// The call whose window was closed for a closed room; a failure it still raises is not shown.
	#closedRoomCallUuid: ?string = null;

	#onIncomingCallHandledStorageChange = (event) => {
		const [storageEvent] = event.getData() ?? [];
		this.handleIncomingCallHandledStorageEvent(storageEvent);
	};

	#reactionsUiService = new ReactionsUiService({
		getCall: () => this.currentCall,
		getViewPort: () => this.viewPort,
		getContainer: () => this.container,
		getUserId: () => this.userId,
		log: (...args) => this.log(...args),
	});

	#onCallAlreadyFinished = (event) => {
		const { callUuid } = event.getData() || {};
		if (!callUuid || this.#alreadyFinishedShownUuids.has(callUuid))
		{
			return;
		}

		// The call of an open window leaves the regular way: the window closes and the media is released.
		if (this.currentCall?.uuid === callUuid && this.viewPort)
		{
			this.#reconnectSeriesReporter.reportCallLost();
			this.#storeHandledIncomingCall(this.currentCall);
			this.#closedRoomCallUuid = callUuid;
			this.leaveCurrentCall();
		}
		// Otherwise, if the dead call is the one currently ringing, drop it synchronously:
		// mark it answered/declined, close its card, tear down its connection and
		// clear currentCall. Closing the card alone leaves currentCall set, which
		// makes prepareIncomingCall reject the next incoming call until a deferred
		// Pull finish clears it — or forever if the recovery request fails.
		else if (this.currentCall?.uuid === callUuid)
		{
			// The room the reconnect went after is gone, and this branch folds the call up on its own,
			// past every other point where an open series would learn its outcome.
			this.#reconnectSeriesReporter.reportCallLost();

			this.answeredOrDeclinedCalls.add(Util.getCallIdentifier(this.currentCall));
			this.#storeHandledIncomingCall(this.currentCall);
			this.closeCallNotification();
			this.#teardownCallConnection();
			this.currentCall = null;
		}

		this.#showCallAlreadyFinishedToast(callUuid);
	};

	#showCallAlreadyFinishedToast(callUuid): boolean
	{
		if (!callUuid || this.#alreadyFinishedShownUuids.has(callUuid))
		{
			return false;
		}
		this.#alreadyFinishedShownUuids.add(callUuid);
		// Bound the dedup set so it cannot grow unbounded over a long session.
		if (this.#alreadyFinishedShownUuids.size > 100)
		{
			const oldest = this.#alreadyFinishedShownUuids.values().next().value;
			this.#alreadyFinishedShownUuids.delete(oldest);
		}

		NotificationCenter.notify({
			content: Text.encode(Loc.getMessage('CALL_ALREADY_FINISHED_NOTIFICATION')),
			position: 'top-right',
			autoHideDelay: 5000,
			closeButton: true,
		});

		return true;
	}

	#startingCallLogContext: ?CallLogContext = null;

	// Live snapshot for accident log records; must stay cheap and exception-free
	#provideCallLogContext = (): CallLogContext => {
		const call = this.currentCall;
		const startingContext = this.#startingCallLogContext;

		// During a call switch the previous call lingers in currentCall (hangup is async),
		// so a mid-join to a different room must win over the stale live call
		if (Type.isStringFilled(startingContext?.roomId) && call?.uuid !== startingContext.roomId)
		{
			return startingContext;
		}

		if (call)
		{
			return {
				roomId: Type.isStringFilled(call.uuid) ? call.uuid : undefined,
				callId: this.#toCallLogNumber(call.id),
				chatId: this.#toCallLogNumber(call.associatedEntity?.chatId),
			};
		}

		return startingContext ?? {};
	};

	constructor(config)
	{
		super();
		this.setEventNamespace('BX.Call.Controller');

		const needInit = BX.prop.getBoolean(config, 'init', true);

		this.language = config.language || 'en';
		this.incomingVideoStrategyType = config.incomingVideoStrategyType || VideoStrategy.Type.AllowAll;
		this.formatRecordDate = config.formatRecordDate || 'd.m.Y';

		this.messengerFacade = config.messengerFacade;

		this.inited = false;
		this.debug = false;

		this.container = null;

		this.localStream = null;
		this.audioRingtone = SoundType.ringtoneModern;
		this.incomingRingtoneOwnerId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

		// for setting the camera after reconnect
		this.lastUsedCameraId = null;
		this.reconnectingCameraId = null;

		this.childCall = null;
		this.invitePopup = null;
		/** @var {VideoStrategy} this.currentCall */
		this.videoStrategy = null;

		this.isHttps = window.location.protocol === 'https:';
		this.callWithLegacyMobile = false;
		this.cameraBlockedForLegacyMobile = false;

		this.featureScreenSharing = FeatureState.Enabled;

		this.screenShareStartTime = null;

		this.commonRecord = this.#getDefaultCommonRecord();

		this.autoCloseCallView = true;

		this.talkingUsers = {};

		this.promotedToAdminTimeoutValue = 10 * 1000; // 10 sec
		this.promotedToAdminTimeout = null;

		this.clickLinkInterceptor = null;

		this._callViewState = ViewState.Closed;

		this.answeredOrDeclinedCalls = new Set();
		this.answeredElsewhereCalls = new Set();
		this.incomingCallIds = new Set();
		this.finishedIncomingCallIds = new Set();
		this.incomingCallGenerations = new Map();
		this.incomingCallGenerationByCall = new WeakMap();
		this.ringingCallId = null;
		this.broadcastRingtoneOwnerCallId = null;
		this.incomingRingtoneStartTimeout = null;
		this.incomingRingtoneStartPending = false;
		this.incomingRingtoneBroadcastReclaimTimeout = null;

		this.#initHandlers();

		this.hideIncomingCallTimeout = 0;
		this.ignoreDeclinedCallsTimeout = {};
		this.ignoreIncomingNotificationTimeouts = {};
		this.callViewFloorRequestTimeout = null;

		this.resizeObserver = new BX.ResizeObserver(this._onResize.bind(this));

		this.loopTimers = {};

		this.lastCalledChangeSettingsUserName = BX.message('CALL_DEFAULT_NAME_OF_MODERATOR');
		this.lastCalledChangeSettingsUserGender = 'M';

		this.isCallHangupButtonPressed = false;

		this.callMultiBroadcastClient = null;

		this.savedScreenStream = null;

		// P4.T2: QoS 'bad' notification anti-spam guard for legacy/local path (per-call counters).
		// Defaults: minimum 60 s between notifications; max 3 per call.
		this._qosNotifyMinIntervalMs = 60000;
		this._qosNotifyMaxPerCall = 3;
		this._qosNotifyLastTs = 0;
		this._qosNotifyCount = 0;

		CallLogContextRegistry.registerProvider(this.#provideCallLogContext);

		if (needInit)
		{
			this.init();
			this.#subscribeEvents(config);
			EventEmitter.subscribe(CALL_ALREADY_FINISHED_EVENT, this.#onCallAlreadyFinished);
			EventEmitter.subscribe('onLocalStorageSet', this.#onIncomingCallHandledStorageChange);
			EventEmitter.subscribe('onLocalStorageRemove', this.#onIncomingCallHandledStorageChange);
		}
	}

	#initHandlers()
	{
		this.#initCallHandlers();
		this.#initViewHandlers();

		this._onBeforeUnloadHandler = this._onBeforeUnload.bind(this);
		this._onImTabChangeHandler = this._onImTabChange.bind(this);
		this._onUpdateChatCounterHandler = this._onUpdateChatCounter.bind(this);

		this._onChildCallFirstMediaHandler = this.#onChildCallFirstMedia.bind(this);
		this._onChildCallFirstUserJoinedHandler = this.#onChildCallFirstUserJoined.bind(this);

		this._onWindowFocusHandler = this._onWindowFocus.bind(this);
		this._onWindowBlurHandler = this._onWindowBlur.bind(this);
		this._onDocumentVisibilityChangeHandler = this._onDocumentVisibilityChange.bind(this);
		this._onDocumentBodyClickHandler = this._onDocumentBodyClick.bind(this);

		this.#onFullScreenChangeHandler = this.#onFullScreenChange.bind(this);
		this.#onChangeMicrophonePermissionHandler = this.#onChangeMicrophonePermission.bind(this);
		// the effect reaches the participants the same way here and in the public conference:
		// both screens run this over their own call, and only the voice is theirs
		this.#backgroundPublication = new BackgroundPublication({
			getCall: () => this.currentCall,
			log: (...args) => this.log(...args),
			notify: (message) => this.notificationService?.showNotification(message),
		});
	}

	#initCallHandlers()
	{
		this._onCallDestroyHandler = this._onCallDestroy.bind(this);
		this._onCallUserStateChangedHandler = this._onCallUserStateChanged.bind(this);
		this._onNeedResetMediaDevicesStateHandler = this._onNeedResetMediaDevicesState.bind(this);
		this._onRemoteMediaAvailableHandler = this._onRemoteMediaAvailable.bind(this);
		this._onRemoteMediaUnavailableHandler = this._onRemoteMediaUnavailable.bind(this);
		this._onCameraPublishingHandler = this._onCameraPublishing.bind(this);
		this._onMicrophonePublishingdHandler = this._onMicrophonePublishingd.bind(this);
		this._onCallLocalMediaReceivedHandler = this._onCallLocalMediaReceived.bind(this);
		this._onCallLocalMediaStoppedHandler = this._onCallLocalMediaStopped.bind(this);
		this._onCallLocalScreenUpdatedHandler = this._onCallLocalScreenUpdated.bind(this);
		this._onCallLocalCameraFlipHandler = this._onCallLocalCameraFlip.bind(this);
		this._onCallLocalCameraFlipInDesktopHandler = this._onCallLocalCameraFlipInDesktop.bind(this);
		this._onCallToggleRemoteParticipantVideoHandler = this._onCallToggleRemoteParticipantVideo.bind(this);
		this._onTurnOnCameraHandler = this._onTurnOnCamera.bind(this);
		this._onYouMuteAllParticipantsHandler = this._onYouMuteAllParticipants.bind(this);
		this._onRoomSettingsChangedHandler = this._onRoomSettingsChanged.bind(this);
		this._onUserPermissionsChangedHandler = this._onUserPermissionsChanged.bind(this);
		this._onUserRoleChangedHandler = this._onUserRoleChanged.bind(this);
		this._onUserStatsReceivedHandler = this._onUserStatsReceived.bind(this);
		this._onNetworkProblemHandler = this._onNetworkProblem.bind(this);
		this._onReconnectingHandler = this._onReconnecting.bind(this);
		this._onReconnectedHandler = this._onReconnected.bind(this);
		this._onReconnectingFailedHandler = this._onReconnectingFailed.bind(this);
		this.#onReconnectSeriesOutcomeHandler = this.#onReconnectSeriesOutcome.bind(this);
		this.#onCameraRecoveryFailedHandler = this.#onCameraRecoveryFailed.bind(this);
		this._onParticipantReconnectingHandler = this._onParticipantReconnecting.bind(this);
		this._onParticipantReconnectedHandler = this._onParticipantReconnected.bind(this);
		this._onCustomMessageHandler = this._onCustomMessage.bind(this);
		this._onCallLeaveHandler = this._onCallLeave.bind(this);
		this._onCallJoinHandler = this._onCallJoin.bind(this);
		this._onGetUserMediaEndedHandler = this.#onGetUserMediaEnded.bind(this);
		this._onGetUserMediaFailedHandler = this.#onGetUserMediaFailed.bind(this);
		this._onUpdateLastUsedCameraIdHandler = this._onUpdateLastUsedCameraId.bind(this);
		this.#onSwitchTrackRecordStatusHandler = this.#onSwitchTrackRecordStatus.bind(this);
		this.#onRecorderStatusChangedHandler = this.#onRecorderStatusChanged.bind(this);
		this._onSpeakerDeviceChangedHandler = this._onSpeakerDeviceChanged.bind(this);
		this.#onCallUserCommonRecordStateHandler = this.#onCallUserCommonRecordState.bind(this);
		this.#onCloudRecordStatusChangedHandler = this.#onCloudRecordStatusChanged.bind(this);

		this._onCallUserInvitedHandler = this._onCallUserInvited.bind(this);
		this._onCallUserJoinedHandler = this._onCallUserJoined.bind(this);
		this._onCallUserMicrophoneStateHandler = this._onCallUserMicrophoneState.bind(this);
		this._onCallUserCameraStateHandler = this._onCallUserCameraState.bind(this);
		this._onCallUserVideoPausedHandler = this._onCallUserVideoPaused.bind(this);
		this._onCallUserScreenStateHandler = this._onCallUserScreenState.bind(this);
		this._onCallUserFloorRequestHandler = this._onCallUserFloorRequest.bind(this);
		this._onCallUserReactionHandler = this._onCallUserReaction.bind(this);
		this._onCallRemoteMediaReceivedHandler = this._onCallRemoteMediaReceived.bind(this);
		this._onCallRemoteMediaStoppedHandler = this._onCallRemoteMediaStopped.bind(this);
		this._onCallBadNetworkIndicatorHandler = this._onCallBadNetworkIndicator.bind(this);
		this._onCallConnectionQualityChangedHandler = this._onCallConnectionQualityChanged.bind(this);
		this._onCallQoSStateChangedHandler     = this._onCallQoSStateChanged.bind(this);
		this._onCallQoSNotifyRequestedHandler  = this._onCallQoSNotifyRequested.bind(this);
		this._onCallUserVoiceStartedHandler = this._onCallUserVoiceStarted.bind(this);
		this._onCallUserVoiceStoppedHandler = this._onCallUserVoiceStopped.bind(this);
		this._onAllParticipantsAudioMutedHandler = this._onAllParticipantsAudioMuted.bind(this);
		this._onAllParticipantsVideoMutedHandler = this._onAllParticipantsVideoMuted.bind(this);
		this._onAllParticipantsScreenshareMutedHandler = this._onAllParticipantsScreenshareMuted.bind(this);
		this._onCallTrackSubscriptionFailedHandler = this._onCallTrackSubscriptionFailed.bind(this);
		this.#onCallFailureHandler = this.#onCallFailure.bind(this);
		this._onCallMicrophoneLevelHandler = this._onCallMicrophoneLevel.bind(this);
		this._onCallJoinRoomOfferHandler = this._onCallJoinRoomOffer.bind(this);
		this._onCallJoinRoomHandler = this._onCallJoinRoom.bind(this);
		this._onCallLeaveRoomHandler = this._onCallLeaveRoom.bind(this);
		this._onCallTransferRoomSpeakerHandler = this._onCallTransferRoomSpeaker.bind(this);
	}

	#initViewHandlers()
	{
		this._onCallViewShowHandler = this._onCallViewShow.bind(this);
		this._onCallViewCloseHandler = this._onCallViewClose.bind(this);
		this._onCallViewButtonClickHandler = this._onCallViewButtonClick.bind(this);
		this._onCallViewBodyClickHandler = this._onCallViewBodyClick.bind(this);
		this._onCallViewReplaceCameraHandler = this._onCallViewReplaceCamera.bind(this);
		this._onCallViewReplaceMicrophoneHandler = this._onCallViewReplaceMicrophone.bind(this);
		this._onCallViewSetCentralUserHandler = this._onCallViewSetCentralUser.bind(this);
		this._onCallViewChangeNoiseSuppressionHandler = this._onCallViewChangeNoiseSuppression.bind(this);
		this._onCallViewChangeMicAutoParamsHandler = this._onCallViewChangeMicAutoParams.bind(this);
		this._onCallViewChangeFaceImproveHandler = this._onCallViewChangeFaceImprove.bind(this);
		this._onCallViewOpenAdvancedSettingsHandler = this._onCallViewOpenAdvancedSettings.bind(this);
		this._onCallViewReplaceSpeakerHandler = this._onCallViewReplaceSpeaker.bind(this);
		this._onCallViewHasMainStreamHandler = this._onCallViewHasMainStream.bind(this);
		this._onCallViewTurnOffParticipantMicHandler = this._onCallViewTurnOffParticipantMic.bind(this);
		this._onCallViewTurnOffParticipantCamHandler = this._onCallViewTurnOffParticipantCam.bind(this);
		this._onCallViewTurnOffParticipantScreenshareHandler = this._onCallViewTurnOffParticipantScreenshare.bind(this);
		this._onCallViewAllowSpeakPermissionHandler = this._onCallViewAllowSpeakPermission.bind(this);
		this._onCallViewDisallowSpeakPermissionHandler = this._onCallViewDisallowSpeakPermission.bind(this);
		this._onCallToggleSubscribeHandler = this._onCallToggleSubscribe.bind(this);
		this._onCallUserClickHandler = this._onCallUserClick.bind(this);
		this._onPipCloseHandler = this._onPipClose.bind(this);
		this.#onCommonRecordMenuHandler = this.#onCommonRecordMenu.bind(this);
		this.#onPiPViewBodyClickHandler = this.#onPiPViewBodyClick.bind(this);
		this._onChangeVideoQualityHandler = this._onChangeVideoQuality.bind(this);
		this._onAudioElementCreatedHandler = this._onAudioElementCreated.bind(this);
		this.#onPushToTalkShortPressHandler = this.#onPushToTalkShortPress.bind(this);
	}

	#subscribeEvents(config)
	{
		const eventKeys = Object.keys(Events);
		for (const eventName of eventKeys)
		{
			if (Type.isFunction(config.events[eventName]))
			{
				this.subscribe(Events[eventName], config.events[eventName]);
			}
		}
	}

	get userId()
	{
		return Number(BX.message('USER_ID'));
	}

	get activeSpeakerManager()
	{
		if (this.currentCall?.provider === Provider.Bitrix && this.currentCall.speakerManager)
		{
			return this.currentCall.speakerManager;
		}

		return null;
	}

	get callViewState()
	{
		return this._callViewState;
	}

	set callViewState(newState)
	{
		if (this.callViewState == newState)
		{
			return;
		}
		this._callViewState = newState;
		this.emit(Events.onViewStateChanged, {
			callViewState: newState,
		});
	}

	init()
	{
		BX.addCustomEvent(window, 'CallEvents::incomingCall', this.onIncomingCall.bind(this));
		BX.addCustomEvent('onPullEvent-call', this.#onPullSelfAnswerElsewhere.bind(this));
		BX.addCustomEvent('onPullEvent-call', this.#onPullCallFinish.bind(this));
		Hardware.subscribe(Hardware.Events.deviceChanged, this._onDeviceChange.bind(this));
		Hardware.subscribe(Hardware.Events.onChangeMirroringVideo, this._onCallLocalCameraFlipHandler);
		Hardware.subscribe(Hardware.Events.onChangeMicrophonePermission, this.#onChangeMicrophonePermissionHandler);
		Hardware.subscribe(Hardware.Events.onChangeCameraPermission, this.#onChangeCameraPermission);
		// the capture layer offers the effect only where the call can carry it; this is what tells it
		Hardware.setProcessedVideoCarrierCheck(() => canPublishProcessedVideo(this.currentCall));
		this.#backgroundPublication.attach();

		window.addEventListener('blur', this._onWindowBlurHandler);
		window.addEventListener('focus', this._onWindowFocusHandler);
		document.addEventListener('visibilitychange', this._onDocumentVisibilityChangeHandler);
		document.body.addEventListener('click', this._onDocumentBodyClickHandler);

		if (DesktopApi.isDesktop())
		{
			DesktopApi.subscribe('BXForegroundChanged', (focus) => {
				if (focus)
				{
					this._onWindowDesktopFocus();
				}
				else
				{
					this._onWindowDesktopBlur();
				}
			});

			DesktopApi.subscribe('BXScreenMediaSharing', (id, title, x, y, width, height, app) => {
				MediaLog.write({
					event: MediaLogEvent.ScreenshareDesktopSourceSelected,
					kind: MediaKind.Screen,
					sourceType: String(id ?? '').split(':')[0],
					app: MediaLog.describeDeviceId(app),
					width,
					height,
				});
				this.floatingWindowService?.showScreenShareWindow({ title, x, y, width, height, app });
			});

			DesktopApi.subscribe(Hardware.Events.onChangeMirroringVideo, this._onCallLocalCameraFlipInDesktopHandler);

			DesktopApi.subscribe('BXVpnStatusChange', (status) => {
				if (status)
				{
					this.notificationService?.showVpnIsActiveNotification();
				}
			});

			// The conference window closes together with its notifications, so its closed room is told here.
			DesktopApi.subscribe(CONFERENCE_ROOM_CLOSED_DESKTOP_EVENT, (callUuid) => {
				this.#showCallAlreadyFinishedToast(callUuid);
			});
		}

		if (window.VoxImplant)
		{
			VoxImplant.getInstance().addEventListener(
				VoxImplant.Events.MicAccessResult,
				this.voxMicAccessResult.bind(this),
			);
		}

		window.addEventListener('beforeunload', this._onBeforeUnloadHandler);
		BX.addCustomEvent('OnDesktopTabChange', this._onImTabChangeHandler);

		BX.addCustomEvent(window, 'onImUpdateCounterMessage', this._onUpdateChatCounter.bind(this));

		BX.garbage(this.destroy, this);

		this.callMultiBroadcastClient = new BroadcastRequestChannel('call_controller_multi_channel');

		this.callMultiBroadcastClient.executer((payload) => this.handleCallMultiBroadcastRequest(payload));

		CallEngine.multiBroadcastClient.executer(() => Boolean(this.viewPort));

		this.inited = true;
	}

	handleCallMultiBroadcastRequest({ callUuid, silent, action, callId, reason, generation, ownerId })
	{
		if (action === CallControllerBroadcastAction.releaseIncomingRingtone)
		{
			if (
				ownerId === this.incomingRingtoneOwnerId
				|| this.ringingCallId !== callId
				|| !this.currentCall
				|| Util.getCallIdentifier(this.currentCall) !== callId
			)
			{
				return false;
			}

			this.#startIncomingRingtone();

			return true;
		}

		if (action === CallControllerBroadcastAction.claimIncomingRingtone)
		{
			if (
				!Type.isStringFilled(ownerId)
				|| this.ringingCallId !== callId
				|| !this.currentCall
				|| Util.getCallIdentifier(this.currentCall) !== callId
			)
			{
				return false;
			}

			if (ownerId < this.incomingRingtoneOwnerId)
			{
				this.#stopIncomingRingtone(callId, false, true);
				this.#scheduleIncomingRingtoneBroadcastReclaim(callId);

				return false;
			}

			return true;
		}

		if (action === CallControllerBroadcastAction.checkIncomingRingtoneOwner)
		{
			return ownerId === this.incomingRingtoneOwnerId
				&& this.ringingCallId === callId
				&& this.currentCall
				&& Util.getCallIdentifier(this.currentCall) === callId;
		}

		if (action === CallControllerBroadcastAction.stopIncomingRingtone)
		{
			if (!this.#isCurrentIncomingCallGeneration(callId, generation))
			{
				return false;
			}

			this.#handleIncomingCallHandledInAnotherTab(callId, reason);

			return;
		}

		const hasActiveCall = this.currentCall?.uuid === callUuid && Boolean(this.viewPort);

		if (hasActiveCall && !silent)
		{
			if (DesktopApi.isDesktop())
			{
				BXDesktopSystem.SetActiveTab();

				return true;
			}

			if (this.currentCall?.provider === Provider.Plain)
			{
				this.#callTabNotifier.notify(Text.decode(this.currentCall?.associatedEntity.name ?? ''));

				return true;
			}

			return false;
		}

		if (hasActiveCall)
		{
			return true;
		}

		if (silent)
		{
			return this.messengerFacade?.isCallJoinedOnDevice?.(callUuid) ?? false;
		}

		return false;
	}

	handleIncomingCallHandledStorageEvent({ key, value, oldValue } = {})
	{
		if (Type.isStringFilled(key) && key.startsWith(INCOMING_RINGTONE_OWNER_STORAGE_PREFIX))
		{
			if (value === null)
			{
				return this.#handleIncomingRingtoneOwnerStorageRemoveEvent(key, oldValue);
			}

			return this.#handleIncomingRingtoneOwnerStorageEvent(key, value);
		}

		if (
			!Type.isStringFilled(key)
			|| !key.startsWith(INCOMING_CALL_HANDLED_STORAGE_PREFIX)
		)
		{
			return false;
		}

		const storedValue = this.#getIncomingCallHandledStorageValue(key);
		const callId = this.#getIncomingCallHandledMarkerCallId(value);
		if (
			`${INCOMING_CALL_HANDLED_STORAGE_PREFIX}${String(callId)}` !== key
			|| !this.#isSameIncomingCallHandledMarker(value, storedValue)
			|| !this.#isCurrentIncomingCallGeneration(callId, value)
		)
		{
			return false;
		}

		return this.#handleIncomingCallHandledInAnotherTab(
			callId,
			this.#getIncomingCallHandledMarkerReason(storedValue),
		);
	}

	#handleIncomingCallHandledInAnotherTab(callId, reason = null)
	{
		if (callId === null || callId === undefined)
		{
			return false;
		}

		this.answeredOrDeclinedCalls.add(callId);
		this.answeredElsewhereCalls.add(callId);
		const isIncomingCall = this.incomingCallIds.delete(callId);
		this.incomingCallGenerations.delete(callId);
		setTimeout(() => {
			this.answeredElsewhereCalls.delete(callId);
			this.answeredOrDeclinedCalls.delete(callId);
		}, 7000);

		this.#stopIncomingRingtone(callId);

		if (
			this.currentCall
			&& Util.getCallIdentifier(this.currentCall) === callId
			&& (!this.currentCall.ready || isIncomingCall)
			&& !this.initCallPromise
		)
		{
			clearTimeout(this.hideIncomingCallTimeout);
			this.#closeCallPopups();
			this.#teardownCallConnection();
			if (isIncomingCall && reason === IncomingCallHandledReason.declined)
			{
				this.currentCall.decline(603);
			}
			this.currentCall = null;
			this.#clearPromotedAdminTimeout();
		}

		return true;
	}

	#getIncomingCallHandledStorageKey(callId)
	{
		return `${INCOMING_CALL_HANDLED_STORAGE_PREFIX}${callId}`;
	}

	#getIncomingCallGenerationStorageKey(callId)
	{
		return `${INCOMING_CALL_GENERATION_STORAGE_PREFIX}${callId}`;
	}

	#getIncomingRingtoneOwnerStorageKey(callId)
	{
		return `${INCOMING_RINGTONE_OWNER_STORAGE_PREFIX}${callId}`;
	}

	#handleIncomingRingtoneOwnerStorageEvent(key, value)
	{
		const storedMarker = this.#getIncomingCallHandledStorageValue(key);
		const callId = Type.isPlainObject(value) ? value.callId : null;
		if (
			`${INCOMING_RINGTONE_OWNER_STORAGE_PREFIX}${String(callId)}` !== key
			|| !this.#isSameIncomingRingtoneOwnerMarker(value, storedMarker)
			|| this.ringingCallId !== callId
			|| storedMarker.ownerId === this.incomingRingtoneOwnerId
		)
		{
			return false;
		}

		const shouldKeepTracking = Boolean(this.currentCall)
			&& Util.getCallIdentifier(this.currentCall) === callId;

		return this.#stopIncomingRingtone(callId, false, shouldKeepTracking);
	}

	#handleIncomingRingtoneOwnerStorageRemoveEvent(key, oldValue)
	{
		const callId = Type.isPlainObject(oldValue) ? oldValue.callId : null;
		if (
			`${INCOMING_RINGTONE_OWNER_STORAGE_PREFIX}${String(callId)}` !== key
			|| !Type.isStringFilled(oldValue?.ownerId)
			|| oldValue.ownerId === this.incomingRingtoneOwnerId
			|| this.ringingCallId !== callId
			|| !this.currentCall
			|| Util.getCallIdentifier(this.currentCall) !== callId
		)
		{
			return false;
		}

		this.#startIncomingRingtone();

		return true;
	}

	#isSameIncomingRingtoneOwnerMarker(marker, storedMarker)
	{
		return Type.isPlainObject(marker)
			&& Type.isPlainObject(storedMarker)
			&& marker.callId === storedMarker.callId
			&& marker.ownerId === storedMarker.ownerId;
	}

	#claimIncomingRingtone(callId, allowBackgroundClaim = false)
	{
		const key = this.#getIncomingRingtoneOwnerStorageKey(callId);
		const storedMarker = this.#getIncomingCallHandledStorageValue(key);
		if (
			Type.isPlainObject(storedMarker)
			&& storedMarker.callId === callId
			&& Type.isStringFilled(storedMarker.ownerId)
		)
		{
			return storedMarker.ownerId === this.incomingRingtoneOwnerId;
		}

		if (document.hidden && !allowBackgroundClaim)
		{
			return false;
		}

		const marker = {
			callId,
			ownerId: this.incomingRingtoneOwnerId,
		};
		try
		{
			if (BX.localStorage.set(key, marker, INCOMING_RINGTONE_OWNER_STORAGE_TTL) === false)
			{
				return null;
			}
		}
		catch
		{
			return null;
		}

		return this.#isSameIncomingRingtoneOwnerMarker(
			marker,
			this.#getIncomingCallHandledStorageValue(key),
		);
	}

	async #claimIncomingRingtoneWithoutStorage(callId)
	{
		const responses = await Promise.resolve(this.callMultiBroadcastClient?.broadcastRequest({
			action: CallControllerBroadcastAction.claimIncomingRingtone,
			callId,
			ownerId: this.incomingRingtoneOwnerId,
		}));

		return !Array.isArray(responses) || !responses.includes(true);
	}

	#releaseIncomingRingtone(callId)
	{
		if (this.broadcastRingtoneOwnerCallId === callId)
		{
			this.broadcastRingtoneOwnerCallId = null;
			void Promise.resolve(this.callMultiBroadcastClient?.broadcastRequest({
				action: CallControllerBroadcastAction.releaseIncomingRingtone,
				callId,
				ownerId: this.incomingRingtoneOwnerId,
			})).catch(() => {});

			return;
		}

		const key = this.#getIncomingRingtoneOwnerStorageKey(callId);
		const marker = this.#getIncomingCallHandledStorageValue(key);
		if (Type.isPlainObject(marker) && marker.ownerId === this.incomingRingtoneOwnerId)
		{
			this.#removeIncomingCallHandledStorageValue(key);

			return;
		}
	}

	#scheduleIncomingRingtoneBroadcastReclaim(callId)
	{
		clearTimeout(this.incomingRingtoneBroadcastReclaimTimeout);
		this.incomingRingtoneBroadcastReclaimTimeout = setTimeout(() => {
			this.incomingRingtoneBroadcastReclaimTimeout = null;
			if (
				this.ringingCallId !== callId
				|| !this.currentCall
				|| Util.getCallIdentifier(this.currentCall) !== callId
			)
			{
				return;
			}

			this.#startIncomingRingtone();
		}, INCOMING_RINGTONE_BROADCAST_RECLAIM_DELAY);
	}

	#scheduleIncomingRingtoneOwnerReclaim(callId, ownerId)
	{
		if (!this.callMultiBroadcastClient)
		{
			return;
		}

		clearTimeout(this.incomingRingtoneBroadcastReclaimTimeout);
		this.incomingRingtoneBroadcastReclaimTimeout = setTimeout(() => {
			this.incomingRingtoneBroadcastReclaimTimeout = null;
			if (
				this.ringingCallId !== callId
				|| !this.currentCall
				|| Util.getCallIdentifier(this.currentCall) !== callId
			)
			{
				return;
			}

			void Promise.resolve(this.callMultiBroadcastClient.broadcastRequest({
				action: CallControllerBroadcastAction.checkIncomingRingtoneOwner,
				callId,
				ownerId,
			})).then((responses) => {
				if (Array.isArray(responses) && responses.includes(true))
				{
					this.#scheduleIncomingRingtoneOwnerReclaim(callId, ownerId);

					return;
				}

				const key = this.#getIncomingRingtoneOwnerStorageKey(callId);
				const marker = this.#getIncomingCallHandledStorageValue(key);
				if (
					this.ringingCallId === callId
					&& Type.isPlainObject(marker)
					&& marker.callId === callId
					&& marker.ownerId === ownerId
				)
				{
					this.#removeIncomingCallHandledStorageValue(key);
					this.#startIncomingRingtone();
				}
			}).catch(() => {});
		}, INCOMING_RINGTONE_BROADCAST_RECLAIM_DELAY);
	}

	#storeIncomingCallHandled(callId, generation = null, reason = null)
	{
		const marker = {
			callId,
			handledAt: Date.now(),
			...(generation ?? {}),
			...(reason ? { reason } : {}),
		};

		try
		{
			if (BX.localStorage.set(
				this.#getIncomingCallHandledStorageKey(callId),
				marker,
				INCOMING_CALL_HANDLED_STORAGE_TTL,
			) !== false)
			{
				return;
			}
		}
		catch
		{
			// Fall back to an in-memory broadcast when persistent storage is unavailable.
		}

		void Promise.resolve(this.callMultiBroadcastClient?.broadcastRequest({
			action: CallControllerBroadcastAction.stopIncomingRingtone,
			callId,
			...(Type.isPlainObject(generation) ? { generation } : {}),
			...(reason ? { reason } : {}),
		})).catch(() => {});
	}

	#clearIncomingCallHandled(callId, eventTimestamp)
	{
		const key = this.#getIncomingCallHandledStorageKey(callId);
		const marker = this.#getIncomingCallHandledStorageValue(key);
		if (
			!Type.isPlainObject(marker)
			|| !Type.isNumber(marker.handledAt)
			|| !Type.isNumber(eventTimestamp)
			|| marker.handledAt <= eventTimestamp
		)
		{
			this.#removeIncomingCallHandledStorageValue(key);
		}
	}

	#rememberIncomingCallGeneration(
		callId,
		inviteId,
		inviteTimestamp,
		isRepeated = false,
		hasStableInviteGeneration = false,
	)
	{
		if (!Type.isStringFilled(inviteId) || !Type.isNumber(inviteTimestamp))
		{
			return null;
		}

		const generation = { inviteId, inviteTimestamp };
		const storedGeneration = this.#getIncomingCallHandledStorageValue(
			this.#getIncomingCallGenerationStorageKey(callId),
		);
		if (isRepeated)
		{
			if (
				Type.isPlainObject(storedGeneration)
				&& Type.isStringFilled(storedGeneration.inviteId)
				&& Type.isNumber(storedGeneration.inviteTimestamp)
				&& (!hasStableInviteGeneration || storedGeneration.inviteId === inviteId)
				&& (hasStableInviteGeneration || storedGeneration.inviteTimestamp <= inviteTimestamp)
			)
			{
				this.incomingCallGenerations.set(callId, storedGeneration);

				return storedGeneration;
			}
			if (this.incomingCallGenerations.has(callId))
			{
				const rememberedGeneration = this.incomingCallGenerations.get(callId);
				if (!hasStableInviteGeneration || rememberedGeneration.inviteId === inviteId)
				{
					if (rememberedGeneration.inviteTimestamp > inviteTimestamp)
					{
						return null;
					}

					return rememberedGeneration;
				}
			}
		}
		if (
			Type.isPlainObject(storedGeneration)
			&& Type.isNumber(storedGeneration.inviteTimestamp)
			&& storedGeneration.inviteTimestamp > inviteTimestamp
		)
		{
			return null;
		}

		this.incomingCallGenerations.set(callId, generation);
		try
		{
			BX.localStorage.set(
				this.#getIncomingCallGenerationStorageKey(callId),
				generation,
				INCOMING_CALL_HANDLED_STORAGE_TTL,
			);
		}
		catch
		{
			// The in-memory generation still protects callbacks in this tab.
		}

		return generation;
	}

	#clearIncomingCallHandledForNewGeneration(callId, inviteId, inviteTimestamp)
	{
		const marker = this.#getIncomingCallHandledStorageValue(this.#getIncomingCallHandledStorageKey(callId));
		if (
			Type.isPlainObject(marker)
			&& marker.inviteId === inviteId
			&& marker.inviteTimestamp === inviteTimestamp
		)
		{
			return;
		}

		this.#removeIncomingCallHandledStorageValue(this.#getIncomingCallHandledStorageKey(callId));
	}

	#isCurrentIncomingCallGeneration(callId, generation)
	{
		if (!Type.isPlainObject(generation))
		{
			return true;
		}

		const storedGeneration = this.#getIncomingCallHandledStorageValue(
			this.#getIncomingCallGenerationStorageKey(callId),
		);
		const currentCallGeneration = this.currentCall
			&& Util.getCallIdentifier(this.currentCall) === callId
			? this.incomingCallGenerationByCall.get(this.currentCall)
			: null;
		const rememberedGeneration = [
			this.incomingCallGenerations.get(callId),
			currentCallGeneration,
			storedGeneration,
		].reduce((newestGeneration, generation) => {
			if (
				!Type.isPlainObject(generation)
				|| !Type.isNumber(generation.inviteTimestamp)
				|| (
					Type.isPlainObject(newestGeneration)
					&& generation.inviteTimestamp <= newestGeneration.inviteTimestamp
				)
			)
			{
				return newestGeneration;
			}

			return generation;
		}, null);
		if (!Type.isPlainObject(rememberedGeneration))
		{
			return true;
		}

		return rememberedGeneration.inviteId === generation.inviteId
			&& rememberedGeneration.inviteTimestamp === generation.inviteTimestamp;
	}

	#getIncomingCallHandledStorageValue(key)
	{
		try
		{
			return BX.localStorage.get(key);
		}
		catch
		{
			return null;
		}
	}

	#removeIncomingCallHandledStorageValue(key)
	{
		try
		{
			BX.localStorage.remove(key);
		}
		catch
		{
			// A stale marker is harmless when local storage is unavailable.
		}
	}

	#getIncomingCallHandledMarkerCallId(marker)
	{
		return Type.isPlainObject(marker) ? marker.callId : marker;
	}

	#getIncomingCallHandledMarkerReason(marker)
	{
		return Type.isPlainObject(marker) ? marker.reason : null;
	}

	#isSameIncomingCallHandledMarker(marker, storedMarker)
	{
		if (Type.isPlainObject(marker) || Type.isPlainObject(storedMarker))
		{
			return Type.isPlainObject(marker)
				&& Type.isPlainObject(storedMarker)
				&& marker.callId === storedMarker.callId
				&& marker.handledAt === storedMarker.handledAt;
		}

		return marker === storedMarker;
	}

	#reconcileIncomingCallHandled()
	{
		const callId = this.ringingCallId
			?? (this.currentCall && !this.currentCall.ready ? Util.getCallIdentifier(this.currentCall) : null);
		if (callId === null || callId === undefined)
		{
			return;
		}

		const marker = this.#getIncomingCallHandledStorageValue(this.#getIncomingCallHandledStorageKey(callId));
		if (marker !== null && this.#isCurrentIncomingCallGeneration(callId, marker))
		{
			this.#handleIncomingCallHandledInAnotherTab(
				callId,
				this.#getIncomingCallHandledMarkerReason(marker),
			);
		}
	}

	#resumeIncomingRingtoneOnFocus()
	{
		const callId = this.ringingCallId;
		if (
			callId === null
			|| !this.currentCall
			|| Util.getCallIdentifier(this.currentCall) !== callId
			|| this.#getIncomingCallHandledStorageValue(this.#getIncomingRingtoneOwnerStorageKey(callId)) !== null
		)
		{
			return;
		}

		this.#startIncomingRingtone();
	}

	#relinquishIncomingRingtoneForBackgroundTab()
	{
		const callId = this.ringingCallId;
		if (callId === null)
		{
			return;
		}

		this.#stopIncomingRingtone(callId, false, true);
		this.#releaseIncomingRingtone(callId);
		this.#scheduleIncomingRingtoneBackgroundClaim(callId);
	}

	#scheduleIncomingRingtoneBackgroundClaim(callId)
	{
		this.incomingRingtoneStartPending = true;
		this.incomingRingtoneStartTimeout = setTimeout(() => {
			this.incomingRingtoneStartPending = false;
			if (
				this.ringingCallId === callId
				&& this.currentCall
				&& Util.getCallIdentifier(this.currentCall) === callId
			)
			{
				if (document.hidden)
				{
					this.#startIncomingRingtone(true);
				}
				else
				{
					this.#resumeIncomingRingtoneOnFocus();
				}
			}
		}, INCOMING_RINGTONE_OWNER_SETTLE_DELAY);
	}

	#storeHandledIncomingCall(call, reason = null)
	{
		const callId = Util.getCallIdentifier(call);
		if (callId === null || callId === undefined)
		{
			return;
		}

		const generation = this.incomingCallGenerationByCall.get(call)
			?? this.incomingCallGenerations.get(callId)
			?? this.#getIncomingCallHandledStorageValue(this.#getIncomingCallGenerationStorageKey(callId));
		if (!this.#isCurrentIncomingCallGeneration(callId, generation))
		{
			return;
		}
		if (!this.incomingCallIds.delete(callId))
		{
			return;
		}

		this.incomingCallGenerations.delete(callId);
		this.incomingCallGenerationByCall.delete(call);

		this.#storeIncomingCallHandled(callId, generation, reason);
	}

	sendBroadcastRequest(callUuid, { silent = false, timeout = 100 } = {})
	{
		return this.callMultiBroadcastClient.broadcastRequest({ callUuid, silent }, { timeout });
	}

	/**
	 * Workaround to get current microphoneId
	 * @param e
	 */
	voxMicAccessResult(e)
	{
		if (e.stream && e.stream.getAudioTracks().length > 0 && this.viewPort)
		{
			this.viewPort.microphoneId = e.stream.getAudioTracks()[0].getSettings().deviceId;
		}
	}

	getCallType(provider = '')
	{
		const currentProvider = provider || this.currentCall?.provider;

		if (!currentProvider)
		{
			return;
		}

		return currentProvider === Provider.Plain ? Analytics.AnalyticsType.private : Analytics.AnalyticsType.group;
	}

	getCallUsers(includeSelf)
	{
		const result = Object.keys(this.currentCall.getUsers());
		if (includeSelf)
		{
			result.push(this.currentCall.userId);
		}

		return result;
	}

	getActiveCallUsers()
	{
		const userStates = this.currentCall.getUsers();
		const activeUsers = [];

		for (const userId in userStates)
		{
			if (userStates.hasOwnProperty(userId) && (
				userStates[userId] === UserState.Connected
				|| userStates[userId] === UserState.Connecting
				|| userStates[userId] === UserState.Calling
			))
			{
				activeUsers.push(userId);
			}
		}

		return activeUsers;
	}

	getMaxActiveCallUsers()
	{
		const userStates = this.currentCall.getUsers();
		const activeUsers = [];

		for (const userId in userStates)
		{
			if (userStates.hasOwnProperty(userId)
				&& userStates[userId] !== UserState.Declined
				&& userStates[userId] !== UserState.Busy
				&& userStates[userId] !== UserState.Unavailable
			)
			{
				activeUsers.push(userId);
			}
		}

		return activeUsers;
	}

	updateFloatingWindowContent()
	{
		if (!this.floatingWindowService?.hasFloatingVideo() || !this.currentCall)
		{
			return;
		}

		Util.getUserAvatars(this.currentCall.id, this.getActiveCallUsers()).then((result) => {
			this.floatingWindowService?.show({
				title: this.currentCall?.associatedEntity.name,
				avatars: result,
			});
		});
	}

	updateDeviceIdInChildCall()
	{
		if (!this.childCall || !this.currentCall)
		{
			return;
		}

		if (this.currentCall.microphoneId)
		{
			this.childCall.setMicrophoneId(this.currentCall.microphoneId);
		}

		if (this.currentCall.cameraId)
		{
			this.childCall.setCameraId(this.currentCall.cameraId);
		}
	}

	onIncomingCall(e)
	{
		/** @var {BitrixCall|PlainCall|VoximplantCall} newCall */
		const newCall = e.call;
		const isCurrentCallActive = this.currentCall && (this.viewPort || this.callNotification);

		this.callWithLegacyMobile = e.isLegacyMobile === true;

		const newCallId = Util.getCallIdentifier(newCall);
		const currentCallId = Util.getCallIdentifier(this.currentCall);

		if (this.finishedIncomingCallIds.has(newCallId))
		{
			return;
		}

		if (isCurrentCallActive)
		{
			if (newCallId === currentCallId)
			{
				// ignoring
			}
			else if (
				newCall.parentUuid === this.currentCall.uuid
				|| (this.currentCall.id && newCall.parentId === this.currentCall.id)
			)
			{
				if (this.currentCall.isScreenSharingStarted())
				{
					if (this.currentCall.transferScreenStream)
					{
						this.#logScreenShareTransfer('taken');
						this.savedScreenStream = this.currentCall.transferScreenStream();
					}
					else
					{
						this.currentCall.stopScreenSharing({ reason: MediaReason.CallTransfer });
					}
				}

				if (!this.childCall)
				{
					this.childCall = newCall;
				}
				this.viewPort.removeScreenUsers();

				if (Util.isLegacyCall(this.childCall.provider, this.childCall.scheme))
				{
					this.childCall.users.forEach((userId) => this.viewPort.addUser(userId, UserState.Calling));
					this.updateCallViewUsers(newCall.id, this.childCall.users);
				}

				this.viewPort.updateCopilotFeatureState(this.childCall?.isCopilotFeaturesEnabled);
				this.updateDeviceIdInChildCall();
				this.answerChildCall();
			}
			else
			{
				// send busy
				newCall.decline(486);
				const isVideoconf = newCall.associatedEntity.type === 'chat'
					&& newCall.associatedEntity.advanced.chatType === 'videoconf';
				const newCallType = newCall.provider === Provider.Plain
					? Analytics.AnalyticsType.private
					: Analytics.AnalyticsType.group;
				Analytics.getInstance().onJoinCall({
					callId: Util.getAnalyticsCallIdentifier(newCall),
					callType: isVideoconf ? Analytics.AnalyticsType.videoconf : newCallType,
					status: Analytics.AnalyticsStatus.busy,
					associatedEntity: newCall.associatedEntity,
					isVpnActive: this.#isVpnConnected(),
				});

				return false;
			}
		}
		else
		{
			// Two independent reasons to stay silent: this is my own invite coming back to me,
			// or the event announces the child of a call I am still in (the 1:1 -> group
			// transition). A destroyed parent leaves a CallStub in the registry for two
			// minutes and must not count as the second reason.
			if (isOwnInvite(e.inviteSenderId, this.userId) || CallEngineLegacy.hasLiveCall(newCall.parentId))
			{
				return;
			}

			const isManualInvite = e.isManualInvite === true;
			// `isRepeated: true` marks an auto-retry from the inviter's repeatInviteUsers() timer.
			// Only `isManualInvite: true` distinguishes a direct user invitation from an initial event.
			const previousIncomingCallGeneration = this.incomingCallGenerations.get(newCallId)
				?? this.#getIncomingCallHandledStorageValue(
					this.#getIncomingCallGenerationStorageKey(newCallId),
				);
			const inviteGenerationId = Type.isStringFilled(e.inviteGenerationId)
				? e.inviteGenerationId
				: e.inviteId;
			const incomingCallGeneration = this.#rememberIncomingCallGeneration(
				newCallId,
				inviteGenerationId,
				e.inviteTimestamp,
				e.isRepeated === true,
				Type.isStringFilled(e.inviteGenerationId),
			);
			const hasIncomingCallGeneration = Type.isStringFilled(inviteGenerationId)
				&& Type.isNumber(e.inviteTimestamp);
			if (hasIncomingCallGeneration && !incomingCallGeneration)
			{
				return;
			}
			const isNewIncomingCallGeneration = Type.isPlainObject(incomingCallGeneration)
				&& incomingCallGeneration.inviteId === inviteGenerationId
				&& incomingCallGeneration.inviteTimestamp === e.inviteTimestamp;
			if (Type.isPlainObject(incomingCallGeneration))
			{
				this.incomingCallGenerationByCall.set(newCall, incomingCallGeneration);
			}
			const startsNewIncomingCallGeneration = Type.isPlainObject(previousIncomingCallGeneration)
				&& Type.isPlainObject(incomingCallGeneration)
				&& (
					previousIncomingCallGeneration.inviteId !== incomingCallGeneration.inviteId
					|| previousIncomingCallGeneration.inviteTimestamp !== incomingCallGeneration.inviteTimestamp
				);
			if (
				this.answeredElsewhereCalls.has(newCallId)
				&& !isManualInvite
				&& !startsNewIncomingCallGeneration
			)
			{
				return;
			}
			const shouldResetIncomingCallState = e.isRepeated !== true || startsNewIncomingCallGeneration;
			if (shouldResetIncomingCallState)
			{
				this.answeredElsewhereCalls.delete(newCallId);
			}
			if (isManualInvite)
			{
				this.answeredElsewhereCalls.delete(newCallId);
			}

			if (shouldResetIncomingCallState)
			{
				if (isManualInvite)
				{
					this.#clearIncomingCallHandled(newCallId, e.incomingEventTimestamp);
				}
				else if (isNewIncomingCallGeneration)
				{
					this.#clearIncomingCallHandledForNewGeneration(
						newCallId,
						inviteGenerationId,
						e.inviteTimestamp,
					);
				}
				if (this.ignoreDeclinedCallsTimeout[newCallId])
				{
					clearTimeout(this.ignoreDeclinedCallsTimeout[newCallId]);
					delete this.ignoreDeclinedCallsTimeout[newCallId];
				}
				if (this.ignoreIncomingNotificationTimeouts[newCallId])
				{
					clearTimeout(this.ignoreIncomingNotificationTimeouts[newCallId]);
					delete this.ignoreIncomingNotificationTimeouts[newCallId];
				}
				if (window.BXShowedIncomingCallNotification === newCallId)
				{
					window.BXShowedIncomingCallNotification = null;
				}
				this.answeredOrDeclinedCalls.delete(newCallId);
			}
			else if (this.ignoreDeclinedCallsTimeout[newCallId])
			{
				clearTimeout(this.ignoreDeclinedCallsTimeout[newCallId]);
				this.ignoreDeclinedCallsTimeout[newCallId] = setTimeout(
					() => this.answeredOrDeclinedCalls.delete(newCallId),
					15000,
				);
			}

			if (
				this.viewPort
				|| this.answeredOrDeclinedCalls.has(newCallId)
				|| window.BXShowedIncomingCallNotification === newCallId
			)
			{
				return;
			}

			this.checkDesktop().then(
				(showIncomingCallNotification) => {
					this.prepareIncomingCall(e, showIncomingCallNotification);
				},
				(error) => {
					if (this.currentCall)
					{
						this.#teardownCallConnection();
						this.currentCall = null;
					}

					this.#clearPromotedAdminTimeout();

					console.error(error);
					this.log(error);
					if (this.isHttps)
					{
						this.notificationService?.showNotification(BX.message('IM_CALL_INCOMING_UNSUPPORTED_BROWSER'));
					}
					else
					{
						this.notificationService?.showNotification(BX.message('IM_CALL_INCOMING_ERROR_HTTPS_REQUIRED'));
					}
				},
			);
		}
	}

	prepareIncomingCall(callData, showIncomingCallNotification)
	{
		/** @var {BitrixCall|PlainCall|VoximplantCall} newCall */
		const newCall = callData.call;
		const newCallId = Util.getCallIdentifier(newCall);
		if (this.finishedIncomingCallIds.has(newCallId))
		{
			return;
		}
		const marker = this.#getIncomingCallHandledStorageValue(
			this.#getIncomingCallHandledStorageKey(newCallId),
		);
		const isHandled = marker !== null && this.#isCurrentIncomingCallGeneration(newCallId, marker);

		if (this.answeredElsewhereCalls.has(newCallId) || isHandled)
		{
			const reason = this.#getIncomingCallHandledMarkerReason(marker);
			this.#handleIncomingCallHandledInAnotherTab(newCallId, reason);
			if (
				reason === IncomingCallHandledReason.declined
				&& newCall !== this.currentCall
				&& !newCall.ready
				&& !this.initCallPromise
			)
			{
				newCall.decline(603);
			}

			return;
		}

		// don't wait for init here to speedup process
		Hardware.init();
		if (this.currentCall || newCall.state == CallState.Finished)
		{
			return;
		}

		this.currentCall = newCall;
		this.incomingCallIds.add(newCallId);
		const generation = this.incomingCallGenerationByCall.get(newCall)
			?? this.incomingCallGenerations.get(newCallId)
			?? this.#getIncomingCallHandledStorageValue(this.#getIncomingCallGenerationStorageKey(newCallId));
		if (Type.isPlainObject(generation))
		{
			this.incomingCallGenerationByCall.set(newCall, generation);
		}
		if (!(this.currentCall instanceof PlainCall))
		{
			const currentUser = BX.Messenger.v2.Lib.CallManager.getInstance().getCurrentUser();
			Util.setUserData({ [this.userId]: currentUser });
		}

		this.bindCallEvents();
		this.updateFloatingWindowContent();
		window.BXShowedIncomingCallNotification = newCallId;
		this.ignoreIncomingNotificationTimeouts[newCallId] = setTimeout(
			() => (window.BXShowedIncomingCallNotification = null),
			10000,
		);

		if (
			this.currentCall.associatedEntity.type === 'chat'
			&& this.currentCall.associatedEntity.advanced.chatType === 'videoconf'
		)
		{
			if (this.isConferencePageOpened(this.currentCall.associatedEntity.id))
			{
				// conference page is already opened, do nothing
				this.removeCallEvents();
				this.incomingCallIds.delete(newCallId);
				this.currentCall = null;
			}
			else if (showIncomingCallNotification)
			{
				this.showIncomingConference();
			}
		}
		else
		{
			const video = callData.video === true;
			if (showIncomingCallNotification)
			{
				this.showIncomingCall({ video });
			}

			Hardware.init().then(() => {
				if (!Hardware.hasCamera())
				{
					if (video)
					{
						this.notificationService?.showNotification(BX.message('IM_CALL_ERROR_NO_CAMERA'));
					}

					if (this.callNotification)
					{
						this.callNotification.setHasCamera(false);
					}
				}
			});
		}
	}

	bindCallEvents()
	{
		this.#pendingServerRefusal = null;
		this.#closedRoomCallUuid = null;
		this.currentCall.addEventListener(CallEvent.onUserInvited, this._onCallUserInvitedHandler);
		this.currentCall.addEventListener(CallEvent.onUserJoined, this._onCallUserJoinedHandler);
		this.currentCall.addEventListener(CallEvent.onDestroy, this._onCallDestroyHandler);
		this.currentCall.addEventListener(CallEvent.onUserStateChanged, this._onCallUserStateChangedHandler);
		this.currentCall.addEventListener(CallEvent.onUserMicrophoneState, this._onCallUserMicrophoneStateHandler);
		this.currentCall.addEventListener(CallEvent.onUserCameraState, this._onCallUserCameraStateHandler);
		this.currentCall.addEventListener(CallEvent.onNeedResetMediaDevicesState, this._onNeedResetMediaDevicesStateHandler);
		this.currentCall.addEventListener(CallEvent.onRemoteMediaAvailable, this._onRemoteMediaAvailableHandler);
		this.currentCall.addEventListener(CallEvent.onRemoteMediaUnavailable, this._onRemoteMediaUnavailableHandler);
		this.currentCall.addEventListener(CallEvent.onCameraPublishing, this._onCameraPublishingHandler);
		this.currentCall.addEventListener(CallEvent.onMicrophonePublishing, this._onMicrophonePublishingdHandler);
		this.currentCall.addEventListener(CallEvent.onMicrophoneMutedBySystem, this.#onCallMicrophoneMutedBySystem);
		this.currentCall.addEventListener(CallEvent.onMicrophoneSilent, this.#onCallMicrophoneSilent);
		// a call bound mid-way (a child call taking over) may already hold the system mute, and its event
		// has gone by; the balloon is left alone: the parent call showed it, or the next event will
		if (this.currentCall.microphoneMutedBySystem)
		{
			this.viewPort?.setMicrophoneMutedBySystem?.(true);
		}
		this.currentCall.addEventListener(CallEvent.onUserVideoPaused, this._onCallUserVideoPausedHandler);
		this.currentCall.addEventListener(CallEvent.onUserScreenState, this._onCallUserScreenStateHandler);
		this.currentCall.addEventListener(CallEvent.onUserCommonRecordState, this.#onCallUserCommonRecordStateHandler);
		this.currentCall.addEventListener(CallEvent.onCloudRecordStatusChanged, this.#onCloudRecordStatusChangedHandler);
		this.currentCall.addEventListener(CallEvent.onUserFloorRequest, this._onCallUserFloorRequestHandler);
		this.currentCall.addEventListener(CallEvent.onUserReaction, this._onCallUserReactionHandler);
		this.currentCall.addEventListener(CallEvent.onLocalMediaReceived, this._onCallLocalMediaReceivedHandler);
		this.currentCall.addEventListener(CallEvent.onLocalMediaStopped, this._onCallLocalMediaStoppedHandler);
		this.currentCall.addEventListener(CallEvent.onLocalScreenUpdated, this._onCallLocalScreenUpdatedHandler);
		this.currentCall.addEventListener(CallEvent.onRemoteMediaReceived, this._onCallRemoteMediaReceivedHandler);
		this.currentCall.addEventListener(CallEvent.onRemoteMediaStopped, this._onCallRemoteMediaStoppedHandler);
		this.currentCall.addEventListener(CallEvent.onBadNetworkIndicator, this._onCallBadNetworkIndicatorHandler);
		this.currentCall.addEventListener(CallEvent.onConnectionQualityChanged, this._onCallConnectionQualityChangedHandler);
		this.currentCall.addEventListener(CallEvent.onQoSStateChanged, this._onCallQoSStateChangedHandler);
		this.currentCall.addEventListener(CallEvent.onQoSNotifyRequested, this._onCallQoSNotifyRequestedHandler);
		this.currentCall.addEventListener(CallEvent.onToggleRemoteParticipantVideo, this._onCallToggleRemoteParticipantVideoHandler);
		this.currentCall.addEventListener(CallEvent.onUserVoiceStarted, this._onCallUserVoiceStartedHandler);
		this.currentCall.addEventListener(CallEvent.onUserVoiceStopped, this._onCallUserVoiceStoppedHandler);
		this.currentCall.addEventListener(CallEvent.onTurnOnCamera, this._onTurnOnCameraHandler);
		this.currentCall.addEventListener(CallEvent.onCameraRecoveryFailed, this.#onCameraRecoveryFailedHandler);
		this.currentCall.addEventListener(CallEvent.onAllParticipantsAudioMuted, this._onAllParticipantsAudioMutedHandler);
		this.currentCall.addEventListener(CallEvent.onAllParticipantsVideoMuted, this._onAllParticipantsVideoMutedHandler);
		this.currentCall.addEventListener(CallEvent.onAllParticipantsScreenshareMuted, this._onAllParticipantsScreenshareMutedHandler);
		this.currentCall.addEventListener(CallEvent.onRoomSettingsChanged, this._onRoomSettingsChangedHandler);
		this.currentCall.addEventListener(CallEvent.onUserPermissionsChanged, this._onUserPermissionsChangedHandler);
		this.currentCall.addEventListener(CallEvent.onUserRoleChanged, this._onUserRoleChangedHandler);
		this.currentCall.addEventListener(CallEvent.onYouMuteAllParticipants, this._onYouMuteAllParticipantsHandler);
		this.currentCall.addEventListener(CallEvent.onParticipantMuted, this.#onCallParticipantMuted);
		this.currentCall.addEventListener(CallEvent.onUserStatsReceived, this._onUserStatsReceivedHandler);
		this.currentCall.addEventListener(CallEvent.onTrackSubscriptionFailed, this._onCallTrackSubscriptionFailedHandler);
		this.currentCall.addEventListener(CallEvent.onCallFailure, this.#onCallFailureHandler);
		this.currentCall.addEventListener(CallEvent.onNetworkProblem, this._onNetworkProblemHandler);
		this.currentCall.addEventListener(CallEvent.onMicrophoneLevel, this._onCallMicrophoneLevelHandler);
		this.currentCall.addEventListener(CallEvent.onReconnecting, this._onReconnectingHandler);
		this.currentCall.addEventListener(CallEvent.onReconnected, this._onReconnectedHandler);
		this.currentCall.addEventListener(CallEvent.onReconnectingFailed, this._onReconnectingFailedHandler);
		this.currentCall.addEventListener(CallEvent.onReconnectSeriesOutcome, this.#onReconnectSeriesOutcomeHandler);
		this.currentCall.addEventListener(CallEvent.onParticipantReconnecting, this._onParticipantReconnectingHandler);
		this.currentCall.addEventListener(CallEvent.onParticipantReconnected, this._onParticipantReconnectedHandler);
		this.currentCall.addEventListener(CallEvent.onCustomMessage, this._onCustomMessageHandler);
		this.currentCall.addEventListener(CallEvent.onJoinRoomOffer, this._onCallJoinRoomOfferHandler);
		this.currentCall.addEventListener(CallEvent.onJoinRoom, this._onCallJoinRoomHandler);
		this.currentCall.addEventListener(CallEvent.onLeaveRoom, this._onCallLeaveRoomHandler);
		this.currentCall.addEventListener(CallEvent.onTransferRoomSpeaker, this._onCallTransferRoomSpeakerHandler);
		this.currentCall.addEventListener(CallEvent.onJoin, this._onCallJoinHandler);
		this.currentCall.addEventListener(CallEvent.onLeave, this._onCallLeaveHandler);
		this.currentCall.addEventListener(CallEvent.onGetUserMediaEnded, this._onGetUserMediaEndedHandler);
		this.currentCall.addEventListener(CallEvent.onGetUserMediaFailed, this._onGetUserMediaFailedHandler);
		this.currentCall.addEventListener(CallEvent.onUpdateLastUsedCameraId, this._onUpdateLastUsedCameraIdHandler);
		this.currentCall.addEventListener(CallEvent.onSwitchTrackRecordStatus, this.#onSwitchTrackRecordStatusHandler);
		this.currentCall.addEventListener(CallEvent.onRecorderStatusChanged, this.#onRecorderStatusChangedHandler);
		this.currentCall.addEventListener(CallEvent.onSpeakerConfirmed, this._onSpeakerDeviceChangedHandler);
		this.currentCall.addEventListener(CallEvent.onSpeakerFallback, this._onSpeakerDeviceChangedHandler);

		// what can be recorded is known only once the call and its provider are: until then the button
		// announces the route of a call that does not exist yet
		this.#syncRecordButtonPopupKind();
	}

	removeCallEvents()
	{
		// P4.T2: reset QoS notification anti-spam counters when the call ends.
		this._qosNotifyLastTs = 0;
		this._qosNotifyCount = 0;
		// A share belongs to the call that ended: left behind, it turns the first local stream of
		// the next call into the end of a share nobody started. A share still running when the call
		// ends has ended with it, so its end is reported here; the guard is the only thing that keeps
		// the report paired with a start - the analytics sends whatever it is told.
		if (this.screenShareStartTime !== null)
		{
			Analytics.getInstance().onScreenShareStopped({
				...this.#getAnalyticsCallParams(),
				status: Analytics.AnalyticsStatus.success,
				screenShareLength: Util.getTimeInSeconds(this.screenShareStartTime),
			});
			this.screenShareStartTime = null;
		}

		this.currentCall.removeEventListener(CallEvent.onUserInvited, this._onCallUserInvitedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserJoined, this._onCallUserJoinedHandler);
		this.currentCall.removeEventListener(CallEvent.onDestroy, this._onCallDestroyHandler);
		this.currentCall.removeEventListener(CallEvent.onUserStateChanged, this._onCallUserStateChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserMicrophoneState, this._onCallUserMicrophoneStateHandler);
		this.currentCall.removeEventListener(CallEvent.onUserCameraState, this._onCallUserCameraStateHandler);
		this.currentCall.removeEventListener(CallEvent.onNeedResetMediaDevicesState, this._onNeedResetMediaDevicesStateHandler);
		this.currentCall.removeEventListener(CallEvent.onRemoteMediaAvailable, this._onRemoteMediaAvailableHandler);
		this.currentCall.removeEventListener(CallEvent.onRemoteMediaUnavailable, this._onRemoteMediaUnavailableHandler);
		this.currentCall.removeEventListener(CallEvent.onCameraPublishing, this._onCameraPublishingHandler);
		this.currentCall.removeEventListener(CallEvent.onMicrophonePublishing, this._onMicrophonePublishingdHandler);
		this.currentCall.removeEventListener(CallEvent.onMicrophoneMutedBySystem, this.#onCallMicrophoneMutedBySystem);
		this.currentCall.removeEventListener(CallEvent.onMicrophoneSilent, this.#onCallMicrophoneSilent);
		// the next call starts with its own watch, and the reset of this one never reaches us once unbound
		if (this.currentCall.microphoneMutedBySystem)
		{
			this.#onCallMicrophoneMutedBySystem({ muted: false });
		}
		this.currentCall.removeEventListener(CallEvent.onUserVideoPaused, this._onCallUserVideoPausedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserScreenState, this._onCallUserScreenStateHandler);
		this.currentCall.removeEventListener(CallEvent.onUserCommonRecordState, this.#onCallUserCommonRecordStateHandler);
		this.currentCall.removeEventListener(CallEvent.onCloudRecordStatusChanged, this.#onCloudRecordStatusChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserFloorRequest, this._onCallUserFloorRequestHandler);
		this.currentCall.removeEventListener(CallEvent.onUserReaction, this._onCallUserReactionHandler);
		this.currentCall.removeEventListener(CallEvent.onLocalMediaReceived, this._onCallLocalMediaReceivedHandler);
		this.currentCall.removeEventListener(CallEvent.onLocalMediaStopped, this._onCallLocalMediaStoppedHandler);
		this.currentCall.removeEventListener(CallEvent.onLocalScreenUpdated, this._onCallLocalScreenUpdatedHandler);
		this.currentCall.removeEventListener(CallEvent.onRemoteMediaReceived, this._onCallRemoteMediaReceivedHandler);
		this.currentCall.removeEventListener(CallEvent.onRemoteMediaStopped, this._onCallRemoteMediaStoppedHandler);
		this.currentCall.removeEventListener(CallEvent.onBadNetworkIndicator, this._onCallBadNetworkIndicatorHandler);
		this.currentCall.removeEventListener(CallEvent.onConnectionQualityChanged, this._onCallConnectionQualityChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onQoSStateChanged, this._onCallQoSStateChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onQoSNotifyRequested, this._onCallQoSNotifyRequestedHandler);
		this.currentCall.removeEventListener(CallEvent.onToggleRemoteParticipantVideo, this._onCallToggleRemoteParticipantVideoHandler);
		this.currentCall.removeEventListener(CallEvent.onUserVoiceStarted, this._onCallUserVoiceStartedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserVoiceStopped, this._onCallUserVoiceStoppedHandler);
		this.currentCall.removeEventListener(CallEvent.onTurnOnCamera, this._onTurnOnCameraHandler);
		this.currentCall.removeEventListener(CallEvent.onCameraRecoveryFailed, this.#onCameraRecoveryFailedHandler);
		this.currentCall.removeEventListener(CallEvent.onAllParticipantsAudioMuted, this._onAllParticipantsAudioMutedHandler);
		this.currentCall.removeEventListener(CallEvent.onAllParticipantsVideoMuted, this._onAllParticipantsVideoMutedHandler);
		this.currentCall.removeEventListener(CallEvent.onAllParticipantsScreenshareMuted, this._onAllParticipantsScreenshareMutedHandler);
		this.currentCall.removeEventListener(CallEvent.onRoomSettingsChanged, this._onRoomSettingsChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserPermissionsChanged, this._onUserPermissionsChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onUserRoleChanged, this._onUserRoleChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onYouMuteAllParticipants, this._onYouMuteAllParticipantsHandler);
		this.currentCall.removeEventListener(CallEvent.onParticipantMuted, this.#onCallParticipantMuted);
		this.currentCall.removeEventListener(CallEvent.onUserStatsReceived, this._onUserStatsReceivedHandler);
		this.currentCall.removeEventListener(CallEvent.onTrackSubscriptionFailed, this._onCallTrackSubscriptionFailedHandler);
		this.currentCall.removeEventListener(CallEvent.onCallFailure, this.#onCallFailureHandler);
		this.currentCall.removeEventListener(CallEvent.onNetworkProblem, this._onNetworkProblemHandler);
		this.currentCall.removeEventListener(CallEvent.onMicrophoneLevel, this._onCallMicrophoneLevelHandler);
		this.currentCall.removeEventListener(CallEvent.onReconnecting, this._onReconnectingHandler);
		this.currentCall.removeEventListener(CallEvent.onReconnected, this._onReconnectedHandler);
		this.currentCall.removeEventListener(CallEvent.onReconnectingFailed, this._onReconnectingFailedHandler);
		this.currentCall.removeEventListener(CallEvent.onReconnectSeriesOutcome, this.#onReconnectSeriesOutcomeHandler);
		this.currentCall.removeEventListener(CallEvent.onParticipantReconnecting, this._onParticipantReconnectingHandler);
		this.currentCall.removeEventListener(CallEvent.onParticipantReconnected, this._onParticipantReconnectedHandler);
		this.currentCall.removeEventListener(CallEvent.onCustomMessage, this._onCustomMessageHandler);
		this.currentCall.removeEventListener(CallEvent.onJoinRoomOffer, this._onCallJoinRoomOfferHandler);
		this.currentCall.removeEventListener(CallEvent.onJoinRoom, this._onCallJoinRoomHandler);
		this.currentCall.removeEventListener(CallEvent.onLeaveRoom, this._onCallLeaveRoomHandler);
		this.currentCall.removeEventListener(CallEvent.onTransferRoomSpeaker, this._onCallTransferRoomSpeakerHandler);
		this.currentCall.removeEventListener(CallEvent.onJoin, this._onCallJoinHandler);
		this.currentCall.removeEventListener(CallEvent.onLeave, this._onCallLeaveHandler);
		this.currentCall.removeEventListener(CallEvent.onGetUserMediaEnded, this._onGetUserMediaEndedHandler);
		this.currentCall.removeEventListener(CallEvent.onGetUserMediaFailed, this._onGetUserMediaFailedHandler);
		this.currentCall.removeEventListener(CallEvent.onUpdateLastUsedCameraId, this._onUpdateLastUsedCameraIdHandler);
		this.currentCall.removeEventListener(CallEvent.onSwitchTrackRecordStatus, this.#onSwitchTrackRecordStatusHandler);
		this.currentCall.removeEventListener(CallEvent.onRecorderStatusChanged, this.#onRecorderStatusChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onSpeakerConfirmed, this._onSpeakerDeviceChangedHandler);
		this.currentCall.removeEventListener(CallEvent.onSpeakerFallback, this._onSpeakerDeviceChangedHandler);
	}

	#bindChildCallEvents(call, addStateListener: Boolean = false): void
	{
		call.addEventListener(CallEvent.onUserJoined, this._onChildCallFirstUserJoinedHandler);
		call.addEventListener(CallEvent.onRemoteMediaReceived, this._onChildCallFirstMediaHandler);
		call.addEventListener(CallEvent.onLocalMediaReceived, this._onCallLocalMediaReceivedHandler);

		if (addStateListener)
		{
			call.addEventListener(CallEvent.onUserStateChanged, this._onCallUserStateChangedHandler);
		}
	}

	#removeChildCallEvents(call): void
	{
		call.removeEventListener(CallEvent.onUserJoined, this._onChildCallFirstUserJoinedHandler);
		call.removeEventListener(CallEvent.onRemoteMediaReceived, this._onChildCallFirstMediaHandler);
		call.removeEventListener(CallEvent.onLocalMediaReceived, this._onCallLocalMediaReceivedHandler);
		call.removeEventListener(CallEvent.onUserStateChanged, this._onCallUserStateChangedHandler);
	}

	bindCallViewEvents()
	{
		// The destroy event carries no view, so the view is captured here: teardown of an old window
		// must not wipe the window of the call that has already taken the slot.
		const boundViewPort = this.viewPort;

		this.viewPort.setCallback(ViewEvent.onShow, this._onCallViewShowHandler);
		this.viewPort.setCallback(ViewEvent.onClose, this._onCallViewCloseHandler);
		this.viewPort.setCallback(ViewEvent.onDestroy, () => this._onCallViewDestroy(boundViewPort));
		this.viewPort.setCallback(ViewEvent.onButtonClick, this._onCallViewButtonClickHandler);
		this.viewPort.setCallback(ViewEvent.onBodyClick, this._onCallViewBodyClickHandler);
		this.viewPort.setCallback(ViewEvent.onReplaceCamera, this._onCallViewReplaceCameraHandler);
		this.viewPort.setCallback(ViewEvent.onReplaceMicrophone, this._onCallViewReplaceMicrophoneHandler);
		this.viewPort.setCallback(ViewEvent.onSetCentralUser, this._onCallViewSetCentralUserHandler);
		this.viewPort.setCallback(ViewEvent.onChangeNoiseSuppression, this._onCallViewChangeNoiseSuppressionHandler);
		this.viewPort.setCallback(ViewEvent.onChangeMicAutoParams, this._onCallViewChangeMicAutoParamsHandler);
		this.viewPort.setCallback(ViewEvent.onChangeFaceImprove, this._onCallViewChangeFaceImproveHandler);
		this.viewPort.setCallback(ViewEvent.onOpenAdvancedSettings, this._onCallViewOpenAdvancedSettingsHandler);
		this.viewPort.setCallback(ViewEvent.onReplaceSpeaker, this._onCallViewReplaceSpeakerHandler);
		this.viewPort.setCallback(ViewEvent.onHasMainStream, this._onCallViewHasMainStreamHandler);
		this.viewPort.setCallback(ViewEvent.onTurnOffParticipantMic, this._onCallViewTurnOffParticipantMicHandler);
		this.viewPort.setCallback(ViewEvent.onTurnOffParticipantCam, this._onCallViewTurnOffParticipantCamHandler);
		this.viewPort.setCallback(ViewEvent.onTurnOffParticipantScreenshare, this._onCallViewTurnOffParticipantScreenshareHandler);
		this.viewPort.setCallback(ViewEvent.onAllowSpeakPermission, this._onCallViewAllowSpeakPermissionHandler);
		this.viewPort.setCallback(ViewEvent.onDisallowSpeakPermission, this._onCallViewDisallowSpeakPermissionHandler);
		this.viewPort.setCallback(ViewEvent.onToggleSubscribe, this._onCallToggleSubscribeHandler);
		this.viewPort.setCallback(ViewEvent.onUserClick, this._onCallUserClickHandler);
		this.viewPort.setCallback(ViewEvent.onPiPClose, this._onPipCloseHandler);
		this.viewPort.setCallback(ViewEvent.onCommonRecordMenu, this.#onCommonRecordMenuHandler);
		this.viewPort.setCallback(ViewEvent.onPiPBodyClick, this.#onPiPViewBodyClickHandler);
		this.viewPort.setCallback(ViewEvent.onChangeVideoQuality, this._onChangeVideoQualityHandler);
		this.viewPort.setCallback(ViewEvent.onFullScreenChange, this.#onFullScreenChangeHandler);
		this.viewPort.setCallback(ViewEvent.onAudioElementCreated, this._onAudioElementCreatedHandler);
		this.viewPort.setCallback(ViewEvent.onPushToTalkShortPress, this.#onPushToTalkShortPressHandler);

		this._initUiServices();
	}

	initSpeakerManager()
	{
		const speakerManager = this.activeSpeakerManager;
		if (!speakerManager)
		{
			return;
		}

		if (speakerManager.requiresUserGesture && !navigator.userActivation?.isActive)
		{
			console.warn('initSpeakerManager skipped (requires user gesture)');

			return;
		}

		const savedSpeaker = Hardware.defaultSpeaker;

		if (savedSpeaker)
		{
			speakerManager.onDeviceAdded(savedSpeaker, false);
		}
	}

	/**
	 * @param {object} extraOptions
	 * @param {Function|null} engineClass the engine the call is going to get, for a window built before the call
	 */
	async #buildCallViewPort(extraOptions, engineClass = null)
	{
		// Released right away: an opener outliving its gesture would stick to the next window.
		const focusOpener = this.#pendingOpener;
		this.#pendingOpener = null;

		const reactionsViewOptions = this.#reactionsUiService.getViewOptions(engineClass);

		// the bundle carries the caption and icon of the panel button, so it loads before the panel is built
		const [{ View: LegacyView, LegacyCallViewAdapter }] = await Promise.all([
			BX.Runtime.loadExtension('call.view'),
			this.#reactionsUiService.loadExtension(engineClass),
		]);

		return new LegacyCallViewAdapter(
			new LegacyView({
				container: this.container,
				baseZIndex: this.messengerFacade.getDefaultZIndex(),
				showChatButtons: true,
				showUsersButton: false,
				showRecordButton: true,
				...reactionsViewOptions,
				userLimit: Util.getUserLimit(),
				language: this.language,
				microphoneId: Hardware.defaultMicrophone,
				isWindowFocus: this.layoutService?.isWindowFocus ?? true,
				...extraOptions,
				focusOpener,
				getCurrentCall: () => this.currentCall,
			}),
		);
	}

	#getHiddenCallButtons(isPlainCall)
	{
		const hiddenButtons = [];
		if (isPlainCall)
		{
			hiddenButtons.push('floorRequest', 'hangupOptions', 'callconrol');
		}

		if (!Util.shouldShowDocumentButton())
		{
			hiddenButtons.push('document');
		}

		return hiddenButtons;
	}

	/**
	 * Starts local stream preparation without blocking the call start chain.
	 * A denied permission rejects here and must not surface as an unhandled rejection.
	 */
	#prepareLocalStreamInBackground(provider)
	{
		this.layoutService?.prepareLocalStream({
			provider,
			Hardware,
			CallStreamManager,
			UnsupportedBrowserFeatures,
			MediaRenderer,
		}).catch((error) => {
			console.error('Can\'t prepare local stream for a prepared call', error);
		});
	}

	#getAnalyticsCallParams()
	{
		return {
			callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			callType: this.getCallType(),
		};
	}

	_initUiServices()
	{
		this.buttonStateService = new ButtonStateService({
			viewPort: this.viewPort,
			logSource: CameraRefusalSource.Core,
			log: (line) => this.log(line),
		});

		// The initial blocked set reaches the view through its own configuration (@see getBlockedButtons),
		// so this call changes nothing there; the journal is what needs to know the button starts blocked.
		this.buttonStateService.blockCameraButton({ cause: CameraBlockCause.InitialState });

		this.layoutService = new LayoutService({
			viewPort: this.viewPort,
			container: this.container,
			resizeObserver: this.resizeObserver,
		});

		this.notificationService = new NotificationService({
			viewPort: this.viewPort,
			container: this.container,
			onAskSpeakButtonClicked: () => this._onCallViewFloorRequestButtonClick(),
			onUnmuteMicButtonClicked: () => this._onCallViewToggleMuteButtonClick({
				muted: false,
				origin: MediaSource.MutePopup,
			}),
		});

		this.layoutService.subscribe('LayoutService::onFold', () => {
			// the picker belongs to the panel of the window, and it stands in the container the folded
			// window leaves behind: left open, it keeps hanging over the page
			this.#reactionsUiService.destroyPicker();
			this.copilotUiService?.closeNotify();
			this.pipService?.toggle({
				hasActiveCall: Boolean(this.currentCall),
				isFolded: this.layoutService.isFolded,
				isScreenSharing: this.currentCall?.isScreenSharingStarted() ?? false,
				enableAutoPip: this.viewPort?.enableAutoPip,
			});
			this.documentEditorService?.toggleHidden(true);
			this.notificationService?.onFolded();
		});

		this.layoutService.subscribe('LayoutService::onUnfold', ({ data }) => {
			const { fromPiP } = data;
			ZIndexManager.getStack(document.body).bringToFront(this.container);
			this.documentEditorService?.toggleHidden(false);
			if (this.documentEditorService?.hasSidebar())
			{
				this.resizeObserver.observe(this.container);
			}
			this.pipService?.toggle({
				isForceClose: fromPiP,
				hasActiveCall: Boolean(this.currentCall),
				isFolded: false,
				isScreenSharing: false,
			});
			// Forced entry only for an explicit "return to call" gesture, which must reach the window
			// wherever the focus stands. Unforced it yields to a focus outside the window - the chat,
			// a promo - but still takes it from the elements of the window itself.
			this.viewPort?.focusWindow({ force: this.#unfoldIsReturnGesture(data) });
		});

		this.layoutService.subscribe('LayoutService::onUnfoldDetached', ({ data }) => {
			this.floatingWindowService?.hide();
			this.floatingWindowService?.hideScreenShareWindow();
			// A detached window is shown again instead of unfolded, so the entry above never runs for it.
			this.viewPort?.focusWindow({ force: this.#unfoldIsReturnGesture(data) });
		});

		this.layoutService.subscribe('LayoutService::onShowChat', () => {
			if (DesktopApi.isDesktop() && this.floatingWindowService?.hasFloatingVideo())
			{
				// the window goes away into the floating one, and the picker is not inside it
				this.#reactionsUiService.destroyPicker();
				this.layoutService.setDetached(
					this.currentCall.associatedEntity.name,
					this.currentCall.id,
					this.getActiveCallUsers(),
				);
				this.floatingWindowService.show({
					title: this.currentCall.associatedEntity.name,
				});
			}
			else
			{
				this.layoutService.fold(Text.decode(this.currentCall?.associatedEntity.name));
			}
		});

		this.layoutService.subscribe('LayoutService::onShowWebScreenSharePopup', () => {
			this.layoutService?.showWebScreenSharePopup(
				WebScreenSharePopup,
				this.viewPort?.getButtonElement('screen'),
				(event) => this._onCallViewToggleScreenSharingButtonClick(event),
			);
		});

		this.layoutService.subscribe('LayoutService::onHideScreenShare', () => {
			this.floatingWindowService?.hideScreenShareWindow();
			if (this.#isCommonRecordStarted() && this.#canLocalRecord())
			{
				BXDesktopSystem.CallRecordStopSharing();
			}
		});

		this.layoutService.subscribe('LayoutService::onTogglePiP', () => {
			this.togglePictureInPictureCallWindow();
		});

		this.hangupOptionsUiService = new HangupOptionsUiService({
			viewPort: this.viewPort,
			container: this.container,
		});

		this.feedbackUiService = new FeedbackUiService({
			viewPort: this.viewPort,
			container: this.container,
			darkMode: this.messengerFacade.isThemeDark(),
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
			this.isCallHangupButtonPressed = true;
			this.leaveCurrentCall(false, true);
		});

		this.hangupOptionsUiService.subscribe('HangupOptionsUiService::onLeaveCall', ({ data }) => {
			const { callId, callType } = data;
			Analytics.getInstance().onDisconnectCall({
				callId,
				callType,
				subSection: Analytics.AnalyticsSubSection.contextMenu,
				mediaParams: {
					video: Hardware.isCameraOn,
					audio: !Hardware.isMicrophoneMuted,
				},
			});
			this.leaveCurrentCall();
		});

		this.documentEditorService = new DocumentEditorService({
			viewPort: this.viewPort,
			container: this.container,
			resizeObserver: this.resizeObserver,
			messengerFacade: this.messengerFacade,
		});

		this.documentEditorService.subscribe('DocumentEditorService::onOpen', () => {
			if (this.viewPort)
			{
				this.buttonStateService?.activateDocumentButton(true);
			}
		});

		this.documentEditorService.subscribe('DocumentEditorService::onClose', ({ data }) => {
			if (data.needsContainerRemoval)
			{
				this.removeContainer();
			}
		});

		this.documentEditorService.subscribe('DocumentEditorService::onResize', () => {
			// Coordinate resize with LayoutService if needed
			this._onResize();
		});

		this.documentEditorService.subscribe('DocumentEditorService::onDocumentCreated', (event) => {
			const data = event.getData();

			if (this.currentCall)
			{
				this.currentCall.sendCustomMessage(DOC_CREATED_EVENT, true);
			}

			Analytics.getInstance().onDocumentUpload({
				...this.#getAnalyticsCallParams(),
				type: data.documentType,
			});

			BX.onCustomEvent(this, DOC_CREATED_EVENT, data);
		});

		this.documentEditorService.subscribe('DocumentEditorService::onDocumentMenuAction', (event) => {
			Analytics.getInstance().onDocumentCreate({
				...this.#getAnalyticsCallParams(),
				type: event.getData().documentType,
			});
		});

		this.documentEditorService.subscribe('DocumentEditorService::onLastResumeOpen', () => {
			Analytics.getInstance().onLastResumeOpen({
				...this.#getAnalyticsCallParams(),
			});
		});

		this.pipService = new PictureInPictureService({
			viewPort: this.viewPort,
		});

		this.recordingUiService = new RecordingUiService({
			viewPort: this.viewPort,
			onRecordMenuOpen: () => this.layoutService?.dismissWebScreenSharePopupForCurrentSession(),
		});

		this.recordingUiService.subscribe('RecordingUiService::onStartRecord', ({ data }) => {
			const { recordType, isCloud } = data;

			this.commonRecord.type = recordType;

			if (isCloud)
			{
				const kind = recordType === CallCommonRecordType.Audio ? CloudRecordKind.AUDIO : CloudRecordKind.VIDEO;
				this.buttonStateService?.blockRecordButton();
				this.currentCall.setCloudRecordState(CloudRecordStatus.STARTED, kind);
			}
			else
			{
				this.commonRecord.state = CallCommonRecordState.Started;
				this.buttonStateService?.activateRecordButton(true);
				this.currentCall.sendLocalRecordState({
					action: CallCommonRecordState.Started,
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
					[CallCommonRecordState.Paused]: CloudRecordStatus.PAUSED,
					[CallCommonRecordState.Resumed]: CloudRecordStatus.STARTED,
					[CallCommonRecordState.Stopped]: CloudRecordStatus.STOPPED,
				};
				this.currentCall.setCloudRecordState(cloudStatusMap[state]);
				this.commonRecord.state = state;

				return;
			}

			if (state === CallCommonRecordState.Paused && this.#canLocalRecord())
			{
				BXDesktopSystem.CallRecordPause(true);
			}
			else if (state === CallCommonRecordState.Resumed && this.#canLocalRecord())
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
				this.currentCall.setCloudRecordState(CloudRecordStatus.DESTROYED);
				this.commonRecord.state = CallCommonRecordState.Destroyed;

				return;
			}

			this.currentCall.sendLocalRecordState({
				action: CallCommonRecordState.Destroyed,
				type: this.commonRecord.type,
				date: new Date(),
			});

			this.commonRecord.state = CallCommonRecordState.Destroyed;
		});

		this.recordingUiService.subscribe('RecordingUiService::onLocalRecordStartFailed', () => {
			this.notificationService?.showLocalRecordStartFailed();
			this.#stopCommonRecord();
		});

		this.copilotUiService = new CopilotUiService({
			viewPort: this.viewPort,
			container: this.container,
			CopilotPopupClass: CopilotPopup,
			onTariffGate: () => Util.openArticle(CallAI.helpSlider),
			copilotModelName: Extension.getSettings('call.core').ai?.copilotModelName ?? null,
		});

		this.copilotUiService.subscribe('CopilotUiService::onChangeStateCopilot', ({ data }) => {
			const { desiredState } = data;
			const stateMap = {
				enabled: RecorderStatus.ENABLED,
				paused: RecorderStatus.PAUSED,
				destroyed: RecorderStatus.DESTROYED,
			};
			const recorderStatus = stateMap[desiredState];

			if (recorderStatus !== undefined)
			{
				if (desiredState === 'paused')
				{
					Analytics.getInstance().copilot.onSelectAIOff({
						...this.#getAnalyticsCallParams(),
					});
				}

				if (desiredState === 'destroyed')
				{
					Analytics.getInstance().copilot.onSelectAIDelete({
						...this.#getAnalyticsCallParams(),
					});
				}

				this.#onChangeStateCopilotAction(recorderStatus);
			}
		});

		if (DesktopApi.isDesktop())
		{
			this.floatingWindowService = new FloatingWindowService({
				floatingVideo: false,
				floatingScreenShare: true,
				darkMode: this.messengerFacade.isThemeDark(),
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onMainAreaClick', () => {
				this.layoutService?.unfold({ isReturnGesture: true });
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onButtonClick', ({ data }) => {
				this._onFloatingVideoButtonClick(data);
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onBackToCall', () => {
				DesktopApi.activateWindow();
				DesktopApi.changeTab('im');
				this.layoutService?.unfold({ isReturnGesture: true });
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onStopSharing', (event) => {
				DesktopApi.activateWindow();
				DesktopApi.changeTab('im');
				this.floatingWindowService?.hideScreenShareWindow();
				this.currentCall?.stopScreenSharing({ reason: this.#screenStopReason(event.getData()) });

				if (this.#isCommonRecordStarted() && this.#canLocalRecord())
				{
					BXDesktopSystem.CallRecordStopSharing();
				}
			});

			this.floatingWindowService.subscribe('FloatingWindowService::onChangeScreen', () => {
				this._onFloatingScreenShareChangeScreenClick();
			});
		}
	}

	updateCallViewUsers(callId, userList)
	{
		if (!this.viewPort)
		{
			return;
		}

		const convertAllItemsToInt = (arr) => Array.from(arr, (item) => parseFloat(item));
		const userListInt = convertAllItemsToInt(userList);

		let userDataInt = [];
		let notIncludedEl = [];

		if (this.currentCall.userData)
		{
			this.layoutService?.updateUsers(
				this.currentCall,
				this.currentCall.userData,
				Object.keys(this.currentCall.userData),
				{ forceFetch: true },
			) ?? this.viewPort.updateUserData(this.currentCall.userData);

			userDataInt = convertAllItemsToInt(Object.keys(this.currentCall.userData));
			notIncludedEl = userListInt.filter((id) => !userDataInt.includes(id));
		}

		if (this.currentCall.userData && notIncludedEl.length === 0)
		{
			this.layoutService?.refreshUsers(this.currentCall, userListInt, { force: true });

			return;
		}

		Util.getUsers(callId, userListInt).then((userData) =>
		{
			this.layoutService?.updateUsers(
				this.currentCall,
				userData,
				userListInt,
				{ forceFetch: true },
			) ?? this.viewPort.updateUserData(userData);
		});
	}

	createVideoStrategy()
	{
		if (this.videoStrategy)
		{
			this.videoStrategy.destroy();
		}

		const strategyType = this.incomingVideoStrategyType;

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

	setFeatureScreenSharing(enable)
	{
		this.featureScreenSharing = enable;
	}

	setVideoStrategyType(type)
	{
		if (this.videoStrategy)
		{
			this.videoStrategy.setType(type);
		}
	}

	getExternalContainer()
	{
		let externalContainer = document.querySelector(`.${BX.Messenger.v2.Lib.CallManager.viewContainerClass}`);

		if (!externalContainer)
		{
			externalContainer = BX.create('div', {
				props: { className: BX.Messenger.v2.Lib.CallManager.viewContainerClass },
			});

			document.body.appendChild(externalContainer);
		}

		// A modal focus trap marks body siblings inert; the call window opts out on every call,
		// not only when this container happens to be created here.
		externalContainer.setAttribute('data-a11y-ignore-inert', 'true');

		return externalContainer;
	}

	createContainer()
	{
		this.container = BX.create('div', {
			props: { className: `bx-messenger-call-overlay ${Util.isChatMountInPage() ? '--fixed' : ''}` },
			events: {
				click: (event) => event.stopPropagation(),
			}
		});

		const externalContainer = this.getExternalContainer();
		externalContainer.insertBefore(this.container, externalContainer.firstChild);

		ZIndexManager.getOrAddStack(document.body).register(this.container);

		externalContainer.classList.add('bx-messenger-call');
	}

	removeContainer()
	{
		if (this.container)
		{
			ZIndexManager.getStack(document.body).unregister(this.container);
			Dom.remove(this.container);
			this.container = null;
			this.getExternalContainer().classList.remove('bx-messenger-call');
		}
	}

	answerChildCall()
	{
		// The call being left is still in the slot; after the teardown below nothing of it is heard.
		this.#reconnectSeriesReporter.reportCallLost();

		this.#teardownCallConnection();
		this.#bindChildCallEvents(this.childCall);

		const provider = this.childCall.provider;
		const uuid = this.childCall.uuid;

		const isLegacyCall = Util.isLegacyCall(provider, this.childCall.scheme);

		this.initCallPromise = isLegacyCall
			? Promise.resolve()
			: CallTokenManager.getToken(this.childCall.associatedEntity.chatId);
		const thisPromise = this.initCallPromise;

		this.initCallPromise
			.then((token) => {
				const config = {
					provider,
					token,
					entityType: 'chat',
					entityId: this.childCall.associatedEntity.id,
					videoEnabled: Hardware.isCameraOn,
					enableMicAutoParameters: Hardware.enableMicAutoParameters,
					joinExisting: true,
					roomId: uuid,
					debug: this.debug,
					chatInfo: this.childCall.associatedEntity,
				};

				return isLegacyCall
					? CallEngineLegacy.getCallWithId(this.childCall.id)
					: CallEngine.getCallWithId(uuid, config);
			})
			.then(() => {
				if (this.initCallPromise !== thisPromise)
				{
					return Promise.reject({ code: 'CALL_CANCELLED' });
				}

				this.childCall.answer();
			})
			.catch((error) => {
				if (error?.code === 'CALL_CANCELLED')
				{
					return;
				}

				// todo: We probably need to add hangup from current call and show a notification with error message
				console.error('Can\'t answer a child call', error);
			});
	}

	setReconnectingCameraId(id)
	{
		this.reconnectingCameraId = id;

		if (id)
		{
			this.updateCameraSettingsInCurrentCallAfterReconnecting(id);
		}
	}

	updateCameraSettingsInCurrentCallAfterReconnecting(cameraId)
	{
		if (this.currentCall.cameraId === cameraId)
		{
			return;
		}

		const devicesList = Hardware.getCameraList();

		if (!devicesList.find((device) => device.deviceId === cameraId))
		{
			return;
		}

		this.#logCameraDeviceSwitch(MediaReason.ReconnectRestore, { deviceId: cameraId });
		this.currentCall.setCameraId(cameraId);
		this.setReconnectingCameraId(null);
	}

	#onChildCallFirstMedia(e)
	{
		if (!this.childCall)
		{
			return;
		}

		this.#switchToChildCall();
		this.layoutService?.handleMediaEvent(e);
	}

	#onChildCallFirstUserJoined(e)
	{
		if (!this.childCall)
		{
			return;
		}

		this.#switchToChildCall();
		this.layoutService?.handleUserJoinEvent('onUserJoined', e, this.currentCall);
	}

	#hangupChildCall()
	{
		if (!this.childCall)
		{
			return;
		}

		this.#removeChildCallEvents(this.childCall);
		this.childCall.hangup(false, '', true);
		this.childCall = null;
	}

	#clearSavedScreenStream()
	{
		if (this.savedScreenStream)
		{
			Util.stopMediaStream(this.savedScreenStream);
			this.savedScreenStream = null;
		}
	}

	#switchToChildCall()
	{
		if (!this.childCall)
		{
			return;
		}

		this.log('Finishing one-to-one call, switching to group call');

		const newCall = this.childCall;
		this.childCall = null;

		let previousRecordType = CallCommonRecordType.None;

		if (this.#isCommonRecordStarted())
		{
			previousRecordType = this.commonRecord.type;
			this.#stopCommonRecord();
		}

		this.viewPort.showButtons(['floorRequest', 'hangupOptions']);

		this.#removeChildCallEvents(newCall);

		// Above removeCallEvents(): the one-to-one call is hung up below, and by then no event of it
		// reaches the controller on any engine.
		this.#reconnectSeriesReporter.reportCallLost();

		this.removeCallEvents();
		const oldCall = this.currentCall;

		Analytics.getInstance().onFinishCall({
			...this.#getAnalyticsCallParams(),
			status: Analytics.AnalyticsStatus.privateToGroup,
			chatId: this.currentCall.associatedEntity.id,
			callUsersCount: this.getMaxActiveCallUsers().length,
			callLength: Util.getTimeInSeconds(this.currentCall.startDate),
		});

		oldCall.keepStreams = true;

		if (this.savedScreenStream && oldCall.clearScreenStream)
		{
			oldCall.clearScreenStream();
		}

		// Both sides switch on their own, so the one that switched first has already hung the 1-1 call
		// up, and that hangup reached us as `Call::hangup`, which dropped its `ready`. hangup() then
		// refuses with "Hangup in wrong state" — an expected end of the race rather than a failure,
		// but the refusal still belongs in the call log, which only shows in the console under debug.
		// Engines other than the plain ones return nothing here, hence the optional calls.
		oldCall.hangup()?.catch?.((error) => this.log(error));

		this.currentCall = newCall;

		if (this.currentCall.associatedEntity && this.currentCall.associatedEntity.id && this.layoutService?.isFolded)
		{
			this.messengerFacade.openMessenger(this.currentCall.associatedEntity.id);
		}

		this.bindCallEvents();
		this.initSpeakerManager();
		this.createVideoStrategy();
		void this.#reactionsUiService.syncButton();

		if (this.savedScreenStream)
		{
			const stream = this.savedScreenStream;

			if (this.currentCall.startScreenSharingWithStream)
			{
				this.#logScreenShareTransfer('resumed');
				this.currentCall.startScreenSharingWithStream(stream);
			}
			else
			{
				this.#logScreenShareTransfer('dropped', MediaLogLevel.Warning);
				this.#clearSavedScreenStream();
				console.log('try to start screensharing, there is no startScreenSharingWithStream method in:', this.currentCall);
			}

			this.savedScreenStream = null;
		}

		// restart Follow-Up if it was started in one-to-one call
		if (oldCall.isCopilotActive && oldCall.isCopilotInitiator)
		{
			this.#onChangeStateCopilotAction(RecorderStatus.ENABLED);
		}

		// restart cloud recording if it was started in one-to-one call
		if (previousRecordType !== CallCommonRecordType.None)
		{
			this.#startCommonRecord(previousRecordType);
		}
	}

	checkDesktop()
	{
		if (Reflection.getClass('BX.Messenger.v2.Lib.DesktopManager'))
		{
			return new Promise((resolve) => {
				const desktop = BX.Messenger.v2.Lib.DesktopManager.getInstance();
				desktop.checkStatusInDifferentContext().then((result) => {
					resolve(result === false);
				});
			});
		}

		if (Reflection.getClass('BX.desktopUtils'))
		{
			return new Promise((resolve) => {
				BX.desktopUtils.runningCheck(
					() => resolve(false),
					() => resolve(true),
				);
			});
		}

		return Promise.resolve(true);
	}

	isMutedPopupAllowed()
	{
		if (!this.notificationService?.allowMutePopup || !this.currentCall)
		{
			return false;
		}

		const currentRoom = this.currentCall.currentRoom && this.currentCall.currentRoom();

		return !currentRoom || currentRoom.speaker == this.userId;
	}

	isConferencePageOpened(dialogId)
	{
		const tagPresent = LocalStorage.get(
			CallEngine.getSiteId(),
			CallEngine.getCurrentUserId(),
			CallEngine.getConferencePageTag(dialogId),
			'N',
		);

		return tagPresent === 'Y';
	}

	/**
	 * @param {Object} params
	 * @param {bool} [params.video = false]
	 */
	showIncomingCall(params)
	{
		if (!Type.isPlainObject(params))
		{
			params = {};
		}
		params.video = params.video === true;

		this.feedbackUiService?.destroy();

		const allowVideo = this.callWithLegacyMobile ? params.video === true : true;

		const incomingCall = this.currentCall;
		this.callNotification = new IncomingCall({
			callId: Util.getCallIdentifier(incomingCall),
			callType: 'regular',
			callerName: this.currentCall.associatedEntity.name,
			callerAvatar: this.currentCall.associatedEntity.avatar,
			callerType: this.currentCall.associatedEntity.advanced.chatType,
			callerColor: this.currentCall.associatedEntity.avatarColor,
			video: params.video,
			hasCamera: allowVideo,
			cameraState: allowVideo,
			microphoneState: !(this.currentCall.associatedEntity.userCounter > this.getMaxActiveMicrophonesCount()),
			zIndex: this.messengerFacade.getDefaultZIndex() + 200,
			onClose: this._onCallNotificationClose.bind(this),
			onDestroy: this._onCallNotificationDestroy.bind(this),
			onButtonClick: (event) => this._onCallNotificationButtonClick(event, incomingCall),
		});

		this.callNotification.show();
		this.scheduleCancelNotification(false);

		this.#startIncomingRingtone();
	}

	showIncomingConference()
	{
		const incomingCall = this.currentCall;
		this.callNotification = new IncomingCall({
			callId: Util.getCallIdentifier(incomingCall),
			callType: 'conference',
			zIndex: this.messengerFacade.getDefaultZIndex() + 200,
			callerName: this.currentCall.associatedEntity.name,
			callerAvatar: this.currentCall.associatedEntity.avatar,
			callerColor: this.currentCall.associatedEntity.avatarColor,
			onClose: this._onCallNotificationClose.bind(this),
			onDestroy: this._onCallNotificationDestroy.bind(this),
			onButtonClick: (event) => this._onCallNotificationButtonClick(event, incomingCall),
		});

		this.callNotification.show();
		this.scheduleCancelNotification(true);

		this.#startIncomingRingtone();
	}

	#startIncomingRingtone(allowBackgroundClaim = false)
	{
		clearTimeout(this.incomingRingtoneBroadcastReclaimTimeout);
		this.incomingRingtoneBroadcastReclaimTimeout = null;
		if (this.incomingRingtoneStartPending)
		{
			clearTimeout(this.incomingRingtoneStartTimeout);
			this.incomingRingtoneStartPending = false;
		}

		this.ringingCallId = Util.getCallIdentifier(this.currentCall);
		const marker = this.#getIncomingCallHandledStorageValue(
			this.#getIncomingCallHandledStorageKey(this.ringingCallId),
		);
		if (marker !== null && this.#isCurrentIncomingCallGeneration(this.ringingCallId, marker))
		{
			this.#handleIncomingCallHandledInAnotherTab(
				this.ringingCallId,
				this.#getIncomingCallHandledMarkerReason(marker),
			);

			return;
		}

		if (this.#claimIncomingRingtone(this.ringingCallId, allowBackgroundClaim) === false)
		{
			const ownerMarker = this.#getIncomingCallHandledStorageValue(
				this.#getIncomingRingtoneOwnerStorageKey(this.ringingCallId),
			);
			if (Type.isPlainObject(ownerMarker) && Type.isStringFilled(ownerMarker.ownerId))
			{
				this.#scheduleIncomingRingtoneOwnerReclaim(this.ringingCallId, ownerMarker.ownerId);
			}
			else if (document.hidden && ownerMarker === null)
			{
				this.#scheduleIncomingRingtoneBackgroundClaim(this.ringingCallId);
			}

			return;
		}

		const callId = this.ringingCallId;
		this.incomingRingtoneStartPending = true;
		this.incomingRingtoneStartTimeout = setTimeout(() => {
			const handledMarker = this.#getIncomingCallHandledStorageValue(
				this.#getIncomingCallHandledStorageKey(callId),
			);
			if (handledMarker !== null && this.#isCurrentIncomingCallGeneration(callId, handledMarker))
			{
				this.#handleIncomingCallHandledInAnotherTab(
					callId,
					this.#getIncomingCallHandledMarkerReason(handledMarker),
				);

				return;
			}

			const claimResult = this.#claimIncomingRingtone(callId, allowBackgroundClaim);
			if (
				this.ringingCallId !== callId
				|| !this.currentCall
				|| Util.getCallIdentifier(this.currentCall) !== callId
				|| claimResult === false
			)
			{
				this.#stopIncomingRingtone(callId, false, true);
				if (claimResult === false)
				{
					const ownerMarker = this.#getIncomingCallHandledStorageValue(
						this.#getIncomingRingtoneOwnerStorageKey(callId),
					);
					if (Type.isPlainObject(ownerMarker) && Type.isStringFilled(ownerMarker.ownerId))
					{
						this.#scheduleIncomingRingtoneOwnerReclaim(callId, ownerMarker.ownerId);
					}
				}

				return;
			}
			if (claimResult === null)
			{
				void this.#claimIncomingRingtoneWithoutStorage(callId).then((claimed) => {
					this.incomingRingtoneStartPending = false;
					if (
						!claimed
						|| this.ringingCallId !== callId
						|| !this.currentCall
						|| Util.getCallIdentifier(this.currentCall) !== callId
					)
					{
						this.#stopIncomingRingtone(callId, false, true);
						this.#scheduleIncomingRingtoneBroadcastReclaim(callId);

						return;
					}

					this.broadcastRingtoneOwnerCallId = callId;
					this.messengerFacade.repeatSound(this.audioRingtone, 3500, true);
				});

				return;
			}

			this.incomingRingtoneStartPending = false;
			this.messengerFacade.repeatSound(this.audioRingtone, 3500, true);
		}, INCOMING_RINGTONE_OWNER_SETTLE_DELAY);
	}

	#stopIncomingRingtone(callId = null, stopSound = true, keepTracking = false)
	{
		if (this.ringingCallId === null || (callId !== null && callId !== this.ringingCallId))
		{
			return false;
		}

		const ringingCallId = this.ringingCallId;
		const wasStartPending = this.incomingRingtoneStartPending;
		if (wasStartPending)
		{
			clearTimeout(this.incomingRingtoneStartTimeout);
			this.incomingRingtoneStartPending = false;
		}

		if (stopSound && !wasStartPending)
		{
			this.messengerFacade.stopRepeatSound(this.audioRingtone);
		}
		else if (!stopSound && !wasStartPending)
		{
			// A concurrent claimant can have started its audio before it learns that another tab
			// owns the ringtone. Silence this tab, but do not relay a stop back to the winner.
			this.messengerFacade.stopRepeatSound(this.audioRingtone, true);
		}
		if (!keepTracking)
		{
			clearTimeout(this.incomingRingtoneBroadcastReclaimTimeout);
			this.incomingRingtoneBroadcastReclaimTimeout = null;
			this.ringingCallId = null;
			this.#releaseIncomingRingtone(ringingCallId);
		}

		return true;
	}

	scheduleCancelNotification(isIncomingConference = false)
	{
		clearTimeout(this.hideIncomingCallTimeout);
		const incomingCall = this.currentCall;
		if (!incomingCall)
		{
			return;
		}
		const callId = Util.getCallIdentifier(incomingCall);
		const generation = this.incomingCallGenerationByCall.get(incomingCall)
			?? this.incomingCallGenerations.get(callId)
			?? this.#getIncomingCallHandledStorageValue(this.#getIncomingCallGenerationStorageKey(callId));
		this.hideIncomingCallTimeout = setTimeout(() => {
			if (
				this.currentCall !== incomingCall
				|| !this.#isCurrentIncomingCallGeneration(callId, generation)
			)
			{
				return;
			}

			Analytics.getInstance().onJoinCall({
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				callType: isIncomingConference ? Analytics.AnalyticsType.videoconf : this.getCallType(),
				status: Analytics.AnalyticsStatus.noAnswer,
				associatedEntity: incomingCall.associatedEntity,
				isVpnActive: this.#isVpnConnected(),
			});

			if (this.callNotification)
			{
				this.callNotification.close();
			}

			this.#storeHandledIncomingCall(incomingCall);
			this.#teardownCallConnection();
			this.currentCall = null;
			this.#clearPromotedAdminTimeout();
		}, 30 * 1000);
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

	isUserAgentSupported()
	{
		if (DesktopApi.isDesktop())
		{
			return DesktopApi.getApiVersion() > 48;
		}

		if ('VoxImplant' in window)
		{
			return VoxImplant.getInstance().isRTCsupported();
		}

		return Util.isWebRTCSupported();
	}

	getBlockedButtons(needBlockAddButton = false): string[]
	{
		const result = ['camera', 'record', 'copilot'];
		// A guest calls the people of their own chat only, while the selector behind this button reaches the
		// whole portal - so the button is offered blocked rather than live-but-silent. Blocking is how this
		// interface already says "not available here" (@see ButtonStateService.blockForLegacyMobile).
		if (!this.messengerFacade.showUserSelector || needBlockAddButton || this.#isGuestUser())
		{
			result.push('add');
		}

		return result;
	}

	prepareCall(callData)
	{
		this.preparedCall = callData;
	}

	startCall(dialogId, video, chatInfo, options = {})
	{
		if (!this.isUserAgentSupported())
		{
			this.notificationService?.showUnsupportedNotification();

			return;
		}

		// The guard goes first: while another call is being initialized this click is ignored and the slot
		// stays untouched. Releasing it here would decline the ringing call without entering anywhere.
		if (this.initCallPromise)
		{
			return;
		}

		const call = CallEngineLegacy.getCallWithDialogId(dialogId) || CallEngine.getCallWithDialogId(dialogId);
		if (call)
		{
			// The addressed dialog already has a call: the decision about the slot belongs to the entry that
			// actually enters it, so joinCall() takes its own snapshot, captures its own opener and releases
			// the slot on its own.
			this.joinCall(call.id, call.uuid, video, { chatInfo: call.associatedEntity, mustCreate: true });

			return;
		}

		// Captured before the slot is released: tearing the previous call down moves the focus away from the
		// element that started this gesture. By the time the window is built the chat header may be redrawn.
		this.#pendingOpener = document.activeElement;

		// A new call is being created. A target without a call key never matches the slot, so the decision is
		// Enter or a release — never Unfold: an explicit call must not turn into "show the ringing call".
		this.#releaseCallSlot(decideSlotAction(this.#getSlotSnapshot(), { callKey: null, dialogId }));
		MediaLog.beginCall();

		this.feedbackUiService?.destroy();

		let provider = Provider.Plain;
		if (dialogId.toString().startsWith('chat'))
		{
			provider = Util.getConferenceProvider();
		}

		const isPlainCall = provider === Provider.Plain;
		const isLegacyCall = Util.isLegacyCall(provider);

		const callTokenPromise = isLegacyCall ? Promise.resolve() : CallTokenManager.getToken(chatInfo.chatId);

		const isCallPrepared = this.preparedCall?.dialogId === dialogId;

		const startingCallLogContext = this.#beginStartingCallLogContext({
			chatId: this.#toCallLogNumber(chatInfo?.chatId),
		});
		let createdCall = null;

		const debug1 = Date.now();
		this.initCallPromise = this.messengerFacade.openMessenger(dialogId);
		const thisPromise = this.initCallPromise;
		this.#pendingCreateCallIsPlainJwt = isPlainCall && !isLegacyCall;

		this.initCallPromise
			.then(() => {
				return Hardware.init();
			})
			.then(async () => {
				if (video && isCallPrepared)
				{
					this.#prepareLocalStreamInBackground(provider);
				}

				this.createContainer();
				const hiddenButtons = this.#getHiddenCallButtons(isPlainCall);

				const cameraBeforeEntry = Hardware.isCameraOn;
				Hardware.setIsCameraOn({
					isCameraOn: video,
					reason: CameraStateReason.User,
					trace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
				});
				this.#logCameraInitialState({ requested: video, previous: cameraBeforeEntry });

				const isCopilotFeaturesEnabled = (!isLegacyCall && isPlainCall && CallSettingsManager.plainCallFollowUpEnabled) || !isPlainCall;
				const isCloudRecordFeaturesEnabled = DesktopApi.isDesktop()
					|| (isPlainCall && CallSettingsManager.plainCallCloudRecordingEnabled)
					|| !isPlainCall;

				const isBitrixProvider = provider === Provider.Bitrix;
				this.viewPort = await this.#buildCallViewPort({
					hiddenButtons,
					isCopilotFeaturesEnabled,
					isCloudRecordFeaturesEnabled,
					layout: dialogId.toString().startsWith('chat') ? ViewLayout.Grid : ViewLayout.Centered,
					showShareButton: this.featureScreenSharing !== FeatureState.Disabled,
					blockedButtons: this.getBlockedButtons(isPlainCall),
					showAddUserButtonInList: isPlainCall,
					isCopilotActive: false,
					externalSpeakerManagement: isBitrixProvider,
				}, resolveCallEngineClass(provider, isLegacyCall));

				this.bindCallViewEvents();

				if (isCallPrepared)
				{
					this.viewPort.isPreparing = true;
					if (this.preparedCall.user)
					{
						this.viewPort.appendUsers({
							[this.preparedCall.user]: UserState.Calling,
						});
					}
					this.viewPort.updateUserData(this.preparedCall.userData);
					Util.setUserData(this.preparedCall.userData);
					if (this.localStream)
					{
						this.layoutService?.setLocalStream(provider, MediaRenderer, Hardware);
					}

					this.viewPort.show();
				}

				if (video && !Hardware.hasCamera())
				{
					this.notificationService?.showNotification(BX.message('IM_CALL_ERROR_NO_CAMERA'));
					video = false;
				}

				return callTokenPromise;
			})
			.then((callToken) =>
			{
				if (!isPlainCall)
				{
					return callToken;
				}

				return Hardware.checkMicrophonePermission().then(() => callToken);
			})
			.then((callToken) => {
				if (!Util.isLegacyCall(provider) && !callToken)
				{
					throw Util.createEmptyCallTokenError();
				}

				const callEngine = isLegacyCall ? CallEngineLegacy : CallEngine;

				const createCall = () => callEngine.createCall({
					entityType: 'chat',
					entityId: dialogId,
					provider,
					videoEnabled: Boolean(video),
					enableMicAutoParameters: Hardware.enableMicAutoParameters,
					joinExisting: false,
					debug: this.debug,
					token: callToken,
					chatInfo,
					invitePeriod: options.invitePeriod,
					cameraTrace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
				});

				return createCall().then((result) => this.#recoverFromZombieRoom(result, createCall));
			})
			.then((e) => {
				if (this.initCallPromise !== thisPromise)
				{
					// This tab created the room and then abandoned it, so finish it instead of
					// leaving a zombie. Only a fresh 1-1 room (isNew, numeric dialogId): a group
					// room or one we merely joined may already hold other participants.
					const isGroupRoom = dialogId.toString().startsWith('chat');
					if (e?.call && isPlainCall && e.isNew && !isGroupRoom)
					{
						e.call.hangup(true, '', true)?.catch?.(() => {});
					}

					return;
				}

				const debug2 = Date.now();
				this.currentCall = e.call;
				this.currentCallIsNew = e.isNew;
				createdCall = e.call;

				this.#clearPromotedAdminTimeout();

				if (!this.viewPort)
				{
					this.leaveCurrentCall(true);

					return;
				}

				void this.#reactionsUiService.syncButton();

				if (isLegacyCall)
				{
					this.#onUpdateCallCopilotState(this.currentCall.isCopilotActive);
				}

				this.log(`Call creation time: ${(debug2 - debug1) / 1000} seconds`);

				if (this.currentCall.isCopilotActive && isLegacyCall)
				{
					this.sendStartCopilotRecordAnalytics({ isFailure: false, isAutostart: true });
				}

				this.#applyDefaultDevicesToCurrentCall();

				this.autoCloseCallView = true;
				this.bindCallEvents();
				this.#fetchAndSetGuestLink();
				this.initSpeakerManager();
				this.createVideoStrategy();

				if (isCallPrepared)
				{
					this.viewPort.isPreparing = false;
				}

				if (Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme))
				{
					this.viewPort.appendUsers(this.currentCall.getUsers());
					this.updateCallViewUsers(this.currentCall.id, this.getCallUsers(true));
				}

				this.viewPort.show();

				this.copilotUiService?.showNotify({
					isCopilotActive: this.currentCall.isCopilotActive,
					provider: this.currentCall.provider,
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
					force: true,
				});

				this.#showCloudRecordPromo();

				if (this.currentCallIsNew)
				{
					this.log('Inviting users');
					Analytics.getInstance().onStartCall({
						...this.#getAnalyticsCallParams(),
						mediaParams: {
							video: Hardware.isCameraOn,
							audio: !Hardware.isMicrophoneMuted,
						},
						status: Analytics.AnalyticsStatus.success,
						associatedEntity: this.currentCall.associatedEntity,
						isCopilotActive: false,
						isVpnActive: this.#isVpnConnected(),
					});

					this.currentCall
						.inviteUsers({ users: isLegacyCall ? this.getCallUsers() : [] })
						.catch((error) => this.log('Can\'t invite users', error));

					this.messengerFacade.repeatSound('dialtone', 5000, true);
				}
				else
				{
					this.log('Joining existing call');
					Analytics.getInstance().onJoinCall({
						...this.#getAnalyticsCallParams(),
						mediaParams: {
							video: Hardware.isCameraOn,
							audio: !Hardware.isMicrophoneMuted,
						},
						section: Analytics.AnalyticsSection.chatWindow,
						element: Analytics.AnalyticsElement.videocall,
						status: Analytics.AnalyticsStatus.success,
						associatedEntity: this.currentCall.associatedEntity,
						isVpnActive: this.#isVpnConnected(),
					});

					if (this.currentCall.associatedEntity.userCounter > this.getMaxActiveMicrophonesCount())
					{
						this.#logMicrophoneJoinState(true, MediaReason.AutoMuteManyParticipants);
						Hardware.setIsMicrophoneMuted({
							isMicrophoneMuted: true,
							trace: { source: MediaSource.Join, reason: MediaReason.AutoMuteManyParticipants },
						});
						this.notificationService?.showAutoMicMuteNotification(
							this.layoutService?.isFolded ? null : this.viewPort?.buttons?.microphone?.elements?.icon,
						);
					}
					this.currentCall.answer();
				}

				this.checkVpnStatus();
				this._onUpdateLastUsedCameraId();
			})
			.catch(async (error) => {
				if (this.initCallPromise !== thisPromise)
				{
					return;
				}

				console.error(error);

				let errorCode = Util.getCallConnectionErrorCode(error);
				const errorMessage = Util.getCallConnectionErrorMessage(error);
				const errorName = Util.getCallConnectionErrorClass(error);

				// Business outcome, not a start failure: skip accidentLogger and onStartCallError.
				if (isBusinessLeaveReason(errorCode))
				{
					this.#finishCallOnBusinessLeave(errorCode);
					EventEmitter.emit('CallEvents::callStartFailed', { errorCode });
				}
				else
				{
					if (errorCode === 'CLIENT_UNCLASSIFIED' && error?.message)
					{
						errorCode = getUnknownErrorType(error?.message);
					}

					// What the user chose is not a failure of the service: the refusal still tears the
					// attempt down below, but it reaches neither the accident log nor analytics, where it
					// would be counted among the connection errors.
					if (!isUserCancellation(errorCode))
					{
						// addLog captures the call context synchronously, so nothing has to be awaited here:
						// the starting context is released by finally, on this outcome as on every other one.
						const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
						void accidentLogger?.addLog(error, errorCode);

						Analytics.getInstance().onStartCallError({
							callType: this.getCallType(provider),
							// The room of this attempt, not this.currentCall: a failure before the room
							// exists sends no identifier rather than the one of a call still running.
							callId: Util.getAnalyticsCallIdentifier(createdCall),
							errorCode,
							errorMessage,
							errorName,
							isVpnActive: this.#isVpnConnected(),
							isOffline: Util.isOfflineJoinFailure(errorCode, navigator.onLine),
						});
					}

					this.#onCallFailure({
						code: errorCode,
						message: error.message || '',
						mustCreate: true,
					});

					this.layoutService?.stopLocalStream();
				}
			})
			.finally(() =>
			{
				if (this.initCallPromise === thisPromise)
				{
					this.initCallPromise = null;
					this.#pendingCreateCallIsPlainJwt = false;
					// Every refusal of this chain lands here; the ownership check keeps a newer gesture intact.
					this.#pendingOpener = null;
				}
				this.preparedCall = null;

				this.#endStartingCallLogContext(startingCallLogContext);
			});
	}

	closeCallNotification()
	{
		if (this.callNotification)
		{
			this.callNotification.close();
		}
	}

	joinCall(
		callId: number,
		callUuid: string,
		video: boolean,
		options: { joinAsViewer?: boolean, chatInfo: {}, mustCreate?: Boolean },
	)
	{
		const joinAsViewer = BX.prop.getBoolean(options, 'joinAsViewer', false);

		if (!this.isUserAgentSupported())
		{
			this.notificationService?.showUnsupportedNotification();

			return;
		}

		// The guard goes first: while another call is being initialized this click is ignored and the slot
		// stays untouched. Releasing it here would decline the ringing call without entering anywhere.
		if (this.initCallPromise)
		{
			return;
		}

		// Captured before the slot is released: tearing the previous call down moves the focus away from the
		// element that started this gesture. By the time the window is built the chat header may be redrawn.
		this.#pendingOpener = document.activeElement;

		const call = CallEngineLegacy.calls[callId] || CallEngine.calls[callUuid];
		const decision = decideSlotAction(this.#getSlotSnapshot(), {
			callKey: call ? Util.getCallIdentifier(call) : (callUuid || callId),
		});

		if (decision === SlotDecision.Unfold)
		{
			this.unfold({ isReturnGesture: true });
			this.#pendingOpener = null;

			return;
		}

		this.#releaseCallSlot(decision);
		MediaLog.beginCall();

		const isCallPrepared = this.preparedCall?.dialogId === options.chatInfo.id;
		const isGroupCall = options.chatInfo.id.toString().startsWith('chat');
		const defaultProvider = isGroupCall ? Util.getConferenceProvider() : Provider.Plain;
		const provider = call?.provider || defaultProvider;
		const isLegacyCall = Util.isLegacyCall(provider, call?.scheme);
		// Picked from the raw arguments rather than from Util.getAnalyticsCallIdentifier: an entry into a
		// call this tab has never seen has no call object to read it off. The other place outside the
		// shared function is the recent-calls widget, which must not depend on `call.core`.
		const joinAttempt = { provider, callId: callUuid || callId };

		this.log(`Joining call ${callUuid}`);

		const startingCallLogContext = this.#beginStartingCallLogContext({
			roomId: Type.isStringFilled(callUuid) ? callUuid : undefined,
			callId: this.#toCallLogNumber(callId),
			chatId: this.#toCallLogNumber(options.chatInfo?.chatId),
		});

		this.initCallPromise = isLegacyCall ? Promise.resolve() : CallTokenManager.getToken(options.chatInfo.chatId);
		const thisPromise = this.initCallPromise;

		let joinConfig = null;
		let cameraBeforeEntry = null;
		let joinResult = null;
		const getCallForJoin = () => (isLegacyCall
			? CallEngineLegacy.getCallWithId(callId)
			: CallEngine.getCallWithId(callUuid, joinConfig));

		this.initCallPromise
			.then((callToken) => {
				joinConfig = {
					provider,
					entityType: 'chat',
					entityId: options.chatInfo.id,
					videoEnabled: Boolean(video),
					enableMicAutoParameters: Hardware.enableMicAutoParameters,
					joinExisting: true,
					roomId: callUuid,
					debug: this.debug,
					token: callToken,
					chatInfo: options.chatInfo,
					cameraTrace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
				};
				cameraBeforeEntry = Hardware.isCameraOn;

				// Guests defer the join until the lobby has persisted the new name,
				// so the first /v2/join carries the fresh guest token.
				if (this.#isGuestUser())
				{
					return null;
				}

				return getCallForJoin();
			})
			.then((result) => {
				if (this.initCallPromise !== thisPromise)
				{
					return Promise.reject({ code: 'CALL_CANCELLED' });
				}

				// Guests arrive here with result === null: their join is deferred until after the lobby.
				joinResult = result;
				this.#adoptCurrentCall(result, callUuid);

				this.#clearPromotedAdminTimeout();

				return this.messengerFacade.openMessenger(options.chatInfo.id);
			})
			.then(() => {
				return Hardware.init();
			})
			.then(async () => {
				let withVideo = Boolean(video);

				if (this.#isGuestUser())
				{
					const lobbyResult = await this.#runGuestLobbyAndPersistName(options.chatInfo?.name);
					if (lobbyResult === null)
					{
						// Call not created yet — nothing to decline. Release the lock so the guest can retry the join.
						this.#releaseEntryLock(thisPromise);

						return;
					}

					const guestJoinResult = await getCallForJoin();
					if (this.initCallPromise !== thisPromise)
					{
						// Same as in the answer path: the join already happened, so the local object
						// of the outdated entry is dropped. The balancer-side entry is not released —
						// see #dropPreAttachCall for why that is not reachable from here.
						this.#dropPreAttachCall(guestJoinResult);

						return Promise.reject({ code: 'CALL_CANCELLED' });
					}

					joinResult = guestJoinResult;
					this.#adoptCurrentCall(guestJoinResult, callUuid);

					withVideo = Boolean(lobbyResult.video);
					this.#logMicrophoneJoinState(!lobbyResult.audio, MediaReason.UserChoice);
					Hardware.setIsMicrophoneMuted({
						isMicrophoneMuted: !lobbyResult.audio,
						trace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
					});
				}

				if (!this.currentCall)
				{
					this.log('The call was destroyed while being answered');

					return;
				}

				this.createContainer();

				const hiddenButtons = this.#getHiddenCallButtons(this.currentCall.provider === Provider.Plain);

				Hardware.setIsCameraOn({
					isCameraOn: withVideo,
					reason: CameraStateReason.User,
					trace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
				});
				this.#logCameraInitialState({ requested: withVideo, previous: cameraBeforeEntry, joinResult });

				const isBitrixCall = this.currentCall.provider === Provider.Bitrix;
				this.viewPort = await this.#buildCallViewPort({
					layout: isGroupCall ? ViewLayout.Grid : ViewLayout.Centered,
					hiddenButtons,
					blockedButtons: this.getBlockedButtons(this.currentCall.provider === Provider.Plain),
					showAddUserButtonInList: this.currentCall.provider === Provider.Plain,
					isCloudRecordFeaturesEnabled: this.currentCall.isCloudRecordFeaturesEnabled,
					isCopilotFeaturesEnabled: this.currentCall.isCopilotFeaturesEnabled,
					isCopilotActive: this.currentCall.isCopilotActive,
					externalSpeakerManagement: isBitrixCall,
				});

				this.autoCloseCallView = true;
				this.bindCallViewEvents();
				this.initSpeakerManager();

				if (isCallPrepared)
				{
					this.viewPort.isPreparing = true;
					if (this.preparedCall.user)
					{
						this.viewPort.appendUsers({
							[this.preparedCall.user]: UserState.Calling,
						});
					}
					this.viewPort.updateUserData(this.preparedCall.userData);
					Util.setUserData(this.preparedCall.userData);
				}

				if (Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme))
				{
					this.viewPort.appendUsers(this.currentCall.getUsers());
					this.updateCallViewUsers(this.currentCall.id, this.getCallUsers(true));
				}

				this.viewPort.show();
				this.copilotUiService?.showNotify({
					isCopilotActive: this.currentCall.isCopilotActive,
					provider: this.currentCall.provider,
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				});
				this.#showCloudRecordPromo();
				this.checkVpnStatus();

				this.#applyDefaultDevicesToCurrentCall();

				this.bindCallEvents();
				this.#fetchAndSetGuestLink();
				this.createVideoStrategy();

				if (withVideo && !Hardware.hasCamera())
				{
					this.notificationService?.showNotification(BX.message('IM_CALL_ERROR_NO_CAMERA'));
					withVideo = false;
				}

				if (this.currentCall.associatedEntity.userCounter > this.getMaxActiveMicrophonesCount())
				{
					this.#logMicrophoneJoinState(true, MediaReason.AutoMuteManyParticipants);
					Hardware.setIsMicrophoneMuted({
						isMicrophoneMuted: true,
						trace: { source: MediaSource.Join, reason: MediaReason.AutoMuteManyParticipants },
					});
					this.notificationService?.showAutoMicMuteNotification(
						this.layoutService?.isFolded ? null : this.viewPort?.buttons?.microphone?.elements?.icon,
					);
				}

				this.currentCall.answer({
					joinAsViewer,
				});

				this._onUpdateLastUsedCameraId();

				Analytics.getInstance().onJoinCall({
					...this.#getAnalyticsCallParams(),
					mediaParams: {
						video: Hardware.isCameraOn,
						audio: !Hardware.isMicrophoneMuted,
					},
					section: Analytics.AnalyticsSection.chatList,
					element: Analytics.AnalyticsElement.joinButton,
					status: Analytics.AnalyticsStatus.success,
					associatedEntity: this.currentCall.associatedEntity,
					isVpnActive: this.#isVpnConnected(),
				});

				if (isCallPrepared && this.viewPort)
				{
					this.viewPort.isPreparing = false;
				}

				this.#releaseEntryLock(thisPromise);
			})
			.catch((error) => {
				if (error?.code === 'CALL_CANCELLED')
				{
					return;
				}

				this.#releaseEntryLock(thisPromise);
				this.#handleJoinCallError(error, joinAttempt);
			})
			.finally(() => this.#endStartingCallLogContext(startingCallLogContext));
	}

	/**
	 * Snapshot of the call slot for the slot policy.
	 *
	 * The slot is taken by `currentCall` — including a ringing incoming call, which has no window yet.
	 * That is why "the slot is taken" and "the call is answered" are two different questions.
	 *
	 * @return {{hasCall: boolean, isAnswered: boolean, callKey: ?(string|number)}}
	 */
	#getSlotSnapshot()
	{
		return {
			hasCall: Boolean(this.currentCall),
			isAnswered: Boolean(this.viewPort),
			callKey: this.currentCall ? Util.getCallIdentifier(this.currentCall) : null,
		};
	}

	/**
	 * The single place where the slot is released. Called by every entry point before it enters
	 * the addressed call, and only after the `initCallPromise` guard: a call that is not going to be
	 * entered must never release the slot, otherwise the user loses both calls.
	 *
	 * The slot is emptied synchronously — `leaveCurrentCall()` alone does not clear it and waits for
	 * an async hangup confirmation, so an entry started meanwhile would grab the same busy slot.
	 *
	 * @param {string} decision — SlotDecision
	 */
	#releaseCallSlot(decision)
	{
		if (!this.currentCall)
		{
			return;
		}

		if (decision === SlotDecision.ReleaseRingingAndEnter)
		{
			const handledCallKey = Util.getCallIdentifier(this.currentCall);

			// Mark the call as handled, otherwise a repeated invitation pops the incoming notification up again.
			this.answeredOrDeclinedCalls.add(handledCallKey);
			this.ignoreDeclinedCallsTimeout[handledCallKey] = setTimeout(
				() => this.answeredOrDeclinedCalls.delete(handledCallKey),
				15000,
			);

			clearTimeout(this.hideIncomingCallTimeout);
			this.#storeHandledIncomingCall(this.currentCall);
			this.closeCallNotification();
			this.#stopIncomingRingtone();

			Analytics.getInstance().onJoinCall({
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				callType: this.getCallType(),
				mediaParams: {
					video: Hardware.isCameraOn,
					audio: !Hardware.isMicrophoneMuted,
				},
				status: Analytics.AnalyticsStatus.decline,
				associatedEntity: this.currentCall.associatedEntity,
				isVpnActive: this.#isVpnConnected(),
			});

			// Listeners first: removeCallEvents() reads this.currentCall directly and would throw on an empty slot.
			this.#teardownCallConnection();
			// 603 (Decline), not 486 (Busy): at this moment the user is not in another call yet.
			this.currentCall.decline(603);
			this.currentCall = null;

			this.#clearPromotedAdminTimeout();

			return;
		}

		if (decision === SlotDecision.LeaveAnsweredAndEnter)
		{
			// leaveCurrentCall() releases media, stops the recording and closes the window on its own.
			this.leaveCurrentCall();

			if (this.currentCall)
			{
				// Only BitrixCall gets here with the call still in the slot: its hangup() raises no
				// onLeave, so the first point never ran and an open series would end up in the next call.
				this.#reconnectSeriesReporter.reportCallLost();

				this.#teardownCallConnection();
				this.currentCall = null;
			}
		}
	}

	/**
	 * Public entry for consumers that enter a call bypassing the controller (a conference is opened by the
	 * messenger itself). Releases the slot only when it is taken by a ringing incoming call — an answered
	 * call is never dropped silently.
	 */
	releaseRingingCallSlot()
	{
		if (!this.currentCall || this.viewPort)
		{
			return;
		}

		this.#releaseCallSlot(SlotDecision.ReleaseRingingAndEnter);
	}

	// A repeated dial can land into a zombie media room: the balancer keeps the
	// room of an already finished call when nobody had joined it before a fast
	// hangup (an empty room cannot be closed from the portal side). Detect this
	// by asking the portal for the call state and recover by closing the room
	// and re-creating the call. The retry result is returned as is, so at most
	// one recovery attempt happens per dial. The whole chain is bound to the
	// dial it started for: a cancelled or restarted dial stops the recovery.
	async #recoverFromZombieRoom(createResult, createCall)
	{
		const dialPromise = this.initCallPromise;
		const call = createResult?.call;
		if (
			!dialPromise
			|| !call
			|| createResult.isNew !== false
			|| call.provider !== Provider.Plain
			|| Util.isLegacyCall(call.provider, call.scheme)
		)
		{
			return createResult;
		}

		let callState = await this.#getCallStateForRecovery(call.uuid);
		if (!callState || this.initCallPromise !== dialPromise)
		{
			return createResult;
		}

		if (callState.exists && callState.state !== 'finished')
		{
			return createResult;
		}

		if (!callState.exists)
		{
			// A missing record does not prove a zombie: the room may belong to a
			// counter dial whose startCall webhook is still in flight (~2 sec).
			// Give the webhook its delivery window and re-check before killing
			// the room; a live call showing up means a legitimate join.
			await new Promise((resolve) => setTimeout(resolve, 2500));
			if (this.initCallPromise !== dialPromise)
			{
				return createResult;
			}

			callState = await this.#getCallStateForRecovery(call.uuid);
			if (!callState || this.initCallPromise !== dialPromise)
			{
				return createResult;
			}

			if (callState.exists && callState.state !== 'finished')
			{
				return createResult;
			}
		}

		this.log(`Zombie room detected (uuid: ${call.uuid}), closing the room and recreating the call`);
		try
		{
			await call.destroyZombieRoom();
		}
		catch (error)
		{
			this.log('Zombie room close failed, joining the existing room', error);

			return createResult;
		}

		call.destroy();

		// The balancer learns about the closed room asynchronously: an
		// immediate re-join may still return the dying room. Poll a few times
		// until a fresh room is created.
		const retryDelays = [0, 1500, 3000];
		let retried = null;
		let lastError = null;
		for (const delay of retryDelays)
		{
			if (delay > 0)
			{
				await new Promise((resolve) => setTimeout(resolve, delay));
			}
			if (this.initCallPromise !== dialPromise)
			{
				return retried ?? createResult;
			}

			retried?.call?.destroy();
			try
			{
				retried = await createCall();
			}
			catch (error)
			{
				this.log('Zombie room recovery join attempt failed, retrying', error);
				lastError = error;
				retried = null;
				continue;
			}

			if (retried?.isNew !== false)
			{
				return retried;
			}
			this.log('Zombie room recovery got the same room again, retrying');
		}

		// The only room the balancer keeps offering is the one we just closed;
		// joining it would fail with an obscure media error, so fail the dial
		// honestly and let the user retry.
		retried?.call?.destroy();
		if (lastError)
		{
			throw lastError;
		}
		const recoveryError = new Error('Could not recreate the call after closing a zombie room');
		recoveryError.name = 'ZOMBIE_ROOM_RECOVERY_FAILED';
		throw recoveryError;
	}

	async #getCallStateForRecovery(callUuid)
	{
		try
		{
			const response = await BX.ajax.runAction('call.CallManager.getCallState', {
				data: { callUuid },
			});

			return response?.data ?? null;
		}
		catch (error)
		{
			this.log('Zombie room check failed, joining the existing room', error);

			return null;
		}
	}

	leaveCurrentCall(force, finishCall = false) {
		// Let a pending plain-JWT createCall complete: its response carries the room UUID the
		// stale branch needs to finish the abandoned room.
		if (this.currentCall || !this.#pendingCreateCallIsPlainJwt)
		{
			Util.abortGetCallConnectionData();
		}

		this.initCallPromise = null;
		this.#pendingCreateCallIsPlainJwt = false;

		if (this.#isLocalRecordStarted())
		{
			Analytics.getInstance().onRecordStop({
				...this.#getAnalyticsCallParams(),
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
		else if (this.#canCloudRecord() && this.#isCommonRecordStarted())
		{
			// Cloud recording is shared and server-side: leaving a multi-user call does not stop it.
			// Send record_stop on disconnect only when this exit actually ends the recording:
			// finish-for-all, or a 1-on-1 (Plain) call where only the record initiator reports it.
			const isOneOnOneInitiator = this.currentCall.provider === Provider.Plain
				&& this.commonRecord.initiatorId === this.userId;
			if (finishCall || isOneOnOneInitiator)
			{
				const { callId, callType } = this.#getAnalyticsCallParams();
				this.recordingUiService?.trackCloudRecordStopOnDisconnect(
					callId,
					callType,
					this.commonRecord.info,
					finishCall,
				);
			}
		}

		this.#stopCommonRecord();

		if (this.viewPort)
		{
			this.viewPort.releaseLocalMedia();
		}

		if (this.currentCall)
		{
			this.answeredOrDeclinedCalls.delete(Util.getCallIdentifier(this.currentCall));
			this.currentCall.hangup(force, '', finishCall);
			if (force)
			{
				this.currentCall = null;
			}

			this.#clearPromotedAdminTimeout();
		}

		if (this.childCall)
		{
			this.#removeChildCallEvents(this.childCall);
			this.childCall.hangup(force, '', finishCall);
			this.childCall = null;
		}

		this.#clearSavedScreenStream();

		if (this.viewPort)
		{
			this.viewPort.close();
		}

		this.#stopAllMediaStreams();
	}

	hasActiveCall()
	{
		return Boolean((this.currentCall && this.currentCall.isAnyoneParticipating()) || this.viewPort);
	}

	hasVisibleCall()
	{
		return Boolean(this.viewPort && this.viewPort.visible && this.viewPort.size == ViewSize.Full);
	}

	hasFoldedCall(): boolean
	{
		return Boolean(this.viewPort && this.layoutService?.isFolded);
	}

	/**
	 * @group CommonRecord
	 */
	#canLocalRecord(): boolean
	{
		if (!this.currentCall)
		{
			return false;
		}

		const isDesktop = DesktopApi.isDesktop();
		const isValidApi = DesktopApi.getApiVersion() >= 54;

		// It's a desktop with the right API version.
		if (!isDesktop || !isValidApi)
		{
			return false;
		}

		// If cloud recording is disabled, can record local
		if (!CallCloudRecord.serviceEnabled)
		{
			return true;
		}

		// If the cloud recording tariff is not available, can record local
		if (!CallCloudRecord.tariffAvailable)
		{
			return true;
		}

		// If the cloud recording is active, and it is a paid plan, then we turn it on only in plain
		return this.currentCall.provider === Provider.Plain;
	}

	/**
	 * @group CommonRecord
	 */
	#canCloudRecord(): boolean
	{
		if (!this.currentCall)
		{
			return false;
		}

		const isPlainCall = this.currentCall.provider === Provider.Plain;
		const cloudRecordingEnabled =			(isPlainCall && CallSettingsManager.plainCallCloudRecordingEnabled) || !isPlainCall;

		return CallCloudRecord.serviceEnabled && CallCloudRecord.tariffAvailable && cloudRecordingEnabled;
	}

	/**
	 * @group CommonRecord
	 */
	#canCommonRecord(): boolean {
		return this.#canLocalRecord() || this.#canCloudRecord();
	}

	/**
	 * @group CommonRecord
	 */
	#isLocalRecordStarted(): boolean
	{
		return (
			this.#canLocalRecord()
			&& this.commonRecord.state != CallCommonRecordState.Stopped
			&& this.commonRecord.state != CallCommonRecordState.Destroyed
		);
	}

	/**
	 * @group CommonRecord
	 */
	#isCommonRecordStarted(): boolean
	{
		return (
			this.#canCommonRecord()
			&& this.commonRecord.state != CallCommonRecordState.Stopped
			&& this.commonRecord.state != CallCommonRecordState.Destroyed
		);
	}

	useDevicesInCurrentCall(deviceList, isForceUse = false)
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
				{
					// Pick up any plugged-in microphone, but never override an explicit manual choice.
					const microphoneManuallySelected = this.#callsWithManualMicrophone.has(this.currentCall);
					if (isForceUse || !microphoneManuallySelected)
					{
						const newDeviceId = Hardware.getDefaultDeviceIdByGroupId(deviceInfo.groupId, 'audioinput');
						this.#logMicrophoneDeviceSwitch(MediaReason.AutoAdded, {
							...this.#deviceFields(deviceInfo),
							deviceId: newDeviceId,
						});
						this.currentCall.setMicrophoneId(newDeviceId);
						this.viewPort.setMicrophoneId(newDeviceId);
					}

					break;
				}
				case 'videoinput':
					if (deviceInfo.deviceId === 'default' || isForceUse)
					{
						this.#logCameraDeviceSwitch(MediaReason.AutoAdded, this.#deviceFields(deviceInfo));
						this.currentCall.setCameraId(deviceInfo.deviceId);
					}

					if (this.reconnectingCameraId === deviceInfo.deviceId && !Hardware.isCameraOn)
					{
						this.updateCameraSettingsInCurrentCallAfterReconnecting(deviceInfo.deviceId);
					}

					break;
			}
		}

		const audioOutputs = deviceList.filter((deviceInfo) => deviceInfo.kind === 'audiooutput');
		if (audioOutputs.length === 0 || !this.viewPort)
		{
			return;
		}

		// One target per event: 'default' and the device itself arrive together after a reconnect,
		// and applying them one by one would switch the sink twice.
		if (this.activeSpeakerManager)
		{
			let targetDeviceId = '';
			for (const deviceInfo of audioOutputs)
			{
				const newDeviceId = (deviceInfo.deviceId === 'default' || isForceUse)
					? Hardware.getDefaultDeviceIdByGroupId(deviceInfo.groupId, 'audiooutput')
					: deviceInfo.deviceId;

				targetDeviceId = newDeviceId || targetDeviceId;
			}

			if (targetDeviceId)
			{
				this.activeSpeakerManager.onDeviceAdded(targetDeviceId, audioOutputs.length === 1);
			}

			return;
		}

		// the stored choice itself: defaultSpeaker would stand in the first output for a choice missing from the list
		const savedSpeaker = Hardware.savedSpeaker;
		let targetDeviceId = null;
		for (const deviceInfo of audioOutputs)
		{
			if (deviceInfo.deviceId === 'default' || isForceUse)
			{
				targetDeviceId = Hardware.getDefaultDeviceIdByGroupId(deviceInfo.groupId, 'audiooutput');
			}
			else if (
				deviceInfo.deviceId === this.viewPort.speakerId
				|| (savedSpeaker !== '' && deviceInfo.deviceId === savedSpeaker)
			)
			{
				targetDeviceId = deviceInfo.deviceId;
			}
			else if (!this.viewPort.speakerId && targetDeviceId === null)
			{
				targetDeviceId = deviceInfo.deviceId;
			}
		}

		if (targetDeviceId !== null)
		{
			// A reconnected output keeps its id, so the view has to apply it again to reach the elements.
			this.viewPort.setSpeakerId(targetDeviceId, { force: targetDeviceId === this.viewPort.speakerId });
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
						const microphoneIds = Object.keys(Hardware.microphoneList);
						let deviceId;

						if (microphoneIds.includes('default'))
						{
							const deviceGroup = Hardware.getDeviceGroupIdByDeviceId('default', 'audioinput');
							deviceId = Hardware.getDefaultDeviceIdByGroupId(deviceGroup, 'audioinput');
						}

						if (!deviceId)
						{
							deviceId = microphoneIds.length > 0 ? microphoneIds[0] : '';
						}

						this.#logMicrophoneDeviceSwitch(
							deviceId ? MediaReason.DeviceRemoved : MediaReason.NoDevicesLeft,
							{ deviceId },
						);
						this.currentCall.setMicrophoneId(deviceId);

						if (this.currentCall.provider === Provider.Bitrix)
						{
							this.viewPort.setMicrophoneId(deviceId);
						}
					}

					break;
				case 'videoinput':
					if (this.currentCall.cameraId == deviceInfo.deviceId)
					{
						const cameraIds = Object.keys(Hardware.cameraList);
						this.#logCameraDeviceSwitch(
							cameraIds.length > 0 ? MediaReason.DeviceRemoved : MediaReason.NoDevicesLeft,
							{ deviceId: cameraIds.length > 0 ? cameraIds[0] : '' },
						);
						this.currentCall.setCameraId(cameraIds.length > 0 ? cameraIds[0] : '');

						// The torn-down renderer reports the loss as an empty stream, which reads as a failure. With
						// no camera left there is nothing to bring back: the loss is a decision, and the intent goes
						// out with it, or the recovery chases a device that does not exist.
						if (cameraIds.length === 0)
						{
							Hardware.setIsCameraOn({
								isCameraOn: false,
								reason: CameraStateReason.Policy,
								trace: { source: MediaSource.System, reason: MediaReason.NoDevicesLeft },
							});
						}
					}

					break;
				case 'audiooutput':
					if (this.activeSpeakerManager)
					{
						this.activeSpeakerManager.onDeviceLost(deviceInfo.deviceId);
					}
					else if (this.viewPort && this.viewPort.speakerId == deviceInfo.deviceId)
					{
						const speakerIds = Object.keys(Hardware.audioOutputList);
						let deviceId;

						if (speakerIds.includes('default'))
						{
							const deviceGroup = Hardware.getDeviceGroupIdByDeviceId('default', 'audiooutput');
							deviceId = Hardware.getDefaultDeviceIdByGroupId(deviceGroup, 'audiooutput');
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

	showChat()
	{
		this.layoutService.showChat();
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

	fold(foldedCallTitle)
	{
		if (this.layoutService.isFolded || (DesktopApi.isDesktop() && this.floatingWindowService?.hasFloatingVideo()))
		{
			return;
		}

		if (!foldedCallTitle && this.currentCall)
		{
			foldedCallTitle = Text.decode(this.currentCall.associatedEntity.name);
		}
		this.callViewState = ViewState.Folded;
		this.layoutService.fold(foldedCallTitle);

		BX.onCustomEvent(this, 'CallController::onFold', {});
	}

	setCallEditorMaxWidth(maxWidth) {
		this.documentEditorService?.setMaxWidth(maxWidth);
	}

	showDocumentsMenu()
	{
		Analytics.getInstance().onDocumentBtnClick({
			...this.#getAnalyticsCallParams(),
		});

		const bindElement = this.viewPort?.buttons?.document?.elements?.root;
		const callContext = {
			callId: this.currentCall?.id,
			callUuid: this.currentCall?.uuid,
			associatedEntityId: this.currentCall?.associatedEntity?.id,
		};

		this.documentEditorService?.showDocumentsMenu(bindElement, callContext);
	}

	maybeShowDocumentEditor(params, articleCode)
	{
		this.documentEditorService?.maybeShowDocumentEditor(
			{
				callId: this.currentCall?.id,
				callUuid: this.currentCall?.uuid,
				associatedEntityId: this.currentCall?.associatedEntity?.id,
				...params,
			},
			articleCode,
		);
	}

	showDocumentEditor(params)
	{
		this.documentEditorService?.showDocumentEditor({
			callId: this.currentCall?.id,
			callUuid: this.currentCall?.uuid,
			associatedEntityId: this.currentCall?.associatedEntity?.id,
			...params,
		});
	}

	closeDocumentEditor()
	{
		Analytics.getInstance().onDocumentClose({
			...this.#getAnalyticsCallParams(),
			type: this.documentEditorService?.getDocumentType() ?? '',
		});

		if (this.viewPort)
		{
			this.buttonStateService?.activateDocumentButton(false);
		}

		return this.documentEditorService?.closeDocumentEditor();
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

	updateWindowFocusState(isActive)
	{
		this.layoutService?.updateWindowFocusState(isActive);
	}

	_ensureDocumentEditorClosed()
	{
		return new Promise((resolve, reject) => {
			if (!this.documentEditorService?.hasSidebar())
			{
				return resolve();
			}

			const messageBox = new MessageBox({
				message: BX.message('IM_CALL_CLOSE_DOCUMENT_EDITOR_TO_ANSWER'),
				buttons: MessageBoxButtons.OK_CANCEL,
				okCaption: BX.message('IM_CALL_CLOSE_DOCUMENT_EDITOR_YES'),
				cancelCaption: BX.message('IM_CALL_CLOSE_DOCUMENT_EDITOR_NO'),
				onOk: () => {
					this.closeDocumentEditor().then(() => resolve());

					return true;
				},
				onCancel: () => {
					// A bare reject() arrives at the error handlers as a rejection of nothing, where it is
					// counted as an unclassified failure of the entry. This outcome is the user's own
					// choice, and it says so by its code.
					const cancellation = new Error('The user kept the document editor open');
					cancellation.code = UserCancellationCode.documentEditorKept;

					reject(cancellation);

					return true;
				},
			});
			messageBox.show();
		});
	}

	unfold(options = {})
	{
		this.layoutService.unfold(options);
		this.callViewState = ViewState.Opened;

		BX.onCustomEvent(this, 'CallController::onUnfold', {});
	}

	/**
	 * The unfold event carries no trace of what caused it, so the gesture is declared by the caller
	 * that knows it: controls whose only meaning is "put me into the call window" pass the flag,
	 * unfolds triggered from inside the window do not.
	 */
	#unfoldIsReturnGesture(data): boolean
	{
		return data?.isReturnGesture === true;
	}

	isFullScreen()
	{
		return this.layoutService.isFullScreen();
	}

	toggleFullScreen()
	{
		this.layoutService.toggleFullScreen();
	}

	#onFullScreenChange(event)
	{
		const isPlainCall = this.currentCall?.provider === Provider.Plain;
		const isBitrixCall = this.currentCall?.provider === Provider.Bitrix;
		const isLegacyCall = Util.isLegacyCall(this.currentCall?.provider, this.currentCall?.scheme);
		const isCopilotFeaturesEnabled = (!isLegacyCall && isPlainCall && this.currentCall?.isCopilotFeaturesEnabled) || isBitrixCall;
		const shouldBlockCopilot = isCopilotFeaturesEnabled && CallAI.settingsEnabled && !CallAI.tariffAvailable;

		this.buttonStateService?.updateForFullScreenChange(event.isFullScreen, {
			provider: this.currentCall?.provider,
			isCopilotFeaturesEnabled: shouldBlockCopilot,
			isCloudRecordFeaturesEnabled: !CallCloudRecord.tariffAvailable,
			hasDocumentButton: Boolean(Util.getResumesArticleCode() && Util.getDocumentsArticleCode()),
		});
	}

	enterFullScreen()
	{
		this.layoutService.enterFullScreen();
	}

	exitFullScreen()
	{
		this.layoutService.exitFullScreen();
	}

	/**
	 * @group CommonRecord
	 */
	#showCloudRecordPromo()
	{
		const isPlainCall = this.currentCall?.provider === Provider.Plain;
		const isBitrixCall = this.currentCall?.provider === Provider.Bitrix;
		const cloudRecordingEnabled = (isPlainCall && this.currentCall?.isCloudRecordFeaturesEnabled) || isBitrixCall;

		if (this.hasActiveCall() && CallCloudRecord.serviceEnabled && cloudRecordingEnabled)
		{
			this.recordingUiService?.showCloudRecordPromo(
				this.currentCall.isCloudRecordFeaturesEnabled,
				Util.getAnalyticsCallIdentifier(this.currentCall),
			);
		}
	}

	/**
	 * @group CommonRecord
	 */
	#getDefaultCommonRecord()
	{
		return {
			state: CallCommonRecordState.Stopped,
			type: CallCommonRecordType.None,
			initiatorId: null,
			info: null,
		};
	}

	/**
	 * @group CommonRecord
	 */
	#startCommonRecord(type)
	{
		const isPlainCall = this.currentCall.provider === Provider.Plain;
		const isBitrixCall = this.currentCall.provider === Provider.Bitrix;
		const cloudRecordingEnabled = (isPlainCall && this.currentCall.isCloudRecordFeaturesEnabled) || isBitrixCall;

		this.commonRecord.type = type;

		if (CallCloudRecord.serviceEnabled && cloudRecordingEnabled)
		{
			const kind = type === 'audio' ? CloudRecordKind.AUDIO : CloudRecordKind.VIDEO;
			this.buttonStateService?.blockRecordButton();
			this.currentCall.setCloudRecordState(CloudRecordStatus.STARTED, kind);

			return;
		}

		this.buttonStateService?.activateRecordButton(true);

		this.currentCall.sendLocalRecordState({
			action: CallCommonRecordState.Started,
			type: this.commonRecord.type,
			date: new Date(),
		});

		this.commonRecord.state = CallCommonRecordState.Started;
	}

	/**
	 * @group CommonRecord
	 */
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
			state !== CallCommonRecordState.Stopped
			&& initiatorId === this.userId
			&& this.currentCall
			&& this.currentCall.isAnyoneParticipating()
		)
		{
			this.currentCall.sendLocalRecordState({
				action: CallCommonRecordState.Stopped,
				userId: this.userId,
			});
		}
	}

	// event handlers

	_onCallNotificationClose()
	{
		clearTimeout(this.hideIncomingCallTimeout);
		this.#stopIncomingRingtone();
		if (this.callNotification)
		{
			this.callNotification.destroy();
		}
	}

	_onCallNotificationDestroy()
	{
		this.#stopIncomingRingtone();
		this.callNotification = null;
	}

	async _onCallNotificationButtonClick(e, notificationCall = null)
	{
		const { button, mediaParams } = e.data;
		clearTimeout(this.hideIncomingCallTimeout);
		this.callNotification.close();

		if (button === 'answer')
		{
			if (this.#canAnswerFromNotification())
			{
				const currentCallId = Util.getCallIdentifier(this.currentCall);
				const generation = this.incomingCallGenerationByCall.get(this.currentCall)
					?? this.incomingCallGenerations.get(currentCallId)
					?? this.#getIncomingCallHandledStorageValue(
						this.#getIncomingCallGenerationStorageKey(currentCallId),
					);
				this.answeredOrDeclinedCalls.add(currentCallId);
				const callParams = {
					id: this.currentCall?.id,
					uuid: this.currentCall?.uuid,
					scheme: this.currentCall?.scheme || CallScheme.classic,
					...(Type.isPlainObject(generation) ? { generation } : {}),
				};

				if (!DesktopApi.isDesktop())
				{
					this.onAnswerButtonClick(mediaParams, callParams);

					return;
				}

				await DesktopApi.showBrowserWindow();

				if (DesktopApi.isFeatureSupported(DesktopFeature.portalTabActivation.id))
				{
					await DesktopApi.handlePortalTabActivation();
				}

				if (DesktopApi.shouldActivateTabWithChatPage())
				{
					await DesktopApi.setTabWithChatPageActive();
				}

				DesktopBroadcastManager.getInstance().sendActionMessage({
					action: DesktopBroadcastAction.answerButtonClick,
					params: {
						mediaParams,
						callParams,
					},
				});
			}
		}
		else if (button === 'decline')
		{
			const hasCurrentNotificationCall = this.currentCall
				&& (
					notificationCall === null
					|| Util.getCallIdentifier(this.currentCall) === Util.getCallIdentifier(notificationCall)
				);
			const call = hasCurrentNotificationCall ? this.currentCall : notificationCall;
			if (call)
			{
				const callId = Util.getCallIdentifier(call);
				this.answeredOrDeclinedCalls.add(callId);
				this.#storeHandledIncomingCall(call, IncomingCallHandledReason.declined);
				this.ignoreDeclinedCallsTimeout[callId] = setTimeout(
					() => this.answeredOrDeclinedCalls.delete(callId),
					15000,
				);

				Analytics.getInstance().onJoinCall({
					callId: Util.getAnalyticsCallIdentifier(call),
					callType: this.getCallType(call.provider),
					mediaParams: {
						video: Hardware.isCameraOn,
						audio: !Hardware.isMicrophoneMuted,
					},
					section: Analytics.AnalyticsSection.callPopup,
					element: Analytics.AnalyticsElement.answerButton,
					status: Analytics.AnalyticsStatus.decline,
					associatedEntity: call.associatedEntity,
					isVpnActive: this.#isVpnConnected(),
				});

				call.decline(603);
				if (this.currentCall === call)
				{
					this.#teardownCallConnection();
					this.currentCall = null;
				}

				this.#clearPromotedAdminTimeout();
			}
		}
		else if (button === 'answerConference')
		{
			if (this.currentCall && 'id' in this.currentCall.associatedEntity)
			{
				Analytics.getInstance().onAnswerConference({
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				});

				this.answeredOrDeclinedCalls.add(Util.getCallIdentifier(this.currentCall));
				let dialogId = this.currentCall.associatedEntity.id.toString();
				if (dialogId.startsWith('chat'))
				{
					dialogId = dialogId.slice(4);
				}
				this.#storeHandledIncomingCall(this.currentCall);
				this.emit(Events.onOpenVideoConference, { dialogId });
			}
		}
		else if (button === 'skipConference')
		{
			if (this.currentCall)
			{
				Analytics.getInstance().onDeclineConference({
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				});

				this.answeredOrDeclinedCalls.add(Util.getCallIdentifier(this.currentCall));
				this.#storeHandledIncomingCall(this.currentCall);
				this.#teardownCallConnection();
				this.currentCall.decline();
				this.currentCall = null;
				this.#clearPromotedAdminTimeout();
			}
		}
	}

	#canAnswerFromNotification(): boolean
	{
		if (!this.currentCall)
		{
			this.log('Answer skipped: no current call');

			return false;
		}

		const callKey = Util.getCallIdentifier(this.currentCall);
		if (this.answeredOrDeclinedCalls.has(callKey))
		{
			this.log('Answer skipped: already answered or declined', callKey);

			return false;
		}

		return true;
	}

	onAnswerButtonClick(mediaParams, callParams)
	{
		// On desktop this method is invoked through a broadcast from the window that shows the incoming
		// notification, so the answered call may be a different one than the call in this window's slot.
		// Everything below must therefore address the call from callParams, not the slot content.
		if (this.initCallPromise)
		{
			this.log('Answer skipped: entry in progress', callParams.uuid || callParams.id);

			return;
		}

		// The incoming popup is already closed here and its focus trap has put the focus back where it
		// stood before the call rang, so the candidate is that element and never the answer button. It
		// serves as a return target at the end of the call; the entry cannot lean on it.
		this.#pendingOpener = document.activeElement;

		const isLegacyCall = callParams.scheme === CallScheme.classic;
		const targetCall = isLegacyCall
			? CallEngineLegacy.calls[callParams.id]
			: CallEngine.calls[callParams.uuid];

		if (!targetCall)
		{
			this.log(`Can not answer an unknown call ${callParams.uuid || callParams.id}`);
			this.#pendingOpener = null;

			return;
		}

		const callKey = Util.getCallIdentifier(targetCall);
		const joinAttempt = { provider: targetCall.provider, callId: Util.getAnalyticsCallIdentifier(targetCall) };

		const decision = decideSlotAction(this.#getSlotSnapshot(), {
			callKey,
		});

		if (decision === SlotDecision.Unfold)
		{
			this.log('Answer skipped: slot decision unfold', callKey);
			this.unfold({ isReturnGesture: true });
			this.#pendingOpener = null;

			return;
		}

		this.#releaseCallSlot(decision);
		MediaLog.beginCall();

		if (this.currentCall !== targetCall)
		{
			// This window has never held the answered call in its slot, so it has no listeners bound to it.
			this.currentCall = targetCall;
			this.incomingCallIds.add(callKey);
			const rememberedGeneration = this.incomingCallGenerations.get(callKey);
			const generation = Type.isPlainObject(callParams.generation)
				&& (
					!Type.isPlainObject(rememberedGeneration)
					|| !Type.isNumber(rememberedGeneration.inviteTimestamp)
					|| callParams.generation.inviteTimestamp >= rememberedGeneration.inviteTimestamp
				)
				? callParams.generation
				: rememberedGeneration;
			if (Type.isPlainObject(generation))
			{
				this.incomingCallGenerations.set(callKey, generation);
				this.incomingCallGenerationByCall.set(targetCall, generation);
			}
			this.bindCallEvents();
		}

		// The call this entry answers, held on its own: `this.currentCall` is the slot, and by the time
		// the token arrives the slot may hold another call or nothing at all.
		const answeredCall = this.currentCall;
		const entryLostTheCall = () => this.currentCall !== answeredCall;

		const currentCallPromise = isLegacyCall
			? Promise.resolve()
			: CallTokenManager.getToken(answeredCall.associatedEntity.chatId, {
				timeoutMs: ANSWER_CALL_TOKEN_TIMEOUT_MS,
			});

		// Take the shared entry lock only now: leaveCurrentCall() inside #releaseCallSlot() resets it.
		this.initCallPromise = currentCallPromise;

		let answerConfig = null;
		let cameraBeforeEntry = null;
		let answerResult = null;
		const getCallForAnswer = () => (isLegacyCall
			? CallEngineLegacy.getCallWithId(callParams.id)
			: CallEngine.getCallWithId(callParams.uuid, answerConfig));

		currentCallPromise
			.then((callToken) => {
				if (entryLostTheCall())
				{
					// Nothing to join any more: the call ended while the token was loading, or another entry
					// took the slot. Joining the room now would enter a call nobody is waiting for, and the
					// failure that followed used to be reported as an error of the entry.
					this.log('The call was destroyed or replaced while the call token was loading');
					this.#releaseEntryLock(currentCallPromise);

					return null;
				}

				if (!isLegacyCall && !callToken)
				{
					// Without a token /v2/join is refused, and the refusal arrives as an unclassified failure
					// of the room. The entry says what is missing instead, under the name the start path uses.
					throw Util.createEmptyCallTokenError();
				}

				answerConfig = {
					provider: answeredCall.provider,
					entityType: 'chat',
					entityId: answeredCall.associatedEntity.id,
					videoEnabled: Boolean(mediaParams.video),
					enableMicAutoParameters: Hardware.enableMicAutoParameters,
					joinExisting: true,
					roomId: callParams.uuid,
					debug: this.debug,
					token: callToken,
					chatInfo: answeredCall.associatedEntity,
					cameraTrace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
				};
				cameraBeforeEntry = Hardware.isCameraOn;

				// For incoming, /v2/join fires here (getCallWithId -> createCall).
				// Guests defer it until the lobby has persisted the new name, so the
				// first /v2/join carries the fresh guest token.
				if (this.#isGuestUser())
				{
					return null;
				}

				return getCallForAnswer();
			})
			.then((result) => {
				if (entryLostTheCall())
				{
					// The slot was lost while /v2/join was in flight. There is nothing to build, but the
					// room already counts this entry in and the lock is still held: both are given back
					// here, the same way the guest branch does after its deferred join.
					this.log('The call was destroyed or replaced while joining the room');
					this.#dropPreAttachCall(result);
					this.#releaseEntryLock(currentCallPromise);

					return;
				}

				answerResult = result;
				if (DesktopApi.isDesktop())
				{
					DesktopApi.activateWindow();
				}

				if (!this.isUserAgentSupported())
				{
					this.log('Error: unsupported user agent');
					this.#storeHandledIncomingCall(this.currentCall);
					this.#teardownCallConnection();
					this.currentCall.decline();
					this.currentCall = null;

					this.#clearPromotedAdminTimeout();

					this.notificationService?.showUnsupportedNotification();
					this.#releaseEntryLock(currentCallPromise);

					return;
				}

				Analytics.getInstance().onJoinCall({
					...this.#getAnalyticsCallParams(),
					mediaParams,
					section: Analytics.AnalyticsSection.callPopup,
					element: Analytics.AnalyticsElement.answerButton,
					status: Analytics.AnalyticsStatus.success,
					associatedEntity: this.currentCall.associatedEntity,
					isVpnActive: this.#isVpnConnected(),
				});

				if (this.viewPort)
				{
					this.viewPort.destroy();
				}

				const dialogId = this.currentCall.associatedEntity && this.currentCall.associatedEntity.id
					? this.currentCall.associatedEntity.id
					: false;
				const isGroupCall = dialogId.toString().startsWith('chat');

				this._ensureDocumentEditorClosed()
					.then(() => {
						return this.messengerFacade.openMessenger(dialogId, true);
					})
					.then(() => {
						return Hardware.init();
					})
					.then(async () => {
						const isGuest = this.#isGuestUser();
						if (isGuest)
						{
							const lobbyResult = await this.#runGuestLobbyAndPersistName();
							if (lobbyResult === null)
							{
								this.log('Answer skipped: guest left the lobby', callKey);
								this.currentCall?.decline();

								return;
							}

							mediaParams = lobbyResult;
						}

						if (!this.currentCall)
						{
							this.log('The call was destroyed while being answered');

							return;
						}

						if (isGuest)
						{
							// Deferred join: /v2/join now carries the fresh guest token, and the room already
							// counts this entry in — an entry that loses the slot is dropped (#dropPreAttachCall).
							let joined = null;
							try
							{
								joined = await getCallForAnswer();
							}
							catch (error)
							{
								// The deferred join fails inside the inner chain, past the outer catch:
								// route its outcome the same way an incoming answer does.
								this.#handleAnswerJoinFailure(error, joinAttempt, currentCallPromise, callKey);

								return;
							}
							answerResult = joined;

							if (this.initCallPromise !== currentCallPromise)
							{
								this.log('Another entry took the call slot while answering');
								this.#dropPreAttachCall(joined);

								return;
							}

							if (!this.currentCall)
							{
								this.log('The call was destroyed while being answered');
								this.#dropPreAttachCall(joined);

								return;
							}
						}

						this.createContainer();
						const hiddenButtons = this.#getHiddenCallButtons(this.currentCall.provider === Provider.Plain);
						Hardware.setIsCameraOn({
							isCameraOn: mediaParams.video && Hardware.hasCamera(),
							reason: CameraStateReason.User,
							trace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
						});
						this.#logCameraInitialState({
							requested: mediaParams.video,
							previous: cameraBeforeEntry,
							joinResult: answerResult,
						});

						const isBitrixCall = this.currentCall.provider === Provider.Bitrix;

						this.viewPort = await this.#buildCallViewPort({
							users: this.currentCall.users,
							userStates: this.currentCall.getUsers(),
							layout: isGroupCall ? ViewLayout.Grid : ViewLayout.Centered,
							hiddenButtons,
							blockedButtons: this.getBlockedButtons(this.currentCall.provider === Provider.Plain),
							showAddUserButtonInList: this.currentCall.provider === Provider.Plain,
							isCloudRecordFeaturesEnabled: this.currentCall.isCloudRecordFeaturesEnabled,
							isCopilotFeaturesEnabled: this.currentCall.isCopilotFeaturesEnabled,
							isCopilotActive: this.currentCall.isCopilotActive,
							externalSpeakerManagement: isBitrixCall,
						});

						this.autoCloseCallView = true;
						if (this.callWithLegacyMobile)
						{
							this.viewPort.blockAddUser();
						}

						this.bindCallViewEvents();
						this.initSpeakerManager();

						if (Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme))
						{
							this.updateCallViewUsers(this.currentCall.id, this.getCallUsers(true));
						}
						else
						{
							if (Reflection.getClass('BX.Messenger.v2.Lib.CallManager'))
							{
								const currentUser = BX.Messenger.v2.Lib.CallManager.getInstance().getCurrentUser();
								this.viewPort.updateUserData({ [this.userId]: currentUser });
							}

							if (!isGroupCall)
							{
								const { id, name, avatar } = this.currentCall.associatedEntity;
								const user = { name, avatar_hr: avatar };
								this.viewPort.updateUserData({ [id]: user });
								this.viewPort.addUser(id, UserState.Connected);
								this.viewPort.setUiState(ViewUiState.Connected);
								this.#unblockButtonsOnUserConnected(this.currentCall.callFromMobile);
								if (
									shouldUnblockAddUserOnAnswer(
										this.currentCall.provider,
										isGroupCall,
										this.currentCall.callFromMobile,
										Boolean(this.messengerFacade.showUserSelector),
										this.#isGuestUser(),
									)
								)
								{
									this.viewPort.unblockAddUser();
								}
							}
						}

						this.viewPort.show();
						// Answering is an explicit gesture, so the entry must reach the window wherever the
						// focus stands: opening the chat moves it into the message input, and on desktop the
						// gesture happened in the notification window altogether.
						this.viewPort.focusWindow({ force: true });
						this.copilotUiService?.showNotify({
							isCopilotActive: this.currentCall.isCopilotActive,
							provider: this.currentCall.provider,
							callId: Util.getAnalyticsCallIdentifier(this.currentCall),
						});
						this.#showCloudRecordPromo();
						this.checkVpnStatus();

						this.#applyDefaultDevicesToCurrentCall();

						this.#logMicrophoneJoinState(!mediaParams.audio, MediaReason.UserChoice);
						Hardware.setIsMicrophoneMuted({
							isMicrophoneMuted: !mediaParams.audio,
							trace: { source: MediaSource.Join, reason: MediaReason.UserChoice },
						});

						this.currentCall.answer({
							enableMicAutoParameters: Hardware.enableMicAutoParameters,
						});

						this.createVideoStrategy();

						this._onUpdateLastUsedCameraId();
					})
					.catch((error) => {
						this.#handleJoinCallError(error, joinAttempt);
					})
					.finally(() => {
						this.#releaseEntryLock(currentCallPromise);
					});
			})
			.catch((error) => {
				this.#handleAnswerJoinFailure(error, joinAttempt, currentCallPromise, callKey);
			});
	}

	/**
	 * Outcome of an answer that failed on the token or on /v2/join, before any call window exists.
	 *
	 * @param {Error|Object|string} error
	 * @param {{provider: ?string, callId: ?(string|number)}} joinAttempt
	 * @param {Promise} entryPromise — the chain that took the entry lock
	 * @param {string|number} callKey — identifier of the answered call
	 */
	#handleAnswerJoinFailure(error, joinAttempt, entryPromise, callKey)
	{
		const interrupted = this.initCallPromise !== entryPromise || !this.currentCall;
		this.#releaseEntryLock(entryPromise);

		let reportedError = error;
		if (error?.name === 'AbortError' && error.lastAttemptError)
		{
			reportedError = error.lastAttemptError;
			reportedError.message = `${reportedError.message} (interrupted by call end)`;
		}

		const errorCode = this.#handleJoinCallError(reportedError, joinAttempt);

		if (!interrupted && reportedError?.isRoomClosed !== true)
		{
			// The call stays offered: the handled mark of the answer click must not drop its repeated invites
			// nor the next answer click.
			if (Util.getCallIdentifier(this.currentCall) === callKey)
			{
				this.answeredOrDeclinedCalls.delete(callKey);
			}

			// The user learns that the answer did not go through — including offline, where the failure
			// is kept out of analytics on purpose and the toast is the only thing left to say it. It is
			// shown after the report so that nothing can stand between the failure and the event. An
			// absent code is what the user chose: #handleJoinCallError leaves early there, and such a
			// refusal needs no message about itself.
			if (errorCode !== undefined)
			{
				this.#notifyJoinCallFailure(errorCode);
			}
		}

		this.log('Answer failed', errorCode, interrupted ? 'interrupted' : '');
	}

	/**
	 * Releases the shared entry lock taken by an entry point, together with the focus opener that entry
	 * captured. Called in every outcome, including failures: a single failed answer must not block every
	 * entry forever, and an opener no window consumed must not reach the next one.
	 *
	 * @param {Promise} entryPromise — the chain that took the lock
	 */
	/**
	 * Drop the local call object of a `/v2/join` whose entry turned out to be outdated.
	 *
	 * WHAT THIS DOES: `destroy()` takes the call out of `CallEngine.calls` through its `onDestroy`
	 * and clears its local state, so nothing reuses the connection data of an entry we abandoned.
	 *
	 * WHAT THIS DOES NOT DO, stated because an earlier version of this comment claimed otherwise:
	 * it does NOT give the room back on the balancer. The only client-side release is
	 * `CallApi.hangup()`, which leaves over the signalling socket — and before `answer()` there is
	 * no `CallApi` at all (`BitrixCall` inherits `AbstractCall.destroy()`, which touches neither;
	 * the legacy class guards its own release with `if (this.CallApi)` and so skips it too).
	 * `/v2/join` has no HTTP counterpart to undo it. Until the balancer offers one, the abandoned
	 * entry stays until its own cleanup, and `hangup()` here would be no better: it refuses with
	 * "Hangup in wrong state" unless the call is `ready`, which only `answer()` / `inviteUsers()`
	 * raise.
	 */
	#dropPreAttachCall(joinResult)
	{
		const abandoned = joinResult?.call;
		if (abandoned && abandoned !== this.currentCall)
		{
			abandoned.destroy?.();
		}
	}

	#releaseEntryLock(entryPromise)
	{
		if (this.initCallPromise === entryPromise)
		{
			this.initCallPromise = null;
			this.#pendingOpener = null;
		}
	}

	_onCallViewShow()
	{
		ZIndexManager.getStack(document.body).bringToFront(this.container);

		if (Number.isNaN(parseInt(this.messengerFacade.getMessageCount(), 10)))
		{
			Util.sendLog(
				`[call] setButtonCounter chat: this.messengerFacade.getMessageCount() = ${this.messengerFacade.getMessageCount()} (NaN)`,
			);
		}
		this.buttonStateService?.setChatCounter(this.messengerFacade.getMessageCount());
		this.callViewState = ViewState.Opened;

		this.#applyCallViewAccessibleName();

		// the panel builds its buttons while it renders, so this is the first moment the record button
		// exists: a kind told to the view before it was created was skipped and has to be told again
		this.#syncRecordButtonPopupKind();
	}

	#applyCallViewAccessibleName()
	{
		// On a prepared start the first onShow fires before currentCall is assigned, and it is that
		// show the screen reader announces: the prepared payload names the window until the second
		// show overwrites it with the call itself.
		const windowName = resolveCallWindowName({
			entity: this.currentCall?.associatedEntity,
			preparedCall: this.preparedCall,
		});

		if (!windowName)
		{
			return;
		}

		this.viewPort?.setAccessibleName?.(windowName.name, windowName.type);
	}

	_onCallViewClose()
	{
		this.viewPort.destroy();
		this.callViewState = ViewState.Closed;

		this.floatingWindowService?.hide();
		this.floatingWindowService?.hideScreenShareWindow();

		if (DesktopApi.isDesktop())
		{
			DesktopApi.closeWindow(DesktopApi.findWindow('callBackground'));
		}

		this.notificationService?.closeMediaDevicesResetStateHint();
		this.notificationService?.closeReconnectingBalloon();
		this.notificationService?.closeRemoteVideoMutedBalloon();
		this.notificationService?.closeRiseYouHandToTalkPopup();
	}

	_onCallViewDestroy(destroyedViewPort)
	{
		if (destroyedViewPort && this.viewPort && destroyedViewPort !== this.viewPort)
		{
			return;
		}

		this.buttonStateService?.destroy();
		this.buttonStateService = null;
		this.layoutService?.destroy();
		this.layoutService = null;
		this.notificationService?.destroy();
		this.notificationService = null;
		this.hangupOptionsUiService?.destroy();
		this.hangupOptionsUiService = null;

		this.feedbackUiService?.destroy();
		this.feedbackUiService = null;

		const hasSidebar = this.documentEditorService?.hasSidebar();
		this.documentEditorService?.destroy();
		this.documentEditorService = null;

		this.pipService?.destroy();
		this.pipService = null;

		this.recordingUiService?.destroy();
		this.recordingUiService = null;

		this.copilotUiService?.destroy();
		this.copilotUiService = null;

		this.floatingWindowService?.destroy();
		this.floatingWindowService = null;

		this.#reactionsUiService.destroy();

		this.viewPort = null;
		this.autoCloseCallView = true;

		if (hasSidebar)
		{
			BX.adjust(this.container, {
				style: {
					backgroundColor: 'rgba(0, 0, 0, 0.5)',
					backdropFilter: 'blur(5px)',
				},
			});
		}
		else
		{
			this.removeContainer();
		}
	}

	_onCallViewBodyClick()
	{
		if (this.layoutService?.isFolded)
		{
			this.unfold({ isReturnGesture: true });
		}
	}

	#onPiPViewBodyClick()
	{
		this.togglePictureInPictureCallWindow({ isForceClose: false });
		if (this.layoutService?.isFolded)
		{
			// No return gesture: PiP is the call window in another shape, not a control that only means
			// "put me into the call window", so the entry stays yielding.
			this.unfold();
		}
	}

	_onPipClose()
	{
		const isViewHidden = this.viewPort.isHidden();
		if (this.layoutService?.isFolded && isViewHidden)
		{
			this.unfold({ fromPiP: true });
		}
	}

	/**
	 * Second trigger of the mute hint: the hold policy reports a short press that led to nothing. The
	 * anchor is resolved exactly as the first trigger resolves it, and whether the hint is due at all
	 * is answered by the notification service.
	 */
	#onPushToTalkShortPress()
	{
		if (!this.isMutedPopupAllowed())
		{
			return;
		}

		this.notificationService?.showPushToTalkHint(
			this.layoutService?.isFolded ? null : this.viewPort?.buttons?.microphone?.elements?.icon,
		);
	}

	_onCallViewButtonClick(e)
	{
		const buttonName = e.buttonName;

		const handlers = {
			hangup: this._onCallViewHangupButtonClick.bind(this),
			hangupOptions: this._onCallViewHangupOptionsButtonClick.bind(this),
			close: () => this.viewPort?.close(),
			inviteUser: this._onCallViewInviteUserButtonClick.bind(this),
			toggleMute: this._onCallViewToggleMuteButtonClick.bind(this),
			toggleScreenSharing: this._onCallViewToggleScreenSharingButtonClick.bind(this),
			record: this.#onCallViewRecordButtonClick.bind(this),
			toggleVideo: this._onCallViewToggleVideoButtonClick.bind(this),
			toggleSpeaker: this._onCallViewToggleSpeakerButtonClick.bind(this),
			showChat: () => {
				if (!this.currentCall)
				{
					return;
				}
				Analytics.getInstance().onShowChat({
					callId: Util.getAnalyticsCallIdentifier(this.currentCall),
					callType: this.getCallType(),
				});
				this.messengerFacade.openMessenger(this.currentCall.associatedEntity.id);
				this.showChat();
			},
			floorRequest: this._onCallViewFloorRequestButtonClick.bind(this),
			showHistory: () => this.messengerFacade.openHistory(this.currentCall?.associatedEntity?.id),
			fullscreen: () => {
				if (this.layoutService?.isFolded)
				{
					// Unfolding here is a side effect of the fullscreen toggle, not a return gesture: the
					// unforced entry yields to a focus outside the window, and takes it from the pressed
					// button, which lives inside.
					this.unfold();
				}
				this.toggleFullScreen();
			},
			document: () => {
				if (this.documentEditorService?.hasSidebar())
				{
					this.closeDocumentEditor();
				}
				else
				{
					this.showDocumentsMenu();
				}
			},
			microphoneSideIcon: this._onCallViewMicrophoneSideIconClick.bind(this),
			feedback: this._onCallViewFeedbackButtonClick.bind(this),
			callcontrol: this._onCallcontrolButtonClick.bind(this),
			copilot: this._onCallViewCopilotButtonClick.bind(this),
			reactions: () => this.#reactionsUiService.onButtonClick(e),
		};

		if (Type.isFunction(handlers[buttonName]))
		{
			handlers[buttonName].call(this, e);
		}
	}

	_onCallViewHangupButtonClick()
	{
		Analytics.getInstance().onDisconnectCall({
			...this.#getAnalyticsCallParams(),
			subSection: Analytics.AnalyticsSubSection.finishButton,
			mediaParams: {
				video: Hardware.isCameraOn,
				audio: !Hardware.isMicrophoneMuted,
			},
		});

		this.leaveCurrentCall();
	}

	_onCallViewHangupOptionsButtonClick()
	{
		this.hangupOptionsUiService.show(this.viewPort.getButtonElement('hangupOptions'), {
			...this.#getAnalyticsCallParams(),
			chatId: this.currentCall.associatedEntity.id,
			callUsersCount: this.getMaxActiveCallUsers().length,
			callLength: Util.getTimeInSeconds(this.currentCall.startDate),
		});
	}

	_onCallViewFloorRequestButtonClick()
	{
		Analytics.getInstance().onFloorRequest({
			...this.#getAnalyticsCallParams(),
		});

		const floorState = this.viewPort.getUserFloorRequestState(CallEngine.getCurrentUserId());
		// the local talking flag is cleared only by a late voice-stopped event, not by muting
		const talkingState = this.viewPort.getUserTalking(CallEngine.getCurrentUserId()) && !this.currentCall?.muted;
		this.viewPort.setUserFloorRequestState(CallEngine.getCurrentUserId(), !floorState);

		if (this.currentCall)
		{
			this.currentCall.requestFloor(!floorState);
		}

		clearTimeout(this.callViewFloorRequestTimeout);
		if (talkingState && !floorState)
		{
			this.callViewFloorRequestTimeout = setTimeout(() => {
				if (this.currentCall && !this.currentCall.muted)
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

	_onCallViewTurnOffAllParticipansStreamButtonClick(options)
	{
		if (this.currentCall)
		{
			this.currentCall.turnOffAllParticipansStream(options);
		}
	}

	/**
	 * Returns list of users, that are not currently connected
	 * @return {Array}
	 * @private
	 */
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
			targetContainer: this.container,
			turnOffAllParticipansStream: (options) => {
				this._onCallViewTurnOffAllParticipansStreamButtonClick(options);

				Analytics.getInstance().onTurnOffAllParticipansStream({
					...this.#getAnalyticsCallParams(),
					typeOfStream: options.data?.typeOfStream,
				});
			},
			onPermissionChanged: (options) => {
				this.currentCall.changeSettings(options);

				if (!options.settingEnabled)
				{
					// send only when it turned off
					Analytics.getInstance().onCallSettingsChanged({
						...this.#getAnalyticsCallParams(),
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
					...this.#getAnalyticsCallParams(),
				});
			},
		});

		if (this.participantsPermissionPopup)
		{
			this.participantsPermissionPopup.toggle();
		}
	}

	_onCallViewInviteUserButtonClick(e)
	{
		if (!this.messengerFacade.showUserSelector)
		{
			return;
		}

		// The selector reaches the whole portal, and a guest calls the people of their own chat only -
		// the server refuses such an invite anyway (@see \Bitrix\Call\Service\GuestCallPolicy).
		if (this.#isGuestUser())
		{
			return;
		}

		const userStates = this.currentCall ? this.currentCall.getUsers() : {};
		const idleUsers = Util.getDisconnectedUsers(this.currentCall);

		this.messengerFacade.showUserSelector({
			idleUsers,
			targetContainer: this.container,
			viewElement: this.viewPort?.container,
			bindElement: e.node,
			zIndex: this.messengerFacade.getDefaultZIndex() + 200,
			darkMode: this.messengerFacade.isThemeDark(),
			allowNewUsers: Object.keys(userStates).length < Util.getUserLimit() - 1,
			dialogId: this.currentCall.associatedEntity.id,
			onDestroy: this._onInvitePopupDestroy.bind(this),
			onSelect: this._onInvitePopupSelect.bind(this),
		}).then((inviteCloser) => {
			this.invitePopup = inviteCloser;
			this.viewPort?.setHotKeyTemporaryBlock(true);
		});
	}

	_onCallViewToggleMuteHandler(e)
	{
		// Skip the device getters while Hardware is not initialized (they throw),
		// so the mute intent is still recorded via setIsMicrophoneMuted below.
		if (!e.muted && Hardware?.initialized && !Hardware.hasMicrophone())
		{
			this.#logMicrophoneCommandDropped(e, MediaReason.NoDevices);

			return;
		}

		const currentRoom = this.currentCall?.currentRoom?.();
		if (currentRoom && currentRoom.speaker != this.userId && !e.muted)
		{
			this.#logMicrophoneCommandDropped(e, MediaReason.NotRoomSpeaker);
			this.currentCall.requestRoomSpeaker();

			return;
		}

		// same as the camera: a pick made while muted or unauthorised reaches the call on unmute
		if (this.currentCall && !e.muted && Hardware.defaultMicrophone)
		{
			this.currentCall.setMicrophoneId(Hardware.defaultMicrophone);
		}

		Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: e.muted,
			calledProgrammatically: Boolean(e.calledProgrammatically),
			trace: this.#traceFrom(e),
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
					bindElement: this.layoutService?.isFolded
						? null
						: this.viewPort?.buttons?.microphone?.elements?.icon,
				});
			}
		}

		if (this.currentCall && this.#isCommonRecordStarted() && this.#canLocalRecord())
		{
			BXDesktopSystem.CallRecordMute(e.muted);
		}
	}

	_onCallViewToggleMuteButtonClick(e)
	{
		MediaLog.write({
			event: MediaLogEvent.MicToggleRequested,
			kind: MediaKind.Microphone,
			...this.#traceFrom(e),
			requested: !e.muted,
		});

		// while the system holds the input muted, a toggle would only flip a choice the user cannot hear
		// the effect of; the push-to-talk release still returns the choice made before the hold
		if (this.currentCall?.microphoneMutedBySystem === true && e.origin !== MediaSource.PushToTalk)
		{
			this.#logMicrophoneCommandDropped(e, MediaReason.MutedBySystem);
			this.notificationService?.showMicrophoneMutedBySystem();

			return;
		}

		// the report goes out after the command, not before it: the handler applies the state
		// synchronously, but leaves silently when there is no microphone and when the user is
		// not the room speaker, and an unapplied command must not reach analytics
		this._onCallViewToggleMuteHandler(e);

		const applied = Hardware.isMicrophoneMuted === e.muted;

		// ahead of the analytics gate: the gate also lets a mute through, and a mute must not count as
		// having used the mode. Only a successful use stops the hint, hence the applied command
		if (applied && !e.muted && e.source === Analytics.AnalyticsElement.pushToTalk)
		{
			this.notificationService?.onPushToTalkUsed();
		}

		if (!shouldSendToggleMicrophone({ source: e.source, muted: e.muted, applied }))
		{
			return;
		}

		Analytics.getInstance().onToggleMicrophone({
			muted: e.muted,
			source: e.source,
			...this.#getAnalyticsCallParams(),
		});
	}

	/**
	 * @group CommonRecord
	 * @param { Object } menuAction
	 * @param { string } menuAction.state
	 * @param { string } menuAction.kind
	 * @param { boolean } menuAction.hotkey
	 */
	#onCommonRecordMenu(menuAction)
	{
		const isPlainCall = this.currentCall?.provider === Provider.Plain;
		const isBitrixCall = this.currentCall?.provider === Provider.Bitrix;

		this.recordingUiService?.onCommonRecordMenu(menuAction, {
			commonRecordState: this.commonRecord,
			cloudRecordEnabled: (isPlainCall && this.currentCall?.isCloudRecordFeaturesEnabled) || isBitrixCall,
			isCloudRecordFeaturesEnabled: this.currentCall?.isCloudRecordFeaturesEnabled ?? false,
			callId: this.currentCall?.id,
			isCopilotActive: this.currentCall?.isCopilotActive ?? false,
		});
	}

	/**
	 * @group CommonRecord
	 */
	#onCallViewRecordButtonClick()
	{
		if (Util.isCommonRecordStateInactive(this.commonRecord.state))
		{
			Analytics.getInstance().onRecordBtnClick({
				...this.#getAnalyticsCallParams(),
			});
		}

		this.recordingUiService?.onRecordButtonClick(this.#getRecordButtonState());
	}

	/**
	 * What the record button opens and what it announces are decided from one set of flags: two sets
	 * would let the announcement and the click disagree.
	 *
	 * @group CommonRecord
	 */
	#getRecordButtonState()
	{
		return {
			isCloudRecordFeaturesEnabled: this.currentCall?.isCloudRecordFeaturesEnabled ?? false,
			callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			isServiceEnabled: CallCloudRecord.serviceEnabled,
			canRecord: this.#canCommonRecord(),
			isRecordLimitReached: this.#isRecordLimitReached(),
		};
	}

	/**
	 * The recording limit is applied by the view before the click ever reaches this controller
	 * (`onClickButtonWithLimit`): the button opens the limit article instead of the menu, so it must
	 * announce no layer either. Read from the portal features, the same source the view reads, down to
	 * its default: a limit the portal said nothing about restricts nothing.
	 *
	 * @group CommonRecord
	 */
	#isRecordLimitReached(): boolean
	{
		const recordLimit = Util.getCallFeatures()?.call_record;

		return Boolean(recordLimit) && !recordLimit.enable;
	}

	/**
	 * Tells the record button which layer it opens. Called when a reason of the route changes, not on
	 * every update of the recording: the route does not depend on the state of the recording at all.
	 *
	 * @group CommonRecord
	 */
	#syncRecordButtonPopupKind()
	{
		this.recordingUiService?.syncRecordButtonPopupKind(this.#getRecordButtonState());
	}

	/**
	 * Whether the slot still holds the call named by the identifier. An empty identifier names no call
	 * at all and matches nothing: Util.getCallIdentifier answers null on an empty slot, and two empty
	 * slots would otherwise pass for the same call.
	 *
	 * @param {?string|?number} callIdentifier Util.getCallIdentifier taken before the request
	 */
	#isCallStillInSlot(callIdentifier)
	{
		if (callIdentifier === null || callIdentifier === undefined || callIdentifier === '')
		{
			return false;
		}

		return Util.getCallIdentifier(this.currentCall) === callIdentifier;
	}

	#onChangeStateCopilotAction(state)
	{
		let url = '';
		switch (state)
		{
			case RecorderStatus.ENABLED:
				url = 'call.Track.start';
				break;

			case RecorderStatus.PAUSED:
				url = 'call.Track.stop';
				break;

			case RecorderStatus.DESTROYED:
				url = 'call.Track.destroy';
				break;

			default:
		}

		// The answer is matched against the call it was asked for: over the round trip the slot may hold
		// another call, and that one must get neither the command nor the report.
		const toggledCall = Util.getCallIdentifier(this.currentCall);

		// The failure handler is passed to then(), not chained as catch(): an exception of the success
		// handler must never be reported as a refusal of the portal.
		if (Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme))
		{
			return BX.ajax
				.runAction(url, {
					data: { callId: this.currentCall.id, callUuid: this.currentCall.uuid },
				})
				.then(
					() => {
						// The call may have left the slot over the round trip: nothing to switch, nothing to report.
						if (!this.#isCallStillInSlot(toggledCall))
						{
							return;
						}

						const newCopilotState = !this.currentCall.isCopilotActive;
						this.#onUpdateCallCopilotState(newCopilotState);

						Analytics.getInstance().copilot.onAIRecordStatusChanged({
							isAIOn: newCopilotState,
							...this.#getAnalyticsCallParams(),
							isFailure: false,
						});

						if (newCopilotState)
						{
							this.sendStartCopilotRecordAnalytics({ isFailure: false, isAutostart: false });
						}
						else
						{
							this.copilotUiService?.showResultNotify();
						}
					},
					(error) => {
						// Unlike the JWT branch below, the direction is read off the call after the answer,
						// so a call that is no longer in the slot leaves it unknown.
						const newCopilotState = this.#isCallStillInSlot(toggledCall)
							? !this.currentCall.isCopilotActive
							: null;

						this.#reportCopilotToggleFailure(error, toggledCall, newCopilotState);
					},
				);
		}

		const newCopilotState = !this.currentCall.isCopilotActive;

		return BX.ajax
			.runAction(url, {
				data: { callId: this.currentCall.id, callUuid: this.currentCall.uuid },
			})
			.then(
				() => {
					// The call may have left the slot over the round trip: nothing to switch, nothing to report.
					if (!this.#isCallStillInSlot(toggledCall))
					{
						return;
					}

					this.#copilotOwnAttempt.mark(state, toggledCall);
					this.currentCall.setRecorderState(state);

					Analytics.getInstance().copilot.onAIRecordStatusChanged({
						isAIOn: newCopilotState,
						...this.#getAnalyticsCallParams(),
						isFailure: false,
					});

					if (newCopilotState)
					{
						this.sendStartCopilotRecordAnalytics({ isFailure: false, isAutostart: false });
					}
					else
					{
						this.copilotUiService?.showResultNotify();
					}
				},
				(error) => this.#reportCopilotToggleFailure(error, toggledCall, newCopilotState),
			);
	}

	/**
	 * A refusal of the portal produces no recorder status at all, so the notify has to come from here:
	 * nothing downstream shows it.
	 *
	 * Everything bound to the call — the notify and both analytics sends — happens only while the slot
	 * still holds the call that asked: over the round trip it may hold another one, and that call
	 * neither asked for the toggle nor owns the refusal.
	 *
	 * @param {*} error rejection of the toggle request
	 * @param {?string|?number} toggledCall Util.getCallIdentifier taken before the request
	 * @param {?boolean} newCopilotState the state the client asked for, or null when the direction can
	 *   no longer be told
	 */
	#reportCopilotToggleFailure(error, toggledCall, newCopilotState)
	{
		// the errors array is optional: a failure without one is still reported, as an unknown code
		const failureCode = error?.errors?.[0]?.code;
		const isSameCall = this.#isCallStillInSlot(toggledCall);

		// The record names no call of its own: the log reads the context off the slot. Raised while a
		// foreign call sits there, it would point the investigation at that call - worse than no record.
		// An empty slot is fine: the record simply carries no room.
		if (isSameCall || !this.currentCall)
		{
			this.#writeCopilotAccident(failureCode);
		}

		// The portal answers about the portal: an availability flag it takes down stays true wherever
		// the user is now. A refusal without a code names no flag, and the handler answers an unknown
		// code with a console error of its own.
		if (Type.isStringFilled(failureCode))
		{
			CallAI.handleCopilotError(failureCode);
		}

		if (!isSameCall)
		{
			return;
		}

		if (this.viewPort)
		{
			this.viewPort.showCopilotErrorNotify(failureCode);
		}

		if (newCopilotState === null)
		{
			return;
		}

		Analytics.getInstance().copilot.onAIRecordStatusChanged({
			isAIOn: newCopilotState,
			...this.#getAnalyticsCallParams(),
			isFailure: true,
			errorCode: failureCode,
		});

		if (newCopilotState)
		{
			this.sendStartCopilotRecordAnalytics({ isFailure: true, errorCode: failureCode, isAutostart: false });
		}
	}

	_onCallViewCopilotButtonClick()
	{
		const isPlainCall = this.currentCall?.provider === Provider.Plain;
		const isBitrixCall = this.currentCall?.provider === Provider.Bitrix;
		const isLegacyCall = Util.isLegacyCall(this.currentCall?.provider, this.currentCall?.scheme);

		if (this.currentCall?.isCopilotActive)
		{
			Analytics.getInstance().copilot.onClickAIOff({
				...this.#getAnalyticsCallParams(),
			});
		}

		this.copilotUiService?.onButtonClick({
			isCopilotActive: this.currentCall?.isCopilotActive ?? false,
			isCopilotFeaturesEnabled:
				(!isLegacyCall && isPlainCall && (this.currentCall?.isCopilotFeaturesEnabled ?? false)) || isBitrixCall,
			callId: Util.getAnalyticsCallIdentifier(this.currentCall),
		});
	}

	#onUpdateCallCopilotState(state)
	{
		if (Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme))
		{
			this.currentCall.isCopilotActive = state;
		}

		if (this.viewPort)
		{
			this.viewPort.updateCopilotState(state);
		}
	}

	#onSwitchTrackRecordStatus({ isTrackRecordOn, errorCode })
	{
		this.#onUpdateCallCopilotState(isTrackRecordOn);

		if (errorCode)
		{
			this.copilotUiService?.showNotify({
				isCopilotActive: this.currentCall.isCopilotActive,
				provider: this.currentCall.provider,
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
				force: true,
				errorCode,
			});

			return;
		}

		if (isTrackRecordOn)
		{
			this.copilotUiService?.showNotify({
				isCopilotActive: this.currentCall.isCopilotActive,
				provider: this.currentCall.provider,
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			});
		}
		else
		{
			this.copilotUiService?.closeNotify();
			this.copilotUiService?.showResultNotify();
		}
	}

	/**
	 * @param {Object} status
	 * @param {RecorderStatus} status.code
	 * @param {string} status.error
	 * @param {boolean} status.isCopilotActive
	 */
	#onRecorderStatusChanged({ code, error, isCopilotActive })
	{
		// Both are read before the early return on the tariff: on a portal with that flag down the mark
		// and the window would otherwise never be taken off.
		const callIdentifier = Util.getCallIdentifier(this.currentCall);
		const ownAttemptDirection = this.#copilotOwnAttempt.consume(callIdentifier);
		// The recorder turned on, or the attempt is over. DESTROYED is read off the code and not off
		// the error, because the engine blanks the error of that very code on purpose: the field
		// serves the notifications and the state of the button, not this question. UNAVAILABLE stays
		// out of the list - on a live group call it is the FIRST status, the answer to joining the
		// room, and the recorder turns on about a second later. Leaving it out works only because the
		// engine blanks the error of UNAVAILABLE as well: otherwise the Boolean(error) term would settle
		// the question on that very first status.
		const isSettlingStatus = [RecorderStatus.ENABLED, RecorderStatus.DESTROYED].includes(code)
			|| Boolean(error);
		const isAutostartChance = this.#copilotAutostartWindow.takeChance(callIdentifier, isSettlingStatus);

		this.#onUpdateCallCopilotState(isCopilotActive);

		if (!CallAI.tariffAvailable)
		{
			this.copilotUiService?.unblockCopilotButton();

			return;
		}

		// The condition is complete on purpose and stands outside the isCopilotInitialized wrapper below:
		// that flag is raised by the engine right before the event, so nesting the branch would add
		// another term, true by accident rather than by rule.
		if (
			this.getCallType() === Analytics.AnalyticsType.group
			&& code === RecorderStatus.ENABLED
			&& isCopilotActive
			&& ownAttemptDirection === null
			&& isAutostartChance
			&& String(this.currentCall.initiatorId) === String(this.userId)
			&& CallAI.autoStartRecordingAvailable
		)
		{
			this.#reportAutostartIfThePortalStartedIt();
		}

		if (this.currentCall.isCopilotInitialized)
		{
			this.copilotUiService?.unblockCopilotButton();
		}

		if (error)
		{
			CallAI.handleCopilotError(error);

			if (this.viewPort)
			{
				const errorType = isCopilotActive
					? CopilotNotifyType.DISABLE_AI_INTERNAL_ERROR
					: CopilotNotifyType.ENABLE_AI_INTERNAL_ERROR;
				this.viewPort.showCopilotErrorNotify(errorType);
			}

			// The notify above stays unconditional: every participant sees it. Reporting the failure is the
			// business of the client that asked for the toggle, and only of it.
			if (ownAttemptDirection !== null)
			{
				if (ownAttemptDirection === CopilotAttemptDirection.On)
				{
					this.sendStartCopilotRecordAnalytics({ isFailure: true, errorCode: error, isAutostart: false });
				}

				this.#writeCopilotAccident(error);
			}
		}

		if (code === RecorderStatus.DISABLED)
		{
			this.copilotUiService?.showResultNotify();

			return;
		}

		if (![RecorderStatus.PAUSED, RecorderStatus.DESTROYED].includes(code))
		{
			this.copilotUiService?.showNotify({
				isCopilotActive: this.currentCall.isCopilotActive,
				provider: this.currentCall.provider,
				callId: Util.getAnalyticsCallIdentifier(this.currentCall),
			});
		}
	}

	/**
	 * Asks the portal whether the recording of this chat starts by itself, and reports the autostart
	 * only if it says yes. The portal counts the composition of the chat the way it counts it for the
	 * call, so the client no longer compares a chat size of its own: the two counts differed by the
	 * bots of the chat, and the difference was reported as somebody else's manual start.
	 *
	 * The question is asked here rather than at the start of the call because here it is asked at most
	 * once per call - the six terms in front of the call site have already settled that this
	 * transition can only be the autostart - and the start of the call is left untouched.
	 *
	 * A portal that does not answer leaves the autostart unreported. That is a knowing choice: an
	 * invented report pushes the ratio of events to calls above 1.0 and lands straight in the
	 * acceptance of the feature, while a missing one only lowers a coverage no share was promised of.
	 *
	 * @private
	 */
	#reportAutostartIfThePortalStartedIt()
	{
		const reportedCall = Util.getCallIdentifier(this.currentCall);
		const chatId = Number(this.currentCall.associatedEntity?.chatId);
		// Taken before the round trip: the measurements belong to the status, and by the time the
		// answer arrives the slot may hold another call.
		const params = this.#getStartCopilotRecordAnalyticsParams({ isFailure: false, isAutostart: true });

		if (!chatId)
		{
			return;
		}

		// The failure handler is passed to then(), not chained as catch(): an exception of the success
		// handler must never be read as a refusal of the portal.
		void BX.ajax
			.runAction('call.Call.isAutoStartRecordingAvailableInChat', { data: { chatId } })
			.then(
				(response) => {
					// The call left the slot over the round trip: the report would describe a call nobody
					// asked about.
					if (!this.#isCallStillInSlot(reportedCall))
					{
						return;
					}

					if (response?.data?.available !== true)
					{
						return;
					}

					Analytics.getInstance().copilot.onAIRecordStart(params);
				},
				() => {},
			);
	}

	/**
	 * @group CommonRecord
	 * @param { Object } event
	 * @param { number } event.code
	 * @param { number } event.initiatorId
	 * @param { number } event.userId
	 * @param { boolean } event.justJoined
	 * @param { Object } event.commonRecordState
	 * @private
	 */
	#onCloudRecordStatusChanged(event)
	{
		this.recordingUiService?.trackCloudRecordStateChange({
			currentUserId: this.userId,
			eventUserId: event.userId,
			newState: event.commonRecordState.state,
			recordType: event.commonRecordState.type,
			previousState: this.commonRecord.state,
			commonRecordInfo: this.commonRecord.info,
			...this.#getAnalyticsCallParams(),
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
			currentUserId: this.userId,
			justJoined: event.justJoined,
			eventRecordState: event.commonRecordState,
		});
	}

	/**
	 * The message repeats the status of the analytics report verbatim, so a code read off the report is
	 * searched for in the log as it stands. Telling these entries apart from the connection records of
	 * the neighbouring log points is the job of the source: it is part of the grouping key.
	 *
	 * @param {*} failure refusal code of the portal, or the error of a recorder status
	 */
	#writeCopilotAccident(failure)
	{
		// The logger is taken from the namespace, not from the loader: a failure worth logging is often
		// a failure of the network, and a round trip in front of the record loses it exactly then.
		const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
		void accidentLogger?.addLog(null, toAnalyticsErrorStatus(failure), 'copilot_record');
	}

	/**
	 * @param {Object} params
	 * @param {boolean} params.isFailure Set by the call site: a failure may come without a code, and a
	 *   code on its own is not a sign of one.
	 * @param {?string} [params.errorCode]
	 * @param {boolean} params.isAutostart
	 */
	sendStartCopilotRecordAnalytics({ isFailure, errorCode = null, isAutostart })
	{
		Analytics.getInstance().copilot.onAIRecordStart(
			this.#getStartCopilotRecordAnalyticsParams({ isFailure, errorCode, isAutostart }),
		);
	}

	/**
	 * Snapshots what the report is made of, so a caller that sends it after a round trip does not read
	 * the controller a second time.
	 *
	 * @param {Object} params see sendStartCopilotRecordAnalytics
	 * @private
	 */
	#getStartCopilotRecordAnalyticsParams({ isFailure, errorCode = null, isAutostart })
	{
		const params = {
			...this.#getAnalyticsCallParams(),
			isFailure,
			errorCode,
			chatUserCount: this.currentCall?.associatedEntity?.userCounter ?? 0,
			isAutostart,
		};

		// Called from the answer to a toggle request, where the call may already be out of the slot.
		const userCount = this.currentCall ? this.getActiveCallUsers().length : 0;
		if (userCount)
		{
			params.userCount = userCount + 1;
		}

		return params;
	}

	_onCallViewToggleScreenSharingButtonClick(e = {})
	{
		if (!e?.calledProgrammatically)
		{
			Analytics.getInstance().onScreenShareBtnClick({
				...this.#getAnalyticsCallParams(),
			});
		}

		if (this.featureScreenSharing === FeatureState.Limited)
		{
			this.#logScreenShareStartBlocked(e, MediaReason.TariffLimit);
			this.messengerFacade.openHelpArticle('call_screen_sharing');

			return;
		}

		if (this.featureScreenSharing === FeatureState.Disabled)
		{
			this.#logScreenShareStartBlocked(e, MediaReason.Disabled);

			return;
		}

		if (this.currentCall.isScreenSharingStarted())
		{
			this.floatingWindowService?.hideScreenShareWindow();
			this.layoutService?.endWebScreenShareSession();
			this.currentCall.stopScreenSharing({ reason: this.#screenStopReason(e) });

			if (this.#isCommonRecordStarted() && this.#canLocalRecord())
			{
				BXDesktopSystem.CallRecordStopSharing();
			}
		}
		else
		{
			this.#logScreenShareStartRequested(this.#traceFrom(e).source, false);
			this.currentCall.startScreenSharing();
			this.togglePictureInPictureCallWindow({ isForceOpen: true });
			BX.ajax.runAction('call.Call.onShareScreen', {
				data: { callId: this.currentCall.id, callUuid: this.currentCall.uuid },
			});
		}
	}

	_onCallViewToggleVideoButtonClickHandler(e)
	{
		if (!Hardware.initialized)
		{
			this.#logCameraToggleRejected(e, MediaReason.NoHardware);
			// No balloon here: the state is about the hardware report, not about the camera.
			writeCameraRefusal({
				reason: CameraRefusalReason.HardwareNotInitialized,
				source: CameraRefusalSource.Core,
				log: (line) => this.log(line),
			});

			return;
		}

		// the camera has been decided on since the effect failed to start, so there is nothing
		// left for a late measurement to give back
		this.#backgroundPublication.forgetCameraTakenByFailure();

		if (e.video && Object.values(Hardware.cameraList).length === 0)
		{
			this.#logCameraToggleRejected(e, MediaReason.NoDevices);
			// The journal takes every click: the repeats are what tells a single refusal from a dead
			// button. The balloon lives in one instance, so it replaces itself instead of piling up.
			writeCameraRefusal({
				reason: CameraRefusalReason.NoCameraDevices,
				source: CameraRefusalSource.Core,
				log: (line) => this.log(line),
			});
			this.notificationService?.showCameraNotFound();

			return;
		}

		Hardware.setIsCameraOn({
			isCameraOn: e.video,
			// The button itself is the user; a programmatic caller says whose decision it carries.
			reason: e.reason ?? CameraStateReason.User,
			calledProgrammatically: Boolean(e.calledProgrammatically),
			trace: this.#traceFrom(e),
		});

		if (!e.video && !this.currentCall.isScreenSharingStarted())
		{
			this.viewPort.releaseLocalMedia();
		}

		// a pick made without the right to broadcast waits in Hardware until the camera goes on;
		// the engine ignores an id it already holds, so an unchanged device costs nothing here
		if (e.video && Hardware.defaultCamera)
		{
			this.currentCall.setCameraId(Hardware.defaultCamera);
		}
	}

	_onCallViewToggleVideoButtonClick(e)
	{
		e.video = Boolean(e.video);

		MediaLog.write({
			event: MediaLogEvent.CameraToggleRequested,
			kind: MediaKind.Camera,
			...this.#traceFrom(e),
			requested: e.video,
		});

		Analytics.getInstance().onToggleCamera({
			video: e.video,
			...this.#getAnalyticsCallParams(),
		});

		this._onCallViewToggleVideoButtonClickHandler(e);
	}

	_onCallViewToggleSpeakerButtonClick(e)
	{
		const currentRoom = this.currentCall?.currentRoom?.();
		if (currentRoom && currentRoom.speaker != this.userId)
		{
			alert('only room speaker can turn on sound');

			return;
		}

		this.viewPort.muteSpeaker(!e.speakerMuted);

		if (e.fromHotKey)
		{
			BX.UI.Notification.Center.notify({
				content: BX.message(
					this.viewPort.speakerMuted ? 'IM_M_CALL_MUTE_SPEAKERS_OFF' : 'IM_M_CALL_MUTE_SPEAKERS_ON',
				),
				position: 'top-right',
				autoHideDelay: 3000,
				closeButton: true,
			});
		}
	}

	_onCallViewMicrophoneSideIconClick()
	{
		const currentRoom = this.currentCall?.currentRoom?.();
		if (currentRoom)
		{
			this.layoutService?.toggleRoomMenu(this.viewPort.getButtonElement('microphone', 'icon'), this.currentCall);
		}
		else
		{
			this.layoutService?.toggleRoomListMenu(this.viewPort.getButtonElement('microphone', 'icon'), this.currentCall);
		}
	}

	_onCallViewFeedbackButtonClick()
	{
		this.feedbackUiService?.onButtonClick({
			callId: Util.getCallIdentifier(this.currentCall),
			instanceId: this.currentCall?.instanceId,
			provider: this.currentCall?.provider,
			userCount: this.getMaxActiveCallUsers().length,
			userId: this.params?.userId,
		});
	}

	_onCallViewReplaceCamera(e)
	{
		if (this.reconnectingCameraId)
		{
			this.setReconnectingCameraId(null);
		}

		// the pick is remembered regardless of the right to broadcast, applying it to the call is not
		Hardware.defaultCamera = e.deviceId;

		if (this.currentCall)
		{
			this.#logCameraDeviceSwitch(
				MediaReason.Manual,
				{ deviceId: e.deviceId },
				Util.havePermissionToBroadcast('cam') ? null : MediaReason.NoPermission,
			);
		}

		if (this.currentCall && Util.havePermissionToBroadcast('cam'))
		{
			this.currentCall.setCameraId(e.deviceId);
		}
	}

	_onCallViewReplaceMicrophone(e)
	{
		// the pick is remembered regardless of the right to broadcast, applying it to the call is not
		Hardware.defaultMicrophone = e.deviceId;

		if (this.currentCall)
		{
			this.#callsWithManualMicrophone.add(this.currentCall);
			// the view only mirrors the pick for the selector, the device is re-captured by the engine
			this.viewPort.setMicrophoneId(e.deviceId);

			this.#logMicrophoneDeviceSwitch(
				MediaReason.Manual,
				{ deviceId: e.deviceId },
				Util.havePermissionToBroadcast('mic') ? null : MediaReason.NoPermission,
			);
			if (Util.havePermissionToBroadcast('mic'))
			{
				this.currentCall.setMicrophoneId(e.deviceId);
			}
		}
	}

	_onCallViewReplaceSpeaker(e)
	{
		if (this.activeSpeakerManager)
		{
			this.activeSpeakerManager.setSpeakerId(e.deviceId, {
				force: e.deviceId === this.activeSpeakerManager.currentDeviceId,
			});

			return;
		}

		Hardware.defaultSpeaker = e.deviceId;
	}

	_onAudioElementCreated(e)
	{
		if (this.activeSpeakerManager)
		{
			this.activeSpeakerManager.registerAudioElement(e.userId, e.audioElement);
		}
	}

	_onSpeakerDeviceChanged(e)
	{
		if (this.viewPort)
		{
			this.viewPort.confirmSpeakerSelection(e.deviceId);
		}
	}

	_onCallViewHasMainStream(event): void
	{
		if (!this.currentCall)
		{
			return;
		}

		const provider = this.currentCall.provider;
		const isBitrixCall = provider === Provider.Bitrix;
		const isPlainCall = provider === Provider.Plain;
		const isJwtInPlainCallsEnabled = isPlainCall && !Util.isLegacyCall(provider, this.currentCall.scheme);

		if (isBitrixCall || isJwtInPlainCallsEnabled)
		{
			this.currentCall.setMainStream(event);
		}
	}

	#turnOffParticipantStream(userId, typeOfStream)
	{
		this.currentCall.turnOffParticipantStream({ typeOfStream, userId, fromUserId: CallEngine.getCurrentUserId() });

		Analytics.getInstance().onTurnOffParticipantStream({
			...this.#getAnalyticsCallParams(),
			typeOfSetting: typeOfStream,
		});
	}

	_onCallViewTurnOffParticipantMic(e)
	{
		this.#turnOffParticipantStream(e.userId, 'mic');
	}

	_onCallViewTurnOffParticipantCam(e)
	{
		this.#turnOffParticipantStream(e.userId, 'cam');
	}

	_onCallViewTurnOffParticipantScreenshare(e)
	{
		this.#turnOffParticipantStream(e.userId, 'screenshare');
	}

	_onCallViewAllowSpeakPermission(e)
	{
		this.currentCall.allowSpeakPermission({ allow: true, userId: e.userId });

		Analytics.getInstance().onAllowPermissionToSpeakResponse({
			...this.#getAnalyticsCallParams(),
		});
	}

	_onCallViewDisallowSpeakPermission(e)
	{
		this.currentCall.allowSpeakPermission({ allow: false, userId: e.userId });

		Analytics.getInstance().onDisallowPermissionToSpeakResponse({
			...this.#getAnalyticsCallParams(),
		});
	}

	_onCallViewChangeNoiseSuppression(e)
	{
		MediaLog.write({
			event: MediaLogEvent.MicNoiseSuppression,
			kind: MediaKind.Microphone,
			source: MediaSource.DeviceMenu,
			action: 'toggle',
			enabled: Boolean(e.allowNoiseSuppression),
		});
		Hardware.switchNoiseSuppression(e.allowNoiseSuppression).catch((error) => {
			this.log('Noise suppression switch failed', error);
		});
	}

	_onCallViewChangeMicAutoParams(e)
	{
		MediaLog.write({
			event: MediaLogEvent.MicNoiseSuppression,
			kind: MediaKind.Microphone,
			source: MediaSource.DeviceMenu,
			action: 'auto_params',
			enabled: Boolean(e.allowMicAutoParams),
		});
		Hardware.enableMicAutoParameters = e.allowMicAutoParams;
	}

	_onCallViewChangeFaceImprove(e)
	{
		if (!DesktopApi.isDesktop())
		{
			return;
		}

		DesktopApi.setCameraSmoothingStatus(e.faceImproveEnabled);
	}

	_onCallViewOpenAdvancedSettings()
	{
		this.messengerFacade.openSettings({ onlyPanel: 'hardware' });
	}

	_onCallViewSetCentralUser(e)
	{
		if (e.stream && this.floatingWindowService?.hasFloatingVideo())
		{
			this.floatingWindowService.updateContent({ userId: e.userId, stream: e.stream });
		}
	}

	_onCallUserInvited(e)
	{
		this.layoutService?.handleUserJoinEvent('onUserInvited', e, this.currentCall);
	}

	_onCallUserJoined(e)
	{
		const resolvedUserData = this.layoutService?.handleUserJoinEvent('onUserJoined', e, this.currentCall) ?? e.userData;

		setTimeout(this.updateFloatingWindowContent.bind(this), 100);

		if (this.viewPort)
		{
			this.viewPort.updateUserData(resolvedUserData);
			this.viewPort.addUser(e.userId, UserState.Connected);
		}
	}

	#isGuestUser()
	{
		return this.messengerFacade.getCurrentUser?.()?.externalAuthId === 'im_guest';
	}

	#adoptCurrentCall(result, callUuid)
	{
		if (result && (!this.currentCall || this.currentCall.uuid !== callUuid))
		{
			Util.setUserData(result.call.userData);
			this.currentCall = result.call;
		}
	}

	#createLobbyContainer()
	{
		this.lobbyContainer = Tag.render`<div class="call-lobby-overlay"></div>`;
		Dom.append(this.lobbyContainer, this.getExternalContainer());
	}

	#destroyLobbyContainer()
	{
		if (this.lobbyContainer)
		{
			Dom.remove(this.lobbyContainer);
			this.lobbyContainer = null;
		}
	}

	async #runGuestLobbyAndPersistName(callerName)
	{
		const lobbyResult = await this.#showCallLobby(callerName);
		if (lobbyResult === null)
		{
			return null;
		}

		const currentUser = this.messengerFacade.getCurrentUser?.();
		if (lobbyResult.userName && lobbyResult.userName !== currentUser?.name)
		{
			try
			{
				// Taken before the request: the answer carries a JWT minted for the name sent here,
				// and a rename landing while it flies must leave that JWT undated, not fresh.
				const tokenEpoch = CallTokenManager.getUserTokenEpoch();
				// Contract API-01: paired with im GuestService#applyUserToken (guest-name-popup) — keep both in sync.
				const response = await BX.ajax.runAction('im.v2.Guest.setName', {
					data: { name: lobbyResult.userName },
				});
				const userToken = response.data?.userToken;
				if (userToken)
				{
					CallTokenManager.setUserToken(userToken, tokenEpoch);
				}
				// The name republished to the room on every connect and reconnect lives in the engine
				// and otherwise follows only pull. Without this a name left there by an earlier rename
				// would be published over the one this JWT has just announced.
				CallEngine.setOwnUserName(lobbyResult.userName);
			}
			catch (error)
			{
				// Soft-fail: keep the previous name/token, do not block joining the call.
				this.log('Guest setName failed, keeping previous name', error);
			}
		}

		return lobbyResult;
	}

	async #showCallLobby(callerName = this.currentCall?.associatedEntity?.name || '')
	{
		this.#createLobbyContainer();

		const currentUser = this.messengerFacade.getCurrentUser?.();
		const userName = currentUser?.name || '';
		const userAvatar = currentUser?.avatar || '';

		this.lobbyManager = new LobbyManager();

		try
		{
			const result = await this.lobbyManager.show({
				container: this.lobbyContainer,
				userName,
				userAvatar,
				callerName,
			});

			this.#destroyLobbyContainer();
			this.lobbyManager?.destroy();
			this.lobbyManager = null;

			// decline resolves with accepted=false; only a real join returns the lobby params
			return result.accepted ? result : null;
		}
		catch
		{
			this.#destroyLobbyContainer();
			this.lobbyManager?.destroy();
			this.lobbyManager = null;

			return null;
		}
	}

	_onCallUserMicrophoneState(e)
	{
		if (e.userId === this.userId)
		{
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: !e.microphoneState,
				trace: { source: MediaSource.System, reason: MediaReason.Unspecified },
			});
		}
		else
		{
			this.layoutService?.handleUserEvent('onUserMicrophoneState', e);
		}
	}

	_onCallUserCameraState(e)
	{
		this.layoutService?.handleUserEvent('onUserCameraState', e);
	}

	_onCallUserVideoPaused(e)
	{
		this.layoutService?.handleUserEvent('onUserVideoPaused', e);
	}

	_onCallUserScreenState(e)
	{
		this.layoutService?.handleScreenStateEvent(e, this.currentCall);
	}

	_onCallUserFloorRequest(e)
	{
		this.layoutService?.handleUserEvent('onUserFloorRequest', e);
	}

	_onCallRemoteMediaReceived(e)
	{
		this.layoutService?.handleMediaEvent(e);
	}

	_onCallRemoteMediaStopped(e)
	{
		this.layoutService?.handleMediaEvent({ ...e, kind: e.kind, local: false, stopped: true });
	}

	_onCallBadNetworkIndicator(e)
	{
		this.layoutService?.handleUserEvent('onBadNetworkIndicator', e);
	}

	_onCallConnectionQualityChanged(e)
	{
		this.layoutService?.handleUserEvent('onConnectionQualityChanged', e);
	}

	// Handles QoS state changes (QoS feature, Phase 2+).
	// Routes state to the view layer. Only active when isQoSEnabled().
	// P4.T2: Shows a red notification when OWN connection is 'bad'.
	//   - New API (server path): notification is driven by the server notify flag via
	//     _onCallQoSNotifyRequested — no local anti-spam applied here for that path.
	//   - Legacy/local path: notification triggered when state transitions to 'bad'
	//     with the existing local anti-spam + "don't show again" checkbox.
	_onCallQoSStateChanged(e)
	{
		if (!isQoSEnabled())
		{
			return;
		}

		// Local/legacy path: show red notification when OWN connection degrades to 'bad'.
		// Anti-spam: skip if we already notified within _qosNotifyMinIntervalMs, or
		// if we have already shown _qosNotifyMaxPerCall notifications this call.
		// This path is NOT used for server-triggered notifications (handled in _onCallQoSNotifyRequested).
		if (
			Number(e.userId) === Number(this.userId)
			&& e.qosState === 'bad'
			&& e.source !== 'server'   // server-sourced events use the notify flag path
			&& this.notificationService
		)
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

		// Use source from event when available (P3 resolver sets 'server' or 'local').
		// Fall back to 'server' for Phase 2 remote-participant events that have no source.
		const source = e.source || 'server';

		if (this.viewPort)
		{
			try
			{
				this.viewPort.setUserQosState(e.userId, {
					state: e.qosState,
					reason: e.qosReason,
					source,
				});
			}
			catch (error)
			{
				console.error('[call.view] View write failed in _onCallQoSStateChanged:', error);
			}
		}
	}

	// Handles server-triggered QoS notification (notify=true in QoSState from new API).
	// Server throttling is trusted — no local anti-spam applied.
	_onCallQoSNotifyRequested(e)
	{
		if (!isQoSEnabled() || !this.notificationService)
		{
			return;
		}

		this.notificationService.showQoSBadNotification();
	}

	_onCallUserVoiceStarted(e)
	{
		// before the local branch: it returns early, and the silence limit must see every signal
		this.viewPort?.notifySpeechSignal({ userId: e.userId, local: e.local }, true);

		if (e.local)
		{
			if (this.currentCall.muted && this.isMutedPopupAllowed())
			{
				this.notificationService?.showMicMutedNotification(
					this.layoutService?.isFolded ? null : this.viewPort?.buttons?.microphone?.elements?.icon,
				);
			}

			if (this.currentCall.muted)
			{
				MediaLog.write({
					event: MediaLogEvent.MicTalkingWhileMuted,
					kind: MediaKind.Microphone,
					source: MediaSource.System,
				});

				return;
			}
		}

		this.talkingUsers[e.userId] = true;
		this.layoutService?.handleUserEvent('onUserVoiceStarted', e);

		if (e.userId === this.viewPort?.localUser?.id)
		{
			this.viewPort?.setUserFloorRequestState(e.userId, false);
		}
	}

	_onCallUserVoiceStopped(e)
	{
		this.viewPort?.notifySpeechSignal({ userId: e.userId, local: e.local }, false);

		if (this.talkingUsers[e.userId])
		{
			delete this.talkingUsers[e.userId];
		}

		this.layoutService?.handleUserEvent('onUserVoiceStopped', e);
	}

	_onAllParticipantsAudioMuted(e)
	{
		this.notificationService?.showAllParticipantsMutedNotification(e, 'audio');

		if (Util.isRegularUser(Util.getCurrentUserRole()))
		{
			this._onCallViewToggleMuteHandler({ muted: true, calledProgrammatically: true, trace: this.#moderatorTrace(e) });
		}
	}

	_onAllParticipantsVideoMuted(e)
	{
		this.notificationService?.showAllParticipantsMutedNotification(e, 'video');

		if (Util.isRegularUser(Util.getCurrentUserRole()))
		{
			this._onCallViewToggleVideoButtonClickHandler({
				video: false,
				calledProgrammatically: true,
				reason: CameraStateReason.Policy,
				trace: this.#moderatorTrace(e),
			});
		}
	}

	_onAllParticipantsScreenshareMuted(e)
	{
		this.notificationService?.showAllParticipantsMutedNotification(e, 'screenshare');

		if (this.currentCall?.isScreenSharingStarted() && Util.isRegularUser(Util.getCurrentUserRole()))
		{
			const trace = this.#moderatorTrace(e);
			this._onCallViewToggleScreenSharingButtonClick({ calledProgrammatically: true, trace, reason: trace.reason });
		}
	}

	#onCallParticipantMuted = (e) => {
		const currentUserId = CallEngine.getCurrentUserId();
		this.notificationService?.showParticipantMutedNotification(e.data, currentUserId);

		if (e.data?.toUserId == currentUserId && e.data?.track?.muted === true)
		{
			if (e.data.track?.type === 0)
			{
				this._onCallViewToggleMuteHandler({
					muted: true,
					calledProgrammatically: true,
					trace: this.#personalModeratorTrace(),
				});
			}
			else if (e.data.track?.type === 1)
			{
				this._onCallViewToggleVideoButtonClickHandler({
					video: false,
					calledProgrammatically: true,
					reason: CameraStateReason.Policy,
					trace: this.#personalModeratorTrace(),
				});
			}
			else if (e.data.track?.type === 2 && this.currentCall?.isScreenSharingStarted())
			{
				this.floatingWindowService?.hideScreenShareWindow();
				this.layoutService?.endWebScreenShareSession();
				this.currentCall.stopScreenSharing({ reason: MediaReason.AdminPersonal });

				if (this.#isCommonRecordStarted() && this.#canLocalRecord())
				{
					BXDesktopSystem.CallRecordStopSharing();
				}
			}
		}
	};

	_onCallTrackSubscriptionFailed(e)
	{
		this.layoutService?.handleUserEvent('onTrackSubscriptionFailed', e);
	}

	#onCallFailure(e)
	{
		if (!this.#isEventFromSlotCall(e?.call))
		{
			return;
		}

		const serverRefusal = this.#takeServerRefusal(e?.call ?? this.currentCall);

		// The window of a closed room is already gone with its balloon; a late failure must not reopen it.
		const failedCallUuid = (e?.call ?? this.currentCall)?.uuid;
		if (failedCallUuid && failedCallUuid === this.#closedRoomCallUuid)
		{
			return;
		}

		this.viewPort?.notifyConnectionLost();

		const errorCode = e.code || e.name || e.error;

		EventEmitter.emit('CallEvents::callStartFailed', {
			callUuid: this.currentCall?.uuid,
			errorCode,
		});

		if (errorCode === DisconnectReason.SignalingReconnectCooldown)
		{
			this.messengerFacade.stopRepeatSound('dialtone');
			this.leaveCurrentCall();
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: false,
				trace: { source: MediaSource.Leave, reason: MediaReason.Unspecified },
			});

			return;
		}

		if (isBusinessLeaveReason(errorCode))
		{
			this.#finishCallOnBusinessLeave(errorCode);

			return;
		}

		if (e.name === 'VoxConnectionError' || e.name === 'AuthResult')
		{
			Util.reportConnectionResult(e.call.id, false);
		}

		let closedRoomUuid = null;
		if (serverRefusal)
		{
			if (this.#showServerRefusal(serverRefusal) === 'roomClosed')
			{
				closedRoomUuid = serverRefusal.callUuid;
			}
		}
		else
		{
			this.notificationService?.handleCallFailure({
				errorCode,
				isHttps: this.isHttps,
				viewPort: this.viewPort,
				mustCreate: e.mustCreate === true,
			});
		}
		this.messengerFacade.stopRepeatSound('dialtone');
		this.autoCloseCallView = false;

		this.#destroyFailedCall();

		if (closedRoomUuid)
		{
			this.viewPort?.close();
			this.#showCallAlreadyFinishedToast(closedRoomUuid);
		}
	}

	/**
	 * Tears down a call that failed and keeps the window with what it shows about the failure.
	 * The call is destroyed with its listeners removed, so neither onLeave nor onDestroy runs the
	 * regular teardown.
	 */
	#destroyFailedCall()
	{
		if (this.currentCall)
		{
			// This branch destroys the call itself, so neither onLeave nor onDestroy reaches the
			// controller: a series that broke together with the call would lose its outcome here.
			this.#reconnectSeriesReporter.reportCallLost();

			this.#teardownCallConnection();

			if (this.currentCallIsNew && Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme))
			{
				BX.ajax.runAction('call.CallManager.interrupt', { data: { callId: this.currentCall.id } });
			}

			this.currentCall.destroy();
			this.currentCall = null;
			this.currentCallIsNew = false;
		}

		// The call is destroyed with its listeners removed, so neither onLeave nor onDestroy runs the
		// regular teardown: what outlives the call is released here. The floating window stays: with the
		// call window detached it is the only way back to the error.
		this.#hangupChildCall();
		this.#clearSavedScreenStream();
		this.#stopAllMediaStreams();
		this.floatingWindowService?.hideScreenShareWindow();
		this.layoutService?.endWebScreenShareSession();

		this.#clearPromotedAdminTimeout();
		// the call is already destroyed, so no engine is left to write the change of the microphone
		MediaLog.write({
			event: MediaLogEvent.MicForcedReset,
			kind: MediaKind.Microphone,
			source: MediaSource.System,
			reason: MediaReason.ConnectionLost,
			level: MediaLogLevel.Warning,
			requested: true,
			cameraOffToo: false,
			microphoneMuted: Hardware.isMicrophoneMuted,
		});
		Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: false,
			trace: { source: MediaSource.System, reason: MediaReason.ConnectionLost },
		});
	}

	#finishCallOnBusinessLeave(errorCode)
	{
		// Server business outcome, not a connection failure: finish the call the regular way.
		this.log('Business leave', errorCode);
		this.messengerFacade.stopRepeatSound('dialtone');

		if (this.currentCall)
		{
			// Keep listeners: destroy() must reach the regular teardown.
			// BitrixCall emits onLeave, so _onCallLeave closes the view unconditionally.
			// BitrixCallLegacy.destroy() emits onDestroy only, so the view is closed by
			// _onCallDestroy — and solely because autoCloseCallView is still true.
			// Never reset that flag here: on the classic scheme it is the only way out.
			this.currentCall.destroy();
			this.currentCall = null;
			this.currentCallIsNew = false;
		}
		else
		{
			// The call rejected inside createCall(), so currentCall was never assigned,
			// while the view port already exists. leaveCurrentCall() closes it and frees media.
			this.leaveCurrentCall();
		}

		this.#clearPromotedAdminTimeout();
		Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: false,
			trace: { source: MediaSource.Leave, reason: MediaReason.Unspecified },
		});
	}

	_onCallMicrophoneLevel(e)
	{
		this.layoutService?.handleUserEvent('onMicrophoneLevel', e);
	}

	_onCallJoinRoomOffer(e)
	{
		if (!e.initiator && !this.currentCall.currentRoom())
		{
			this.currentCall.joinRoom(e.roomId);
			this.notificationService?.showRoomJoinedPopup({
				isSpeaker: e.speaker === this.userId,
				userIdList: e.users,
				localUserId: this.userId,
				isFolded: this.layoutService?.isFolded,
				bindElement: this.viewPort?.buttons?.microphone?.elements?.icon,
				externalContainer: this.getExternalContainer(),
				onLeaveRoom: () => this.currentCall.leaveCurrentRoom(),
			});
		}
	}

	_onCallJoinRoom(e)
	{
		if (e.speaker === this.userId)
		{
			this.viewPort?.setRoomState(ViewRoomState.Speaker);
		}
		else
		{
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: true,
				trace: { source: MediaSource.Permission, reason: MediaReason.NotRoomSpeaker },
			});
			this.viewPort?.muteSpeaker(true);
			this.viewPort?.setRoomState(ViewRoomState.NonSpeaker);
		}
	}

	_onCallLeaveRoom()
	{
		this.viewPort?.setRoomState(ViewRoomState.Speaker);
		this.viewPort?.muteSpeaker(false);
	}

	_onCallTransferRoomSpeaker(e)
	{
		const isSpeaker = e.speaker === this.userId;

		this.notificationService?.handleTransferRoomSpeaker({
			event: e,
			userId: this.userId,
			isFolded: this.layoutService?.isFolded,
			bindElement: this.viewPort?.buttons?.microphone?.elements?.icon,
			externalContainer: this.getExternalContainer(),
		});

		if (isSpeaker)
		{
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: false,
				trace: { source: MediaSource.Permission, reason: MediaReason.Unspecified },
			});
			this.viewPort?.setRoomState(ViewRoomState.Speaker);

			if (e.initiator === this.userId)
			{
				this.viewPort?.muteSpeaker(false);
			}
		}
		else
		{
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: true,
				trace: { source: MediaSource.Permission, reason: MediaReason.NotRoomSpeaker },
			});
			this.viewPort?.muteSpeaker(true);
			this.viewPort?.setRoomState(ViewRoomState.NonSpeaker);
		}
	}

	/**
	 * Every call event carries its own call (see AbstractCall.runCallback). A call that has already left
	 * the slot must not tear down the call that took it — so the destructive handlers check the source.
	 *
	 * @param {?object} call — call from the event payload
	 * @return {boolean}
	 */
	#isEventFromSlotCall(call)
	{
		if (!call || !this.currentCall)
		{
			return true;
		}

		return Util.getCallIdentifier(call) === Util.getCallIdentifier(this.currentCall);
	}

	_onCallDestroy(e)
	{
		if (!this.#isEventFromSlotCall(e?.call))
		{
			return;
		}

		this.#pendingServerRefusal = null;

		this.#storeHandledIncomingCall(e?.call ?? this.currentCall);

		// A classic-scheme call reaches the controller by this event alone, without onLeave.
		this.#reconnectSeriesReporter.reportCallLost();

		// The window of the autostart is NOT reset here: it is keyed by the call, so it reopens for
		// the next call on its own. Resetting it would reopen it for THIS call as well, and coming
		// back into the same call would report somebody else's manual switch as an automatic start.
		this.#copilotOwnAttempt.reset();

		// Best-effort record_stop for cloud recording when the call is destroyed externally.
		// Must run before currentCall is cleared, as helpers depend on it.
		if (
			this.#canCloudRecord()
			&& this.#isCommonRecordStarted()
			&& this.commonRecord.initiatorId === this.userId
		)
		{
			const { callId, callType } = this.#getAnalyticsCallParams();
			this.recordingUiService?.trackCloudRecordStopOnDisconnect(
				callId,
				callType,
				this.commonRecord.info,
				false,
			);
		}

		if (this.lobbyManager && this.lobbyManager.isShown())
		{
			this.lobbyManager.destroy();
			this.#destroyLobbyContainer();
			this.lobbyManager = null;
		}

		let callDetails;
		if (this.currentCall)
		{
			this.#teardownCallConnection();
			callDetails = this.#getCallDetail(this.currentCall);
			this.currentCall = null;
		}

		this.#clearPromotedAdminTimeout();

		this.#hangupChildCall();

		this.#clearSavedScreenStream();

		this.callWithLegacyMobile = false;
		this.cameraBlockedForLegacyMobile = false;

		this.#closeCallPopups();

		this.#stopCommonRecord();

		if (this.viewPort && this.autoCloseCallView)
		{
			this.viewPort.close();
		}

		this.#stopAllMediaStreams();

		this.notificationService?.closeRiseYouHandToTalkPopup();
		this.documentEditorService?.resetDocumentCreated();

		this.#teardownCallUi();

		this.emit(Events.onCallDestroyed, {
			callDetails,
		});
	}

	loopConnectionQuality(userId, quality, timeout = 200)
	{
		this.loopTimers[userId] = setTimeout(() => {
			if (this.viewPort)
			{
				this.viewPort.setUserConnectionQuality(userId, quality);
				const newQuality = quality >= 4 ? 1 : quality + 1;
				this.loopConnectionQuality(userId, newQuality, timeout);
			}
		}, timeout);
	}

	clearConnectionQualityTimer(userId)
	{
		if (this.loopTimers[userId] !== undefined)
		{
			clearTimeout(this.loopTimers[userId]);
			delete this.loopTimers[userId];
		}
	}

	#unblockButtonsOnUserConnected(isLegacyMobile: boolean): void
	{
		const isNeedUnblockCameraButton = Hardware.hasCamera()
			&& (
				(this.currentCall.provider === Provider.Bitrix && !Hardware.isCameraOn)
				|| this.currentCall.provider === Provider.Plain
			);
		const isCopilotFeaturesEnabled = Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme)
			&& CallAI.serviceEnabled;

		this.buttonStateService?.unblockOnUserConnected({
			isLegacyMobile,
			isNeedUnblockCameraButton,
			isCopilotFeaturesEnabled,
			isCommonRecordStateInactive: Util.isCommonRecordStateInactive(this.commonRecord.state),
		});

		if (!isLegacyMobile && isNeedUnblockCameraButton)
		{
			this.cameraBlockedForLegacyMobile = false;
		}
	}

	_onCallUserStateChanged(e)
	{
		setTimeout(this.updateFloatingWindowContent.bind(this), 100);
		if (this.viewPort)
		{
			this.viewPort.setUserState(e.userId, e.state);
			if (e.isLegacyMobile)
			{
				this.buttonStateService?.blockForLegacyMobile();
				this.cameraBlockedForLegacyMobile = true;
			}
		}

		if (e.state !== UserState.Connected && this.loopTimers[e.userId] === undefined)
		{
			this.loopConnectionQuality(e.userId, 1);
		}

		if (e.state == UserState.Connecting || e.state == UserState.Connected)
		{
			this.messengerFacade.stopRepeatSound('dialtone');
		}

		if (e.state == UserState.Connected)
		{
			this.clearConnectionQualityTimer(e.userId);
			this.viewPort.setUserConnectionQuality(e.userId, 5);
			this.viewPort?.notifyUserJoined(e.userId);

			this.#unblockButtonsOnUserConnected(e.isLegacyMobile);

			if (
				shouldUnblockAddUserOnConnected(
					this.currentCall.provider,
					e.isLegacyMobile,
					Boolean(this.messengerFacade.showUserSelector),
					this.#isGuestUser(),
				)
			)
			{
				this.viewPort.unblockAddUser();
			}
		}
		else if (e.state == UserState.Idle && e.previousState == UserState.Connected)
		{
			if (!this.#canCloudRecord() && e.userId === this.commonRecord.initiatorId)
			{
				this.#stopCommonRecord();
			}

			this.viewPort?.notifyUserLeft(e.userId);
			this.layoutService?.handleUserEvent('onUserLeft', e);
			this.activeSpeakerManager?.unregisterAudioElement(e.userId);
		}
		else if (e.state == UserState.Failed && this.currentCall instanceof PlainCall)
		{
			this.notificationService?.showUserCallStateNotification(
				'IM_M_CALL_USER_FAILED',
				this.currentCall.id,
				e.userId,
				DEFAULT_GENDER,
			);
		}
		else if (e.state == UserState.Declined && this.viewPort)
		{
			const chatUserCount = this.currentCall?.associatedEntity?.userCounter ?? 0;
			if (chatUserCount <= LARGE_CHAT_NOTIFICATION_THRESHOLD)
			{
				const isLegacyCall = Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme);
				const isBitrixCall = this.currentCall.provider === Provider.Bitrix;
				const callId = isLegacyCall || !isBitrixCall ? this.currentCall.id : e.callId;
				this.notificationService?.showUserCallStateNotification(
					'IM_M_CALL_USER_DECLINED',
					callId,
					e.userId,
					DEFAULT_GENDER,
				);
			}
		}
		else if (
			e.state === UserState.Busy
			&& Util.isLegacyCall(this.currentCall.provider, this.currentCall.scheme)
		)
		{
			this.notificationService?.showUserCallStateNotification(
				'IM_M_CALL_USER_BUSY',
				this.currentCall.id,
				e.userId,
				DEFAULT_GENDER,
			);
		}

		// If a peer leaves Declined/Busy/Failed (e.g. after a re-invite the
		// user has just accepted), dismiss the matching "user declined|busy|
		// failed" balloon so it does not linger on screen for the remaining
		// autoHide window of the previously shown notification.
		if (
			e.previousState === UserState.Declined
			|| e.previousState === UserState.Busy
			|| e.previousState === UserState.Failed
		)
		{
			if (e.state !== e.previousState)
			{
				this.notificationService?.closeUserCallStateNotification(e.userId);
			}
		}
	}

	_onNeedResetMediaDevicesState(e)
	{
		MediaLog.write({
			event: MediaLogEvent.MicForcedReset,
			kind: MediaKind.Microphone,
			source: MediaSource.System,
			reason: MediaReason.ResetMediaState,
			level: MediaLogLevel.Warning,
			cameraOffToo: true,
			microphoneMuted: Hardware.isMicrophoneMuted,
			cameraOn: Hardware.isCameraOn,
		});
		Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: true,
			trace: { source: MediaSource.System, reason: MediaReason.ResetMediaState },
		});
		Hardware.setIsCameraOn({
			isCameraOn: false,
			reason: CameraStateReason.Failure,
			trace: { source: MediaSource.System, reason: MediaReason.ResetMediaState },
		});

		this.notificationService?.showMediaDevicesResetStateHint();
	}

	_onRemoteMediaAvailable(e)
	{
		this.viewPort?.trackAvailabilityChanged(e.userId, e.kind, e.available);
	}

	_onRemoteMediaUnavailable(e)
	{
		this.viewPort?.trackAvailabilityChanged(e.userId, e.kind, e.available);
	}

	// Publishing holds the button for as long as the track is being sent. It is a state of the
	// transport, not a change of what the user is allowed to do, so the picture-in-picture window
	// is told to stay quiet about it: otherwise every own switch of a device is spoken twice.
	_onCameraPublishing(e)
	{
		if (!this.viewPort)
		{
			return;
		}

		// The view keeps one blocked flag per button, so releasing our hold must not lift a block another
		// reason still holds: the right to broadcast video and a legacy mobile participant share this button.
		if (e.publishing || (Util.havePermissionToBroadcast('cam') && !this.cameraBlockedForLegacyMobile))
		{
			this.buttonStateService?.updatePublishingState('camera', e.publishing, { announce: false });
		}

		this.viewPort.updateButtons();
	}

	_onMicrophonePublishingd(e)
	{
		if (!this.viewPort)
		{
			return;
		}

		if (e.publishing)
		{
			this.viewPort.blockSwitchMicrophone({ announce: false });
		}
		else
		{
			this.viewPort.unblockSwitchMicrophone({ announce: false });
		}

		this.viewPort.updateButtons();
	}

	_onCallLocalScreenUpdated(e)
	{
		const { track } = e;
		if (this.viewPort)
		{
			this.viewPort.setLocalStreamVideoTrack(track);
		}
	}

	_onCallLocalMediaReceived(e)
	{
		this.log(`Received local media stream ${e.tag}`);

		this.hasStreamFromCall = true;

		if (this.viewPort)
		{
			const flipVideo = e.tag === 'main' || e.mediaRenderer ? Hardware.enableMirroring : false;

			this.viewPort.setLocalStream(e);
			this.viewPort.flipLocalVideo(flipVideo);

			const isScreenSharing = this.currentCall.isScreenSharingStarted();
			// Every local stream of the call arrives here, a camera switch included, so the share is
			// reported by the change of its state and not by the stream that carried the news.
			const wasScreenSharingReported = this.screenShareStartTime !== null;

			this.viewPort.setButtonActive('screen', isScreenSharing);
			if (isScreenSharing)
			{
				if (!wasScreenSharingReported)
				{
					this.screenShareStartTime = new Date();
					Analytics.getInstance().onScreenShareStarted({
						...this.#getAnalyticsCallParams(),
					});
				}

				this.togglePictureInPictureCallWindow({ mediaReceived: true });

				if (!DesktopApi.isDesktop())
				{
					this.layoutService?.showWebScreenSharePopup(WebScreenSharePopup, this.viewPort.getButtonElement('screen'), (event) => this._onCallViewToggleScreenSharingButtonClick(event));
				}

				this.viewPort.updateButtons();
			}
			else
			{
				if (wasScreenSharingReported)
				{
					Analytics.getInstance().onScreenShareStopped({
						...this.#getAnalyticsCallParams(),
						status: Analytics.AnalyticsStatus.success,
						screenShareLength: Util.getTimeInSeconds(this.screenShareStartTime),
					});
					this.screenShareStartTime = null;
				}

				this.togglePictureInPictureCallWindow({ mediaReceived: true });

				this.floatingWindowService?.hideScreenShareWindow();
				this.layoutService?.endWebScreenShareSession();
				if (this.#isCommonRecordStarted() && this.#canLocalRecord())
				{
					BXDesktopSystem.CallRecordStopSharing();
				}
			}

			if (!this.currentCall.callFromMobile)
			{
				this.viewPort.unblockSwitchCamera();
				this.viewPort.updateButtons();
			}
		}

		const hasNoVideoTrack = !e.stream || e.stream?.getVideoTracks().length === 0;

		if (this.currentCall && Hardware.isCameraOn && e.tag === 'main' && hasNoVideoTrack)
		{
			// A dead track never says why it died, so it is always a failure here and the intent survives
			// it; a decision, once the engine positively confirms one, arrives on its own path.
			Hardware.setIsCameraOn({
				isCameraOn: false,
				reason: CameraStateReason.Failure,
				trace: { source: MediaSource.System, reason: MediaReason.EmptyLocalStream },
			});
		}
	}

	_onCallLocalCameraFlip(e)
	{
		this._onCallLocalCameraFlipInDesktop(e.data.enableMirroring);
	}

	_onCallLocalCameraFlipInDesktop(e)
	{
		MediaLog.write({
			event: MediaLogEvent.CameraMirrorChanged,
			kind: MediaKind.Camera,
			enabled: Boolean(e),
		});
		if (this.viewPort)
		{
			this.viewPort.flipLocalVideo(e);
		}
	}

	_onCallLocalMediaStopped(e)
	{
		if (this.viewPort && e.kind === 'audio')
		{
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: true,
				trace: { source: MediaSource.System, reason: MediaReason.TrackEnded },
			});
		}
	}

	_onCallToggleRemoteParticipantVideo(e)
	{
		this.notificationService?.handleRemoteParticipantVideoToggle(e.isVideoShown);
	}

	_onBlockUnblockCamMicButtons()
	{
		this.#logBroadcastRightLoss();

		if (Util.havePermissionToBroadcast('cam'))
		{
			this.buttonStateService?.unblockCameraButton({ cause: CameraBlockCause.PermissionGranted });
		}
		else
		{
			this.buttonStateService?.blockCameraButton();
		}

		if (Util.havePermissionToBroadcast('mic'))
		{
			this.buttonStateService?.unblockMicrophoneButton();
		}
		else
		{
			this.buttonStateService?.blockMicrophoneButton();
			// all three ways the right can be revoked - permissions, role, room settings - end up
			// here, and none of them touches the state of the microphone
			this.viewPort?.notifyBroadcastRightLost();
		}
	}

	_onTurnOnCamera(e)
	{
		this._onCallViewToggleVideoButtonClickHandler({
			video: true,
			calledProgrammatically: true,
			reason: CameraStateReason.Policy,
			trace: { source: MediaSource.Quality, reason: MediaReason.Unspecified },
		});
	}

	/**
	 * The camera recovery series of the engine ran out of attempts. The user hears about it once per
	 * incident - the engine holds that - and the action of the balloon is the camera button itself, so
	 * a click starts a new incident the same way pressing the button does.
	 *
	 * The record goes to the accident journal and not to the journal of the call: the failure this
	 * describes is often a failure of the network, and the socket of the call journal is gone exactly
	 * then. The logger is taken from the namespace, never from the extension loader.
	 */
	#onCameraRecoveryFailed(e)
	{
		const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
		void accidentLogger?.addLog(null, `camera_recovery_exhausted_${e?.attempts ?? 0}`, 'camera_recovery');

		this.notificationService?.showCameraRecoveryFailedNotification(() => {
			// The balloon outlives a ban the room may impose while it hangs, and it is the one camera
			// action that does not go through the blocked button.
			if (!Util.havePermissionToBroadcast('cam'))
			{
				return;
			}

			// The whole button path, analytics included: this is the user switching the camera on.
			this._onCallViewToggleVideoButtonClick({ video: true });
		});
	}

	_onYouMuteAllParticipants(e)
	{
		this.notificationService?.showYouMuteAllNotification(e);
	}

	_onUserPermissionsChanged(e)
	{
		if (!e.data.allow)
		{
			const floorState = this.viewPort.getUserFloorRequestState(CallEngine.getCurrentUserId());

			if (floorState)
			{
				this._onCallViewFloorRequestButtonClick();
			}
		}

		this.notificationService?.showPermissionsChangedNotification(e.data);

		if (this.viewPort)
		{
			this.viewPort.setUserPermissionToSpeakState(e.data.toUserId, e.data.allow);
		}

		this.viewPort.updateButtons();
		this._onBlockUnblockCamMicButtons();
	}

	_onUserRoleChanged(e)
	{
		const currentUserId = CallEngine.getCurrentUserId();
		const content = this.notificationService?.getRoleChangedNotificationContent(e.data, currentUserId);

		if (content !== null && content !== undefined)
		{
			const newRole = e.data.role.toUpperCase();

			if (newRole === Util.UsersRoles.ADMIN || newRole === Util.UsersRoles.MANAGER)
			{
				this.#clearPromotedAdminTimeout();
				this.promotedToAdminTimeout = setTimeout(
					() => this.notificationService?.createCallControlNotify(
						{ content, isAllow: true }
					),
					this.promotedToAdminTimeoutValue,
				);
				this.notificationService?.closeRiseYouHandToTalkPopup();
			}
			else
			{
				this.#clearPromotedAdminTimeout();
				this.notificationService?.createCallControlNotify(
					{ content }
				);
			}

			if (this.viewPort)
			{
				this.viewPort.updateButtons();
				this.viewPort.updateFloorRequestNotification();
			}

			this._onBlockUnblockCamMicButtons();
		}
	}

	_onRoomSettingsChanged(e)
	{
		const result = this.notificationService?.showRoomSettingsChangedNotification(e.data, this.currentCall.userId);

		if (this.viewPort && !result?.isAllow)
		{
			this.viewPort.setAllUserPermissionToSpeakState(false);
		}

		if (this.participantsPermissionPopup)
		{
			this.participantsPermissionPopup.updateStatePermissions();
		}

		if (e.data.eft === true && e.data.act === 'audio' && !Util.havePermissionToBroadcast('mic'))
		{
			this.lastCalledChangeSettingsUserName = result?.initiatorName ?? '';
			this.lastCalledChangeSettingsUserGender = result?.initiatorGender ?? 'M';
			this.notificationService?.showRiseYouHandToTalkNotification({
				initiatorName: this.lastCalledChangeSettingsUserName,
				initiatorGender: this.lastCalledChangeSettingsUserGender,
				bindElement: this.layoutService?.isFolded ? null : this.viewPort?.buttons?.microphone?.elements?.icon,
			});
		}

		this.viewPort.updateButtons();
		this._onBlockUnblockCamMicButtons();
	}

	_onUserStatsReceived(e)
	{
		if (this.viewPort)
		{
			this.viewPort.setUserStats(e.userId, e.report, e.mediaServerId);
		}
	}

	/**
	 * @group CommonRecord
	 * @param { Object } event
	 * @param { BitrixCall | PlainCall } event.call
	 * @param { Object } event.commonRecordState
	 * @param { number } event.commonRecordState.userId
	 * @param { CallCommonRecordType } event.commonRecordState.type
	 * @param { CallCommonRecordState } event.commonRecordState.state
	 * @param { Object } event.commonRecordState.date
	 * @param { string } event.commonRecordState.date.start
	 * @param { Array } event.commonRecordState.date.pause
	 * @param { number } event.userId
	 */

	#onCallUserCommonRecordState(event)
	{
		if (this.#canCloudRecord())
		{
			return;
		}

		const { commonRecordState, userId } = event;
		const { state, userId: initiatorId } = commonRecordState;

		this.commonRecord.state = state;
		this.commonRecord.initiatorId = initiatorId;

		if (Util.isCommonRecordStateInactive(state))
		{
			this.commonRecord.info = null;
			this.commonRecord.initiatorId = null;
		}
		else
		{
			this.commonRecord.info = commonRecordState;
		}

		this.recordingUiService?.updateView(commonRecordState, {
			type: 'localRecord',
			initiatorId,
			currentUserId: this.userId,
			state,
		});

		if (!this.#canLocalRecord() || userId !== this.userId)
		{
			return;
		}

		const isStartedByMe = state === CallCommonRecordState.Started && initiatorId === this.userId;

		if (isStartedByMe)
		{
			this.recordingUiService?.handleLocalRecordStart({
				...this.#getAnalyticsCallParams(),
				desktopCallId: Util.getCallIdentifier(this.currentCall),
				callApiId: this.currentCall.id,
				callUuid: this.currentCall.uuid,
				dialogId: this.currentCall.associatedEntity.id,
				dialogName: this.currentCall.associatedEntity.name,
				formatRecordDate: this.formatRecordDate,
				recordType: this.commonRecord.type,
				isMicrophoneMuted: Hardware.isMicrophoneMuted,
			});

			return;
		}

		if (state === CallCommonRecordState.Stopped)
		{
			this.recordingUiService?.trackLocalRecordStop(
				Util.getAnalyticsCallIdentifier(this.currentCall),
				this.getCallType(),
				this.commonRecord.info,
			);

			this.#stopCommonRecord();
		}
	}

	_onNetworkProblem() {}

	_onReconnecting(e)
	{
		this.viewPort?.notifyConnectionLost();
		this.notificationService?.showReconnectingBalloon();

		// The report goes last: the interface tells the user about every attempt, the report wants one
		// event per series, and a failure of the report must not cost the user the notice.
		this.#reconnectSeriesReporter.reportSeriesStarted(e);
	}

	_onReconnected(e)
	{
		this.setReconnectingCameraId(this.lastUsedCameraId);
		// todo: restore after fixing balloon resurrection issue
		// related to multiple simultaneous calls to the balloon manager
		// now it's enabled for calls as a temp solution

		// noinspection UnreachableCodeJS
		this.notificationService?.closeReconnectingBalloon();

		if (this.viewPort)
		{
			this.viewPort.resetTalkingUsers();
			this.talkingUsers = {};
		}

		// The report goes last: a failure of the telemetry must not cost the user the picture back.
		this.#reconnectSeriesReporter.reportSeriesRecovered(e);
	}

	_onReconnectingFailed(e)
	{
		this.#reconnectSeriesReporter.reportSeriesFailed(e?.error);

		const code = e?.error?.code;
		const wasConnected = e?.error?.wasConnected;
		const kind = classifyServerRefusal(code);
		const isLegacy = isLegacyRefusalCode(code);
		// A closed room of the JWT scheme is told by CALL_ALREADY_FINISHED_EVENT of the join helper.
		if (!kind || !Type.isBoolean(wasConnected) || (kind === ServerRefusalKind.roomClosed && !isLegacy))
		{
			return;
		}

		this.#pendingServerRefusal = {
			callId: Util.getCallIdentifier(e.call),
			callUuid: e.call?.uuid || Util.getCallIdentifier(e.call),
			kind,
			wasConnected,
			isLegacy,
		};
	}

	#takeServerRefusal(call): ?Object
	{
		const refusal = this.#pendingServerRefusal;
		this.#pendingServerRefusal = null;

		if (!refusal || !call || refusal.callId !== Util.getCallIdentifier(call))
		{
			return null;
		}

		return refusal;
	}

	/**
	 * @return {'screen'|'roomClosed'|null}
	 */
	#showServerRefusal(refusal): ?string
	{
		return this.notificationService?.handleReconnectRefusal({
			kind: refusal.kind,
			wasConnected: refusal.wasConnected,
			isLegacy: refusal.isLegacy,
			viewPort: this.viewPort,
		}) ?? null;
	}

	#onReconnectSeriesOutcome(e)
	{
		this.#reconnectSeriesReporter.reportSeriesOutcome(e);
	}

	_onParticipantReconnecting(e)
	{
		const userId = e?.participant?.userId;
		if (userId)
		{
			this._onCallUserVoiceStopped({ userId });
		}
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

	_onCustomMessage(event)
	{
		// there will be no more template selector in this call
		if (event.message === DOC_CREATED_EVENT)
		{
			this.documentEditorService?.setDocumentCreated();
		}
	}

	// Not limited by the local feature flag: a participant who cannot send still sees reactions.
	// The window picks the display side; validation happens there, right before rendering.
	_onCallUserReaction(event)
	{
		this.viewPort?.showReaction({
			senderId: event.senderId,
			reactionId: event.reactionId,
			userId: event.userId,
			firstName: event.firstName,
			lastName: event.lastName,
		});
	}

	#onPullCallFinish(command, params)
	{
		if (command !== 'Call::finish')
		{
			return;
		}

		const callId = params?.call?.ID || params?.call?.id || params?.callId;
		const callUuid = params?.call?.UUID || params?.call?.uuid || params?.callUuid;
		if (!callId && !callUuid)
		{
			return;
		}

		const finishedCallIds = [callId, callUuid]
			.filter((callIdentifier) => callIdentifier !== undefined && callIdentifier !== null)
			.map((callIdentifier) => Number.isNaN(Number(callIdentifier)) ? callIdentifier : Number(callIdentifier));
		finishedCallIds.forEach((callIdentifier) => this.finishedIncomingCallIds.add(callIdentifier));
		setTimeout(() => {
			finishedCallIds.forEach((callIdentifier) => this.finishedIncomingCallIds.delete(callIdentifier));
		}, 120 * 1000);

		if (!this.currentCall)
		{
			return;
		}

		const currentCallId = Util.getCallIdentifier(this.currentCall);
		if (!finishedCallIds.includes(currentCallId))
		{
			return;
		}

		this._onCallDestroy({ call: this.currentCall });
	}

	// Closes the incoming-call popup when the same user answered on another device.
	// Reacts at controller level (not inside the call object) so the close fires even if
	// Call::answer / Call::usersAnswered arrives in the race window between
	// engine creating `this.calls[uuid]` and controller binding `onJoin` via prepareIncomingCall.
	// Also handles the earlier race window: Pull can arrive before controller sets
	// `this.currentCall` (engine awaits broadcastRequest + controller awaits checkDesktop).
	// In that case we just record the answered-elsewhere mark — onIncomingCall will skip the modal.
	#onPullSelfAnswerElsewhere(command, params)
	{
		if (command !== 'Call::answer' && command !== 'Call::usersAnswered')
		{
			return;
		}

		// A delayed self-answer from another tab must not cancel this tab's own group-call join.
		if (
			this.initCallPromise
			&& this.currentCall?.provider
			&& this.currentCall.provider !== Provider.Plain
		)
		{
			return;
		}

		if (this.currentCall?.ready)
		{
			return;
		}

		const eventCallId = params?.call?.ID || params?.call?.id || params?.callId;
		const eventCallUuid = params?.call?.UUID || params?.call?.uuid || params?.callUuid;

		if (!eventCallId && !eventCallUuid)
		{
			return;
		}

		// If currentCall is already set, react only to events for that very call.
		// If it's not set yet, fall through — we'll mark the elsewhere answer by event ids.
		if (this.currentCall)
		{
			const currentCallId = this.currentCall.id;
			const currentCallUuid = this.currentCall.uuid;
			const matchesCurrentCall = (currentCallUuid && eventCallUuid && currentCallUuid === eventCallUuid)
				|| (currentCallId && eventCallId && String(currentCallId) === String(eventCallId));
			if (!matchesCurrentCall)
			{
				return;
			}
		}

		const candidates = command === 'Call::usersAnswered'
			? (Array.isArray(params?.senders) ? params.senders : [])
			: [params];

		// Without a local call object (not created here yet), any self-answer with a non-empty
		// callInstanceId is by definition elsewhere — we just haven't created ours on this
		// device. With one, the object answers for its own episodes: a past one is still ours.
		const elsewhere = candidates.some((entry) =>
			Number(entry?.senderId) === this.userId
			&& entry?.callInstanceId
			&& (!this.currentCall || !this.currentCall.isOwnInstanceId(entry.callInstanceId)),
		);
		if (!elsewhere)
		{
			return;
		}

		// Record by both forms — onIncomingCall uses Util.getCallIdentifier which returns
		// id (Number) for legacy/classic and uuid (String) for jwt. Without currentCall we
		// don't know the scheme.
		// TTL ~5s separates race (initial invite right after self-answer, comes in <1s)
		// from manual re-invite into the same callUuid (user-driven, much later).
		const markKeys = [];
		if (eventCallUuid)
		{
			this.answeredOrDeclinedCalls.add(eventCallUuid);
			this.answeredElsewhereCalls.add(eventCallUuid);
			markKeys.push(eventCallUuid);
		}
		if (eventCallId)
		{
			const normalizedId = Number.isNaN(Number(eventCallId)) ? eventCallId : Number(eventCallId);
			this.answeredOrDeclinedCalls.add(normalizedId);
			this.answeredElsewhereCalls.add(normalizedId);
			markKeys.push(normalizedId);
		}
		setTimeout(() => {
			markKeys.forEach((key) => {
				this.answeredElsewhereCalls.delete(key);
				this.answeredOrDeclinedCalls.delete(key);
			});
		}, 7000);

		if (!this.currentCall)
		{
			// No UI to tear down on this device — mark is enough to block upcoming onIncomingCall.
			return;
		}

		clearTimeout(this.hideIncomingCallTimeout);
		this.#stopIncomingRingtone();
		this.#closeCallPopups();

		this.#teardownCallConnection();
		this.currentCall = null;

		this.#clearPromotedAdminTimeout();
	}

	_onCallJoin(e)
	{
		if (!this.#isEventFromSlotCall(e?.call))
		{
			return;
		}

		if (!e.local && this.initCallPromise && e.call?.provider && e.call.provider !== Provider.Plain)
		{
			return;
		}

		if (this.viewPort && !this.clickLinkInterceptor)
		{
			this.clickLinkInterceptor = Util.getClickLinkInterceptor();
			this.clickLinkInterceptor.startIntercepting();
		}

		if (e.local)
		{
			this.#storeHandledIncomingCall(e.call);

			// self answer
			if (this.currentCall && this.currentCall instanceof VoximplantCall)
			{
				Util.reportConnectionResult(this.currentCall.id, true);
			}

			return;
		}

		this.#storeHandledIncomingCall(e?.call ?? this.currentCall);

		// remote answer, stop ringing and hide incoming cal notification
		if (this.currentCall)
		{
			this.#teardownCallConnection();
			this.currentCall = null;
		}

		this.#clearPromotedAdminTimeout();

		if (this.viewPort)
		{
			this.viewPort.close();
		}

		this.#closeCallPopups();

		this.floatingWindowService?.hide();

		this.notificationService?.closeMutePopup();

		this.messengerFacade.stopRepeatSound('dialtone');
		this.#stopIncomingRingtone();
	}

	_onCallLeave(e)
	{
		if (!this.#isEventFromSlotCall(e?.call))
		{
			return;
		}

		// Only a local leave is the end of a call the balancer refused; a remote one may be ignored below.
		const serverRefusal = e.local ? this.#takeServerRefusal(e.call ?? this.currentCall) : null;
		const serverRefusalOutcome = serverRefusal ? this.#showServerRefusal(serverRefusal) : null;
		if (serverRefusalOutcome === 'screen')
		{
			// The window keeps the screen of the refusal: the call is torn down as a failed one, not left.
			this.#storeHandledIncomingCall(e.call);
			this.autoCloseCallView = false;
			// The destroy below removes the listeners, so the regular teardown of the leave never comes.
			this.notificationService?.closeReconnectingBalloon();
			this.#stopRecordOnLeave();
			this.#destroyFailedCall();

			return;
		}

		if (e.local)
		{
			this.#storeHandledIncomingCall(e.call);
		}

		// The window of the autostart is not reset here either - see _onCallDestroy.
		this.#copilotOwnAttempt.reset();

		if (this.lobbyManager && this.lobbyManager.isShown())
		{
			this.lobbyManager.destroy();
			this.#destroyLobbyContainer();
			this.lobbyManager = null;
		}

		if (!e.local && this.currentCall && this.currentCall.ready)
		{
			this.log(new Error('received remote leave with active call!'));

			return;
		}

		if (!e.local)
		{
			this.#storeHandledIncomingCall(e?.call ?? this.currentCall);
		}

		// Below the guards on purpose: a remote leave means the user hung up somewhere else, and the
		// call in this tab goes on. Above #teardownCallConnection(), while the call is still here.
		this.#reconnectSeriesReporter.reportCallLost();

		Hardware.setIsMicrophoneMuted({
			isMicrophoneMuted: false,
			trace: { source: MediaSource.Leave, reason: MediaReason.Unspecified },
		});

		this.#stopRecordOnLeave();

		this.documentEditorService?.resetDocumentCreated();
		let callDetails;

		if (this.getActiveCallUsers().length === 0 && Boolean(this.viewPort) && !this.isCallHangupButtonPressed)
		{
			Analytics.getInstance().onFinishCall({
				...this.#getAnalyticsCallParams(),
				status: Analytics.AnalyticsStatus.lastUserLeft,
				chatId: this.currentCall.associatedEntity.id,
				callUsersCount: this.getMaxActiveCallUsers().length,
				callLength: Util.getTimeInSeconds(this.currentCall.startDate),
			});

			this.isCallHangupButtonPressed = false;
		}

		if (this.currentCall && this.currentCall.associatedEntity)
		{
			this.#teardownCallConnection();

			callDetails = this.#getCallDetail(this.currentCall);
			this.currentCall = null;
		}

		this.#clearPromotedAdminTimeout();

		this.#hangupChildCall();

		this.#clearSavedScreenStream();

		if (this.viewPort)
		{
			this.viewPort.close();
		}

		this.#stopAllMediaStreams();

		this.#closeCallPopups();

		this.togglePictureInPictureCallWindow({ isForceClose: true });

		this.#teardownCallUi();

		this.hangupOptionsUiService?.destroy();
		this.hangupOptionsUiService = null;

		if (this.clickLinkInterceptor)
		{
			this.clickLinkInterceptor.stopIntercepting();
			this.clickLinkInterceptor = null;
		}

		this.emit(Events.onCallLeft, {
			callDetails,
		});

		if (serverRefusalOutcome === 'roomClosed')
		{
			this.#showCallAlreadyFinishedToast(serverRefusal.callUuid);
		}
	}

	/**
	 * @group CommonRecord
	 */
	#stopRecordOnLeave()
	{
		// Best-effort record_stop for cloud recording when this leave actually ends the call:
		// on last-user-left the engine auto-hangups and emits onLeave (onDestroy sees no record state).
		// viewPort limits reporting to the tab hosting the call UI (mirrors the call_finish guard in _onCallLeave).
		if (
			this.currentCall
			&& !this.#isLocalRecordStarted()
			&& this.#canCloudRecord()
			&& this.#isCommonRecordStarted()
			&& Boolean(this.viewPort)
			&& this.getActiveCallUsers().length === 0
			&& (
				this.currentCall.provider !== Provider.Plain
				|| this.commonRecord.initiatorId === this.userId
			)
		)
		{
			const { callId, callType } = this.#getAnalyticsCallParams();
			this.recordingUiService?.trackCloudRecordStopOnDisconnect(
				callId,
				callType,
				this.commonRecord.info,
				false,
			);
		}

		this.#stopCommonRecord();
	}

	#onGetUserMediaEnded()
	{
		Hardware.getCurrentDeviceList();
	}

	#onGetUserMediaFailed(data)
	{
		this.notificationService?.showGetUserMediaFailedNotification(data);
	}

	_onUpdateLastUsedCameraId()
	{
		const cameraId = this.currentCall.cameraId;

		if (cameraId)
		{
			this.lastUsedCameraId = cameraId;
		}
	}

	#getCallDetail(call)
	{
		return {
			id: Util.getCallIdentifier(call),
			provider: call.provider,
			chatId: call.associatedEntity.id,
			userCount: call.users.length,
			browser: Util.getBrowserForStatistics(),
			isMobile: Browser.isMobile(),
			isConference: false,
			wasConnected: call.wasConnected,
		};
	}

	_onInvitePopupDestroy()
	{
		this.invitePopup = null;
		this.viewPort?.setHotKeyTemporaryBlock(false);
	}

	_onInvitePopupSelect(e: { users: UserData })
	{
		this.invitePopup?.close();

		if (!this.currentCall || !e.users.length)
		{
			return;
		}

		Analytics.getInstance().onInviteUser({
			...this.#getAnalyticsCallParams(),
			chatId: this.currentCall.associatedEntity.id,
		});

		const { usersToInvite, usersShownAsCalling, userData } = this.#showSelectedUsersAsCalling(e.users);

		const newProvider = Util.getConferenceProvider();
		const isLegacyCall = Util.isLegacyCall(newProvider);

		Util.setUserData(userData);
		this.viewPort?.updateUserData(userData);

		if (Util.isCallServerAllowed() && this.currentCall.provider === Provider.Plain)
		{
			this.#teardownCallConnection();
			if (this.currentCall.isScreenSharingStarted())
			{
				if (this.currentCall.transferScreenStream)
				{
					this.#logScreenShareTransfer('taken');
					this.savedScreenStream = this.currentCall.transferScreenStream();
				}
				else
				{
					this.currentCall.stopScreenSharing({ reason: MediaReason.CallTransfer });
				}
			}

			const rollbackInviteIntoCurrentCall = this.#createInviteRollback(usersShownAsCalling, this.currentCall);

			const onInviteSuccess = (call) => {
				this.childCall = call;
				this.#bindChildCallEvents(this.childCall, true);

				this.updateDeviceIdInChildCall();

				const options = {
					users: isLegacyCall ? this.childCall.users : usersToInvite,
					show: isLegacyCall,
					manualInvite: true,
				};

				const rollbackInviteIntoChildCall = this.#createInviteRollback(usersShownAsCalling, this.childCall);

				this.childCall.inviteUsers(options).catch((error) => {
					this.log('Can\'t invite users into the group call', error);
					rollbackInviteIntoChildCall();
				});

				this.viewPort?.updateCopilotFeatureState(this.childCall?.isCopilotFeaturesEnabled);
			};

			const onInviteFailure = (error) => {
				this.log('Can\'t create the group call to invite users into', error);
				this.bindCallEvents();
				rollbackInviteIntoCurrentCall();
			};

			const createChildCallPromise = isLegacyCall
				? CallEngineLegacy.createChildCall(
					this.currentCall.id,
					newProvider,
					usersToInvite,
					{ debug: this.debug },
				)
				: CallEngine.createChildCall(
					this.currentCall,
					newProvider,
					usersToInvite,
					{ debug: this.debug, videoEnabled: Hardware.isCameraOn },
				);

			createChildCallPromise
				.then((callData) => onInviteSuccess(callData.call))
				.catch((error) => onInviteFailure(error));

			this.viewPort?.removeScreenUsers();
		}
		else if (usersToInvite.length > 0)
		{
			const rollbackInvite = this.#createInviteRollback(usersShownAsCalling, this.currentCall);

			this.currentCall
				.inviteUsers({
					userData,
					users: usersToInvite,
					show: true,
					manualInvite: true,
				})
				.catch((error) => {
					this.log('Can\'t invite users into the current call', error);
					rollbackInvite();
				});
		}
	}

	/**
	 * Takes the selected users the room still has place for and shows them as called. Of those,
	 * `usersShownAsCalling` is what the invite itself put into the window: `addUser` does nothing for
	 * a user the window already shows, so a rollback of the rest would take a real participant off it.
	 */
	#showSelectedUsersAsCalling(selectedUsers: UserData[])
	{
		const currentUsers = this.currentCall.getUsers();
		const usersToInvite = [];
		const usersShownAsCalling = [];
		const userData = {};
		let totalUsers = Object.keys(currentUsers).length;

		selectedUsers.forEach((user) =>
		{
			const userId = user.id;
			userData[userId] = user;
			const isAlreadyInCall = currentUsers.hasOwnProperty(userId);

			if (totalUsers < Util.getUserLimit() - 1 || isAlreadyInCall)
			{
				totalUsers++;
				usersToInvite.push(userId);
				if (!isAlreadyInCall)
				{
					usersShownAsCalling.push(userId);
				}
				this.viewPort?.addUser(userId, UserState.Calling);
				this.notificationService?.closeUserCallStateNotification(userId);
			}
		});

		return { usersToInvite, usersShownAsCalling, userData };
	}

	#createInviteRollback(userIds: number[], call: BitrixCallLegacy | PlainCall | VoximplantCall): () => void
	{
		const invitedFromViewPort = this.viewPort;

		return () => {
			const callIsStillRunning = this.currentCall === call || this.childCall === call;

			if (!invitedFromViewPort || this.viewPort !== invitedFromViewPort || !callIsStillRunning)
			{
				return;
			}

			const userStates = call.getUsers();
			userIds
				.filter((userId) => !this.#hasUserAnswered(userStates[userId]))
				.forEach((userId) => invitedFromViewPort.setUserState(userId, UserState.Idle));
		};
	}

	#hasUserAnswered(userState: string): boolean
	{
		return userState === UserState.Ready
			|| userState === UserState.Connecting
			|| userState === UserState.Connected
		;
	}

	_onDocumentBodyClick(event)
	{
		const { target } = event;

		if (target.matches('input[type="file"]'))
		{
			this.onInputFileOpenedStateUpdate(true);
		}
	}

	_onWindowFocus()
	{
		this.#reconcileIncomingCallHandled();
		this.#resumeIncomingRingtoneOnFocus();

		if (DesktopApi.isDesktop())
		{
			this._onWindowDesktopFocus();
		}

		if (DesktopApi.isDesktop() && this.pipService?.isFileChooserActive)
		{
			this.onInputFileOpenedStateUpdate(false);
		}

		this.updateWindowFocusState(true);
	}

	_onDocumentVisibilityChange()
	{
		if (document.hidden)
		{
			this.#relinquishIncomingRingtoneForBackgroundTab();

			return;
		}

		this.#reconcileIncomingCallHandled();
		this.#resumeIncomingRingtoneOnFocus();
	}

	_onWindowBlur()
	{
		if (DesktopApi.isDesktop())
		{
			this._onWindowDesktopBlur();
		}

		this.updateWindowFocusState(false);
	}

	_onWindowDesktopFocus()
	{
		if (!this.layoutService?.isDetached)
		{
			this.floatingWindowService?.hide();
			this.floatingWindowService?.hideScreenShareWindow();
		}
	}

	_onWindowDesktopBlur()
	{
		if (this.currentCall && this.viewPort)
		{
			this.floatingWindowService?.show({
				title: this.currentCall.associatedEntity.name,
			});
		}

		if (this.currentCall && this.viewPort && this.currentCall.isScreenSharingStarted())
		{
			this.floatingWindowService?.showScreenShareWindow(null);
		}
	}

	_onBeforeUnload(e)
	{
		if (this.ringingCallId !== null)
		{
			this.#releaseIncomingRingtone(this.ringingCallId);
		}

		this.floatingWindowService?.destroy();

		this.#closeCallPopups();

		if (this.hasActiveCall())
		{
			e.preventDefault();
			e.returnValue = '';
		}
	}

	_onImTabChange(currentTab)
	{
		if (currentTab === 'notify' && this.currentCall && this.viewPort)
		{
			this.fold(Text.decode(this.currentCall.associatedEntity.name));
		}
	}

	_onUpdateChatCounter(counter)
	{
		if (
			!this.currentCall
			|| !this.currentCall.associatedEntity
			|| !this.currentCall.associatedEntity.id
			|| !this.viewPort
		)
		{
			return;
		}

		if (Number.isNaN(parseInt(counter, 10)))
		{
			Util.sendLog(`[call] setButtonCounter chat: counter = ${counter} (NaN)`);
		}
		this.buttonStateService?.setChatCounter(counter);
	}

	_onDeviceChange(e)
	{
		if (!this.currentCall || !this.currentCall.ready)
		{
			return;
		}

		const allAddedDevice = e.data.added;
		const allRemovedDevice = e.data.removed;
		const removed = Hardware.getRemovedUsedDevices(e.data.removed, {
			microphoneId: this.currentCall.microphoneId,
			cameraId: this.currentCall.cameraId,
			speakerId: this.viewPort.speakerId,
		});

		this.#logDeviceListChanges(allAddedDevice, allRemovedDevice);

		this.log('New devices: ', allAddedDevice);
		if (allAddedDevice)
		{
			setTimeout(() => this.useDevicesInCurrentCall(allAddedDevice), 500);
		}

		this.log('Removed devices: ', allRemovedDevice);

		const removedWithLabels = removed.filter((d) => d.label && d.label.trim() !== '');
		this.log('Removed devices: ', removedWithLabels);
		this.notificationService?.showDevicesDetachedNotification(removedWithLabels);

		if (allRemovedDevice)
		{
			setTimeout(() => this.removeDevicesFromCurrentCall(allRemovedDevice), 500);
		}
	}

	_onFloatingVideoButtonClick(e)
	{
		switch (e.buttonName)
		{
			case 'toggleMute':
				this._onCallViewToggleMuteButtonClick(e);
				break;
			case 'hangup':
				this._onCallViewHangupButtonClick();
				break;
		}
	}

	_onFloatingScreenShareChangeScreenClick()
	{
		if (this.currentCall)
		{
			this.#logScreenShareStartRequested(MediaSource.DesktopFloating, true);
			this.currentCall.startScreenSharing(true);
		}
	}

	_onResize()
	{
		this.documentEditorService?._onResize();
	}

	// a view command names its origin, a programmatic caller its trace, anything else comes from the code itself
	#traceFrom(e, reason = MediaReason.UserChoice): MediaTrace
	{
		if (e?.trace)
		{
			return e.trace;
		}

		if (!e?.origin)
		{
			return { source: MediaSource.System, reason: MediaReason.Unspecified };
		}

		return { source: e.origin, reason };
	}

	#logMicrophoneCommandDropped(e, reason)
	{
		MediaLog.write({
			event: MediaLogEvent.MicCommandDropped,
			kind: MediaKind.Microphone,
			source: this.#traceFrom(e).source,
			reason,
			requested: !e.muted,
		});
	}

	#logCameraToggleRejected(e, reason)
	{
		MediaLog.write({
			event: MediaLogEvent.CameraToggleRejected,
			kind: MediaKind.Camera,
			source: this.#traceFrom(e).source,
			reason,
			requested: Boolean(e.video),
		});
	}

	#logScreenShareStartBlocked(e, reason)
	{
		MediaLog.write({
			event: MediaLogEvent.ScreenshareStartBlocked,
			kind: MediaKind.Screen,
			source: this.#traceFrom(e).source,
			reason,
		});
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

	#screenStopReason(e): string
	{
		const reasonByOrigin = {
			[MediaSource.Button]: MediaReason.UserButton,
			[MediaSource.Hotkey]: MediaReason.Hotkey,
			[MediaSource.Pip]: MediaReason.Pip,
			[MediaSource.Popup]: MediaReason.Popup,
			[MediaSource.DesktopFloating]: MediaReason.Floating,
		};

		return e?.reason ?? reasonByOrigin[e?.origin] ?? MediaReason.Unspecified;
	}

	#deviceFields(deviceInfo)
	{
		return { deviceId: deviceInfo?.deviceId, groupId: deviceInfo?.groupId, label: deviceInfo?.label };
	}

	#moderatorTrace(e): MediaTrace
	{
		if (e?.reason === 'settings')
		{
			return { source: MediaSource.RoomSettings, reason: MediaReason.RoomSettings };
		}

		return { source: MediaSource.RemoteAll, reason: MediaReason.AdminAll };
	}

	#personalModeratorTrace(): MediaTrace
	{
		return { source: MediaSource.RemoteAdmin, reason: MediaReason.AdminPersonal };
	}

	#logMicrophoneJoinState(isMicrophoneMuted, reason)
	{
		MediaLog.write({
			event: MediaLogEvent.MicJoinState,
			kind: MediaKind.Microphone,
			source: MediaSource.Join,
			reason,
			requested: !isMicrophoneMuted,
			previous: !Hardware.isMicrophoneMuted,
		});
	}

	/**
	 * The only record of the camera on entry: the engine applies its own share of it under the trace
	 * passed in cameraTrace and leaves the record here, where the final decision is taken.
	 */
	#logCameraInitialState({ requested, previous, joinResult = null })
	{
		MediaLog.write({
			event: MediaLogEvent.CameraInitialState,
			kind: MediaKind.Camera,
			source: MediaSource.Join,
			reason: MediaReason.UserChoice,
			requested: Boolean(requested),
			applied: Hardware.isCameraOn,
			previous,
			...(Type.isBoolean(joinResult?.isNew) ? { attachedToExisting: !joinResult.isNew } : {}),
		});
	}

	#logMicrophoneDeviceSwitch(trigger, device, skipReason = null)
	{
		MediaLog.write({
			event: MediaLogEvent.MicDeviceSwitch,
			kind: MediaKind.Microphone,
			source: trigger === MediaReason.Manual ? MediaSource.DeviceMenu : MediaSource.System,
			reason: trigger,
			trigger,
			from: MediaLog.describeDevice({ deviceId: this.currentCall?.microphoneId }),
			to: MediaLog.describeDevice(device),
			applied: !skipReason,
			...(skipReason ? { skipped: true, skipReason } : {}),
		});
	}

	// a pick in the menu is a switch; the rest is the call following the devices
	#logCameraDeviceSwitch(trigger, device, skipReason = null)
	{
		const sources = {
			[MediaReason.Manual]: MediaSource.DeviceMenu,
			[MediaReason.ReconnectRestore]: MediaSource.Reconnect,
		};
		MediaLog.write({
			event: trigger === MediaReason.Manual ? MediaLogEvent.CameraDeviceSwitch : MediaLogEvent.CameraDeviceChanged,
			kind: MediaKind.Camera,
			source: sources[trigger] ?? MediaSource.System,
			reason: trigger,
			trigger,
			from: MediaLog.describeDevice({ deviceId: this.currentCall?.cameraId }),
			to: MediaLog.describeDevice(device),
			applied: !skipReason,
			...(skipReason ? { skipped: true, skipReason } : {}),
		});
	}

	// only changes that touch the device in use or lead to a switch: the rest is background
	#logDeviceListChanges(added = [], removed = [])
	{
		const microphoneManuallySelected = this.#callsWithManualMicrophone.has(this.currentCall);
		const lists = [
			{
				event: MediaLogEvent.MicDeviceListChanged,
				kind: MediaKind.Microphone,
				deviceKind: 'audioinput',
				usedId: this.currentCall.microphoneId,
				switchesOnAdded: !microphoneManuallySelected,
			},
			{
				event: MediaLogEvent.CameraDeviceListChanged,
				kind: MediaKind.Camera,
				deviceKind: 'videoinput',
				usedId: this.currentCall.cameraId,
				switchesOnAdded: false,
			},
		];

		for (const list of lists)
		{
			const addedOfKind = (added ?? []).filter((device) => device.kind === list.deviceKind);
			const removedOfKind = (removed ?? []).filter((device) => device.kind === list.deviceKind);
			const usedDeviceRemoved = removedOfKind.some((device) => device.deviceId === list.usedId);
			const defaultAdded = addedOfKind.some((device) => device.deviceId === 'default');
			const switchFollows = addedOfKind.length > 0 && (list.switchesOnAdded || defaultAdded);

			if (!usedDeviceRemoved && !switchFollows)
			{
				continue;
			}

			MediaLog.write({
				event: list.event,
				kind: list.kind,
				source: MediaSource.System,
				added: addedOfKind.map((device) => MediaLog.describeDevice(device)),
				removed: removedOfKind.map((device) => MediaLog.describeDevice(device)),
				usedDeviceRemoved,
				switchFollows,
			});
		}
	}

	#logScreenShareTransfer(step, level = MediaLogLevel.Info)
	{
		MediaLog.write({
			event: MediaLogEvent.ScreenshareTransfer,
			kind: MediaKind.Screen,
			source: MediaSource.Transfer,
			level,
			step,
		});
	}

	// every way to revoke a right ends in _onBlockUnblockCamMicButtons; the media itself keeps going
	#logBroadcastRightLoss()
	{
		const hadCameraRight = this.#hadBroadcastRight.cam;
		const hadScreenShareRight = this.#hadBroadcastRight.screenshare;
		this.#hadBroadcastRight = {
			cam: Util.havePermissionToBroadcast('cam'),
			screenshare: Util.havePermissionToBroadcast('screenshare'),
		};

		if (hadCameraRight && !this.#hadBroadcastRight.cam && Hardware.isCameraOn)
		{
			MediaLog.write({
				event: MediaLogEvent.CameraPermissionLost,
				kind: MediaKind.Camera,
				source: MediaSource.Permission,
				reason: MediaReason.NoPermission,
				level: MediaLogLevel.Warning,
				cameraOn: true,
			});
		}

		if (
			hadScreenShareRight
			&& !this.#hadBroadcastRight.screenshare
			&& this.currentCall?.isScreenSharingStarted?.()
		)
		{
			MediaLog.write({
				event: MediaLogEvent.ScreensharePermissionLostWhileSharing,
				kind: MediaKind.Screen,
				source: MediaSource.Permission,
				reason: MediaReason.NoPermission,
				level: MediaLogLevel.Warning,
			});
		}
	}

	#teardownCallConnection()
	{
		this.#hadBroadcastRight = { cam: true, screenshare: true };
		this.removeVideoStrategy();
		this.removeCallEvents();
		Hardware.resetCameraIntent();
	}

	#stopAllMediaStreams()
	{
		for (const mediaStreamKind of Object.values(MediaStreamsKinds))
		{
			CallStreamManager.stopStream(mediaStreamKind);
		}
		this.hasStreamFromCall = false;
		this.layoutService?.stopLocalStream();
	}

	#applyDefaultDevicesToCurrentCall()
	{
		if (Hardware.defaultMicrophone)
		{
			this.currentCall.setMicrophoneId(Hardware.defaultMicrophone);
		}

		if (Hardware.defaultCamera)
		{
			this.currentCall.setCameraId(Hardware.defaultCamera);
		}
	}

	#fetchAndSetGuestLink()
	{
		const isGroupCall = this.currentCall.provider !== Provider.Plain;

		if (!isGroupCall)
		{
			this.viewPort.setGuestLink(null);

			return;
		}

		const numericChatId = this.currentCall.associatedEntity?.chatId;

		if (!numericChatId)
		{
			this.viewPort.setGuestLink(null);

			return;
		}

		BX.ajax.runAction('call.Call.getGuestLink', { data: { chatId: numericChatId } })
			.then((response) =>
			{
				const guestLink = response.data?.guestLink ?? null;

				if (this.viewPort)
				{
					this.viewPort.setGuestLink(guestLink);
				}
			})
			.catch(() =>
			{
				if (this.viewPort)
				{
					this.viewPort.setGuestLink(null);
				}
			})
		;
	}

	/**
	 * @param {Error|Object|string} error
	 * @param {{provider: ?string, callId: ?(string|number)}} attempt - what the entry was aiming at.
	 *   The call instance does not exist yet when an entry fails, so the type and the identifier of
	 *   the event come from the attempt and not from `currentCall`.
	 */
	#handleJoinCallError(error, attempt = {})
	{
		let errorCode = Util.getCallConnectionErrorCode(error);

		// What the user chose is not a failure of the entry: it reaches neither the accident log nor
		// analytics, where it would be counted among the connection errors.
		if (isUserCancellation(errorCode))
		{
			return;
		}

		const errorMessage = Util.getCallConnectionErrorMessage(error);
		const errorName = Util.getCallConnectionErrorClass(error);

		if (errorCode === 'CLIENT_UNCLASSIFIED' && error?.message)
		{
			errorCode = getUnknownErrorType(error?.message);
		}

		const accidentLogger = Reflection.getClass('BX.Call.Lib.accidentLogger');
		void accidentLogger?.addLog(error, errorCode);

		Analytics.getInstance().onJoinCallError({
			callType: this.getCallType(attempt.provider),
			errorCode,
			callId: attempt.callId,
			errorMessage,
			errorName,
			isVpnActive: this.#isVpnConnected(),
			isRoomClosed: error?.isRoomClosed === true,
			isOffline: Util.isOfflineJoinFailure(errorCode, navigator.onLine),
		});

		return errorCode;
	}

	/**
	 * The toast of an entry that failed on the way in.
	 *
	 * `notificationService` is built together with the call window, and an entry that never reached
	 * one has none — which is exactly the failure the user has to be told about. Such a message goes
	 * through a service of its own; the window, when it does exist, keeps its own.
	 *
	 * @param {string|number} errorCode
	 */
	#notifyJoinCallFailure(errorCode)
	{
		const notificationService = this.notificationService ?? new NotificationService({
			container: this.container,
		});

		notificationService.showCallFailureNotification(errorCode, this.isHttps);
	}

	#toCallLogNumber(value): ?number
	{
		const numericValue = Number(value);

		return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : undefined;
	}

	#beginStartingCallLogContext(context: CallLogContext): CallLogContext
	{
		this.#startingCallLogContext = context;

		return context;
	}

	#endStartingCallLogContext(context: CallLogContext)
	{
		if (this.#startingCallLogContext === context)
		{
			this.#startingCallLogContext = null;
		}
	}

	#clearPromotedAdminTimeout()
	{
		if (this.promotedToAdminTimeout)
		{
			clearTimeout(this.promotedToAdminTimeout);
			this.promotedToAdminTimeout = null;
		}
	}

	#teardownCallUi()
	{
		this.floatingWindowService?.hide();
		this.floatingWindowService?.hideScreenShareWindow();
		this.layoutService?.endWebScreenShareSession();
		this.notificationService?.closeMutePopup();

		if (DesktopApi.isDesktop())
		{
			DesktopApi.closeWindow(DesktopApi.findWindow('callBackground'));
		}

		if (this.notificationService)
		{
			this.notificationService.allowMutePopup = true;
		}

		this.notificationService?.closeReconnectingBalloon();
		this.notificationService?.closeRemoteVideoMutedBalloon();

		this.messengerFacade.stopRepeatSound('dialtone');
		this.#stopIncomingRingtone();
	}

	#closeCallPopups()
	{
		this.#reactionsUiService.destroyPicker();

		if (this.callNotification)
		{
			this.callNotification.close();
		}

		if (this.participantsPermissionPopup)
		{
			this.participantsPermissionPopup.close();
		}

		if (this.invitePopup)
		{
			this.invitePopup.close();
		}
	}

	destroy()
	{
		CallLogContextRegistry.unregisterProvider(this.#provideCallLogContext);

		this.floatingWindowService?.destroy();
		this.floatingWindowService = null;

		if (this.resizeObserver)
		{
			this.resizeObserver.disconnect();
			this.resizeObserver = null;
		}

		this.callMultiBroadcastClient && this.callMultiBroadcastClient.destroy();
		this.#callTabNotifier.stop();

		Hardware.unsubscribe(Hardware.Events.onChangeMirroringVideo, this._onCallLocalCameraFlipHandler);
		Hardware.unsubscribe(Hardware.Events.onChangeMicrophonePermission, this.#onChangeMicrophonePermissionHandler);
		Hardware.unsubscribe(Hardware.Events.onChangeCameraPermission, this.#onChangeCameraPermission);
		Hardware.setProcessedVideoCarrierCheck(null);
		this.#backgroundPublication.detach();
		EventEmitter.unsubscribe(CALL_ALREADY_FINISHED_EVENT, this.#onCallAlreadyFinished);
		EventEmitter.unsubscribe('onLocalStorageSet', this.#onIncomingCallHandledStorageChange);
		EventEmitter.unsubscribe('onLocalStorageRemove', this.#onIncomingCallHandledStorageChange);
		document.removeEventListener('visibilitychange', this._onDocumentVisibilityChangeHandler);

		this.#clearPendingTimers();
	}

	#clearPendingTimers()
	{
		clearTimeout(this.hideIncomingCallTimeout);
		this.hideIncomingCallTimeout = 0;

		clearTimeout(this.incomingRingtoneStartTimeout);
		this.incomingRingtoneStartTimeout = null;

		clearTimeout(this.incomingRingtoneBroadcastReclaimTimeout);
		this.incomingRingtoneBroadcastReclaimTimeout = null;

		clearTimeout(this.callViewFloorRequestTimeout);
		this.callViewFloorRequestTimeout = null;

		this.#clearPromotedAdminTimeout();

		for (const timers of [
			this.ignoreIncomingNotificationTimeouts,
			this.ignoreDeclinedCallsTimeout,
			this.loopTimers,
		])
		{
			for (const timeoutId of Object.values(timers))
			{
				clearTimeout(timeoutId);
			}
		}

		this.ignoreIncomingNotificationTimeouts = {};
		this.ignoreDeclinedCallsTimeout = {};
		this.loopTimers = {};
	}

	log()
	{
		if (this.currentCall)
		{
			const arr = [Util.getCallIdentifier(this.currentCall)];

			CallEngine.log.apply(CallEngine, arr.concat(Array.prototype.slice.call(arguments)));
		}
		else
		{
			CallEngine.log.apply(CallEngine, arguments);
		}
	}

	getMaxActiveMicrophonesCount()
	{
		return 4;
	}

	_onCallToggleSubscribe(e) {
		if (this.currentCall && this.currentCall.provider === Provider.Bitrix)
		{
			this.currentCall.toggleRemoteParticipantVideo(e.participants, e.showVideo, true);
		}
	}

	_onChangeVideoQuality(event)
	{
		if (this.currentCall && this.currentCall.provider === Provider.Bitrix)
		{
			const params = {
				isCameraWasEnabledBeforeQualityChanged: event.isCameraWasEnabledBeforeQualityChanged,
				videoQuality: event.videoQuality,
				users: {
					userId: event.userId,
					otherUsers: this.currentCall.users,
				},
			};
			this.currentCall.setVideoQualityForStreams(params);
		}
	}

	_onCallUserClick(e)
	{
		Analytics.getInstance().onClickUser({
			...this.#getAnalyticsCallParams(),
			layout: Object.keys(ViewLayout).find((key) => ViewLayout[key] === e.layout),
		});
	}

	#onChangeMicrophonePermission(event)
	{
		const { state } = event.data;

		if (!this.currentCall)
		{
			return;
		}

		const shouldMute = shouldMuteMicrophoneOnPermissionChange({
			provider: this.currentCall.provider,
			permissionState: state,
			isFirefox: BX.browser.IsFirefox(),
		});

		// Firefox returns 'prompt' instead of 'denied' when permission is revoked
		const isPermissionBlocked = state === Hardware.CALL_HARDWARE_PERMISSIONS_STATE.DENIED
			|| (BX.browser.IsFirefox() && state === Hardware.CALL_HARDWARE_PERMISSIONS_STATE.PROMPT);

		MediaLog.write({
			event: MediaLogEvent.MicPermissionState,
			kind: MediaKind.Microphone,
			source: MediaSource.Permission,
			level: isPermissionBlocked ? MediaLogLevel.Warning : MediaLogLevel.Info,
			state,
			blocked: isPermissionBlocked,
			microphoneMuted: Hardware.isMicrophoneMuted,
			appliedLocally: shouldMute,
		});

		if (shouldMute)
		{
			// read before the mute: its listeners clear the system mute synchronously
			const wasMutedBySystem = this.currentCall.microphoneMutedBySystem;
			Hardware.setIsMicrophoneMuted({
				isMicrophoneMuted: true,
				trace: { source: MediaSource.Permission, reason: MediaReason.NoPermission },
			});
			// the system mute notification has already told the user the microphone does not work
			if (!wasMutedBySystem)
			{
				this.notificationService?.showNotification(Loc.getMessage('CALL_ERROR_MICROPHONE_STREAM_STOPPED'));
			}
		}
	}

	#onCallMicrophoneMutedBySystem = ({ muted }) => {
		this.viewPort?.setMicrophoneMutedBySystem(muted);

		if (muted)
		{
			this.notificationService?.showMicrophoneMutedBySystem();
		}
		else
		{
			this.notificationService?.closeMicrophoneMutedBySystem();
		}
	};

	#onCallMicrophoneSilent = () => {
		this.notificationService?.showNotification(Loc.getMessage('CALL_MICROPHONE_NO_SIGNAL'));
	};

	// the call does not react to it: the record is the only trace of the change
	#onChangeCameraPermission = (event) => {
		if (!this.currentCall)
		{
			return;
		}

		const { state } = event.data;

		MediaLog.write({
			event: MediaLogEvent.CameraPermissionChanged,
			kind: MediaKind.Camera,
			source: MediaSource.Permission,
			level: state === Hardware.CALL_HARDWARE_PERMISSIONS_STATE.DENIED ? MediaLogLevel.Warning : MediaLogLevel.Info,
			state,
			cameraOn: Hardware.isCameraOn,
		});
	};

	static FeatureState = FeatureState;
	static Events = Events;
	static ViewState = ViewState;
	static DocumentType = DocumentType;
}

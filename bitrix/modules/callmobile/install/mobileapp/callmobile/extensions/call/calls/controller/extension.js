jn.define('call/calls/controller', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const {
		Analytics,
		getRestrictAnalyticsEvent,
		DialogType,
		EventType,
		ConnectionType,
		CallError,
		WidgetLayerError,
		CallStatus,
	} = require('call/const');
	const { CallLayout } = require('call/calls/layout');
	const { PlainCall } = require('call/calls/plain');
	const { PlainCallJwt } = require('call/calls/plain-jwt');
	const { BitrixCallJwt } = require('call/calls/bitrix-jwt');
	const { CallMenu } = require('call/calls/menu');
	const { DeviceAccessError, CallJoinedElseWhereError, CallStub } = require('call/calls/engine');
	const { stuckCallFinishTracker } = require('call/calls/stuck-call-finish-tracker');
	const { Ringtone } = require('call/calls/ringtone');
	const { isRoomClosedError } = require('src/is-room-closed-error');
	const { CallSettingsManager } = require('call/settings-manager');
	const {
		isSyncOnly,
		getSyncOnlyStart,
		watchSyncRoomLink,
		requestSyncOnly,
		requestSyncOnlyOnEvent,
		SYNC_AVAILABILITY_CHANGED_EVENT,
	} = require('call/sync-only');
	const { ReactionService } = require('call/calls/reaction-service');
	const { ReactionPicker } = require('call/calls/reaction-picker');
	const { MonitoringCollector, MonitoringLogsCollector, LOG_LEVEL } = require('call/calls/monitoring');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { Theme } = require('im/lib/theme');
	const { Icon } = require('assets/icons');
	const { Loc } = require('loc');
	const { Tourist } = require('tourist');
	const { QoSConfig } = require('call/calls/qos/config');
	const { QoSCollector } = require('call/calls/qos/collector');
	const { normaliseNativeStats } = require('call/calls/qos/native-stats-normalizer');
	const { diagnose: qosDiagnose } = require('call/calls/qos/local-diagnostic');
	const { QoSResolver } = require('call/calls/qos/resolver');
	const { QoSLogger } = require('call/calls/qos/logger');
	const { PerfPoint } = require('debug/prism');
	const {
		mapSelectedEntityToUserIds,
		getMissingInvitedUsers,
		DialingUserDataSource,
		resolveDialingUserDataSource,
	} = require('call/calls/controller/invite-mapping');
	const { buildErrorToastParams } = require('call/calls/controller/error-toast-params');
	const { getMuteAllConfirmationMessageId } = require('call/calls/controller/mute-all-confirmation');
	const { createModerationTransportProbe } = require('call/calls/controller/moderation-transport-probe');
	const {
		getConnectionErrorStatus,
		resolveFailureCode,
		FailureCode,
	} = require('call/calls/controller/connection-error-status');
	const { buildCallIdParam } = require('call/calls/controller/call-id-analytics-param');
	const { buildEmptyCallTokenParam } = require('call/calls/controller/empty-call-token-analytics-param');
	const deviceConnection = require('device/connection');

	/**
	 * A start/join failure that is a real transport failure of /v2/join, not a product refusal
	 * or a local error from elsewhere in the promise chain.
	 *
	 * The only source of truth is the `isTransportError` marker the transport boundary
	 * (getCallConnectionData) stamps on a reject when — and only when — no server response arrived
	 * (xhr.status === 0: onerror / ontimeout / no-activity). A non-2xx status or an unparseable body
	 * is a real infrastructural answer and is left unmarked, so it keeps its `error_` code. Nothing is
	 * inferred from the Error class here either, so a TypeError from openCallView/bindViewEvents/media —
	 * which the same catch also covers — stays a product/domain outcome.
	 *
	 * @param {*} error the rejected value the failure handler caught
	 * @returns {boolean}
	 */
	const isTransportFailure = (error) => typeof error === 'object' && error !== null && error.isTransportError === true;

	/**
	 * Codes of a start / join / answer failure an offline device produces out of its own
	 * connectivity rather than out of a failure of the balancer. The set mirrors the web gate
	 * (`Util.isOfflineJoinFailure`): a request that got no answer, and a call token the server was
	 * never asked for — `TokenManager.getToken` swallows the failed load and answers with nothing,
	 * so offline the entry ends on the empty token before any request is made. The third web code,
	 * its own join timeout, has no counterpart here: the mobile client has no such timeout.
	 */
	const OFFLINE_NETWORK_FAILURE_CODES = Object.freeze([FailureCode.failedRequest, CallError.emptyCallToken]);

	/**
	 * True only for a network failure of a start/join/answer on a confirmed-offline device. Such an
	 * outcome is reclassified off the connection-errors dashboard; an online or unknown status
	 * (including old app versions without the native connection API) keeps `error_`.
	 *
	 * Read off the resolved failure code, not off the transport marker: one cause reaches the
	 * handler in two shapes — a request that failed on the wire and a token that never arrived —
	 * and only the first one carries a marker. Marking the second one transport instead would be
	 * untrue: no request was ever sent.
	 *
	 * @param {string} failureCode the code the failure is reported under
	 * @returns {boolean}
	 */
	const isOfflineNetworkFailure = (failureCode) => {
		// The native status method is absent on old app versions (< API 52); guard it so the
		// wrapper is never asked and the outcome stays the original error_.
		return OFFLINE_NETWORK_FAILURE_CODES.includes(failureCode)
			&& typeof device?.getConnectionStatus === 'function'
			&& typeof deviceConnection?.isOffline === 'function'
			&& deviceConnection.isOffline();
	};

	/**
	 * Plays a call sound without letting a native player failure break the start/join chain.
	 * The failure is logged to the local console only: callEngine.log would send it to the server.
	 *
	 * @param {string} soundId
	 * @param {...*} args
	 */
	const playCallSound = (soundId, ...args) => {
		try
		{
			media.audioPlayer().playSound(soundId, ...args);
		}
		catch (error)
		{
			CallUtil.error(`CallController: failed to play sound ${soundId}`, error);
		}
	};

	const pathToExtension = `${currentDomain}/bitrix/mobileapp/callmobile/extensions/call/calls/controller/`;
	const AUDIO_DEVICE = Object.freeze({
		BLUETOOTH: 'bluetooth',
		WIRED: 'wired',
		RECEIVER: 'receiver',
		SPEAKER: 'speaker',
		NONE: 'none',
	});

	const DEFAULT_DEVICE = AUDIO_DEVICE.SPEAKER;

	const CAMERA_BUTTON_CLICK_THROTTLE_DELAY = 500;
	const ANSWER_CONNECTION_TIMEOUT_MS = 8000;
	// How long a locally-declined call is remembered to suppress redial re-show /
	// re-registration. Backstop only — the mark is normally cleared on Call::finish.
	const DECLINED_CALL_MARK_TTL = 180000;
	// Bounded retry for the one-shot ringing-device registration: a repeated incoming
	// returns early (currentCall set), so a transient failure needs its own retry.
	const REGISTER_RINGING_DEVICE_MAX_ATTEMPTS = 3;
	const REGISTER_RINGING_DEVICE_RETRY_DELAY_MS = 2000;
	// Best-effort settle window before checking whether every invited user made it into
	// the call composition (SC-003 "not everyone was added" hint).
	const INVITE_RECONCILE_DELAY_MS = 4000;

	const IS_ANDROID = device.platform === 'android';
	const IS_IOS = device.platform === 'iOS';

	const LARGE_CALL_ERROR = 'largeCallsRejection';

	const getFailureFacts = (error) => ({
		isTransportError: isTransportFailure(error),
		hasServerResponse: typeof error?.xhr?.status === 'number' && error.xhr.status > 0,
		isLargeCallRefusal: error === LARGE_CALL_ERROR,
		rejectionText: typeof error === 'string' ? error : '',
		errorMessage: typeof error?.message === 'string' ? error.message : '',
	});

	/**
	 * An empty call token whose load got no server response even after the retries of the token
	 * manager. The code stays EMPTY_CALL_TOKEN for analytics; only the user is told it is the network.
	 *
	 * @param {string} failureCode the code the failure is reported under
	 * @param {*} error the rejected value the failure handler caught
	 * @returns {boolean}
	 */
	const isTokenNetworkFailure = (failureCode, error) => failureCode === CallError.emptyCallToken
		&& error?.isTokenNetworkFailure === true;

	/**
	 * Toast text of a start, join or answer failure that has no toast of its own. A failure with no
	 * server answer, of /v2/join or of the call token, is a network problem the user can act on; any other
	 * one names the code the failure is reported to analytics under, so a screenshot matches the dashboard
	 * and never reads `undefined`.
	 *
	 * @param {*} errorCode the code the failure handler settled on
	 * @param {*} error the rejected value the failure handler caught
	 * @returns {string}
	 */
	const getFailureToastMessage = (errorCode, error) => {
		const failureCode = resolveFailureCode(errorCode, getFailureFacts(error));
		if (failureCode === FailureCode.failedRequest || isTokenNetworkFailure(failureCode, error))
		{
			return BX.message('MOBILE_CALL_CONNECT_NETWORK_ERROR');
		}

		return BX.message('MOBILE_CALL_INTERNAL_ERROR').replace('#ERROR_CODE#', String(failureCode));
	};

	/**
	 * What a failed join leaves in the call log. A transport reject wraps the Error together with
	 * the xhr, so the cause is unwrapped before its name and message are read.
	 *
	 * @param {string} failureCode the code the failure is reported to analytics under
	 * @param {*} error the rejected value the failure handler caught
	 * @returns {object}
	 */
	const describeJoinFailure = (failureCode, error) => {
		const cause = error?.error instanceof Error ? error.error : error;

		return {
			code: failureCode,
			name: cause?.name,
			message: cause?.message,
			isTransportError: isTransportFailure(error),
			isTokenNetworkFailure: isTokenNetworkFailure(failureCode, error),
			xhrStatus: error?.xhr?.status,
		};
	};

	// Moderation analytics `event` values, keyed by target scope and media type. Values mirror
	// the web canon (call.lib.analytics) 1-to-1; note the web spelling asymmetry —
	// `user_camera_off` (singular) vs `all_cameras_off` (plural).
	const MODERATION_ANALYTICS_EVENT = Object.freeze({
		participant: Object.freeze({
			mic: Analytics.AnalyticsEvent.userMicOff,
			cam: Analytics.AnalyticsEvent.userCameraOff,
			screenshare: Analytics.AnalyticsEvent.userScreenshareOff,
		}),
		all: Object.freeze({
			mic: Analytics.AnalyticsEvent.allMicOff,
			cam: Analytics.AnalyticsEvent.allCamerasOff,
			screenshare: Analytics.AnalyticsEvent.allScreenshareOff,
		}),
	});

	/**
	 * The native Sync module is optional: an app may lack it, and an old one lacks `setHostBusy`.
	 * Such a module never counts as a Sync call, so the old calls keep working as before.
	 *
	 * @returns {boolean}
	 */
	function isSyncCallActive()
	{
		try
		{
			const sync = require('native/syncconnector')?.sync;

			return typeof sync?.setHostBusy === 'function' && sync.isCallActive === true;
		}
		catch
		{
			CallUtil.error('[CallController] native/syncconnector: isCallActive read failed');

			return false;
		}
	}

	/**
	 * Without the native Sync module the background part of Sync writes no record of its availability, so the mode
	 * of Sync only never comes up in such an app.
	 *
	 * @returns {boolean}
	 */
	function hasNativeSync()
	{
		try
		{
			return Boolean(require('native/syncconnector')?.sync);
		}
		catch
		{
			CallUtil.error('[CallController] native/syncconnector: read failed');

			return false;
		}
	}

	/**
	 * While the app holds a call of its own, the native Sync module refuses an incoming Sync call.
	 *
	 * @param {string} source
	 * @param {boolean} busy
	 */
	function setSyncHostBusy(source, busy)
	{
		try
		{
			const sync = require('native/syncconnector')?.sync;
			if (typeof sync?.setHostBusy === 'function')
			{
				sync.setHostBusy({ source, busy });
			}
		}
		catch
		{
			CallUtil.error('[CallController] native/syncconnector: setHostBusy failed');
		}
	}

	class CallController
	{
		constructor()
		{
			this.callView = null;
			this.callViewPromise = null;

			this.rootWidget = null;
			this.widgetLayerTeardownPending = false;
			this.widgetLayerQueue = Promise.resolve();

			this.startCallPromise = null;
			this.localVideoPromise = null;
			this.localVideoStream = null;
			this.localVideoRequired = true;
			this.bitrixCall = null;

			this.callProvider = null;
			this.reactionService = null;

			let callView = null;
			let joinInProgress = false;
			let startCallPromise = null;
			const reportSyncHostBusy = () => {
				const busy = callView || this.currentCall || joinInProgress || startCallPromise;
				setSyncHostBusy('call', Boolean(busy));
			};
			this._currentCall = null;
			Object.defineProperty(this, 'currentCall', {
				get: () => this._currentCall,
				set: (call) => {
					if (this._currentCall != call)
					{
						BX.postComponentEvent('CallEvents::hasActiveCall', [!!call], 'communication');
						window.callEngine?.setHasActiveCall?.(!!call);

						// ERR-005: the availability gate of the management surface depends on whether this
						// call can deliver moderation commands at all. The capability belongs to the
						// native call object, which is created later than the call, so the gate gets a
						// probe to ask at call time rather than a value captured here. Cleared with the
						// call; providers without moderation support answer false.
						CallSettingsManager.moderationTransportProbe = createModerationTransportProbe(call);

						this._currentCall = call;
						reportSyncHostBusy();
					}
				},
			});
			Object.defineProperty(this, 'callView', {
				get: () => callView,
				set: (value) => {
					callView = value;
					reportSyncHostBusy();
				},
			});
			Object.defineProperty(this, 'joinInProgress', {
				get: () => joinInProgress,
				set: (value) => {
					joinInProgress = value;
					reportSyncHostBusy();
				},
			});
			Object.defineProperty(this, 'startCallPromise', {
				get: () => startCallPromise,
				set: (value) => {
					startCallPromise = value;
					reportSyncHostBusy();
				},
			});
			this.childCall = null;
			this.callStartTime = null;
			this.callTimerInterval = null;
			this.indicatorShown = false;
			this.interruptedTelephonyCallId = null;
			this.callWithLegacyMobile = false;
			this.nativeCall = null;
			this.chatCounter = 0;
			this.monitoringCollector = null;
			this.monitoringLogsCollector = null;

			this.callInviteTime = null;
			this.callDeclineTimeout = 35000;
			this.answerConnectionTimeout = null;
			this.inviteReconcileTimeout = null;
			this.poorConnectionWarningShown = false;
			// Moderation error-handling (SC-008): while the call is reconnecting a fire-and-forget
			// moderation command would be lost silently, so actions attempted in this window surface
			// a retry toast (ERR-002) instead of pretending to have applied.
			this.isReconnecting = false;

			this.ignoreJoinAnalyticsEvent = false;
			this.ignoreLeaveAnalyticsEvent = false;

			this.onCallUserInvitedHandler = this.onCallUserInvited.bind(this);
			this.onCallUserJoinedHandler = this.onCallUserJoined.bind(this);
			this.onCallUsersJoinedHandler = this.onCallUsersJoined.bind(this);
			this.onCallUserStateChangedHandler = this.onCallUserStateChanged.bind(this);
			this.onCallUserMicrophoneStateHandler = this.onCallUserMicrophoneState.bind(this);
			this.onCallUserScreenStateHandler = this.onCallUserScreenState.bind(this);
			this.onCallUserVideoPausedHandler = this.onCallUserVideoPaused.bind(this);
			this.onCallUserCameraStateHandler = this.onCallUserCameraState.bind(this);
			this.onCallUsersLimitExceededHandler = this.onCallUsersLimitExceeded.bind(this);
			this.onCallUserVoiceStartedHandler = this.onCallUserVoiceStarted.bind(this);
			this.onCallUserVoiceStoppedHandler = this.onCallUserVoiceStopped.bind(this);
			this.onCallUserFloorRequestHandler = this.onCallUserFloorRequest.bind(this);
			this.onCallUserEmotionHandler = this.onCallUserEmotion.bind(this);
			this.onCallUserReactionHandler = this.onCallUserReaction.bind(this);
			this.onReactionButtonClickHandler = this.onReactionButtonClick.bind(this);
			this.onReactionSelectedHandler = this.onReactionSelected.bind(this);
			this.onCallLocalMediaReceivedHandler = this.onCallLocalMediaReceived.bind(this);
			this.onCallLocalMediaStoppedHandler = this.onCallLocalMediaStopped.bind(this);
			this.onCallCallFailureHandler = this.onCallCallFailure.bind(this);
			this.onCallStreamReceivedHandler = this.onCallStreamReceived.bind(this);
			this.onCallStreamRemovedHandler = this.onCallStreamRemoved.bind(this);
			this.onCallJoinHandler = this.onCallJoin.bind(this);
			this.onCallLeaveHandler = this.onCallLeave.bind(this);
			this.onCallDestroyHandler = this.onCallDestroy.bind(this);
			this.onCallHangupHandler = this.onCallHangup.bind(this);
			this.onChildCallFirstStreamHandler = this.onChildCallFirstStream.bind(this);
			this.onCallTimeoutHandler = this.onCallTimeout.bind(this);
			this.onCallReconnectedHandler = this.onCallReconnected.bind(this);
			this.onCallReconnectingHandler = this.onCallReconnecting.bind(this);
			this.onUpdateCallCopilotStateHandler = this.onUpdateCallCopilotState.bind(this);
			this.onRecorderStatusChangedHandler = this.onRecorderStatusChanged.bind(this);
			this.onChatUsersCountUpdateHandler = this.onChatUsersCountUpdate.bind(this);
			this.onAllParticipantsVideoMutedHandler = this.onAllParticipantsVideoMuted.bind(this);
			this.onAllParticipantsAudioMutedHandler = this.onAllParticipantsAudioMuted.bind(this);
			this.onAllParticipantsScreenshareMutedHandler = this.onAllParticipantsScreenshareMuted.bind(this);

			this.onParticipantAudioMutedHandler = this.onParticipantAudioMuted.bind(this);
			this.onParticipantVideoMutedHandler = this.onParticipantVideoMuted.bind(this);
			this.onParticipantScreenshareMutedHandler = this.onParticipantScreenshareMuted.bind(this);

			this.onUserPermissionsChangedHandler = this.onUserPermissionsChanged.bind(this);
			this.onRoomSettingsChangedHandler = this.onRoomSettingsChanged.bind(this);
			this.onCallConnectedHandler = this.onCallConnected.bind(this);

			this.onActiveCallNotificationSwitchMicrophoneStatusPressHandler = this.onActiveCallNotificationSwitchMicrophoneStatusPress.bind(this);
			this.onActiveCallNotificationHangupButtonPressHandler = this.onActiveCallNotificationHangupButtonPress.bind(this);

			this.onMicButtonClickHandler = this.onMicButtonClick.bind(this);
			this.onFloorRequestButtonClickHandler = this.onFloorRequestButtonClick.bind(this);
			this.onAllowSpeakPermissionButtonClickHandler = this.onAllowSpeakPermissionButtonClick.bind(this);
			this.onCameraButtonClickHandler = CallUtil.throttle(
				this.onCameraButtonClick.bind(this),
				CAMERA_BUTTON_CLICK_THROTTLE_DELAY,
				this,
				{
					onStart: () => this.callView?.setState({ cameraBlocked: true }),
					onEnd: () => this.callView?.setState({ cameraBlocked: false }),
				}
			);
			this.onReplaceCameraClickHandler = this.onReplaceCameraClick.bind(this);
			this.onChatButtonClickHandler = this.onChatButtonClick.bind(this);
			this.onPrivateChatButtonClickHandler = this.onPrivateChatButtonClick.bind(this);
			this.onAnswerButtonClickHandler = this.onAnswerButtonClick.bind(this);
			this.onHangupButtonClickHandler = this.onHangupButtonClick.bind(this);
			this.onFinishForAllButtonClickHandler = this.onFinishForAllButtonClick.bind(this);
			this.onDeclineButtonClickHandler = this.onDeclineButtonClick.bind(this);
			this.onSetCentralUserHandler = this.onSetCentralUser.bind(this);
			this.onSelectAudioDeviceHandler = this.onSelectAudioDevice.bind(this);
			this.onToggleSubscriptionRemoteVideoHandler = this.onToggleSubscriptionRemoteVideo.bind(this);
			this.onChangeStateCopilotHandler = this.onChangeStateCopilot.bind(this);
			this.onCallLayoutMountedHandler = this.onCallLayoutMounted.bind(this);
			this.onRecordStateHandler = this.onRecordState.bind(this);
			this.onCallControlUpdateRequiredHandler = this.onCallControlUpdateRequired.bind(this);
			this.onAddParticipantButtonClickHandler = this.onAddParticipantButtonClick.bind(this);

			this.onNativeCallAnsweredHandler = this.onNativeCallAnswered.bind(this);
			this.onNativeCallEndedHandler = this.onNativeCallEnded.bind(this);
			this.onNativeCallMutedHandler = this.onNativeCallMuted.bind(this);
			this.onNativeCallVideoIntentHandler = this.onNativeCallVideoIntent.bind(this);

			this.onSwitchConnectionTypeHandler = this.onSwitchConnectionType.bind(this);

			this._nativeAnsweredAction = null;
			this.ignoreNativeCallAnswer = false;

			this.answeredElsewhereCalls = new Set();
			// Calls declined locally on this device. A redial can re-fire Call::incoming
			// for the whole configurable invite period, so a mark blocks re-showing and
			// re-registering an already-declined call (which would otherwise resurrect
			// this device in the ringing registry and break device-scoped decline).
			this.declinedCalls = new Set();
			this.alreadyFinishedShownUuids = new Set();
			this.pendingJoin = null;

			this.onProximitySensorDebounced = CallUtil.debounce(this.onProximitySensor.bind(this), 500);

			this.guestIdentifiedSubscribed = false;

			// QoS instances are created only when the feature is supported on this client
			// (feature flag + capability gate, QoSConfig.isSupported()). On unsupported
			// clients they stay null and no QoS code path runs — polling, diagnostics and
			// UI all early-return on isSupported(), so nothing dereferences them.
			const qosSupported = QoSConfig.isSupported();

			// QoS Phase 1: delta collector instance; one per call session.
			// Resets on each new call start (see onCallJoin / clearEverything).
			this._qosCollector = qosSupported ? new QoSCollector() : null;

			// QoS Phase 3: worst-of resolver for the local participant's own antenna.
			// Receives server QoSState updates via onQoSStateChanged (for own userId)
			// and local diagnostic results on each stats tick.
			this._qosResolver = qosSupported ? new QoSResolver() : null;

			// setInterval handle for native stats polling. Null when not running.
			// Started in _startQoSStatsPolling() on local join, stopped in _stopQoSStatsPolling()
			// on clearEverything(). Resets automatically between call sessions.
			this._qosStatsPollingInterval = null;

			// Bound handler for BX.Call.Event.onQoSStateChanged (TPL-01).
			this.onQoSStateChangedHandler = this.onQoSStateChanged.bind(this);

			// A flag raised by a previous JS context of the component must not outlive it.
			setSyncHostBusy('call', false);

			this.init();

			this.isAppPaused = false;
			this.canProximitySensorBeEnabled = false;

			this.lastCalledChangeSettingsUserName = Loc.getMessage('CALLMOBILE_DEFAULT_NAME_OF_MODERATOR');
			this.lastCalledChangeSettingsUserGender = 'M';
		}

		init()
		{
			// The facade knows nothing about the call, so the predicate is its only channel to the call
			// state; it is asked before every round of the sound. answerCurrentCall() marks the call
			// answered without yielding control, so the ringtone can never outlive the microphone capture.
			this.ringtone = new Ringtone({
				canPlay: () => Boolean(this.currentCall) && !this.callAnswered,
			});

			// Not awaited: prepare() never rejects, and a preparation that failed only means the
			// ringtone keeps the legacy sound.
			this.ringtone.prepare();

			// The entry of Sync of this JS context: while the portal turns the outgoing calls over to Sync, a new
			// call goes there instead of the previous one (see resolveSyncOnlyStart). Without the native module
			// every start would ask the portal for the entry in vain.
			if (hasNativeSync())
			{
				void requestSyncOnly();
			}
			BX.addCustomEvent(SYNC_AVAILABILITY_CHANGED_EVENT, () => {
				void requestSyncOnlyOnEvent();
			});

			// init outgoing call (from chat)
			BX.addCustomEvent('onCallInvite', this.onCallInvite.bind(this));
			// new incoming call (from CallEngine)
			BX.addCustomEvent('CallEvents::incomingCall', this.onIncomingCall.bind(this));
			BX.addCustomEvent('onPullEvent-call', this.onPullSelfAnswerElsewhere.bind(this));
			BX.addCustomEvent('onPullEvent-call', this.onPullCallFinished.bind(this));
			BX.addCustomEvent(EventType.callMobile.chatUserChanged, this.onChatUserChanged.bind(this));

			// try join existing call (from chat)
			BX.addCustomEvent('CallEvents::joinCall', this.onJoinCall.bind(this));

			BX.addCustomEvent('onAppActive', this.onAppActive.bind(this));
			BX.addCustomEvent('onAppPaused', this.onAppPaused.bind(this));
			BX.addCustomEvent('ImRecent::counter::messages', this.onImMessagesCounter.bind(this));
			BX.addCustomEvent(EventType.imMobile.setCurrentUser, this.onSetCurrentUser.bind(this));

			if (!this.guestIdentifiedSubscribed)
			{
				BX.addCustomEvent(EventType.imMobile.guestIdentified, this.onGuestIdentified.bind(this));
				this.guestIdentifiedSubscribed = true;
			}

			BX.PULL.subscribe({
				type: 'server',
				moduleId: 'im',
				command: 'callUserNameUpdate',
				callback: this.onCallUserNameUpdate.bind(this),
			});

			device.on('proximityChanged', this.onProximitySensorDebounced);
		}

		/**
		 * Type of the call in progress, or null when there is none.
		 *
		 * Null, not an empty string: AnalyticsEvent drops a nil field, so an event without a call
		 * goes without `type` instead of reaching the dashboard as an empty one. Callers that know
		 * the type of an attempt that never became a call pass it explicitly.
		 *
		 * @return {String|null}
		 */
		getCallType()
		{
			if (!this.currentCall)
			{
				return null;
			}

			const isVideoconf = this.currentCall.associatedEntity.type === 'chat'
				&& this.currentCall.associatedEntity.advanced['chatType'] === 'videoconf'
			;
			const callType = this.callProvider === BX.Call.Provider.Plain
				? Analytics.AnalyticsType.private
				: Analytics.AnalyticsType.group
			;

			return isVideoconf ? Analytics.AnalyticsType.videoconf : callType;
		}

		/**
		 * Type of a call that does not exist yet.
		 *
		 * `currentCall` is assigned only once the engine has answered, so on the failure paths of
		 * start and join it is still empty. The provider chosen for the attempt and the chat data
		 * it was started with are known from the very beginning and say the same thing about the
		 * type, which is where the web takes it from as well.
		 *
		 * @param {String} provider provider of the attempt
		 * @param {Object} [associatedEntityData] chat data of the attempt: dialog data (`type`)
		 *   or the associated entity of a call (`advanced.chatType`)
		 * @return {String}
		 */
		getAttemptCallType(provider, associatedEntityData = null)
		{
			const isVideoconf = associatedEntityData?.type === 'videoconf'
				|| associatedEntityData?.advanced?.chatType === 'videoconf'
			;

			if (isVideoconf)
			{
				return Analytics.AnalyticsType.videoconf;
			}

			return provider === BX.Call.Provider.Plain
				? Analytics.AnalyticsType.private
				: Analytics.AnalyticsType.group
			;
		}

		getAssociatedEntityType()
		{
			if (!this.currentCall || !this.currentCall?.associatedEntity?.advanced)
			{
				return '';
			}

			return this.currentCall.associatedEntity.advanced.chatType;
		}

		getAssociatedEntityId()
		{
			if (!this.currentCall)
			{
				return '';
			}

			return this.currentCall.associatedEntity.advanced.entityId;
		}

		_getCallIdentifier(call)
		{
			if (!call)
			{
				return null;
			}

			const callIdentifier = CallUtil.isLegacyCall(call.provider) ? call.id : call.uuid;

			return callIdentifier || 0;
		}

		sendStartCallAnalytics()
		{
			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.startCall)
				.setType(this.getCallType())
				.setStatus(Analytics.AnalyticsStatus.success)
				.setP1(
					this.currentCall.isVideoEnabled()
						? Analytics.AnalyticsEvent.cameraOn
						: Analytics.AnalyticsEvent.cameraOff,
				)
				.setP2(`chatUserCount_${this.currentCall.associatedEntity?.userCounter}`)
				.setP3(
					this.currentCall?.isCopilotActive
						? Analytics.AnalyticsAIStatus.aiOn
						: Analytics.AnalyticsAIStatus.aiOff,
				)
				.setP4(
					this.isVpnACtive()
						? Analytics.AnalyticsVpnStatus.vpnOn
						: Analytics.AnalyticsVpnStatus.vpnOff
				)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
			;

			if (this.getAssociatedEntityType() === DialogType.collab)
			{
				const collabId = this.getAssociatedEntityId();
				const analyticsCollab = new AnalyticsEvent()
					.setTool(Analytics.AnalyticsTool.im)
					.setCategory(Analytics.AnalyticsCategory.collabCall)
					.setEvent(Analytics.AnalyticsEvent.startCallCollab)
					.setType(this.getCallType())
					.setStatus(Analytics.AnalyticsStatus.success)
					.setP4(`collabId_${collabId}`)
					.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
				;

				analyticsCollab.send();
			}

			analytics.send();
		}

		/**
		 * `p3` of a start or join failure event. An empty call token sends why the token load came back
		 * empty, the way the web sends the text of a failure; every other failure keeps the AI status.
		 *
		 * @param {*} errorCode
		 * @param {boolean} isRoomClosed
		 * @param {*} errorMessage
		 * @returns {string}
		 */
		getErrorAnalyticsP3(errorCode, isRoomClosed, errorMessage)
		{
			if (errorCode === CallError.emptyCallToken && !isRoomClosed)
			{
				return buildEmptyCallTokenParam(errorMessage);
			}

			return this.currentCall?.isCopilotActive
				? Analytics.AnalyticsAIStatus.aiOn
				: Analytics.AnalyticsAIStatus.aiOff;
		}

		/**
		 * @param {*} errorCode
		 * @param {boolean} [isRoomClosed]
		 * @param {String|null} [callType] type of the attempt; the failure paths know it from the
		 *   provider they chose, while `currentCall` is usually not assigned yet
		 * @param {boolean} [isOffline] client is confirmed offline on a network failure
		 * @param {*} [errorMessage] text of the failure; only an empty call token reports it
		 */
		sendStartCallErrorAnalytics(
			errorCode,
			isRoomClosed = false,
			callType = null,
			isOffline = false,
			errorMessage = null,
		)
		{
			// A network failure while the client is confirmed offline is the user's own connectivity, not a
			// server/infra error: it is not reported to analytics at all, so it never reaches the dashboard.
			if (isOffline)
			{
				return;
			}

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.startCall)
				.setType(callType ?? this.getCallType())
				.setStatus(getConnectionErrorStatus(errorCode, isRoomClosed))
				.setP3(this.getErrorAnalyticsP3(errorCode, isRoomClosed, errorMessage))
				.setP4(
					this.isVpnACtive()
						? Analytics.AnalyticsVpnStatus.vpnOn
						: Analytics.AnalyticsVpnStatus.vpnOff
				)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
			;

			analytics.send();
		}

		sendJoinCallAnalytics(status, mediaParams, section, element)
		{
			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.connect)
				.setType(this.getCallType())
				.setStatus(status)
				.setP3(this.getAnalyticsUserType())
				.setP4(
					this.isVpnACtive()
						? Analytics.AnalyticsVpnStatus.vpnOn
						: Analytics.AnalyticsVpnStatus.vpnOff
				)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
			;

			if (mediaParams)
			{
				analytics.setP1(
					mediaParams.video
						? Analytics.AnalyticsEvent.cameraOn
						: Analytics.AnalyticsEvent.cameraOff,
				);

				analytics.setP2(
					mediaParams.audio
						? Analytics.AnalyticsEvent.micOff
						: Analytics.AnalyticsEvent.micOn,
				);
			}

			if (section)
			{
				analytics.setSection(section);
			}

			if (element)
			{
				analytics.setElement(element);
			}

			if (this.getAssociatedEntityType() === DialogType.collab)
			{
				const collabId = this.getAssociatedEntityId();
				const analyticsCollab = new AnalyticsEvent()
					.setTool(Analytics.AnalyticsTool.im)
					.setCategory(Analytics.AnalyticsCategory.collabCall)
					.setEvent(Analytics.AnalyticsEvent.connectCallCollab)
					.setType(this.getCallType())
					.setStatus(status)
					.setP4(`collabId_${collabId}`)
					.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
				;

				analyticsCollab.send();
			}

			analytics.send();
		}

		/**
		 * @param {*} errorCode
		 * @param {String|number|null} callId identifier of the call the user tried to join
		 * @param {boolean} [isRoomClosed]
		 * @param {String|null} [callType] type of the attempt; the failure paths know it from the
		 *   provider they chose, while `currentCall` is usually not assigned yet
		 * @param {boolean} [isOffline] client is confirmed offline on a network failure
		 * @param {*} [errorMessage] text of the failure; only an empty call token reports it
		 */
		sendJoinCallErrorAnalytics(
			errorCode,
			callId,
			isRoomClosed = false,
			callType = null,
			isOffline = false,
			errorMessage = null,
		)
		{
			// A network failure while the client is confirmed offline is the user's own connectivity, not a
			// server/infra error: it is not reported to analytics at all, so it never reaches the dashboard.
			if (isOffline)
			{
				return;
			}

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.connect)
				.setType(callType ?? this.getCallType())
				.setStatus(getConnectionErrorStatus(errorCode, isRoomClosed))
				.setP3(this.getErrorAnalyticsP3(errorCode, isRoomClosed, errorMessage))
				.setP4(
					this.isVpnACtive()
						? Analytics.AnalyticsVpnStatus.vpnOn
						: Analytics.AnalyticsVpnStatus.vpnOff
				)
				.setP5(buildCallIdParam(callId))
			;

			analytics.send();
		}

		sendStartCopilotRecordAnalytics({ errorCode = null, isAutostart = false } = {})
		{
			const errorCodes = {
				AI_UNAVAILABLE_ERROR: Analytics.AnalyticsStatus.errorB24,
				AI_SETTINGS_ERROR: Analytics.AnalyticsStatus.errorB24,
				AI_AGREEMENT_ERROR: Analytics.AnalyticsStatus.errorAgreement,
				AI_NOT_ENOUGH_BAAS_ERROR: Analytics.AnalyticsStatus.errorLimitBaas,
			};

			// own properties only: a server code like 'constructor' would otherwise resolve to an inherited member
			const isKnownCode = errorCode !== null
				&& Object.prototype.hasOwnProperty.call(errorCodes, errorCode);
			let status = Analytics.AnalyticsStatus.success;

			if (errorCode)
			{
				status = isKnownCode ? errorCodes[errorCode] : Analytics.AnalyticsStatus.errorB24;
			}

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.ai)
				.setCategory(Analytics.AnalyticsCategory.callsOperations)
				.setEvent(Analytics.AnalyticsEvent.aiRecordStart)
				.setType(this.getCallType())
				.setStatus(status)
				.setSection(Analytics.AnalyticsSection.callFollowup)
				.setP1(isAutostart ? 'launchType_auto' : 'launchType_manual')
				.setP2(`chatUserCount_${this.currentCall?.associatedEntity?.userCounter ?? null}`)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
			;

			const userCount = this.currentCall ? this.getActiveCallUsers().length : 0;
			if (userCount)
			{
				analytics.setP3(userCount + 1);
			}

			analytics.send();
		}

		// region moderation orchestration (P5.T1)

		// Orchestrators for moderator actions. UI surfaces (participant popup — P5.T2,
		// "Manage" tab — P5.T3) call these on the controller singleton; the controller only
		// gates by role visibility (CCallUtil, a secondary UI guard — the media server is the
		// authority) and forwards to the provider send-methods (payload + transport live in
		// bitrix-jwt — P4). The receive branch (forced application of others' commands) is untouched.

		/**
		 * Mute one participant's microphone / camera / screenshare (act `mute_others`).
		 *
		 * @param {number|string} userId target participant
		 * @param {string} mediaType one of mic | cam | screenshare
		 */
		turnOffParticipantStream(userId, mediaType)
		{
			if (!userId || !mediaType || !CallUtil.canControlChangeSettings())
			{
				return;
			}

			// ERR-001: the participant left the call between opening the popup and this tap. The
			// action is inapplicable — notify non-blockingly and reconcile the list so the stale row
			// disappears (AC-029/AC-031).
			if (!this.#isParticipantInCall(userId))
			{
				this.__createErrorControlToast(BX.message('MOBILE_CALL_MODERATION_PARTICIPANT_LEFT'));
				this.callView?.refreshParticipantsListView?.();

				return;
			}

			if (!this.#dispatchModerationCommand('turnOffParticipantStream', { mediaType, userId }))
			{
				this.#showModerationRetryToast(() => this.turnOffParticipantStream(userId, mediaType));

				return;
			}

			this.sendModerationAnalytics(MODERATION_ANALYTICS_EVENT.participant[mediaType]);
		}

		/**
		 * One-shot "mute everyone" for a media type (act `mute_others`). The initiator is not
		 * affected — parity is guaranteed by the receive-side self-filter (AC-023), so the client
		 * simply does not mute itself.
		 *
		 * @param {string} mediaType one of mic | cam | screenshare
		 */
		turnOffAllParticipansStream(mediaType)
		{
			if (!mediaType || !CallUtil.canControlChangeSettings())
			{
				return;
			}

			if (!this.#dispatchModerationCommand('turnOffAllParticipansStream', { mediaType }))
			{
				this.#showModerationRetryToast(() => this.turnOffAllParticipansStream(mediaType));

				return;
			}

			this.sendModerationAnalytics(MODERATION_ANALYTICS_EVENT.all[mediaType]);
			this.#showMuteAllConfirmationToast(mediaType);
		}

		/**
		 * Toggle a room-wide setting (act `change_settings`). Used by the room-rights toggles
		 * (P6.T1). `settingEnabled` is the target "allowed" state; the provider inverts it to
		 * `muted = !settingEnabled` (DTO-01). Reports `restrict_*` analytics only when a right is
		 * being taken away (`!settingEnabled`), mirroring the web.
		 *
		 * @param {string} mediaType one of mic | cam | screenshare
		 * @param {boolean} settingEnabled target "allowed" state (provider inverts to `muted`)
		 */
		changeSettings(mediaType, settingEnabled)
		{
			if (!mediaType || !CallUtil.canControlChangeSettings())
			{
				return;
			}

			// ERR-002: the command could not be routed (reconnecting / transport down). Surface a
			// retry toast and snap the optimistic toggle back to the confirmed `roomPermissions`
			// state so the switch never falsely shows the change as applied (AC-030/AC-031).
			if (!this.#dispatchModerationCommand('changeSettings', { mediaType, settingEnabled }))
			{
				this.callView?.refreshParticipantsListView?.();
				this.#showModerationRetryToast(() => this.changeSettings(mediaType, settingEnabled));

				return;
			}

			const restrictEvent = getRestrictAnalyticsEvent(mediaType, settingEnabled);
			if (restrictEvent)
			{
				this.sendModerationAnalytics(restrictEvent);
			}
		}

		/**
		 * Grant/revoke a participant's right to broadcast (act `give_permissions`). Gated by
		 * the give-permissions right. Analytics (`approve_request`/`deny_request`) is deferred to
		 * phase 6.
		 *
		 * @param {number|string} userId target user
		 * @param {boolean} allow grant (true) or revoke (false)
		 * @return {boolean} whether the command actually went out; a caller that already showed the
		 *   result optimistically has to undo that on `false`
		 */
		allowSpeakPermission(userId, allow)
		{
			if (!userId || !CallUtil.canControlGiveSpeakPermission())
			{
				return false;
			}

			// ERR-001: the participant left the call between opening the popup and this tap. The
			// action is inapplicable — notify non-blockingly and reconcile the list so the stale row
			// disappears (AC-029/AC-031).
			if (!this.#isParticipantInCall(userId))
			{
				this.__createErrorControlToast(BX.message('MOBILE_CALL_MODERATION_PARTICIPANT_LEFT'));
				this.callView?.refreshParticipantsListView?.();

				return false;
			}

			if (!this.#dispatchModerationCommand('allowSpeakPermission', { userId, allow }))
			{
				// A grant is retried through the tap handler, not through this method: the handler
				// owns the optimistic state, so the repeat has to hide the button again exactly as
				// the first tap did.
				this.#showModerationRetryToast(() => (
					allow
						? this.onAllowSpeakPermissionButtonClick(userId)
						: this.allowSpeakPermission(userId, allow)
				));

				return false;
			}

			return true;
		}

		/**
		 * Forwards a moderation command to the active call's provider send-method. Guards a
		 * missing call / non-capable transport (e.g. CallStub) so a stale UI tap can't throw, and
		 * propagates the provider's own result (whether the command reached the relay) so callers
		 * can detect a transport failure (ERR-002).
		 *
		 * @param {string} method provider send-method name
		 * @param {Object} options provider command options
		 * @return {boolean} whether the command was routed to a capable call and its transport
		 */
		_forwardModerationCommand(method, options)
		{
			const call = this.currentCall;
			if (!call || typeof call[method] !== 'function')
			{
				return false;
			}

			return call[method](options) !== false;
		}

		/**
		 * Dispatches a moderation command, treating a reconnecting call as a failed send: a
		 * fire-and-forget command issued while offline would be dropped silently, so it must not be
		 * reported as applied (ERR-002). Returns whether the command actually went out.
		 *
		 * @param {string} method provider send-method name
		 * @param {Object} options provider command options
		 * @return {boolean}
		 */
		#dispatchModerationCommand(method, options)
		{
			if (this.isReconnecting)
			{
				return false;
			}

			return this._forwardModerationCommand(method, options);
		}

		/**
		 * ERR-001 membership check: whether a moderation target is still actively in the call.
		 * A participant who left is no longer among the active user states, so an action over them
		 * is inapplicable.
		 *
		 * @param {number|string} userId
		 * @return {boolean}
		 */
		#isParticipantInCall(userId)
		{
			if (!this.currentCall)
			{
				return false;
			}

			const target = String(userId);

			return this.getActiveCallUsers().some((id) => String(id) === target);
		}

		/**
		 * Non-blocking retry toast for a moderation action that could not be applied (ERR-002). The
		 * button re-runs the same action; the toast never closes the sheet or leaves the call
		 * (AC-029).
		 *
		 * @param {Function} onRetry re-invokes the failed action
		 */
		#showModerationRetryToast(onRetry)
		{
			this.__createErrorControlToast(
				BX.message('MOBILE_CALL_MODERATION_ACTION_FAILED'),
				false,
				{
					buttonText: BX.message('MOBILE_CALL_MODERATION_ACTION_RETRY'),
					onButtonTap: onRetry,
				},
			);
		}

		/**
		 * Tells the initiator that the "mute all" command went out - the mobile counterpart of the
		 * web balloon (AC-002). Reached only from the success branch, so a command that never left
		 * the device keeps its retry toast and nothing else (AC-003).
		 *
		 * Not an error: the neutral hint toast is used, with the same anchor as the rest of the
		 * controller feedback. An unresolved phrase leaves the toast unshown rather than silent -
		 * a toast with empty text would look like a glitch instead of a confirmation.
		 *
		 * @param {string} mediaType one of mic | cam | screenshare
		 */
		#showMuteAllConfirmationToast(mediaType)
		{
			const messageId = getMuteAllConfirmationMessageId(mediaType);
			const message = messageId ? BX.message(messageId) : null;
			if (!message)
			{
				return;
			}

			this.__createHintControlToast({ message });
		}

		/**
		 * Builds and sends a moderation analytics event with the shared fields
		 * (tool=im, category=call, type=callType, p5=callId_<id>).
		 *
		 * @param {string} event AnalyticsEvent value
		 */
		sendModerationAnalytics(event)
		{
			if (!event)
			{
				return;
			}

			new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(event)
				.setType(this.getCallType())
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)))
				.send();
		}

		/**
		 * Analytics for opening the "Manage" tab (event `open_settings`). Called by the
		 * participants list when the moderator switches to that tab.
		 */
		sendOpenManageTabAnalytics()
		{
			this.sendModerationAnalytics(Analytics.AnalyticsEvent.openSettings);
		}

		// endregion

		onCallInvite(e)
		{
			const dialogId = e.dialogId || e.userId;
			if (!dialogId)
			{
				CallUtil.error('Can not start call. No userId or dialogId in event');
				this.__createErrorControlToast(
					BX.message('MOBILE_CALL_INTERNAL_ERROR').replace('#ERROR_CODE#', 'E001'),
				);

				return;
			}

			if (CallUtil.getIsLargeRoom(e.chatData.chatId)
				&& !CallSettingsManager.isLargeMobileCallEnabled
			)
			{
				this.__createErrorControlToast(BX.message('MOBILE_CALL_LARGE_ROOM_NOT_SUPPORTED'));
				return;
			}

			const chatData = e.chatData || {};
			const userData = e.userData || {};
			const dialogData = {
					advanced: {
						chatType: chatData.type,
						entityType: chatData.entityType,
						entityId: chatData.entityId,
						entityData1: chatData.entityData1,
						entityData2: chatData.entityData2,
						entityData3: chatData.entityData3,
					},
					id: chatData.dialogId,
					chatId: chatData.chatId,
					name: chatData.name,
					avatar: decodeURI(chatData.avatar) || '/bitrix/js/im/images/blank.gif',
					avatarColor: chatData.color,
					type: chatData.type,
					userCounter: chatData.userCounter,
					// Chat roles behind the moderator ordering of the participants list (AC-005).
					// On the incoming and join paths the whole `associatedEntity` comes from the server
					// (call\Integration\Chat::toArray → ownerId/managerIds); on this outgoing path it is
					// assembled here, so the roles have to be carried over from the chat payload of the
					// event. The chat model spells the moderator list `managerList`, so it is renamed
					// here like every other field of this mapping.
					ownerId: chatData.ownerId,
					managerIds: chatData.managerIds || chatData.managerList,
			};

			const invitePeriod = e.invitePeriod || (e.syncStart === true ? this.getSyncCallInvitePeriod() : null);
			this.startCall(dialogId, e.video, dialogData, userData, {
				invitePeriod,
				pendingToast: e.pendingToast,
				soloStart: e.soloStart === true,
			});
		}

		/**
		 * The invite period of a call started from the sync screen. The sync screen is a component of its own,
		 * and the call settings reach only this one, so the period is read here rather than sent with the event.
		 *
		 * @returns {?number} milliseconds, or null to fall back on the regular invite period
		 */
		getSyncCallInvitePeriod()
		{
			const period = CallSettingsManager.syncCallInvitePeriod;

			return Number.isInteger(period) && period > 0 ? period : null;
		}

		/**
		 * The call of Sync that takes the place of a new previous call while the portal turns the outgoing calls of
		 * the app over to Sync (call/sync-only). Asked after the checks of the own call, of a running Sync call and of
		 * a call already going on in the dialog, so joining such a call stays as it was. The solo start and the start
		 * of the sync screen go to Sync as any other start in a chat: the room of Sync waits for the invited.
		 *
		 * @param {string} dialogId a user id, or chat<id>
		 * @param {Object} associatedDialogData
		 * @param {boolean} isVideoEnabled the camera the previous call would start with
		 * @returns {?function(): void}
		 */
		resolveSyncOnlyStart(dialogId, associatedDialogData, isVideoEnabled)
		{
			if (isSyncOnly() !== true)
			{
				return null;
			}

			const chatType = associatedDialogData?.type;
			if (dialogId.startsWith('chat'))
			{
				return getSyncOnlyStart({
					chatId: this.getChatIdOf(dialogId, associatedDialogData),
					userCounter: associatedDialogData?.userCounter,
					chatType,
					video: Boolean(isVideoEnabled),
				});
			}

			return getSyncOnlyStart({
				userId: Number(dialogId),
				chatType,
				video: Boolean(isVideoEnabled),
			});
		}

		/**
		 * @param {string} dialogId chat<id>
		 * @param {Object} associatedDialogData
		 * @returns {number}
		 */
		getChatIdOf(dialogId, associatedDialogData)
		{
			return Number(associatedDialogData?.chatId) || Number(dialogId.slice(4)) || 0;
		}

		/**
		 * A solo start shares its call by a link in the clipboard: for a call of Sync it is the link of its room. The
		 * newest message of the chat is known before the call starts (call/sync-only), and a start of the same kind
		 * while it is asked for is dropped, as a second tap.
		 *
		 * @param {number} chatId
		 * @param {function(): void} startSyncCall
		 * @returns {Promise<void>}
		 */
		async startSyncCallWithRoomLink(chatId, startSyncCall)
		{
			if (this.syncRoomLinkStartPending === true)
			{
				return;
			}

			this.syncRoomLinkStartPending = true;
			const copyRoomLink = await watchSyncRoomLink(chatId).finally(() => {
				this.syncRoomLinkStartPending = false;
			});
			startSyncCall();
			void copyRoomLink?.();
		}

		maybeShowLocalVideo(show)
		{
			if (this.localVideoPromise)
			{
				return this.localVideoPromise;
			}

			this.localVideoPromise = new Promise((resolve, reject) => {
				if (!show)
				{
					resolve();

					return;
				}

				MediaDevices.getUserMedia({ audio: true, video: true }).then((stream) => {
					this.localVideoStream = stream;
					if (!this.startCallPromise || !this.localVideoRequired)
					{
						this.stopLocalVideoStream(true);
					}
					else if (this.callView)
					{
						this.callView.setVideoStreams([{id: env.userId, stream: this.localVideoStream, mirrorLocalVideo: MediaDevices.cameraDirection === 'front'}]);
					}
					resolve();
				}).catch((err) => reject(err));
			});

			return this.localVideoPromise;
		}

		stopLocalVideoStream(destroy = false)
		{
			if (this.localVideoStream)
			{
				if (destroy)
				{
					MediaDevices.stopStreaming();
					this.localVideoStream = null;

					return;
				}

				MediaDevices.stopCapture();
				this.localVideoStream = null;
			}
		}

		showHasActiveCallHint()
		{
			Notification.showToastWithParams({
				message: Loc.getMessage('CALLMOBILE_MESSAGE_HAS_ACTIVE_CALL_HINT'),
				icon: Icon.ALERT,
				backgroundColor: Theme.colors.accentMainAlert,
			});
		}

		showHasActiveCallJoinHint()
		{
			Notification.showToastWithParams({
				message: Loc.getMessage('CALLMOBILE_MESSAGE_HAS_ACTIVE_CALL_JOIN_HINT'),
				position: 'bottom',
				offset: 26,
				icon: Icon.ALERT,
				backgroundColor: Theme.colors.accentMainAlert,
			});
		}

		startCall(dialogId, isVideoEnabled, associatedDialogData = {}, userData = {}, options = {})
		{
			const { invitePeriod, pendingToast, soloStart = false } = options;
			this.pendingToast = pendingToast ?? null;
			console.log('CallController.startCall', dialogId, isVideoEnabled, associatedDialogData);
			if (!CallUtil.isDeviceSupported())
			{
				CallUtil.error(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));
				navigator.notification.alert(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));

				return;
			}

			if (this.callView || this.currentCall)
			{
				if (this.currentCall?.associatedEntity.id === dialogId)
				{
					this.onJoinCall({
						callId: this.currentCall.id,
						callUuid: this.currentCall.uuid,
						associatedEntity: associatedDialogData,
						mustCreate: true,
					});

					return;
				}
				else
				{
					this.showHasActiveCallHint();

					return;
				}
			}

			if (isSyncCallActive())
			{
				this.showHasActiveCallHint();

				return;
			}

			dialogId = dialogId.toString();
			const call = callEngine.getCallWithDialogId(dialogId);

			if (call)
			{
				this.joinCall({
					isVideoEnabled,
					callId: call.id,
					callUuid: call.uuid,
					associatedEntity: call.associatedEntity,
					mustCreate: true,
				});

				return;
			}

			const startSyncCall = this.resolveSyncOnlyStart(dialogId, associatedDialogData, isVideoEnabled);
			if (startSyncCall)
			{
				this.pendingToast = null;
				if (soloStart)
				{
					void this.startSyncCallWithRoomLink(this.getChatIdOf(dialogId, associatedDialogData), startSyncCall);
				}
				else
				{
					startSyncCall();
				}

				return;
			}

			this.localVideoRequired = isVideoEnabled;

			let provider = BX.Call.Provider.Plain;
			const isGroupChat = dialogId.toString().slice(0, 4) === 'chat';
			if (isGroupChat)
			{
				if (callEngine.isBitrixCallServerEnabled())
				{
					provider = BX.Call.Provider.Bitrix;
				}
				else if (callEngine.isCallServerAllowed())
				{
					provider = BX.Call.Provider.Voximplant;
				}
			}

			let isLegacyCall = false;

			this.onConnectToCallClick = Date.now();

			isLegacyCall = CallUtil.isLegacyCall(provider);
			if (!isLegacyCall && !CallUtil.isJwtCallsSupported())
			{
				CallUtil.error(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));
				this.__createErrorControlToast(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'), true);
				this.clearEverything();

				return;
			}

			// The classic engine does not end a call nobody joined. A solo start reaches it only in a build
			// without the JWT bridge: the server sends the invite period only in the JWT scheme.
			if (soloStart && isLegacyCall)
			{
				CallUtil.error(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));
				this.__createErrorControlToast(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'), true);
				this.clearEverything();

				return;
			}

			if (isGroupChat && callEngine.isBitrixCallServerEnabled())
			{
				this.startCallPromise = this.requestDeviceAccess(isVideoEnabled).then(() => {
					// we have to start media stream retrieving
					// so we can use it in the callView before we connect to the call
					this.maybeShowLocalVideo(isVideoEnabled);

					return this.openCallView({
						status: CallStatus.outgoing,
						isGroupCall: isGroupChat,
						associatedEntityName: associatedDialogData.name,
						associatedEntityAvatar: associatedDialogData.avatar,
						associatedEntityAvatarColor: associatedDialogData.avatarColor,
						isVideoconf: associatedDialogData.type === 'videoconf',
						cameraState: isVideoEnabled,
						isVideoCall: isVideoEnabled,
						chatCounter: this.chatCounter,
						copilotAvailable: CallUtil.isAIServiceEnabled(associatedDialogData.type === 'videoconf'),
						copilotEnabled: false, // will be changed after the backend's response
					}, isVideoEnabled);
				}).then(() => {
					CallUtil.setUserData(userData);
					this.callView.setUserData(userData);
					this.callView.updateTotalUsersCount(associatedDialogData.userCounter);

					this.bindViewEvents();
					playCallSound('call_start');

					return this.maybeShowLocalVideo(isVideoEnabled);
				}).then(() => {
					this.localVideoPromise = null;
					this.callProvider = provider;
					const callConfig = {
						type: associatedDialogData.type === 'videoconf' ? BX.Call.Type.Permanent : BX.Call.Type.Instant,
						entityType: 'chat',
						entityId: dialogId,
						provider,
						videoEnabled: Boolean(isVideoEnabled),
						joinExisting: isGroupChat,
						chatInfo: associatedDialogData,
						invitePeriod,
					};

					return isLegacyCall
						? callEngine.createLegacyCall(callConfig)
						: callEngine.createJwtCall(callConfig);
				})
					.then((createResult) => {
						console.log('startCall.BitrixDev.createCall.createResult', createResult);

						this.currentCall = createResult.call;
						this.currentCall.isNew = createResult.isNew === true;

						this.bindCallEvents();
						if (!this.callView)
						{
							if (this.currentCall)
							{
								this.currentCall.cancel();
							}
							this.clearEverything();
							return;
						}
						callInterface.indicator().setMode('outgoing');
						device.setIdleTimerDisabled(true);
						this.changeProximitySensorStatus(true);

						this.callView.updateTotalUsersCount(this.currentCall.associatedEntity.userCounter);
						this.callView.updateCopilotState(this.currentCall.isCopilotActive);
						if (isLegacyCall)
						{
							this.callView.setUserStates(this.currentCall.getUsersStates());
							CallUtil.getUsers(this.currentCall.id, this.getCallUsers(true)).then(
								(userData) => this.callView.setUserData(userData),
							);
						}

						playCallSound('call_outgoing', 10);

						if (createResult.isNew)
						{
							this.sendStartCallAnalytics();
							this.ignoreJoinAnalyticsEvent = true;

							if (this.currentCall.isCopilotActive)
							{
								this.sendStartCopilotRecordAnalytics();
							}

							this.currentCall.setVideoEnabled(this.localVideoRequired);
							this.currentCall.inviteUsers();
						}
						else
						{
							if (this.currentCall.associatedEntity.userCounter > this.getMaxActiveMicrophonesCount())
							{
								//this.currentCall.setMuted(true);
								//this.callView.setMuted(true);
								this.muteMicDevice(true);
							}

							this.sendJoinCallAnalytics(
								Analytics.AnalyticsStatus.success,
								{
									video: this.currentCall.isVideoEnabled(),
									audio: this.currentCall.isMuted(),
								},
								Analytics.AnalyticsSection.chatWindow,
								Analytics.AnalyticsElement.videocall,
							);

							this.ignoreJoinAnalyticsEvent = true;

							this.callView.setState({
								status: CallStatus.call,
							});

							this.currentCall.setVideoEnabled(this.localVideoRequired);
							this.currentCall.answer({
								useVideo: isVideoEnabled,
							});
						}
					})
					.catch((error) => {
						console.error('startCall.BitrixDev.createCall.createResult.catch', error);

						CallUtil.error(error);
						let errorCode = error?.code;
						const isRoomClosed = errorCode === CallError.alreadyFinished;

						if (error instanceof DeviceAccessError)
						{
							CallUtil.showDeviceAccessConfirm(isVideoEnabled, () => Application.openSettings());
							errorCode = error.name;
						}
						else if (error instanceof CallJoinedElseWhereError)
						{
							this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_ALREADY_JOINED'));
							errorCode = error.name;
						}
						else if (isRoomClosed)
						{
							this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_CAN_NOT_JOIN_ALREADY_FINISHED'));
						}
						else if (errorCode === WidgetLayerError.removed)
						{
							// skip toast
						}
						else
						{
							this.__createErrorToastAfterTeardown(getFailureToastMessage(errorCode, error));
						}

						if (!(error instanceof DeviceAccessError))
						{
							const failureCode = resolveFailureCode(errorCode, getFailureFacts(error));

							this.sendStartCallErrorAnalytics(
								failureCode,
								isRoomClosed,
								this.getAttemptCallType(provider, associatedDialogData),
								isOfflineNetworkFailure(failureCode),
								error?.message,
							);
						}

						this.clearEverything();
					});

				return;
			}

			this.startCallPromise = this.requestDeviceAccess(isVideoEnabled).then(() => {
				// we have to start media stream retrieving
				// so we can use it in the callView before we connect to the call
				this.maybeShowLocalVideo(isVideoEnabled);

				return this.openCallView({
					status: CallStatus.outgoing,
					isGroupCall: isGroupChat,
					associatedEntityName: associatedDialogData.name,
					associatedEntityAvatar: associatedDialogData.avatar,
					associatedEntityAvatarColor: associatedDialogData.avatarColor,
					isVideoconf: associatedDialogData.type === 'videoconf',
					cameraState: isVideoEnabled,
					isVideoCall: isVideoEnabled,
					chatCounter: this.chatCounter,
					copilotAvailable: CallUtil.isAIServiceEnabled(false),
					copilotEnabled: false,
				}, isVideoEnabled);
			}).then(() => {
				this.bindViewEvents();
				playCallSound('call_start');

				return;
			}).then(() => {
				this.localVideoPromise = null;
				this.callProvider = provider;
				isLegacyCall = CallUtil.isLegacyCall(provider);
				const callConfig = {
					provider,
					entityType: 'chat',
					entityId: dialogId,
					videoEnabled: Boolean(isVideoEnabled),
					joinExisting: isGroupChat,
					chatInfo: associatedDialogData,
					invitePeriod,
				};

				return isLegacyCall
					? callEngine.createLegacyCall(callConfig)
					: callEngine.createJwtCall(callConfig);
			})
				.then((createResult) => {
					this.currentCall = createResult.call;
					this.currentCall.isNew = createResult.isNew === true;

					// user has left a call
					if (!this.callView)
					{
						this.clearEverything(true);

						return;
					}

					this.currentCall.on(BX.Call.Event.onLocalMediaReceived, (stream) =>
					{
						this.setLocalStream(stream);
					});
					this.bindCallEvents();
					callInterface.indicator().setMode('outgoing');
					device.setIdleTimerDisabled(true);
					this.changeProximitySensorStatus(true);

					this.callView.setUserStates(this.currentCall.getUsersStates());
					this.callView.updateCopilotState(this.currentCall.isCopilotActive);
					if (isLegacyCall)
					{
						CallUtil.getUsers(this.currentCall.id, this.getCallUsers(true)).then(
							(userData) => this.callView.setUserData(userData),
						);
					}
					this.callView.updateTotalUsersCount(this.currentCall.associatedEntity.userCounter);

					playCallSound('call_outgoing', 10);
					if (createResult.isNew)
					{
						this.sendStartCallAnalytics();

						this.currentCall.inviteUsers();

						if (this.currentCall.isCopilotActive)
						{
							this.sendStartCopilotRecordAnalytics();
						}
					}
					else
					{
						this.sendJoinCallAnalytics(
							Analytics.AnalyticsStatus.success,
							{
								video: this.currentCall.isVideoEnabled(),
								audio: this.currentCall.isMuted(),
							},
						);

						this.callView.setState({
							status: CallStatus.call,
						});

						this.currentCall.answer({
							useVideo: isVideoEnabled,
						});
					}
				})
				.catch((error) => {
					CallUtil.error(error);

					let errorCode = error?.code;
					const isRoomClosed = errorCode === CallError.alreadyFinished;
					if (error instanceof DeviceAccessError)
					{
						CallUtil.showDeviceAccessConfirm(isVideoEnabled, () => Application.openSettings());
						errorCode = error.name;
					}
					else if (error instanceof CallJoinedElseWhereError)
					{
						this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_ALREADY_JOINED'));
						errorCode = error.name;
					}
					else if (isRoomClosed)
					{
						this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_CAN_NOT_JOIN_ALREADY_FINISHED'));
					}
					else if (errorCode === 'user_is_busy')
					{
						// we don't want to show any error messages for this one
					}
					else if (errorCode === WidgetLayerError.removed)
					{
						// skip toast
					}
					else
					{
						this.__createErrorToastAfterTeardown(getFailureToastMessage(errorCode, error));
					}

					if (errorCode !== 'user_is_busy' && !(error instanceof DeviceAccessError))
					{
						const failureCode = resolveFailureCode(errorCode, getFailureFacts(error));

						this.sendStartCallErrorAnalytics(
							failureCode,
							isRoomClosed,
							this.getAttemptCallType(provider, associatedDialogData),
							isOfflineNetworkFailure(failureCode),
							error?.message,
						);
					}

					this.clearEverything();
				});
		}

		setLocalStream(stream)
		{
			this.localStream = stream;
			this.maybeShowLocalVideo();
		}

		joinCall(callInfo)
		{
			if (this.callView || this.currentCall || this.joinInProgress)
			{
				return;
			}

			let isLegacyCall = false;
			let provider = BX.Call.Provider.Plain;
			const isGroupChat = callInfo.associatedEntity.id.toString().slice(0, 4) === 'chat';

			if (isGroupChat && callEngine.isBitrixCallServerEnabled())
			{
				provider = BX.Call.Provider.Bitrix;
			}
			else if (isGroupChat && callEngine.isCallServerAllowed())
			{
				provider = BX.Call.Provider.Voximplant;
			}

			const call = callEngine.legacyCalls[callInfo.callId] || callEngine.jwtCalls[callInfo.callUuid];
			if (call)
			{
				provider = call.provider;
			}

			isLegacyCall = CallUtil.isLegacyCall(provider, call?.scheme);
			if (!isLegacyCall && !CallUtil.isJwtCallsSupported())
			{
				CallUtil.error(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));
				this.__createErrorControlToast(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'), true);
				this.clearEverything();

				return;
			}

			const isVideoEnabled = Boolean(callInfo.isVideoEnabled);
			this.localVideoRequired = isVideoEnabled;

			// Mark this join as the active attempt so a room-closed error from the
			// in-flight get*CallWithId() (currentCall not yet assigned) is still
			// recognized as the user's own recovery, unlike a late callback after
			// decline/switch which clearEverything() invalidates. joinInProgress
			// blocks a second, overlapping join during this async window (currentCall
			// and callView are still empty here), so the single pendingJoin marker
			// cannot be clobbered by a concurrent attempt, and clearEverything() from
			// one attempt cannot tear down another.
			this.joinInProgress = true;
			this.pendingJoin = { id: callInfo.callId ?? null, uuid: callInfo.callUuid ?? null };

			this.requestDeviceAccess(isVideoEnabled).then(() => {
				this.onConnectToCallClick = Date.now();

				let callConfig = null;
				if (callInfo.mustCreate)
				{
					callConfig = {
						provider,
						type: callInfo.associatedEntity.type === 'videoconf' ? BX.Call.Type.Permanent : BX.Call.Type.Instant,
						entityType: 'chat',
						entityId: callInfo.associatedEntity.id,
						videoEnabled: isVideoEnabled,
						joinExisting: false,
						roomId: callInfo.callUuid,
						chatInfo: callInfo.associatedEntity,
					};
				}

				return isLegacyCall
					? callEngine.getLegacyCallWithId(callInfo.callId)
					: callEngine.getJwtCallWithId(callInfo.callUuid, callConfig);
			}).then((result) => {
				this.currentCall = result.call;
				this.currentCall.isNew = result.isNew === true;
				// Join resolved: the currentCall identity gate takes over from here.
				this.pendingJoin = null;

				if (this.#isLargeCallBlocked(this.currentCall.connectionData?.roomType))
				{
					return Promise.reject(LARGE_CALL_ERROR);
				}

				device.setIdleTimerDisabled(true);
				this.changeProximitySensorStatus(true);

				const isVideoconf = this.currentCall.associatedEntity.advanced.chatType === 'videoconf';
				const status = callInfo.mustCreate ? 'outgoing' : 'call';

				return this.openCallView({
					status,
					chatCounter: this.chatCounter,
					isGroupCall: isGroupChat,
					associatedEntityName: this.currentCall.associatedEntity.name,
					associatedEntityAvatar: this.currentCall.associatedEntity.avatar ? CallUtil.makeAbsolute(this.currentCall.associatedEntity.avatar) : '',
					associatedEntityAvatarColor: this.currentCall.associatedEntity.avatarColor,
					isVideoconf,
					copilotAvailable: CallUtil.isAIServiceEnabled(isVideoconf),
					copilotEnabled: this.currentCall.isCopilotActive,
				});
			}).then(() => {
				this.#runWithCurrentCallGuard(() => {
					this.bindViewEvents();
					this.callView.setUserStates(this.currentCall.getUsersStates());

					if (this.currentCall.associatedEntity.userCounter > this.getMaxActiveMicrophonesCount())
					{
						//this.currentCall.setMuted(true);
						//this.callView.setMuted(true);
						this.muteMicDevice(true);
					}

					if (isLegacyCall)
					{
						CallUtil.getUsers(this.currentCall.id, this.getCallUsers(true)).then(
							(userData) => this.callView.setUserData(userData),
						);
					}
					this.callView.updateTotalUsersCount(this.currentCall.associatedEntity.userCounter);
					this.bindCallEvents();

					this.currentCall.answer({
						useVideo: isVideoEnabled,
					});
				});
			})
				.catch((error) => {
					CallUtil.error(error);
					let errorCode = error?.code;
					// Only a join (mustCreate=false) proves a closed room; on the
					// outgoing create path CanNotCreateRoom is a real create failure.
					const isRoomClosed = callInfo.mustCreate !== true && isRoomClosedError(error);
					if (isRoomClosed)
					{
						this.handleRoomClosed(
							callEngine.jwtCalls[callInfo.callUuid] || callEngine.legacyCalls[callInfo.callId],
							{ ...callInfo, provider },
						);
					}
					else if (error === LARGE_CALL_ERROR)
					{
						this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_LARGE_ROOM_NOT_SUPPORTED'));
					}
					else if (error instanceof CallJoinedElseWhereError)
					{
						this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_ALREADY_JOINED'));
						errorCode = error.name;
					}
					else if (error instanceof DeviceAccessError)
					{
						CallUtil.showDeviceAccessConfirm(isVideoEnabled, () => Application.openSettings());
						errorCode = error.name;
					}
					else if (errorCode === WidgetLayerError.removed)
					{
						// skip toast
					}
					else
					{
						this.__createErrorToastAfterTeardown(getFailureToastMessage(errorCode, error));
					}

					const engineCallId = isLegacyCall
						? callInfo.callId
						: callInfo.callUuid
					;
					const failureCode = resolveFailureCode(errorCode, getFailureFacts(error));
					callEngine.log(engineCallId, 'Join failed', describeJoinFailure(failureCode, error));

					if (!(error instanceof DeviceAccessError))
					{
						this.sendJoinCallErrorAnalytics(
							failureCode,
							engineCallId,
							isRoomClosed,
							this.getAttemptCallType(provider, callInfo.associatedEntity),
							isOfflineNetworkFailure(failureCode),
							error?.message,
						);
					}

					this.clearEverything();
				})
				.finally(() => {
					// Release the concurrency guard once this attempt settles (success
					// or failure), so the next join can start.
					this.joinInProgress = false;
				});
		}

		onIncomingCall(e)
		{
			CallUtil.warn('CallController.onIncomingCall', e);

			const newCall = callEngine.legacyCalls[e.callId] || callEngine.jwtCalls[e.callUuid];

			if (!this.canCallBeAnswered(newCall, e.ignoreCallTimeout))
			{
				return;
			}

			// Mark is auto-cleared by TTL in onPullSelfAnswerElsewhere (~5s) — that's how
			// race (initial invite right after self-answer) is told apart from a manual
			// re-invite into the same callUuid: race lives in the TTL window, manual
			// re-invite happens later when the mark is already gone.
			if (
				(newCall?.uuid && this.answeredElsewhereCalls.has(newCall.uuid))
				|| (e.callUuid && this.answeredElsewhereCalls.has(e.callUuid))
				|| (newCall?.id && this.answeredElsewhereCalls.has(String(newCall.id)))
				|| (e.callId && this.answeredElsewhereCalls.has(String(e.callId)))
			)
			{
				return;
			}

			// Already declined on this device: an automatic redial (isRepeated) must
			// not re-show the card or re-register the device (device-scoped decline
			// would otherwise break). A legitimate fresh invite (isRepeated !== true)
			// is left to show even for a previously-declined call uuid.
			if (
				e.isRepeated === true
				&& (
					(newCall?.uuid && this.declinedCalls.has(newCall.uuid))
					|| (e.callUuid && this.declinedCalls.has(e.callUuid))
					|| (newCall?.id && this.declinedCalls.has(String(newCall.id)))
					|| (e.callId && this.declinedCalls.has(String(e.callId)))
				)
			)
			{
				return;
			}

			if (e.isAlreadyInCall && !e.isActiveCallPlatformIsMobile)
			{
				CallUtil.warn('User alredy in call at another device');
				return;
			}

			if (window.mtelephony?.callActive === true && newCall && !(newCall instanceof CallStub))
			{
				CallUtil.warn('Declining incoming call: telephony call is active');
				newCall.decline(486);

				return;
			}

			if (!this.currentCall && newCall && !(newCall instanceof CallStub) && isSyncCallActive())
			{
				CallUtil.warn('Declining incoming call: Sync call is active');
				try
				{
					newCall.decline(486);
				}
				catch
				{
					CallUtil.error('[CallController] decline of an incoming call during a Sync call failed');
				}

				return;
			}

			this.callInviteTime = Date.now();

			if (!CallUtil.isDeviceSupported())
			{
				InAppNotifier.showNotification({
					message: BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'),
				});
				return;
			}

			const provider = e.provider;

			if (!CallUtil.isLegacyCall(provider, newCall?.scheme) && !CallUtil.isJwtCallsSupported()) {
				CallUtil.error(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));
				InAppNotifier.showNotification({
					message: BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'),
				});
				this.clearEverything();

				return;
			}

			const isDevCallEnabled = provider === BX.Call.Provider.Bitrix && callEngine.isBitrixCallServerEnabled();

			if (!isDevCallEnabled && provider !== BX.Call.Provider.Plain && provider !== BX.Call.Provider.Voximplant)
			{
				return;
			}

			this.callWithLegacyMobile = (e.isLegacyMobile === true);

			if (newCall instanceof CallStub)
			{
				CallUtil.error('This call is already finished');

				return;
			}

			if (this.currentCall)
			{
				if (this.currentCall.id === newCall.id || this.currentCall.uuid === newCall.uuid)
				{
					// do nothing
				}
				else if (this.currentCall.uuid === newCall.parentUuid || (this.currentCall.id === newCall.parentId))
				{
					if (!this.childCall)
					{
						this.childCall = newCall;
						const userStates = {};
						this.childCall.users.forEach(userId => userStates[userId] = BX.Call.UserState.Calling);
						this.callView.setUserStates(userStates);
						if (e.userData)
						{
							this.callView.setUserData(e.userData);
						}

						this.callView.setState({
							isGroupCall: true,
							associatedEntityName: this.childCall.associatedEntity.name,
							associatedEntityAvatar: this.childCall.associatedEntity.avatar ? CallUtil.makeAbsolute(this.childCall.associatedEntity.avatar) : '',
							associatedEntityAvatarColor: this.childCall.associatedEntity.avatarColor,
							isVideoconf: this.childCall.associatedEntity.advanced?.chatType === 'videoconf',
						});

						this.answerChildCall();
					}
				}
				else
				{
					CallUtil.warn('can\'t participate in two calls');

					const isVideoconf = newCall.associatedEntity.type === 'chat'
						&& newCall.associatedEntity.advanced['chatType'] === 'videoconf'
					;
					const newCallType = provider === BX.Call.Provider.Plain
						? Analytics.AnalyticsType.private
						: Analytics.AnalyticsType.group
					;

					const callType = isVideoconf ? Analytics.AnalyticsType.videoconf : newCallType;

					const analytics = new AnalyticsEvent()
						.setTool(Analytics.AnalyticsTool.im)
						.setCategory(Analytics.AnalyticsCategory.call)
						.setEvent(Analytics.AnalyticsEvent.connect)
						.setType(callType)
						.setStatus(Analytics.AnalyticsStatus.busy)
						.setP4(
							this.isVpnACtive()
								? Analytics.AnalyticsVpnStatus.vpnOn
								: Analytics.AnalyticsVpnStatus.vpnOff
						)
						.setP5(buildCallIdParam(this._getCallIdentifier(newCall)));

					analytics.send();

					newCall.decline(486);
				}

				return;
			}

			if (this.callView)
			{
				CallUtil.error('call view already exists');

				return;
			}

			const video = e.video === true;

			this.currentCall = callEngine.legacyCalls[e.callId] || callEngine.jwtCalls[e.callUuid];
			const incomingCall = this.currentCall;

			if ('callservice' in window)
			{
				const nativeCall = callservice.currentCall();
				if (nativeCall && nativeCall.params.type === 'internal' && nativeCall.params.call.ID == newCall.id)
				{
					this.nativeCall = nativeCall;
					if (Application.isBackground())
					{
						CallUtil.warn('Waking up p&p');
						CallUtil.forceBackgroundConnectPull(10).then(() => {
							if (this.currentCall)
							{
								this.currentCall.repeatAnswerEvents();

								CallUtil.warn('checking self state');
								const userStateParams = {};
								if (this.currentCall.id)
								{
									userStateParams.callId = this.currentCall.id;
								}
								if (this.currentCall.uuid)
								{
									userStateParams.callUuid = this.currentCall.uuid;
								}
								callEngine.getRestClient().callMethod('call.CallManager.getUserState', userStateParams).then((response) => {
									const data = response.data();
									const myState = data.STATE;

									if (Application.isBackground() && myState !== 'calling')
									{
										this.clearEverything(undefined, incomingCall);
									}
								}).catch((response) => {
									CallUtil.error(response);
									const errorCode = response?.answer?.error;
									if (errorCode === 'access_denied' || errorCode === 'call_not_found' || errorCode === 'unknown_call_user')
									{
										this.clearEverything(undefined, incomingCall);
									}
								});
							}
						}).catch((err) => {
							CallUtil.error('Could not connect to p&p', err);

							this.clearEverything(undefined, incomingCall);
						});
					}
				}
			}

			device.setIdleTimerDisabled(true);
			this.changeProximitySensorStatus(true);
			this.bindCallEvents();
			this.bindNativeCallEvents();
			//this.currentCall.setVideoEnabled(video);
			this.callProvider = provider;
			this.registerRingingDevice(this.currentCall);
			this.showIncomingCall({
				video,
				viewStatus: e.autoAnswer ? 'call' : 'incoming',
				isGroupCall: provider !== BX.Call.Provider.Plain,
			}).then(() => {
				CallUtil.warn('showIncomingCall success');

				const call = this.currentCall;
				if (this.hasIncomingCallHider(call))
				{
					call.scheduleIncomingCallHiding().then(() => {
						if (this.currentCall?.uuid === call.uuid)
						{
							this.declineCall();
						}
					});
				}

				if (this.currentCall && e.autoAnswer)
				{
					CallUtil.warn('auto-answer A');
					this.onAnswerButtonClick(video);
				}

				if (this.nativeCall && this.nativeCall.connected && !this.callAnswered)
				{
					CallUtil.warn('Native call is connected, but we did not receive answered event.');
					this.answerCurrentCall(this.nativeCall.params.video);
				}
			}).catch((error) => {
				if (error?.code === WidgetLayerError.removed)
				{
					// Expected cancellation: the layer is gone, so tear the call down without an error log.
					this.clearEverything(undefined, incomingCall);

					return;
				}
				CallUtil.error(error);
				this.clearEverything(undefined, incomingCall);
			});
		}

		// Register this device as a ringing callee so the backend keeps it in the
		// call when the same user declines on another device (device-scoped decline).
		// Scope is private 1-1 calls only (group calls never use the registry, so
		// skip the request). Best-effort: a failure must not block the incoming call.
		registerRingingDevice(call, attempt = 1)
		{
			if (!call || !call.uuid || !call.instanceId || call.associatedEntity?.isDeviceScoped !== true)
			{
				return;
			}

			BX.rest.callMethod('call.Call.registerRingingDevice', {
				callUuid: call.uuid,
				callInstanceId: call.instanceId,
			}).catch(() => {
				// Retry a bounded number of times while this call is still the ringing
				// one. The guard stops once currentCall is cleared/replaced (decline /
				// finish) or answered (ready) — so retries never outlive answer/decline/finish.
				if (
					attempt < REGISTER_RINGING_DEVICE_MAX_ATTEMPTS
					&& this.currentCall?.uuid === call.uuid
					&& !this.currentCall?.ready
				)
				{
					setTimeout(() => {
						// Re-check at fire time: the call may have been answered, declined
						// or finished during the delay — don't send a pointless REST then.
						if (this.currentCall?.uuid === call.uuid && !this.currentCall?.ready)
						{
							this.registerRingingDevice(call, attempt + 1);
						}
					}, REGISTER_RINGING_DEVICE_RETRY_DELAY_MS * attempt);
				}
			});
		}

		answerCurrentCall(useVideo)
		{
			// Has to stay the first line: this is the boundary before the microphone capture.
			this.ringtone.stop();
			if (!this.currentCall)
			{
				CallUtil.error('no call to answer');
				this.clearEverything();

				return;
			}
			if (this.callAnswered)
			{
				CallUtil.log('Call already answered');
				return;
			}
			this.callAnswered = true;
			//this.currentCall.setVideoEnabled(useVideo);

			const isLegacyCall = CallUtil.isLegacyCall(this.currentCall.provider, this.currentCall?.scheme);
			const chatId = this.currentCall.associatedEntity.chatId;
			const cachedCallToken = tokenManager.getTokenCached(chatId);
			const needToRequestToken = !isLegacyCall && !cachedCallToken;
			// Resolves with the token either way, so the check below reads one value: a load that
			// failed is swallowed by the token manager and answered with nothing.
			const callTokenPromise = needToRequestToken
				? tokenManager.getToken(chatId)
				: Promise.resolve(cachedCallToken);

			const call = this.currentCall;
			if (this.hasIncomingCallHider(call))
			{
				this.currentCall.cancelIncomingCallHiding();
			}

			this.startAnswerConnectionTimeout();

			callTokenPromise.then((callToken) => {
				if (this.currentCall !== call)
				{
					throw { code: CallError.answerSuperseded };
				}

				// Named at the call site, as the web answer path names it: /v2/join without a token can
				// only come back as an input error of the balancer, and that answer tells neither the
				// user nor the dashboard what went wrong. Not inside getCallConnectionDataById: the
				// reconnect loops share it, and there an empty token has to reach the server.
				if (!isLegacyCall && !callToken)
				{
					throw {
						code: CallError.emptyCallToken,
						message: tokenManager.getEmptyTokenMessage(chatId),
						isTokenNetworkFailure: tokenManager.hasTokenLoadNetworkFailure(chatId),
					};
				}

				return isLegacyCall ? Promise.resolve() : CallUtil.getCallConnectionDataById(this.currentCall.uuid);
			}).then((response) => {
				this.#runWithCurrentCallGuard(() => {
					if (!isLegacyCall)
					{
						this.currentCall.setConnectionData({
							mediaServerUrl: response.result.mediaServerUrl,
							roomData: response.result.roomData,
							roomType: response.result.roomType,
							monitoringServerUrl: response.result.monitoring?.metricsServerUrl,
							monitoringLogsServerUrl: response.result.monitoring?.logsServerUrl,
							monitoringJwtToken: response.result.monitoring?.token,
							monitoringEnvironment: response.result.monitoring?.env,
							monitoringRegion: response.result.monitoring?.region,
						});
					}
				}, call);

				if (this.#isLargeCallBlocked(response?.result?.roomType))
				{
					return Promise.reject(LARGE_CALL_ERROR);
				}

				return this.requestDeviceAccess(useVideo);
			}).then(() => {
				// The promise of answer() is returned all the way out: a failure of the answer
				// itself (the call joined on another device) is the last thing that can go wrong
				// here, and dropping that promise left it with no handler, no toast and no event.
				return this.#runWithCurrentCallGuard(() => {
					if (!useVideo)
					{
						this.onCallLocalMediaStopped();
						this.stopLocalVideoStream(false);
					}

					const answered = this.currentCall.answer({
						useVideo,
					});
					this.callView.setState({
						status: CallStatus.connecting,
					});

					return answered;
				}, call);
			}).catch((error) => {
				CallUtil.error(error);
				let errorCode = error?.code;
				if (error instanceof DeviceAccessError)
				{
					// Another call may have taken over while the access prompt was open: leave it alone.
					if (!this.currentCall || this.currentCall === call)
					{
						this.currentCall?.decline();
						CallUtil.showDeviceAccessConfirm(
							useVideo,
							() => Application.openSettings(),
							() => {},
						);
					}
				}
				else if (error instanceof CallJoinedElseWhereError)
				{
					this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_ALREADY_JOINED'));
					// Named as on the join path: the class has no code of its own, and without the
					// name the dashboard would file the refusal under CLIENT_UNCLASSIFIED.
					errorCode = error.name;
				}
				else if (error === LARGE_CALL_ERROR)
				{
					this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_LARGE_ROOM_NOT_SUPPORTED'));
				}
				else if (error?.code === CallError.answerSuperseded)
				{
					// Another call took over while we were answering. The room we
					// captured may still be alive, so no recovery finish and no
					// "already finished" toast — only the teardown below.
				}
				else if (isRoomClosedError(error))
				{
					this.handleRoomClosed(call);
				}
				else if (error?.code === WidgetLayerError.removed)
				{
					// skip toast
				}
				else
				{
					this.__createErrorToastAfterTeardown(getFailureToastMessage(errorCode, error));
				}

				// The answer path used to tear the call down without reporting anything: a failure to
				// answer an incoming call left no trace on the connection-errors dashboard at all,
				// while the same failure of a start or a join did. Two outcomes stay unreported — a
				// device access refusal, which is the user's own choice (742051), and an answer another
				// call superseded, which the web client does not report either.
				const isUnreported = error instanceof DeviceAccessError
					|| error?.code === CallError.answerSuperseded;

				if (!isUnreported)
				{
					const failureCode = resolveFailureCode(errorCode, getFailureFacts(error));

					this.sendJoinCallErrorAnalytics(
						failureCode,
						this._getCallIdentifier(call),
						isRoomClosedError(error),
						this.getAttemptCallType(call?.provider, call?.associatedEntity),
						isOfflineNetworkFailure(failureCode),
						error?.message,
					);
				}

				this.clearEverything(undefined, call);
			});
		}

		answerChildCall()
		{
			this.removeCallEvents();
			// this.removeVideoStrategy();
			this.childCall.on(BX.Call.Event.onStreamReceived, this.onChildCallFirstStreamHandler);
			this.childCall.on(BX.Call.Event.onRemoteTrackAdded, this.onChildCallFirstStreamHandler);
			this.childCall.on(BX.Call.Event.onLocalMediaReceived, this.onCallLocalMediaReceivedHandler);

			if (this.isFollowupInitiator)
			{
				this.currentCall.toggleRecorderState();
				this.runCopilotAction(false);
			}

			this.childCall.muted = this.currentCall.isMuted();
			this.childCall.isTransitioningToGroupCall = true;

			const isLegacyCall = CallUtil.isLegacyCall(this.childCall.provider, this.childCall?.scheme);
			if (isLegacyCall)
			{
				this.childCall.answer({
					useVideo: this.currentCall.isVideoEnabled(),
				});
			}
			else
			{
				tokenManager.getToken(this.childCall.associatedEntity.chatId).then(() => {
					return CallUtil.getCallConnectionDataById(this.childCall.uuid);
				}).then((response) => {
					this.childCall.setConnectionData({
						mediaServerUrl: response.result.mediaServerUrl,
						roomData: response.result.roomData,
						roomType: response.result.roomType,
						monitoringServerUrl: response.result.monitoring?.metricsServerUrl,
						monitoringLogsServerUrl: response.result.monitoring?.logsServerUrl,
						monitoringJwtToken: response.result.monitoring?.token,
						monitoringEnvironment: response.result.monitoring?.env,
						monitoringRegion: response.result.monitoring?.region,
					});

					this.childCall.answer({
						useVideo: this.currentCall.isVideoEnabled(),
					});

					if (this.callView && this.childCall && this.childCall.associatedEntity) {
						this.callView.updateTotalUsersCount(this.childCall.associatedEntity.userCounter);
					}
				}).catch((error) => {
					CallUtil.error(error);
				})
			}
		}

		showIncomingCall(params)
		{
			if (typeof (params) !== 'object')
			{
				params = {};
			}

			const isVideoconf = this.currentCall.associatedEntity.advanced['chatType'] === 'videoconf';

			params.video = params.video === true;

			this.startCallPromise = this.requestDeviceAccess(params.video).then(() => {
				// we have to start media stream retrieving
				// so we can use it in the callView before we connect to the call
				this.maybeShowLocalVideo(params.video);

				return this.openCallView({
					status: params.viewStatus || CallStatus.incoming,
					isGroupCall: params.isGroupCall,
					associatedEntityName: this.currentCall.associatedEntity.name,
					associatedEntityAvatar: this.currentCall.associatedEntity.avatar ? CallUtil.makeAbsolute(this.currentCall.associatedEntity.avatar) : '',
					associatedEntityAvatarColor: this.currentCall.associatedEntity.avatarColor,
					isVideoconf,
					isVideoCall: params.video,
					cameraState: false,
					chatCounter: this.chatCounter,
					copilotAvailable: CallUtil.isAIServiceEnabled(isVideoconf),
					copilotEnabled: this.currentCall.isCopilotActive,
				}, params.video);
			}).then(() => {
				return this.maybeShowLocalVideo(params.video);
			}).then(() => {
				this.localVideoPromise = null;
				if (!this.currentCall)
				{
					return Promise.reject(new Error(CallError.alreadyFinished));
				}
				if (params.viewStatus == CallStatus.incoming)
				{
					this.ringtone.play();
				}
				callInterface.indicator().setMode('incoming');
				this.bindViewEvents();
				this.callView.setUserStates(this.currentCall.getUsersStates());

				if (this.currentCall.associatedEntity.userCounter > this.getMaxActiveMicrophonesCount())
				{
					//this.currentCall.setMuted(true);
					//this.callView.setMuted(true);
					this.muteMicDevice(true);
				}
				this.callView.updateTotalUsersCount(this.currentCall.associatedEntity.userCounter);

				BX.rest.callMethod('call.CallManager.getUsers', {
					callId: this.currentCall.id,
					AVATAR_HR: 'Y',
				}).then((response) => {
					if (this.callView)
					{
						this.callView.setUserData(response.data());
					}
				});

				Promise.resolve();
			}).catch((error) => {
				CallUtil.error(error);
				if (error instanceof DeviceAccessError)
				{
					CallUtil.showDeviceAccessConfirm(params.video, () => Application.openSettings());
				}
				else if (error?.code === CallError.alreadyFinished)
				{
					throw { code: CallError.alreadyFinished };
				}
				else
				{
					throw error;
				}
			});

			return this.startCallPromise;

			// this.scheduleCancelNotification();
			// window.BXIM.repeatSound('ringtone', 3500, true);
		}

		onJoinCall(callInfo)
		{

			if (!CallUtil.isDeviceSupported())
			{
				this.__createErrorControlToast(BX.message('MOBILE_CALL_UNSUPPORTED_VERSION'));

				return;
			}

			if (this.currentCall)
			{
				if (this.currentCall.id == callInfo.callId || this.currentCall.uuid == callInfo.callUuid)
				{
					this.unfold();
				}
				else
				{
					CallUtil.error('cannot join 2 calls yet');
					this.showHasActiveCallJoinHint();
				}
			}
			else
			{
				if (isSyncCallActive())
				{
					this.showHasActiveCallJoinHint();

					return;
				}

				let outsideOfDialogTap = 0;
				let startCallWithVideo = 1;
				let startCallWithoutVideo = 2;
				let openChatButton = 3;
				navigator.notification.confirm(
					'',
					(button) => {
						if (button == 4 || button == outsideOfDialogTap)
						{
							return;
						}

						if (button == openChatButton)
						{
							BX.postComponentEvent('onOpenDialog', [{ dialogId: callInfo.associatedEntity.id }, true], 'im.recent');
							BX.postComponentEvent('ImMobile.Messenger.Dialog:open', [{ dialogId: callInfo.associatedEntity.id }], 'im.messenger');

							return;
						}

						if (button == startCallWithVideo || button == startCallWithoutVideo)
						{
							// A Sync call may have started while the dialog was open
							if (isSyncCallActive())
							{
								this.showHasActiveCallJoinHint();

								return;
							}

							this.joinCall({
								isVideoEnabled: button == startCallWithVideo,
								...callInfo,
							});
						}
					},
					BX.message('MOBILE_CALL_JOIN_GROUP_CALL'),
					[
						BX.message('MOBILE_CALL_WITH_VIDEO'),
						BX.message('MOBILE_CALL_WITHOUT_VIDEO'),
						BX.message('MOBILE_CALL_OPEN_CHAT'),
						BX.message('MOBILE_CALL_MICROPHONE_CANCEL'),
					],
				)
				;
			}
		}

		onCallHangup()
		{
			this.addMonitoringLog('Call hangup', LOG_LEVEL.INFO);
			this.clearEverything();
		}

		bindViewEvents()
		{
			if (!this.callView)
			{
				return;
			}
			this.callView.on(CallLayout.Event.MicButtonClick, this.onMicButtonClickHandler);
			this.callView.on(CallLayout.Event.CameraButtonClick, this.onCameraButtonClickHandler);
			this.callView.on(CallLayout.Event.ReplaceCamera, this.onReplaceCameraClickHandler);
			this.callView.on(CallLayout.Event.FloorRequestButtonClick, this.onFloorRequestButtonClickHandler);
			this.callView.on(
				CallLayout.Event.AllowSpeakPermissionButtonClick,
				this.onAllowSpeakPermissionButtonClickHandler,
			);
			this.callView.on(CallLayout.Event.ChatButtonClick, this.onChatButtonClickHandler);
			this.callView.on(CallLayout.Event.PrivateChatButtonClick, this.onPrivateChatButtonClickHandler);
			this.callView.on(CallLayout.Event.AnswerButtonClick, this.onAnswerButtonClickHandler);
			this.callView.on(CallLayout.Event.HangupButtonClick, this.onHangupButtonClickHandler);
			this.callView.on(CallLayout.Event.FinishForAllButtonClick, this.onFinishForAllButtonClickHandler);
			this.callView.on(CallLayout.Event.DeclineButtonClick, this.onDeclineButtonClickHandler);
			this.callView.on(CallLayout.Event.SetCentralUser, this.onSetCentralUserHandler);
			this.callView.on(CallLayout.Event.SelectAudioDevice, this.onSelectAudioDeviceHandler);
			this.callView.on(CallLayout.Event.ToggleSubscriptionRemoteVideo, this.onToggleSubscriptionRemoteVideoHandler);
			this.callView.on(CallLayout.Event.ToggleCopilot, this.onChangeStateCopilotHandler);
			this.callView.on(CallLayout.Event.CallLayoutMounted, this.onCallLayoutMountedHandler);
			this.callView.on(CallLayout.Event.CallControlUpdateRequired, this.onCallControlUpdateRequiredHandler);
			this.callView.on(CallLayout.Event.AddParticipantButtonClick, this.onAddParticipantButtonClickHandler);
			this.callView.on(CallLayout.Event.ReactionButtonClick, this.onReactionButtonClickHandler);
			this.callView.on(CallLayout.Event.ReactionSelected, this.onReactionSelectedHandler);
			this.refreshReactionAvailability();
		}

		removeViewEvents()
		{
			if (!this.callView)
			{
				return;
			}
			this.callView.off(CallLayout.Event.MicButtonClick, this.onMicButtonClickHandler);
			this.callView.off(CallLayout.Event.CameraButtonClick, this.onCameraButtonClickHandler);
			this.callView.off(CallLayout.Event.ReplaceCamera, this.onReplaceCameraClickHandler);
			this.callView.off(CallLayout.Event.FloorRequestButtonClick, this.onFloorRequestButtonClickHandler);
			this.callView.off(
				CallLayout.Event.AllowSpeakPermissionButtonClick,
				this.onAllowSpeakPermissionButtonClickHandler,
			);
			this.callView.off(CallLayout.Event.ChatButtonClick, this.onChatButtonClickHandler);
			this.callView.off(CallLayout.Event.PrivateChatButtonClick, this.onPrivateChatButtonClickHandler);
			this.callView.off(CallLayout.Event.AnswerButtonClick, this.onAnswerButtonClickHandler);
			this.callView.off(CallLayout.Event.HangupButtonClick, this.onHangupButtonClickHandler);
			this.callView.off(CallLayout.Event.FinishForAllButtonClick, this.onFinishForAllButtonClickHandler);
			this.callView.off(CallLayout.Event.DeclineButtonClick, this.onDeclineButtonClickHandler);
			this.callView.off(CallLayout.Event.SetCentralUser, this.onSetCentralUserHandler);
			this.callView.off(CallLayout.Event.SelectAudioDevice, this.onSelectAudioDeviceHandler);
			this.callView.off(CallLayout.Event.ToggleSubscriptionRemoteVideo, this.onToggleSubscriptionRemoteVideoHandler);
			this.callView.off(CallLayout.Event.ToggleCopilot, this.onChangeStateCopilotHandler);
			this.callView.off(CallLayout.Event.CallLayoutMounted, this.onCallLayoutMountedHandler);
			this.callView.off(CallLayout.Event.CallControlUpdateRequired, this.onCallControlUpdateRequiredHandler);
			this.callView.off(CallLayout.Event.AddParticipantButtonClick, this.onAddParticipantButtonClickHandler);
			this.callView.off(CallLayout.Event.ReactionButtonClick, this.onReactionButtonClickHandler);
			this.callView.off(CallLayout.Event.ReactionSelected, this.onReactionSelectedHandler);
		}

		bindCallEvents()
		{
			if (!this.currentCall)
			{
				return;
			}
			this.currentCall
				.on(BX.Call.Event.onUserInvited, this.onCallUserInvitedHandler)
				.on(BX.Call.Event.onUserJoined, this.onCallUserJoinedHandler)
				.on(BX.Call.Event.onUsersJoined, this.onCallUsersJoinedHandler)
				.on(BX.Call.Event.onUserStateChanged, this.onCallUserStateChangedHandler)
				.on(BX.Call.Event.onUserMicrophoneState, this.onCallUserMicrophoneStateHandler)
				.on(BX.Call.Event.onUserScreenState, this.onCallUserScreenStateHandler)
				.on(BX.Call.Event.onUserVideoPaused, this.onCallUserVideoPausedHandler)
				.on(BX.Call.Event.onUserCameraState, this.onCallUserCameraStateHandler)
				.on(BX.Call.Event.onUsersLimitExceeded, this.onCallUsersLimitExceededHandler)
				.on(BX.Call.Event.onUserVoiceStarted, this.onCallUserVoiceStartedHandler)
				.on(BX.Call.Event.onUserVoiceStopped, this.onCallUserVoiceStoppedHandler)
				.on(BX.Call.Event.onUserFloorRequest, this.onCallUserFloorRequestHandler)
				.on(BX.Call.Event.onUserEmotion, this.onCallUserEmotionHandler)
				.on(BX.Call.Event.onUserReaction, this.onCallUserReactionHandler)
				.on(BX.Call.Event.onLocalMediaReceived, this.onCallLocalMediaReceivedHandler)
				.on(BX.Call.Event.onLocalMediaStopped, this.onCallLocalMediaStoppedHandler)
				.on(BX.Call.Event.onQoSStateChanged, this.onQoSStateChangedHandler)
				.on(BX.Call.Event.onCallFailure, this.onCallCallFailureHandler)
				.on(BX.Call.Event.onStreamReceived, this.onCallStreamReceivedHandler)
				.on(BX.Call.Event.onStreamRemoved, this.onCallStreamRemovedHandler)
				.on(BX.Call.Event.onJoin, this.onCallJoinHandler)
				.on(BX.Call.Event.onLeave, this.onCallLeaveHandler)
				.on(BX.Call.Event.onDestroy, this.onCallDestroyHandler)
				.on(BX.Call.Event.onHangup, this.onCallHangupHandler)
				.on(BX.Call.Event.onPullEventUserInviteTimeout, this.onCallTimeoutHandler)
				.on(BX.Call.Event.onReconnected, this.onCallReconnectedHandler)
				.on(BX.Call.Event.onReconnecting, this.onCallReconnectingHandler)
				.on(BX.Call.Event.onSwitchTrackRecordStatus, this.onUpdateCallCopilotStateHandler)
				.on(BX.Call.Event.onRecorderStatusChanged, this.onRecorderStatusChangedHandler)
				.on(BX.Call.Event.onChatUsersCountUpdate, this.onChatUsersCountUpdateHandler)
				.on(BX.Call.Event.onAllParticipantsVideoMuted, this.onAllParticipantsVideoMutedHandler)
				.on(BX.Call.Event.onAllParticipantsAudioMuted, this.onAllParticipantsAudioMutedHandler)
				.on(BX.Call.Event.onAllParticipantsScreenshareMuted, this.onAllParticipantsScreenshareMutedHandler)
				.on(BX.Call.Event.onParticipantAudioMuted, this.onParticipantAudioMutedHandler)
				.on(BX.Call.Event.onParticipantVideoMuted, this.onParticipantVideoMutedHandler)
				.on(BX.Call.Event.onParticipantScreenshareMuted, this.onParticipantScreenshareMutedHandler)
				.on(BX.Call.Event.onUserPermissionsChanged, this.onUserPermissionsChangedHandler)
				.on(BX.Call.Event.onRoomSettingsChanged, this.onRoomSettingsChangedHandler)
				.on(BX.Call.Event.onCallConnected, this.onCallConnectedHandler)
				.on(BX.Call.Event.onRecordState, this.onRecordStateHandler)
				.on(BX.Call.Event.onActiveCallNotificationSwitchMicrophoneStatusPress, this.onActiveCallNotificationSwitchMicrophoneStatusPressHandler)
				.on(BX.Call.Event.onActiveCallNotificationHangupButtonPress, this.onActiveCallNotificationHangupButtonPressHandler)
				.on(BX.Call.Event.onSwitchConnectionType, this.onSwitchConnectionTypeHandler)
			;

			// Give transports a pull provider for the grid's per-user subscription snapshot so NQE
			// auto-quality can cap quality at min(grid, nqe) per currently shown user. The closure
			// reads this.callView at call time, so it survives call view recreation / teardown. Only
			// jwt/dev transports implement setVisibleUsersProvider; the optional call is a no-op for
			// the rest.
			this.currentCall.setVisibleUsersProvider?.(() => this.callView?.getVisibleUsers?.());

			this.refreshReactionAvailability();

			this.startMonitoringLogs();
		}

		removeCallEvents()
		{
			if (!this.currentCall)
			{
				return;
			}
			this.currentCall
				.off(BX.Call.Event.onUserInvited, this.onCallUserInvitedHandler)
				.off(BX.Call.Event.onUserJoined, this.onCallUserJoinedHandler)
				.off(BX.Call.Event.onUsersJoined, this.onCallUsersJoinedHandler)
				.off(BX.Call.Event.onUserStateChanged, this.onCallUserStateChangedHandler)
				.off(BX.Call.Event.onUserMicrophoneState, this.onCallUserMicrophoneStateHandler)
				.off(BX.Call.Event.onUserScreenState, this.onCallUserScreenStateHandler)
				.off(BX.Call.Event.onUserCameraState, this.onCallUserCameraStateHandler)
				.off(BX.Call.Event.onUsersLimitExceeded, this.onCallUsersLimitExceededHandler)
				.off(BX.Call.Event.onUserVoiceStarted, this.onCallUserVoiceStartedHandler)
				.off(BX.Call.Event.onUserVoiceStopped, this.onCallUserVoiceStoppedHandler)
				.off(BX.Call.Event.onUserFloorRequest, this.onCallUserFloorRequestHandler)
				.off(BX.Call.Event.onUserEmotion, this.onCallUserEmotionHandler)
				.off(BX.Call.Event.onUserReaction, this.onCallUserReactionHandler)
				.off(BX.Call.Event.onLocalMediaReceived, this.onCallLocalMediaReceivedHandler)
				.off(BX.Call.Event.onLocalMediaStopped, this.onCallLocalMediaStoppedHandler)
				.off(BX.Call.Event.onQoSStateChanged, this.onQoSStateChangedHandler)
				.off(BX.Call.Event.onCallFailure, this.onCallCallFailureHandler)
				.off(BX.Call.Event.onStreamReceived, this.onCallStreamReceivedHandler)
				.off(BX.Call.Event.onStreamRemoved, this.onCallStreamRemovedHandler)
				.off(BX.Call.Event.onJoin, this.onCallJoinHandler)
				.off(BX.Call.Event.onLeave, this.onCallLeaveHandler)
				.off(BX.Call.Event.onDestroy, this.onCallDestroyHandler)
				.off(BX.Call.Event.onHangup, this.onCallHangupHandler)
				.off(BX.Call.Event.onPullEventUserInviteTimeout, this.onCallTimeoutHandler)
				.off(BX.Call.Event.onReconnected, this.onCallReconnectedHandler)
				.off(BX.Call.Event.onReconnecting, this.onCallReconnectingHandler)
				.off(BX.Call.Event.onSwitchTrackRecordStatus, this.onUpdateCallCopilotStateHandler)
				.off(BX.Call.Event.onRecorderStatusChanged, this.onRecorderStatusChangedHandler)
				.off(BX.Call.Event.onChatUsersCountUpdate, this.onChatUsersCountUpdateHandler)
				.off(BX.Call.Event.onAllParticipantsVideoMuted, this.onAllParticipantsVideoMutedHandler)
				.off(BX.Call.Event.onAllParticipantsAudioMuted, this.onAllParticipantsAudioMutedHandler)
				.off(BX.Call.Event.onAllParticipantsScreenshareMuted, this.onAllParticipantsScreenshareMutedHandler)
				.off(BX.Call.Event.onParticipantAudioMuted, this.onParticipantAudioMutedHandler)
				.off(BX.Call.Event.onParticipantVideoMuted, this.onParticipantVideoMutedHandler)
				.off(BX.Call.Event.onParticipantScreenshareMuted, this.onParticipantScreenshareMutedHandler)
				.off(BX.Call.Event.onUserPermissionsChanged, this.onUserPermissionsChangedHandler)
				.off(BX.Call.Event.onRoomSettingsChanged, this.onRoomSettingsChangedHandler)
				.off(BX.Call.Event.onCallConnected, this.onCallConnectedHandler)
				.off(BX.Call.Event.onRecordState, this.onRecordStateHandler)
				.off(BX.Call.Event.onSwitchConnectionType, this.onSwitchConnectionTypeHandler)
			;

			this.destroyReactionService();
		}

		bindNativeCallEvents()
		{
			if (!this.nativeCall)
			{
				return;
			}
			this.nativeCall
				.on('answered', this.onNativeCallAnsweredHandler)
				.on('ended', this.onNativeCallEndedHandler)
				.on('muted', this.onNativeCallMutedHandler)
				.on('videointent', this.onNativeCallVideoIntentHandler)
			;
		}

		async prepareWidgetLayer()
		{
			if (uicomponent.widgetLayer() && this.rootWidget)
			{
				return this.rootWidget;
			}

			const telephony = window.mtelephony;
			const telephonyCard = telephony?.ui;
			const telephonyWidget = telephonyCard?.rootWidget;
			if (telephony?.callId && (telephonyWidget || telephonyCard?.indicatorView))
			{
				this.interruptedTelephonyCallId = telephony.callId;
			}

			if (uicomponent.widgetLayer())
			{
				try
				{
					await uicomponent.widgetLayer().close();
					if (telephonyWidget && telephonyCard.rootWidget === telephonyWidget)
					{
						telephonyCard.rootWidget = null;
					}
				}
				catch (error)
				{
				}
			}

			return uicomponent.createWidgetLayer('layout', { backdrop: {} });
		}

		enqueueWidgetLayerOp(fn)
		{
			const prev = this.widgetLayerQueue || Promise.resolve();
			const result = prev.then(() => fn(), () => fn());
			this.widgetLayerQueue = result.then(() => {}, () => {});

			return result;
		}

		openWidgetLayer()
		{
			return this.enqueueWidgetLayerOp(() => new Promise((resolve, reject) => {
				this.prepareWidgetLayer()
					.then((rootWidget) => {
						// Publish the reference before setListener() and show(): an onViewRemoved during
						// show() must see this layer, and a failed show() must leave it closable.
						this.rootWidget = rootWidget;

						rootWidget.setListener((eventName) => {
							if (eventName !== 'onViewRemoved')
							{
								return;
							}

							if (this.rootWidget !== rootWidget)
							{
								return;
							}

							this.widgetLayerTeardownPending = true;
							this.enqueueWidgetLayerOp(() => {
								if (this.rootWidget !== rootWidget)
								{
									return Promise.resolve();
								}

								if (uicomponent.widgetLayer())
								{
									return uicomponent.widgetLayer().close().then(() => {
										if (this.rootWidget === rootWidget)
										{
											this.rootWidget = null;
											this.widgetLayerTeardownPending = false;
										}
									}, () => {
										// close() failed: keep the layer, but let it anchor toasts again.
										if (this.rootWidget === rootWidget)
										{
											this.widgetLayerTeardownPending = false;
										}
									});
								}

								this.rootWidget = null;
								this.widgetLayerTeardownPending = false;

								return Promise.resolve();
							});
						});

						return uicomponent.widgetLayer().show().then(() => rootWidget);
					})
					.then(() => {
						// A teardown queued while this open was in flight must win: reject instead of
						// letting the start chain build a call view over a layer that is closing.
						if (this.widgetLayerTeardownPending)
						{
							reject({ code: WidgetLayerError.removed });

							return;
						}

						this.widgetLayerTeardownPending = false;
						resolve();
					})
					.catch((error) => reject(error));
			}));
		}

		openCallView(viewProps = {}, showLocalVideo)
		{
			if (this.callViewPromise)
			{
				return this.callViewPromise;
			}

			this.callViewPromise = new Promise((resolve, reject) => {
				this.openWidgetLayer()
					.then(() => {
						if (!this.rootWidget)
						{
							this.callViewPromise = null;
							reject({ code: WidgetLayerError.removed });

							return;
						}

						CallUtil.warn('creating new CallLayout');
						this.callView = new CallLayout(viewProps);
						this.rootWidget.showComponent(this.callView);

						// Share the QoS collector with the layout so the local-user tile
						// can supply live metric data to the debug drawer (Phase 2, P2.T3).
						if (QoSConfig.isSupported())
						{
							this.callView.setQoSCollector(this._qosCollector);
						}
						this.callViewPromise = null;

						const style = 'background-color: #AA00AA; color: white;';
						console.log(`%c[debug] Time from click 'Start call' to show call card: ${Date.now() - this.onConnectToCallClick} ms`, style);
						this.onCallViewRenderToMediaReceived = Date.now();

						const localUserData = CallUtil.userData[env.userId];
						if (localUserData)
						{
							this.callView.setUserData({
								[env.userId]: localUserData,
							});
						}
						else
						{
							CallUtil.getUser(this.currentCall?.id, env.userId).then((userData) => {
								this.callView.setUserData({
									[env.userId]: userData,
								});
							});
						}

						if (showLocalVideo && this.localVideoStream)
						{
							this.callView.setVideoStreams([{id: env.userId, stream: this.localVideoStream, mirrorLocalVideo: (MediaDevices.cameraDirection === 'front')}]);
						}

						if (CallUtil.getSdkAudioManager().currentDevice !== AUDIO_DEVICE.BLUETOOTH)
						{
							this.selectedAudioDeviceOnIncoming = viewProps.isVideoCall !== false
								? DEFAULT_DEVICE
								: AUDIO_DEVICE.RECEIVER;
							CallUtil.getSdkAudioManager().selectAudioDevice(this.selectedAudioDeviceOnIncoming);
							this.callView.setSoundOutputDevice(CallUtil.getSdkAudioManager().currentDevice);
						}
						this.startCheckOutputDevice();

						BX.postComponentEvent('CallEvents::viewOpened', []);
						BX.postWebEvent('CallEvents::viewOpened', {});

						if (this.pendingToast && this.rootWidget)
						{
							Notification.showToastWithParams(this.pendingToast, this.rootWidget);
							this.pendingToast = null;
						}

						resolve();
					})
					.catch((error) => {
						CallUtil.error(error);
						this.callViewPromise = null;
						reject(error);
					});
			});

			return this.callViewPromise;
		}

		async fold()
		{
			if (!this.currentCall || !this.callView)
			{
				return;
			}
			let associatedAvatar = `${pathToExtension}img/blank.png`;
			if (this.currentCall.associatedEntity
				&& this.currentCall.associatedEntity.avatar
				&& !CallUtil.isAvatarBlank(this.currentCall.associatedEntity.avatar)
			)
			{
				associatedAvatar = encodeURI(CallUtil.makeAbsolute(this.currentCall.associatedEntity.avatar));
			}
			await uicomponent.widgetLayer().hide();
			callInterface.indicator().setMode('active');
			callInterface.indicator().imageUrl = associatedAvatar;
			callInterface.indicator().show();
			this.indicatorShown = true;
			callInterface.indicator().once('tap', () => this.unfold());
			this.changeProximitySensorStatus(false);

			BX.postComponentEvent('CallEvents::viewClosed', []);
			BX.postWebEvent('CallEvents::viewClosed', {});
		}

		closeIndicator()
		{
			// The native indicator slot is shared with telephony.
			if (!this.indicatorShown)
			{
				return;
			}
			callInterface.indicator().close();
			this.indicatorShown = false;
		}

		async restoreTelephonyView()
		{
			const callId = this.interruptedTelephonyCallId;
			this.interruptedTelephonyCallId = null;
			const telephony = window.mtelephony;
			if (!callId || telephony?.callId !== callId)
			{
				return;
			}

			const telephonyCard = telephony.ui;
			if (telephonyCard.indicatorView)
			{
				telephonyCard.closeIndicator();
				telephonyCard.showIndicator();

				return;
			}

			await telephonyCard.expand();
			if (!telephony.callId && telephony.ui === telephonyCard)
			{
				await telephonyCard.close();
			}
		}

		async unfold()
		{
			this.closeIndicator();
			if (!this.currentCall || !this.callView)
			{
				return;
			}

			try
			{
				const widgetLayer = uicomponent.widgetLayer();
				if (!widgetLayer || !this.rootWidget)
				{
					throw new Error('widgetLayer: widget layer is not available');
				}

				await widgetLayer.show();
			}
			catch (error)
			{
				CallUtil.error('CallController.unfold: failed to restore call view', error);
				this.clearEverything();

				return;
			}

			this.changeProximitySensorStatus(true);

			this.callView.onReturnFromFold?.();

			BX.postComponentEvent('CallEvents::viewOpened', []);
			BX.postWebEvent('CallEvents::viewOpened', {});
		}

		startCallTimer()
		{
			this.callTimerInterval = setInterval(() => {
				callInterface.indicator().setTime(CallUtil.formatSeconds((Date.now() - this.callStartTime) / 1000));
			}, 1000);
		}

		stopCallTimer()
		{
			clearTimeout(this.callTimerInterval);
			this.callTimerInterval = null;
		}

		getCallUsers(includeSelf)
		{
			if (!this.currentCall)
			{
				return [];
			}
			const result = Object.keys(this.currentCall.getUsersStates());
			if (includeSelf)
			{
				result.push(this.currentCall.userId);
			}

			return result;
		}

		getMaxActiveCallUsers()
		{
			const userStates = this.currentCall.getUsersStates();
			let activeUsers = [];

			for (let userId in userStates)
			{
				if (userStates.hasOwnProperty(userId))
				{
					if (
						userStates[userId] !== BX.Call.UserState.Declined
						&& userStates[userId] !== BX.Call.UserState.Busy
						&& userStates[userId] !== BX.Call.UserState.Unavailable
					)
					{
						activeUsers.push(userId);
					}
				}
			}
			return activeUsers;
		}

		getActiveCallUsers()
		{
			const userStates = this.currentCall.getUsersStates();
			let activeUsers = [];

			for (let userId in userStates)
			{
				if (userStates.hasOwnProperty(userId))
				{
					if (
						userStates[userId] === BX.Call.UserState.Connected
						|| userStates[userId] === BX.Call.UserState.Connecting
						|| userStates[userId] === BX.Call.UserState.Calling
					)
					{
						activeUsers.push(userId);
					}
				}
			}
			return activeUsers;
		}

		onCallUserNameUpdate(params)
		{
			const { userId, name } = params;

			// Durability: keep the store fresh so a full rejoin (hard-disconnect -> onUsersJoined)
			// and a rename before the screen opens both resolve to the new name.
			CallUtil.setAuthoritativeUserName(userId, name);

			if (this.callView)
			{
				this.callView.setUserData({
					[userId]: { name },
				});
			}
		}

		onImMessagesCounter(counter)
		{
			this.chatCounter = counter;
			if (this.callView)
			{
				this.callView.setChatCounter(counter);
			}
		}

		onSetCurrentUser(userData)
		{
			CallUtil.setUserData(userData);

			if (this.callView)
			{
				this.callView.setUserData(userData);
			}
		}

		applyGuestIdentity(data)
		{
			const user = data?.user;
			if (user?.id)
			{
				// Only whitelisted snake_case fields: the REST guest object carries color:'' and camelCase
				// keys, and merging it whole would repaint the guest's own tile. Blank values are
				// dropped rather than written: setUserData merges, so undefined would erase a known name.
				const userData = {};
				if (user.name)
				{
					userData.name = user.name;
				}
				if (!CallUtil.isAvatarBlank(user.avatar))
				{
					userData.avatar = user.avatar;
				}
				if (!CallUtil.isAvatarBlank(user.avatarHr))
				{
					userData.avatar_hr = user.avatarHr;
				}

				if (Object.keys(userData).length > 0)
				{
					CallUtil.setUserData({ [user.id]: userData });
				}
			}

			if (data?.userToken)
			{
				tokenManager.setUserToken(data.userToken);
			}
		}

		async onGuestIdentified(data)
		{
			const dialogId = data?.dialogId;

			if (!dialogId)
			{
				// TODO: replace console.warn with project logger when available
				console.warn('[CallController] guestIdentified: invalid payload', data);

				return;
			}

			this.applyGuestIdentity(data);

			if (this.currentCall?.associatedEntity?.id === dialogId)
			{
				return;
			}

			let call = callEngine.getCallWithDialogId(dialogId);

			if (call === undefined)
			{
				// Engine is empty for a guest — query the server for an active call in this chat.
				let response;
				try
				{
					response = await BX.ajax.runAction('call.Call.tryJoinCall', {
						data: {
							entityType: 'chat',
							entityId: String(dialogId),
							provider: BX.Call.Provider.Bitrix,
							callType: BX.Call.Type.Instant,
						},
					});
				}
				catch (error)
				{
					// TODO: replace console.warn with project logger when available
					console.warn('[CallController] guestIdentified: tryJoinCall request failed', error);

					return;
				}

				const responseData = response?.data;
				if (!responseData?.success)
				{
					// TODO: replace console.warn with project logger when available
					console.warn('[CallController] guestIdentified: no active call for dialog', dialogId);

					return;
				}

				call = callEngine.instantiateCall(
					responseData.call,
					responseData.connectionData,
					responseData.users,
					responseData.logToken,
					responseData.userData,
				);
			}

			if (!call?.associatedEntity)
			{
				// TODO: replace console.warn with project logger when available
				console.warn('[CallController] guestIdentified: call without associatedEntity', dialogId);

				return;
			}

			const callInfo = {
				isVideoEnabled: true,
				callId: call.id,
				callUuid: call.uuid,
				associatedEntity: call.associatedEntity,
				mustCreate: false,
			};

			this.joinCall(callInfo);
		}

		onAppActive()
		{
			this.isAppPaused = false;
			if (this.callView)
			{
				this.callView.setAppActiveState(true);
			}
			CallUtil.log('onAppActive');
			if (!this.currentCall)
			{
				CallUtil.warn('no current call');

				return;
			}

			const push = Application.getLastNotification();

			if (
				Application.getPlatform() === 'android'
				&& BX.type.isFunction(this.currentCall.isReady)
				&& !this.currentCall.isReady()
				&& push.hasOwnProperty('id')
				&& push.id.startsWith('IM_CALL_')
			)
			{
				CallUtil.log('check push');
				try
				{
					const pushParams = JSON.parse(push.params);
					CallUtil.log(pushParams);

					const callFields = pushParams.PARAMS.call;
					const isVideo = pushParams.PARAMS.video;
					const callId = callFields.ID;

					if (callId == this.currentCall.id)
					{
						CallUtil.warn('auto-answer B');
						this.answerCurrentCall(isVideo);
					}
				}
				catch (e)
				{
					// do nothing
					CallUtil.error(e);
				}
			}
			else
			{
				CallUtil.log('onAppActive');
				this.currentCall.log('onAppActive');
				this.currentCall.setVideoPaused(false);
				this.restartCurrentCallVideoCapture();
			}
		}

		/**
		 * Going into the background leaves the camera flag up while the capture is gone, so the peer
		 * gets a live track with no frames. Asks the transport to take the capture back; the outcome
		 * is awaited only to keep the local side in step with it.
		 *
		 * Called after setVideoPaused(false) and never before it: unpausing must happen whatever the
		 * restart ends with (ADR, section 3).
		 */
		restartCurrentCallVideoCapture()
		{
			const call = this.currentCall;
			// By the operation and not by the type of the call: the transports of a group call do not
			// carry it and must stay untouched.
			if (!call || !BX.type.isFunction(call.restartVideoCapture))
			{
				return;
			}

			call.restartVideoCapture()
				.then((outcome) => {
					// The button may only go out when the transport lowered its own flag: at 'deferred'
					// the camera is dead but still reported as on, and at 'unchanged' the state of the
					// camera was not touched at all. The outcome of a call that has already been
					// replaced belongs to nobody: acting on it would show a foreign state.
					if (outcome !== 'cameraDisabled' || this.currentCall !== call)
					{
						return;
					}

					this.callView?.setCameraState(false);
					this.changeProximitySensorStatus(this.canProximitySensorBeEnabled, null, false);
				})
				.catch((error) => {
					// A handler of the application lifecycle must survive whatever the transport hands back.
					CallUtil.error(error);
				});
		}

		onAppPaused()
		{
			this.isAppPaused = true;
			if (!this.currentCall)
			{
				return;
			}
			if (this.callView)
			{
				this.callView.setAppActiveState(false);
			}

			CallUtil.log('onAppPaused');
			this.currentCall.log('onAppPaused');
			this.currentCall.setVideoPaused(true);
		}

		onProximitySensor()
		{
			if (!this.currentCall || this.isAppPaused)
			{
				return;
			}

			if (device.proximityState)
			{
				this.currentCall.setVideoPaused(true);
			}
			else
			{
				this.currentCall.setVideoPaused(false);
			}
		}

		showActiveVpnNotification()
		{
			Notification.showToastWithParams(
				{
					message: Loc.getMessage('CALLMOBILE_MESSAGE_VPN_IS_ACTIVE'),
					time: 10,
					position: 'top',
					offset: 15,
					backgroundColor: '#e79b2b',
				},
				this.getToastAnchor(),
			);
		}

		isVpnACtive()
		{
			if(
				device &&
				typeof device.isVPNConnectionActive === 'function' &&
				device.isVPNConnectionActive() &&
				this.callView
			)
			{
				return true;
			}
			else
			{
				return false;
			}
		}

		checkActiveVpn()
		{
			if(this.isVpnACtive())
			{
				this.showActiveVpnNotification();
			}
		}

		/**
		 * Starts the periodic native WebRTC stats polling for QoS collection.
		 *
		 * Polls every 3 000 ms (matching the web-side interval) by calling
		 * `call.getPeerConnectionStats()` for group calls or
		 * `call.peerConnection.getStats()` for 1-on-1 calls.
		 *
		 * The raw result is normalised by `normaliseNativeStats` and fed into
		 * the existing `onCallRTCStatsReceived` pipeline (collect → ReportStats
		 * → local diagnostic → resolver → UI).
		 *
		 * Guards:
		 *   - No-op when QoSConfig.isSupported() is false.
		 *   - No-op when the interval is already running.
		 *   - Stops itself after QOS_POLLING_MAX_CONSECUTIVE_MISSES empty ticks:
		 *     the native stats API is absent on this call type (or stably null),
		 *     so there is nothing left to poll for. A peer connection that is
		 *     merely not ready yet still gets those retries first, and any tick
		 *     that returns stats resets the counter. A stop is not permanent:
		 *     onCallReconnected() and onCallLocalMediaReceived() call this again, so
		 *     a supported API that was empty only until outgoing media started (its
		 *     sender stats appear once media is sent) resumes polling then.
		 */
		_startQoSStatsPolling()
		{
			if (!QoSConfig.isSupported() || this._qosStatsPollingInterval !== null)
			{
				return;
			}

			// Whether we have already logged the "unavailable" warning this session.
			let _unavailableLogged = false;
			// Consecutive ticks that produced no stats; polling stops once it caps. Kept
			// on the instance (not a closure local) so onCallLocalMediaReceived() can clear
			// the budget while the interval is still running — otherwise a stop already
			// counting down would fire on the next empty tick even after media started.
			this._qosPollConsecutiveMisses = 0;

			const QOS_POLLING_INTERVAL_MS = 3000;
			// ~30 s of retries before giving up, so a slow-to-start peer connection
			// is not cut off while a truly absent stats API stops wasting wakeups.
			const QOS_POLLING_MAX_CONSECUTIVE_MISSES = 10;

			this._qosStatsPollingInterval = setInterval(() => {
				const call = this.currentCall;
				// Native stats methods live on the underlying native call object, NOT on the
				// JS wrapper: bitrix calls hold it as `bitrixCallDev` (JNBXCall); plain/1-on-1
				// may expose a peerConnection handle on the native object.
				const native = call ? call.bitrixCallDev : null;
				if (!call)
				{
					return;
				}

				let raw = null;

				// Resolve the stats source across call types/wrappers (defensive).
				if (typeof call.getPeerConnectionStats === 'function')
				{
					try { raw = call.getPeerConnectionStats(); } catch (e) { /* native not ready */ }
				}
				else if (native && typeof native.getPeerConnectionStats === 'function')
				{
					// Group bitrix call: native JNCall.getPeerConnectionStats().
					try { raw = native.getPeerConnectionStats(); } catch (e) { /* native not ready */ }
				}
				else if (native && typeof native.getStats === 'function')
				{
					// 1-on-1 native: JNPeerConnection.getStats() (synchronous on this bridge).
					try { raw = native.getStats(); } catch (e) { /* native not ready */ }
				}
				else if (native && native.peerConnection && typeof native.peerConnection.getStats === 'function')
				{
					try { raw = native.peerConnection.getStats(); } catch (e) { /* native not ready */ }
				}
				else if (call.peerConnection && typeof call.peerConnection.getStats === 'function')
				{
					try { raw = call.peerConnection.getStats(); } catch (e) { /* native not ready */ }
				}

				// A tick counts as useful only when it yields a non-null normalised
				// snapshot. The native API can hand back a present-but-empty shape
				// (e.g. { SENDER: null, RECEIVER: null }) that normalises to null, so
				// gate the give-up counter on the snapshot, not on the raw result.
				const snapshot = (raw === null || raw === undefined) ? null : normaliseNativeStats(raw);

				if (!snapshot)
				{
					if (!_unavailableLogged)
					{
						_unavailableLogged = true;
						console.info('[QoS] native getStats unavailable on this call type — QoS inactive');
					}

					// Do not spend the give-up budget while the call is reconnecting:
					// the peer connection is expected to be gone briefly and will
					// return, and onCallReconnected() restarts polling anyway. Only
					// steady misses outside reconnect mean the stats API is truly
					// absent on this call type.
					if (!this.isReconnecting)
					{
						this._qosPollConsecutiveMisses++;
						if (this._qosPollConsecutiveMisses >= QOS_POLLING_MAX_CONSECUTIVE_MISSES)
						{
							console.info(
								`[QoS] no native stats after ${this._qosPollConsecutiveMisses} attempts — stopping polling`,
							);
							this._stopQoSStatsPolling();
						}
					}

					return;
				}

				// Real stats this tick: reset the give-up counter and feed the pipeline.
				this._qosPollConsecutiveMisses = 0;
				this.onCallRTCStatsReceived(snapshot);
			}, QOS_POLLING_INTERVAL_MS);
		}

		/**
		 * Stops the native stats polling interval and resets the handle.
		 * Safe to call when the interval is not running.
		 */
		_stopQoSStatsPolling()
		{
			if (this._qosStatsPollingInterval !== null)
			{
				clearInterval(this._qosStatsPollingInterval);
				this._qosStatsPollingInterval = null;
			}
		}

		startConnectionQualityCheck()
		{
			try
			{
				if (
					this.connectionQualityCheckTimeout
					|| typeof DeviceMetricsCollector === 'undefined'
				)
				{
					return;
				}

				this.connectionQualityStatsCollector = new DeviceMetricsCollector();
				this.connectionQualityStatsCollector.startCollection({
					disconnectsTimeIntervalsInSeconds: [60, 300],
				});
				this.connectionQualityCheckTimeout = setTimeout(() => {
					try
					{
						const stats = this.connectionQualityStatsCollector.getStats();
						if (CallUtil.isConnectionStatsPoor(stats))
						{
							this.showPoorConnectionToast();
						}
					}
					catch (e)
					{
						CallUtil.error('connectionQualityCheck error', e);
					}
					finally
					{
						this.stopConnectionQualityCheck();
					}
				}, 500);
			}
			catch (e)
			{
				CallUtil.error('startConnectionQualityCheck error', e);
			}
		}

		stopConnectionQualityCheck()
		{
			if (this.connectionQualityCheckTimeout)
			{
				clearTimeout(this.connectionQualityCheckTimeout);
				this.connectionQualityCheckTimeout = null;
			}

			if (
				this.connectionQualityStatsCollector
				&& typeof this.connectionQualityStatsCollector.stopCollection === 'function'
			)
			{
				this.connectionQualityStatsCollector.stopCollection();
			}

			this.connectionQualityStatsCollector = null;
		}

		getMonitoringConfig(call)
		{
			return {
				token: call.monitoringJwtToken || '',
				userId: env.userId,
				sessionId: call.uuid || '',
				env: call.monitoringEnvironment || '',
				region: call.monitoringRegion || '',
			};
		}

		// Lifecycle logs start together with the call-events subscription: events before the connection
		// is established (local media, dialing timeout, call failure) happen earlier than onCallConnected,
		// and without an early start their records would be silently lost.
		startMonitoringLogs()
		{
			const call = this.currentCall;
			if (!call || this.monitoringLogsCollector)
			{
				return;
			}

			if (CallSettingsManager.isMetricsLogsEnabled !== true || !call.monitoringLogsServerUrl)
			{
				return;
			}

			this.monitoringLogsCollector = new MonitoringLogsCollector({
				...this.getMonitoringConfig(call),
				logsServerUrl: call.monitoringLogsServerUrl,
			});

			this.monitoringLogsCollector.start();
		}

		startMonitoring()
		{
			const call = this.currentCall;
			if (!call)
			{
				return;
			}

			this.startMonitoringLogs();

			if (this.monitoringCollector)
			{
				return;
			}

			if (CallSettingsManager.isMetricsEnabled !== true || !call.monitoringServerUrl)
			{
				return;
			}

			this.monitoringCollector = new MonitoringCollector({
				...this.getMonitoringConfig(call),
				serverUrl: call.monitoringServerUrl,
				call,
			});

			if (this.monitoringLogsCollector)
			{
				this.monitoringCollector.setLogsCollector(this.monitoringLogsCollector);
			}

			this.monitoringCollector.start();
		}

		addMonitoringLog(message, level = LOG_LEVEL.INFO)
		{
			if (this.monitoringCollector)
			{
				this.monitoringCollector.log(message, level);
			}
			else if (this.monitoringLogsCollector)
			{
				this.monitoringLogsCollector.addLog(message, level);
			}
		}

		stopMonitoring()
		{
			if (this.monitoringCollector)
			{
				this.monitoringCollector.stop();
				this.monitoringCollector.sendAndRestart(false);
				this.monitoringCollector = null;
			}

			if (this.monitoringLogsCollector)
			{
				this.monitoringLogsCollector.stop();
				this.monitoringLogsCollector.sendAndRestart(false);
				this.monitoringLogsCollector = null;
			}
		}

		restartMonitoring()
		{
			this.stopMonitoring();
			this.startMonitoring();
		}

		startAnswerConnectionTimeout()
		{
			if (this.poorConnectionWarningShown)
			{
				return;
			}

			this.stopAnswerConnectionTimeout();

			this.answerConnectionTimeout = setTimeout(() => {
				this.answerConnectionTimeout = null;
				this.showPoorConnectionToast();
			}, ANSWER_CONNECTION_TIMEOUT_MS);
		}

		stopAnswerConnectionTimeout()
		{
			if (!this.answerConnectionTimeout)
			{
				return;
			}

			clearTimeout(this.answerConnectionTimeout);
			this.answerConnectionTimeout = null;
		}

		showPoorConnectionToast()
		{
			if (this.poorConnectionWarningShown)
			{
				return;
			}

			this.poorConnectionWarningShown = true;
			this.stopAnswerConnectionTimeout();

			const toastParams = {
				message: Loc.getMessage('CALLMOBILE_MESSAGE_POOR_CONNECTION_HINT'),
				time: 10,
				position: 'top',
				offset: 15,
				backgroundColor: '#e79b2b',
			};

			Notification.showToastWithParams(toastParams, this.getToastAnchor());
		}

		onActiveCallNotificationSwitchMicrophoneStatusPress()
		{
			this.onMicButtonClick();
		}

		onActiveCallNotificationHangupButtonPress()
		{
			this.onHangupButtonClick();
		}

		onSwitchConnectionType()
		{
			this.addMonitoringLog('Connection type switched', LOG_LEVEL.WARNING);

			if (!this.callView || !this.currentCall)
			{
				return;
			}

			if (this.currentCall instanceof PlainCallJwt)
			{
				this.switchMediaOnConnectionType();
			}
		}

		/**
		 * Explains to a participant that a moderator has prohibited the device for everyone.
		 *
		 * @param {'MIC'|'CAM'} device
		 * @returns {string}
		 */
		getBroadcastProhibitedHint(device)
		{
			const gender = this.lastCalledChangeSettingsUserGender === 'F' ? 'F' : 'M';

			return Loc.getMessage(`CALLMOBILE_ADMIN_NOT_ALLOWED_TURN_ON_${device}_HINT_${gender}`, {
				'#NAME#': this.lastCalledChangeSettingsUserName,
			});
		}

		onMicButtonClick()
		{
			if (!this.currentCall)
			{
				return;
			}

			const muted = !this.currentCall.isMuted();

			if (!muted && !CallUtil.havePermissionToBroadcast('mic'))
			{
				this.__createHintControlToast({
					message: this.getBroadcastProhibitedHint('MIC'),
				});
				return;
			}

			const analyticsEvent = muted ? Analytics.AnalyticsEvent.micOff : Analytics.AnalyticsEvent.micOn;

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(analyticsEvent)
				.setType(this.getCallType())
				.setSection(Analytics.AnalyticsSection.callWindow)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

			analytics.send();
			this.muteMicDevice(muted);
		}

		muteMicDevice(muted)
		{

			this.currentCall.setMuted(muted);

			this.callView.setMuted(muted);
			if (this.nativeCall)
			{
				this.nativeCall.mute(muted);
			}
			if (this.currentCall.updateActiveCallNotificationMicrophoneStatus)
			{
				this.currentCall.updateActiveCallNotificationMicrophoneStatus({ isMicrophoneEnabled: !muted });
			}
		}

		toggleCameraBeforeCallJoined()
		{
			const startRequired = (!this.localVideoPromise && this.localVideoRequired && !this.localVideoStream)
				|| (!this.localVideoPromise && !this.localVideoRequired && !this.localVideoStream);
			const pauseRequired = (this.localVideoPromise && this.localVideoRequired)
				|| (!this.localVideoPromise && this.localVideoRequired && this.localVideoStream);
			const resumeRequired = this.localVideoPromise && !this.localVideoRequired;

			if (startRequired)
			{
				this.localVideoRequired = true;
				this.switchCameraDeviceState(true);
				this.maybeShowLocalVideo(true).then(() => {
					this.localVideoPromise = null;
				}).catch((error) => {
					CallUtil.error(error);
					if (error instanceof DeviceAccessError)
					{
						CallUtil.showDeviceAccessConfirm(true, () => Application.openSettings());
						this.switchCameraDeviceState(false);
					}
				});
			}
			else if (pauseRequired)
			{
				this.localVideoRequired = false;
				this.switchCameraDeviceState(false);
				this.callView.setVideoStreams([{id: env.userId, stream: null}]);
				if (!this.localVideoPromise)
				{
					this.stopLocalVideoStream(true);
				}
			}
			else if (resumeRequired)
			{
				this.localVideoRequired = true;
				this.switchCameraDeviceState(true);
			}
			else
			{
				this.switchCameraDeviceState(false);
				this.callView.setVideoStreams([{id: env.userId, stream: null}]);
				this.stopLocalVideoStream(true);
			}
		}

		async onCameraButtonClick()
		{
			const isCallCreating = this.startCallPromise && !this.currentCall;
			const isCallConnecting = this.currentCall?.joinStatus !== BX.Call.JoinStatus.Local;
			const isCallInitializing = isCallCreating || isCallConnecting;

			if (isCallInitializing)
			{
				this.toggleCameraBeforeCallJoined();

				return;
			}

			if (!this.currentCall)
			{
				return;
			}

			if (!CallUtil.havePermissionToBroadcast('cam'))
			{
				this.__createHintControlToast({
					message: this.getBroadcastProhibitedHint('CAM'),
				});

				return;
			}

			const cameraEnabled = !this.currentCall.isVideoEnabled();

			const analyticsEvent = cameraEnabled
				? Analytics.AnalyticsEvent.cameraOn
				: Analytics.AnalyticsEvent.cameraOff;

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(analyticsEvent)
				.setType(this.getCallType())
				.setSection(Analytics.AnalyticsSection.callWindow)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

			analytics.send();

			if (this.callWithLegacyMobile)
			{
				this.__createErrorControlToast(BX.message('MOBILE_CALL_NO_CAMERA_WITH_LEGACY_APP'));

				return;
			}

			try
			{
				await this.switchCameraDeviceState(cameraEnabled);
			}
			catch (err)
			{
				console.error(err);
			}
			finally
			{

			}
		}

		onReplaceCameraClick()
		{
			if (!this.currentCall && !this.currentCall.videoEnabled)
			{
				return;
			}
			this.currentCall.switchCamera();
			if (Application.getPlatform() === 'android')
			{
				setTimeout(() => this.callView.setMirrorLocalVideo(this.currentCall.isFrontCameraUsed()), 1000);
			}
			else
			{
				this.callView.setHideLocalVideo(true);
				setTimeout(() => {
					this.callView.setMirrorLocalVideo(this.currentCall.isFrontCameraUsed());
					this.callView.setHideLocalVideo(false);
				}, 100);
			}
		}

		onChatButtonClick()
		{
			this.fold().then(() => {
				if (this.currentCall)
				{
					const analytics = new AnalyticsEvent()
						.setTool(Analytics.AnalyticsTool.im)
						.setCategory(Analytics.AnalyticsCategory.call)
						.setEvent(Analytics.AnalyticsEvent.clickChat)
						.setType(this.getCallType())
						.setSection(Analytics.AnalyticsSection.callWindow)
						.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

					analytics.send();

					BX.postComponentEvent('onOpenDialog', [{ dialogId: this.currentCall.associatedEntity.id }, true], 'im.recent');
					BX.postComponentEvent('ImMobile.Messenger.Dialog:open', [{ dialogId: this.currentCall.associatedEntity.id }], 'im.messenger');
				}
			});
		}

		onPrivateChatButtonClick(userId)
		{
			this.fold().then(() => {
				BX.postComponentEvent('onOpenDialog', [{ dialogId: userId }, true], 'im.recent');
				BX.postComponentEvent('ImMobile.Messenger.Dialog:open', [{ dialogId: userId }], 'im.messenger');
			});
		}

		onFloorRequestButtonClick()
		{
			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.handOn)
				.setType(this.getCallType())
				.setSection(Analytics.AnalyticsSection.callWindow)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

			analytics.send();

			const floorState = this.callView.getUserFloorRequestState(env.userId);
			const talkingState = this.callView.getUserTalking(env.userId);

			this.callView.setUserFloorRequestState(env.userId, !floorState);

			if (this.currentCall)
			{
				this.currentCall.requestFloor(!floorState);
			}

			clearTimeout(this.callViewFloorRequestTimeout);
			if (talkingState && !floorState)
			{
				this.callViewFloorRequestTimeout = setTimeout(() => {
					if (this.currentCall)
					{
						this.currentCall.requestFloor(false);
					}
					// The transport does not echo the user's own hand back, so the own tile is lowered here
					this.callView?.setUserFloorRequestState(env.userId, false);
				}, 1500);
			}
		}

		onAllowSpeakPermissionButtonClick(userId)
		{
			// Optimistic, as on the web (#onAllowSpeakPermissionClickedHandler): the button leaves
			// the row on the tap, not on the server round trip.
			this.callView?.setUserPermissionToSpeakState(userId, true);

			if (!this.allowSpeakPermission(userId, true))
			{
				// The command never went out (ERR-002, or the participant had already left). Put the
				// button back: a vanished button reports a grant that did not happen, and no server
				// event is coming to correct it. Same rule as changeSettings (AC-030/AC-031).
				this.callView?.setUserPermissionToSpeakState(userId, false);
			}
		}

		onAnswerButtonClick(useVideo)
		{
			console.log('CallController.onAnswerButtonClick');
			CallUtil.log('onAnswerButtonClick');

			if (!this.currentCall)
			{
				CallUtil.error('CallController.onAnswerButtonClick: no current call to answer');
				this.clearEverything();

				return;
			}

			this.sendJoinCallAnalytics(
				Analytics.AnalyticsStatus.success,
				{
					video: useVideo,
					audio: this.currentCall.isMuted(),
				},
				Analytics.AnalyticsSection.callPopup,
				Analytics.AnalyticsElement.answerButton,
			);
			this.ignoreJoinAnalyticsEvent = true;

			this.answerCurrentCall(useVideo);
			if (this.nativeCall)
			{
				CallUtil.log('looks like the native call is not answered , calling answer');
				this.ignoreNativeCallAnswer = true;
				this.nativeCall.answer();
			}
		}

		onHangupButtonClick()
		{
			this.stopAnswerConnectionTimeout();

			if (this.currentCall)
			{
				const analytics = new AnalyticsEvent()
					.setTool(Analytics.AnalyticsTool.im)
					.setCategory(Analytics.AnalyticsCategory.call)
					.setEvent(Analytics.AnalyticsEvent.disconnect)
					.setType(this.getCallType())
					.setSection(Analytics.AnalyticsSection.callWindow)
					.setSubSection(Analytics.AnalyticsSubSection.finishButton)
					.setStatus(Analytics.AnalyticsStatus.quit)
					.setP1(
						this.currentCall.isVideoEnabled()
							? Analytics.AnalyticsEvent.cameraOn
							: Analytics.AnalyticsEvent.cameraOff,
					)
					.setP2(
						this.currentCall.isMuted()
							? Analytics.AnalyticsEvent.micOff
							: Analytics.AnalyticsEvent.micOn,
					)
					.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

				this.ignoreLeaveAnalyticsEvent = true;
				analytics.send();

				this.currentCall.hangup();
			}
			this.clearEverything();
		}

		onFinishForAllButtonClick()
		{
			if (this.finishForAllInFlight === true)
			{
				return;
			}
			this.finishForAllInFlight = true;

			if (!this.currentCall)
			{
				this.finishForAllInFlight = false;

				return;
			}

			const callId = this.currentCall?.id ?? null;
			const callUuid = this.currentCall?.uuid ?? null;
			if (!callId && !callUuid)
			{
				CallUtil.error('call.CallManager.finish skipped: current call has no id/uuid');
				this.finishForAllInFlight = false;

				return;
			}

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.disconnect)
				.setType(this.getCallType())
				.setSection(Analytics.AnalyticsSection.callWindow)
				.setSubSection(Analytics.AnalyticsSubSection.finishButton)
				.setStatus(Analytics.AnalyticsStatus.finishedForAll)
				.setElement(Analytics.AnalyticsElement.finishForAllButton)
				.setP1(
					this.currentCall.isVideoEnabled()
						? Analytics.AnalyticsEvent.cameraOn
						: Analytics.AnalyticsEvent.cameraOff,
				)
				.setP2(
					this.currentCall.isMuted()
						? Analytics.AnalyticsEvent.micOff
						: Analytics.AnalyticsEvent.micOn,
				)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));
			analytics.send();

			const finishData = {};
			if (callId)
			{
				finishData.callId = callId;
			}
			if (callUuid)
			{
				finishData.callUuid = callUuid;
			}

			callEngine.getRestClient()
				.callMethod('call.CallManager.finish', finishData)
				.then((response) => {
					const error = response.error();
					if (error)
					{
						throw error.getError();
					}

					// Teardown arrives via Pull `Call::finish` — the single path for every
					// participant (initiator included). Do not tear down locally here.
					this.finishForAllInFlight = false;
				})
				.catch((e) => {
					CallUtil.error('call.CallManager.finish failed', e);
					this.__createErrorControlToast(BX.message('MOBILE_CALL_FINISH_FOR_ALL_ERROR'));
					this.finishForAllInFlight = false;
				});
		}

		onDeclineButtonClick()
		{
			this.stopAnswerConnectionTimeout();

			this.sendJoinCallAnalytics(Analytics.AnalyticsStatus.decline);

			this.declineCall();
		}

		onToggleSubscriptionRemoteVideo(toggleList)
		{
			if (this.currentCall?.toggleSubscriptionRemoteVideo)
			{
				this.currentCall.toggleSubscriptionRemoteVideo(toggleList);
			}
		}

		onSetCentralUser(userId)
		{
			if (!this.currentCall)
			{
				return;
			}
			if (this.currentCall.allowVideoFrom)
			{
				this.currentCall.allowVideoFrom([userId]);
			}
			if (this.currentCall.onCentralUserSwitch)
			{
				this.currentCall.onCentralUserSwitch(userId);
			}
		}

		onSelectAudioDevice(deviceName)
		{
			this.selectedAudioDeviceOnIncoming = deviceName;
			CallUtil.getSdkAudioManager().selectAudioDevice(deviceName);
			this.changeProximitySensorStatus(this.canProximitySensorBeEnabled, deviceName, null);

			this.callView.setSoundOutputDevice(deviceName);
		}

		onChangeStateCopilot(copilotEnabled)
		{
			if (!this.currentCall)
			{
				return;
			}

			const requestedCall = this.currentCall;

			this.runCopilotAction(copilotEnabled).then(() => {
				// the call can end or be swapped for a child one while the request is in flight:
				// the answer belongs to the call it was asked about, and a missed toggle is not a failure
				if (this.currentCall !== requestedCall)
				{
					return;
				}

				const newCopilotState = !this.currentCall.isCopilotActive;
				this.onUpdateCallCopilotState({
					isTrackRecordOn: newCopilotState,
					senderId: env.userId,
				});

				// legacy call classes have no local recorder: their state arrives with a pull event
				if (typeof this.currentCall.toggleRecorderState === 'function')
				{
					this.currentCall.toggleRecorderState();
				}

				if (copilotEnabled && CallSettingsManager.plainCallFollowUpEnabled
					&& this.currentCall instanceof PlainCallJwt
				)
				{
					this.currentCall.sendSwitchCallType(ConnectionType.server);
					this.isFollowupInitiator = copilotEnabled;
				}

				if (newCopilotState)
				{
					this.sendStartCopilotRecordAnalytics();
				}
			}).catch((error) => {
				const errorCode = error?.errors?.[0]?.code ?? null;
				if (errorCode)
				{
					CallUtil.log('CallController.onChangeStateCopilot errorCode', errorCode);
				}
				else
				{
					// no code describes nothing: an exception from .then lands here too
					CallUtil.error('CallController.onChangeStateCopilot', error);
				}

				// a rejection is a failure even without a structured code, and a missing code would mean success
				this.sendStartCopilotRecordAnalytics({ errorCode: errorCode || 'UNKNOWN_ERROR' });
			});
		}

		onRecordState(recordState)
		{
			if (this.callView)
			{
				this.callView.setRecordState(recordState);
			}
		}

		onCallLayoutMounted()
		{
		}

		onCallUserInvited(e)
		{
			if (this.callView)
			{
				if (CallUtil.isLegacyCall(this.currentCall.provider, this.currentCall?.scheme))
				{
					this.callView.setUserStates({ [e.userId]: BX.Call.UserState.Idle });
					CallUtil.getUsers(this.currentCall.id, [e.userId]).then(
						(userData) => this.callView.setUserData(userData),
					);
				}
				else
				{
					const invitedUserIds = Object.keys(e.userData || {});

					// Resolve names into a fresh map so the incoming event payload is not mutated.
					const resolvedUserData = {};
					invitedUserIds.forEach((userId) => {
						const user = e.userData[userId];
						resolvedUserData[userId] = { ...user, name: CallUtil.resolveDisplayName(userId, user.name) };
					});

					CallUtil.setUserData(resolvedUserData);
					this.callView.setUserData(resolvedUserData);
					this.callView.setUserStates({ [e.userId]: BX.Call.UserState.Idle });

					// Close the transport-name leak: force-refresh authoritative names and re-apply.
					this.applyAuthoritativeUserNames(invitedUserIds);
				}
			}
		}

		onCallUserJoined(e)
		{
			console.log('onCallUserJoined', e);
			this.addMonitoringLog(`User joined call: userId=${e.userId}`, LOG_LEVEL.INFO);
			if (this.callView)
			{
				const joinedUserIds = Object.keys(e.userData || {});

				// Resolve names into a fresh map so the incoming event payload is not mutated.
				const resolvedUserData = {};
				joinedUserIds.forEach((userId) => {
					const user = e.userData[userId];
					resolvedUserData[userId] = { ...user, name: CallUtil.resolveDisplayName(userId, user.name) };
				});

				CallUtil.setUserData(resolvedUserData);
				// skipUpdate: the user model is created synchronously by setUserStates and the
				// render is flushed once by the (debounced) updateDisplayedUsers below. Without it,
				// a live mass-join fired one extra empty force-render per joined user.
				this.callView.setUserData(resolvedUserData, { skipUpdate: true });
				this.callView.setUserStates({ [e.userId]: BX.Call.UserState.Idle });
				this.onCallUserStateChanged(e.userId, BX.Call.UserState.Connected);

				this.callView.updateTotalUsersCount(this.currentCall?.associatedEntity?.userCounter);

				// Late-join fix: force-refresh authoritative names and re-apply on arrival.
				this.applyAuthoritativeUserNames(joinedUserIds);
			}
		}

		onCallUsersJoined(users)
		{
			if (!this.callView || !Array.isArray(users) || users.length === 0)
			{
				return;
			}

			// Resolve names into fresh objects so the incoming users payload is not mutated.
			const resolvedUsers = users.map((user) => ({
				...user,
				name: CallUtil.resolveDisplayName(user.id, user.name),
			}));

			const mergedUserDataMap = resolvedUsers.reduce((acc, user) => {
				acc[user.id] = {
					name: user.name,
					avatar_hr: user.avatar_hr,
					avatar: user.avatar,
					extranet: user.extranet,
				};
				return acc;
			}, {});

			CallUtil.setUserData(mergedUserDataMap);

			this.callView.applyUsersJoined(resolvedUsers, {
				totalUsersCount: this.currentCall?.associatedEntity?.userCounter,
			});

			this.hydrateJoinedUsers(users.map((user) => user.id));

			// Group-level side effects from onCallUserStateChanged(Connected) — once per batch.
			this.ringtone.stop();

			if (!this.callStartTime)
			{
				this.stopAnswerConnectionTimeout();
				this.callStartTime = Date.now();
				callInterface.indicator().setMode('active');
				this.startCallTimer();
			}

			if (this._nativeAnsweredAction)
			{
				this._nativeAnsweredAction.fullfill();
				this._nativeAnsweredAction = null;
			}
		}

		/**
		 * Force-refreshes authoritative names for the given users and re-applies the fresh
		 * backend record to the call card once it arrives (layout merges per-field). No-op on
		 * empty result - the transport name already on the card stays.
		 * Applies the full authoritative record (like updateUserData), not just the name.
		 *
		 * @param {Array<number|string>} userIds - Bitrix userIds
		 */
		applyAuthoritativeUserNames(userIds)
		{
			CallUtil.fetchAuthoritativeUserNames(this.currentCall, userIds).then((records) => {
				if (this.callView && Object.keys(records).length > 0)
				{
					CallUtil.setUserData(records);
					this.callView.setUserData(records);
				}
			});
		}

		/**
		 * A videoconference batch event carries the endpoint name but not the complete profile. In
		 * particular, an anonymous guest has no `extranet` flag there. This batch-specific refresh
		 * hydrates the user data even when transport data already occupies the user-data cache.
		 *
		 * @param {Array<number|string>} userIds
		 */
		hydrateJoinedUsers(userIds)
		{
			const call = this.currentCall;
			if (!call || userIds.length === 0)
			{
				return;
			}

			CallUtil.fetchAuthoritativeUserNames(call, userIds).then((userData) => {
				if (this.currentCall !== call || !this.callView)
				{
					return;
				}

				Object.keys(userData).forEach((userId) => {
					CallUtil.setAuthoritativeUserName?.(userId, userData[userId].name);
				});
				CallUtil.setUserData(userData);
				this.callView.setUserData(userData);
			}).catch((error) => CallUtil.warn('[CallController] joined users data load failed', error));
		}

		onCallUserStateChanged(userId, state, prevState, isLegacyMobile, canChangeUI)
		{
			if (this.callView)
			{
				this.callView.setUserState(userId, state, canChangeUI);
			}

			if (state === BX.Call.UserState.Calling)
			{
				this.#loadDialingUserData(userId);
			}

			if (state === BX.Call.UserState.Connecting || state === BX.Call.UserState.Connected)
			{
				this.ringtone.stop();
			}

			if (state === BX.Call.UserState.Connected && !this.callStartTime)
			{
				this.stopAnswerConnectionTimeout();
				this.callStartTime = Date.now();
				callInterface.indicator().setMode('active');
				this.startCallTimer();
			}

			if (state === BX.Call.UserState.Connected && this._nativeAnsweredAction)
			{
				this._nativeAnsweredAction.fullfill();
				this._nativeAnsweredAction = null;
			}

			if (isLegacyMobile)
			{
				this.callWithLegacyMobile = true;
			}
		}

		// A participant invited from this device gets their peer created locally by the provider, so
		// no invite event carrying their profile ever comes back here — the dialing state change is
		// the only signal. Without the profile the participants list would render a nameless row for
		// the whole dialing period. The layout has its own profile store, so a participant the shared
		// cache already knows still has to be handed over to it; only a participant nobody knows
		// costs a request.
		#loadDialingUserData(userId)
		{
			const callId = this.currentCall?.id;
			if (!callId || !this.callView)
			{
				return;
			}

			const cachedUserData = CallUtil.userData[userId];
			const source = resolveDialingUserDataSource(this.callView.getUserData(userId), cachedUserData);

			if (source === DialingUserDataSource.ready)
			{
				return;
			}

			if (source === DialingUserDataSource.cache)
			{
				this.callView.setUserData({ [userId]: cachedUserData });

				return;
			}

			CallUtil.getUsers(callId, [userId])
				.then((userData) => this.callView?.setUserData(userData))
				.catch((error) => CallUtil.error('[CallController] dialing user data load failed', error))
			;
		}

		onCallUserMicrophoneState(userId, microphoneState, canChangeUI = true)
		{
			if (this.callView && canChangeUI)
			{
				this.callView.setUserMicrophoneState(userId, microphoneState);
			}
		}

		onCallUserScreenState(userId, screenState)
		{
			if (this.callView)
			{
				this.callView.setUserScreenState(userId, screenState);
			}
		}

		onCallUserVideoPaused(userId, videoPaused)
		{
			if (this.callView)
			{
				this.callView.setUserVideoPaused(userId, videoPaused);
			}
		}

		onCallUserCameraState(userId, cameraState)
		{
			if (!this.callView)
			{
				return;
			}

			// The camera flag and the presence of a video stream are two different things: the
			// signal is authoritative for "camera is on" (it is reported even for participants we
			// never subscribe to), while the stream only says whether there is something to render.
			this.callView.setUserCameraState(userId, cameraState);

			if (!cameraState)
			{
				// Only the video half: setVideoStream(userId, null) also drops the screenshare stream
				// and clears screenState, which would kill an active screen sharing session — and the
				// join-response snapshot now reports camera=false on every entry and reconnect, so that
				// path is hit constantly. clearVideoStream is also silent when the model does not exist
				// yet (the snapshot outruns the registry), instead of one console.error per participant.
				this.callView.clearVideoStream(userId);
			}
		}

		onCallUsersLimitExceeded()
		{
			this.__createErrorControlToast(BX.message('MOBILE_CALL_USERS_LIMIT_EXCEEDED'));
		}

		onCallUserVoiceStarted(userId)
		{
			if (this.callView)
			{
				this.callView.setUserTalking(userId, true);
				// The layout does not lower the hand on speech events: UserModel drops it on a confirmed talking
				// start, and a hand raised while talking comes down by the speaker's requestFloor(false)
			}
		}

		onCallUserVoiceStopped(userId)
		{
			if (this.callView)
			{
				this.callView.setUserTalking(userId, false);
			}
		}

		onCallUserFloorRequest(userId, requestActive)
		{
			if (this.callView)
			{
				this.callView.setUserFloorRequestState(userId, requestActive);
			}
		}

		onCallUserEmotion()
		{}

		onCallUserReaction(senderId, reactionId, userId, firstName, lastName)
		{
			this.getReactionService()?.receive({ senderId, reactionId, userId, firstName, lastName });
		}

		onReactionButtonClick()
		{
			this.callView?.toggleReactionPicker();
		}

		onReactionSelected(reactionId, source)
		{
			if (this.sendReaction(reactionId, source))
			{
				ReactionPicker.noteSent(reactionId);
			}
		}

		// sendReaction exists only on engines with a signaling socket: not on plain or legacy bitrix.
		refreshReactionAvailability()
		{
			this.callView?.setReactionsSupported?.(
				CallSettingsManager.reactionsInCallEnabled
				&& typeof this.currentCall?.sendReaction === 'function',
			);
		}

		/**
		 * @param {string} reactionId
		 * @param {string} [source] - which half of the picker the reaction came from, analytics only
		 * @return {boolean} whether the reaction was sent
		 */
		sendReaction(reactionId, source = '')
		{
			if (!CallSettingsManager.reactionsInCallEnabled)
			{
				return false;
			}

			return this.getReactionService()?.send(reactionId, source) === true;
		}

		/**
		 * @return {?ReactionService}
		 */
		getReactionService()
		{
			if (!this.currentCall)
			{
				return null;
			}

			this.reactionService ??= new ReactionService({
				getCurrentUserId: () => env.userId,
				getCallUuid: () => this.currentCall?.uuid ?? '',
				resolveAuthorName: (userId) => CallUtil.resolveDisplayName(userId, CallUtil.userData[userId]?.name ?? ''),
				sendToCall: (reactionId) => this.currentCall?.sendReaction?.(reactionId),
				// Puts a validated reaction on screen.
				onShow: (reaction) => this.callView?.showReaction?.(reaction),
			});

			return this.reactionService;
		}

		destroyReactionService()
		{
			this.reactionService?.destroy();
			this.reactionService = null;
		}

		onCallLocalMediaReceived(localStream)
		{
			this.addMonitoringLog('Local media received', LOG_LEVEL.INFO);

			// Outgoing media (re)started — sender stats appear only once media is sent,
			// so give the poller a fresh budget: clear the miss counter (in case the
			// interval is still running and already counting down) and (re)start it (in
			// case the budget already stopped it). _startQoSStatsPolling() is a no-op when
			// already running or QoS is unsupported.
			this._qosPollConsecutiveMisses = 0;
			this._startQoSStatsPolling();

			if (this.callView)
			{
				this.callView.setVideoStreams([{id: env.userId, stream: localStream, mirrorLocalVideo: this.currentCall.isFrontCameraUsed()}]);
				const actualCameraState = Boolean(localStream && this.currentCall.isVideoEnabled());
				this.callView.setCameraState(actualCameraState);
			}

			if (!(this.currentCall instanceof PlainCall || this.currentCall instanceof PlainCallJwt))
			{
				this.stopLocalVideoStream();
			}
		}

		onCallLocalMediaStopped()
		{
			this.addMonitoringLog('Local media stopped', LOG_LEVEL.WARNING);

			if (this.callView)
			{
				this.callView.setVideoStreams([{id: env.userId, stream: null}]);
			}
		}

		/**
		 * Processes a normalised WebRTC stats snapshot and drives the full QoS pipeline.
		 *
		 * Called by _startQoSStatsPolling() on every polling tick (every ~3 s).
		 * The snapshot is produced by normaliseNativeStats() from the raw object
		 * returned by call.getPeerConnectionStats() (group) or
		 * call.peerConnection.getStats() (1-on-1).
		 *
		 * Collection runs regardless of camera state (AC-002 / ERR-004 / P1.T4).
		 * No-op when QoSConfig.isSupported() is false.
		 *
		 * @param {object} stats Normalised snapshot from native-stats-normalizer
		 */
		onCallRTCStatsReceived(stats)
		{
			if (!QoSConfig.isSupported())
			{
				return;
			}

			QoSLogger.logStatsSnapshot(stats);

			// Perf: measure the full QoS stats processing cycle (delta collection,
			// signaling send, and local diagnostic+resolve) as a single multi-point.
			const qosTickPoint = new PerfPoint('Call QoS Stats Tick', 'onCallRTCStatsReceived').start();

			qosTickPoint.startPoint('Delta Collect');
			const report = this._qosCollector.collect(stats);
			qosTickPoint.endPoint('Delta Collect');

			// Send ReportStats to signaling only when the collector has a delta
			// (report is null on the first tick — baseline saved, no delta yet).
			if (report)
			{
				// Server QoS exchange (ReportStats up, QoSState down) lives on the
				// plain / plain-jwt wrappers. The classic BitrixCallDev scheme has no
				// such signaling, so QoS there is intentionally local-only: the local
				// diagnostic below still drives the own antenna, but nothing is sent to
				// or received from the server. Gate on the capability explicitly so the
				// classic path is skipped by design, not by an accidental silent no-op.
				const serverQoSExchangeSupported = this.currentCall
					&& typeof this.currentCall.sendReportStats === 'function';
				if (serverQoSExchangeSupported)
				{
					qosTickPoint.startPoint('Send ReportStats');
					this.currentCall.sendReportStats(report);
					qosTickPoint.endPoint('Send ReportStats');
				}
			}

			// Phase 3: run local diagnostic using the RAW SNAPSHOT (stats), not the
			// delta report.  The snapshot carries pre-averaged lossPercent /
			// qualityLimitationReason from the native engine, which are far more
			// accurate than the per-interval delta on a 3-second window.
			// We pass `stats` (the normalised snapshot) to _runLocalQoSDiagnostic.
			// If report is null (first tick) we still run diagnostics on the snapshot —
			// the diagnostic gracefully handles any valid snapshot object.
			this._runLocalQoSDiagnostic(stats, qosTickPoint);
		}

		/**
		 * Handles incoming QoSState from the signaling server (TPL-01 / DTO-01).
		 *
		 * For remote participants: stores the server state directly in UserModel
		 * (source='server'). Remote participants are NOT subject to local diagnostic
		 * or worst-of resolution (SDD P3.T3 constraint).
		 *
		 * For the local participant (own userId): feeds the server state into the
		 * resolver so it can be included in the next worst-of calculation on the
		 * next stats tick.  The UserModel is NOT written here for self — it is
		 * updated by _runLocalQoSDiagnostic() on the next stats tick.
		 *
		 * @param {{ participantId: string|number, state: string, reason: string, notify: boolean }} qosStateEvent
		 */
		onQoSStateChanged(qosStateEvent)
		{
			if (!QoSConfig.isSupported() || !qosStateEvent || !this.callView)
			{
				return;
			}

			const { participantId, state, reason } = qosStateEvent;

			// participantId from DTO-01 equals userId (no remapping — decision point 2).
			const user = this.callView.userRegistry ? this.callView.userRegistry.get(participantId) : null;
			if (!user)
			{
				QoSLogger.log(`onQoSStateChanged: unknown participantId=${participantId}, skipping`);

				return;
			}

			const selfUserId = this.currentCall ? this.currentCall.userId : null;
			const isSelf = selfUserId !== null && String(participantId) === String(selfUserId);

			if (isSelf)
			{
				// Feed fresh server state into the resolver; the resolved result will
				// be written to UserModel on the next stats tick (_runLocalQoSDiagnostic).
				this._qosResolver.onServerQoSReceived(state || 'neutral', reason || 'none');

				QoSLogger.log(
					`onQoSStateChanged (self): server state fed to resolver`,
					`state=${state} reason=${reason}`,
				);
			}
			else
			{
				// Remote participant: apply server state via the layout method so the
				// antenna tile re-renders immediately (Б-2 fix — mirrors floorRequestState pattern).
				this.callView.setUserQosState(
					participantId,
					state || 'neutral',
					reason || 'none',
					'server',
				);

				QoSLogger.log(
					`onQoSStateChanged applied (remote): userId=${participantId}`,
					`state=${state || 'neutral'} reason=${reason || 'none'}`,
				);
			}
		}

		/**
		 * Runs the local QoS diagnostic pipeline for the own participant on each
		 * stats tick and writes the worst-of result to the own UserModel.
		 *
		 * Pipeline (ALG-01, SDD P3):
		 *   1. diagnose(snapshot) → { state, reason, metrics }
		 *      Uses pre-averaged lossPercent / qualityLimitationReason from the
		 *      normalised snapshot when available; falls back to delta math otherwise.
		 *      Reasons: none | loss | network | bandwidth | cpu.
		 *   2. _qosResolver.resolve(localState, localReason) → { state, reason, source }
		 *   3. Write resolved state to own UserModel (qosState/qosReason/qosSource).
		 *
		 * Called from onCallRTCStatsReceived() with the normalised snapshot (stats),
		 * NOT with the delta report, so that pre-averaged native fields are used.
		 * No-op when own UserModel is not available or currentCall is absent.
		 *
		 * @private
		 * @param {object} snapshot  Normalised snapshot from native-stats-normalizer.
		 * @param {PerfPoint} [tickPoint] Active multi-point from onCallRTCStatsReceived; ended here.
		 */
		_runLocalQoSDiagnostic(snapshot, tickPoint)
		{
			if (!this.currentCall || !this.callView)
			{
				tickPoint?.end();

				return;
			}

			const selfUserId = this.currentCall.userId;
			const selfUser = this.callView.userRegistry
				? this.callView.userRegistry.get(selfUserId)
				: null;

			if (!selfUser)
			{
				tickPoint?.end();

				return;
			}

			// Perf: measure local diagnostic (network threshold evaluation) and
			// worst-of resolver (asymmetric smoothing + server staleness merge) together
			// as one sub-point — they form a single synchronous pipeline step.
			tickPoint?.startPoint('Diagnostic+Resolve');

			// Step 1: local diagnostic using the normalised snapshot.
			// The snapshot carries pre-averaged lossPercent / qualityLimitationReason
			// from the native engine, eliminating the noisy delta-based loss calculation.
			const diagnostic = qosDiagnose(snapshot);
			QoSLogger.logLocalDiagnostic(diagnostic);

			// Step 2: worst-of resolution with smoothing and server staleness.
			const resolved = this._qosResolver.resolve(diagnostic.state, diagnostic.reason);
			QoSLogger.logResolved(resolved);

			tickPoint?.endPoint('Diagnostic+Resolve', { state: resolved.state, source: resolved.source });

			// Step 3: write resolved state to own UserModel and trigger antenna re-render
			// via the layout method (Б-2 fix — mirrors floorRequestState pattern).
			this.callView.setUserQosState(
				selfUserId,
				resolved.state,
				resolved.reason,
				resolved.source,
			);

			// Finish the full stats-tick multi-point after all phases are done.
			tickPoint?.end();
		}

		onCallCallFailure(errorCode)
		{
			this.addMonitoringLog(`Call failed: ${errorCode}`, LOG_LEVEL.ERROR);

			// An invite refused because the room is already over is not an app failure: reporting
			// it with an E-code tells the user to retry something that can never work.
			const errorMessage = this.#getCallFailureMessage(errorCode);

			CallUtil.error('onCallFailure');
			this.clearEverything();
			this.__createErrorToastAfterTeardown(errorMessage);
		}

		#getCallFailureMessage(errorCode)
		{
			if (errorCode === BX.Call.CallError.SecurityKeyChanged)
			{
				return BX.message('CALLMOBILE_SECURITY_KEY_CHANGED').replace('[break]', '\n');
			}

			if (errorCode === CallError.alreadyFinished)
			{
				return BX.message('MOBILE_CALL_CAN_NOT_JOIN_ALREADY_FINISHED');
			}

			return BX.message('MOBILE_CALL_INTERNAL_ERROR').replace('#ERROR_CODE#', errorCode || 'E003');
		}

		onCallStreamReceived(userId, stream, showChangesInUI = true)
		{
			this.addMonitoringLog(`Stream received for user ${userId}`, LOG_LEVEL.INFO);

			if (!showChangesInUI || this.currentCall?.connectionType === ConnectionType.server && stream?.label)
			{
				return;
			}

			if (this.onCallViewRenderToMediaReceived)
			{
				const style = 'background-color: #00F; color: white;'
				console.log(`%c[debug] Time from view render to the first media received: ${Date.now() - this.onCallViewRenderToMediaReceived} ms`, style);

				this.onCallViewRenderToMediaReceived = null;
			}

			if (this.onConnectToCallClick)
			{
				const style = 'background-color: #AA00AA; color: white;';
				console.log(`%c[debug] Time from click to the first media received: ${Date.now() - this.onConnectToCallClick} ms`, style);

				this.onConnectToCallClick = null;
			}

			if (this.callView)
			{
				this.callView.setVideoStream(userId, stream);
			}
		}

		onCallStreamRemoved(userId)
		{
			this.addMonitoringLog(`Stream removed for user ${userId}`, LOG_LEVEL.INFO);

			if (this.callView)
			{
				this.callView.setVideoStreams([{id: userId, stream: null}]);
			}
		}

		onChildCallFirstStream(userId, stream)
		{
			this.currentCall.log('Finishing one-to-one call, switching to group call');
			console.log('Finishing one-to-one call, switching to group call')

			if (stream)
			{
				this.callView.setVideoStreams([{id: userId, stream: stream}]);
			}

			this.childCall.off(BX.Call.Event.onStreamReceived, this.onChildCallFirstStreamHandler);
			this.childCall.off(BX.Call.Event.onRemoteTrackAdded, this.onChildCallFirstStreamHandler);

			this.removeCallEvents();
			const oldCall = this.currentCall;

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.AnalyticsTool.im)
				.setCategory(Analytics.AnalyticsCategory.call)
				.setEvent(Analytics.AnalyticsEvent.finishCall)
				.setType(this.getCallType())
				.setSection(Analytics.AnalyticsSection.callWindow)
				.setStatus(Analytics.AnalyticsStatus.privateToGroup)
				.setP1(`callLength_${CallUtil.getTimeInSeconds(this.callStartTime)}`)
				.setP3(`maxUserCount_${this.getMaxActiveCallUsers().length}`)
				.setP4(`chatId_${this.normalizeChatId(this.currentCall.associatedEntity.id)}`)
				.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

			analytics.send();

			// Monitoring is bound to the call being ended: stop it and flush the remainder
			// before hangup(), otherwise the collector keeps polling a dead object, and the group
			// call ends up without metrics and with a foreign session_id in the logs.
			this.stopMonitoring();

			oldCall.hangup();

			this.currentCall = this.childCall;
			this.childCall = null;

			// Promotion to a group call swaps in a new peer connection. Reset the
			// stateful QoS collector/resolver so the new connection re-baselines instead
			// of delta'ing against the old 1-on-1 counters, and the previous smoothed QoS
			// does not linger on the antenna (mirrors onCallReconnecting). Guarded: both
			// are null when mobile QoS is disabled / API < MIN_QOS_API_VERSION.
			this._qosCollector?.reset();
			this._qosResolver?.reset();

			if (oldCall.muted)
			{
				//this.currentCall.setMuted(true);
				this.muteMicDevice(true);
			}

			this.bindCallEvents();
			// The group call is already connected (the first stream arrived), there will be no second onCallConnected —
			// start metrics collection explicitly, now with the new room's session_id.
			this.startMonitoring();

			if (this.isFollowupInitiator)
			{
				this.currentCall.toggleRecorderState();
				this.runCopilotAction(true);
				this.isFollowupInitiator = false;
			}

			if (this.callView && this.currentCall && this.currentCall.associatedEntity) {
				this.callView.updateTotalUsersCount(this.currentCall.associatedEntity.userCounter);
			}
		}

		onCallTimeout()
		{
			this.addMonitoringLog('Call timeout (no answer)', LOG_LEVEL.WARNING);
			this.sendJoinCallAnalytics(Analytics.AnalyticsStatus.noAnswer);

			this.declineCall();
		}

		declineCall()
		{
			// Capture the call before clearEverything() nulls currentCall (ordering trap);
			// ids feed the pending-finish canceller below.
			const declinedCall = this.currentCall;
			const callId = declinedCall?.id ?? null;
			const callUuid = declinedCall?.uuid ?? null;

			const declinePromise = declinedCall
				? declinedCall.decline(603)
				: Promise.resolve();

			// Mark the call declined before clearEverything() drops currentCall, so a
			// repeated Call::incoming during the ongoing dial is neither shown again nor
			// re-registers this device. TTL comfortably exceeds any dial period.
			if (declinedCall)
			{
				const markKeys = [];
				if (declinedCall.uuid)
				{
					markKeys.push(declinedCall.uuid);
				}
				if (declinedCall.id)
				{
					markKeys.push(String(declinedCall.id));
				}
				markKeys.forEach((key) => this.declinedCalls.add(key));
				// Backstop TTL for a lost Call::finish — must outlive the actual dial
				// window (call.call_invite_period has no upper bound), never shorter
				// than the baseline. The mark is normally cleared earlier by Call::finish.
				const ttl = Math.max(DECLINED_CALL_MARK_TTL, (Number(declinedCall.invitePeriod) || 0) + 15000);
				setTimeout(() => {
					markKeys.forEach((key) => this.declinedCalls.delete(key));
				}, ttl);
			}

			this.clearEverything();

			// Complementary to the engine's Pull `Call::finish` canceller: a local decline
			// within the debounce window must also drop any pending recovery finish for this
			// very call. Same three key shapes as the pull handler; never cancel other calls'.
			if (callUuid || callId)
			{
				if (callUuid)
				{
					stuckCallFinishTracker.cancelPending(null, callUuid);
				}
				if (callId)
				{
					stuckCallFinishTracker.cancelPending(callId, null);
				}
				stuckCallFinishTracker.cancelPending(callId, callUuid);
			}

			return declinePromise;
		}

		// Clears the locally-declined mark once the call actually finishes. This is the
		// precise lifecycle end — more reliable than the TTL backstop, which alone would
		// diverge from a call.call_invite_period configured above DECLINED_CALL_MARK_TTL.
		onPullCallFinished(command, params)
		{
			if (command !== 'Call::finish')
			{
				return;
			}

			const uuid = params?.call?.UUID || params?.call?.uuid || params?.callUuid;
			const id = params?.call?.ID || params?.call?.id || params?.callId;
			if (uuid)
			{
				this.declinedCalls.delete(uuid);
			}
			if (id)
			{
				this.declinedCalls.delete(String(id));
			}
		}

		// Closes the incoming card when the same user answered on another device.
		// Reacts at controller level (not inside the call object) so the close fires even if
		// Call::answer / Call::usersAnswered arrives in the race window between
		// engine creating the call object and controller subscribing via bindCallEvents().
		onPullSelfAnswerElsewhere(command, params)
		{
			if (command !== 'Call::answer' && command !== 'Call::usersAnswered')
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
			// If it's not set yet (Pull beat controller.onIncomingCall), fall through —
			// we'll mark the elsewhere answer by event ids so the upcoming onIncomingCall skips.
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

			const myInstanceId = this.currentCall?.instanceId;
			const candidates = command === 'Call::usersAnswered'
				? (Array.isArray(params?.senders) ? params.senders : [])
				: [params];

			// Without a local instanceId yet (currentCall not created here), any self-answer
			// with a non-empty callInstanceId is by definition elsewhere.
			const elsewhere = candidates.some((entry) =>
				Number(entry?.senderId) === Number(env.userId)
				&& entry?.callInstanceId
				&& (!myInstanceId || entry.callInstanceId !== myInstanceId),
			);
			if (!elsewhere)
			{
				return;
			}

			// Record by both forms — onIncomingCall checks newCall.uuid, but for legacy/classic
			// calls the upstream identifier might come as id only.
			// TTL ~5s separates race (initial invite right after self-answer, comes in <1s)
			// from manual re-invite into the same callUuid (user-driven, much later).
			const markKeys = [];
			if (eventCallUuid)
			{
				this.answeredElsewhereCalls.add(eventCallUuid);
				markKeys.push(eventCallUuid);
			}
			if (eventCallId)
			{
				const idKey = String(eventCallId);
				this.answeredElsewhereCalls.add(idKey);
				markKeys.push(idKey);
			}
			setTimeout(() => {
				markKeys.forEach((key) => this.answeredElsewhereCalls.delete(key));
			}, 7000);

			if (!this.currentCall)
			{
				const nativeCall = ('callservice' in window) ? callservice.currentCall() : null;
				const nativeCallId = nativeCall?.params?.call?.ID || nativeCall?.params?.call?.id;
				const nativeCallUuid = nativeCall?.params?.call?.UUID || nativeCall?.params?.call?.uuid;
				const matchesNativeCall = nativeCall?.params?.type === 'internal'
					&& (
						(eventCallUuid && nativeCallUuid === eventCallUuid)
						|| (eventCallId && String(nativeCallId) === String(eventCallId))
					);

				if (matchesNativeCall)
				{
					this.nativeCall = nativeCall;
					this.clearEverything();
				}

				return;
			}

			this.clearEverything();
		}

		onCallJoin(e)
		{
			this.addMonitoringLog(`User joined: local=${e.local}`, LOG_LEVEL.INFO);
			this.checkActiveVpn();

			if (!this.ignoreJoinAnalyticsEvent && !e.local)
			{
				this.sendJoinCallAnalytics(
					Analytics.AnalyticsStatus.success,
					{
						video: this.currentCall.isVideoEnabled(),
						audio: this.currentCall.isMuted(),
					},
					Analytics.AnalyticsSection.chatList,
					Analytics.AnalyticsElement.joinButton,
				);
			}
			this.ignoreJoinAnalyticsEvent = false;

			if (e.local)
			{
				CallUtil.warn('joined local call');
				// camera state may be changed since call was created,
				// so we need to set correct value for it manually
				const isVideoEnabled = this.currentCall.isVideoEnabled() ?? this.localVideoRequired;

				if (this.currentCall.provider !== BX.Call.Provider.Plain)
				{
					this.currentCall.setVideoEnabled(isVideoEnabled);
				}

				// Start native stats polling for QoS collection.
				// The native call engine does not emit BX.Call.Event.onRTCStatsReceived
				// on mobile, so we poll the stats directly on a fixed interval.
				this._startQoSStatsPolling();

				return;
			}

			if (this.currentCall?.uuid === e.callUuid)
			{
				this.currentCall.hangup();
			}

			// remote answer, stop ringing and hide incoming cal notification
			this.clearEverything();
		}

		showActiveCallNotification()
		{
			if (Application.getPlatform() === 'android' &&
				this.currentCall &&
				(this.currentCall instanceof PlainCall ||
					this.currentCall instanceof BitrixCallJwt ||
					this.currentCall instanceof PlainCallJwt))
			{
				const notificationParams = {
					contentTitle: this.currentCall.associatedEntity.name,
					hangupButtonText: BX.message('CALLMOBILE_ACTIVE_CALL_NOTIFICATION_HANGUP_BUTTON_TEXT'),
					muteButtonText: BX.message('CALLMOBILE_ACTIVE_CALL_NOTIFICATION_MUTE_BUTTON_TEXT'),
					unmuteButtonText: BX.message('CALLMOBILE_ACTIVE_CALL_NOTIFICATION_UNMUTE_BUTTON_TEXT'),
					shouldDisplayMuteButton: true,
					shouldDisplayHangupButton: true,
					notificationChannelName: BX.message('CALLMOBILE_ACTIVE_CALL_NOTIFICATION_CHANNEL_NAME'),
					isMicrophoneEnabled: !this.currentCall.muted
				};

				if (this.currentCall.id)
				{
					notificationParams.contentText = BX.message('CALLMOBILE_ACTIVE_CALL_NOTIFICATION_CONTENT_TEXT').replace('#CALL_NUMBER#', this.currentCall.id)
				}

				try
				{
					this.currentCall.showActiveCallNotification(notificationParams);
				}
				catch (e)
				{
					console.error("Unable to create notification");
				}
			}
		}

		onCallLeave(e)
		{
			this.addMonitoringLog('User left', LOG_LEVEL.INFO);

			if (!this.getActiveCallUsers().length && !this.ignoreLeaveAnalyticsEvent)
			{
				const analytics = new AnalyticsEvent()
					.setTool(Analytics.AnalyticsTool.im)
					.setCategory(Analytics.AnalyticsCategory.call)
					.setEvent(Analytics.AnalyticsEvent.finishCall)
					.setType(this.getCallType())
					.setSection(Analytics.AnalyticsSection.callWindow)
					.setStatus(Analytics.AnalyticsStatus.lastUserLeft)
					.setP1(`callLength_${CallUtil.getTimeInSeconds(this.callStartTime)}`)
					.setP3(`maxUserCount_${this.getMaxActiveCallUsers().length}`)
					.setP4(`chatId_${this.normalizeChatId(this.currentCall.associatedEntity.id)}`)
					.setP5(buildCallIdParam(this._getCallIdentifier(this.currentCall)));

				analytics.send();
			}
			this.ignoreLeaveAnalyticsEvent = false;

			if (!e.local && this.currentCall && this.currentCall.ready)
			{
				CallUtil.error(new Error('received remote leave with active call!'));

				return;
			}

			this.clearEverything();
		}

		onCallDestroy()
		{
			this.addMonitoringLog('Call destroyed', LOG_LEVEL.INFO);
			this.clearEverything();
		}

		onCallReconnected(e)
		{
			this.isReconnecting = false;

			if (!this.currentCall)
			{
				return;
			}
			console.log('onCallReconnected', e)

			// Reconnect may have exhausted the QoS polling give-up budget while the peer
			// connection was gone; restart it (no-op when still running) so local
			// diagnostics and ReportStats resume after recovery.
			this._startQoSStatsPolling();

			this.restartMonitoring();
			this.addMonitoringLog('Reconnected to the call', LOG_LEVEL.INFO);

			const muted = this.currentCall.isMuted();
			if (this.callView)
			{
				// Reconcile the screenshare map against the server snapshot BEFORE clearing the
				// reconnect flag: a screenshare stopped during the outage is reported by nothing
				// else, and the pruning has to be already done when the falling edge of
				// `isReconnecting` re-runs the period settle in `componentDidUpdate` (ALG-02/ALG-03).
				// `participantsSnapshot` is scoped to THIS reconnect (the JWT providers arm it empty
				// in `__onCallReconnecting`); providers that do not publish it leave it undefined,
				// which the layout reads as "no data" and keeps the map untouched.
				this.callView.reconcileScreenshareAfterReconnect(e?.participantsSnapshot);
				this.callView.setState({ isReconnecting: false });

				// Dead loop, kept only to avoid changing behaviour blindly: `reconnectedUsers` is a
				// single-element wrapper around the participant list (`[Object.values(...)]`), so
				// `user` here is that inner ARRAY, `user.userId` is always undefined and
				// `setUserState` bails on its first line. True for every provider. Restoring a real
				// per-user state propagation on reconnect is a separate behaviour change.
				e?.reconnectedUsers?.forEach((user) => {
					this.callView.setUserState(user.userId, user.state, false);
				});

				// No participant list at all (the provider has not seen a single joinResponse yet, or
				// does not publish one) is NOT the statement "everybody left". Sweeping with an empty
				// list would flip every remote participant to Idle on the strength of no data at all,
				// so the sweep is skipped instead - the same "no data is not a denial" rule ALG-03
				// applies to the screenshare map one call above.
				const reconnectedUserList = e?.reconnectedUsers?.[0];
				if (Array.isArray(reconnectedUserList))
				{
					const connectedUserIds = reconnectedUserList.map(user => Number(user.userId));

					this.callView.userRegistry.users.forEach(user => {
						if (!connectedUserIds.includes(user.data.id) && user.data.id !== Number(env.userId)) {
							this.callView.setUserState(user.data.id, BX.Call.UserState.Idle, false);
						}
					});
				}

				this.callView.updateDisplayedUsers();
			}

			this.muteMicDevice(muted);
		}

		onCallReconnecting()
		{
			this.addMonitoringLog('Call reconnecting', LOG_LEVEL.WARNING);

			this.isReconnecting = true;

			// A reconnect can replace the peer connection. Reset QoS so the collector
			// re-baselines against the new connection instead of delta'ing its cumulative
			// counters against the old snapshot, and the resolver stops treating the
			// pre-reconnect server QoS as fresh. Both are null when mobile QoS is disabled.
			this._qosCollector?.reset();
			this._qosResolver?.reset();

			if (this.callView)
			{
				this.callView.setState({ isReconnecting: true });
			}
		}

		onUpdateCallCopilotState({ isTrackRecordOn, senderId })
		{
			if (!this.currentCall)
			{
				return;
			}

			if (CallUtil.isLegacyCall(this.currentCall.provider, this.currentCall?.scheme))
			{
				this.currentCall.isCopilotActive = isTrackRecordOn;
			}

			this.callView.updateCopilotState(this.currentCall.isCopilotActive);
			if (isTrackRecordOn && senderId !== env.userId)
			{
				Tourist.ready()
					.then(() => {
						if (Tourist.rememberFirstTime('call_copilot_popup_shown'))
						{
							this.callView.toggleCopilotPopup(true);
						}
					})
					.catch(err => {
						console.error(err);
					});
			}
		}

		async switchCameraDeviceState(state)
		{
			if (!CallUtil.havePermissionToBroadcast('cam') && state)
			{
				return;
			}

			try
			{
				await MediaDevices.requestCameraAccess();
			}
			catch (err)
			{
				this.__createErrorControlToast(BX.message('MOBILE_CALL_MICROPHONE_CAN_NOT_ACCESS_CAMERA'));
				throw err;
			}

			try
			{
				await this.currentCall?.setVideoEnabled(state);
				this.callView?.setCameraState(state);

				let audioDeviceForProximity = null;
				if (IS_ANDROID && this.selectedAudioDeviceOnIncoming)
				{
					CallUtil.getSdkAudioManager().selectAudioDevice(this.selectedAudioDeviceOnIncoming);
					this.callView?.setSoundOutputDevice(this.selectedAudioDeviceOnIncoming);
					audioDeviceForProximity = this.selectedAudioDeviceOnIncoming;
				}

				this.changeProximitySensorStatus(this.canProximitySensorBeEnabled, audioDeviceForProximity, state);
			}
			catch (err)
			{
				const message = err instanceof Error
					? `${err.name}: ${err.message}`
					: (typeof err === 'string' ? err : JSON.stringify(err)) || 'Unknown error';

				console.log('switchCameraDeviceState -> error message', message);
				if (!message.includes('C++ addTrack failed'))
				{
					this.__createErrorControlToast(message);
				}

				this.changeProximitySensorStatus(this.canProximitySensorBeEnabled, null, false);
				throw err;
			}
		}

		// An open participants sheet dims the call layer behind it, so a toast anchored to the root
		// widget ends up under that overlay. While the sheet is up it is the topmost widget we hold
		// a reference to, hence it wins. `undefined` means no anchor: the toast goes global.
		getToastAnchor()
		{
			if (this.widgetLayerTeardownPending)
			{
				return undefined;
			}

			return this.callView?.participantsListWidget ?? this.rootWidget ?? undefined;
		}

		// ERR-005: the portal enabled call management (jwtCallsEnabled) and the media server
		// granted this user moderator rights (canControlChangeSettings), but the app build lacks
		// the native capability to render the management surface. Prompt to update / use the web.
		onCallControlUpdateRequired()
		{
			this.__createErrorControlToast(BX.message('MOBILE_CALL_CONTROL_NOT_SUPPORTED_UPDATE'));
		}

		// The "Add" button (participants sheet) opens the standard employee selector with
		// built-in search (AC-012) and multiselect (AC-011). The result is routed straight into
		// the ACTIVE call via currentCall.inviteUsers({ users }) — NOT back through startCall,
		// whose "second call" guard would reject a new dialog with a toast (SC-003 root cause).
		// The server extends the current chat membership itself via onUsersAdd, so there is no
		// separate im.v2.Chat.addUsers call.
		async onAddParticipantButtonClick()
		{
			if (!this.currentCall)
			{
				return;
			}

			// The participant list gives a guest no "Add" button; this guards the event itself, since
			// the server refuses such an invite anyway (@see \Bitrix\Call\Service\GuestCallPolicy).
			if (CallSettingsManager.isGuest)
			{
				return;
			}

			// The selector pulls in its whole entity/provider tree (including the intranet invite),
			// which is dead weight for every call where nobody is ever added — hence on demand.
			// No system loader: a modal spinner over a live call would cover the mute/hangup
			// controls, and the in-call precedent (fastCallView) loads without one too.
			const selectorModule = await requireLazy('selector/widget/entity/socialnetwork/user', false);

			// requireLazy swallows a load failure and resolves undefined, so a missing export is the
			// only observable signal that the extension did not arrive.
			const SocialNetworkUserSelector = selectorModule?.SocialNetworkUserSelector;
			if (!SocialNetworkUserSelector)
			{
				CallUtil.error('[CallController] user selector extension is not available');
				this.__createErrorControlToast(BX.message('MOBILE_CALL_PARTICIPANTS_ADD_FAILED'));

				return;
			}

			// The call may have ended while the extension was being fetched.
			if (!this.currentCall)
			{
				return;
			}

			const alreadyInCall = this.getCallUsers(true)
				.map((id) => parseInt(id, 10))
				.filter((id) => Number.isInteger(id) && id > 0);

			const currentUserId = parseInt(env.userId, 10);
			const lockedIds = alreadyInCall.includes(currentUserId)
				? alreadyInCall
				: [...alreadyInCall, currentUserId];

			const selector = SocialNetworkUserSelector.make({
				initSelectedIds: lockedIds,
				undeselectableIds: lockedIds,
				widgetParams: {
					title: BX.message('MOBILE_CALL_ADD_PARTICIPANTS_TITLE'),
					sendButtonName: BX.message('MOBILE_CALL_ADD_PARTICIPANTS_BUTTON'),
				},
				allowMultipleSelection: true,
				closeOnSelect: true,
				events: {
					onClose: (selectedEntity) => this.onAddParticipantsSelectorClose(selectedEntity),
				},
				createOptions: {
					enableCreation: false,
				},
				canUseRecent: false,
				provider: {
					context: 'IMMOBILE_CALL_ADD_PARTICIPANT',
					options: {
						useLettersForEmptyAvatar: true,
					},
				},
			});

			// The participants sheet is an open modal bottom sheet at this point, so the selector has
			// to be stacked on top of it — parenting it to the root widget would put it underneath.
			// The reference is set asynchronously (bottomSheet.open) and cleared on onViewRemoved,
			// hence the fallback chain.
			const parentWidget = this.callView?.participantsListWidget || this.rootWidget || PageManager;

			selector.show({}, parentWidget).catch((error) => {
				CallUtil.error('[CallController] add-participant selector show failed', error);
			});
		}

		onAddParticipantsSelectorClose(selectedEntity)
		{
			if (!this.currentCall)
			{
				return;
			}

			// Existing participants are pre-selected/undeselectable in the picker, so strip them
			// (and self) back out — only genuinely new users are invited. Ids are numeric; the
			// provider does parseInt on each element.
			const userIds = mapSelectedEntityToUserIds(selectedEntity, this.getCallUsers(true));
			if (userIds.length === 0)
			{
				return;
			}

			// nonFatal: a rejected invite into an already running call must not reach onFatalError,
			// which would hang the call up for everyone (SC-003). Providers other than BitrixCallJwt
			// return nothing from inviteUsers, so there may be no promise to subscribe to.
			const inviteResult = this.currentCall.inviteUsers({ users: userIds, nonFatal: true });
			this.#scheduleInviteReconciliation(userIds);

			if (typeof inviteResult?.catch === 'function')
			{
				inviteResult.catch((error) => {
					CallUtil.error('[CallController] inviteUsers failed', error);
					// Nobody was invited at all, so the softer "not everyone was added" reconciliation
					// hint would only stack a second toast on top of this one.
					this.#clearInviteReconciliation();
					this.__createErrorControlToast(BX.message('MOBILE_CALL_PARTICIPANTS_ADD_FAILED'));
				});
			}
		}

		// Best-effort SC-003 hint. onUsersLimitExceeded already covers "over the tariff limit"
		// (onCallUsersLimitExceeded); this catches the other client-observable failure — an
		// invited user that never entered the composition (e.g. the invite REST failed before
		// the provider created the peer). Silent server-side truncation (call.Call.invite → ?bool)
		// is not observable from the client and stays a server gap.
		#scheduleInviteReconciliation(invitedIds)
		{
			this.#clearInviteReconciliation();

			const callIdentifier = this._getCallIdentifier(this.currentCall);
			this.inviteReconcileTimeout = setTimeout(() => {
				this.inviteReconcileTimeout = null;

				if (!this.currentCall || this._getCallIdentifier(this.currentCall) !== callIdentifier)
				{
					return;
				}

				const missing = getMissingInvitedUsers(invitedIds, this.getCallUsers(true));
				if (missing.length > 0)
				{
					this.__createErrorControlToast(BX.message('MOBILE_CALL_PARTICIPANTS_NOT_ALL_ADDED'));
				}
			}, INVITE_RECONCILE_DELAY_MS);
		}

		#clearInviteReconciliation()
		{
			if (this.inviteReconcileTimeout)
			{
				clearTimeout(this.inviteReconcileTimeout);
				this.inviteReconcileTimeout = null;
			}
		}

		__createCallControlToast(params)
		{
			//const avatar = params.avatarUrl ? CallUtil.makeAbsolute(params.avatarUrl) : '';
			//Avatar not added yet because currently Toast can't support more than one color image

			Notification.showToastWithParams(
				{
					message: params.message,
					time: 5,
					position: 'top',
					offset: 10,
					backgroundColor: '#085DC1',
				},
				this.getToastAnchor(),
			);
		}

		__createHintControlToast(params)
		{
			Notification.showToastWithParams(
				{
					message: params.message,
					time: 5,
					position: 'top',
					offset: 10,
				},
				this.getToastAnchor(),
			);
		}

		/**
		 * Zombie join: the media room is gone. Finish on PHP with silent=Y and
		 * drop the recent card locally; mark the uuid closed so a repeat
		 * attempt is short-circuited; show the "already finished" toast once
		 * per uuid. Debounce the REST via stuckCallFinishTracker so a
		 * concurrent Pull `Call::finish` can cancel it before it hits the
		 * server. `call` may be a CallStub (id only) or a *CallJwt (id + uuid).
		 *
		 * @param {?object} call
		 * @param {object} [callInfo]
		 */
		handleRoomClosed(call, callInfo = {})
		{
			const callId = call?.id ?? call?.callId ?? callInfo.callId ?? null;
			const callUuid = call?.uuid ?? callInfo.callUuid ?? null;

			// Repeat attempt on the same dead uuid: the side effects below (finish,
			// recent-drop, toast) already ran on the first hit — skip them all.
			if (callUuid && this.alreadyFinishedShownUuids.has(callUuid))
			{
				return;
			}

			if (callUuid)
			{
				stuckCallFinishTracker.markClosed(callUuid);
				this.alreadyFinishedShownUuids.add(callUuid);
				// Bound the dedup set so it cannot grow unbounded over a long session.
				if (this.alreadyFinishedShownUuids.size > 100)
				{
					const oldest = this.alreadyFinishedShownUuids.values().next().value;
					this.alreadyFinishedShownUuids.delete(oldest);
				}
			}

			if (callId || callUuid)
			{
				// Send the server-side finish-for-all only when this room-closed belongs to
				// the user's own call: either they are still on it (currentCall === call), or
				// it is the join attempt they are actively making (currentCall not yet
				// assigned, but pendingJoin still matches). A late callback after
				// decline/switch matches neither - the local UI/recent cleanup below still
				// runs, but the silent finish must not. The server gate stays authoritative
				// and refuses to finish a call that still has active users.
				const pendingJoin = this.pendingJoin;
				const isActiveJoin = !!pendingJoin
					&& ((callUuid !== null && pendingJoin.uuid === callUuid)
						|| (callId !== null && pendingJoin.id === callId));
				if (this.currentCall === call || isActiveJoin)
				{
					const finishData = { silent: 'Y' };
					if (callId)
					{
						finishData.callId = callId;
					}
					if (callUuid)
					{
						finishData.callUuid = callUuid;
					}
					stuckCallFinishTracker.scheduleFinish(callId, callUuid, () => callEngine.getRestClient()
						.callMethod('call.CallManager.finish', finishData)
						.catch((e) => CallUtil.error('call.CallManager.finish failed', e)));
				}

				const callFields = {
					id: callId,
					uuid: callUuid,
					provider: call?.provider ?? callInfo.provider,
					associatedEntity: call?.associatedEntity ?? callInfo.associatedEntity,
				};
				BX.postComponentEvent('CallEvents::inactive', [callFields], 'im.recent');
				BX.postComponentEvent('CallEvents::inactive', [callFields], 'im.messenger');
			}

			this.__createErrorToastAfterTeardown(BX.message('MOBILE_CALL_CAN_NOT_JOIN_ALREADY_FINISHED'));
		}

		__createErrorControlToast(message, global = false, options = {})
		{
			const toastParams = buildErrorToastParams(message, options);

			const anchor = global ? undefined : this.getToastAnchor();
			if (!anchor)
			{
				Notification.showErrorToast(toastParams);

				return;
			}

			Notification.showErrorToast(toastParams, anchor);
		}

		// A toast shown while the call layer is closing goes down with the layer, so it waits in the
		// layer queue. Enqueued one microtask later: a clearEverything() called right after this method
		// must queue its teardown first. Relies on clearEverything() queueing the layer close
		// synchronously; deferring that close (e.g. behind an await) brings the lost toasts back.
		__createErrorToastAfterTeardown(message)
		{
			Promise.resolve()
				.then(() => this.enqueueWidgetLayerOp(() => this.__createErrorControlToast(message, true)))
				.catch((error) => CallUtil.error('error toast after teardown failed', error))
			;
		}

		#isLargeCallBlocked(roomType)
		{
			return roomType === BX.Call.RoomType.Large
				&& !CallSettingsManager.isLargeMobileCallEnabled;
		}

		#runWithCurrentCallGuard(callback, expectedCall = null)
		{
			try
			{
				// The result is handed back: a body that ends in a promise (answering a call) must
				// be awaited by the caller, or its rejection reaches no handler at all.
				return callback.call(this);
			}
			catch (error)
			{
				// A call finished elsewhere is gone from currentCall, and a body that reads it
				// throws: that, and only that, is the loss this guard translates into a code.
				const isCallLost = !this.currentCall;
				if (isCallLost)
				{
					this.clearEverything();
				}

				// Mismatch means another call replaced ours mid-flight: the room we
				// started with is not necessarily gone, so it must not be treated
				// as a stuck call and finished on the server.
				const isSuperseded = expectedCall !== null && this.currentCall !== expectedCall;
				if (isSuperseded)
				{
					throw { code: CallError.answerSuperseded };
				}

				if (isCallLost)
				{
					throw { code: CallError.alreadyFinished };
				}

				// The call is still ours, so the body failed on its own. Passing it on as
				// alreadyFinished would read as a closed room downstream (toast, card dismissal,
				// the call_already_finished outcome in analytics) and hide a client defect
				// behind a normal end of a call.
				throw error;
			}
		}

		onAllParticipantsAudioMuted(params){
			if(env.userId != params.fromUserId){
				/*this.currentCall.setMuted(true);
				this.callView.setMuted(true);
				if (this.nativeCall)
				{
					this.nativeCall.mute(true);
				}*/

				this.muteMicDevice(true);

				const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
				const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

				let contentPhrase = 'CALLMOBILE_USER_TURNED_OFF_MIC_FOR_ALL_' + initiatorGender;

				const content = CallUtil.getCustomMessage(contentPhrase, {
					gender: initiatorGender,
					name: initiatorUserModel.data.name,
				});

				this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
			}
		}

		onParticipantAudioMuted(params){
			if(env.userId == params.toUserId){
				/*this.currentCall.setMuted(true);
				this.callView.setMuted(true);
				if (this.nativeCall)
				{
					this.nativeCall.mute(true);
				}*/

				this.muteMicDevice(true);

				const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
				const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

				let contentPhrase = 'CALLMOBILE_USER_TURNED_OFF_YOUR_MIC_' + initiatorGender;

				const content = CallUtil.getCustomMessage(contentPhrase, {
					gender: initiatorGender,
					name: initiatorUserModel.data.name,
				});

				this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
			}
		}

		onAllParticipantsVideoMuted(params)
		{
			if(env.userId != params.fromUserId){
				this.switchCameraDeviceState(false);

				const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
				const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

				let contentPhrase = 'CALLMOBILE_USER_TURNED_OFF_CAM_FOR_ALL_' + initiatorGender;

				const content = CallUtil.getCustomMessage(contentPhrase, {
					gender: initiatorGender,
					name: initiatorUserModel.data.name,
				});

				this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
			}
		}

		onParticipantVideoMuted(params)
		{
			if(env.userId == params.toUserId){
				this.switchCameraDeviceState(false);

				const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
				const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

				let contentPhrase = 'CALLMOBILE_USER_TURNED_OFF_YOUR_CAM_' + initiatorGender;

				const content = CallUtil.getCustomMessage(contentPhrase, {
					gender: initiatorGender,
					name: initiatorUserModel.data.name,
				});

				this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
			}
		}

		onAllParticipantsScreenshareMuted(params)
		{
			if(env.userId != params.fromUserId){
				this.callView.setUserScreenState(false);

				const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
				const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

				let contentPhrase = 'CALLMOBILE_USER_TURNED_OFF_SCREENSHARE_FOR_ALL_' + initiatorGender;

				const content = CallUtil.getCustomMessage(contentPhrase, {
					gender: initiatorGender,
					name: initiatorUserModel.data.name,
				});

				this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
			}
		}

		onParticipantScreenshareMuted(params)
		{
			this.callView.setUserScreenState(params.toUserId, false);

			if(env.userId == params.toUserId){
				const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
				const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

				let contentPhrase = 'CALLMOBILE_USER_TURNED_OFF_YOUR_SCREENSHARE_' + initiatorGender;

				const content = CallUtil.getCustomMessage(contentPhrase, {
					gender: initiatorGender,
					name: initiatorUserModel.data.name,
				});

				this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
			}
		}

		onUserPermissionsChanged(params)
		{
			// The event reaches every participant of the room: that is how the "Allow" button
			// disappears for a second moderator once somebody else granted the right.
			this.callView?.setUserPermissionToSpeakState(params.toUserId, params.allow);

			// Everything below speaks to the addressee alone: the notification is about their own
			// rights, and the hand being lowered is their own.
			if (env.userId != params.toUserId)
			{
				return;
			}

			const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
			const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

			let contentPhrase = 'CALLMOBILE_ADMIN_ALLOWED_TURN_ON_ALL_FOR_YOU_BY_HANDRAISE_' + initiatorGender;

			if (!params.allow)
			{
				contentPhrase = 'CALLMOBILE_ADMIN_NOT_ALLOWED_TURN_ON_ALL_FOR_YOU_BY_HANDRAISE_' + initiatorGender;
				const floorState = this.callView.getUserFloorRequestState(env.userId);

				if (floorState)
				{
					this.onFloorRequestButtonClick();
				}
			}

			const content = CallUtil.getCustomMessage(contentPhrase, {
				gender: initiatorGender,
				name: initiatorUserModel.data.name,
			});

			this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
		}

		onRoomSettingsChanged(params)
		{
			if (params?.notShowNotify)
			{
				return;
			}

			// AC-028: the provider has already updated CCallUtil.roomPermissions before emitting this
			// event, so re-rendering the open participants sheet re-reads it and keeps the
			// "Manage" toggles in sync for every moderator in real time.
			this.callView?.refreshParticipantsListView?.();

			let typesOfMute = {'audio': 'mic', 'video': 'cam', 'screen_share': 'screenshare'};

			let content = '';
			let isAllow = false;

			const initiatorUserModel = this.callView.userRegistry.get(params.fromUserId);
			const initiatorGender = (initiatorUserModel.data.gender ? initiatorUserModel.data.gender.toUpperCase() : 'M');

			if (params.eft === true)
			{
				this.lastCalledChangeSettingsUserName = initiatorUserModel.data.name;
				this.lastCalledChangeSettingsUserGender = initiatorGender;

				if (params.fromUserId != env.userId)
				{
					const typesOfMuteMessage =
					{
						'audio': 'CALLMOBILE_USER_NOT_ALLOW_TURN_ON_MIC',
						'video': 'CALLMOBILE_USER_NOT_ALLOW_TURN_ON_CAM',
						'screen_share': 'CALLMOBILE_USER_NOT_ALLOW_TURN_ON_SCREENSHARE',
					};

					let contentPhrase = typesOfMuteMessage[params.act] + '_' + initiatorGender;

					content = CallUtil.getCustomMessage(contentPhrase, {
						gender: initiatorGender,
						name: initiatorUserModel.data.name,
					});
				}
			}
			else
			{
				isAllow = true;
				if (params.fromUserId != env.userId)
				{
					const typesOfMuteMessage =
					{
						'audio': 'CALLMOBILE_USER_ALLOW_TURN_ON_MIC',
						'video': 'CALLMOBILE_USER_ALLOW_TURN_ON_CAM',
						'screen_share': 'CALLMOBILE_USER_ALLOW_TURN_ON_SCREENSHARE',
					};

					let contentPhrase = typesOfMuteMessage[params.act] + '_' + initiatorGender;

					content = CallUtil.getCustomMessage(contentPhrase, {
						gender: initiatorGender,
						name: initiatorUserModel.data.name,
					});

				}
			}

			// A room-wide restriction revokes every individual grant, so the "Allow" buttons come
			// back (web `_onRoomSettingsChanged`, reset on a notification that is not an allowance).
			if (!isAllow)
			{
				this.callView?.setAllUserPermissionToSpeakState(false);
			}

			// No phrase for the initiator's own change or an unknown act: an empty toast is not shown.
			if (!content)
			{
				return;
			}

			this.__createCallControlToast({message: content, avatarUrl: initiatorUserModel.data.avatar});
		}

		onCallConnected()
		{
			this.stopAnswerConnectionTimeout();
			this.startMonitoring();
			this.addMonitoringLog('Connected to the call', LOG_LEVEL.INFO);

			if (!(this.currentCall instanceof PlainCall) && !(this.currentCall instanceof PlainCallJwt))
			{
				const cameraEnabled = this.currentCall.isVideoEnabled();
				const microphoneMuted = this.currentCall.isMuted();

				if (!CallUtil.havePermissionToBroadcast('cam') && cameraEnabled)
				{
					this.switchCameraDeviceState(false);
					this.__createHintControlToast({
						message: this.getBroadcastProhibitedHint('CAM'),
					});
				}

				if (!CallUtil.havePermissionToBroadcast('mic') && !microphoneMuted)
				{
					this.muteMicDevice(true);
					this.__createHintControlToast({
						message: this.getBroadcastProhibitedHint('MIC'),
					});
				}
			}
			if (this.callView
				&& this.currentCall instanceof PlainCallJwt
				&& typeof this.currentCall.plainCallJwt?.switchCallType === "function"
				&& CallSettingsManager.plainCallFollowUpEnabled
			)
			{
				this.callView.setIsNativeSwitchingTypeSupported(true);
			}

			setTimeout(() => {
				this.chooseAudioDevice()
			}, 2000);

			this.showActiveCallNotification();
		}

		chooseAudioDevice()
		{
			if (CallUtil.getSdkAudioManager().currentDevice === AUDIO_DEVICE.BLUETOOTH)
			{
				this.callView?.setSoundOutputDevice(CallUtil.getSdkAudioManager().currentDevice);
				return;
			}
			if (this.selectedAudioDeviceOnIncoming)
			{
				CallUtil.getSdkAudioManager().selectAudioDevice(this.selectedAudioDeviceOnIncoming);
			}
			else
			{
				CallUtil.getSdkAudioManager().selectAudioDevice(DEFAULT_DEVICE);
			}

			this.callView?.setSoundOutputDevice(CallUtil.getSdkAudioManager().currentDevice);
		}

		onRecorderStatusChanged({ status, error } = {})
		{
			if (this.currentCall && !this.currentCall.isCopilotInitialized
				&& this.currentCall.initiatorId === this.currentCall.userId
			)
			{
				this.sendStartCopilotRecordAnalytics({ isAutostart: true });
			}

			this.onUpdateCallCopilotState({
				isTrackRecordOn: status,
				senderId: error ? env.userId : '',
			});
		}

		onChatUserChanged(chatInfo)
		{
			if (this.currentCall?.associatedEntity.id === chatInfo.dialogId)
			{
				// TODO: create updater fields in plain, plain-jwt, bitrix-jwt, etc
				this.currentCall.associatedEntity.userCounter = chatInfo.userCount;
				this.callView.updateTotalUsersCount(chatInfo.userCount);
			}
		}

		onChatUsersCountUpdate()
		{
			if (this.callView && this.currentCall?.associatedEntity)
			{
				this.callView.updateTotalUsersCount(this.currentCall.associatedEntity.userCounter);
			}
		}

		onNativeCallAnswered(nativeAction)
		{
			CallUtil.log('onNativeCallAnswered');

			if (this.nativeCall)
			{
				this._nativeAnsweredAction = nativeAction;

				if (!this.ignoreNativeCallAnswer)
				{
					// call view can be not initialized yet
					if (this.callViewPromise)
					{
						this.callViewPromise.then(() => {
							this.answerCurrentCall(this.nativeCall.params.video);
						});
					}
					else if (this.callView)
					{
						this.answerCurrentCall(this.nativeCall.params.video);
					}
					else
					{
						CallUtil.error('callView is not initialized');
					}
				}
			}
		}

		onNativeCallEnded(nativeAction)
		{
			let actionPromise = Promise.resolve();

			if (this.nativeCall && this.nativeCall.connected)
			{
				this.onHangupButtonClick();
			}
			else if (this.currentCall?.joinStatus === BX.Call.JoinStatus.Remote)
			{
				// Call was answered on another device, just clean up without declining
				this.clearEverything();
			}
			else
			{
				actionPromise = this.declineCall();
			}

			if (nativeAction)
			{
				const fulfillAction = () => nativeAction.fullfill();
				const safetyTimeout = new Promise((resolve) => {
					setTimeout(resolve, 500);
				});

				Promise.race([actionPromise, safetyTimeout])
					.catch(() => {})
					.then(fulfillAction);
			}
		}

		onNativeCallMuted(muted)
		{
			if (!this.currentCall || this.currentCall.muted === muted)
			{
				return;
			}
			//this.currentCall.setMuted(muted);
			//this.callView.setMuted(muted);
			this.muteMicDevice(muted);
		}

		onNativeCallVideoIntent()
		{
			setTimeout(() => this.onCameraButtonClick(), 1000);
		}

		getMaxActiveMicrophonesCount()
		{
			return 4;
		}

		canCallBeAnswered(call, ignoreCallTimeout)
		{
			const isEnoughTimeAfterDecline = ignoreCallTimeout || (this.callInviteTime + this.callDeclineTimeout) < Date.now();
			const isSwitchToGroupCall = this.currentCall && !this.currentCall.parentId && !this.currentCall.parentUuid && (call.parentId || call.parentUuid);
			if (!this.callInviteTime || isEnoughTimeAfterDecline || isSwitchToGroupCall)
			{
				return true;
			}

			return false;
		}

		switchMediaOnConnectionType()
		{
			this.callView?.setState({ remoteStream: null });
			const micState = this.currentCall.isMuted();
			const videoState = this.currentCall.isVideoEnabled();
			this.currentCall.setVideoEnabled(videoState, true)
			this.currentCall.setMuted(micState, true);
			this.currentCall.setReceiveMedia(true);
			// this.currentCall.plainCallJwt.sendAudio = micState;
			// this.currentCall.setSendVideo(videoState);

		}


		clearEverything(force, expectedCall = null)
		{
			// A late teardown of a call that is no longer current must not touch its
			// successor: by then the view, native call and layer belong to the new call.
			if (expectedCall && this.currentCall && this.currentCall !== expectedCall)
			{
				CallUtil.warn('clearEverything: skipped, call was superseded');

				return;
			}

			this.stopMonitoring();

			this.#clearInviteReconciliation();

			this.pendingJoin = null;

			if (this.currentCall)
			{
				this.currentCall.hangup(force);
				this.removeCallEvents();
				this.currentCall = null;
				MediaDevices.stopStreaming();
			}

			if (this._nativeAnsweredAction)
			{
				this._nativeAnsweredAction.fail();
				this._nativeAnsweredAction = null;
			}

			if (this.nativeCall)
			{
				this.nativeCall
					.off('answered', this.onNativeCallAnsweredHandler)
					.off('ended', this.onNativeCallEndedHandler)
					.off('muted', this.onNativeCallMutedHandler)
					.off('videointent', this.onNativeCallVideoIntentHandler);
				this.nativeCall.finish();
				this.nativeCall = null;
			}
			this.ignoreNativeCallAnswer = false;

			this.closeIndicator();

			this.widgetLayerTeardownPending = true;
			this.enqueueWidgetLayerOp(() => {
				// Read rootWidget at execution time: a queued open may have replaced the layer
				// since this teardown was enqueued.
				const closingWidget = this.rootWidget;
				if (closingWidget === null)
				{
					this.widgetLayerTeardownPending = false;
					if (!uicomponent.widgetLayer())
					{
						return this.restoreTelephonyView();
					}

					return Promise.resolve();
				}

				if (uicomponent.widgetLayer())
				{
					return uicomponent.widgetLayer().close().then(() => {
						if (this.rootWidget === closingWidget)
						{
							this.rootWidget = null;
							this.widgetLayerTeardownPending = false;

							return this.restoreTelephonyView();
						}
					}, () => {
						// close() failed: keep the layer, but let it anchor toasts again.
						if (this.rootWidget === closingWidget)
						{
							this.widgetLayerTeardownPending = false;
						}
					});
				}

				if (this.rootWidget === closingWidget)
				{
					this.rootWidget = null;
					this.widgetLayerTeardownPending = false;

					return this.restoreTelephonyView();
				}

				return Promise.resolve();
			});

			if (this.callProvider === BX.Call.Provider.Plain)
			{
				this.callInviteTime = null;
			}

			this.stopLocalVideoStream(true);
			this.localVideoRequired = true;
			this.callView = null;
			this.removeViewEvents();
			this.stopCheckOutputDevice();
			this.callStartTime = null;
			this.callViewPromise = null;
			this.callAnswered = false;
			this.poorConnectionWarningShown = false;
			this.isReconnecting = false;
			this.stopAnswerConnectionTimeout();
			this.stopConnectionQualityCheck();
			this._stopQoSStatsPolling();
			this.stopCallTimer();
			this.ringtone.stop();
			device.setIdleTimerDisabled(false);
			this.changeProximitySensorStatus(false);
			this.callWithLegacyMobile = false;
			this.selectedAudioDeviceOnIncoming = null;
			CallUtil.resetCallScopedState();
			this.lastCalledChangeSettingsUserName = Loc.getMessage('CALLMOBILE_DEFAULT_NAME_OF_MODERATOR');
			this.lastCalledChangeSettingsUserGender = 'M';

			this.startCallPromise = null;
			this.localVideoPromise = null;

			// Reset QoS state so the next call starts clean.
			// Both are null when mobile QoS is disabled / API < MIN_QOS_API_VERSION (constructor),
			// so guard the reset to avoid throwing during teardown (would abort viewClosed events).
			this._qosCollector?.reset();
			this._qosResolver?.reset();

			BX.postComponentEvent('CallEvents::viewClosed', []);
			BX.postWebEvent('CallEvents::viewClosed', {});
		}

		runCopilotAction(copilotEnabled)
		{
			const action = copilotEnabled ? 'call.Track.start' : 'call.Track.stop';

			return BX.ajax.runAction(action, {
				data: { callId: this.currentCall.id, callUuid: this.currentCall.uuid }
			});
		}

		requestDeviceAccess(withVideo)
		{
			return new Promise((resolve, reject) => {
				MediaDevices.requestMicrophoneAccess().then(
					() => {
						if (!withVideo)
						{
							return resolve();
						}
						MediaDevices.requestCameraAccess().then(
							() => resolve(),
						).catch(({ justDenied }) => reject(new DeviceAccessError(justDenied)));
					},
				).catch(({ justDenied }) => reject(new DeviceAccessError(justDenied)));
			});
		}

		normalizeChatId(chatId)
		{
			if (!chatId)
			{
				return 0;
			}

			if (chatId.includes('chat'))
			{
				chatId = chatId.replace('chat', '');
			}

			return chatId;
		}

		getAnalyticsUserType()
		{
			const userData = BX.componentParameters.get('currentUserData', {});
			const userTypes = {
				user: 'user_intranet',
				extranet: 'user_extranet',
				collaber: 'user_collaber',
			};

			return userTypes[userData.type] ?? userTypes.user;
		}

		changeProximitySensorStatus(status, audioDevice, isVideoEnabled)
		{
			this.canProximitySensorBeEnabled = status;
			if (!this.currentCall || this.isAppPaused)
			{
				device.setProximitySensorEnabled(false);
				return;
			}
			if (audioDevice == null)
			{
				audioDevice = CallUtil.getSdkAudioManager().currentDevice;
			}
			if (isVideoEnabled == null)
			{
				isVideoEnabled = this.currentCall.isVideoEnabled();
			}
			if (audioDevice != AUDIO_DEVICE.RECEIVER || isVideoEnabled)
			{
				device.setProximitySensorEnabled(false);
				return;
			}
			device.setProximitySensorEnabled(status);
		}

		async test(status = 'call', viewProps = {})
		{
			const users = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 464, 473];
			this.currentCall = new DummyCall();

			await this.openCallView({
				status,
				isGroupCall: true,
				isVideoCall: true,
				associatedEntityName: 'Very very long chat name. Very very long chat name. Very very long chat name. And again.',
				associatedEntityAvatar: '',
				...viewProps,
			});
			this.bindCallEvents();
			this.bindViewEvents();
			const userStates = {};
			users.forEach((userId) => userStates[userId] = userId > 10 ? BX.Call.UserState.Connected : BX.Call.UserState.Idle);
			this.callView.setUserStates(userStates);
			this.callView.unpinUser();
			// users.forEach(userId => this.callView.setUserFloorRequestState(userId, true));

			this.currentCall.getLocalMedia();

			const response = await BX.rest.callMethod('im.user.list.get', {
				ID: users.concat(env.userId),
				AVATAR_HR: 'Y',
			});
			this.callView.setUserData(response.data());
			this.callView.setUserMicrophoneState(473, false);

			const stream = await MediaDevices.getUserMedia({ audio: true, video: true });
			CallUtil.log('trying get video');
			CallUtil.log('video track received');
			CallUtil.log(stream.getTracks());
			this.stream = stream;
			this.callView.setVideoStreams([{id: env.userId, stream: stream}]);
			this.callView.setVideoStreams([{id: 4, stream: stream}]);
			this.callView.setVideoStreams([{id: 5, stream: stream}]);
		}

		startCheckOutputDevice()
		{
			this.checkOutputDeviceInterval = setInterval(() => this.checkOutputDevice(), 1000);
		}

		stopCheckOutputDevice()
		{
			clearInterval(this.checkOutputDeviceInterval);
		}

		checkOutputDevice()
		{
			const setDevice = this.callView?.getSoundOutputDevice();
			if (IS_IOS
				&& CallUtil.getSdkAudioManager().currentDevice === AUDIO_DEVICE.BLUETOOTH
				&& (setDevice === AUDIO_DEVICE.RECEIVER || setDevice === AUDIO_DEVICE.WIRED)
			)
			{
				this.__createHintControlToast({ message: BX.message('CALLMOBILE_MESSAGE_SWITCH_BP_DEVICE') });
			}

			const currentSdkDevice = CallUtil.getSdkAudioManager().currentDevice;

			if (IS_ANDROID
				&& this.selectedAudioDeviceOnIncoming
				&& currentSdkDevice !== this.selectedAudioDeviceOnIncoming
				&& currentSdkDevice !== AUDIO_DEVICE.BLUETOOTH
				&& currentSdkDevice !== AUDIO_DEVICE.WIRED)
			{
				CallUtil.getSdkAudioManager().selectAudioDevice(this.selectedAudioDeviceOnIncoming);

				return;
			}

			if (this.callView && this.callView.state.soundOutputDevice !== currentSdkDevice)
			{
				this.callView.setSoundOutputDevice(currentSdkDevice);
			}
		}

		testMenu(count = 5, withSeparators = false)
		{
			const items = [];
			for (let i = 0; i < count; i++)
			{
				items.push({
					text: `items ${i}`,
					iconClass: 'returnToSpeaker',
					onClick: () => CallUtil.log(`item ${i} click`),
				});
				if (withSeparators)
				{
					items.push({ separator: true });
				}
			}

			this.menu = new CallMenu({
				items: [
					{
						text: 'zxc iop',
						iconClass: 'participants',
						showSubMenu: true,
						color: '#FF0000',
						onClick: () => {
							CallUtil.log(456);
						},
					},
					{ separator: true },
					...items,
				],
				onClose: () => {
					CallUtil.log('test menu closed');
					this.menu && this.menu.destroy();
					this.enqueueWidgetLayerOp(() => uicomponent.widgetLayer() ? uicomponent.widgetLayer().close() : Promise.resolve());
				},
				onDestroy: () => {
					this.menu = null;
				},
			});

			this.openWidgetLayer().then(() => this.menu.show())
				.then(() => CallUtil.log('success'))
				.catch((e) => CallUtil.error(e));
		}

		testDevices()
		{
			const menuItems = CallUtil.getSdkAudioManager().availableAudioDevices.map((deviceAlias) => {
				return {
					text: deviceAlias,
					selected: deviceAlias === CallUtil.getSdkAudioManager().currentDevice,
					onClick: () => {
						if (this.menu)
						{
							this.menu.close();
						}
						CallUtil.getSdkAudioManager().selectAudioDevice(deviceAlias);
					},
				};
			});
			menuItems.push({
				separator: true,
			});
			menuItems.push({
				text: BX.message('MOBILE_CALL_MENU_CANCEL'),
				onClick: () => {
					if (this.menu)
					{
						this.menu.close();
					}
				},
			});

			CallUtil.log(menuItems);

			this.menu = new CallMenu({
				items: menuItems,
				onClose: () => this.menu.destroy(),
				onDestroy: () => {
					this.menu = null;
					this.enqueueWidgetLayerOp(() => uicomponent.widgetLayer() ? uicomponent.widgetLayer().close() : Promise.resolve());
				},
			});

			this.openWidgetLayer().then(() => this.menu.show())
				.then(() => CallUtil.log('success'))
				.catch((e) => CallUtil.error(e));
		}

		ttt()
		{
			CallUtil.log(`${pathToExtension}img/blank.png`);
			callInterface.indicator().setMode('active');
			callInterface.indicator().imageUrl = `${pathToExtension}img/blank.png`;
			callInterface.indicator().show();
		}

		hasIncomingCallHider(call)
		{
			if (!call)
			{
				return false;
			}
			const isLegacyCall = CallUtil.isLegacyCall(call.provider, call?.scheme);

			return !isLegacyCall
				&& call.provider === BX.Call.Provider.Bitrix
				&& call.cancelIncomingCallHiding
				&& call.scheduleIncomingCallHiding;
		}
	}

	class DummyCall
	{
		videoEnabled = false;
		associatedEntity = {
			type: 'chat',
			advanced: {
				chat: {},
			},
		};

		constructor()
		{
			this.eventEmitter = new JNEventEmitter();
		}

		on(event, handler)
		{
			this.eventEmitter.on(event, handler);
			return this;
		}

		isVideoEnabled()
		{
			return this.videoEnabled;
		}

		setVideoEnabled(videoEnabled)
		{
			videoEnabled = (videoEnabled === true);
			if (this.videoEnabled === videoEnabled)
			{
				return;
			}

			this.videoEnabled = videoEnabled;

			if (this.videoEnabled)
			{
				if (this.localStream.getVideoTracks().length > 0)
				{
					MediaDevices.startCapture();
					this.eventEmitter.emit(BX.Call.Event.onLocalMediaReceived, [this.localStream]);
				}
			}
			else
			{
				MediaDevices.stopCapture();

				this.eventEmitter.emit(BX.Call.Event.onLocalMediaStopped);
			}
		}

		getLocalMedia()
		{
			return new Promise((resolve) => {
				MediaDevices.getUserMedia({ audio: true, video: this.videoEnabled }).then((stream) => {
					if (this.videoEnabled)
					{
						this.eventEmitter.emit(BX.Call.Event.onLocalMediaReceived, [stream]);
					}

					if (!this.videoEnabled && this.localStream)
					{
						this.eventEmitter.emit(BX.Call.Event.onLocalMediaStopped);
					}

					this.localStream = stream;
					resolve();
				});
			});
		}

		switchCamera()
		{
			MediaDevices.switchVideoSource();
		}

		isFrontCameraUsed()
		{
			return MediaDevices.cameraDirection === "front";
		}

		hangup() {}
	}

	if ('uicomponent' in window && uicomponent.widgetLayer())
	{
		uicomponent.widgetLayer().close();
	}

	module.exports = {
		CallController,
	};
});

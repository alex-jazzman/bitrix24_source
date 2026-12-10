/*
* @module call/calls/engine
*/
jn.define('call/calls/engine', (require, exports, module) => {
	const { EntityReady } = require('entity-ready');
	const { debounce } = require('utils/function');
	const { EventType, CallPresence } = require('call/const');
	const { CallSettingsManager } = require('call/settings-manager');
	const { BitrixCallJwt } = require('call/calls/bitrix-jwt');
	const { BitrixCallDev } = require('call/calls/bitrix-dev');
	const { BitrixCall } = require('call/calls/bitrix');
	const { PlainCallJwt } = require('call/calls/plain-jwt');
	const { PlainCall } = require('call/calls/plain');
	const { VoximplantCall } = require('call/calls/voximplant');
	const { stuckCallFinishTracker } = require('call/calls/stuck-call-finish-tracker');
	const { shouldDeferActiveCallInit } = require('src/should-defer-active-call-init');


	const blankAvatar = '/bitrix/js/im/images/blank.gif';
	const ajaxActions = {
		createCall: 'call.CallManager.create',
		createChildCall: 'call.CallManager.createChildCall',
		getChat: 'im.v2.Chat.get',
		getPublicChannels: 'pull.channel.public.list',
		getCall: 'call.CallManager.get',
		getActive: 'call.Recent.getActive',
		startTrack: 'call.Track.start',
		stopTrack: 'call.Track.stop',
	};

	// Type and version of the `Call::reaction` envelope, shared by every provider.
	const REACTION_ENVELOPE_TYPE = 'reaction';
	const REACTION_ENVELOPE_VERSION = 1;

	const pingTTLWebsocket = 10;
	const pingTTLPush = 45;
	const RECONCILE_DEBOUNCE_MS = 3000;
	const CHAT_USER_COUNTER_CACHE_TTL_MS = 60 * 1000;
	// Matches the default CallStub lifetime: both guard the same window against a finished
	// call coming back, and it stays well above the ping TTLs above.
	const FINISHED_CALL_TTL_MS = 120 * 1000;

	// The ringer is raised for a fresh event, or for a manual invitation (a direct human
	// add to a running conference -- it rings even when stale). Card-only reconciliation
	// and stale automatic events raise the recent card only, never the ringer.
	function shouldRaiseRinger(isStale, isCardOnly, isManualInvite)
	{
		return !isCardOnly && (!isStale || isManualInvite);
	}

	// A push names the sender of the invite in `inviteSenderId` (0 when unknown), like the pull;
	// a server without the field only has `senderId`, the author of the push.
	function getPushInviteSender(params)
	{
		return params.inviteSenderId ?? params.senderId;
	}

	// The direction of an invite follows its sender, not the creator of the call: the creator
	// invited back by another participant receives an incoming call. Only an invite the user sent
	// themselves is outgoing; an unknown sender (empty or 0) still means an invite to this user.
	function getInviteDirection(senderId)
	{
		const isOwnInvite = Number(senderId) > 0 && Number(senderId) === Number(env.userId);

		return isOwnInvite ? BX.Call.Direction.Outgoing : BX.Call.Direction.Incoming;
	}

	// Calls a pull invite has made incoming. A push for the same invite may name the user as its
	// sender (a user re-added to the chat of their own call) and must not turn them outgoing again.
	const callsIncomingByPull = new WeakSet();

	function rememberPullDirection(call)
	{
		if (call.direction === BX.Call.Direction.Incoming)
		{
			callsIncomingByPull.add(call);
		}
		else
		{
			callsIncomingByPull.delete(call);
		}
	}

	function applyKnownChatUserCounter(associatedEntity, chatUserCounters)
	{
		const dialogId = associatedEntity?.id;
		if (dialogId === undefined || !chatUserCounters?.has(String(dialogId)))
		{
			return associatedEntity;
		}
		const key = String(dialogId);
		const cachedCounter = chatUserCounters.get(key);
		chatUserCounters.delete(key);
		if (Date.now() - cachedCounter.receivedAt > CHAT_USER_COUNTER_CACHE_TTL_MS)
		{
			return associatedEntity;
		}

		return {
			...associatedEntity,
			userCounter: cachedCounter.userCount,
		};
	}

	BX.Call = {};

	BX.Call.State = {
		Incoming: 'Incoming',
	};

	BX.Call.UserState = {
		Idle: 'Idle',
		Busy: 'Busy',
		Calling: 'Calling',
		Unavailable: 'Unavailable',
		Declined: 'Declined',
		Ready: 'Ready',
		Connecting: 'Connecting',
		Connected: 'Connected',
		Failed: 'Failed',
	};

	BX.Call.JoinStatus = {
		None: 'none',
		Local: 'local',
		Remote: 'remote',
	};

	BX.Call.Type = {
		Instant: 1,
		Permanent: 2,
	};

	BX.Call.Provider = {
		Plain: 'Plain',
		Voximplant: 'Voximplant',
		Bitrix: 'Bitrix',
	};

	BX.Call.RoomType = {
		Small: 1,
		Conference: 2,
		Large: 3,
		Personal: 4,
	};

	BX.Call.RecorderStatus = {
		None: 0, // recording not available at the moment
		Ready: 1, // recording not started but available
		Enabled: 2, // recording started and not paused
		Disabled: 3, // recording stopped and can not be resumed
		Paused: 4, // recording started and paused
		Destroyed: 5, // recording will be aborted and no results will be provided
	};

	BX.Call.ErrorPreventingReconnection = {
		CanNotCreateRoom: 1,
		InputError: 2,
		AccessDenied: 3,
		RoomNotFound: 5,
		MalfunctioningSignaling: 7,
	};

	BX.Call.CallError = {
		SecurityKeyChanged: 'SECURITY_KEY_CHANGED',
		RoomClosed: 'ROOM_CLOSED',
		EmptySignalingUrl: 'EMPTY_SIGNALING_URL',
		EmptyCallToken: 'EMPTY_CALL_TOKEN',
		MediaServerMissingParams: 'MEDIA_SERVER_MISSING_PARAMS',
		MediaServerUnreachable: 'MEDIA_SERVER_UNREACHABLE',
		CallNotFound: 'CALL_NOT_FOUND',
		AlreadyFinished: 'ALREADY_FINISHED',
		UnsupportedProvider: 'UNSUPPORTED_PROVIDER',
	};

	BX.Call.StreamTag = {
		Main: 'main',
		Screen: 'screen',
	};

	BX.Call.Direction = {
		Incoming: 'Incoming',
		Outgoing: 'Outgoing',
	};

	BX.Call.Quality = {
		VeryHigh: 'very_high',
		High: 'high',
		Medium: 'medium',
		Low: 'low',
		VeryLow: 'very_low',
	};

	BX.Call.UserMnemonic = {
		all: 'all',
		none: 'none',
	};

	BX.Call.Event = {
		onUserInvited: 'onUserInvited',
		onUserJoined: 'onUserJoined',
		onUsersJoined: 'onUsersJoined',
		onUserStateChanged: 'onUserStateChanged',
		onUserMicrophoneState: 'onUserMicrophoneState',
		onUserCameraState: 'onUserCameraState',
		onUserScreenState: 'onUserScreenState',
		onUsersLimitExceeded: 'onUsersLimitExceeded',
		onUserVoiceStarted: 'onUserVoiceStarted',
		onUserVoiceStopped: 'onUserVoiceStopped',
		onUserFloorRequest: 'onUserFloorRequest', // request for a permission to speak
		onUserEmotion: 'onUserEmotion',
		onUserReaction: 'onUserReaction',
		onLocalMediaReceived: 'onLocalMediaReceived',
		onLocalMediaStopped: 'onLocalMediaStopped',
		onDeviceListUpdated: 'onDeviceListUpdated',
		onRTCStatsReceived: 'onRTCStatsReceived',
		onCallFailure: 'onCallFailure',
		onStreamReceived: 'onStreamReceived',
		onStreamRemoved: 'onStreamRemoved',
		onJoin: 'onJoin',
		onLeave: 'onLeave',
		onActive: 'onActive',
		onInactive: 'onInactive',
		onDestroy: 'onDestroy',
		onHangup: 'onHangup',
		onPullEventUserInviteTimeout: 'onPullEventUserInviteTimeout',
		onReconnected: 'onReconnected',
		onReconnecting: 'onReconnecting',

		onSwitchTrackRecordStatus: 'onSwitchTrackRecordStatus',
		onRecorderStatusChanged: 'onRecorderStatusChanged',
		onCallTokenRequest: 'onCallTokenRequest',
		onAllParticipantsVideoMuted: 'onAllParticipantsVideoMuted',
		onAllParticipantsAudioMuted: 'onAllParticipantsAudioMuted',
		onAllParticipantsScreenshareMuted: 'onAllParticipantsScreenshareMuted',
		onRecordState: 'onRecordState',

		onParticipantAudioMuted: 'onParticipantAudioMuted',
		onParticipantVideoMuted: 'onParticipantVideoMuted',
		onParticipantScreenshareMuted: 'onParticipantScreenshareMuted',
		onSwitchConnectionType: 'switchConnectionType',

		onRoomSettingsChanged: 'onRoomSettingsChanged',
		onUserPermissionsChanged: 'onUserPermissionsChanged',

		onCallConnected: 'onCallConnected',

		onActiveCallNotificationSwitchMicrophoneStatusPress: 'onActiveCallNotificationSwitchMicrophoneStatusPress',
		onActiveCallNotificationHangupButtonPress: 'onActiveCallNotificationHangupButtonPress',
		onRemoteTrackAdded: 'onRemoteTrackAdded',

		// QoS: emitted by bitrix-jwt when QoSState arrives from the signaling server (TPL-01 / EVENT-01).
		// Payload: [{ participantId, state, reason, notify }]
		onQoSStateChanged: 'onQoSStateChanged',
	};

	BX.Call.Scheme = {
		classic: 1,
		jwt: 2,
	};

	class CallEngine
	{
		#callPresence = CallPresence.Unknown;
		#needsActiveCallsUpdate = false;
		#isAppPaused = false;
		#wasAppPaused = false;
		#pullWasOffline = true;
		#reconcileInFlight = false;
		#reconcilePending = false;

		constructor()
		{
			this.legacyCalls = {};
			this.jwtCalls = {};
			this.unknownCalls = {};
			this.chatUserCounters = new Map();
			this.chatUserCounterRevisions = new WeakMap();
			this.callsInitializedFromPush = new Set();
			this.finishedCalls = new Set();
			this.callsToProcessAfterMessengerReady = {
				legacy: new Map(),
				jwt: new Map(),
			};

			this.debugFlag = false;
			this.isMessengerReady = false;

			this.pullStatus = '';

			this._onPullEventHandler = this._onPullEvent.bind(this);
			this._onPullClientEventHandler = this._onPullClientEvent.bind(this);
			this._onPullStatusEventHandler = this._onPullStatusEvent.bind(this);

			this.reconcileActiveCallsOnOnline = debounce(
				this.#requestActiveCallsReconcile.bind(this),
				RECONCILE_DEBOUNCE_MS,
			);

			BX.addCustomEvent('onPullEvent-im', this._onPullEventHandler);
			BX.addCustomEvent('onPullClientEvent-im', this._onPullClientEventHandler);
			BX.addCustomEvent('onPullEvent-call', this._onPullEventHandler);
			BX.addCustomEvent('onAppActive', this.onAppActive.bind(this));
			BX.addCustomEvent(EventType.imMobile.updateCallToken, this._onCallTokenUpdate.bind(this, true));

			BX.addCustomEvent('onPullStatus', this._onPullStatusEventHandler);

			BX.addCustomEvent(EventType.imMobile.activeCallsReceived, (activeCalls) => {
				if (this.#needsActiveCallsUpdate)
				{
					this.#needsActiveCallsUpdate = false;
					this.#isAppPaused = false;
					this.#wasAppPaused = false;
					this.#callPresence = CallPresence.Unknown;
				}
				this.onActiveCallsReceived(activeCalls);
			});

			BX.addCustomEvent('onAppPaused', () => {
				this.#reevaluateNeedsActiveCallsUpdate({ appPausedJustFired: true });
			});

			this._onCallJoinHandler = this._onCallJoin.bind(this);
			this._onCallLeaveHandler = this._onCallLeave.bind(this);
			this._onCallDestroyHandler = this._onCallDestroy.bind(this);
			this._onCallInactiveHandler = this._onCallInactive.bind(this);
			this._onCallActiveHandler = this._onCallActive.bind(this);

			this._onNativeIncomingCallHandler = this._onNativeIncomingCall.bind(this);
			if ('callservice' in window)
			{
				callservice.on('incoming', this._onNativeIncomingCallHandler);
				if (callservice.currentCall())
				{
					setTimeout(() => this._onNativeIncomingCall(callservice.currentCall()), 0);
				}
			}

			this.timeOfLastPushNotificationWithAutoAnswer;
			this.timeOfLastPushWithCallToken = null;

			setTimeout(
				() => {
					BX.postComponentEvent('onPullGetStatus', [], 'communication');
					this.startWithPush();
				},
				100,
			);

			EntityReady.wait('chat')
				.then(() => this._onMessengerReady())
				.catch((error) => console.error(error))
			;
		}

		onAppActive()
		{
			for (const callId in this.jwtCalls)
			{
				if (this.jwtCalls.hasOwnProperty(callId)
					&& (this.jwtCalls[callId] instanceof PlainCall)
					&& !this.jwtCalls[callId].ready
					&& !this.isNativeCall(callId)
					&& ((Date.now()) - this.jwtCalls[callId].created) > 30000
				)
				{
					console.warn(`Destroying stale call ${callId}`);
					this.jwtCalls[callId].destroy();
				}
			}
			for (const callId in this.legacyCalls)
			{
				if (this.legacyCalls.hasOwnProperty(callId)
					&& (this.legacyCalls[callId] instanceof PlainCall)
					&& !this.legacyCalls[callId].ready
					&& !this.isNativeCall(callId)
					&& ((Date.now()) - this.legacyCalls[callId].created) > 30000
				)
				{
					console.warn(`Destroying stale call ${callId}`);
					this.legacyCalls[callId].destroy();
				}
			}
			this.startWithPush();
		}

		onActiveCallsReceived(activeCalls)
		{
			console.warn('onActiveCallsReceived', activeCalls);
			const callsToInstantiate = { ...activeCalls };
			// Contract: the native/push path owns instantiation only while callservice
			// still reports the incoming uuid when this handler runs. On iOS CallKit/PushKit
			// reportNewIncomingCall fires synchronously in the VoIP push handler before JS
			// wakes, so this holds; both the defer below and the tryToRemoveCall guard key off
			// this uuid. If native registration ever lagged behind onActiveCallsReceived, the
			// call would be re-created from the server list without the push context.
			const nativeIncomingUuid = this.#getNativeIncomingCallUuid();

			const removeEventSubscription = (call) => {
				if (!BX.type.isFunction(call.off))
				{
					return;
				}

				call.off(BX.Call.Event.onDestroy, this._onCallDestroyHandler);
				call.off(BX.Call.Event.onJoin, this._onCallJoinHandler);
				call.off(BX.Call.Event.onLeave, this._onCallLeaveHandler);
				call.off(BX.Call.Event.onInactive, this._onCallInactiveHandler);
				call.off(BX.Call.Event.onActive, this._onCallActiveHandler);
			};

			const tryToRemoveCall = (call) => {
				if (!call)
				{
					return;
				}

				if (call.id in callsToInstantiate)
				{
					delete callsToInstantiate[call.id];

					return;
				}

				if (this.callsInitializedFromPush.has(call.uuid))
				{
					this.callsInitializedFromPush.delete(call.uuid);

					return;
				}

				// Invariant: a uuid still reported by the native incoming call is led
				// by the native/push path and is deferred by the instantiation loop,
				// so it must not be torn down here as stale. Self-healing: if the native
				// record is stale (the server no longer lists the call), the next
				// onActiveCallsReceived tears it down once callservice stops reporting it.
				if (call.uuid && call.uuid === nativeIncomingUuid)
				{
					return;
				}

				const isLegacyCall = CallUtil.isLegacyCall(call.provider, call.scheme);

				if (isLegacyCall)
				{
					this._onCallInactive({ callId: call.id });
					delete this.legacyCalls[call.id];
				}
				else
				{
					this._onCallInactive({ callUuid: call.uuid });
					delete this.jwtCalls[call.uuid];
				}

				removeEventSubscription(call);
			};

			Object.keys(this.legacyCalls)
				.forEach((key) => {
					const call = this.legacyCalls[key];
					tryToRemoveCall(call);
				});

			Object.keys(this.jwtCalls)
				.forEach((key) => {
					const call = this.jwtCalls[key];
					tryToRemoveCall(call);
				});

			Object.values(callsToInstantiate).forEach((call) => {
				const isLegacyCall = CallUtil.isLegacyCall(call.PROVIDER, call.SCHEME);

				if (shouldDeferActiveCallInit({
					isLegacyCall,
					callUuid: call.UUID,
					nativeIncomingUuid,
					initializedFromPush: this.callsInitializedFromPush.has(call.UUID),
				}))
				{
					return;
				}

				const instantiatedCall = this._instantiateCall(
					call,
					call.CONNECTION_DATA,
					call.USERS,
					call.LOG_TOKEN,
					call.USER_DATA,
				);

				if (!instantiatedCall)
				{
					return;
				}

				if (isLegacyCall)
				{
					this.legacyCalls[call.ID] = instantiatedCall;
				}
				else
				{
					this.jwtCalls[call.UUID] = instantiatedCall;
				}
			});

			this.fillRecentList();
		}

		_onMessengerReady()
		{
			this.isMessengerReady = true;
			for (const call of this.callsToProcessAfterMessengerReady.legacy.values())
			{
				this._onCallActive(call);
			}
			this.callsToProcessAfterMessengerReady.legacy.clear();

			for (const call of this.callsToProcessAfterMessengerReady.jwt.values())
			{
				this._onCallActive(call);
			}
			this.callsToProcessAfterMessengerReady.jwt.clear();
		}

		startWithPush()
		{
			const push = Application.getLastNotification();

			if (!push.id || !push.id.startsWith('IM_CALL_'))
			{
				return;
			}

			let pushParams = null;
			try
			{
				pushParams = JSON.parse(push.params);
			}
			catch
			{
				navigator.notification.alert(BX.message('MOBILE_CALL_INTERNAL_ERROR').replace('#ERROR_CODE#', 'E005'));
			}

			if (!pushParams.ACTION || !pushParams.ACTION.startsWith('IMINV_') || !pushParams.PARAMS || !pushParams.PARAMS.call)
			{
				return;
			}

			console.log('Starting with PUSH:', push);
			const callFields = pushParams.PARAMS.call;
			const isVideo = pushParams.PARAMS.video;
			const callId = callFields.ID || callFields.id;
			const callUuid = callFields.UUID || callFields.uuid;
			const timestamp = pushParams.PARAMS.ts;
			const timeAgo = Date.now() / 1000 - timestamp;
			const provider = callFields.PROVIDER || callFields.provider;
			const scheme = callFields.SCHEME || callFields.scheme;
			const isAlreadyInCall = pushParams.PARAMS.isAlreadyInCall === true;
			const isActiveCallPlatformIsMobile = pushParams.PARAMS.activeCallPlatform !== 'web';

			this.callsInitializedFromPush.add(callUuid);

			// The last notification is read again on every return to the foreground: a replayed
			// or stale push must not overwrite a newer token received since (pull, callTokenUpdate).
			const pushTime = push.extra?.server_time_unix;
			if (timeAgo <= pingTTLPush && (!pushTime || pushTime !== this.timeOfLastPushWithCallToken))
			{
				this.timeOfLastPushWithCallToken = pushTime || null;
				this._rememberInviteCallToken(callUuid, callFields, pushParams.PARAMS.callToken);
			}

			if (CallUtil.isLegacyCall(provider, scheme))
			{
				this._onUnknownCallPing(callId, timeAgo, pingTTLPush, true).then((result) => {
					if (result && this.legacyCalls[callId])
					{
						BX.postComponentEvent('CallEvents::incomingCall', [{
							callId,
							callUuid,
							video: isVideo,
							autoAnswer: true,
							ignoreCallTimeout: true,
							isAlreadyInCall,
							isActiveCallPlatformIsMobile,
							provider,
						}], 'calls');
					}
					else if (!this.unknownCalls[callId] && !this.legacyCalls[callId])
					{
						// The call never materialized - an unsupported provider in the
						// call.Call.get response is one of the ways. A marker left behind
						// would make the later legitimate Call::incoming skip call creation.
						// A `false` from the deduplication is not a refusal: the request still
						// in flight owns the marker and answers for it.
						this.callsInitializedFromPush.delete(callUuid);
					}
				}).catch((err) => console.error(err));
			}
			else
			{
				const call = this._instantiateCall(
					pushParams.PARAMS.call,
					null,
					null,
					pushParams.PARAMS.logToken,
					null,
					getPushInviteSender(pushParams.PARAMS),
				);
				if (!call)
				{
					this.callsInitializedFromPush.delete(callUuid);

					return;
				}

				this.jwtCalls[callUuid] = call;

				if (!tokenManager.getTokenCached(call.associatedEntity.chatId))
				{
					tokenManager.getToken(call.associatedEntity.chatId);
				}

				BX.postComponentEvent('CallEvents::incomingCall', [{
					callId,
					callUuid,
					video: isVideo,
					autoAnswer: true,
					ignoreCallTimeout: true,
					isAlreadyInCall,
					isActiveCallPlatformIsMobile,
					provider,
				}], 'calls');
			}
		}

		shouldCallBeAutoAnswered(callUuid)
		{
			if (Application.getPlatform() !== 'android')
			{
				return false;
			}
			const push = Application.getLastNotification();
			if (!push.id || !push.id.startsWith('IM_CALL_'))
			{
				return false;
			}

			if (!push.extra || !push.extra.server_time_unix || push.extra.server_time_unix == this.timeOfLastPushNotificationWithAutoAnswer)
			{
				return false;
			}

			try
			{
				const pushParams = JSON.parse(push.params);
				if (!pushParams.ACTION || !pushParams.ACTION.startsWith('IMINV_') || !pushParams.PARAMS || !pushParams.PARAMS.call)
				{
					return false;
				}

				const callFields = pushParams.PARAMS.call;
				const pushCallUuid = callFields.UUID || callFields.uuid;

				const shouldAnswer = callUuid == pushCallUuid;
				if (shouldAnswer)
				{
					this.timeOfLastPushNotificationWithAutoAnswer = push.extra.server_time_unix;
				}

				return shouldAnswer;
			}
			catch
			{
				return false;
			}
		}

		_onNativeIncomingCall(nativeCall)
		{
			console.log('_onNativeIncomingCall', nativeCall);
			if (nativeCall.params.type !== 'internal')
			{
				return;
			}

			const isVideo = nativeCall.params.video;
			const callId = nativeCall.params.call.ID;
			const callUuid = nativeCall.params.call.uuid;
			const timestamp = nativeCall.params.ts;
			const timeAgo = Date.now() / 1000 - timestamp;
			const provider = nativeCall.params.call.PROVIDER || nativeCall.params.call.provider;
			const isAlreadyInCall = nativeCall.params.isAlreadyInCall === true;
			const isActiveCallPlatformIsMobile = nativeCall.params.activeCallPlatform !== 'web';

			if (timeAgo > 15)
			{
				console.error('Call originated too long time ago');
			}

			/*
			if (this.calls[callId])

			{
				console.error(`Call ${callId} is already known`);

				return;
			}
			 */

			const callParams = nativeCall.params.call;
			const isPrivateCall = callParams.associatedEntity?.advanced?.chatType === 'private';
			const callFields = (nativeCall.params.callerName && isPrivateCall)
				? {
					...callParams,
					associatedEntity: {
						...callParams.associatedEntity,
						name: nativeCall.params.callerName,
						avatar: nativeCall.params.callerAvatar || callParams.associatedEntity?.avatar,
					},
				}
				: callParams;

			this.callsInitializedFromPush.add(callUuid);
			this._rememberInviteCallToken(callUuid, callParams, nativeCall.params.callToken);
			const call = this._instantiateCall(
				callFields,
				nativeCall.params.connectionData,
				nativeCall.params.users,
				nativeCall.params.logToken,
				nativeCall.params.userData,
				getPushInviteSender(nativeCall.params),
			);

			if (!call)
			{
				this.callsInitializedFromPush.delete(callUuid);

				return;
			}

			BX.postComponentEvent('CallEvents::incomingCall', [{
				callId,
				callUuid,
				video: isVideo,
				ignoreCallTimeout: true,
				isAlreadyInCall,
				isActiveCallPlatformIsMobile,
				provider,
			}], 'calls');
		}

		/**
		 * @param {Object} config
		 * @param {int} config.type
		 * @param {string} config.provider
		 * @param {string} config.entityType
		 * @param {string} config.entityId
		 * @param {string} config.provider
		 * @param {boolean} config.joinExisting
		 * @param {boolean} config.videoEnabled
		 * @param {boolean} config.enableMicAutoParameters
		 * @return Promise<BX.Call.AbstractCall> rejected with
		 *         {code: BX.Call.CallError.UnsupportedProvider} for a provider outside the
		 *         known transports, before the call token and the media room are requested.
		 */
		createJwtCall(config)
		{
			return new Promise(async (resolve, reject) => {
				const callType = config.type || BX.Call.Type.Instant;
				const callProvider = config.provider || 'Plain';

				// Refuse before the call token and the media room are requested: the same
				// refusal further down would leave an orphan room on the media server.
				const callFactory = this._getCallFactory(callProvider, BX.Call.Scheme.jwt);
				if (!callFactory)
				{
					console.warn('CallEngine.createJwtCall: unsupported call provider', {
						provider: callProvider,
						scheme: BX.Call.Scheme.jwt,
					});

					return reject({ code: BX.Call.CallError.UnsupportedProvider });
				}

				if (config.joinExisting)
				{
					for (const callId in this.jwtCalls)
					{
						if (this.jwtCalls.hasOwnProperty(callId))
						{
							const call = this.jwtCalls[callId];
							if (call.provider == config.provider && call.associatedEntity.type == config.entityType && call.associatedEntity.id == config.entityId)
							{
								this.log(callId, 'Found existing call, attaching to it');

								if (!call.hasConnectionData)
								{
									try
									{
										await this.updateConnectionData(call);
									}
									catch (e)
									{
										return reject(e);
									}
								}

								return resolve({
									call,
									isNew: false,
								});
							}
						}
					}
				}

				let data;
				const chatId = config.chatInfo.chatId;
				const instanceId = this.getUuidv4();
				const callToken = await tokenManager.getToken(chatId);
				if (!callToken)
				{
					return reject({
						code: BX.Call.CallError.EmptyCallToken,
						message: tokenManager.getEmptyTokenMessage(chatId),
						isTokenNetworkFailure: tokenManager.hasTokenLoadNetworkFailure(chatId),
					});
				}

				try
				{
					data = await CallUtil.getCallConnectionData({
						callToken,
						callType,
						instanceId,
						provider: callProvider,
						isVideo: config.videoEnabled,
					}, chatId);
				}
				catch(error)
				{
					return reject(error);
				}

				const existingCall = this.jwtCalls[data.result.roomId];

				if (existingCall)
				{
					const call = this.jwtCalls[data.result.roomId];
					if (call instanceof CallStub)
					{
						existingCall.destroy();
					}
					else if (existingCall instanceof PlainCallJwt)
					{
						console.warn(`Call ${data.result.roomId} already exists`);
						existingCall.destroy();
					}
					delete this.jwtCalls[data.result.roomId];
				}

				const call = callFactory.createCall({
					uuid: data.result.roomId,
					instanceId: instanceId,
					// As in the web client: a joined room keeps the creator unknown until an invite names it.
					initiatorId: data.result.isNew ? env.userId : '',
					direction: BX.Call.Direction.Outgoing,
					userData: CallUtil.getCurrentUserName(),
					videoEnabled: (config.videoEnabled === true),
					enableMicAutoParameters: (config.enableMicAutoParameters !== false),
					associatedEntity: applyKnownChatUserCounter(config.chatInfo, this.chatUserCounters),
					events: {
						[BX.Call.Event.onDestroy]: this._onCallDestroyHandler,
						[BX.Call.Event.onJoin]: this._onCallJoinHandler,
						[BX.Call.Event.onLeave]: this._onCallLeaveHandler,
						[BX.Call.Event.onInactive]: this._onCallInactiveHandler,
						[BX.Call.Event.onActive]: this._onCallActiveHandler,
					},
					connectionData: {
						mediaServerUrl: data.result.mediaServerUrl,
						roomData: data.result.roomData,
						roomType: data.result.roomType,
						monitoringServerUrl: data.result.monitoring?.metricsServerUrl,
						monitoringLogsServerUrl: data.result.monitoring?.logsServerUrl,
						monitoringJwtToken: data.result.monitoring?.token,
						monitoringEnvironment: data.result.monitoring?.env,
						monitoringRegion: data.result.monitoring?.region,
					},
					debug: config.debug === true,
					scheme: BX.Call.Scheme.jwt,
					invitePeriod: config.invitePeriod || CallSettingsManager.callInvitePeriod,
				});

				this.jwtCalls[call.uuid] = call;

				if (data.result.isNew)
				{
					this.log(call.uuid, 'Creating new call');
				}
				else
				{
					this.log(call.uuid, 'Server returned existing call, attaching to it');
				}

				this._onCallActive({ callUuid: call.uuid });

				resolve({
					call,
					isNew: data.result.isNew,
				});
			});
		}

		/**
		 * @param {Object} config
		 * @param {int} config.type
		 * @param {string} config.provider
		 * @param {string} config.entityType
		 * @param {string} config.entityId
		 * @param {boolean} config.joinExisting
		 * @param {boolean} config.videoEnabled
		 * @param {boolean} config.enableMicAutoParameters
		 * @return Promise<BX.Call.AbstractCall> rejected with
		 *         {code: BX.Call.CallError.UnsupportedProvider} for a provider outside the
		 *         known transports, before call.CallManager.create is asked for a call.
		 */
		createLegacyCall(config)
		{
			return new Promise((resolve, reject) => {
				const callType = config.type || BX.Call.Type.Instant;
				const callProvider = config.provider || 'Plain';

				// Refuse before call.CallManager.create: the same refusal further down
				// would leave a call record on the portal that nothing can ever join.
				// Note that the transport now follows the requested provider instead of the
				// one the response carries back: today they always match (createAction
				// stores the requested provider and searchActive filters by it), but once
				// the server starts normalizing it, the class built here stops following it.
				const callFactory = this._getCallFactory(callProvider, BX.Call.Scheme.classic);
				if (!callFactory)
				{
					console.warn('CallEngine.createLegacyCall: unsupported call provider', {
						provider: callProvider,
						scheme: BX.Call.Scheme.classic,
					});

					return reject({ code: BX.Call.CallError.UnsupportedProvider });
				}

				if (config.joinExisting)
				{
					for (const callId in this.legacyCalls)
					{
						if (this.legacyCalls.hasOwnProperty(callId))
						{
							const call = this.legacyCalls[callId];
							if (call.provider == config.provider && call.associatedEntity.type == config.entityType && call.associatedEntity.id == config.entityId)
							{
								this.log(callId, 'Found existing call, attaching to it');

								return resolve({
									call,
									isNew: false,
								});
							}
						}
					}
				}

				const callParameters = {
					type: callType,
					provider: callProvider,
					entityType: config.entityType,
					entityId: config.entityId,
					joinExisting: !!config.joinExisting,
					userIds: BX.type.isArray(config.userIds) ? config.userIds : [],
				};

				console.log(`CallEngine.createCall.rest.callMethod - '${ajaxActions.createCall}', callParameters:`, callParameters);
				this.getRestClient().callMethod(ajaxActions.createCall, callParameters).then((response) => {
					console.log(`CallEngine.createCall.rest.callMethod - '${ajaxActions.createCall}', verbose response:`, response);
					if (response.error())
					{
						const error = response.error().getError();

						return reject({
							code: error.error,
							message: error.error_description,
						});
					}

					const createCallResponse = response.data();
					if (createCallResponse.userData)
					{
						// BX.Call.Util.setUserData(createCallResponse.userData)
					}

					if (createCallResponse.publicChannels)
					{
						BX.PULL.setPublicIds(Object.values(createCallResponse.publicChannels));
					}
					const callFields = createCallResponse.call;
					if (this.legacyCalls[callFields.ID])
					{
						if (this.legacyCalls[callFields.ID] instanceof CallStub)
						{
							this.legacyCalls[callFields.ID].destroy();
						}
						else
						{
							console.warn(`Call ${callFields.ID} already exists`);

							return resolve({
								call: this.legacyCalls[callFields.ID],
								isNew: false,
							});
						}
					}

					CallUtil.setUserData(createCallResponse.userData);
					const call = callFactory.createCall({
						id: parseInt(callFields.ID, 10),
						uuid: callFields.UUID,
						instanceId: this.getUuidv4(),
						direction: BX.Call.Direction.Outgoing,
						users: createCallResponse.users,
						userData: CallUtil.getCurrentUserName(),
						videoEnabled: (config.videoEnabled === true),
						enableMicAutoParameters: (config.enableMicAutoParameters !== false),
						associatedEntity: callFields.ASSOCIATED_ENTITY,
						events: {
							[BX.Call.Event.onDestroy]: this._onCallDestroyHandler,
							[BX.Call.Event.onJoin]: this._onCallJoinHandler,
							[BX.Call.Event.onLeave]: this._onCallLeaveHandler,
							[BX.Call.Event.onInactive]: this._onCallInactiveHandler,
							[BX.Call.Event.onActive]: this._onCallActiveHandler,
						},
						debug: config.debug === true,
						logToken: createCallResponse.logToken,
						connectionData: createCallResponse.connectionData,
						isCopilotActive: callFields.RECORD_AUDIO,
						scheme: BX.Call.Scheme.classic,
						invitePeriod: config.invitePeriod || CallSettingsManager.callInvitePeriod,
					});

					this.legacyCalls[callFields.ID] = call;

					if (createCallResponse.isNew)
					{
						this.log(call.id, 'Creating new call');
					}
					else
					{
						this.log(call.id, 'Server returned existing call, attaching to it');
					}

					this._onCallActive({ callId: call.id, callUuid: call.uuid });

					resolve({
						call,
						isNew: createCallResponse.isNew,
					});
				}).catch((response) => {
					console.warn(`CallEngine.createCall.rest.callMethod.catch - '${ajaxActions.createCall}', verbose error:`, response);
					const error = response.answer || response;
					reject({
						code: error.error || 0,
						message: error.error_description || error,
					});
				});
			});
		}

		getJwtCallWithId(uuid, config) {
			return new Promise((resolve, reject) => {
				const call = this.jwtCalls[uuid];

				if (config)
				{
					this.createJwtCall(config)
						.then((result) => {
							resolve(result);
						})
						.catch((error) => {
							reject(error);
						});
				}
				else if (call)
				{
					if (call.hasConnectionData)
					{
						resolve({ call, isNew: false });
					}
					else
					{
						this.updateConnectionData(call)
							.then(() => {
								resolve({ call, isNew: false });
							})
							.catch((error) => {
								reject(error);
							});
					}
				}
				else
				{
					const error = { code: BX.Call.CallError.CallNotFound };
					reject(error);
				}
			});
		}

		getLegacyCallWithId(id)
		{
			return new Promise((resolve, reject) => {
				if (this.legacyCalls[id])
				{
					return resolve({
						call: this.legacyCalls[id],
						isNew: false,
					});
				}

				this.getRestClient().callMethod(ajaxActions.getCall, { callId: id }).then((response) => {
					const data = response.data();
					if (data.call.END_DATE)
					{
						const callFields = {
							id: data.call.ID,
							uuid: data.call.UUID,
							provider: data.call.PROVIDER,
							associatedEntity: data.call.ASSOCIATED_ENTITY,
						};

						BX.postComponentEvent('CallEvents::inactive', [callFields], 'im.recent');
						BX.postComponentEvent('CallEvents::inactive', [callFields], 'im.messenger');

						return reject({
							code: 'ALREADY_FINISHED',
						});
					}
					const call = this._instantiateCall(
						data.call,
						data.connectionData,
						data.users,
						data.logToken,
						data.userData,
					);
					if (!call)
					{
						return reject({ code: BX.Call.CallError.UnsupportedProvider });
					}

					resolve({
						call,
						isNew: false,
					});
				}).catch((error) => {
					if (typeof (error.error) === 'function')
					{
						error = error.error().getError();
					}
					reject({
						code: error.error,
						message: error.error_description,
					});
				});
			});
		}

		getCallWithDialogId(dialogId)
		{
			const jwtCalls = Object.values(this.jwtCalls);
			const legacyCalls = Object.values(this.legacyCalls);
			const findCall = (calls) => calls.find((call) => call.associatedEntity?.id == dialogId);

			return findCall(jwtCalls) || findCall(legacyCalls);
		}

		/**
		 * @return {?Object} null when the call provider is not supported.
		 */
		instantiateCall(callFields, connectionData, users, logToken, userData)
		{
			return this._instantiateCall(callFields, connectionData, users, logToken, userData);
		}

		updateConnectionData(call)
		{
			return new Promise((resolve, reject) =>
			{
				// Repeat join from recents reaches getCallConnectionData directly,
				// bypassing getCallConnectionDataById — guard the closed-room cache
				// here too so a re-entry does not hit /v2/join again.
				if (call?.uuid && stuckCallFinishTracker.isRecentlyClosed(call.uuid))
				{
					return reject({ code: BX.Call.CallError.AlreadyFinished });
				}

				const chatId = call.associatedEntity?.chatId;

				if (!chatId)
				{
					return reject({ code: BX.Call.CallError.AlreadyFinished });
				}

				tokenManager.getToken(chatId).then((callToken) =>
				{
					if (!callToken)
					{
						return reject({
							code: BX.Call.CallError.EmptyCallToken,
							message: tokenManager.getEmptyTokenMessage(chatId),
							isTokenNetworkFailure: tokenManager.hasTokenLoadNetworkFailure(chatId),
						});
					}

					const callOptions = {
						callToken,
						callType: call.type,
						provider: call.provider,
						instanceId: call.instanceId,
					};

					return CallUtil.getCallConnectionData(callOptions, chatId, false);
				}).then((data) =>
				{
					call.setConnectionData({
						mediaServerUrl: data.result.mediaServerUrl,
						roomData: data.result.roomData,
						roomType: data.result.roomType,
						monitoringServerUrl: data.result.monitoring?.metricsServerUrl,
						monitoringLogsServerUrl: data.result.monitoring?.logsServerUrl,
						monitoringJwtToken: data.result.monitoring?.token,
						monitoringEnvironment: data.result.monitoring?.env,
						monitoringRegion: data.result.monitoring?.region,
					});

					return resolve();
				}).catch((error) =>
				{
					reject(error);
				});
			});
		}

		getUuidv4()
		{
			return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
				const r = Math.random() * 16 | 0; const
					v = c == 'x' ? r : (r & 0x3 | 0x8);

				return v.toString(16);
			});
		}

		debug(debugFlag)
		{
			if (typeof (debugFlag) !== 'boolean')
			{
				debugFlag = !this.debugFlag;
			}
			this.debugFlag = debugFlag;
			console.warn(`Debug ${this.debugFlag ? 'enabled' : 'disabled'}`);
		}

		log(callId, ...params)
		{
			const call = this.legacyCalls[callId] || this.jwtCalls[callId]
			if (call)
			{
				call.log(...params);
			}
			else
			{
				console.log.apply(console, arguments);
			}
		}

		getRestClient()
		{
			return BX.rest;
		}

		getLogService()
		{
			// return "wss://192.168.3.197:9991/call-log";
			// return "wss://192.168.50.40:9991/call-log";
			return BX.componentParameters.get('callLogService', '');
		}

		isCallServerAllowed()
		{
			return BX.componentParameters.get('sfuServerEnabled');
		}

		isBitrixCallServerEnabled()
		{
			return BX.componentParameters.get('bitrixCallsEnabled');
		}

		isCallBetaIosEnabled()
		{
			return BX.componentParameters.get('callBetaIosEnabled', false);
		}

		// previous method to detect new call, kept in case of reverting
		// use isBitrixCallServerEnabled instead
		// isBitrixCallDevEnabled()
		// {
		// 	const chatSettings = Application.storage.getObject('settings.chat', {
		// 		bitrixCallDevEnable: false,
		// 	});
		//
		// 	return chatSettings.bitrixCallDevEnable;
		// }

		#getNativeCall()
		{
			if (!('callservice' in window))
			{
				return null;
			}

			return callservice.currentCall();
		}

		isNativeCall(callId)
		{
			const nativeCall = this.#getNativeCall();

			return nativeCall && nativeCall.params.call.ID == callId;
		}

		#getNativeIncomingCallUuid()
		{
			const nativeCall = this.#getNativeCall();

			return nativeCall?.params?.call?.uuid || nativeCall?.params?.call?.UUID || null;
		}

		_isCallSupported(call) {
			return call instanceof PlainCall
				|| call instanceof PlainCallJwt
				|| call instanceof VoximplantCall
				|| (call instanceof BitrixCallJwt && callEngine.isBitrixCallServerEnabled())
				|| (call instanceof BitrixCallDev && callEngine.isBitrixCallServerEnabled());
		}

		_onPullEvent(command, params, extra)
		{
			const callScheme = params?.call?.SCHEME || params?.call?.scheme;
			const isLegacyCall = callScheme !== BX.Call.Scheme.jwt;
			const callId = params.call?.ID || params.call?.id || params.callId;
			const callUuid = params.call?.UUID || params.call?.uuid;
			const call = isLegacyCall ? this.legacyCalls[callId] : this.jwtCalls[callUuid];

			// Cancel any pending stuck-call recovery finish for this call before
			// dispatching: if the backend already finished the call, the engine
			// will clean up the UI from this pull event, so a client-side
			// CallManager.finish REST call (scheduled in the controller) is
			// redundant. The controller may schedule recovery with any of three
			// (callId, callUuid) shapes — CallStub passes (callId, null),
			// PlainCallJwt passes (callId, callUuid), and the early auto-finish
			// branch in util.js passes (null, callUuid) — so cancel all three
			// key variants here.
			if (command === 'Call::finish' && (callUuid || callId))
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

			const handlers = {
				chatUserAdd: this.#onChatUserChange.bind(this),
				chatUserLeave: this.#onChatUserChange.bind(this),
				'Call::incoming': this._onPullIncomingCall.bind(this),
				'Call::associatedEntityReplaced': this.#onAssociatedEntityReplaced.bind(this, call),
				'Call::logTokenUpdate': this.#onLogTokenUpdate.bind(this),
				'Call::callTokenUpdate': this._onCallTokenUpdate.bind(this, false),
				'Call::clearCallTokens': this._onCallTokenClear.bind(this),
				'Call::callV2AvailabilityChanged': this._onCallV2AvailabilityChanged.bind(this),
			};

			if (command.startsWith('Call::'))
			{
				if (call && callId && !call.id)
				{
					call.id = callId;
				}
				if (params.publicIds)
				{
					BX.PULL.setPublicIds(Object.values(params.publicIds));
					console.warn('CallEngine._onPullEvent', command, params, extra);
				}
			}

			if (handlers[command])
			{
				handlers[command].call(this, params, extra);
			}
			else if (command.startsWith('Call::') && (params.call || params.callId))
			{
				if (call)
				{
					call._onPullEvent(command, params, extra);
				}
				else if (command === 'Call::finish' && !isLegacyCall && callUuid)
				{
					// Set.add is idempotent, setTimeout is not: the window runs from the first finish
					// and a repeated event must not arm a timer that would cut a later mark short.
					if (!this.finishedCalls.has(callUuid))
					{
						this.finishedCalls.add(callUuid);
						setTimeout(() => this.finishedCalls.delete(callUuid), FINISHED_CALL_TTL_MS);
					}
				}
				// A client already in a call gets no Call::incoming for a parallel one (the server
				// filters busy users out on purpose), so this is the only event that can bring the
				// parallel call to the recent list. The finishedCalls check keeps an already finished
				// call from coming back: no second Call::finish would arrive to remove it.
				else if (command === 'Call::usersInvited'
					&& !isLegacyCall
					&& callUuid
					&& params.call
					&& !this.finishedCalls.has(callUuid)
				)
				{
					this._instantiateCall(params.call, null, params.users, params.logToken, params.userData);
				}
				else if (command === 'Call::ping')
				{
					this._onUnknownCallPing(params.callId, extra.server_time_ago, pingTTLWebsocket).then((result) => {
						if (result && this.legacyCalls[callId])
						{
							this.legacyCalls[callId]._onPullEvent(command, params, extra);
						}
					});
				}
			}
		}

		fillRecentList()
		{
			Object.keys(this.legacyCalls)
				.forEach((key) => {
					const call = this.legacyCalls[key];

					if (call)
					{
						this._onCallActive({ callId: call.id, callUuid: call.uuid });
					}
				});

			Object.keys(this.jwtCalls)
				.forEach((key) => {
					const call = this.jwtCalls[key];

					if (call)
					{
						this._onCallActive({ callUuid: call.uuid });
					}
				});
		}

		_onPullStatusEvent(e)
		{
			if (this.pullStatus === e.status)
			{
				return;
			}

			this.pullStatus = e.status;

			switch (this.pullStatus)
			{
				case 'online':
					this.#reevaluateNeedsActiveCallsUpdate({ pullStatusJustFired: true });
					// Reconcile only on the offline -> online front to dedupe status jitter.
					if (this.#pullWasOffline)
					{
						this.#pullWasOffline = false;
						this.reconcileActiveCallsOnOnline();
					}

					break;
				case 'offline':
					// Real offline arms the reconcile trigger; the next online front runs it.
					this.#pullWasOffline = true;
					this.#reevaluateNeedsActiveCallsUpdate({ pullStatusJustFired: true });

					break;
				case 'connect':
					// Transient "Connecting" status (initial connect / short reconnects):
					// refresh recent-card state but do not arm the offline reconcile trigger,
					// mirroring web which reconciles only on a real offline -> online front.
					this.#reevaluateNeedsActiveCallsUpdate({ pullStatusJustFired: true });

					break;
			}

			console.log(`[${CallUtil.getTimeForLog()}]: pull status: ${this.pullStatus}`, e.additional);
		}

		// Additive catch-up after pull comes online: instantiate the current user's
		// active calls that never reached recent (e.g. added to a conference mid-call).
		// Never removes a live card -- finished calls are dropped on the durable path
		// (CallEvents::inactive on Call::finish).
		#requestActiveCallsReconcile()
		{
			// Serialize overlapping reconciles: the debounce only gates the trigger, not
			// the async REST chain, so a second offline -> online front could otherwise
			// start a parallel lean/full pass while the previous one is still awaiting the
			// network. Coalesce concurrent calls into a single trailing re-run, mirroring
			// the web in-flight/pending guard.
			if (this.#reconcileInFlight)
			{
				this.#reconcilePending = true;

				return;
			}

			this.#reconcileInFlight = true;

			// Lean-first: the whitelist form (no USERS/USER_DATA) is enough to learn which
			// active calls the server reports; fetch the heavy full form only when some of
			// them are not instantiated locally. Mirrors the web reconcile.
			this.getRestClient()
				.callMethod(ajaxActions.getActive, { forceRecalc: false, withUserData: false })
				.then((response) => {
					const calls = response?.answer?.result?.calls;
					if (!BX.type.isPlainObject(calls))
					{
						return undefined;
					}

					const hasMissingCalls = Object.values(calls)
						.some((call) => !this.#isCallInstantiated(call));
					if (!hasMissingCalls)
					{
						return undefined;
					}

					// Full form carries USERS/USER_DATA needed to instantiate the missing calls.
					return this.getRestClient()
						.callMethod(ajaxActions.getActive, { forceRecalc: false, withUserData: true })
						.then((fullResponse) => {
							const fullCalls = fullResponse?.answer?.result?.calls;
							if (BX.type.isPlainObject(fullCalls))
							{
								this.#applyActiveCallsAdditive(fullCalls);
							}
						});
				})
				.catch((error) => console.error('getActive reconcile failed', error))
				.then(() => {
					this.#reconcileInFlight = false;

					// Run at most one queued pass per release to avoid an unbounded loop.
					if (this.#reconcilePending)
					{
						this.#reconcilePending = false;
						this.#requestActiveCallsReconcile();
					}
				});
		}

		// Mirrors the dedup lookup in _instantiateCall: legacy calls are keyed by ID,
		// jwt calls by UUID.
		#isCallInstantiated(call)
		{
			const callId = call.ID || call.id;
			const callUuid = call.UUID || call.uuid;

			return Boolean(this.legacyCalls[callId] || this.jwtCalls[callUuid]);
		}

		#applyActiveCallsAdditive(calls)
		{
			Object.values(calls).forEach((call) => {
				const callUuid = call.UUID || call.uuid;

				// A Call::finish may have landed between the lean probe and this full
				// snapshot; re-instantiating here would resurrect a finished JWT
				// conference with no later event to tear it down. Honour the engine's
				// finished-call guard (populated by UUID for jwt calls).
				if (callUuid && this.finishedCalls.has(callUuid))
				{
					return;
				}

				this._instantiateCall(
					call,
					call.CONNECTION_DATA,
					call.USERS,
					call.LOG_TOKEN,
					call.USER_DATA,
				);
			});
		}

		_onPullClientEvent(command, params, extra)
		{
			if (command && command.startsWith('Call::') && params.callId)
			{
				const callId = params.callId;
				if (this.legacyCalls[callId])
				{
					this.legacyCalls[callId]._onPullEvent(command, params, extra);
				}
				else if (command === 'Call::ping')
				{
					this._onUnknownCallPing(params.callId, extra.server_time_ago, pingTTLWebsocket).then((result) => {
						if (result && this.legacyCalls[callId])
						{
							this.legacyCalls[callId]._onPullEvent(command, params, extra);
						}
					});
				}
			}
		}

		#onLogTokenUpdate(params)
		{
			const call = this.jwtCalls[params.uuid];
			if (!BX.type.isFunction(call?.addLogToken))
			{
				return;
			}
			call.addLogToken(params.logToken);
		}

		_onCallTokenUpdate(initial, params)
		{
			if (initial && tokenManager.getTokenCached(params.chatId))
			{
				return;
			}
			tokenManager.setToken(params.chatId, params.token);
		}

		_onCallTokenClear()
		{
			tokenManager.clearTokenList();
		}

		_onCallV2AvailabilityChanged(params)
		{
			CallSettingsManager.jwtCallsEnabled = params.isJwtEnabled;
			CallSettingsManager.plainCallsUseJwt = params.isPlainUseJwt;

			if (params?.callBalancerUrl)
			{
				CallSettingsManager.callBalancerUrl = params.callBalancerUrl;
			}
		}

		#onChatUserChange(params)
		{
			const receivedAt = Date.now();
			for (const [dialogId, cachedCounter] of this.chatUserCounters)
			{
				if (receivedAt - cachedCounter.receivedAt > CHAT_USER_COUNTER_CACHE_TTL_MS)
				{
					this.chatUserCounters.delete(dialogId);
				}
			}

			let hasMatchingCall = false;

			for (const call of Object.values(this.jwtCalls))
			{
				if (call?.associatedEntity?.id == params.dialogId)
				{
					hasMatchingCall = true;
					this.#setCallChatUserCounter(call, params.userCount);
				}
			}
			for (const call of Object.values(this.legacyCalls))
			{
				if (call?.associatedEntity?.id == params.dialogId)
				{
					hasMatchingCall = true;
					this.#setCallChatUserCounter(call, params.userCount);
				}
			}
			if (!hasMatchingCall)
			{
				this.chatUserCounters.set(String(params.dialogId), {
					receivedAt,
					userCount: params.userCount,
				});
			}

			this.#notifyChatUserChanged(params.dialogId, params.userCount);
		}

		#getCallChatUserCounterRevision(call)
		{
			return this.chatUserCounterRevisions.get(call) ?? 0;
		}

		#setCallChatUserCounter(call, userCounter)
		{
			const revision = this.#getCallChatUserCounterRevision(call);
			this.chatUserCounterRevisions.set(call, revision + 1);
			call.associatedEntity.userCounter = userCounter;
		}

		#notifyChatUserChanged(dialogId, userCount)
		{
			BX.onCustomEvent(EventType.callMobile.chatUserChanged, [{ dialogId, userCount }]);
		}

		#onAssociatedEntityReplaced(call, params)
		{
			const associatedEntity = params.call?.ASSOCIATED_ENTITY || params.call?.associatedEntity;
			if (!call || !associatedEntity)
			{
				return;
			}

			this.chatUserCounterRevisions.set(
				call,
				this.#getCallChatUserCounterRevision(call) + 1,
			);
			call.associatedEntity = applyKnownChatUserCounter(associatedEntity, this.chatUserCounters);
			if (call.associatedEntity.userCounter === undefined)
			{
				return;
			}

			this.#notifyChatUserChanged(
				call.associatedEntity.id,
				call.associatedEntity.userCounter,
			);
		}

		#refreshChildCallChatUserCounter(call)
		{
			const dialogId = call?.associatedEntity?.id;
			if (!call?.parentUuid || typeof dialogId !== 'string' || !dialogId.startsWith('chat'))
			{
				return;
			}
			const counterRevision = this.#getCallChatUserCounterRevision(call);

			this.getRestClient()
				.callMethod(ajaxActions.getChat, { dialogId })
				.then((response) => {
					if (response.error())
					{
						return;
					}

					const userCounter = Number(response.data()?.chat?.userCounter);
					if (!Number.isInteger(userCounter)
						|| userCounter < 1
						|| this.jwtCalls[call.uuid] !== call
						|| this.#getCallChatUserCounterRevision(call) !== counterRevision
					)
					{
						return;
					}

					this.chatUserCounters.delete(dialogId);
					const counterChanged = call.associatedEntity.userCounter !== userCounter;
					this.#setCallChatUserCounter(call, userCounter);
					if (!counterChanged)
					{
						return;
					}

					this.#notifyChatUserChanged(dialogId, userCounter);
				})
				.catch((error) => {
					call.log('Could not refresh child call chat user counter', error);
				})
			;
		}

		// The pull and the push of an invite carry the call token of its chat; the cached one
		// may predate the user's removal from the chat and be refused on answer.
		_rememberInviteCallToken(callUuid, callFields, callToken)
		{
			if (callUuid && this.finishedCalls.has(callUuid))
			{
				return;
			}

			// An invite without a token (legacy calls) must not wipe the token cached for the chat.
			const chatId = callFields.associatedEntity?.chatId;
			if (chatId && typeof callToken === 'string' && callToken !== '')
			{
				tokenManager.setToken(chatId, callToken);
			}
		}

		_onPullIncomingCall(params, extra)
		{
			const isStale = extra.server_time_ago > 30;
			const isCardOnly = extra.cardOnly === true;
			const isManualInvite = extra.manualInvite === true;

			const callFields = params.call;
			const callId = parseInt(callFields.ID, 10);
			const callUuid = callFields.UUID || callFields.uuid;

			if (isStale && !isManualInvite)
			{
				this.log(callUuid, 'Call::incoming is stale (server_time_ago > 30); recent card only, ringer suppressed');
			}

			// JWT race: `Call::finish` arrived before `Call::incoming` reached us — do not
			// open the popup for a call that the initiator has already cancelled.
			if (callUuid && this.finishedCalls.has(callUuid))
			{
				return;
			}

			this._rememberInviteCallToken(callUuid, callFields, params.callToken);

			let call = this.legacyCalls[callId] || this.jwtCalls[callUuid];

			if (params.userData)
			{
				// BX.Call.Util.setUserData(params.userData);
			}
			const provider = callFields.PROVIDER || callFields.provider;
			const callScheme = callFields.SCHEME || callFields.scheme;
			const isLegacyCall = CallUtil.isLegacyCall(provider, callScheme);
			const isCallInitializedFromPush = this.callsInitializedFromPush.has(callUuid);
			const isAlreadyInCall = params.isAlreadyInCall === true;
			const isActiveCallPlatformIsMobile = params.activeCallPlatform !== 'web';

			if (call)
			{
				this.callsInitializedFromPush.delete(callUuid);
				// A JWT invite names its sender in `inviteSenderId`; `senderId` is the legacy field.
				if (!isLegacyCall && !(call instanceof CallStub))
				{
					this.#applyInvite(call, callFields.initiatorId, params.inviteSenderId);
					rememberPullDirection(call);
					// The chat of a child call may have changed while the user was out of it.
					if (call.parentUuid && !isCallInitializedFromPush)
					{
						this.#refreshChildCallChatUserCounter(call);
					}
				}
			}
			else if (!isCallInitializedFromPush)
			{
				CallUtil.setUserData(params.userData);
				const callFactory = this._getCallFactory(provider, callScheme);
				if (!callFactory)
				{
					console.warn('CallEngine._onPullIncomingCall: unsupported call provider', {
						provider,
						scheme: callScheme,
						callId,
						callUuid,
					});

					return;
				}

				if (isLegacyCall)
				{
					call = callFactory.createCall({
						id: callId,
						uuid: callUuid,
						instanceId: this.getUuidv4(),
						parentId: callFields.PARENT_ID || null,
						callFromMobile: params.isLegacyMobile === true,
						direction: BX.Call.Direction.Incoming,
						users: params.users,
						userData: CallUtil.getCurrentUserName(),
						initiatorId: params.senderId || parseInt(callFields.INITIATOR_ID, 10),
						associatedEntity: {
							userCounter: params.users?.length || 0,
							...callFields.ASSOCIATED_ENTITY,
						},
						type: callFields.TYPE,
						startDate: callFields.START_DATE,
						logToken: params.logToken,
						events: {
							[BX.Call.Event.onDestroy]: this._onCallDestroyHandler,
							[BX.Call.Event.onJoin]: this._onCallJoinHandler,
							[BX.Call.Event.onLeave]: this._onCallLeaveHandler,
							[BX.Call.Event.onInactive]: this._onCallInactiveHandler,
							[BX.Call.Event.onActive]: this._onCallActiveHandler,
						},
						connectionData: params.connectionData,
						isCopilotActive: callFields.RECORD_AUDIO,
						scheme: callFields.SCHEME,
					});

					this.legacyCalls[callId] = call;
					this._onCallActive({ callId, callUuid });
				}
				else
				{
					call = callFactory.createCall({
						id: parseInt(params.callId, 10),
						uuid: callUuid,
						instanceId: this.getUuidv4(),
						parentUuid: callFields.parentUuid || null,
						callFromMobile: params.isLegacyMobile === true,
						direction: getInviteDirection(params.inviteSenderId),
						users: params.users,
						userData: CallUtil.getCurrentUserName(),
						initiatorId: parseInt(callFields.initiatorId, 10),
						associatedEntity: applyKnownChatUserCounter({
							userCounter: callFields.userCounter || 0,
							...callFields.associatedEntity,
						}, this.chatUserCounters),
						type: callFields.type,
						startDate: callFields.startDate,
						logToken: params.logToken,
						events: {
							[BX.Call.Event.onDestroy]: this._onCallDestroyHandler,
							[BX.Call.Event.onJoin]: this._onCallJoinHandler,
							[BX.Call.Event.onLeave]: this._onCallLeaveHandler,
							[BX.Call.Event.onInactive]: this._onCallInactiveHandler,
							[BX.Call.Event.onActive]: this._onCallActiveHandler,
						},
						scheme: callFields.scheme,
					});

					this.jwtCalls[callUuid] = call;
					rememberPullDirection(call);
					if (call.parentUuid)
					{
						this.#refreshChildCallChatUserCounter(call);
					}
					this._onCallActive({ callUuid });
				}
			}

			if (call && !isCallInitializedFromPush && !(call instanceof CallStub))
			{
				if (isLegacyCall)
				{
					if (params.invitedUsers)
					{
						call.addInvitedUsers(params.invitedUsers);
					}
				}
				else if (!tokenManager.getTokenCached(call.associatedEntity.chatId))
				{
					tokenManager.getToken(call.associatedEntity.chatId);
				}
				if (shouldRaiseRinger(isStale, isCardOnly, isManualInvite))
				{
					BX.postComponentEvent('CallEvents::incomingCall', [{
						callId: call.id,
						callUuid: call.uuid,
						video: params.video === true,
						isLegacyMobile: params.isLegacyMobile === true,
						userData: params.userData || null,
						autoAnswer: this.shouldCallBeAutoAnswered(call.uuid), // need to check data from push
						ignoreCallTimeout: false,
						isAlreadyInCall: isAlreadyInCall,
						isActiveCallPlatformIsMobile: isActiveCallPlatformIsMobile,
						// Distinguishes an automatic redial (repeatInviteUsers) from a fresh
						// invite so the declined-call guard suppresses only the former.
						isRepeated: params.isRepeated === true,
						provider: provider,
					}], 'calls');
				}
				call.log(`Incoming call ${call.uuid}`);
			}
		}

		_onUnknownCallPing(callId, serverTimeAgo, ttl)
		{
			return new Promise((resolve, reject) => {
				callId = parseInt(callId, 10);
				if (serverTimeAgo > ttl)
				{
					this.log(callId, 'Error: Ping was sent too long time ago');

					return resolve(false);
				}

				if (this.unknownCalls[callId])
				{
					return resolve(false);
				}
				this.unknownCalls[callId] = true;

				/* if (params.userData)
					{
						BX.Call.Util.setUserData(params.userData);
					} */

				this.getLegacyCallWithId(callId).then(() => {
					this.unknownCalls[callId] = false;
					resolve(true);
				}).catch((error) => {
					this.unknownCalls[callId] = false;
					this.log(callId, 'Error: Could not instantiate call', error);
					resolve(false);
				});
			});
		}

		/**
		 * @param {?number} senderId the sender of the invite, 0 when unknown; null for the sources without one
		 *        (the list of active calls, Call::usersInvited), which then never change the direction
		 *        of a known call and derive it from the creator for a new one.
		 * @return {?Object} null when the call provider is not supported.
		 */
		_instantiateCall(callFields, connectionData, users, logToken, userData, senderId = null)
		{
			const callId = callFields.ID || callFields.id;
			const callUuid = callFields.UUID || callFields.uuid;
			const initiatorId = callFields.INITIATOR_ID || callFields.initiatorId;
			// 0 is a known invite with an unknown sender, not a missing sender.
			const hasSender = senderId !== null && senderId !== undefined;
			let call = this.legacyCalls[callId] || this.jwtCalls[callUuid];
			if (call)
			{
				console.warn(`Call ${callId || callUuid} already exists`);

				if (hasSender && call === this.jwtCalls[callUuid] && !(call instanceof CallStub))
				{
					const keepsPullDirection = callsIncomingByPull.has(call)
						&& getInviteDirection(senderId) === BX.Call.Direction.Outgoing
					;
					this.#applyInvite(call, initiatorId, senderId, keepsPullDirection);
				}

				if (this.callsInitializedFromPush.has(callUuid))
				{
					this.callsInitializedFromPush.delete(callUuid);
				}

				return call;
			}

			CallUtil.setUserData(userData);
			let provider = callFields.PROVIDER || callFields.provider;
			let scheme = callFields.SCHEME || callFields.scheme;
			const callFactory = this._getCallFactory(provider, scheme);
			if (!callFactory)
			{
				console.warn('CallEngine._instantiateCall: unsupported call provider', {
					provider,
					scheme,
					callId,
					callUuid,
				});

				return null;
			}

			const isLegacy = CallUtil.isLegacyCall(provider, scheme);
			const isIncoming = (hasSender && !isLegacy)
				? getInviteDirection(senderId) === BX.Call.Direction.Incoming
				: Number(initiatorId) !== Number(env.userId)
			;
			call = callFactory.createCall({
				users,
				logToken,
				id: callId ? parseInt(callId, 10) : null,
				uuid: callUuid,
				instanceId: this.getUuidv4(),
				initiatorId: parseInt(initiatorId, 10),
				parentId: callFields.PARENT_ID || callFields.parentId,
				parentUuid: callFields.PARENT_UUID || callFields.parentUuid,
				direction: isIncoming ? BX.Call.Direction.Incoming : BX.Call.Direction.Outgoing,
				userData: CallUtil.getCurrentUserName(),
				associatedEntity: applyKnownChatUserCounter({
					userCounter: users?.length || 0,
					...callFields.ASSOCIATED_ENTITY || callFields.associatedEntity,
				}, this.chatUserCounters),
				type: callFields.TYPE || callFields.type,
				startDate: callFields.START_DATE || callFields.startDate,
				events: {
					[BX.Call.Event.onDestroy]: this._onCallDestroyHandler,
					[BX.Call.Event.onJoin]: this._onCallJoinHandler,
					[BX.Call.Event.onLeave]: this._onCallLeaveHandler,
					[BX.Call.Event.onInactive]: this._onCallInactiveHandler,
					[BX.Call.Event.onActive]: this._onCallActiveHandler,
				},
				connectionData:this._getValidConnectionData(connectionData, isLegacy),
				isCopilotActive: callFields.RECORD_AUDIO || callFields.recordAudio,
				scheme: callFields.SCHEME || callFields.scheme,
			});

			if (isLegacy)
			{
				this.legacyCalls[callId] = call;
				this._onCallActive({ callId, callUuid });
			}
			else
			{
				this.jwtCalls[callUuid] = call;
				if (isIncoming && call.parentUuid)
				{
					this.#refreshChildCallChatUserCounter(call);
				}
				this._onCallActive({ callUuid });
			}

			return call;
		}

		// The call object is reused across invites: the direction follows the latest sender,
		// `initiatorId` keeps meaning the creator and is only filled in when still unknown.
		#applyInvite(call, initiatorId, senderId, keepsDirection = false)
		{
			if (!keepsDirection)
			{
				call.direction = getInviteDirection(senderId);
			}
			if (!call.initiatorId && initiatorId)
			{
				call.initiatorId = parseInt(initiatorId, 10);
			}
		}

		_getCallFields(call)
		{
			return {
				id: call.id,
				uuid: call.uuid,
				provider: call.provider,
				associatedEntity: call.associatedEntity,
				// Hide the button when app is a background or when there is no internet connection, and also if:
				// — there is no active call;
				// — there is an active call, but it has been completed.
				noButton: this.#needsActiveCallsUpdate
					&& (call.joinStatus !== 'local' || this.#callPresence === CallPresence.Inactive),
			};
		}

		setHasActiveCall(hasActiveCall)
		{
			this.#callPresence = hasActiveCall ? CallPresence.Active : CallPresence.Inactive;
			this.#reevaluateNeedsActiveCallsUpdate();
		}

		#reevaluateNeedsActiveCallsUpdate({ appPausedJustFired = false, pullStatusJustFired = false } = {})
		{
			if (!pullStatusJustFired)
			{
				this.#wasAppPaused = appPausedJustFired;
				this.#isAppPaused = !appPausedJustFired && Application.isBackground();
			}

			const isOffline = this.pullStatus !== 'online';
			const shouldFlag = this.#wasAppPaused || this.#isAppPaused || isOffline;

			this.#needsActiveCallsUpdate = shouldFlag;
			if (shouldFlag || pullStatusJustFired)
			{
				this.fillRecentList();
			}
		}

		_getValidConnectionData(connectionData, isLegacy)
		{
			if (!connectionData || !isLegacy) return {};
			const hasLegacyConnectionData = isLegacy && connectionData?.endpoint && connectionData?.jwt;
			const hasJwtConnectionData = !isLegacy && connectionData?.mediaServerUrl && connectionData?.roomData;
			if (hasLegacyConnectionData || hasJwtConnectionData)
			{
				return connectionData;
			}

			return {};
		}

		/**
		 * @return {?Object} null for a provider outside the known transports.
		 */
		_getCallFactory(providerType, scheme = null)
		{
			if (providerType === BX.Call.Provider.Plain)
			{
				const isJwt = scheme === BX.Call.Scheme.jwt || (!scheme && CallSettingsManager.isJwtInPlainCallsEnabled());

				return isJwt ? PlainCallJwtFactory : PlainCallLegacyFactory;
			}

			if (providerType === BX.Call.Provider.Voximplant)
			{
				return VoximplantCallFactory;
			}

			if (providerType === BX.Call.Provider.Bitrix)
			{
				const isJwt = scheme === BX.Call.Scheme.jwt || (!scheme && CallSettingsManager.isJwtCallsEnabled());

				return isJwt ? BitrixCallJwtFactory : BitrixCallLegacyFactory;
			}

			return null;
		}

		_onCallJoin(e)
		{
			console.warn('CallEngine.CallEvents::join', e);
			this._onCallActive(e);
		}

		_onCallLeave(e)
		{
			console.warn('CallEngine.CallEvents::leave', e);
			this._onCallActive(e);
		}

		_onCallInactive(e)
		{
			console.warn('CallEngine.CallEvents::inactive', e);
			this.callsInitializedFromPush.delete(e.callUuid);
			const call = this.legacyCalls[e.callId] || this.jwtCalls[e.callUuid];
			if (!call)
			{
				return;
			}

			if (!this.isMessengerReady)
			{
				if (e.callId)
				{
					this.callsToProcessAfterMessengerReady.legacy.delete(e.callId);
				}
				else
				{
					this.callsToProcessAfterMessengerReady.jwt.delete(e.callUuid);
				}
				return;
			}

			BX.postComponentEvent('CallEvents::inactive', [this._getCallFields(call)], 'im.recent');
			BX.postComponentEvent('CallEvents::inactive', [this._getCallFields(call)], 'im.messenger');
		}

		_onCallActive(e)
		{
			console.warn('CallEngine.CallEvents::active', e);
			this.callsInitializedFromPush.delete(e.callUuid);
			const call = this.legacyCalls[e.callId] || this.jwtCalls[e.callUuid];
			if (call && !(call instanceof CallStub) && callEngine._isCallSupported(call))
			{
				if (!this.isMessengerReady)
				{
					if (e.callId)
					{
						this.callsToProcessAfterMessengerReady.legacy.set(e.callId, e);
					}
					else
					{
						this.callsToProcessAfterMessengerReady.jwt.set(e.callUuid, e);
					}
					return;
				}

				BX.postComponentEvent('CallEvents::active', [this._getCallFields(call), call.joinStatus], 'im.recent');
				BX.postComponentEvent('CallEvents::active', [this._getCallFields(call), call.joinStatus], 'im.messenger');
			}
		}

		_onCallDestroy(e)
		{
			const isLegacy = !!e.callId;
			const call = isLegacy ? this.legacyCalls[e.callId] : this.jwtCalls[e.callUuid];
			const callId = isLegacy ? e.callId : e.callUuid;
			if (call)
			{
				call
					.off(BX.Call.Event.onJoin, this._onCallJoinHandler)
					.off(BX.Call.Event.onLeave, this._onCallLeaveHandler)
					.off(BX.Call.Event.onDestroy, this._onCallDestroyHandler)
					.off(BX.Call.Event.onInactive, this._onCallInactiveHandler)
					.off(BX.Call.Event.onActive, this._onCallActiveHandler);

				if (this.isMessengerReady)
				{
					console.warn('CallEvents::inactive', [e.callUuid]);
					BX.postComponentEvent('CallEvents::inactive', [this._getCallFields(call)], 'im.recent');
					BX.postComponentEvent('CallEvents::inactive', [this._getCallFields(call)], 'im.messenger');
				}
				else if (isLegacy)
				{
					this.callsToProcessAfterMessengerReady.legacy.delete(callId);
				}
				else
				{
					this.callsToProcessAfterMessengerReady.jwt.delete(callId);
				}
			}

			const callStub = new CallStub({
				callId,
				onDelete: () => {
					if (isLegacy && this.legacyCalls[callId])
					{
						delete this.legacyCalls[callId];
					}
					else if (this.jwtCalls[callId])
					{
						delete this.jwtCalls[callId];
					}
				},
			});

			if (isLegacy)
			{
				this.legacyCalls[callId] = callStub;
			}
			else
			{
				this.jwtCalls[callId] = callStub;
			}
		}

		destroy()
		{
			BX.removeCustomEvent('onPullEvent-im', this._onPullEventHandler);
			BX.removeCustomEvent('onPullClientEvent-im', this._onPullClientEventHandler);
			BX.removeCustomEvent('onPullEvent-call', this._onPullCallEventHandler);
		}
	}

	let PlainCallJwtFactory = {
		createCall(config)
		{
			return new PlainCallJwt(config);
		},
	};

	let PlainCallLegacyFactory = {
		createCall(config)
		{
			return new PlainCall(config);
		},
	};

	let VoximplantCallFactory = {
		createCall(config)
		{
			return new VoximplantCall(config);
		},
	};

	let BitrixCallFactory = {
		createCall(config)
		{
			return new BitrixCall(config);
		},
	};

	let BitrixCallJwtFactory = {
		createCall(config)
		{
			return new BitrixCallJwt(config);
		},
	};

	let BitrixCallLegacyFactory = {
		createCall(config)
		{
			return new BitrixCallDev(config);
		},
	};

	class CallStub
	{
		constructor(config)
		{
			this.callId = config.callId;
			this.lifetime = config.lifetime || 120;
			this.callbacks = {
				onDelete: BX.type.isFunction(config.onDelete) ? config.onDelete : function()
				{},
			};

			this.deleteTimeout = setTimeout(() => {
				this.callbacks.onDelete({
					callId: this.callId,
				});
			}, this.lifetime * 1000);
		}

		_onPullEvent(command, params, extra)
		{
			// do nothing
		}

		isAnyoneParticipating()
		{
			return false;
		}

		addEventListener()
		{
			return false;
		}

		removeEventListener()
		{
			return false;
		}

		// CallEngine.log() hands entries for a destroyed call to its stub.
		log(...params)
		{
			console.log(this.callId, ...params);
		}

		destroy()
		{
			clearTimeout(this.deleteTimeout);
			this.callbacks.onDelete = function()
			{};
		}
	}

	class CCallUtil
	{
		constructor()
		{
			this.userData = {};
			this.usersInProcess = {};
			// Participants the role has already been asked for: an answer without a role must not
			// turn every getUsers call into a new request.
			this.roleRequestedUsers = new Set();

			// Authoritative display names: filled only from getUsers and Pull.
			// Read by resolveDisplayName; kept separate from transport-fed userData.
			this.authoritativeNames = {};
			this.authoritativeNamesInProcess = {};
			// Call-scope epoch: async getUsers writes older than the current call scope are discarded.
			this.storeEpoch = 0;

			/* User role & room permission */
			this.roomPermissions = this.getDefaultRoomPermissions();
			this.userPermissions = this.getDefaultUserPermissions();

			const UsersRoles =
			{
				ADMIN: 'ADMIN', // chat admin
				MANAGER: 'MANAGER', // aka moderator
				USER: 'USER', // regular user
			}

			this.regularUserRoles = [UsersRoles.USER]; // TODO got this from signaling in future

			this.currentUserRole = UsersRoles.USER;
		}

		getDefaultRoomPermissions()
		{
			return {
				AudioEnabled: false,
				VideoEnabled: false,
				ScreenShareEnabled: false,
			};
		}

		getDefaultUserPermissions()
		{
			return {
				ask: false,
				audio: true,
				can_approve: false,
				change_role: false,
				change_settings: false,
				end_call: false,
				give_permissions: false,
				invite: false,
				join_call: false,
				kick_user: false,
				mute: true,
				mute_others: false,
				record_call: false,
				screen_share: true,
				update: false,
				video: true,
				view_users: false,
			};
		}

		resetCallScopedState()
		{
			this.userPermissions = this.getDefaultUserPermissions();
			this.roomPermissions = this.getDefaultRoomPermissions();
			this.currentUserRole = 'USER';

			// Fresh store per call: no cross-call staleness, no unbounded growth.
			this.authoritativeNames = {};
			this.authoritativeNamesInProcess = {};
			// Same rule for the role guard: a participant whose role the previous call could not
			// resolve gets one fresh attempt in the new one.
			this.roleRequestedUsers.clear();

			// New call scope: in-flight getUsers writes from the previous scope become stale.
			this.storeEpoch++;
		}

		setCurrentUserRole(role)
		{
			if (role)
			{
				this.currentUserRole = role.toUpperCase();
			}
		}

		setRoomPermissions(_roomPermissions)
		{
			if (!BX.type.isPlainObject(_roomPermissions))
			{
				return;
			}

			this.roomPermissions = _roomPermissions;
		}

		setUserPermissionsByRoomPermissions(_roomPermissions)
		{
			if (this.isRegularUser(this.getCurrentUserRole()))
			{
				let permissions = this.getUserPermissions();

				for (let permission in _roomPermissions)
				{
					if (_roomPermissions.hasOwnProperty(permission))
					{
						switch (permission)
						{
							case 'AudioEnabled':
								permissions.audio = _roomPermissions[permission];
								break;
							case 'VideoEnabled':
								permissions.video = _roomPermissions[permission];
								break;
							case 'ScreenShareEnabled':
								permissions.screen_share = _roomPermissions[permission];
								break;
						}
					}
				}

				this.setUserPermissions(permissions);
			}
		}

		updateUserPermissionByNewRoomPermission(_roomPermission, value)
		{
			if (this.isRegularUser(this.getCurrentUserRole()))
			{
				let permissions = this.getUserPermissions();

				switch (_roomPermission)
				{
					case 'audio':
						permissions.audio = value;
						break;
					case 'video':
						permissions.video = value;
						break;
					case 'screen_share':
						permissions.screen_share = value;
						break;
				}

				this.setUserPermissions(permissions);
			}
		}

		isRegularUser(_role)
		{
			return this.regularUserRoles.includes(_role);
		}

		getRoomPermissions()
		{
			return this.roomPermissions;
		}

		setUserPermissions(_userPermissions)
		{
			if (BX.type.isPlainObject(_userPermissions))
			{
				for (let permission in _userPermissions)
				{
					if (this.userPermissions.hasOwnProperty(permission))
					{
						this.userPermissions[permission] = _userPermissions[permission];
					}
				}
			}
		}

		getUserPermissions()
		{
			return this.userPermissions;
		}

		getCurrentUserRole()
		{
			return this.currentUserRole;
		}

		havePermissionToBroadcast(type)
		{
			let havePermission = false;

			switch (type)
			{
				case 'mic':

					havePermission = this.userPermissions.audio;
					break;
				case 'cam':

					havePermission = this.userPermissions.video;
					break;
				case 'screenshare':

					havePermission = this.userPermissions.screen_share;
					break;
			}

			return havePermission;
		}

		canControlChangeSettings()
		{
			return !!this.userPermissions.change_settings;
		}

		canControlGiveSpeakPermission()
		{
			return !!this.userPermissions.give_permissions;
		}

		getUserRoleByUserId(userId)
		{
			if (this.userData.hasOwnProperty(userId))
			{
				return this.userData[userId].role;
			}
		}

		/**
		 * A record made by transport or pull carries no role, so the role still has to be fetched.
		 * It is asked for once per participant: a response without it (older backend, participant
		 * outside the call) must not make every getUsers call send a request again.
		 */
		needsRoleRequest(userId)
		{
			return !this.userData[userId]?.role && !this.roleRequestedUsers.has(userId);
		}

		/* ------ */

		updateUserData(callId, users)
		{
			const usersToUpdate = [];
			const requestsInFlight = new Set();
			for (const user of users)
			{
				if (this.usersInProcess.hasOwnProperty(user))
				{
					// Another updateUserData already asks for this participant: wait for its request
					// instead of sending a second one.
					requestsInFlight.add(this.usersInProcess[user]);
					continue;
				}

				if (this.userData.hasOwnProperty(user) && !this.needsRoleRequest(user))
				{
					continue;
				}

				usersToUpdate.push(user);
			}

			const request = new Promise((resolve, reject) => {
				if (usersToUpdate.length === 0)
				{
					return resolve();
				}

				BX.rest.callMethod('call.CallManager.getUsers', { callId, userIds: usersToUpdate }).then((response) => {
					const result = BX.type.isPlainObject(response.answer.result) ? response.answer.result : {};
					usersToUpdate.forEach((userId) => {
						if (result[userId])
						{
							// Merge, not replace: the record may already carry transport-fed fields and a color.
							this.setUserData({ [userId]: result[userId] });
						}
						delete this.usersInProcess[userId];
					});
					resolve();
				}).catch((error) => {
					// Release the in-flight guard as well, otherwise a failed request would keep every
					// later call waiting on a promise that has already been rejected.
					usersToUpdate.forEach((userId) => delete this.usersInProcess[userId]);
					reject(error.answer);
				});
			});

			for (const element of usersToUpdate)
			{
				this.usersInProcess[element] = request;
				this.roleRequestedUsers.add(element);
			}

			if (requestsInFlight.size === 0)
			{
				return request;
			}

			return Promise.all([request, ...requestsInFlight]).then(() => {});
		}

		getUser(callId, userId)
		{
			return new Promise((resolve, reject) =>
			{
				if (this.userData.hasOwnProperty(userId))
				{
					return resolve(this.userData[userId]);
				}
				else if (this.usersInProcess.hasOwnProperty(userId))
				{
					this.usersInProcess[userId].then(() =>
					{
						return resolve(this.userData[userId]);
					});
				}
				else
				{
					this.updateUserData(callId, [userId]).then(() =>
					{
						return resolve(this.userData[userId]);
					});
				}
			});
		}

		getUsers(callId, users)
		{
			return new Promise((resolve, reject) => {
				this.updateUserData(callId, users).then(() => {
					const result = {};
					users.forEach((userId) => result[userId] = this.userData[userId] || {});

					return resolve(result);
				}).catch((error) => reject(error));
			});
		}

		setUserData(userData)
		{
			for (const userId in userData)
			{
				// Merge instead of replace so partial updates don't drop fields populated by a previous fetch
				this.userData[userId] = { ...(this.userData[userId] ?? {}), ...userData[userId] };
				if (!this.userData[userId].color)
				{
					this.userData[userId].color = this.getAvatarBackground();
				}
			}
		}

		/**
		 * Mirrors createReactionEnvelope() in call/install/js/call/core/src/engine/types.js.
		 * `userId` must equal the signaling `senderId`: the receiver drops a reaction where they differ.
		 *
		 * @param {string} reactionId
		 * @param {number|string} authorId - the sending user
		 * @return {object}
		 */
		createReactionEnvelope(reactionId, authorId)
		{
			const author = this.userData[authorId] ?? {};

			// iOS signaling stringifies top-level values: an absent name would arrive as "undefined".
			return {
				type: REACTION_ENVELOPE_TYPE,
				v: REACTION_ENVELOPE_VERSION,
				reactionId,
				userId: authorId,
				firstName: author.first_name ?? '',
				lastName: author.last_name ?? '',
			};
		}

		/**
		 * Returns null for an unknown type or version, so newer senders do not break us.
		 * The version is compared by value: iOS signaling sends top-level values as strings.
		 *
		 * @param {object} envelope
		 * @return {?object}
		 */
		parseReactionEnvelope(envelope)
		{
			if (!BX.type.isPlainObject(envelope) || String(envelope.type) !== REACTION_ENVELOPE_TYPE)
			{
				return null;
			}

			if (Number(envelope.v) !== REACTION_ENVELOPE_VERSION)
			{
				return null;
			}

			return {
				reactionId: envelope.reactionId,
				userId: envelope.userId,
				firstName: envelope.firstName,
				lastName: envelope.lastName,
			};
		}

		/**
		 * Resolves the display name for a user: authoritative (backend/Pull) always wins
		 * over the frozen transport name (endpoint.userName).
		 *
		 * @param {number|string} userId - Bitrix userId (== endpointId)
		 * @param {string} transportName - endpoint.userName fallback
		 * @return {string}
		 */
		resolveDisplayName(userId, transportName)
		{
			const authoritative = this.authoritativeNames[userId];
			if (BX.type.isNotEmptyString(authoritative))
			{
				return authoritative;
			}

			return transportName;
		}

		/**
		 * Stores an authoritative name coming from Pull (onCallUserNameUpdate).
		 *
		 * @param {number|string} userId - Bitrix userId
		 * @param {string} name
		 */
		setAuthoritativeUserName(userId, name)
		{
			if (BX.type.isNotEmptyString(name))
			{
				this.authoritativeNames[userId] = name;
			}
		}

		/**
		 * Force-refreshes authoritative participant profiles via backend getUsers and writes their
		 * names into the authoritativeNames store. Bypasses the userData dedup on purpose (transport
		 * may already occupy the userData slot); dedups only by its own in-flight guard, so a prior
		 * name-only update cannot hide profile fields such as extranet.
		 *
		 * @param {object} call - current call (provider, scheme, id, uuid)
		 * @param {Array<number|string>} userIds - Bitrix userIds (== endpointId)
		 * @return {Promise<Object>} map { [userId]: record } resolved during this call
		 */
		fetchAuthoritativeUserNames(call, userIds)
		{
			if (!call || !BX.type.isArray(userIds) || userIds.length === 0)
			{
				return Promise.resolve({});
			}

			// Snapshot the call scope before the async call; a reset bumps storeEpoch.
			const epoch = this.storeEpoch;

			const idsToFetch = [];
			const requestsInFlight = new Set();
			for (const userId of userIds)
			{
				if (this.authoritativeNamesInProcess.hasOwnProperty(userId))
				{
					requestsInFlight.add(this.authoritativeNamesInProcess[userId]);
					continue;
				}
				idsToFetch.push(userId);
			}

			if (idsToFetch.length === 0)
			{
				return requestsInFlight.size === 0
					? Promise.resolve({})
					: Promise.all([...requestsInFlight]).then((records) => Object.assign({}, ...records));
			}

			// Send exactly one of callId (legacy) / callUuid (jwt).
			const params = { userIds: idsToFetch };
			if (this.isLegacyCall(call.provider, call.scheme))
			{
				params.callId = call.id;
			}
			else
			{
				params.callUuid = call.uuid;
			}

			const request = BX.rest.callMethod('call.CallManager.getUsers', params).then((response) => {
				// Call scope changed while getUsers was in flight (call closed/reset): the store and
				// its in-flight map already belong to a new scope. Drop the response so it cannot
				// bleed in; leave the new scope's in-flight guards untouched.
				if (epoch !== this.storeEpoch)
				{
					return {};
				}

				const result = BX.type.isPlainObject(response.answer.result) ? response.answer.result : {};
				const resolvedRecords = {};

				idsToFetch.forEach((userId) => {
					delete this.authoritativeNamesInProcess[userId];

					const record = result[userId];
					if (record && BX.type.isNotEmptyString(record.name))
					{
						// Pull may have set a fresher name during the fetch window: keep it, but still
						// return the full record so the card receives profile fields not carried by Pull.
						if (!this.authoritativeNames.hasOwnProperty(userId))
						{
							this.authoritativeNames[userId] = record.name;
						}
						resolvedRecords[userId] = {
							...record,
							name: this.authoritativeNames[userId],
						};
					}
					else
					{
						// Safeguard: requested id absent from getUsers response (guest filtered
						// by hasUser, or endpointId != Bitrix userId). Never fall back to transport silently.
						this.warn('fetchAuthoritativeUserNames: missing authoritative name for user', userId, params);
					}
				});

				return resolvedRecords;
			}).catch((error) => {
				// Graceful degrade (e.g. call_not_found): keep transport name.
				idsToFetch.forEach((userId) => delete this.authoritativeNamesInProcess[userId]);
				this.warn('fetchAuthoritativeUserNames: getUsers failed', error?.answer || error);

				return {};
			});

			// Own in-flight guard: force-refresh bypasses usersInProcess.
			for (const userId of idsToFetch)
			{
				this.authoritativeNamesInProcess[userId] = request;
			}

			return requestsInFlight.size === 0
				? request
				: Promise.all([request, ...requestsInFlight]).then((records) => Object.assign({}, ...records));
		}

		getCurrentUserName()
		{
			return this.userData[env.userId]?.name || env?.userId || '';
		}

		getDateForLog()
		{
			const d = new Date();

			return `${d.getFullYear()}-${this.lpad(d.getMonth() + 1, 2, '0')}-${this.lpad(d.getDate(), 2, '0')} ${this.lpad(d.getHours(), 2, '0')}:${this.lpad(d.getMinutes(), 2, '0')}:${this.lpad(d.getSeconds(), 2, '0')}.${d.getMilliseconds()}`;
		}

		getTimeForLog()
		{
			const d = new Date();

			return `${this.lpad(d.getHours(), 2, '0')}:${this.lpad(d.getMinutes(), 2, '0')}:${this.lpad(d.getSeconds(), 2, '0')}.${d.getMilliseconds()}`;
		}

		log()
		{
			console.log(this.getLogMessage.apply(this, arguments));
		}

		warn()
		{
			console.warn(this.getLogMessage.apply(this, arguments));
		}

		error()
		{
			console.error(this.getLogMessage.apply(this, arguments));
		}

		formatSeconds(timeInSeconds)
		{
			timeInSeconds = Math.floor(timeInSeconds);
			const seconds = timeInSeconds % 60;
			const minutes = (timeInSeconds - seconds) / 60;

			return `${this.lpad(minutes, 2, '0')}:${this.lpad(seconds, 2, '0')}`;
		}

		getTimeText(startTime)
		{
			if (!startTime)
			{
				return '';
			}

			const nowDate = new Date();
			let startDate = new Date(startTime);
			if (!Number.isFinite(startDate.getTime()))
			{
				return '';
			}

			if (startDate > nowDate)
			{
				startDate = nowDate;
			}

			const totalTime = nowDate - startDate;

			let second = Math.floor(totalTime / 1000);

			let hour = Math.floor(second / 60 / 60);
			if (hour > 0)
			{
				second -= hour * 60 * 60;
			}

			const minute = Math.floor(second / 60);
			if (minute > 0)
			{
				second -= minute * 60;
			}

			return (hour > 0 ? hour + ':' : '')
				+ (hour > 0 ? minute.toString().padStart(2, "0") + ':' : minute + ':')
				+ second.toString().padStart(2, "0")
			;
		}

		getTimeInSeconds(startTime)
		{
			if (!startTime)
			{
				return 0;
			}

			const nowDate = new Date();
			let startDate = new Date(startTime);
			if (!Number.isFinite(startDate.getTime()))
			{
				return 0;
			}

			if (startDate > nowDate)
			{
				startDate = nowDate;
			}

			return Math.floor((nowDate - startDate) / 1000);
		}

		lpad(str, length, chr)
		{
			str = str.toString();
			chr = chr || ' ';

			if (str.length > length)
			{
				return str;
			}

			let result = '';
			for (let i = 0; i < length - str.length; i++)
			{
				result += chr;
			}

			return result + str;
		}

		isAvatarBlank(url)
		{
			return typeof (url) !== 'string' || url == '' || url.endsWith(blankAvatar);
		}

		getAvatarBackground()
		{
			const colorList = ['#006484', '#00A2E8', '#559BE6', '#688800', '#7FA800', '#11A9D9', '#0B66C3', '#004F69', '#00789E', '#506900', '#828B95'];

			return colorList[Math.floor(Math.random() * colorList.length)];
		}

		makeAbsolute(url)
		{
			let result;
			if (typeof (url) !== 'string')
			{
				return url;
			}

			if (url.startsWith('http'))
			{
				result = url;
			}
			else
			{
				result = url.startsWith('/') ? currentDomain + url : `${currentDomain}/${url}`;
			}

			return result;
		}

		convertKeysToUpper(obj)
		{
			var result = JSON.parse(JSON.stringify(obj)); // clone object

			for (let k in result)
			{
				const u = k.toUpperCase();

				if (u != k)
				{
					result[u] = result[k];
					delete result[k];
				}
			}
			return result;
		}

		getCustomMessage(message, userData)
		{
			let messageText;
			if (!BX.type.isPlainObject(userData))
			{
				userData = {};
			}

			if (userData.gender && BX.message.hasOwnProperty(`${message}_${userData.gender}`))
			{
				messageText = BX.message(`${message}_${userData.gender}`);
			}
			else
			{
				messageText = BX.message(message);
			}

			userData = this.convertKeysToUpper(userData);

			return messageText.replace(/#.+?#/gm, (match) => {
				const placeHolder = match.slice(1, 1 + match.length - 2);

				return userData.hasOwnProperty(placeHolder) ? userData[placeHolder] : match;
			});
		}

		isCallServerAllowed()
		{
			return BX.message('call_server_enabled') === 'Y';
		}

		getUserLimit()
		{
			if (this.isCallServerAllowed())
			{
				return parseInt(BX.message('call_server_max_users'));
			}

			return parseInt(BX.message('turn_server_max_users'));
		}

		getLogMessage()
		{
			let text = this.getDateForLog();

			for (const argument of arguments)
			{
				if (argument instanceof Error)
				{
					text = `${argument.message}\n${argument.stack}`;
				}
				else
				{
					try
					{
						text = `${text} | ${typeof (argument) === 'object' ? this.printObject(argument) : argument}`;
					}
					catch
					{
						text += ' | (circular structure)';
					}
				}
			}

			return text;
		}

		printObject(obj)
		{
			let result = '[';

			for (const key in obj)
			{
				if (obj.hasOwnProperty(key))
				{
					const val = obj[key];
					switch (typeof val)
					{
						case 'object':
							result += key + (val === null ? ': null; ' : ': (object); ');
							break;
						case 'string':
						case 'number':
						case 'boolean':
							result += `${key}: ${val.toString()}; `;
							break;
						default:
							result += `${key}: (${typeof (val)}); `;
					}
				}
			}

			return `${result}]`;
		}

		getUuidv4()
		{
			return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
				const r = Math.random() * 16 | 0; const
					v = c == 'x' ? r : (r & 0x3 | 0x8);

				return v.toString(16);
			});
		}

		debounce(fn, timeout, ctx)
		{
			let timer = 0;

			return function()
			{
				clearTimeout(timer);
				timer = setTimeout(() => fn.apply(ctx, arguments), timeout);
			};
		}

		throttle(fn, timeout, ctx, { onStart, onEnd } = {})
		{
			let lastCall = 0;
			let endTimer = null;

			return function(...args)
			{
				const now = Date.now();
				if (now - lastCall < timeout)
				{
					return;
				}
				lastCall = now;

				onStart?.();
				clearTimeout(endTimer);
				endTimer = setTimeout(() => onEnd?.(), timeout);

				return fn.apply(ctx || this, args);
			};
		}

		array_flip(inputObject)
		{
			const result = {};
			for (const key in inputObject)
			{
				result[inputObject[key]] = key;
			}

			return result;
		}

		isDeviceSupported()
		{
			return Application.getApiVersion() >= 36;
		}

		forceBackgroundConnectPull(timeoutSeconds = 10)
		{
			return new Promise((resolve, reject) => {
				if (callEngine && (callEngine.pullStatus === 'online'))
				{
					resolve();

					return;
				}

				const onConnectTimeout = function()
				{
					console.error('Timeout while waiting for p&p to connect');
					BX.removeCustomEvent('onPullStatus', onPullStatus);
					reject('connect timeout');
				};
				const connectionTimeout = setTimeout(onConnectTimeout, timeoutSeconds * 1000);

				var onPullStatus = ({ status, additional }) => {
					if (!additional)
					{
						additional = {};
					}

					if (status === 'online')
					{
						BX.removeCustomEvent('onPullStatus', onPullStatus);
						clearTimeout(connectionTimeout);
						resolve();
					}

					if (status === 'offline' && additional.isError) // offline is fired on errors too
					{
						BX.removeCustomEvent('onPullStatus', onPullStatus);
						clearTimeout(connectionTimeout);
						reject('connect error');
					}
				};

				BX.addCustomEvent('onPullStatus', onPullStatus);
				BX.postComponentEvent('onPullForceBackgroundConnect', [], 'communication');
			});
		}

		showDeviceAccessConfirm(withVideo, acceptCallback = () => {}, declineCallback = () => {})
		{
			return new Promise((resolve) => {
				navigator.notification.confirm(
					withVideo ? BX.message('MOBILE_CALL_MICROPHONE_CAMERA_REQUIRED') : BX.message('MOBILE_CALL_MICROPHONE_REQUIRED'),
					(button) => (button == 1 ? acceptCallback() : declineCallback()),
					withVideo ? BX.message('MOBILE_CALL_NO_MICROPHONE_CAMERA_ACCESS') : BX.message('MOBILE_CALL_NO_MICROPHONE_ACCESS'),
					[
						BX.message('MOBILE_CALL_MICROPHONE_SETTINGS'),
						BX.message('MOBILE_CALL_MICROPHONE_CANCEL'),
					],
				);
			});
		}

		getSdkAudioManager()
		{
			if (BX.componentParameters.get('bitrixCallsEnabled'))
			{
				return JNBXAudioManager;
			}

			return JNVIAudioManager;
		}

		isAIServiceEnabled(isConference = false)
		{
			const { serviceEnabled, settingsEnabled, tariffAvailable } = BX.componentParameters.get('ai');

			return serviceEnabled && settingsEnabled && tariffAvailable && !isConference;
		}

		isLegacyCall(provider, scheme = null)
		{
			if (scheme)
			{
				return scheme === BX.Call.Scheme.classic;
			}

			const isLegacyPlainCall = provider === BX.Call.Provider.Plain && !CallSettingsManager.isJwtInPlainCallsEnabled();
			const isLegacyBitrixCall = provider === BX.Call.Provider.Bitrix && !CallSettingsManager.isJwtCallsEnabled();

			return isLegacyPlainCall || isLegacyBitrixCall;
		}

		isJwtCallsSupported() {
			return CallSettingsManager.isJwtCallsSupported();
		}

		getApiVersion()
		{
			return CallSettingsManager.isJwtCallsSupported() ? '2.0.0' : '1.0.0';
		}

		async getLegacyCallConnectionData(callOptions)
		{
			return new Promise((resolve, reject) => {
				let url = `${callOptions.endpoint}/join`;
				url += `?token=${callOptions.jwt}`;
				url += `&clientVersion=${this.getApiVersion()}`;
				url += `&clientPlatform=${Application.getPlatform()}`;

				BX.ajax({
						url: url,
						method: 'GET',
						dataType: 'json',
						prepareData: false,
						skipAuthCheck: true,
						timeout: 60,
					})
					.then((response) =>
					{
						if (response.result?.mediaServerUrl && response.result?.roomData)
						{
							resolve(`${response.result.mediaServerUrl}?roomData=${response.result.roomData}`);
						}

						reject({name: 'MEDIASERVER_MISSING_PARAMS', message: `Incorrect signaling response`});
					})
					.catch((error) =>
					{
						reject(error);
					});
			});
		}

		customAjax(config)
		{
			return new Promise((resolve, reject) =>
			{
				config.onsuccess = (config.onsuccess ? config.onsuccess : () => {});
				config.onfailure = (config.onfailure ? config.onfailure : () => {});
				config.onprogress = (config.onprogress ? config.onprogress : () => {});
				config.onerror = (config.onerror ? config.onerror : () => {});

				let uploadBinary = (config["uploadBinary"] && config["uploadBinary"] === true);

				let activityTimer = null;

				const clearActivityTimer = () => {
					if (activityTimer)
					{
						clearTimeout(activityTimer);
						activityTimer = null;
					}
				};

				activityTimer = setTimeout(() => {
					const error = new Error('No activity detected within 30 seconds');
					const argument = {
						error: error,
						xhr: config.xhr,
					};

					if (config.xhr)
					{
						config.xhr.abort();
					}

					config.onerror(error, config.xhr);
					config.onfailure(error, config.xhr);
					reject(argument);
				}, 30000);

				// eslint-disable-next-line
				config.xhr = new XMLHTTPRequest(uploadBinary);
				config.xhr.setRequestHeader("User-Agent", "Bitrix24/Janative");
				if(!config["method"])
					config["method"] = "GET";


				if(config["onUploadProgress"])
				{
					config.xhr.upload = {};
					config.xhr.upload.onprogress = config["onUploadProgress"];
				}
				if(config["onDownloadProgress"])
				{
					config.xhr.onprogress = config["onDownloadProgress"];
				}

				config.xhr.onerror = function() {
					clearActivityTimer();
					const error = new Error('Network error');
					const argument = {
						error: error,
						xhr: config.xhr
					};

					config.onerror(error, config.xhr);
					config.onfailure(error, config.xhr);
					reject(argument);
				};

				config.xhr.ontimeout = function() {
					clearActivityTimer();
					const error = new Error('Request timeout');
					const argument = {
						error: error,
						xhr: config.xhr
					};

					config.onerror(error, config.xhr);
					config.onfailure(error, config.xhr);
					reject(argument);
				};

				if (config["method"] === "POST")
				{
					config.xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
				}

				if (config.headers)
				{
					Object.keys(config.headers).forEach(headerName => config.xhr.setRequestHeader(headerName, config.headers[headerName]))
				}

				if (config.timeout)
				{
					config.xhr.timeout = config.timeout;
				}

				config.xhr.open(config["method"], config["url"]);

				config.xhr.onreadystatechange = function()
				{
					clearActivityTimer();

					if (config.xhr.readyState === 4)
					{
						const isSuccess = BX.ajax.xhrSuccess(config.xhr);

						if (isSuccess)
						{
							if (config.dataType && config.dataType === "json")
							{
								try {
									var json = BX.parseJSON(config.xhr.responseText);

									config.onsuccess(json);
									resolve(json);

								}
								catch (e)
								{
									var argument = {
										error: e,
										xhr: config.xhr
									};

									config.onerror(e, config.xhr);
									config.onfailure(argument.error, argument.xhr);

									reject(argument)
								}
							}
							else
							{
								config.onsuccess(config.xhr.responseText);
								resolve(config.xhr.responseText);
							}

						}
						else
						{
							var argument = {
								error: new Error('XMLHTTPRequest error status', config.xhr.status),
								xhr: config.xhr
							};

							config.onerror(argument.error, config.xhr);
							config.onfailure(argument.error, argument.xhr);
							reject(argument)
						}
					}

				};

				if (typeof config.prepareData !== 'undefined')
				{
					config.xhr.prepareData = config.prepareData;
				}
				else
				{
					config.xhr.prepareData = true;
				}

				let prepare = (!uploadBinary && config.xhr.prepareData);
				config.xhr.send((prepare ? BX.ajax.prepareData(config['undefined']) : config['data']));

			});
		};

		getCallConnectionData(callOptions, chatId, mustCreate = true)
		{
			if (!BX.type.isPlainObject(callOptions))
			{
				callOptions = {};
			}

			// The executor must not be async: a user token that never arrives rejects inside it, and
			// that rejection cannot reach the promise — the start of a call stays pending for good.
			// The token is taken inside the promise and its refusal is handed to reject explicitly.
			return new Promise((resolve, reject) => {
				const roomType = BX.Call.RoomType.Small;
				const isOneToOne = callOptions.provider === BX.Call.Provider.Plain;
				const clientVersion = CallUtil.getApiVersion();
				const clientPlatform = Application.getPlatform();
				const url = `${CallSettingsManager.callBalancerUrl}/v2/join?mustCreate=${Boolean(mustCreate)}`;

				tokenManager.getUserToken(chatId).then((userToken) => {
					const data = JSON.stringify({
						userToken,
						roomType,
						isOneToOne,
						clientVersion,
						clientPlatform,
						...callOptions,
					});

					this.customAjax({
						url,
						data,
						method: 'POST',
						prepareData: false,
						dataType: 'json',
						skipAuthCheck: true,
						timeout: 60,
					}).then((response) => {
						if (response.result?.mediaServerUrl && response.result?.roomData)
						{
							resolve(response);
						}
						else
						{
							const error = { code: BX.Call.CallError.MediaServerMissingParams };
							reject(error);
						}
					}).catch((e) => {
						let error = e;
						// Origin of the failure, not the shape of the body, marks transport: a response
						// never arrived only when the reject came from onerror / ontimeout / the no-activity
						// abort, which all leave xhr.status === 0. A non-2xx status or an unparseable 2xx
						// body both mean the server answered — an infrastructural error_, not offline.
						const noResponse = e?.xhr?.status === 0;

						if (e.xhr?.responseText)
						{
							try
							{
								const response = JSON.parse(e.xhr.responseText);
								if (response.error.message)
								{
									error = { code: response.error.message, errorCode: response.error.code };
								}
							}
							catch
							{
								error = { code: BX.Call.CallError.MediaServerUnreachable };
							}
						}

						if (noResponse && error && typeof error === 'object')
						{
							error.isTransportError = true;
						}

						reject(error);
					});
				}).catch(reject);
			});
		}

		async getCallConnectionDataById(callUuid)
		{
			// Repeat join to a room the server already confirmed gone: skip the
			// network round-trip. Controller catch treats alreadyFinished as
			// room-closed (deduped toast + card dismissal). Only uuids marked
			// closed after a proven mustCreate=false failure short-circuit, so
			// an active call's reconnect (never markClosed) is not affected.
			if (callUuid && stuckCallFinishTracker.isRecentlyClosed(callUuid))
			{
				return Promise.reject({ code: BX.Call.CallError.AlreadyFinished });
			}

			const call = callEngine.jwtCalls[callUuid];

			if (!call)
			{
				const error = { code: BX.Call.CallError.CallNotFound };

				return Promise.reject(error);
			}

			const chatId = call.associatedEntity.chatId;
			// An empty cached token is not refused here. This boundary is shared with the reconnect
			// loops of both JWT engines, where a request without a token still has to reach the
			// balancer: its input error is what ends a hopeless reconnect at once instead of leaving
			// it to retry blindly. The answer path names a missing token itself, before it gets here.
			const callToken = tokenManager.getTokenCached(chatId);

			return this.getCallConnectionData(
				{
					callType: call.type,
					instanceId: call.instanceId,
					provider: call.provider,
					callToken,
				},
				chatId,
				false,
			);
		}

		abortGetCallConnectionData()
		{
			this.abortableRequest?.abort();
		}

		stringifyObjectValues(obj)
		{
			return Object.fromEntries(
				Object.entries(obj).map(([key, value]) => [
					key,
					(typeof value === 'object' && value !== null) ? JSON.stringify(value) : String(value)
				])
			);
		}

		deepParseJSON(value, depth = 0)
		{
			if (depth > 3)
			{
				return value;
			}

			if (typeof value === 'string')
			{
				try
				{
					const parsed = JSON.parse(value);
					return typeof parsed === 'object' ? this.deepParseJSON(parsed, depth + 1) : parsed;
				}
				catch
				{
					return value;
				}
			}

			if (Array.isArray(value))
			{
				return value.map(item => this.deepParseJSON(item, depth + 1));
			}

			if (value && typeof value === 'object')
			{
				return Object.fromEntries(
					Object.entries(value).map(([k, v]) => [k, this.deepParseJSON(v, depth + 1)])
				);
			}

			return value;
		}

		getIsLargeRoom(chatId)
		{
			const chatIds = BX.componentParameters.get('getBigRoomChats');
			return chatIds.includes(chatId)
		}

		isConnectionStatsPoor(stats)
		{
			if (!stats)
			{
				return false;
			}

			const networkTypes = {
				wifi: 'wifi',
				cellular: 'cellular',
				ethernet: 'ethernet',
				loopback: 'loopback',
				other: 'other',
				unknown: 'unknown',
			};

			const cellularTypes = {
				twoG: '2G',
				threeG: '3G',
				fourG: '4G',
				fiveG: '5G',
			};

			const networkQualities = {
				minimal: 'minimal',
				moderate: 'moderate',
				good: 'good',
				unknown: 'unknown',
			};

			const disconnectsTimeIntervalsInSeconds = {
				minute: 60,
				fiveMinutes: 300,
			};

			const defaultThresholds = {
				disconnectsInLastMinute: 1,
				disconnectsInLast5Minutes: 2,
				signalStrengthDbm: -60,
				upstreamBandwidthKbps: 4400,
				downstreamBandwidthKbps: 4400,
			};

			const thresholdsByNetworkType = {
				[networkTypes.wifi]: {
					signalStrengthDbm: -60,
					upstreamBandwidthKbps: 4400,
					downstreamBandwidthKbps: 4400,
				},
				[networkTypes.cellular]: {
					signalStrengthDbm: -75,
					upstreamBandwidthKbps: 3000,
					downstreamBandwidthKbps: 3000,
				},
			};

			const networkThresholds = thresholdsByNetworkType[stats.networkType] || defaultThresholds;
			const disconnectsCount = BX.type.isPlainObject(stats.disconnectsCount) ? stats.disconnectsCount : {};
			const disconnectsInLastMinute = Number(
				disconnectsCount[disconnectsTimeIntervalsInSeconds.minute]
				?? stats.disconnectsInLastMinute
				?? 0,
			);
			const disconnectsInLast5Minutes = Number(
				disconnectsCount[disconnectsTimeIntervalsInSeconds.fiveMinutes]
				?? stats.disconnectsInLast5Minutes
				?? 0,
			);
			const signalStrength = Number(stats.signalStrength);
			const upstreamBandwidthKbps = Number(stats.upstreamBandwidthKbps);
			const downstreamBandwidthKbps = Number(stats.downstreamBandwidthKbps);

			const connectionChecks = [
				(currentStats) => currentStats.hasInternetConnection === false,
				() => (
					disconnectsInLastMinute >= defaultThresholds.disconnectsInLastMinute
					|| disconnectsInLast5Minutes >= defaultThresholds.disconnectsInLast5Minutes
				),
				() => (
					Number.isFinite(signalStrength)
					&& signalStrength < networkThresholds.signalStrengthDbm
				),
				() => (
					(
						Number.isFinite(upstreamBandwidthKbps)
						&& upstreamBandwidthKbps > 0
						&& upstreamBandwidthKbps < networkThresholds.upstreamBandwidthKbps
					)
					|| (
						Number.isFinite(downstreamBandwidthKbps)
						&& downstreamBandwidthKbps > 0
						&& downstreamBandwidthKbps < networkThresholds.downstreamBandwidthKbps
					)
				),
				(currentStats) => currentStats.networkQuality === networkQualities.minimal,
				(currentStats) => (
					currentStats.networkType === networkTypes.cellular
					&& currentStats.cellularType === cellularTypes.twoG
				),
			];

			return connectionChecks.some((check) => check(stats));
		}

		isIos()
		{
			return device.platform === 'iOS';
		}
	}

	class DeviceAccessError extends Error
	{
		constructor(justDenied)
		{
			super('Media access denied');
			this.name = 'DeviceAccessError';
			this.justDenied = justDenied;
		}
	}

	class CallJoinedElseWhereError extends Error
	{
		constructor()
		{
			super('Call joined elsewhere');
			this.name = 'CallJoinedElseWhereError';
		}
	}

	module.exports = {
		DeviceAccessError,
		CallJoinedElseWhereError,
		CallEngine,
		CCallUtil,
		CallStub,
	};
});

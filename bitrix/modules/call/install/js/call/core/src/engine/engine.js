import {Loc, Type} from 'main.core'
import {DesktopApi} from 'im.v2.lib.desktop-api';
import { JoinResponseError } from '../sdk/errors';
import { ClientPlatform } from '../sdk/const';
import {ServerPlainCall} from './server_plain_call'
import {BitrixCall} from './bitrix_call'
import {CallStub} from './stub'
import { CameraStateReason, Hardware } from '../call_hardware';
import { MediaKind, MediaLog, MediaLogEvent, MediaSource } from 'call.lib.media-log';
import Util from '../util'
import { stuckCallFinishTracker } from 'call.lib.stuck-call-finish-tracker';
import {AbstractCall} from './abstract_call';
import { setPrimary } from './engine-registry';
import { CallTokenManager } from 'call.lib.call-token-manager';
import {CallAI} from '../call_ai';
import { BroadcastRequestChannel } from 'call.infrastructure.broadcast-channel';
import { CallCloudRecord } from '../call_common_record';
import { CallSettingsManager } from 'call.lib.settings-manager';
import { shouldRaiseRinger } from '../utils/should-raise-ringer';

import {
	CallState,
	UserState,
	EndpointDirection,
	CallType,
	RoomType,
	Provider,
	StreamTag,
	Direction,
	Quality,
	StartCallErrorCode,
	DisconnectReason,
	UserMnemonic,
	CallEvent,
	CallScheme,
} from './types';

export {
	CallState,
	UserState,
	EndpointDirection,
	CallType,
	RoomType,
	Provider,
	StreamTag,
	Direction,
	Quality,
	StartCallErrorCode,
	DisconnectReason,
	UserMnemonic,
	CallEvent,
	CallScheme,
} from './types';

type CreateCallOptions = {
	type: number,
	provider: string,
	entityType: string,
	entityId: string,
	joinExisting: boolean,
	userIds?: number[],
	videoEnabled?: boolean,
	enableMicAutoParameters?: boolean,
	debug?: boolean,
	invitePeriod?: number,
	// Set by an entry that records camera.initial_state itself: the camera is applied under it, unrecorded.
	cameraTrace?: { source: string, reason?: string },
}

const ajaxActions = {
	createCall: 'call.CallManager.create',
	createChatForChildCall: 'call.Call.createChatForChildCall',
	getPublicChannels: 'pull.channel.public.list',
	getCall: 'call.CallManager.get',
	registerRingingDevice: 'call.Call.registerRingingDevice',
};

class Engine
{
	handlers = {
		'Call::incoming': this.#onPullIncomingCall.bind(this),
	};

	jwtPullHandlers = {
		chatUserAdd: this.#onCallTokenUpdate.bind(this),
		'Call::logTokenUpdate': this.#onLogTokenUpdate.bind(this),
		'Call::callTokenUpdate': this.#onCallTokenUpdate.bind(this),
		'Call::clearCallTokens': this.#onCallTokenClear.bind(this),
		'Call::callV2AvailabilityChanged': this.#onCallV2AvailabilityChanged.bind(this),
		// Not a JWT-only command: this map is dispatched before the CallScheme.jwt early return,
		// and callUserNameUpdate carries no call object to read the scheme from.
		callUserNameUpdate: this.#onUserNameUpdate.bind(this),
	};

	// Last known own name; published into every room the user joins.
	#ownUserName = null;

	// Grows on every rename of the local user the server confirms, and on nothing else. A caller
	// that snapped it before a round trip can tell whether the server has spoken about the name
	// meanwhile, and so whether the name its own answer carries is already the previous one.
	#ownNameGeneration = 0;

	constructor()
	{
		this.debugFlag = false;
		this.calls = {};
		this.userId = Number(BX.message('USER_ID'));
		this.siteId = '';

		this.unknownCalls = {};

		this.restClient = null;
		this.pullClient = null;

		this.finishedCalls = new Set();

		this.multiBroadcastClient = new BroadcastRequestChannel('call_engine_channel');

		this.init();
	};

	init()
	{
		BX.addCustomEvent("onPullEvent-call", this.#onPullEvent.bind(this));
		BX.addCustomEvent("onPullEvent-im", this.#onPullEvent.bind(this));
	};

	getSiteId()
	{
		return this.siteId || BX.message('SITE_ID') || '';
	};

	setSiteId(siteId)
	{
		this.siteId = siteId;
	};

	getCurrentUserId()
	{
		return this.userId;
	};

	setCurrentUserId(userId)
	{
		const nextUserId = Number(userId);

		if (nextUserId !== this.userId)
		{
			// The name belongs to the identity that earned it. Carrying it over would publish it
			// into every room the next identity joins.
			this.#ownUserName = null;
		}

		this.userId = nextUserId;
	};

	getOwnUserName(): string | null
	{
		return this.#ownUserName;
	}

	getOwnNameGeneration(): number
	{
		return this.#ownNameGeneration;
	}

	// The name republished to the room on every connect and reconnect. It must follow EVERY
	// confirmed rename of the local user, not only the ones that arrive by pull: a rename
	// confirmed by the server is already announced in the JWT, and leaving this behind would let
	// the next publish overwrite the room name back to the previous one.
	setOwnUserName(name: string): void
	{
		if (!name)
		{
			return;
		}

		this.#ownUserName = name;
	}

	setRestClient(restClient)
	{
		this.restClient = restClient;
	};

	setPullClient(pullClient)
	{
		this.pullClient = pullClient;
	};

	getRestClient()
	{
		return this.restClient || BX.rest;
	};

	getPullClient()
	{
		return this.pullClient || BX.PULL;
	};

	getLogService()
	{
		return BX.message("call_log_service");
	};

	onCallCreated(call)
	{
		BX.onCustomEvent(window, "CallEvents::callCreated", [{
			call: call
		}]);
	}

	#applyInitialCameraState(config: CreateCallOptions, attachedToExisting: boolean): void
	{
		const isCameraOn = config.videoEnabled === true;
		const trace = config.cameraTrace ?? { source: MediaSource.Join };
		const previous = Hardware.isCameraOn;

		Hardware.setIsCameraOn({ isCameraOn, reason: CameraStateReason.Policy, trace });

		if (!config.cameraTrace)
		{
			MediaLog.write({
				event: MediaLogEvent.CameraInitialState,
				kind: MediaKind.Camera,
				...trace,
				requested: isCameraOn,
				applied: Hardware.isCameraOn,
				previous,
				attachedToExisting,
			});
		}
	}

	createCall(config: CreateCallOptions): Promise<AbstractCall>
	{
		return new Promise(async (resolve, reject) =>
		{
			let instanceId = Util.getUuidv4();

			if (config.joinExisting)
			{
				for (let callId in this.calls)
				{
					if (this.calls.hasOwnProperty(callId))
					{
						const call: AbstractCall = this.calls[callId];
						if (
							call.provider === config.provider
							&& call.associatedEntity.type === config.entityType
							&& call.associatedEntity.id === config.entityId
						)
						{
							this.log(callId, "Found existing call, attaching to it");
							this.onCallCreated(call);

							this.#applyInitialCameraState(config, true);

							if (call.hasConnectionData)
							{
								return resolve({
									call,
									isNew: false,
								});
							}
						}
					}
				}
			}

			const chatId = config.chatInfo.chatId;
			const callProvider = config.provider || this.getDefaultProvider();
			const callType = config.type || CallType.Instant;
			const roomType = Util.getRoomType(chatId);

			let data = null;

			try
			{
				data = await Util.getCallConnectionData({
					callType,
					roomType,
					instanceId,
					callToken: config.token,
					provider: callProvider,
					isVideo: config.videoEnabled,
					callUuid: config.roomId,
				}, chatId, !config.joinExisting, true);
			}
			catch(error)
			{
				if (Type.isObject(error) && (error instanceof JoinResponseError))
				{
					return reject(error);
				}
				if (Type.isObject(error) && (error?.reason || error?.data))
				{
					return reject({
						name: 'MEDIA_SERVER_UNREACHABLE',
						code: 'MEDIA_SERVER_UNREACHABLE',
						message: `Reason:${
							error?.reason ? ` ${error?.reason}` : ''
						}${
							error?.data ? ` ${error?.data}` : ''
						}`,
					});
				}

				return reject(error);
			}

			if (!data?.result?.mediaServerUrl || !data?.result?.roomData)
			{
				return reject({name: 'MEDIA_SERVER_MISSING_PARAMS', message: `Incorrect signaling response`});
			}

			const aiSettings = Util.getAiSettings();
			if (aiSettings.serviceEnabled)
			{
				CallAI.setup(aiSettings);
			}

			const connectionData = this.#getFormattedConnectionData(data.result);

			if (this.calls[data.result.roomId])
			{
				if (this.calls[data.result.roomId] instanceof CallStub)
				{
					this.calls[data.result.roomId].destroy();
				}
				else
				{
					console.warn(`Call ${data.result.roomId} already exists, returning it instead of creating a new one`);

					// The join was signed with instanceId, so the object must carry it: the episode
					// it names is the one we are entering now.
					this.calls[data.result.roomId].rotateInstanceId(instanceId);
					this.calls[data.result.roomId].connectionData = connectionData;

					return resolve({
						call: this.calls[data.result.roomId],
						isNew: false,
					});
				}
			}

			MediaLog.beginCall();
			this.#applyInitialCameraState(config, false);
			const callFactory = this.#getCallFactory(callProvider);
			// Seed initiatorId only when the media-balancer actually created a
			// brand-new room for this client (data.result.isNew === true).
			// On race-y joins that fall through to this branch (joinExisting
			// with no local registry entry) the room already exists on the
			// balancer, isNew is false, and we must NOT mark every joiner as
			// initiator — that would break role-aware auto-hangup. For the
			// genuine "start" case (isNew=true) the local user is by
			// construction the call session creator and matches the
			// server-side INITIATOR_ID.
			const isNewRoom = data.result?.isNew === true;
			const call = callFactory.createCall({
				instanceId,
				connectionData,
				uuid: data.result.roomId,
				initiatorId: isNewRoom ? this.userId : '',
				direction: Direction.Outgoing,
				enableMicAutoParameters: (config.enableMicAutoParameters !== false),
				associatedEntity: config.chatInfo,
				type: callType,
				roomType: data.result.roomType,
				startDate: new Date(data.result.startDate * 1000),
				events: {
					onDestroy: this.#onCallDestroy.bind(this),
				},
				debug: config.debug === true,
				scheme: data.result.scheme,
				invitePeriod: config.invitePeriod,
			});

			this.calls[call.uuid] = call;

			this.onCallCreated(call);

			resolve({
				call: call,
				isNew: data.result.isNew
			});
		});
	}

	createChildCall(parentCall, newProvider, newUsers, config)
	{
		return new Promise((resolve, reject) => {
			const callParameters = {
				newProvider,
				callUuid: parentCall.uuid,
				users: newUsers,
			};

			BX.ajax.runAction(ajaxActions.createChatForChildCall, { data: callParameters })
				.then((response) => {
					const createCallResponse = response.data;
					const token = createCallResponse.token;
					const chatId = createCallResponse.chatId;
					const callFactory = this.#getCallFactory(newProvider);
					const instanceId = Util.getUuidv4();
					const callType = CallType.Instant;
					const roomType = Util.getRoomType(chatId);

					CallTokenManager.setToken(chatId, token);

					Util.getCallConnectionData({
						instanceId,
						callType,
						roomType,
						callToken: token,
						provider: newProvider,
						isVideo: config.videoEnabled,
						parentUuid: parentCall.uuid,
					}, chatId, true, true)
						.then((data) => {
							if (!data?.result?.mediaServerUrl || !data?.result?.roomData)
							{
								return reject({name: 'MEDIA_SERVER_MISSING_PARAMS', message: `Incorrect signaling response`});
							}

							const call = callFactory.createCall({
								instanceId,
								uuid: data.result.roomId,
								initiatorId: this.userId,
								parentUuid: parentCall.uuid,
								direction: Direction.Outgoing,
								enableMicAutoParameters: parentCall.enableMicAutoParameters !== false,
								type: callType,
								roomType: data.result.roomType,
								startDate: data.result.startDate,
								events: {
									onDestroy: this.#onCallDestroy.bind(this),
								},
								connectionData: this.#getFormattedConnectionData(data.result),
								debug: config.debug,
								scheme: data.result.scheme,
							});

							this.calls[call.uuid] = call;

							resolve({
								call,
								isNew: data.result.startDate,
							});
						})
						.catch((e) =>
						{
							return reject({name: 'MEDIA_SERVER_UNREACHABLE', message: `Reason: ${e.reason} ${e.data}`});
						});
				})
				.catch((e) =>
				{
					return reject({name: 'MEDIA_SERVER_UNREACHABLE', message: `Reason: ${e.reason} ${e.data}`});
				});
		});
	};

	instantiateCall(callFields, callToken, logToken, userData): AbstractCall
	{
		const uuid = callFields.UUID;

		if (this.calls[uuid])
		{
			console.warn(`Call ${uuid} already exists, returning it instead of creating a new one`);

			return this.calls[uuid];
		}

		const associatedEntity = callFields.ASSOCIATED_ENTITY;
		if (callToken)
		{
			CallTokenManager.setToken(associatedEntity.chatId, callToken);
		}

		// Bulk-seed Util.userData with the call participants' profile + role
		// returned by call.Call.tryJoinCall. Without this the role-aware
		// fallback in BitrixCall.#isPrivilegedUser (Util.getUserRoleByUserId)
		// stays empty for every JWT joiner — onUserJoined / onUserInvited
		// payloads from the media-server carry no role, and we deliberately
		// avoid per-user dozenfetches in big chats. One bulk write at join
		// time is enough; pull events keep it fresh through the JWT
		// __onPullEvent handler.
		if (Type.isPlainObject(userData))
		{
			Util.setUserData(userData);
		}

		const callFactory = this.#getCallFactory(callFields.PROVIDER);
		const call = callFactory.createCall({
			uuid,
			logToken,
			instanceId: Util.getUuidv4(),
			initiatorId: parseInt(callFields.INITIATOR_ID, 10),
			parentUuid: callFields.PARENT_UUID,
			direction: callFields.INITIATOR_ID == this.userId ? Direction.Outgoing : Direction.Incoming,
			associatedEntity: {
				userCounter: Object.keys(userData).length,
				...associatedEntity,
			},
			type: callFields.TYPE,
			startDate: callFields.START_DATE,
			scheme: callFields.SCHEME,

			events: {
				onDestroy: this.#onCallDestroy.bind(this),
			},
		});

		this.calls[call.uuid] = call;

		this.onCallCreated(call);

		return call;
	}

	getCallWithId(uuid, config): Promise<{ call: AbstractCall, isNew: boolean }>
	{
		return new Promise((resolve, reject) => {
			const call = this.calls[uuid];

			if (call?.hasConnectionData)
			{
				resolve({ call, isNew: false });
			}
			else if (config)
			{
				this.createCall(config)
					.then((result) => {
						resolve(result);
					})
					.catch((error) => {
						reject(error);
					});
			}
			else
			{
				const error = {
					name: 'CALL_NOT_FOUND',
					message: 'Call not found',
				};

				reject(error);
			}
		});
	}

	getCallWithDialogId(dialogId: string): ?Object
	{
		return Object.values(this.calls).find((call) => call.associatedEntity?.id == dialogId);
	}

	#onPullEvent(command: string, params, extra)
	{
		// Cancel any pending stuck-call recovery finish for this callUuid before
		// dispatching: if the backend already finished the call, the engine layer
		// will clean up the UI from this pull event, so a client-side
		// CallManager.finish REST call is redundant.
		if (command === 'Call::finish')
		{
			const finishedCallUuid = params?.call?.UUID || params?.call?.uuid;
			if (finishedCallUuid)
			{
				// getCallConnectionData() in util.js schedules recovery as
				// (null, callUuid) — it does not know the callId at that point.
				// Cancel both (null, uuid) and (callId, uuid) so the debounced
				// REST call never fires regardless of which key was used to
				// schedule it.
				const finishedCallId = params?.callId || params?.call?.ID || params?.call?.id || null;
				stuckCallFinishTracker.cancelPending(null, finishedCallUuid);
				if (finishedCallId)
				{
					stuckCallFinishTracker.cancelPending(finishedCallId, finishedCallUuid);
				}
				this.finishedCalls.add(finishedCallUuid);
				// Bounded by the CallStub lifetime so the set does not grow for the whole session.
				setTimeout(() => this.finishedCalls.delete(finishedCallUuid), 120 * 1000);
			}
		}

		if (this.jwtPullHandlers[command])
		{
			this.jwtPullHandlers[command].call(this, params, extra);

			return;
		}

		const callScheme = params?.call?.SCHEME || params?.call?.scheme;

		if (callScheme !== CallScheme.jwt && command !== 'Call::finish')
		{
			return;
		}

		if (params.userData && Type.isPlainObject(params.userData))
		{
			Util.setUserData(params.userData);
		}

		if (this.handlers[command])
		{
			this.handlers[command].call(this, params, extra);
		}
		else if (command.startsWith('Call::') && params.call)
		{
			const callUuid = params.call?.UUID || params.call?.uuid;
			if (!callUuid)
			{
				return;
			}

			let call = this.calls[callUuid];

			if (!call && command === 'Call::finish')
			{
				this.log(callUuid, 'Got "Call::finish" before "Call::incoming"');
				this.finishedCalls.add(callUuid);
				setTimeout(() => this.finishedCalls.delete(callUuid), 120 * 1000);

				return;
			}

			if (call
				&& !this.#callHasAssociatedEntity(call)
				&& command === 'Call::usersInvited'
				&& !this.finishedCalls.has(callUuid)
				&& !(call instanceof CallStub)
			)
			{
				call.addDialogInfo(params.call.ASSOCIATED_ENTITY);
				this.onCallCreated(call);
			}
			else if (!call && command === 'Call::usersInvited' && !this.finishedCalls.has(callUuid))
			{
				call = this.instantiateCall(params.call, params.callToken, params.logToken, params.userData);
			}

			if (call)
			{
				call.__onPullEvent(command, params, extra);
			}
		}
	}

	async #onPullIncomingCall(params, extra)
	{
		const logToken = params.logToken;
		const callFields = params.call;
		const uuid = callFields.uuid;
		let call = null;

		const isStale = extra.server_time_ago > 30;
		const isCardOnly = extra.cardOnly === true;
		const isManualInvite = extra.manualInvite === true || params.isManualInvite === true;
		const incomingEventTimestamp = Date.now()
			- (Type.isNumber(extra.server_time_ago) ? extra.server_time_ago * 1000 : 0);
		if (isStale && !isManualInvite)
		{
			this.log(uuid, 'Call::incoming is stale (server_time_ago > 30); ringer suppressed');
		}

		CallAI.setup(params.aiSettings);

		if (this.finishedCalls.has(uuid))
		{
			this.log(uuid, 'Got "Call::incoming" after "Call::finish"');

			return;
		}

		CallTokenManager.setToken(callFields.associatedEntity.chatId, params.callToken);

		if (this.calls[uuid] instanceof CallStub)
		{
			return;
		}

		if (this.calls[uuid])
		{
			call = this.calls[uuid];

			if (!this.#callHasAssociatedEntity(call))
			{
				call.addDialogInfo(callFields.associatedEntity);

				this.onCallCreated(call);
			}
		}
		else
		{
			const callFactory = this.#getCallFactory(callFields.provider);
			const instanceId = Util.getUuidv4();
			call = callFactory.createCall({
				uuid,
				instanceId,
				ringingDeviceId: Util.getRingingDeviceId(),
				logToken,
				parentId: callFields.parentId || null,
				parentUuid: callFields.parentUuid || null,
				callFromMobile: params.isLegacyMobile === true,
				direction: Direction.Incoming,
				initiatorId: callFields.initiatorId,
				associatedEntity: callFields.associatedEntity,
				type: callFields.type,
				startDate: callFields.startDate,
				events: {
					onDestroy: this.#onCallDestroy.bind(this),
				},
				scheme: callFields.scheme,
			});

			this.calls[uuid] = call;

			this.onCallCreated(call);
		}

		const canProcessEvent = !params.isAlreadyInCall
			|| (params.activeCallPlatform !== 'any' && ClientPlatform === params.activeCallPlatform);

		// Ringing is possible only for a fresh (or manually invited) non-card event we can
		// process. For card-only/stale/foreign-platform events the ringer never rings, so we
		// skip the up-to-100ms cross-tab broadcast -- its result could not change the outcome.
		const canRing = !isCardOnly && (!isStale || isManualInvite) && canProcessEvent;

		let hasActiveCalls = false;
		if (canRing)
		{
			const broadcastResponse = await this.multiBroadcastClient.broadcastRequest(uuid, { timeout: 100 });
			hasActiveCalls = broadcastResponse.some((res) => res);
		}

		if (call && shouldRaiseRinger(isStale, isCardOnly, isManualInvite, hasActiveCalls, canProcessEvent))
		{
			this.#registerRingingDevice(call);

			// The invite sender goes into the event, not into the call object: the object is
			// reused across invites and its `initiatorId` means the call creator.
			BX.onCustomEvent(window, 'CallEvents::incomingCall', [{
				call,
				video: params.video === true,
				isLegacyMobile: params.isLegacyMobile === true,
				isManualInvite,
				isRepeated: params.isRepeated === true,
				incomingEventTimestamp,
				inviteId: params.inviteId,
				inviteGenerationId: params.inviteGenerationId,
				inviteTimestamp: params.inviteTimestamp,
				inviteSenderId: params.inviteSenderId,
			}]);
		}
		this.log(call.uuid, `Incoming call ${call.uuid}`);
	}

	// Register this device as a ringing callee so the backend keeps it in the
	// call when the same user declines on another device (device-scoped decline).
	// Best-effort: a failure must not block showing the incoming call.
	//
	// Scope is private 1-1 calls only (group calls never use the registry), and
	// registration runs once per call instance — repeated Call::incoming events
	// (redial fires roughly every 5s) reuse the same call object, so the flag
	// suppresses redundant requests. A failed attempt clears the flag to retry.
	#registerRingingDevice(call)
	{
		if (call.associatedEntity?.isDeviceScoped !== true || call.ringingDeviceRegistered)
		{
			return;
		}

		call.ringingDeviceRegistered = true;
		BX.ajax.runAction(ajaxActions.registerRingingDevice, {
			data: {
				callUuid: call.uuid,
				callInstanceId: call.instanceId,
				ringingDeviceId: call.ringingDeviceId,
			},
		}).catch(() => {
			call.ringingDeviceRegistered = false;
		});
	}

	#onLogTokenUpdate(params): void
	{
		const call = this.calls[params.uuid];
		if (call && !(call instanceof CallStub))
		{
			call.addLogToken?.(params.logToken);
		}
	}

	#onCallTokenUpdate(params, extra)
	{
		CallTokenManager.setToken(params.chatId, params.callToken);
	}

	#onCallTokenClear()
	{
		CallTokenManager.clearTokenList();
		// The name is announced by the tokens that are being dropped here, and setOwnUserName
		// ignores an empty name, so nothing else would ever clear it. A room is never left with
		// the previous name by this: an own name that is gone publishes nothing at all, and the
		// name of the reloaded JWT is what the next join announces.
		this.#ownUserName = null;
	}

	#onUserNameUpdate(params): void
	{
		const renamedUserId = Number(params?.userId);
		const name = params?.name;

		if (!renamedUserId || !name)
		{
			return;
		}

		const currentUserId = Number(this.getCurrentUserId()) || Number(Loc.getMessage('USER_ID'));

		if (!currentUserId || renamedUserId !== currentUserId)
		{
			return;
		}

		CallTokenManager.invalidateUserToken();
		// The only place the name generation moves: pull is the only word of the server about the
		// name of the local user, and both side effects below are applied here with that very name.
		this.#ownNameGeneration++;
		this.setOwnUserName(name);
		this.log('callUserNameUpdate: own name changed, user token invalidated');

		// Calls running right now. Those connecting later pick the name up themselves.
		for (const call of Object.values(this.calls))
		{
			if (!Type.isFunction(call?.updateUserData))
			{
				continue;
			}

			call.updateUserData({ name });
		}
	}

	#onCallV2AvailabilityChanged(params, extra)
	{
		CallSettingsManager.jwtCallsEnabled = params.isJwtEnabled;
		CallSettingsManager.plainCallsUseJwt = params.isPlainUseJwt;

		if (params?.callBalancerUrl)
		{
			CallSettingsManager.callBalancerUrl = params.callBalancerUrl;
		}
	}

	#onCallDestroy(e)
	{
		const callId = e.call.uuid;
		this.calls[callId] = new CallStub({
			callId: callId,
			onDelete: () =>
			{
				if (this.calls[callId])
				{
					delete this.calls[callId];
				}
			}
		});

		BX.onCustomEvent(window, "CallEvents::callDestroyed", [{
			callId: e.call.uuid
		}]);
	};

	#isCallAppInitialized()
	{
		if ('BXIM' in window && 'init' in window.BXIM)
		{
			return BXIM.init;
		}
		else if (BX.Messenger && BX.Messenger.Application && BX.Messenger.Application.conference)
		{
			return BX.Messenger.Application.conference.inited;
		}

		//TODO: support new chat
		return true;
	};

	getDefaultProvider()
	{
		return Provider.Plain;
	};

	getConferencePageTag(chatDialogId)
	{
		return "conference-open-" + chatDialogId;
	};

	#getCallFactory(providerType: string)
	{
		if (providerType == Provider.Plain)
		{
			return PlainCallFactory;
		}
		else if (providerType == Provider.Bitrix)
		{
			return BitrixCallFactory;
		}

		throw new Error("Unknown call provider type " + providerType);
	};

	#callHasAssociatedEntity(call: AbstractCall): boolean
	{
		return Type.isObject(call?.associatedEntity) && Object.keys(call.associatedEntity).length > 0;
	}

	#getFormattedConnectionData(data: any): any
	{
		return {
			mediaServerUrl: data.mediaServerUrl,
			roomData: data.roomData,
			roomType: data.roomType,
			monitoringServerUrl: data.monitoring?.metricsServerUrl,
			monitoringLogsServerUrl: data.monitoring?.logsServerUrl,
			monitoringJwtToken: data.monitoring?.token,
			monitoringEnvironment: data.monitoring?.env,
			monitoringRegion: data.monitoring?.region,
		};
	}

	debug(debugFlag: boolean = true): boolean
	{
		this.debugFlag = !!debugFlag;

		return this.debugFlag;
	};

	log()
	{
		const text = Util.getLogMessage.call(Util, arguments);

		if (DesktopApi.isDesktop())
		{
			DesktopApi.writeToLogFile(BX.message('USER_ID') + '.video.log', text);
		}

		if ((CallEngine.debugFlag || Util.isConsoleLogsEnabled()) && console)
		{
			const a = ['Call log [' + Util.getTimeForLog() + ']: '];
			console.warn.apply(this, a.concat(Array.prototype.slice.call(arguments)));
		}
	};

	getAllowedVideoQuality(participantsCount)
	{
		if (participantsCount < 5)
		{
			return Quality.VeryHigh
		}
		else if (participantsCount < 10)
		{
			return Quality.High
		}
		else if (participantsCount < 16)
		{
			return Quality.Medium
		}
		else if (participantsCount < 32)
		{
			return Quality.Low
		}
		else
		{
			return Quality.VeryLow
		}
	};
}

class PlainCallFactory
{
	static createCall(config): ServerPlainCall
	{
		return new ServerPlainCall(config);
	}
}

class BitrixCallFactory
{
	static createCall(config): BitrixCall
	{
		return new BitrixCall(config);
	}
}

export const CallEngine = new Engine();
Util.registerEngine(CallEngine, true);
setPrimary(CallEngine);

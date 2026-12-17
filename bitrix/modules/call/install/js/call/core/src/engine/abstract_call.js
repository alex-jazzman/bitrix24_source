import {Type} from 'main.core'
import {DesktopApi} from 'im.v2.lib.desktop-api';
import {Logger} from './logger'
import { CallType, CallEvent, CallState, RoomType } from './types';
import { getPrimary } from './engine-registry';
import {Hardware} from '../call_hardware';
import { MicrophoneSignalWatch } from './microphone-signal-watch';
import { getLogMessage, getTimeForLog, isConsoleLogsEnabled } from '../log-helpers';
import { CallCommonRecordState, CallCommonRecordType } from '../call_common_record';
import { ReconnectHistory as ReconnectHistoryClass } from 'call.lib.reconnect-history';

// Both compared values are intervals measured from the same client-clock `now`, so a constant
// clock offset cancels out on its own: what is left to cover is the error of the offset
// measurement pull makes, of the order of a request round trip. The margin is also the width of
// the window in which an eviction of a past episode still executes after a rejoin, so it stays
// as small as that error allows.
const CLOCK_SKEW_MARGIN_SECONDS = 2.5;

// Enough to cover a burst of rejoins while keeping the list bounded: pull delivers events of
// an episode for up to an hour, so an identifier stays useful well after its episode ended.
export const PAST_INSTANCE_IDS_LIMIT = 10;

/**
 * Abstract call class
 * Public methods:
 * - inviteUsers
 * - cancel
 * - answer
 * - decline
 * - hangup
 *
 * Events:
 * - onJoin
 * - onLeave
 * - onUserStateChanged
 * - onStreamReceived
 * - onStreamRemoved
 * - onCallFailure
 * - onDestroy
 */
export class AbstractCall
{
	logger: ?Logger
	localStreams: {[key: string]: ?MediaStream}

	constructor(params)
	{
		this.id = params.id;
		this.uuid = params.uuid;
		this.instanceId = params.instanceId;
		this.pastInstanceIds = [];
		this.inviteGenerationId = '';
		this.ringingDeviceId = params.ringingDeviceId || '';
		this.parentId = params.parentId || null;
		this.parentUuid = params.parentUuid || null;
		this.direction = params.direction;
		this.scheme = params.scheme;
		this.type = BX.prop.getInteger(params, "type", CallType.Instant); // @see {BX.Call.Type}
		this.roomType = BX.prop.getInteger(params, 'roomType', RoomType.Small);
		this.state = BX.prop.getString(params, "state", CallState.Idle);
		this.isReconnecting = false;
		this.reconnectHistory = new ReconnectHistoryClass();

		this.ready = false;
		this.participationStartedAt = null;
		this.userId = getPrimary().getCurrentUserId();
		this.userData = Type.isPlainObject(params.userData) ? params.userData : {};

		this.initiatorId = params.initiatorId || '';
		this.users = Type.isArray(params.users) ? params.users.filter(userId => userId != this.userId) : [];

		this.associatedEntity = Type.isPlainObject(params.associatedEntity) ? params.associatedEntity : {};
		this.startDate = new Date(BX.prop.getString(params, "startDate", ""));

		// media constraints
		this.videoEnabled = Hardware.isCameraOn;
		this.cameraId = params.cameraId || '';
		this.microphoneId = params.microphoneId || '';

		this.muted = Hardware.isMicrophoneMuted;
		this.microphoneMutedBySystem = false;
		this.microphoneWatch = null;

		this.wasConnected = false;

		this.logToken = params.logToken || '';
		this.addLogToken(this.logToken);

		this.localStreams = {
			main: null,
			screen: null,
		};

		this.eventListeners = {};

		if (Type.isPlainObject(params.events))
		{
			this.initEventListeners(params.events);
		}

		this.connectionData = params.connectionData || {};

		this._microphoneLevel = 0;

		this.commonRecordState = {
			state: CallCommonRecordState.Stopped,
			type: CallCommonRecordType.None,
			userId: 0,
			date: {
				start: null,
				pause: [],
			},
		};
	};

	get provider()
	{
		throw new Error("must be overwritten")
	}

	get microphoneLevel()
	{
		return this._microphoneLevel
	}

	set microphoneLevel(level)
	{
		if (level != this._microphoneLevel)
		{
			this._microphoneLevel = level;
			this.runCallback(CallEvent.onMicrophoneLevel, {
				level: level
			});
		}
	}

	addDialogInfo(dialogInfo)
	{
		this.associatedEntity = Type.isPlainObject(dialogInfo) ? dialogInfo : {};
	}

	/**
	 * Takes the identifier of a new episode of participation and remembers the previous one.
	 * Events of a past episode keep arriving after a rejoin, and telling them from events of
	 * the current one needs both: `instanceId` names the episode we are in, `pastInstanceIds`
	 * the ones we have been in.
	 *
	 * @param {string} instanceId identifier the episode is signed with
	 */
	rotateInstanceId(instanceId: string): void
	{
		if (!instanceId || instanceId === this.instanceId)
		{
			return;
		}

		if (this.instanceId)
		{
			this.pastInstanceIds.push(this.instanceId);
			this.pastInstanceIds = this.pastInstanceIds.slice(-PAST_INSTANCE_IDS_LIMIT);
		}

		this.instanceId = instanceId;
	}

	/**
	 * Whether the event is about us at all: our current episode, any episode we have been in,
	 * or a decision about the user as a whole, which carries no session id.
	 *
	 * @param {?string} callInstanceId session id of the event
	 * @returns {boolean}
	 */
	isOwnInstanceId(callInstanceId: ?string): boolean
	{
		if (!callInstanceId)
		{
			return true;
		}

		return callInstanceId === this.instanceId || this.pastInstanceIds.includes(callInstanceId);
	}

	/**
	 * Whether the event is about the episode we are in right now. An event with no session id
	 * is such a decision too: it is about the user as a whole.
	 *
	 * @param {?string} callInstanceId session id of the event
	 * @returns {boolean}
	 */
	isCurrentInstanceId(callInstanceId: ?string): boolean
	{
		return !callInstanceId || callInstanceId === this.instanceId;
	}

	/**
	 * Opens an episode of participation. The moment is what tells an eviction of this episode
	 * from a replayed eviction of a previous one, so it is stamped once per episode: `inviteUsers`
	 * runs mid-call as well, and inviting someone does not start participation anew.
	 */
	beginParticipation()
	{
		if (!this.ready)
		{
			this.participationStartedAt = Date.now();
		}

		this.ready = true;
	}

	/**
	 * Closes the episode of participation, the counterpart of `beginParticipation()`. `BitrixCall`
	 * and `BitrixCallLegacy` override it to release what belongs to the episode, and every exit
	 * path of theirs goes through it, so the release does not depend on which one ended it.
	 * `ServerPlainCall` opens an episode for the stamp alone, has nothing to release and closes it
	 * on its own.
	 *
	 * `participationStartedAt` deliberately survives: `isOlderThanCurrentParticipation()` reads it
	 * after the episode ended, and without a stamp it stops telling a replayed eviction of a past
	 * episode from an eviction of the current one.
	 */
	endParticipation()
	{
		this.ready = false;
	}

	/**
	 * Pull keeps an event for up to an hour and delivers it to a client that fell behind, while
	 * `instanceId` identifies the call object rather than the episode of participation and
	 * survives a leave with a rejoin. So a matching session id alone cannot tell an eviction of
	 * the current episode from a replayed eviction of a past one - the age of the event can.
	 *
	 * That hour is also the upper bound of the age: `Signaling::sendHangup` publishes with an
	 * expiry of 3600 seconds, and the channel drops what outlives it. Once a participation has run
	 * longer than that, every event still delivered was raised during it, so the comparison needs
	 * no cap of its own.
	 *
	 * @param {object|undefined} extra pull envelope, carries the age of the event
	 * @returns {boolean}
	 */
	isOlderThanCurrentParticipation(extra)
	{
		const ageSeconds = extra?.server_time_ago;

		if (!Type.isNumber(ageSeconds) || !this.participationStartedAt)
		{
			// Without an age there is nothing to compare: act on the server decision as before.
			return false;
		}

		const participationSeconds = (Date.now() - this.participationStartedAt) / 1000;

		return ageSeconds > participationSeconds + CLOCK_SKEW_MARGIN_SECONDS;
	}

	addLogToken(logToken: string): void
	{
		if (this.logger || !logToken)
		{
			return;
		}

		this.logToken = logToken;
		if (getPrimary().getLogService() && this.logToken)
		{
			this.logger = new Logger(getPrimary().getLogService(), this.logToken);
		}
	}

	initEventListeners(eventListeners)
	{
		for (var eventName in eventListeners)
		{
			this.addEventListener(eventName, eventListeners[eventName]);
		}
	};

	addEventListener(eventName, listener)
	{
		if (!Type.isArray(this.eventListeners[eventName]))
		{
			this.eventListeners[eventName] = [];
		}

		if (Type.isArray(this.eventListeners[eventName]) && this.eventListeners[eventName].includes(listener))
		{
			return;
		}

		if (Type.isFunction(listener))
		{
			this.eventListeners[eventName].push(listener);
		}
	};

	removeEventListener(eventName, listener)
	{
		if (Type.isArray(this.eventListeners[eventName]) && this.eventListeners[eventName].indexOf(listener) >= 0)
		{
			var listenerIndex = this.eventListeners[eventName].indexOf(listener);
			if (listenerIndex >= 0)
			{
				this.eventListeners[eventName].splice(listenerIndex, 1);
			}
		}
	};

	runCallback(eventName, eventFields)
	{
		//console.log(eventName, eventFields);
		if (Type.isArray(this.eventListeners[eventName]) && this.eventListeners[eventName].length > 0)
		{
			if (eventName === null || typeof (eventFields) !== "object")
			{
				eventFields = {};
			}
			eventFields.call = this;
			// A listener may unsubscribe while the event is dispatched; iterating the live list would
			// then skip the listener that follows it.
			const listeners = [...this.eventListeners[eventName]];
			for (const listener of listeners)
			{
				const liveListeners = this.eventListeners[eventName];
				if (!Type.isArray(liveListeners) || !liveListeners.includes(listener))
				{
					continue;
				}

				try
				{
					listener.call(this, eventFields);
				} catch (err)
				{
					console.error(eventName + " callback error: ", err);
					this.log(eventName + " callback error: ", err);
				}
			}
		}
	};

	getLocalStream(tag)
	{
		return this.localStreams[tag];
	};

	setLocalStream(mediaStream, tag)
	{
		tag = tag || "main";

		this.localStreams[tag] = mediaStream;
	};

	get reconnectionInfo()
	{
		return this.reconnectHistory.getHistory();
	}

	isAnyoneParticipating()
	{
		throw new Error("isAnyoneParticipating should be implemented");
	};

	__onPullEvent(command, params)
	{
		throw new Error("__onPullEvent should be implemented");
	};

	inviteUsers()
	{
		throw new Error("inviteUsers is not implemented");
	};

	startInviteGeneration()
	{
		this.inviteGenerationId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

		return this.inviteGenerationId;
	}

	getInviteGenerationId()
	{
		return this.inviteGenerationId || this.startInviteGeneration();
	}

	cancel()
	{
		throw new Error("cancel is not implemented");
	};

	answer()
	{
		throw new Error("answer is not implemented");
	};

	decline(code, reason)
	{
		throw new Error("decline is not implemented");
	};

	hangup()
	{
		throw new Error("hangup is not implemented");
	};

	log()
	{
		let text = getLogMessage.apply(null, arguments);

		if (DesktopApi.isDesktop())
		{
			DesktopApi.writeToLogFile(BX.message('USER_ID') + '.video.log', text.substr(3));
		}
		if ((getPrimary()?.debugFlag || isConsoleLogsEnabled()) && console)
		{
			let a = ['Call log [' + getTimeForLog() + ']: '];
			console.warn.apply(this, a.concat(Array.prototype.slice.call(arguments)));
		}
		if (this.logger)
		{
			this.logger.log(text);
		}

		if (BX.MessengerDebug)
		{
			BX.MessengerDebug.addLog(this.id, text);
		}
	};

	/**
	 * Starts watching the device microphone behind a new capture. The input of the noise
	 * suppression graph is watched instead of the published track when it is alive: the graph
	 * output gets no mute events and may deliver exact zeros in its own pauses.
	 */
	watchLocalMicrophone(capturedTrack: ?MediaStreamTrack): void
	{
		if (!capturedTrack)
		{
			return;
		}

		const inputTrack = Hardware.noiseSuppressionInputStream?.getAudioTracks?.()[0];
		const sourceTrack = inputTrack?.readyState === 'live' ? inputTrack : capturedTrack;
		if (this.microphoneWatch?.track === sourceTrack)
		{
			return;
		}

		this.stopMicrophoneWatch();

		this.microphoneWatch = new MicrophoneSignalWatch({
			track: sourceTrack,
			onSystemMuteChanged: (muted) => this.#setMicrophoneMutedBySystem(muted),
			onSilence: () => this.runCallback(CallEvent.onMicrophoneSilent),
		});
	}

	/**
	 * The system mute belongs to the watched track, so it goes away together with the watch.
	 */
	stopMicrophoneWatch(): void
	{
		this.#releaseMicrophoneWatch({ deliver: true });
	}

	#releaseMicrophoneWatch({ deliver }: { deliver: boolean }): void
	{
		this.microphoneWatch?.dispose();
		this.microphoneWatch = null;

		if (!this.microphoneMutedBySystem)
		{
			return;
		}

		if (deliver)
		{
			this.#setMicrophoneMutedBySystem(false);

			return;
		}

		this.microphoneMutedBySystem = false;
		this.runCallback(CallEvent.onMicrophoneMutedBySystem, { muted: false });
	}

	/**
	 * What the interlocutor has to see: the user choice, overridden by an input the system muted.
	 * The held mute of the watch counts too: the engine may hear the user turning the microphone on
	 * before the watch does, and must not announce a microphone that sends no sound.
	 */
	getOutgoingMicrophoneState(): boolean
	{
		return !Hardware.isMicrophoneMuted
			&& !this.microphoneMutedBySystem
			&& !this.microphoneWatch?.isTrackMutedBySystem;
	}

	/**
	 * Engine hook: delivers the system mute of the microphone to the interlocutor.
	 */
	applyMicrophoneMutedBySystem(muted: boolean): void
	{}

	#setMicrophoneMutedBySystem(muted: boolean): void
	{
		this.microphoneMutedBySystem = muted;
		this.applyMicrophoneMutedBySystem(muted);
		this.runCallback(CallEvent.onMicrophoneMutedBySystem, { muted });
	}

	destroy()
	{
		// Engines reach this after their media and signaling are torn down: nothing is delivered
		// to the interlocutor any more, while the listeners still get the reset before onDestroy.
		this.#releaseMicrophoneWatch({ deliver: false });

		if (this.logger)
		{
			this.logger.destroy();
			this.logger = null;
		}

		this.state = CallState.Finished;
		this.runCallback(CallEvent.onDestroy);
	}

	updateCommonRecordState({ action, type, senderId, date })
	{
		const { state, userId } = this.commonRecordState;

		if (action !== CallCommonRecordState.Started && userId !== senderId)
		{
			return false;
		}

		switch (action)
		{
			case CallCommonRecordState.Started:
			{
				if (![CallCommonRecordState.Stopped, CallCommonRecordState.Destroyed].includes(state))
				{
					return false;
				}

				Object.assign(this.commonRecordState, {
					state: CallCommonRecordState.Started,
					type,
					userId: senderId,
					date: { start: date, pause: [] },
				});

				break;
			}

			case CallCommonRecordState.Paused:
			{
				if (state !== CallCommonRecordState.Started)
				{
					return false;
				}

				this.commonRecordState.state = CallCommonRecordState.Paused;
				this.commonRecordState.date.pause.push({ start: date, finish: null });

				break;
			}

			case CallCommonRecordState.Resumed:
			{
				if (state !== CallCommonRecordState.Paused)
				{
					return false;
				}

				this.commonRecordState.state = CallCommonRecordState.Started;

				const lastPause = [...this.commonRecordState.date.pause].reverse().find((item) => item.finish === null);

				if (lastPause)
				{
					lastPause.finish = date;
				}

				break;
			}

			case CallCommonRecordState.Stopped:
			{
				Object.assign(this.commonRecordState, {
					state: CallCommonRecordState.Stopped,
					type: CallCommonRecordType.None,
					userId: 0,
					date: { start: null, pause: [] },
				});

				break;
			}

			default:
			{
				return false;
			}
		}

		return true;
	}
}

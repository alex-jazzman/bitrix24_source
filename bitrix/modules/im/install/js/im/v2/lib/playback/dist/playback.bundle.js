/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_core_events, ui_vue3, im_v2_const, im_v2_lib_analytics, im_v2_lib_localStorage, im_v2_application_core, im_v2_lib_user) {
	'use strict';

	const PlaybackPauseReason = {
		manual: 'manual',
		incomingCallMissed: 'incomingCallMissed',
		incomingCallAnswered: 'incomingCallAnswered',
		outgoingCall: 'outgoingCall',
		otherTab: 'otherTab'
	};

	const CallEventName = {
		incomingCall: 'CallEvents::incomingCall',
		callCreated: 'CallEvents::callCreated',
		callLeft: 'BX.Call.Controller:onCallLeft',
		callDestroyed: 'BX.Call.Controller:onCallDestroyed'
	};
	const OUTGOING_CALL_DIRECTION = 'Outgoing';
	class CallPriority {
		static #instance = null;
		#service;
		#outgoingPhoneCallStarted = false;
		#phoneCallConnected = false;
		static create(service) {
			this.#instance = new CallPriority(service);
		}
		static getInstanceIfCreated() {
			return this.#instance;
		}
		constructor(service) {
			this.#service = service;
			this.#subscribeToCallEvents();
		}
		handleOutgoingPhoneCall() {
			this.#outgoingPhoneCallStarted = true;
		}
		handlePhoneCallCreated() {
			this.#service.pause(this.#outgoingPhoneCallStarted ? PlaybackPauseReason.outgoingCall : PlaybackPauseReason.incomingCallMissed);
		}
		handlePhoneCallConnected(isIncoming) {
			this.#phoneCallConnected = true;
			this.#service.pause(isIncoming ? PlaybackPauseReason.incomingCallAnswered : PlaybackPauseReason.outgoingCall);
		}
		handlePhoneCallDestroyed() {
			const wasConnected = this.#phoneCallConnected;
			this.#outgoingPhoneCallStarted = false;
			this.#phoneCallConnected = false;
			this.#service.handleCallFinished(wasConnected);
		}
		#subscribeToCallEvents() {
			main_core_events.EventEmitter.subscribe(CallEventName.incomingCall, this.#onIncomingCall);
			main_core_events.EventEmitter.subscribe(CallEventName.callCreated, this.#onCallCreated);
			main_core_events.EventEmitter.subscribe(CallEventName.callLeft, this.#onCallFinished);
			main_core_events.EventEmitter.subscribe(CallEventName.callDestroyed, this.#onCallFinished);
		}
		#onIncomingCall = () => {
			this.#service.pause(PlaybackPauseReason.incomingCallMissed);
		};
		#onCallCreated = event => {
			if (event.getData()?.[0]?.call?.direction !== OUTGOING_CALL_DIRECTION) {
				return;
			}
			this.#service.pause(PlaybackPauseReason.outgoingCall);
		};
		#onCallFinished = event => {
			this.#service.handleCallFinished(event.getData()?.callDetails?.wasConnected === true);
		};
	}

	const CHANNEL_NAME = 'im-playback';
	const PLAYBACK_STARTED = 'playbackStarted';
	class PlaybackBroadcast {
		#channel;
		#senderId = main_core.Text.getRandom();
		#onOtherTabStart;
		constructor(onOtherTabStart) {
			this.#onOtherTabStart = onOtherTabStart;
			this.#channel = this.#openChannel();
		}
		announceStart({
			messageId,
			fileId
		}) {
			this.#channel?.postMessage({
				type: PLAYBACK_STARTED,
				senderId: this.#senderId,
				fileId,
				messageId
			});
		}
		close() {
			this.#channel?.close();
		}
		#openChannel() {
			try {
				const channel = new BroadcastChannel(CHANNEL_NAME);
				channel.onmessage = this.#onMessage;
				return channel;
			} catch {
				return null;
			}
		}
		#onMessage = event => {
			const message = event.data;
			if (message?.type !== PLAYBACK_STARTED || message.senderId === this.#senderId) {
				return;
			}
			this.#onOtherTabStart(message.fileId);
		};
	}

	class PlaybackRate {
		static get() {
			const storedRate = im_v2_lib_localStorage.LocalStorageManager.getInstance().get(im_v2_const.LocalStorageKey.audioPlaybackRate);
			// the storage is shared, so the stored value is checked against the catalogue of known-good
			// ones: a media element throws on a non-numeric rate and on one outside the range it supports
			const isKnownRate = Object.values(im_v2_const.AudioPlaybackRate).includes(storedRate);
			return isKnownRate ? storedRate : im_v2_const.AudioPlaybackRate['1'];
		}

		// the broadcast is required so that a write cannot leave the players that are already running
		// behind: they take the new value from it, not from a re-read of the storage. It goes to the
		// global emitter, because the listeners live on both sides of an application boundary - the
		// players sit in Vue applications with an emitter of their own, the playback service is a
		// singleton outside all of them
		static set(rate) {
			im_v2_lib_localStorage.LocalStorageManager.getInstance().set(im_v2_const.LocalStorageKey.audioPlaybackRate, rate);
			main_core_events.EventEmitter.emit(im_v2_const.EventType.player.rateChange, {
				rate
			});
		}
		static getNext(rate) {
			// integer-like keys come first in Object.values, so the raw order is [1, 2, 1.5] - keep the cycle ascending
			const rates = Object.values(im_v2_const.AudioPlaybackRate).sort((a, b) => a - b);
			const currentIndex = rates.indexOf(rate);
			const nextIndex = (currentIndex + 1) % rates.length;
			return rates[nextIndex];
		}
	}

	const getRecordKey = ({
		messageId,
		fileId
	}) => {
		return `${messageId}:${fileId}`;
	};
	// The download policy takes a video note's urlDownload away but keeps watching it through urlShow
	const getRecordSource = file => {
		if (file.isVideoNote) {
			return file.urlShow || file.urlDownload;
		}
		return file.urlDownload;
	};
	const buildPlaybackTrack = source => {
		const {
			file,
			src,
			messageId,
			scope,
			dialogId,
			authorId,
			waveformIndex
		} = source;
		return {
			fileId: file.id,
			src,
			messageId,
			scope,
			dialogId,
			chatId: file.chatId,
			authorId,
			authorName: file.authorName,
			fileName: file.name,
			isVideoNote: file.isVideoNote,
			isVoiceNote: file.isVoiceNote,
			status: file.status,
			waveformIndex
		};
	};
	class PlaybackSnapshot {
		duration = null;
		constructor(track) {
			this.fileId = track.fileId;
			this.src = track.src;
			this.messageId = track.messageId;
			this.scope = track.scope;
			this.dialogId = track.dialogId;
			this.chatId = track.chatId;
			this.authorId = track.authorId;
			this.authorName = track.authorName;
			this.fileName = track.fileName;
			this.isVideoNote = track.isVideoNote;
			this.isVoiceNote = track.isVoiceNote;
			this.status = track.status;
			this.waveformIndex = track.waveformIndex;
		}
	}

	const FORMAT_ERROR_CODES = new Set([MediaError.MEDIA_ERR_DECODE, MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED]);
	const LOST_TRACK_STATES = new Set([im_v2_const.PlaybackTrackState.accessDenied, im_v2_const.PlaybackTrackState.messageDeleted, im_v2_const.PlaybackTrackState.fileDeleted]);
	const UNPLAYABLE_TRACK_STATES = new Set([...LOST_TRACK_STATES, im_v2_const.PlaybackTrackState.fileProcessing]);
	const FAILED_TRACK_STATES = new Set([im_v2_const.PlaybackTrackState.unsupportedFormat, im_v2_const.PlaybackTrackState.loadingError]);

	// Firefox fails a seek exactly to the duration with a decode error instead of ending the record
	const END_SEEK_OFFSET = 0.001;
	class PlaybackService {
		#mediaElement;
		#hiddenContainer;
		// a message rendered twice (a channel post under open comments, a task chat over the messenger)
		// offers several places, kept in the order of registration
		#places = new Map();
		#broadcast;
		#state;
		#snapshot = ui_vue3.ref(null);
		#stopped = false;
		#playedToEnd = false;
		#playbackAttempt = 0;
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}
		static getInstanceIfCreated() {
			return this.instance;
		}
		constructor() {
			this.#state = ui_vue3.reactive({
				trackState: im_v2_const.PlaybackTrackState.paused,
				position: 0,
				rate: PlaybackRate.get(),
				pauseReason: null
			});
			this.#mountMediaElement();
			this.#subscribeToElement();
			this.#broadcast = new PlaybackBroadcast(this.#onOtherTabStart);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.player.rateChange, this.#onRateChange);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.playback.onExternalPlayerStart, this.#onExternalPlayerStart);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.dialog.onMessageDeleted, this.#onMessageDeleted);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.slider.onClose, this.#onMessengerClose);
			CallPriority.create(this);
		}
		play(track) {
			this.#setCurrentRecord(track);
			if (track.status !== im_v2_const.FileStatus.done) {
				this.#stopped = true;
				this.#state.trackState = im_v2_const.PlaybackTrackState.fileProcessing;
				this.#releaseSource();
				return;
			}
			this.#state.trackState = im_v2_const.PlaybackTrackState.loading;
			this.#mediaElement.src = track.src;
			this.#mediaElement.currentTime = 0;
			this.#startPlayback();
		}

		// makes the record current without a sound, so the play button of the bar starts it from the beginning
		cue(track) {
			this.#setCurrentRecord(track);
			this.#stopped = true;
			this.#state.trackState = im_v2_const.PlaybackTrackState.paused;
			this.#mediaElement.src = track.src;
			this.#mediaElement.currentTime = 0;
		}
		resume() {
			this.#placeElement();
			if (this.#hasNothingToPlay()) {
				return;
			}
			const isRetryAfterFailure = this.#state.trackState !== im_v2_const.PlaybackTrackState.paused;
			this.#state.pauseReason = null;
			this.#moveElementTo(this.#mediaElement.ended ? 0 : this.#state.position);
			if (isRetryAfterFailure) {
				this.#state.trackState = im_v2_const.PlaybackTrackState.loading;
			}
			this.#startPlayback();
		}
		pause(reason) {
			if (!this.#acceptsPauseReason(reason)) {
				return;
			}
			this.#state.pauseReason = reason;
			this.#mediaElement.pause();
		}
		stop(state) {
			this.#stopped = true;
			this.#mediaElement.pause();
			this.#state.trackState = state;
			this.#state.pauseReason = null;
			if (this.#isTrackLost()) {
				this.#releaseSource();
			}
		}
		seek(position) {
			if (this.#hasNothingToPlay()) {
				return;
			}
			this.#moveElementTo(position);
			this.#state.position = position;
		}

		// the rate is common to every player of the page, so the write goes through the shared holder and
		// comes back as a broadcast - this service applies it in the same handler as a switch made elsewhere
		setRate(rate) {
			if (this.#snapshot.value) {
				im_v2_lib_analytics.Analytics.getInstance().player.onChangeRate(this.#snapshot.value.chatId, rate);
			}
			PlaybackRate.set(rate);
		}
		close() {
			this.#stopped = true;
			this.#mediaElement.pause();
			this.#releaseSource();
			this.#placeElement(this.#hiddenContainer);
			this.#snapshot.value = null;
			this.#state.trackState = im_v2_const.PlaybackTrackState.paused;
			this.#resetProgress();
			main_core_events.EventEmitter.emit(im_v2_const.EventType.playback.onServiceClose, {});
		}
		registerPlace(address, place) {
			const key = getRecordKey(address);
			const places = this.#places.get(key) ?? [];
			if (!places.includes(place)) {
				this.#places.set(key, [...places, place]);
			}
			this.#placeElement();
		}
		unregisterPlace(place) {
			this.#places.forEach((places, key) => {
				const rest = places.filter(registered => registered !== place);
				if (rest.length > 0) {
					this.#places.set(key, rest);
				} else {
					this.#places.delete(key);
				}
			});
			this.#placeElement();
		}

		// the position of the snapshot follows timeupdate only, too rarely for a smooth progress ring
		getCurrentTime() {
			return this.#snapshot.value ? this.#mediaElement.currentTime : 0;
		}
		getState() {
			return this.#state;
		}
		getSnapshot() {
			return this.#snapshot.value;
		}
		isCurrentFile(fileId) {
			const snapshot = this.#snapshot.value;
			return Boolean(snapshot) && String(snapshot.fileId) === String(fileId);
		}
		canResume() {
			return Boolean(this.#snapshot.value) && !this.#hasNothingToPlay();
		}
		handleMessageDeleted(messageId) {
			if (!this.#isCurrentMessage(messageId)) {
				return;
			}
			this.stop(im_v2_const.PlaybackTrackState.messageDeleted);
		}
		handleFileDeleted(fileId) {
			if (!this.isCurrentFile(fileId)) {
				return;
			}
			this.stop(im_v2_const.PlaybackTrackState.fileDeleted);
		}
		handleChatAccessLost(dialogId) {
			if (this.#snapshot.value?.dialogId !== dialogId) {
				return;
			}
			this.stop(im_v2_const.PlaybackTrackState.accessDenied);
		}
		handleCallFinished(wasConnected) {
			if (this.#state.pauseReason !== PlaybackPauseReason.incomingCallMissed) {
				return;
			}
			if (wasConnected) {
				this.#state.pauseReason = PlaybackPauseReason.incomingCallAnswered;
				return;
			}
			this.resume();
		}
		#isTrackLost() {
			return LOST_TRACK_STATES.has(this.#state.trackState);
		}
		#hasNothingToPlay() {
			return UNPLAYABLE_TRACK_STATES.has(this.#state.trackState);
		}
		#releaseSource() {
			this.#mediaElement.removeAttribute('src');
			this.#mediaElement.load();
		}
		#acceptsPauseReason(reason) {
			if (!this.#snapshot.value || this.#stopped || this.#playedToEnd) {
				return false;
			}
			const currentReason = this.#state.pauseReason;
			return currentReason === null || reason === PlaybackPauseReason.manual || currentReason === PlaybackPauseReason.incomingCallMissed;
		}
		#isCurrentMessage(messageId) {
			const snapshot = this.#snapshot.value;
			return Boolean(snapshot) && String(snapshot.messageId) === String(messageId);
		}
		#mountMediaElement() {
			// Firefox puts a media element without controls into the Tab order, the players around it are the controls
			this.#mediaElement = main_core.Tag.render`
			<video
				class="bx-im-playback__source"
				preload="auto"
				playsinline
				disablepictureinpicture
				tabindex="-1"
			></video>
		`;
			this.#hiddenContainer = main_core.Tag.render`<div class="bx-im-playback__container" aria-hidden="true"></div>`;
			main_core.Dom.append(this.#mediaElement, this.#hiddenContainer);
			main_core.Dom.append(this.#hiddenContainer, document.body);
		}

		// A layer underneath is marked inert, so the place outside of it is the visible one. Places outside
		// of any inert layer belong to apps stacked over each other: the one registered last is on top.
		#targetOfCurrentRecord() {
			const snapshot = this.#snapshot.value;
			if (!snapshot) {
				return this.#hiddenContainer;
			}
			const registeredPlaces = this.#places.get(getRecordKey(snapshot)) ?? [];
			const places = registeredPlaces.filter(place => place.isConnected);
			const topPlaces = places.filter(place => place.closest('[inert]') === null);
			return topPlaces.at(-1) ?? places.at(-1) ?? this.#hiddenContainer;
		}

		// The element is moved by a single insertion: taken out of the document even for a moment, it would
		// be paused by the browser. A place may leave the document before its unregisterPlace (a closed slider
		// drops its content first), then the element is detached and goes straight to the remaining place.
		#placeElement(target = this.#targetOfCurrentRecord()) {
			if (this.#mediaElement.parentNode === target || !target.isConnected) {
				return;
			}
			main_core.Dom.append(this.#mediaElement, target);
		}
		#subscribeToElement() {
			const handlerByEvent = {
				loadedmetadata: this.#onDurationChange,
				durationchange: this.#onDurationChange,
				timeupdate: this.#onTimeUpdate,
				playing: this.#onPlaying,
				pause: this.#onPause,
				ended: this.#onEnded,
				error: this.#onError
			};
			Object.entries(handlerByEvent).forEach(([eventName, handler]) => {
				main_core.Event.bind(this.#mediaElement, eventName, handler);
			});
		}
		#setCurrentRecord(track) {
			this.#snapshot.value = new PlaybackSnapshot(track);
			this.#placeElement();
			this.#resetProgress();
		}
		#startPlayback() {
			this.#stopped = false;
			this.#playedToEnd = false;
			this.#playbackAttempt += 1;
			const attempt = this.#playbackAttempt;
			if (this.#snapshot.value) {
				const {
					messageId,
					fileId
				} = this.#snapshot.value;
				main_core_events.EventEmitter.emit(im_v2_const.EventType.playback.onServiceStart, {
					messageId,
					fileId
				});
				this.#broadcast.announceStart({
					messageId,
					fileId
				});
			}
			this.#mediaElement.playbackRate = this.#state.rate;
			// a failed source fires error before it rejects the promise, and the error may have started another record
			this.#mediaElement.play().catch(() => {
				if (this.#stopped || attempt !== this.#playbackAttempt || FAILED_TRACK_STATES.has(this.#state.trackState)) {
					return;
				}
				this.#state.trackState = im_v2_const.PlaybackTrackState.paused;
			});
		}
		#moveElementTo(position) {
			const {
				duration
			} = this.#mediaElement;
			this.#mediaElement.currentTime = Number.isFinite(duration) ? Math.min(position, duration - END_SEEK_OFFSET) : position;
		}
		#resetProgress() {
			this.#state.position = 0;
			this.#state.pauseReason = null;
		}
		#onDurationChange = () => {
			if (!this.#snapshot.value || !Number.isFinite(this.#mediaElement.duration)) {
				return;
			}
			this.#snapshot.value.duration = this.#mediaElement.duration;
		};
		#onTimeUpdate = () => {
			if (!this.#snapshot.value) {
				return;
			}
			this.#state.position = this.#mediaElement.currentTime;
		};
		#onPlaying = () => {
			if (this.#stopped) {
				return;
			}
			this.#state.trackState = im_v2_const.PlaybackTrackState.playing;
			if (this.#snapshot.value) {
				im_v2_lib_analytics.Analytics.getInstance().player.onPlay(this.#snapshot.value.fileId);
			}
		};
		#onPause = () => {
			if (this.#state.trackState !== im_v2_const.PlaybackTrackState.playing) {
				return;
			}
			this.#state.trackState = im_v2_const.PlaybackTrackState.paused;
			if (this.#snapshot.value) {
				im_v2_lib_analytics.Analytics.getInstance().player.onPause(this.#snapshot.value.fileId);
			}
		};
		#onEnded = () => {
			if (this.#stopped || !this.#snapshot.value) {
				return;
			}
			this.#playedToEnd = true;
			this.#state.trackState = im_v2_const.PlaybackTrackState.paused;
			main_core_events.EventEmitter.emit(im_v2_const.EventType.playback.onTrackEnded, {
				messageId: this.#snapshot.value.messageId,
				fileId: this.#snapshot.value.fileId,
				scope: this.#snapshot.value.scope
			});
		};
		#onError = () => {
			if (this.#stopped || !this.#snapshot.value) {
				return;
			}
			this.#state.trackState = FORMAT_ERROR_CODES.has(this.#mediaElement.error?.code) ? im_v2_const.PlaybackTrackState.unsupportedFormat : im_v2_const.PlaybackTrackState.loadingError;
			main_core_events.EventEmitter.emit(im_v2_const.EventType.playback.onTrackFailed, {
				messageId: this.#snapshot.value.messageId,
				fileId: this.#snapshot.value.fileId,
				scope: this.#snapshot.value.scope,
				trackState: this.#state.trackState
			});
		};

		// a switch made anywhere - the bar, a voice message, a video note - reaches the record that is
		// playing right now, not only the one started after it
		#onRateChange = event => {
			const {
				rate
			} = event.getData();
			this.#state.rate = rate;
			this.#mediaElement.playbackRate = rate;
		};
		#onExternalPlayerStart = () => {
			if (!this.canResume()) {
				return;
			}
			this.stop(im_v2_const.PlaybackTrackState.paused);
		};
		#onMessageDeleted = event => {
			this.handleMessageDeleted(event.getData().messageId);
		};
		#onMessengerClose = () => {
			this.close();
		};
		#onOtherTabStart = () => {
			this.pause(PlaybackPauseReason.otherTab);
		};
	}

	const PlaybackQueuePhase = {
		idle: 'idle',
		active: 'active',
		awaitingPortion: 'awaitingPortion',
		stopped: 'stopped'
	};
	const PlaybackQueueStopReason = {
		endOfHistory: 'endOfHistory',
		portionFailed: 'portionFailed',
		anchorNotFound: 'anchorNotFound',
		decodeLimit: 'decodeLimit',
		closed: 'closed',
		deleted: 'deleted',
		accessLost: 'accessLost'
	};

	const PORTION_SIZE = 50;
	const ANCHOR_NOT_FOUND_CODE = 'FILE_ANCHOR_NOT_FOUND';
	const recordOf = ({
		messageId,
		fileId,
		chatId,
		authorId
	}) => {
		return {
			messageId,
			fileId,
			chatId,
			authorId
		};
	};
	class PlaybackRecordProvider {
		#queue;
		#generation = 0;
		#chatId = 0;
		#anchor = null;
		#cursor = null;
		#inFlight = false;
		#exhausted = false;
		constructor(queue) {
			this.#queue = queue;
		}
		reset(chatId = 0, anchor = null) {
			this.#generation += 1;
			this.#chatId = chatId;
			this.#anchor = anchor;
			this.#cursor = null;
			this.#inFlight = false;
			this.#exhausted = false;
		}
		request() {
			if (this.#inFlight) {
				return;
			}
			this.#inFlight = true;
			// a reset lets the next request leave while this one is still on the way
			const requestGeneration = this.#generation;
			im_v2_application_core.Core.getRestClient().callMethod(im_v2_const.RestMethod.imChatFileGet, this.#getQueryParams()).then(result => this.#onAnswer(result, requestGeneration)).catch(result => this.#onFailure(result, requestGeneration));
		}
		isInFlight() {
			return this.#inFlight;
		}
		isExhausted() {
			return this.#exhausted;
		}
		#getQueryParams() {
			const params = {
				CHAT_ID: this.#chatId,
				GROUP: im_v2_const.SidebarFileGroups.audio,
				ORDER: {
					DATE_CREATE: 'ASC'
				},
				LIMIT: PORTION_SIZE
			};
			if (this.#cursor) {
				// the date goes back to the server as it came
				params.LAST_ID = this.#cursor.id;
				params.LAST_DATE = this.#cursor.dateCreate;
			} else {
				params.ANCHOR_MESSAGE_ID = this.#anchor.messageId;
				params.ANCHOR_FILE_ID = this.#anchor.fileId;
			}
			return params;
		}
		async #onAnswer(result, requestGeneration) {
			if (requestGeneration !== this.#generation) {
				return;
			}
			const {
				list,
				files,
				users
			} = result.data();
			await Promise.all([im_v2_application_core.Core.getStore().dispatch('files/set', files), new im_v2_lib_user.UserManager().setUsersToModel(users)]);
			if (requestGeneration !== this.#generation) {
				return;
			}
			this.#inFlight = false;
			// a portion cut short by the tariff is not the end: only an empty one is
			this.#exhausted = list.length === 0;
			if (!this.#exhausted) {
				const {
					id,
					dateCreate
				} = list.at(-1);
				this.#cursor = {
					id,
					dateCreate
				};
			}
			this.#queue.onPortion(list.map(item => recordOf(item)));
		}
		#onFailure(result, requestGeneration) {
			if (requestGeneration !== this.#generation) {
				return;
			}
			this.#inFlight = false;
			const code = result?.error?.()?.ex?.error;
			this.#queue.onPortionFailed(code === ANCHOR_NOT_FOUND_CODE ? PlaybackQueueStopReason.anchorNotFound : PlaybackQueueStopReason.portionFailed);
		}
	}

	const DECODE_FAILURE_LIMIT = 3;
	const addressOf = ({
		messageId,
		fileId
	}) => {
		return {
			messageId,
			fileId
		};
	};

	// the audio group of the server holds audio files and video notes
	const isAudioGroupFile = file => {
		return file.type === im_v2_const.FileType.audio || file.isVideoNote;
	};
	class PlaybackQueue {
		#state;
		#provider;
		#records = [];
		#keys = new Set();
		#pendingNew = [];
		#position = 0;
		#chatId = 0;
		#dialogId = '';
		#scope = '';
		#decodeFailed = new Set();
		#decodeFailures = 0;
		#lastPlayedIndex = null;
		#startedByQueue = false;
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}
		static getInstanceIfCreated() {
			return this.instance;
		}
		constructor() {
			this.#state = ui_vue3.reactive({
				phase: PlaybackQueuePhase.idle,
				stopReason: null
			});
			this.#provider = new PlaybackRecordProvider(this);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.playback.onServiceStart, this.#onServiceStart);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.playback.onTrackEnded, this.#onTrackEnded);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.playback.onTrackFailed, this.#onTrackFailed);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.playback.onServiceClose, this.#onServiceClose);
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.dialog.onMessageDeleted, this.#onMessageDeleted);
		}
		start(track) {
			this.#rebuild(track);
			PlaybackService.getInstance().play(track);
		}
		getState() {
			return this.#state;
		}
		handleMessageAdd({
			chatId,
			messageId,
			fileIds
		}) {
			if (this.#state.phase === PlaybackQueuePhase.idle || chatId !== this.#chatId) {
				return;
			}
			const added = this.#newRecordsOf({
				chatId,
				messageId,
				fileIds
			});
			if (added.length === 0) {
				return;
			}

			// a new record must not sound before the older ones of the portions still to come
			if (!this.#provider.isExhausted()) {
				this.#pendingNew.push(...added);
				return;
			}
			this.#appendNew(added);
			if (this.#state.phase === PlaybackQueuePhase.stopped && this.#state.stopReason === PlaybackQueueStopReason.endOfHistory) {
				this.#cueNext();
			}
		}
		handleMessageDeleted(messageId) {
			this.#dropDeleted(record => String(record.messageId) === String(messageId));
		}
		handleFileDeleted(fileId) {
			this.#dropDeleted(record => String(record.fileId) === String(fileId));
		}
		handleChatAccessLost(dialogId) {
			if (this.#state.phase === PlaybackQueuePhase.idle || dialogId !== this.#dialogId) {
				return;
			}
			this.#destroy(PlaybackQueueStopReason.accessLost);
		}
		onPortion(portionRecords) {
			this.#appendNew(portionRecords);
			// a waiting record the portion has brought keeps its place by date
			this.#pendingNew = this.#pendingNew.filter(record => !this.#keys.has(getRecordKey(record)));
			if (this.#provider.isExhausted()) {
				this.#appendNew(this.#pendingNew);
				this.#pendingNew = [];
			}
			if (this.#state.phase === PlaybackQueuePhase.awaitingPortion) {
				this.#advance();
			}
		}

		// the current record plays on, nothing follows it
		onPortionFailed(reason) {
			this.#stop(reason);
		}
		#rebuild(current) {
			const record = recordOf(current);
			this.#provider.reset(current.chatId, addressOf(current));
			this.#records = [record];
			this.#keys = new Set([getRecordKey(record)]);
			this.#pendingNew = [];
			this.#position = 0;
			this.#chatId = current.chatId;
			this.#dialogId = current.dialogId;
			this.#scope = current.scope;
			this.#decodeFailed = new Set();
			this.#decodeFailures = 0;
			this.#lastPlayedIndex = null;
			this.#startedByQueue = false;
			this.#state.phase = PlaybackQueuePhase.active;
			this.#state.stopReason = null;
		}
		#appendNew(records) {
			records.forEach(record => {
				const key = getRecordKey(record);
				if (this.#keys.has(key)) {
					return;
				}
				this.#keys.add(key);
				this.#records.push(record);
			});
		}
		#newRecordsOf({
			chatId,
			messageId,
			fileIds
		}) {
			return fileIds.map(fileId => this.#getFile({
				fileId
			})).filter(file => Boolean(file) && isAudioGroupFile(file)).map(file => recordOf({
				messageId,
				fileId: file.id,
				chatId,
				authorId: file.authorId
			})).filter(record => !this.#keys.has(getRecordKey(record)));
		}
		#findNextPlayable() {
			return this.#records.findIndex((record, recordIndex) => {
				return recordIndex > this.#position && this.#isPlayable(record);
			});
		}
		#advance() {
			const previous = this.#records[this.#position];
			const index = this.#findNextPlayable();
			if (index === -1) {
				if (this.#provider.isInFlight()) {
					this.#state.phase = PlaybackQueuePhase.awaitingPortion;
				} else if (this.#provider.isExhausted()) {
					this.#stop(PlaybackQueueStopReason.endOfHistory);
				} else {
					this.#state.phase = PlaybackQueuePhase.awaitingPortion;
					this.#provider.request();
				}
				return;
			}
			const next = this.#records[index];
			this.#position = index;
			this.#startedByQueue = true;
			PlaybackService.getInstance().play(buildPlaybackTrack(this.#trackSourceOf(next)));
			main_core_events.EventEmitter.emit(im_v2_const.EventType.playback.onQueueAdvance, {
				previous: addressOf(previous),
				next: addressOf(next),
				scope: this.#scope
			});
		}

		// the new record waits for the play button: after the silent stop the sound never comes back by itself
		#cueNext() {
			const index = this.#findNextPlayable();
			if (index === -1) {
				return;
			}
			this.#position = index;
			this.#startedByQueue = false;
			this.#state.phase = PlaybackQueuePhase.active;
			this.#state.stopReason = null;
			PlaybackService.getInstance().cue(buildPlaybackTrack(this.#trackSourceOf(this.#records[index])));
		}
		#stop(reason) {
			this.#state.phase = PlaybackQueuePhase.stopped;
			this.#state.stopReason = reason;
		}

		// the silent stop on the last record played to the end, as if the failed ones were never there
		#stopOnDecodeLimit() {
			this.#position = this.#lastPlayedIndex;
			this.#startedByQueue = false;
			PlaybackService.getInstance().cue(buildPlaybackTrack(this.#trackSourceOf(this.#records[this.#position])));
			this.#stop(PlaybackQueueStopReason.decodeLimit);
		}
		#destroy(reason) {
			this.#provider.reset();
			this.#records = [];
			this.#keys = new Set();
			this.#pendingNew = [];
			this.#decodeFailed = new Set();
			this.#state.phase = PlaybackQueuePhase.idle;
			this.#state.stopReason = reason;
		}

		// the current record cannot go on without its message or file, a record still to come is left out
		#dropDeleted(isDeleted) {
			const current = this.#records[this.#position];
			if (current && isDeleted(current)) {
				this.#destroy(PlaybackQueueStopReason.deleted);
				return;
			}
			this.#records = this.#records.filter((record, index) => index <= this.#position || !isDeleted(record));
			this.#pendingNew = this.#pendingNew.filter(record => !isDeleted(record));
		}
		#isCurrent({
			messageId,
			fileId
		}) {
			const current = this.#records[this.#position];
			return Boolean(current) && String(current.messageId) === String(messageId) && String(current.fileId) === String(fileId);
		}
		#isPlayable(record) {
			return this.#getFile(record)?.status === im_v2_const.FileStatus.done && !this.#decodeFailed.has(getRecordKey(record));
		}
		#trackSourceOf(record) {
			const file = this.#getFile(record);
			return {
				file,
				src: getRecordSource(file),
				messageId: record.messageId,
				scope: this.#scope,
				dialogId: this.#dialogId,
				authorId: record.authorId,
				waveformIndex: null
			};
		}
		#getFile({
			fileId
		}) {
			return im_v2_application_core.Core.getStore().getters['files/get'](fileId);
		}
		#onServiceStart = event => {
			if (this.#state.phase === PlaybackQueuePhase.idle) {
				return;
			}
			const snapshot = PlaybackService.getInstance().getSnapshot();
			if (!this.#isCurrent(event.getData()) || snapshot.scope !== this.#scope) {
				this.#rebuild(snapshot);
			} else if (this.#state.phase !== PlaybackQueuePhase.active) {
				// failures in a row may span the wait for a portion, only the way out of the silent stop resets them
				if (this.#state.phase === PlaybackQueuePhase.stopped) {
					this.#decodeFailures = 0;
				}
				this.#state.phase = PlaybackQueuePhase.active;
				this.#state.stopReason = null;
			}
			if (this.#position === this.#records.length - 1) {
				this.#provider.request();
			}
		};
		#onTrackEnded = event => {
			if (this.#state.phase !== PlaybackQueuePhase.active || !this.#isCurrent(event.getData())) {
				return;
			}
			this.#decodeFailures = 0;
			this.#lastPlayedIndex = this.#position;
			this.#advance();
		};

		// a record started by hand keeps its failure on the bar; a network one keeps the retry of the bar
		#onTrackFailed = event => {
			const {
				trackState,
				...address
			} = event.getData();
			if (this.#state.phase !== PlaybackQueuePhase.active || !this.#isCurrent(address) || !this.#startedByQueue || trackState !== im_v2_const.PlaybackTrackState.unsupportedFormat) {
				return;
			}
			this.#decodeFailed.add(getRecordKey(address));
			this.#decodeFailures += 1;
			if (this.#decodeFailures < DECODE_FAILURE_LIMIT) {
				this.#advance();
				return;
			}
			this.#stopOnDecodeLimit();
		};
		#onServiceClose = () => {
			this.#destroy(PlaybackQueueStopReason.closed);
		};
		#onMessageDeleted = event => {
			this.handleMessageDeleted(event.getData().messageId);
		};
	}

	exports.CallPriority = CallPriority;
	exports.PlaybackPauseReason = PlaybackPauseReason;
	exports.PlaybackQueue = PlaybackQueue;
	exports.PlaybackQueuePhase = PlaybackQueuePhase;
	exports.PlaybackQueueStopReason = PlaybackQueueStopReason;
	exports.PlaybackRate = PlaybackRate;
	exports.PlaybackService = PlaybackService;
	exports.PlaybackSnapshot = PlaybackSnapshot;
	exports.buildPlaybackTrack = buildPlaybackTrack;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Event, BX.Vue3, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Lib);
//# sourceMappingURL=playback.bundle.js.map

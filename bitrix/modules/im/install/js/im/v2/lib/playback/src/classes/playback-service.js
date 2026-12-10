import { Dom, Event, Tag } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { reactive, ref } from 'ui.vue3';

import { AudioPlaybackRate, EventType, FileStatus, PlaybackTrackState } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';

import { PlaybackPauseReason } from '../const/pause-reason';
import { CallPriority } from './call-priority';
import { PlaybackBroadcast } from './playback-broadcast';
import { PlaybackRate } from './playback-rate';
import { getRecordKey, PlaybackSnapshot, type PlaybackTrack, type RecordAddress } from './playback-snapshot';

import '../css/playback.css';

const FORMAT_ERROR_CODES = new Set([
	MediaError.MEDIA_ERR_DECODE,
	MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED,
]);

const LOST_TRACK_STATES = new Set([
	PlaybackTrackState.accessDenied,
	PlaybackTrackState.messageDeleted,
	PlaybackTrackState.fileDeleted,
]);

const UNPLAYABLE_TRACK_STATES = new Set([...LOST_TRACK_STATES, PlaybackTrackState.fileProcessing]);

const FAILED_TRACK_STATES = new Set([PlaybackTrackState.unsupportedFormat, PlaybackTrackState.loadingError]);

// Firefox fails a seek exactly to the duration with a decode error instead of ending the record
const END_SEEK_OFFSET = 0.001;

export type PlaybackState = {
	trackState: $Values<typeof PlaybackTrackState>,
	position: number,
	rate: $Values<typeof AudioPlaybackRate>,
	pauseReason: $Values<typeof PlaybackPauseReason> | null,
};

export class PlaybackService
{
	static instance: PlaybackService;

	#mediaElement: HTMLVideoElement;
	#hiddenContainer: HTMLElement;
	// a message rendered twice (a channel post under open comments, a task chat over the messenger)
	// offers several places, kept in the order of registration
	#places: Map<string, HTMLElement[]> = new Map();
	#broadcast: PlaybackBroadcast;
	#state: PlaybackState;
	#snapshot = ref(null);
	#stopped: boolean = false;
	#playedToEnd: boolean = false;
	#playbackAttempt: number = 0;

	static getInstance(): PlaybackService
	{
		if (!this.instance)
		{
			this.instance = new this();
		}

		return this.instance;
	}

	static getInstanceIfCreated(): ?PlaybackService
	{
		return this.instance;
	}

	constructor()
	{
		this.#state = reactive({
			trackState: PlaybackTrackState.paused,
			position: 0,
			rate: PlaybackRate.get(),
			pauseReason: null,
		});
		this.#mountMediaElement();
		this.#subscribeToElement();
		this.#broadcast = new PlaybackBroadcast(this.#onOtherTabStart);

		EventEmitter.subscribe(EventType.player.rateChange, this.#onRateChange);
		EventEmitter.subscribe(EventType.playback.onExternalPlayerStart, this.#onExternalPlayerStart);
		EventEmitter.subscribe(EventType.dialog.onMessageDeleted, this.#onMessageDeleted);
		EventEmitter.subscribe(EventType.slider.onClose, this.#onMessengerClose);

		CallPriority.create(this);
	}

	play(track: PlaybackTrack): void
	{
		this.#setCurrentRecord(track);

		if (track.status !== FileStatus.done)
		{
			this.#stopped = true;
			this.#state.trackState = PlaybackTrackState.fileProcessing;
			this.#releaseSource();

			return;
		}

		this.#state.trackState = PlaybackTrackState.loading;

		this.#mediaElement.src = track.src;
		this.#mediaElement.currentTime = 0;
		this.#startPlayback();
	}

	// makes the record current without a sound, so the play button of the bar starts it from the beginning
	cue(track: PlaybackTrack): void
	{
		this.#setCurrentRecord(track);

		this.#stopped = true;
		this.#state.trackState = PlaybackTrackState.paused;

		this.#mediaElement.src = track.src;
		this.#mediaElement.currentTime = 0;
	}

	resume(): void
	{
		this.#placeElement();

		if (this.#hasNothingToPlay())
		{
			return;
		}

		const isRetryAfterFailure = this.#state.trackState !== PlaybackTrackState.paused;

		this.#state.pauseReason = null;
		this.#moveElementTo(this.#mediaElement.ended ? 0 : this.#state.position);

		if (isRetryAfterFailure)
		{
			this.#state.trackState = PlaybackTrackState.loading;
		}

		this.#startPlayback();
	}

	pause(reason: $Values<typeof PlaybackPauseReason>): void
	{
		if (!this.#acceptsPauseReason(reason))
		{
			return;
		}

		this.#state.pauseReason = reason;
		this.#mediaElement.pause();
	}

	stop(state: $Values<typeof PlaybackTrackState>): void
	{
		this.#stopped = true;
		this.#mediaElement.pause();
		this.#state.trackState = state;
		this.#state.pauseReason = null;

		if (this.#isTrackLost())
		{
			this.#releaseSource();
		}
	}

	seek(position: number): void
	{
		if (this.#hasNothingToPlay())
		{
			return;
		}

		this.#moveElementTo(position);
		this.#state.position = position;
	}

	// the rate is common to every player of the page, so the write goes through the shared holder and
	// comes back as a broadcast - this service applies it in the same handler as a switch made elsewhere
	setRate(rate: $Values<typeof AudioPlaybackRate>): void
	{
		if (this.#snapshot.value)
		{
			Analytics.getInstance().player.onChangeRate(this.#snapshot.value.chatId, rate);
		}

		PlaybackRate.set(rate);
	}

	close(): void
	{
		this.#stopped = true;
		this.#mediaElement.pause();
		this.#releaseSource();
		this.#placeElement(this.#hiddenContainer);
		this.#snapshot.value = null;
		this.#state.trackState = PlaybackTrackState.paused;
		this.#resetProgress();

		EventEmitter.emit(EventType.playback.onServiceClose, {});
	}

	registerPlace(address: RecordAddress, place: HTMLElement): void
	{
		const key = getRecordKey(address);
		const places = this.#places.get(key) ?? [];

		if (!places.includes(place))
		{
			this.#places.set(key, [...places, place]);
		}

		this.#placeElement();
	}

	unregisterPlace(place: HTMLElement): void
	{
		this.#places.forEach((places, key) => {
			const rest = places.filter((registered) => registered !== place);

			if (rest.length > 0)
			{
				this.#places.set(key, rest);
			}
			else
			{
				this.#places.delete(key);
			}
		});

		this.#placeElement();
	}

	// the position of the snapshot follows timeupdate only, too rarely for a smooth progress ring
	getCurrentTime(): number
	{
		return this.#snapshot.value ? this.#mediaElement.currentTime : 0;
	}

	getState(): PlaybackState
	{
		return this.#state;
	}

	getSnapshot(): ?PlaybackSnapshot
	{
		return this.#snapshot.value;
	}

	isCurrentFile(fileId: string | number): boolean
	{
		const snapshot = this.#snapshot.value;

		return Boolean(snapshot) && String(snapshot.fileId) === String(fileId);
	}

	canResume(): boolean
	{
		return Boolean(this.#snapshot.value) && !this.#hasNothingToPlay();
	}

	handleMessageDeleted(messageId: string | number): void
	{
		if (!this.#isCurrentMessage(messageId))
		{
			return;
		}

		this.stop(PlaybackTrackState.messageDeleted);
	}

	handleFileDeleted(fileId: string | number): void
	{
		if (!this.isCurrentFile(fileId))
		{
			return;
		}

		this.stop(PlaybackTrackState.fileDeleted);
	}

	handleChatAccessLost(dialogId: string): void
	{
		if (this.#snapshot.value?.dialogId !== dialogId)
		{
			return;
		}

		this.stop(PlaybackTrackState.accessDenied);
	}

	handleCallFinished(wasConnected: boolean): void
	{
		if (this.#state.pauseReason !== PlaybackPauseReason.incomingCallMissed)
		{
			return;
		}

		if (wasConnected)
		{
			this.#state.pauseReason = PlaybackPauseReason.incomingCallAnswered;

			return;
		}

		this.resume();
	}

	#isTrackLost(): boolean
	{
		return LOST_TRACK_STATES.has(this.#state.trackState);
	}

	#hasNothingToPlay(): boolean
	{
		return UNPLAYABLE_TRACK_STATES.has(this.#state.trackState);
	}

	#releaseSource(): void
	{
		this.#mediaElement.removeAttribute('src');
		this.#mediaElement.load();
	}

	#acceptsPauseReason(reason: $Values<typeof PlaybackPauseReason>): boolean
	{
		if (!this.#snapshot.value || this.#stopped || this.#playedToEnd)
		{
			return false;
		}

		const currentReason = this.#state.pauseReason;

		return currentReason === null
			|| reason === PlaybackPauseReason.manual
			|| currentReason === PlaybackPauseReason.incomingCallMissed;
	}

	#isCurrentMessage(messageId: string | number): boolean
	{
		const snapshot = this.#snapshot.value;

		return Boolean(snapshot) && String(snapshot.messageId) === String(messageId);
	}

	#mountMediaElement(): void
	{
		// Firefox puts a media element without controls into the Tab order, the players around it are the controls
		this.#mediaElement = Tag.render`
			<video
				class="bx-im-playback__source"
				preload="auto"
				playsinline
				disablepictureinpicture
				tabindex="-1"
			></video>
		`;
		this.#hiddenContainer = Tag.render`<div class="bx-im-playback__container" aria-hidden="true"></div>`;

		Dom.append(this.#mediaElement, this.#hiddenContainer);
		Dom.append(this.#hiddenContainer, document.body);
	}

	// A layer underneath is marked inert, so the place outside of it is the visible one. Places outside
	// of any inert layer belong to apps stacked over each other: the one registered last is on top.
	#targetOfCurrentRecord(): HTMLElement
	{
		const snapshot = this.#snapshot.value;
		if (!snapshot)
		{
			return this.#hiddenContainer;
		}

		const registeredPlaces = this.#places.get(getRecordKey(snapshot)) ?? [];
		const places = registeredPlaces.filter((place) => place.isConnected);
		const topPlaces = places.filter((place) => place.closest('[inert]') === null);

		return topPlaces.at(-1) ?? places.at(-1) ?? this.#hiddenContainer;
	}

	// The element is moved by a single insertion: taken out of the document even for a moment, it would
	// be paused by the browser. A place may leave the document before its unregisterPlace (a closed slider
	// drops its content first), then the element is detached and goes straight to the remaining place.
	#placeElement(target: HTMLElement = this.#targetOfCurrentRecord()): void
	{
		if (this.#mediaElement.parentNode === target || !target.isConnected)
		{
			return;
		}

		Dom.append(this.#mediaElement, target);
	}

	#subscribeToElement(): void
	{
		const handlerByEvent = {
			loadedmetadata: this.#onDurationChange,
			durationchange: this.#onDurationChange,
			timeupdate: this.#onTimeUpdate,
			playing: this.#onPlaying,
			pause: this.#onPause,
			ended: this.#onEnded,
			error: this.#onError,
		};

		Object.entries(handlerByEvent).forEach(([eventName, handler]) => {
			Event.bind(this.#mediaElement, eventName, handler);
		});
	}

	#setCurrentRecord(track: PlaybackTrack): void
	{
		this.#snapshot.value = new PlaybackSnapshot(track);
		this.#placeElement();
		this.#resetProgress();
	}

	#startPlayback(): void
	{
		this.#stopped = false;
		this.#playedToEnd = false;
		this.#playbackAttempt += 1;

		const attempt = this.#playbackAttempt;

		if (this.#snapshot.value)
		{
			const { messageId, fileId } = this.#snapshot.value;
			EventEmitter.emit(EventType.playback.onServiceStart, { messageId, fileId });
			this.#broadcast.announceStart({ messageId, fileId });
		}

		this.#mediaElement.playbackRate = this.#state.rate;
		// a failed source fires error before it rejects the promise, and the error may have started another record
		this.#mediaElement.play().catch(() => {
			if (
				this.#stopped
				|| attempt !== this.#playbackAttempt
				|| FAILED_TRACK_STATES.has(this.#state.trackState)
			)
			{
				return;
			}

			this.#state.trackState = PlaybackTrackState.paused;
		});
	}

	#moveElementTo(position: number): void
	{
		const { duration } = this.#mediaElement;

		this.#mediaElement.currentTime = Number.isFinite(duration)
			? Math.min(position, duration - END_SEEK_OFFSET)
			: position;
	}

	#resetProgress(): void
	{
		this.#state.position = 0;
		this.#state.pauseReason = null;
	}

	#onDurationChange = (): void => {
		if (!this.#snapshot.value || !Number.isFinite(this.#mediaElement.duration))
		{
			return;
		}

		this.#snapshot.value.duration = this.#mediaElement.duration;
	};

	#onTimeUpdate = (): void => {
		if (!this.#snapshot.value)
		{
			return;
		}

		this.#state.position = this.#mediaElement.currentTime;
	};

	#onPlaying = (): void => {
		if (this.#stopped)
		{
			return;
		}

		this.#state.trackState = PlaybackTrackState.playing;

		if (this.#snapshot.value)
		{
			Analytics.getInstance().player.onPlay(this.#snapshot.value.fileId);
		}
	};

	#onPause = (): void => {
		if (this.#state.trackState !== PlaybackTrackState.playing)
		{
			return;
		}

		this.#state.trackState = PlaybackTrackState.paused;

		if (this.#snapshot.value)
		{
			Analytics.getInstance().player.onPause(this.#snapshot.value.fileId);
		}
	};

	#onEnded = (): void => {
		if (this.#stopped || !this.#snapshot.value)
		{
			return;
		}

		this.#playedToEnd = true;
		this.#state.trackState = PlaybackTrackState.paused;

		EventEmitter.emit(EventType.playback.onTrackEnded, {
			messageId: this.#snapshot.value.messageId,
			fileId: this.#snapshot.value.fileId,
			scope: this.#snapshot.value.scope,
		});
	};

	#onError = (): void => {
		if (this.#stopped || !this.#snapshot.value)
		{
			return;
		}

		this.#state.trackState = FORMAT_ERROR_CODES.has(this.#mediaElement.error?.code)
			? PlaybackTrackState.unsupportedFormat
			: PlaybackTrackState.loadingError;

		EventEmitter.emit(EventType.playback.onTrackFailed, {
			messageId: this.#snapshot.value.messageId,
			fileId: this.#snapshot.value.fileId,
			scope: this.#snapshot.value.scope,
			trackState: this.#state.trackState,
		});
	};

	// a switch made anywhere - the bar, a voice message, a video note - reaches the record that is
	// playing right now, not only the one started after it
	#onRateChange = (event: BaseEvent<{ rate: $Values<typeof AudioPlaybackRate> }>): void => {
		const { rate } = event.getData();

		this.#state.rate = rate;
		this.#mediaElement.playbackRate = rate;
	};

	#onExternalPlayerStart = (): void => {
		if (!this.canResume())
		{
			return;
		}

		this.stop(PlaybackTrackState.paused);
	};

	#onMessageDeleted = (event: BaseEvent<{ messageId: string | number }>): void => {
		this.handleMessageDeleted(event.getData().messageId);
	};

	#onMessengerClose = (): void => {
		this.close();
	};

	#onOtherTabStart = (): void => {
		this.pause(PlaybackPauseReason.otherTab);
	};
}

import { EventEmitter, type BaseEvent } from 'main.core.events';
import { reactive } from 'ui.vue3';

import { Core } from 'im.v2.application.core';
import { EventType, FileStatus, FileType, PlaybackTrackState } from 'im.v2.const';
import { type ImModelFile } from 'im.v2.model';

import { PlaybackQueuePhase, PlaybackQueueStopReason } from '../const/queue';
import { PlaybackRecordProvider, recordOf, type PlaybackRecord } from './playback-record-provider';
import { PlaybackService } from './playback-service';
import {
	buildPlaybackTrack,
	getRecordSource,
	getRecordKey,
	type PlaybackSnapshot,
	type PlaybackTrack,
	type RecordAddress,
	type TrackSource,
} from './playback-snapshot';

export type PlaybackQueueState = {
	phase: string,
	stopReason: string | null,
};

type TrackFailure = RecordAddress & {
	scope: string,
	trackState: string,
};

type AddedMessage = {
	chatId: number,
	messageId: number,
	fileIds: Array<number | string>,
};

const DECODE_FAILURE_LIMIT = 3;

const addressOf = ({ messageId, fileId }: RecordAddress): RecordAddress => {
	return { messageId, fileId };
};

// the audio group of the server holds audio files and video notes
const isAudioGroupFile = (file: ImModelFile): boolean => {
	return file.type === FileType.audio || file.isVideoNote;
};

export class PlaybackQueue
{
	static instance: PlaybackQueue;

	#state: PlaybackQueueState;
	#provider: PlaybackRecordProvider;
	#records: PlaybackRecord[] = [];
	#keys: Set<string> = new Set();
	#pendingNew: PlaybackRecord[] = [];
	#position: number = 0;
	#chatId: number = 0;
	#dialogId: string = '';
	#scope: string = '';
	#decodeFailed: Set<string> = new Set();
	#decodeFailures: number = 0;
	#lastPlayedIndex: number | null = null;
	#startedByQueue: boolean = false;

	static getInstance(): PlaybackQueue
	{
		if (!this.instance)
		{
			this.instance = new this();
		}

		return this.instance;
	}

	static getInstanceIfCreated(): ?PlaybackQueue
	{
		return this.instance;
	}

	constructor()
	{
		this.#state = reactive({
			phase: PlaybackQueuePhase.idle,
			stopReason: null,
		});
		this.#provider = new PlaybackRecordProvider(this);

		EventEmitter.subscribe(EventType.playback.onServiceStart, this.#onServiceStart);
		EventEmitter.subscribe(EventType.playback.onTrackEnded, this.#onTrackEnded);
		EventEmitter.subscribe(EventType.playback.onTrackFailed, this.#onTrackFailed);
		EventEmitter.subscribe(EventType.playback.onServiceClose, this.#onServiceClose);
		EventEmitter.subscribe(EventType.dialog.onMessageDeleted, this.#onMessageDeleted);
	}

	start(track: PlaybackTrack): void
	{
		this.#rebuild(track);
		PlaybackService.getInstance().play(track);
	}

	getState(): PlaybackQueueState
	{
		return this.#state;
	}

	handleMessageAdd({ chatId, messageId, fileIds }: AddedMessage): void
	{
		if (this.#state.phase === PlaybackQueuePhase.idle || chatId !== this.#chatId)
		{
			return;
		}

		const added = this.#newRecordsOf({ chatId, messageId, fileIds });
		if (added.length === 0)
		{
			return;
		}

		// a new record must not sound before the older ones of the portions still to come
		if (!this.#provider.isExhausted())
		{
			this.#pendingNew.push(...added);

			return;
		}

		this.#appendNew(added);

		if (
			this.#state.phase === PlaybackQueuePhase.stopped
			&& this.#state.stopReason === PlaybackQueueStopReason.endOfHistory
		)
		{
			this.#cueNext();
		}
	}

	handleMessageDeleted(messageId: string | number): void
	{
		this.#dropDeleted((record) => String(record.messageId) === String(messageId));
	}

	handleFileDeleted(fileId: string | number): void
	{
		this.#dropDeleted((record) => String(record.fileId) === String(fileId));
	}

	handleChatAccessLost(dialogId: string): void
	{
		if (this.#state.phase === PlaybackQueuePhase.idle || dialogId !== this.#dialogId)
		{
			return;
		}

		this.#destroy(PlaybackQueueStopReason.accessLost);
	}

	onPortion(portionRecords: PlaybackRecord[]): void
	{
		this.#appendNew(portionRecords);
		// a waiting record the portion has brought keeps its place by date
		this.#pendingNew = this.#pendingNew.filter((record) => !this.#keys.has(getRecordKey(record)));

		if (this.#provider.isExhausted())
		{
			this.#appendNew(this.#pendingNew);
			this.#pendingNew = [];
		}

		if (this.#state.phase === PlaybackQueuePhase.awaitingPortion)
		{
			this.#advance();
		}
	}

	// the current record plays on, nothing follows it
	onPortionFailed(reason: string): void
	{
		this.#stop(reason);
	}

	#rebuild(current: PlaybackTrack | PlaybackSnapshot): void
	{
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

	#appendNew(records: PlaybackRecord[]): void
	{
		records.forEach((record) => {
			const key = getRecordKey(record);
			if (this.#keys.has(key))
			{
				return;
			}

			this.#keys.add(key);
			this.#records.push(record);
		});
	}

	#newRecordsOf({ chatId, messageId, fileIds }: AddedMessage): PlaybackRecord[]
	{
		return fileIds
			.map((fileId) => this.#getFile({ fileId }))
			.filter((file) => Boolean(file) && isAudioGroupFile(file))
			.map((file) => recordOf({ messageId, fileId: file.id, chatId, authorId: file.authorId }))
			.filter((record) => !this.#keys.has(getRecordKey(record)))
		;
	}

	#findNextPlayable(): number
	{
		return this.#records.findIndex((record, recordIndex) => {
			return recordIndex > this.#position && this.#isPlayable(record);
		});
	}

	#advance(): void
	{
		const previous = this.#records[this.#position];
		const index = this.#findNextPlayable();

		if (index === -1)
		{
			if (this.#provider.isInFlight())
			{
				this.#state.phase = PlaybackQueuePhase.awaitingPortion;
			}
			else if (this.#provider.isExhausted())
			{
				this.#stop(PlaybackQueueStopReason.endOfHistory);
			}
			else
			{
				this.#state.phase = PlaybackQueuePhase.awaitingPortion;
				this.#provider.request();
			}

			return;
		}

		const next = this.#records[index];

		this.#position = index;
		this.#startedByQueue = true;
		PlaybackService.getInstance().play(buildPlaybackTrack(this.#trackSourceOf(next)));

		EventEmitter.emit(EventType.playback.onQueueAdvance, {
			previous: addressOf(previous),
			next: addressOf(next),
			scope: this.#scope,
		});
	}

	// the new record waits for the play button: after the silent stop the sound never comes back by itself
	#cueNext(): void
	{
		const index = this.#findNextPlayable();
		if (index === -1)
		{
			return;
		}

		this.#position = index;
		this.#startedByQueue = false;
		this.#state.phase = PlaybackQueuePhase.active;
		this.#state.stopReason = null;
		PlaybackService.getInstance().cue(buildPlaybackTrack(this.#trackSourceOf(this.#records[index])));
	}

	#stop(reason: string): void
	{
		this.#state.phase = PlaybackQueuePhase.stopped;
		this.#state.stopReason = reason;
	}

	// the silent stop on the last record played to the end, as if the failed ones were never there
	#stopOnDecodeLimit(): void
	{
		this.#position = this.#lastPlayedIndex;
		this.#startedByQueue = false;
		PlaybackService.getInstance().cue(buildPlaybackTrack(this.#trackSourceOf(this.#records[this.#position])));
		this.#stop(PlaybackQueueStopReason.decodeLimit);
	}

	#destroy(reason: string): void
	{
		this.#provider.reset();
		this.#records = [];
		this.#keys = new Set();
		this.#pendingNew = [];
		this.#decodeFailed = new Set();
		this.#state.phase = PlaybackQueuePhase.idle;
		this.#state.stopReason = reason;
	}

	// the current record cannot go on without its message or file, a record still to come is left out
	#dropDeleted(isDeleted: (record: PlaybackRecord) => boolean): void
	{
		const current = this.#records[this.#position];
		if (current && isDeleted(current))
		{
			this.#destroy(PlaybackQueueStopReason.deleted);

			return;
		}

		this.#records = this.#records.filter((record, index) => index <= this.#position || !isDeleted(record));
		this.#pendingNew = this.#pendingNew.filter((record) => !isDeleted(record));
	}

	#isCurrent({ messageId, fileId }: RecordAddress): boolean
	{
		const current = this.#records[this.#position];

		return Boolean(current)
			&& String(current.messageId) === String(messageId)
			&& String(current.fileId) === String(fileId)
		;
	}

	#isPlayable(record: PlaybackRecord): boolean
	{
		return this.#getFile(record)?.status === FileStatus.done && !this.#decodeFailed.has(getRecordKey(record));
	}

	#trackSourceOf(record: PlaybackRecord): TrackSource
	{
		const file = this.#getFile(record);

		return {
			file,
			src: getRecordSource(file),
			messageId: record.messageId,
			scope: this.#scope,
			dialogId: this.#dialogId,
			authorId: record.authorId,
			waveformIndex: null,
		};
	}

	#getFile({ fileId }: { fileId: string | number }): ?ImModelFile
	{
		return Core.getStore().getters['files/get'](fileId);
	}

	#onServiceStart = (event: BaseEvent<RecordAddress>): void => {
		if (this.#state.phase === PlaybackQueuePhase.idle)
		{
			return;
		}

		const snapshot = PlaybackService.getInstance().getSnapshot();

		if (!this.#isCurrent(event.getData()) || snapshot.scope !== this.#scope)
		{
			this.#rebuild(snapshot);
		}
		else if (this.#state.phase !== PlaybackQueuePhase.active)
		{
			// failures in a row may span the wait for a portion, only the way out of the silent stop resets them
			if (this.#state.phase === PlaybackQueuePhase.stopped)
			{
				this.#decodeFailures = 0;
			}

			this.#state.phase = PlaybackQueuePhase.active;
			this.#state.stopReason = null;
		}

		if (this.#position === this.#records.length - 1)
		{
			this.#provider.request();
		}
	};

	#onTrackEnded = (event: BaseEvent<RecordAddress>): void => {
		if (this.#state.phase !== PlaybackQueuePhase.active || !this.#isCurrent(event.getData()))
		{
			return;
		}

		this.#decodeFailures = 0;
		this.#lastPlayedIndex = this.#position;
		this.#advance();
	};

	// a record started by hand keeps its failure on the bar; a network one keeps the retry of the bar
	#onTrackFailed = (event: BaseEvent<TrackFailure>): void => {
		const { trackState, ...address } = event.getData();

		if (
			this.#state.phase !== PlaybackQueuePhase.active
			|| !this.#isCurrent(address)
			|| !this.#startedByQueue
			|| trackState !== PlaybackTrackState.unsupportedFormat
		)
		{
			return;
		}

		this.#decodeFailed.add(getRecordKey(address));
		this.#decodeFailures += 1;

		if (this.#decodeFailures < DECODE_FAILURE_LIMIT)
		{
			this.#advance();

			return;
		}

		this.#stopOnDecodeLimit();
	};

	#onServiceClose = (): void => {
		this.#destroy(PlaybackQueueStopReason.closed);
	};

	#onMessageDeleted = (event: BaseEvent<{ messageId: string | number }>): void => {
		this.handleMessageDeleted(event.getData().messageId);
	};
}

import { type BaseEvent, EventEmitter } from 'main.core.events';

import { EventType, PlaylistScope } from 'im.v2.const';
import {
	PlaybackPauseReason,
	PlaybackQueue,
	PlaybackRate,
	PlaybackService,
	type PlaybackSnapshot,
	type PlaybackTrack,
	type RecordAddress,
} from 'im.v2.lib.playback';

import { buildPlaybackView, type PlaybackView } from '../lib/playback-mapping';

type ServicePlaybackViewParams = {
	getAddress: () => RecordAddress,
	getScope: () => string,
	emitter: EventEmitter,
	buildTrack: () => PlaybackTrack,
	scrollIntoView: () => void,
	getPlace?: () => HTMLElement,
};

type QueueAdvanceEvent = BaseEvent<{ previous: RecordAddress, next: RecordAddress, scope: string }>;
type MessageVisibilityEvent = BaseEvent<{ messageId: string | number }>;

export class ServicePlaybackView
{
	#getAddress: () => RecordAddress;
	#getScope: () => string;
	#emitter: EventEmitter;
	#buildTrack: () => PlaybackTrack;
	#scrollIntoView: () => void;
	#getPlace: (() => HTMLElement) | null;
	#service: PlaybackService | null = null;
	#isMessageInView: boolean = false;

	constructor(params: ServicePlaybackViewParams)
	{
		this.#getAddress = params.getAddress;
		this.#getScope = params.getScope;
		this.#emitter = params.emitter;
		this.#buildTrack = params.buildTrack;
		this.#scrollIntoView = params.scrollIntoView;
		this.#getPlace = params.getPlace ?? null;
	}

	// A file forwarded to several messages is a separate record in each of them, so the pair is compared.
	isCurrent(): boolean
	{
		const snapshot = this.#getService().getSnapshot();

		return Boolean(snapshot) && this.#isOwnAddress(snapshot);
	}

	getView(fallbackDuration: number): PlaybackView
	{
		return buildPlaybackView(this.#getService(), this.isCurrent(), fallbackDuration);
	}

	isPlaying(): boolean
	{
		return this.isCurrent() && this.getView(0).isPlaying;
	}

	getSnapshot(): ?PlaybackSnapshot
	{
		return this.#getService().getSnapshot();
	}

	start(): void
	{
		if (this.#getPlace)
		{
			this.registerPlace();
		}

		// whichever surface started the record, it goes on here: the queue walks the same records from both
		if (this.isCurrent() && this.#getService().canResume())
		{
			this.#getService().resume();

			return;
		}

		PlaybackQueue.getInstance().start(this.#buildTrack());
	}

	toggle(): void
	{
		if (this.isPlaying())
		{
			this.#getService().pause(PlaybackPauseReason.manual);

			return;
		}

		this.start();
	}

	ensurePlaying(): void
	{
		if (this.isPlaying())
		{
			return;
		}

		this.start();
	}

	seek(position: number): void
	{
		if (!this.isCurrent())
		{
			this.start();
		}

		this.#getService().seek(position);
	}

	changeRate(): void
	{
		const { rate } = this.#getService().getState();

		this.#getService().setRate(PlaybackRate.getNext(rate));
	}

	registerPlace(): void
	{
		this.#getService().registerPlace(this.#getAddress(), this.#getPlace());
	}

	unregisterPlace(): void
	{
		this.#getService().unregisterPlace(this.#getPlace());
	}

	getCurrentTime(): number
	{
		return this.#getService().getCurrentTime();
	}

	attach(): void
	{
		EventEmitter.subscribe(EventType.playback.onQueueAdvance, this.#onQueueAdvance);
		if (this.#isMessageListView())
		{
			this.#emitter.subscribe(EventType.dialog.onMessageIsVisible, this.#onMessageIsVisible);
			this.#emitter.subscribe(EventType.dialog.onMessageIsNotVisible, this.#onMessageIsNotVisible);
			this.#emitter.subscribe(EventType.player.scrollToRecord, this.#onScrollToRecord);
		}
	}

	detach(): void
	{
		EventEmitter.unsubscribe(EventType.playback.onQueueAdvance, this.#onQueueAdvance);
		if (this.#isMessageListView())
		{
			this.#emitter.unsubscribe(EventType.dialog.onMessageIsVisible, this.#onMessageIsVisible);
			this.#emitter.unsubscribe(EventType.dialog.onMessageIsNotVisible, this.#onMessageIsNotVisible);
			this.#emitter.unsubscribe(EventType.player.scrollToRecord, this.#onScrollToRecord);
		}
	}

	#getService(): PlaybackService
	{
		if (!this.#service)
		{
			this.#service = PlaybackService.getInstance();
		}

		return this.#service;
	}

	#isMessageListView(): boolean
	{
		return this.#getScope() === PlaylistScope.chat;
	}

	#isOwnMessage(messageId: string | number): boolean
	{
		return String(messageId) === String(this.#getAddress().messageId);
	}

	#isOwnAddress({ messageId, fileId }: RecordAddress): boolean
	{
		return this.#isOwnMessage(messageId) && String(fileId) === String(this.#getAddress().fileId);
	}

	#onQueueAdvance = (event: QueueAdvanceEvent): void => {
		const { previous, next, scope } = event.getData();

		if (this.#isMessageListView())
		{
			if (this.#isMessageInView && this.#isOwnAddress(previous))
			{
				this.#emitter.emit(EventType.player.scrollToRecord, next);
			}

			return;
		}

		// a panel row has no source of visibility, so the panel scrolls to the next row itself
		if (scope === PlaylistScope.sidebar && this.#isOwnAddress(next))
		{
			this.#scrollIntoView();
		}
	};

	#onMessageIsVisible = (event: MessageVisibilityEvent): void => {
		if (this.#isOwnMessage(event.getData().messageId))
		{
			this.#isMessageInView = true;
		}
	};

	#onMessageIsNotVisible = (event: MessageVisibilityEvent): void => {
		if (this.#isOwnMessage(event.getData().messageId))
		{
			this.#isMessageInView = false;
		}
	};

	#onScrollToRecord = (event: BaseEvent<RecordAddress>): void => {
		if (this.#isOwnAddress(event.getData()))
		{
			this.#scrollIntoView();
		}
	};
}

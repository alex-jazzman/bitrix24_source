// How long a field waits for the first version of its block.
export const TIMEOUT_MS = 300_000;

export type ChatEvent = {
	message: Object,
	files: Object | Array<Object>,
};

// The chat of one field and, once the first version stands, of its block.
export class Session
{
	uploadToken: string;
	text: string;
	chatId: number = 0;
	launchToken: string = '';
	fileIds: Set<number> = new Set();
	lastMessageId: number = 0;
	applied: boolean = false;
	// Where the block the chat leads stands, kept through the changes of the article.
	blockPos: number | null = null;
	sawHeader: boolean = false;
	closed: boolean = false;
	busy: boolean = false;
	// While the chat is caught up after a reconnect, the events heard live wait with it in one queue, until
	// the tail is read through: a failed read keeps them waiting and is taken up again where it stopped.
	catchingUp: boolean = false;
	readingTail: boolean = false;
	tailCursor: number = 0;
	// A tail still unread is asked again by itself, at longer and longer pauses.
	failedReads: number = 0;
	retryTimer: ?number = null;
	// An adopt that failed on the way, not refused by the server: its message is asked again before the next ones.
	failedAdopts: number = 0;
	adoptRetryTimer: ?number = null;
	catchUpAgain: boolean = false;
	// The wait for the first version is over: what is already heard is still put, the tail is not waited for.
	expired: boolean = false;
	// The field is given back after the time is out, but the chat is still listened to while the field stands:
	// a late HTML of the bot is put all the same, a new request of the field takes over.
	lapsed: boolean = false;
	// The last message heard by the time was out: only what came up to it skips the wait for the tail.
	expiredUpTo: number = 0;
	// The pull came back before the launch told the chat: it is caught up once it is known.
	reconnectedUnbound: boolean = false;
	#queue: Array<ChatEvent> = [];
	#timer: ?number = null;

	constructor(uploadToken: string, text: string)
	{
		this.uploadToken = uploadToken;
		this.text = text;
	}

	bind(chatId: number, launchToken: string): void
	{
		this.chatId = chatId;
		this.launchToken = launchToken;
	}

	startTimer(onTimeout: () => void): void
	{
		this.#timer = setTimeout(onTimeout, TIMEOUT_MS);
	}

	stopTimer(): void
	{
		clearTimeout(this.#timer);
		this.#timer = null;
	}

	// The same message heard live, early and in the tail is taken once.
	push(event: ChatEvent): void
	{
		const id = Number(event.message?.id) || 0;
		if (id > 0 && this.#queue.some((queued) => Number(queued.message?.id) === id))
		{
			return;
		}

		this.#queue.push(event);
		this.#queue.sort((a, b) => (Number(a.message?.id) || 0) - (Number(b.message?.id) || 0));
	}

	takeNext(): ?ChatEvent
	{
		return this.#queue.shift() ?? null;
	}

	hasQueued(): boolean
	{
		return this.#queue.length > 0;
	}

	lastQueuedId(): number
	{
		return Number(this.#queue[this.#queue.length - 1]?.message?.id) || 0;
	}

	nextQueuedId(): number
	{
		return Number(this.#queue[0]?.message?.id) || 0;
	}

	setBusy(busy: boolean): void
	{
		this.busy = busy;
	}

	advance(messageId: number): void
	{
		this.lastMessageId = Math.max(this.lastMessageId, messageId);
	}

	noteHeader(): void
	{
		this.sawHeader = true;
	}

	addVersion(fileId: number): void
	{
		this.fileIds.add(fileId);
		if (!this.applied)
		{
			this.applied = true;
			this.stopTimer();
		}
	}

	close(): void
	{
		this.closed = true;
		this.#queue = [];
		this.stopTimer();
		clearTimeout(this.retryTimer);
		this.retryTimer = null;
		clearTimeout(this.adoptRetryTimer);
		this.adoptRetryTimer = null;
	}
}

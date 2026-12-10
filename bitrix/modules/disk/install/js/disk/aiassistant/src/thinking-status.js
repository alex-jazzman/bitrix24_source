// The dialog status never shows the typing of the BitrixGPT bot, and the bot types for 60 seconds at most,
// so the badge is a record of its own, under an id that no user and no bot has.
const THINKING_RECORD_ID = 'disk-file-chat-thinking';
const THINKING_PHRASE_CODE = 'DISK_AIASSISTANT_FILE_CHAT_THINKING';
const WRITING_ACTION = 'writing';
// The progress lines of the assistant come from the system and are not its answer.
const SYSTEM_AUTHOR_ID = 0;
// The messenger gives up the BitrixGPT reasoning of a question this old: no answer is coming anymore.
const DEFAULT_STALE_AFTER_MS = 15 * 60 * 1000;

/**
 * "BitrixGPT is thinking" in the status line of one dialog, from the moment the latest question
 * lands in the store until the assistant answers it or the question fails to be sent.
 */
export class FileChatThinkingStatus
{
	// Questions the assistant has already reacted to, by the moment and the text: the store gives
	// a question a new id once the server confirms it, and both of these stay.
	#answeredQuestions: Set<string> = new Set();
	#dialogId: ?string = null;
	#shownDialogId: ?string = null;
	#staleAfter: number;
	#staleTimer: ?number = null;
	#store: Object;
	#unwatch: ?Function = null;
	#userId: number;

	constructor({ store, userId, staleAfter }: { store: Object, userId: number, staleAfter?: number })
	{
		this.#store = store;
		this.#userId = Number(userId);
		this.#staleAfter = staleAfter ?? DEFAULT_STALE_AFTER_MS;
	}

	follow(dialogId: ?string): void
	{
		if (dialogId === this.#dialogId)
		{
			return;
		}

		this.#stopFollowing();
		if (!dialogId)
		{
			return;
		}

		this.#dialogId = dialogId;
		// The value is the question itself: a new one wakes the badge up even after the old one went stale.
		this.#unwatch = this.#store.watch(
			() => this.#findUnansweredQuestion(dialogId)?.id ?? null,
			() => this.#update(),
		);
		this.#update();
	}

	dispose(): void
	{
		this.follow(null);
	}

	#stopFollowing(): void
	{
		this.#unwatch?.();
		this.#unwatch = null;
		this.#dialogId = null;
		this.#answeredQuestions.clear();
		this.#clearStaleTimer();
		this.#hide();
	}

	#update(): void
	{
		this.#clearStaleTimer();
		const question = this.#findUnansweredQuestion(this.#dialogId);
		const staleIn = question ? this.#getSentAt(question) + this.#staleAfter - Date.now() : 0;
		if (staleIn <= 0)
		{
			this.#hide();

			return;
		}

		this.#show(this.#dialogId);
		this.#staleTimer = setTimeout(() => this.#update(), staleIn);
	}

	#findUnansweredQuestion(dialogId: string): ?Object
	{
		const getters = this.#store.getters;
		const chatId = getters['chats/get']?.(dialogId)?.chatId;
		const messages = chatId ? getters['messages/getByChatId']?.(chatId) ?? [] : [];
		let isAnswered = false;
		for (let index = messages.length - 1; index >= 0; index--)
		{
			const message = messages[index];
			const authorId = Number(message.authorId);
			if (message.isDeleted === true || authorId === SYSTEM_AUTHOR_ID)
			{
				continue;
			}

			if (authorId !== this.#userId)
			{
				// The answer, an error of the assistant or its own "thinking" bubble, which the server
				// deletes right before the answer: the question it follows must not get the badge back.
				isAnswered = true;
				continue;
			}

			if (isAnswered)
			{
				this.#answeredQuestions.add(this.#getQuestionKey(message));

				return null;
			}

			const isOpen = message.error !== true && !this.#answeredQuestions.has(this.#getQuestionKey(message));

			return isOpen ? message : null;
		}

		return null;
	}

	#getQuestionKey(message: Object): string
	{
		return `${this.#getSentAt(message)}|${message.text ?? ''}`;
	}

	#getSentAt(message: Object): number
	{
		const sentAt = message.date instanceof Date ? message.date.getTime() : Number.NaN;

		return Number.isFinite(sentAt) ? sentAt : Date.now();
	}

	#show(dialogId: string): void
	{
		if (this.#shownDialogId === dialogId)
		{
			return;
		}

		this.#hide();
		void this.#store.dispatch('chats/inputActions/start', {
			dialogId,
			type: WRITING_ACTION,
			userId: THINKING_RECORD_ID,
			userName: this.#store.getters['copilot/getName'] ?? '',
			statusMessageCode: THINKING_PHRASE_CODE,
			duration: null,
		});
		this.#shownDialogId = dialogId;
	}

	#hide(): void
	{
		if (!this.#shownDialogId)
		{
			return;
		}

		void this.#store.dispatch('chats/inputActions/stop', {
			dialogId: this.#shownDialogId,
			userId: THINKING_RECORD_ID,
		});
		this.#shownDialogId = null;
	}

	#clearStaleTimer(): void
	{
		clearTimeout(this.#staleTimer);
		this.#staleTimer = null;
	}
}

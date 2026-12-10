import { Type, ajax } from 'main.core';
import { reactive } from 'ui.vue3';

import { PullClient } from 'pull.client';

import { getNoteClient } from 'note.client';

import { showErrorToast } from '../../utils/show-error-toast';
import { isWebUploadRunning, onWebUploadsChange } from '../web-upload-registry';
import { applyFirstVersion, applyNextVersion, createBlockTracker, hasSessionNode, listFieldTokens } from './block-apply';
import { readBotMessage } from './bot-message';
import { type ChatEvent, Session, TIMEOUT_MS } from './chat-session';

export { TIMEOUT_MS };

const ACTION_LAUNCH = 'note.infrastructure.InteractiveBlockController.launch';
const ACTION_ADOPT = 'note.infrastructure.InteractiveBlockController.adopt';
const ACTION_TAIL = 'im.v2.Chat.Message.tail';
const TAIL_LIMIT = 50;
// A failed page of the tail is asked again after these pauses, then on the next return of the pull or event.
export const TAIL_RETRY_MS = [2000, 5000];
// The pauses before the whole catch-up is tried again by itself while the tail stays unread; then it is tried
// at the last one for as long as the block stands. The same pauses space out an adopt failed on the way.
export const CATCH_UP_RETRY_MS = [5000, 15000, 30000, 60000];
// The chat is gone or closed to the author: its tail is not asked again.
const TAIL_REFUSALS = new Set(['ACCESS_DENIED', 'CHAT_NOT_FOUND']);
const TAIL_REFUSED = Symbol('tailRefused');

const ERROR_SESSION_ACTIVE = 'SESSION_ACTIVE';
const ERROR_LAUNCH_FAILED = 'LAUNCH_FAILED';
const ERROR_CHAT_NOT_PRIVATE = 'CHAT_NOT_PRIVATE';
// Another import of the document holds its lock: the same version is adopted again later.
const ERROR_BLOCK_BUSY = 'NOTE_INTERACTIVE_BLOCK_BUSY';

export type FieldState = {
	status: 'idle' | 'generating',
	text: string,
};

type Api = {
	launch(args: { documentId: number, prompt: string, format: string }): Promise<Object>,
	adopt(args: Object): Promise<Object>,
	tail(args: { chatId: number, lastId: number, limit: number }): Promise<Object>,
};

const IDLE: FieldState = Object.freeze({ status: 'idle', text: '' });

function createDefaultApi(): Api
{
	return {
		launch: (args) => getNoteClient().run(ACTION_LAUNCH, args),
		adopt: (args) => getNoteClient().run(ACTION_ADOPT, args),
		tail: async ({ chatId, lastId, limit }) => {
			const response = await ajax.runAction(ACTION_TAIL, {
				data: {
					dialogId: `chat${chatId}`,
					filter: { lastId },
					order: { id: 'ASC' },
					limit,
				},
			});

			return response?.data ?? {};
		},
	};
}

// A request that did not get through (no answer, or not an answer of the controller) or found the document busy,
// not a refusal of the server.
function isRequestFailure(error: mixed): boolean
{
	if (error?.isRequestFailure === true)
	{
		return true;
	}

	const codes = Array.isArray(error?.codes) ? error.codes : [];
	if (codes.includes(ERROR_BLOCK_BUSY) || errorCode(error, '') === ERROR_BLOCK_BUSY)
	{
		return true;
	}

	return codes.length === 0 && errorCode(error, '') === '';
}

function errorCode(error: mixed, fallback: string): string
{
	const code = Type.isPlainObject(error) || error instanceof Error ? String(error.code || '') : '';

	return code === '' ? fallback : code;
}

// ajax.runAction rejects with the answer itself: the codes are in its errors.
function isTailRefusal(error: mixed): boolean
{
	const codes = Array.isArray(error?.errors) ? error.errors.map((item) => String(item?.code ?? '')) : [];

	return [errorCode(error, ''), ...codes].some((code) => TAIL_REFUSALS.has(code));
}

/**
 * The chats of the interactive blocks of one editor, kept in the memory of the tab: what a field asked
 * BitrixGPT and every `.html` the bot answers in that chat, put into the article as the next version of
 * the block. The registry is the `host` of the fields: their state is read from it.
 */
export class BlockChatSessions
{
	#editor: Object;
	#getDocumentId: () => number;
	#currentUserId: number;
	#api: Api;
	#pull: Object | null;
	#notifyError: (message: string) => void;
	#sessions: Map<string, Session> = new Map();
	#states: Object = reactive({});
	// Events heard while a launch is still unanswered: the chat they belong to is not known yet.
	#early: Array<ChatEvent> = [];
	#launching: number = 0;
	#unsubscribers: Array<() => void> = [];
	#trackBlocks: (props: { transaction: Object }) => void;
	#unsubscribeUploads: () => void;
	#disposed: boolean = false;

	constructor({
		editor,
		getDocumentId,
		currentUserId,
		api = null,
		pull = null,
		notifyError = showErrorToast,
	}: {
		editor: Object,
		getDocumentId: () => number,
		currentUserId: number,
		api?: Api | null,
		pull?: Object | null,
		notifyError?: (message: string) => void,
	})
	{
		this.#editor = editor;
		this.#getDocumentId = getDocumentId;
		this.#currentUserId = Number(currentUserId) || 0;
		this.#api = api ?? createDefaultApi();
		this.#pull = pull ?? globalThis.BX?.PULL ?? null;
		this.#notifyError = notifyError;
		this.#trackBlocks = ({ transaction }) => {
			const track = createBlockTracker(transaction);
			this.#sessions.forEach((session) => {
				session.blockPos = track(session.blockPos, session.fileIds);
			});
			this.#releaseRemovedFields(transaction);
		};
		this.#editor?.on?.('transaction', this.#trackBlocks);
		// A file of the author's own taken into a field given back: the late answer of its chat has no place there.
		this.#unsubscribeUploads = onWebUploadsChange(() => this.#sessions.forEach((session) => {
			if (session.lapsed && isWebUploadRunning(session.uploadToken))
			{
				this.#close(session);
			}
		}));
	}

	// A field given back is listened to only while it stands: once removed, its chat is let go.
	#releaseRemovedFields(transaction: Object): void
	{
		const lapsed = [...this.#sessions.values()].filter((session) => session.lapsed);
		if (lapsed.length === 0 || !transaction.docChanged)
		{
			return;
		}

		const tokens = listFieldTokens(transaction.doc);
		lapsed
			.filter((session) => !tokens.has(session.uploadToken))
			.forEach((session) => this.#close(session))
		;
	}

	async submit(
		uploadToken: string,
		text: string,
		format: string,
	): Promise<{ chatId: number } | { error: string, message?: string }>
	{
		const previous = this.#sessions.get(uploadToken);
		if (this.#disposed || (previous && !previous.applied && !previous.lapsed))
		{
			return { error: ERROR_SESSION_ACTIVE };
		}

		// The field given back by an undo or by the time out asks anew: the former chat leads it no longer.
		if (previous)
		{
			this.#close(previous);
		}

		const session = new Session(uploadToken, text);
		this.#sessions.set(uploadToken, session);
		this.#states[uploadToken] = { status: 'generating', text };
		this.#subscribe();
		session.startTimer(() => this.#expire(session));

		this.#launching += 1;
		let answer = null;
		try
		{
			answer = await this.#api.launch({ documentId: Number(this.#getDocumentId()) || 0, prompt: text, format });
		}
		catch (error)
		{
			this.#launching -= 1;
			this.#giveFieldBack(session);
			this.#dropEarlyEvents();

			return { error: errorCode(error, ERROR_LAUNCH_FAILED), message: String(error?.message ?? '') };
		}

		this.#launching -= 1;

		const chatId = Number(answer?.chatId) || 0;
		if (session.closed || chatId <= 0)
		{
			this.#giveFieldBack(session);
			this.#dropEarlyEvents();

			return { error: ERROR_LAUNCH_FAILED };
		}

		session.bind(chatId, String(answer.launchToken ?? ''));
		// The catch-up holds the queue first: the early events wait for the tail with the live ones.
		if (session.reconnectedUnbound)
		{
			void this.#catchUp(session);
		}

		this.#early.filter((event) => this.#chatOf(event) === chatId).forEach((event) => this.#enqueue(session, event));
		this.#dropEarlyEvents();

		return { chatId };
	}

	getState(uploadToken: string): FieldState
	{
		return this.#states[uploadToken] ?? IDLE;
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#sessions.forEach((session) => this.#close(session));
		this.#sessions.clear();
		this.#early = [];
		this.#unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
		this.#editor?.off?.('transaction', this.#trackBlocks);
		this.#unsubscribeUploads();
	}

	#subscribe(): void
	{
		if (this.#unsubscribers.length > 0 || !Type.isFunction(this.#pull?.subscribe))
		{
			return;
		}

		this.#unsubscribers.push(
			this.#pull.subscribe({
				moduleId: 'im',
				command: 'messageChat',
				callback: (params) => this.#hear({ message: params?.message, files: params?.files ?? {} }),
			}),
			this.#pull.subscribe({
				type: PullClient.SubscriptionType.Status,
				callback: (data) => this.#handleStatus(data?.status),
			}),
		);
	}

	#chatOf(event: ChatEvent): number
	{
		return Number(event.message?.chatId) || 0;
	}

	#hear(event: ChatEvent): void
	{
		if (!Type.isPlainObject(event.message))
		{
			return;
		}

		const chatId = this.#chatOf(event);
		const session = [...this.#sessions.values()].find((item) => item.chatId > 0 && item.chatId === chatId);
		if (session)
		{
			this.#enqueue(session, event);
			// A tail that could not be read is tried again once the chat is heard from.
			if (session.catchingUp && !session.readingTail)
			{
				void this.#catchUp(session);
			}
		}
		else if (this.#launching > 0)
		{
			this.#early.push(event);
		}
	}

	#dropEarlyEvents(): void
	{
		if (this.#launching === 0)
		{
			this.#early = [];
		}
	}

	// Every return of the pull catches the chats up: whether it was away before the first request is not told.
	#handleStatus(status: string): void
	{
		if (status !== 'online')
		{
			return;
		}

		this.#sessions.forEach((session) => {
			if (session.chatId > 0)
			{
				void this.#catchUp(session);
			}
			else
			{
				session.reconnectedUnbound = true;
			}
		});
	}

	// What the chat got while the pull was away, in ascending order, page by page to the end. One read at a time;
	// the live events wait in the queue meanwhile and are taken with the tail by their ids.
	async #catchUp(session: Session): Promise<void>
	{
		session.catchingUp = true;
		if (session.readingTail)
		{
			session.catchUpAgain = true;

			return;
		}

		clearTimeout(session.retryTimer);
		session.retryTimer = null;
		session.readingTail = true;
		let read = false;
		try
		{
			// A return of the pull heard during a read, failed or not, reads once more.
			do
			{
				session.catchUpAgain = false;
				// eslint-disable-next-line no-await-in-loop
				read = await this.#readTail(session);
			}
			while (session.catchUpAgain && !session.closed && read !== TAIL_REFUSED);
		}
		finally
		{
			session.readingTail = false;
			// A field given back has nothing more to wait for from a chat it cannot read.
			if (read === TAIL_REFUSED && session.lapsed)
			{
				this.#close(session);
			}

			if (read || session.closed)
			{
				session.catchingUp = false;
				session.tailCursor = 0;
				session.failedReads = 0;
			}
			else
			{
				this.#scheduleCatchUp(session);
			}

			void this.#pump(session);
		}
	}

	#scheduleCatchUp(session: Session): void
	{
		const delay = CATCH_UP_RETRY_MS[Math.min(session.failedReads, CATCH_UP_RETRY_MS.length - 1)];
		session.failedReads += 1;
		session.retryTimer = setTimeout(() => {
			session.retryTimer = null;
			void this.#catchUp(session);
		}, delay);
	}

	// Whether the tail is read through, or refused for good. A page that fails stays the one to ask for.
	async #readTail(session: Session): Promise<boolean | Symbol>
	{
		while (!session.closed && this.#hasNode(session))
		{
			const lastId = Math.max(session.lastMessageId, session.tailCursor);
			// eslint-disable-next-line no-await-in-loop
			const page = await this.#readPage(session, lastId);
			if (page === null || page === TAIL_REFUSED)
			{
				return page ?? session.closed;
			}

			const messages = Array.isArray(page?.messages) ? page.messages : [];
			const files = page?.files ?? [];
			messages.forEach((message) => this.#enqueue(session, { message, files }));
			const pageLastId = Math.max(lastId, ...messages.map((message) => Number(message?.id) || 0));
			session.tailCursor = pageLastId;
			if (page?.hasNextPage !== true || pageLastId <= lastId)
			{
				return true;
			}
		}

		return true;
	}

	async #readPage(session: Session, lastId: number): Promise<Object | Symbol | null>
	{
		for (let attempt = 0; attempt <= TAIL_RETRY_MS.length && !session.closed; attempt++)
		{
			if (attempt > 0)
			{
				// eslint-disable-next-line no-await-in-loop
				await new Promise((resolve) => {
					setTimeout(resolve, TAIL_RETRY_MS[attempt - 1]);
				});
				// The block may be gone during the pause.
				if (session.closed || !this.#hasNode(session))
				{
					return null;
				}
			}

			try
			{
				// eslint-disable-next-line no-await-in-loop
				return await this.#api.tail({ chatId: session.chatId, lastId, limit: TAIL_LIMIT });
			}
			catch (error)
			{
				if (isTailRefusal(error))
				{
					return TAIL_REFUSED;
				}
			}
		}

		return null;
	}

	#enqueue(session: Session, event: ChatEvent): void
	{
		if (session.closed)
		{
			return;
		}

		session.push(event);
		void this.#pump(session);
	}

	// One message at a time: the version of the next one depends on what the previous one did.
	async #pump(session: Session): Promise<void>
	{
		// Past the time, only what was heard by then is put without the tail: anything later keeps its order with it.
		// A version whose adopt failed on the way is taken again before anything after it.
		const held = () => session.adoptRetryTimer !== null || (session.catchingUp
			&& !(session.expired && session.hasQueued() && session.nextQueuedId() <= session.expiredUpTo));
		if (session.busy)
		{
			return;
		}

		session.setBusy(true);
		try
		{
			while (!session.closed && !held() && session.hasQueued())
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#process(session, session.takeNext());
			}
		}
		finally
		{
			session.setBusy(false);
			if (session.expired && !session.applied)
			{
				this.#lapse(session);
			}
		}
	}

	// The time for the first version is out: an HTML already heard is put all the same, the tail is not waited for.
	#expire(session: Session): void
	{
		if (session.closed || session.applied)
		{
			return;
		}

		session.expired = true;
		session.expiredUpTo = session.lastQueuedId();
		void this.#pump(session);
	}

	async #process(session: Session, event: ChatEvent): Promise<void>
	{
		const candidate = readBotMessage(event.message, event.files, {
			chatId: session.chatId,
			afterMessageId: session.lastMessageId,
			currentUserId: this.#currentUserId,
		});
		if (!candidate)
		{
			return;
		}

		// Only the answers of the bot move the mark: a message of the author heard live does not hide the file
		// the tail brings later.
		if (candidate.htmlDiskFileId === null)
		{
			// A text let through at the deadline does not mark as read the tail still read before it.
			if (!session.catchingUp)
			{
				session.advance(candidate.messageId);
			}

			this.#readText(session, candidate);

			return;
		}

		// A block taken out of the article is not fed while it is away; an undo brings it back to its chat.
		if (!this.#hasNode(session))
		{
			session.advance(candidate.messageId);
			session.failedAdopts = 0;

			return;
		}

		let payload = null;
		try
		{
			payload = await this.#api.adopt({
				documentId: Number(this.#getDocumentId()) || 0,
				chatId: session.chatId,
				messageId: candidate.messageId,
				diskFileId: candidate.htmlDiskFileId,
				launchToken: session.launchToken,
			});
		}
		catch (error)
		{
			if (errorCode(error, '') === ERROR_CHAT_NOT_PRIVATE)
			{
				this.#giveFieldBack(session);
			}
			else if (isRequestFailure(error))
			{
				this.#retryAdopt(session, event, String(error?.message ?? ''));
			}
			else
			{
				session.failedAdopts = 0;
				// The mark stays before the version: the same message heard again or brought by the tail is
				// adopted anew.
				this.#notifyError(String(error?.message ?? ''));
			}

			return;
		}

		session.advance(candidate.messageId);
		session.failedAdopts = 0;
		if (session.closed)
		{
			return;
		}

		// The author took a file of their own into the field meanwhile: the answer comes too late for it.
		if (session.lapsed && isWebUploadRunning(session.uploadToken))
		{
			this.#close(session);

			return;
		}

		// Before the field is replaced: the transaction that takes it out must not read as its removal.
		session.lapsed = false;
		// The version goes where the chat stands now: its field (the first one, or one an undo gave back),
		// else its block.
		const pos = applyFirstVersion(this.#editor, session.uploadToken, payload)
			?? applyNextVersion(this.#editor, session.fileIds, payload, session.blockPos)
		;
		if (pos === null)
		{
			// The block was removed or replaced with a file of the author's own: the chat no longer leads it.
			this.#close(session);

			return;
		}

		session.addVersion(Number(payload.fileId));
		// The wait is skipped for the first version alone: the next ones keep their order with the tail.
		session.expired = false;
		session.blockPos = pos;
		delete this.#states[session.uploadToken];
	}

	// The mark stays on the version and the queue waits: a later message of the bot must not leave it behind.
	#retryAdopt(session: Session, event: ChatEvent, message: string): void
	{
		if (session.closed)
		{
			return;
		}

		if (session.failedAdopts === 0)
		{
			this.#notifyError(message);
		}

		session.push(event);
		const delay = CATCH_UP_RETRY_MS[Math.min(session.failedAdopts, CATCH_UP_RETRY_MS.length - 1)];
		session.failedAdopts += 1;
		session.adoptRetryTimer = setTimeout(() => {
			session.adoptRetryTimer = null;
			void this.#pump(session);
		}, delay);
	}

	#hasNode(session: Session): boolean
	{
		return hasSessionNode(this.#editor, session.uploadToken, session.fileIds);
	}

	// A reply of text alone matters only before the first version: a wall or a refusal gives the field back.
	#readText(session: Session, candidate: Object): void
	{
		// The field is already given back: a late refusal changes nothing in it.
		if (session.applied || session.lapsed)
		{
			return;
		}

		// A failed build gives the field back at once, as the time out does: the author may ask the chat again,
		// and the HTML of the repeat still goes into the field.
		if (candidate.errorText !== null)
		{
			session.stopTimer();
			this.#lapse(session);
			this.#notifyError(candidate.errorText);

			return;
		}

		if (candidate.isWall || (candidate.titleLine === null && !session.sawHeader))
		{
			this.#giveFieldBack(session);

			return;
		}

		session.noteHeader();
	}

	// The time is out with nothing put: the field goes back to the author, the chat stays listened to.
	#lapse(session: Session): void
	{
		if (session.closed || session.lapsed)
		{
			return;
		}

		session.lapsed = true;
		this.#states[session.uploadToken] = { status: 'idle', text: session.text };
		if (!this.#hasNode(session))
		{
			this.#close(session);
		}
	}

	#giveFieldBack(session: Session): void
	{
		if (session.closed)
		{
			return;
		}

		if (!session.applied && !session.lapsed)
		{
			this.#states[session.uploadToken] = { status: 'idle', text: session.text };
		}

		this.#close(session);
	}

	#close(session: Session): void
	{
		session.close();
		if (this.#sessions.get(session.uploadToken) === session)
		{
			this.#sessions.delete(session.uploadToken);
		}
	}
}

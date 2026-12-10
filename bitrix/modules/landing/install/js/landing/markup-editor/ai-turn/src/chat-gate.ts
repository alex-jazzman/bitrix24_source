import { Event, Type } from 'main.core';

import { SendDecision } from './send-decision';
import { type TurnController } from './turn-controller';

export type GateController = Pick<
	TurnController,
	'beforeSend' | 'onSendStarted' | 'onQuestion' | 'onSendFailed' | 'onBotMessage' | 'isTurnActive'
>;

export type ChatGateOptions = {
	controller: GateController,
	getSiteDialogId: () => string,
	windows: Window[],
};

type SendEvent = { getData: () => { dialogId?: unknown } };
type Emitter = {
	subscribe: (eventName: string, handler: (event: SendEvent) => unknown) => void,
	unsubscribe: (eventName: string, handler: (event: SendEvent) => unknown) => void,
};
type StoreAction = { type: string, payload: any };
type Store = {
	getters: Record<string, any>,
	subscribeAction: (hook: { after: (action: StoreAction) => void }) => () => void,
};
type Core = {
	ready: () => Promise<unknown>,
	getStore: () => Store,
	getUserId: () => number,
};
type MessengerBX = {
	Event?: { EventEmitter?: Emitter },
	Runtime?: { loadExtension?: (name: string) => Promise<unknown> },
	Messenger?: { v2?: {
		Application?: { Core?: Core },
		Const?: { EventType?: { textarea?: { onBeforeSendMessage?: string } } },
	} },
};

// The question being sent: the store first adds it with a temporary id, the answer of the server gives an id.
type Sending = { core: Core, dialogId: string, temporaryId: string | null };

const SEND_EVENT = 'IM:Textarea:onBeforeSendMessage';
const CORE_EXTENSION = 'im.v2.application.core';
const MESSAGE_ACTIONS: Set<string> = new Set(['messages/add', 'messages/store', 'messages/setChatCollection']);
// the actions the gate reads: the messenger dispatches many others for every chat
const WATCHED_ACTIONS: Set<string> = new Set([...MESSAGE_ACTIONS, 'messages/updateWithId', 'messages/update']);

const getBX = (win: Window): MessengerBX | null => {
	try
	{
		return (win as { BX?: MessengerBX }).BX ?? null;
	}
	catch
	{
		// a window of another origin
		return null;
	}
};

const toMessages = (payload: unknown): Record<string, unknown>[] => {
	const messages = Type.isPlainObject(payload) && 'messages' in (payload as object)
		? (payload as { messages: unknown }).messages
		: payload;
	const list = Type.isArray(messages) ? messages : [messages];

	return list.filter((message) => Type.isPlainObject(message)) as Record<string, unknown>[];
};

/**
 * Routes the sends to the chat of the site through the turn controller and reports the fate of the question.
 *
 * The send event and the messenger store are those of each given window: the root window of the editor and
 * the portal messenger in the top window. The question is found as the store does it: a sending message
 * of the user gets a temporary id, then an id; a message of another author in that chat nudges the watcher.
 */
export class ChatGate
{
	#controller: GateController;
	#getSiteDialogId: () => string;
	#windows: Window[];
	#unbinds: Array<() => void> = [];
	#attached: boolean = false;
	#sending: Sending | null = null;

	constructor(options: ChatGateOptions)
	{
		this.#controller = options.controller;
		this.#getSiteDialogId = options.getSiteDialogId;
		this.#windows = [...new Set(options.windows.filter(Boolean))];
	}

	async attach(): Promise<void>
	{
		if (this.#attached)
		{
			return;
		}

		this.#attached = true;
		const ownWindow = this.#windows[0];
		if (ownWindow)
		{
			Event.bind(ownWindow, 'pagehide', this.#handlePageHide);
			this.#unbinds.push(() => Event.unbind(ownWindow, 'pagehide', this.#handlePageHide));
		}

		const cores: Set<Core> = new Set();
		await Promise.all(this.#windows.map(async (win) => {
			const bx = getBX(win);
			if (bx === null)
			{
				return;
			}

			const core = await this.#getCore(bx, win === ownWindow);
			if (!this.#attached || (core !== null && cores.has(core)))
			{
				return;
			}

			if (core !== null)
			{
				cores.add(core);
			}
			this.#bindWindow(win, bx, core);
		}));
	}

	detach(): void
	{
		this.#attached = false;
		this.#sending = null;
		this.#unbinds.splice(0).forEach((unbind) => unbind());
	}

	async #getCore(bx: MessengerBX, isOwn: boolean): Promise<Core | null>
	{
		try
		{
			// the messenger of another window is used only when it is there already
			if (!bx.Messenger?.v2?.Application?.Core && isOwn && Type.isFunction(bx.Runtime?.loadExtension))
			{
				await bx.Runtime.loadExtension(CORE_EXTENSION);
			}

			const core = bx.Messenger?.v2?.Application?.Core ?? null;
			if (core === null || !Type.isFunction(core.ready))
			{
				return null;
			}

			await core.ready();

			return Type.isFunction(core.getStore) && core.getStore() ? core : null;
		}
		catch
		{
			return null;
		}
	}

	#bindWindow(win: Window, bx: MessengerBX, core: Core | null): void
	{
		const emitter = bx.Event?.EventEmitter;
		if (emitter && Type.isFunction(emitter.subscribe))
		{
			const eventName = bx.Messenger?.v2?.Const?.EventType?.textarea?.onBeforeSendMessage ?? SEND_EVENT;
			const handler = (event: SendEvent): Promise<SendDecision> => this.#handleBeforeSend(event, win, core);
			emitter.subscribe(eventName, handler);
			this.#unbinds.push(() => emitter.unsubscribe(eventName, handler));
		}

		if (core !== null)
		{
			const unsubscribe = core.getStore().subscribeAction({
				after: (action: StoreAction) => this.#handleStoreAction(core, action),
			});
			this.#unbinds.push(unsubscribe);
		}
	}

	async #handleBeforeSend(event: SendEvent, win: Window, core: Core | null): Promise<SendDecision>
	{
		const dialogId = event.getData()?.dialogId;
		const siteDialogId = this.#getSiteDialogId();
		if (!Type.isStringFilled(siteDialogId) || dialogId !== siteDialogId)
		{
			return SendDecision.proceed;
		}

		// the messenger of that window sends the page context of its own window
		const decision = await this.#controller.beforeSend(siteDialogId, win);
		if (decision === SendDecision.proceed && core !== null && this.#controller.isTurnActive())
		{
			this.#sending = { core, dialogId: siteDialogId, temporaryId: null };
		}

		return decision;
	}

	#handleStoreAction(core: Core, { type, payload }: StoreAction): void
	{
		// the type is checked first: the state of the turn is read from the storage of the window
		if (!this.#attached || !WATCHED_ACTIONS.has(type) || !this.#controller.isTurnActive())
		{
			return;
		}

		const store = core.getStore();
		const userId = core.getUserId();
		const chatId = store.getters['chats/get']?.(this.#getSiteDialogId())?.chatId;
		const sending = this.#sending?.core === core ? this.#sending : null;

		if (sending !== null && this.#trackSending(sending, store, userId, type, payload))
		{
			return;
		}

		if (MESSAGE_ACTIONS.has(type) && Type.isNumber(chatId) && chatId > 0)
		{
			const isAnswer = toMessages(payload).some((message) => {
				return message.chatId === chatId && Type.isNumber(message.authorId) && message.authorId !== userId;
			});
			if (isAnswer)
			{
				this.#controller.onBotMessage();
			}
		}
	}

	// Mirrors the host of visualeditor (dev/public/editor/ai-cycle.js). True when the action was the question.
	#trackSending(sending: Sending, store: Store, userId: number, type: string, payload: any): boolean
	{
		const chatId = store.getters['chats/get']?.(sending.dialogId)?.chatId;
		if (type === 'messages/add' && sending.temporaryId === null
			&& payload?.dialogId === sending.dialogId && Type.isString(payload?.temporaryId))
		{
			const message = store.getters['messages/getById']?.(payload.temporaryId);
			if (message?.sending === true && message.authorId === userId && message.chatId === chatId)
			{
				this.#sending = { ...sending, temporaryId: message.id };
				this.#controller.onSendStarted();

				return true;
			}
		}

		if (sending.temporaryId === null || payload?.id !== sending.temporaryId)
		{
			return false;
		}

		if (type === 'messages/updateWithId')
		{
			const message = store.getters['messages/getById']?.(payload.fields?.id);
			if (Number.isSafeInteger(message?.id) && message.id > 0
				&& message.authorId === userId && message.chatId === chatId)
			{
				this.#sending = null;
				this.#controller.onQuestion(message.id);
			}

			return true;
		}

		if (type === 'messages/update' && payload.fields?.error === true)
		{
			this.#sending = null;
			this.#controller.onSendFailed();

			return true;
		}

		return false;
	}

	#handlePageHide = (): void => {
		this.detach();
	};
}

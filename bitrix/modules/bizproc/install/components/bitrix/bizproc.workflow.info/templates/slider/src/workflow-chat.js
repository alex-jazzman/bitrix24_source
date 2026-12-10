import { Dom, Event, Loc, Runtime, Tag, Type, ajax } from 'main.core';

/**
 * The discussion of a process as the card receives it. The card publishes it only while the chat is the
 * mechanism of the discussion; without the payload the block keeps the forum comments it always had.
 */
export type WorkflowChatPayload = {
	chatId: ?number,
	dialogId: ?string,
	hasLegacyComments: boolean,
	counter: { all: number, new: number },
};

// the embedded application of the messenger the discussion of a process is drawn by
const CHAT_APPLICATION_NAME = 'workflow';
// The name carries the case of the controller class, and that is load-bearing: a segment written in
// lower case is looked up as a lower-case namespace, which only the aliases of bizproc/autoload.php
// answer to - and a new controller is not added to them, so `bizproc.workflow.chat.get` reaches nothing.
const CHAT_ACTION = 'bizproc.Workflow.Chat.get';
const CHAT_CONTAINER_SELECTOR = '[data-role="workflow-chat"]';
// The block also holds the panel of the decision of a task, and a click on it is no turn to the discussion:
// only the banner of the empty state and the container of the chat are.
const DISCUSSION_AREA_SELECTOR = `.bp-workflow-info__comment-block, ${CHAT_CONTAINER_SELECTOR}`;
// the invitation of the chat leads into the accumulated comments, and inside the card they open in a slider
const LEGACY_COMMENTS_EXTENSION = 'bizproc.workflow.legacy-comments';
// while it is on the block, the banner of the empty state stands in front of the discussion
const EMPTY_CLASS = '--empty';
const ERROR_CLASS = 'bp-workflow-info__discussion-error';

/** The turn to the discussion that is in flight, with the leave to create the chat it was started with. */
type ChatRequest = { promise: Promise<void>, creates: boolean };

/**
 * The chat of a process inside the card of a task: it appears on the first turn to the discussion.
 *
 * One card shows the discussion of one process and never of another. A group pass that reaches a task of
 * another process closes this panel and opens a new one for it - see the guard in `src/index.js:884`,
 * `if (fastClose || nextWorkflowId !== this.workflowId)`, put there by the group pass itself, since
 * everything the server drew around the form belongs to the process of this panel.
 */
export class WorkflowChatBlock
{
	#commentsBlock: HTMLElement;
	#container: HTMLElement;
	#workflowId: string;
	#chatId: ?number;
	// Launch registers an embedded application under a new name on every call, so the one the card got is
	// kept for the whole life of the slider - see im.v2.application.launch/prepareApplicationName
	#application: ?Object = null;
	// The three things a turn to the discussion sets going, each kept as the promise it is: parallel turns
	// wait for the one that started first instead of asking, registering and drawing anew beside it.
	#applicationRequest: ?Promise<Object> = null;
	#chatRequest: ?ChatRequest = null;
	#mountRequest: ?Promise<void> = null;
	#isMounted: boolean = false;
	// takes off the catching of the links into the accumulated comments, which lives as long as the chat
	#releaseLegacyCommentLinks: ?() => void = null;
	// the card is taken down by a person and not by the discussion, so every wait of a mount can end after it
	#isDestroyed: boolean = false;
	#visibility: ?IntersectionObserver = null;
	// what the last turn to the discussion started, so a test and a second click wait for the same thing
	#pending: Promise<void> = Promise.resolve();

	/**
	 * The block of a card that carries no payload of the chat builds nothing: the feature is off, and the
	 * discussion is the forum comments the template drew instead.
	 */
	static create(options: {
		commentsBlock: ?HTMLElement,
		workflowId: string,
		payload: ?WorkflowChatPayload,
	}): ?WorkflowChatBlock
	{
		if (!options.payload || !options.commentsBlock)
		{
			return null;
		}

		const container = options.commentsBlock.querySelector(CHAT_CONTAINER_SELECTOR);

		return container ? new WorkflowChatBlock(options, container) : null;
	}

	constructor(
		options: { commentsBlock: HTMLElement, workflowId: string, payload: WorkflowChatPayload },
		container: HTMLElement,
	)
	{
		this.#commentsBlock = options.commentsBlock;
		this.#container = container;
		this.#workflowId = options.workflowId;
		this.#chatId = this.#readChatId(options.payload?.chatId);
	}

	/**
	 * The listener of the block is bound here for the whole life of the card, and the chat of a process
	 * that has one waits for the discussion to come into sight: the card is opened for the form of the
	 * task, which stands above the discussion, so the messenger is not loaded over its shoulder.
	 */
	mount(): Promise<void>
	{
		Event.bind(this.#commentsBlock, 'click', this.#onInteraction);

		if (!this.#chatId)
		{
			return Promise.resolve();
		}

		this.#pending = this.#whenSeen().then(() => this.#openDiscussion(false)).catch(this.#onFailure);

		return this.#pending;
	}

	/**
	 * Passes the discussion to another process: the one on screen goes down and the chat of the new one is
	 * looked up, never created.
	 *
	 * NOT REACHED TODAY, and the card is what decides that. `#renderNextTask` redraws the form in place
	 * only for a task of the process this panel already shows; a task of another process closes the panel
	 * (`src/index.js:884`, `if (fastClose || nextWorkflowId !== this.workflowId)`), and the group pass
	 * opens a panel of its own for it. So the identifier that arrives here is always the one already held,
	 * and the early return below is what actually runs. Kept because it is the card, and not this widget,
	 * that holds the rule - a reader looking for the behaviour of a group pass should find it named here
	 * rather than guess from silence.
	 *
	 * The banner of the empty state is not touched here: the template draws it by the number of messages,
	 * and a turn to the discussion takes it away.
	 */
	async switchWorkflow(workflowId: string): Promise<void>
	{
		if (workflowId === this.#workflowId)
		{
			return;
		}

		this.#unmountChat();
		this.#workflowId = workflowId;
		this.#chatId = null;
		this.#chatRequest = null;
		this.#mountRequest = null;

		this.#pending = this.#whenSeen().then(() => this.#openDiscussion(false)).catch(this.#onFailure);

		await this.#pending;
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		Event.unbind(this.#commentsBlock, 'click', this.#onInteraction);
		this.#stopWatching();
		this.#unmountChat();
	}

	/** What the last turn to the discussion started: the card waits for it before it is taken down. */
	whenSettled(): Promise<void>
	{
		return this.#pending;
	}

	#onInteraction = (event: MouseEvent): void => {
		if (!this.#isDiscussionArea(event.target))
		{
			return;
		}

		Dom.removeClass(this.#commentsBlock, EMPTY_CLASS);

		// the chat is already standing, and every click inside it reaches the block as well
		if (this.#isMounted)
		{
			return;
		}

		this.#pending = this.#openDiscussion(true).catch(this.#onFailure);
	};

	#isDiscussionArea(target: EventTarget | null): boolean
	{
		const area = Type.isElementNode(target) ? target.closest(DISCUSSION_AREA_SELECTOR) : null;

		return Boolean(area) && this.#commentsBlock.contains(area);
	}

	/**
	 * The turn to the discussion, wherever it came from - a click or the block coming into sight: the chat
	 * of the process is asked for once and drawn once, so a second turn joins the first instead of adding
	 * another request and another application over the same container.
	 */
	#openDiscussion(createIfNotExists: boolean): Promise<void>
	{
		if (this.#chatId)
		{
			return this.#ensureMounted();
		}

		// A request started without the leave to create answers "no chat yet" for a process that has none,
		// so a turn of a person joins it only while it carries that leave already: joining the other kind
		// would leave the click with nothing made and the chat to the click after it.
		const started = this.#chatRequest;
		if (started && (!createIfNotExists || started.creates))
		{
			return started.promise;
		}

		const request: ChatRequest = { creates: createIfNotExists, promise: Promise.resolve() };
		request.promise = (started?.promise ?? Promise.resolve())
			.catch(() => {})
			.then(() => (this.#chatId ? this.#ensureMounted() : this.#requestChat(createIfNotExists)))
			.finally(() => {
				if (this.#chatRequest === request)
				{
					this.#chatRequest = null;
				}
			})
		;
		this.#chatRequest = request;

		return request.promise;
	}

	async #requestChat(createIfNotExists: boolean): Promise<void>
	{
		let chatId = null;

		try
		{
			const response = await ajax.runAction(CHAT_ACTION, {
				data: { workflowId: this.#workflowId, createIfNotExists },
			});

			chatId = this.#readChatId(response?.data?.chatId);
		}
		catch
		{
			// the answer never came, so the discussion stays as it was and the next turn to it asks again
			return;
		}

		if (!chatId)
		{
			return;
		}

		this.#chatId = chatId;

		await this.#ensureMounted();
	}

	#ensureMounted(): Promise<void>
	{
		this.#mountRequest ??= this.#mountChat().catch((error) => {
			this.#mountRequest = null;

			throw error;
		});

		return this.#mountRequest;
	}

	async #mountChat(): Promise<void>
	{
		// The registry of the embedded applications is what `initApplication` looks the name up in, and
		// `im.public` does not carry it: on a page that has not opened the messenger otherwise the call
		// rejects with no reason at all, and the discussion stays empty. So the card asks for both - at the
		// turn to the discussion and not at the drawing of the card, which is what keeps the load lazy.
		const { Messenger, interceptLegacyCommentLinks } = await Runtime.loadExtension(
			'im.public',
			'im.v2.application.launch',
			LEGACY_COMMENTS_EXTENSION,
		);

		// A refusal is not kept: the registry answers anew at the next turn to the discussion, so one
		// refusal does not leave the open card without a discussion for good.
		this.#applicationRequest ??= Messenger.initApplication(CHAT_APPLICATION_NAME).catch((error) => {
			this.#applicationRequest = null;

			throw error;
		});
		const application = await this.#applicationRequest;

		// The card could have been closed over the waits above: `destroy()` took down what stood at the time
		// and comes back for nothing, so a chat drawn now would stand in a card nobody sees, with every
		// subscription of it left to the page.
		if (this.#isDestroyed)
		{
			return;
		}

		this.#application = application;

		await this.#application.mount({
			rootContainer: this.#container,
			chatId: this.#chatId,
			onError: this.#onFailure,
		});

		this.#isMounted = true;
		this.#releaseLegacyCommentLinks = interceptLegacyCommentLinks(this.#container);

		// the drawing itself is a wait of the same kind, and what it leaves behind is taken down here
		if (this.#isDestroyed)
		{
			this.#unmountChat();
		}
	}

	#unmountChat(): void
	{
		this.#isMounted = false;
		this.#releaseLegacyCommentLinks?.();
		this.#releaseLegacyCommentLinks = null;
		this.#application?.unmount();
	}

	/**
	 * The discussion could not be raised - the extension, the application of the messenger or the drawing
	 * of the chat failed. A person is told so instead of being left in front of an area that stays empty
	 * with no reason given.
	 *
	 * A chat that already stands is left alone: the same handler is what the application answers every
	 * error of every component of the chat with, and one of those is no reason to take the discussion of
	 * the card away.
	 */
	#onFailure = (): void => {
		if (this.#isMounted)
		{
			return;
		}

		Dom.removeClass(this.#commentsBlock, EMPTY_CLASS);
		Dom.clean(this.#container);
		Dom.append(
			Tag.render`<div class="${ERROR_CLASS}">${Loc.getMessage('BPWFI_SLIDER_DISCUSSION_ERROR') ?? ''}</div>`,
			this.#container,
		);
	};

	/**
	 * The discussion stands below the form of the task, so what it needs is loaded when it comes into
	 * sight - or when a person turns to it, which brings it into sight as well.
	 *
	 * Watched is the block and not the container of the chat: while the banner of the empty state stands,
	 * the container is hidden altogether (`style.css`), and a hidden node is never reported as seen - an
	 * observer set on it would wait for a crossing that cannot happen.
	 */
	#whenSeen(): Promise<void>
	{
		this.#stopWatching();

		return new Promise((resolve) => {
			// every browser the repository supports has it of its own, so no polyfill is asked for
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-io-without-polyfill
			this.#visibility = new IntersectionObserver((entries) => {
				if (entries.some((entry) => entry.isIntersecting))
				{
					this.#stopWatching();
					resolve();
				}
			});
			this.#visibility.observe(this.#commentsBlock);
		});
	}

	#stopWatching(): void
	{
		this.#visibility?.disconnect();
		this.#visibility = null;
	}

	#readChatId(value: mixed): ?number
	{
		const chatId = Type.isNumber(value) ? value : Number.parseInt(value, 10);

		return Number.isInteger(chatId) && chatId > 0 ? chatId : null;
	}
}

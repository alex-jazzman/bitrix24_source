import { ajax as Ajax, Event, Loc, Text, Type, Uri } from 'main.core';

import {
	loadPullClient,
	PresenceActionContract,
	type PresenceConfig,
	type PresenceConfirmation,
	PresenceConfirmationContract,
	type PullClientClass,
	type PullClientInstance,
} from 'disk.document-header';

import {
	applyPresenceConfig,
	refreshPresenceVisibility,
	syncPresenceFromPull,
} from '../../../feature/sync-presence/sync-presence';
import { usePresenceStore } from '../../../model/presence/presence';
import { PresenceConfirmationPullHandler } from './presence-confirmation-pull-handler';
import { PresencePullHandler } from './presence-pull-handler';

export { PresenceConfirmationPullHandler, PresencePullHandler };

const StopReason = 'Document header presence stopped';

/** An opening whose rights or binding the server refuses keeps no place in the roster at all. */
const TerminalErrorCodes: Set<string> = new Set(['ACCESS_DENIED', 'PRESENCE_CONTEXT_INVALID']);

const MillisecondsInSecond = 1000;

/** The address every action of a component is asked for by; a beacon composes its own request. */
const AjaxEndpoint = '/bitrix/services/main/ajax.php';

/** The token of the session as the page of the portal names it; a beacon carries no header to hold it. */
const SessionTokenMessageId = 'bitrix_sessid';

/** Seconds by which a presence request stays short of the beat, and its own least duration. */
const RequestTimeoutMargin = 1;

/** Seconds a presence request is waited for at the very most, however rare the beat of the server is. */
const RequestTimeoutLimit = 30;

/** Hexadecimal characters in the token of a confirmation. */
const EchoTokenLength = 32;

/**
 * The live channel of the roster. The roster travels to the private channel of the user, so a page
 * which already listens to it carries the events of the header as well - a second connection to the
 * same channel would only double the cost of every opened document. A page without such a client - an
 * opening by an external link among them - gets a client opened here instead.
 *
 * Listening alone would show nothing: the server sends a roster event to the openings registered in
 * that roster, so the channel also holds the registration of this one - it enters the roster, confirms
 * itself while the page lives and leaves when the page goes away. The shell of the page names the
 * component serving those requests, because only it knows which one renders it.
 *
 * A channel that could not be opened is not an error of the header: the block keeps showing the last
 * confirmed roster and adds nothing to it, while the beat keeps trying to open the channel again.
 *
 * Beside the roster the opening keeps a contour of its own: in a channel of its presence scope it tells
 * the neighbours it is still there and hears the same from them. That channel is served with the presence
 * configuration and nowhere else, so whoever hears a confirmation is an opening the same roster is served
 * to. The contour costs the server nothing, so it beats often, while the roster is asked for rarely. It
 * costs a connection of pull though, and one is held only while the roster holds a neighbour to tell.
 */
export class PresenceChannel
{
	#componentName: string;
	/** The client of the page, opened and closed by the page itself. */
	#pageClient: PullClientInstance | null;
	#config: PresenceConfig | null = null;
	#handler: PresencePullHandler = new PresencePullHandler();
	#confirmationHandler: PresenceConfirmationPullHandler = new PresenceConfirmationPullHandler();
	#client: PullClientInstance | null = null;
	/** No page listens to the channel of the confirmations, so this client always belongs to the header. */
	#confirmationClient: PullClientInstance | null = null;
	/** The transport arrives with the first channel opened here and stays for the ones after it. */
	#transport: PullClientClass | null = null;
	#ownsClient: boolean = false;
	#unsubscribe: (() => void) | null = null;
	#confirmationUnsubscribe: (() => void) | null = null;
	#heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	#deferredBeatTimer: ReturnType<typeof setTimeout> | null = null;
	/**
	 * The moment the last request which prolonged the registration went out, as its answer told; the beat of a
	 * tab shown again counts from it. None such yet - an entry without a successful answer - leaves it null.
	 */
	#prolongedAt: number | null = null;
	/**
	 * The moment a tab was shown while its beat at once had to wait for the request in flight; whether to beat is
	 * decided again when that request is over, by what it did to the registration.
	 */
	#shownBeforeAnswerAt: number | null = null;
	/**
	 * A beat by the timer came while a request was in flight; whether to beat is decided again when that request
	 * is over, by whether it prolonged the registration. Ticks met by one request make one such beat at most.
	 */
	#isBeatAwaitingAnswer: boolean = false;
	#confirmationTimer: ReturnType<typeof setInterval> | null = null;
	#pageHideHandler: (() => void) | null = null;
	#visibilityHandler: (() => void) | null = null;
	#isStopped: boolean = false;
	#isRegistered: boolean = false;
	#hasLeft: boolean = false;
	/** A page on its way out takes its requests with it, so the leave of such a page waits for nothing. */
	#isPageGoingAway: boolean = false;
	#request: Promise<boolean> | null = null;
	/** What the server was last told about the contour of this opening; it is corrected from here. */
	#claimsConfirming: boolean = false;
	/** A connection still coming up has not failed yet, and the claim of the contour waits for it. */
	#isConnectingConfirmation: boolean = false;
	/** The channel of the confirmations, as the pull client addresses it; empty leaves the opening alone. */
	#confirmationChannelId: string = '';
	#participantId: number = 0;

	constructor(componentName: string, pageClient: PullClientInstance | null = null)
	{
		this.#componentName = componentName;
		this.#pageClient = pageClient;
	}

	/**
	 * @returns whether the live channel is open; a refused one leaves the block on its last roster.
	 */
	async start(config: PresenceConfig): Promise<boolean>
	{
		const participantId = readParticipantId();
		if (
			this.#config !== null
			|| this.#isStopped
			|| !describesLiveChannel(config)
			|| !applyPresenceConfig(config, participantId)
		)
		{
			return false;
		}

		this.#config = config;
		this.#confirmationChannelId = describesConfirmations(config) ? readConfirmationChannelId(config) : '';
		this.#participantId = participantId;
		this.#bindPageHide();
		this.#bindVisibility();
		if (!document.hidden)
		{
			this.#armHeartbeat();
		}

		// The repair of the live channel belongs to the frequent beat: on the rare one a broken connection
		// would stay broken for minutes. A configuration describing no confirmations keeps that beat where
		// the repair used to live - on the interval of the server.
		this.#confirmationTimer = setInterval(() => {
			void this.#confirm();
		}, this.#confirmationChannelId === '' ? config.heartbeatInterval : config.confirmationInterval);

		// The entry waits for no connection: it depends on no channel of pull, the starting roster arrives by
		// a request of its own, and until the server hears it the neighbours are not told of this opening at
		// all. So it is asked for at once and the channels are opened beside it. The entry is made here once;
		// every request after it belongs to the rare beat alone, and no attempt to connect ever makes one.
		const registration = this.#register();
		const isOpen = await this.#connect();
		await this.#syncConfirmationChannel();
		await registration;

		return isOpen;
	}

	stop(): void
	{
		if (this.#isStopped)
		{
			return;
		}

		this.#isStopped = true;
		this.#pauseHeartbeat();

		if (this.#confirmationTimer !== null)
		{
			clearInterval(this.#confirmationTimer);
			this.#confirmationTimer = null;
		}

		if (this.#pageHideHandler !== null)
		{
			Event.unbind(window, 'pagehide', this.#pageHideHandler);
			this.#pageHideHandler = null;
		}

		if (this.#visibilityHandler !== null)
		{
			Event.unbind(document, 'visibilitychange', this.#visibilityHandler);
			this.#visibilityHandler = null;
		}

		this.#disposeClient();
		this.#disposeConfirmationClient();
		this.#leave();
	}

	/**
	 * Opening the channel is all this does. The repair of a broken connection is made by the frequent
	 * beat, and that one costs the server nothing: a request of the presence is asked for by whoever
	 * opens the channel - the start of the opening - and by the rare beat, never by the repair.
	 */
	async #connect(): Promise<boolean>
	{
		if (this.#isStopped || this.#client !== null)
		{
			return false;
		}

		if (this.#pageClient !== null)
		{
			this.#client = this.#pageClient;
			this.#unsubscribe = this.#pageClient.subscribe(this.#handler) as () => void;

			return !this.#isStopped;
		}

		// The transport is not a part of the header: it arrives with the first channel opened here. A
		// beat which came while it was on its way may have opened the channel already.
		this.#transport ??= await loadPullClient();
		const PullClient = this.#transport;
		if (PullClient === null || this.#isStopped || this.#client !== null)
		{
			return false;
		}

		const client = new PullClient({ skipStorageInit: true });
		this.#client = client;
		this.#ownsClient = true;
		this.#unsubscribe = client.subscribe(this.#handler) as () => void;

		const started = await this.#startClient(client, this.#config?.pullConfig);
		if (this.#client !== client)
		{
			// stopped while the client was connecting
			client.stop(PullClient.CloseReasons.MANUAL, StopReason);

			return false;
		}

		if (started !== true)
		{
			this.#disposeClient();

			return false;
		}

		return !this.#isStopped;
	}

	/**
	 * The connection under the confirmations is held only while there is a neighbour to tell. Alone in the
	 * roster an opening confirms itself to nobody and hears nobody back, so the connection would carry
	 * nothing at all - and a page of an editor already holds two of them.
	 *
	 * Raising it late takes no neighbour off the stack: hiding by silence rests on the opening hearing its
	 * own echo, and until that echo comes `visibleParticipants` shows everyone the roster names.
	 */
	async #syncConfirmationChannel(): Promise<void>
	{
		if (usePresenceStore().hasNeighbours)
		{
			await this.#connectConfirmationChannel();

			return;
		}

		this.#releaseConfirmationChannel();
	}

	/**
	 * The channel of the confirmations is served with the presence configuration and to nobody else, so no
	 * page of an editor listens to it and there is no client to be handed over: the opening connects by
	 * that configuration itself. Without the channel it hears no neighbour at all and keeps everyone of the
	 * roster in the stack.
	 *
	 * A connection which would not open is kept all the same. The client repairs it by a schedule of its
	 * own, with a waiting time that grows, and letting it go here would leave that schedule running with
	 * nobody holding the connection - while the beat would build another one every time it comes round.
	 */
	async #connectConfirmationChannel(): Promise<void>
	{
		if (this.#isStopped || this.#confirmationClient !== null || this.#confirmationChannelId === '')
		{
			return;
		}

		this.#transport ??= await loadPullClient();
		const PullClient = this.#transport;
		if (PullClient === null || this.#isStopped || this.#confirmationClient !== null)
		{
			return;
		}

		const client = new PullClient({ skipStorageInit: true });
		this.#confirmationClient = client;
		this.#confirmationUnsubscribe = client.subscribe(this.#confirmationHandler) as () => void;

		this.#isConnectingConfirmation = true;
		try
		{
			await this.#startClient(client, this.#config?.confirmationChannel);
		}
		finally
		{
			this.#isConnectingConfirmation = false;
		}

		if (this.#confirmationClient !== client)
		{
			// stopped while the client was connecting
			client.stop(PullClient.CloseReasons.MANUAL, StopReason);
		}
	}

	/**
	 * A connection is let go only while it is up. The client closes one by disconnecting it, which leaves
	 * its own reconnection armed, so a broken one let go here would come back with nobody holding it; it is
	 * kept instead, and while it is kept no second one is ever built beside it.
	 */
	#releaseConfirmationChannel(): void
	{
		if (this.#confirmationClient?.isConnected() !== true)
		{
			return;
		}

		this.#disposeConfirmationClient();
	}

	/**
	 * A connection which never answers would hold the attempt forever, and the client would stay in
	 * place, so the beat would keep confirming a registration on a channel delivering nothing. The
	 * wait is given the same span as a presence request; what it does not fit is let go of, and what
	 * becomes of the client is for the caller to decide - the channel of the roster is opened anew by
	 * the next beat, the one of the confirmations is left to the transport to repair.
	 */
	#startClient(client: PullClientInstance, pullConfig: unknown): Promise<boolean>
	{
		let timer: ReturnType<typeof setTimeout> | null = null;

		const connected = client.start(pullConfig).catch(() => false);
		const expired = new Promise((resolve: (value: boolean) => void) => {
			timer = setTimeout(() => resolve(false), this.#requestTimeout() * MillisecondsInSecond);
		});

		return Promise.race([connected, expired]).then((started: unknown) => {
			if (timer !== null)
			{
				clearTimeout(timer);
			}

			return started === true;
		});
	}

	/**
	 * The rare beat confirms the registration on the server. It is made whatever the state of the live
	 * channel: an opening whose channel never opened learns the roster by the answer to this very request,
	 * and a registration left unconfirmed would expire and take that opening out of the roster.
	 *
	 * A beat which finds a request in flight is not dropped: it waits for that request, so the phase of the
	 * interval stays where it is and a lost answer does not cost the registration a whole interval more.
	 */
	async #beat(): Promise<void>
	{
		if (this.#isStopped)
		{
			return;
		}

		if (this.#request !== null)
		{
			this.#isBeatAwaitingAnswer = true;

			return;
		}

		await this.#register();
	}

	/**
	 * The frequent beat repairs a live channel which is not open, moves the moment the stack is judged by,
	 * and tells the neighbours this opening is still here. It asks the server for nothing, save for the one
	 * correction below, which a channel that stays down draws exactly once.
	 */
	async #confirm(): Promise<void>
	{
		if (this.#isStopped)
		{
			return;
		}

		refreshPresenceVisibility();

		if (this.#client === null)
		{
			await this.#connect();
		}

		await this.#syncConfirmationChannel();
		this.#sendConfirmation();
		await this.#correctConfirmingClaim();
	}

	/**
	 * Takes back the claim of the contour the entry made. The entry claims what this opening means to keep,
	 * because a channel is never up that early and an entry claiming nothing leaves the opening unhidable by
	 * its neighbours for a whole beat of the server. An opening whose channel then never came up - or fell
	 * away - has to say so, or the neighbours would hide it by a silence which is its normal state.
	 *
	 * It cannot grow into a request per attempt to connect: the claim is raised again only by a request which
	 * found the contour up, so a channel which stays down is told of once and never again. The correction
	 * comes at the first frequent beat which sees the failure, well inside the span of silence the hiding
	 * needs, and a connection still coming up is not a failure yet.
	 *
	 * An opening alone in its roster holds no connection on purpose, and that is not a failure either: there
	 * is nobody to hide it and nobody it could be hidden from. Correcting it there would put one request on
	 * the server for every opening of a document, which is most of them.
	 */
	async #correctConfirmingClaim(): Promise<void>
	{
		if (
			!this.#claimsConfirming
			|| this.#isConfirming()
			|| this.#isConnectingConfirmation
			|| !usePresenceStore().hasNeighbours
			|| !this.#isRegistered
			|| this.#request !== null
		)
		{
			return;
		}

		await this.#register();
	}

	/**
	 * Nothing is confirmed before the server has answered the entry: this opening holds no place in the
	 * roster yet, and a confirmation about someone outside the roster is dropped by whoever hears it.
	 *
	 * An opening alone in its roster is heard by nobody but itself, so it stays silent, carries none of that
	 * traffic and holds no connection for it. Its own echo stops with it and the hiding goes off with the
	 * echo - which takes nothing away, because a roster of one has nobody to hide. A neighbour joining
	 * publishes the roster to this opening, so the very next beat of the contour raises the channel and
	 * speaks again, and the echo brings the hiding back.
	 */
	#sendConfirmation(): void
	{
		const store = usePresenceStore();
		const client = this.#confirmationClient;
		if (
			client === null
			// a connection which is not up carries nothing and would only pile up publications nobody answers
			|| !this.#isConfirming()
			|| !this.#isRegistered
			|| this.#config === null
			|| !store.hasNeighbours
		)
		{
			return;
		}

		// Every opening of the scope speaks in one channel and nothing of that channel attests who spoke,
		// so the message carries a token of its own: it is what this opening will know its own echo by,
		// and the only part of the message its author cannot claim on behalf of somebody else.
		const echo = createConfirmationEcho();
		const confirmation: PresenceConfirmation = {
			scope: this.#config.scope,
			participantId: this.#participantId,
			echo,
		};
		store.noteConfirmationSent(echo, Date.now());

		try
		{
			// the confirmation travels beside the requests of the presence and holds none of them up
			void client.sendMessageToChannels(
				[this.#confirmationChannelId],
				PresenceConfirmationContract.moduleId,
				PresenceConfirmationContract.command,
				confirmation,
			).catch(() => {});
		}
		catch
		{
			// a client which is not connected sends nothing, and the next beat tries again
		}
	}

	async #register(): Promise<void>
	{
		const actions = this.#config?.actions;
		if (!actions)
		{
			return;
		}

		await this.#send(this.#isRegistered ? actions.heartbeat : actions.enter);
	}

	async #send(action: string): Promise<void>
	{
		if (this.#isStopped || this.#request !== null)
		{
			return;
		}

		if (action === this.#config?.actions.enter)
		{
			// an attempt already counts: a request which arrives late registers this opening anyway
			this.#isRegistered = true;
		}

		const sentAt = Date.now();
		const request = this.#run(action);
		this.#request = request;
		let isProlonged = false;
		try
		{
			isProlonged = await request;
			if (isProlonged && !this.#isStopped)
			{
				this.#prolongedAt = sentAt;
			}
		}
		finally
		{
			this.#request = null;
			this.#resumeAfterRequest(isProlonged);
		}
	}

	/**
	 * @returns whether the server answered that the request prolonged the registration; a refusal, a request
	 *          which failed or ran out of time and a repeat the server throttled prolong nothing.
	 */
	async #run(action: string): Promise<boolean>
	{
		// The entry claims the contour this opening keeps, every request after it tells what the contour
		// really carries. Claiming it at the entry is what lets the neighbours hide this opening by its
		// silence from the very first span of it - the only thing standing in for a leave which never came.
		const isConfirming = action === this.#config?.actions.enter
			? this.#intendsToConfirm()
			: this.#isConfirming()
		;
		this.#claimsConfirming = isConfirming;

		try
		{
			const response = await Ajax.runComponentAction(this.#componentName, action, {
				mode: 'ajax',
				// one request at a time is in flight, so an answer that never comes would silence the
				// channel for good: it is given a span of its own and the next beat replaces it
				timeout: this.#requestTimeout(),
				json: {
					presenceContext: this.#config?.presenceContext,
					// tells the server this opening is behind, so a roster missed across a lost event or a
					// reconnect comes back with the answer instead of waiting for the next join or leave
					clientRevision: usePresenceStore().revision,
					// and whether it keeps the contour of confirmations at all: the neighbours hide by silence
					// only those the server names as keeping it, so an opening which cannot confirm itself
					// says so and is shown until the server itself takes it out of the roster
					isConfirming,
				},
			});
			if (this.#isStopped)
			{
				return false;
			}

			if (response.status === 'success')
			{
				syncPresenceFromPull(response.data);

				return readsAsProlonged(response.data);
			}

			this.#stopOnTerminalRefusal(response);
		}
		catch (error)
		{
			this.#stopOnTerminalRefusal(error);
		}

		return false;
	}

	/**
	 * Whether this opening keeps a contour of confirmations at all: a channel to speak in and a participant
	 * to speak as. Both come from the configuration of the server and from the page, so this is settled
	 * before any connection is tried and holds for as long as the opening lives.
	 */
	#intendsToConfirm(): boolean
	{
		return this.#confirmationChannelId !== '' && this.#participantId > 0;
	}

	/**
	 * Whether the contour actually carries anything right now. A connection kept while it is broken answers
	 * for itself here, so nothing of it is published to a channel delivering nothing and nothing of it is
	 * held up to the server beyond the one correction the frequent beat makes.
	 */
	#isConfirming(): boolean
	{
		return this.#intendsToConfirm() && this.#confirmationClient?.isConnected() === true;
	}

	/**
	 * A request in flight blocks the next one, and the beat of the server is rare enough for a wait tied
	 * to it to last minutes - far longer than any answer of the presence is worth. The span is capped and
	 * follows the beat only while the beat is the shorter of the two.
	 */
	#requestTimeout(): number
	{
		const interval = Math.floor((this.#config?.heartbeatInterval ?? 0) / MillisecondsInSecond);

		return Math.min(RequestTimeoutLimit, Math.max(RequestTimeoutMargin, interval - RequestTimeoutMargin));
	}

	/**
	 * The registration of this opening outlives the page and would sit in the roster until it expires,
	 * so leaving is asked for even after a refusal: the server drops a registration without demanding a
	 * live session. A leave overtaking a request in flight would be undone by it, so it waits for that one.
	 *
	 * A page which is going away waits for nothing and asks for nothing of its own: a browser unloading a
	 * document cancels the requests of that document, and an ordinary call made there is lost exactly in
	 * the commonest way of leaving - closing the tab. The leave is handed to the browser as a beacon
	 * instead, which the browser carries after the document is gone. What such a page gives up is the
	 * ordering: a request in flight could reach the server after the leave and register the opening anew,
	 * and that costs one span of the registration, against a leave which never arrives at all.
	 */
	#leave(): void
	{
		const action = this.#config?.actions.leave;
		if (!action || !this.#isRegistered || this.#hasLeft)
		{
			return;
		}

		this.#hasLeft = true;
		if (this.#isPageGoingAway)
		{
			if (!this.#sendLeaveBeacon(action))
			{
				this.#sendLeave(action);
			}

			return;
		}

		const pending = this.#request;
		if (pending === null)
		{
			this.#sendLeave(action);
		}
		else
		{
			const send = (): void => this.#sendLeave(action);
			pending.then(send, send).catch(() => {});
		}
	}

	#sendLeave(action: string): void
	{
		void Ajax.runComponentAction(this.#componentName, action, {
			mode: 'ajax',
			json: this.#leavePayload(),
		}).catch(() => {});
	}

	/**
	 * Hands the leave to the browser to deliver on its own.
	 *
	 * @returns whether the browser took it over; the delivery itself is never guaranteed, and a browser
	 *          without `sendBeacon` returns false so the caller falls back to the ordinary call. The token
	 *          of the session travels in the address, because a beacon carries no headers of its own.
	 */
	#sendLeaveBeacon(action: string): boolean
	{
		if (!Type.isFunction(navigator?.sendBeacon))
		{
			return false;
		}

		const url = Uri.addParam(AjaxEndpoint, {
			mode: 'ajax',
			c: this.#componentName,
			action,
			sessid: Loc.getMessage(SessionTokenMessageId) ?? '',
		});
		const payload = new Blob(
			[JSON.stringify(this.#leavePayload())],
			{ type: 'application/json' },
		);

		try
		{
			return navigator.sendBeacon(url, payload) === true;
		}
		catch
		{
			// a browser refusing the payload leaves the ordinary call to the caller
			return false;
		}
	}

	#leavePayload(): Record<string, unknown>
	{
		return {
			presenceContext: this.#config?.presenceContext,
			clientRevision: usePresenceStore().revision,
		};
	}

	#stopOnTerminalRefusal(response: unknown): void
	{
		if (hasTerminalError(response))
		{
			this.stop();
		}
	}

	/** Only a client opened here is closed here: the one of the page lives as long as the page does. */
	#disposeClient(): void
	{
		const unsubscribe = this.#unsubscribe;
		this.#unsubscribe = null;
		unsubscribe?.();

		const client = this.#client;
		const ownsClient = this.#ownsClient;
		this.#client = null;
		this.#ownsClient = false;
		if (ownsClient)
		{
			client?.stop(this.#transport?.CloseReasons.MANUAL, StopReason);
		}
	}

	/** The client of the confirmations belongs to the header alone, so it is always closed here. */
	#disposeConfirmationClient(): void
	{
		const unsubscribe = this.#confirmationUnsubscribe;
		this.#confirmationUnsubscribe = null;
		unsubscribe?.();

		const client = this.#confirmationClient;
		this.#confirmationClient = null;
		client?.stop(this.#transport?.CloseReasons.MANUAL, StopReason);
	}

	#bindPageHide(): void
	{
		this.#pageHideHandler = (): void => {
			this.#isPageGoingAway = true;
			this.stop();
		};
		Event.bind(window, 'pagehide', this.#pageHideHandler);
	}

	/**
	 * A hidden tab spares the server its rare beat; the frequent beat of the contour asks the server for
	 * nothing and keeps going. A tab shown again keeps the schedule of its last request which prolonged the
	 * registration by the answer of the server: it beats at once when there was no such request or a whole
	 * interval has passed since it - so a registration which expired meanwhile is restored by that very beat -
	 * and otherwise beats when the interval runs out, yet never later than an interval after the showing.
	 * No beat - neither one at once nor one by the timer - is lost to a request in flight: the tab waits for its
	 * answer and judges again, so a request which prolonged the registration defers the beat and one which did
	 * not is followed by it at once.
	 * Hiding the tab again cancels a beat still waiting, so frequent switching adds no requests.
	 */
	#bindVisibility(): void
	{
		this.#visibilityHandler = (): void => {
			if (this.#isStopped)
			{
				return;
			}

			if (document.hidden)
			{
				this.#pauseHeartbeat();

				return;
			}

			this.#resumeHeartbeat();
		};
		Event.bind(document, 'visibilitychange', this.#visibilityHandler);
	}

	#armHeartbeat(): void
	{
		if (this.#heartbeatTimer !== null || this.#isStopped || this.#config === null)
		{
			return;
		}

		this.#heartbeatTimer = setInterval(() => {
			void this.#beat();
		}, this.#config.heartbeatInterval);
	}

	#resumeHeartbeat(shownAt: number = Date.now()): void
	{
		if (
			this.#isStopped
			|| this.#config === null
			|| this.#heartbeatTimer !== null
			|| this.#deferredBeatTimer !== null
			|| this.#shownBeforeAnswerAt !== null
		)
		{
			return;
		}

		const interval = this.#config.heartbeatInterval;
		const prolongedAt = this.#prolongedAt;
		if (prolongedAt === null || Date.now() - prolongedAt >= interval)
		{
			if (this.#request !== null)
			{
				this.#shownBeforeAnswerAt = shownAt;

				return;
			}

			void this.#beat();
			this.#armHeartbeat();

			return;
		}

		// counting from the showing as well keeps the beat within an interval of it when the clock went back
		const delay = Math.min(prolongedAt, shownAt) + interval - Date.now();
		this.#deferredBeatTimer = setTimeout(() => {
			this.#deferredBeatTimer = null;
			void this.#beat();
			this.#armHeartbeat();
		}, delay);
	}

	/**
	 * A tab shown while the request was in flight armed no timer, so it never also has a beat by the timer waiting:
	 * the two cannot add up to a second beat.
	 */
	#resumeAfterRequest(isProlonged: boolean): void
	{
		const isBeatAwaitingAnswer = this.#isBeatAwaitingAnswer;
		this.#isBeatAwaitingAnswer = false;

		const shownAt = this.#shownBeforeAnswerAt;
		if (shownAt !== null)
		{
			this.#shownBeforeAnswerAt = null;
			this.#resumeHeartbeat(shownAt);

			return;
		}

		// the timer is left as it is: the beat which waited keeps the phase of the interval
		if (isBeatAwaitingAnswer && !isProlonged)
		{
			void this.#beat();
		}
	}

	#pauseHeartbeat(): void
	{
		this.#shownBeforeAnswerAt = null;
		this.#isBeatAwaitingAnswer = false;
		if (this.#heartbeatTimer !== null)
		{
			clearInterval(this.#heartbeatTimer);
			this.#heartbeatTimer = null;
		}

		if (this.#deferredBeatTimer !== null)
		{
			clearTimeout(this.#deferredBeatTimer);
			this.#deferredBeatTimer = null;
		}
	}
}

/**
 * The lifecycle of the registration comes from the server as well, and the header expects the actions
 * it knows: a configuration describing anything else is not a channel this header can hold.
 */
function describesLiveChannel(config: PresenceConfig): boolean
{
	if (!Type.isPlainObject(config) || !Type.isPlainObject(config.pullConfig))
	{
		return false;
	}

	return Type.isStringFilled(config.presenceContext)
		&& Type.isNumber(config.heartbeatInterval)
		&& Number.isFinite(config.heartbeatInterval)
		&& config.heartbeatInterval > 0
		&& Type.isPlainObject(config.actions)
		&& config.actions.enter === PresenceActionContract.enter
		&& config.actions.heartbeat === PresenceActionContract.heartbeat
		&& config.actions.leave === PresenceActionContract.leave
	;
}

/**
 * The confirmations of the neighbours are a contour of their own, so a configuration describing none of
 * them - a server rolled back to the previous one among such cases - takes no presence away: the opening
 * keeps the roster of the server and shows everyone it names.
 */
function describesConfirmations(config: PresenceConfig): boolean
{
	return config.confirmationCommand === PresenceConfirmationContract.command
		&& Type.isNumber(config.confirmationInterval)
		&& Number.isFinite(config.confirmationInterval)
		&& config.confirmationInterval > 0
		&& Type.isNumber(config.confirmationTtl)
		&& Number.isFinite(config.confirmationTtl)
		&& config.confirmationTtl > 0
	;
}

/**
 * The channel of the confirmations as the pull client addresses it. The server builds the configuration
 * of that channel whole, and the identifier a message is sent to is read from it - the header composes
 * no channel names of its own.
 */
function readConfirmationChannelId(config: PresenceConfig): string
{
	if (!Type.isPlainObject(config.confirmationChannel))
	{
		return '';
	}

	const channels = (config.confirmationChannel as { channels?: { private?: { public_id?: unknown } } }).channels;
	const publicId = channels?.private?.public_id;

	return Type.isStringFilled(publicId) ? publicId as string : '';
}

/**
 * The token of one confirmation. It is minted for a single message and never reused, so recognizing it
 * proves that this very message went out and came back - which is what the opening needs of it. The
 * generator of the platform is used where the browser offers one; the fallback only has to be unlikely to
 * repeat, because a token neither authorizes anything nor stays valid longer than one span of silence.
 */
function createConfirmationEcho(): string
{
	const randomSource = globalThis.crypto;
	if (!Type.isFunction(randomSource?.getRandomValues))
	{
		return Text.getRandom(EchoTokenLength);
	}

	const bytes = randomSource.getRandomValues(new Uint8Array(EchoTokenLength / 2));

	return Array.from(bytes, (byte: number) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Whom this opening confirms itself as. The server publishes the roster by the identifiers of the users,
 * and the page knows the one it belongs to; an opening which does not simply stays silent, and its
 * neighbours keep it in their stacks on the roster of the server alone.
 */
function readParticipantId(): number
{
	const participantId = Number.parseInt(String(Loc.getMessage('USER_ID') ?? ''), 10);

	return Number.isInteger(participantId) && participantId > 0 ? participantId : 0;
}

/**
 * A server which does not tell whether the request prolonged the registration - an older one - prolonged it,
 * so only an explicit refusal of the throttle counts against it.
 */
function readsAsProlonged(data: unknown): boolean
{
	return !(Type.isPlainObject(data) && (data as { isProlonged?: unknown }).isProlonged === false);
}

function hasTerminalError(response: unknown): boolean
{
	const container = response as { errors?: unknown } | null;
	let errors: unknown[] = [response];
	if (Type.isArray(container?.errors))
	{
		errors = container?.errors as unknown[];
	}
	else if (Type.isArray(response))
	{
		errors = response as unknown[];
	}

	return errors.some((error: unknown) => TerminalErrorCodes.has((error as { code?: string })?.code ?? ''));
}

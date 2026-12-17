import { Loc, Text } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { toConnectionStatus } from 'biconnector.ai-agent-connection-status';

import { PopupView, type PopupViewState } from './component/popup/popup';
import { Surface } from './component/surface/surface';
import {
	PopupState,
	type ConnectionSnapshot,
	type ConnectionTransport,
	type RefusalDisplay,
	RefusalTextSource,
} from './const/connection';
import { Connection } from './feature/connection/connection';
import { connectionService } from './infrastructure/service/connection/connection';

// What the host of the action shows of the connection next to it.
export type AgentConnectionStatus = {
	connected: boolean,
	expiresAt: string | null,
};

export type AiAgentConnectionParams = {
	anchor: HTMLElement,
	transport?: ConnectionTransport | null,
	// The popup learned the status of the connection anew: read at the opening, issued, reissued.
	onStatusChange?: ((status: AgentConnectionStatus) => void) | null,
	// The popup opens in the middle of the screen, not under the anchor.
	centered?: boolean,
};

// States that settle the status of the connection. The waiting states, the refusals and the unknown result
// say nothing certain of it, so the host keeps what it was told last.
const CONNECTED_STATES: ReadonlySet<PopupState> = new Set([
	PopupState.CommandIssued,
	PopupState.ConnectionExists,
	PopupState.ActiveConnection,
]);

const STATUS_STATES: ReadonlySet<PopupState> = new Set([...CONNECTED_STATES, PopupState.OperationsBeforeIssue]);

const NOT_CONNECTED: AgentConnectionStatus = Object.freeze({ connected: false, expiresAt: null });

// What a screen reader hears of a state. The waiting states share one phrase, and the refusals are told by
// their own text, so neither has a key here.
const STATE_ANNOUNCEMENT_KEY: Readonly<Partial<Record<PopupState, string>>> = Object.freeze({
	[PopupState.AwaitState]: 'BICONNECTOR_AGENT_CONNECTION_STATE_LOADING_ARIA',
	[PopupState.AwaitIssue]: 'BICONNECTOR_AGENT_CONNECTION_STATE_LOADING_ARIA',
	[PopupState.AwaitReissue]: 'BICONNECTOR_AGENT_CONNECTION_STATE_LOADING_ARIA',
	[PopupState.OperationsBeforeIssue]: 'BICONNECTOR_AGENT_CONNECTION_STATE_OPERATIONS_ARIA',
	[PopupState.CommandIssued]: 'BICONNECTOR_AGENT_CONNECTION_STATE_COMMAND_ISSUED_ARIA',
	[PopupState.ConnectionExists]: 'BICONNECTOR_AGENT_CONNECTION_STATE_CONNECTED_ARIA',
	[PopupState.ActiveConnection]: 'BICONNECTOR_AGENT_CONNECTION_STATE_CONNECTED_ARIA',
	[PopupState.UnknownResult]: 'BICONNECTOR_AGENT_CONNECTION_UNKNOWN_RESULT_ACCESS',
});

const REFUSAL_FALLBACK_KEY = 'BICONNECTOR_AGENT_CONNECTION_ERROR';

// The server text of a refusal arrives encoded for the markup, and the announcement is plain text.
const getAnnouncement = (view: PopupViewState): string => {
	const key = STATE_ANNOUNCEMENT_KEY[view.state];
	if (key !== undefined)
	{
		return Loc.getMessage(key) ?? '';
	}

	const text = 'refusal' in view ? view.refusal?.text ?? null : null;
	if (text === null)
	{
		return Loc.getMessage(REFUSAL_FALLBACK_KEY) ?? '';
	}

	return text.source === RefusalTextSource.Server ? Text.decode(text.value) : text.value;
};

/**
 * The facade of the extension: it joins the scenarios, the view and the surface and holds no state of the
 * popup. The state of the popup and the secret belong to the scenarios, the markup to the view, the placement
 * and the ban on closing to the surface; the facade only carries the changes of the one to the others and
 * remembers the last status it reported to the host.
 */
export class AiAgentConnection
{
	#anchor: HTMLElement;
	#transport: ConnectionTransport;
	#connection: Connection | null;
	#view: PopupView | null = null;
	#surface: Surface | null = null;
	#onStatusChange: ((status: AgentConnectionStatus) => void) | null;
	#lastStatus: AgentConnectionStatus | null = null;
	#announcedState: PopupState | null = null;
	#centered: boolean;

	constructor(params: AiAgentConnectionParams)
	{
		this.#anchor = params.anchor;
		this.#centered = params.centered === true;
		this.#transport = params.transport ?? connectionService;
		this.#onStatusChange = params.onStatusChange ?? null;
		this.#connection = new Connection(this.#transport, this.#handleStateChange);
	}

	// The status for the host without the popup: the same reading the opening makes, and nothing of it reaches
	// the state of the popup. A refusal of the reading tells nothing of a connection, so none is claimed.
	async readStatus(): Promise<AgentConnectionStatus>
	{
		try
		{
			return this.#rememberStatus(toConnectionStatus(await this.#transport.getState()));
		}
		catch
		{
			return this.#rememberStatus(NOT_CONNECTED);
		}
	}

	// What the host was handed last, by either route: the reporting of the popup compares against it.
	#rememberStatus(status: AgentConnectionStatus): AgentConnectionStatus
	{
		this.#lastStatus = { ...status };

		return { ...status };
	}

	// The host redraws its action and hands the new node in, the popup on the screen included: the bubble
	// follows the new node and the focus returns to it at the closing.
	setAnchor(anchor: HTMLElement): void
	{
		this.#anchor = anchor;
		this.#surface?.setAnchor(anchor);
	}

	// The state is reread at every opening, and the rereading is a scenario: the popup goes up first so that
	// the waiting for the answer is seen inside it.
	show(): void
	{
		const connection = this.#connection;
		if (connection === null)
		{
			return;
		}

		const surface = this.#ensureSurface(this.#ensureView());

		// A popup already on the screen is not opened a second time. While a changing request is unfinished
		// the popup may not be closed at all (AC-012), so the action in the header is the only live element
		// left, and a press of it would otherwise start the scenario anew: the answer of the request already
		// sent would be dropped by the generation and the command issued on the server lost with it.
		if (surface.isShown() || connection.isChanging())
		{
			return;
		}

		surface.show();
		connection.open();
	}

	// A destroyed facade is inert: the header owner raises a new one instead of reusing this. Destroying the
	// surface takes the popup off the screen, and the closing wipes the state and the drawn nodes with it.
	destroy(): void
	{
		this.#surface?.destroy();
		this.#surface = null;
		this.#view = null;
		this.#connection = null;
	}

	#handleStateChange = (): void => {
		const connection = this.#connection;
		const view = this.#view;
		if (connection === null || view === null)
		{
			return;
		}

		// A closed popup shows nothing at all: the nodes die together with the state they were drawn from,
		// the field the command was copied from included.
		if (this.#surface?.isShown() !== true)
		{
			view.clear();
			this.#announcedState = null;

			return;
		}

		const state = connection.getState();
		const viewState = this.#toViewState(
			state,
			connection.getSnapshot(),
			connection.getRefusal(),
			connection.isConnectionAssured(),
		);
		if (viewState !== null)
		{
			this.#paint(view, this.#surface, viewState);
		}

		// The ban on closing follows the unfinished changing request, and the surface reads no sign of the
		// scenario itself (AC-012).
		const closable = state !== PopupState.AwaitIssue && state !== PopupState.AwaitReissue;
		this.#surface.setClosable(closable);
		view.setClosable(closable);

		this.#reportStatus(state, connection.getSnapshot());
	};

	// The host hears of a change and not of every repainting: the same status twice is reported once.
	#reportStatus(state: PopupState, snapshot: ConnectionSnapshot): void
	{
		if (this.#onStatusChange === null || !STATUS_STATES.has(state))
		{
			return;
		}

		const connected = CONNECTED_STATES.has(state);
		const status: AgentConnectionStatus = { connected, expiresAt: connected ? snapshot.expiresAt : null };
		if (this.#lastStatus?.connected === status.connected && this.#lastStatus.expiresAt === status.expiresAt)
		{
			return;
		}

		this.#lastStatus = status;
		this.#onStatusChange({ ...status });
	}

	// The redraw destroys the node in focus. The focus is brought back into the bubble when it stood there or
	// fell onto the body; a focus that left the popup - into the frame of the report and the like - stays.
	#paint(view: PopupView, surface: Surface, viewState: PopupViewState): void
	{
		const bubble = view.getBubble();
		const wasInside = bubble.contains(document.activeElement);

		view.setState(viewState);

		const activeElement = document.activeElement;
		if (wasInside || activeElement === null || activeElement === document.body)
		{
			surface.focusContent();
		}

		if (viewState.state !== this.#announcedState)
		{
			this.#announcedState = viewState.state;
			LiveAnnouncer.announce(getAnnouncement(viewState));
		}
	}

	// Every state of the model gets its payload here; where the payload the state needs is missing, nothing
	// is painted and the popup keeps what it already shows.
	#toViewState(
		state: PopupState,
		snapshot: ConnectionSnapshot,
		refusal: RefusalDisplay | null,
		connectionAssured: boolean,
	): PopupViewState | null
	{
		switch (state)
		{
			case PopupState.AwaitState:
				return { state };

			case PopupState.OperationsBeforeIssue:
			case PopupState.AwaitIssue:
				return { state };

			case PopupState.CommandIssued:
				return snapshot.command === null
					? null
					: {
						state,
						command: snapshot.command,
						expiresAt: snapshot.expiresAt,
						reissued: this.#connection?.isReissued() === true,
					}
				;

			case PopupState.ConnectionExists:
			case PopupState.ActiveConnection:
				return { state, connection: snapshot };

			// The waiting for the reissue keeps the screen it was started from. Started where the connection
			// was not assured - the unknown result or the doubt the server itself raised - it carries no
			// connection to draw: for that whole time the popup must not say that the connection holds
			// (AC-020, AC-033).
			case PopupState.AwaitReissue:
				return { state, connection: connectionAssured ? snapshot : null };

			case PopupState.GatewayRefusal:
			case PopupState.AdapterRefusal:
			case PopupState.TechnicalRefusal:
			case PopupState.PreviousConnectionInDoubt:
				return refusal === null ? null : { state, refusal };

			// UnknownResult, the last member of the union: the refusal beside it is a later one and an
			// addition to it, so more often than not there is none.
			default:
				return { state: PopupState.UnknownResult, refusal };
		}
	}

	#ensureView(): PopupView
	{
		this.#view ??= new PopupView({
			onIssue: (): void => this.#connection?.issue(),
			onReissue: (): void => this.#connection?.reissue(),
			onRetry: (): void => this.#connection?.retry(),
			onClose: this.#centered ? (): void => this.#surface?.close() : null,
		});

		return this.#view;
	}

	#ensureSurface(view: PopupView): Surface
	{
		this.#surface ??= new Surface({
			anchor: this.#anchor,
			bubble: view.getBubble(),
			onClose: (): void => this.#connection?.close(),
			centered: this.#centered,
		});

		return this.#surface;
	}
}

/* eslint-disable */
type AiAgentConnectionParams = {
	anchor: HTMLElement;
	transport?: ConnectionTransport | null;
	onStatusChange?: ((status: AgentConnectionStatus) => void) | null;
	centered?: boolean;
};

type ConnectionTransport = {
	getState(): Promise<ConnectionResponse>;
	issue(): Promise<ConnectionResponse>;
	reissue(): Promise<ConnectionResponse>;
};

type ConnectionResponse = {
	status: string;
	data: {
		[field: string]: unknown;
	} | null;
	errors: {
		code: string;
		[field: string]: unknown;
	}[];
};

type AgentConnectionStatus = {
	connected: boolean;
	expiresAt: string | null;
};

declare namespace BX.BIConnector {
	/**
	 * The facade of the extension: it joins the scenarios, the view and the surface and holds no state of the
	 * popup. The state of the popup and the secret belong to the scenarios, the markup to the view, the placement
	 * and the ban on closing to the surface; the facade only carries the changes of the one to the others and
	 * remembers the last status it reported to the host.
	 */
	class AiAgentConnection {
		constructor(params: AiAgentConnectionParams);
		readStatus(): Promise<AgentConnectionStatus>;
		setAnchor(anchor: HTMLElement): void;
		show(): void;
		destroy(): void;
	}
}

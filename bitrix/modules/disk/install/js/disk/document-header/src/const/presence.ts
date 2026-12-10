/**
 * The live channel of the roster. The server sends the name of the command in the presence
 * configuration of the opening; the header keeps the expected value here and compares the two, so the
 * name is never written down a second time.
 */
export const PresencePullContract = Object.freeze({
	moduleId: 'disk',
	command: 'documentPresence',
} as const);

/**
 * The registration of the opening in the roster. The shell of the page serves these actions, and the
 * server sends their names in the same configuration - the header only compares them with what it
 * expects, exactly as it does with the name of the pull command.
 */
export const PresenceActionContract = Object.freeze({
	enter: 'presenceEnter',
	heartbeat: 'presenceHeartbeat',
	leave: 'presenceLeave',
} as const);

/**
 * The confirmation an opening sends to its neighbours in the channel of the confirmations. The name of
 * the command travels in the presence configuration as well, and the header compares the two exactly as
 * it does with the name of the roster command.
 */
export const PresenceConfirmationContract = Object.freeze({
	moduleId: 'disk',
	command: 'documentPresenceConfirm',
} as const);

/**
 * A confirmation is a message of a browser, and the header says so when it subscribes: a message of the
 * channel of the confirmations then has no path to the one the roster of the server arrives by. The value
 * repeats `PullClient.SubscriptionType.Client`, written here because the transport is loaded on demand.
 */
export const PresenceConfirmationSubscriptionType = 'client';

export type PresenceActions = {
	enter: string,
	heartbeat: string,
	leave: string,
};

/**
 * What one opening tells its neighbours: the scope it belongs to, who confirms themselves and the token
 * of this very message - and nothing else, no name, no avatar, no revision. Such a message only postpones
 * the hiding of someone the server has already published.
 *
 * The token is minted for one message and never reused. Nothing about a neighbour can be proved by it -
 * the channel carries every message to everyone - but an opening recognizes its own message by it, and
 * the identifier of the sender, which anybody may write anything into, proves nothing at all.
 */
export type PresenceConfirmation = {
	scope: string,
	participantId: number,
	echo: string,
};

/** The part of the presence configuration of the server the header itself reads. */
export type PresenceConfig = {
	enabled: boolean,
	moduleId: string,
	command: string,
	scope: string,
	// the channel of the recipient, as the pull client of the page expects it
	pullConfig: Record<string, unknown>,
	// the signed binding of this opening; the server answers no presence request without it
	presenceContext: string,
	// how often the registration of the opening has to be confirmed, in milliseconds
	heartbeatInterval: number,
	// how often the opening confirms itself to its neighbours, in milliseconds
	confirmationInterval: number,
	// how long a neighbour stays in the stack after the confirmation last heard from it, in milliseconds
	confirmationTtl: number,
	confirmationCommand: string,
	// the channel the confirmations travel through; null leaves the opening without them
	confirmationChannel: Record<string, unknown> | null,
	actions: PresenceActions,
};

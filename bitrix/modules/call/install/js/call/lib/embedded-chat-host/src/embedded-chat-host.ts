/**
 * `uuid` is the key of a JWT call, `id` the key of a call of the legacy engine; either may be missing.
 * A key with neither part names a call not known yet: it matches no row, and its watch ends on a refusal only.
 */
export type EmbeddedCallKey = {
	uuid: string | null;
	id: number | null;
};

export type EmbeddedCallWatchOutcome = 'shown' | 'refused';

/**
 * The embedded chat of a page, as the call manager sees it: the dialog it shows, whether the reader sees it at all,
 * the call shown right now, the call watched until it is shown or refused. A watch reports one outcome at most,
 * and none after its stop. A chat out of sight still tells its dialog and shows a row: only the call manager knows
 * whether the reader asked to see the chat.
 */
export type EmbeddedChatHost = {
	getEmbeddedDialogId(): string | null;
	isEmbeddedChatVisible(): boolean;
	showCall(key: EmbeddedCallKey): boolean;
	watchCall(key: EmbeddedCallKey, onOutcome: (outcome: EmbeddedCallWatchOutcome) => void): () => void;
};

type Registration = {
	host: EmbeddedChatHost;
};

let current: Registration | null = null;

/**
 * A deliberate service locator: the page that owns the embedded chat and the call manager have no common
 * composition root, and the page lives before the manager is loaded. The manager asks for the host on every
 * call instead of being told about it.
 */
export const EmbeddedChatHostRegistry = {
	register(host: EmbeddedChatHost): () => void
	{
		const registration: Registration = { host };
		current = registration;

		return (): void => {
			if (current === registration)
			{
				current = null;
			}
		};
	},

	get(): EmbeddedChatHost | null
	{
		return current?.host ?? null;
	},

	resetForTests(): void
	{
		current = null;
	},
};

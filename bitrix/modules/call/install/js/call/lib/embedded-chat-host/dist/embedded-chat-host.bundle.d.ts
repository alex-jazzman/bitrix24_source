/* eslint-disable */
/**
 * `uuid` is the key of a JWT call, `id` the key of a call of the legacy engine; either may be missing.
 * A key with neither part names a call not known yet: it matches no row, and its watch ends on a refusal only.
 */
type EmbeddedCallKey = {
	uuid: string | null;
	id: number | null;
};

type EmbeddedCallWatchOutcome = 'shown' | 'refused';

/**
 * The embedded chat of a page, as the call manager sees it: the dialog it shows, whether the reader sees it at all,
 * the call shown right now, the call watched until it is shown or refused. A watch reports one outcome at most,
 * and none after its stop. A chat out of sight still tells its dialog and shows a row: only the call manager knows
 * whether the reader asked to see the chat.
 */
type EmbeddedChatHost = {
	getEmbeddedDialogId(): string | null;
	isEmbeddedChatVisible(): boolean;
	showCall(key: EmbeddedCallKey): boolean;
	watchCall(key: EmbeddedCallKey, onOutcome: (outcome: EmbeddedCallWatchOutcome) => void): () => void;
};

declare namespace BX.Call.Lib {
	/**
	 * A deliberate service locator: the page that owns the embedded chat and the call manager have no common
	 * composition root, and the page lives before the manager is loaded. The manager asks for the host on every
	 * call instead of being told about it.
	 */
	const EmbeddedChatHostRegistry: {
		register(host: EmbeddedChatHost): () => void;
		get(): EmbeddedChatHost | null;
		resetForTests(): void;
	};
}

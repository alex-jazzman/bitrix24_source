// The port of the chat of the right column: the view layer declares what it needs, the composition root
// decides who satisfies it. The messenger is never named here.
//
// Kept apart from PhoneCallStarter: the panel lives from the choice of a row until the choice changes or
// the page is left, while a call by a phone is a single action with no state behind it.

export type ChatPanelMountPayload = {
	// the node the host of the column owns; whatever ends up inside it belongs to the chat
	container: HTMLElement;
	// null when the row carries no dialog at all
	dialogId: string | null;
	// the chat could not be shown; the reason does not cross the border of the port
	onUnavailable: () => void;
};

// Rules both methods are bound by. They belong to the contract and not to whoever implements it: without
// them two quick presses leave a chat nobody can reach, with its subscriptions still running.
//
//   1. Operations run in the order they were asked for. The queue is kept by the port: a mount is
//      asynchronous, and an unmount has to stand behind it instead of beside it.
//   2. An unmount asked for while a mount runs means "once the current operation is over, nothing is left
//      mounted". A mount in flight is cancelled by nobody: neither the loading of an extension nor the
//      start of the messenger can be interrupted. The unmount runs next and takes away what it left.
//   3. A request gone stale does no work: displaced by a newer call by the time of its turn, it leaves in
//      silence.
//   4. Neither method rejects. A failure is put out inside the port: the reason goes to the log, and
//      onUnavailable is called.
//   5. The promise resolves once the operation ended one of three ways: the chat is mounted; the chat could
//      not be shown and onUnavailable was called; a newer request displaced it.
//   6. An unmount with nothing mounted does nothing and starts nothing.
export type ChatPanel = {
	mount: (payload: ChatPanelMountPayload) => Promise<void>;
	unmount: () => Promise<void>;
};

// The provider and the consumer live in different extensions, so the key is declared once here.
export const ChatPanelKey = 'chatPanel';

import { Reflection, Type } from 'main.core';

// syncconnector.embed is absent from documents its own embedding refuses - a slider, admin pages, a user it does
// not let in - so its published functions are looked up instead of being declared a dependency.
const GET_CONNECTION = 'BX.SyncConnector.getConnection';
const JOIN_CALL = 'BX.SyncConnector.joinCall';

export const SyncEmbedEvent = Object.freeze({
	Connected: 'BX.SyncConnector.Embed:connected',
	Disconnected: 'BX.SyncConnector.Embed:disconnected',
} as const);

const MESSAGE_TYPE_START = 'START';
const ROOM_URL_PATTERN = /^https?:\/\//i;

export type SyncCallParams = {
	messageType?: unknown,
	syncCallKey?: unknown,
	roomUrl?: unknown,
};

export type SyncCallAction = { kind: 'sdk', callKey: string } | { kind: 'link', url: string } | null;

type JoinCall = (callId: string) => Promise<void>;

/**
 * What a click on a message of a call of Sync does (spec 2026-10-30, section 2): the start enters the call through
 * the web SDK of the page, or - without its session - opens the room of a group chat; a personal dialog without the
 * session and an end of a call do nothing.
 */
export class SyncCallEntry
{
	static actionOf(params: SyncCallParams, chat: { isPrivateChat: boolean, hasSession: boolean }): SyncCallAction
	{
		if (params.messageType !== MESSAGE_TYPE_START)
		{
			return null;
		}

		if (chat.hasSession && Type.isStringFilled(params.syncCallKey))
		{
			return { kind: 'sdk', callKey: params.syncCallKey };
		}

		if (!chat.isPrivateChat && Type.isStringFilled(params.roomUrl) && ROOM_URL_PATTERN.test(params.roomUrl))
		{
			return { kind: 'link', url: params.roomUrl };
		}

		return null;
	}

	/** The page holds a session of the web SDK, and syncconnector published the entry. */
	static hasSession(): boolean
	{
		const getConnection = Reflection.getClass(GET_CONNECTION);

		return (
			Type.isFunction(getConnection)
			&& Type.isFunction(Reflection.getClass(JOIN_CALL))
			&& getConnection() !== null
		);
	}

	/**
	 * Runs the action inside the click that asked for it: nothing is awaited before the SDK or the window, or the
	 * browser blocks the tab. A refusal to enter is not reported: the click just does nothing.
	 */
	static run(action: NonNullable<SyncCallAction>): void
	{
		if (action.kind === 'link')
		{
			window.open(action.url, '_blank', 'noopener,noreferrer');

			return;
		}

		const joinCall = Reflection.getClass(JOIN_CALL);
		if (!Type.isFunction(joinCall))
		{
			return;
		}

		void (joinCall as JoinCall)(action.callKey).catch(() => {
			// The SDK shows the reason in the call tab itself when it can; any other rare refusal does nothing
		});
	}
}

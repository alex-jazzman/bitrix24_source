import { Extension, Loc, Reflection, Runtime, Type } from 'main.core';

const SYNC_CALL_STARTER = 'BX.SyncConnector.startCall';
const CALL_MANAGER = 'BX.Messenger.v2.Lib.CallManager';
const NOTIFICATION_CENTER = 'BX.UI.Notification.Center';
const NOTIFICATION_EXTENSION = 'ui.notification';

// Values of ChatType from im.v2.const, which this facade does not depend on
export const PRIVATE_CHAT_TYPE = 'user';
const VIDEOCONF_CHAT_TYPE = 'videoconf';

// Shape of the public method of syncconnector; see its call-start-api spec for the contract
type SyncCallTarget = { type: 'chat', chatId: number } | { type: 'user', userId: number | string };
type SyncCallStarter = (target: SyncCallTarget) => Promise<{ callId: string }>;

type LegacyCallManager = {
	hasCurrentCall: () => boolean,
	hasActiveCurrentCall: (dialogId: string) => boolean,
	hasActiveAnotherCall: (dialogId: string) => boolean,
	hasActiveCallInDialog: (dialogId: string) => boolean,
};

export type SyncPrimaryCallOptions = {
	beforeRequest?: boolean,
};

export type SyncCallMenuItemOptions = {
	withoutCurrentCall?: boolean,
};

/**
 * A call of Sync started through the facade instead of a call of the messenger.
 * The call module, the messenger and syncconnector are looked up at runtime: the facade is loaded on every page
 * and depends on none of them.
 */
export class SyncCall
{
	#startInFlight: boolean = false;

	/**
	 * A call in a chat of this type goes to Sync: a private chat and a group chat alike, a videoconference never.
	 * With `beforeRequest` it is asked in a click, before the request of a chat: the browser must report
	 * the activation of the click, and the user must have no call of their own.
	 */
	isPrimary(chatType: string, options: SyncPrimaryCallOptions = {}): boolean
	{
		if (chatType === VIDEOCONF_CHAT_TYPE)
		{
			return false;
		}

		if (!this.#isFlagEnabled() || this.#getStarter() === null)
		{
			return false;
		}

		if (options?.beforeRequest !== true)
		{
			return true;
		}

		return this.#hasActivationApi() && !this.#getCallManager()?.hasCurrentCall();
	}

	/**
	 * The item of Sync in the menu of a call may be offered: the flag of the user and the start function
	 * of the SDK on the page. Whether the chat already goes to Sync by its main button is asked by the facade.
	 */
	isMenuItemEnabled(): boolean
	{
		return this.#isMenuItemFlagEnabled() && this.#getStarter() !== null;
	}

	/**
	 * A private chat is called by its companion, not by the chat.
	 */
	isPrivateChat(chatType: string): boolean
	{
		return chatType === PRIVATE_CHAT_TYPE;
	}

	/**
	 * A call of the messenger of the user in this tab.
	 */
	hasCurrentCall(): boolean
	{
		return Boolean(this.#getCallManager()?.hasCurrentCall());
	}

	/**
	 * The tab of Sync opens only while the click that asked for it is still in effect for the window.
	 */
	hasActivation(): boolean
	{
		return window.navigator.userActivation?.isActive === true;
	}

	isStartInFlight(): boolean
	{
		return this.#startInFlight;
	}

	/**
	 * A call of the messenger in the dialog, own or started by others.
	 */
	hasLegacyCallInDialog(dialogId: string): boolean
	{
		return Boolean(this.#getCallManager()?.hasActiveCallInDialog(dialogId));
	}

	/**
	 * A call of the messenger the user must keep to: any in the dialog, or their own in another one.
	 */
	hasLegacyCall(dialogId: string): boolean
	{
		const callManager = this.#getCallManager();

		return Boolean(
			callManager?.hasActiveCallInDialog(dialogId)
			|| callManager?.hasActiveCurrentCall(dialogId)
			|| callManager?.hasActiveAnotherCall(dialogId),
		);
	}

	/**
	 * The SDK opens the tab of the caller before it awaits anything, and a browser allows that only inside
	 * the click that asked for it: call this with nothing awaited since the click.
	 */
	start(chatId: number): void
	{
		this.#startTarget({ type: 'chat', chatId });
	}

	/**
	 * Starts a call of Sync with the user. Like the start in a chat, call this with nothing awaited since the click.
	 * One start at a time: a start, in a chat or with a user, made while another one is in flight is ignored,
	 * so a double click or a repeated Enter opens one tab of Sync.
	 */
	startUserCall(userId: number | string): void
	{
		if (this.#startInFlight)
		{
			return;
		}

		this.#startTarget({ type: 'user', userId });
	}

	#startTarget(target: SyncCallTarget): void
	{
		const startCall = this.#getStarter();
		if (startCall === null)
		{
			this.#notifyStartError();

			return;
		}

		this.#startInFlight = true;
		void startCall(target)
			.catch((error: ?{ reasonSentToTab?: mixed }) => this.#handleStartError(error))
			.finally(() => {
				this.#startInFlight = false;
			})
		;
	}

	// Read on every check: the settings are replaced whole in the tests of the consumers
	#isFlagEnabled(): boolean
	{
		return Extension.getSettings('im.public').get('syncPrimaryCallEnabled', false) === true;
	}

	#isMenuItemFlagEnabled(): boolean
	{
		return Extension.getSettings('im.public').get('syncCallEnabled', false) === true;
	}

	#hasActivationApi(): boolean
	{
		return !Type.isNil(window.navigator.userActivation);
	}

	/**
	 * syncconnector.embed is absent from documents its own embedding refuses, so the published function
	 * is looked up instead of being declared a dependency.
	 */
	#getStarter(): ?SyncCallStarter
	{
		const starter = Reflection.getClass(SYNC_CALL_STARTER);

		return Type.isFunction(starter) ? starter : null;
	}

	// No wrapper of the calls on the page means no call of the messenger on it either
	#getCallManager(): ?LegacyCallManager
	{
		return Reflection.getClass(CALL_MANAGER)?.getInstance() ?? null;
	}

	#handleStartError(error: ?{ reasonSentToTab?: mixed }): void
	{
		// The call tab was asked to show the reason itself: a toast would be a second message
		if (error?.reasonSentToTab === true)
		{
			return;
		}

		this.#notifyStartError();
	}

	#notifyStartError(): void
	{
		const options = { content: Loc.getMessage('IM_PUBLIC_SYNC_CALL_START_ERROR') ?? '' };
		const NotificationCenter = Reflection.getClass(NOTIFICATION_CENTER);
		if (NotificationCenter)
		{
			NotificationCenter.notify(options);

			return;
		}

		// The message is rare, so the facade loaded on every page does not depend on the notifications
		void Runtime.loadExtension(NOTIFICATION_EXTENSION).then(() => {
			Reflection.getClass(NOTIFICATION_CENTER)?.notify(options);
		});
	}
}

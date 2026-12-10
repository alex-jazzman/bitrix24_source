import { type ImStore } from '../adapter/im-store';

export type GuestLinkCheck = { isGuestLinkAvailable: (dialogId: string) => boolean };

/**
 * A chat of one member can be called only when someone can still join it by the guest link,
 * and such a call rings for the sync invite period. Nothing is kept between starts.
 *
 * Only the JWT engines end a call nobody joined once the period is over, so the start is refused
 * while a chat call would go to the classic engine. The scheme can change while the page is open,
 * after the server has already handed out the period, hence it is asked at every check.
 */
export class SoloCallStart
{
	#store: ImStore;
	#guestLink: GuestLinkCheck;
	#getSyncInvitePeriod: () => number | null;
	#isClassicChatCall: () => boolean;

	constructor(
		store: ImStore,
		guestLink: GuestLinkCheck,
		getSyncInvitePeriod: () => number | null,
		isClassicChatCall: () => boolean,
	)
	{
		this.#store = store;
		this.#guestLink = guestLink;
		this.#getSyncInvitePeriod = getSyncInvitePeriod;
		this.#isClassicChatCall = isClassicChatCall;
	}

	isAllowed(dialogId: string): boolean
	{
		return this.#isSoloStart(dialogId) && !this.#isClassicChatCall();
	}

	/**
	 * A solo start that only the current call scheme refuses.
	 */
	isRefusedByScheme(dialogId: string): boolean
	{
		return this.#isSoloStart(dialogId) && this.#isClassicChatCall();
	}

	getInvitePeriod(dialogId: string): number | null
	{
		return this.isAllowed(dialogId) ? this.#readPeriod() : null;
	}

	#isSoloStart(dialogId: string): boolean
	{
		// The cheap checks go first so the messenger is not asked about chats of several members.
		return this.#store.getChat(dialogId, true).userCounter === 1
			&& this.#readPeriod() !== null
			&& this.#guestLink.isGuestLinkAvailable(dialogId);
	}

	#readPeriod(): number | null
	{
		const period = this.#getSyncInvitePeriod();

		return period !== null && Number.isInteger(period) && period > 0 ? period : null;
	}
}

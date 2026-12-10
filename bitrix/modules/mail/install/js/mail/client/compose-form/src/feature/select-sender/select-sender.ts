import { inject, type InjectionKey } from 'ui.vue3';

import { Api } from '../../infrastructure/service/compose/compose';
import {
	findSenderByAddress,
	findSenderByIdentity,
	getSelectedSender,
	getSelectedSenderIdentity,
	replaceSenders,
	selectSender,
	selectUnlistedSender,
} from '../../model/compose/compose';
import {
	type ComposeState,
	type SenderChoice,
	type SenderDto,
	type SenderIdentityState,
} from '../../model/compose/types';
import { loadSignatures } from '../resolve-default-signature/resolve-default-signature';

export type SenderSelectionOptions = {
	state: ComposeState,
	/** The selection changes the letter, so the form treats it as an input of the user. */
	notifyChanged(): void,
	onSendersReplaced?(senders: SenderDto[]): void,
};

/** What the refresh of the list has still to select once the list comes. */
type PendingSelection =
	| { kind: 'choice', choice: SenderChoice }
	| { kind: 'mailbox', mailboxId: number }
;

function toIdentity(choice: SenderChoice): SenderIdentityState
{
	return { senderId: choice.senderId, mailboxId: choice.mailboxId };
}

function isSameIdentity(left: SenderIdentityState, right: SenderIdentityState): boolean
{
	return left.senderId === right.senderId && left.mailboxId === right.mailboxId;
}

/** A sender the selector reread under another name or address is not the one the form knows yet. */
function isShownAsChosen(sender: SenderDto, choice: SenderChoice): boolean
{
	return findSenderByAddress([sender], choice.name, choice.email) !== null;
}

function isMailbox(sender: SenderDto): boolean
{
	return Number(sender.mailboxId ?? 0) > 0;
}

/**
 * A choice is met by its identity alone: another mailbox or alias of the same name and address is another sender
 * of the letter. An alias alone may come to the mailbox of its "Name <address>": the list drops an alias shadowed
 * so, and the letter would leave through that mailbox anyway. The list kept after a failed request may know the
 * chosen sender under an old name, so there its record counts only when shown as chosen. Without such a record the
 * choice is taken as the selector showed it.
 */
function findPendingSender(senders: SenderDto[], pending: PendingSelection, isKeptList: boolean): SenderDto | null
{
	if (pending.kind === 'mailbox')
	{
		return findSenderByIdentity(senders, { senderId: null, mailboxId: pending.mailboxId });
	}

	const { choice } = pending;
	const sender = findSenderByIdentity(senders, toIdentity(choice));
	if (sender !== null && (!isKeptList || isShownAsChosen(sender, choice)))
	{
		return sender;
	}

	if (choice.mailboxId === null && choice.senderId !== null)
	{
		const mailboxes = senders.filter((listed: SenderDto): boolean => isMailbox(listed));

		return findSenderByAddress(mailboxes, choice.name, choice.email);
	}

	return null;
}

/**
 * The chosen sender as the item of the selector showed it, "Name <address>" formatted by the rule of main; an item
 * with neither identity names no sender of the letter.
 */
function toUnlistedSender(choice: SenderChoice): SenderDto | null
{
	const { senderId, mailboxId, name, email } = choice;
	const formated = `${name} <${email}>`;
	if (mailboxId !== null)
	{
		return { id: mailboxId, mailboxId, name, email, formated, type: 'mailbox' };
	}

	if (senderId !== null)
	{
		return { id: senderId, name, email, formated, type: 'sender' };
	}

	return null;
}

/** `null` stands for a failed request: the form stays on the list it has. */
async function requestSenders(): Promise<SenderDto[] | null>
{
	try
	{
		const senders = (await Api.getSenders()).data?.senders;

		return Array.isArray(senders) ? senders : null;
	}
	catch
	{
		return null;
	}
}

/**
 * Selects the sender of the form by its exact identity. The list of the selector comes from main and may run
 * ahead of the list of the form, so a sender the form does not know as shown is asked for anew. The selection
 * a refresh is to make is pending until the answer comes: the answer of the latest request alone applies, and a
 * later choice takes the place of a pending one. A choice the list still lacks then, such as a twin mailbox the
 * list drops without the avatars of mailboxes, or the list kept after a failed request shows under an old name, is
 * taken as the selector showed it: the user picked that identity, so no other sender of the same address is put in
 * its place.
 */
export class SenderSelection
{
	#state: ComposeState;
	#notifyChanged: () => void;
	#onSendersReplaced: (senders: SenderDto[]) => void;
	#pending: PendingSelection | null = null;
	#requestId: number = 0;
	#refreshing: Promise<void> | null = null;
	#isDestroyed: boolean = false;

	constructor(options: SenderSelectionOptions)
	{
		this.#state = options.state;
		this.#notifyChanged = options.notifyChanged;
		this.#onSendersReplaced = options.onSendersReplaced ?? ((): void => {});
	}

	/**
	 * The selector picks its marked item anew after rereading its list; that repeat of the current sender, listed
	 * or not, leaves the form and a pending selection alone.
	 */
	choose(choice: SenderChoice): Promise<void>
	{
		if (this.#isDestroyed)
		{
			return Promise.resolve();
		}

		const identity = toIdentity(choice);
		const current = getSelectedSender(this.#state);
		if (
			current !== null
			&& isSameIdentity(identity, getSelectedSenderIdentity(this.#state))
			&& isShownAsChosen(current, choice)
		)
		{
			return Promise.resolve();
		}

		const sender = findSenderByIdentity(this.#state.senders, identity);
		if (sender === null || !isShownAsChosen(sender, choice))
		{
			this.#pending = { kind: 'choice', choice: { ...choice } };

			return this.#refresh();
		}

		if (!isSameIdentity(identity, getSelectedSenderIdentity(this.#state)))
		{
			this.#pending = null;
			this.#select(sender);
		}

		return Promise.resolve();
	}

	/** A mailbox connected elsewhere is selected only when the form did not list it before. */
	acceptMailbox(mailboxId: number): Promise<void>
	{
		if (this.#isDestroyed)
		{
			return Promise.resolve();
		}

		if (findSenderByIdentity(this.#state.senders, { senderId: null, mailboxId }) === null)
		{
			this.#pending = { kind: 'mailbox', mailboxId };
		}

		return this.#refresh();
	}

	/**
	 * A slider of the selector may have renamed, removed or disabled a sender meanwhile, which the form learns of
	 * from its own list alone. A pending selection stays pending.
	 */
	refresh(): Promise<void>
	{
		if (this.#isDestroyed)
		{
			return Promise.resolve();
		}

		return this.#refresh();
	}

	/** A refresh started meanwhile brings a newer list, so it is waited for as well. */
	whenSettled(): Promise<void>
	{
		const refreshing = this.#refreshing;
		if (refreshing === null)
		{
			return Promise.resolve();
		}

		return refreshing.then((): Promise<void> => this.whenSettled());
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#pending = null;
		this.#refreshing = null;
	}

	#refresh(): Promise<void>
	{
		this.#requestId += 1;
		const refreshing = this.#refreshSenders(this.#requestId);
		this.#refreshing = refreshing;

		return refreshing;
	}

	async #refreshSenders(requestId: number): Promise<void>
	{
		try
		{
			const senders = await requestSenders();
			if (!this.#isLatest(requestId))
			{
				return;
			}

			if (senders === null)
			{
				// The choice of the user is made as the selector showed it; a mailbox is not waited for any longer.
				this.#applyPending(this.#pending?.kind === 'choice' ? this.#state.senders : [], true);

				return;
			}

			replaceSenders(this.#state, senders);
			this.#onSendersReplaced(senders);
			this.#applyPending(senders, false);
			await this.#reloadSignatures(requestId);
		}
		finally
		{
			if (requestId === this.#requestId)
			{
				this.#refreshing = null;
			}
		}
	}

	#isLatest(requestId: number): boolean
	{
		return !this.#isDestroyed && requestId === this.#requestId;
	}

	#applyPending(senders: SenderDto[], isKeptList: boolean): void
	{
		const pending = this.#pending;
		this.#pending = null;
		if (pending === null)
		{
			return;
		}

		const sender = findPendingSender(senders, pending, isKeptList);
		if (sender !== null)
		{
			this.#select(sender);

			return;
		}

		const unlisted = pending.kind === 'choice' ? toUnlistedSender(pending.choice) : null;
		if (unlisted !== null)
		{
			selectUnlistedSender(this.#state, unlisted);
			this.#notifyChanged();
		}
	}

	#select(sender: SenderDto): void
	{
		selectSender(this.#state, sender);
		this.#notifyChanged();
	}

	/**
	 * A new sender may come with signatures of its own; a failed request leaves the form on those it has, and the
	 * signatures of an older refresh do not overwrite those of a newer one.
	 */
	async #reloadSignatures(requestId: number): Promise<void>
	{
		try
		{
			const signatures = await loadSignatures(this.#state.signatures.settingsPath);
			if (this.#isLatest(requestId))
			{
				this.#state.signatures = signatures;
			}
		}
		catch
		{
			// The signatures of the form stay as they are.
		}
	}
}

export const senderSelectionKey: InjectionKey<SenderSelection> = Symbol('mail-compose-form-sender-selection');

/** Injected without a default on purpose: a missing selection is a mounting error, not a case to fall back on. */
export function useSenderSelection(): SenderSelection
{
	const selection = inject(senderSelectionKey);
	if (!selection)
	{
		throw new Error('Compose form sender selection was not provided.');
	}

	return selection;
}

import {
	ExternalAccessService,
	type ServiceResult,
} from '../../infrastructure/service/external-access/external-access';
import { inTurn } from '../../lib/in-turn/in-turn';
import { refusalOf } from '../../lib/refusal/refusal';
import { useNoteExternalAccessStore, type ExternalAccessState } from '../../model/external-access';

/**
 * The switch is an operation of its own, applied the moment it is used. Its body carries `isEnabled`
 * and nothing else: a term or a password the moderator has been editing but not saved yet must not
 * ride along with it, and the action reads an absent key as "keep what you have".
 *
 * A second gesture over a switch already in flight answers `null` instead of a state and never
 * touches the server. A save still in flight is a different matter: the gesture is the more recent
 * word of the two, so it waits the save out and then goes, instead of crossing it.
 */
export class ToggleExternalAccess
{
	static async execute(isEnabled: boolean): Promise<ServiceResult<ExternalAccessState | null>>
	{
		const store = useNoteExternalAccessStore();
		const collectionId = Number(store.collectionId);
		if (!collectionId)
		{
			return [new Error('note.permissions.internal.public-tab: nothing to switch without a knowledge base'), null];
		}

		// The answer of the one in flight is what moves the switch; a second request would race it.
		if (store.isToggling)
		{
			return [null, null];
		}

		store.isToggling = true;
		try
		{
			return await inTurn(store, () => ToggleExternalAccess.#send(collectionId, isEnabled));
		}
		finally
		{
			store.isToggling = false;
		}
	}

	static async #send(collectionId: number, isEnabled: boolean): Promise<ServiceResult<ExternalAccessState | null>>
	{
		const store = useNoteExternalAccessStore();

		store.beginWrite();

		const [error, state] = await ExternalAccessService.save(collectionId, { isEnabled });

		if (error)
		{
			const refusal = refusalOf(error);
			store.saveError = refusal.saveError;
			store.expiresError = refusal.expiresError;
			store.closeRequested = refusal.closeRequested;
			store.failWrite();

			return [error, null];
		}

		store.confirm(state);
		store.commitWrite();

		return [null, state];
	}
}

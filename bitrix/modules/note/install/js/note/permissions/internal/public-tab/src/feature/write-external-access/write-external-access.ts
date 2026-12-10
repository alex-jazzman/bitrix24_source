import {
	ExternalAccessService,
	type ServiceResult,
} from '../../infrastructure/service/external-access/external-access';
import { Position as NotificationPosition } from 'ui.notification';
import { notifyError } from 'note.ui.notify';

import { createDeferredWrite } from '../../lib/deferred-write/deferred-write';
import { inTurn } from '../../lib/in-turn/in-turn';
import { refusalOf } from '../../lib/refusal/refusal';
import {
	useNoteExternalAccessStore,
	type ExternalAccessState,
	type WritableFieldValue,
} from '../../model/external-access';

/** The pause a field of the card waits out before it applies itself; the term is the only one. */
export const FIELD_WRITE_DELAY = 400;

const NOTIFICATION_HIDE_DELAY = 3000;

type DeferrableField = 'expiresAt';
type WritableField = WritableFieldValue;

type WriteResult = ServiceResult<ExternalAccessState | null>;

/**
 * The card has no Save button: every field writes itself. The term waits out a pause, the password
 * waits for the button beside it, and both travel as one changed key beside the `isEnabled` the
 * server last confirmed — the action reads an absent key as "keep what you have".
 *
 * A typed password is never written on a pause: the server would be handed an unfinished one, and
 * until the next keystroke the link would stand guarded by a stump. That is why `deferred()` does
 * not take the field at all.
 */
export class WriteExternalAccess
{
	static #deferred = createDeferredWrite<{ field: DeferrableField, value: string | null }>(
		FIELD_WRITE_DELAY,
		({ field, value }) => WriteExternalAccess.#write(field, value),
	);

	static deferred(field: DeferrableField, value: string | null): void
	{
		WriteExternalAccess.#deferred.schedule({ field, value });
	}

	/** Takes a password whose typing is over, the cross of either field and a term already chosen. */
	static now(field: WritableField, value: string | null): Promise<WriteResult>
	{
		// The gesture is the more recent word about the term: what the pause still holds is stale
		// beside it. A password leaves the pause alone — it is holding an edit of another field.
		if (field === 'expiresAt')
		{
			WriteExternalAccess.cancel();
		}

		return WriteExternalAccess.#write(field, value);
	}

	/** Sends what the pause is still holding: an edit already made must not die with the window. */
	static flush(): Promise<void>
	{
		return WriteExternalAccess.#deferred.flush();
	}

	static cancel(): void
	{
		WriteExternalAccess.#deferred.cancel();
	}

	static async #write(field: WritableField, value: string | null): Promise<WriteResult>
	{
		const store = useNoteExternalAccessStore();
		const collectionId = Number(store.collectionId);
		if (!collectionId)
		{
			return [new Error('note.permissions.internal.public-tab: nothing to write without a knowledge base'), null];
		}

		store.isSaving = true;
		try
		{
			return await inTurn(store, () => WriteExternalAccess.#send(collectionId, field, value));
		}
		finally
		{
			store.isSaving = false;
		}
	}

	static async #send(collectionId: number, field: WritableField, value: string | null): Promise<WriteResult>
	{
		const store = useNoteExternalAccessStore();

		store.beginWrite();

		// The body is built after the wait: `isEnabled` is whatever the request before this one has
		// confirmed, and a switch used meanwhile is not undone by a field that left earlier.
		const [error, state] = await ExternalAccessService.save(collectionId, {
			isEnabled: store.confirmed.isEnabled,
			[field]: value ?? '',
		});

		if (error)
		{
			const refusal = refusalOf(error);
			store.saveError = refusal.saveError;
			store.expiresError = refusal.expiresError;
			store.closeRequested = refusal.closeRequested;
			store.failWrite();

			// The window has no row that reports a write any more, and a write started by a pause
			// outlives the gesture that began it and even the window itself: the refusal is said
			// here, where it is learnt, or it is not said at all. A term the server refused is the
			// one exception - it stands under the field it belongs to and is read from there.
			if (refusal.saveError !== null)
			{
				notifyError({
					content: refusal.saveError,
					position: NotificationPosition.TOP_RIGHT,
					autoHideDelay: NOTIFICATION_HIDE_DELAY,
				});
			}

			// The term goes back to the day the link actually ends on. A refused password stays in
			// the field instead: it is a value nothing else on the screen holds, and leaving the
			// field again is what sends it.
			if (field === 'expiresAt')
			{
				store.rollbackExpiresAt();
			}

			return [error, null];
		}

		// The answer is about this field only: whatever else is being typed right now stays.
		store.confirm(state, field);
		store.commitWrite();

		return [null, state];
	}
}

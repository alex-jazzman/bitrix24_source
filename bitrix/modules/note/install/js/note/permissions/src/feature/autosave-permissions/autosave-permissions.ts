import { Loc } from 'main.core';
import { Position as NotificationPosition } from 'ui.notification';
import { notifyError } from 'note.ui.notify';

import { PermissionsKind, PermissionsMode } from '../../const';
import { createDeferredWrite, type DeferredWrite } from '../../lib/deferred-write/deferred-write';
import { inTurn } from '../../lib/in-turn/in-turn';
import { useNotePermissionsStore } from '../../model/permissions';
import { type PermissionsSnapshot } from '../../model/permissions/types';
import { SavePermissions } from '../save-permissions/save-permissions';

const NOTIFICATION_HIDE_DELAY = 3000;

/**
 * Replacing the set of a knowledge base is one transaction, a cache drop and a push to every client
 * of the portal, so the gestures are collected and travel together. The pause is twice the one of a
 * field: the request costs that much more.
 */
export const PERMISSIONS_WRITE_DELAY = 800;

/** What a field of the window waits out before it applies itself; the batch it starts is the same one. */
export const FIELD_WRITE_DELAY = 400;

type PermissionsStore = ReturnType<typeof useNotePermissionsStore>;

let deferred: DeferredWrite | null = null;
let holder: PermissionsStore | null = null;

function getMessage(code: string): string
{
	return Loc.getMessage(code) || '';
}

function refuse(store: PermissionsStore, snapshot: PermissionsSnapshot | null, message: string): void
{
	store.rollbackWrite(snapshot, message);
	// The status row says it where it happened; the balloon says it out loud, and keeps saying it
	// when the batch was flushed by a window that is already gone.
	notifyError({
		content: message,
		position: NotificationPosition.TOP_RIGHT,
		autoHideDelay: NOTIFICATION_HIDE_DELAY,
	});
}

// Validation is a rule of the write and not of a button: an incomplete set stays home and waits for
// the gesture that makes it whole. The button of the create mode asks the same question.
export function requirementOf(store: PermissionsStore): string
{
	if (store.kind === PermissionsKind.Collection && store.name.trim() === '')
	{
		return getMessage('NOTE_PERMISSIONS_POPUP_WRITE_NEEDS_NAME');
	}

	return getMessage('NOTE_PERMISSIONS_POPUP_WRITE_NEEDS_MODERATOR');
}

function writeBatch(store: PermissionsStore): Promise<void>
{
	// The set is read after the wait: what travels is what the answer before it has confirmed, and
	// a gesture made during a flight lands in the batch that follows.
	return inTurn(store, async () => {
		if (!store.isValid)
		{
			refuse(store, null, requirementOf(store));

			return;
		}

		store.beginWrite();

		const [error] = await SavePermissions.execute();
		if (error)
		{
			console.error('note.permissions: failed to write permissions', error);
			// Every hit of the batch that did go through has confirmed itself on the way, so this
			// is the state the server holds — not merely the state from before the last gesture.
			refuse(store, store.confirmed, getMessage('NOTE_PERMISSIONS_POPUP_WRITE_FAILED'));

			return;
		}

		store.commitWrite();
	});
}

/** Every gesture of the members tab writes itself; this is the pause they share and the batch they fill. */
export class AutosavePermissions
{
	static schedule(delay: number = PERMISSIONS_WRITE_DELAY): void
	{
		const store = useNotePermissionsStore();
		// A knowledge base that does not exist yet has nowhere to be written: it is created by its
		// own button and autosaves from the next opening of the window on.
		if (store.mode === PermissionsMode.Create || !Number(store.targetId))
		{
			return;
		}

		if (holder !== store)
		{
			deferred?.cancel();
			holder = store;
			deferred = createDeferredWrite(PERMISSIONS_WRITE_DELAY, () => writeBatch(store));
		}

		deferred?.schedule(delay);
	}

	static async flush(): Promise<void>
	{
		await deferred?.flush();
	}

	static cancel(): void
	{
		deferred?.cancel();
		deferred = null;
		holder = null;
	}
}

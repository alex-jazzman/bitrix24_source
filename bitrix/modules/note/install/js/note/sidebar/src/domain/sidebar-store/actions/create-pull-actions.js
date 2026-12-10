import { Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { PullClient } from 'pull.client';
import { NoteEvent } from '../../../services/note-events';

const PullCommand = Object.freeze({
	DOCUMENT_CREATE: 'documentCreate',
	DOCUMENT_UPDATE: 'documentUpdate',
	DOCUMENT_MOVE: 'documentMove',
	DOCUMENT_ARCHIVE: 'documentArchive',
	DOCUMENT_RESTORE: 'documentRestore',
	DOCUMENT_DELETE: 'documentDelete',
	DOCUMENT_HARD_DELETE: 'documentHardDelete',
	DOCUMENT_MENTION_TARGET_CHANGED: 'documentMentionTargetChanged',
	COLLECTION_CREATE: 'collectionCreate',
	// Personal channel: a new base the reader can see. Its global copy then comes flagged granteesNotified.
	PERSONAL_COLLECTION_CREATE: 'personalCollectionCreate',
	COLLECTION_UPDATE: 'collectionUpdate',
	COLLECTION_MOVE: 'collectionMove',
	COLLECTION_ARCHIVE: 'collectionArchive',
	COLLECTION_RESTORE: 'collectionRestore',
	COLLECTION_DELETE: 'collectionDelete',
	// A base lying in the bin: brought back whole, or removed for good.
	COLLECTION_RESTORE_FROM_BIN: 'collectionRestoreFromBin',
	COLLECTION_HARD_DELETE: 'collectionHardDelete',
	COLLECTION_CAPABILITIES: 'collectionCapabilities',
	COLLECTION_LIST_INVALIDATED: 'collectionListInvalidated',
	DOCUMENT_ACCESS_CASCADE: 'documentAccessCascade',
	// Personal channel: an open access request of the reader closed without a grant. Meant for the
	// refusal screen of note.app, which reads it off the shared bus; the trees have nothing to do.
	DOCUMENT_ACCESS_REQUEST_CLOSED: 'documentAccessRequestClosed',
	// Personal channel: the composition of the favorites block.
	FAVORITE_ADD: 'favoriteAdd',
	FAVORITE_REMOVE: 'favoriteRemove',
	FAVORITE_MOVE: 'favoriteMove',
	// Personal channel: the notification state of an object of the block.
	SUBSCRIPTION_SET: 'subscriptionSet',
	SUBSCRIPTION_REMOVE: 'subscriptionRemove',
	// Personal channel: something of a base touched rows of the personal lists of the reader.
	PERSONAL_LISTS_CHANGED: 'personalListsChanged',
	// Personal channel: the count of new articles of "Shared with me" and the rows that changed state.
	SHARED_UNREAD_CHANGED: 'sharedUnreadChanged',
});

export { PullCommand };

// Bases the rows of a list stand on. A row reached through the accessible tree is left out: the user has
// no access to its base as a whole.
export function rowWatchCollectionIds(rows: Array<Object>): number[]
{
	const ids = new Set();
	for (const row of (Array.isArray(rows) ? rows : []))
	{
		if (row?.expandVia === 'accessibleTree')
		{
			continue;
		}

		const id = Number(row?.entityType === 'collection' ? row?.entityId : row?.collectionId);
		if (Number.isInteger(id) && id > 0)
		{
			ids.add(id);
		}
	}

	return [...ids];
}

export class SidebarPullActions
{
	#state;
	#handlers: { [string]: (params: Object) => void };
	#subscriptions: Array<Function>;
	#subscribed: boolean;
	#isPublicMode: boolean;

	constructor({ state, handlers, publicMode = false }: {
		state: Object,
		handlers: { [string]: (params: Object) => void },
		publicMode?: boolean,
	})
	{
		this.#state = state;
		this.#handlers = handlers || {};
		// pull.Config.extendWatch inherits the core auth filter and refuses an anonymous caller: in the
		// public circuit the visitor gets the channels the server itself subscribed him to, and asks for
		// nothing on top of them.
		this.#isPublicMode = publicMode === true;
		this.#subscriptions = [];
		this.#subscribed = false;
	}

	subscribeToPullEvents(): void
	{
		if (this.#subscribed)
		{
			this.#refreshCollectionWatches();

			return;
		}

		if (!Type.isFunction(BX?.PULL?.subscribe))
		{
			return;
		}

		const knownCommands = new Set(Object.values(PullCommand));
		const handler = (data) => {
			// Drop foreign/out-of-spec pushes before any bus traffic or warn noise —
			// only commands declared in PullCommand are routed.
			if (!data || !knownCommands.has(data.command))
			{
				return;
			}

			// Cross-route bus: re-emit on EventEmitter so non-sidebar pages
			// (e.g. /shared/) can react without subscribing to BX.PULL directly.
			EventEmitter.emit(NoteEvent.PULL_EVENT, new BaseEvent({
				data: { command: data.command, params: data.params || {} },
			}));

			const dispatch = this.#handlers[data.command];
			if (typeof dispatch !== 'function')
			{
				console.warn('[NOTE PULL SIDEBAR] no handler for', data.command);

				return;
			}

			dispatch(data.params || {});
		};

		const unsubscribeServer = BX.PULL.subscribe({
			type: PullClient.SubscriptionType.Server,
			moduleId: 'note',
			callback: handler,
		});
		if (Type.isFunction(unsubscribeServer))
		{
			this.#subscriptions.push(unsubscribeServer);
		}

		if (!this.#isPublicMode)
		{
			BX.PULL.extendWatch('NOTE_GLOBAL');
			this.#refreshCollectionWatches();
		}

		this.#subscribed = true;
	}

	unsubscribeFromPullEvents(): void
	{
		for (const unsub of this.#subscriptions)
		{
			if (Type.isFunction(unsub))
			{
				unsub();
			}
		}
		this.#subscriptions = [];
		this.#subscribed = false;
	}

	refreshCollectionWatches(): void
	{
		this.#refreshCollectionWatches();
	}

	#refreshCollectionWatches(): void
	{
		if (this.#isPublicMode || !Type.isFunction(BX?.PULL?.extendWatch))
		{
			return;
		}

		// A row of favorites or notifications may stand on a base outside the loaded pages of the list.
		const ids = new Set([
			...(this.#state.collections.value || []).map((collection) => Number(collection?.id)),
			...rowWatchCollectionIds(this.#state.favorites.value),
			...rowWatchCollectionIds(this.#state.subscriptions.value),
		]);
		for (const id of ids)
		{
			if (!Number.isInteger(id) || id <= 0)
			{
				continue;
			}

			BX.PULL.extendWatch(`NOTE_COLLECTION_${id}`);
			BX.PULL.extendWatch(`NOTE_COLLECTION_${id}_ACL`);
		}
	}
}

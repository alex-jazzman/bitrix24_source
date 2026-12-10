import { BaseEvent, EventEmitter } from 'main.core.events';
import { FavoriteApi } from './favorite-api';
import { showErrorToast } from './show-error-toast';

// Local bus of the page, shared with the sidebar (NoteEvent.FAVORITE_CHANGED there). A literal here on
// purpose: note.sidebar already depends on this extension for the bell popover, so it cannot be
// imported back.
export const FAVORITE_CHANGED_EVENT = 'Note:favoriteChanged';

// A write per document at a time: a second request could only race the first.
const pending: Map<number, Promise<boolean>> = new Map();

function emitFavoriteChanged(data: Object): void
{
	EventEmitter.emit(FAVORITE_CHANGED_EVENT, new BaseEvent({
		data: { entityType: 'document', ...data },
	}));
}

function request(documentId: number, isFavorite: boolean): Promise<Object>
{
	try
	{
		return isFavorite ? FavoriteApi.remove({ documentId }) : FavoriteApi.add({ documentId });
	}
	catch (error)
	{
		return Promise.reject(error);
	}
}

// Flips the favorite flag of a document the way the star of the activity line does, for any control of
// the page. The announcement goes out with the optimistic flip, not after the answer - the row of the
// sidebar has to light up in the same frame as the control that was pressed. The second announcement,
// `confirmed`, carries the server's answer, including the refusal that rolls the press back; `item` is the
// finished row of the favorites block, or null to leave the block to re-read. Resolves to the final state.
export function toggleDocumentFavorite({ documentId, isFavorite, hint, messages }: {
	documentId: number,
	isFavorite: boolean,
	hint: ?{ title: string, collectionId: number },
	messages: Object,
}): Promise<boolean>
{
	const entityId = Number(documentId);
	const previous = isFavorite === true;
	if (!(entityId > 0))
	{
		return Promise.resolve(previous);
	}

	if (pending.has(entityId))
	{
		return pending.get(entityId);
	}

	emitFavoriteChanged({ entityId, isFavorite: !previous, hint: hint ?? null });

	// A chain rather than an async function: the answer settles the press in the fewest ticks, so the control
	// that waits for it is released in the frame the answer arrives.
	const write = request(entityId, previous).then(
		(answer: Object): boolean => {
			const isAdded = !previous;
			emitFavoriteChanged({
				entityId,
				isFavorite: isAdded,
				confirmed: true,
				item: isAdded ? (answer?.item ?? null) : null,
			});

			return isAdded;
		},
		(error: Error): boolean => {
			// A refused write leaves the server holding the state from before the press, so the roll-back
			// is as settled as an answer: it releases the press instead of opening a new one.
			emitFavoriteChanged({ entityId, isFavorite: previous, confirmed: true, item: null });
			showErrorToast(
				error?.message || (previous ? messages?.favoriteRemoveError : messages?.favoriteAddError),
			);

			return previous;
		},
	);
	pending.set(entityId, write);
	void write.finally(() => pending.delete(entityId));

	return write;
}

export const NoteEvent = {
	DOCUMENT_RENAMED: 'Note:documentRenamed',
	COLLECTION_RENAMED: 'Note:collectionRenamed',
	// Editor -> sidebar: the emoji of an open document was changed on this page (the initiator is left out
	// of the pull fan-out). Payload: `{ id, collectionId, emoji }`, emoji is null when it was removed.
	DOCUMENT_EMOJI_CHANGED: 'Note:documentEmojiChanged',
	// Payload: `{ collectionId, status: 'started' | 'cancelled' }`.
	COLLECTION_DELETION_STARTED: 'Note:collectionDeletionStarted',
	DOCUMENT_CHILDREN_CHANGED: 'Note:documentChildrenChanged',
	// An article was moved and the sidebar store already shows it in its new place: a move of this page
	// (`source: 'local'`, with the path of the new place) or one learned from pull (`source: 'pull'`).
	// Payload: `{ documentId, collectionId, parentId, fromCollectionId, source, operationId, path | null }`.
	DOCUMENT_MOVED: 'Note:documentMoved',
	// App -> editor: the path of the open article changed after a move of it or of an ancestor.
	// Payload: `{ documentId, collectionId, sharedCollectionId, collectionTitle, collectionState, parentId,
	// ancestors }`.
	DOCUMENT_PATH_CHANGED: 'Note:documentPathChanged',
	DOCUMENTS_BULK_RESTORED: 'Note:documentsBulkRestored',
	// Workspace → sidebar: a bulk archive/delete/move ran on the current page. The
	// initiator is excluded from the pull fan-out, so the sidebar tree must be
	// refreshed locally the same way a bulk restore refreshes it.
	DOCUMENTS_BULK_CHANGED: 'Note:documentsBulkChanged',
	// Cross-route bus: sidebar re-emits selected pull commands so other pages
	// (e.g. /shared/) can react without subscribing to BX.PULL directly.
	PULL_EVENT: 'Note:pullEvent',
	// Editor → app: after a push-driven capability refetch, app-level
	// routeDocumentContext.document needs the new recycleBinId/canRestore/etc
	// so menu actions (restoreFromTrash, hardDelete) can read them.
	DOCUMENT_ACCESS_SYNCED: 'Note:documentAccessSynced',
	// Bell (editor) / collection toggle (workspace) → app bus: a subscription was added or
	// removed. Retained as a general event; no in-app listener at present.
	SUBSCRIPTION_CHANGED: 'Note:subscriptionChanged',
	// Star (sidebar row, activity line, knowledge base page) -> every other star of the same object.
	// The pull event says the same thing a moment later, but the stars of one page have to agree
	// within the frame of the press, so the flag travels locally first.
	// Payload: `{ entityType, entityId, isFavorite }`.
	FAVORITE_CHANGED: 'Note:favoriteChanged',
	// The only public way in and out of the BitrixGPT panel. Payload
	// `{ desired?: 'open' | 'close' }`; without `desired` the shell toggles the current state. The
	// single listener is the note.app shell, which owns that state.
	AI_CHAT_TOGGLE_REQUESTED: 'Note:aiChatToggleRequested',
	// Who occupies the right rail: `{ owner: NoteRailOwner | null }`. Every resident
	// announces itself, and anyone seeing a foreign owner collapses.
	RAIL_OCCUPANCY_CHANGED: 'Note:railOccupancyChanged',
	// The row "Templates" of the sidebar, the crumb of a template -> the app shell, which opens the
	// window of the templates. No payload.
	TEMPLATES_OPEN_REQUESTED: 'Note:templatesOpenRequested',
};

// The three residents of the single right rail. The chat belongs to the app shell, the
// other two to the document page — the vocabulary lives here, next to the event, rather than with
// either side.
export const NoteRailOwner = Object.freeze({
	AI_CHAT: 'aiChat',
	HISTORY: 'history',
	HOTKEYS: 'hotkeys',
});

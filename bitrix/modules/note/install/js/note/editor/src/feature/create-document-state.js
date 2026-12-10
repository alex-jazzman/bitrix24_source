import { Type } from 'main.core';

export function createEmptyDocument(): Object
{
	return {
		type: 'doc',
		content: [{ type: 'paragraph' }],
	};
}

export function cloneDocumentContent(value: Object | string): Object | string
{
	if (Type.isString(value))
	{
		return value;
	}

	return JSON.parse(JSON.stringify(value));
}

export function createDocumentState(): Object
{
	return {
		editorMountId: `note-app-document-editor-${Math.random().toString(16).slice(2)}`,
		title: '',
		titleDraft: '',
		// The emoji before the title and before the base on the path; null - none.
		emoji: null,
		collectionId: 0,
		collectionTitle: '',
		collectionEmoji: null,
		// live | archived - the state of the base itself, not of the document lying in it. The path
		// above the title names the base wherever the document is read, but opens it only while the
		// base is live: an archived base has no page to go to.
		collectionState: 'live',
		ancestors: [],
		canEdit: false,
		canEditCollection: false,
		canManagePermissions: false,
		isMain: false,
		isTemplate: false,
		// Whether everyone sees the template, as the server says (C2); false for an article.
		templateIsPublic: false,
		isArchived: false,
		archivedAt: null,
		isTrashed: false,
		recycleBinId: null,
		trashedAt: null,
		isOrphan: false,
		canRestore: false,
		canHardDelete: false,
		// Open context of a node: what lies inside it. The counter feeds the block of nested
		// documents; an answer built before the contract shipped carries none, and the neutral
		// default then draws no counter.
		childCount: 0,
		hasChildren: false,
		// When the cleanup agent takes a deleted document away - the warning above its title.
		trashExpiresAt: null,
		// The document went to the bin with its base, not on its own. The warning then names the
		// base, because that is what the reader has to bring back.
		trashedWithCollection: false,
		sharedAccess: false,
		// Whether the body holds no text (isDocumentTextEmpty), kept live while an editor is mounted.
		isTextEmpty: true,
		// Whether the empty body is one line: the "Where to start" block lies under it and would cover more.
		isTextOneLine: true,
		collaborationStatus: 'idle',
		// Id of the document the server refused a collaborative baseline for: an out-of-band REST
		// overwrite demoted it to plain markdown, and it will never be collaborative again. Held as an
		// id rather than a flag so it cannot travel with the user to the next document opened, and so
		// reopening the same document does not pay for a request that is bound to be refused.
		collaborationUnavailableDocumentId: 0,
		// Id of the document whose collaborative baseline failed to be written for a technical reason in
		// this tab. Says nothing about the document itself - the next open tries again - but until then the
		// editor is the only thing that holds its text, so a copy is taken from the editor.
		genesisFailedDocumentId: 0,
		// Id of the document whose attempt to stand up collaborative editing has ENDED leaving no
		// provider behind, which means it has no path that persists text - why that follows, and why the
		// test is the provider and not the indicator, is in #settleCollaborationOutcome. Editing stays
		// open on such a document so the text can be read and copied out; what closes is saving.
		// Distinct from collaborationUnavailableDocumentId, which states a rule of the document itself:
		// this one describes this tab and clears the moment a provider appears.
		collaborationSettledWithoutProviderDocumentId: 0,
		readOnly: false,
		currentUser: {},
		participants: [],
		mode: 'view',
		isLoading: true,
		isSaving: false,
		loadRequestId: 0,
		// [#6] Initial "who viewed" snapshot bundled with the document bootstrap — handed down
		// to ViewsWidgetComponent so it can skip its own getViews call on mount (see type.js's
		// DocumentViewsSnapshot).
		initialViews: null,
		// Backlinks counter bundled with the document bootstrap - handed down to
		// BacklinksWidgetComponent so it can skip its own count request on mount (see type.js's
		// DocumentBacklinksSnapshot).
		initialBacklinks: null,
		// The files map of the document answer (`fileId -> payload`), seeded into the editor so that
		// the files it knows are not resolved by a second request.
		initialFiles: null,
		// [#2] `{ authors, time } | null` — last content-change snapshot bundled with the
		// document bootstrap, handed down to ActivityLineComponent's chip (see type.js's
		// DocumentLastChange).
		lastChange: null,
		// ISO-8601 creation timestamp from the bootstrap payload - the activity-line chip
		// falls back to "Created <date>" when there is no last-change info to show.
		createdAt: null,
		// ISO-8601 timestamp of the last change from the bootstrap payload. The visitor's meta
		// line shows it as a date, because the public answer carries no author to build the
		// ordinary chip from.
		updatedAt: null,
		// Bell state bundled with the document bootstrap, handed down to SubscriptionBellComponent
		// so it skips its own getState request on mount.
		initialSubscription: null,
		// "In favorites" flag bundled with the document bootstrap, handed down to the
		// activity-line star. `null` means the bootstrap reported nothing, so the star keeps reading
		// the sidebar store alone.
		initialFavorite: null,
	};
}

export type PageMode = 'view' | 'edit';

export type PageStatus = 'loading' | 'ready' | 'error';

export type DocumentLock = {
	isLocked: boolean,
	lockedBy: number | null,
};

/** Why the server refuses the editing of the file to a user who has the right to it (DTO-02 `editRefusal`). */
export type EditRefusal = {
	code: string,
	// the ru-text of the server, shown as it is
	message: string,
	customData: Record<string, unknown> | null,
};

/** What the page needs to edit the file in place (DTO-02 `edit`): the target of API-01 and the timings. */
export type EditOptions = {
	fileId: number,
	// the unified link of the W level the file was opened by
	uniqueCode: string | null,
	// the public link the guest edits by
	externalLinkHash: string | null,
	maxSize: number,
	heartbeatSeconds: number,
	livenessSeconds: number,
	idleSeconds: number,
	// the preview of the text being edited is offered (DTO-02-PREVIEW); absent - not offered
	preview?: boolean,
	// the threshold of the preview in bytes of UTF-8 with the BOM (DTO-02-PREVIEW); absent - `maxSize`
	previewMaxSize?: number,
};

/** The target of `disk.markdownEditor.watch` (DTO-02 `watch`). */
export type WatchOptions = {
	fileId: number,
	uniqueCode: string | null,
};

/** The opened revision as the server described it (TPL-01, DTO-02 `DOCUMENT_STATE`). */
export type DocumentState = {
	versionId: number | null,
	canEdit: boolean,
	lock: DocumentLock,
	editRefusal: EditRefusal | null,
	// null - the page offers no editing at all: a revision, a reader, the feature is off
	edit: EditOptions | null,
	// PULL-01 tag of the object the page is subscribed to; null for a guest
	pullTag: string | null,
	// what the renewal of the Pull subscription is asked about; non-null exactly when `pullTag` is
	watch: WatchOptions | null,
};

export type PageState = {
	mode: PageMode,
	status: PageStatus,
	// the code of the envelope, or null for a failure which carried none
	errorCode: string | null,
	document: DocumentState,
};

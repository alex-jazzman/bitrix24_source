export interface NoteKbOpenOptions {
	/** Widget of the component the shell is shown in: the navigation bar of the screen belongs to it. */
	layout: LayoutWidget,
	/** Path inside the knowledge base, relative to /note; empty string opens the home of the base. */
	entryPath?: string,
}

export interface NoteKbScreenProps {
	/** Widget the screen builds its navigation bar in. */
	layout: LayoutWidget,
	/** Address of the page of the knowledge base, ready for the web view. */
	url: string,
	/** Title the shell opens with. */
	title: string,
}

export interface NoteKbScreenState {
	/**
	 * Whether the page has shown itself. It answers one question and answers it once: the placeholder
	 * covers the web view until the page reports itself ready AND the pause that follows that report
	 * has run out (`src/screen.js`, `PAGE_READY_DELAY`), and never comes back after that.
	 */
	pageReady: boolean,
}

/**
 * Data of an event of the page, one shape per name of the contract. The names themselves stay in
 * `src/const.js`, in the single copy this half of the bridge is allowed to hold, so the shapes stand
 * here on their own: `parseIncoming()` is what ties a name to its shape.
 */
export type NoteKbIncomingPayload =
	| { url: string }
	| { url: string, name: string }
	| { hasLayer: boolean, canGoBack: boolean, ackId: number | null }
	| { pickId: string, documentId: number, collectionId: number, multiple: boolean }
	| { pickId: string, source: 'files' | 'disk' | null, formats: NoteKbImportFormat[] }
	| { uploadId: string }
	| NoteKbSheet
	| { sheetId: string }
	| NoteKbHeader
	| NoteKbToast;

/** A format of the import as the page asks for it: the extensions in lower case, the ceiling in bytes. */
export interface NoteKbImportFormat {
	extensions: string[],
	maxBytes: number,
	label: string,
}

export interface NoteKbIncomingEvent {
	/** Name of the event, one of those the page is allowed to send. */
	name: string,
	/** Payload already checked against the contract of that name. */
	payload: NoteKbIncomingPayload,
}

export interface NoteKbSheetItem {
	id: string,
	title: string,
	/** Meaning name of the icon as the page sent it; the shell draws only the names it knows. */
	icon?: string,
	destructive?: boolean,
	selected?: boolean,
	disabled?: boolean,
}

export interface NoteKbSheetSection {
	id: string,
	title?: string,
	items: Array<NoteKbSheetItem>,
}

export interface NoteKbSheetTile {
	id: string,
	title: string,
	icon?: string,
}

export interface NoteKbSheetTocItem {
	id: string,
	/** 1..6 */
	level: number,
	title: string,
	current?: boolean,
}

export interface NoteKbSheetConfirm {
	message: string,
	toggle: { label: string, value: boolean } | null,
	confirmLabel: string,
	destructive?: boolean,
}

/** One line of text; the answer is `itemId: 'submit'` with the text in `value`. */
export interface NoteKbSheetInput {
	value: string,
	/** 1..255 */
	maxLength: number,
	placeholder?: string,
	submitLabel?: string,
}

/** Sheet of `note:sheet:open` as `parseSheet()` leaves it: the body matches the kind. */
export interface NoteKbSheet {
	sheetId: string,
	kind: 'menu' | 'confirm' | 'toc' | 'input',
	title?: string,
	subtitle?: string,
	/** menu: a block of ready text above the items, in place of the subtitle */
	info?: { text: string },
	/** menu: drawn before the title in the head of the sheet; the emoji of the document or a meaning name of icon */
	titleGlyph?: { emoji: string } | { icon: string },
	/** menu */
	sections?: Array<NoteKbSheetSection>,
	/** menu */
	tiles?: Array<NoteKbSheetTile>,
	toc?: { items: Array<NoteKbSheetTocItem> },
	confirm?: NoteKbSheetConfirm,
	input?: NoteKbSheetInput,
}

export interface NoteKbHeaderButton {
	id: string,
	/** Meaning name of the icon; an unknown one is shown as the label. */
	icon: string,
	label: string,
	active: boolean,
	disabled: boolean,
}

/** Header of `note:header:set`, at most five buttons. */
export interface NoteKbHeader {
	/** None - the default title of the shell; an empty string - no title. */
	title?: string,
	buttons: Array<NoteKbHeaderButton>,
}

/** Toast of `note:toast:show`; the message is plain text of at most 500 characters. */
export interface NoteKbToast {
	toastId: string,
	message: string,
	kind: 'info' | 'error',
	action: { id: string, title: string } | null,
	/** Seconds, 2..10. */
	duration: number,
}

import type OnlyOffice from "./onlyoffice";
import type { PresenceConfig } from 'disk.document-header';
import type { EditorWarning, FailureEvent } from './save-adapter';

export type WaitingOptions = {
	targetNode: HTMLElement,
	documentSession: DocumentSession,
	object: BaseObject,
	unifiedLinkMode: boolean,
	// the continuation of a short opening posted to its address; absent for any other opening
	shortLinkContinuation?: ?{ url: string, fields: { [string]: string } },
};

export type CommonWarningOptions = {
	container: HTMLElement,
	targetNode: HTMLElement,
	title: string,
	fileName: string,
	description: string,
	linkToDownload: string,
	downloadSizeValue: string,
	// the warning is shown over the opened editor as a modal dialog which can be closed
	overlay?: boolean,
};

export type EditorOptions = {
	targetNode: HTMLElement,
	saveButtonNode: HTMLElement,
	cancelButtonNode: HTMLElement,
	editorNode: HTMLElement,
	headerContainerNode: ?HTMLElement,
	currentUser: User,
	editorWrapper: HTMLElement,
	documentSession: DocumentSession,
	linkToEdit: string,
	// the short public address the opening stays on; absent for any other opening
	shortLink?: ?{ url: string, code: string, editOperation?: 'modeTransition' | 'continue', sessid: string },
	linkToView: string,
	// the usual entry to the document, naming no session: a finished one is left through it
	linkToReopen: string,
	// a visitor of a public link reopens by the link, which the server found to let him edit
	reopenByExternalLink?: boolean,
	sessionEndLockEnabled: boolean,
	// the status of the key as the page was drawn: a status known before the page is not news to it
	contentStatusAtOpen: ?number,
	linkToDownload: string,
	object: BaseObject,
	attachedObject: AttachedObject,
	editorJson: any,
	pullConfig: any,
	logoUrl: ?string,
	// the composition of the header, described by the server together with this page
	headerComposition: ?Object,
	sessionBoostOptions: ?SessionBoostOptions,
	promoShowImmediately: ?boolean,
	// the live roster of the header, as the server described it for this opening
	presenceConfig: ?PresenceConfig,
};

// The one-time automatic show of the widget of the boosts, as the component counts it.
export type SessionBoostOptions = {
	shouldShowButtonWidgetInstantly: boolean,
	optionParamsToControlButtonWidgetDisplay: {
		category: string,
		name: string,
	},
};

export type EditorWarningEvent = {
	data: ?EditorWarning,
}

/**
 * The warning of the editor the adapter reads, the failure of saving it tells the page about and the
 * moment the editor takes that failure back.
 */
export type { EditorWarning, FailureEvent };

export type Context = {
	currentUser: User,
	documentSession: DocumentSession,
	object: BaseObject,
	attachedObject: AttachedObject,
}

export type DocumentSession = {
	id: number,
	hash: string,
}

export type DocumentSessionInfo = {
	contentStatus: ?number,
	wasFinallySaved: boolean,
	// `Save\FailureCategory` of the module: what went wrong on the portal side, `null` on a write
	failureCategory: ?string,
}

/** EVENT-02: the outcome of a save asked for inside the session, Ctrl+S of the editor. */
export type IntermediateSaveInfo = {
	contentStatus: ?number,
	wasWritten: boolean,
	failureCategory: ?string,
}

export type BaseObject = {
	id: number,
	name: string,
	size: ?number,
	updatedBy: ?number,
	uniqueCode: ?string,
	docType: ?string,
}

export type AttachedObject = {
	id: ?number,
}

export type CommandOptions = {
	context: Context,
	onlyOffice: OnlyOffice,
}

export type User = {
	id: number,
	name: string,
	avatar: string,
	infoToken: string,
	onlineAt: ?number,
}

export type DocumentSavedMessage = {
	documentSession: DocumentSession,
	// the signal to the participants of the document comes by the same command and carries no report
	documentSessionInfo: ?DocumentSessionInfo,
	event: string,
}

export type IntermediateSaveMessage = {
	object: BaseObject,
	documentSession: DocumentSession,
	saveInfo: IntermediateSaveInfo,
}

export type ContentUpdatedMessage = {
	object: BaseObject,
	updatedBy: {
		infoToken: string,
	},
}
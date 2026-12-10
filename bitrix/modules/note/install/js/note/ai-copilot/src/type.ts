export type CopilotRequestContext = {
	selectedText: string,
	context: string,
};

export type ApplyTextMode = 'replace' | 'below';

export type SaveImageMode = 'save' | 'above' | 'below';

/**
 * PORT-01: everything content related is implemented by note.editor and passed in.
 * Only `collectContext` is required: a missing port means the action is unavailable,
 * so the matching result event is ignored instead of failing.
 */
export type CopilotPorts = {
	collectContext: () => CopilotRequestContext,
	applyText?: (text: string, mode: ApplyTextMode) => void,
	saveImage?: (url: string, mode: SaveImageMode) => Promise<void>,
};

export const CopilotAdapterMode = Object.freeze({
	EDIT: 'edit',
	READONLY: 'readonly',
});

export type CopilotAdapterModeValue = 'edit' | 'readonly';

export type CopilotAdapterOptions = {
	category: string,
	ports: CopilotPorts,
	mode?: CopilotAdapterModeValue,
	withImage?: boolean,
	// There is no dialog any more: it closed, or the open it was asked for never produced one. The
	// adapter owns the shell and nothing else, so what the owner of the entry points was holding open
	// - focus, a claimed place, a bound card - is released by that owner, the only side that knows them.
	onClose?: () => void,
};

/**
 * A place on the page instead of an element, in page coordinates - the form main.popup takes as a
 * bind target as it is. Both edges are given because the popup reads both: `bottom` is what it opens
 * below, `top` what it flips above when there is no room (popup.ts, TargetPosition). Nothing else of
 * a rectangle is read, so nothing else is part of the form.
 */
export type CopilotBindRect = {
	left: number,
	top: number,
	bottom: number,
};

/**
 * What `ai.copilot` itself is shown with. Where the dialog stands is settled before the call; how it
 * was arrived at is no business of the shell.
 */
type CopilotShellShowOptions = {
	bindElement?: HTMLElement | CopilotBindRect | null,
	width?: number,
};

export type CopilotShowOptions = CopilotShellShowOptions & {
	/**
	 * Where the dialog should stand, asked for at the moment it is shown rather than when it was
	 * called for: the shell is loaded between the two, and what the request is about can move - and
	 * the page under it be scrolled - while that runs. A null answer means there is no such place on
	 * screen any more, and `bindElement` is what is left - the element that was pressed, which is on
	 * screen whenever it can be pressed at all.
	 */
	resolveBindRect?: (() => CopilotBindRect | null) | null,
};

export type CopilotEvent = {
	getData: () => { [key: string]: any } | null,
};

/**
 * The part of the ai.copilot shell this extension relies on. Declared here instead of
 * imported so that the shell stays out of `rel` and is loaded on demand.
 */
export type CopilotShell = {
	init: () => Promise<void>,
	show: (options: CopilotShellShowOptions) => void,
	hide: () => void,
	isShown: () => boolean,
	// One shell serves every dialog the user opens, so the request it was built with is replaced
	// before each show rather than a second shell being built around a new one.
	setSelectedText: (text: string) => void,
	setContext: (text: string) => void,
	subscribe: (eventName: string, handler: (event: CopilotEvent) => void) => void,
	unsubscribe: (eventName: string, handler: (event: CopilotEvent) => void) => void,
};

export type CopilotExtension = {
	Copilot: new (options: { [key: string]: any }) => CopilotShell,
	CopilotEvents: { [key: string]: string },
};

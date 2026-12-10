/** Codes of the API-01 envelope the page tells apart; any other code is a failure of its own. */
export const ErrorCode = Object.freeze({
	SizeLimit: 'DISK_MARKDOWN_RENDER_SIZE_LIMIT',
	ViewerDisabled: 'DISK_MARKDOWN_VIEWER_DISABLED',
	RenderUnavailable: 'DISK_MARKDOWN_RENDER_UNAVAILABLE',
} as const);

/** What the page says about a failure: each kind has a message of its own. */
export const ErrorKind = Object.freeze({
	SizeLimit: 'sizeLimit',
	Unavailable: 'unavailable',
	Generic: 'generic',
} as const);

export type ErrorKindValue = typeof ErrorKind[keyof typeof ErrorKind];

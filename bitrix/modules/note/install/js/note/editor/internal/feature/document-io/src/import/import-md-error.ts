// Copy of the editor's ImportMdErrorCode (const.js), which maps the codes to messages. Pinned by
// document-io-contract.test.js. ACCESS, NETWORK, FORMAT_UNAVAILABLE and SERVER_ERROR come from the server
// conversion, NO_TEXT and TOO_MANY_PAGES from a PDF, DISK_ACCESS from a file of Disk.
export const ImportMdErrorCode = Object.freeze({
	INVALID_EXTENSION: 'INVALID_EXTENSION',
	FILE_TOO_LARGE: 'FILE_TOO_LARGE',
	UNREADABLE: 'UNREADABLE',
	EMPTY: 'EMPTY',
	TOO_MANY_ROWS: 'TOO_MANY_ROWS',
	TOO_MANY_CELLS: 'TOO_MANY_CELLS',
	RESULT_TOO_LARGE: 'RESULT_TOO_LARGE',
	DAMAGED: 'DAMAGED',
	PASSWORD: 'PASSWORD',
	BUSY: 'BUSY',
	RATE_LIMIT: 'RATE_LIMIT',
	ACCESS: 'ACCESS',
	NETWORK: 'NETWORK',
	NO_TEXT: 'NO_TEXT',
	TOO_MANY_PAGES: 'TOO_MANY_PAGES',
	FORMAT_UNAVAILABLE: 'FORMAT_UNAVAILABLE',
	SERVER_ERROR: 'SERVER_ERROR',
	DISK_ACCESS: 'DISK_ACCESS',
});

export type ImportMdErrorLimits = {
	limitBytes?: number,
	limitRows?: number,
	limitPages?: number,
	limitCells?: number,
};

export class ImportMdError extends Error
{
	code: string;
	limitBytes?: number;
	limitRows?: number;
	limitPages?: number;
	limitCells?: number;

	constructor(code: string, limits: ImportMdErrorLimits = {})
	{
		super(code);
		this.name = 'ImportMdError';
		this.code = code;
		for (const key of ['limitBytes', 'limitRows', 'limitPages', 'limitCells'])
		{
			if (limits[key] !== undefined)
			{
				this[key] = limits[key];
			}
		}
	}
}

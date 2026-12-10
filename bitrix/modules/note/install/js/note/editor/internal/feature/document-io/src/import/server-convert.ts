import { Type } from 'main.core';
import { getNoteClient, NoteRequestError } from 'note.client';

import { ImportMdError, ImportMdErrorCode } from './import-md-error.ts';

const CONVERT_ACTION = 'note.infrastructure.ArticleImportController.convert';

const SERVER_CODES: Record<string, string> = Object.freeze({
	NOTE_ARTICLE_IMPORT_UNSUPPORTED: ImportMdErrorCode.INVALID_EXTENSION,
	NOTE_ARTICLE_IMPORT_TOO_LARGE: ImportMdErrorCode.FILE_TOO_LARGE,
	NOTE_ARTICLE_IMPORT_RESULT_TOO_LARGE: ImportMdErrorCode.RESULT_TOO_LARGE,
	NOTE_ARTICLE_IMPORT_DAMAGED: ImportMdErrorCode.DAMAGED,
	NOTE_ARTICLE_IMPORT_PASSWORD: ImportMdErrorCode.PASSWORD,
	NOTE_ARTICLE_IMPORT_EMPTY: ImportMdErrorCode.EMPTY,
	NOTE_ARTICLE_IMPORT_BUSY: ImportMdErrorCode.BUSY,
	NOTE_ARTICLE_IMPORT_RATE_LIMIT: ImportMdErrorCode.RATE_LIMIT,
	NOTE_ARTICLE_IMPORT_UNAVAILABLE: ImportMdErrorCode.FORMAT_UNAVAILABLE,
	NOTE_ARTICLE_IMPORT_FAILED: ImportMdErrorCode.SERVER_ERROR,
	NOTE_ARTICLE_IMPORT_DISK_ACCESS_DENIED: ImportMdErrorCode.DISK_ACCESS,
});

const TOO_LARGE_SERVER_CODE = 'NOTE_ARTICLE_IMPORT_TOO_LARGE';

export type ServerConverted = {
	markdown: string,
	skippedImages: number,
};

// A step of reading a file: sending it, waiting for the answer of the server, reading the pages of a PDF.
// The percent is null while the share of the stage done is unknown.
export type ImportProgress = {
	stage: 'transfer' | 'wait' | 'pages',
	percent: number | null,
};

export type ServerConvertOptions = {
	signal?: AbortSignal,
	onProgress?: (step: ImportProgress) => void,
	// The limit of the format, for a refusal by size that does not name the limit of the server.
	maxBytes?: number,
	maxResultBytes?: number,
};

function abortReason(signal: AbortSignal): unknown
{
	return signal.reason ?? new DOMException('The import was aborted', 'AbortError');
}

// The limit the server refused the file by: its own, or the smaller one of PHP the upload ran into.
function serverMaxBytes(error: NoteRequestError): number | undefined
{
	const errors = Array.isArray(error.response?.errors) ? error.response.errors : [];
	const entry = errors.find(
		(item: unknown): boolean => Type.isPlainObject(item) && item.code === TOO_LARGE_SERVER_CODE,
	);
	const maxBytes = Type.isPlainObject(entry?.customData) ? entry.customData.maxBytes : undefined;

	return Number.isInteger(maxBytes) && maxBytes > 0 ? maxBytes : undefined;
}

// Once the whole body is sent, only the answer of the server is left to wait for.
function uploadProgressListener(
	onProgress: (step: ImportProgress) => void,
): (loaded: number, total: number | null) => void
{
	let sent = false;

	return (loaded: number, total: number | null): void => {
		if (sent)
		{
			return;
		}

		if (total === null || total <= 0)
		{
			onProgress({ stage: 'transfer', percent: null });

			return;
		}

		if (loaded >= total)
		{
			sent = true;
			onProgress({ stage: 'wait', percent: null });

			return;
		}

		onProgress({ stage: 'transfer', percent: Math.max(0, Math.floor(loaded / total * 100)) });
	};
}

export function toImportError(error: NoteRequestError, options: ServerConvertOptions): unknown
{
	if (error.isAccessDenied)
	{
		return new ImportMdError(ImportMdErrorCode.ACCESS);
	}

	const code = error.codes.map((item: string) => SERVER_CODES[item]).find(Boolean);
	if (code === ImportMdErrorCode.FILE_TOO_LARGE)
	{
		return new ImportMdError(code, { limitBytes: serverMaxBytes(error) ?? options.maxBytes });
	}

	if (code === ImportMdErrorCode.RESULT_TOO_LARGE)
	{
		return new ImportMdError(code, { limitBytes: options.maxResultBytes });
	}

	if (code)
	{
		return new ImportMdError(code);
	}

	if (error.isRequestFailure)
	{
		return new ImportMdError(ImportMdErrorCode.NETWORK);
	}

	return error;
}

// HTML and DOCX are read by the server: it hands back the markdown with the pictures already saved to the article.
export async function convertOnServer(
	file: File,
	documentId: number,
	options: ServerConvertOptions = {},
): Promise<ServerConverted>
{
	const formData = new FormData();
	formData.append('documentId', String(documentId));
	formData.append('file', file, file.name);

	const requestOptions: {
		signal?: AbortSignal,
		onUploadProgress?: (loaded: number, total: number | null) => void,
	} = { signal: options.signal };
	if (Type.isFunction(options.onProgress))
	{
		requestOptions.onUploadProgress = uploadProgressListener(options.onProgress);
	}

	let answer = null;
	try
	{
		answer = await getNoteClient().run(CONVERT_ACTION, formData, requestOptions);
	}
	catch (error)
	{
		// The client reports an aborted request as a failed one.
		if (options.signal?.aborted)
		{
			throw abortReason(options.signal);
		}

		throw toImportError(NoteRequestError.fromRejection(error), options);
	}

	return {
		markdown: Type.isString(answer?.markdown) ? answer.markdown : '',
		skippedImages: Math.max(0, Number.parseInt(answer?.skippedImages, 10) || 0),
	};
}

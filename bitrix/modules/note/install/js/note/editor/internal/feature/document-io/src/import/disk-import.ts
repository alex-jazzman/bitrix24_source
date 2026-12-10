import { Event, Loc, Type } from 'main.core';
import { NoteRequestError } from 'note.client';

import { ImportMdError, ImportMdErrorCode } from './import-md-error.ts';
import { toImportError, type ImportProgress, type ServerConverted } from './server-convert.ts';

const IMPORT_DISK_FILE_URL = '/bitrix/services/main/ajax.php'
	+ '?action=note.infrastructure.ArticleImportController.importDiskFile';

// A file picked on Disk: the server hands it to the article by its id.
export type DiskImportSource = {
	kind: 'disk',
	objectId: number,
	name: string,
	size: number,
};

// What the server reads (HTML, DOCX) comes back as markdown, any other format as the file itself.
export type DiskImportAnswer = { kind: 'converted', converted: ServerConverted } | { kind: 'file', file: File };

// An expired session: the controller refused the CSRF token and handed a fresh one.
type CsrfRefusal = { kind: 'csrf', token: string };

export type DiskImportOptions = {
	signal?: AbortSignal,
	onProgress?: (step: ImportProgress) => void,
	maxBytes?: number,
	maxResultBytes?: number,
};

export function isDiskImportSource(source: unknown): boolean
{
	return Type.isPlainObject(source) && source.kind === 'disk';
}

function abortReason(signal: AbortSignal): unknown
{
	return signal.reason ?? new DOMException('The import was aborted', 'AbortError');
}

function isJson(xhr: XMLHttpRequest): boolean
{
	return /^application\/json\b/i.test(xhr.getResponseHeader('Content-Type') ?? '');
}

// The file is sent as an attachment: `filename*` keeps the name as it is, `filename` only its transliteration.
export function fileNameOf(disposition: string, fallback: string): string
{
	const encoded = /filename\*\s*=\s*utf-8''([^;]+)/i.exec(disposition);
	if (encoded)
	{
		try
		{
			return decodeURIComponent(encoded[1].trim());
		}
		catch
		{
			// A broken encoding falls back to the plain name.
		}
	}

	const plain = /filename\s*=\s*"([^"]*)"/i.exec(disposition) ?? /filename\s*=\s*([^;]+)/i.exec(disposition);
	const name = plain ? plain[1].trim() : '';

	return name === '' ? fallback : name;
}

// The fresh token of an `invalid_csrf` refusal, as BX.ajax.runAction takes it.
function freshCsrfToken(answer: unknown): string | null
{
	const errors = Type.isPlainObject(answer) && Type.isArray(answer.errors) ? answer.errors : [];
	const refusal = errors.find((error: unknown): boolean => Type.isPlainObject(error) && error.code === 'invalid_csrf');
	const token = Type.isPlainObject(refusal?.customData) ? refusal.customData.csrf : null;

	return Type.isStringFilled(token) ? token : null;
}

async function readJsonAnswer(body: Blob, options: DiskImportOptions): Promise<DiskImportAnswer | CsrfRefusal>
{
	let answer = null;
	try
	{
		answer = JSON.parse(await body.text());
	}
	catch
	{
		throw new ImportMdError(ImportMdErrorCode.NETWORK);
	}

	if (Type.isPlainObject(answer) && answer.status === 'success')
	{
		const data = Type.isPlainObject(answer.data) ? answer.data : {};

		return {
			kind: 'converted',
			converted: {
				markdown: Type.isString(data.markdown) ? data.markdown : '',
				skippedImages: Math.max(0, Number.parseInt(data.skippedImages, 10) || 0),
			},
		};
	}

	const token = freshCsrfToken(answer);
	if (token !== null)
	{
		return { kind: 'csrf', token };
	}

	const error = toImportError(NoteRequestError.fromRejection(Type.isPlainObject(answer) ? answer : null), options);

	throw error instanceof ImportMdError ? error : new ImportMdError(ImportMdErrorCode.SERVER_ERROR);
}

function isAttachment(disposition: string): boolean
{
	return /^\s*attachment\b/i.test(disposition);
}

// A file comes as an attachment whatever its type, so a file of the user that holds JSON is never read as an
// answer of the controller. A refusal of the controller comes as JSON that is no attachment, whatever the status
// (the quota answers with 429). Anything else, such as a page of a proxy or of an error of the portal, is no file.
function readAnswer(
	xhr: XMLHttpRequest,
	source: DiskImportSource,
	options: DiskImportOptions,
): Promise<DiskImportAnswer | CsrfRefusal>
{
	const body: Blob = xhr.response instanceof Blob ? xhr.response : new Blob([]);
	const disposition = xhr.getResponseHeader('Content-Disposition') ?? '';
	if (xhr.status === 200 && isAttachment(disposition))
	{
		return Promise.resolve({
			kind: 'file',
			file: new File([body], fileNameOf(disposition, source.name), { type: body.type }),
		});
	}

	if (isJson(xhr))
	{
		return readJsonAnswer(body, options);
	}

	const code = xhr.status >= 500 || xhr.status === 0 ? ImportMdErrorCode.NETWORK : ImportMdErrorCode.SERVER_ERROR;

	return Promise.reject(new ImportMdError(code));
}

function listenProgress(xhr: XMLHttpRequest, onProgress: ((step: ImportProgress) => void) | undefined): void
{
	if (!Type.isFunction(onProgress))
	{
		return;
	}

	onProgress({ stage: 'wait', percent: null });
	xhr.addEventListener('progress', (event: ProgressEvent): void => {
		// The markdown of the server is a short answer; only a file is downloaded.
		if (!isAttachment(xhr.getResponseHeader('Content-Disposition') ?? ''))
		{
			return;
		}

		onProgress({
			stage: 'transfer',
			percent: event.lengthComputable && event.total > 0
				? Math.min(100, Math.floor(event.loaded / event.total * 100))
				: null,
		});
	});
}

function sendDiskRequest(
	source: DiskImportSource,
	documentId: number,
	options: DiskImportOptions,
): Promise<DiskImportAnswer | CsrfRefusal>
{
	const { signal } = options;
	if (signal?.aborted)
	{
		return Promise.reject(abortReason(signal));
	}

	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		const onAbort = (): void => xhr.abort();
		const settle = (): void => {
			if (signal)
			{
				Event.unbind(signal, 'abort', onAbort);
			}
		};

		xhr.open('POST', IMPORT_DISK_FILE_URL);
		xhr.responseType = 'blob';
		xhr.setRequestHeader('X-Bitrix-Csrf-Token', Loc.getMessage('bitrix_sessid') ?? '');
		listenProgress(xhr, options.onProgress);
		xhr.addEventListener('load', (): void => {
			settle();
			readAnswer(xhr, source, options).then(resolve).catch(reject);
		});
		xhr.addEventListener('error', (): void => {
			settle();
			reject(new ImportMdError(ImportMdErrorCode.NETWORK));
		});
		xhr.addEventListener('abort', (): void => {
			settle();
			reject(signal?.aborted ? abortReason(signal) : new ImportMdError(ImportMdErrorCode.NETWORK));
		});
		if (signal)
		{
			Event.bind(signal, 'abort', onAbort);
		}

		const formData = new FormData();
		formData.append('documentId', String(documentId));
		formData.append('objectId', String(source.objectId));
		xhr.send(formData);
	});
}

// Asks the server for a file of Disk; the answer is told by its type, not by the name the user picked. An expired
// session is renewed once with the token the server handed, as BX.ajax.runAction does.
export async function requestDiskFile(
	source: DiskImportSource,
	documentId: number,
	options: DiskImportOptions = {},
): Promise<DiskImportAnswer>
{
	const first = await sendDiskRequest(source, documentId, options);
	if (first.kind !== 'csrf')
	{
		return first;
	}

	Loc.setMessage('bitrix_sessid', first.token);
	const second = await sendDiskRequest(source, documentId, options);
	if (second.kind === 'csrf')
	{
		throw new ImportMdError(ImportMdErrorCode.SERVER_ERROR);
	}

	return second;
}

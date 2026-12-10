import { Type } from 'main.core';
import { findArticleImportFormat } from 'note.core';

import { csvToMarkdown } from './import/csv-to-markdown.ts';
import { decodeText } from './import/decode-text.ts';
import { isDiskImportSource, requestDiskFile, type DiskImportSource } from './import/disk-import.ts';
import { ImportMdError, ImportMdErrorCode } from './import/import-md-error.ts';
import { pdfToMarkdown } from './import/pdf-to-markdown.ts';
import { convertOnServer, type ImportProgress } from './import/server-convert.ts';
import { textToMarkdown } from './import/text-to-markdown.ts';

export { ImportMdError, ImportMdErrorCode } from './import/import-md-error.ts';

const MAX_FILE_SIZE = 1048576;
const MAX_RESULT_BYTES = 1_048_576;

export type { ImportProgress, DiskImportSource };

type ImportContext = {
	documentId: number,
	signal?: AbortSignal,
	onProgress?: (step: ImportProgress) => void,
};

export type ImportNotice = { kind: 'images-skipped', count: number } | { kind: 'approximate' };

export type ImportedFile = {
	markdown: string,
	notices: ImportNotice[],
};

// Reads and validates a `.md` file. Knows nothing about the editor/markdown parsing —
// that is the job of applyImportedContent of the editor (src/feature/import/apply-imported-content.js).
export function readMarkdownFile(file: File): Promise<string>
{
	return new Promise((resolve, reject) => {
		const name = typeof file?.name === 'string' ? file.name : '';
		if (!name.toLowerCase().endsWith('.md'))
		{
			reject(new ImportMdError(ImportMdErrorCode.INVALID_EXTENSION));

			return;
		}

		if (Number(file?.size) > MAX_FILE_SIZE)
		{
			reject(new ImportMdError(ImportMdErrorCode.FILE_TOO_LARGE));

			return;
		}

		const reader = new FileReader();
		reader.onload = () => {
			const text = typeof reader.result === 'string' ? reader.result : '';
			if (text.trim() === '')
			{
				reject(new ImportMdError(ImportMdErrorCode.EMPTY));

				return;
			}

			resolve(text);
		};
		reader.onerror = () => {
			reject(new ImportMdError(ImportMdErrorCode.UNREADABLE));
		};
		reader.readAsText(file);
	});
}

function readArrayBuffer(file: File): Promise<ArrayBuffer>
{
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			resolve(reader.result);
		};

		reader.onerror = () => {
			reject(new ImportMdError(ImportMdErrorCode.UNREADABLE));
		};
		reader.readAsArrayBuffer(file);
	});
}

async function readLocalText(file: File, convert: (text: string) => string): Promise<string>
{
	const text = decodeText(await readArrayBuffer(file));
	if (text.trim() === '')
	{
		throw new ImportMdError(ImportMdErrorCode.EMPTY);
	}

	return convert(text);
}

function convertedFile({ markdown, skippedImages }: { markdown: string, skippedImages: number }): ImportedFile
{
	const notices = skippedImages > 0 ? [{ kind: 'images-skipped', count: skippedImages }] : [];

	return { markdown, notices };
}

async function readOnServer(
	file: File,
	format: { maxBytes: number },
	context: ImportContext,
): Promise<ImportedFile>
{
	return convertedFile(await convertOnServer(file, context.documentId, {
		signal: context.signal,
		onProgress: context.onProgress,
		maxBytes: format.maxBytes,
		maxResultBytes: MAX_RESULT_BYTES,
	}));
}

// The layout of a PDF is guessed, so the article is marked as approximate.
export async function readPdfFile(
	file: File,
	options: {
		loadPdfjs?: () => Promise<Object>,
		signal?: AbortSignal,
		onPage?: (read: number, total: number) => void,
	} = {},
): Promise<ImportedFile>
{
	const markdown = await pdfToMarkdown(await readArrayBuffer(file), { ...options, maxBytes: MAX_RESULT_BYTES });

	return { markdown, notices: [{ kind: 'approximate' }] };
}

async function readFileOf(
	file: File,
	format: { reader: string, maxBytes: number },
	context: ImportContext,
): Promise<ImportedFile>
{
	switch (format.reader)
	{
		case 'markdown':
			return { markdown: await readMarkdownFile(file), notices: [] };
		case 'text':
			return { markdown: await readLocalText(file, textToMarkdown), notices: [] };
		case 'csv':
			return {
				markdown: await readLocalText(file, (text) => csvToMarkdown(text, { maxBytes: MAX_RESULT_BYTES })),
				notices: [],
			};
		case 'server':
			return readOnServer(file, format, context);
		case 'pdf':
			return readPdfFile(file, {
				signal: context.signal,
				onPage: context.onProgress
					? (read: number, total: number): void => {
						context.onProgress({ stage: 'pages', percent: Math.floor(read / total * 100) });
					}
					: undefined,
			});
		default:
			throw new ImportMdError(ImportMdErrorCode.INVALID_EXTENSION);
	}
}

function throwIfAborted(signal: ?AbortSignal): void
{
	if (signal?.aborted)
	{
		throw signal.reason ?? new DOMException('The import was aborted', 'AbortError');
	}
}

// Within a stage the percent only grows: a step behind the last one is not passed on.
function forwardOnly(onProgress: ?(step: ImportProgress) => void): ?(step: ImportProgress) => void
{
	if (!Type.isFunction(onProgress))
	{
		return undefined;
	}

	let last = null;

	return (step: ImportProgress): void => {
		const sameStage = last !== null && last.stage === step.stage;
		if (sameStage && last.percent !== null && (step.percent === null || step.percent <= last.percent))
		{
			return;
		}

		last = step;
		onProgress({ stage: step.stage, percent: step.percent });
	};
}

function checkedFormat(source: File | DiskImportSource): { reader: string, maxBytes: number }
{
	const format = findArticleImportFormat(Type.isString(source?.name) ? source.name : '');
	if (format === null)
	{
		throw new ImportMdError(ImportMdErrorCode.INVALID_EXTENSION);
	}

	if (Number(source?.size) > format.maxBytes)
	{
		throw new ImportMdError(ImportMdErrorCode.FILE_TOO_LARGE, { limitBytes: format.maxBytes });
	}

	return format;
}

// The server either reads the file itself or hands it back; then it is read by the name the server gave it.
async function readDiskFile(
	source: DiskImportSource,
	format: { maxBytes: number },
	context: ImportContext,
): Promise<ImportedFile>
{
	const answer = await requestDiskFile(source, context.documentId, {
		signal: context.signal,
		onProgress: context.onProgress,
		maxBytes: format.maxBytes,
		maxResultBytes: MAX_RESULT_BYTES,
	});
	if (answer.kind === 'converted')
	{
		return convertedFile(answer.converted);
	}

	throwIfAborted(context.signal);
	const fileFormat = checkedFormat(answer.file);
	if (fileFormat.reader === 'server')
	{
		throw new ImportMdError(ImportMdErrorCode.SERVER_ERROR);
	}

	return readFileOf(answer.file, fileFormat, context);
}

// Turns a file of any format of the article import, or a file picked on Disk, into markdown, ready for
// applyImportedContent of the editor.
export async function readImportFile(
	source: File | DiskImportSource,
	options: ImportContext,
): Promise<ImportedFile>
{
	const context = { ...options, onProgress: forwardOnly(options?.onProgress) };
	const format = checkedFormat(source);

	throwIfAborted(context?.signal);
	const { markdown, notices } = isDiskImportSource(source)
		? await readDiskFile(source, format, context)
		: await readFileOf(source, format, context);
	throwIfAborted(context?.signal);

	if (markdown.trim() === '')
	{
		throw new ImportMdError(ImportMdErrorCode.EMPTY);
	}

	if (new TextEncoder().encode(markdown).length > MAX_RESULT_BYTES)
	{
		throw new ImportMdError(ImportMdErrorCode.RESULT_TOO_LARGE, { limitBytes: MAX_RESULT_BYTES });
	}

	return { markdown, notices };
}

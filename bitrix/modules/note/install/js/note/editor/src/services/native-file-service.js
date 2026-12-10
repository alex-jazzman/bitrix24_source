import { Event, Type } from 'main.core';
import { NoteBridgeEvent, NoteFilePickSource, NoteMobileBridge, NoteMobileBridgeContext } from 'note.ui.mobile-bridge';
import { findArticleImportFormat, type ArticleImportFormat } from 'note.core';
import { toPositiveInt } from '../utils/normalize';

const pendingPicks: Map<string, (items: Array<Object>) => void> = new Map();
const pendingTextPicks: Map<string, (data: Object) => void> = new Map();
const pendingReadings: Map<string, (name: string) => void> = new Map();
const pendingImports: Map<string, ImportPick> = new Map();
let unsubscribe = null;
let unsubscribeText = null;
let unsubscribeReading = null;
let unsubscribeImport = [];

// A file comes in parts, and the next part is due within this time once the reading has begun.
export const IMPORT_SILENCE_MS = 30 * 1000;

type ImportPick = {
	reading: (data: Object) => void,
	chunk: (data: Object) => void,
	picked: (data: Object) => void,
	drop: () => void,
};
// The editors this service is open for. A page may hold more than one at a time (a document and the
// description of a collection), and the one that closes first must not take the subscription of the
// other with it.
let openEditors = 0;

// The refusals the shell can answer a read with. Each value is the code of the same failure on the
// page, so a caller reading a file has one set of failures however the file was chosen.
export const NativeFileErrorCode = Object.freeze({
	UNREADABLE: 'UNREADABLE',
	INVALID_EXTENSION: 'INVALID_EXTENSION',
	FILE_TOO_LARGE: 'FILE_TOO_LARGE',
});

// What the shell puts in the `error` field of its answer, and the failure each stands for here. A
// code the shell does not name falls back to the unreadable one.
const SHELL_TEXT_ERRORS = Object.freeze({
	'wrong-type': NativeFileErrorCode.INVALID_EXTENSION,
	unreadable: NativeFileErrorCode.UNREADABLE,
});

export class NativeFileError extends Error
{
	code: string;

	constructor(code: string)
	{
		super(code);
		this.name = 'NativeFileError';
		this.code = code;
	}
}

const KNOWN_SOURCES: Set<string> = new Set(Object.values(NoteFilePickSource));

function createPickId(): string
{
	return `pick-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function handlePicked(data: Object): void
{
	const pickId = Type.isPlainObject(data) && Type.isStringFilled(data.pickId) ? data.pickId : '';
	const handler = pendingPicks.get(pickId);
	// A label nobody here asked with belongs to somebody else: the reader is free to press the button
	// twice, and each press is answered under its own label or not at all.
	if (!handler)
	{
		return;
	}

	pendingPicks.delete(pickId);
	handler(Type.isArrayFilled(data.items) ? data.items : []);
}

function handleTextPicked(data: Object): void
{
	const pickId = Type.isPlainObject(data) && Type.isStringFilled(data.pickId) ? data.pickId : '';
	const handler = pendingTextPicks.get(pickId);
	if (!handler)
	{
		return;
	}

	pendingTextPicks.delete(pickId);
	pendingReadings.delete(pickId);
	handler(data);
}

function importHandler(kind: 'reading' | 'chunk' | 'picked'): (data: Object) => void
{
	return (data: Object) => {
		const pickId = Type.isPlainObject(data) && Type.isStringFilled(data.pickId) ? data.pickId : '';
		pendingImports.get(pickId)?.[kind](data);
	};
}

function decodeChunk(data: mixed): ?Uint8Array
{
	if (!Type.isString(data))
	{
		return null;
	}

	try
	{
		const binary = atob(data);
		const bytes = new Uint8Array(binary.length);
		for (let index = 0; index < binary.length; index++)
		{
			bytes[index] = binary.codePointAt(index);
		}

		return bytes;
	}
	catch
	{
		return null;
	}
}

function importRefusal(data: Object, formats: ReadonlyArray<ArticleImportFormat>): Error
{
	if (data.error === 'wrong-type')
	{
		return Object.assign(new NativeFileError(NativeFileErrorCode.INVALID_EXTENSION), {
			refusal: { reason: 'format' },
		});
	}

	const maxBytes = toPositiveInt(data.maxBytes);
	const known = findArticleImportFormat(String(data.name ?? ''), formats);
	const format = Type.isStringFilled(data.label) && maxBytes !== null
		? { label: data.label, maxBytes }
		: known && { label: known.label, maxBytes: known.maxBytes };

	return Object.assign(new NativeFileError(NativeFileErrorCode.FILE_TOO_LARGE), {
		refusal: { reason: 'size', format: format ?? null },
	});
}

function handleTextReading(data: Object): void
{
	const pickId = Type.isPlainObject(data) && Type.isStringFilled(data.pickId) ? data.pickId : '';
	const handler = pendingReadings.get(pickId);
	if (!handler)
	{
		return;
	}

	pendingReadings.delete(pickId);
	handler(Type.isStringFilled(data.name) ? data.name : '');
}

/**
 * Ids of the objects of Disk among what the reader chose. An element of Disk is told from a file of
 * the device by carrying one, and it arrives as a string.
 */
export function readDiskObjectIds(items: mixed): Array<number>
{
	if (!Type.isArrayFilled(items))
	{
		return [];
	}

	return items
		.map((item: mixed) => (Type.isPlainObject(item) ? toPositiveInt(item.diskObjectId) : null))
		.filter((objectId) => objectId !== null)
	;
}

/**
 * Files of the device among what the reader chose. A file of the device is told from an element of
 * Disk by carrying a label of upload instead of an identifier of an object: the file itself stays on
 * the device, and the shell uploads it under that very label.
 */
export function readDeviceFiles(items: mixed): Array<Object>
{
	if (!Type.isArrayFilled(items))
	{
		return [];
	}

	return items.filter(
		(item: mixed) => Type.isPlainObject(item) && Type.isStringFilled(item.uploadId),
	);
}

/**
 * The one entry point of a file inside the native shell: the page asks the app to show its own
 * picker and is told, later, what the reader chose.
 *
 * Asking is not a request with an answer. The picker of the app has two callbacks of its own, they
 * come in no fixed order and may stand seconds apart, and closing the list means it left the screen —
 * not that the reader is done. So a choice arrives as a notification, and a cancel arrives as no
 * notification at all: there is nothing to wait for and nothing to time out. Any delay hung on the
 * close would be a guess, and a guess eats a file that was chosen.
 *
 * Which is why the subscription lives as long as an editor is open, and not as long as a request is
 * standing.
 */
export const NativeFileService = {
	/**
	 * Whether the shell has announced its bridge. Asked at the moment of the click rather than
	 * remembered: the announcement comes after the first frame, and a document may well be open
	 * before it.
	 */
	isDeclared(): boolean
	{
		return NoteMobileBridgeContext.get();
	},

	start(): void
	{
		openEditors += 1;
		if (unsubscribe)
		{
			return;
		}

		unsubscribe = NoteMobileBridge.subscribe(NoteBridgeEvent.FILE_PICKED, handlePicked);
		unsubscribeText = NoteMobileBridge.subscribe(NoteBridgeEvent.FILE_TEXT_PICKED, handleTextPicked);
		unsubscribeReading = NoteMobileBridge.subscribe(NoteBridgeEvent.FILE_TEXT_READING, handleTextReading);
		unsubscribeImport = [
			NoteMobileBridge.subscribe(NoteBridgeEvent.FILE_IMPORT_READING, importHandler('reading')),
			NoteMobileBridge.subscribe(NoteBridgeEvent.FILE_IMPORT_CHUNK, importHandler('chunk')),
			NoteMobileBridge.subscribe(NoteBridgeEvent.FILE_IMPORT_PICKED, importHandler('picked')),
		];
	},

	stop(): void
	{
		openEditors = Math.max(0, openEditors - 1);
		if (openEditors > 0)
		{
			return;
		}

		unsubscribe?.();
		unsubscribe = null;
		unsubscribeText?.();
		unsubscribeText = null;
		unsubscribeReading?.();
		unsubscribeReading = null;
		unsubscribeImport.forEach((stop) => stop());
		unsubscribeImport = [];
		pendingPicks.clear();
		pendingTextPicks.clear();
		pendingReadings.clear();
		[...pendingImports.values()].forEach((pick) => pick.drop());
	},

	/**
	 * Asks the app for a file. Answers whether the ask reached the shell — and nothing about what the
	 * reader will do with the picker, which is not this call's to know.
	 *
	 * @param onPicked receives the elements of the choice under this very label, once and never again.
	 * @param sources narrows the picker to these sources (NoteFilePickSource); without them, every source.
	 */
	requestPick({ documentId, collectionId, multiple = true, sources = null, onPicked }: {
		documentId?: number | null,
		collectionId?: number | null,
		multiple?: boolean,
		sources?: ?Array<string>,
		onPicked: (items: Array<Object>) => void,
	}): boolean
	{
		if (!Type.isFunction(onPicked))
		{
			return false;
		}

		const pickId = createPickId();
		const payload: Object = {
			pickId,
			documentId: toPositiveInt(documentId) ?? 0,
			collectionId: toPositiveInt(collectionId) ?? 0,
			multiple: multiple !== false,
		};
		const knownSources = Type.isArray(sources) ? sources.filter((source) => KNOWN_SOURCES.has(source)) : [];
		if (knownSources.length > 0)
		{
			payload.sources = [...new Set(knownSources)];
		}
		const sent = NoteMobileBridge.send(NoteBridgeEvent.FILE_PICK, payload);

		if (sent)
		{
			pendingPicks.set(pickId, onPicked);
		}

		return sent;
	},

	/**
	 * Asks the app for a file the page reads rather than attaches, and answers with it in the shape a
	 * chosen file has in a browser: the body of the file and its name, and nothing of the device.
	 *
	 * A cancel is the answer that never comes, the same as with a choice of files — so the promise of a
	 * cancelled pick is never settled, and there is nothing waiting on it.
	 *
	 * @param onReading is told once that the chosen file is being read (a file of a cloud storage is
	 * downloaded first). An older app does not say so, and then it is simply never called.
	 * @return the file, or null when the shell is not there to ask.
	 */
	requestTextFile({ type = 'text/plain', onReading }: {
		type?: string,
		onReading?: (name: string) => void,
	} = {}): Promise<File | null>
	{
		return new Promise((resolve, reject) => {
			const pickId = createPickId();
			const sent = NoteMobileBridge.send(NoteBridgeEvent.FILE_TEXT_PICK, { pickId });
			if (!sent)
			{
				resolve(null);

				return;
			}

			if (Type.isFunction(onReading))
			{
				pendingReadings.set(pickId, onReading);
			}

			pendingTextPicks.set(pickId, (data: Object) => {
				const name = Type.isStringFilled(data?.name) ? data.name : '';
				const text = Type.isString(data?.text) ? data.text : '';
				// A file that could not be read must never reach the caller as an empty one: an import
				// replaces the whole body, and an empty body would wipe the document instead of failing.
				if (Type.isStringFilled(data?.error) || name === '')
				{
					reject(new NativeFileError(
						SHELL_TEXT_ERRORS[data?.error] ?? NativeFileErrorCode.UNREADABLE,
					));

					return;
				}

				resolve(new File([text], name, { type }));
			});
		});
	},

	/**
	 * Asks the app for a file of any format of the article import. The shell reads it and hands it over in
	 * base64 parts, which are decoded as they come; the file is put together once the shell says it is all.
	 *
	 * A dismissed picker never answers, as with every pick: nothing waits on it. Once the reading has begun,
	 * a part late by IMPORT_SILENCE_MS fails the read. A refusal of the shell carries `refusal`, the words
	 * of which are those of the window.
	 *
	 * @return the file, or null when the shell is not there to ask or the pick was abandoned by `signal`.
	 */
	requestImportFile({ source = null, formats, onReading, signal = null }: {
		source?: 'files' | 'disk' | null,
		formats: ReadonlyArray<ArticleImportFormat>,
		onReading?: (name: string) => void,
		signal?: ?AbortSignal,
	}): Promise<File | null>
	{
		return new Promise((resolve, reject) => {
			if (signal?.aborted)
			{
				resolve(null);

				return;
			}

			const pickId = createPickId();
			const parts: Array<Uint8Array> = [];
			let received = 0;
			let silence = null;
			let readingName = null;
			// The shell measures the file before it reads it; a file that grows past its format all the same is
			// not taken in. The format of the name once the reading is told, the largest of all before that.
			const largest: ?ArticleImportFormat = formats.reduce(
				(top: ?ArticleImportFormat, format: ArticleImportFormat) => (
					top === null || format.maxBytes > top.maxBytes ? format : top
				),
				null,
			);
			const limit = (): ?ArticleImportFormat => {
				const known = readingName === null ? null : findArticleImportFormat(readingName, formats);

				return known ?? largest;
			};

			const settle = (): void => {
				clearTimeout(silence);
				pendingImports.delete(pickId);
				if (signal)
				{
					Event.unbind(signal, 'abort', abandon);
				}
			};

			const fail = (error: Error): void => {
				settle();
				reject(error);
			};
			const unreadable = (): void => fail(new NativeFileError(NativeFileErrorCode.UNREADABLE));
			const waitForMore = (): void => {
				clearTimeout(silence);
				silence = setTimeout(unreadable, IMPORT_SILENCE_MS);
			};

			function abandon(): void
			{
				settle();
				resolve(null);
			}

			pendingImports.set(pickId, {
				// A long download of Disk tells it again and again: each tell gives the read its time anew.
				reading: (data: Object) => {
					waitForMore();
					const told = readingName !== null;
					readingName = Type.isStringFilled(data.name) ? data.name : '';
					if (!told && Type.isFunction(onReading))
					{
						onReading(readingName);
					}
				},
				chunk: (data: Object) => {
					const bytes = data.index === parts.length ? decodeChunk(data.data) : null;
					if (bytes === null)
					{
						unreadable();

						return;
					}

					parts.push(bytes);
					received += bytes.length;
					const format = limit();
					if (format && received > format.maxBytes)
					{
						parts.length = 0;
						const { label, maxBytes } = format;
						fail(importRefusal({ error: 'too-large', label, maxBytes }, formats));

						return;
					}

					waitForMore();
				},
				picked: (data: Object) => {
					if (Type.isStringFilled(data.error))
					{
						const refused = data.error === 'wrong-type' || data.error === 'too-large';
						if (!refused)
						{
							unreadable();

							return;
						}

						fail(importRefusal(data, formats));

						return;
					}

					const name = Type.isStringFilled(data.name) ? data.name : '';
					if (name === '' || data.chunks !== parts.length || data.size !== received)
					{
						unreadable();

						return;
					}

					settle();
					resolve(new File(parts, name));
				},
				drop: abandon,
			});
			if (signal)
			{
				Event.bind(signal, 'abort', abandon);
			}

			const sent = NoteMobileBridge.send(NoteBridgeEvent.FILE_IMPORT_PICK, {
				pickId,
				source,
				formats: formats.map(({ extensions, maxBytes, label }) => ({
					extensions: [...extensions],
					maxBytes,
					label,
				})),
			});
			if (!sent)
			{
				abandon();
			}
		});
	},
};

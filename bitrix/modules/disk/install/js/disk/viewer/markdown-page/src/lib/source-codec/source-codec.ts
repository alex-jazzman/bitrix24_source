export type LineSeparator = '\n' | '\r\n' | '\r';

/** The source of a Markdown file as the editor gets it: the text plus what is needed to write the same bytes back. */
export type DecodedSource = {
	text: string,
	hasBom: boolean,
	lineSeparator: LineSeparator,
};

/** The bytes of the file are not a valid UTF-8 text (or not a valid base64 at all). */
export class SourceEncodingError extends Error
{
	constructor(message: string = 'The source is not a valid UTF-8 text')
	{
		super(message);
		this.name = 'SourceEncodingError';
	}
}

const Bom: ReadonlyArray<number> = Object.freeze([0xEF, 0xBB, 0xBF]);

// String.fromCodePoint takes its arguments on the stack: a chunk keeps 2 MB from overflowing it.
const ChunkSize = 0x8000;

export function decodeSource(base64: string): DecodedSource
{
	const bytes = base64ToBytes(base64);
	const hasBom = startsWithBom(bytes);
	let text = '';
	try
	{
		text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
			hasBom ? bytes.subarray(Bom.length) : bytes,
		);
	}
	catch
	{
		throw new SourceEncodingError();
	}

	return { text, hasBom, lineSeparator: detectLineSeparator(text) };
}

/** The only kind of line break the text uses; `\n` for mixed breaks or none at all. */
export function detectLineSeparator(text: string): LineSeparator
{
	const found = new Set<LineSeparator>();
	for (const match of text.matchAll(/\r\n|\r|\n/g))
	{
		found.add(match[0] as LineSeparator);
		if (found.size > 1)
		{
			return '\n';
		}
	}

	return found.size === 1 ? [...found][0] : '\n';
}

export function encodeSource(text: string, hasBom: boolean): string
{
	const encoded = new TextEncoder().encode(text);
	if (!hasBom)
	{
		return bytesToBase64(encoded);
	}

	const bytes = new Uint8Array(Bom.length + encoded.length);
	bytes.set(Bom, 0);
	bytes.set(encoded, Bom.length);

	return bytesToBase64(bytes);
}

function base64ToBytes(base64: string): Uint8Array
{
	let binary = '';
	try
	{
		binary = atob(base64);
	}
	catch
	{
		throw new SourceEncodingError('The source is not a valid base64 string');
	}

	const bytes = new Uint8Array(binary.length);
	for (let index = 0; index < binary.length; index++)
	{
		bytes[index] = binary.codePointAt(index) ?? 0;
	}

	return bytes;
}

function bytesToBase64(bytes: Uint8Array): string
{
	const chunks: string[] = [];
	for (let offset = 0; offset < bytes.length; offset += ChunkSize)
	{
		chunks.push(String.fromCodePoint(...bytes.subarray(offset, offset + ChunkSize)));
	}

	return btoa(chunks.join(''));
}

function startsWithBom(bytes: Uint8Array): boolean
{
	return bytes.length >= Bom.length && Bom.every((byte, index) => bytes[index] === byte);
}

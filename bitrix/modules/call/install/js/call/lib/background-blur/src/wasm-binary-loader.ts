export type WasmBinarySource = {
	url: string,
	// blob urls outlive the fetch that made them: the engine releases the url once the segmenter
	// has read it, and the fallback release does nothing because that url is not ours
	release: () => void,
};

const noop = (): void => {};

// the one thing the retry has to know, carried by type rather than by message: a second request
// to the same url would be answered exactly as the first one was
class SettledPackedCopyError extends Error
{
	constructor(message: string)
	{
		super(message);
		// the fallback path prints this error, and a bare Error names nothing in the console
		this.name = 'SettledPackedCopyError';
	}
}

const GzipMagic = [0x1F, 0x8B];
const WasmMagic = [0x00, 0x61, 0x73, 0x6D];

const startsWith = (bytes: Uint8Array, magic: number[]): boolean => magic.every(
	(byte: number, index: number) => bytes[index] === byte,
);

type PeekedBody = {
	head: Uint8Array,
	stream: ReadableStream,
};

// the signature sits at the head of the body, but a reader hands out whole chunks: the ones it
// took to collect the first bytes are kept and replayed ahead of the rest, so the body is read
// once and nothing of it is lost. a body that ends earlier yields the short head it had
const peekBodyHead = async (body: ReadableStream, count: number): Promise<PeekedBody> => {
	const reader = body.getReader();
	const seen: Uint8Array[] = [];
	let size = 0;

	while (size < count)
	{
		// eslint-disable-next-line no-await-in-loop
		const { value, done } = await reader.read();
		if (done)
		{
			break;
		}

		if (value && value.length > 0)
		{
			seen.push(value);
			size += value.length;
		}
	}

	const head = new Uint8Array(Math.min(size, count));
	let filled = 0;
	seen.forEach((chunk: Uint8Array) => {
		if (filled < head.length)
		{
			const part = chunk.subarray(0, head.length - filled);
			head.set(part, filled);
			filled += part.length;
		}
	});

	const stream = new ReadableStream({
		start(controller)
		{
			seen.forEach((chunk: Uint8Array) => controller.enqueue(chunk));
		},
		async pull(controller)
		{
			const { value, done } = await reader.read();
			if (done)
			{
				controller.close();

				return;
			}

			controller.enqueue(value);
		},
		cancel(reason)
		{
			return reader.cancel(reason);
		},
	});

	return { head, stream };
};

// the type is what makes the blob url compilable while it streams, so it is set on the response
// the bytes are read from rather than on a second blob wrapped around them
const asWasmBlob = (stream: ReadableStream): Promise<Blob> => {
	return new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }).blob();
};

const loadPackedBinary = async (packedUrl: string, signal?: AbortSignal): Promise<Blob> => {
	const response = await fetch(packedUrl, { credentials: 'same-origin', signal });
	if (!response.ok || !response.body)
	{
		// an installation that never deployed the copy will not have it a moment later
		throw new SettledPackedCopyError(`download failed: ${response.status}`);
	}

	const { head, stream } = await peekBodyHead(response.body, WasmMagic.length);
	if (head.length < WasmMagic.length)
	{
		await stream.cancel();

		throw new SettledPackedCopyError(`body of ${head.length} bytes holds no signature`);
	}

	// a front end that undid the compression for us leaves the module itself on the wire: those
	// bytes go to the engine as they are, and the 11.8 MB copy stays untouched
	if (startsWith(head, WasmMagic))
	{
		return asWasmBlob(stream);
	}

	if (!startsWith(head, GzipMagic))
	{
		await stream.cancel();

		// whatever the body turned out to be, the same url answers the same bytes
		throw new SettledPackedCopyError(`unexpected first bytes: ${[...head].join(' ')}`);
	}

	// checked on the global rather than by name: the module runs in a worker, where an engine
	// without the api leaves the identifier undeclared
	if (!globalThis.DecompressionStream)
	{
		await stream.cancel();

		// an engine grows no DecompressionStream between two requests
		throw new SettledPackedCopyError('DecompressionStream is unavailable');
	}

	return asWasmBlob(stream.pipeThrough(new DecompressionStream('gzip')));
};

// the emscripten loader reads the binary with this very fetch, so a csp whose connect-src has no
// blob: refuses it here, and not on both delegates after the url was handed on. the body is left
// unread: the module behind the url is for the engine to read
const assertBlobUrlReadable = async (url: string, signal?: AbortSignal): Promise<void> => {
	const response = await fetch(url, { credentials: 'same-origin', signal });
	await response.body?.cancel();
};

const loadWithOneRetry = async (packedUrl: string, signal?: AbortSignal): Promise<Blob> => {
	try
	{
		return await loadPackedBinary(packedUrl, signal);
	}
	catch (error)
	{
		// a load nobody waits for any more, and an answer a second request cannot change
		if (signal?.aborted || error instanceof SettledPackedCopyError)
		{
			throw error;
		}

		// a connection lost near the end of 3.4 MB, or bytes that arrived damaged, are worth one
		// more request: the fallback costs 11.8 MB on top of what was already spent
		return loadPackedBinary(packedUrl, signal);
	}
};

// the packed copy carries a name no server treats as wasm or gzip, so its bytes arrive as they
// were committed. the first bytes say what to do with them: gzip is inflated here, a module a
// front end already inflated is passed on untouched, anything else is not the copy we asked for.
// a request that failed on the way is repeated once, and only then is the plain .wasm url
// answered instead - for a copy an installation never deployed, bytes that are damaged or not
// the module, an engine without DecompressionStream, a blob url the page may not fetch. the url
// is chosen here once, before the engine tries either delegate. a cancelled load is neither: the
// abort is raised to the caller, because nobody is waiting for a slower url either.
export const resolveWasmBinaryUrl = async (
	packedUrl: string,
	fallbackUrl: string,
	signal?: AbortSignal,
): Promise<WasmBinarySource> => {
	let blobUrl: string | null = null;
	try
	{
		const url = URL.createObjectURL(await loadWithOneRetry(packedUrl, signal));
		blobUrl = url;
		await assertBlobUrlReadable(url, signal);

		return {
			url,
			release: () => URL.revokeObjectURL(url),
		};
	}
	catch (error)
	{
		if (blobUrl !== null)
		{
			URL.revokeObjectURL(blobUrl);
		}

		if (signal?.aborted)
		{
			throw error;
		}

		// a warning and not an error: the fallback url loads the same engine, only slower
		// eslint-disable-next-line no-console
		console.warn(`Background blur: packed wasm unavailable, falling back to ${fallbackUrl}`, error);

		return { url: fallbackUrl, release: noop };
	}
};

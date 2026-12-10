import { Type } from 'main.core';

import { MAX_IMAGE_SIZE } from '../const';
import { FileUploadService } from './file-upload-service';
import { buildAttachmentAttrs } from '../extensions/attachments/upload-node-view';

// What a generated image is called in the document when its address carries no name of its own.
const DEFAULT_IMAGE_NAME = 'ai-image';

const EXTENSION_BY_MIME_TYPE = Object.freeze({
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'image/avif': 'avif',
	'image/bmp': 'bmp',
});

const NAMED_IMAGE_IN_URL = /\/([^#/?]+\.(?:png|jpe?g|webp|gif|avif|bmp))(?:[#?]|$)/i;

/**
 * Bounds for a body the tab buffers whole. The address belongs to the AI provider, not to us, so
 * the answer is treated as an answer from outside: a generated image is a few megabytes, and
 * anything past this is not one. `MAX_IMAGE_SIZE` is the ceiling of what the document accepts as an
 * upload and is no bound at all for something already held in memory.
 *
 * The wait is bounded too, and not only for the user: the one place a generated image can be saved
 * from is held for the whole request (`#inFlight` in ai-result-claim.js), so a request that never
 * answers would close that place for the rest of the dialog.
 */
const MAX_GENERATED_IMAGE_BYTES = 32 * 1024 * 1024;
const DOWNLOAD_TIMEOUT = 30000;

/**
 * A name the file keeps in the document. The address the model returns usually ends in a real file
 * name, and that name says more than a generated one; when it does not, the type gives the suffix,
 * because `assertFile` and the server both read the document by its extension.
 */
function imageFileName(url: string, mimeType: string): string
{
	const namedInUrl = NAMED_IMAGE_IN_URL.exec(url)?.[1];
	if (namedInUrl)
	{
		try
		{
			return decodeURIComponent(namedInUrl);
		}
		catch
		{
			return namedInUrl;
		}
	}

	const extension = EXTENSION_BY_MIME_TYPE[mimeType.toLowerCase()];

	return extension ? `${DEFAULT_IMAGE_NAME}.${extension}` : DEFAULT_IMAGE_NAME;
}

// The size the answer declares, read before the body is: refusing something already buffered
// protects nothing. An answer that declares no size is let through to the check below.
function assertDeclaredSize(response: Object): void
{
	const declared = Number.parseInt(response.headers?.get('Content-Length') ?? '', 10);
	if (Number.isFinite(declared) && declared > MAX_GENERATED_IMAGE_BYTES)
	{
		throw new Error(`The generated image is too large (${declared} bytes)`);
	}
}

/**
 * Fetches the generated image and wraps it in a file, the way `main.post.form` does it for the same
 * kind of address (`parsers/aiImageGenerator.js`). The browser downloads it, not the server: the
 * address is short lived and issued to this session.
 *
 * @throws {Error} when the address answers with anything but an image, answers with too much of it,
 *   or does not answer in time.
 */
export async function downloadImageFile(url: string): Promise<File>
{
	const abort = new AbortController();
	const timeout = setTimeout(() => abort.abort(), DOWNLOAD_TIMEOUT);

	try
	{
		const response = await fetch(url, { signal: abort.signal });
		if (!response.ok)
		{
			throw new Error(`The generated image is not available (HTTP ${response.status})`);
		}

		assertDeclaredSize(response);

		const blob = await response.blob();
		// Again, for an answer that declared nothing: the check above cannot be the only one, or a
		// body sent without a length would have no bound but the clock.
		if (blob.size > MAX_GENERATED_IMAGE_BYTES)
		{
			throw new Error(`The generated image is too large (${blob.size} bytes)`);
		}

		// A body with no type of its own is left as it is: `assertFile` refuses it below, and naming a
		// type we did not get would send the server a file it never promised to accept.
		const mimeType = Type.isStringFilled(blob.type) ? blob.type : '';

		return new File([blob], imageFileName(url, mimeType), { type: mimeType });
	}
	catch (error)
	{
		if (error?.name === 'AbortError')
		{
			throw new Error(`The generated image did not arrive within ${DOWNLOAD_TIMEOUT} ms`);
		}

		throw error;
	}
	finally
	{
		clearTimeout(timeout);
	}
}

/**
 * Puts a generated image into the files of the document and answers with the attributes of the node
 * that shows it.
 *
 * The upload is the document's own one: it checks the right to write, ties the file to the document
 * and hands back its identifier. No request of this feature's own reaches the server.
 *
 * @throws {Error} when the image cannot be fetched, is not an acceptable image, or the upload fails.
 */
export async function uploadAiImage({ url, documentId, collectionId = null }: {
	url: string,
	documentId: number,
	collectionId?: number | null,
}): Promise<Object>
{
	const file = await downloadImageFile(url);
	FileUploadService.assertFile(file, {
		accept: 'image/*',
		maxSize: MAX_IMAGE_SIZE,
		allowMedia: true,
	});

	const uploaded = await FileUploadService.uploadToServer(file, { documentId, collectionId });
	const attrs = buildAttachmentAttrs({ ...uploaded, documentId, mimeType: uploaded.type }, 'imageAttachment');
	if (!attrs)
	{
		throw new Error('The upload returned no file to show');
	}

	return attrs;
}

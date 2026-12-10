import { Event, Extension, Type } from 'main.core';

import { getImageExtension, MAX_PASTED_IMAGE_BYTES } from './clipboard-image-paste';

const DOWNLOAD_TIMEOUT_MS = 15000;

export async function fetchPastedImage(url: URL, signal: AbortSignal): Promise<File>
{
	if (signal.aborted)
	{
		throw new DOMException('Paste canceled', 'AbortError');
	}

	const controller = new AbortController();
	const configuredLimit = Extension.getSettings('ui.uploader.core').get('maxFileSize', MAX_PASTED_IMAGE_BYTES);
	const limit = Type.isNumber(configuredLimit) && configuredLimit > 0
		? Math.min(configuredLimit, MAX_PASTED_IMAGE_BYTES)
		: MAX_PASTED_IMAGE_BYTES
	;
	const abort = (): void => controller.abort();
	Event.bind(signal, 'abort', abort, { once: true });
	const timeout = setTimeout(abort, DOWNLOAD_TIMEOUT_MS);

	try
	{
		const response = await fetch(url.href, {
			mode: 'cors',
			credentials: url.origin === window.location.origin ? 'same-origin' : 'omit',
			referrerPolicy: 'no-referrer',
			signal: controller.signal,
		});
		const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? '';
		const extension = getImageExtension(mime);
		if (!response.ok || !response.body || !extension)
		{
			throw new Error('Unsupported pasted image');
		}

		if (Number(response.headers.get('Content-Length')) > limit)
		{
			throw new Error('Pasted image exceeds the download limit');
		}

		const reader = response.body.getReader();
		const chunks: BlobPart[] = [];
		let size = 0;
		try
		{
			// eslint-disable-next-line no-await-in-loop -- the response stream must be read sequentially
			for (let part = await reader.read(); !part.done; part = await reader.read())
			{
				size += part.value.byteLength;
				if (size > limit)
				{
					throw new Error('Pasted image exceeds the download limit');
				}

				chunks.push(new Uint8Array(part.value).buffer);
			}
		}
		finally
		{
			reader.releaseLock();
		}

		if (size === 0)
		{
			throw new Error('Empty pasted image');
		}

		return new File(chunks, `image.${extension}`, { type: mime });
	}
	finally
	{
		clearTimeout(timeout);
		Event.unbind(signal, 'abort', abort);
		controller.abort();
	}
}

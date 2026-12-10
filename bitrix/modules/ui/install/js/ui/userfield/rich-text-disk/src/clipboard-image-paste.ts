export const MAX_PASTED_IMAGE_BYTES = 32 * 1024 * 1024;

const IMAGE_EXTENSIONS = new Map([
	['image/png', 'png'],
	['image/jpeg', 'jpg'],
	['image/gif', 'gif'],
	['image/webp', 'webp'],
	['image/avif', 'avif'],
	['image/bmp', 'bmp'],
]);

export type PastedImageSource = { file: File } | { embedded: string } | { url: URL };
export type PastedImage = { element: HTMLImageElement, source: PastedImageSource, fallback: URL | null };
type ImagePaste = { fragment: DocumentFragment, images: PastedImage[] };

export function getImageExtension(type: string): string | undefined
{
	return IMAGE_EXTENSIONS.get(type.split(';')[0].trim().toLowerCase());
}

function getImageUrl(source: string): URL | null
{
	if (!/^https?:/i.test(source))
	{
		return null;
	}

	try
	{
		const url = new URL(source);

		return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
	}
	catch
	{
		return null;
	}
}

function getEmbeddedPrefix(source: string): RegExpExecArray | null
{
	const prefix = /^data:(image\/[\w+.-]+);base64,/i.exec(source);

	return prefix && getImageExtension(prefix[1]) ? prefix : null;
}

export function decodeEmbeddedImage(source: string): File | null
{
	const prefix = getEmbeddedPrefix(source);
	const type = prefix?.[1].toLowerCase();
	const extension = type && getImageExtension(type);
	if (!prefix || !type || !extension || source.length - prefix[0].length > 4 * Math.ceil(MAX_PASTED_IMAGE_BYTES / 3))
	{
		return null;
	}

	try
	{
		const binary = atob(source.slice(prefix[0].length));
		if (binary.length === 0 || binary.length > MAX_PASTED_IMAGE_BYTES)
		{
			return null;
		}

		const bytes = Uint8Array.from(binary, (byte) => byte.codePointAt(0)!);

		return new File([bytes], `image.${extension}`, { type });
	}
	catch
	{
		return null;
	}
}

function getImageName(source: string): string | null
{
	if (!/^(?:file|cid|blob|webkit-fake-url|https?):/i.test(source))
	{
		return null;
	}

	try
	{
		const url = new URL(source);

		return decodeURIComponent(url.pathname.split('/').at(-1) ?? '').toLowerCase() || null;
	}
	catch
	{
		return null;
	}
}

function indexImages(files: FileList): Map<string, File | null>
{
	const byName = new Map<string, File | null>();
	for (const file of files)
	{
		if (file.size > 0 && file.size <= MAX_PASTED_IMAGE_BYTES && getImageExtension(file.type))
		{
			const name = file.name.toLowerCase();
			byName.set(name, byName.has(name) ? null : file);
		}
	}

	return byName;
}

export function readImagePaste(data: DataTransfer): ImagePaste | null
{
	const html = data.getData('text/html');
	if (!/<img\b/i.test(html))
	{
		return null;
	}

	const template = document.createElement('template');
	template.innerHTML = html;

	const slots = [...template.content.querySelectorAll('img')].map((element) => {
		const src = element.getAttribute('src')?.trim() ?? '';

		return { element, src, name: getImageName(src) };
	});
	const files = indexImages(data.files);
	const singleFile = slots.length === 1 && data.files.length === 1
		? files.get(data.files[0].name.toLowerCase())
		: null
	;
	const counts = new Map<string, number>();
	for (const { name } of slots)
	{
		if (name !== null)
		{
			counts.set(name, (counts.get(name) ?? 0) + 1);
		}
	}

	const images: PastedImage[] = [];
	for (const { element, src, name } of slots)
	{
		const fallback = getImageUrl(src);
		const namedFile = name !== null && counts.get(name) === 1 ? files.get(name) : null;
		const matchedFile = namedFile ?? (fallback && singleFile);
		if (getEmbeddedPrefix(src))
		{
			images.push({ element, source: { embedded: src }, fallback });
		}
		else if (matchedFile)
		{
			images.push({ element, source: { file: matchedFile }, fallback });
		}
		else if (fallback)
		{
			images.push({ element, source: { url: fallback }, fallback });
		}
	}

	return images.length > 0 ? { fragment: template.content, images } : null;
}

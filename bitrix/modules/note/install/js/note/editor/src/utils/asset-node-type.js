import { Type } from 'main.core';

const IMAGE_EXTENSIONS = new Set([
	'jpg',
	'jpeg',
	'png',
	'gif',
	'webp',
	'bmp',
	'svg',
	'avif',
	'heic',
	'heif',
]);

const VIDEO_EXTENSIONS = new Set([
	'mp4',
	'webm',
	'mov',
	'm4v',
	'mkv',
	'avi',
	'wmv',
	'flv',
	'3gp',
	'mpeg',
	'mpg',
]);

function getFileExtension(fileName: mixed): string
{
	if (!Type.isStringFilled(fileName))
	{
		return '';
	}

	const normalizedName = fileName.trim();
	const dotPosition = normalizedName.lastIndexOf('.');
	if (dotPosition <= 0 || dotPosition === normalizedName.length - 1)
	{
		return '';
	}

	return normalizedName.slice(dotPosition + 1).toLowerCase();
}

export function resolveTargetNodeTypeByPayload(payload: Object): string
{
	const mimeType = String(payload?.mimeType || '').toLowerCase();
	if (mimeType.startsWith('image/'))
	{
		return 'imageAttachment';
	}

	if (mimeType.startsWith('video/'))
	{
		return 'video';
	}

	const extension = getFileExtension(payload?.name);
	if (IMAGE_EXTENSIONS.has(extension))
	{
		return 'imageAttachment';
	}

	if (VIDEO_EXTENSIONS.has(extension))
	{
		return 'video';
	}

	return 'fileAttachment';
}

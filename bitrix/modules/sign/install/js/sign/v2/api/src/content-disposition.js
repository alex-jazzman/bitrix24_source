import { Type } from 'main.core';

const ENCODED_FILE_NAME_PATTERN = /filename\*=utf-8''([^;]+)/i;
const QUOTED_FILE_NAME_PATTERN = /filename="([^"]*)"/i;

function decodeFileName(encodedFileName: ?string): ?string
{
	if (!Type.isStringFilled(encodedFileName))
	{
		return null;
	}

	try
	{
		return decodeURIComponent(encodedFileName.trim());
	}
	catch
	{
		return null;
	}
}

export function getFileNameFromContentDisposition(contentDisposition: ?string): string | null
{
	if (!Type.isStringFilled(contentDisposition))
	{
		return null;
	}

	const encodedFileName = decodeFileName(contentDisposition.match(ENCODED_FILE_NAME_PATTERN)?.[1]);
	if (Type.isStringFilled(encodedFileName))
	{
		return encodedFileName;
	}

	const quotedFileName = contentDisposition.match(QUOTED_FILE_NAME_PATTERN)?.[1];

	return Type.isStringFilled(quotedFileName) ? quotedFileName : null;
}

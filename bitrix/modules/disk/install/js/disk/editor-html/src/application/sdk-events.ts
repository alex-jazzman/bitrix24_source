import { Type } from 'main.core';

import { mapEditorError } from './error-mapper';

const SdkLanguages = new Set(['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'th', 'vi', 'zh']);

export function normalizeEditorLanguage(language?: string): string
{
	const tag = (language ?? 'ru').toLowerCase().split(/[_-]/)[0];

	return SdkLanguages.has(tag) ? tag : 'ru';
}

export function getSdkRefusalCode(error: unknown): string | null
{
	if (!Type.isPlainObject(error) || !Type.isStringFilled(error.code))
	{
		return null;
	}

	if (['mount-failed', 'page-timeout'].includes(error.code))
	{
		return 'sdk_failure';
	}

	return mapEditorError(error.code).messageCode === 'DISK_HTML_EDITOR_ERROR_UNEXPECTED' ? null : error.code;
}

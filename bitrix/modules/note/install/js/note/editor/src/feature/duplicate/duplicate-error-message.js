import { Type } from 'main.core';

// Refusals a plain "try again" would mislead on: the article is past the limits of a copy, or another
// operation holds its section for a few seconds. The server text is localized and names the limits, so it
// is shown as is; every other failure keeps the generic message.
const SERVER_TEXT_CODES: Set<string> = new Set([
	'NOTE_DOCUMENT_DUPLICATE_TOO_LARGE',
	'NOTE_DOCUMENT_DUPLICATE_BRANCH_BUSY',
]);

export function resolveDuplicateErrorMessage(error: ?Object, fallback: string): string
{
	const codes = Array.isArray(error?.codes) ? error.codes : [error?.code];
	if (codes.some((code) => SERVER_TEXT_CODES.has(code)) && Type.isStringFilled(error?.message))
	{
		return error.message;
	}

	return fallback;
}

import { Type } from 'main.core';

/**
 * Item names come from the server already HTML-encoded (htmlspecialcharsbx), so they are decoded
 * to plain text instead of being encoded again. Markup is dropped and never turned into elements:
 * a DOMParser document is inert, its scripts and resources are not executed or loaded.
 */
export function htmlToText(html: unknown): string
{
	if (Type.isNil(html))
	{
		return '';
	}

	return new DOMParser().parseFromString(String(html), 'text/html').body.textContent ?? '';
}

import { Type } from 'main.core';

/**
 * The continuation of a short opening: the fields posted to its own address, which resolves the link again and
 * goes on in the mode of the source, lowered to the requested one when asked. It carries no CSRF token: the mode
 * is never raised by it.
 */
export type ShortLinkContinuation = {
	url: string,
	fields: { [string]: string },
};

/** The continuation of the short opening the page tells about, in the given mode; absent for any other opening. */
export function shortLinkContinuationOf(
	shortLink: ?{ url: string, code: string },
	requestedMode: 'view' | 'edit',
): ?ShortLinkContinuation
{
	if (!Type.isPlainObject(shortLink) || !Type.isStringFilled(shortLink.url) || !Type.isStringFilled(shortLink.code))
	{
		return null;
	}

	return {
		url: shortLink.url,
		fields: {
			shortLinkCode: shortLink.code,
			operation: 'continue',
			requestedMode,
		},
	};
}

/**
 * Posts the continuation to the short address. Returns false and does nothing when there is none, so that any
 * other opening goes where it went before.
 */
export function submitShortLinkContinuation(continuation: ?ShortLinkContinuation): boolean
{
	if (
		!Type.isPlainObject(continuation)
		|| !Type.isStringFilled(continuation.url)
		|| !Type.isPlainObject(continuation.fields)
	)
	{
		return false;
	}

	const form = document.createElement('form');
	form.method = 'post';
	form.action = continuation.url;
	Object.entries(continuation.fields).forEach(([name, value]) => {
		const input = document.createElement('input');
		input.type = 'hidden';
		input.name = name;
		input.value = String(value);
		form.append(input);
	});
	document.body.append(form);
	form.submit();

	return true;
}

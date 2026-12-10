import { Type } from 'main.core';
import { getScheme, hasLinkScheme, isLinkScheme } from './url-policy';

// eslint-disable-next-line no-control-regex
const ATTRIBUTE_WHITESPACES = /[\u0000-\u0020\u00A0\u1680\u180E\u2000-\u2029\u205F\u3000]/g;
// A scheme of a link is checked against the list of the url policy, the rest of the schemes here as before.
const SAFE_URL = /^(?:ftps:|[^a-z]|[+.a-z-]+(?:[^+.:a-z-]|$))/i;

export function sanitizeUrl(url: string): string
{
	if (!Type.isStringFilled(url))
	{
		return '';
	}

	const normalizedUrl = url.replaceAll(ATTRIBUTE_WHITESPACES, '');
	const scheme = getScheme(normalizedUrl);
	if (!Type.isNull(scheme) && isLinkScheme(scheme))
	{
		return hasLinkScheme(normalizedUrl) ? normalizedUrl : '';
	}

	return SAFE_URL.test(normalizedUrl) ? normalizedUrl : '';
}

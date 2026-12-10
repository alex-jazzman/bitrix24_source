import { Type } from 'main.core';
import { hasLinkScheme } from './url-policy';

export function validateUrl(url: string, allowDomainRelativeUrl: boolean = true): boolean
{
	if (!Type.isString(url))
	{
		return false;
	}

	if (allowDomainRelativeUrl && url.startsWith('/'))
	{
		return true;
	}

	return hasLinkScheme(url);
}

// No lookbehind: JavaScriptCore before iOS 16.4 fails to parse it in the mobile copy.
// The end check follows the scheme, so text that does not start with one is rejected without being read.
export const URL_REGEX = /^((https?:\/\/(www\.)?)|(www\.))(?![\S\s]*[%()+.:\]-]$)[\w#%+.:=@~-]{1,256}\.[\d()A-Za-z]{1,6}\b([\w#%&()+./:=?@[\]~-]*)$/;

const URL_PREFIXES = ['http://', 'https://', 'www.'];

// JavaScriptCore fails an anchored pattern in time that grows with the text, so the prefix is checked without one.
export function isUrl(value: string): boolean
{
	return URL_PREFIXES.some((prefix) => value.startsWith(prefix)) && URL_REGEX.test(value);
}

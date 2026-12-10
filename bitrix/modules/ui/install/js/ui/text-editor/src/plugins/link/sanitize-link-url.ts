import { isAllowedUrl, sanitizeUrl } from 'ui.bbcode.parser';

/**
 * The href a link node of the editor puts into the DOM. It only adds to what lexical gives (lexicalHref):
 * an address lexical turned into about:blank is kept as written when the url policy of ui.bbcode.parser
 * accepts it unchanged. Which schemes those are is up to the policy, not to the editor.
 */
export function sanitizeLinkUrl(url: string, lexicalHref: string): string
{
	if (lexicalHref === 'about:blank' && isAllowedUrl(url) && sanitizeUrl(url) === url)
	{
		return url;
	}

	return lexicalHref;
}

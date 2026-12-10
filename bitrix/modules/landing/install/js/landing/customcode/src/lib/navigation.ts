/**
 * Tells whether a link reported by the frame may become a navigation of the hosting page.
 *
 * Only http(s) addresses of the same site are allowed: a scheme like javascript: is an execution
 * sink, and a foreign host would turn a click inside untrusted content into an open redirect.
 */
export const isTrustedUrl = (url: string, base: string): boolean => {
	try
	{
		const target = new URL(url, base);
		if (target.protocol !== 'http:' && target.protocol !== 'https:')
		{
			return false;
		}

		return target.origin === new URL(base).origin;
	}
	catch (error)
	{
		return false;
	}
};

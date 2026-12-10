const PublicDomainHostname = 'bitrix24public.com';

type PageLocation = {
	hostname: string,
	pathname: string,
};

/**
 * The public domain serves a portal under the first segment of the path, so an address rooted at the
 * domain leaves the portal and ends in an error page. Only the browser knows the domain the page is on:
 * the same page may be opened on the domain of the portal as well, and its session stays there.
 */
export function resolvePageUrl(url: string, location: PageLocation = window.location): string
{
	if (location.hostname !== PublicDomainHostname || !url.startsWith('/') || url.startsWith('//'))
	{
		return url;
	}

	const portalSegment = location.pathname.split('/')[1] ?? '';
	if (portalSegment === '')
	{
		return url;
	}

	const portalPrefix = `/${portalSegment}`;

	return url.startsWith(`${portalPrefix}/`) ? url : `${portalPrefix}${url}`;
}

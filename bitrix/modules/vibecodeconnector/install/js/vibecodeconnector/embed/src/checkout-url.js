import { Type } from 'main.core';

export const PORTAL_CHECKOUT_PATH = '/settings/order/make.php';

export function resolvePortalCheckoutUrl(url: mixed, portalOrigin: string): string | null
{
	if (!Type.isString(url))
	{
		return null;
	}

	let parsed = null;
	try
	{
		// no base on purpose: a relative link is rejected rather than resolved against the portal
		parsed = new URL(url);
	}
	catch
	{
		return null;
	}

	// the exact path keeps proxy.php, payment.php and other order pages out of the frame's reach
	const isPortalCheckout = parsed.protocol === 'https:'
		&& parsed.origin === portalOrigin
		&& parsed.username === ''
		&& parsed.password === ''
		&& parsed.pathname === PORTAL_CHECKOUT_PATH
	;

	if (!isPortalCheckout)
	{
		return null;
	}

	return parsed.href;
}

/**
 * Whether the application is laid out for a phone.
 *
 * A mobile entry and the app webview are mobile at any width: the native wrapping around the page is
 * built for that layout, and a tablet or a phone on its side is wider than the threshold. Only a plain
 * browser follows the width.
 */
export function resolveMobileLayout({ mobileEntry, insideApp, narrow }: {
	mobileEntry: boolean,
	insideApp: boolean,
	narrow: boolean,
}): boolean
{
	return Boolean(mobileEntry) || Boolean(insideApp) || Boolean(narrow);
}

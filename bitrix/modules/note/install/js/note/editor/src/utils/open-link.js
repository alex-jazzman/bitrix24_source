import { NoteBridgeEvent, NoteMobileBridge, NoteMobileBridgeContext } from 'note.ui.mobile-bridge';

/**
 * Link opening that is aware of the Bitrix24 mobile app webview.
 *
 * Inside the native shell neither of the legacy bridges is there: the shell owns the opening and is
 * asked for it through the bridge of the page. The flag of the bridge is read at the moment of the
 * call — it is announced later than the first frame.
 *
 * On desktop a link is opened in a new browser tab.
 *
 * Inside the classic mobile app webview `window.open('_blank')` escapes to the
 * OS browser (sliders are not available/adapted there), so instead we route the
 * URL through the native app via the legacy `BX.MobileTools` bridge — task/user
 * URLs open native cards, everything else opens inside the app.
 *
 * `BX.MobileTools` / `window.app` are injected natively by the classic webview
 * container; hence the guarded global access with a plain new-tab fallback when
 * the bridge is absent (desktop).
 */

import { Dom, Type } from 'main.core';

/**
 * Returns true when the URL is safe to open: relative paths (starting with '/')
 * and absolute URLs with http: or https: scheme are allowed. Everything else
 * (javascript:, data:, vbscript:, file:, protocol-relative '//', etc.) is rejected.
 *
 * Defense-in-depth guard — the backend currently only produces relative paths,
 * but this check ensures a future source change cannot introduce dangerous schemes.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isAllowedUrl(url: string): boolean
{
	if (!url)
	{
		return false;
	}

	// Relative paths (must start with a single '/', not protocol-relative '//').
	if (url.startsWith('/') && !url.startsWith('//'))
	{
		return true;
	}

	// Absolute URLs: only http and https are allowed.
	try
	{
		const parsed = new URL(url, window.location.origin);

		return parsed.protocol === 'http:' || parsed.protocol === 'https:';
	}
	catch
	{
		return false;
	}
}

/**
 * @returns {boolean} true when running inside the mobile app webview.
 *
 * Native signals only. The note-mobile class says how the page is laid out, and since the layout
 * follows the window width it also turns on in an ordinary browser - reading it here would hand a
 * narrow desktop window the native delivery of diagrams and downloads.
 */
export function isMobileApp(): boolean
{
	const hasBridge = Boolean(window.BXMobileApp) || Boolean(window.app);
	const hasUserAgent = Type.isStringFilled(navigator?.userAgent)
		&& navigator.userAgent.toLowerCase().includes('bitrixmobile');

	return hasBridge || hasUserAgent;
}

/**
 * @returns {boolean} true when the page is laid out for a narrow screen.
 *
 * The one reader of the note-mobile class in note.editor: the class is set by the application root
 * from the server flag or the window width (see note-app.js).
 */
export function isMobileLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile');
}

/**
 * @returns {boolean} true when running on iOS.
 */
function isIos(): boolean
{
	return typeof navigator !== 'undefined'
		&& /iphone|ipad|ipod/i.test(navigator.userAgent);
}

// User profile URL (`/company/personal/user/{id}/`), excluding deeper paths like
// `/.../tasks/task/view/{id}/` which must keep their own native routing.
// Capture group 1 is the user id.
const USER_PROFILE_URL = /\/company\/personal\/user\/(\d+)\/($|\?)/i;

/**
 * Tries to open a URL natively inside the mobile app.
 *
 * No-op returning false when not inside the app (so desktop behaviour is left
 * untouched by the caller). Inside the app it routes through the native bridge:
 * task/user URLs open native cards, other URLs open inside the app webview.
 *
 * @param {string} url
 * @returns {boolean} true if the URL was handed off to the native app.
 */
export function openViaMobileApp(url: string): boolean
{
	if (!url)
	{
		return false;
	}

	// The shell decides what to do with the address, a rejected one opens nothing: either way the
	// page has handed the link over and must not fall back to a window of its own.
	if (NoteMobileBridgeContext.get())
	{
		NoteMobileBridge.send(NoteBridgeEvent.LINK_OPEN, { url });

		return true;
	}

	if (!isMobileApp())
	{
		return false;
	}

	// The profile opener (`onUserProfileOpen`) is an UNADDRESSED broadcast in
	// mobile_tools; from the note webview it never reaches the native
	// `communication` subscriber (alive only in native contexts like chat) and on
	// iOS the URL escapes to the OS browser. Address the event straight to the
	// persistent `communication` component — the same trick tasks use with the
	// `background` component — so the native profile card opens from the webview.
	if (isIos())
	{
		const userId = url.match(USER_PROFILE_URL)?.[1];
		const events = window.BXMobileApp?.Events;
		if (userId && typeof events?.postToComponent === 'function')
		{
			events.postToComponent('onUserProfileOpen', [userId], 'communication');

			return true;
		}
	}

	const mobileTools = window.BX?.MobileTools;
	if (mobileTools)
	{
		const open = mobileTools.resolveOpenFunction(url);
		if (open)
		{
			open();

			return true;
		}
	}

	// Fallback for older webviews that expose the app bridge but not MobileTools.
	if (typeof window.app?.openNewPage === 'function')
	{
		window.app.openNewPage(url);

		return true;
	}

	return false;
}

/**
 * Downloads/opens a file URL through the mobile app's native document viewer.
 *
 * Inside the classic webview a plain `<a download>` click is silently ignored and
 * `window.open` escapes to the session-less OS browser (auth'd download URLs then
 * fail with "please sign in"). The native `BXMobileApp.UI.Document.open` fetches the
 * URL WITH the app session and hands the file to the native viewer — the same path
 * the disk module uses. `app.openDocument` is the legacy fallback for older webviews.
 *
 * No-op returning false outside the app (desktop keeps its own download path).
 *
 * @param {string} url authenticated file URL
 * @param {string} filename display name hint for the native viewer
 * @returns {boolean} true if handed off to the native document viewer
 */
export function openFileNative(url: string, filename: string): boolean
{
	if (!url || !isAllowedUrl(url))
	{
		return false;
	}

	if (NoteMobileBridgeContext.get())
	{
		NoteMobileBridge.send(NoteBridgeEvent.FILE_OPEN, { url, name: filename });

		return true;
	}

	if (!isMobileApp())
	{
		return false;
	}

	const nativeDocument = window.BXMobileApp?.UI?.Document;
	if (nativeDocument && typeof nativeDocument.open === 'function')
	{
		nativeDocument.open({ url, filename });

		return true;
	}

	if (typeof window.app?.openDocument === 'function')
	{
		window.app.openDocument({ url, filename });

		return true;
	}

	return false;
}

/**
 * Opens a URL: natively inside the mobile app when possible, otherwise in a new
 * browser tab. Use for entry points that open a new tab on desktop by design
 * (e.g. mention chips), not for plain in-content anchors.
 *
 * @param {string} url
 * @returns {void}
 */
export function openLinkNative(url: string): void
{
	if (!url)
	{
		return;
	}

	if (!isAllowedUrl(url))
	{
		console.warn('[note] openLinkNative: blocked disallowed URL scheme');

		return;
	}

	if (openViaMobileApp(url))
	{
		return;
	}

	window.open(url, '_blank', 'noopener,noreferrer');
}

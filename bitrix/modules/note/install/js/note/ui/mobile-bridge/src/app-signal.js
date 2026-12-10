import { Type } from 'main.core';

const APP_USER_AGENT_MARK = 'bitrixmobile';

/**
 * Whether the page is shown inside the webview of the Bitrix24 app, known at once on load.
 *
 * The check of isMobileApp() of note.editor and one sign more: the /mobile/ entry of the server is
 * lost once the webview reloads the page, so the app has to be recognized by the page itself. The
 * Android app marks neither the user agent nor the app objects, but plants BXNativeBridge before the
 * page scripts run, so the declared bridge counts as the app too.
 */
export function isInsideMobileApp(win: Object = globalThis.window): boolean
{
	if (!win)
	{
		return false;
	}

	if (Boolean(win.BXMobileApp) || Boolean(win.app) || Boolean(win.BXNativeBridge))
	{
		return true;
	}

	const userAgent = win.navigator?.userAgent;

	return Type.isStringFilled(userAgent) && userAgent.toLowerCase().includes(APP_USER_AGENT_MARK);
}

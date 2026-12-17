import { Extension, Page } from 'main.core';

type DesktopWindow = Window & { BXDesktopSystem?: { OpenInBrowser(url: string): void } };

export function getPlatformUrl(): string
{
	return Extension.getSettings('vibecodeconnector.open-platform').get('platformUrl', '');
}

export function openPlatform(event?: MouseEvent): boolean
{
	return openPlatformUrl(getPlatformUrl(), event);
}

export function openPlatformUrl(url: string, event?: MouseEvent): boolean
{
	if (!url)
	{
		event?.preventDefault();

		return false;
	}

	const rootWindow = Page.getRootWindow() as DesktopWindow;
	const target = new URL(url, rootWindow.location.origin);
	if (!['https:', 'http:'].includes(target.protocol))
	{
		event?.preventDefault();

		return false;
	}

	const desktop = rootWindow.BXDesktopSystem ?? (window as DesktopWindow).BXDesktopSystem;
	if (desktop)
	{
		event?.preventDefault();
		desktop.OpenInBrowser(target.href);
		return true;
	}

	if (event)
	{
		return true;
	}

	const browserWindow = rootWindow.open('about:blank', '_blank');
	if (!browserWindow)
	{
		return false;
	}

	browserWindow.opener = null;
	browserWindow.location.replace(target.href);

	return true;
}

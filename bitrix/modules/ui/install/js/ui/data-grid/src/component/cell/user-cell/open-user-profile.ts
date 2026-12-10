import { Reflection } from 'main.core';

type SidePanel = {
	open: (url: string, options?: { cacheable?: boolean }) => void,
};

/**
 * Opens the profile of a user in the slider. A click with a modifier and a page without
 * the slider leave the link to the browser.
 */
export function openUserProfile(event: MouseEvent, url: string | undefined): void
{
	const sidePanel = Reflection.getClass('BX.SidePanel.Instance') as SidePanel | null;
	if (!sidePanel || !url || event.ctrlKey || event.metaKey || event.shiftKey)
	{
		return;
	}

	event.preventDefault();
	sidePanel.open(url, { cacheable: false });
}

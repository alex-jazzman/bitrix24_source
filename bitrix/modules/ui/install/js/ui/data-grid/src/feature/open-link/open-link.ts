import { Reflection } from 'main.core';

import { type GridContext, type LinkClickEvent } from '../../model/grid/types';

type SidePanel = {
	open: (url: string) => void,
};

/** Where a link of a cell opens: the slider, a new tab or wherever the browser takes it. */
export type LinkTarget = 'slider' | 'tab' | 'browser';

function parseUrl(url: string, base: string): URL | null
{
	try
	{
		return new URL(url, base);
	}
	catch
	{
		return null;
	}
}

/**
 * The slider loads only pages of the portal in its frame: an external site would leave it on its loader,
 * so the site opens in a new tab, as in the lists of CRM. A link to a part of the page itself and a link
 * of another scheme (mail, phone) are the browser's.
 */
export function getLinkTarget(url: string, base: string): LinkTarget
{
	if (url.startsWith('#'))
	{
		return 'browser';
	}

	const target = parseUrl(url, base);
	if (!target || (target.protocol !== 'http:' && target.protocol !== 'https:'))
	{
		return 'browser';
	}

	return target.origin === new URL(base).origin ? 'slider' : 'tab';
}

/**
 * Opens the link of a cell, the name of an item or a link to one, in the slider. The host of the grid
 * may take the click itself (DataGridEvent.LinkClick); a click with a modifier and a page without the
 * slider leave the link to the browser. A link chosen from a menu has no element of its own to follow:
 * without the slider the page goes to it.
 */
export function openCellLink(context: GridContext, event: MouseEvent | null, link: LinkClickEvent): void
{
	if (context.linkClick(link))
	{
		event?.preventDefault();

		return;
	}

	if (event && (event.ctrlKey || event.metaKey || event.shiftKey))
	{
		return;
	}

	const target = getLinkTarget(link.url, window.location.href);
	if (target === 'tab')
	{
		event?.preventDefault();
		window.open(link.url, '_blank', 'noopener');

		return;
	}

	const sidePanel = target === 'slider' ? Reflection.getClass('BX.SidePanel.Instance') as SidePanel | null : null;
	if (event && !sidePanel)
	{
		return;
	}

	event?.preventDefault();
	if (sidePanel)
	{
		sidePanel.open(link.url);
	}
	else if (!/^\s*javascript:/i.test(link.url))
	{
		window.location.assign(link.url);
	}
}

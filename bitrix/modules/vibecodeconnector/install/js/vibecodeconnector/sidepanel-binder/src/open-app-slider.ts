import { Runtime } from 'main.core';
import type { CatalogSource } from 'vibecodeconnector.catalog-analytics';

const OPEN_APP_EXTENSION = 'vibecodeconnector.open-app';

type OpenAppExports = {
	openAppSlider?: (itemId: number, presentation: object, source: CatalogSource) => boolean;
	openAppSliderByUrl?: (url: string) => boolean;
};

export function openAppSlider(catalogItemId: number, anchor: Element | null = null): Promise<boolean>
{
	return openWith((openApp) => openApp.openAppSlider?.(catalogItemId, {}, sourceFromAnchor(anchor)));
}

export function openAppSliderByUrl(url: string): Promise<boolean>
{
	return openWith((openApp) => openApp.openAppSliderByUrl?.(url));
}

async function openWith(open: (openApp: OpenAppExports) => boolean | undefined): Promise<boolean>
{
	try
	{
		return open(await Runtime.loadExtension(OPEN_APP_EXTENSION) as OpenAppExports) === true;
	}
	catch
	{
		return false;
	}
}

function sourceFromAnchor(anchor: Element | null): CatalogSource
{
	if (anchor?.closest('[data-testid="im-list-vibecode-app"]'))
	{
		return { section: 'folder', subSection: 'apps' };
	}

	if (anchor?.closest('.bx-im-list-recent-item__container, .bx-im-list-container-vibe-code-catalog-button__container'))
	{
		return { section: 'chat', subSection: 'recent' };
	}

	return { section: 'link', subSection: 'direct' };
}

import { Event, Text } from 'main.core';
import 'main.polyfill.intersectionobserver';
import { sendData } from 'ui.analytics';

export type CatalogSource = { section: string, subSection: string };
export type CatalogLaunch = { appId: number, source: CatalogSource, id: string, event: 'app_open' | 'chat_open' };

const sources: Record<string, string[]> = {
	catalog: ['department', 'new', 'popular', 'search', 'all', 'mine', 'favorite', 'archive'],
	chat: ['recent'],
	folder: ['apps'],
	link: ['direct'],
	unknown: ['unknown'],
};
const sessionId = createId();
const viewed = new Set<string>();
const finished = new WeakSet<CatalogLaunch>();

function createId(): string
{
	return Text.getRandom(32);
}

export function catalogSource(selection: string): CatalogSource
{
	return normalizeSource({ section: 'catalog', subSection: selection === 'search_archive' ? 'search' : selection });
}

export function sourceFromAnchor(anchor: Element | null): CatalogSource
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

function normalizeSource(source?: CatalogSource): CatalogSource
{
	return source && sources[source.section]?.includes(source.subSection)
		? { section: source.section, subSection: source.subSection }
		: { section: 'unknown', subSection: 'unknown' };
}

export function sendCatalogEvent(
	event: string,
	status: 'attempt' | 'success' | 'error',
	source?: CatalogSource,
	appId?: number,
	launchId?: string,
): void
{
	const normalized = normalizeSource(source);
	const platform = 'BXDesktopSystem' in window ? 'desktop' : 'web';
	try
	{
		sendData({
			tool: 'intranet',
			category: 'vibecode_catalog',
			event,
			status,
			c_section: normalized.section,
			c_sub_section: normalized.subSection,
			p2: `platform_${platform}`,
			p3: `session_${sessionId}`,
			...(appId !== undefined && appId > 0 ? { p1: `appId_${appId}` } : {}),
			...(launchId ? { p4: `launch_${launchId}` } : {}),
		});
	}
	catch
	{
		// Analytics must not interrupt navigation.
	}
}

export function startCatalogLaunch(
	appId: number,
	source?: CatalogSource,
	event: 'app_open' | 'chat_open' = 'app_open',
): CatalogLaunch
{
	const launch = { appId, source: normalizeSource(source), id: createId(), event };
	sendCatalogEvent(event, 'attempt', launch.source, appId, launch.id);

	return launch;
}

export function finishCatalogLaunch(launch: CatalogLaunch, status: 'success' | 'error'): void
{
	if (!finished.has(launch))
	{
		finished.add(launch);
		sendCatalogEvent(launch.event, status, launch.source, launch.appId, launch.id);
	}
}

export class CatalogCardObserver
{
	#observer: IntersectionObserver;
	#cards = new Map<Element, { appId: number, source: CatalogSource }>();

	constructor()
	{
		this.#observer = new IntersectionObserver((entries) => {
			if (document.visibilityState !== 'visible')
			{
				return;
			}

			for (const entry of entries)
			{
				const card = this.#cards.get(entry.target);
				if (!card || !entry.isIntersecting || entry.intersectionRatio < 0.5 || !entry.target.isConnected)
				{
					continue;
				}
				const key = `${card.appId}:${card.source.section}:${card.source.subSection}`;
				if (!viewed.has(key))
				{
					viewed.add(key);
					sendCatalogEvent('card_view', 'success', card.source, card.appId);
				}
			}
		}, { threshold: [0.5] });
		Event.bind(document, 'visibilitychange', this.#onVisibilityChange);
	}

	observe(node: Element, appId: number, source: CatalogSource): void
	{
		this.#cards.set(node, { appId, source: normalizeSource(source) });
		this.#observer.observe(node);
	}

	reset(): void
	{
		this.#observer.disconnect();
		this.#cards.clear();
	}

	destroy(): void
	{
		this.reset();
		Event.unbind(document, 'visibilitychange', this.#onVisibilityChange);
	}

	#onVisibilityChange = (): void => {
		if (document.visibilityState === 'visible')
		{
			for (const node of this.#cards.keys())
			{
				this.#observer.unobserve(node);
				this.#observer.observe(node);
			}
		}
	};
}

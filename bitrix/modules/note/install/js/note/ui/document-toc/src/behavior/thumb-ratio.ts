import { Event } from 'main.core';

import { type TocPreview } from '../types';

type Thumb = NonNullable<TocPreview['thumb']>;

// The proportions of the pictures learnt by loading them, for the next time they are shown.
const LOADED_RATIOS_LIMIT = 200;
const loadedRatios: Map<string, number> = new Map();
// The media loading for each picture: a late event of an earlier load of the same picture settles nothing.
const loading: Map<string, EventTarget> = new Map();
const waiting: Map<string, Thumb> = new Map();
const PARALLEL_LOADS = 4;
const LOAD_TIMEOUT = 15000;

function thumbKey(thumb: Thumb): string
{
	return thumb.src || thumb.video || '';
}

// A picture that loaded without proportions of its own, as an SVG without a size may, is drawn square.
function rememberRatio(key: string, width: number, height: number): void
{
	const oldest = loadedRatios.keys().next().value;
	if (loadedRatios.size >= LOADED_RATIOS_LIMIT && oldest !== undefined)
	{
		loadedRatios.delete(oldest);
	}

	loadedRatios.set(key, width > 0 && height > 0 ? width / height : 1);
}

function sizeOf(media: EventTarget | null): [number, number]
{
	if (media instanceof HTMLVideoElement)
	{
		return [media.videoWidth, media.videoHeight];
	}

	return media instanceof HTMLImageElement ? [media.naturalWidth, media.naturalHeight] : [0, 0];
}

/**
 * Width to height of the picture, from the editor or learnt by loading it; null until it is known.
 */
export function ratioOfThumb(thumb: TocPreview['thumb']): number | null
{
	if (!thumb)
	{
		return null;
	}

	return thumb.ratio ?? loadedRatios.get(thumbKey(thumb)) ?? null;
}

/**
 * Learns the proportions of a picture of the card from its image or video once it has loaded.
 */
export function learnThumbRatio(thumb: Thumb, media: EventTarget | null): void
{
	const key = thumbKey(thumb);
	if (key !== '' && ratioOfThumb(thumb) === null)
	{
		rememberRatio(key, ...sizeOf(media));
	}
}

// A picture loads in the background: the document's own pictures are not to wait behind them.
function loadNext(): void
{
	while (loading.size < PARALLEL_LOADS && waiting.size > 0)
	{
		const [key, thumb] = waiting.entries().next().value as [string, Thumb];
		waiting.delete(key);
		if (ratioOfThumb(thumb) === null)
		{
			load(thumb, key);
		}
	}
}

function load(thumb: Thumb, key: string): void
{
	const media = thumb.src ? new Image() : document.createElement('video');
	let timer = 0;
	// A picture that does not answer in time is given up: it is learnt when its card shows it.
	// The event of the media; `Event` here is the binder of main.core.
	const settle = (event: { type: string } | null): void => {
		if (loading.get(key) !== media)
		{
			return;
		}

		loading.delete(key);
		window.clearTimeout(timer);
		if (event && event.type !== 'error')
		{
			learnThumbRatio(thumb, media);
		}

		media.removeAttribute('src');
		if (media instanceof HTMLVideoElement)
		{
			media.load();
		}

		loadNext();
	};

	loading.set(key, media);
	timer = window.setTimeout(() => settle(null), LOAD_TIMEOUT);
	Event.bindOnce(media, 'error', settle);
	if (media instanceof HTMLVideoElement)
	{
		media.muted = true;
		media.preload = 'metadata';
		Event.bindOnce(media, 'loadedmetadata', settle);
		media.src = thumb.video ?? '';

		return;
	}

	Event.bindOnce(media, 'load', settle);
	media.src = thumb.src;
}

/**
 * Loads apart the pictures of the sections whose proportions are not known yet, a few at a time: the document loads
 * its pictures only as the reader gets to them, and a card should show its picture in its own proportions from the
 * start. Only the addresses the editor checked and gave the card to show are loaded, as the card itself would.
 */
export function prefetchThumbRatios(thumbs: Array<TocPreview['thumb']>): void
{
	thumbs.forEach((thumb: TocPreview['thumb']) => {
		const key = thumb ? thumbKey(thumb) : '';
		if (!thumb || key === '' || ratioOfThumb(thumb) !== null || loading.has(key) || waiting.has(key)
			|| waiting.size >= LOADED_RATIOS_LIMIT)
		{
			return;
		}

		waiting.set(key, thumb);
	});
	loadNext();
}

/**
 * Drops the pictures not started yet, when the table of contents goes away: the ones loading end by their timeout at
 * the latest, and the proportions learnt stay for the next time.
 */
export function cancelThumbPrefetch(): void
{
	waiting.clear();
}

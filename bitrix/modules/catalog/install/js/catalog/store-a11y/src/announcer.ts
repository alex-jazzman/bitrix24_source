import { Event, Loc, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

export function announceTotal(formattedTotal: string): void
{
	if (!Type.isStringFilled(formattedTotal))
	{
		return;
	}

	LiveAnnouncer.announce(
		Loc.getMessage('CATALOG_STORE_A11Y_TOTAL_ARIA', { '#TOTAL#': formattedTotal }) ?? formattedTotal,
		'polite',
	);
}

export function announceError(errorText: string): void
{
	if (!Type.isStringFilled(errorText))
	{
		return;
	}

	LiveAnnouncer.announce(
		Loc.getMessage('CATALOG_STORE_A11Y_ERROR_ARIA', { '#ERROR_TEXT#': errorText }) ?? errorText,
		'assertive',
	);
}

type Announcer = { announce: (message: string, politeness?: 'polite' | 'assertive') => void };
type StoreA11yApi = { queueOperationResult?: (message: string, isError: boolean) => void };
type TopWindow = {
	BX?: {
		UI?: { Accessibility?: { LiveAnnouncer?: Announcer } },
		Catalog?: { StoreA11y?: StoreA11yApi },
	},
};

/**
 * The top window of a frame, if it is a different same-origin window.
 */
function resolveTopWindow(): (Window & TopWindow) | null
{
	try
	{
		if (window.top && window.top !== window)
		{
			// Reading a property throws for a cross-origin top window.
			return window.top.document ? window.top as unknown as Window & TopWindow : null;
		}
	}
	catch
	{
		// A cross-origin top window: the own live region is used.
	}

	return null;
}

const DEFERRED_KEY = 'catalog-store-a11y-deferred';
const DEFERRED_MAX_AGE = 120_000;
const DELIVERY_DELAY = 1000;

type DeferredAnnouncement = { id: string, message: string, isError: boolean, at: number };

function getStorage(): Storage | null
{
	try
	{
		return sessionStorage;
	}
	catch
	{
		return null;
	}
}

function readDeferred(storage: Storage | null): DeferredAnnouncement[]
{
	try
	{
		const records = JSON.parse(storage?.getItem(DEFERRED_KEY) || '[]');

		return Type.isArray(records) ? records as DeferredAnnouncement[] : [];
	}
	catch
	{
		return [];
	}
}

function writeDeferred(storage: Storage | null, records: DeferredAnnouncement[]): void
{
	try
	{
		if (records.length === 0)
		{
			storage?.removeItem(DEFERRED_KEY);
		}
		else
		{
			storage?.setItem(DEFERRED_KEY, JSON.stringify(records));
		}
	}
	catch
	{
		// Storage is unavailable: an outcome followed by a navigation of the top window stays unannounced.
	}
}

/**
 * Announces the outcome and keeps it in the session queue until the live region has had time to voice it.
 * If the page navigates earlier (the slider closes and the page reloads), the timer never fires and
 * the next loaded page plays the queued outcome once. The timer runs in the given window: the top window
 * outlives the frame that reported the outcome.
 */
function announceQueued(
	announcer: Announcer,
	timerWindow: Window,
	message: string,
	isError: boolean,
): void
{
	const storage = getStorage();
	const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
	writeDeferred(storage, [...readDeferred(storage), { id, message, isError, at: Date.now() }]);
	announcer.announce(message, isError ? 'assertive' : 'polite');
	timerWindow.setTimeout(() => {
		writeDeferred(storage, readDeferred(storage).filter((record) => record.id !== id));
	}, DELIVERY_DELAY);
}

/**
 * Announces an operation outcome in the current window, keeping it queued until it is voiced.
 */
export function queueOperationResult(message: string, isError: boolean): void
{
	if (!Type.isStringFilled(message))
	{
		return;
	}

	announceQueued(LiveAnnouncer, window, message, isError);
}

function getTopAnnouncer(topWindow: (Window & TopWindow) | null): Announcer | null
{
	const announcer = topWindow?.BX?.UI?.Accessibility?.LiveAnnouncer;

	return announcer && Type.isFunction(announcer.announce) ? announcer : null;
}

/**
 * The outcome of an operation is often followed by closing or reloading the slider: it is announced
 * by the top window, so that it is not lost with the frame.
 */
export function announceOperationResult(message: string, isError: boolean): void
{
	if (!Type.isStringFilled(message))
	{
		return;
	}

	const topWindow = resolveTopWindow();
	const topQueue = topWindow?.BX?.Catalog?.StoreA11y?.queueOperationResult;
	if (Type.isFunction(topQueue))
	{
		topQueue(message, isError);

		return;
	}

	const topAnnouncer = getTopAnnouncer(topWindow);
	if (topWindow && topAnnouncer)
	{
		announceQueued(topAnnouncer, topWindow, message, isError);

		return;
	}

	LiveAnnouncer.announce(message, isError ? 'assertive' : 'polite');
}

/**
 * Plays the outcomes queued before the previous page went away, once; outdated ones are dropped.
 * Runs on every page load, including a slider frame opened by a top page without this extension.
 * A frame leaves outcomes that may still be voiced by the live top window.
 */
export function flushDeferredAnnouncements(now: number = Date.now()): void
{
	const storage = getStorage();
	const records = readDeferred(storage);
	if (records.length === 0)
	{
		return;
	}

	const topWindow = resolveTopWindow();
	const isFrame = window.top !== window;
	if (isFrame && !topWindow)
	{
		return;
	}

	const isInDelivery = (record: DeferredAnnouncement): boolean => (
		isFrame && Type.isNumber(record.at) && now - record.at < DELIVERY_DELAY
	);
	writeDeferred(storage, records.filter((record) => isInDelivery(record)));

	const announcer = (isFrame ? getTopAnnouncer(topWindow) : null) ?? LiveAnnouncer;
	records
		.filter((record) => (
			!isInDelivery(record)
			&& Type.isStringFilled(record.message)
			&& Type.isNumber(record.at)
			&& now - record.at >= 0
			&& now - record.at < DEFERRED_MAX_AGE
		))
		.forEach((record) => announcer.announce(record.message, record.isError ? 'assertive' : 'polite'))
	;
}

Event.ready(() => flushDeferredAnnouncements());

import { Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { onUnmounted, toValue, watch, type Ref } from 'ui.vue3';

import { useLoc } from '../../composables';
import { type DiagramBlock } from '../../types';

// Measured from the last keystroke, not from the search: the search has already waited its own
// delay, and only the rest of the pause is left to the announcement.
export const SEARCH_ANNOUNCE_PAUSE_MS = 700;

// The same threshold as the search of the catalog: a query of one or two characters matches almost
// everything, so its count is noise to the listener. Counted without trimming, as the search does.
export const SEARCH_ANNOUNCE_MIN_QUERY_LENGTH = 3;

export const SEARCH_FOUND_MESSAGE_ID = 'UI_BLOCK_DIAGRAM_SEARCH_BAR_FOUND';
export const SEARCH_NOT_FOUND_MESSAGE_ID = 'UI_BLOCK_DIAGRAM_SEARCH_BAR_NOT_FOUND';

type SearchResultsAnnouncementOptions = {
	query: Ref<string>,
	results: Ref<Array<DiagramBlock>>,
	// A getter lets a component hand its prop over without reading it in the root of `setup()`.
	searchDelay: number | (() => number),
};

export type UseSearchResultsAnnouncement = {
	postpone: () => void,
};

type AnnouncedResult = {
	query: string,
	count: number,
};

export function announceDelayAfterSearch(searchDelay: number): number
{
	return Math.max(0, SEARCH_ANNOUNCE_PAUSE_MS - searchDelay);
}

export function useSearchResultsAnnouncement(
	{ query, results, searchDelay }: SearchResultsAnnouncementOptions,
): UseSearchResultsAnnouncement
{
	const loc = useLoc();
	let timerId: number | null = null;
	let lastAnnounced: AnnouncedResult | null = null;

	function postpone(): void
	{
		if (timerId !== null)
		{
			clearTimeout(timerId);
			timerId = null;
		}
	}

	function isAnnounced(result: AnnouncedResult): boolean
	{
		return lastAnnounced !== null
			&& lastAnnounced.query === result.query
			&& lastAnnounced.count === result.count
		;
	}

	function announce(): void
	{
		timerId = null;

		// The case is dropped the way the default search drops it; nothing else is normalized, since
		// the extension does not know how a consumer compares the texts.
		const result = {
			query: toValue(query).toLowerCase(),
			count: toValue(results).length,
		};

		if (isAnnounced(result))
		{
			return;
		}

		const message = (
			result.count > 0
				? loc.getMessage(SEARCH_FOUND_MESSAGE_ID, { '#COUNT#': result.count })
				: loc.getMessage(SEARCH_NOT_FOUND_MESSAGE_ID)
		);

		// An application without the phrase gets no announcement, and the result stays news for the
		// moment the phrase is there.
		if (!Type.isStringFilled(message))
		{
			return;
		}

		lastAnnounced = result;
		LiveAnnouncer.announce(message, 'polite');
	}

	// Every pass of the search assigns the results anew, and so does the reset of the panel, so the
	// watcher needs no depth to see each of them.
	watch(results, (): void => {
		postpone();

		const text = toValue(query);

		// A reset or a query below the threshold says nothing, and whatever comes after it is news
		// again, even the very result told before.
		if (text.length < SEARCH_ANNOUNCE_MIN_QUERY_LENGTH || text.trim() === '')
		{
			lastAnnounced = null;

			return;
		}

		timerId = setTimeout(announce, announceDelayAfterSearch(toValue(searchDelay)));
	});

	onUnmounted(postpone);

	return {
		postpone,
	};
}

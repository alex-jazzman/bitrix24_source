import { normalizeSearchText } from 'bizprocdesigner.lib.search';
import { onUnmounted, watch } from 'ui.vue3';

import { useCatalogStore } from '../../../entities/catalog';
import { announce } from '../../../shared/a11y';
import { useLoc } from '../../../shared/composables';

/**
 * Longer than the usual gap between two key presses and shorter than the pause after which a person
 * waits for an answer: the result is told once the query has settled, not on every character.
 */
export const SEARCH_ANNOUNCE_DELAY_MS = 700;

/**
 * Tells the screen reader how much the catalog search has found, once the typing pauses. The live
 * region belongs to `ui.a11y`: the catalog keeps none of its own and speaks through `announce()`.
 */
export function useSearchResultsAnnouncement(): void
{
	const store = useCatalogStore();
	const { getMessage } = useLoc();

	let timerId: ?number = null;
	// What was told last: the query together with its count. The catalog comes from the server and
	// may arrive after the query is typed, and then the same query finds more than it did.
	let lastAnnounced: ?{ query: string, count: number } = null;

	const cancelPendingAnnouncement = (): void => {
		if (timerId !== null)
		{
			clearTimeout(timerId);
			timerId = null;
		}
	};

	const announceResults = (): void => {
		timerId = null;

		if (!store.canSearch)
		{
			return;
		}

		const query = normalizeSearchText(store.searchText);
		const count = store.searchResultsCount;
		if (lastAnnounced?.query === query && lastAnnounced?.count === count)
		{
			return;
		}

		lastAnnounced = { query, count };

		announce(
			count === 0
				? getMessage('BIZPROCDESIGNER_EDITOR_NOT_FOUND')
				: getMessage('BIZPROCDESIGNER_EDITOR_FOUND', { '#count#': count }),
		);
	};

	watch(
		// The count is read only while searching: a short query has no results to count.
		[() => store.searchText, () => (store.canSearch ? store.searchResultsCount : null)],
		(): void => {
			cancelPendingAnnouncement();

			if (!store.canSearch)
			{
				// A short or cleared query shows the groups again: the next search is news once more.
				lastAnnounced = null;

				return;
			}

			timerId = setTimeout(announceResults, SEARCH_ANNOUNCE_DELAY_MS);
		},
	);

	onUnmounted(cancelPendingAnnouncement);
}

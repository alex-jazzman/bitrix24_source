import { SearchBar as DiagramSearchBar } from 'bizprocdesigner.block-diagram';
import { normalizeSearchText } from 'bizprocdesigner.lib.search';
import { useLoc } from '../../composables';
import type { Block } from '../../types';

// @vue/component
export const SearchBar = {
	name: 'SearchBar',
	components: {
		DiagramSearchBar,
	},
	props: {
		// An extra predicate for a block whose title misses the query; it receives the normalized needle.
		matchBlock: {
			type: Function,
			default: null,
		},
		// Called on the first block of every pass over the canvas with the normalized needle, before the title
		// is checked: a pass where every title matches still reaches it.
		searchPassHandler: {
			type: Function,
			default: null,
		},
		// A new value runs the current query of the diagram search bar again.
		searchRefreshKey: {
			type: Number,
			default: 0,
		},
	},
	setup(props): {...}
	{
		const { getMessage } = useLoc();

		// `bizprocdesigner.block-diagram` runs the predicate once per block and hands it the raw query every time.
		// The query is prepared once per query rather than once per block: the pass over the canvas
		// compares a ready needle, as the search contract of the module requires.
		let preparedQuery = null;
		let needle = '';
		// The needle of the current pass: the diagram runs the callback over the blocks in one synchronous loop,
		// so a microtask queued on the first block of a pass ends it.
		let passNeedle = null;

		function startPass(): void
		{
			if (passNeedle === needle)
			{
				return;
			}

			if (passNeedle === null)
			{
				queueMicrotask(() => {
					passNeedle = null;
				});
			}

			passNeedle = needle;
			// The handler only prepares later passes, so its failure must not take the search by titles down with it.
			try
			{
				props.searchPassHandler?.(needle);
			}
			catch (error)
			{
				console.error('SearchBar: the search pass handler failed', error);
			}
		}

		function searchCallback(block: Block, text: string): boolean
		{
			if (text !== preparedQuery)
			{
				preparedQuery = text;
				needle = normalizeSearchText(text);
			}

			startPass();

			if (normalizeSearchText(block.node.title).includes(needle))
			{
				return true;
			}

			return props.matchBlock?.(block, needle) ?? false;
		}

		return {
			getMessage,
			searchCallback,
		};
	},
	template: `
		<DiagramSearchBar
			:searchResultTitle="getMessage('BIZPROCDESIGNER_EDITOR_SEARCH_RESULTS')"
			:placeholder="getMessage('BIZPROCDESIGNER_EDITOR_SEARCH_PLACEHOLDER')"
			:searchCallback="searchCallback"
			:searchRefreshKey="searchRefreshKey"
		/>
	`,
};

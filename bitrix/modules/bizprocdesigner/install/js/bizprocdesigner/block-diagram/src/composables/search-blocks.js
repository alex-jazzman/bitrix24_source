import { debounce } from 'main.core';
import { ref, toValue } from 'ui.vue3';
import { useBlockDiagram } from './block-diagram';
import type { DiagramBlock } from '../types';

type UseSearchBlocksOptions = {
	searchCallback: (item: {...}, searchText: string) => boolean;
	delay: number;
};

type UseSearchBlocks = {
	seachText: string;
	foundBlocks: Array<DiagramBlock>;
	onSearchBlocks: (searchText: string) => void;
	onClearSearch: () => void;
	onRefreshSearch: () => boolean;
};

const DEFAULT_OPTIONS: UseSearchBlocksOptions = {
	searchCallback: () => false,
	delay: 300,
};

export function useSearchBlocks(optionParams: UseSearchBlocksOptions): UseSearchBlocks
{
	const {
		blocks,
		isBlockHidden,
	} = useBlockDiagram();
	const options: UseSearchBlocksOptions = { ...DEFAULT_OPTIONS, ...optionParams };
	const seachText: string = ref('');
	const foundBlocks: Array<DiagramBlock> = ref([]);

	// A search given up inside the delay leaves a pass already scheduled, and `debounce` has no way
	// to drop it. Landing after the search is over, that pass refills the results, and whoever
	// watches them takes the highlight over and moves the camera with nobody searching any more.
	let isScheduledSearchDropped = false;
	// A pass the debounce still holds carries the text the user typed last: running the search over
	// the previous text before it would show results for a query that is already gone.
	let isSearchScheduled = false;

	function searchBlocks(searchText: string): void
	{
		isSearchScheduled = false;

		if (isScheduledSearchDropped)
		{
			return;
		}

		seachText.value = searchText;
		foundBlocks.value = [];

		if (toValue(seachText).trim() === '')
		{
			return;
		}

		blocks.value.forEach((block) => {
			// A result the camera cannot show: the block is hidden behind a container.
			if (isBlockHidden(block.id))
			{
				return;
			}

			if (options.searchCallback(block, toValue(seachText)))
			{
				foundBlocks.value.push(block);
			}
		});
	}

	const runSearchBlocks = debounce(searchBlocks, options.delay);

	function onSearchBlocks(searchText: string): void
	{
		isScheduledSearchDropped = false;
		isSearchScheduled = true;
		runSearchBlocks(searchText);
	}

	// Runs the current query again at once, for a consumer whose callback has learnt more since the
	// last pass. The new list replaces the old one in a single assignment, so whoever watches the
	// results sees one change. Answers whether the pass ran.
	function onRefreshSearch(): boolean
	{
		const searchText = toValue(seachText);

		if (isScheduledSearchDropped || isSearchScheduled || searchText.trim() === '')
		{
			return false;
		}

		foundBlocks.value = toValue(blocks).filter((block) => options.searchCallback(block, searchText));

		return true;
	}

	function onClearSearch(): void
	{
		isScheduledSearchDropped = true;
		seachText.value = '';
		foundBlocks.value = [];
	}

	return {
		seachText,
		foundBlocks,
		onSearchBlocks,
		onClearSearch,
		onRefreshSearch,
	};
}

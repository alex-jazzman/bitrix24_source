import { Dom } from 'main.core';

import { ResultState } from '../../component/result-state/result-state';

export type FilterResultOptions = {
	filterActive: boolean,
	loadError: boolean,
	removeRow: (id: number) => void,
	getRowCount: () => number,
	container: HTMLElement,
	reload: () => void,
};

/**
 * The list under the filter of the favorites: an unmarked row leaves it at once, and a list left without rows
 * says how to mark the first object. A list that failed to load says so and offers to load it again.
 */
export class FilterResult
{
	#options: FilterResultOptions;
	#state: HTMLElement | null = null;

	constructor(options: FilterResultOptions)
	{
		this.#options = options;
	}

	onUnmarked(id: number): void
	{
		if (!this.#options.filterActive)
		{
			return;
		}

		// The legacy list takes the row away and counts the rest itself.
		this.#options.removeRow(id);
		this.render();
	}

	render(): void
	{
		this.#clear();

		const { filterActive, loadError, getRowCount, container, reload } = this.#options;
		if (loadError)
		{
			this.#state = ResultState.error((): void => reload());
		}
		else if (filterActive && getRowCount() === 0)
		{
			this.#state = ResultState.empty();
		}

		if (this.#state)
		{
			Dom.append(this.#state, container);
		}
	}

	#clear(): void
	{
		Dom.remove(this.#state);
		this.#state = null;
	}
}

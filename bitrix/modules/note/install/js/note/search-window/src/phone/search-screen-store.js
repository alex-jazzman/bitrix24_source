import { createSearch } from '../feature/search/search';
import { SearchWindowService } from '../services/search-window-service';
import { getSearchMemory } from '../model/search-memory';

let search = null;

export const searchScreenStore = {
	// The memory of the search, kept apart for the tests of the screen.
	memory: () => getSearchMemory(),
	// The search of the screen: its state and its actions, the name of the chosen author among them.
	model()
	{
		search ??= createSearch({ service: new SearchWindowService(), memory: this.memory() });

		return search;
	},
	isActive()
	{
		return search !== null && search.state.status !== 'idle';
	},
	reset()
	{
		search?.close();
		search = null;
	},
};

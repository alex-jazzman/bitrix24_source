import { Loc } from 'main.core';

import { NoteNativePeoplePicker, NoteNativeSheet, NoteShellFeatures } from 'note.ui.mobile-bridge';

import { SEARCH_SORTS } from '../model/search-window-model';

const sortTitle = (id) => Loc.getMessage(`NOTE_SEARCH_WINDOW_SORT_${id.toUpperCase()}`);

function filtersSheet(model): Object
{
	const { state } = model;
	const creatorName = model.creatorName();
	const sections = [{
		id: 'filters',
		items: [
			{
				id: 'sort',
				title: Loc.getMessage('NOTE_SEARCH_SCREEN_SORT'),
				icon: 'sort',
				subtitle: sortTitle(state.sort),
				arrow: true,
			},
			{
				id: 'titleOnly',
				title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_TITLE_ONLY'),
				icon: 'text',
				selected: Boolean(state.filter.titleOnly),
			},
			{
				id: 'creator',
				title: Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_CREATOR'),
				icon: 'person',
				subtitle: creatorName || Loc.getMessage('NOTE_SEARCH_WINDOW_FILTER_ANYONE'),
				arrow: true,
			},
		],
	}];
	if (model.activeSettingsCount() > 0)
	{
		sections.push({
			id: 'reset',
			items: [{ id: 'reset', title: Loc.getMessage('NOTE_SEARCH_WINDOW_RESET_FILTERS') }],
		});
	}

	return {
		kind: 'menu',
		title: Loc.getMessage('NOTE_SEARCH_SCREEN_SHEET_TITLE'),
		sections,
	};
}

/**
 * The sheet of the filters drawn by the app: the sort, the titles only and the author, every choice applied at once.
 * A choice brings the sheet back with the new values; only a swipe, a tap outside and the reset close it.
 * Without the values of the items in the menus of the app or without its picker of people (an older shell)
 * the sheet of the page stays: its author is chosen in the list of the page.
 */
export function createNativeFilters({
	sheet = NoteNativeSheet,
	people = NoteNativePeoplePicker,
	getFeatures = () => NoteShellFeatures.get(),
} = {}): Object
{
	async function chooseSort(model): Promise<void>
	{
		const answer = await sheet.open({
			kind: 'menu',
			title: Loc.getMessage('NOTE_SEARCH_SCREEN_SORT'),
			sections: [{
				id: 'sort',
				items: SEARCH_SORTS.map((id) => ({ id, title: sortTitle(id), selected: id === model.state.sort })),
			}],
		});
		if (SEARCH_SORTS.includes(answer?.itemId))
		{
			model.setSort(answer.itemId);
		}
	}

	function chooseCreator(model): Promise<void>
	{
		return new Promise((resolve) => {
			const asked = people.pick(model.state.filter.createdBy ?? 0, (person) => {
				model.chooseCreator({ id: person.id, name: person.name });
			}, resolve);
			if (!asked)
			{
				resolve();
			}
		});
	}

	const filters = {
		isAvailable(): boolean
		{
			const features = getFeatures();

			return sheet.isAvailable('menu') && features.menuDetails === true && features.peoplePicker === true;
		},

		async open(model): Promise<void>
		{
			const answer = await sheet.open(filtersSheet(model));
			switch (answer?.itemId)
			{
				case 'sort':
					await chooseSort(model);
					break;
				case 'titleOnly':
					model.setFilter({ titleOnly: !model.state.filter.titleOnly });
					break;
				case 'creator':
					await chooseCreator(model);
					break;
				case 'reset':
					model.resetSettings();

					return;
				default:
					return;
			}

			await filters.open(model);
		},
	};

	return filters;
}

export const NoteNativeFilters = createNativeFilters();

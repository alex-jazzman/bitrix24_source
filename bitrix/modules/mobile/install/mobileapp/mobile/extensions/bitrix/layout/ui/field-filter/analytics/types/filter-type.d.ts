import type { FieldDescriptor, FilterValues, SavedFilter } from '../../filter/types/dto';

/** What the applied filter is, in the words of the markup (`p2` of `filter_apply`). */
export type AppliedFilterType = 'filter_none' | 'filter_preset' | 'filter_custom' | 'filter_current';

/**
 * Input of the classifier of the applied filter: the form as the drawer holds it plus the presets of
 * the list.
 */
export type FilterTypeParams = {
	descriptors: FieldDescriptor[],
	values: FilterValues,
	search: string,
	currentFilterId: string | null,
	presets: SavedFilter[],
	presetsLoaded?: boolean,
	presetSnapshot?: { currentFilterId: string, values: FilterValues, search: string } | null,
};

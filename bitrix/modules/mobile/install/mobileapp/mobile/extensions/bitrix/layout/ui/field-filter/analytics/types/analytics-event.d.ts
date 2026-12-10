import type { AppliedFilterType } from './filter-type';

export type FilterAnalyticsStatus = 'success' | 'error';

export type FilterAnalyticsEventType = 'filter_view' | 'filter_apply' | 'filter_save';

export type FilterAnalyticsElementType = 'filter_button' | 'apply_button' | 'save_button';

/** What the drawer or the builder knows about the event, next to the context of the list. */
export type FilterAnalyticsDataParams = {
	event: FilterAnalyticsEventType,
	element: FilterAnalyticsElementType,
	filterType?: AppliedFilterType | null,
	sortType?: string | null,
	status?: FilterAnalyticsStatus,
};

export type FilterApplyAnalyticsParams = {
	filterType: AppliedFilterType | null,
	sortType: string | null,
	status: FilterAnalyticsStatus,
};

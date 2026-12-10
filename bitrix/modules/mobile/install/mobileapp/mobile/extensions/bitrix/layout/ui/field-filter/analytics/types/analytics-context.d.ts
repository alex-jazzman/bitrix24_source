/**
 * How a list describes itself to the analytics of its filter (FILTER-ANALYTICS-CONTEXT). `sortCodes`
 * maps a sort type of the drawer to its code in the markup; `sortCode` is the code of a list that
 * offers no choice of sorting, and the fallback for a sort type the map does not name.
 */
export type FilterAnalyticsContext = {
	tool: string,
	section: string,
	subSection: string,
	p1?: string | null,
	sortCodes?: Record<string, string>,
	sortCode?: string | null,
};

/**
 * What the event needs from the list: `withParameters` is set for `filter_apply` alone, so a list whose
 * `p1` costs a request reads it only then.
 */
export type FilterAnalyticsRequest = {
	withParameters: boolean,
};

/**
 * Asked at the moment of every event; null means the list is not marked up.
 */
export type FilterAnalyticsProvider = (
	request: FilterAnalyticsRequest,
) => FilterAnalyticsContext | null | Promise<FilterAnalyticsContext | null>;

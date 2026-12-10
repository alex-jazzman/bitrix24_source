import type { FilterAnalyticsStatus, FilterApplyAnalyticsParams } from './analytics-event';

/** The sender of the events of the filter of one list, as the drawer and the builder call it. */
export interface IFieldFilterAnalytics {
	sendView(): Promise<void>;
	sendApply(params: FilterApplyAnalyticsParams): Promise<void>;
	sendSave(params: { status: FilterAnalyticsStatus }): Promise<void>;
}

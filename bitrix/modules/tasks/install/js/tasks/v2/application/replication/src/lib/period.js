/**
 * Schedule scale (value of the `period` field, PER-01).
 * The period is a viewing horizon, not a frequency filter (AC-S-022).
 * The window/scale for the period is computed by the backend from `period`+`anchorTs`; the
 * frontend does not compute the bounds - it only relays the user's choice.
 */
export const Period = Object.freeze({
	Week: 'week',
	Month: 'month',
	Quarter: 'quarter',
	Year: 'year',
});

export const PeriodOrder = Object.freeze([Period.Week, Period.Month, Period.Quarter, Period.Year]);

export const PeriodLocMessage = Object.freeze({
	[Period.Week]: 'TASKS_V2_REPLICATION_PERIOD_WEEK',
	[Period.Month]: 'TASKS_V2_REPLICATION_PERIOD_MONTH',
	[Period.Quarter]: 'TASKS_V2_REPLICATION_PERIOD_QUARTER',
	[Period.Year]: 'TASKS_V2_REPLICATION_PERIOD_YEAR',
});

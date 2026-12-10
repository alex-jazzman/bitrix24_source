/**
 * Public constants of the shared agenda component. Const layer: no dependencies on other layers,
 * the values repeat the backend contract instead of inventing frontend strings.
 */

export const AgendaScope = Object.freeze({
	Section: 'section',
	Template: 'template',
});

export const AgendaVariant = Object.freeze({
	Panel: 'panel',
	Popover: 'popover',
	Drawer: 'drawer',
});

/** Client-side grouping. */
export const AgendaGrouping = Object.freeze({
	Day: 'day',
	Week: 'week',
});

/**
 * Popup window scale of the schedule, matching the bucket column of the view (week -> day,
 * month -> week, quarter/year -> month). Defines both the request bounds and the popup header.
 */
export const AgendaGranularity = Object.freeze({
	Day: 'day',
	Week: 'week',
	Month: 'month',
});

/** Raw item status as it comes in the response. */
export const AgendaStatus = Object.freeze({
	Created: 'created',
	Plan: 'plan',
	Error: 'error',
});

/** Effective status used for color coding and the status filter. */
export const AgendaEffStatus = Object.freeze({
	All: 'all',
	Completed: 'completed',
	Created: 'created',
	Planned: 'planned',
	Error: 'error',
});

/** Response groups. */
export const AgendaGroup = Object.freeze({
	Today: 'today',
	Past: 'past',
	Future: 'future',
});

/** Groups loaded lazily by cursor on scroll. */
export const AgendaLazyGroups = Object.freeze([
	AgendaGroup.Today,
	AgendaGroup.Past,
	AgendaGroup.Future,
]);

export const AgendaFilterOrder = Object.freeze([
	AgendaEffStatus.All,
	AgendaEffStatus.Completed,
	AgendaEffStatus.Created,
	AgendaEffStatus.Planned,
	AgendaEffStatus.Error,
]);

export const AgendaStatusColor = Object.freeze({
	[AgendaEffStatus.Completed]: 'var(--ui-color-accent-main-success-alt-2)',
	[AgendaEffStatus.Created]: 'var(--ui-color-accent-soft-element-blue)',
	[AgendaEffStatus.Planned]: 'var(--ui-color-base-3)',
	[AgendaEffStatus.Error]: 'var(--ui-color-accent-soft-element-red)',
});

export const AgendaStatusLocMessage = Object.freeze({
	[AgendaEffStatus.Completed]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_COMPLETED',
	[AgendaEffStatus.Created]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_CREATED',
	[AgendaEffStatus.Planned]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_PLANNED',
	[AgendaEffStatus.Error]: 'TASKS_V2_REPLICATION_AGENDA_STATUS_ERROR',
});

export const AgendaFilterLocMessage = Object.freeze({
	[AgendaEffStatus.All]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_ALL',
	[AgendaEffStatus.Completed]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_COMPLETED',
	[AgendaEffStatus.Created]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_CREATED',
	[AgendaEffStatus.Planned]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_PLANNED',
	[AgendaEffStatus.Error]: 'TASKS_V2_REPLICATION_AGENDA_FILTER_ERROR',
});

export const AgendaEmptyLocMessage = Object.freeze({
	[AgendaEffStatus.All]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_ALL',
	[AgendaEffStatus.Completed]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_COMPLETED',
	[AgendaEffStatus.Created]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_CREATED',
	[AgendaEffStatus.Planned]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_PLANNED',
	[AgendaEffStatus.Error]: 'TASKS_V2_REPLICATION_AGENDA_EMPTY_ERROR',
});

/**
 * created+completed -> completed, created+!completed -> created, plan -> planned, rest -> error.
 *
 * @param {{ status: string, completed?: boolean }} item
 * @returns {string} an AgendaEffStatus value except All
 */
export function effStatus(item: Object): string
{
	if (item?.status === AgendaStatus.Created)
	{
		return item?.completed ? AgendaEffStatus.Completed : AgendaEffStatus.Created;
	}

	if (item?.status === AgendaStatus.Plan)
	{
		return AgendaEffStatus.Planned;
	}

	return AgendaEffStatus.Error;
}

/**
 * A realized item can be opened as a task: it has a taskId and is not a plan.
 *
 * @param {{ status: string, taskId: ?number }} item
 * @returns {boolean}
 */
export function isRealizedItem(item: Object): boolean
{
	return item?.status !== AgendaStatus.Plan && Boolean(item?.taskId);
}

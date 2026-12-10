export type ReminderModelState = {
	collection: { [reminderId: string]: ReminderModel },
};

export type ReminderModel = {
	id: number | string | null,
	taskId: number | string | null,
	userId: ?number,
	nextRemindTs: ?number,
	remindBy: ?RemindBy,
	remindVia: ?RemindVia,
	recipient: ?ReminderRecipient,
	recipients: ReminderRecipient[],
	before: ?number,
	rrule: ?Object,
	recurrence: ?ReminderRecurrence,
	series: ?ReminderSeries,
	compatibilityMode: ?ReminderCompatibilityMode,
};

export type RemindBy = 'deadline' | 'date';
export type RemindVia = 'notification' | 'email';
export type ReminderRecipient = 'responsible' | 'creator' | 'accomplice' | 'myself';
export type ReminderCompatibilityMode = 'native' | 'legacyReadOnly';
export type ReminderRecurrenceFrequency = 'daily' | 'weekly' | 'monthly';
export type ReminderRecurrenceEndType = 'taskDeadline' | 'date' | 'count';
export type ReminderRecurrenceWeekDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type ReminderRecurrence = {
	startDate?: string,
	timeZoneId?: string,
	time: string,
	frequency: ReminderRecurrenceFrequency,
	interval: number,
	weekDays: ReminderRecurrenceWeekDay[],
	monthlyType?: ?number,
	monthDay?: ?number,
	monthlyWeekDayNum?: ?number,
	monthlyWeekDay?: ?number,
	end: {
		type: ReminderRecurrenceEndType,
		date?: ?string,
		count?: ?number,
	},
};

export type ReminderOccurrence = {
	occurrenceId: string,
	originalTs: number,
	effectiveTs: number,
	isException: boolean,
};

export type ReminderSeriesStatus = 'active' | 'paused';
export type ReminderSeriesPauseReason = 'completed' | 'noDeadline' | 'deadlineBoundary';

export type ReminderSeries = {
	version: number,
	status: ReminderSeriesStatus,
	pauseReason: ?ReminderSeriesPauseReason,
	consumedCount: number,
	baseFinished: boolean,
	hasPendingExceptions: boolean,
	nextOccurrence: ?ReminderOccurrence,
	summary: string,
	summaryParts?: { period: string, end: string },
	remainingCount?: ?number,
};

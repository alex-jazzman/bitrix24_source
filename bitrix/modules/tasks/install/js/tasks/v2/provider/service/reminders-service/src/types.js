import {
	type RemindBy,
	type ReminderCompatibilityMode,
	type ReminderRecipient,
	type ReminderRecurrence,
	type ReminderSeries,
	type RemindVia,
} from 'tasks.v2.model.reminders';

export type ReminderId = number | string;

export type ReminderDto = {
	id?: ?number,
	taskId?: ?number,
	userId?: ?number,
	nextRemindTs?: ?number,
	remindBy?: ?RemindBy,
	remindVia?: ?RemindVia,
	recipient?: ?ReminderRecipient,
	recipients?: ReminderRecipient[],
	before?: number,
	rrule?: ?Object,
	recurrence?: ?ReminderRecurrence,
	series?: ?ReminderSeries,
	compatibilityMode?: ?ReminderCompatibilityMode,
};

export type ReminderMutationScope = 'series' | 'occurrence';

export type ReminderSeriesPatch = {
	remindBy?: RemindBy,
	before?: ?number,
	recurrence?: ?ReminderRecurrence,
	recipients?: ReminderRecipient[],
	remindVia?: RemindVia,
};

export type ReminderOccurrencePatch = {
	occurrenceId: string,
	nextRemindTs?: number,
	recipients?: ReminderRecipient[],
	remindVia?: RemindVia,
};

export type ReminderUpdateDto = {
	seriesPatch?: ReminderSeriesPatch,
	occurrencePatch?: ReminderOccurrencePatch,
	expectedSeriesVersion: number,
	confirmClearFutureExceptions?: boolean,
};

export type ReminderErrorCategory = 'field' | 'form' | 'request';
export type ReminderRecoveryAction = 'reloadAndReapply' | 'close';

export type ReminderClientError = {
	category: ReminderErrorCategory,
	code: string,
	message: string,
	customData: {
		field?: string,
		indexes?: number[],
		scope?: 'form',
		blocking?: true,
		reason?: string,
		recoveryAction?: ReminderRecoveryAction,
	},
};

export type ReminderMutationOptions = {
	scope?: ReminderMutationScope,
	occurrenceId?: ?string,
	expectedSeriesVersion?: number,
	confirmClearFutureExceptions?: boolean,
	seriesPatch?: ReminderSeriesPatch,
	occurrencePatch?: ReminderOccurrencePatch,
};

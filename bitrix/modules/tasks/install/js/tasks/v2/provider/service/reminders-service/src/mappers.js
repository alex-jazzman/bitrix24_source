import { Type } from 'main.core';
import { type ReminderModel, type ReminderRecipient } from 'tasks.v2.model.reminders';
import {
	type ReminderClientError,
	type ReminderDto,
	type ReminderMutationOptions,
	type ReminderOccurrencePatch,
	type ReminderSeriesPatch,
	type ReminderUpdateDto,
} from './types';

const recipientOrder: ReminderRecipient[] = ['responsible', 'creator', 'accomplice', 'myself'];

export function mapModelToDto(reminder: ReminderModel): ReminderDto
{
	const dto = {
		id: reminder.id,
		taskId: reminder.taskId,
		remindBy: reminder.remindBy,
		remindVia: reminder.remindVia,
		recipient: reminder.recipient,
		recipients: reminder.recipients,
		recurrence: mapRecurrence(reminder.recurrence),
	};

	if (!reminder.recurrence && !Type.isNil(reminder.nextRemindTs))
	{
		dto.nextRemindTs = Math.floor(reminder.nextRemindTs / 1000);
	}

	if (!Type.isNil(reminder.before))
	{
		dto.before = Math.floor(reminder.before / 1000);
	}

	return dto;
}

export function mapModelToOccurrenceDto(reminder: ReminderModel): ReminderDto
{
	return {
		id: reminder.id,
		taskId: reminder.taskId,
		nextRemindTs: mapValue(
			reminder.nextRemindTs ?? undefined,
			Math.floor(reminder.nextRemindTs / 1000),
		),
		remindVia: reminder.remindVia,
		recipients: reminder.recipients,
	};
}

export function mapDtoToModel(reminderDto: ReminderDto): ReminderModel
{
	const recipients = normalizeRecipients(reminderDto.recipients, reminderDto.recipient);

	return {
		...reminderDto,
		id: reminderDto.id,
		taskId: reminderDto.taskId,
		userId: reminderDto.userId,
		nextRemindTs: mapNullableValue(reminderDto.nextRemindTs, reminderDto.nextRemindTs * 1000),
		remindBy: reminderDto.remindBy,
		remindVia: reminderDto.remindVia,
		recipient: reminderDto.recipient ?? recipients[0],
		recipients,
		before: mapValue(reminderDto.before ?? undefined, reminderDto.before * 1000),
		recurrence: normalizeRecurrence(reminderDto.recurrence),
		series: mapSeriesToModel(reminderDto.series),
		compatibilityMode: reminderDto.compatibilityMode
			?? (reminderDto.rrule && !reminderDto.recurrence ? 'legacyReadOnly' : 'native'),
	};
}

export function mapMutationToDto(
	reminder: ReminderModel,
	options: ReminderMutationOptions,
): ReminderUpdateDto
{
	const dto = {
		expectedSeriesVersion: options.expectedSeriesVersion ?? reminder.series?.version,
	};

	if (options.seriesPatch)
	{
		dto.seriesPatch = mapSeriesPatchToDto(options.seriesPatch);
	}

	if (options.occurrencePatch)
	{
		dto.occurrencePatch = mapOccurrencePatchToDto(options.occurrencePatch);
	}

	if (!Type.isUndefined(options.confirmClearFutureExceptions))
	{
		dto.confirmClearFutureExceptions = options.confirmClearFutureExceptions;
	}

	return dto;
}

export function mapSeriesPatchToDto(patch: ReminderSeriesPatch): ReminderSeriesPatch
{
	const dto = { ...patch };

	if (Object.hasOwn(patch, 'before'))
	{
		dto.before = mapNullableValue(patch.before, Math.floor(patch.before / 1000));
	}

	if (Object.hasOwn(patch, 'recurrence'))
	{
		dto.recurrence = mapRecurrence(patch.recurrence);
	}

	if (patch.recipients)
	{
		dto.recipients = [...patch.recipients];
	}

	return dto;
}

export function mapOccurrencePatchToDto(patch: ReminderOccurrencePatch): ReminderOccurrencePatch
{
	const dto = { ...patch };

	if (Object.hasOwn(patch, 'nextRemindTs'))
	{
		dto.nextRemindTs = Math.floor(patch.nextRemindTs / 1000);
	}

	if (patch.recipients)
	{
		dto.recipients = [...patch.recipients];
	}

	return dto;
}

export function mapReminderError(error: any): ReminderClientError
{
	const source = asRecord(error);
	const customData = getCustomData(source);
	const code = Type.isString(source?.code) ? source.code : '';
	const message = Type.isString(source?.message) ? source.message : '';
	const addressedError = mapAddressedError(code, message, customData);
	if (addressedError)
	{
		return addressedError;
	}

	const blockingError = mapBlockingError(code, message, customData);
	if (blockingError)
	{
		return blockingError;
	}

	return {
		category: 'request',
		code,
		message,
		customData: {},
	};
}

function mapAddressedError(code: string, message: string, customData: Object): ?ReminderClientError
{
	const field = Type.isString(customData.field) ? customData.field : null;
	const indexes = Type.isArray(customData.indexes)
		? customData.indexes.filter((index) => Number.isInteger(index))
		: [];

	if (!field && indexes.length === 0)
	{
		return null;
	}

	return {
		category: 'field',
		code,
		message,
		customData: {
			...(field ? { field } : {}),
			...(indexes.length > 0 ? { indexes } : {}),
		},
	};
}

function mapBlockingError(code: string, message: string, customData: Object): ?ReminderClientError
{
	if (customData.scope !== 'form' || customData.blocking !== true)
	{
		return null;
	}

	return {
		category: 'form',
		code,
		message,
		customData: {
			scope: 'form',
			blocking: true,
			...(Type.isString(customData.reason) ? { reason: customData.reason } : {}),
			...(
				['reloadAndReapply', 'close'].includes(customData.recoveryAction)
					? { recoveryAction: customData.recoveryAction }
					: {}
			),
		},
	};
}

function normalizeRecipients(
	recipients: ?ReminderRecipient[],
	recipient: ?ReminderRecipient,
): ReminderRecipient[]
{
	const normalized = recipientOrder.filter((role: ReminderRecipient) => recipients?.includes(role));

	return normalized.length > 0
		? normalized
		: recipientOrder.filter((role: ReminderRecipient) => role === recipient);
}

function getCustomData(error: ?Object): Object
{
	if (Type.isFunction(error?.getCustomData))
	{
		return asRecord(error.getCustomData()) ?? {};
	}

	return asRecord(error?.customData) ?? {};
}

function asRecord(value: any): ?Object
{
	return Type.isObject(value) ? value : null;
}

function mapValue(value: any, mappedValue: any): any | undefined
{
	return Type.isUndefined(value) ? undefined : mappedValue;
}

function mapSeriesToModel(series: ?Object): ?Object
{
	if (!series?.nextOccurrence)
	{
		return series;
	}

	const occurrence = series.nextOccurrence;

	return {
		...series,
		nextOccurrence: {
			...occurrence,
			originalTs: mapNullableValue(occurrence.originalTs, occurrence.originalTs * 1000),
			effectiveTs: mapNullableValue(occurrence.effectiveTs, occurrence.effectiveTs * 1000),
		},
	};
}

function mapNullableValue(value: any, mappedValue: any): any | undefined
{
	return value === null ? null : mapValue(value, mappedValue);
}

function mapRecurrence(recurrence: ?Object): ?Object
{
	if (!recurrence)
	{
		return recurrence;
	}

	const { timeZoneId, ...rule } = recurrence;

	return normalizeRecurrence(rule);
}

function normalizeRecurrence(recurrence: ?Object): ?Object
{
	if (!recurrence)
	{
		return recurrence;
	}

	return {
		...recurrence,
		time: normalizeTime(recurrence.time),
	};
}

function normalizeTime(time: ?string): ?string
{
	return Type.isString(time) && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : time;
}

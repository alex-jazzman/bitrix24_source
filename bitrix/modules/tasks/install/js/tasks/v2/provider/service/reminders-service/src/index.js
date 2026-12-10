import {
	mapDtoToModel,
	mapModelToDto,
	mapModelToOccurrenceDto,
	mapMutationToDto,
	mapOccurrencePatchToDto,
	mapReminderError,
	mapSeriesPatchToDto,
} from './mappers';
import { RemindersService } from './reminders-service';

export const remindersService = new RemindersService();
export const RemindersMappers = {
	mapDtoToModel,
	mapModelToDto,
	mapModelToOccurrenceDto,
	mapMutationToDto,
	mapOccurrencePatchToDto,
	mapReminderError,
	mapSeriesPatchToDto,
};
export type {
	ReminderClientError,
	ReminderErrorCategory,
	ReminderId,
	ReminderMutationOptions,
	ReminderMutationScope,
	ReminderOccurrencePatch,
	ReminderRecoveryAction,
	ReminderSeriesPatch,
	ReminderUpdateDto,
} from './types';

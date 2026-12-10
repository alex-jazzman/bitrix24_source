import { BuilderEntityModel } from 'ui.vue3.vuex';
import { Model } from 'tasks.v2.const';

import { type ReminderModel, type ReminderModelState } from './types';

function compareReminders(left: ReminderModel, right: ReminderModel): number
{
	const leftTimestamp = left.series?.nextOccurrence?.effectiveTs ?? left.nextRemindTs;
	const rightTimestamp = right.series?.nextOccurrence?.effectiveTs ?? right.nextRemindTs;
	const hasLeftTimestamp = Number.isFinite(leftTimestamp);
	const hasRightTimestamp = Number.isFinite(rightTimestamp);

	if (hasLeftTimestamp !== hasRightTimestamp)
	{
		return hasLeftTimestamp ? -1 : 1;
	}

	if (hasLeftTimestamp && leftTimestamp !== rightTimestamp)
	{
		return Number(rightTimestamp) - Number(leftTimestamp);
	}

	const hasLeftServerId = isServerId(left.id);
	const hasRightServerId = isServerId(right.id);
	if (hasLeftServerId !== hasRightServerId)
	{
		return hasLeftServerId ? -1 : 1;
	}

	if (!hasLeftServerId)
	{
		return 0;
	}

	return Number(right.id) - Number(left.id);
}

function isServerId(id: number | string | null): boolean
{
	return Number.isInteger(id) && Number(id) > 0;
}

export class Reminders extends BuilderEntityModel<ReminderModelState, ReminderModel>
{
	getName(): string
	{
		return Model.Reminders;
	}

	getGetters(): Object
	{
		return {
			/** @function reminders/getAll */
			getAll: (state: ReminderModelState): ReminderModel[] => Object.values(state.collection)
				.sort(compareReminders),
			/** @function reminders/getIds */
			getIds: (state: ReminderModelState, { getAll }) => (taskId: number, userId: number): number[] => getAll
				.filter((item: ReminderModel) => item.taskId === taskId && item.userId === userId)
				.map((item: ReminderModel) => item.id),
		};
	}
}

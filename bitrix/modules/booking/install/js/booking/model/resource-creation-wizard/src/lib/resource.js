import { Loc } from 'main.core';
import { toRaw } from 'ui.vue3';
import { Core } from 'booking.core';
import { NotificationTemplateType } from 'booking.const';
import { Timezone } from 'booking.lib.timezone';
import type { SlotRange } from 'booking.model.resources';
import type { ResourceModel } from '../types';

const minutesInDay = 24 * 60;

export function getResource(resourceId: number): ResourceModel
{
	const store = Core.getStore();
	const resource = store.getters['resources/getById'](resourceId);

	return structuredClone(toRaw(resource));
}

export function getEmptyResource(): ResourceModel
{
	return {
		id: null,
		typeId: null,
		name: '',
		description: null,
		avatar: null,
		slotRanges: [],
		counter: null,
		entities: [],
		isMain: true,
		isPrimary: false,
		isDeleted: false,
		isOverbookingAllowed: true,
		isDealCreationEnabled: true,
		dealCategoryId: null,
		isConfirmationNotificationOn: false,
		isCancellationNotificationOn: false,
		isFeedbackNotificationOn: false,
		isInfoNotificationOn: false,
		isDelayedNotificationOn: false,
		isReminderNotificationOn: false,
		templateTypeConfirmation: NotificationTemplateType.Animate,
		templateTypeFeedback: NotificationTemplateType.Animate,
		templateTypeInfo: NotificationTemplateType.Animate,
		templateTypeDelayed: NotificationTemplateType.Animate,
		templateTypeReminder: NotificationTemplateType.Base,
		createdBy: 0,
		createdAt: 0,
		updatedAt: null,
		skus: [],
		skusYandex: [],
	};
}

export function getResourceCopy(sourceResourceId: number, timezone: string): ResourceModel
{
	const source = getResource(sourceResourceId);

	return {
		...source,
		id: null,
		counter: null,
		createdBy: 0,
		createdAt: 0,
		updatedAt: null,
		skusYandex: [],
		isDeleted: false,
		isMain: true,
		name: Loc.getMessage('BRCW_DEFAULT_RESOURCE_NAME'),
		slotRanges: source.slotRanges.map((range) => convertRange(range, range.timezone, timezone)),
	};
}

export function convertRange(range: SlotRange, sourceTimezone: string, targetTimezone: string): SlotRange
{
	const dateTs = Date.now();
	const delta = getUtcOffsetMinutes(targetTimezone, dateTs) - getUtcOffsetMinutes(sourceTimezone, dateTs);

	if (delta === 0)
	{
		return { ...range, timezone: targetTimezone };
	}

	const from = range.from + delta;
	const to = range.to + delta;

	if (from < 0 || to > minutesInDay)
	{
		return range;
	}

	return { ...range, from, to, timezone: targetTimezone };
}

function getUtcOffsetMinutes(timezone: string, dateTs: number): number
{
	return Timezone.getOffsetFromUtc(dateTs, timezone) / 60;
}

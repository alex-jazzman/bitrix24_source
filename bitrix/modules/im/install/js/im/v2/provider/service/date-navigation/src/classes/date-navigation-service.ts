import { Type } from 'main.core';

import { RestMethod } from 'im.v2.const';
import { runAction, type RunActionError } from 'im.v2.lib.rest';

import {
	type CalendarDay,
	type DayAvailabilityRestResult,
	type RequestErrorCode,
	type ResolveDateResult,
	type ResolvedDate,
} from '../types/date-navigation';

/**
 * Stateless on purpose: which pick is still the current one is known where the picking is owned, so
 * nothing is counted and nothing is cancelled here.
 */
export class DateNavigationService
{
	/** Rejects on failure, unlike resolveDate: a calendar decides what a refused page costs it. */
	static async getCalendar(dialogId: string, from: CalendarDay, to: CalendarDay): Promise<DayAvailabilityRestResult>
	{
		const { calendar }: { calendar: DayAvailabilityRestResult } = await runAction(
			RestMethod.imV2ChatMessageDateNavigationGetCalendar,
			{ data: { dialogId, from, to, ...getRequestTimezone() } },
		);

		return calendar;
	}

	/** The server answers the nearest day having messages, which is not always the day that was picked. */
	static async resolveDate(dialogId: string, date: CalendarDay): Promise<ResolveDateResult>
	{
		try
		{
			const { resolvedDate }: { resolvedDate: ResolvedDate } = await runAction(
				RestMethod.imV2ChatMessageDateNavigationResolveDate,
				{ data: { dialogId, date, ...getRequestTimezone() } },
			);

			return { message: isAnswerComplete(resolvedDate) ? resolvedDate : null, errorCode: null };
		}
		catch (errors: unknown)
		{
			return { message: null, errorCode: getErrorCode(errors) };
		}
	}
}

// Both requests must cut days by the same timezone, or a day marked active resolves into another
// day. The id carries the offset of every date, so a window crossing a clock change is asked at once.
const getRequestTimezone = (): { timezoneId?: string } => {
	const timezoneId = Intl.DateTimeFormat().resolvedOptions().timeZone;

	return Type.isStringFilled(timezoneId) ? { timezoneId } : {};
};

const isAnswerComplete = (resolvedDate: ResolvedDate | null): boolean => {
	const messageId = Number(resolvedDate?.messageId);

	return Number.isInteger(messageId) && messageId > 0 && Type.isStringFilled(resolvedDate?.date);
};

// The transport rejects with the server error list, but a broken request rejects with a bare failure.
const getErrorCode = (errors: unknown): RequestErrorCode => {
	if (!Type.isArrayFilled(errors))
	{
		return null;
	}

	const [firstError] = errors as RunActionError[];

	return firstError.code ?? null;
};

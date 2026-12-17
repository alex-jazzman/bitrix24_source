import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type BookingInfoModel } from 'booking.model.booking-info';

import { mapDtoToModel } from './mappers';
import { type BookingInfoDto, type CalendarDataBookingInfoRequest } from './types';

export class CalendarDataService
{
	async bookingInfo(bookingId: number): Promise<ServiceResult<BookingInfoModel>>
	{
		try
		{
			const request: CalendarDataBookingInfoRequest = { bookingId };
			const dto: BookingInfoDto = await apiClient.post('CalendarData.bookingInfo', request);

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const calendarDataService: CalendarDataService = new CalendarDataService();

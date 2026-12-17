import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type BookingListFilter } from 'booking.lib.booking-filter';
import { RequestCache } from 'booking.lib.request-cache';
import { type BookingModel } from 'booking.model.bookings';

import {
	extractBookings,
	extractBookingsIds,
	extractClients,
	extractResources,
	mapDtoToBookingData,
	mapDtoToModel,
	mapModelToCreateFromWaitListItemDto,
	mapModelToDto,
} from './mappers';
import {
	type BookingData,
	type BookingDto,
	type BookingListResult,
	type PulledBookingData,
} from './types';

export class BookingService
{
	#filterRequests: RequestCache<BookingListResult> = new RequestCache<BookingListResult>();

	fromDto(bookingDto: BookingDto): BookingModel
	{
		return mapDtoToModel(bookingDto);
	}

	fromPullPayload(bookingDto: BookingDto): PulledBookingData
	{
		return {
			booking: mapDtoToModel(bookingDto),
			clients: extractClients([bookingDto]),
			resources: extractResources([bookingDto]),
		};
	}

	async add(booking: BookingModel): Promise<ServiceResult<BookingData>>
	{
		try
		{
			const dto: BookingDto = await apiClient.post('Booking.add', { booking: mapModelToDto(booking) });

			return [null, mapDtoToBookingData(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async addList(bookings: BookingModel[]): Promise<ServiceResult<BookingModel[]>>
	{
		try
		{
			const dtos: BookingDto[] = await apiClient.post('Booking.addList', {
				bookingList: bookings.map((booking: BookingModel) => mapModelToDto(booking)),
			});

			return [null, extractBookings(dtos)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async update(booking: BookingModel): Promise<ServiceResult<BookingData>>
	{
		try
		{
			const dto: BookingDto = await apiClient.post('Booking.update', { booking: mapModelToDto(booking) });

			return [null, mapDtoToBookingData(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async confirm(id: number, isConfirmed: boolean): Promise<ServiceResult<BookingModel>>
	{
		try
		{
			const dto: BookingDto = await apiClient.post('Booking.confirm', { id, isConfirmed });

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async delete(id: number): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('Booking.delete', { id });

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async deleteList(ids: number[]): Promise<ServiceResult<void>>
	{
		try
		{
			await apiClient.post('Booking.deleteList', { ids });

			return [null, undefined];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async createFromWaitListItem(
		waitListItemId: number,
		booking: BookingModel,
	): Promise<ServiceResult<BookingData>>
	{
		try
		{
			const dto: BookingDto = await apiClient.post(
				'Booking.createFromWaitListItem',
				mapModelToCreateFromWaitListItemDto(waitListItemId, booking),
			);

			return [null, mapDtoToBookingData(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async createDeal(bookingId: number, categoryId: number | null = null): Promise<ServiceResult<BookingModel>>
	{
		try
		{
			const dto: BookingDto = await apiClient.post('Booking.createDeal', {
				bookingId,
				...(categoryId === null ? {} : { categoryId }),
			});

			return [null, mapDtoToModel(dto)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	/**
	 * The list request behind the grid filter: the same filter shares one request,
	 * and only the newest of them counts for the caller.
	 */
	list(filter: BookingListFilter): Promise<BookingListResult>
	{
		return this.#filterRequests.get(
			JSON.stringify(filter),
			() => this.#requestList(filter),
		);
	}

	isLastListRequest(filter: BookingListFilter): boolean
	{
		return this.#filterRequests.isLast(JSON.stringify(filter));
	}

	clearFilterCache(): void
	{
		this.#filterRequests.clear();
	}

	listByIds(ids: number[]): Promise<BookingListResult>
	{
		return this.#requestList({ ID: ids });
	}

	async canChangeDate(bookingId: number, dateFromTs: number, dateToTs: number): Promise<ServiceResult<boolean>>
	{
		try
		{
			const isAllowed: boolean = await apiClient.post('Booking.canChangeDate', {
				bookingId,
				dateFromTs: Math.floor(dateFromTs / 1000),
				dateToTs: Math.floor(dateToTs / 1000),
			});

			return [null, isAllowed];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async #requestList(filter: BookingListFilter): Promise<BookingListResult>
	{
		try
		{
			const dtos: BookingDto[] = await apiClient.post('Booking.list', {
				filter,
				select: [
					'RESOURCES',
					'CLIENTS',
					'EXTERNAL_DATA',
					'NOTE',
					'SKUS',
				],
				withCounters: true,
				withClientData: true,
				withExternalData: true,
				withSkus: true,
			}, { navigation: { page: 'all' } });

			return [null, {
				bookings: extractBookings(dtos),
				bookingIds: extractBookingsIds(dtos),
				clients: extractClients(dtos),
				resources: extractResources(dtos),
			}];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const bookingService: BookingService = new BookingService();

import { bookingStore } from 'booking.lib.store';
import { BusySlot, DateFormat, Model, Grid } from 'booking.const';
import { SlotRanges } from 'booking.lib.slot-ranges';
import { resourceDialogFeature } from 'booking.feature.resource-dialog';
import { resourcesDateCache } from 'booking.lib.resources-date-cache';
import { generateCellId } from 'booking.lib.cell';
import { Duration } from 'booking.lib.duration';
import type { BookingModel, OverbookingMap } from 'booking.model.bookings';
import type { ResourceModel, SlotRange } from 'booking.model.resources';
import type { Intersections } from 'booking.model.interface';

import {
	excludeUnavailableRanges,
	getIntersectionBusySlots,
	getUnavailableBusySlots,
	subtractRanges,
} from './lib';
import type { BusySlotDto, Range } from './types';

export type { BusySlotDto };

const minBookingViewMs = 15 * 60 * 1000;

class BusySlots
{
	#busySlots: BusySlotDto[] = [];

	#getBookings(dateTs: number): BookingModel[]
	{
		return bookingStore.get().getters[`${Model.Bookings}/getByDateAndResources`](
			dateTs,
			this.#resourcesIds,
		);
	}

	#getIntersectingBookings(resourcesIds: number[], dateTs: number): BookingModel[]
	{
		return bookingStore.get().getters[`${Model.Bookings}/getByDateAndResources`](
			dateTs,
			resourcesIds,
		);
	}

	get #isWeekMode(): boolean
	{
		return bookingStore.get().getters[`${Model.Interface}/isWeekMode`];
	}

	get #selectedDateTs(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/selectedDateTs`];
	}

	get #selectedFirstDayPeriodTs(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/selectedFirstDayPeriodTs`];
	}

	get #offset(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/offset`];
	}

	get #timezone(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/timezone`];
	}

	get #resourcesIds(): number[]
	{
		return bookingStore.get().getters[`${Model.Interface}/resourcesIds`];
	}

	get #intersections(): Intersections
	{
		if (this.#draggedBooking)
		{
			const draggedIds = [...this.#draggedBooking.resourcesIds];
			const notDraggedIds = draggedIds.filter((id: number) => id !== this.#draggedBookingResourceId);

			const resourceIntersections = Object.fromEntries(
				[...this.#resourcesIds].map((id: number) => [id, notDraggedIds]),
			);
			const draggedIntersections = Object.fromEntries(
				notDraggedIds.map((id: number) => [id, draggedIds]),
			);

			return {
				...resourceIntersections,
				...draggedIntersections,
			};
		}

		return bookingStore.get().getters[`${Model.Interface}/intersections`];
	}

	get #draggedBooking(): BookingModel | null
	{
		return bookingStore.get().getters[`${Model.Bookings}/getById`](this.#draggedBookingId) ?? null;
	}

	get #draggedBookingId(): number
	{
		return (
			bookingStore.get().getters[`${Model.Interface}/draggedBookingId`]
			|| bookingStore.get().getters[`${Model.Interface}/resizedBookingId`]
		);
	}

	get #draggedBookingResourceId(): number
	{
		return bookingStore.get().getters[`${Model.Interface}/draggedBookingResourceId`];
	}

	#getPeriodDates(): number[]
	{
		if (this.#isWeekMode)
		{
			return Array.from(
				{ length: Grid.Duration.Week },
				(_, i) => this.#selectedFirstDayPeriodTs + i * Duration.getUnitDurations().d,
			);
		}

		return [this.#selectedDateTs];
	}

	async loadBusySlots(): Promise<void>
	{
		if (this.#resourcesIds.length === 0)
		{
			return;
		}

		const dates = this.#getPeriodDates();

		await this.#loadIntersections(dates);

		void bookingStore.get().dispatch(`${Model.Interface}/clearDisabledBusySlots`);
		void bookingStore.get().dispatch(`${Model.Interface}/clearBusySlots`);

		const resourcesWithIntersections = Object.keys(this.#intersections)
			.flatMap((key: string) => {
				const resourceId = Number(key);

				if (resourceId > 0)
				{
					return resourceId;
				}

				return this.#resourcesIds;
			})
		;

		const nowTs = Date.now();

		this.#busySlots = dates.flatMap((dateTs) => [
			...this.#resourcesIds.flatMap((resourceId) => {
				const unavailableBusySlots = this.#calculateUnavailableBusySlots(resourceId, dateTs, nowTs);
				const offHoursBusySlots = excludeUnavailableRanges(
					this.#calculateOffHoursBusySlots(resourceId, dateTs),
					unavailableBusySlots,
				);

				return [...offHoursBusySlots, ...unavailableBusySlots];
			}),
			...resourcesWithIntersections.flatMap((resourceId) => this.#calculateIntersectionBusySlots(resourceId, dateTs)),
		]);

		await bookingStore.get().dispatch(`${Model.Interface}/upsertBusySlotMany`, this.#busySlots);
	}

	async #loadIntersections(dates: number[]): Promise<void>
	{
		const selectedResourceIds = [...new Set(Object.values(this.#intersections).flat())];

		await Promise.all(dates.map(async (dateTs) => {
			const dateTsSeconds = dateTs / 1000;
			const loadedResourcesIds = new Set(resourcesDateCache.getIdsByDateTs(dateTsSeconds));
			const idsToLoad = selectedResourceIds.filter((id: number) => !loadedResourcesIds.has(id));

			await resourceDialogFeature.loadByIds(idsToLoad, dateTsSeconds);
		}));
	}

	#calculateOffHoursBusySlots(resourceId: number, dateTs: number): BusySlotDto[]
	{
		const resource = this.#getResource(resourceId);
		if (!resource || resource.slotRanges.length === 0)
		{
			return [];
		}

		const weekDay = DateFormat.WeekDays[new Date(dateTs + this.#offset).getDay()];

		const bookingRanges = this.#getBookingRanges(resourceId, dateTs);

		const slotRanges = SlotRanges
			.applyTimezone(resource.slotRanges, dateTs, this.#timezone)
			.filter((slotRange: SlotRange) => slotRange.weekDays.includes(weekDay))
		;

		const freeRanges = this.filterSlotRanges([...slotRanges, ...bookingRanges]);

		const busyRanges = [0, ...freeRanges.flatMap(({ from, to }) => [from, to]), 24 * 60]
			.reduce((acc, minutes, index) => {
				const chunkIndex = Math.floor(index / 2);

				acc[chunkIndex] ??= [];
				acc[chunkIndex].push(minutes);

				return acc;
			}, [])
		;

		return busyRanges.filter(([from, to]) => to - from > 0).map(([from, to]): BusySlotDto => {
			const fromTs = new Date(dateTs).setMinutes(from);
			const toTs = new Date(dateTs).setMinutes(to);
			const id = generateCellId(resourceId, fromTs, toTs);
			const type = BusySlot.OffHours;

			return { id, fromTs, toTs, resourceId, type };
		});
	}

	#calculateUnavailableBusySlots(resourceId: number, dateTs: number, nowTs: number): BusySlotDto[]
	{
		return getUnavailableBusySlots({
			resource: this.#getResource(resourceId),
			dateTs,
			nowTs,
			bookingRanges: this.#getBookingRanges(resourceId, dateTs),
		});
	}

	#calculateIntersectionBusySlots(resourceId: number, dateTs: number): BusySlotDto[]
	{
		const resource = this.#getResource(resourceId);
		if (!resource || resource.slotRanges.length === 0)
		{
			return [];
		}

		const intersectingResourcesIds = [
			...(this.#intersections[0] ?? []),
			...(this.#intersections[resourceId] ?? []),
		];

		const bookingRanges = this.#getBookingRanges(resourceId, dateTs);

		const intersectingBookings = this.#getIntersectingBookings(intersectingResourcesIds, dateTs)
			.filter((booking: BookingModel) => {
				const notCurrentResource = !booking.resourcesIds.includes(resourceId);
				const isNotDragged = booking.id !== this.#draggedBookingId;

				return notCurrentResource && isNotDragged;
			});

		const intersectingBookingRanges = intersectingBookings
			.map((booking: BookingModel) => this.#calculateMinutesRange(booking, dateTs))
			.filter((ir) => {
				return bookingRanges
					.filter((br) => br.from <= ir.from && ir.to <= br.to)
					.length < 2;
			});

		if (intersectingBookingRanges.length === 0)
		{
			return [];
		}

		const busyRanges = intersectingBookingRanges.flatMap((intersectingRange) => {
			return subtractRanges(intersectingRange, bookingRanges);
		});

		return getIntersectionBusySlots({
			resourceId,
			busyRanges,
			overbookingMap: this.#getOverbookingMap(),
			isOverbookingAllowed: this.#getIsOverbookingAllowed(),
			selectedDateTs: dateTs,
			intersectingBookings,
			intersectingResourcesIds,
		});
	}

	#calculateMinutesRange(booking: BookingModel, dateTs: number): Range
	{
		const date = new Date(dateTs);
		const dateFromTs = Math.max(date.getTime(), booking.dateFromTs) + this.#offset;
		const bookingViewToTs = Math.max(booking.dateToTs, booking.dateFromTs + minBookingViewMs);
		const dateToTs = Math.min(date.setDate(date.getDate() + 1), bookingViewToTs) + this.#offset;

		const dateFrom = new Date(dateFromTs);
		const dateTo = new Date(dateToTs);
		const to = dateTo.getHours() * 60 + dateTo.getMinutes();

		return {
			from: dateFrom.getHours() * 60 + dateFrom.getMinutes(),
			to: to === 0 ? 60 * 24 : to,
			id: booking.id,
		};
	}

	#getBookingRanges(resourceId: number, dateTs: number): Range[]
	{
		return this.#getBookings(dateTs)
			.filter((booking: BookingModel) => booking.resourcesIds.includes(resourceId))
			.map((booking: BookingModel) => this.#calculateMinutesRange(booking, dateTs))
		;
	}

	filterSlotRanges(slotRanges: { from: number, to: number }[]): { from: number, to: number }[]
	{
		return slotRanges
			.map(({ from, to }) => ({ from, to }))
			.sort((a, b) => a.from - b.from)
			.reduce((acc, { from, to }) => {
				const last = acc.length - 1;
				if (acc[last] && acc[last].to >= from)
				{
					if (acc[last].to <= to)
					{
						acc[last].to = to;
					}
				}
				else
				{
					acc.push({ from, to });
				}

				return acc;
			}, [])
			.filter(({ from, to }) => to - from > 0);
	}

	#getResource(resourceId: number): ResourceModel | null
	{
		return bookingStore.get().getters[`${Model.Resources}/getById`](resourceId) ?? null;
	}

	#getOverbookingMap(): OverbookingMap
	{
		return bookingStore.get().getters[`${Model.Bookings}/overbookingMap`];
	}

	#getIsOverbookingAllowed(): (resourceId: number) => boolean
	{
		return bookingStore.get().getters[`${Model.Resources}/isOverbookingAllowed`];
	}
}

export const busySlots = new BusySlots();

import { BusySlot } from 'booking.const';
import { generateCellId } from 'booking.lib.cell';
import { resourceUnavailability } from 'booking.lib.resource-unavailability';
import type { BookingModel, OverbookingMap } from 'booking.model.bookings';
import type { ResourceModel } from 'booking.model.resources';

import type { BusySlotDto, Range } from '../types';

type GetUnavailableBusySlotsProps = {
	resource: ResourceModel,
	dateTs: number,
	nowTs: number,
	bookingRanges?: Range[],
}

// A period still ahead is laid out the same way: otherwise bookings would keep arriving into it.
export function getUnavailableBusySlots({
	resource,
	dateTs,
	nowTs,
	bookingRanges = [],
}: GetUnavailableBusySlotsProps): BusySlotDto[]
{
	const range = resourceUnavailability.unavailableRange(resource, nowTs);
	if (range === null)
	{
		return [];
	}

	const dayEndTs = new Date(dateTs).setDate(new Date(dateTs).getDate() + 1);
	const fromTs = Math.max(range.fromTs, dateTs);
	const toTs = Math.min(range.toTs, dayEndTs);

	if (toTs <= fromTs)
	{
		return [];
	}

	const bookedRanges = bookingRanges.map(({ from, to }) => ({
		from: new Date(dateTs).setMinutes(from),
		to: new Date(dateTs).setMinutes(to),
	}));

	return subtractRanges({ from: fromTs, to: toTs }, bookedRanges)
		.filter((freeRange) => !isCovered(freeRange, bookedRanges))
		.map((freeRange): BusySlotDto => ({
			id: generateCellId(resource.id, freeRange.from, freeRange.to),
			fromTs: freeRange.from,
			toTs: freeRange.to,
			resourceId: resource.id,
			type: BusySlot.Unavailable,
		}))
	;
}

// Off hours give way to the unavailability period of the same resource, so a moment is hatched once.
export function excludeUnavailableRanges(offHoursSlots: BusySlotDto[], unavailableSlots: BusySlotDto[]): BusySlotDto[]
{
	const unavailableRanges = unavailableSlots.map(({ fromTs, toTs }) => ({ from: fromTs, to: toTs }));

	return offHoursSlots.flatMap((slot: BusySlotDto) => {
		return subtractRanges({ from: slot.fromTs, to: slot.toTs }, unavailableRanges)
			.filter((range) => !isCovered(range, unavailableRanges))
			.map((range): BusySlotDto => ({
				...slot,
				id: generateCellId(slot.resourceId, range.from, range.to),
				fromTs: range.from,
				toTs: range.to,
			}))
		;
	});
}

type GetIntersectionBusySlotsProps = {
	busyRanges: Range[],
	resourceId: number,
	selectedDateTs: number,
	intersectingBookings: BookingModel[],
	intersectingResourcesIds: number[],
	overbookingMap: OverbookingMap,
	isOverbookingAllowed: (resourceId: number) => boolean,
}

export function getIntersectionBusySlots({
	busyRanges,
	resourceId,
	selectedDateTs,
	intersectingBookings,
	intersectingResourcesIds,
	overbookingMap,
	isOverbookingAllowed,
}: GetIntersectionBusySlotsProps): BusySlotDto[]
{
	const intersectionBusySlots = [];

	for (const busyRange of busyRanges)
	{
		let fromTs = new Date(selectedDateTs).setMinutes(busyRange.from);
		const toTs = new Date(selectedDateTs).setMinutes(busyRange.to);

		const booking = intersectingBookings.find((intersectingBooking) => intersectingBooking.id === busyRange.id);

		const intersectingResourceId = booking
			? booking.resourcesIds.find((it) => intersectingResourcesIds.includes(it))
			: 0;

		if (!isOverbookingAllowed(intersectingResourceId))
		{
			intersectionBusySlots.push({
				id: generateCellId(resourceId, fromTs, toTs),
				fromTs,
				toTs,
				resourceId,
				intersectingResourceId,
				type: BusySlot.IntersectionOverbooking,
			});

			continue;
		}

		const overbookingIntersections = getOverbookingIntersections(
			resourceId,
			busyRange.id,
			overbookingMap,
		);

		const overbookingIntersectionBusySlots = overbookingIntersections
			.map((overbookingIntersection) => {
				const overbookingFromTs = fromTs >= overbookingIntersection.dateFromTs
					? fromTs
					: overbookingIntersection.dateFromTs;
				const overbookingToTs = toTs <= overbookingIntersection.dateToTs
					? toTs
					: overbookingIntersection.dateToTs;

				if (overbookingFromTs === overbookingToTs)
				{
					return null;
				}

				return {
					id: `${resourceId}-${overbookingFromTs}-${overbookingToTs}`,
					fromTs: overbookingFromTs,
					toTs: overbookingToTs,
					resourceId,
					intersectingResourceId,
					type: BusySlot.IntersectionOverbooking,
				};
			})
			.filter((item) => item !== null);

		overbookingIntersectionBusySlots.forEach((overbookingIntersectionBusySlot) => {
			if (fromTs <= overbookingIntersectionBusySlot.fromTs)
			{
				intersectionBusySlots.push({
					id: generateCellId(resourceId, fromTs, overbookingIntersectionBusySlot.fromTs),
					fromTs,
					toTs: overbookingIntersectionBusySlot.fromTs,
					resourceId,
					intersectingResourceId,
					type: BusySlot.Intersection,
				});
				fromTs = overbookingIntersectionBusySlot.toTs;
			}
		});

		intersectionBusySlots.push(...overbookingIntersectionBusySlots);

		if (fromTs !== toTs)
		{
			intersectionBusySlots.push({
				id: generateCellId(resourceId, fromTs, toTs),
				fromTs,
				toTs,
				resourceId,
				intersectingResourceId,
				type: BusySlot.Intersection,
			});
		}
	}

	return intersectionBusySlots;
}

function getOverbookingIntersections(resourceId, bookingId, overbookingMap): Array<{
	dateFromTs: number,
	dateToTs: number,
	id: number
}>
{
	const overbooking = overbookingMap.get(bookingId);
	if (!overbooking)
	{
		return [];
	}

	return overbooking.items
		.filter((item) => item.resourceId !== resourceId)
		.flatMap((item) => item.intersections);
}

// A range covered whole by a single subtrahend is kept: the intersection calculator counts on it.
export function subtractRanges(range, subtrahends): Range[]
{
	let remainingRanges = [{ ...range }];

	subtrahends.forEach((subtrahend) => {
		remainingRanges = remainingRanges.flatMap((remainingRange) => {
			if (rangesOverlap(remainingRange, subtrahend))
			{
				const parts = [];

				if (remainingRange.from < subtrahend.from)
				{
					parts.push({ ...remainingRange, to: subtrahend.from });
				}

				if (remainingRange.to > subtrahend.to)
				{
					parts.push({ ...remainingRange, from: subtrahend.to });
				}

				if (parts.length > 0)
				{
					return parts;
				}
			}

			return [remainingRange];
		});
	});

	return remainingRanges;
}

function rangesOverlap(range1, range2): boolean
{
	return range1.from < range2.to && range2.from < range1.to;
}

function isCovered(range, coveringRanges): boolean
{
	return coveringRanges.some(({ from, to }) => from <= range.from && range.to <= to);
}

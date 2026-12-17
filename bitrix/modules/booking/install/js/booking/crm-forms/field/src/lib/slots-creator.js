import { DateTimeFormat } from 'main.date';

import type { OccupancyItem, ResourceSlot, SlotRange } from '../types';

const MAX_STEP_MINUTES = 30;
const SLOT_START_OFFSET_MINUTES = 3;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const wallClockFormatters: Map<string, Intl.DateTimeFormat> = new Map();

// Read from parts, not from a parsed string: parsing uses the browser timezone and is an hour off near its DST switch.
function getOffsetMs(ts: number, timeZone: string): number
{
	if (!wallClockFormatters.has(timeZone))
	{
		wallClockFormatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			second: 'numeric',
		}));
	}

	const parts = {};
	wallClockFormatters.get(timeZone).formatToParts(new Date(ts)).forEach(({ type, value }) => {
		parts[type] = Number(value);
	});

	const wallClockTs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);

	return wallClockTs - Math.floor(ts / 1000) * 1000;
}

type WorkingRange = {
	fromTs: number,
	toTs: number,
	slotSize: number,
};

type SlotBounds = {
	fromTs: number,
	toTs: number,
};

export class SlotsCreator
{
	#date: Date;
	#resourceOccupancies: OccupancyItem[];
	#slotRanges: SlotRange[];
	#resourceId: ?number;
	#timezone: string;

	constructor(params: SlotCreatorParams): void
	{
		this.#date = params.date;
		this.#resourceOccupancies = params.resourceOccupancy || [];
		this.#slotRanges = params.slotRanges;
		this.#resourceId = params.resourceId || null;
		this.#timezone = params.timezone;
	}

	get #timeFormat(): string
	{
		const isAmPmMode = new Intl.DateTimeFormat(navigator.language, { hour: 'numeric' })
			.resolvedOptions()
			.hour12;

		return isAmPmMode ? 'h:i a' : 'H:i';
	}

	get #occupancies(): OccupancyItem[]
	{
		return this.#resourceId === null
			? this.#resourceOccupancies
			: this.#resourceOccupancies.filter(({ resourcesIds }) => resourcesIds.includes(this.#resourceId));
	}

	calcResourceSlots(): ResourceSlot[]
	{
		const [dayFromTs, dayToTs] = this.#getDayBounds();

		return this.#calcSlotBounds(this.#getWorkingRanges(dayFromTs, dayToTs), dayFromTs, dayToTs)
			.map(({ fromTs, toTs }) => this.#createSlot(fromTs, toTs))
		;
	}

	hasWorkingTime(): boolean
	{
		return this.#getWorkingRanges(...this.#getDayBounds()).length > 0;
	}

	// The occupancy of a day covers 24 hours from its midnight, an hour short of a day lengthened by the clock change.
	hasSlotsReachingNextDay(): boolean
	{
		const [dayFromTs, dayToTs] = this.#getDayBounds();
		const coveredToTs = dayFromTs + DAY_MS;
		const rangesReachingNextDay = this.#getWorkingRanges(dayFromTs, dayToTs)
			.filter(({ toTs }) => toTs > coveredToTs)
		;

		return this.#calcSlotBounds(rangesReachingNextDay, dayFromTs, dayToTs).some(({ toTs }) => toTs > coveredToTs);
	}

	#calcSlotBounds(workingRanges: WorkingRange[], dayFromTs: number, dayToTs: number): SlotBounds[]
	{
		const nowTs = Date.now();
		const slots: SlotBounds[] = [];

		workingRanges
			.forEach((workingRange: WorkingRange) => {
				const slotsFromTs = new Set();
				const slotDurationMs = workingRange.slotSize * MINUTE_MS;
				const step = workingRange.slotSize < MAX_STEP_MINUTES ? workingRange.slotSize : MAX_STEP_MINUTES;
				const stepDurationMs = step * MINUTE_MS;

				let fromTs = workingRange.fromTs;
				if (fromTs < nowTs)
				{
					fromTs = this.#roundSlotStart(nowTs, step);
				}

				const rangeTs: [number, number] = [fromTs, workingRange.toTs];

				const slotOutOfRange = (slotFromTs: number, slotToTs: number): boolean => {
					return (
						slotFromTs <= nowTs
						|| slotFromTs < rangeTs[0]
						|| slotToTs > rangeTs[1]
						|| slotFromTs < dayFromTs
						|| slotFromTs >= dayToTs
					);
				};

				while (fromTs < Math.min(rangeTs[1], dayToTs))
				{
					const toTs = fromTs + slotDurationMs;

					if (slotOutOfRange(fromTs, toTs))
					{
						fromTs += stepDurationMs;
						continue;
					}

					if (this.#checkIsOccupiedSlot(fromTs, toTs))
					{
						this.#getOccupancyBorderSlots(fromTs, toTs, slotDurationMs, slotOutOfRange)
							.forEach((slotFromTs) => slotsFromTs.add(slotFromTs));

						fromTs += stepDurationMs;
						continue;
					}

					slotsFromTs.add(fromTs);
					fromTs += stepDurationMs;
				}

				[...slotsFromTs].forEach((slotFromTs) => {
					slots.push({ fromTs: slotFromTs, toTs: slotFromTs + slotDurationMs });
				});
			});

		return slots;
	}

	#getDayBounds(): [number, number]
	{
		const year = this.#date.getFullYear();
		const month = this.#date.getMonth();
		const day = this.#date.getDate();

		return [
			this.#convertWallClockToTs(year, month, day, 0, this.#timezone),
			this.#convertWallClockToTs(year, month, day + 1, 0, this.#timezone),
		];
	}

	// A resource range lives in its own timezone and may reach the client day from the day before or after.
	#getWorkingRanges(dayFromTs: number, dayToTs: number): WorkingRange[]
	{
		return this.#slotRanges
			.flatMap((slotRange: SlotRange) => this.#getResourceDays(dayFromTs, dayToTs, slotRange.timezone)
				.filter((resourceDay: Date) => slotRange.weekDays.includes(resourceDay.getUTCDay()))
				.map((resourceDay: Date) => ({
					fromTs: this.#convertResourceWallClockToTs(resourceDay, slotRange.from, slotRange.timezone),
					toTs: this.#convertResourceWallClockToTs(resourceDay, slotRange.to, slotRange.timezone),
					slotSize: slotRange.slotSize,
				})))
			.filter(({ fromTs, toTs }) => fromTs < dayToTs && toTs > dayFromTs)
			.sort((a, b) => a.fromTs - b.fromTs)
		;
	}

	// A client day may last 25 hours, so the resource days are taken from both of its ends.
	#getResourceDays(dayFromTs: number, dayToTs: number, timezone: string): Date[]
	{
		const firstDayTs = this.#getResourceDate(dayFromTs, timezone).getTime() - DAY_MS;
		const lastDayTs = this.#getResourceDate(dayToTs, timezone).getTime();
		const days: Date[] = [];

		for (let dayTs = firstDayTs; dayTs <= lastDayTs; dayTs += DAY_MS)
		{
			days.push(new Date(dayTs));
		}

		return days;
	}

	#getResourceDate(ts: number, timezone: string): Date
	{
		const shownDate = new Date(ts + getOffsetMs(ts, timezone));

		return new Date(Date.UTC(shownDate.getUTCFullYear(), shownDate.getUTCMonth(), shownDate.getUTCDate()));
	}

	#convertResourceWallClockToTs(resourceDay: Date, minutes: number, timezone: string): number
	{
		return this.#convertWallClockToTs(
			resourceDay.getUTCFullYear(),
			resourceDay.getUTCMonth(),
			resourceDay.getUTCDate(),
			minutes,
			timezone,
		);
	}

	// Two offsets, not one: across a DST change the first only says which side the answer lies on.
	#convertWallClockToTs(year: number, month: number, day: number, minutes: number, timezone: string): number
	{
		const wallClockTs = Date.UTC(year, month, day, 0, minutes);
		const approximateTs = wallClockTs - getOffsetMs(wallClockTs, timezone);

		return wallClockTs - getOffsetMs(approximateTs, timezone);
	}

	#roundSlotStart(slotStartTs: number, slotDurationMinutes: number): number
	{
		const slotStartDate = new Date(slotStartTs);
		slotStartDate.setSeconds(0, 0);
		let k: number = Math.ceil(slotStartDate.getMinutes() / slotDurationMinutes);

		if (k * slotDurationMinutes - slotStartDate.getMinutes() <= SLOT_START_OFFSET_MINUTES)
		{
			k += 1;
		}

		const roundedDate = new Date(slotStartDate);
		roundedDate.setMinutes(k * slotDurationMinutes);

		slotStartDate.setMinutes(roundedDate.getMinutes());

		return slotStartDate.getTime();
	}

	#createSlot(fromTs: number, toTs: number): ResourceSlot
	{
		return {
			fromTs,
			toTs,
			label: DateTimeFormat.format(this.#timeFormat, new Date(fromTs)),
		};
	}

	#checkIsOccupiedSlot(fromTs: number, toTs: number): boolean
	{
		return this.#occupancies.some((occupancy) => {
			return (
				(fromTs >= occupancy.fromTs && fromTs < occupancy.toTs)
				|| (toTs > occupancy.fromTs && toTs <= occupancy.toTs)
			);
		});
	}

	#getOccupiedSlot(slot: { fromTs: number, toTs: number }, resourceOccupancy: OccupancyItem[]): ?OccupancyItem
	{
		return resourceOccupancy.find((occupancy) => {
			return (
				(slot.fromTs >= occupancy.fromTs && slot.fromTs < occupancy.toTs)
				|| (slot.toTs > occupancy.fromTs && slot.toTs <= occupancy.toTs)
			);
		});
	}

	#getOccupancyBorderSlots(fromTs: number, toTs: number, slotSizeTs: number, slotOutOfRange: () => boolean): number[]
	{
		const borderSlotsFromTs: number[] = [];

		const occupiedSlot = this.#getOccupiedSlot({ fromTs, toTs }, this.#occupancies);

		if (!occupiedSlot)
		{
			return borderSlotsFromTs;
		}

		const leftSlot = [occupiedSlot.fromTs - slotSizeTs, occupiedSlot.fromTs];
		if (!this.#checkIsOccupiedSlot(leftSlot[0], leftSlot[1]) && !slotOutOfRange(leftSlot[0], leftSlot[1]))
		{
			borderSlotsFromTs.push(leftSlot[0]);
		}

		const rightSlot = [occupiedSlot.toTs, occupiedSlot.toTs + slotSizeTs];
		if (!this.#checkIsOccupiedSlot(rightSlot[0], rightSlot[1]) && !slotOutOfRange(rightSlot[0], rightSlot[1]))
		{
			borderSlotsFromTs.push(rightSlot[0]);
		}

		return borderSlotsFromTs;
	}
}

type SlotCreatorParams = {
	date: Date;
	resourceOccupancy?: OccupancyItem[];
	slotRanges: SlotRange[];
	resourceId: ?number;
	timezone: string;
}

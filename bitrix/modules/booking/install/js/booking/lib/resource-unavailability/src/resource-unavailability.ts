import { type ResourceUnavailabilityInput, type UnavailabilityRange } from './types';

const millisecondsInSecond = 1000;

/**
 * Boundaries come from the server in seconds; every moment of this API is in milliseconds.
 * A period still ahead answers isUnavailableNow() no and hits() yes: pick the question you ask.
 */
export class ResourceUnavailability
{
	unavailableRange(resource: ResourceUnavailabilityInput, nowTs: number): UnavailabilityRange | null
	{
		const toTs = this.#toMs(resource.unavailableUntil);

		if (toTs === null || toTs <= nowTs)
		{
			return null;
		}

		const fromTs = Math.max(this.#toMs(resource.unavailableFrom) ?? nowTs, nowTs);

		return fromTs < toTs ? { fromTs, toTs } : null;
	}

	isUnavailableNow(resource: ResourceUnavailabilityInput, nowTs: number): boolean
	{
		const range = this.unavailableRange(resource, nowTs);

		return range !== null && range.fromTs <= nowTs;
	}

	isUnavailabilityScheduled(resource: ResourceUnavailabilityInput, nowTs: number): boolean
	{
		const range = this.unavailableRange(resource, nowTs);

		return range !== null && range.fromTs > nowTs;
	}

	hits(fromTs: number, toTs: number, resource: ResourceUnavailabilityInput, nowTs: number): boolean
	{
		const range = this.unavailableRange(resource, nowTs);

		return range !== null && toTs > range.fromTs && fromTs < range.toTs;
	}

	// Takes no current moment on purpose: a list that moved with every tick would rearm the caller's timer.
	boundaryTsList(resource: ResourceUnavailabilityInput): number[]
	{
		const untilTs = this.#toMs(resource.unavailableUntil);

		if (untilTs === null)
		{
			return [];
		}

		const fromTs = this.#toMs(resource.unavailableFrom);

		return fromTs === null ? [untilTs] : [fromTs, untilTs];
	}

	// A resource that arrived without the fields must read as "not set".
	#toMs(seconds: number | null): number | null
	{
		if (seconds === null || !Number.isFinite(seconds))
		{
			return null;
		}

		return seconds * millisecondsInSecond;
	}
}

export const resourceUnavailability: ResourceUnavailability = new ResourceUnavailability();

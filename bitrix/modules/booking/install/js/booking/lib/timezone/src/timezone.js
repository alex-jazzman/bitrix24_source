// The offset is asked per moment, so the map is dropped whole instead of growing with the session.
const maxCacheSize = 1000;

export class Timezone
{
	static #cache: Map<string, number> = new Map();

	static getOffsetFromUtc(dateTs: number, timeZone: string): number
	{
		const key = `${dateTs}-${timeZone}`;
		if (!this.#cache.has(key))
		{
			if (this.#cache.size >= maxCacheSize)
			{
				this.#cache.clear();
			}

			const date = new Date(dateTs);
			const dateInTimezone = new Date(date.toLocaleString('en-US', { timeZone }));
			const dateInUTC = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));

			this.#cache.set(key, (dateInTimezone.getTime() - dateInUTC.getTime()) / 1000);
		}

		return this.#cache.get(key);
	}

	static getOffsetFromClientTimezone(dateTs: number, timeZone: string): number
	{
		return (this.getOffsetFromUtc(dateTs, timeZone) + new Date(dateTs).getTimezoneOffset() * 60) * 1000;
	}

	// Carries the wall clock of `timeZone` into the client one, so the plain browser calendar shows it right.
	static toShownTs(dateTs: number, timeZone: string): number
	{
		return dateTs + this.getOffsetFromClientTimezone(dateTs, timeZone);
	}

	// Two offsets, not one: across a DST change the first only says which side the answer lies on.
	static fromShownTs(shownTs: number, timeZone: string): number
	{
		const approximateTs = shownTs - this.getOffsetFromClientTimezone(shownTs, timeZone);

		return shownTs - this.getOffsetFromClientTimezone(approximateTs, timeZone);
	}
}

export const DEFAULT_SMA_WINDOW = 8;
export const DEFAULT_BAND_WINDOW = 40;
export const DEFAULT_BAND_K = 1.28;

const MIN_VARIANCE = 1;

export type StatsOptions = {
	smaWindow?: number;
	bandWindow?: number;
	bandK?: number;
};

export type SeriesStats = {
	sma: Array<number | null>;
	low: Array<number | null>;
	high: Array<number | null>;
};

type WindowSums = {
	sum: number;
	squares: number;
	count: number;
};

function sumWindow(values: ReadonlyArray<number | null>, end: number, size: number): WindowSums
{
	const result: WindowSums = { sum: 0, squares: 0, count: 0 };
	for (let index = Math.max(0, end - size + 1); index <= end; index++)
	{
		const value = values[index];
		if (value !== null)
		{
			result.sum += value;
			result.squares += value * value;
			result.count++;
		}
	}

	return result;
}

/**
 * Causal statistics: point k depends only on points 0..k, nulls are gaps.
 * Band is rolling mean ± k·σ (σ is at least 1), which approximates p10–p90.
 */
export function computeStats(values: ReadonlyArray<number | null>, options: StatsOptions = {}): SeriesStats
{
	const smaWindow = options.smaWindow ?? DEFAULT_SMA_WINDOW;
	const bandWindow = options.bandWindow ?? DEFAULT_BAND_WINDOW;
	const bandK = options.bandK ?? DEFAULT_BAND_K;

	const stats: SeriesStats = { sma: [], low: [], high: [] };
	for (let index = 0; index < values.length; index++)
	{
		const smaSums = sumWindow(values, index, smaWindow);
		stats.sma.push(smaSums.count > 0 ? smaSums.sum / smaSums.count : null);

		const bandSums = sumWindow(values, index, bandWindow);
		if (bandSums.count === 0)
		{
			stats.low.push(null);
			stats.high.push(null);

			continue;
		}

		const mean = bandSums.sum / bandSums.count;
		const deviation = Math.sqrt(Math.max(MIN_VARIANCE, bandSums.squares / bandSums.count - mean * mean));
		stats.low.push(mean - bandK * deviation);
		stats.high.push(mean + bandK * deviation);
	}

	return stats;
}

/**
 * Moving average of the open interval: the last closed sma weighted by its window
 * (capped at smaWindow - 1 points) blended with the open value, as in the mockup.
 */
export function openSma(
	values: ReadonlyArray<number | null>,
	openValue: number | null,
	smaWindow: number = DEFAULT_SMA_WINDOW,
): number | null
{
	const lastSums = sumWindow(values, values.length - 1, smaWindow);
	const lastSma = lastSums.count > 0 ? lastSums.sum / lastSums.count : null;

	if (openValue === null || lastSma === null)
	{
		return openValue ?? lastSma;
	}

	const weight = Math.min(smaWindow - 1, lastSums.count);

	return (lastSma * weight + openValue) / (weight + 1);
}

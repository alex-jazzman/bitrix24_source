import { reactive } from 'ui.vue3';

import { isBucketEmpty } from './bucket';
import { Period } from './period';

/**
 * The row has nothing to draw: its future is not planned (at least one `na` bucket - an
 * event-driven rule, AC-S-068) and no bucket holds an instance or a failure. An empty bucket
 * alone is not enough: the schedule of a quarterly rule exists even when the current month
 * shows no instance (AC-S-022).
 */
function isRowWithoutSchedule(buckets: Object[]): boolean
{
	let hasNa = false;

	for (const bucket of buckets)
	{
		if (bucket.na === true)
		{
			hasNa = true;
			continue;
		}

		if (!isBucketEmpty(bucket))
		{
			return false;
		}
	}

	return hasNa;
}

/**
 * Local schedule store of the section: cell projection by rows (COL-01/PER-01),
 * period state and anchor point. The window/scale is computed by the backend from `period`+
 * `anchorTs` - the frontend does not compute the bounds. Not Vuex - a lightweight reactive container,
 * shared by the cell overlay.
 *
 * The projection arrives together with the grid (the backend embeds buckets into the row cells),
 * so the store is hydrated from the DOM ({@see ScheduleStore#setCells}) - without a separate
 * API-S3 request.
 */
export class ScheduleStore
{
	state: Object;

	constructor(params: Object = {})
	{
		this.state = reactive({
			period: params.period ?? Period.Week,
			anchorTs: params.anchorTs ?? Math.floor(Date.now() / 1000),
			// templateId -> { templateId, buckets: [{ key, total, completed, created, planned, error, na, isToday }] }
			cells: {},
		});
	}

	setPeriod(period: string): void
	{
		this.state.period = period;
	}

	setAnchor(anchorTs: number): void
	{
		this.state.anchorTs = anchorTs;
	}

	getCell(templateId: number): ?Object
	{
		return this.state.cells[templateId] ?? null;
	}

	/**
	 * Key of the bucket holding the current moment (`isToday`, set by the backend for every row),
	 * or null when the window does not contain it - navigating away from today leaves no
	 * current segment.
	 */
	getTodayBucketKey(): ?string
	{
		for (const cell of Object.values(this.state.cells))
		{
			const today = (cell.buckets ?? []).find((bucket: Object) => bucket.isToday === true);
			if (today)
			{
				return today.key;
			}
		}

		return null;
	}

	/**
	 * The graph cannot be built for the current slice (AC-S-073): every row of the slice is
	 * event-driven and empty ({@see isRowWithoutSchedule}).
	 *
	 * The verdict is per row, not over the merged bucket list: a slice of one event-driven rule
	 * plus one rule whose window is simply empty (a quarterly rhythm in a plain month, AC-S-022)
	 * still has a schedule to draw.
	 */
	isScheduleUnavailable(): boolean
	{
		let hasBuckets = false;

		for (const cell of Object.values(this.state.cells))
		{
			const buckets = cell.buckets ?? [];
			if (buckets.length === 0)
			{
				continue;
			}

			if (!isRowWithoutSchedule(buckets))
			{
				return false;
			}

			hasBuckets = true;
		}

		return hasBuckets;
	}

	/**
	 * Hydrates the projection from cells embedded into the grid by the backend (DTO-S2 in `data-bucket`).
	 * Replaces the former separate API-S3 request: the schedule arrives together with the rows.
	 *
	 * @param {Array<{ templateId: number, buckets: Object[] }>} cells
	 */
	setCells(cells: Object[]): void
	{
		const map = {};
		(cells ?? []).forEach((cell: Object) => {
			map[cell.templateId] = cell;
		});
		this.state.cells = map;
	}

	/**
	 * Replaces only the requested rows while preserving the rest of the page projection.
	 * A requested row absent from `cells` is removed, which prevents stale schedule data.
	 */
	replaceCells(templateIds: number[], cells: Object[]): void
	{
		const map = { ...this.state.cells };
		(templateIds ?? []).forEach((templateId: number) => {
			delete map[templateId];
		});
		(cells ?? []).forEach((cell: Object) => {
			map[cell.templateId] = cell;
		});
		this.state.cells = map;
	}
}

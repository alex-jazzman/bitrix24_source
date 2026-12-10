import { Type } from 'main.core';

import { type GridPage } from '../../model/grid/types';

export type RowRange = {
	from: number,
	to: number,
};

/**
 * The rows a run of pages shows, counted from one: the last page may be short,
 * and an empty list shows none.
 */
export function getRowRange(firstPage: number, lastPage: number, pageSize: number, totalCount: number): RowRange | null
{
	if (totalCount <= 0)
	{
		return null;
	}

	return {
		from: Math.min((firstPage - 1) * pageSize + 1, totalCount),
		to: Math.min(lastPage * pageSize, totalCount),
	};
}

export type PageBatch = {
	page: number,
	pageSize: number,
};

/**
 * Requests that cover a run of pages in as few pages of a larger size as the source gives:
 * a page of the batch has to start where a page of the run does, so the size goes down to
 * a multiple of the page the first page of the run is aligned to. The last batch may reach
 * past the run.
 */
export function getPageBatches(firstPage: number, lastPage: number, pageSize: number, maxPageSize: number): PageBatch[]
{
	let factor = Math.max(1, Math.floor(maxPageSize / pageSize));
	while (factor > 1 && (firstPage - 1) % factor !== 0)
	{
		factor--;
	}

	const size = pageSize * factor;
	const batches: PageBatch[] = [];
	for (let offset = (firstPage - 1) * pageSize; offset < lastPage * pageSize; offset += size)
	{
		batches.push({ page: offset / size + 1, pageSize: size });
	}

	return batches;
}

/**
 * The rows of the list after a page has come: the count the source gave, or, for a page asked for without it,
 * the count known before, set right by what the page tells. The last page shows where the list ends; a page
 * with more after it makes the list at least one row longer than it reaches, so that there is a next page.
 * A source that tells neither has more after a full page.
 */
export function getTotalCount(page: GridPage, offset: number, pageSize: number, knownCount: number): number
{
	if (Type.isNumber(page.totalCount))
	{
		return page.totalCount;
	}

	const end = offset + page.rows.length;
	const hasMore = page.hasMore ?? page.rows.length >= pageSize;

	return hasMore ? Math.max(knownCount, end + 1) : end;
}

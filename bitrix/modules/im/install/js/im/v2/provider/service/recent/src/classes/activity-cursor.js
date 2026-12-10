import { RecentManager } from 'im.v2.lib.recent';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelRecentItem } from 'im.v2.model';

type ActivityCursorParams = {
	date: ?string,
	hasMorePages: boolean,
	pinnedIds: Set<string>,
};

// The cursor of a list and the conditions it holds under. The cursor is measured in activity dates - the scale
// the server sorts and cuts its pages by, and a row is measured by the date it stands in the list by.
export class ActivityCursor
{
	#date: ?Date;
	#hasMorePages: boolean;
	#pinnedIds: Set<string>;

	constructor(params: ActivityCursorParams)
	{
		const { date, hasMorePages, pinnedIds } = params;

		this.#date = Utils.date.cast(date, null);
		this.#hasMorePages = hasMorePages;
		this.#pinnedIds = pinnedIds;
	}

	getVisibleCollection(collection: ImModelRecentItem[]): ImModelRecentItem[]
	{
		return collection.filter((row: ImModelRecentItem) => !this.cuts(row));
	}

	cuts(row: ImModelRecentItem): boolean
	{
		if (!this.#isActive())
		{
			return false;
		}

		// Nothing but a fake date sorts a row below its activity date, and a row with one is kept anyway.
		if (row.lastActivityDate >= this.#date)
		{
			return false;
		}

		if (!this.#isSortedByActivity(row))
		{
			return false;
		}

		return RecentManager.getSortDate(row.dialogId) < this.#date;
	}

	// Before the first page there is no depth yet, and after the last one the whole list is delivered.
	#isActive(): boolean
	{
		return this.#date !== null && this.#hasMorePages;
	}

	// Pinned rows stand apart from the order by date, and a draft or a birthday greeting raises a row on the
	// client only - the cursor says nothing about such rows.
	#isSortedByActivity(row: ImModelRecentItem): boolean
	{
		if (!row.lastActivityDate)
		{
			return false;
		}

		if (this.#pinnedIds.has(row.dialogId))
		{
			return false;
		}

		return !RecentManager.hasFakeActivityDate(row.dialogId);
	}
}

import { FIRST_CLICK_DIRECTION, OrderDirection } from '../../const/picker';
import { type SortableTableField } from '../../const/types';
import { type OrderInput } from '../../infrastructure/service/file-picker/types';
import { useSessionStore } from '../../model/session/session';
import { type FeedDeps, reloadCurrentFeed } from '../open-folder/open-folder';

// Another column starts from its own first direction; the active column flips.
export function nextTableOrder(current: OrderInput, field: SortableTableField): OrderInput
{
	if (current.field !== field)
	{
		return { field, direction: FIRST_CLICK_DIRECTION[field] };
	}

	return {
		field,
		direction: current.direction === OrderDirection.Asc ? OrderDirection.Desc : OrderDirection.Asc,
	};
}

// A header click in the folder table: the new order is fixed in the session before the
// request and reloads the first page of the same feed, keeping the picked set. A failed
// reload does not roll the order back; the retry of the error screen asks for it again.
export function changeTableOrder(field: SortableTableField, deps: FeedDeps): Promise<void>
{
	const session = useSessionStore();
	if (!session.isSortAvailable)
	{
		return Promise.resolve();
	}

	session.setTableOrder(nextTableOrder(session.tableOrder, field));

	return reloadCurrentFeed(deps);
}

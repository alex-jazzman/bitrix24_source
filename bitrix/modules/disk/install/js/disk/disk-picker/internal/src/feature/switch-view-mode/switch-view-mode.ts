import { StageType } from '../../const/picker';
import { type ViewModeValue } from '../../const/types';
import { useSessionStore } from '../../model/session/session';
import { type FeedDeps, reloadCurrentFeed } from '../open-folder/open-folder';

// The view mode decides the order of a folder feed: the table keeps its own order, the list
// is always name ascending. A switch that changes the effective order of a folder without
// a search reloads its first page; any other switch is presentation only.
export function switchViewMode(mode: ViewModeValue, deps: FeedDeps): Promise<void>
{
	const session = useSessionStore();
	if (session.viewMode === mode)
	{
		return Promise.resolve();
	}

	const before = session.effectiveOrder;
	const previous = { field: before.field, direction: before.direction };
	session.setViewMode(mode);

	const after = session.effectiveOrder;
	const orderChanged = previous.field !== after.field || previous.direction !== after.direction;
	if (!orderChanged || session.stageType !== StageType.Folder || session.searchQuery !== '')
	{
		return Promise.resolve();
	}

	return reloadCurrentFeed(deps);
}

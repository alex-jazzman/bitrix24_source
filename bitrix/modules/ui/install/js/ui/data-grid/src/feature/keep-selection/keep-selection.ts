import { LoadOutcome, type LoadOutcomeValue } from '../../const/const';
import { type GridStore } from '../../model/grid/grid';

const SELECTION_ACTIONS: ReadonlySet<string> = new Set([
	'toggleRow',
	'selectRangeTo',
	'setPageSelected',
	'selectAll',
	'toggleGroupSelected',
	'deselectRows',
	'clearSelection',
]);

/**
 * Loads the rows anew and keeps the selection made on them: the rows and the groups the load brings again stay
 * checked, the rest are let go, and all the rows stay selected. The selection changed while the load runs is the one
 * kept. A load that fails leaves the rows as they were and lets go only the rows it took off the screen; one
 * overtaken leaves the selection to the load that took over.
 */
export async function loadKeepingSelection(
	grid: GridStore,
	load: () => Promise<LoadOutcomeValue>,
): Promise<LoadOutcomeValue>
{
	// A load of the groups forgets the groups selected whole along with the groups themselves.
	let groupKeys = [...grid.selectedGroupKeys];
	const stopFollowing = grid.$onAction(({ name, after }): void => {
		if (SELECTION_ACTIONS.has(name))
		{
			after((): void => {
				groupKeys = [...grid.selectedGroupKeys];
			});
		}
	});

	const outcome = await load().finally(stopFollowing);

	if (outcome !== LoadOutcome.Dropped)
	{
		grid.keepLoadedSelection(groupKeys);
	}

	return outcome;
}

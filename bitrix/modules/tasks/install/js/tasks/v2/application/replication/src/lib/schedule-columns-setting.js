import { Dom, Type } from 'main.core';

const WINDOW_CLASS = 'main-grid-settings-window';
const ITEM_CLASS = 'main-grid-settings-window-list-item';

// wire-id of a period-segment column - ReplicationProvider::periodColumnId()
const PERIOD_COLUMN_PREFIX = 'PERIOD_';

// the rule column carries the whole row and is restored by the server on every request
// ({@see ReplicationGrid::resolveVisibleColumnsIds()})
const RULE_COLUMN_ID = 'NAME';

/**
 * Hides the columns the section owns itself from the built-in column settings window of the
 * grid (main.ui.grid): the period segments and the rule column.
 *
 * The segment set is dynamic - one column per segment of the selected period (7 for a week,
 * 12 for a year) - and reads in that window as a bare list of dates. The whole graph is turned
 * on and off by the "Schedule graph" toggle of the control bar, the single control of that
 * state: the server rebuilds the segment columns from the toggle on every request, so an
 * item unchecked here would be silently restored. The rule column is restored the same way -
 * a section without it is a table of numbers with nothing to read them against.
 *
 * The items are only made invisible, not removed: the native "Apply" collects the ids of all
 * items, and a removed one would drop the columns out of the saved view behind the section's
 * back. While the graph is off the server declares no segment column at all, so the window has
 * only the rule column to hide.
 */
export class ScheduleColumnsSetting
{
	/**
	 * Call after every grid render: the settings window arrives in the grid HTML and is
	 * rebuilt together with it.
	 *
	 * @param {?HTMLElement} gridContainer
	 */
	static apply(gridContainer: ?HTMLElement): void
	{
		const settingsWindow = gridContainer?.querySelector(`.${WINDOW_CLASS}`);
		if (!Type.isDomNode(settingsWindow))
		{
			return;
		}

		settingsWindow.querySelectorAll(`.${ITEM_CLASS}`).forEach((item: HTMLElement) => {
			const columnId = item.dataset.name ?? '';
			if (columnId.startsWith(PERIOD_COLUMN_PREFIX) || columnId === RULE_COLUMN_ID)
			{
				Dom.style(item, 'display', 'none');
			}
		});
	}
}

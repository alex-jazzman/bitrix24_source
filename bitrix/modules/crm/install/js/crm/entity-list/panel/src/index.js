import { ExecuteRestartAutomation } from './event/handlers/batch-manager/execute-restart-automation';
import { createCallList, createCallListAndShowAlertOnErrors } from './event/handlers/call-list/internals/functions';
import { LoadEnumsAndEditSelected } from './event/handlers/load-enums-and-edit-selected';
import { Router, type SelectedIdsFilter } from './event/router';
import { dispose, init } from './init';

/**
 * @memberof BX.Crm.EntityList.Panel
 */
function loadEnumsGridEditData(grid: BX.Main.grid, entityTypeId: number, categoryId: ?number): Promise<void>
{
	return LoadEnumsAndEditSelected.loadEnums(grid, entityTypeId, categoryId);
}

/**
 * Filters the ids selected in the grid before a panel action gets them.
 * An action that has nothing left after the filter is not executed, the user is notified.
 * Null removes the filter.
 *
 * @memberof BX.Crm.EntityList.Panel
 */
function setSelectedIdsFilter(gridId: string, filter: ?SelectedIdsFilter): void
{
	Router.setSelectedIdsFilter(gridId, filter);
}

export {
	dispose,
	init,
	setSelectedIdsFilter,
	loadEnumsGridEditData,
	createCallList,
	createCallListAndShowAlertOnErrors,
	ExecuteRestartAutomation,
};

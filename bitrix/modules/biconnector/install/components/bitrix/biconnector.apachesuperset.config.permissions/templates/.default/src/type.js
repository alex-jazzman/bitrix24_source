import { GroupType, type User as user, type Scope as scope, type Dashboard as dashboard } from 'biconnector.dashboard-group';
import { type Table as table, type TableGroup as tableGroup } from 'biconnector.table-group';

// The values repeat the constants PermissionConfig::SECTION_* of the server: a row of the matrix is
// told from a row of another section by them, and the table of contents scrolls the screen by them.
export const SectionCode = Object.freeze({
	mainRights: 'SECTION_RIGHTS_MAIN',
	dashboardGroup: 'SECTION_RIGHTS_GROUP',
	tableGroup: 'SECTION_RIGHTS_TABLE_GROUP',
});

export type PermissionAppState = {
	groups: Group[],
	dashboards: Map<number, Dashboard>,
	newGroupPermissions: ?Object,
	tableGroups: TableGroup[],
	tables: Table[],
	newTableGroupPermissions: ?Object,
	newTableRowPermission: ?Object,
	tableRowIdsByCode: { [tableCode: string]: string[] },
	// values a role got for a table since the load or the save, by table code and role id
	changedTableValues: { [tableCode: string]: { [userGroupId: string]: string[] } },
	initialTableValues: { [tableCode: string]: { [userGroupId: string]: string[] } },
	appGuid: string,
	user: User,
	canManageRules: boolean,
};

export type Group = {
	id: string,
	name: string,
	type: GroupType.system | GroupType.custom,
	scopes: Scope[],
	dashboardIds: number[],
}

export type GroupForSave = {
	id: string,
	name: string,
	type: GroupType.system | GroupType.custom,
	scopes: Scope[],
	dashboards: Dashboard[],
}

export type Dashboard = dashboard;
export type Scope = scope;
export type User = user;
export type Table = table;
export type TableGroup = tableGroup;

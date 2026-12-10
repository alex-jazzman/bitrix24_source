import { BitrixVue } from 'ui.vue3';
import type { Dashboard, Group, PermissionAppState, Table, TableGroup } from './type';
import { SectionCode } from './type';
import { PermissionsApp } from './permissions-app';
import { Store } from './store';
import { collectTableRowIds, collectTableValues } from './table-row';

type initPermissionParams = {
	newGroupPermissions: Object,
	dashboardGroups: Group[],
	dashboards: Map<number, Dashboard>,
	newTableGroupPermissions: Object,
	newTableRowPermission: ?Object,
	tableGroups: TableGroup[],
	tables: Table[],
	accessRights: Array<{ sectionCode: string, rights: Array<{ id: string }> }>,
	userGroups: ?Array<Object>,
	canManageRowRules: boolean,
	appGuid: string,
}

export class Permissions
{
	static init(params: initPermissionParams)
	{
		const {
			newGroupPermissions,
			dashboardGroups,
			dashboards,
			newTableGroupPermissions,
			newTableRowPermission,
			tableGroups,
			tables,
			user,
			accessRights,
			userGroups,
			canManageRowRules,
			appGuid,
		} = params;
		const state: PermissionAppState = {
			groups: dashboardGroups,
			dashboards: new Map(Object.entries(dashboards).map(([key, value]) => [Number(key), value])),
			newGroupPermissions,
			tableGroups: tableGroups ?? [],
			tables: tables ?? [],
			newTableGroupPermissions,
			newTableRowPermission: newTableRowPermission ?? null,
			tableRowIdsByCode: collectTableRowIds(Permissions.getTableSectionRightIds(accessRights)),
			changedTableValues: {},
			initialTableValues: collectTableValues(userGroups),
			appGuid,
			user,
			canManageRules: canManageRowRules === true,
		};

		const permissionsApp = BitrixVue.createApp({
			name: 'BIConnectorRights',
			data()
			{
				return {};
			},
			components: {
				PermissionsApp,
			},
			computed: {
				componentName()
				{
					return PermissionsApp;
				},
			},
			template: `
				<PermissionsApp/>
			`,
		});

		const store = Store.buildStore(state, userGroups ?? []);
		permissionsApp.use(store);
		permissionsApp.mount('#bx-biconnector-role-main2');
	}

	static getTableSectionRightIds(accessRights: ?Array<Object>): string[]
	{
		const section = (accessRights ?? []).find((item) => item.sectionCode === SectionCode.tableGroup);

		return (section?.rights ?? []).map((right) => String(right.id));
	}
}

/* eslint-disable no-param-reassign */
import { createStore } from 'ui.vue3.vuex';
import type { Group, GroupForSave, Dashboard, Scope, PermissionAppState, TableGroup, Table, User } from './type';
import { SectionCode } from './type';
import type { Group as PopupGroup } from 'biconnector.dashboard-group';
import { EventEmitter } from 'main.core.events';
import { Runtime } from 'main.core';
import { CellRulesMirror } from './cell-rules';
import { GroupValuesMirror } from './group-values';
import { collectTableRowIds } from './table-row';

export class Store
{
	static initialGroups: Group[];
	static initialDashboards: Map<number, Dashboard>;
	static initialTableGroups: TableGroup[];
	// Kept out of the reactive state: the mirror is plain bookkeeping of the rules, nothing is rendered from it.
	static cellRules: CellRulesMirror;
	// Kept out of the reactive state for the same reason: the values of the rows of the groups for the popup.
	static groupValues: GroupValuesMirror;
	static initialTableRowIdsByCode: { [tableCode: string]: string[] };

	// eslint-disable-next-line max-lines-per-function
	/**
	 * @param defaultValues
	 * @param userGroups The roles as the template passes them: only the mirrors read them, so they stay out of the
	 *     reactive state.
	 */
	static buildStore(defaultValues: PermissionAppState, userGroups: Array<Object> = [])
	{
		Store.initialGroups = Runtime.clone(defaultValues.groups);
		Store.initialDashboards = Runtime.clone(defaultValues.dashboards);
		Store.initialTableGroups = Runtime.clone(defaultValues.tableGroups);
		Store.cellRules = new CellRulesMirror();
		Store.cellRules.loadSaved(userGroups);
		Store.cellRules.resetToSaved();
		Store.groupValues = new GroupValuesMirror();
		Store.groupValues.loadSaved(userGroups);
		Store.groupValues.resetToSaved();
		Store.initialTableRowIdsByCode = Runtime.clone(defaultValues.tableRowIdsByCode);

		return createStore({
			state(): PermissionAppState
			{
				return defaultValues;
			},
			mutations: {
				addGroup(state: PermissionAppState, group: Group): void
				{
					state.groups.push(group);
				},
				updateGroup(
					state: PermissionAppState,
					data: { group: PopupGroup, dashboards: Map<number, Dashboard> },
				): void
				{
					const updatedGroup = data.group;
					const updatedDashboards = data.dashboards;
					const groupIndex = state.groups.findIndex((item: Group) => item.id === updatedGroup.id);
					if (groupIndex < 0)
					{
						return;
					}

					const group: Group = state.groups[groupIndex];

					group.name = updatedGroup.name;
					group.scopes = updatedGroup.scopes;
					group.dashboardIds = updatedGroup.dashboardIds;
					state.dashboards = updatedDashboards;

					Store.checkModifiedGroups(state.groups, state.dashboards, state.appGuid);
				},
				updateGroupId(
					state: PermissionAppState,
					data: { oldId: string, newId: string },
				): void
				{
					const group: Group = state.groups.find((item: Group) => item.id === data.oldId);
					if (group)
					{
						group.id = data.newId;
					}
				},
				deleteGroup(state: PermissionAppState, groupId: string): void
				{
					state.groups = state.groups.filter((group: Group) => group.id !== groupId);
				},
				addTableGroup(state: PermissionAppState, group: TableGroup): void
				{
					state.tableGroups.push(group);
				},
				updateTableGroup(state: PermissionAppState, updatedGroup: TableGroup): void
				{
					const group: ?TableGroup = state.tableGroups.find((item: TableGroup) => item.id === updatedGroup.id);
					if (!group)
					{
						return;
					}

					group.name = updatedGroup.name;
					group.tableCodes = [...updatedGroup.tableCodes];

					Store.checkModifiedTableGroups(state.tableGroups, state.appGuid);
				},
				updateTableGroupId(
					state: PermissionAppState,
					data: { oldId: string, newId: string },
				): void
				{
					const group: ?TableGroup = state.tableGroups.find((item: TableGroup) => item.id === data.oldId);
					if (group)
					{
						group.id = data.newId;
					}
				},
				deleteTableGroup(state: PermissionAppState, groupId: string): void
				{
					state.tableGroups = state.tableGroups.filter((group: TableGroup) => group.id !== groupId);
				},
				resetState(state: PermissionAppState): void
				{
					state.groups = Store.initialGroups;
					state.dashboards = Store.initialDashboards;
					state.tableGroups = Runtime.clone(Store.initialTableGroups);
					// the widget puts back the rows of the load on a reset, the rows built after it go away
					state.tableRowIdsByCode = Runtime.clone(Store.initialTableRowIdsByCode);
					state.changedTableValues = {};
				},
				setTableRowIds(state: PermissionAppState, tableRowIdsByCode: { [tableCode: string]: string[] }): void
				{
					state.tableRowIdsByCode = tableRowIdsByCode;
				},
				setGroupTableRowIds(state: PermissionAppState, { groupRightId, rowIds }): void
				{
					const prefix = `${groupRightId}:`;
					const result = {};
					for (const [tableCode, ids] of Object.entries(state.tableRowIdsByCode))
					{
						const kept = ids.filter((id) => !id.startsWith(prefix));
						if (kept.length > 0)
						{
							result[tableCode] = kept;
						}
					}

					for (const [tableCode, ids] of Object.entries(collectTableRowIds(rowIds)))
					{
						result[tableCode] = [...(result[tableCode] ?? []), ...ids];
					}

					state.tableRowIdsByCode = result;
				},
				setStateAsInitial(state: PermissionAppState): void
				{
					Store.initialGroups = state.groups;
					Store.initialDashboards = state.dashboards;
					Store.initialTableGroups = Runtime.clone(state.tableGroups);
					Store.initialTableRowIdsByCode = Runtime.clone(state.tableRowIdsByCode);
					state.changedTableValues = {};
				},
				setInitialTableValues(
					state: PermissionAppState,
					initialTableValues: { [tableCode: string]: { [userGroupId: string]: string[] } },
				): void
				{
					state.initialTableValues = initialTableValues;
				},
				rememberTableValues(state: PermissionAppState, { tableCode, userGroupId, values }): void
				{
					state.changedTableValues = {
						...state.changedTableValues,
						[tableCode]: { ...state.changedTableValues[tableCode], [String(userGroupId)]: [...values] },
					};
				},
				/**
				 * The widget copies the values of a role without onValueChange: the copy is given the values of the tables
				 * of its source, changed or stored, as its own changes, so a row built later for a table brings them back.
				 */
				copyTableValues(state: PermissionAppState, { sourceUserGroupId, userGroupId }): void
				{
					const sourceId = String(sourceUserGroupId);
					const copyId = String(userGroupId);
					const result = { ...state.changedTableValues };
					const tableCodes = new Set([
						...Object.keys(state.initialTableValues ?? {}),
						...Object.keys(state.changedTableValues),
					]);
					for (const tableCode of tableCodes)
					{
						const values = state.changedTableValues[tableCode]?.[sourceId]
							?? state.initialTableValues?.[tableCode]?.[sourceId]
						;
						if (values)
						{
							result[tableCode] = { ...result[tableCode], [copyId]: [...values] };
						}
					}

					state.changedTableValues = result;
				},
			},
			getters: {
				user(state: PermissionAppState): User
				{
					return state.user;
				},
				canManageRules(state: PermissionAppState): boolean
				{
					return state.canManageRules;
				},
				cellRules(): CellRulesMirror
				{
					return Store.cellRules;
				},
				groupValues(): GroupValuesMirror
				{
					return Store.groupValues;
				},
				tableRowIdsByCode(state: PermissionAppState): { [tableCode: string]: string[] }
				{
					return state.tableRowIdsByCode;
				},
				changedTableValues(state: PermissionAppState): { [tableCode: string]: { [userGroupId: string]: string[] } }
				{
					return state.changedTableValues;
				},
				initialTableValues(state: PermissionAppState): { [tableCode: string]: { [userGroupId: string]: string[] } }
				{
					return state.initialTableValues;
				},
				newGroupPermissions(state: PermissionAppState): Object
				{
					return state.newGroupPermissions;
				},
				groups(state: PermissionAppState): Group[]
				{
					return state.groups;
				},
				group(state: PermissionAppState): (number) => ?Group
				{
					return (groupId) => {
						const group: Group = Runtime.clone(state.groups.find((item: Group) => item.id === groupId));
						if (!group)
						{
							return null;
						}

						return group;
					};
				},
				groupForSave(state: PermissionAppState): (number) => ?GroupForSave
				{
					return (groupId) => {
						const group = Runtime.clone(state.groups.find((item: Group) => item.id === groupId));
						if (!group)
						{
							return null;
						}
						group.dashboards = [];
						for (const dashboardId: number of group.dashboardIds)
						{
							group.dashboards.push(state.dashboards.get(dashboardId));
						}
						delete group.dashboardIds;

						return group;
					};
				},
				dashboards(state: PermissionAppState): Map<number, Dashboard>
				{
					return state.dashboards;
				},
				dashboardScopes(state: PermissionAppState): (number) => Scope[]
				{
					return (dashboardId): Scope[] => state.dashboards.get(dashboardId)?.scopes ?? null;
				},
				appGuid(state: PermissionAppState): string
				{
					return state.appGuid;
				},
				newTableGroupPermissions(state: PermissionAppState): Object
				{
					return state.newTableGroupPermissions;
				},
				newTableRowPermission(state: PermissionAppState): ?Object
				{
					return state.newTableRowPermission;
				},
				tableGroups(state: PermissionAppState): TableGroup[]
				{
					return state.tableGroups;
				},
				tables(state: PermissionAppState): Table[]
				{
					return state.tables;
				},
				tableGroup(state: PermissionAppState): (string) => ?TableGroup
				{
					return (groupId) => {
						const group: ?TableGroup = state.tableGroups.find((item: TableGroup) => item.id === groupId);

						return group ? Runtime.clone(group) : null;
					};
				},
				tableGroupForSave(state: PermissionAppState): (string) => ?TableGroup
				{
					return (groupId) => {
						const group: ?TableGroup = state.tableGroups.find((item: TableGroup) => item.id === groupId);
						if (!group)
						{
							return null;
						}

						return {
							id: group.id,
							name: group.name,
							type: group.type,
							tableCodes: Runtime.clone(group.tableCodes),
						};
					};
				},
			},
		});
	}

	static checkModifiedGroups(currentGroups: Group[], currentDashboards: Dashboard[], appGuid: string)
	{
		const modifiedGroupIds = new Set();
		for (const currentGroup: Group of currentGroups)
		{
			const initialGroup = Store.initialGroups.find((item: Group) => item.id === currentGroup.id);
			if (!initialGroup)
			{
				modifiedGroupIds.add(currentGroup.id);

				continue;
			}

			if (currentGroup.name !== initialGroup.name)
			{
				modifiedGroupIds.add(currentGroup.id);

				continue;
			}

			if (initialGroup.dashboardIds.length !== currentGroup.dashboardIds.length)
			{
				modifiedGroupIds.add(currentGroup.id);

				continue;
			}

			if (!Store.areSetsEqual(
				new Set(initialGroup.scopes.map((scope: Scope) => scope.code)),
				new Set(currentGroup.scopes.map((scope: Scope) => scope.code)),
			))
			{
				modifiedGroupIds.add(currentGroup.id);
			}
		}

		const modifiedDashboardIds = new Set();
		for (const currentDashboard: Dashboard of currentDashboards.values())
		{
			const initialDashboard = Store.initialDashboards.get(currentDashboard.id);
			if (!initialDashboard)
			{
				modifiedDashboardIds.add(currentDashboard.id);

				continue;
			}

			if (!Store.areSetsEqual(
				new Set(initialDashboard.scopes.map((scope: Scope) => scope.code)),
				new Set(currentDashboard.scopes.map((scope: Scope) => scope.code)),
			))
			{
				modifiedDashboardIds.add(currentDashboard.id);
			}
		}

		for (const group: Group of currentGroups)
		{
			let hasModifiedDashboards = false;
			for (const dashboardId: number of group.dashboardIds)
			{
				hasModifiedDashboards = hasModifiedDashboards || modifiedDashboardIds.has(dashboardId);
			}

			EventEmitter.emit('BX.UI.AccessRights.V2:markRightAsModified', {
				guid: appGuid,
				sectionCode: SectionCode.dashboardGroup,
				rightId: group.id,
				isModified: modifiedGroupIds.has(group.id) || hasModifiedDashboards,
			});
		}
	}

	static checkModifiedTableGroups(currentGroups: TableGroup[], appGuid: string): void
	{
		for (const currentGroup: TableGroup of currentGroups)
		{
			const initialGroup = Store.initialTableGroups.find((item: TableGroup) => item.id === currentGroup.id);
			const isModified = !initialGroup
				|| initialGroup.name !== currentGroup.name
				|| !Store.areSetsEqual(new Set(initialGroup.tableCodes), new Set(currentGroup.tableCodes))
			;

			EventEmitter.emit('BX.UI.AccessRights.V2:markRightAsModified', {
				guid: appGuid,
				sectionCode: SectionCode.tableGroup,
				rightId: currentGroup.id,
				isModified,
			});
		}
	}

	static areSetsEqual(setA: Set, setB: Set): boolean
	{
		if (setA.size !== setB.size)
		{
			return false;
		}

		for (const item of setA)
		{
			if (!setB.has(item))
			{
				return false;
			}
		}

		return true;
	}
}

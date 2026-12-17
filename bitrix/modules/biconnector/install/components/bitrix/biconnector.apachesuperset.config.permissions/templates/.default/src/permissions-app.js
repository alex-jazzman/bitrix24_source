import { Loc, Runtime } from 'main.core';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { EventEmitter, BaseEvent } from 'main.core.events';
import { DashboardGroup, type Group, type Dashboard, GroupType } from 'biconnector.dashboard-group';
import { TableGroupPopup, type TableGroup, TableGroupType } from 'biconnector.table-group';
import { PermissionsAnalytics, PermissionsAnalyticsSource } from 'biconnector.apache-superset-analytics';
import {
	NO_ACCESS_VALUE,
	TableAccessPopup,
	fromValues,
	parseRuleValue,
	toRuleValue,
	toValues,
} from 'biconnector.table-access-popup';
import { SectionCode } from './type';
import {
	INHERIT_VALUE,
	buildTableRows,
	collectTableRowIds,
	collectTableValues,
	isGroupRowId,
	isTableRowId,
	parseTableRowId,
} from './table-row';
import { CellRulesMirror } from './cell-rules';
import { type GroupValuesMirror } from './group-values';
import { getRowValues } from './role-rows';

// The recognizer repeats the server one (/^T(0|[1-9]\d*)$/D) and adds the new_T<N> placeholder of an unsaved row.
const TABLE_RIGHT_ID_PATTERN = /^(new_)?T(0|[1-9]\d*)$/;
const NEW_TABLE_RIGHT_ID_PREFIX = 'new_T';
const SET_GROUP_ROWS_EVENT = 'BX.UI.AccessRights.V2:setGroupRows';
// Tables of a role whose rows are being synchronized: the changes the copies report back are not repeated again.
const syncingTableCells: Set<string> = new Set();

// The widget copies a role without onValueChange: the copy of the role is told by this event alone.
const USER_GROUP_COPY_EVENT = 'BX.UI.AccessRights.V2:onUserGroupCopy';
// The item «all roles» of the menu of a row whose cells the module edits: the widget hands the row over.
const ROW_VALUE_CLICK_EVENT = 'BX.UI.AccessRights.V2:onRowValueClick';

export const PermissionsApp: BitrixVueComponentProps = {
	props: {},
	mounted(): void
	{
		EventEmitter.subscribe('BX.UI.AccessRights.V2:onSectionHeaderClick', this.handleOnSectionHeaderClick);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:onRightClick', this.handleOnRightClick);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:onRightDelete', this.handleOnRightDelete);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:additionalRightData', this.getRightDataForSave);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:afterSave', this.afterSaveRights);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:onResetState', this.handleResetState);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:onValueChange', this.handleValueChange);
		EventEmitter.subscribe('BX.UI.AccessRights.V2:onValueClick', this.handleValueClick);
		EventEmitter.subscribe(ROW_VALUE_CLICK_EVENT, this.handleRowValueClick);
		EventEmitter.subscribe(USER_GROUP_COPY_EVENT, this.handleUserGroupCopy);
		EventEmitter.subscribe('BIConnector.GroupPopup:onGroupUpdated', this.handleGroupChange);
		EventEmitter.subscribe('BIConnector.GroupPopup:onPopupClose', this.handleGroupPopupClose);
		EventEmitter.subscribe('BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide', this.handleDashboardScopeSelectorClose);
		EventEmitter.subscribe('BIConnector.GroupPopup.ScopeSelector:onDialogHide', this.handleScopeSelectorClose);
		EventEmitter.subscribe('BIConnector.GroupPopup.DashboardSelector:onDialogHide', this.handleDashboardListEdit);
		EventEmitter.subscribe('BIConnector.GroupPopup.DashboardList:onDashboardRemove', this.handleDashboardListEdit);
		EventEmitter.subscribe('BIConnector.TableGroupPopup:onGroupUpdated', this.handleTableGroupChange);
		EventEmitter.subscribe('BIConnector.TableGroupPopup:onPopupClose', this.handleTableGroupChange);
	},
	beforeUnmount(): void
	{
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onSectionHeaderClick', this.handleOnSectionHeaderClick);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onRightClick', this.handleOnRightClick);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onRightDelete', this.handleOnRightDelete);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:additionalRightData', this.getRightDataForSave);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:afterSave', this.afterSaveRights);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onResetState', this.handleResetState);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onValueChange', this.handleValueChange);
		EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onValueClick', this.handleValueClick);
		EventEmitter.unsubscribe(ROW_VALUE_CLICK_EVENT, this.handleRowValueClick);
		EventEmitter.unsubscribe(USER_GROUP_COPY_EVENT, this.handleUserGroupCopy);
		EventEmitter.unsubscribe('BIConnector.GroupPopup:onGroupUpdated', this.handleGroupChange);
		EventEmitter.unsubscribe('BIConnector.GroupPopup:onPopupClose', this.handleGroupPopupClose);
		EventEmitter.unsubscribe('BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide', this.handleDashboardScopeSelectorClose);
		EventEmitter.unsubscribe('BIConnector.GroupPopup.ScopeSelector:onDialogHide', this.handleScopeSelectorClose);
		EventEmitter.unsubscribe('BIConnector.GroupPopup.DashboardSelector:onDialogHide', this.handleDashboardListEdit);
		EventEmitter.unsubscribe('BIConnector.GroupPopup.DashboardList:onDashboardRemove', this.handleDashboardListEdit);
		EventEmitter.unsubscribe('BIConnector.TableGroupPopup:onGroupUpdated', this.handleTableGroupChange);
		EventEmitter.unsubscribe('BIConnector.TableGroupPopup:onPopupClose', this.handleTableGroupChange);
	},
	computed: {},
	methods: {
		handleDashboardScopeSelectorClose(event: BaseEvent): void
		{
			if (!event.getData()?.isScopeListEdited)
			{
				return;
			}

			PermissionsAnalytics.sendGroupDashboardScopeEditAnalytics(
				PermissionsAnalyticsSource.permissionsSlider,
			);
		},
		handleDashboardListEdit(event: BaseEvent): void
		{
			if (!event.getData()?.isDashboardListEdited)
			{
				return;
			}

			PermissionsAnalytics.sendGroupDashboardEditAnalytics(
				PermissionsAnalyticsSource.permissionsSlider,
			);
		},
		handleScopeSelectorClose(event: BaseEvent): void
		{
			if (!event.getData()?.isScopeListEdited)
			{
				return;
			}

			PermissionsAnalytics.sendGroupScopeEditAnalytics(
				PermissionsAnalyticsSource.permissionsSlider,
			);
		},
		handleGroupPopupClose(event: BaseEvent): void
		{
			const eventData = event.getData();
			const group = eventData?.group;
			const isTitleEdited = eventData?.isTitleEdited;
			const isDashboardListEdited = eventData?.isDashboardListEdited;
			const isScopeListEdited = eventData?.isScopeListEdited;

			if (!group || (!isTitleEdited && !isDashboardListEdited && !isScopeListEdited))
			{
				return;
			}

			PermissionsAnalytics.sendGroupActionAnalytics(
				PermissionsAnalyticsSource.permissionsSlider,
				false,
				isDashboardListEdited,
				isScopeListEdited,
			);
		},
		isTableRightId(rightId: string): boolean
		{
			return TABLE_RIGHT_ID_PATTERN.test(String(rightId));
		},
		openTableGroupPopup(groupId: string): void
		{
			TableGroupPopup.open({
				groupId,
				groups: Runtime.clone(this.$store.getters.tableGroups),
				tables: Runtime.clone(this.$store.getters.tables),
			});
		},
		addTableGroupRight(existingRightIds: Set<string>): void
		{
			// a placeholder is not given twice while the screen lives: the widget keeps the rows of a removed group
			let groupIndex: number = this.nextTableGroupIndex ?? 0;
			while (existingRightIds.has(`${NEW_TABLE_RIGHT_ID_PREFIX}${groupIndex}`))
			{
				groupIndex++;
			}
			this.nextTableGroupIndex = groupIndex + 1;

			const right = { ...this.$store.getters.newTableGroupPermissions };
			right.id = `${NEW_TABLE_RIGHT_ID_PREFIX}${groupIndex}`;
			const group: TableGroup = {
				id: right.id,
				name: Loc.getMessage('BI_TABLE_GROUP_NAME_NEW'),
				type: TableGroupType.custom,
				tableCodes: [],
			};
			this.$store.commit('addTableGroup', group);
			// the widget shows the new row with its empty value to every role and tells nobody of it
			this.$store.getters.groupValues?.setDefault(
				right.id,
				getRowValues({ value: right.defaultValue ?? right.emptyValue }),
			);
			EventEmitter.emit('BX.UI.AccessRights.V2:addRight', {
				guid: this.$store.getters.appGuid,
				sectionCode: SectionCode.tableGroup,
				right,
			});
			this.openTableGroupPopup(group.id);
		},
		handleOnSectionHeaderClick(event: BaseEvent): void
		{
			const eventData = event.getData();
			if (eventData.section?.sectionCode === SectionCode.tableGroup)
			{
				this.addTableGroupRight(new Set(eventData.section.rights.keys()));

				return;
			}

			PermissionsAnalytics.sendClickGroupActionAnalytics(
				PermissionsAnalyticsSource.permissionsSlider,
				true,
			);

			if (eventData.section?.sectionCode === SectionCode.dashboardGroup)
			{
				const rightCodes = new Set(eventData.section.rights.keys());
				let groupIndex = 0;
				while (rightCodes.has(`new_G${groupIndex}`))
				{
					groupIndex++;
				}
				const newGroupCode = `new_G${groupIndex}`;
				const right = { ...this.$store.getters.newGroupPermissions };
				right.id = newGroupCode;
				const group: Group = {
					id: right.id,
					name: this.$Bitrix.Loc.getMessage('BI_GROUP_NEW_TITLE'),
					type: GroupType.custom,
					dashboardIds: [],
					scopes: [],
				};
				this.$store.commit('addGroup', group);
				EventEmitter.emit('BX.UI.AccessRights.V2:addRight', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.dashboardGroup,
					right,
				});
				this.right = right;
				DashboardGroup.open({
					groupId: Runtime.clone(right.id),
					groups: Runtime.clone(this.$store.getters.groups),
					dashboards: Runtime.clone(this.$store.getters.dashboards),
					saveEnabled: false,
					user: this.$store.getters.user,
				});
			}
		},
		handleOnRightClick(event: BaseEvent): void
		{
			const eventData = event.getData();
			if (eventData.right && this.isTableRightId(eventData.right.id))
			{
				this.openTableGroupPopup(eventData.right.id);

				return;
			}

			PermissionsAnalytics.sendClickGroupActionAnalytics(
				PermissionsAnalyticsSource.permissionsSlider,
				false,
			);

			if (eventData.right)
			{
				/** @type AccessRightItem */
				this.right = eventData.right;
				const rightId = eventData.right.id;
				DashboardGroup.open({
					groupId: Runtime.clone(rightId),
					groups: Runtime.clone(this.$store.getters.groups),
					dashboards: Runtime.clone(this.$store.getters.dashboards),
					saveEnabled: false,
					user: this.$store.getters.user,
				});
			}
		},
		handleOnRightDelete(event: BaseEvent): void
		{
			const eventData = event.getData();
			if (eventData.right && this.isTableRightId(eventData.right.id))
			{
				this.$store.commit('deleteTableGroup', eventData.right.id);
				this.hideRowsOfNewGroup(String(eventData.right.id));

				return;
			}

			PermissionsAnalytics.sendGroupDeleteAnalytics(PermissionsAnalyticsSource.permissionsSlider);

			if (eventData.right)
			{
				this.$store.commit('deleteGroup', eventData.right.id);
			}
		},
		/**
		 * The widget takes away only the row of a deleted group, the rows of its tables stay on the screen without
		 * it. The widget has no event to delete a row, so the rows of a group drawn before the save are drawn again
		 * under the gone group: such a row is collapsed. The save takes no row of a group it does not create, and
		 * the template forgets them. The rows of a stored group are sent with the save and are left as they are.
		 */
		hideRowsOfNewGroup(groupRightId: string): void
		{
			if (!groupRightId.startsWith(NEW_TABLE_RIGHT_ID_PREFIX))
			{
				return;
			}

			this.$store.getters.groupValues?.deleteGroup(groupRightId);

			const pattern: ?Object = this.$store.getters.newTableRowPermission;
			const prefix = `${groupRightId}:`;
			const rowIds: string[] = Object.values(this.$store.getters.tableRowIdsByCode ?? {})
				.flat()
				.map(String)
				.filter((rowId: string) => rowId.startsWith(prefix))
			;
			if (!pattern || rowIds.length === 0)
			{
				return;
			}

			const tableTitles = {};
			for (const table of this.$store.getters.tables ?? [])
			{
				tableTitles[table.code] = table.name;
			}

			const tableCodes: string[] = rowIds
				.map((rowId: string) => parseTableRowId(rowId)?.tableCode)
				.filter(Boolean)
			;
			for (const row of buildTableRows(pattern, groupRightId, tableCodes, tableTitles))
			{
				EventEmitter.emit('BX.UI.AccessRights.V2:addRight', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.tableGroup,
					right: row,
				});
			}
			this.$store.commit('setGroupTableRowIds', { groupRightId, rowIds: [] });
		},
		handleGroupChange(event: BaseEvent): void
		{
			const group: Group = event.getData()?.group;
			const dashboards: Map<number, Dashboard> = event.getData()?.dashboards;
			if (!group && !dashboards)
			{
				return;
			}

			/** @type AccessRightItem */
			const right = this.right;
			if (right)
			{
				this.$store.commit('updateGroup', { group, dashboards });
				EventEmitter.emit('BX.UI.AccessRights.V2:updateRightTitle', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.dashboardGroup,
					rightId: right.id,
					rightTitle: group.name,
				});
				EventEmitter.emit('BX.UI.AccessRights.V2:updateRightSubtitle', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.dashboardGroup,
					rightId: right.id,
					rightSubtitle: Loc.getMessagePlural('BI_GROUP_SUBTITLE', group.dashboardIds.length, {
						'#COUNT#': group.dashboardIds.length,
					}),
				});
			}
		},
		handleTableGroupChange(event: BaseEvent): void
		{
			const group: TableGroup = event.getData()?.group;
			if (!group)
			{
				return;
			}

			this.$store.commit('updateTableGroup', group);
			EventEmitter.emit('BX.UI.AccessRights.V2:updateRightTitle', {
				guid: this.$store.getters.appGuid,
				sectionCode: SectionCode.tableGroup,
				rightId: group.id,
				rightTitle: group.name,
			});
			EventEmitter.emit('BX.UI.AccessRights.V2:updateRightSubtitle', {
				guid: this.$store.getters.appGuid,
				sectionCode: SectionCode.tableGroup,
				rightId: group.id,
				rightSubtitle: Loc.getMessagePlural('BI_TABLE_GROUP_SUBTITLE', group.tableCodes.length, {
					'#COUNT#': group.tableCodes.length,
				}),
			});
			this.replaceTableRows(group);
		},
		/**
		 * Puts the rows of the tables of a group in line with its composition before the save, a group drawn on
		 * the screen included. A row of a table new to the group takes the value the table already has in the other
		 * groups, or follows the group. Without the event of the widget the rows come only with the answer of the save.
		 */
		replaceTableRows(group: TableGroup): void
		{
			const pattern: ?Object = this.$store.getters.newTableRowPermission;
			if (
				!pattern
				|| !isGroupRowId(group.id)
				|| EventEmitter.getListeners(SET_GROUP_ROWS_EVENT).size === 0
			)
			{
				return;
			}

			const tableTitles = {};
			for (const table of this.$store.getters.tables)
			{
				tableTitles[table.code] = table.name;
			}

			const rows = buildTableRows(pattern, group.id, group.tableCodes ?? [], tableTitles);
			const rowIdsByCode = this.$store.getters.tableRowIdsByCode ?? {};
			const prefix = `${group.id}:`;
			const valuesFrom = {};
			const rowsWithoutSource: string[] = [];
			for (const row of rows)
			{
				const otherRowIds: string[] = rowIdsByCode[row.subtitle] ?? [];
				if (otherRowIds.includes(row.id))
				{
					continue;
				}

				const sourceRowId: ?string = otherRowIds.find((rowId) => !rowId.startsWith(prefix));
				if (sourceRowId)
				{
					valuesFrom[row.id] = sourceRowId;
				}
				else
				{
					rowsWithoutSource.push(row.id);
				}
			}

			EventEmitter.emit(SET_GROUP_ROWS_EVENT, {
				guid: this.$store.getters.appGuid,
				sectionCode: SectionCode.tableGroup,
				groupId: group.id,
				rows,
				valuesFrom,
			});
			this.$store.commit('setGroupTableRowIds', { groupRightId: group.id, rowIds: rows.map((row) => row.id) });
			this.restoreChangedTableValues(rowsWithoutSource);
		},
		/**
		 * A table that had no row left on the screen loses the values its row held: a change made before, or else
		 * the value of the last load or save, is put back into the new row of the table, the way valuesFrom does it
		 * for a table shown in another group.
		 */
		restoreChangedTableValues(rowIds: string[]): void
		{
			const changedValues = this.$store.getters.changedTableValues ?? {};
			const initialValues = this.$store.getters.initialTableValues ?? {};
			for (const rowId of rowIds)
			{
				const tableCode = parseTableRowId(rowId)?.tableCode;
				const tableValues = { ...initialValues[tableCode], ...changedValues[tableCode] };
				for (const [userGroupId, values] of Object.entries(tableValues))
				{
					EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
						guid: this.$store.getters.appGuid,
						sectionCode: SectionCode.tableGroup,
						userGroupId,
						rightId: rowId,
						values: new Set(values),
					});
				}
			}
		},
		getRightDataForSave(event: BaseEvent): BaseEvent
		{
			const eventData = event.getData();
			if (eventData.right)
			{
				const rightId = eventData.right.id;
				const group = this.isTableRightId(rightId)
					? this.$store.getters.tableGroupForSave(rightId)
					: this.$store.getters.groupForSave(rightId)
				;
				if (group)
				{
					eventData.additionalRightData = { group };
					event.setCompatData(eventData);
				}
			}

			return event;
		},
		remapSavedGroupIds(
			accessRights: Map,
			sectionCode: string,
			groups: Group[] | TableGroup[],
			updateIdMutation: string,
		): void
		{
			// rows of tables are not groups: a table titled as a new group must not be taken for it
			const savedRights: [] = [...accessRights.get(sectionCode)?.rights?.values() ?? []]
				.filter((right) => !isTableRowId(right.id))
			;
			const savedRightIds = new Set(savedRights.map((item) => item.id));
			const groupIds = new Set(groups.map((group) => group.id));

			const newGroupsBeforeSave = groups.filter((group) => !savedRightIds.has(group.id));
			const newGroupsAfterSave = savedRights.filter((right) => !groupIds.has(right.id));

			if (newGroupsBeforeSave.length === 0 || newGroupsAfterSave.length === 0)
			{
				return;
			}

			for (const newGroupBeforeSave of newGroupsBeforeSave)
			{
				const possibleNewIds = newGroupsAfterSave
					.filter((item) => item.title === newGroupBeforeSave.name)
					.map((item) => item.id)
				;
				if (possibleNewIds.length === 1)
				{
					this.$store.commit(updateIdMutation, { oldId: newGroupBeforeSave.id, newId: possibleNewIds[0] });
				}
				else
				{
					window.location.reload();
				}
			}
		},
		afterSaveRights(event: BaseEvent): void
		{
			const eventData = event.getData();
			const accessRights: ?Map = eventData.accessRights;
			if (eventData.userGroups)
			{
				// the roles of the answer are the stored values, a table moved before the next save starts from them
				this.$store.commit('setInitialTableValues', collectTableValues(eventData.userGroups));
			}

			if (accessRights)
			{
				this.remapSavedGroupIds(
					accessRights,
					SectionCode.dashboardGroup,
					this.$store.getters.groups,
					'updateGroupId',
				);
				this.remapSavedGroupIds(
					accessRights,
					SectionCode.tableGroup,
					this.$store.getters.tableGroups,
					'updateTableGroupId',
				);
				if (accessRights.has(SectionCode.tableGroup))
				{
					// the composition of the groups may have changed with the save, and with it the rows of tables
					this.$store.commit(
						'setTableRowIds',
						collectTableRowIds(accessRights.get(SectionCode.tableGroup).rights?.keys() ?? []),
					);
				}

				this.$store.commit('setStateAsInitial');
			}

			if (eventData.userGroups)
			{
				// the widget resets the screen right after, and the reset takes the current rules from these
				this.$store.getters.cellRules?.loadSaved(eventData.userGroups);
				this.$store.getters.groupValues?.loadSaved(eventData.userGroups);
			}

			if (parent?.BX)
			{
				parent.BX.Event.EventEmitter.emit('BIConnector.AccessRights:onRightsSaved');
			}
		},
		/**
		 * A table has one value for a role whatever group it is shown in, so a change of one row of the table
		 * is repeated in its rows under the other groups. The widget reports the change of every copy synchronously,
		 * so the copies are skipped while the first change is being repeated.
		 */
		handleValueChange(event: BaseEvent): void
		{
			const { guid, sectionCode, userGroupId, rightId, values } = event.getData() ?? {};
			if (guid !== this.$store.getters.appGuid || sectionCode !== SectionCode.tableGroup)
			{
				return;
			}

			if (isGroupRowId(rightId))
			{
				this.$store.getters.groupValues?.set(userGroupId, rightId, values ?? []);

				return;
			}

			const tableRow = parseTableRowId(rightId);
			if (!tableRow)
			{
				return;
			}

			const cellKey = JSON.stringify([guid, String(userGroupId), tableRow.tableCode]);
			if (syncingTableCells.has(cellKey))
			{
				return;
			}

			if (this.restoreCellRules(event.getData(), tableRow.tableCode))
			{
				// the restored value comes back by its own onValueChange and is repeated in the other rows then
				return;
			}

			this.$store.commit('rememberTableValues', { tableCode: tableRow.tableCode, userGroupId, values: [...values] });

			const rowIds: string[] = this.$store.getters.tableRowIdsByCode?.[tableRow.tableCode] ?? [];
			syncingTableCells.add(cellKey);
			try
			{
				for (const rowId of rowIds)
				{
					if (rowId === String(rightId))
					{
						continue;
					}

					EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
						guid,
						sectionCode,
						userGroupId,
						rightId: rowId,
						values: new Set(values),
					});
				}
			}
			finally
			{
				syncingTableCells.delete(cellKey);
			}
		},
		/**
		 * A copy of a role has the values of its source in the widget: the mirrors give it the rules of the cells and
		 * the values of the rows of the groups of the source too.
		 */
		handleUserGroupCopy(event: BaseEvent): void
		{
			const { guid, sourceUserGroupId, userGroupId } = event.getData() ?? {};
			if (guid !== this.$store.getters.appGuid || !sourceUserGroupId || !userGroupId)
			{
				return;
			}

			this.$store.getters.cellRules?.copyUserGroup(sourceUserGroupId, userGroupId);
			this.$store.getters.groupValues?.copyUserGroup(sourceUserGroupId, userGroupId);
			this.$store.commit('copyTableValues', { sourceUserGroupId, userGroupId });
		},
		/**
		 * The rules of a cell are set by the popup, the copy of a role and the save, all through the mirror. Any other
		 * change keeps them: a mass action sets the rows to values without rules, the copy of a section to another
		 * role brings the rules of the source, and the cell gets its own rules back from the mirror.
		 */
		restoreCellRules(changeData: Object, tableCode: string): boolean
		{
			const mirror: ?CellRulesMirror = this.$store.getters.cellRules;
			if (!mirror)
			{
				return false;
			}

			const { guid, sectionCode, userGroupId, rightId, values } = changeData;
			const ruleIds = CellRulesMirror.getRuleIds(values);
			const ownRuleIds = mirror.get(userGroupId, tableCode);
			if (ruleIds.length === ownRuleIds.length && ruleIds.every((ruleId) => ownRuleIds.includes(ruleId)))
			{
				return false;
			}

			const rightValues = [...values].map(String).filter((value) => parseRuleValue(value) === null);
			EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
				guid,
				sectionCode,
				userGroupId,
				rightId,
				values: new Set([
					...(rightValues.length > 0 ? rightValues : [INHERIT_VALUE]),
					...ownRuleIds.map((ruleId) => toRuleValue(ruleId)),
				]),
			});

			return true;
		},
		/**
		 * The cells of tables are clickable only under the flag of row rules: the popup of the module edits them
		 * instead of the built-in one. The value goes back to the widget, the other rows follow by onValueChange.
		 */
		handleValueClick(event: BaseEvent): void
		{
			const { guid, sectionCode, right, userGroup, values, bindElement } = event.getData() ?? {};
			if (guid !== this.$store.getters.appGuid || sectionCode !== SectionCode.tableGroup || !right)
			{
				return;
			}

			const tableRow = parseTableRowId(right.id);
			if (!tableRow)
			{
				return;
			}

			// An inherited table follows the rights of every group it is in: the popup names its group and warns of
			// the others.
			const tableGroups: TableGroup[] = this.$store.getters.tableGroups ?? [];
			const ownGroup: ?TableGroup = tableGroups.find((group: TableGroup) => group.id === tableRow.groupRightId);
			const inheritedValues: ?string[] = this.getInheritedValues(userGroup?.id, tableRow, tableGroups);

			this.openTableAccessPopup({
				tableTitle: right.title,
				tableCode: tableRow.tableCode,
				roleTitle: userGroup?.title ?? '',
				groupTitle: ownGroup?.name ?? '',
				otherGroupTitles: this.otherGroupTitles(tableRow, tableGroups),
				inheritedValues: inheritedValues ? new Set(inheritedValues) : null,
				canManageRules: this.$store.getters.canManageRules === true,
				values: new Set(values),
				isReadOnly: userGroup?.isReadOnly === true,
				bindElement,
				onApply: (newValues: Set<string>, ruleTexts: ?Map<number, string>): void => {
					this.$store.getters.cellRules?.set(
						userGroup.id,
						tableRow.tableCode,
						CellRulesMirror.getRuleIds(newValues),
					);
					this.addRuleTitles(sectionCode, right.id, tableRow.tableCode, ruleTexts);
					EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
						guid,
						sectionCode,
						userGroupId: userGroup.id,
						rightId: right.id,
						values: newValues,
					});
				},
			});
		},
		/**
		 * The item «all roles» of a table row sets one value with its rules for all the shown roles that may be
		 * edited. Rights and rules every role shares come chosen; different ones start from nothing and are kept by
		 * each role while the popup says so, else the chosen ones replace those of every role. The inherited rights
		 * differ between the roles, so the popup shows none. The other rows follow by onValueChange.
		 */
		handleRowValueClick(event: BaseEvent): void
		{
			const { guid, sectionCode, right, userGroups, bindElement } = event.getData() ?? {};
			if (guid !== this.$store.getters.appGuid || sectionCode !== SectionCode.tableGroup || !right)
			{
				return;
			}

			const tableRow = parseTableRowId(right.id);
			if (!tableRow)
			{
				return;
			}

			const shownGroups: Object[] = [...(userGroups ?? [])];
			const targets: Object[] = shownGroups.filter((userGroup: Object) => userGroup.isReadOnly !== true);
			const tableGroups: TableGroup[] = this.$store.getters.tableGroups ?? [];
			const ownGroup: ?TableGroup = tableGroups.find((group: TableGroup) => group.id === tableRow.groupRightId);
			const hasDifferentRules: boolean = this.haveDifferentRules(targets, tableRow.tableCode);
			// A rule every role shares is shown as chosen: applying without a change must not take it away.
			const commonRuleIds: number[] = hasDifferentRules || targets.length === 0
				? []
				: this.getCellRuleIds(targets[0], tableRow.tableCode);
			// The same goes for the rights; different ones are kept by each role until a mode is chosen.
			const rightKeys: Set<string> = new Set(targets.map((userGroup: Object) => this.getRightsKey(userGroup)));
			const hasDifferentRights: boolean = rightKeys.size > 1;
			const commonRightValues: string[] = hasDifferentRights || targets.length === 0
				? []
				: this.getRightValues(targets[0]);

			this.openTableAccessPopup({
				tableTitle: right.title,
				tableCode: tableRow.tableCode,
				groupTitle: ownGroup?.name ?? '',
				otherGroupTitles: this.otherGroupTitles(tableRow, tableGroups),
				inheritedValues: null,
				canManageRules: this.$store.getters.canManageRules === true,
				values: new Set([...commonRightValues, ...commonRuleIds.map((ruleId: number) => toRuleValue(ruleId))]),
				isReadOnly: targets.length === 0,
				roleScope: { count: targets.length > 0 ? targets.length : shownGroups.length },
				hasDifferentRules,
				hasDifferentRights,
				bindElement,
				onApply: (
					newValues: Set<string>,
					ruleTexts: ?Map<number, string>,
					options: ?{ keepRoleRules: boolean },
				): void => {
					const ruleIds: number[] = CellRulesMirror.getRuleIds(newValues);
					const keepRoleRules: boolean = options?.keepRoleRules === true;
					this.addRuleTitles(sectionCode, right.id, tableRow.tableCode, ruleTexts);
					const areRightsSet: boolean = [...newValues].some((value: string) => {
						return parseRuleValue(value) === null;
					});
				for (const userGroup of targets)
					{
						// kept, the rules of each role stay its own: only the rights of the window are set
						const roleRuleIds: number[] = keepRoleRules
							? this.getCellRuleIds(userGroup, tableRow.tableCode)
							: ruleIds;
						const ruleValues: string[] = roleRuleIds.map((ruleId: number) => toRuleValue(ruleId));
						const rightValues: string[] = areRightsSet
							? [...newValues].filter((value: string) => parseRuleValue(value) === null)
							: this.getRightValues(userGroup);
						const values: string[] = [...rightValues, ...ruleValues];
						this.$store.getters.cellRules?.set(userGroup.id, tableRow.tableCode, roleRuleIds);
						EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
							guid,
							sectionCode,
							userGroupId: userGroup.id,
							rightId: right.id,
							values: new Set(values),
						});
					}
				},
			});
		},
		/**
		 * The sign of the rules in the cells lists their texts, a rule chosen or edited just now among them. Every row
		 * of the table, in each of its groups, may hold the rule: all of them are told, not the clicked one alone.
		 */
		addRuleTitles(sectionCode: string, rightId: string, tableCode: string, ruleTexts: ?Map<number, string>): void
		{
			if (!ruleTexts || ruleTexts.size === 0)
			{
				return;
			}

			const titles = Object.fromEntries([...ruleTexts].map(([ruleId, text]) => [toRuleValue(ruleId), text]));
			const rowIds: string[] = this.$store.getters.tableRowIdsByCode?.[tableCode] ?? [];
			for (const rowId of new Set([String(rightId), ...rowIds.map(String)]))
			{
				EventEmitter.emit('BX.UI.AccessRights.V2:addValueMarkerTitles', {
					guid: this.$store.getters.appGuid,
					sectionCode,
					rightId: rowId,
					titles,
				});
			}
		},
		/**
		 * The rules of a cell are a set: the order of the choice makes no difference. The mirror knows them; without
		 * it, the values the widget hands over do.
		 */
		haveDifferentRules(userGroups: Object[], tableCode: string): boolean
		{
			const ruleSets: Array<Set<number>> = userGroups.map((userGroup: Object) => {
				return new Set(this.getCellRuleIds(userGroup, tableCode));
			});

			return ruleSets.some((ruleSet: Set<number>) => {
				return ruleSet.size !== ruleSets[0].size || [...ruleSet].some((ruleId) => !ruleSets[0].has(ruleId));
			});
		},
		// The values of a cell without its rules: the inherit value, no access or the operations.
		getRightValues(userGroup: Object): string[]
		{
			return [...(userGroup.values ?? [])].map(String).filter((value: string) => parseRuleValue(value) === null);
		},
		// Cells that read alike give the same key: an empty cell inherits, as the inherit value does.
		getRightsKey(userGroup: Object): string
		{
			return [...toValues({ ...fromValues(this.getRightValues(userGroup)), ruleIds: [] })].sort().join(',');
		},
		getCellRuleIds(userGroup: Object, tableCode: string): number[]
		{
			const mirror: ?CellRulesMirror = this.$store.getters.cellRules;

			return mirror ? mirror.get(userGroup.id, tableCode) : CellRulesMirror.getRuleIds(userGroup.values ?? []);
		},
		// An inherited table follows the rights of every group it is in: the popup warns of the other ones.
		otherGroupTitles(tableRow: Object, tableGroups: TableGroup[]): string[]
		{
			return tableGroups
				.filter((group: TableGroup) => {
					return group.id !== tableRow.groupRightId
						&& group.tableCodes.map(String).includes(tableRow.tableCode);
				})
				.map((group: TableGroup) => group.name);
		},
		/**
		 * A table inherits the rights of every group it is in, so its inherited value is their union; no access of
		 * one group gives way to the rights of another. Unknown while the group of the row itself is unknown.
		 */
		getInheritedValues(userGroupId: string, tableRow: Object, tableGroups: TableGroup[]): ?string[]
		{
			const groupValues: ?GroupValuesMirror = this.$store.getters.groupValues;
			const ownValues: ?string[] = groupValues?.get(userGroupId, tableRow.groupRightId) ?? null;
			if (ownValues === null)
			{
				return null;
			}

			const values: Set<string> = new Set(ownValues);
			for (const group: TableGroup of tableGroups)
			{
				if (group.id !== tableRow.groupRightId && group.tableCodes.map(String).includes(tableRow.tableCode))
				{
					for (const value of groupValues.get(userGroupId, group.id) ?? [])
					{
						values.add(value);
					}
				}
			}

			if (values.size > 1)
			{
				values.delete(NO_ACCESS_VALUE);
			}

			return [...values];
		},
		openTableAccessPopup(params: Object): void
		{
			TableAccessPopup.open(params);
		},
		handleResetState(): void
		{
			this.$store.commit('resetState');
			this.$store.getters.cellRules?.resetToSaved();
			this.$store.getters.groupValues?.resetToSaved();
		},
	},
	template: '<template/>',
};

/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_vue3, biconnector_dashboardGroup, main_core, main_core_events, biconnector_tableGroup, biconnector_apacheSupersetAnalytics, biconnector_tableAccessPopup, ui_vue3_vuex) {
	'use strict';

	// The values repeat the constants PermissionConfig::SECTION_* of the server: a row of the matrix is
	// told from a row of another section by them, and the table of contents scrolls the screen by them.
	const SectionCode = Object.freeze({
		mainRights: 'SECTION_RIGHTS_MAIN',
		dashboardGroup: 'SECTION_RIGHTS_GROUP',
		tableGroup: 'SECTION_RIGHTS_TABLE_GROUP'
	});

	/**
	 * The walk over the roles and the values of their rows, shared by the mirrors of the screen and the collection of
	 * the values of the tables, and the layers the mirrors keep by [role, row].
	 */

	/**
	 * Takes the roles or the rows of a role as the template passes them (a list) or as the widget keeps them (a map).
	 */
	function toList(collection) {
		if (collection instanceof Map) {
			return [...collection.values()];
		}
		if (Array.isArray(collection)) {
			return collection;
		}
		return collection ? Object.values(collection) : [];
	}

	/**
	 * The values of a row: the template gives `value` (one or a list), the widget gives `values` (a list or a set).
	 */
	function getRowValues(accessRight) {
		const raw = accessRight?.values ?? accessRight?.value;
		const values = Array.isArray(raw) || raw instanceof Set ? [...raw] : [raw];
		return values.filter(value => value !== null && value !== undefined).map(String);
	}
	function layerKey(userGroupId, rowKey) {
		return JSON.stringify([String(userGroupId), String(rowKey)]);
	}
	function cloneLayer(layer) {
		return new Map([...layer].map(([key, items]) => [key, [...items]]));
	}

	/**
	 * Repeats the entries of one role for another in a layer keyed by [role, ...]: the entries the copy had are dropped.
	 */
	function copyCurrent(layer, sourceUserGroupId, userGroupId) {
		const source = String(sourceUserGroupId);
		const target = String(userGroupId);
		const copied = new Map();
		for (const [key, items] of layer) {
			const [owner, ...rest] = JSON.parse(key);
			if (owner !== target) {
				copied.set(key, items);
			}
			if (owner === source) {
				copied.set(JSON.stringify([target, ...rest]), [...items]);
			}
		}
		return copied;
	}

	// Row of a group of tables: T<group id> of a stored group, as the server tells it, or new_T<N> of a group
	// drawn before the save.
	const GROUP_ROW_ID_PATTERN = /^(new_)?T(0|[1-9]\d*)$/;

	// Row of a table under the row of its group: <row of the group>:<table code>. The rows of a stored group repeat
	// the server recognizer; the save takes the rows of a new group as the cells of the tables too.
	const TABLE_ROW_ID_PATTERN = /^((?:new_)?T(?:0|[1-9]\d*)):(.+)$/s;

	// Value of a table row that follows the rights of its group.
	const INHERIT_VALUE = '-1';
	function parseTableRowId(rightId) {
		const matches = String(rightId).match(TABLE_ROW_ID_PATTERN);
		if (!matches) {
			return null;
		}
		return {
			groupRightId: matches[1],
			tableCode: matches[2]
		};
	}
	function isTableRowId(rightId) {
		return parseTableRowId(rightId) !== null;
	}
	function isGroupRowId(rightId) {
		return GROUP_ROW_ID_PATTERN.test(String(rightId));
	}

	/**
	 * Groups the ids of the table rows by the table: a table in several groups has a row in each of them.
	 */
	function collectTableRowIds(rightIds) {
		const result = {};
		for (const rightId of rightIds) {
			const parsed = parseTableRowId(rightId);
			if (parsed) {
				result[parsed.tableCode] ??= [];
				result[parsed.tableCode].push(String(rightId));
			}
		}
		return result;
	}

	/**
	 * Rows of the tables of a group, built from the row the server gives as a pattern: in the order of the composition
	 * of the group, which the server keeps for it. A code given twice keeps its first place.
	 */
	function buildTableRows(pattern, groupRightId, tableCodes, tableTitles) {
		const titleOf = tableCode => String(tableTitles[tableCode] ?? tableCode);
		const codes = [...new Set(tableCodes.map(String))];
		return codes.map(tableCode => ({
			...main_core.Runtime.clone(pattern),
			id: `${groupRightId}:${tableCode}`,
			title: titleOf(tableCode),
			subtitle: tableCode,
			group: groupRightId
		}));
	}

	/**
	 * Values the roles have for the tables, taken from the rows of the tables. The roles come either the way the server
	 * gives them (accessRights is a list of { id, value }) or the way the widget keeps them (accessRights is a map of
	 * { values }, the server may give one row in several items). The rows of one table hold the same value, so the
	 * first row is taken.
	 */
	function collectTableValues(userGroups) {
		const result = {};
		for (const userGroup of toList(userGroups)) {
			const userGroupId = String(userGroup?.id);
			const takenRowIds = {};
			for (const right of toList(userGroup?.accessRights)) {
				const tableCode = parseTableRowId(right?.id)?.tableCode;
				if (!tableCode) {
					continue;
				}
				takenRowIds[tableCode] ??= String(right.id);
				if (takenRowIds[tableCode] !== String(right.id)) {
					continue;
				}
				const values = getRowValues(right);
				if (values.length > 0) {
					result[tableCode] ??= {};
					result[tableCode][userGroupId] = [...new Set([...(result[tableCode][userGroupId] ?? []), ...values])];
				}
			}
		}
		return result;
	}

	/**
	 * Rules of rows of the table cells of the roles, kept aside of the widget: a mass action of a column sets the rows
	 * to values without rules, and the mirror gives them back. The saved layer comes from the server, the current one
	 * follows the popup and the changes with rules; the reset of the screen copies the saved layer into the current one.
	 */
	class CellRulesMirror {
		saved = new Map();
		current = new Map();

		/**
		 * Takes the roles as the template passes them (a list with lists of values) or as the widget hands them back
		 * after the save (a map of roles with maps of values).
		 */
		loadSaved(userGroups) {
			const saved = new Map();
			for (const userGroup of toList(userGroups)) {
				for (const accessRight of toList(userGroup?.accessRights)) {
					const tableRow = parseTableRowId(accessRight?.id);
					if (!tableRow) {
						continue;
					}
					const key = layerKey(userGroup.id, tableRow.tableCode);
					const ruleIds = saved.get(key) ?? [];
					// the rows of one table carry one set, a row repeated in the list adds its values to the previous one
					for (const ruleId of CellRulesMirror.getRuleIds(getRowValues(accessRight))) {
						if (!ruleIds.includes(ruleId)) {
							ruleIds.push(ruleId);
						}
					}
					saved.set(key, ruleIds);
				}
			}
			this.saved = saved;
		}
		resetToSaved() {
			this.current = cloneLayer(this.saved);
		}
		get(userGroupId, tableCode) {
			return [...(this.current.get(layerKey(userGroupId, tableCode)) ?? [])];
		}
		set(userGroupId, tableCode, ruleIds) {
			this.current.set(layerKey(userGroupId, tableCode), [...ruleIds]);
		}

		/**
		 * The current cells that hold rules: the role, the table and the ids of the rules.
		 */
		getCellsWithRules() {
			const cells = [];
			for (const [key, ruleIds] of this.current) {
				if (ruleIds.length > 0) {
					const [userGroupId, tableCode] = JSON.parse(key);
					cells.push({
						userGroupId,
						tableCode,
						ruleIds: [...ruleIds]
					});
				}
			}
			return cells;
		}

		/**
		 * A copy of a role gets the current rules of its source; it is not saved, so the saved layer knows nothing of it.
		 */
		copyUserGroup(sourceUserGroupId, userGroupId) {
			this.current = copyCurrent(this.current, sourceUserGroupId, userGroupId);
		}
		static getRuleIds(values) {
			const ruleIds = [];
			for (const value of values) {
				const ruleId = biconnector_tableAccessPopup.parseRuleValue(String(value));
				if (ruleId !== null && !ruleIds.includes(ruleId)) {
					ruleIds.push(ruleId);
				}
			}
			return ruleIds;
		}
	}

	// The recognizer repeats the server one (/^T(0|[1-9]\d*)$/D) and adds the new_T<N> placeholder of an unsaved row.
	const TABLE_RIGHT_ID_PATTERN = /^(new_)?T(0|[1-9]\d*)$/;
	const NEW_TABLE_RIGHT_ID_PREFIX = 'new_T';
	const SET_GROUP_ROWS_EVENT = 'BX.UI.AccessRights.V2:setGroupRows';
	// Tables of a role whose rows are being synchronized: the changes the copies report back are not repeated again.
	const syncingTableCells = new Set();

	// The widget copies a role without onValueChange: the copy of the role is told by this event alone.
	const USER_GROUP_COPY_EVENT = 'BX.UI.AccessRights.V2:onUserGroupCopy';
	// The item «all roles» of the menu of a row whose cells the module edits: the widget hands the row over.
	const ROW_VALUE_CLICK_EVENT = 'BX.UI.AccessRights.V2:onRowValueClick';
	const PermissionsApp = {
		props: {},
		mounted() {
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:onSectionHeaderClick', this.handleOnSectionHeaderClick);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:onRightClick', this.handleOnRightClick);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:onRightDelete', this.handleOnRightDelete);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:additionalRightData', this.getRightDataForSave);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:afterSave', this.afterSaveRights);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:onResetState', this.handleResetState);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:onValueChange', this.handleValueChange);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:onValueClick', this.handleValueClick);
			main_core_events.EventEmitter.subscribe(ROW_VALUE_CLICK_EVENT, this.handleRowValueClick);
			main_core_events.EventEmitter.subscribe(USER_GROUP_COPY_EVENT, this.handleUserGroupCopy);
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup:onGroupUpdated', this.handleGroupChange);
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup:onPopupClose', this.handleGroupPopupClose);
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide', this.handleDashboardScopeSelectorClose);
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.ScopeSelector:onDialogHide', this.handleScopeSelectorClose);
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.DashboardSelector:onDialogHide', this.handleDashboardListEdit);
			main_core_events.EventEmitter.subscribe('BIConnector.GroupPopup.DashboardList:onDashboardRemove', this.handleDashboardListEdit);
			main_core_events.EventEmitter.subscribe('BIConnector.TableGroupPopup:onGroupUpdated', this.handleTableGroupChange);
			main_core_events.EventEmitter.subscribe('BIConnector.TableGroupPopup:onPopupClose', this.handleTableGroupChange);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onSectionHeaderClick', this.handleOnSectionHeaderClick);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onRightClick', this.handleOnRightClick);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onRightDelete', this.handleOnRightDelete);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:additionalRightData', this.getRightDataForSave);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:afterSave', this.afterSaveRights);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onResetState', this.handleResetState);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onValueChange', this.handleValueChange);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:onValueClick', this.handleValueClick);
			main_core_events.EventEmitter.unsubscribe(ROW_VALUE_CLICK_EVENT, this.handleRowValueClick);
			main_core_events.EventEmitter.unsubscribe(USER_GROUP_COPY_EVENT, this.handleUserGroupCopy);
			main_core_events.EventEmitter.unsubscribe('BIConnector.GroupPopup:onGroupUpdated', this.handleGroupChange);
			main_core_events.EventEmitter.unsubscribe('BIConnector.GroupPopup:onPopupClose', this.handleGroupPopupClose);
			main_core_events.EventEmitter.unsubscribe('BIConnector.GroupPopup.DashboardScopeSelector:onDialogHide', this.handleDashboardScopeSelectorClose);
			main_core_events.EventEmitter.unsubscribe('BIConnector.GroupPopup.ScopeSelector:onDialogHide', this.handleScopeSelectorClose);
			main_core_events.EventEmitter.unsubscribe('BIConnector.GroupPopup.DashboardSelector:onDialogHide', this.handleDashboardListEdit);
			main_core_events.EventEmitter.unsubscribe('BIConnector.GroupPopup.DashboardList:onDashboardRemove', this.handleDashboardListEdit);
			main_core_events.EventEmitter.unsubscribe('BIConnector.TableGroupPopup:onGroupUpdated', this.handleTableGroupChange);
			main_core_events.EventEmitter.unsubscribe('BIConnector.TableGroupPopup:onPopupClose', this.handleTableGroupChange);
		},
		computed: {},
		methods: {
			handleDashboardScopeSelectorClose(event) {
				if (!event.getData()?.isScopeListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDashboardScopeEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider);
			},
			handleDashboardListEdit(event) {
				if (!event.getData()?.isDashboardListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDashboardEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider);
			},
			handleScopeSelectorClose(event) {
				if (!event.getData()?.isScopeListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupScopeEditAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider);
			},
			handleGroupPopupClose(event) {
				const eventData = event.getData();
				const group = eventData?.group;
				const isTitleEdited = eventData?.isTitleEdited;
				const isDashboardListEdited = eventData?.isDashboardListEdited;
				const isScopeListEdited = eventData?.isScopeListEdited;
				if (!group || !isTitleEdited && !isDashboardListEdited && !isScopeListEdited) {
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupActionAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider, false, isDashboardListEdited, isScopeListEdited);
			},
			isTableRightId(rightId) {
				return TABLE_RIGHT_ID_PATTERN.test(String(rightId));
			},
			openTableGroupPopup(groupId) {
				biconnector_tableGroup.TableGroupPopup.open({
					groupId,
					groups: main_core.Runtime.clone(this.$store.getters.tableGroups),
					tables: main_core.Runtime.clone(this.$store.getters.tables)
				});
			},
			addTableGroupRight(existingRightIds) {
				// a placeholder is not given twice while the screen lives: the widget keeps the rows of a removed group
				let groupIndex = this.nextTableGroupIndex ?? 0;
				while (existingRightIds.has(`${NEW_TABLE_RIGHT_ID_PREFIX}${groupIndex}`)) {
					groupIndex++;
				}
				this.nextTableGroupIndex = groupIndex + 1;
				const right = {
					...this.$store.getters.newTableGroupPermissions
				};
				right.id = `${NEW_TABLE_RIGHT_ID_PREFIX}${groupIndex}`;
				const group = {
					id: right.id,
					name: main_core.Loc.getMessage('BI_TABLE_GROUP_NAME_NEW'),
					type: biconnector_tableGroup.TableGroupType.custom,
					tableCodes: []
				};
				this.$store.commit('addTableGroup', group);
				// the widget shows the new row with its empty value to every role and tells nobody of it
				this.$store.getters.groupValues?.setDefault(right.id, getRowValues({
					value: right.defaultValue ?? right.emptyValue
				}));
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:addRight', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.tableGroup,
					right
				});
				this.openTableGroupPopup(group.id);
			},
			handleOnSectionHeaderClick(event) {
				const eventData = event.getData();
				if (eventData.section?.sectionCode === SectionCode.tableGroup) {
					this.addTableGroupRight(new Set(eventData.section.rights.keys()));
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendClickGroupActionAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider, true);
				if (eventData.section?.sectionCode === SectionCode.dashboardGroup) {
					const rightCodes = new Set(eventData.section.rights.keys());
					let groupIndex = 0;
					while (rightCodes.has(`new_G${groupIndex}`)) {
						groupIndex++;
					}
					const newGroupCode = `new_G${groupIndex}`;
					const right = {
						...this.$store.getters.newGroupPermissions
					};
					right.id = newGroupCode;
					const group = {
						id: right.id,
						name: this.$Bitrix.Loc.getMessage('BI_GROUP_NEW_TITLE'),
						type: biconnector_dashboardGroup.GroupType.custom,
						dashboardIds: [],
						scopes: []
					};
					this.$store.commit('addGroup', group);
					main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:addRight', {
						guid: this.$store.getters.appGuid,
						sectionCode: SectionCode.dashboardGroup,
						right
					});
					this.right = right;
					biconnector_dashboardGroup.DashboardGroup.open({
						groupId: main_core.Runtime.clone(right.id),
						groups: main_core.Runtime.clone(this.$store.getters.groups),
						dashboards: main_core.Runtime.clone(this.$store.getters.dashboards),
						saveEnabled: false,
						user: this.$store.getters.user
					});
				}
			},
			handleOnRightClick(event) {
				const eventData = event.getData();
				if (eventData.right && this.isTableRightId(eventData.right.id)) {
					this.openTableGroupPopup(eventData.right.id);
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendClickGroupActionAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider, false);
				if (eventData.right) {
					/** @type AccessRightItem */
					this.right = eventData.right;
					const rightId = eventData.right.id;
					biconnector_dashboardGroup.DashboardGroup.open({
						groupId: main_core.Runtime.clone(rightId),
						groups: main_core.Runtime.clone(this.$store.getters.groups),
						dashboards: main_core.Runtime.clone(this.$store.getters.dashboards),
						saveEnabled: false,
						user: this.$store.getters.user
					});
				}
			},
			handleOnRightDelete(event) {
				const eventData = event.getData();
				if (eventData.right && this.isTableRightId(eventData.right.id)) {
					this.$store.commit('deleteTableGroup', eventData.right.id);
					this.hideRowsOfNewGroup(String(eventData.right.id));
					return;
				}
				biconnector_apacheSupersetAnalytics.PermissionsAnalytics.sendGroupDeleteAnalytics(biconnector_apacheSupersetAnalytics.PermissionsAnalyticsSource.permissionsSlider);
				if (eventData.right) {
					this.$store.commit('deleteGroup', eventData.right.id);
				}
			},
			/**
			 * The widget takes away only the row of a deleted group, the rows of its tables stay on the screen without
			 * it. The widget has no event to delete a row, so the rows of a group drawn before the save are drawn again
			 * under the gone group: such a row is collapsed. The save takes no row of a group it does not create, and
			 * the template forgets them. The rows of a stored group are sent with the save and are left as they are.
			 */
			hideRowsOfNewGroup(groupRightId) {
				if (!groupRightId.startsWith(NEW_TABLE_RIGHT_ID_PREFIX)) {
					return;
				}
				this.$store.getters.groupValues?.deleteGroup(groupRightId);
				const pattern = this.$store.getters.newTableRowPermission;
				const prefix = `${groupRightId}:`;
				const rowIds = Object.values(this.$store.getters.tableRowIdsByCode ?? {}).flat().map(String).filter(rowId => rowId.startsWith(prefix));
				if (!pattern || rowIds.length === 0) {
					return;
				}
				const tableTitles = {};
				for (const table of this.$store.getters.tables ?? []) {
					tableTitles[table.code] = table.name;
				}
				const tableCodes = rowIds.map(rowId => parseTableRowId(rowId)?.tableCode).filter(Boolean);
				for (const row of buildTableRows(pattern, groupRightId, tableCodes, tableTitles)) {
					main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:addRight', {
						guid: this.$store.getters.appGuid,
						sectionCode: SectionCode.tableGroup,
						right: row
					});
				}
				this.$store.commit('setGroupTableRowIds', {
					groupRightId,
					rowIds: []
				});
			},
			handleGroupChange(event) {
				const group = event.getData()?.group;
				const dashboards = event.getData()?.dashboards;
				if (!group && !dashboards) {
					return;
				}

				/** @type AccessRightItem */
				const right = this.right;
				if (right) {
					this.$store.commit('updateGroup', {
						group,
						dashboards
					});
					main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:updateRightTitle', {
						guid: this.$store.getters.appGuid,
						sectionCode: SectionCode.dashboardGroup,
						rightId: right.id,
						rightTitle: group.name
					});
					main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:updateRightSubtitle', {
						guid: this.$store.getters.appGuid,
						sectionCode: SectionCode.dashboardGroup,
						rightId: right.id,
						rightSubtitle: main_core.Loc.getMessagePlural('BI_GROUP_SUBTITLE', group.dashboardIds.length, {
							'#COUNT#': group.dashboardIds.length
						})
					});
				}
			},
			handleTableGroupChange(event) {
				const group = event.getData()?.group;
				if (!group) {
					return;
				}
				this.$store.commit('updateTableGroup', group);
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:updateRightTitle', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.tableGroup,
					rightId: group.id,
					rightTitle: group.name
				});
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:updateRightSubtitle', {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.tableGroup,
					rightId: group.id,
					rightSubtitle: main_core.Loc.getMessagePlural('BI_TABLE_GROUP_SUBTITLE', group.tableCodes.length, {
						'#COUNT#': group.tableCodes.length
					})
				});
				this.replaceTableRows(group);
			},
			/**
			 * Puts the rows of the tables of a group in line with its composition before the save, a group drawn on
			 * the screen included. A row of a table new to the group takes the value the table already has in the other
			 * groups, or follows the group. Without the event of the widget the rows come only with the answer of the save.
			 */
			replaceTableRows(group) {
				const pattern = this.$store.getters.newTableRowPermission;
				if (!pattern || !isGroupRowId(group.id) || main_core_events.EventEmitter.getListeners(SET_GROUP_ROWS_EVENT).size === 0) {
					return;
				}
				const tableTitles = {};
				for (const table of this.$store.getters.tables) {
					tableTitles[table.code] = table.name;
				}
				const rows = buildTableRows(pattern, group.id, group.tableCodes ?? [], tableTitles);
				const rowIdsByCode = this.$store.getters.tableRowIdsByCode ?? {};
				const prefix = `${group.id}:`;
				const valuesFrom = {};
				const rowsWithoutSource = [];
				for (const row of rows) {
					const otherRowIds = rowIdsByCode[row.subtitle] ?? [];
					if (otherRowIds.includes(row.id)) {
						continue;
					}
					const sourceRowId = otherRowIds.find(rowId => !rowId.startsWith(prefix));
					if (sourceRowId) {
						valuesFrom[row.id] = sourceRowId;
					} else {
						rowsWithoutSource.push(row.id);
					}
				}
				main_core_events.EventEmitter.emit(SET_GROUP_ROWS_EVENT, {
					guid: this.$store.getters.appGuid,
					sectionCode: SectionCode.tableGroup,
					groupId: group.id,
					rows,
					valuesFrom
				});
				this.$store.commit('setGroupTableRowIds', {
					groupRightId: group.id,
					rowIds: rows.map(row => row.id)
				});
				this.restoreChangedTableValues(rowsWithoutSource);
			},
			/**
			 * A table that had no row left on the screen loses the values its row held: a change made before, or else
			 * the value of the last load or save, is put back into the new row of the table, the way valuesFrom does it
			 * for a table shown in another group.
			 */
			restoreChangedTableValues(rowIds) {
				const changedValues = this.$store.getters.changedTableValues ?? {};
				const initialValues = this.$store.getters.initialTableValues ?? {};
				for (const rowId of rowIds) {
					const tableCode = parseTableRowId(rowId)?.tableCode;
					const tableValues = {
						...initialValues[tableCode],
						...changedValues[tableCode]
					};
					for (const [userGroupId, values] of Object.entries(tableValues)) {
						main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
							guid: this.$store.getters.appGuid,
							sectionCode: SectionCode.tableGroup,
							userGroupId,
							rightId: rowId,
							values: new Set(values)
						});
					}
				}
			},
			getRightDataForSave(event) {
				const eventData = event.getData();
				if (eventData.right) {
					const rightId = eventData.right.id;
					const group = this.isTableRightId(rightId) ? this.$store.getters.tableGroupForSave(rightId) : this.$store.getters.groupForSave(rightId);
					if (group) {
						eventData.additionalRightData = {
							group
						};
						event.setCompatData(eventData);
					}
				}
				return event;
			},
			remapSavedGroupIds(accessRights, sectionCode, groups, updateIdMutation) {
				// rows of tables are not groups: a table titled as a new group must not be taken for it
				const savedRights = [...(accessRights.get(sectionCode)?.rights?.values() ?? [])].filter(right => !isTableRowId(right.id));
				const savedRightIds = new Set(savedRights.map(item => item.id));
				const groupIds = new Set(groups.map(group => group.id));
				const newGroupsBeforeSave = groups.filter(group => !savedRightIds.has(group.id));
				const newGroupsAfterSave = savedRights.filter(right => !groupIds.has(right.id));
				if (newGroupsBeforeSave.length === 0 || newGroupsAfterSave.length === 0) {
					return;
				}
				for (const newGroupBeforeSave of newGroupsBeforeSave) {
					const possibleNewIds = newGroupsAfterSave.filter(item => item.title === newGroupBeforeSave.name).map(item => item.id);
					if (possibleNewIds.length === 1) {
						this.$store.commit(updateIdMutation, {
							oldId: newGroupBeforeSave.id,
							newId: possibleNewIds[0]
						});
					} else {
						window.location.reload();
					}
				}
			},
			afterSaveRights(event) {
				const eventData = event.getData();
				const accessRights = eventData.accessRights;
				if (eventData.userGroups) {
					// the roles of the answer are the stored values, a table moved before the next save starts from them
					this.$store.commit('setInitialTableValues', collectTableValues(eventData.userGroups));
				}
				if (accessRights) {
					this.remapSavedGroupIds(accessRights, SectionCode.dashboardGroup, this.$store.getters.groups, 'updateGroupId');
					this.remapSavedGroupIds(accessRights, SectionCode.tableGroup, this.$store.getters.tableGroups, 'updateTableGroupId');
					if (accessRights.has(SectionCode.tableGroup)) {
						// the composition of the groups may have changed with the save, and with it the rows of tables
						this.$store.commit('setTableRowIds', collectTableRowIds(accessRights.get(SectionCode.tableGroup).rights?.keys() ?? []));
					}
					this.$store.commit('setStateAsInitial');
				}
				if (eventData.userGroups) {
					// the widget resets the screen right after, and the reset takes the current rules from these
					this.$store.getters.cellRules?.loadSaved(eventData.userGroups);
					this.$store.getters.groupValues?.loadSaved(eventData.userGroups);
				}
				if (parent?.BX) {
					parent.BX.Event.EventEmitter.emit('BIConnector.AccessRights:onRightsSaved');
				}
			},
			/**
			 * A table has one value for a role whatever group it is shown in, so a change of one row of the table
			 * is repeated in its rows under the other groups. The widget reports the change of every copy synchronously,
			 * so the copies are skipped while the first change is being repeated.
			 */
			handleValueChange(event) {
				const {
					guid,
					sectionCode,
					userGroupId,
					rightId,
					values
				} = event.getData() ?? {};
				if (guid !== this.$store.getters.appGuid || sectionCode !== SectionCode.tableGroup) {
					return;
				}
				if (isGroupRowId(rightId)) {
					this.$store.getters.groupValues?.set(userGroupId, rightId, values ?? []);
					return;
				}
				const tableRow = parseTableRowId(rightId);
				if (!tableRow) {
					return;
				}
				const cellKey = JSON.stringify([guid, String(userGroupId), tableRow.tableCode]);
				if (syncingTableCells.has(cellKey)) {
					return;
				}
				if (this.restoreCellRules(event.getData(), tableRow.tableCode)) {
					// the restored value comes back by its own onValueChange and is repeated in the other rows then
					return;
				}
				this.$store.commit('rememberTableValues', {
					tableCode: tableRow.tableCode,
					userGroupId,
					values: [...values]
				});
				const rowIds = this.$store.getters.tableRowIdsByCode?.[tableRow.tableCode] ?? [];
				syncingTableCells.add(cellKey);
				try {
					for (const rowId of rowIds) {
						if (rowId === String(rightId)) {
							continue;
						}
						main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
							guid,
							sectionCode,
							userGroupId,
							rightId: rowId,
							values: new Set(values)
						});
					}
				} finally {
					syncingTableCells.delete(cellKey);
				}
			},
			/**
			 * A copy of a role has the values of its source in the widget: the mirrors give it the rules of the cells and
			 * the values of the rows of the groups of the source too.
			 */
			handleUserGroupCopy(event) {
				const {
					guid,
					sourceUserGroupId,
					userGroupId
				} = event.getData() ?? {};
				if (guid !== this.$store.getters.appGuid || !sourceUserGroupId || !userGroupId) {
					return;
				}
				this.$store.getters.cellRules?.copyUserGroup(sourceUserGroupId, userGroupId);
				this.$store.getters.groupValues?.copyUserGroup(sourceUserGroupId, userGroupId);
				this.$store.commit('copyTableValues', {
					sourceUserGroupId,
					userGroupId
				});
			},
			/**
			 * The rules of a cell are set by the popup, the copy of a role and the save, all through the mirror. Any other
			 * change keeps them: a mass action sets the rows to values without rules, the copy of a section to another
			 * role brings the rules of the source, and the cell gets its own rules back from the mirror.
			 */
			restoreCellRules(changeData, tableCode) {
				const mirror = this.$store.getters.cellRules;
				if (!mirror) {
					return false;
				}
				const {
					guid,
					sectionCode,
					userGroupId,
					rightId,
					values
				} = changeData;
				const ruleIds = CellRulesMirror.getRuleIds(values);
				const ownRuleIds = mirror.get(userGroupId, tableCode);
				if (ruleIds.length === ownRuleIds.length && ruleIds.every(ruleId => ownRuleIds.includes(ruleId))) {
					return false;
				}
				const rightValues = [...values].map(String).filter(value => biconnector_tableAccessPopup.parseRuleValue(value) === null);
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
					guid,
					sectionCode,
					userGroupId,
					rightId,
					values: new Set([...(rightValues.length > 0 ? rightValues : [INHERIT_VALUE]), ...ownRuleIds.map(ruleId => biconnector_tableAccessPopup.toRuleValue(ruleId))])
				});
				return true;
			},
			/**
			 * The cells of tables are clickable only under the flag of row rules: the popup of the module edits them
			 * instead of the built-in one. The value goes back to the widget, the other rows follow by onValueChange.
			 */
			handleValueClick(event) {
				const {
					guid,
					sectionCode,
					right,
					userGroup,
					values,
					bindElement
				} = event.getData() ?? {};
				if (guid !== this.$store.getters.appGuid || sectionCode !== SectionCode.tableGroup || !right) {
					return;
				}
				const tableRow = parseTableRowId(right.id);
				if (!tableRow) {
					return;
				}

				// An inherited table follows the rights of every group it is in: the popup names its group and warns of
				// the others.
				const tableGroups = this.$store.getters.tableGroups ?? [];
				const ownGroup = tableGroups.find(group => group.id === tableRow.groupRightId);
				const inheritedValues = this.getInheritedValues(userGroup?.id, tableRow, tableGroups);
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
					onApply: (newValues, ruleTexts) => {
						this.$store.getters.cellRules?.set(userGroup.id, tableRow.tableCode, CellRulesMirror.getRuleIds(newValues));
						this.addRuleTitles(sectionCode, right.id, tableRow.tableCode, ruleTexts);
						main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
							guid,
							sectionCode,
							userGroupId: userGroup.id,
							rightId: right.id,
							values: newValues
						});
					}
				});
			},
			/**
			 * The item «all roles» of a table row sets one value with its rules for all the shown roles that may be
			 * edited. Rights and rules every role shares come chosen; different ones start from nothing and are kept by
			 * each role while the popup says so, else the chosen ones replace those of every role. The inherited rights
			 * differ between the roles, so the popup shows none. The other rows follow by onValueChange.
			 */
			handleRowValueClick(event) {
				const {
					guid,
					sectionCode,
					right,
					userGroups,
					bindElement
				} = event.getData() ?? {};
				if (guid !== this.$store.getters.appGuid || sectionCode !== SectionCode.tableGroup || !right) {
					return;
				}
				const tableRow = parseTableRowId(right.id);
				if (!tableRow) {
					return;
				}
				const shownGroups = [...(userGroups ?? [])];
				const targets = shownGroups.filter(userGroup => userGroup.isReadOnly !== true);
				const tableGroups = this.$store.getters.tableGroups ?? [];
				const ownGroup = tableGroups.find(group => group.id === tableRow.groupRightId);
				const hasDifferentRules = this.haveDifferentRules(targets, tableRow.tableCode);
				// A rule every role shares is shown as chosen: applying without a change must not take it away.
				const commonRuleIds = hasDifferentRules || targets.length === 0 ? [] : this.getCellRuleIds(targets[0], tableRow.tableCode);
				// The same goes for the rights; different ones are kept by each role until a mode is chosen.
				const rightKeys = new Set(targets.map(userGroup => this.getRightsKey(userGroup)));
				const hasDifferentRights = rightKeys.size > 1;
				const commonRightValues = hasDifferentRights || targets.length === 0 ? [] : this.getRightValues(targets[0]);
				this.openTableAccessPopup({
					tableTitle: right.title,
					tableCode: tableRow.tableCode,
					groupTitle: ownGroup?.name ?? '',
					otherGroupTitles: this.otherGroupTitles(tableRow, tableGroups),
					inheritedValues: null,
					canManageRules: this.$store.getters.canManageRules === true,
					values: new Set([...commonRightValues, ...commonRuleIds.map(ruleId => biconnector_tableAccessPopup.toRuleValue(ruleId))]),
					isReadOnly: targets.length === 0,
					roleScope: {
						count: targets.length > 0 ? targets.length : shownGroups.length
					},
					hasDifferentRules,
					hasDifferentRights,
					bindElement,
					onApply: (newValues, ruleTexts, options) => {
						const ruleIds = CellRulesMirror.getRuleIds(newValues);
						const keepRoleRules = options?.keepRoleRules === true;
						this.addRuleTitles(sectionCode, right.id, tableRow.tableCode, ruleTexts);
						const areRightsSet = [...newValues].some(value => {
							return biconnector_tableAccessPopup.parseRuleValue(value) === null;
						});
						for (const userGroup of targets) {
							// kept, the rules of each role stay its own: only the rights of the window are set
							const roleRuleIds = keepRoleRules ? this.getCellRuleIds(userGroup, tableRow.tableCode) : ruleIds;
							const ruleValues = roleRuleIds.map(ruleId => biconnector_tableAccessPopup.toRuleValue(ruleId));
							const rightValues = areRightsSet ? [...newValues].filter(value => biconnector_tableAccessPopup.parseRuleValue(value) === null) : this.getRightValues(userGroup);
							const values = [...rightValues, ...ruleValues];
							this.$store.getters.cellRules?.set(userGroup.id, tableRow.tableCode, roleRuleIds);
							main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:setAccessRightValues', {
								guid,
								sectionCode,
								userGroupId: userGroup.id,
								rightId: right.id,
								values: new Set(values)
							});
						}
					}
				});
			},
			/**
			 * The sign of the rules in the cells lists their texts, a rule chosen or edited just now among them. Every row
			 * of the table, in each of its groups, may hold the rule: all of them are told, not the clicked one alone.
			 */
			addRuleTitles(sectionCode, rightId, tableCode, ruleTexts) {
				if (!ruleTexts || ruleTexts.size === 0) {
					return;
				}
				const titles = Object.fromEntries([...ruleTexts].map(([ruleId, text]) => [biconnector_tableAccessPopup.toRuleValue(ruleId), text]));
				const rowIds = this.$store.getters.tableRowIdsByCode?.[tableCode] ?? [];
				for (const rowId of new Set([String(rightId), ...rowIds.map(String)])) {
					main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:addValueMarkerTitles', {
						guid: this.$store.getters.appGuid,
						sectionCode,
						rightId: rowId,
						titles
					});
				}
			},
			/**
			 * The rules of a cell are a set: the order of the choice makes no difference. The mirror knows them; without
			 * it, the values the widget hands over do.
			 */
			haveDifferentRules(userGroups, tableCode) {
				const ruleSets = userGroups.map(userGroup => {
					return new Set(this.getCellRuleIds(userGroup, tableCode));
				});
				return ruleSets.some(ruleSet => {
					return ruleSet.size !== ruleSets[0].size || [...ruleSet].some(ruleId => !ruleSets[0].has(ruleId));
				});
			},
			// The values of a cell without its rules: the inherit value, no access or the operations.
			getRightValues(userGroup) {
				return [...(userGroup.values ?? [])].map(String).filter(value => biconnector_tableAccessPopup.parseRuleValue(value) === null);
			},
			// Cells that read alike give the same key: an empty cell inherits, as the inherit value does.
			getRightsKey(userGroup) {
				return [...biconnector_tableAccessPopup.toValues({
					...biconnector_tableAccessPopup.fromValues(this.getRightValues(userGroup)),
					ruleIds: []
				})].sort().join(',');
			},
			getCellRuleIds(userGroup, tableCode) {
				const mirror = this.$store.getters.cellRules;
				return mirror ? mirror.get(userGroup.id, tableCode) : CellRulesMirror.getRuleIds(userGroup.values ?? []);
			},
			// An inherited table follows the rights of every group it is in: the popup warns of the other ones.
			otherGroupTitles(tableRow, tableGroups) {
				return tableGroups.filter(group => {
					return group.id !== tableRow.groupRightId && group.tableCodes.map(String).includes(tableRow.tableCode);
				}).map(group => group.name);
			},
			/**
			 * A table inherits the rights of every group it is in, so its inherited value is their union; no access of
			 * one group gives way to the rights of another. Unknown while the group of the row itself is unknown.
			 */
			getInheritedValues(userGroupId, tableRow, tableGroups) {
				const groupValues = this.$store.getters.groupValues;
				const ownValues = groupValues?.get(userGroupId, tableRow.groupRightId) ?? null;
				if (ownValues === null) {
					return null;
				}
				const values = new Set(ownValues);
				for (const group of tableGroups) {
					if (group.id !== tableRow.groupRightId && group.tableCodes.map(String).includes(tableRow.tableCode)) {
						for (const value of groupValues.get(userGroupId, group.id) ?? []) {
							values.add(value);
						}
					}
				}
				if (values.size > 1) {
					values.delete(biconnector_tableAccessPopup.NO_ACCESS_VALUE);
				}
				return [...values];
			},
			openTableAccessPopup(params) {
				biconnector_tableAccessPopup.TableAccessPopup.open(params);
			},
			handleResetState() {
				this.$store.commit('resetState');
				this.$store.getters.cellRules?.resetToSaved();
				this.$store.getters.groupValues?.resetToSaved();
			}
		},
		template: '<template/>'
	};

	/**
	 * Values of the rows of the groups of tables of the roles, kept aside of the widget, which tells them to nobody:
	 * a table row that inherits follows the row of its group. The saved layer comes from the server, the current one
	 * follows the changes of the rows; the reset of the screen copies the saved layer into the current one.
	 */
	class GroupValuesMirror {
		saved = new Map();
		current = new Map();
		// The roles the server told of: a row without a value has none of the rights for them.
		userGroupIds = new Set();
		// The same for the current screen: the roles of the server and the copies of them made since the reset.
		currentUserGroupIds = new Set();
		// Values of the rows of the groups drawn since the reset, for every role: what the widget shows in a new row.
		defaults = new Map();

		/**
		 * Takes the roles as the template passes them (a list with lists of values) or as the widget hands them back
		 * after the save (a map of roles with maps of values).
		 */
		loadSaved(userGroups) {
			const saved = new Map();
			const userGroupIds = new Set();
			for (const userGroup of toList(userGroups)) {
				if (!userGroup) {
					continue;
				}
				userGroupIds.add(String(userGroup.id));
				for (const accessRight of toList(userGroup.accessRights)) {
					if (!isGroupRowId(accessRight?.id)) {
						continue;
					}
					const key = layerKey(userGroup.id, accessRight.id);
					const values = saved.get(key) ?? [];
					// a row repeated in the list adds its values to the previous one
					for (const value of getRowValues(accessRight)) {
						if (!values.includes(value)) {
							values.push(value);
						}
					}
					saved.set(key, values);
				}
			}
			this.saved = saved;
			this.userGroupIds = userGroupIds;
		}
		resetToSaved() {
			this.current = cloneLayer(this.saved);
			this.currentUserGroupIds = new Set(this.userGroupIds);
			this.defaults = new Map();
		}

		/**
		 * The values of the row of a group for a role; a role known to the screen without a value of the row has none
		 * of the rights. The other rows of a role the screen made itself, a copy for one, are not known: null.
		 * A row of a group drawn on the screen has its default values for any role until the role changes them.
		 */
		get(userGroupId, groupRightId) {
			const values = this.current.get(layerKey(userGroupId, groupRightId)) ?? this.defaults.get(String(groupRightId));
			if (values) {
				return [...values];
			}
			return this.currentUserGroupIds.has(String(userGroupId)) ? [] : null;
		}
		set(userGroupId, groupRightId, values) {
			this.current.set(layerKey(userGroupId, groupRightId), [...values].map(String));
		}

		/**
		 * A group drawn on the screen starts from its default values: the values a removed group under the same
		 * placeholder had are dropped.
		 */
		setDefault(groupRightId, values) {
			this.deleteGroup(groupRightId);
			this.defaults.set(String(groupRightId), [...values].map(String));
		}

		// A group taken off the screen before the save: its values are dropped with its default ones.
		deleteGroup(groupRightId) {
			for (const key of [...this.current.keys()]) {
				if (JSON.parse(key)[1] === String(groupRightId)) {
					this.current.delete(key);
				}
			}
			this.defaults.delete(String(groupRightId));
		}

		/**
		 * A copy of a role gets the current values of the rows of its source; it is not saved, so the saved layer
		 * knows nothing of it.
		 */
		copyUserGroup(sourceUserGroupId, userGroupId) {
			this.current = copyCurrent(this.current, sourceUserGroupId, userGroupId);
			if (this.currentUserGroupIds.has(String(sourceUserGroupId))) {
				this.currentUserGroupIds.add(String(userGroupId));
			} else {
				this.currentUserGroupIds.delete(String(userGroupId));
			}
		}
	}

	/* eslint-disable no-param-reassign */
	class Store {
		// Kept out of the reactive state: the mirror is plain bookkeeping of the rules, nothing is rendered from it.

		// Kept out of the reactive state for the same reason: the values of the rows of the groups for the popup.

		// eslint-disable-next-line max-lines-per-function
		/**
		 * @param defaultValues
		 * @param userGroups The roles as the template passes them: only the mirrors read them, so they stay out of the
		 *     reactive state.
		 */
		static buildStore(defaultValues, userGroups = []) {
			Store.initialGroups = main_core.Runtime.clone(defaultValues.groups);
			Store.initialDashboards = main_core.Runtime.clone(defaultValues.dashboards);
			Store.initialTableGroups = main_core.Runtime.clone(defaultValues.tableGroups);
			Store.cellRules = new CellRulesMirror();
			Store.cellRules.loadSaved(userGroups);
			Store.cellRules.resetToSaved();
			Store.groupValues = new GroupValuesMirror();
			Store.groupValues.loadSaved(userGroups);
			Store.groupValues.resetToSaved();
			Store.initialTableRowIdsByCode = main_core.Runtime.clone(defaultValues.tableRowIdsByCode);
			return ui_vue3_vuex.createStore({
				state() {
					return defaultValues;
				},
				mutations: {
					addGroup(state, group) {
						state.groups.push(group);
					},
					updateGroup(state, data) {
						const updatedGroup = data.group;
						const updatedDashboards = data.dashboards;
						const groupIndex = state.groups.findIndex(item => item.id === updatedGroup.id);
						if (groupIndex < 0) {
							return;
						}
						const group = state.groups[groupIndex];
						group.name = updatedGroup.name;
						group.scopes = updatedGroup.scopes;
						group.dashboardIds = updatedGroup.dashboardIds;
						state.dashboards = updatedDashboards;
						Store.checkModifiedGroups(state.groups, state.dashboards, state.appGuid);
					},
					updateGroupId(state, data) {
						const group = state.groups.find(item => item.id === data.oldId);
						if (group) {
							group.id = data.newId;
						}
					},
					deleteGroup(state, groupId) {
						state.groups = state.groups.filter(group => group.id !== groupId);
					},
					addTableGroup(state, group) {
						state.tableGroups.push(group);
					},
					updateTableGroup(state, updatedGroup) {
						const group = state.tableGroups.find(item => item.id === updatedGroup.id);
						if (!group) {
							return;
						}
						group.name = updatedGroup.name;
						group.tableCodes = [...updatedGroup.tableCodes];
						Store.checkModifiedTableGroups(state.tableGroups, state.appGuid);
					},
					updateTableGroupId(state, data) {
						const group = state.tableGroups.find(item => item.id === data.oldId);
						if (group) {
							group.id = data.newId;
						}
					},
					deleteTableGroup(state, groupId) {
						state.tableGroups = state.tableGroups.filter(group => group.id !== groupId);
					},
					resetState(state) {
						state.groups = Store.initialGroups;
						state.dashboards = Store.initialDashboards;
						state.tableGroups = main_core.Runtime.clone(Store.initialTableGroups);
						// the widget puts back the rows of the load on a reset, the rows built after it go away
						state.tableRowIdsByCode = main_core.Runtime.clone(Store.initialTableRowIdsByCode);
						state.changedTableValues = {};
					},
					setTableRowIds(state, tableRowIdsByCode) {
						state.tableRowIdsByCode = tableRowIdsByCode;
					},
					setGroupTableRowIds(state, {
						groupRightId,
						rowIds
					}) {
						const prefix = `${groupRightId}:`;
						const result = {};
						for (const [tableCode, ids] of Object.entries(state.tableRowIdsByCode)) {
							const kept = ids.filter(id => !id.startsWith(prefix));
							if (kept.length > 0) {
								result[tableCode] = kept;
							}
						}
						for (const [tableCode, ids] of Object.entries(collectTableRowIds(rowIds))) {
							result[tableCode] = [...(result[tableCode] ?? []), ...ids];
						}
						state.tableRowIdsByCode = result;
					},
					setStateAsInitial(state) {
						Store.initialGroups = state.groups;
						Store.initialDashboards = state.dashboards;
						Store.initialTableGroups = main_core.Runtime.clone(state.tableGroups);
						Store.initialTableRowIdsByCode = main_core.Runtime.clone(state.tableRowIdsByCode);
						state.changedTableValues = {};
					},
					setInitialTableValues(state, initialTableValues) {
						state.initialTableValues = initialTableValues;
					},
					rememberTableValues(state, {
						tableCode,
						userGroupId,
						values
					}) {
						state.changedTableValues = {
							...state.changedTableValues,
							[tableCode]: {
								...state.changedTableValues[tableCode],
								[String(userGroupId)]: [...values]
							}
						};
					},
					/**
					 * The widget copies the values of a role without onValueChange: the copy is given the values of the tables
					 * of its source, changed or stored, as its own changes, so a row built later for a table brings them back.
					 */
					copyTableValues(state, {
						sourceUserGroupId,
						userGroupId
					}) {
						const sourceId = String(sourceUserGroupId);
						const copyId = String(userGroupId);
						const result = {
							...state.changedTableValues
						};
						const tableCodes = new Set([...Object.keys(state.initialTableValues ?? {}), ...Object.keys(state.changedTableValues)]);
						for (const tableCode of tableCodes) {
							const values = state.changedTableValues[tableCode]?.[sourceId] ?? state.initialTableValues?.[tableCode]?.[sourceId];
							if (values) {
								result[tableCode] = {
									...result[tableCode],
									[copyId]: [...values]
								};
							}
						}
						state.changedTableValues = result;
					}
				},
				getters: {
					user(state) {
						return state.user;
					},
					canManageRules(state) {
						return state.canManageRules;
					},
					cellRules() {
						return Store.cellRules;
					},
					groupValues() {
						return Store.groupValues;
					},
					tableRowIdsByCode(state) {
						return state.tableRowIdsByCode;
					},
					changedTableValues(state) {
						return state.changedTableValues;
					},
					initialTableValues(state) {
						return state.initialTableValues;
					},
					newGroupPermissions(state) {
						return state.newGroupPermissions;
					},
					groups(state) {
						return state.groups;
					},
					group(state) {
						return groupId => {
							const group = main_core.Runtime.clone(state.groups.find(item => item.id === groupId));
							if (!group) {
								return null;
							}
							return group;
						};
					},
					groupForSave(state) {
						return groupId => {
							const group = main_core.Runtime.clone(state.groups.find(item => item.id === groupId));
							if (!group) {
								return null;
							}
							group.dashboards = [];
							for (const dashboardId of group.dashboardIds) {
								group.dashboards.push(state.dashboards.get(dashboardId));
							}
							delete group.dashboardIds;
							return group;
						};
					},
					dashboards(state) {
						return state.dashboards;
					},
					dashboardScopes(state) {
						return dashboardId => state.dashboards.get(dashboardId)?.scopes ?? null;
					},
					appGuid(state) {
						return state.appGuid;
					},
					newTableGroupPermissions(state) {
						return state.newTableGroupPermissions;
					},
					newTableRowPermission(state) {
						return state.newTableRowPermission;
					},
					tableGroups(state) {
						return state.tableGroups;
					},
					tables(state) {
						return state.tables;
					},
					tableGroup(state) {
						return groupId => {
							const group = state.tableGroups.find(item => item.id === groupId);
							return group ? main_core.Runtime.clone(group) : null;
						};
					},
					tableGroupForSave(state) {
						return groupId => {
							const group = state.tableGroups.find(item => item.id === groupId);
							if (!group) {
								return null;
							}
							return {
								id: group.id,
								name: group.name,
								type: group.type,
								tableCodes: main_core.Runtime.clone(group.tableCodes)
							};
						};
					}
				}
			});
		}
		static checkModifiedGroups(currentGroups, currentDashboards, appGuid) {
			const modifiedGroupIds = new Set();
			for (const currentGroup of currentGroups) {
				const initialGroup = Store.initialGroups.find(item => item.id === currentGroup.id);
				if (!initialGroup) {
					modifiedGroupIds.add(currentGroup.id);
					continue;
				}
				if (currentGroup.name !== initialGroup.name) {
					modifiedGroupIds.add(currentGroup.id);
					continue;
				}
				if (initialGroup.dashboardIds.length !== currentGroup.dashboardIds.length) {
					modifiedGroupIds.add(currentGroup.id);
					continue;
				}
				if (!Store.areSetsEqual(new Set(initialGroup.scopes.map(scope => scope.code)), new Set(currentGroup.scopes.map(scope => scope.code)))) {
					modifiedGroupIds.add(currentGroup.id);
				}
			}
			const modifiedDashboardIds = new Set();
			for (const currentDashboard of currentDashboards.values()) {
				const initialDashboard = Store.initialDashboards.get(currentDashboard.id);
				if (!initialDashboard) {
					modifiedDashboardIds.add(currentDashboard.id);
					continue;
				}
				if (!Store.areSetsEqual(new Set(initialDashboard.scopes.map(scope => scope.code)), new Set(currentDashboard.scopes.map(scope => scope.code)))) {
					modifiedDashboardIds.add(currentDashboard.id);
				}
			}
			for (const group of currentGroups) {
				let hasModifiedDashboards = false;
				for (const dashboardId of group.dashboardIds) {
					hasModifiedDashboards = hasModifiedDashboards || modifiedDashboardIds.has(dashboardId);
				}
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:markRightAsModified', {
					guid: appGuid,
					sectionCode: SectionCode.dashboardGroup,
					rightId: group.id,
					isModified: modifiedGroupIds.has(group.id) || hasModifiedDashboards
				});
			}
		}
		static checkModifiedTableGroups(currentGroups, appGuid) {
			for (const currentGroup of currentGroups) {
				const initialGroup = Store.initialTableGroups.find(item => item.id === currentGroup.id);
				const isModified = !initialGroup || initialGroup.name !== currentGroup.name || !Store.areSetsEqual(new Set(initialGroup.tableCodes), new Set(currentGroup.tableCodes));
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:markRightAsModified', {
					guid: appGuid,
					sectionCode: SectionCode.tableGroup,
					rightId: currentGroup.id,
					isModified
				});
			}
		}
		static areSetsEqual(setA, setB) {
			if (setA.size !== setB.size) {
				return false;
			}
			for (const item of setA) {
				if (!setB.has(item)) {
					return false;
				}
			}
			return true;
		}
	}

	class Permissions {
		static init(params) {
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
				appGuid
			} = params;
			const state = {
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
				canManageRules: canManageRowRules === true
			};
			const permissionsApp = ui_vue3.BitrixVue.createApp({
				name: 'BIConnectorRights',
				data() {
					return {};
				},
				components: {
					PermissionsApp
				},
				computed: {
					componentName() {
						return PermissionsApp;
					}
				},
				template: `
				<PermissionsApp/>
			`
			});
			const store = Store.buildStore(state, userGroups ?? []);
			permissionsApp.use(store);
			permissionsApp.mount('#bx-biconnector-role-main2');
		}
		static getTableSectionRightIds(accessRights) {
			const section = (accessRights ?? []).find(item => item.sectionCode === SectionCode.tableGroup);
			return (section?.rights ?? []).map(right => String(right.id));
		}
	}

	exports.Permissions = Permissions;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX.Vue3, BX.BIConnector, BX, BX.Event, BX.BIConnector, BX.BIConnector, BX.BIConnector, BX.Vue3.Vuex);
//# sourceMappingURL=script.js.map

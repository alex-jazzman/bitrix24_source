/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_popup, ui_vue3, ui_a11y, ui_vue3_vuex, biconnector_errorMessage, ui_iconSet_api_vue, ui_notification, ui_iconSet_outline, ui_vue3_components_button, ui_entitySelector, ui_vue3_directives_hint) {
	'use strict';

	const TableGroupType = Object.freeze({
		system: 'SYSTEM',
		custom: 'CUSTOM'
	});
	const TableType = Object.freeze({
		system: 'SYSTEM',
		custom: 'CUSTOM'
	});
	const TABLE_GROUP_POPUP_ID = 'biconnector-table-group';
	const TableGroupPopupEvent = Object.freeze({
		GroupUpdated: 'BIConnector.TableGroupPopup:onGroupUpdated',
		GroupSaved: 'BIConnector.TableGroupPopup:onGroupSaved',
		PopupClose: 'BIConnector.TableGroupPopup:onPopupClose'
	});

	const NEW_GROUP_ID_PREFIX = 'new_';
	const areSetsEqual = (setA, setB) => {
		if (setA.size !== setB.size) {
			return false;
		}
		for (const item of setA) {
			if (!setB.has(item)) {
				return false;
			}
		}
		return true;
	};
	class Store {
		static initialGroup;
		static buildStore(defaultValues) {
			Store.initialGroup = main_core.Runtime.clone(defaultValues.group);
			return ui_vue3_vuex.createStore({
				state() {
					return defaultValues;
				},
				mutations: {
					setGroupName(state, groupName) {
						state.group.name = groupName.trim();
					},
					setEmptyGroupName(state, groupName) {
						state.group.name = groupName;
						Store.initialGroup.name = groupName;
					},
					addTable(state, tableCode) {
						if (state.group.tableCodes.includes(tableCode)) {
							return;
						}
						state.group.tableCodes.push(tableCode);
					},
					removeTable(state, tableCode) {
						state.group.tableCodes = state.group.tableCodes.filter(code => code !== tableCode);
					}
				},
				getters: {
					groupName(state) {
						return state.group.name;
					},
					isSystemGroup(state) {
						return state.group.type === TableGroupType.system;
					},
					isSaveEnabled(state) {
						return state.saveEnabled === true;
					},
					isNewGroup(state) {
						return String(state.group.id ?? '').startsWith(NEW_GROUP_ID_PREFIX);
					},
					groupTableCodes(state) {
						return state.group.tableCodes;
					},
					groupTables(state) {
						return state.group.tableCodes.map(code => state.tables.get(code)).filter(table => table !== undefined);
					},
					isOnlyGroupOfTable(state) {
						return tableCode => !state.otherGroups.some(group => group.tableCodes.includes(tableCode));
					},
					tablesLeftWithoutGroup(state, getters) {
						return Store.initialGroup.tableCodes.filter(code => !state.group.tableCodes.includes(code) && getters.isOnlyGroupOfTable(code));
					},
					groupData(state) {
						return {
							id: state.group.id,
							name: state.group.name,
							type: state.group.type,
							tableCodes: state.group.tableCodes
						};
					},
					isTitleEdited(state) {
						return state.group.name !== Store.initialGroup.name;
					},
					isTableListEdited(state) {
						return !areSetsEqual(new Set(Store.initialGroup.tableCodes), new Set(state.group.tableCodes));
					}
				}
			});
		}
	}

	const SYSTEM_TABLE_ICON_PATH = '/bitrix/images/biconnector/database-connections/system.svg';
	const CUSTOM_TABLE_ICON_PATH = '/bitrix/images/biconnector/superset-dashboard-selector/icon-type-custom.webp';
	const getTableIconPath = tableType => {
		return tableType === TableType.custom ? CUSTOM_TABLE_ICON_PATH : SYSTEM_TABLE_ICON_PATH;
	};
	const getTableLabel = table => {
		return `${table.name} (${table.code})`;
	};

	const TableItem = {
		name: 'BIConnectorTableGroupTableItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			table: {
				type: Object,
				required: true
			}
		},
		emits: ['onTableRemove'],
		computed: {
			iconSet() {
				return ui_iconSet_api_vue.Outline;
			},
			iconPath() {
				return getTableIconPath(this.table.type);
			},
			label() {
				return getTableLabel(this.table);
			},
			removeLabel() {
				return main_core.Loc.getMessage('BI_TABLE_GROUP_TABLE_REMOVE_ARIA', {
					'#NAME#': this.label
				}) ?? '';
			}
		},
		methods: {
			handleRemoveClick() {
				this.$emit('onTableRemove', {
					code: this.table.code
				});
			}
		},
		template: `
		<div class="biconnector-table-group-item">
			<img
				class="biconnector-table-group-item__icon"
				:src="iconPath"
				width="32"
				height="32"
				alt=""
			>
			<div class="biconnector-table-group-item__name" :title="label">{{ label }}</div>
			<button
				type="button"
				class="biconnector-table-group-item__remove"
				:aria-label="removeLabel"
				@click="handleRemoveClick"
			>
				<BIcon
					:name="iconSet.CROSS_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				/>
			</button>
		</div>
	`
	};

	const TABLE_ENTITY_ID = 'biconnector-table';
	const DIALOG_HEIGHT = 370;
	const ADD_BUTTON_ID = 'biconnector-table-group-add-table';
	const SCREEN_MARGIN = 16;
	const MIN_DIALOG_HEIGHT = 120;
	function fitDialogHeight(targetNode, maxHeight) {
		const room = window.innerHeight - targetNode.getBoundingClientRect().bottom - SCREEN_MARGIN * 2;
		return Math.max(Math.min(maxHeight, Math.floor(room)), Math.min(maxHeight, MIN_DIALOG_HEIGHT));
	}
	const TableSelector = {
		name: 'BIConnectorTableGroupTableSelector',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['onTablesChange', 'onTableDeselect'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				addButtonId: ADD_BUTTON_ID
			};
		},
		data() {
			return {
				bypassDeselectHandler: false
			};
		},
		created() {
			this.dialog = null;
		},
		mounted() {
			this.initDialog();
		},
		beforeUnmount() {
			this.dialog?.destroy();
			this.dialog = null;
		},
		methods: {
			initDialog() {
				this.dialog = new ui_entitySelector.Dialog({
					id: 'biconnector-table-group-selector',
					targetNode: this.$refs.addTableButton,
					width: 400,
					height: DIALOG_HEIGHT,
					dropdownMode: true,
					popupOptions: {
						ariaLabelledBy: ADD_BUTTON_ID,
						className: 'biconnector-table-group-selector-dialog',
						events: {
							onAfterClose: () => this.returnFocusFromDialog()
						}
					},
					enableSearch: true,
					entities: [{
						id: TABLE_ENTITY_ID,
						dynamicLoad: true,
						dynamicSearch: true
					}],
					preselectedItems: this.$store.getters.groupTableCodes.map(code => [TABLE_ENTITY_ID, code]),
					events: {
						'Item:onSelect': event => {
							const item = event.getData().item;
							this.$store.commit('addTable', item.getId());
							this.$emit('onTablesChange');
						},
						'Item:onDeselect': event => {
							if (this.bypassDeselectHandler) {
								return;
							}
							const item = event.getData().item;
							this.$store.commit('removeTable', item.getId());
							this.$emit('onTableDeselect', {
								code: item.getId()
							});
							this.$emit('onTablesChange');
						}
					}
				});
			},
			handleAddClick() {
				void this.dialog.setHeight(fitDialogHeight(this.$refs.addTableButton, DIALOG_HEIGHT));
				this.dialog.show();
			},
			isDialogOpen() {
				return this.dialog?.isOpen() ?? false;
			},
			returnFocusFromDialog() {
				if (this.dialog === null) {
					return;
				}
				const active = document.activeElement;
				const container = this.dialog.getPopup().getPopupContainer();
				if (active === null || active === document.body || container.contains(active)) {
					this.focusAddButton();
				}
			},
			focusAddButton() {
				this.$refs.addButton?.button?.getContainer()?.focus({
					preventScroll: true
				});
			},
			deselect(tableCode) {
				this.bypassDeselectHandler = true;
				this.dialog?.getItem({
					entityId: TABLE_ENTITY_ID,
					id: tableCode
				})?.deselect();
				this.bypassDeselectHandler = false;
				this.dialog?.setPreselectedItems(this.dialog.getPreselectedItems().filter(([entityId, id]) => {
					return entityId !== TABLE_ENTITY_ID || String(id) !== tableCode;
				}));
			}
		},
		template: `
		<div class="biconnector-table-group__add-table" ref="addTableButton">
			<UiButton
				:id="addButtonId"
				ref="addButton"
				:text="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_ADD_TABLE')"
				:size="ButtonSize.MEDIUM"
				:style="AirButtonStyle.TINTED"
				:leftIcon="ButtonIcon.ADD"
				@click="handleAddClick"
			/>
		</div>
	`
	};

	const TitleEditor = {
		name: 'BIConnectorTableGroupTitleEditor',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		inject: {
			escapeLock: {
				default: () => ({
					lock: () => {},
					unlock: () => {}
				})
			}
		},
		props: {
			canEdit: {
				type: Boolean,
				required: true
			}
		},
		emits: ['onNameUpdate'],
		data() {
			return {
				editMode: false,
				nameBeforeEdit: ''
			};
		},
		computed: {
			groupName() {
				return this.$store.getters.groupName;
			},
			isNewGroup() {
				return this.$store.getters.isNewGroup;
			},
			namePlaceholder() {
				return this.isNewGroup ? this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_NEW') : '';
			},
			displayedName() {
				return this.groupName || this.namePlaceholder;
			},
			iconSet() {
				return ui_iconSet_api_vue.Outline;
			},
			systemNameHint() {
				return {
					text: this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_SYSTEM_NAME_HINT'),
					popupOptions: {
						bindOptions: {
							position: 'bottom'
						},
						width: 220,
						offsetLeft: 40,
						angle: {
							position: 'top',
							offset: 0
						}
					}
				};
			}
		},
		methods: {
			handleNameInput(event) {
				this.$store.commit('setGroupName', event.target.value);
			},
			setEditMode() {
				this.nameBeforeEdit = this.groupName;
				this.editMode = true;
				this.escapeLock.lock();
				this.$nextTick(() => {
					this.$refs.nameInput.focus();
				});
			},
			setViewMode({
				byEscape = false
			} = {}) {
				if (!this.editMode) {
					return false;
				}
				this.editMode = false;
				this.escapeLock.unlock({
					byEscape
				});
				if (this.groupName === '') {
					this.restoreName();
				}
				if (this.groupName !== this.nameBeforeEdit) {
					this.$emit('onNameUpdate');
				}
				return true;
			},
			handleNameKeyDown(event) {
				if (event.key !== 'Enter' && event.key !== 'Escape' || event.isComposing) {
					return;
				}
				event.preventDefault();
				if (this.setViewMode({
					byEscape: event.key === 'Escape'
				})) {
					this.$nextTick(() => {
						this.$refs.editButton?.focus();
					});
				}
			},
			restoreName() {
				if (this.nameBeforeEdit === '') {
					this.$store.commit('setEmptyGroupName', this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_NEW'));
					return;
				}
				this.$store.commit('setGroupName', this.nameBeforeEdit);
			}
		},
		template: `
		<div class="biconnector-table-group-title-editor">
			<template v-if="canEdit">
				<input
					v-if="editMode"
					class="biconnector-table-group-title-editor__input"
					ref="nameInput"
					:value="groupName"
					:placeholder="namePlaceholder"
					:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_INPUT_ARIA')"
					@input="handleNameInput"
					@blur="setViewMode()"
					@keydown="handleNameKeyDown"
				>
				<template v-else>
					<div class="biconnector-table-group-title-editor__name">{{ displayedName }}</div>
					<button
						type="button"
						class="biconnector-table-group-title-editor__edit-icon"
						:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_EDIT_ARIA')"
						ref="editButton"
						@click="setEditMode"
					>
						<BIcon
							:name="iconSet.EDIT_L"
							:size="20"
							color="var(--ui-color-base-4)"
							aria-hidden="true"
						/>
					</button>
				</template>
			</template>
			<div class="biconnector-table-group-title-editor__name" v-hint="systemNameHint" v-else>
				{{ displayedName }}
			</div>
		</div>
	`
	};

	const COVERAGE_ERROR_CODE = 'BICONNECTOR_TABLES_WITHOUT_GROUP';
	function getCoverageRefusalHtml(response) {
		const errors = response?.errors;
		if (!Array.isArray(errors)) {
			return null;
		}
		const refusal = errors.find(error => {
			return main_core.Type.isObjectLike(error) && error.code === COVERAGE_ERROR_CODE && error.userFacing === true && main_core.Type.isStringFilled(error.message);
		});
		return refusal ? refusal.message : null;
	}
	const SCROLL_FROM_ROW = 8;
	const SCROLL_FROM_ROW_WITH_FOOTER = SCROLL_FROM_ROW - 1;
	const App = {
		name: 'BIConnectorTableGroupApp',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TableItem,
			TableSelector,
			TitleEditor,
			UiButton: ui_vue3_components_button.Button
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isSaving: false
			};
		},
		computed: {
			tables() {
				return this.$store.getters.groupTables;
			},
			tableCodes() {
				return this.tables.map(table => table.code);
			},
			isSystemGroup() {
				return this.$store.getters.isSystemGroup;
			},
			isGroupEmpty() {
				return this.tables.length === 0;
			},
			isSaveEnabled() {
				return this.$store.getters.isSaveEnabled;
			},
			tablesLeftWithoutGroup() {
				return this.$store.getters.tablesLeftWithoutGroup;
			},
			isSaveBlocked() {
				return this.isSaveEnabled && this.tablesLeftWithoutGroup.length > 0;
			},
			lastGroupWarningPhraseId() {
				return this.isSaveEnabled ? 'BI_TABLE_GROUP_LAST_GROUP_BLOCKS_SAVE' : 'BI_TABLE_GROUP_LAST_GROUP_WARNING';
			},
			isTableListScrollable() {
				return this.tables.length >= (this.isSaveEnabled ? SCROLL_FROM_ROW_WITH_FOOTER : SCROLL_FROM_ROW);
			},
			iconSet() {
				return ui_iconSet_api_vue.Outline;
			},
			saveBlockedReasonId() {
				return `biconnector-table-group-save-blocked-${this.$.uid}`;
			}
		},
		watch: {
			tableCodes(codes, previousCodes) {
				const addedCodes = codes.filter(code => !previousCodes.includes(code));
				if (addedCodes.length > 0) {
					this.scrollToTable(addedCodes[addedCodes.length - 1]);
				}
			},
			isSaveBlocked() {
				this.syncSaveButtonState();
			},
			isSaving() {
				this.syncSaveButtonState();
			}
		},
		mounted() {
			this.syncSaveButtonState();
		},
		methods: {
			syncSaveButtonState() {
				const button = this.$refs.saveButton?.button?.getContainer();
				if (!button) {
					return;
				}
				if (this.isSaving) {
					main_core.Dom.addClass(button, ui_vue3_components_button.ButtonState.WAITING);
				} else {
					main_core.Dom.removeClass(button, ui_vue3_components_button.ButtonState.WAITING);
				}
				main_core.Dom.attr(button, 'aria-disabled', this.isSaving ? 'true' : null);
				main_core.Dom.attr(button, 'aria-describedby', this.isSaveBlocked ? this.saveBlockedReasonId : null);
			},
			scrollToTable(tableCode) {
				this.$nextTick(() => {
					const index = this.tables.findIndex(table => table.code === tableCode);
					const row = this.$refs.tableList?.children[index];
					row?.scrollIntoView({
						block: 'nearest'
					});
				});
			},
			focusSaveButton() {
				this.$refs.saveButton?.button?.getContainer()?.focus();
			},
			updateGroup() {
				if (this.isSaveEnabled) {
					return;
				}
				main_core_events.EventEmitter.emit(TableGroupPopupEvent.GroupUpdated, {
					group: main_core.Runtime.clone(this.$store.getters.groupData)
				});
			},
			saveGroup() {
				if (this.isSaving) {
					return;
				}
				this.ensureNewGroupName();
				this.isSaving = true;
				main_core.ajax.runAction('biconnector.TableGroup.save', {
					data: {
						group: {
							id: this.$store.getters.groupData.id,
							name: this.$store.getters.groupName
						},
						tableCodes: [...this.$store.getters.groupTableCodes]
					}
				}).then(() => {
					this.isSaving = false;
					this.closePopup();
					ui_a11y.LiveAnnouncer.announce(this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_SAVED_ARIA'));
					main_core_events.EventEmitter.emit(TableGroupPopupEvent.GroupSaved, {
						group: main_core.Runtime.clone(this.$store.getters.groupData),
						isTitleEdited: this.$store.getters.isTitleEdited,
						isTableListEdited: this.$store.getters.isTableListEdited
					});
				}).catch(response => {
					this.isSaving = false;
					this.$nextTick(() => this.focusSaveButton());
					ui_notification.Center.notify({
						content: getCoverageRefusalHtml(response) ?? biconnector_errorMessage.resolveErrorHtml(response, this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_SAVE_ERROR'))
					});
				});
			},
			ensureNewGroupName() {
				if (this.$store.getters.isNewGroup && !this.$store.getters.groupName) {
					this.$store.commit('setEmptyGroupName', this.$Bitrix.Loc.getMessage('BI_TABLE_GROUP_NAME_NEW'));
				}
			},
			handleTableRemove(event) {
				const index = this.tables.findIndex(table => table.code === event.code);
				this.removeTable(event.code);
				this.warnIfTableLeftEveryGroup(event.code);
				this.focusAfterRemoval(index);
			},
			focusAfterRemoval(index) {
				this.$nextTick(() => {
					if (this.$refs.tableSelector?.isDialogOpen?.()) {
						return;
					}
					const removeButtons = [...(this.$refs.tableList?.querySelectorAll('.biconnector-table-group-item__remove') ?? [])];
					const target = removeButtons[index] ?? removeButtons[index - 1];
					if (target) {
						target.focus({
							preventScroll: true
						});
						return;
					}
					this.$refs.tableSelector?.focusAddButton?.();
				});
			},
			handleTableDeselect(event) {
				this.warnIfTableLeftEveryGroup(event.code);
			},
			warnIfTableLeftEveryGroup(tableCode) {
				if (this.tablesLeftWithoutGroup.includes(tableCode)) {
					this.notifyTableLeftEveryGroup(tableCode);
				}
			},
			notifyTableLeftEveryGroup(tableCode) {
				const table = this.$store.state.tables.get(tableCode);
				ui_notification.Center.notify({
					content: main_core.Text.encode(this.$Bitrix.Loc.getMessage(this.lastGroupWarningPhraseId, {
						'#TABLE#': table ? getTableLabel(table) : tableCode
					}))
				});
			},
			removeTable(tableCode) {
				this.$store.commit('removeTable', tableCode);
				this.$refs.tableSelector.deselect(tableCode);
				this.updateGroup();
			},
			closePopup() {
				main_popup.PopupManager.getPopupById(TABLE_GROUP_POPUP_ID)?.close();
			}
		},
		template: `
		<div class="biconnector-table-group__header">
			<TitleEditor :can-edit="!isSystemGroup" @on-name-update="updateGroup"/>
			<div class="biconnector-table-group__header-controls">
				<button
					type="button"
					class="biconnector-table-group__close"
					:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_CLOSE_ARIA')"
					@click="closePopup"
				>
					<BIcon
						:name="iconSet.CROSS_L"
						:size="20"
						color="var(--ui-color-base-4)"
						aria-hidden="true"
					/>
				</button>
			</div>
		</div>
		<div class="biconnector-table-group__panel">
			<TableSelector
				ref="tableSelector"
				@on-table-deselect="handleTableDeselect"
				@on-tables-change="updateGroup"
			/>
		</div>
		<div class="biconnector-table-group__empty" v-if="isGroupEmpty">
			<div class="biconnector-table-group__empty-image"></div>
			<div class="biconnector-table-group__empty-title">
				{{ $Bitrix.Loc.getMessage('BI_TABLE_GROUP_EMPTY_TITLE') }}
			</div>
			<div class="biconnector-table-group__empty-subtitle">
				{{ $Bitrix.Loc.getMessage('BI_TABLE_GROUP_EMPTY_SUBTITLE') }}
			</div>
		</div>
		<div
			class="biconnector-table-group__list"
			:class="{ '--scrollable': isTableListScrollable }"
			ref="tableList"
			v-else
		>
			<TableItem
				v-for="table of tables"
				:key="table.code"
				:table="table"
				@on-table-remove="handleTableRemove"
			/>
		</div>
		<div class="biconnector-table-group__footer" v-if="isSaveEnabled">
			<UiButton
				:text="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_SAVE')"
				:size="ButtonSize.LARGE"
				:style="AirButtonStyle.FILLED"
				:disabled="isSaveBlocked"
				ref="saveButton"
				@click="saveGroup"
			/>
			<UiButton
				:text="$Bitrix.Loc.getMessage('BI_TABLE_GROUP_SAVE_CANCEL')"
				:size="ButtonSize.LARGE"
				:style="AirButtonStyle.PLAIN"
				@click="closePopup"
			/>
			<span :id="saveBlockedReasonId" hidden>
				{{ $Bitrix.Loc.getMessage('BI_TABLE_GROUP_SAVE_BLOCKED_ARIA') }}
			</span>
		</div>
	`
	};

	const NEW_GROUP_ID = 'new_T0';
	const POPUP_CLASS = 'biconnector-table-group-popup';
	const buildState = appParams => {
		const group = appParams.groups.find(item => item.id === appParams.groupId) ?? {
			id: NEW_GROUP_ID,
			name: '',
			type: TableGroupType.custom,
			tableCodes: []
		};
		return {
			group,
			otherGroups: appParams.groups.filter(item => item.id !== group.id),
			tables: new Map(appParams.tables.map(table => [table.code, table])),
			saveEnabled: appParams.saveEnabled === true
		};
	};
	class TableGroupPopup {
		static open(appParams) {
			const store = Store.buildStore(buildState(appParams));
			const app = ui_vue3.BitrixVue.createApp(App);
			app.use(store);
			app.provide('escapeLock', {
				lock: () => TableGroupPopup.lockEscape(),
				unlock: (options = {}) => TableGroupPopup.unlockEscape(options)
			});
			const container = main_core.Tag.render`
			<div class="biconnector-table-group --ui-context-content-light"></div>
		`;
			const popup = new main_popup.Popup({
				id: TABLE_GROUP_POPUP_ID,
				className: POPUP_CLASS,
				ariaLabel: main_core.Loc.getMessage('BI_TABLE_GROUP_POPUP_ARIA') ?? undefined,
				focusTrap: {
					initialFocus: () => TableGroupPopup.focusOnOpen(container)
				},
				closeByEsc: true,
				width: 800,
				height: 560,
				overlay: true,
				closeIcon: false,
				autoHide: true,
				padding: 0,
				cacheable: false,
				content: container,
				events: {
					onPopupClose: () => {
						main_core_events.EventEmitter.emit(TableGroupPopupEvent.PopupClose, {
							group: store.getters.groupData,
							isTitleEdited: store.getters.isTitleEdited,
							isTableListEdited: store.getters.isTableListEdited
						});
						app.unmount();
					}
				}
			});
			app.mount(container);
			popup.show();
		}
		static focusOnOpen(container) {
			const target = ui_a11y.FocusNavigator.getFirst(container);
			if (!target) {
				return null;
			}
			main_core.Dom.attr(target, 'data-bic-initial-focus', 'true');
			main_core.Event.bind(target, 'blur', () => main_core.Dom.attr(target, 'data-bic-initial-focus', null), {
				once: true
			});
			target.focus({
				preventScroll: true
			});
			return target;
		}
		static lockEscape() {
			main_popup.PopupManager.getPopupById(TABLE_GROUP_POPUP_ID)?.setClosingByEsc(false);
		}
		static unlockEscape({
			byEscape = false
		} = {}) {
			const unlock = () => {
				main_popup.PopupManager.getPopupById(TABLE_GROUP_POPUP_ID)?.setClosingByEsc(true);
			};
			if (!byEscape) {
				unlock();
				return;
			}
			const onKeyUp = event => {
				if (event.key !== 'Escape') {
					return;
				}
				main_core.Event.unbind(document, 'keyup', onKeyUp, true);
				unlock();
			};
			main_core.Event.bind(document, 'keyup', onKeyUp, true);
		}
	}

	exports.TableGroupPopup = TableGroupPopup;
	exports.TableGroupType = TableGroupType;

})(this.BX.BIConnector = this.BX.BIConnector || {}, BX, BX.Event, BX.Main, BX.Vue3, BX.UI.Accessibility, BX.Vue3.Vuex, BX.BIConnector, BX.UI.IconSet, BX.UI.Notification, window, BX.Vue3.Components, BX.UI.EntitySelector, BX.Vue3.Directives);
//# sourceMappingURL=table-group.bundle.js.map

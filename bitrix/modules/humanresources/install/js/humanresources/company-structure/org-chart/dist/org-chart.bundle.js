/* eslint-disable */
this.BX = this.BX || {};
this.BX.Humanresources = this.BX.Humanresources || {};
(function (exports, main_core_events, ui_vue3, ui_vue3_pinia, main_core, ui_confetti, ui_canvas, humanresources_companyStructure_api, humanresources_companyStructure_orgChart, humanresources_companyStructure_structureComponents, ui_iconSet_api_core, humanresources_companyStructure_utils, humanresources_companyStructure_permissionChecker, ui_iconSet_main, ui_iconSet_crm, humanresources_companyStructure_chartStore, ui_entitySelector, ui_iconSet_api_vue, ui_analytics, ui_notification, humanresources_companyStructure_userManagementDialog, ui_dialogs_messagebox, ui_buttons, humanresources_companyStructure_departmentContent, ui_forms, humanresources_companyStructure_chartWizard) {
	'use strict';

	const events = Object.freeze({
		HR_DEPARTMENT_CONNECT: 'hr-department-connect',
		HR_DEPARTMENT_DISCONNECT: 'hr-department-disconnect',
		HR_DEPARTMENT_ADAPT_SIBLINGS: 'hr-department-adapt-siblings',
		HR_DEPARTMENT_ADAPT_CONNECTOR_HEIGHT: 'hr-department-adapt-connector-height',
		HR_DEPARTMENT_FOCUS: 'hr-department-focus',
		HR_DEPARTMENT_CONTROL: 'hr-department-control',
		HR_DEPARTMENT_MENU_CLOSE: 'hr-department-menu-close',
		HR_ORG_CHART_CLOSE_BY_ESC: 'SidePanel.Slider:onCloseByEsc',
		HR_ORG_CHART_CLOSE: 'SidePanel.Slider:onClose',
		HR_FIRST_POPUP_SHOW: 'HR.company-structure:first-popup-showed',
		HR_DRAG_ENTITY: 'hr-drag-entity',
		HR_DROP_ENTITY: 'hr-drop-entity',
		HR_ORG_CHART_TRANSFORM_CANVAS: 'hr-org-chart-transform-canvas',
		HR_DEPARTMENT_SLIDER_ON_MESSAGE: 'SidePanel.Slider:onMessage',
		HR_ORG_CHART_LOCATE_TO_DEPARTMENT: 'hr-org-chart-locate-to-department',
		HR_ENTITY_TOGGLE_ELEMENTS: 'hr-entity-toggle-elements',
		HR_ENTITY_SHOW_WIZARD: 'hr-entity-show-wizard',
		HR_ENTITY_REMOVE: 'hr-entity-remove',
		HR_PUBLIC_FOCUS_NODE: 'HumanResources.CompanyStructure:focusNode',
		INTRANET_USER_MINIPROFILE_CLOSE: 'Intranet.User.MiniProfile:close',
		HR_USER_DRAG_START: 'HumanResources.User:dragStart',
		HR_USER_DRAG_MOVE: 'HumanResources.User:dragMove',
		HR_USER_DRAG_DROP: 'HumanResources.User:drop',
		HR_USER_DRAG_END: 'HumanResources.User:dragEnd',
		HR_USER_DRAG_ENTER_NODE: 'HumanResources.User:dragEnterNode',
		HR_USER_DRAG_LEAVE_NODE: 'HumanResources.User:dragLeaveNode'
	});
	const detailPanelWidth = 364;

	const MenuOption$1 = Object.freeze({
		addDepartment: 'add-department',
		addEmployee: 'add-employee'
	});

	// @vue/component
	const AddButton = {
		name: 'AddButton',
		components: {
			RouteActionMenu: humanresources_companyStructure_structureComponents.RouteActionMenu
		},
		emits: ['addDepartment'],
		data() {
			return {
				actionMenu: {
					visible: false
				}
			};
		},
		computed: {
			MenuOption() {
				return MenuOption$1;
			}
		},
		mounted() {
			const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			if (!permissionChecker) {
				return;
			}
			this.dropdownItems = [{
				id: MenuOption$1.addDepartment,
				title: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_ADD_BUTTON_MENU_ADD_DEPARTMENT_TITLE'),
				description: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_ADD_BUTTON_MENU_ADD_DEPARTMENT_DESCR'),
				bIcon: {
					name: ui_iconSet_api_core.Main.CUBE_PLUS,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permission: {
					action: humanresources_companyStructure_permissionChecker.PermissionActions.departmentCreate
				}
			}, {
				id: MenuOption$1.addEmployee,
				title: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_ADD_BUTTON_MENU_ADD_EMPLOYEE_TITLE'),
				description: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_ADD_BUTTON_MENU_ADD_EMPLOYEE_DESCR'),
				bIcon: {
					name: ui_iconSet_api_core.CRM.PERSON_PLUS_2,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permission: {
					action: humanresources_companyStructure_permissionChecker.PermissionActions.employeeAddToDepartment
				}
			}];
			this.dropdownItems = this.dropdownItems.filter(item => {
				if (!item.permission) {
					return false;
				}
				return permissionChecker.hasPermissionOfAction(item.permission.action);
			});
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			addDepartment() {
				this.$emit('addDepartment');
			},
			actionMenuItemClickHandler(actionId) {
				if (actionId === MenuOption$1.addDepartment) {
					this.$emit('addDepartment');
				}
			}
		},
		template: `
		<div
			class="ui-btn ui-btn-success ui-btn-round ui-btn-sm humanresources-title-panel__add-button"
			data-test-id="hr-org-chart_title-panel__add-button"
			@click="addDepartment"
		>
			{{ loc('HUMANRESOURCES_COMPANY_STRUCTURE_ADD_BUTTON') }}
		</div>
	`
	};

	const createTreeDataStore = treeData => {
		const dataMap = new Map();
		treeData.forEach(item => {
			const {
				id,
				parentId,
				colorName,
				entityType
			} = item;
			const mapItem = dataMap.get(id) ?? {};
			const teamColor = humanresources_companyStructure_utils.getNodeColorSettings(colorName, entityType);
			dataMap.set(id, {
				...mapItem,
				...item,
				teamColor
			});
			if (parentId === 0) {
				return;
			}
			const mapParentItem = dataMap.get(parentId) ?? {};
			const children = mapParentItem.children ?? [];
			dataMap.set(parentId, {
				...mapParentItem,
				children: [...children, id]
			});
		});
		return dataMap;
	};
	const chartAPI = {
		removeDepartment: id => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.Node.delete', {
				nodeId: id
			});
		},
		getDepartmentsData: () => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.get', {}, {
				tool: 'structure',
				category: 'structure',
				event: 'open_structure'
			});
		},
		getCurrentDepartments: () => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.Node.current');
		},
		getDictionary: () => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.dictionary');
		},
		getUserId: () => {
			return humanresources_companyStructure_api.getData('humanresources.api.User.getCurrentId');
		},
		firstTimeOpened: () => {
			return humanresources_companyStructure_api.postData('humanresources.api.User.firstTimeOpen');
		},
		updateDepartment: (nodeId, parentId) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.update', {
				nodeId,
				parentId,
				name: null
			});
		},
		changeOrder: (draggedId, direction, count) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.changeOrder', {
				nodeId: draggedId,
				direction,
				count
			});
		},
		createTreeDataStore
	};

	const OrgChartActions = {
		applyData: (departments, currentDepartments, userId, structureMap, multipleUsers) => {
			const store = humanresources_companyStructure_chartStore.useChartStore();
			store.$patch({
				departments,
				currentDepartments,
				userId,
				searchedUserId: userId,
				structureMap,
				multipleUsers
			});
		},
		focusDepartment: departmentId => {
			const store = humanresources_companyStructure_chartStore.useChartStore();
			store.focusedNode = departmentId;
		},
		searchUserInDepartment: userId => {
			const store = humanresources_companyStructure_chartStore.useChartStore();
			store.searchedUserId = userId;
		},
		moveSubordinatesToParent: removableDepartmentId => {
			const store = humanresources_companyStructure_chartStore.useChartStore();
			const {
				departments,
				currentDepartments,
				structureMap
			} = store;
			const removableDepartment = departments.get(removableDepartmentId);
			const {
				parentId,
				entityType,
				children: removableDeparmentChildren = [],
				userCount: removableDepartmentUserCount,
				heads: removableDeparmentHeads,
				employees: removableDeparmentEmployees = []
			} = removableDepartment;
			const parentDepartment = departments.get(parentId);
			removableDeparmentChildren.forEach(childId => {
				const department = departments.get(childId);
				const mapEntity = structureMap.get(childId);
				mapEntity.parentId = parentId;
				department.parentId = parentId;
			});
			if (removableDepartmentUserCount > 0 && entityType === humanresources_companyStructure_utils.EntityTypes.department) {
				const parentDepartmentUsersIds = new Set([...parentDepartment.heads, ...(parentDepartment.employees ?? [])].map(user => user.id));
				const removableDeparmentUsers = [...removableDeparmentHeads, ...removableDeparmentEmployees];
				const movableUsers = removableDeparmentUsers.filter(user => {
					return !parentDepartmentUsersIds.has(user.id);
				});
				for (const user of movableUsers) {
					user.role = humanresources_companyStructure_api.memberRoles.employee;
				}
				parentDepartment.userCount += movableUsers.length;
				parentDepartment.employees = [...(parentDepartment.employees ?? []), ...movableUsers];
			}
			parentDepartment.children = [...parentDepartment.children, ...removableDeparmentChildren];
			if (currentDepartments.includes(removableDepartmentId) && entityType === humanresources_companyStructure_utils.EntityTypes.department) {
				store.changeCurrentDepartment(removableDepartmentId, parentId);
			}
		},
		markDepartmentAsRemoved: removableDepartmentId => {
			const {
				departments
			} = humanresources_companyStructure_chartStore.useChartStore();
			const removableDepartment = departments.get(removableDepartmentId);
			const {
				parentId
			} = removableDepartment;
			const parentDepartment = departments.get(parentId);
			parentDepartment.children = parentDepartment.children.filter(childId => {
				return childId !== removableDepartmentId;
			});
			delete removableDepartment.parentId;
			departments.set(removableDepartmentId, {
				...removableDepartment,
				prevParentId: parentId
			});
		},
		removeDepartment: departmentId => {
			const {
				departments,
				structureMap
			} = humanresources_companyStructure_chartStore.useChartStore();
			departments.delete(departmentId);
			structureMap.delete(departmentId);
		},
		inviteUser: userData => {
			const {
				nodeId,
				...restData
			} = userData;
			const {
				departments
			} = humanresources_companyStructure_chartStore.useChartStore();
			const department = departments.get(nodeId);
			if (department.employees) {
				departments.set(nodeId, {
					...department,
					employees: [...department.employees, {
						...restData
					}],
					userCount: department.userCount + 1
				});
			}
		},
		orderDepartments: async (draggedId, targetId, direction, count) => {
			const {
				departments
			} = humanresources_companyStructure_chartStore.useChartStore();
			const department = departments.get(draggedId);
			const {
				parentId
			} = department;
			const parentDepartment = departments.get(parentId);
			const {
				children
			} = parentDepartment;
			const targetIndex = children.indexOf(targetId);
			const newChildren = children.filter(childId => childId !== draggedId);
			newChildren.splice(targetIndex, 0, draggedId);
			departments.set(parentId, {
				...parentDepartment,
				children: newChildren
			});
			try {
				await chartAPI.changeOrder(draggedId, direction, count);
				return true;
			} catch {
				departments.set(parentId, {
					...parentDepartment,
					children
				});
				return false;
			}
		},
		clearNodesChatLists: nodeIds => {
			const {
				departments
			} = humanresources_companyStructure_chartStore.useChartStore();
			nodeIds.forEach(nodeId => {
				const department = departments.get(nodeId);
				departments.set(nodeId, {
					...department,
					chats: null,
					channels: null
				});
			});
		}
	};

	// @vue/component
	const SearchBar = {
		name: 'search-bar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			focus: {
				mounted(el) {
					el.focus();
				}
			}
		},
		emits: ['locate'],
		data() {
			return {
				canEditPermissions: false,
				showSearchBar: false
			};
		},
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			},
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['departments'])
		},
		watch: {
			departments: {
				handler() {
					this.searchDialog.destroy();
				},
				deep: true
			}
		},
		created() {
			this.searchDialog = this.getSearchDialog();
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			showSearchbar() {
				if (this.showSearchBar) {
					this.showSearchBar = false;
					return;
				}
				ui_analytics.sendData({
					tool: 'structure',
					category: 'structure',
					event: 'search'
				});
				this.showSearchBar = true;
			},
			hideSearchbar() {
				this.showSearchBar = false;
			},
			getSearchDialog() {
				const dialog = new ui_entitySelector.Dialog({
					width: 425,
					height: 320,
					multiple: false,
					entities: [{
						id: 'user',
						searchFields: [{
							name: 'supertitle',
							type: 'string',
							system: true,
							searchable: true
						}, {
							name: 'position',
							type: 'string'
						}],
						options: {
							intranetUsersOnly: true,
							emailUsers: false,
							inviteEmployeeLink: false
						}
					}, {
						id: 'structure-node',
						options: {
							selectMode: 'departmentsOnly',
							useMultipleTabs: true,
							restricted: 'view',
							flatMode: true,
							includedNodeEntityTypes: ['department', 'team']
						}
					}],
					recentTabOptions: {
						id: 'recents',
						visible: true
					},
					dropdownMode: true,
					enableSearch: false,
					hideOnDeselect: false,
					context: 'HR_STRUCTURE',
					events: {
						'Item:onSelect': event => {
							const item = event.getData().item;
							if (item.entityType === 'employee') {
								this.$emit('locate', item.customData.get('nodeId'));
								OrgChartActions.searchUserInDepartment(item.id);
								dialog.recentItemsToSave.push(item);
								dialog.saveRecentItems();
								return;
							}
							dialog.recentItemsToSave.push(item);
							dialog.saveRecentItems();
							this.$emit('locate', item.id);
						},
						onLoad: event => {
							event.target.items.get('user')?.forEach(item => {
								if (!item.getSubtitle()) {
									item.setSubtitle(item.customData.get('position'));
								}
							});
						},
						'SearchTab:onLoad': event => {
							event.target.items.get('user')?.forEach(item => {
								if (!item.getSubtitle()) {
									item.setSubtitle(item.customData.get('position'));
								}
							});
						},
						onDestroy: () => {
							this.searchDialog = this.getSearchDialog();
						}
					}
				});
				const dialogContainer = dialog.getContainer();
				main_core.Dom.attr(dialogContainer, 'data-test-id', 'hr-org-chart_title-panel__search-dialog-container');
				return dialog;
			},
			onEnter() {
				if (this.$refs.searchName) {
					this.searchDialog.setTargetNode(this.$refs.searchName);
					if (!this.searchDialog.isOpen()) {
						this.searchDialog.show();
					}
					main_core.Event.bind(window, 'mousedown', this.handleClickOutside);
				}
			},
			handleClickOutside(event) {
				if (this.$refs.searchName && !this.$refs.searchName.parentElement.contains(event.target) && !this.searchDialog.isOpen()) {
					this.clearSearch();
					this.hideSearchbar();
					main_core.Event.unbind(window, 'mousedown', this.handleClickOutside);
				}
			},
			search(value) {
				if (!this.searchDialog.isOpen()) {
					this.searchDialog.show();
				}
				this.searchDialog.search(value);
			},
			clearSearch() {
				this.searchDialog.getSearchTab().clearResults();
				this.searchDialog.selectTab('recents');
				if (this.$refs.searchName) {
					this.$refs.searchName.value = '';
					this.$refs.searchName.focus();
				}
			}
		},
		template: `
		<div
				class="humanresources-title-panel-search-bar-container"
				:class="{'--opened': showSearchBar}"
		>
			<div
					class="humanresources-title-panel-search-bar-block__search"
					@click="showSearchbar"
				data-test-id="hr-org-chart_title-panel__search-bar-button"
			>
				<BIcon :name="set.SEARCH_2" :size="24" class="hr-title-search-icon"></BIcon>
			</div>
			<transition name="humanresources-title-panel-search-bar-fade" mode="in-out" @after-enter="onEnter">
				<div v-if="showSearchBar"
						 class="humanresources-title-panel-search-bar-block__search-bar"
				>
					<input
							ref="searchName"
							key="searchInput"
							type="text"
							:placeholder="loc('HUMANRESOURCES_SEARCH_PLACEHOLDER_MSGVER_1')"
							v-focus
							class="humanresources-title-panel-search-bar-block__search-input"
							@click="onEnter"
							@input="search($event.target.value)"
					data-test-id="hr-org-chart_title-panel__search-bar-input"
					>
					<div
							key="searchReset"
							@click="clearSearch"
							class="humanresources-title-panel-search-bar-block__search-reset"
					>
						<div class="humanresources-title-panel-search-bar-block__search-cursor"></div>
						<BIcon
								:name="set.CROSS_CIRCLE_50"
								:size="24"
								color="#2FC6F6"
						></BIcon>
					</div>
				</div>
			</transition>
		</div>
	`
	};

	const MenuOption = Object.freeze({
		accessRights: 'access-rights',
		teamAccessRights: 'team-access-rights'
	});

	// @vue/component
	const BurgerMenuButton = {
		name: 'BurgerMenuButton',
		components: {
			RouteActionMenu: humanresources_companyStructure_structureComponents.RouteActionMenu
		},
		data() {
			return {
				actionMenu: {
					visible: false
				}
			};
		},
		mounted() {
			const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			const id = permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.accessEdit) ? MenuOption.accessRights : MenuOption.teamAccessRights;
			this.dropdownItems = [{
				id,
				title: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIG_PERMISSION'),
				description: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIG_PERMISSION_DESCR_MSGVER_2'),
				bIcon: {
					name: ui_iconSet_api_core.Main.PERSONS_2,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				dataTestId: 'hr-org-chart_title-panel__access-rights-button',
				permission: permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.accessEdit) || permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.teamAccessEdit)
			}];
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			actionMenuItemClickHandler(actionId) {
				ui_analytics.sendData({
					tool: 'structure',
					category: 'roles',
					event: 'open_roles'
				});
				if (actionId === MenuOption.accessRights) {
					BX.SidePanel.Instance.open('/hr/config/permission/', {
						usePadding: true
					});
				}
				if (actionId === MenuOption.teamAccessRights) {
					BX.SidePanel.Instance.open('/hr/config/permission/?category=TEAM', {
						usePadding: true
					});
				}
			}
		},
		template: `
		<span
			ref="burgerMenuButton"
			@click="actionMenu.visible = true"
			class="humanresources-title-panel__burger-menu-button"
			data-test-id="hr-org-chart_title-panel__burger-menu-button"
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				class="humanresources-title-panel__icon"
				:class="{'--selected': actionMenu.visible }"
				>
					<path fill-rule="evenodd" clip-rule="evenodd" d="M18.7067 15.5577C18.8172 15.5577 18.9067 15.6473 18.9067 15.7577L18.9067 17.2424C18.9067 17.3528 18.8172 17.4424 18.7067 17.4424H5.29375C5.1833 17.4424 5.09375 17.3528 5.09375 17.2424L5.09379 15.7577C5.09379 15.6473 5.18333 15.5577 5.29379 15.5577H18.7067ZM18.7067 11.5577C18.8172 11.5577 18.9067 11.6473 18.9067 11.7577L18.9067 13.2424C18.9067 13.3528 18.8172 13.4424 18.7067 13.4424H5.29375C5.1833 13.4424 5.09375 13.3528 5.09375 13.2424L5.09379 11.7577C5.09379 11.6473 5.18333 11.5577 5.29379 11.5577H18.7067ZM18.7067 7.55774C18.8172 7.55774 18.9067 7.64729 18.9067 7.75774L18.9067 9.24238C18.9067 9.35284 18.8172 9.44238 18.7067 9.44238H5.29375C5.1833 9.44238 5.09375 9.35283 5.09375 9.24237L5.09379 7.75773C5.09379 7.64728 5.18333 7.55774 5.29379 7.55774H18.7067Z" fill="#959ca4"/>
			</svg>
		 </span>
		<RouteActionMenu
			v-if="actionMenu.visible"
			id="title-panel-burger-menu"
			:items="dropdownItems.filter(item => item.permission)"
			:bindElement="this.$refs.burgerMenuButton"
			@action="actionMenuItemClickHandler($event)"
			@close="this.actionMenu.visible = false"
			containerDataTestId="hr-org-chart_title-panel__burger-menu-container"
		/>
	`
	};

	const TitlePanel = {
		components: {
			AddButton,
			BurgerMenuButton,
			SearchBar,
			BIcon: ui_iconSet_api_vue.BIcon,
			Set: ui_iconSet_api_vue.Set,
			ResponsiveHint: humanresources_companyStructure_structureComponents.ResponsiveHint
		},
		data() {
			return {
				canEditPermissions: false,
				canAddNode: false,
				toolbarStarActive: false,
				isHovered: false,
				hintKey: 0
			};
		},
		created() {
			this.toolbarStarElement = document.getElementById('uiToolbarStar');
		},
		mounted() {
			try {
				const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
				this.canEditPermissions = permissionChecker && (permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.accessEdit) || permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.teamAccessEdit));
				this.canAddNode = permissionChecker && (permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.departmentCreate) || permissionChecker.hasPermissionOfAction(humanresources_companyStructure_permissionChecker.PermissionActions.teamCreate));
			} catch (error) {
				console.error('Failed to fetch data:', error);
			}
			const observer = new MutationObserver(() => {
				const newState = main_core.Dom.hasClass(this.toolbarStarElement, 'ui-toolbar-star-active');
				if (this.toolbarStarActive !== newState) {
					this.toolbarStarActive = newState;
					this.hintKey++;
				}
			});
			observer.observe(this.toolbarStarElement, {
				attributes: true,
				attributeFilter: ['class']
			});
			this.toolbarStarActive = main_core.Dom.hasClass(this.toolbarStarElement, 'ui-toolbar-star-active');
		},
		name: 'title-panel',
		emits: ['showWizard'],
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			},
			toolbarStarIcon() {
				if (this.isAirTemplate) {
					return this.set.FAVORITE_0;
				}
				if (this.isHovered || this.toolbarStarActive) {
					return this.set.FAVORITE_1;
				}
				return this.set.FAVORITE_0;
			},
			isAirTemplate() {
				return BX.Reflection.getClass('top.BX.Intranet.Bitrix24.Template') !== null;
			},
			toolbarClassIcon() {
				if (!this.isAirTemplate) {
					return 'humanresources-title-panel__star';
				}
				return this.toolbarStarActive ? 'humanresources-title-panel__unpin' : 'humanresources-title-panel__pin';
			},
			starHintText() {
				return this.toolbarStarActive ? this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_LEFT_MENU_UN_SAVE_HINT') : this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_LEFT_MENU_SAVE_HINT');
			}
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			addDepartment() {
				this.$emit('showWizard', {
					source: humanresources_companyStructure_api.AnalyticsSourceType.HEADER
				});
			},
			onLocate(nodeId) {
				main_core_events.EventEmitter.emit(humanresources_companyStructure_orgChart.events.HR_ORG_CHART_LOCATE_TO_DEPARTMENT, {
					nodeId
				});
			},
			triggerFavoriteStar() {
				this.toolbarStarElement.click();
				ui_notification.UI.Notification.Center.notify({
					content: this.toolbarStarActive ? this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_LEFT_MENU_UN_SAVED') : this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_LEFT_MENU_SAVED'),
					autoHideDelay: 2000
				});
			}
		},
		template: `
		<div class="humanresources-title-panel">
			<p class="humanresources-title-panel__title">
				{{ loc('HUMANRESOURCES_COMPANY_STRUCTURE_TITLE') }}
			</p>
			<ResponsiveHint v-if="!isAirTemplate" :content="starHintText" :key="'hint-air-' + hintKey">
				<BIcon
					:name="toolbarStarIcon"
					:size="24"
					color="rgba(149, 156, 164, 1)"
					:class="toolbarClassIcon"
					@mouseover="isHovered = true"
					@mouseleave="isHovered = false" 
					@click="triggerFavoriteStar"
				></BIcon>
			</ResponsiveHint>
			<ResponsiveHint v-else :content="starHintText" :key="'hint-other-' + hintKey">
				<div 
					:class="['ui-icon-set', '--size-sm', toolbarClassIcon]" 
					@click="triggerFavoriteStar"
				></div>
			</ResponsiveHint>
			<AddButton
				v-if="canAddNode"
				@addDepartment="addDepartment"
			/>
			<div class="humanresources-title-panel__icon-buttons">
				<BurgerMenuButton v-if="canEditPermissions"/>
				<SearchBar @locate="onLocate"/>
			</div>
		</div>
	`
	};

	const DepartmentAPI = {
		getPagedEmployees: (id, page, countPerPage) => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.Node.Member.Employee.list', {
				nodeId: id,
				page,
				countPerPage
			});
		},
		removeUserFromDepartment: (nodeId, userId) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.Member.deleteUser', {
				nodeId,
				userId
			});
		},
		moveUserToDepartment: (nodeId, userId, targetNodeId, role) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.Member.moveUser', {
				nodeId,
				userId,
				targetNodeId,
				roleXmlId: role
			});
		},
		isUserInMultipleDepartments: userId => {
			return humanresources_companyStructure_api.getData('humanresources.api.User.isUserInMultipleDepartments', {
				userId
			});
		},
		getUserInfo: (nodeId, userId) => {
			return humanresources_companyStructure_api.getData('humanresources.api.User.getInfoByUserMember', {
				nodeId,
				userId
			});
		},
		fireUser: userId => {
			return humanresources_companyStructure_api.postData('intranet.v2.User.fire', {
				userId
			});
		},
		findMemberByQuery: (nodeId, query) => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.Node.Member.find', {
				nodeId,
				query
			});
		},
		getChatsAndChannels: nodeId => {
			return humanresources_companyStructure_api.getData('humanresources.api.Structure.Node.Member.Chat.getList', {
				nodeId
			});
		},
		saveChats: (nodeId, ids, removeIds, withChildren = 0) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.Member.Chat.saveChatList', {
				nodeId,
				ids,
				removeIds,
				withChildren
			});
		},
		saveChannel: (nodeId, ids, removeIds, withChildren = 0) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.Member.Chat.saveChannelList', {
				nodeId,
				ids,
				removeIds,
				withChildren
			});
		},
		saveCollab: (nodeId, ids, removeIds, withChildren = 0) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.Node.Member.Chat.saveCollabList', {
				nodeId,
				ids,
				removeIds,
				withChildren
			});
		},
		getUserSettings: (userId, nodeId) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.UserSettings.get', {
				userId,
				nodeId
			});
		},
		saveUserSettings: (userId, nodeId, settings) => {
			return humanresources_companyStructure_api.postData('humanresources.api.Structure.UserSettings.save', {
				userId,
				nodeId,
				settings
			});
		}
	};

	const UrlParamNames = Object.freeze({
		FocusNodeId: 'focusNodeId'
	});
	class UrlProvidedParamsService {
		static getParams() {
			const paramMap = this.#getParamsFromUrl();
			return {
				focusNodeId: this.#castAndValidate(UrlParamNames.FocusNodeId, paramMap.get(UrlParamNames.FocusNodeId))
			};
		}
		static #getParamsFromUrl() {
			const paramMap = new Map();
			const urlSearchParams = new URLSearchParams(document.location.search);
			Object.values(UrlParamNames).forEach(paramName => {
				const paramValue = urlSearchParams.get(paramName);
				if (!paramValue) {
					return;
				}
				paramMap.set(paramName, paramValue);
			});
			return paramMap;
		}
		static #castAndValidate(paramName, value) {
			if (main_core.Type.isUndefined(value)) {
				return null;
			}
			let castedValue = value;
			if (paramName === UrlParamNames.FocusNodeId) {
				castedValue = Number(value);
				if (!main_core.Type.isInteger(castedValue)) {
					return null;
				}
			}
			return castedValue;
		}
	}

	// @vue/component
	const HeadList = {
		name: 'headList',
		components: {
			UserListActionMenu: humanresources_companyStructure_structureComponents.UserListActionMenu,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		directives: {
			hint: humanresources_companyStructure_structureComponents.Hint
		},
		props: {
			entityId: {
				type: Number,
				required: false,
				default: 0
			},
			items: {
				type: Array,
				required: false,
				default: () => []
			},
			title: {
				type: String,
				required: false,
				default: ''
			},
			collapsed: {
				type: Boolean,
				required: false,
				default: false
			},
			type: {
				type: String,
				required: false,
				default: 'head'
			},
			isTeamEntity: {
				type: Boolean,
				required: false,
				default: false
			}
		},
		data() {
			return {
				isCollapsed: false,
				isUpdating: true,
				headsVisible: false
			};
		},
		computed: {
			defaultAvatar() {
				return '/bitrix/js/humanresources/company-structure/org-chart/src/images/default-user.svg';
			},
			dropdownItems() {
				return this.items.map(item => {
					const workPosition = this.getPositionText(item);
					return {
						...item,
						workPosition
					};
				});
			},
			titleBar() {
				return this.type === this.userTypes.deputy ? this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_WIZARD_EMPLOYEE_DEPUTY_TITLE') : this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_WIZARD_EMPLOYEE_HEAD_TITLE');
			},
			subordinatesCount() {
				return this.getSubtreeUserCount(this.entityId);
			},
			MainIcons: () => ui_iconSet_api_vue.Main,
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['departments', 'multipleUsers'])
		},
		created() {
			this.userTypes = {
				head: 'head',
				deputy: 'deputy'
			};
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			handleUserClick(url) {
				BX.SidePanel.Instance.open(url, {
					width: 1100,
					cacheable: false
				});
			},
			closeHeadList() {
				if (this.headsVisible)
					// to prevent double unsubscription
					{
						this.headsVisible = false;
						main_core_events.EventEmitter.unsubscribe(events.HR_DEPARTMENT_MENU_CLOSE, this.closeHeadList);
						main_core_events.EventEmitter.unsubscribe(events.HR_DRAG_ENTITY, this.closeHeadList);
					}
			},
			openHeadList() {
				if (!this.headsVisible)
					// to prevent double subscription
					{
						this.headsVisible = true;
						main_core_events.EventEmitter.subscribe(events.HR_DEPARTMENT_MENU_CLOSE, this.closeHeadList);
						main_core_events.EventEmitter.subscribe(events.HR_DRAG_ENTITY, this.closeHeadList);
					}
			},
			getPositionText(item) {
				return item.workPosition || this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_HEAD_POSITION');
			},
			getSubtreeUserCount(rootId) {
				if (!rootId) {
					return 0;
				}
				let sum = 0;
				const checkedEntities = new Set();
				const countedEntities = new Set();
				const stack = [rootId];
				while (stack.length > 0) {
					const id = stack.pop();
					if (checkedEntities.has(id)) {
						continue;
					}
					checkedEntities.add(id);
					const entity = this.departments.get(id);
					if (!entity) {
						continue;
					}
					if (entity.entityType === humanresources_companyStructure_utils.EntityTypes.team) {
						continue;
					}
					let count = Number(entity.userCount) || 0;

					// if we are at the root, we should not count heads that are already displayed
					if (id === rootId) {
						const headsAtRoot = this.items.length;
						count = Math.max(0, count - headsAtRoot);
					}
					if (count > 0) {
						sum += count;
						countedEntities.add(String(id));
					}
					if (entity.children?.length > 0) {
						for (const childId of entity.children) {
							if (!checkedEntities.has(childId)) {
								stack.push(childId);
							}
						}
					}
				}
				let duplicatesToSubtract = 0;
				if (this.multipleUsers && countedEntities.size > 0) {
					const headUserIds = new Set(this.items.map(item => String(item.id)));

					// for each user that is in multiple departments
					// check how many of those departments are in the countedEntities set
					for (const [userId, entityIds] of Object.entries(this.multipleUsers)) {
						if (!main_core.Type.isArray(entityIds) || entityIds.length === 0) {
							continue;
						}
						let cnt = 0;
						for (const entityId of entityIds) {
							if (countedEntities.has(String(entityId))) {
								cnt++;
							}
						}

						// if user is in more than one counted entity, we need to subtract the duplicates
						if (cnt > 1) {
							let duplicatesCount = cnt - 1;
							if (headUserIds.has(String(userId))) {
								duplicatesCount = Math.max(0, duplicatesCount - 1);
							}
							duplicatesToSubtract += duplicatesCount;
						}
					}
				}
				return Math.max(0, sum - duplicatesToSubtract);
			},
			getEmployeesCountIconColor() {
				return humanresources_companyStructure_utils.getColorCode('paletteGray70');
			},
			getEmployeesCountIconText() {
				return this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_ALL_EMPLOYEES_COUNT_HINT_TEXT');
			}
		},
		template: `
		<div v-if="items.length">
			<p v-if="title" class="humanresources-tree__node_employees-title">
				{{ title }}
			</p>
			<div
				class="humanresources-tree__node_head"
				:class="{ '--collapsed': collapsed }"
				v-for="(item, index) in items.slice(0, 2)"
			>
				<img
					:src="item.avatar ? encodeURI(item.avatar) : defaultAvatar"
					class="humanresources-tree__node_avatar --head"
					:class="{ '--collapsed': collapsed }"
					@click.stop="handleUserClick(item.url)"
				/>
				<div class="humanresources-tree__node_head-text">
					<div class="humanresources-tree__node_head-name-container">
					<span
						:bx-tooltip-user-id="item.id"
						bx-tooltip-context="b24"
						bx-tooltip-mini-profile-direction="viewport"
						class="humanresources-tree__node_head-name"
						:data-test-id="'hr-company-structure_org-chart-tree__node-' + type + '-name-' + item.id"
						@click.stop="handleUserClick(item.url)"
					>
						{{ item.name }}
					</span>
						<div
							v-if="index === 0 && type === userTypes.head && !isTeamEntity"
							v-hint="getEmployeesCountIconText()"
							class="humanresources-tree__node_head-subordinates"
							:class="{ '--active': headsVisible }"
							:data-test-id="'hr-company-structure_org-chart-tree__node-subordinates'"
						>
							<BIcon
								:name="MainIcons.PERSONS_2"
								:size="14"
								class="hr-company-structure_org-chart-tree__node-subordinates-icon"
								:color="getEmployeesCountIconColor()"
							/>
							<span class="hr-company-structure_org-chart-tree__node-subordinates-text">{{ String(subordinatesCount) }}</span>
						</div>
					</div>
					<span v-if="!collapsed" class="humanresources-tree__node_head-position">
						{{ getPositionText(item) }}
					</span>
				</div>
				<span
					v-if="index === 1 && items.length > 2"
					class="humanresources-tree__node_head-rest"
					:class="{ '--active': headsVisible }"
					:data-test-id="'hr-company-structure_org-chart-tree__node-' + type + '-rest'"
					ref="showMoreHeadList"
					@click.stop="openHeadList"
				>
					{{ '+' + String(items.length - 2) }}
				</span>
			</div>
		</div>
		<UserListActionMenu
			v-if="headsVisible"
			:id="type === userTypes.head ? 'head-list-popup-head' : 'head-list-popup-deputy'"
			:items="dropdownItems"
			:width="228"
			:bindElement="$refs.showMoreHeadList[0]"
			@close="closeHeadList"
			:titleBar="titleBar"
		/>
	`
	};

	class AbstractActionMenu {
		constructor(entityId) {
			this.permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			this.entityId = entityId;
		}
		getItems() {
			throw new Error('Must override this function');
		}
		getFilteredItems() {
			if (!this.permissionChecker) {
				return [];
			}
			const items = this.getItems();
			return items.filter(item => {
				if (main_core.Type.isFunction(item.hasPermission)) {
					return item.hasPermission(this.permissionChecker, this.entityId);
				}
				return false;
			});
		}
		onActionMenuItemClick(actionId) {
			const targetItem = this.items.find(item => item.id === actionId);
			targetItem?.invoke({
				entityId: this.entityId,
				analyticSource: this.analyticSource,
				entityType: this.entityType
			});
		}
	}

	class AbstractMenuItem {
		constructor({
			id,
			title,
			description,
			bIcon,
			permissionAction,
			dataTestId
		}) {
			this.id = id;
			this.title = title;
			this.description = description;
			this.bIcon = bIcon;
			this.permissionAction = permissionAction;
			this.dataTestId = dataTestId;
		}
		invoke(options) {
			throw new Error('Must override this function');
		}
		hasPermission(permissionChecker, entityId) {
			return permissionChecker.hasPermission(this.permissionAction, entityId);
		}
	}

	const MenuActions = Object.freeze({
		editDepartment: 'editDepartment',
		addDepartment: 'addDepartment',
		addEmployee: 'addEmployee',
		editEmployee: 'editEmployee',
		removeDepartment: 'removeDepartment',
		moveEmployee: 'moveEmployee',
		userInvite: 'userInvite',
		teamRights: 'teamRights',
		moveUserToAnotherDepartment: 'moveUserToAnotherDepartment',
		showMultiRoleUserSettings: 'showMultiRoleUserSettings',
		removeUserFromDepartment: 'removeUserFromDepartment',
		fireUserFromCompany: 'fireUserFromCompany',
		openChat: 'openChat',
		unbindChat: 'unbindChat'
	});

	class AddDepartmentMenuItem extends AbstractMenuItem {
		constructor(entityType) {
			let title = '';
			let description = '';

			// temporary check for option
			const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			if (permissionChecker.isTeamsAvailable) {
				title = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_TEAM_TITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_DEPARTMENT_TITLE_MSGVER_1');
				description = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_TEAM_SUBTITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_DEPARTMENT_SUBTITLE_MSGVER_1');
			} else {
				title = main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_DEPARTMENT_TITLE_NO_TEAM');
				description = main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_DEPARTMENT_SUBTITLE_NO_TEAM');
			}
			super({
				id: MenuActions.addDepartment,
				title,
				description,
				bIcon: {
					name: ui_iconSet_api_core.Main.CUBE_PLUS,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: null,
				dataTestId: 'hr-company-structure_menu__add-department-item'
			});
			this.entityType = entityType;
			this.permissionChecker = permissionChecker;
			this.entityType = entityType;
		}
		invoke({
			entityId,
			analyticSource,
			entityType
		}) {
			// for a team we can create only another team
			if (entityType === humanresources_companyStructure_utils.EntityTypes.team) {
				if (!this.permissionChecker.isTeamsAvailable) {
					ui_notification.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_TEAMS_DISABLED_ERROR_MSGVER_1'),
						autoHideDelay: 2000
					});
					return;
				}
				main_core_events.EventEmitter.emit(events.HR_ENTITY_SHOW_WIZARD, {
					nodeId: entityId,
					isEditMode: false,
					showEntitySelector: false,
					source: analyticSource,
					entityType
				});
			}
			// for a department we offer to chose entity
			else {
				main_core_events.EventEmitter.emit(events.HR_ENTITY_SHOW_WIZARD, {
					nodeId: entityId,
					isEditMode: false,
					showEntitySelector: true,
					source: analyticSource,
					entityType
				});
			}
		}
		hasPermission(permissionChecker, entityId) {
			if (this.entityType === humanresources_companyStructure_utils.EntityTypes.team) {
				return permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamCreate, entityId);
			}
			return permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.departmentCreate, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamCreate, entityId);
		}
	}

	class EditDepartmentMenuItem extends AbstractMenuItem {
		constructor(entityType) {
			const title = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_EDIT_TEAM_TITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_EDIT_DEPARTMENT_TITLE');
			const description = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_EDIT_TEAM_SUBTITLE_MSGVER_1') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_EDIT_DEPARTMENT_SUBTITLE_MSGVER_1');
			super({
				id: MenuActions.editDepartment,
				title,
				description,
				bIcon: {
					name: ui_iconSet_api_core.Main.EDIT_PENCIL,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: null,
				dataTestId: 'hr-company-structure_menu__edit-department-item'
			});
			this.entityType = entityType;
		}
		invoke({
			entityId,
			analyticSource,
			refToFocus = 'title'
		}) {
			main_core_events.EventEmitter.emit(events.HR_ENTITY_SHOW_WIZARD, {
				nodeId: entityId,
				isEditMode: true,
				showEntitySelector: false,
				type: 'department',
				entityType: this.entityType,
				source: analyticSource,
				refToFocus
			});
		}
		hasPermission(permissionChecker, entityId) {
			if (this.entityType === humanresources_companyStructure_utils.EntityTypes.team) {
				return permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamAddMember, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamChatEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamChannelEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamCollabEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.teamSettingsEdit, entityId);
			}
			return permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.departmentEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.employeeAddToDepartment, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.departmentChatEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.departmentChannelEdit, entityId) || permissionChecker.hasPermission(humanresources_companyStructure_permissionChecker.PermissionActions.departmentCollabEdit, entityId);
		}
	}

	class RemoveDepartmentMenuItem extends AbstractMenuItem {
		constructor(entityType) {
			const title = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_REMOVE_TEAM_TITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_REMOVE_DEPARTMENT_TITLE');
			const description = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_REMOVE_TEAM_SUBTITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_REMOVE_DEPARTMENT_SUBTITLE');
			const permissionAction = entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_permissionChecker.PermissionActions.teamDelete : humanresources_companyStructure_permissionChecker.PermissionActions.departmentDelete;
			super({
				id: MenuActions.removeDepartment,
				title,
				description,
				bIcon: {
					name: ui_iconSet_api_core.Main.TRASH_BIN,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteRed40')
				},
				permissionAction,
				dataTestId: 'hr-company-structure_menu__remove-department-item'
			});
		}
		invoke({
			entityId,
			entityType
		}) {
			main_core_events.EventEmitter.emit(events.HR_ENTITY_REMOVE, {
				nodeId: entityId,
				entityType
			});
		}
	}

	class AddEmployeeMenuItem extends AbstractMenuItem {
		constructor(entityType, role) {
			const permissionAction = entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_permissionChecker.PermissionActions.teamAddMember : humanresources_companyStructure_permissionChecker.PermissionActions.employeeAddToDepartment;
			super({
				id: MenuActions.addEmployee,
				bIcon: {
					name: ui_iconSet_api_core.CRM.PERSON_PLUS_2,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction,
				dataTestId: 'hr-company-structure_menu__add-employee-item'
			});
			this.localize(entityType, role);
		}
		localize(entityType, role) {
			const i18nRole = ['head', 'employee'].includes(role) ? role : 'default';
			const i18nType = entityType === humanresources_companyStructure_utils.EntityTypes.team ? 'team' : 'default';
			const i18nMap = {
				head: {
					team: {
						title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_TEAM_HEAD_TITLE'),
						description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_TEAM_HEAD_SUBTITLE'),
						role: humanresources_companyStructure_api.teamMemberRoles.head
					},
					default: {
						title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_HEAD_TITLE'),
						description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_HEAD_SUBTITLE'),
						role: humanresources_companyStructure_api.memberRoles.head
					}
				},
				employee: {
					team: {
						title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_TEAM_EMPLOYEE_TITLE'),
						description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_TEAM_EMPLOYEE_SUBTITLE'),
						role: humanresources_companyStructure_api.teamMemberRoles.employee
					},
					default: {
						title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_EMPLOYEE_TITLE'),
						description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_TAB_USERS_MEMBER_ACTION_MENU_ADD_EMPLOYEE_SUBTITLE'),
						role: humanresources_companyStructure_api.memberRoles.employee
					}
				},
				default: {
					team: {
						title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_TEAM_EMPLOYEE_TITLE'),
						description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_TEAM_EMPLOYEE_SUBTITLE'),
						role: null
					},
					default: {
						title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_EMPLOYEE_TITLE'),
						description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_ADD_EMPLOYEE_SUBTITLE'),
						role: null
					}
				}
			};
			this.title = i18nMap[i18nRole][i18nType].title;
			this.description = i18nMap[i18nRole][i18nType].description;
			this.role = i18nMap[i18nRole][i18nType].role;
		}
		invoke({
			entityId,
			entityType
		}) {
			humanresources_companyStructure_userManagementDialog.UserManagementDialog.openDialog({
				nodeId: entityId,
				type: 'add',
				role: this.role,
				entityType
			});
		}
	}

	class MoveEmployeeMenuItem extends AbstractMenuItem {
		constructor() {
			super({
				id: MenuActions.moveEmployee,
				title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_MOVE_EMPLOYEE_TITLE'),
				description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_MOVE_EMPLOYEE_SUBTITLE'),
				bIcon: {
					name: ui_iconSet_api_core.Main.PERSON_ARROW_LEFT_1,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.employeeAddToDepartment,
				dataTestId: 'hr-company-structure_menu__move-employee-item'
			});
		}
		invoke({
			entityId,
			analyticSource
		}) {
			humanresources_companyStructure_userManagementDialog.UserManagementDialog.openDialog({
				nodeId: entityId,
				type: 'move'
			});
		}
		hasPermission(permissionChecker, entityId) {
			return permissionChecker.currentUserPermissions.ACTION_EMPLOYEE_REMOVE_FROM_DEPARTMENT && permissionChecker.hasPermission(this.permissionAction, entityId);
		}
	}

	class UserInviteMenuItem extends AbstractMenuItem {
		constructor() {
			super({
				id: MenuActions.userInvite,
				title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_USER_INVITE_TITLE'),
				description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_DETAIL_EDIT_MENU_USER_INVITE_SUBTITLE'),
				bIcon: {
					name: ui_iconSet_api_core.Main.PERSON_LETTER,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.inviteToDepartment,
				dataTestId: 'hr-company-structure_menu__user-invite-item'
			});
		}
		invoke({
			entityId
		}) {
			BX.SidePanel.Instance.open('/bitrix/services/main/ajax.php?action=getSliderContent' + '&c=bitrix%3Aintranet.invitation&mode=ajax' + `&departments[]=${Number(entityId)}&firstInvitationBlock=invite-with-group-dp`, {
				cacheable: false,
				allowChangeHistory: false,
				width: 1100
			});
		}
	}

	class EntityActionMenu extends AbstractActionMenu {
		constructor(entityId, entityType, analyticSource) {
			super(entityId);
			this.entityType = entityType;
			this.analyticSource = analyticSource;
			this.items = this.getFilteredItems();
		}
		getItems() {
			if (this.entityType === humanresources_companyStructure_utils.EntityTypes.team) {
				return [new EditDepartmentMenuItem(this.entityType), new AddDepartmentMenuItem(this.entityType), new AddEmployeeMenuItem(this.entityType), new RemoveDepartmentMenuItem(this.entityType)];
			}
			return [new EditDepartmentMenuItem(this.entityType), new AddDepartmentMenuItem(this.entityType), new AddEmployeeMenuItem(this.entityType), new MoveEmployeeMenuItem(), new UserInviteMenuItem(), new RemoveDepartmentMenuItem(this.entityType)];
		}
	}

	// @vue/component
	const DepartmentMenuButton = {
		name: 'DepartmentMenuButton',
		components: {
			RouteActionMenu: humanresources_companyStructure_structureComponents.RouteActionMenu
		},
		props: {
			entityId: {
				type: Number,
				required: true
			},
			entityType: {
				type: String,
				default: humanresources_companyStructure_utils.EntityTypes.department
			}
		},
		data() {
			return {
				menuVisible: false
			};
		},
		computed: {
			menu() {
				return new EntityActionMenu(this.entityId, this.entityType, humanresources_companyStructure_api.AnalyticsSourceType.CARD);
			}
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			onActionMenuItemClick(actionId) {
				this.menu.onActionMenuItemClick(actionId);
			},
			closeMenu() {
				if (this.menuVisible) {
					this.menuVisible = false;
					main_core_events.EventEmitter.unsubscribe(events.HR_DEPARTMENT_MENU_CLOSE, this.closeMenu);
					main_core_events.EventEmitter.unsubscribe(events.HR_DRAG_ENTITY, this.closeMenu);
				}
			},
			openMenu() {
				if (!this.menuVisible) {
					this.menuVisible = true;
					main_core_events.EventEmitter.subscribe(events.HR_DEPARTMENT_MENU_CLOSE, this.closeMenu);
					main_core_events.EventEmitter.subscribe(events.HR_DRAG_ENTITY, this.closeMenu);
				}
			}
		},
		template: `
		<div
			v-if="menu.items.length"
			class="ui-icon-set --more humanresources-tree__node_department-menu-button"
			:class="{ '--focused': this.menuVisible }"
			ref="departmentMenuButton"
			data-test-id="tree-node-more-button"
			@click.stop="openMenu"
		>
		</div>

		<RouteActionMenu
			v-if="menuVisible"
			:id="'tree-node-department-menu-' + entityId"
			:width="302"
			:items="menu.items"
			:bindElement="this.$refs.departmentMenuButton"
			@action="onActionMenuItemClick"
			@close="closeMenu"
		/>
	`
	};

	// @vue/component
	const DepartmentInfoIconButton = {
		name: 'DepartmentInfoIconButton',
		components: {
			BasePopup: humanresources_companyStructure_structureComponents.BasePopup
		},
		props: {
			entityId: {
				type: Number,
				required: true
			},
			canvasZoom: {
				type: Number,
				required: true
			},
			description: {
				type: [String, null],
				default: null
			}
		},
		data() {
			return {
				showPopup: false
			};
		},
		computed: {
			popupConfig() {
				const popupWidth = 340;
				const buttonWidth = 22 * this.canvasZoom;
				const initialPopupOffset = 41 - this.canvasZoom; // subtract 1px * zoom
				const angleWidth = 33;
				return {
					width: popupWidth,
					bindElement: this.$refs.departmentMenuButton,
					bindOptions: {
						position: 'top'
					},
					borderRadius: '12px',
					contentNoPaddings: true,
					contentPadding: 0,
					padding: 16,
					offsetTop: -2 * this.canvasZoom,
					offsetLeft: buttonWidth / 2 - popupWidth / 2 + initialPopupOffset,
					angleOffset: popupWidth / 2 - angleWidth / 2
				};
			}
		},
		created() {
			this.menuItem = new EditDepartmentMenuItem(humanresources_companyStructure_utils.EntityTypes.team);
			const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			this.canEdit = this.menuItem.hasPermission(permissionChecker, this.entityId);
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			onClose() {
				if (this.showPopup) {
					this.showPopup = false;
					main_core_events.EventEmitter.unsubscribe(events.HR_DEPARTMENT_MENU_CLOSE, this.onClose);
					main_core_events.EventEmitter.unsubscribe(events.HR_DRAG_ENTITY, this.onClose);
				}
			},
			onOpen() {
				if (!this.showPopup) {
					this.showPopup = true;
					main_core_events.EventEmitter.subscribe(events.HR_DEPARTMENT_MENU_CLOSE, this.onClose);
					main_core_events.EventEmitter.subscribe(events.HR_DRAG_ENTITY, this.onClose);
				}
			},
			addDescription() {
				this.onClose();
				this.menuItem.invoke({
					entityId: this.entityId,
					analyticSource: humanresources_companyStructure_api.AnalyticsSourceType.CARD,
					refToFocus: 'description'
				});
			}
		},
		template: `
		<div
			v-if="canEdit || description"
			class="ui-icon-set --info-1 humanresources-tree__node_department-menu-button"
			:class="{ '--focused': this.showPopup }"
			ref="departmentMenuButton"
			@click.stop="onOpen"
			data-test-id="tree-node-info-button"
		>
		</div>
		<BasePopup
			v-if="showPopup"
			:config="popupConfig"
			:id="'humanresources-tree__node_info-popup' + entityId"
			@close="onClose"
		>
			<div class="humanresources-tree__node_info-popup-content_description" v-if="description">
				{{ description }}
			</div>
			<div v-else class="humanresources-tree__node_info-popup-content">
				<div class="humanresources-tree__node_info-popup-content_left"></div>
				<div class="humanresources-tree__node_info-popup-content_right">
					<div class="humanresources-tree__node_info-popup-content_right_title">
						{{ loc('HUMANRESOURCES_COMPANY_STRUCTURE_INFO_POPUP_ADD_DESCRIPTION_TITLE') }}
					</div>
					<div class="humanresources-tree__node_info-popup-content_right_text">
						{{ loc('HUMANRESOURCES_COMPANY_STRUCTURE_INFO_POPUP_ADD_DESCRIPTION_TEXT') }}
					</div>
					<div
						class="ui-btn ui-btn-primary ui-btn-round ui-btn-xs ui-btn-no-caps"
						data-test-id="tree-node-info-popup_add-button"
						@click="addDescription"
					>
						{{ loc('HUMANRESOURCES_COMPANY_STRUCTURE_INFO_POPUP_ADD_DESCRIPTION_BUTTON') }}
					</div>
				</div>
			</div>
		</BasePopup>
	`
	};

	// @vue/component
	const SubdivisionAddButton = {
		name: 'SubdivisionAddButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			entityId: {
				type: Number,
				required: true
			},
			entityType: {
				type: String,
				default: humanresources_companyStructure_utils.EntityTypes.department
			}
		},
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			}
		},
		created() {
			this.menuItem = new AddDepartmentMenuItem(this.entityType);
			const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			this.canShow = this.menuItem.hasPermission(permissionChecker, this.entityId);
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			addSubdivision() {
				this.menuItem.invoke({
					entityId: this.entityId,
					analyticSource: humanresources_companyStructure_api.AnalyticsSourceType.PLUS,
					entityType: this.entityType
				});
			}
		},
		template: `
		<div class="humanresources-tree__node_add-subdivision" v-if="canShow">
			<button class="humanresources-tree__node_add-button" @click="addSubdivision">
				<BIcon :name="set.PLUS_20" :size="32" class="humanresources-tree__node_add-icon"></BIcon>
			</button>
		</div>
	`
	};

	// @vue/component
	const TreeNode = {
		name: 'treeNode',
		components: {
			DepartmentMenuButton,
			HeadList,
			SubdivisionAddButton,
			DepartmentInfoIconButton
		},
		directives: {
			hint: humanresources_companyStructure_structureComponents.Hint
		},
		inject: ['getTreeBounds'],
		props: {
			nodeId: {
				type: Number,
				required: true
			},
			expandedNodes: {
				type: Array,
				required: true
			},
			canvasZoom: {
				type: Number,
				required: true
			},
			currentDepartments: {
				type: Array,
				required: true
			},
			isShown: {
				type: Boolean,
				required: false,
				default: true
			},
			userDropTargetNodeId: {
				type: Number,
				default: null
			},
			isUserDropAllowed: {
				type: Boolean,
				default: false
			},
			isDraggingUser: {
				type: Boolean,
				default: false
			}
		},
		emits: ['calculatePosition'],
		data() {
			return {
				childrenOffset: 0,
				childrenMounted: false,
				showInfo: true,
				showDnd: true
			};
		},
		computed: {
			memberRoles() {
				return humanresources_companyStructure_api.getMemberRoles(this.nodeData.entityType);
			},
			nodeData() {
				return this.departments.get(this.nodeId);
			},
			nodeClass() {
				const isDragSource = this.isDraggingUser && this.nodeId === this.focusedNode;
				return {
					'--expanded': this.expandedNodes.includes(this.nodeId),
					'--current-department': this.isCurrentDepartment,
					'--focused': this.focusedNode === this.nodeId,
					'--with-restricted-access-rights': !this.showInfo,
					'--team': this.isTeamEntity,
					'--drag-source': isDragSource
				};
			},
			subdivisionsClass() {
				return {
					'humanresources-tree__node_arrow': this.hasChildren,
					'--up': this.hasChildren && this.isExpanded,
					'--down': this.hasChildren && !this.isExpanded,
					'--transparent': !this.hasChildren
				};
			},
			hasChildren() {
				return this.nodeData.children?.length > 0;
			},
			isExpanded() {
				return this.expandedNodes.includes(this.nodeId);
			},
			isCurrentDepartment() {
				return this.currentDepartments.includes(this.nodeId);
			},
			head() {
				return this.nodeData.heads?.filter(head => {
					return head.role === this.memberRoles.head;
				});
			},
			deputy() {
				return this.nodeData.heads?.filter(head => {
					return head.role === this.memberRoles.deputyHead;
				});
			},
			employeeCount() {
				return this.nodeData.userCount - this.nodeData.heads.length;
			},
			childNodeStyle() {
				return {
					left: `${this.childrenOffset}px`
				};
			},
			showSubdivisionAddButton() {
				return this.expandedNodes.includes(this.nodeId) || this.focusedNode === this.nodeId;
			},
			isTeamEntity() {
				return this.nodeData.entityType === humanresources_companyStructure_utils.EntityTypes.team;
			},
			nodeDataTitle() {
				if (!this.isCurrentDepartment) {
					return null;
				}
				return this.isTeamEntity ? this.loc('HUMANRESOURCES_COMPANY_CURRENT_TEAM') : this.loc('HUMANRESOURCES_COMPANY_CURRENT_DEPARTMENT');
			},
			subdivisionsText() {
				const wrapCountInHtml = (nodeType, pluralString, count) => {
					return pluralString.replace(count.toString(), `<span data-test-id="humanresources-tree__node-subdivisions-count --${nodeType}">${count}</span>`);
				};
				const nodeTypeTeam = 'team';
				const nodeTypeDept = 'dept';
				if (this.isTeamEntity) {
					if (!this.nodeData.children?.length) {
						return this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_TEAM_NO_SUBDEPARTMENTS');
					}
					const pluralString = this.locPlural('HUMANRESOURCES_COMPANY_TEAM_CHILDREN_COUNT', this.nodeData.children.length);
					return wrapCountInHtml(nodeTypeTeam, pluralString, this.nodeData.children.length);
				}
				if (!this.nodeData.children?.length) {
					return this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_NO_SUBDEPARTMENTS');
				}
				const childDepartmentsCount = [...this.departments.values()].filter(department => {
					return department.entityType === humanresources_companyStructure_utils.EntityTypes.department && this.nodeData.children.includes(department.id);
				}).length;
				const childTeamsCount = [...this.departments.values()].filter(department => {
					return department.entityType === humanresources_companyStructure_utils.EntityTypes.team && this.nodeData.children.includes(department.id);
				}).length;
				if (childTeamsCount > 0 && childDepartmentsCount > 0) {
					const deptPlural = this.locPlural('HUMANRESOURCES_COMPANY_DEPARTMENT_CHILDREN_COUNT', childDepartmentsCount);
					const teamPlural = this.locPlural('HUMANRESOURCES_COMPANY_TEAM_CHILDREN_COUNT', childTeamsCount);
					const deptHtml = wrapCountInHtml(nodeTypeDept, deptPlural, childDepartmentsCount);
					const teamHtml = wrapCountInHtml(nodeTypeTeam, teamPlural, childTeamsCount);
					return this.loc('HUMANRESOURCES_COMPANY_DEPARTMENT_CHILDREN_COUNT_WITH_CONJUNCTION', {
						'#DEPT_COUNT#': deptHtml,
						'#TEAM_COUNT#': teamHtml
					});
				}
				if (childDepartmentsCount > 0) {
					const pluralString = this.locPlural('HUMANRESOURCES_COMPANY_DEPARTMENT_CHILDREN_COUNT', childDepartmentsCount);
					return wrapCountInHtml(nodeTypeDept, pluralString, childDepartmentsCount);
				}
				if (childTeamsCount > 0) {
					const pluralString = this.locPlural('HUMANRESOURCES_COMPANY_TEAM_CHILDREN_COUNT', childTeamsCount);
					return wrapCountInHtml(nodeTypeTeam, pluralString, childTeamsCount);
				}
				return this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_NO_SUBDEPARTMENTS');
			},
			deputyTitle() {
				return this.isTeamEntity ? this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_TEAM_DEPUTY_TITLE') : this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_DEPUTY_TITLE');
			},
			dropOverlayText() {
				const sourceNode = this.departments.get(this.focusedNode);
				if (sourceNode.entityType === humanresources_companyStructure_utils.EntityTypes.team && this.nodeData.entityType === humanresources_companyStructure_utils.EntityTypes.department) {
					return this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_MOVED_FORBIDDEN');
				}
				return this.isUserDropAllowed ? this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_MOVED_APPROVED') : this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_MOVED_NO_RIGHTS');
			},
			showOverlay() {
				return this.nodeId === this.userDropTargetNodeId && this.nodeId !== this.focusedNode;
			},
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['departments', 'focusedNode'])
		},
		watch: {
			head() {
				this.adaptHeight();
			},
			isShown() {
				this.adaptHeight();
			},
			isExpanded: {
				handler(isExpanded) {
					if (isExpanded && !this.childrenMounted) {
						this.childrenMounted = true;
					}
				},
				immediate: true
			}
		},
		created() {
			this.width = 278;
			this.gap = 24;
			this.prevChildrenOffset = 0;
			this.prevHeight = 0;
		},
		async mounted() {
			let editAction = '';
			let viewAction = '';
			if (this.isTeamEntity) {
				viewAction = humanresources_companyStructure_permissionChecker.PermissionActions.teamView;
				editAction = humanresources_companyStructure_permissionChecker.PermissionActions.teamEdit;
			} else {
				viewAction = humanresources_companyStructure_permissionChecker.PermissionActions.structureView;
				editAction = humanresources_companyStructure_permissionChecker.PermissionActions.departmentEdit;
			}
			const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
			this.showInfo = permissionChecker.hasPermission(viewAction, this.nodeId);
			this.showDnd = permissionChecker.hasPermission(editAction, this.nodeId) && permissionChecker.hasPermission(editAction, this.nodeData.parentId);
			this.$emit('calculatePosition', this.nodeId);
			await this.$nextTick();
			this.prevHeight = this.$el.offsetHeight;
			main_core_events.EventEmitter.emit(events.HR_DEPARTMENT_CONNECT, {
				id: this.nodeId,
				parentId: this.nodeData.parentId,
				html: this.$el,
				parentsPath: this.getParentsPath(this.nodeData.parentId),
				...this.calculateNodePoints()
			});
		},
		unmounted() {
			main_core.Dom.remove(this.$el);
			const {
				prevParentId
			} = this.nodeData;
			if (!prevParentId) {
				return;
			}
			this.$emit('calculatePosition', this.nodeId);
			main_core_events.EventEmitter.emit(events.HR_DEPARTMENT_DISCONNECT, {
				id: this.nodeId,
				parentId: prevParentId
			});
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			onDepartmentClick(targetId) {
				if (!this.showInfo) {
					return;
				}
				main_core_events.EventEmitter.emit(events.HR_DEPARTMENT_FOCUS, {
					nodeId: this.nodeId,
					showEmployees: targetId === 'employees',
					subdivisionsSelected: targetId === 'subdivisions'
				});
			},
			calculatePosition(nodeId) {
				const node = this.departments.get(this.nodeId);
				if (node.children.length === 0) {
					this.childrenOffset = 0;
				} else {
					const gap = this.gap * (node.children.length - 1);
					this.prevChildrenOffset = this.childrenOffset;
					this.childrenOffset = (this.width - (this.width * node.children.length + gap)) / 2;
				}
				const offset = this.childrenOffset - this.prevChildrenOffset;
				if (offset !== 0) {
					main_core_events.EventEmitter.emit(events.HR_DEPARTMENT_ADAPT_SIBLINGS, {
						parentId: this.nodeId,
						nodeId,
						offset
					});
				}
			},
			locPlural(phraseCode, count) {
				return main_core.Loc.getMessagePlural(phraseCode, count, {
					'#COUNT#': count
				});
			},
			calculateNodePoints() {
				const {
					left,
					top,
					width
				} = this.$el.getBoundingClientRect();
				const {
					$el: parentNode
				} = this.$parent.$parent;
				const {
					left: parentLeft,
					top: parentTop,
					width: parentWidth,
					height: parentHeight
				} = parentNode.getBoundingClientRect();
				const {
					x: chartX,
					y: chartY
				} = this.getTreeBounds();
				return {
					startPoint: {
						x: (parentLeft - chartX + parentWidth / 2) / this.canvasZoom,
						y: (parentTop - chartY + parentHeight) / this.canvasZoom
					},
					endPoint: {
						x: (left - chartX + width / 2) / this.canvasZoom,
						y: (top - chartY) / this.canvasZoom
					}
				};
			},
			getParentsPath(parentId) {
				let topLevelId = parentId;
				const parentsPath = [parentId];
				while (topLevelId) {
					const parentNode = this.departments.get(topLevelId);
					topLevelId = parentNode.parentId;
					if (topLevelId) {
						parentsPath.push(topLevelId);
					}
				}
				return parentsPath;
			},
			async adaptHeight() {
				if (!this.isShown) {
					return;
				}
				await this.$nextTick();
				const shift = this.$el.offsetHeight - this.prevHeight;
				if (shift !== 0) {
					main_core_events.EventEmitter.emit(events.HR_DEPARTMENT_ADAPT_CONNECTOR_HEIGHT, {
						nodeId: this.nodeId,
						shift
					});
					this.prevHeight = this.$el.offsetHeight;
				}
			},
			onDragMouseEnter() {
				main_core_events.EventEmitter.emit(events.HR_USER_DRAG_ENTER_NODE, {
					nodeId: this.nodeId
				});
			},
			onDragMouseLeave() {
				main_core_events.EventEmitter.emit(events.HR_USER_DRAG_LEAVE_NODE, {
					nodeId: this.nodeId
				});
			}
		},
		template: `
		<div
			:data-id="nodeId"
			:class="nodeClass"
			:data-title="nodeDataTitle"
			class="humanresources-tree__node"
			:style="{
				'--team-bubble-background': nodeData.teamColor?.bubbleBackground,
				'--team-focused-border-color': nodeData.teamColor?.focusedBorderColor,
				'--node-expanded-color': nodeData.teamColor?.expandedBorderColor,
			}"
		>
			<div v-if="showOverlay"
				class="humanresources-tree__node_drop-overlay"
			>
				<div class="ui-icon-set"
					 :class="{
					'--circle-plus': isUserDropAllowed,
					'--cross-circle-50': !isUserDropAllowed
				}"
				></div>
				<div class="humanresources-tree__node_drop-overlay-text">
					{{ dropOverlayText }}
				</div>
			</div>
			<div
				class="humanresources-tree__node_summary"
				@click.stop="onDepartmentClick('department')"
				@mouseenter="onDragMouseEnter"
				@mouseleave="onDragMouseLeave"
			>
				<template v-if="showInfo">
					<div
						class="humanresources-tree__node_department"
						:style="{ 'background-color': nodeData.teamColor?.treeHeadBackground}"
					>
						<div class="humanresources-tree__node_department-title">
							<div
								v-if="nodeData.parentId !== 0 && showDnd"
								class="humanresources-tree__node_dnd-icon ui-icon-set --more-points"
								:class="{ '--team': isTeamEntity }"
							>
							</div>
							<span
								v-hint
								class="humanresources-tree__node_department-title_text"
								:class="{ '--no-dnd': !showDnd }"
							>
								{{nodeData.name}}
							</span>
						</div>
						<div class="humanresources-tree__node_department-menu-icons">
							<DepartmentInfoIconButton
								v-if="isTeamEntity"
								:description="nodeData.description"
								:entityId="nodeId"
								:canvasZoom="canvasZoom"
							/>
							<DepartmentMenuButton
								v-if="head && deputy"
								:entityId="nodeId"
								:entityType="nodeData.entityType"
							></DepartmentMenuButton>
						</div>
					</div>
					<div class="humanresources-tree__node_description">
						<HeadList v-if="head"
								:entityId="nodeId"
								:items="head"
								:isTeamEntity="isTeamEntity"
						/>
						<div
							v-else
							class="humanresources-tree__node_load-skeleton --heads"
						></div>
						<div v-if="deputy" class="humanresources-tree__node_employees">
							<div>
								<p class="humanresources-tree__node_employees-title">
									{{
										isTeamEntity
											? loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_TEAM_EMPLOYEES_TITLE')
											: loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_EMPLOYEES_TITLE')
									}}
								</p>
								<span
									class="humanresources-tree__node_employees-count"
									@click.stop="onDepartmentClick('employees')"
								>
									{{locPlural('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_EMPLOYEES_COUNT', employeeCount)}}
								</span>
							</div>
							<div v-if="!deputy.length"></div>
							<HeadList
								:items="deputy"
								:title="deputyTitle"
								:collapsed="true"
								:type="'deputy'"
							>
							</HeadList>
						</div>
						<div
							v-else
							class="humanresources-tree__node_load-skeleton --deputies"
						></div>
					</div>
					<div
						class="humanresources-tree__node_subdivisions"
						:class="subdivisionsClass"
						@click.stop="onDepartmentClick('subdivisions')"
					>
						<span v-html="subdivisionsText"></span>
					</div>
				</template>
				<svg v-else width="24" height="24" viewBox="0 0 24 24" fill="none" class="humanresources-tree__node_lock">
					<path d="M12.0646 4.231C13.9529 4.231 15.4836 5.76968 15.4836 7.66775V10.5612H17.2905V7.66775C17.2905 4.76657 14.9507 2.41476 12.0645 2.41476C9.17827 2.41476 6.83847 4.76657 6.83847 7.66775V10.5612H8.64544V7.66775C8.64544 5.76968 10.1762 4.231 12.0646 4.231Z" fill="#D5D7DB"/>
					<path fill-rule="evenodd" clip-rule="evenodd" d="M7.14721 10.3237C6.12854 10.3237 5.30273 11.1495 5.30273 12.1682V18.506C5.30273 19.5246 6.12854 20.3504 7.14722 20.3504H17.1029C18.1216 20.3504 18.9474 19.5246 18.9474 18.506V12.1682C18.9474 11.1495 18.1216 10.3237 17.1029 10.3237H7.14721ZM12.9216 15.5869C12.9216 15.5685 12.93 15.5512 12.944 15.5392C13.2142 15.3085 13.3859 14.9643 13.3859 14.5797C13.3859 13.8847 12.8259 13.3214 12.1353 13.3214C11.4446 13.3214 10.8846 13.8847 10.8846 14.5797C10.8846 14.9643 11.0563 15.3085 11.3266 15.5392C11.3406 15.5512 11.3489 15.5685 11.3489 15.5869V16.7572C11.3489 17.1915 11.701 17.5435 12.1353 17.5435C12.5696 17.5435 12.9216 17.1915 12.9216 16.7572V15.5869Z" fill="#D5D7DB"/>
				</svg>
				<SubdivisionAddButton
					v-if="showSubdivisionAddButton"
					:entityId="nodeId"
					:entityType="nodeData.entityType"
					@click.stop
				></SubdivisionAddButton>
			</div>
			<div
				v-if="nodeData.parentId === 0 && !hasChildren"
				class="humanresources-tree__node_empty-skeleton"
			></div>
			<div
				v-if="hasChildren"
				ref="childrenNode"
				class="humanresources-tree__node_children"
				:style="childNodeStyle"
			>
				<TransitionGroup>
					<treeNode
						v-for="id in nodeData.children"
						v-if="isExpanded || childrenMounted"
						v-show="isExpanded"
						:ref="'node-' + id"
						:key="id"
						:nodeId="id"
						:expandedNodes="expandedNodes"
						:canvasZoom="canvasZoom"
						:currentDepartments="currentDepartments"
						:isShown="isExpanded"
						@calculatePosition="calculatePosition"
						:userDropTargetNodeId="userDropTargetNodeId"
						:isUserDropAllowed="isUserDropAllowed"
						:isDraggingUser="isDraggingUser"
					/>
				</TransitionGroup>
			</div>
		</div>
	`
	};

	// @vue/component
	const Connectors = {
		name: 'companyTreeConnectors',
		expose: ['toggleConnectorsVisibility', 'toggleConnectorHighlighting', 'toggleAllConnectorsVisibility', 'adaptConnectorsAfterReorder'],
		props: {
			isLocatedDepartmentVisible: {
				type: Boolean,
				required: true
			},
			/** @type Map */
			treeNodes: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				connectors: {}
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['focusedNode', 'departments'])
		},
		created() {
			this.subscribeOnEvents();
			this.prevWindowWidth = window.innerWidth;
		},
		beforeUnmount() {
			this.unsubscribeFromEvents();
		},
		methods: {
			onAddConnector({
				data
			}) {
				const {
					id,
					parentId
				} = data;
				if (!parentId) {
					return;
				}
				const connector = this.connectors[`${parentId}-${id}`] ?? {};
				Object.assign(connector, data);
				if (connector.highlighted) {
					delete this.connectors[`${parentId}-${id}`];
				}
				this.connectors[`${parentId}-${id}`] = {
					show: true,
					highlighted: false,
					...connector
				};
			},
			onRemoveConnector({
				data
			}) {
				const {
					parentId,
					id
				} = data;
				delete this.connectors[`${parentId}-${id}`];
			},
			onAdaptSiblingConnectors({
				data
			}) {
				const {
					nodeId,
					parentId,
					offset
				} = data;
				const parentDepartment = this.departments.get(parentId);
				const isMounted = parentDepartment.children.includes(nodeId);
				const values = Object.values(this.connectors);
				const parsedSiblingConnectors = values.reduce((acc, connector) => {
					const {
						endPoint: currentEndPoint,
						id: currentId,
						parentId: currentParentId
					} = connector;
					if (!currentId || currentParentId !== parentId || currentId === nodeId) {
						return acc;
					}
					let sign = 0;
					if (isMounted) {
						sign = parentDepartment.children.indexOf(nodeId) > parentDepartment.children.indexOf(currentId) ? 1 : -1;
					} else {
						const {
							endPoint
						} = this.connectors[`${parentId}-${nodeId}`];
						sign = endPoint.x > currentEndPoint.x ? 1 : -1;
					}
					return {
						...acc,
						[currentId]: sign
					};
				}, {});
				values.forEach(connector => {
					const {
						id: currentId,
						parentId: currentParentId,
						parentsPath,
						endPoint: currentEndPoint,
						startPoint: currentStartPoint
					} = connector;
					if (!currentId || currentId === nodeId) {
						return;
					}
					if (currentParentId === parentId) {
						const {
							x
						} = currentEndPoint;
						const sign = parsedSiblingConnectors[currentId];
						Object.assign(currentEndPoint, {
							x: x + offset * sign
						});
						return;
					}
					const ancestorId = parentsPath?.find(id => {
						return Boolean(parsedSiblingConnectors[id]);
					});
					if (ancestorId) {
						const ancestorSign = parsedSiblingConnectors[ancestorId];
						Object.assign(currentStartPoint, {
							x: currentStartPoint.x + offset * ancestorSign
						});
						Object.assign(currentEndPoint, {
							x: currentEndPoint.x + offset * ancestorSign
						});
					}
				});
			},
			adaptConnectorsAfterReorder(ids, shift, isRoot) {
				ids.forEach(departmentId => {
					const {
						parentId,
						children
					} = this.departments.get(departmentId);
					const connector = this.connectors[`${parentId}-${departmentId}`];
					if (!connector) {
						return;
					}
					Object.assign(connector.endPoint, {
						x: connector.endPoint.x + shift
					});
					if (!isRoot) {
						Object.assign(connector.startPoint, {
							x: connector.startPoint.x + shift
						});
					}
					if (children?.length > 0) {
						this.adaptConnectorsAfterReorder(children, shift, false);
					}
				});
			},
			onAdaptConnectorHeight({
				data
			}) {
				const {
					shift,
					nodeId
				} = data;
				Object.values(this.connectors).forEach(connector => {
					if (connector.parentId === nodeId) {
						Object.assign(connector.startPoint, {
							y: connector.startPoint.y + shift
						});
					}
				});
			},
			toggleConnectorsVisibility(parentId, show) {
				const {
					children
				} = this.departments.get(parentId);
				children.forEach(childId => {
					const connector = this.connectors[`${parentId}-${childId}`] ?? {};
					this.connectors = {
						...this.connectors,
						[`${parentId}-${childId}`]: {
							...connector,
							show
						}
					};
				});
			},
			toggleAllConnectorsVisibility(shouldShow, expandedNodes) {
				Object.keys(this.connectors).forEach(key => {
					const connector = this.connectors[key];
					if (!shouldShow || expandedNodes.includes(connector.parentId) && shouldShow) {
						connector.show = shouldShow;
					}
				});
			},
			toggleConnectorHighlighting(nodeId, expanded) {
				const {
					parentId
				} = this.departments.get(nodeId);
				if (!parentId) {
					return;
				}
				if (!expanded) {
					this.connectors[`${parentId}-${nodeId}`] = {
						...this.connectors[`${parentId}-${nodeId}`],
						highlighted: false
					};
					return;
				}
				const highlightedConnector = this.connectors[`${parentId}-${nodeId}`] ?? {};
				delete this.connectors[`${parentId}-${nodeId}`];
				this.connectors = {
					...this.connectors,
					[`${parentId}-${nodeId}`]: {
						...highlightedConnector,
						highlighted: true
					}
				};
			},
			getPath(id) {
				const connector = this.connectors[id];
				const {
					startPoint,
					endPoint,
					parentId
				} = connector;
				if (!startPoint || !endPoint) {
					return '';
				}
				let verticalLineHeight = 115;
				const parentNode = this.treeNodes.get(parentId);
				const parentNodeStyle = getComputedStyle(parentNode);
				const minDepartmentHeight = parseInt(parentNodeStyle.getPropertyValue('--min-height'), 10);
				const diffHeight = parentNode.offsetHeight - minDepartmentHeight;
				verticalLineHeight = diffHeight > 0 ? verticalLineHeight - diffHeight : verticalLineHeight;
				const shiftY = 1;
				const startY = startPoint.y - shiftY;
				const shadowOffset = this.focusedNode === connector.id ? 12 : 0;
				const rounded = {
					start: '',
					end: ''
				};
				let arcRadius = 0;
				if (Math.round(startPoint.x) > Math.round(endPoint.x)) {
					arcRadius = 15;
					rounded.start = 'a15,15 0 0 1 -15,15';
					rounded.end = 'a15,15 0 0 0 -15,15';
				} else if (Math.round(startPoint.x) < Math.round(endPoint.x)) {
					arcRadius = -15;
					rounded.start = 'a15,15 0 0 0 15,15';
					rounded.end = 'a15,15 0 0 1 15,15';
				}
				const adjustedEndY = endPoint.y - shadowOffset;
				return [`M${startPoint.x} ${startY}`, `V${startY + verticalLineHeight}`, `${String(rounded.start)}`, `H${endPoint.x + arcRadius}`, `${String(rounded.end)}`, `V${adjustedEndY}`].join('');
			},
			subscribeOnEvents() {
				this.events = {
					[events.HR_DEPARTMENT_CONNECT]: this.onAddConnector,
					[events.HR_DEPARTMENT_DISCONNECT]: this.onRemoveConnector,
					[events.HR_DEPARTMENT_ADAPT_SIBLINGS]: this.onAdaptSiblingConnectors,
					[events.HR_DEPARTMENT_ADAPT_CONNECTOR_HEIGHT]: this.onAdaptConnectorHeight
				};
				Object.entries(this.events).forEach(([event, handle]) => {
					main_core_events.EventEmitter.subscribe(event, handle);
				});
				main_core.Event.bind(window, 'resize', this.onResizeWindow);
			},
			unsubscribeFromEvents() {
				Object.entries(this.events).forEach(([event, handle]) => {
					main_core_events.EventEmitter.unsubscribe(event, handle);
				});
				main_core.Event.unbind(window, 'resize', this.onResizeWindow);
			},
			onResizeWindow() {
				const offset = (window.innerWidth - this.prevWindowWidth) / 2;
				this.prevWindowWidth = window.innerWidth;
				if (offset === 0) {
					return;
				}
				Object.keys(this.connectors).forEach(key => {
					const connector = this.connectors[key];
					if (connector.startPoint && connector.endPoint) {
						const startPointX = connector.startPoint.x;
						const endPointX = connector.endPoint.x;
						Object.assign(connector.startPoint, {
							x: startPointX + offset
						});
						Object.assign(connector.endPoint, {
							x: endPointX + offset
						});
					}
				});
			}
		},
		template: `
		<svg class="humanresources-tree__connectors" fill="none">
			<marker
				id='arrow'
				markerUnits='userSpaceOnUse'
				markerWidth='20'
				markerHeight='12'
				refX='10'
				refY='10.5'
			>
				<path d="M1 1L10 10L19 1" class="--highlighted" />
			</marker>
			<path
				v-for="(connector, id) in connectors"
				v-show="connector.show"
				:ref="id"
				:marker-end="connector.highlighted ? 'url(#arrow)' : null"
				:class="{ '--highlighted': connector.highlighted }"
				:id="id"
				:d="getPath(id)"
			></path>
		</svg>
	`
	};

	const FULL_WIDTH = 302;
	const CANVAS_MOVE_SPEED = 15;
	class TreeNodeDragController {
		#prevAffectedItems;
		#targetData;
		#transform;
		#tree;
		#draggedItem;
		#ghost;
		#positionPointer;
		#zoom;
		#canvas;
		#prevPageX = 0;
		#prevPageY = 0;
		#targetTeams;
		#permissionChecker;
		#draggedEntityType;
		#mouseMoveHandler;
		#mouseUpHandler;
		#mouseWheelHandler;
		constructor(el) {
			main_core.Event.bind(el, 'mousedown', event => {
				this.#onMouseDown(event);
			});
			this.#mouseMoveHandler = event => {
				this.#onMouseMove(event);
			};
			this.#mouseUpHandler = event => {
				this.#onMouseUp(event);
			};
			this.#mouseWheelHandler = event => {
				this.#onMouseWheel(event);
			};
			this.#permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
		}
		#onMouseDown({
			target,
			currentTarget: tree,
			pageX,
			pageY
		}) {
			if (!main_core.Dom.hasClass(target, 'humanresources-tree__node_dnd-icon')) {
				return;
			}
			event.stopPropagation();
			this.#tree = tree;
			this.#zoom = Number(tree.dataset.zoom);
			this.#canvas = {
				x: Number(tree.dataset.x),
				y: Number(tree.dataset.y)
			};
			this.#draggedItem = target.closest('.humanresources-tree__node');
			this.#ghost = this.#createGhost();
			this.#prevPageX = pageX;
			this.#prevPageY = pageY;
			this.#positionPointer = this.#createPositionPointer();
			this.#targetTeams = [];
			this.#prevAffectedItems = [];
			this.#transform = {
				x: 0,
				y: 0,
				prevX: 0,
				prevY: 0
			};
			this.#targetData = {};
			this.#draggedEntityType = main_core.Dom.hasClass(this.#draggedItem, '--team') ? humanresources_companyStructure_utils.EntityTypes.team : humanresources_companyStructure_utils.EntityTypes.department;
			main_core.Dom.addClass(tree, '--drag-progress');
			main_core.Dom.addClass(this.#draggedItem.parentElement.parentElement, '--blur');
			this.#setPositionPointerTransform(this.#draggedItem);
			this.#setStyles();
			main_core.Event.bind(document, 'mousemove', this.#mouseMoveHandler);
			main_core.Event.bind(document, 'mouseup', this.#mouseUpHandler);
			main_core.Event.bind(document, 'wheel', this.#mouseWheelHandler);
			main_core_events.EventEmitter.emit(events.HR_ENTITY_TOGGLE_ELEMENTS, {
				shouldShowElements: false
			});
			const draggedId = Number(this.#draggedItem.dataset.id);
			main_core_events.EventEmitter.emit(events.HR_DRAG_ENTITY, {
				draggedId
			});
		}
		#onMouseMove({
			pageX,
			pageY
		}) {
			main_core.Dom.addClass(this.#draggedItem, '--hidden');
			main_core.Dom.addClass(this.#tree.parentElement, '--disabled-transition');
			main_core.Dom.removeClass(this.#positionPointer, ['--inside', '--no-permission']);
			main_core.Dom.style(this.#positionPointer, 'height', `${this.#draggedItem.offsetHeight}px`);
			this.#resetTeamsBlur();
			this.#transform.prevX = this.#transform.x;
			this.#transform.prevY = this.#transform.y;
			this.#transform.x += (pageX - this.#prevPageX) / this.#zoom;
			this.#transform.y += (pageY - this.#prevPageY) / this.#zoom;
			this.#prevPageX = pageX;
			this.#prevPageY = pageY;
			this.#prevAffectedItems.forEach(affectedItem => this.#setTransform(affectedItem, 0, 0));
			this.#prevAffectedItems = [];
			const {
				directionX,
				directionY
			} = this.#checkForDraggedOverflow();
			this.#transform.x = directionX === 0 ? this.#transform.x : this.#transform.x + directionX * CANVAS_MOVE_SPEED / this.#zoom;
			this.#transform.y = directionY === 0 ? this.#transform.y : this.#transform.y + directionY * CANVAS_MOVE_SPEED / this.#zoom;
			this.#setTransform(this.#ghost, this.#transform.x, this.#transform.y, 4);
			this.#setPositionPointerTransform(this.#draggedItem);
			this.#targetData = this.#getTargetData();
			if (!this.#targetData.insertion) {
				return;
			}
			const {
				insertion,
				targetItem,
				hasPermission
			} = this.#targetData;
			if (!hasPermission) {
				main_core.Dom.addClass(this.#positionPointer, '--no-permission');
			}
			this.#setPositionPointerTransform(targetItem);
			switch (insertion) {
				case 'reorder':
					{
						const affectedItems = this.#reorderEntity(targetItem);
						this.#prevAffectedItems = affectedItems;
						break;
					}
				case 'sibling-left':
				case 'sibling-right':
					{
						const affectedItems = this.#changeParentWithReorder(targetItem, insertion);
						this.#prevAffectedItems = affectedItems;
						break;
					}
				default:
					main_core.Dom.addClass(this.#positionPointer, '--inside');
					main_core.Dom.style(this.#positionPointer, 'height', `${targetItem.offsetHeight}px`);
			}
		}
		#onMouseUp() {
			this.#setStyles(true);
			main_core.Event.unbind(document, 'mousemove', this.#mouseMoveHandler);
			main_core.Event.unbind(document, 'mouseup', this.#mouseUpHandler);
			main_core.Event.unbind(document, 'mouseup', this.#mouseWheelHandler);
			this.#prevAffectedItems.forEach(item => this.#setTransform(item, 0, 0));
			main_core.Dom.removeClass(this.#tree, '--drag-progress');
			main_core.Dom.removeClass(this.#draggedItem.parentElement.parentElement, '--blur');
			main_core.Dom.removeClass(this.#draggedItem, '--hidden');
			main_core.Dom.removeClass(this.#tree.parentElement, '--disabled-transition');
			main_core.Dom.remove(this.#ghost);
			main_core.Dom.remove(this.#positionPointer);
			this.#resetTeamsBlur();
			main_core_events.EventEmitter.emit(events.HR_ENTITY_TOGGLE_ELEMENTS, {
				shouldShowElements: true
			});
			const {
				insertion,
				targetItem,
				hasPermission
			} = this.#targetData;
			if (!insertion || !hasPermission) {
				return;
			}
			const draggedIndex = [...this.#draggedItem.parentElement.children].indexOf(this.#draggedItem);
			const targetIndex = [...targetItem.parentElement.children].indexOf(targetItem);
			const draggedId = Number(this.#draggedItem.dataset.id);
			main_core_events.EventEmitter.emit(events.HR_DROP_ENTITY, {
				draggedId,
				targetId: Number(targetItem.dataset.id),
				targetIndex,
				affectedItems: this.#prevAffectedItems.map(item => Number(item.dataset.id)),
				direction: draggedIndex < targetIndex ? 1 : -1,
				insertion
			});
		}
		#onMouseWheel({
			shiftKey
		}) {
			if (shiftKey) {
				const currentCanvasX = Number(this.#tree.dataset.x);
				const movementX = currentCanvasX - this.#canvas.x;
				this.#transform.x -= movementX / this.#zoom;
				this.#canvas.x = currentCanvasX;
			} else {
				const currentCanvasY = Number(this.#tree.dataset.y);
				const movementY = currentCanvasY - this.#canvas.y;
				this.#transform.y -= movementY / this.#zoom;
				this.#canvas.y = currentCanvasY;
			}
			this.#setTransform(this.#ghost, this.#transform.x, this.#transform.y, 4);
		}
		#createGhost() {
			const ghost = this.#draggedItem.cloneNode(true);
			main_core.Dom.addClass(ghost, 'humanresources-tree__dnd-ghost');
			main_core.Dom.removeClass(ghost, ['--expanded', '--focused']);
			const {
				x: treeX,
				y: treeY
			} = this.#tree.getBoundingClientRect();
			const {
				x: draggedX,
				y: draggedY
			} = this.#draggedItem.getBoundingClientRect();
			const left = draggedX - treeX;
			const top = draggedY - treeY;
			main_core.Dom.style(ghost, 'left', `${left / this.#zoom}px`);
			main_core.Dom.style(ghost, 'top', `${top / this.#zoom}px`);
			main_core.Dom.append(ghost, this.#tree);
			return ghost;
		}
		#createPositionPointer() {
			const {
				offsetWidth,
				offsetHeight
			} = this.#draggedItem;
			const text = main_core.Dom.hasClass(this.#draggedItem, '--team') ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DRAG_TEAM_LABEL') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_DRAG_DEPARTMENT_LABEL');
			const positionPointer = main_core.Tag.render`
			<div
				class="humanresources-tree__position-pointer"
				style="width: ${offsetWidth}px; height: ${offsetHeight}px;);"
			>
				<div>
					<div class="ui-icon-set --circle-plus"></div>
					<span>${text}</span>
				</div>
				<div>
					<div class="ui-icon-set --cross-circle-50"></div>
					<span>
						${main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_NO_DRAG_PERMISSION')}
					</span>
				</div>
			</div>
		`;
			main_core.Dom.append(positionPointer, this.#tree);
			this.#setPositionPointerTransform(this.#draggedItem);
			return positionPointer;
		}
		#setTransform(element, x, y, rotation = 0) {
			if (x === 0 && y === 0) {
				main_core.Dom.style(element, 'transform', '');
				return;
			}
			main_core.Dom.style(element, 'transform', `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg)`);
		}
		#setPositionPointerTransform(node) {
			const {
				x: treeX,
				y: treeY
			} = this.#tree.getBoundingClientRect();
			const {
				x: nodeX,
				y: nodeY
			} = node.getBoundingClientRect();
			const x = (nodeX - treeX) / this.#zoom;
			const y = (nodeY - treeY) / this.#zoom;
			this.#setTransform(this.#positionPointer, x, y);
		}
		#getTargetData() {
			main_core.Dom.addClass(this.#ghost, '--disabled-events');
			this.#setTransform(this.#ghost, this.#transform.x, this.#transform.y);
			const reorderThreshold = 0.7;
			const changeParentWithReorderThreshold = 0.6;
			const {
				x,
				y,
				width: draggedWidth,
				height: draggedHeight
			} = this.#ghost.getBoundingClientRect();
			this.#setTransform(this.#ghost, this.#transform.x, this.#transform.y, 4);
			const points = [{
				x,
				y
			}, {
				x: x + draggedWidth,
				y
			}, {
				x,
				y: y + draggedHeight
			}, {
				x: x + draggedWidth,
				y: y + draggedHeight
			}, {
				x,
				y: y + draggedHeight / 2
			}, {
				x: x + draggedWidth,
				y: y + draggedHeight / 2
			}];
			const targetData = points.reduce((acc, point, i) => {
				if (acc.insertion) {
					return acc;
				}
				const belowItem = document.elementFromPoint(point.x, point.y);
				const targetItemSummary = belowItem?.closest('.humanresources-tree__node_summary');
				const targetItem = targetItemSummary?.parentElement;
				if (!targetItem || targetItem === this.#draggedItem) {
					return acc;
				}
				const {
					x: targetX,
					y: targetY,
					width: targetWidth,
					height: targetHeight
				} = targetItem.getBoundingClientRect();
				const sameParent = this.#draggedItem.parentElement === targetItem.parentElement;
				const hasSortPermission = this.#permissionChecker.canSortEntitiesByParentId(Number(targetItem.parentElement.parentElement.dataset.id));
				const allowSort = i === 0 && !main_core.Dom.hasClass(targetItem, '--root') && hasSortPermission;
				acc.targetItem = targetItem;
				if (sameParent && x + reorderThreshold * draggedWidth < targetX + targetWidth && allowSort) {
					return {
						...acc,
						insertion: 'reorder'
					};
				}
				if (!sameParent && y + changeParentWithReorderThreshold * draggedHeight < targetY + targetHeight && allowSort) {
					return {
						...acc,
						insertion: x < targetX + targetWidth / 2 ? 'sibling-left' : 'sibling-right'
					};
				}
				const isDepartmentInsertToTeam = main_core.Dom.hasClass(targetItem, '--team') && !main_core.Dom.hasClass(this.#draggedItem, '--team');
				const isInsertToParent = this.#draggedItem.parentElement.parentElement === targetItem;
				if (isDepartmentInsertToTeam || isInsertToParent) {
					if (isDepartmentInsertToTeam) {
						main_core.Dom.addClass(targetItem, '--blur');
						this.#targetTeams.push(targetItem);
					}
					return acc;
				}
				return {
					...acc,
					insertion: 'inside',
					hasPermission: this.#permissionChecker.canBeParentForEntity(Number(targetItem.dataset.id), this.#draggedEntityType)
				};
			}, {
				hasPermission: true
			});
			main_core.Dom.removeClass(this.#ghost, '--disabled-events');
			return targetData;
		}
		#reorderEntity(targetItem) {
			const children = [...this.#draggedItem.parentElement.children];
			const draggedIndex = children.indexOf(this.#draggedItem);
			const targetIndex = [...targetItem.parentElement.children].indexOf(targetItem);
			const direction = draggedIndex < targetIndex ? 1 : -1;
			const affectedItems = direction > 0 ? children.slice(draggedIndex + 1, targetIndex + 1) : children.slice(targetIndex, draggedIndex);
			affectedItems.forEach(affectedItem => this.#setTransform(affectedItem, -direction * FULL_WIDTH, 0));
			return affectedItems;
		}
		#changeParentWithReorder(targetItem, insertion) {
			const children = [...targetItem.parentElement.children];
			const targetIndex = children.indexOf(targetItem);
			let affectedItems = [];
			if (insertion === 'sibling-right') {
				affectedItems = children.slice(0, targetIndex + 1);
				affectedItems.forEach(affectedItem => this.#setTransform(affectedItem, -FULL_WIDTH, 0));
			} else {
				affectedItems = children.slice(targetIndex);
				affectedItems.forEach(affectedItem => this.#setTransform(affectedItem, FULL_WIDTH, 0));
			}
			return affectedItems;
		}
		#checkForDraggedOverflow() {
			let directionX = 0;
			let directionY = 0;
			const {
				left,
				top
			} = this.#draggedItem.getBoundingClientRect();
			const zoomedLeft = left / this.#zoom;
			const zoomedTop = top / this.#zoom;
			if (zoomedLeft + this.#transform.x < 0) {
				directionX = this.#transform.x < this.#transform.prevX ? -1 : 0;
			}
			if (zoomedLeft + this.#transform.x + this.#draggedItem.offsetWidth > document.body.offsetWidth / this.#zoom) {
				directionX = this.#transform.x > this.#transform.prevX ? 1 : 0;
			}
			if (zoomedTop + this.#transform.y < 0) {
				directionY = this.#transform.y < this.#transform.prevY ? -1 : 0;
			}
			if (zoomedTop + this.#transform.y + this.#draggedItem.offsetHeight > document.body.offsetHeight / this.#zoom) {
				directionY = this.#transform.y > this.#transform.prevY ? 1 : 0;
			}
			if (directionX !== 0 || directionY !== 0) {
				main_core_events.EventEmitter.emit(events.HR_ORG_CHART_TRANSFORM_CANVAS, {
					directionX,
					directionY,
					speed: CANVAS_MOVE_SPEED
				});
			}
			return {
				directionX,
				directionY
			};
		}
		#setStyles(shouldReset) {
			main_core.Dom.style(document.body, 'userSelect', 'none');
			main_core.Dom.style(document.body, '-webkit-user-select', 'none');
			main_core.Dom.style(document.body, 'cursor', 'grabbing');
			if (shouldReset) {
				main_core.Dom.style(document.body, 'userSelect', '');
				main_core.Dom.style(document.body, '-webkit-user-select', '');
				main_core.Dom.style(document.body, 'cursor', '');
			}
		}
		#resetTeamsBlur() {
			this.#targetTeams.forEach(team => main_core.Dom.removeClass(team, '--blur'));
		}
	}

	const DragAndDrop = {
		mounted(el) {
			new TreeNodeDragController(el);
		},
		updated(el, {
			value
		}) {
			const {
				x,
				y,
				zoom
			} = value;
			el.setAttribute('data-zoom', zoom);
			el.setAttribute('data-x', x);
			el.setAttribute('data-y', y);
		}
	};

	// @vue/component
	const Tree = {
		name: 'companyTree',
		components: {
			TreeNode,
			Connectors,
			MoveEmployeeConfirmationPopup: humanresources_companyStructure_structureComponents.MoveEmployeeConfirmationPopup,
			ConfirmationPopup: humanresources_companyStructure_structureComponents.ConfirmationPopup
		},
		directives: {
			dnd: DragAndDrop
		},
		provide() {
			return {
				getTreeBounds: () => this.getTreeBounds()
			};
		},
		props: {
			canvasTransform: {
				type: Object,
				required: true
			}
		},
		emits: ['moveTo', 'showWizard', 'controlDetail'],
		data() {
			return {
				expandedNodes: [],
				isLocatedDepartmentVisible: false,
				isLoaded: false,
				userDropTargetNodeId: null,
				isUserDropAllowed: false,
				draggedUserData: null,
				showDndConfirmationPopup: false,
				showDndErrorPopup: false,
				dndErrorPopupDescription: '',
				dndUserMoveContext: null,
				isCombineOnly: false
			};
		},
		computed: {
			dndTargetEntityType() {
				return this.targetDepartment.entityType || '';
			},
			dndSourceEntityType() {
				return this.departments.get(this.focusedNode)?.entityType || '';
			},
			rootId() {
				const {
					id: rootId
				} = [...this.departments.values()].find(department => {
					return department.parentId === 0;
				});
				return rootId;
			},
			connectors() {
				return this.$refs.connectors;
			},
			targetDepartment() {
				if (!this.dndUserMoveContext?.targetDepartmentId) {
					return null;
				}
				return this.departments.get(this.dndUserMoveContext.targetDepartmentId);
			},
			isTeamTarget() {
				return this.targetDepartment?.entityType === humanresources_companyStructure_utils.EntityTypes.team;
			},
			dndPopupDescription() {
				const phrase = this.isTeamTarget ? 'HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_CONFIRM_POPUP_DESC_ROLE_TEAM' : 'HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_CONFIRM_POPUP_DESC_ROLE_DEPARTMENT';
				return main_core.Loc.getMessage(phrase, {
					'#USER_NAME#': main_core.Text.encode(this.dndUserMoveContext.user.name),
					'#DEPARTMENT_NAME#': main_core.Text.encode(this.targetDepartment.name),
					'[link]': `<a class="hr-department-detail-content__move-user-department-user-link" href="${this.dndUserMoveContext.user.url}">`,
					'[/link]': '</a>'
				});
			},
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['currentDepartments', 'userId', 'focusedNode', 'departments'])
		},
		created() {
			this.treeNodes = new Map();
			this.subscribeOnEvents();
			this.loadHeads([this.rootId]);
		},
		mounted() {
			const departmentToFocus = this.getDepartmentIdForInitialFocus();
			this.currentDepartmentsLocated = [departmentToFocus];
			if (departmentToFocus !== this.rootId) {
				this.expandDepartmentParents(departmentToFocus);
				this.focus(departmentToFocus, {
					expandAfterFocus: true
				});
				return;
			}
			this.expandLowerDepartments();
			this.focus(departmentToFocus);
		},
		beforeUnmount() {
			this.unsubscribeFromEvents();
		},
		methods: {
			getDepartmentIdForInitialFocus() {
				const providedFocusNodeId = UrlProvidedParamsService.getParams().focusNodeId;
				if (providedFocusNodeId) {
					const node = this.departments.get(providedFocusNodeId);
					if (node) {
						return providedFocusNodeId;
					}
				}
				for (const currentDepartmentId of this.currentDepartments) {
					const node = this.departments.get(currentDepartmentId);
					if (node.entityType === humanresources_companyStructure_utils.EntityTypes.department) {
						return currentDepartmentId;
					}
				}
				return this.rootId;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			getTreeBounds() {
				return this.$el.getBoundingClientRect();
			},
			onConnectDepartment({
				data
			}) {
				const {
					id,
					html
				} = data;
				this.treeNodes.set(id, html);
				const departmentIdToFocus = this.getDepartmentIdForInitialFocus();
				if (id === departmentIdToFocus && !this.isLoaded)
					// zoom to  department when loading
					{
						const movingDelay = 1800;
						this.isLoaded = true;
						main_core.Runtime.debounce(() => {
							this.moveTo(departmentIdToFocus);
						}, movingDelay)();
					}
			},
			onDisconnectDepartment({
				data
			}) {
				const {
					id
				} = data;
				const department = this.departments.get(id);
				delete department.prevParentId;
				if (!department.parentId) {
					OrgChartActions.removeDepartment(id);
				}
			},
			onDragEntity({
				data
			}) {
				const {
					draggedId
				} = data;
				if (this.expandedNodes.includes(draggedId)) {
					this.collapseRecursively(draggedId);
				}
			},
			onToggleConnectors({
				data
			}) {
				const {
					shouldShowElements
				} = data;
				this.connectors.toggleAllConnectorsVisibility(shouldShowElements, this.expandedNodes);
			},
			async changeOrder(data) {
				const {
					draggedId,
					targetId,
					affectedItems,
					direction
				} = data;
				const promise = OrgChartActions.orderDepartments(draggedId, targetId, direction, affectedItems.length);
				const fullDepartmentWidth = 302;
				const draggedShift = affectedItems.length * direction * fullDepartmentWidth;
				this.connectors.adaptConnectorsAfterReorder([draggedId], draggedShift, true);
				const affectedShift = -direction * fullDepartmentWidth;
				this.connectors.adaptConnectorsAfterReorder(affectedItems, affectedShift, true);
				const ordered = await promise;
				if (!ordered) {
					this.connectors.adaptConnectorsAfterReorder([draggedId], -draggedShift, true);
					this.connectors.adaptConnectorsAfterReorder(affectedItems, -affectedShift, true);
				}
			},
			async updateParent(data) {
				const {
					draggedId,
					targetId,
					targetIndex,
					insertion
				} = data;
				const {
					id,
					parentId
				} = this.departments.get(draggedId);
				if (parentId === targetId && insertion === 'inside') {
					return;
				}
				let updateParentPromise = null;
				const store = humanresources_companyStructure_chartStore.useChartStore();
				if (insertion === 'sibling-left' || insertion === 'sibling-right') {
					const {
						parentId: targetParentId
					} = this.departments.get(targetId);
					const position = insertion === 'sibling-left' ? targetIndex : targetIndex + 1;
					store.updateDepartment({
						id,
						parentId: targetParentId
					}, position);
					updateParentPromise = chartAPI.updateDepartment(draggedId, targetParentId);
				} else {
					store.updateDepartment({
						id,
						parentId: targetId
					});
					updateParentPromise = chartAPI.updateDepartment(draggedId, targetId);
				}
				this.locateToDepartment(draggedId);
				try {
					await updateParentPromise;
					if (insertion === 'sibling-left' || insertion === 'sibling-right') {
						const {
							parentId: targetParentId
						} = this.departments.get(targetId);
						const {
							children
						} = this.departments.get(targetParentId);
						const shift = insertion === 'sibling-left' ? 1 : 2;
						const affectedCount = children.length - targetIndex - shift;
						await chartAPI.changeOrder(draggedId, -1, affectedCount);
					}
				} catch (err) {
					console.error(err);
				}
			},
			onDropEntity({
				data
			}) {
				const {
					insertion
				} = data;
				if (insertion === 'reorder') {
					this.changeOrder(data);
					return;
				}
				this.updateParent(data);
			},
			onPublicFocusNode({
				data
			}) {
				const {
					nodeId
				} = data;
				const node = this.departments.get(nodeId);
				if (!node) {
					return;
				}
				void this.locateToDepartment(nodeId);
			},
			collapse(nodeId) {
				this.expandedNodes = this.expandedNodes.filter(expandedId => expandedId !== nodeId);
				this.connectors.toggleConnectorsVisibility(nodeId, false);
				this.connectors.toggleConnectorHighlighting(nodeId, false);
			},
			collapseRecursively(nodeId) {
				const deepCollapse = id => {
					this.collapse(id);
					const node = this.departments.get(id);
					node.children?.forEach(childId => {
						if (this.expandedNodes.includes(childId)) {
							deepCollapse(childId);
						}
					});
				};
				const {
					parentId
				} = this.departments.get(nodeId);
				const expandedNode = this.expandedNodes.find(id => {
					const node = this.departments.get(id);
					return node.parentId === parentId;
				});
				if (expandedNode) {
					deepCollapse(expandedNode);
				}
			},
			expand(departmentId, options = {}) {
				const {
					isManual = false
				} = options;
				this.collapseRecursively(departmentId);
				this.expandedNodes = [...this.expandedNodes, departmentId];
				this.connectors.toggleConnectorsVisibility(departmentId, true);
				this.connectors.toggleConnectorHighlighting(departmentId, true);
				const department = this.departments.get(departmentId);
				const childrenWithoutHeads = department.children.filter(childId => {
					return !this.departments.get(childId).heads;
				});
				if (childrenWithoutHeads.length > 0) {
					this.loadHeads(childrenWithoutHeads);
				}
				if (isManual) {
					ui_analytics.sendData({
						tool: 'structure',
						category: 'structure',
						event: 'expand_department'
					});
				}
			},
			focus(nodeId, options = {}) {
				const {
					expandAfterFocus = false,
					showEmployees = false,
					subdivisionsSelected = false
				} = options;
				const hasChildren = this.departments.get(nodeId).children?.length > 0;
				let shouldExpand = expandAfterFocus || !this.expandedNodes.includes(nodeId);
				if (showEmployees) {
					shouldExpand = this.expandedNodes.includes(nodeId);
				}
				if (subdivisionsSelected || !hasChildren) {
					this.collapseRecursively(nodeId);
				}
				if (hasChildren && shouldExpand) {
					this.expand(nodeId, {
						isManual: true
					});
				}
				if (this.focusedNode && !this.expandedNodes.includes(this.focusedNode)) {
					this.connectors.toggleConnectorHighlighting(this.focusedNode, false);
				}
				OrgChartActions.focusDepartment(nodeId);
				this.connectors.toggleConnectorHighlighting(this.focusedNode, true);
			},
			onFocusDepartment({
				data
			}) {
				const {
					nodeId,
					showEmployees,
					subdivisionsSelected
				} = data;
				this.focus(nodeId, {
					showEmployees,
					subdivisionsSelected
				});
				this.$emit('controlDetail', {
					showEmployees,
					preventSwitch: subdivisionsSelected
				});
			},
			tryRemoveDepartment(nodeId, entityType) {
				const localizationMap = {
					team: {
						title: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_TEAM_TITLE'),
						message: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_TEAM_MESSAGE'),
						success: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_TEAM_REMOVED'),
						error: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_TEAM_ERROR')
					},
					default: {
						title: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_DEPARTMENT_TITLE'),
						message: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_DEPARTMENT_MESSAGE'),
						success: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_DEPARTMENT_REMOVED'),
						error: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_DEPARTMENT_ERROR')
					}
				};
				const mapIndex = entityType === humanresources_companyStructure_utils.EntityTypes.team ? 'team' : 'default';
				const messageBox = ui_dialogs_messagebox.MessageBox.create({
					title: localizationMap[mapIndex].title,
					message: localizationMap[mapIndex].message,
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					onOk: async dialog => {
						try {
							await this.removeDepartment(nodeId);
							ui_notification.UI.Notification.Center.notify({
								content: localizationMap[mapIndex].success,
								autoHideDelay: 2000
							});
							dialog.close();
						} catch {
							ui_notification.UI.Notification.Center.notify({
								content: localizationMap[mapIndex].error,
								autoHideDelay: 2000
							});
						}
					},
					onCancel: dialog => dialog.close(),
					minWidth: 250,
					maxWidth: 320,
					minHeight: 175,
					okCaption: this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_CONFIRM_REMOVE_DEPARTMENT_OK_CAPTION'),
					popupOptions: {
						className: 'humanresources-tree__message-box',
						overlay: {
							opacity: 40
						}
					}
				});
				const okButton = messageBox.getOkButton();
				const cancelButton = messageBox.getCancelButton();
				okButton.setRound(true);
				cancelButton.setRound(true);
				okButton.setColor(ui_buttons.ButtonColor.DANGER);
				cancelButton.setColor(ui_buttons.ButtonColor.LIGHT_BORDER);
				messageBox.show();
			},
			async removeDepartment(nodeId) {
				const store = humanresources_companyStructure_chartStore.useChartStore();
				store.updateChatsInChildrenNodes(nodeId);
				await chartAPI.removeDepartment(nodeId);
				const removableDepartment = this.departments.get(nodeId);
				const {
					parentId,
					children: removableDepartmentChildren = []
				} = removableDepartment;
				if (removableDepartmentChildren.length > 0) {
					this.collapse(nodeId);
				}
				OrgChartActions.moveSubordinatesToParent(nodeId);
				await this.$nextTick();
				OrgChartActions.markDepartmentAsRemoved(nodeId);
				this.focus(parentId, {
					expandAfterFocus: true
				});
				this.moveTo(parentId);
			},
			expandDepartmentParents(nodeId) {
				let {
					parentId
				} = this.departments.get(nodeId);
				while (parentId) {
					if (!this.expandedNodes.includes(parentId)) {
						this.expand(parentId);
					}
					parentId = this.departments.get(parentId).parentId;
				}
			},
			expandLowerDepartments() {
				let expandLevel = 0;
				const expandRecursively = departmentId => {
					const {
						children = []
					} = this.departments.get(departmentId);
					if (expandLevel === 4 || children.length === 0) {
						return;
					}
					this.expand(departmentId);
					expandLevel += 1;
					const middleBound = Math.trunc(children.length / 2);
					const childId = children[middleBound];
					if (this.departments.get(childId).children?.length > 0) {
						expandRecursively(childId);
						return;
					}
					for (let i = middleBound - 1; i >= 0; i--) {
						if (traverseSibling(children[i])) {
							return;
						}
					}
					for (let i = middleBound + 1; i < children.length; i++) {
						if (traverseSibling(children[i])) {
							return;
						}
					}
				};
				const traverseSibling = siblingId => {
					const {
						children: currentChildren = []
					} = this.departments.get(siblingId);
					if (currentChildren.length > 0) {
						expandRecursively(siblingId);
						return true;
					}
					return false;
				};
				expandRecursively(this.rootId);
			},
			async locateToCurrentDepartment() {
				// currentDepartmentsLocated manipulation needed to cycle through current departments
				if (this.currentDepartmentsLocated.length === this.currentDepartments.length) {
					this.currentDepartmentsLocated = [];
				}
				const currentDepartment = this.currentDepartments.find(item => !this.currentDepartmentsLocated.includes(item));
				if (!currentDepartment) {
					return;
				}
				this.currentDepartmentsLocated.push(currentDepartment);
				await this.locateToDepartment(currentDepartment);
				OrgChartActions.searchUserInDepartment(this.userId);
			},
			async locateToDepartment(nodeId) {
				this.isLocatedDepartmentVisible = false;
				this.expandDepartmentParents(nodeId);
				this.focus(nodeId, {
					expandAfterFocus: true
				});
				// $nextTick makes sure that this.getTreeBounds() returns correct value when nodeId is not visible
				await this.$nextTick();
				this.isLocatedDepartmentVisible = true;
				await this.moveTo(nodeId);
			},
			async moveTo(nodeId) {
				await this.$nextTick();
				const treeRect = this.getTreeBounds();
				const centerX = treeRect.x + treeRect.width / 2;
				const centerY = treeRect.y + treeRect.height / 2;
				const treeNode = this.treeNodes.get(nodeId);
				const treeNodeRect = treeNode.getBoundingClientRect();
				this.$emit('moveTo', {
					x: centerX - treeNodeRect.x - treeNodeRect.width / 2,
					y: centerY - treeNodeRect.y - treeNodeRect.height / 2,
					nodeId
				});
			},
			loadHeads(departmentIds) {
				const store = humanresources_companyStructure_chartStore.useChartStore();
				store.loadHeads(departmentIds);
			},
			subscribeOnEvents() {
				this.events = {
					[events.HR_DEPARTMENT_CONNECT]: this.onConnectDepartment,
					[events.HR_DEPARTMENT_DISCONNECT]: this.onDisconnectDepartment,
					[events.HR_DEPARTMENT_FOCUS]: this.onFocusDepartment,
					[events.HR_DRAG_ENTITY]: this.onDragEntity,
					[events.HR_DROP_ENTITY]: this.onDropEntity,
					[events.HR_ENTITY_TOGGLE_ELEMENTS]: this.onToggleConnectors,
					[events.HR_PUBLIC_FOCUS_NODE]: this.onPublicFocusNode,
					[events.HR_USER_DRAG_START]: this.onUserDragStart,
					[events.HR_USER_DRAG_DROP]: this.onUserDragDrop,
					[events.HR_USER_DRAG_END]: this.onUserDragEnd,
					[events.HR_USER_DRAG_ENTER_NODE]: this.onUserDragEnterNode,
					[events.HR_USER_DRAG_LEAVE_NODE]: this.onUserDragLeaveNode
				};
				Object.entries(this.events).forEach(([event, handle]) => {
					main_core_events.EventEmitter.subscribe(event, handle);
				});
			},
			unsubscribeFromEvents() {
				Object.entries(this.events).forEach(([event, handle]) => {
					main_core_events.EventEmitter.unsubscribe(event, handle);
				});
			},
			onUserDragStart({
				data
			}) {
				this.draggedUserData = data.user;
			},
			onUserDragEnterNode({
				data
			}) {
				if (!this.draggedUserData) {
					return;
				}
				const hoveredNodeId = data.nodeId;
				const sourceDepartmentId = this.focusedNode;
				if (hoveredNodeId === sourceDepartmentId) {
					this.userDropTargetNodeId = hoveredNodeId;
					this.isUserDropAllowed = false;
					return;
				}
				this.userDropTargetNodeId = hoveredNodeId;
				const movePermissions = this.canMoveUser(sourceDepartmentId, hoveredNodeId);
				this.isUserDropAllowed = movePermissions.isAllowed;
				this.isCombineOnly = movePermissions.combineOnly;
			},
			onUserDragLeaveNode({
				data
			}) {
				if (!this.draggedUserData) {
					return;
				}
				if (this.userDropTargetNodeId === data.nodeId) {
					this.userDropTargetNodeId = null;
					this.isUserDropAllowed = false;
				}
			},
			async onUserDragDrop() {
				if (!this.userDropTargetNodeId || !this.isUserDropAllowed) {
					return;
				}
				this.dndUserMoveContext = {
					user: this.draggedUserData,
					sourceDepartmentId: this.focusedNode,
					targetDepartmentId: this.userDropTargetNodeId,
					sourceRole: this.draggedUserData.role
				};
				this.showDndConfirmationPopup = true;
			},
			async confirmUserMove(payload) {
				this.showDndConfirmationPopup = false;
				const {
					user
				} = this.dndUserMoveContext;
				const userInTarget = (this.targetDepartment?.heads ?? []).find(u => u.id === user.id) || (this.targetDepartment?.employees ?? []).find(u => u.id === user.id);
				const isAlreadyInTarget = Boolean(userInTarget);
				const isRoleTheSame = isAlreadyInTarget && userInTarget.role === payload.role;
				if (isAlreadyInTarget && isRoleTheSame) {
					this.displayDndErrorPopup(user);
					this.dndUserMoveContext = null;
					return;
				}
				try {
					if (payload.isCombineMode) {
						await this.handleCombineUser(this.dndUserMoveContext, payload);
					} else {
						await this.handleMoveUser(this.dndUserMoveContext, payload, isAlreadyInTarget);
					}
					const phrase = this.isTeamTarget ? 'HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_MOVED_SUCCESS_TEAM' : 'HUMANRESOURCES_COMPANY_STRUCTURE_DND_USER_MOVED_SUCCESS_DEPARTMENT';
					ui_notification.UI.Notification.Center.notify({
						content: this.loc(phrase, {
							'#USER_NAME#': main_core.Text.encode(user.name),
							'#DEPARTMENT_NAME#': main_core.Text.encode(this.targetDepartment?.name),
							'#USER_ROLE#': main_core.Text.encode(payload.roleLabel)
						})
					});
				} catch (error) {
					console.error(error);
				}
				this.dndUserMoveContext = null;
			},
			async handleCombineUser(dndContext, payload) {
				const {
					user,
					targetDepartmentId
				} = dndContext;
				const data = await humanresources_companyStructure_userManagementDialog.UserManagementDialogAPI.addUsersToDepartment(targetDepartmentId, [user.id], payload.role);
				humanresources_companyStructure_chartStore.UserService.addUsersToEntity(targetDepartmentId, [{
					...user,
					role: payload.role,
					badgeText: payload.badgeText ?? null
				}], data.userCount, payload.role);
			},
			async handleMoveUser(dndContext, payload, isAlreadyInTarget) {
				const {
					user,
					sourceDepartmentId,
					targetDepartmentId,
					sourceRole
				} = dndContext;
				const targetDepartment = this.departments.get(targetDepartmentId);
				if (isAlreadyInTarget) {
					await humanresources_companyStructure_userManagementDialog.UserManagementDialogAPI.addUsersToDepartment(targetDepartmentId, [user.id], payload.role);
					await DepartmentAPI.removeUserFromDepartment(sourceDepartmentId, user.id);
				} else {
					await DepartmentAPI.moveUserToDepartment(sourceDepartmentId, user.id, targetDepartmentId, payload.role);
				}
				const finalUserCount = targetDepartment.userCount + (isAlreadyInTarget ? 0 : 1);
				humanresources_companyStructure_chartStore.UserService.removeUserFromEntity(sourceDepartmentId, user.id, sourceRole);
				humanresources_companyStructure_chartStore.UserService.addUsersToEntity(targetDepartmentId, [{
					...user,
					role: payload.role,
					badgeText: payload.badgeText ?? null
				}], finalUserCount, payload.role);
			},
			displayDndErrorPopup(user) {
				const phrase = this.isTeamTarget ? 'HUMANRESOURCES_COMPANY_STRUCTURE_DND_ERROR_POPUP_DESC_TEAM' : 'HUMANRESOURCES_COMPANY_STRUCTURE_DND_ERROR_POPUP_DESC_DEPARTMENT';
				this.dndErrorPopupDescription = main_core.Loc.getMessage(phrase, {
					'#USER_NAME#': main_core.Text.encode(user.name),
					'#DEPARTMENT_NAME#': main_core.Text.encode(this.targetDepartment?.name),
					'[link]': `<a class="hr-department-detail-content__move-user-department-user-link" href="${user.url}">`,
					'[/link]': '</a>'
				});
				this.showDndErrorPopup = true;
			},
			cancelUserMove() {
				if (!this.dndUserMoveContext) {
					return;
				}
				this.showDndConfirmationPopup = false;
				this.dndUserMoveContext = null;
			},
			closeDndErrorPopup() {
				this.showDndErrorPopup = false;
				this.dndErrorPopupDescription = '';
				this.dndUserMoveContext = null;
			},
			onUserDragEnd() {
				this.userDropTargetNodeId = null;
				this.isUserDropAllowed = false;
				this.draggedUserData = null;
			},
			canMoveUser(sourceDepartmentId, targetDepartmentId) {
				const permissionChecker = humanresources_companyStructure_permissionChecker.PermissionChecker.getInstance();
				const source = this.departments.get(sourceDepartmentId);
				const target = this.departments.get(targetDepartmentId);
				if (!source || !target) {
					return {
						isAllowed: false,
						combineOnly: false
					};
				}
				const isTeamToDept = source.entityType === humanresources_companyStructure_utils.EntityTypes.team && target.entityType === humanresources_companyStructure_utils.EntityTypes.department;
				if (isTeamToDept) {
					return {
						isAllowed: false,
						combineOnly: false
					};
				}
				const sourcePermission = source.entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_permissionChecker.PermissionActions.teamRemoveMember : humanresources_companyStructure_permissionChecker.PermissionActions.employeeRemoveFromDepartment;
				const canTakeFromSource = permissionChecker.hasPermission(sourcePermission, sourceDepartmentId);
				const targetPermission = this.isTeamTarget ? humanresources_companyStructure_permissionChecker.PermissionActions.teamAddMember : humanresources_companyStructure_permissionChecker.PermissionActions.employeeAddToDepartment;
				const canPutToTarget = permissionChecker.hasPermission(targetPermission, targetDepartmentId);
				if (!canPutToTarget) {
					return {
						isAllowed: false,
						combineOnly: false
					};
				}
				const isDeptToTeam = source.entityType === humanresources_companyStructure_utils.EntityTypes.department && target.entityType === humanresources_companyStructure_utils.EntityTypes.team;
				if (isDeptToTeam) {
					return {
						isAllowed: true,
						combineOnly: true
					};
				}
				return {
					isAllowed: true,
					combineOnly: !canTakeFromSource
				};
			}
		},
		template: `
		<div
			class="humanresources-tree"
			v-if="departments.size > 0"
			v-dnd="canvasTransform"
		>
			<TreeNode
				class="--root"
				:key="rootId"
				:nodeId="rootId"
				:expandedNodes="[...expandedNodes]"
				:canvasZoom="canvasTransform.zoom"
				:currentDepartments="currentDepartments"
				:userDropTargetNodeId="userDropTargetNodeId"
				:isUserDropAllowed="isUserDropAllowed"
				:isDraggingUser="!!draggedUserData"
			></TreeNode>
			<Connectors
				ref="connectors"
				:isLocatedDepartmentVisible="isLocatedDepartmentVisible"
				:treeNodes="treeNodes"
			></Connectors>
			<MoveEmployeeConfirmationPopup
				v-if="showDndConfirmationPopup"
				:description="dndPopupDescription"
				:showRoleSelect="true"
				:showCombineCheckbox="true"
				:isCombineOnly="isCombineOnly"
				:targetType="dndTargetEntityType"
				:sourceType="dndSourceEntityType"
				@confirm="confirmUserMove"
				@close="cancelUserMove"
			/>
			<ConfirmationPopup
				v-if="showDndErrorPopup"
				:withoutTitleBar = true
				:onlyConfirmButtonMode = true
				:confirmBtnText = "loc('HUMANRESOURCES_COMPANY_STRUCTURE_DEPARTMENT_CONTENT_USER_ACTION_MENU_MOVE_TO_ANOTHER_DEPARTMENT_ALREADY_BELONGS_TO_DEPARTMENT_CLOSE_BUTTON')"
				:width="300"
				@action="closeDndErrorPopup"
				@close="closeDndErrorPopup"
			>
				<template v-slot:content>
					<div class="hr-department-detail-content__user-action-text-container">
						<div
							class="hr-department-detail-content__user-belongs-to-department-text-container"
							v-html="dndErrorPopupDescription"
						/>
					</div>
				</template>
			</ConfirmationPopup>
		</div>
	`
	};

	// @vue/component
	const TransformPanel = {
		name: 'transform-panel',
		props: {
			modelValue: {
				type: Object,
				required: true
			}
		},
		emits: ['update:modelValue'],
		data() {
			return {
				selectedId: ''
			};
		},
		computed: {
			zoomInPercent() {
				const percent = '<span class="humanresources-transform-panel__zoom_percent">%</span>';
				return `${(this.modelValue.zoom * 100).toFixed(0)}${percent}`;
			}
		},
		created() {
			this.actions = Object.freeze({
				zoomIn: 'zoomIn',
				zoomOut: 'zoomOut',
				locate: 'locate',
				navigate: 'navigate'
			});
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			onZoom(zoomIn) {
				const leftBound = 0.2;
				const rightBound = 3;
				let direction = -1;
				if (zoomIn) {
					direction = 1;
					this.selectedId = this.actions.zoomIn;
				} else {
					this.selectedId = this.actions.zoomOut;
				}
				const zoom = Number((this.modelValue.zoom + leftBound * direction).toFixed(1));
				if (zoom < leftBound || zoom > rightBound) {
					return;
				}

				// calibrate x and y according to viewpoint center
				const treeRect = this.$parent.$refs.tree.getTreeBounds();
				const centerX = treeRect.width / 2 / this.modelValue.zoom - detailPanelWidth / 2;
				const centerY = treeRect.height / 2 / this.modelValue.zoom;
				const oldCenterX = (centerX - this.modelValue.x) / this.modelValue.zoom;
				const oldCenterY = (centerY - this.modelValue.y) / this.modelValue.zoom;
				const x = centerX - oldCenterX * zoom;
				const y = centerY - oldCenterY * zoom;
				this.$emit('update:modelValue', {
					...this.modelValue,
					zoom,
					x,
					y
				});
			},
			onLocate() {
				main_core_events.EventEmitter.emit(events.HR_ORG_CHART_LOCATE_TO_DEPARTMENT);
				this.selectedId = this.actions.locate;
			},
			onfocusout() {
				this.selectedId = '';
			}
		},
		template: `
		<div class="humanresources-transform-panel" @focusout="onfocusout" tabindex="-1">
			<div
				class="humanresources-transform-panel__locate"
				:class="{ '--selected': selectedId === actions.locate }"
				@click="onLocate"
			>
				{{loc('HUMANRESOURCES_COMPANY_STRUCTURE_TREE_LOCATE')}}
			</div>
			<div class="humanresources-transform-panel__separator"></div>
			<div class="humanresources-transform-panel__zoom">
				<svg
					viewBox="0 0 16 16"
					fill="none"
					class="humanresources-transform-panel__icon --zoom-out"
					:class="{ '--selected': selectedId === actions.zoomOut }"
					@click="onZoom(false)"
				>
					<path fill-rule="evenodd" clip-rule="evenodd" d="M4 8.66671V7.33337H7.33333H8.66667H12V8.66671H8.66667H7.33333H4Z" fill="#6A737F"/>
				</svg>
				<span v-html="zoomInPercent"></span>
				<svg
					viewBox="0 0 16 16"
					fill="none"
					class="humanresources-transform-panel__icon --zoom-in"
					:class="{ '--selected': selectedId === actions.zoomIn }"
					@click="onZoom(true)"
				>
					<path fill-rule="evenodd" clip-rule="evenodd" d="M7.83333 4H9.16667V7.33333H12.5V8.66667H9.16667V12H7.83333V8.66667H4.5V7.33333H7.83333V4Z" fill="#6A737F"/>
				</svg>
			</div>
		</div>
	`
	};

	// @vue/component
	const DetailPanelCollapsedTitle = {
		name: 'detailPanelCollapsedTitle',
		props: {
			title: {
				type: String,
				required: true
			},
			avatars: {
				type: Array,
				required: true
			}
		},
		computed: {
			maxVisibleAvatarsCount() {
				return 2;
			},
			additionalCount() {
				return this.avatars.length > this.maxVisibleAvatarsCount ? this.avatars.length - this.maxVisibleAvatarsCount : 0;
			}
		},
		template: `
		<div class="humanresources-detail-panel__collapsed-title">
			<template v-for="(avatar, index) in avatars">
				<img
					v-if="index < this.maxVisibleAvatarsCount"
					:key="index"
					:src="encodeURI(avatar)"
					class="humanresources-detail-panel__collapsed-title-avatar"
				/>
			</template>
			<div
				v-if="avatars.length > maxVisibleAvatarsCount"
				class="humanresources-detail-panel__collapsed-title-avatar --additional"
			>
			 +{{ additionalCount }}
			</div>
			<div class="humanresources-detail-panel__title">{{ title }}</div>
		</div>
	`
	};

	/**
	 * Component for displaying icon that shows EntityActionMenu
	 */
	// @vue/component
	const DetailPanelEditButton = {
		name: 'detailPanelEditButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			RouteActionMenu: humanresources_companyStructure_structureComponents.RouteActionMenu
		},
		props: {
			entityId: {
				type: Number,
				required: true
			},
			entityType: {
				type: String,
				default: humanresources_companyStructure_utils.EntityTypes.department
			}
		},
		data() {
			return {
				menuVisible: false
			};
		},
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			},
			menu() {
				return new EntityActionMenu(this.entityId, this.entityType, humanresources_companyStructure_api.AnalyticsSourceType.NODE_DETAIL);
			}
		},
		methods: {
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			},
			onActionMenuItemClick(actionId) {
				this.menu.onActionMenuItemClick(actionId);
			}
		},
		template: `
		<div
			v-if="menu.items.length"
			class="humanresources-detail-panel__edit-button"
			:class="{ '--focused': menuVisible }"
			:ref="'detailPanelEditButton'"
			data-id="hr-department-detail-panel__edit-menu-button"
			@click.stop="menuVisible = true"
		>
			<BIcon
				class="humanresources-detail-panel__edit-button-icon"
				:name="set.MORE"
				:size="20"
			/>
		</div>
		<RouteActionMenu
			v-if="menuVisible"
			id="department-detail-content-edit-menu"
			:items="menu.items"
			:width="302"
			:bindElement="$refs.detailPanelEditButton"
			@action="onActionMenuItemClick"
			@close="menuVisible = false"
		/>
	`
	};

	// @vue/component
	const DetailPanel = {
		name: 'detailPanel',
		components: {
			DepartmentContent: humanresources_companyStructure_departmentContent.DepartmentContent,
			DetailPanelCollapsedTitle,
			DetailPanelEditButton
		},
		directives: {
			hint: humanresources_companyStructure_structureComponents.Hint
		},
		props: {
			preventPanelSwitch: Boolean,
			modelValue: Boolean
		},
		emits: ['showWizard', 'removeDepartment', 'update:modelValue'],
		data() {
			return {
				title: '',
				isTeamEntity: false,
				teamColor: null,
				isCollapsed: true,
				isHidden: false,
				isLoading: true,
				needToShowLoader: false
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['focusedNode', 'departments']),
			defaultAvatar() {
				return '/bitrix/js/humanresources/company-structure/org-chart/src/images/default-user.svg';
			},
			headAvatarsArray() {
				const heads = this.departments.get(this.focusedNode).heads ?? [];
				return heads?.filter(employee => employee.role === this.memberRoles.head)?.map(employee => employee.avatar || this.defaultAvatar) ?? [];
			},
			entityType() {
				return this.departments.get(this.focusedNode).entityType;
			},
			memberRoles() {
				return humanresources_companyStructure_api.getMemberRoles(this.entityType);
			},
			isPanelCollapsed() {
				return this.isCollapsed || this.isHidden;
			}
		},
		watch: {
			focusedNode(newId, oldId) {
				this.updateDetailPageHandler(newId, oldId);
			},
			modelValue(collapsed) {
				this.isCollapsed = collapsed;
			},
			departments: {
				handler(newDepartments) {
					const department = newDepartments.get(this.focusedNode);
					if (department) {
						this.title = department.name ?? '';
					}
				},
				deep: true
			}
		},
		created() {
			this.subscribeOnEvents();
		},
		beforeUnmount() {
			this.unsubscribeFromEvents();
		},
		methods: {
			toggleCollapse() {
				this.$emit('update:modelValue', !this.isCollapsed);
			},
			updateDetailPageHandler(nodeId, oldId) {
				if (!this.preventPanelSwitch && oldId !== 0) {
					this.$emit('update:modelValue', false);
				}
				this.isLoading = true;
				const department = this.departments.get(nodeId);
				this.isTeamEntity = department.entityType === humanresources_companyStructure_utils.EntityTypes.team;
				this.title = department.name ?? '';
				this.teamColor = department.teamColor ?? null;
				this.isLoading = false;
			},
			showLoader() {
				this.needToShowLoader = true;
			},
			hideLoader() {
				this.needToShowLoader = false;
			},
			subscribeOnEvents() {
				this.events = {
					[events.HR_ENTITY_TOGGLE_ELEMENTS]: this.onToggleDetailPanel
				};
				Object.entries(this.events).forEach(([event, handle]) => {
					main_core_events.EventEmitter.subscribe(event, handle);
				});
			},
			unsubscribeFromEvents() {
				Object.entries(this.events).forEach(([event, handle]) => {
					main_core_events.EventEmitter.unsubscribe(event, handle);
				});
			},
			onToggleDetailPanel({
				data
			}) {
				const {
					shouldShowElements
				} = data;
				this.isHidden = !shouldShowElements;
			}
		},
		template: `
		<div
			:class="['humanresources-detail-panel', { '--collapsed': isPanelCollapsed }]"
			v-on="isPanelCollapsed ? { click: toggleCollapse } : {}"
			data-id="hr-department-detail-panel__container"
		>
			<div
				v-if="!isLoading"
				class="humanresources-detail-panel-container"
				:class="{ '--hide': needToShowLoader && !isPanelCollapsed }"
			>
				<div class="humanresources-detail-panel__head" 
					 :class="{ '--team': isTeamEntity, '--collapsed': isPanelCollapsed }"
					 :style="{ '--team-head-background': teamColor?.treeHeadBackground }"
				>
					<span
						v-if="!isPanelCollapsed"
						v-hint
						class="humanresources-detail-panel__title"
					>
						{{ title }}
					</span>
					<DetailPanelCollapsedTitle
						v-else
						:title="title"
						:avatars="headAvatarsArray"
					>
					</DetailPanelCollapsedTitle>
					<div class="humanresources-detail-panel__header_buttons_container">
						<DetailPanelEditButton
							v-if="!isPanelCollapsed"
							:entityId="focusedNode"
							:entityType="entityType"
						/>
						<div
							class="humanresources-detail-panel__collapse_button --icon"
							@click="toggleCollapse"
							:class="{ '--collapsed': isPanelCollapsed }"
							data-id="hr-department-detail-panel__collapse-button"
						/>
					</div>
				</div>
				<div class="humanresources-detail-panel__content" v-show="!isPanelCollapsed">
					<DepartmentContent
						@showDetailLoader="showLoader"
						@hideDetailLoader="hideLoader"
						:isCollapsed="isPanelCollapsed"
					/>
				</div>
			</div>
			<div v-if="needToShowLoader && !isPanelCollapsed" class="humanresources-detail-panel-loader-container"/>
		</div>
	`
	};

	// @vue/component
	const FirstPopup = {
		name: 'FirstPopup',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		data() {
			return {
				show: false,
				title: '',
				description: '',
				subDescription: '',
				features: []
			};
		},
		computed: {
			set() {
				return ui_iconSet_api_vue.Set;
			}
		},
		async mounted() {
			this.title = this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_TITLE');
			this.description = this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_DESCRIPTION');
			this.subDescription = this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_SUB_DESCRIPTION');
			this.features = [this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_1'), this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_2'), this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_3'), this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_4'), this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_5'), this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_6'), this.loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_FEATURE_7')];
			const {
				firstTimeOpened
			} = await chartAPI.getDictionary();
			this.show = firstTimeOpened === 'N' && this.title.length > 0;
		},
		methods: {
			closePopup() {
				chartAPI.firstTimeOpened();
				this.show = false;
				top.BX.Event.EventEmitter.emit(events.HR_FIRST_POPUP_SHOW);
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div v-if="show" class="first-popup" data-testid="hr-org-chart-first-popup">
			<div class="first-popup-overlay" @click="closePopup"></div>
			<div class="first-popup-content">
				<div class="title">{{ title }}</div>
				<div class="first-popup-left">
					<p class="description">{{ description }}</p>
					<p class="sub-description">{{ subDescription }}</p>
					<div class="first-popup-list">
						<div class="first-popup-list-item" v-for="(feature, index) in features" :key="index">
							<div class="first-popup-list-item-point">•</div>
							<div class="first-popup-list-item-feature">{{ feature }}</div>
						</div>
					</div>
					<button
						class="ui-btn ui-btn-success first-popup-ui-btn"
						data-testid="hr-org-chart-first-popup-start-button"
						@click="closePopup"
					>
						{{ loc('HUMANRESOURCES_COMPANY_STRUCTURE_FIRST_OPEN_BUTTON_START') }}
					</button>
				</div>
				<div class="first-popup-right">
					<video
						src="/bitrix/js/humanresources/company-structure/org-chart/src/components/first-popup/images/preview.webm"
						autoplay
						loop
						muted
						playsinline
						class="first-popup-animation"
					></video>
				</div>
				<BIcon :name="set.CROSS_25" :size="24" class="first-popup-close" @click="closePopup"></BIcon>
			</div>
		</div>
	`
	};

	// outlasts the 0.2s transform transition of ui.canvas, so hover is recalculated on the settled layout
	const canvasHoverResumeDelay = 250;

	// the mini profile card is rendered in document.body, so the wheel over it never reaches the canvas
	const miniProfilePopupSelector = '.intranet-user-mini-profile-popup';
	// menus of the card (department list, call menu) are popups of their own, outside the card and prefixed by its id
	const miniProfileMenuSelector = '[id^="intranet-user-mini-profile-"]';
	const miniProfileAnchorSelector = '[bx-tooltip-user-id]';

	// a wheel line in pixels, the same step ui.block-diagram uses for its own wheel scrolling
	const wheelLineHeight = 40;

	// @vue/component
	const Chart = {
		components: {
			TransformCanvas: ui_canvas.TransformCanvas,
			Tree,
			TransformPanel,
			ChartWizard: humanresources_companyStructure_chartWizard.ChartWizard,
			FirstPopup,
			DetailPanel,
			TitlePanel
		},
		data() {
			return {
				canvas: {
					shown: false,
					moved: false,
					transforming: false,
					modelTransform: {
						x: 0,
						y: 0,
						zoom: 0.3
					}
				},
				wizard: {
					shown: false,
					isEditMode: false,
					showEntitySelector: true,
					entity: '',
					nodeId: 0,
					source: ''
				},
				detailPanel: {
					collapsed: true,
					preventSwitch: false
				},
				// so we block all controls until transition isn't completed
				isTransitionCompleted: false,
				isDragInProgress: false,
				analyticsQueue: [],
				isAnalyticsBusy: false
			};
		},
		computed: {
			rootId() {
				const {
					id: rootId
				} = [...this.departments.values()].find(department => {
					return department.parentId === 0;
				});
				return rootId;
			},
			...ui_vue3_pinia.mapState(humanresources_companyStructure_chartStore.useChartStore, ['departments', 'currentDepartments'])
		},
		async created() {
			const slider = BX.SidePanel.Instance.getTopSlider();
			slider?.showLoader();
			const [departmentsData, currentDepartments, userId] = await Promise.all([chartAPI.getDepartmentsData(), chartAPI.getCurrentDepartments(), chartAPI.getUserId()]);
			slider?.closeLoader();
			const departments = departmentsData.structure;
			const structureMap = Object.entries(departmentsData.map).reduce((map, [id, value]) => {
				map.set(Number(id), {
					id: Number(id),
					...value
				});
				return map;
			}, new Map());
			const multipleUsers = departmentsData.multipleMembers ?? [];
			const parsedDepartments = chartAPI.createTreeDataStore(departments);
			const availableDepartments = currentDepartments.filter(item => parsedDepartments.has(item));
			OrgChartActions.applyData(parsedDepartments, availableDepartments, userId, structureMap, multipleUsers);
			this.rootOffset = 100;
			this.transformCanvas();
			this.canvas.shown = true;
			this.showConfetti = false;
			main_core_events.EventEmitter.subscribe(events.HR_DEPARTMENT_SLIDER_ON_MESSAGE, this.handleInviteSliderMessage);
			BX.PULL.subscribe({
				type: BX.PullClient.SubscriptionType.Server,
				moduleId: 'humanresources',
				command: 'linkChatsToNodes',
				callback: data => this.clearChatLists(data)
			});
			main_core_events.EventEmitter.subscribe(events.HR_ENTITY_SHOW_WIZARD, this.showWizardEventHandler);
			main_core_events.EventEmitter.subscribe(events.HR_ENTITY_REMOVE, this.removeDepartmentEventHandler);
			main_core_events.EventEmitter.subscribe(events.HR_ORG_CHART_TRANSFORM_CANVAS, this.onCanvasTransformWhenDragging);
			main_core_events.EventEmitter.subscribe(events.HR_ORG_CHART_LOCATE_TO_DEPARTMENT, this.onLocate);
			main_core_events.EventEmitter.subscribe(events.HR_ENTITY_TOGGLE_ELEMENTS, this.onToggleEntityDrag);
			main_core_events.EventEmitter.subscribe(events.HR_USER_DRAG_START, this.onUserDragStart);
			main_core_events.EventEmitter.subscribe(events.HR_USER_DRAG_END, this.onUserDragEnd);
			this.handleAnalyticsAjaxSuccess = this.handleAnalyticsAjaxSuccess.bind(this);
			main_core.addCustomEvent('OnAjaxSuccess', this.handleAnalyticsAjaxSuccess);
		},
		mounted() {
			this.miniProfileAnchor = null;
			this.miniProfileWheelPopup = null;
			main_core.Event.bind(document, 'mouseover', this.onDocumentMouseOver);
		},
		unmounted() {
			main_core.Event.unbind(document, 'mouseover', this.onDocumentMouseOver);
			this.unbindMiniProfileWheel();
			main_core_events.EventEmitter.unsubscribe(events.HR_DEPARTMENT_SLIDER_ON_MESSAGE, this.handleInviteSliderMessage);
			main_core_events.EventEmitter.unsubscribe(events.HR_ENTITY_SHOW_WIZARD, this.showWizardEventHandler);
			main_core_events.EventEmitter.unsubscribe(events.HR_ENTITY_REMOVE, this.removeDepartmentEventHandler);
			main_core_events.EventEmitter.unsubscribe(events.HR_ORG_CHART_TRANSFORM_CANVAS, this.onCanvasTransformWhenDragging);
			main_core_events.EventEmitter.unsubscribe(events.HR_ORG_CHART_LOCATE_TO_DEPARTMENT, this.onLocate);
			main_core_events.EventEmitter.unsubscribe(events.HR_ENTITY_TOGGLE_ELEMENTS, this.onToggleEntityDrag);
			main_core_events.EventEmitter.unsubscribe(events.HR_USER_DRAG_START, this.onUserDragStart);
			main_core_events.EventEmitter.unsubscribe(events.HR_USER_DRAG_END, this.onUserDragEnd);
			clearTimeout(this.hoverResumeTimeout);
			main_core.removeCustomEvent('OnAjaxSuccess', this.handleAnalyticsAjaxSuccess);
		},
		methods: {
			onMoveTo({
				x,
				y,
				nodeId
			}) {
				const {
					x: prevX,
					y: prevY,
					zoom
				} = this.canvas.modelTransform;
				const detailPanelWidthZoomed = detailPanelWidth * zoom;
				const newX = x - detailPanelWidthZoomed / 2;
				const newY = nodeId === this.rootId ? this.rootOffset : y / zoom;
				const samePoint = Math.round(newX) === Math.round(prevX) && Math.round(y) === Math.round(prevY);
				this.detailPanel = {
					...this.detailPanel,
					collapsed: false
				};
				if (samePoint) {
					return;
				}
				this.canvas = {
					...this.canvas,
					moved: true,
					modelTransform: {
						...this.canvas.modelTransform,
						x: newX / zoom,
						y: newY,
						zoom: 1
					}
				};
				this.onUpdateTransform();
			},
			onLocate({
				data
			}) {
				if (data.nodeId) {
					this.$refs.tree.locateToDepartment(data.nodeId);
					return;
				}
				this.$refs.tree.locateToCurrentDepartment();
			},
			showWizardEventHandler({
				data
			}) {
				this.onShowWizard(data);
			},
			sendAnalyticsSequentially(data) {
				this.analyticsQueue.push(data);
				this.processAnalyticsQueue();
			},
			processAnalyticsQueue() {
				if (this.isAnalyticsBusy || this.analyticsQueue.length === 0) {
					return;
				}
				this.isAnalyticsBusy = true;
				const dataToSend = this.analyticsQueue[0];
				ui_analytics.sendData(dataToSend);
			},
			handleAnalyticsAjaxSuccess() {
				if (!this.isAnalyticsBusy) {
					return;
				}
				this.analyticsQueue.shift();
				this.isAnalyticsBusy = false;
				this.processAnalyticsQueue();
			},
			onShowWizard({
				nodeId = 0,
				isEditMode = false,
				type,
				showEntitySelector = true,
				source = '',
				entityType,
				refToFocus
			} = {}) {
				this.wizard = {
					...this.wizard,
					shown: true,
					isEditMode,
					showEntitySelector,
					entity: type,
					nodeId,
					source,
					entityType,
					refToFocus
				};
			},
			onModifyTree({
				id,
				showConfetti
			}) {
				this.showConfetti = showConfetti ?? false;
				const {
					tree
				} = this.$refs;
				tree.locateToDepartment(id);
			},
			onWizardClose() {
				this.wizard.shown = false;
			},
			removeDepartmentEventHandler({
				data
			}) {
				this.onRemoveDepartment(data.nodeId, data.entityType);
			},
			onRemoveDepartment(nodeId, entityType) {
				const {
					tree
				} = this.$refs;
				tree.tryRemoveDepartment(nodeId, entityType);
			},
			async onTransitionEnd() {
				if (this.canvas.moved) {
					this.isTransitionCompleted = true;
				}
				this.canvas.moved = false;
				if (!this.showConfetti) {
					return;
				}
				this.isTransitionCompleted = false;
				const promise = ui_confetti.Confetti.fire({
					particleCount: 300,
					startVelocity: 10,
					spread: 400,
					ticks: 100,
					origin: {
						y: 0.4,
						x: 0.37
					}
				});
				this.showConfetti = false;
				await promise;
				this.isTransitionCompleted = true;
			},
			onControlDetail({
				showEmployees,
				preventSwitch
			}) {
				this.detailPanel = {
					...this.detailPanel,
					preventSwitch
				};
				if (!showEmployees) {
					return;
				}
				this.detailPanel = {
					...this.detailPanel,
					collapsed: false
				};
			},
			transformCanvas() {
				const {
					zoom
				} = this.canvas.modelTransform;
				const {
					offsetWidth,
					offsetHeight
				} = this.$el;
				const [currentDepartment] = this.currentDepartments;
				const y = currentDepartment === this.rootId ? this.rootOffset : offsetHeight / 2 - offsetHeight * zoom / 2;
				this.canvas.modelTransform = {
					...this.canvas.modelTransform,
					x: offsetWidth / 2 - offsetWidth * zoom / 2,
					y
				};
			},
			onUpdateTransform() {
				main_core_events.EventEmitter.emit(events.INTRANET_USER_MINIPROFILE_CLOSE);
				main_core_events.EventEmitter.emit(events.HR_DEPARTMENT_MENU_CLOSE);
				this.suspendCanvasHover();
			},
			// the canvas moves by transform, so the browser keeps the hover of the node that has already left the cursor
			suspendCanvasHover() {
				if (this.isDragInProgress) {
					return;
				}
				this.canvas.transforming = true;
				clearTimeout(this.hoverResumeTimeout);
				this.hoverResumeTimeout = setTimeout(() => {
					this.canvas.transforming = false;
				}, canvasHoverResumeDelay);
			},
			onToggleEntityDrag({
				data
			}) {
				this.isDragInProgress = !data.shouldShowElements;
			},
			onUserDragStart() {
				this.isDragInProgress = true;
				// the drop target is looked up by the cursor, so the tree layer needs its hit testing back at once
				clearTimeout(this.hoverResumeTimeout);
				this.canvas.transforming = false;
			},
			onUserDragEnd() {
				this.isDragInProgress = false;
			},
			handleInviteSliderMessage(event) {
				const [messageEvent] = event.getData();
				const eventId = messageEvent.getEventId();
				if (eventId !== 'BX.Intranet.Invitation:onAdd') {
					return;
				}
				const {
					users
				} = messageEvent.getData();
				users.forEach(user => {
					const invitedUserData = humanresources_companyStructure_utils.getInvitedUserData(user);
					OrgChartActions.inviteUser(invitedUserData);
				});
			},
			clearChatLists(data) {
				const nodeIds = Object.keys(data).map(key => Number(key));
				OrgChartActions.clearNodesChatLists(nodeIds);
			},
			onKeyDown(event) {
				if (!this.isTransitionCompleted) {
					event.preventDefault();
				}
			},
			onCanvasTransformWhenDragging({
				data
			}) {
				const {
					directionX,
					directionY,
					speed
				} = data;
				if (directionX !== 0) {
					this.canvas.modelTransform.x += -directionX * speed;
				}
				if (directionY !== 0) {
					this.canvas.modelTransform.y += -directionY * speed;
				}
			},
			onDocumentMouseOver(event) {
				const popup = event.target.closest(miniProfilePopupSelector);
				if (popup) {
					this.bindMiniProfileWheel(popup);
					return;
				}
				this.unbindMiniProfileWheel();
				if (event.target.closest(miniProfileMenuSelector)) {
					// the card stays open behind its own menu, so the anchor stays ours until the cursor leaves them both
					return;
				}
				if (this.$el.contains(event.target)) {
					this.miniProfileAnchor = event.target.closest(miniProfileAnchorSelector) ?? this.miniProfileAnchor;
					return;
				}

				// a card of a foreign anchor opens only after the cursor has passed that anchor outside the chart
				this.miniProfileAnchor = null;
			},
			bindMiniProfileWheel(popup) {
				if (this.miniProfileWheelPopup === popup && popup.isConnected) {
					return;
				}
				this.unbindMiniProfileWheel();
				if (!this.miniProfileAnchor?.isConnected || !this.$el.contains(this.miniProfileAnchor)) {
					return;
				}
				this.miniProfileWheelPopup = popup;
				main_core.Event.bind(popup, 'wheel', this.onMiniProfileWheel, {
					passive: false
				});
			},
			unbindMiniProfileWheel() {
				if (!this.miniProfileWheelPopup) {
					return;
				}
				main_core.Event.unbind(this.miniProfileWheelPopup, 'wheel', this.onMiniProfileWheel, {
					passive: false
				});
				this.miniProfileWheelPopup = null;
			},
			onMiniProfileWheel(event) {
				if (event.ctrlKey) {
					// the canvas owns the zoom: cursor focus, its own limits and trackpad detection
					this.$refs.canvas?.onWheel(event);
					return;
				}
				if (this.findScrollableTarget(event.target, event.deltaY, this.miniProfileWheelPopup)) {
					return;
				}
				const anchorList = this.findScrollableTarget(this.miniProfileAnchor, event.deltaY, this.$el);
				if (anchorList) {
					anchorList.scrollTop += this.toScrollPixels(event, anchorList);
				} else {
					this.panCanvas(event);
				}
				event.preventDefault();
			},
			// repeats what ui.canvas does on panning, which never sees this wheel event: it moves and drops the hover.
			// the raw delta is kept here as well, so panning over the card goes as fast as panning over the canvas
			panCanvas({
				deltaX,
				deltaY,
				shiftKey
			}) {
				const {
					modelTransform
				} = this.canvas;
				modelTransform.x -= shiftKey ? deltaY : deltaX;
				modelTransform.y -= shiftKey ? deltaX : deltaY;
				this.suspendCanvasHover();
			},
			// scrollTop is always in pixels, while some mice report the wheel in lines or pages
			toScrollPixels({
				deltaY,
				deltaMode
			}, element) {
				if (deltaMode === WheelEvent.DOM_DELTA_LINE) {
					return deltaY * wheelLineHeight;
				}
				if (deltaMode === WheelEvent.DOM_DELTA_PAGE) {
					return deltaY * element.clientHeight;
				}
				return deltaY;
			},
			findScrollableTarget(element, deltaY, root) {
				let node = element;
				while (node) {
					if (this.canScrollBy(node, deltaY)) {
						return node;
					}
					node = node === root ? null : node.parentElement;
				}
				return null;
			},
			canScrollBy(element, deltaY) {
				const overflow = main_core.Dom.style(element, 'overflowY');
				if (deltaY === 0 || overflow !== 'auto' && overflow !== 'scroll') {
					return false;
				}
				return deltaY > 0 ? element.scrollTop < element.scrollHeight - element.clientHeight - 1 : element.scrollTop > 0;
			}
		},
		template: `
		<div
			class="humanresources-chart"
			:class="{ '--locked': !isTransitionCompleted, '--canvas-transforming': canvas.transforming }"
			@keydown="onKeyDown"
		>
			<TitlePanel @showWizard="onShowWizard"></TitlePanel>
			<TransformCanvas
				ref="canvas"
				v-if="canvas.shown"
				v-slot="{transform}"
				v-model="canvas.modelTransform"
				@update:modelValue="onUpdateTransform"
				:class="{ '--moved': canvas.moved }"
				@transitionend="onTransitionEnd"
			>
				<Tree
					:canvasTransform="transform"
					ref="tree"
					@moveTo="onMoveTo"
					@showWizard="onShowWizard"
					@controlDetail="onControlDetail"
				></Tree>
			</TransformCanvas>
			<DetailPanel
				@showWizard="onShowWizard"
				@removeDepartment="onRemoveDepartment"
				v-model="detailPanel.collapsed"
				:preventPanelSwitch="detailPanel.preventSwitch"
			></DetailPanel>
			<TransformPanel
				v-model="canvas.modelTransform"
			></TransformPanel>
			<ChartWizard
				v-if="wizard.shown"
				:nodeId="wizard.nodeId"
				:isEditMode="wizard.isEditMode"
				:showEntitySelector="wizard.showEntitySelector"
				:entity="wizard.entity"
				:entityType="wizard.entityType"
				:source="wizard.source"
				:refToFocus="wizard.refToFocus"
				@modifyTree="onModifyTree"
				@close="onWizardClose"
			></ChartWizard>
			<FirstPopup></FirstPopup>
			<div class="humanresources-chart__back"></div>
		</div>
	`
	};

	class UsersTabActionMenu extends AbstractActionMenu {
		constructor(entityId, analyticSource, role, entityType) {
			super(entityId);
			this.analyticSource = analyticSource;
			this.role = role;
			this.entityType = entityType;
			this.items = this.getFilteredItems();
		}
		getItems() {
			return [new AddEmployeeMenuItem(this.entityType, this.role)];
		}
	}

	class EmptyUsersTabActionMenu extends AbstractActionMenu {
		constructor(entityId, analyticSource, role, entityType) {
			super(entityId);
			this.entityType = entityType;
			this.analyticSource = analyticSource;
			this.role = role;
			this.items = this.getFilteredItems();
		}
		getItems() {
			if (this.entityType === humanresources_companyStructure_utils.EntityTypes.team) {
				return [new AddEmployeeMenuItem(this.entityType, this.role)];
			}
			return [new MoveEmployeeMenuItem(), new UserInviteMenuItem(), new AddEmployeeMenuItem(this.entityType, this.role)];
		}
	}

	class FireUserFromCompanyMenuItem extends AbstractMenuItem {
		constructor(isUserInvited) {
			super({
				id: MenuActions.fireUserFromCompany,
				title: isUserInvited ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_DELETE_FROM_COMPANY_TITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_FIRE_FROM_COMPANY_TITLE'),
				description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_FIRE_FROM_COMPANY_SUBTITLE_MSGVER_1'),
				bIcon: {
					name: ui_iconSet_api_core.Main.PERSONS_DENY,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteRed40')
				},
				permissionAction: isUserInvited ? '' : humanresources_companyStructure_permissionChecker.PermissionActions.employeeFire,
				dataTestId: 'hr-department-detail-content__user-list_fire-user-from-department'
			});
		}
		hasPermission(permissionChecker, entityId) {
			return permissionChecker.hasPermissionOfAction(this.permissionAction);
		}
	}

	class MoveFromDepartmentMenuItem extends AbstractMenuItem {
		constructor(entityType) {
			const title = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_MOVE_TO_ANOTHER_TEAM_TITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_MOVE_TO_ANOTHER_DEPARTMENT_TITLE');
			const description = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_MOVE_TO_ANOTHER_TEAM_SUBTITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_MOVE_TO_ANOTHER_DEPARTMENT_SUBTITLE');
			super({
				id: MenuActions.moveUserToAnotherDepartment,
				title,
				description,
				bIcon: {
					name: ui_iconSet_api_core.Main.PERSON_ARROW_LEFT_1,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: null,
				dataTestId: 'hr-department-detail-content__user-list_move-from-department'
			});
			this.entityType = entityType;
		}
		hasPermission(permissionChecker, entityId) {
			const permissions = permissionChecker.currentUserPermissions;
			const addMemberPermissionAction = this.entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_permissionChecker.PermissionActions.teamAddMember : humanresources_companyStructure_permissionChecker.PermissionActions.employeeAddToDepartment;
			const removeMemberPermissionAction = this.entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_permissionChecker.PermissionActions.teamRemoveMember : humanresources_companyStructure_permissionChecker.PermissionActions.employeeRemoveFromDepartment;
			const addMemberPermissionValue = this.entityType === humanresources_companyStructure_utils.EntityTypes.team ? permissions.ACTION_TEAM_MEMBER_ADD : permissions.ACTION_EMPLOYEE_ADD_TO_DEPARTMENT;
			const removeMemberPermissionValue = this.entityType === humanresources_companyStructure_utils.EntityTypes.team ? permissions.ACTION_TEAM_MEMBER_REMOVE : permissions.ACTION_EMPLOYEE_REMOVE_FROM_DEPARTMENT;
			const moveUserPermission = addMemberPermissionValue < removeMemberPermissionValue ? addMemberPermissionAction : removeMemberPermissionAction;
			return permissionChecker.hasPermission(moveUserPermission, entityId);
		}
	}

	class RemoveFromDepartmentMenuItem extends AbstractMenuItem {
		constructor(entityType) {
			const title = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_REMOVE_FROM_TEAM_TITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_REMOVE_FROM_DEPARTMENT_TITLE');
			const description = entityType === humanresources_companyStructure_utils.EntityTypes.team ? main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_REMOVE_FROM_TEAM_SUBTITLE') : main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_REMOVE_FROM_DEPARTMENT_SUBTITLE');
			const color = entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_utils.getColorCode('paletteRed40') : humanresources_companyStructure_utils.getColorCode('paletteBlue50');
			const permissionAction = entityType === humanresources_companyStructure_utils.EntityTypes.team ? humanresources_companyStructure_permissionChecker.PermissionActions.teamRemoveMember : humanresources_companyStructure_permissionChecker.PermissionActions.employeeRemoveFromDepartment;
			super({
				id: MenuActions.removeUserFromDepartment,
				title,
				description,
				bIcon: {
					name: ui_iconSet_api_core.Main.TRASH_BIN,
					size: 20,
					color
				},
				permissionAction,
				dataTestId: 'hr-department-detail-content__user-list_remove-from-department'
			});
		}
	}

	class ShowMultiRoleUserSettingsMenuItem extends AbstractMenuItem {
		constructor() {
			super({
				id: MenuActions.showMultiRoleUserSettings,
				title: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_CHANGE_MULTI_ROLE_SETTINGS_TITLE'),
				description: main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_USER_LIST_ACTION_MENU_CHANGE_MULTI_ROLE_SETTINGS_SUBTITLE'),
				bIcon: {
					name: ui_iconSet_api_core.Actions.SETTINGS_2,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.departmentSettingsEdit,
				dataTestId: 'hr-company-structure_menu__show-multi-role-user-settings-item'
			});
		}
		hasPermission(permissionChecker, entityId) {
			const isFeatureAvailable = permissionChecker.checkMultipleUsersBPSettingsAvailable() || permissionChecker.checkMultipleUsersReportSettingsAvailable();
			return isFeatureAvailable && permissionChecker.hasPermission(this.permissionAction, entityId);
		}
	}

	class UserListActionMenu extends AbstractActionMenu {
		constructor(entityId, entityType, isUserInvited, isUserMultiple) {
			super(entityId);
			this.isUserInvited = isUserInvited;
			this.isUserMultiple = isUserMultiple;
			this.entityType = entityType;
			this.items = this.getFilteredItems();
		}
		getItems() {
			let items = [];
			if (this.entityType === humanresources_companyStructure_utils.EntityTypes.team) {
				items = [new MoveFromDepartmentMenuItem(this.entityType), new RemoveFromDepartmentMenuItem(this.entityType)];
			} else {
				items = [new MoveFromDepartmentMenuItem(this.entityType)];
				if (this.isUserMultiple) {
					items.push(new ShowMultiRoleUserSettingsMenuItem());
				}
				items.push(new RemoveFromDepartmentMenuItem(this.entityType), new FireUserFromCompanyMenuItem(this.isUserInvited));
			}
			return items;
		}
	}

	/**
	 * Menu item for opening a chat or channel.
	 * Displays appropriate title, and description based on chat type.
	 * Checks permissions using hasAccess property of the chat.
	 */
	class OpenChatMenuItem extends AbstractMenuItem {
		static Dictionary = Object.freeze({
			[humanresources_companyStructure_utils.ChatTypes.chat]: {
				title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_OPEN_CHAT_TITLE',
				description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_OPEN_CHAT_DESCRIPTION'
			},
			[humanresources_companyStructure_utils.ChatTypes.channel]: {
				title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_OPEN_CHANNEL_TITLE',
				description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_OPEN_CHANNEL_DESCRIPTION'
			},
			[humanresources_companyStructure_utils.ChatTypes.collab]: {
				title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_OPEN_COLLAB_TITLE',
				description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_OPEN_COLLAB_DESCRIPTION'
			}
		});
		constructor(entityType, chat) {
			const {
				title,
				description
			} = OpenChatMenuItem.Dictionary[chat.type] || {};
			super({
				id: MenuActions.openChat,
				title: main_core.Loc.getMessage(title),
				description: main_core.Loc.getMessage(description),
				bIcon: {
					name: ui_iconSet_api_core.Main.EDIT_PENCIL,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteBlue50')
				},
				permissionAction: null,
				dataTestId: 'hr-department-detail-content__chat-list_open-chat'
			});
			this.entityType = entityType;
			this.chat = chat;
		}
		hasPermission(permissionChecker, entityId) {
			return this.chat.hasAccess;
		}
	}

	/**
	 * Menu item for unbinding a chat or channel from a team or department.
	 * Displays appropriate title, description, and permission requirements
	 * based on the entity type and chat type.
	 */
	class UnbindChatMenuItem extends AbstractMenuItem {
		static Dictionary = Object.freeze({
			[humanresources_companyStructure_utils.EntityTypes.team]: {
				[humanresources_companyStructure_utils.ChatTypes.chat]: {
					title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_TEAM_CHAT_TITLE',
					description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_TEAM_CHAT_DESCRIPTION',
					permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.teamChatEdit
				},
				[humanresources_companyStructure_utils.ChatTypes.channel]: {
					title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_TEAM_CHANNEL_TITLE',
					description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_TEAM_CHANNEL_DESCRIPTION',
					permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.teamChannelEdit
				},
				[humanresources_companyStructure_utils.ChatTypes.collab]: {
					title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_TEAM_COLLAB_TITLE',
					description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_TEAM_COLLAB_DESCRIPTION',
					permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.teamCollabEdit
				}
			},
			[humanresources_companyStructure_utils.EntityTypes.department]: {
				[humanresources_companyStructure_utils.ChatTypes.chat]: {
					title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_DEPARTMENT_CHAT_TITLE',
					description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_DEPARTMENT_CHAT_DESCRIPTION',
					permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.departmentChatEdit
				},
				[humanresources_companyStructure_utils.ChatTypes.channel]: {
					title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_DEPARTMENT_CHANNEL_TITLE',
					description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_DEPARTMENT_CHANNEL_DESCRIPTION',
					permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.departmentChannelEdit
				},
				[humanresources_companyStructure_utils.ChatTypes.collab]: {
					title: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_DEPARTMENT_COLLAB_TITLE',
					description: 'HUMANRESOURCES_COMPANY_STRUCTURE_CHAT_LIST_ACTION_MENU_UNBIND_DEPARTMENT_COLLAB_DESCRIPTION',
					permissionAction: humanresources_companyStructure_permissionChecker.PermissionActions.departmentCollabEdit
				}
			}
		});
		constructor(entityType, chat) {
			const {
				title,
				description,
				permissionAction
			} = UnbindChatMenuItem.Dictionary[entityType][chat.type] || {};
			super({
				id: MenuActions.unbindChat,
				title: main_core.Loc.getMessage(title),
				description: main_core.Loc.getMessage(description),
				bIcon: {
					name: ui_iconSet_api_core.Main.TRASH_BIN,
					size: 20,
					color: humanresources_companyStructure_utils.getColorCode('paletteRed40')
				},
				permissionAction,
				dataTestId: 'hr-department-detail-content__chat-list_unbind-chat'
			});
			this.chat = chat;
		}
		hasPermission(permissionChecker, entityId) {
			return !this.chat.originalNodeId && this.chat.hasAccess && permissionChecker.hasPermission(this.permissionAction, entityId);
		}
	}

	/**
	 * Action menu for chat or channel items in the company structure.
	 * Provides menu items to open or unbind a chat/channel.
	 */
	class ChatListActionMenu extends AbstractActionMenu {
		constructor(entityType, chat, entityId) {
			super(entityId);
			this.chat = chat;
			this.entityType = entityType;
			this.items = this.getFilteredItems();
		}
		getItems() {
			return [new OpenChatMenuItem(this.entityType, this.chat), new UnbindChatMenuItem(this.entityType, this.chat)];
		}
	}

	class NotConvertedState {
		static #subscribeOnEvents() {
			const onCloseByEsc = event => {
				const [sidePanelEvent] = event.data;
				sidePanelEvent.denyAction();
			};
			const onClose = () => {
				main_core_events.EventEmitter.unsubscribe(events.HR_ORG_CHART_CLOSE_BY_ESC, onCloseByEsc);
				main_core_events.EventEmitter.unsubscribe(events.HR_ORG_CHART_CLOSE, onClose);
				clearInterval(this.updateConvertedStatusInterval);
			};
			main_core_events.EventEmitter.subscribe(events.HR_ORG_CHART_CLOSE_BY_ESC, onCloseByEsc);
			main_core_events.EventEmitter.subscribe(events.HR_ORG_CHART_CLOSE, onClose);
		}
		static async mount(containerId) {
			const container = document.getElementById(containerId);
			main_core.Dom.append(this.#getNotConvertedStateScreen(), container);
			this.#subscribeOnEvents();
			const updateTimeMs = 30000;
			this.updateConvertedStatusInterval = setInterval(async () => {
				try {
					await chartAPI.getDictionary();
				} catch (e) {
					if (e.code === 'STRUCTURE_IS_NOT_CONVERTED') {
						return;
					}
					if (e.code === 'STRUCTURE_ACCESS_DENIED') {
						clearInterval(this.updateConvertedStatusInterval);
						window.location.reload();
					}
					throw e;
				}
				clearInterval(this.updateConvertedStatusInterval);
				window.location.reload();
			}, updateTimeMs);
		}
		static #getNotConvertedStateScreen() {
			return main_core.Tag.render`
			<div class="humanresources-not-converted-state-screen">
				<div class="humanresources-not-converted-state-screen__icon"></div>
				<div class="humanresources-not-converted-state-screen__title">
					${main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_NOT_CONVERTED_SCREEN_LOADING_TITLE')}
				</div>
				<div class="humanresources-not-converted-state-screen__description">
					${main_core.Loc.getMessage('HUMANRESOURCES_COMPANY_STRUCTURE_NOT_CONVERTED_SCREEN_LOADING_DESCRIPTION')}
				</div>
			</div>
		`;
		}
	}

	class App {
		static #subscribeOnEvents(app) {
			const onCloseByEsc = event => {
				const [sidePanelEvent] = event.data;
				sidePanelEvent.denyAction();
			};
			const onClose = () => {
				main_core_events.EventEmitter.unsubscribe(events.HR_ORG_CHART_CLOSE_BY_ESC, onCloseByEsc);
				main_core_events.EventEmitter.unsubscribe(events.HR_ORG_CHART_CLOSE, onClose);
				app.unmount();
			};
			main_core_events.EventEmitter.subscribe(events.HR_ORG_CHART_CLOSE_BY_ESC, onCloseByEsc);
			main_core_events.EventEmitter.subscribe(events.HR_ORG_CHART_CLOSE, onClose);
		}
		static async mount(containerId) {
			const container = document.getElementById(containerId);
			const app = ui_vue3.BitrixVue.createApp(Chart);
			const store = ui_vue3_pinia.createPinia();
			app.use(store);
			App.#subscribeOnEvents(app);
			const slider = BX.SidePanel.Instance.getTopSlider();
			if (slider) {
				slider.showLoader();
			}
			main_core.Dom.addClass(container, 'humanresources-chart__back');
			await humanresources_companyStructure_permissionChecker.PermissionChecker.init();
			if (slider) {
				slider.closeLoader();
			}
			main_core.Dom.removeClass(container, 'humanresources-chart__back');
			app.mount(container);
		}
	}

	exports.App = App;
	exports.ChatListActionMenu = ChatListActionMenu;
	exports.EmptyUsersTabActionMenu = EmptyUsersTabActionMenu;
	exports.MenuActions = MenuActions;
	exports.NotConvertedState = NotConvertedState;
	exports.UserListActionMenu = UserListActionMenu;
	exports.UsersTabActionMenu = UsersTabActionMenu;
	exports.events = events;

})(this.BX.Humanresources.CompanyStructure = this.BX.Humanresources.CompanyStructure || {}, BX.Event, BX.Vue3, BX.Vue3.Pinia, BX, BX.UI, BX.UI, BX.Humanresources.CompanyStructure, BX.Humanresources.CompanyStructure, BX.Humanresources.CompanyStructure, BX.UI.IconSet, BX.Humanresources.CompanyStructure, BX.Humanresources.CompanyStructure, window, window, BX.Humanresources.CompanyStructure, BX.UI.EntitySelector, BX.UI.IconSet, BX.UI.Analytics, BX.UI.Notification, BX.Humanresources.CompanyStructure, BX.UI.Dialogs, BX.UI, BX.Humanresources.CompanyStructure, BX, BX.Humanresources.CompanyStructure);
//# sourceMappingURL=org-chart.bundle.js.map

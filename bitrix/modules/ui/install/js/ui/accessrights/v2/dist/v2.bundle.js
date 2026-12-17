/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.AccessRights = this.BX.UI.AccessRights || {};
(function (exports, main_core, main_core_events, ui_buttons, ui_dialogs_messagebox, ui_vue3, ui_vue3_vuex, ui_iconSet_api_core, ui_entitySelector, ui_switcher, ui_vue3_components_popup, main_popup, ui_vue3_components_richMenu, ui_accessrights_v2_itemListSelector, ui_vue3_directives_hint, ui_system_chip_vue, ui_iconSet_api_vue, ui_icon, ui_iconSet_actions, ui_vue3_components_switcher, ui_system_label_vue, ui_system_label, ui_vue3_components_button, ui_system_checkbox_vue, ui_system_checkbox, ui_system_radiobutton, ui_system_radiobutton_vue, ui_ears, ui_hint, ui_notification, ui_analytics, main_loader) {
	'use strict';

	/**
	 * @abstract
	 */
	class Base {
		/*
		 * @abstract
		 */
		getComponentName() {
			throw new Error('not implemented');
		}
		getEmptyValue(item) {
			return item.emptyValue ?? new Set();
		}
		getMinValue(item) {
			if (!main_core.Type.isNil(item.minValue)) {
				return item.minValue;
			}
			return null;
		}
		getMaxValue(item) {
			if (!main_core.Type.isNil(item.maxValue)) {
				return item.maxValue;
			}
			return null;
		}
		isRowValueConfigurable() {
			return true;
		}
	}

	let DependentVariables$2 = class DependentVariables extends Base {
		getComponentName() {
			return 'DependentVariables';
		}
	};

	/**
	 * Single-select variant of DependentVariables. Cell/Row components are shared
	 * (the inherited getComponentName returns 'DependentVariables'); the difference
	 * lives inside PopupContent and is keyed off right.type.
	 */
	class SingleDependentVariables extends DependentVariables$2 {}

	let Multivariables$2 = class Multivariables extends Base {
		getComponentName() {
			return 'Multivariables';
		}
	};

	let Toggler$1 = class Toggler extends Base {
		getComponentName() {
			return 'Toggler';
		}
		getEmptyValue(item) {
			const isFalsy = !item.emptyValue || !item.emptyValue[0];
			if (isFalsy) {
				// use explicit '0' for correctly identify modifications
				return new Set(['0']);
			}
			return super.getEmptyValue(item);
		}
		getMinValue(item) {
			const explicit = super.getMinValue(item);
			if (!main_core.Type.isNull(explicit)) {
				return explicit;
			}
			return new Set(['0']);
		}
		getMaxValue(item) {
			const explicit = super.getMaxValue(item);
			if (!main_core.Type.isNull(explicit)) {
				return explicit;
			}
			return new Set(['1']);
		}
		isRowValueConfigurable() {
			return false;
		}
	};

	let Variables$2 = class Variables extends Base {
		getComponentName() {
			return 'Variables';
		}
	};

	const EntitySelectorContext = Object.freeze({
		ROLE: 'ui.accessrights.v2~role-selector',
		MEMBER: 'ui.accessrights.v2~member-selector',
		VARIABLE: 'ui.accessrights.v2~variable-selector',
		USER: 'ui.accessrights.v2~user-selector'
	});
	const EntitySelectorEntities = Object.freeze({
		ROLE: 'ui.accessrights.v2~role',
		VARIABLE: 'ui.accessrights.v2~variable'
	});

	const STRUCTURE_NODE_ENTITY_TYPE = Object.freeze({
		TEAM: 'team',
		DEPARTMENT: 'department'
	});
	const STRUCTURE_NODE_ENTITY_TYPE_INFO = Object.freeze({
		[STRUCTURE_NODE_ENTITY_TYPE.DEPARTMENT]: {
			commonPrefix: 'SND',
			recursivePrefix: 'SNDR',
			memberType: 'structuredepartments'
		},
		[STRUCTURE_NODE_ENTITY_TYPE.TEAM]: {
			commonPrefix: 'SNT',
			recursivePrefix: 'SNTR',
			memberType: 'structureteams'
		}
	});
	class SelectorService {
		#options;
		constructor(options) {
			this.#options = options;
		}
		createDialog(dialogOptions) {
			return new ui_entitySelector.Dialog({
				...dialogOptions,
				context: EntitySelectorContext.MEMBER,
				enableSearch: true,
				alwaysShowLabels: true,
				cacheable: false,
				entities: dialogOptions.entities ?? this.entities()
			});
		}
		entities() {
			const entities = [{
				id: 'user',
				options: {
					intranetUsersOnly: true,
					emailUsers: false,
					inviteEmployeeLink: false,
					inviteGuestLink: false
				}
			}];
			const includedNodeEntityTypes = [];
			if (this.#options.useStructureDepartmentsProviderTab) {
				includedNodeEntityTypes.push('department');
			}
			if (this.#options.addStructureTeamsProviderTab) {
				includedNodeEntityTypes.push('team');
			}
			if (includedNodeEntityTypes.length > 0) {
				entities.push({
					id: 'structure-node',
					options: {
						selectMode: 'usersAndDepartments',
						allowSelectRootDepartment: true,
						allowFlatDepartments: true,
						includedNodeEntityTypes,
						useMultipleTabs: true,
						visual: {
							avatarMode: 'node',
							tagStyle: 'none'
						}
					}
				});
			}
			if (!this.#options.useStructureDepartmentsProviderTab) {
				entities.push({
					id: 'department',
					options: {
						selectMode: 'usersAndDepartments',
						allowSelectRootDepartment: true,
						allowFlatDepartments: true
					}
				});
			}
			entities.push({
				id: 'site-groups',
				dynamicLoad: true,
				dynamicSearch: true
			});
			if (this.#options.addStructureRolesProviderTab) {
				entities.push({
					id: 'structure-role',
					options: {
						includedNodeEntityTypes: ['team', 'department']
					},
					dynamicLoad: true,
					dynamicSearch: true
				});
			}
			if (this.#options.addProjectsProviderTab) {
				entities.push({
					id: 'project-access-codes'
				});
			}
			if (this.#options.addUserGroupsProviderTab) {
				entities.push({
					id: 'user-groups',
					dynamicLoad: true,
					options: {}
				});
			}
			return entities;
		}

		// eslint-disable-next-line sonarjs/cognitive-complexity
		getItemIdByAccessCode(accessCode) {
			if (/^I?U(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^I?U(\d+)$/) || null;
				const userId = match ? match[1] : null;
				return ['user', userId];
			}
			if (/^DR(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^DR(\d+)$/) || null;
				const departmentId = match ? match[1] : null;
				return ['department', departmentId];
			}
			if (/^D(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^D(\d+)$/) || null;
				const departmentId = match ? match[1] : null;
				return ['department', `${departmentId}:F`];
			}
			if (/^G(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^G(\d+)$/) || null;
				const groupId = match ? match[1] : null;
				return ['site-groups', groupId];
			}
			if (/^(?:ATD|ATE|ATT|AD|AE|AT)[1-9]\d*$/.test(accessCode)) {
				return ['structure-role', accessCode];
			}
			if (accessCode.at(0) === 'A') {
				return ['user-groups', accessCode];
			}
			if (/^SG(\d+)_([AEK])$/.test(accessCode)) {
				return ['project-access-codes', accessCode];
			}
			if (/^SNT(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^SNT(\d+)$/) || null;
				const structureNodeId = match ? match[1] : null;
				return ['structure-node', `${structureNodeId}:F`];
			}
			if (/^SNTR(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^SNTR(\d+)$/) || null;
				const structureNodeId = match ? match[1] : null;
				return ['structure-node', structureNodeId];
			}
			if (/^SND(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^SND(\d+)$/) || null;
				const structureNodeId = match ? match[1] : null;
				return ['structure-node', `${structureNodeId}:F`];
			}
			if (/^SNDR(\d+)$/.test(accessCode)) {
				const match = accessCode.match(/^SNDR(\d+)$/) || null;
				const structureNodeId = match ? match[1] : null;
				return ['structure-node', structureNodeId];
			}
			return ['unknown', accessCode];
		}
		getMemberTypeByItem(item) {
			switch (item.entityId) {
				case 'user':
					return 'users';
				case 'intranet':
				case 'department':
					return 'departments';
				case 'socnetgroup':
				case 'project-access-codes':
					return 'sonetgroups';
				case 'group':
					return 'groups';
				case 'structure-node':
					return this.getItemStructureNodeEntityTypeInfo(item, STRUCTURE_NODE_ENTITY_TYPE.TEAM).memberType;
				case 'site-groups':
				case 'user-groups':
				case 'structure-role':
					return 'usergroups';
				default:
					return '';
			}
		}
		getItemStructureNodeEntityTypeInfo(item, defaultNodeEntityType) {
			const availableNodeEntityTypes = Object.values(STRUCTURE_NODE_ENTITY_TYPE);
			let itemNodeEntityType = item.getCustomData().get('nodeEntityType') ?? '';
			if (availableNodeEntityTypes.includes(itemNodeEntityType)) {
				return STRUCTURE_NODE_ENTITY_TYPE_INFO[itemNodeEntityType];
			}
			const accessCode = item.getCustomData().get('accessCode') ?? '';
			Object.entries(STRUCTURE_NODE_ENTITY_TYPE_INFO).forEach(([nodeEntityType, info]) => {
				if (accessCode.startsWith(info.commonPrefix)) {
					itemNodeEntityType = nodeEntityType;
				}
			});
			if (!availableNodeEntityTypes.includes(itemNodeEntityType)) {
				itemNodeEntityType = defaultNodeEntityType;
			}
			return STRUCTURE_NODE_ENTITY_TYPE_INFO[itemNodeEntityType];
		}

		// eslint-disable-next-line sonarjs/cognitive-complexity
		getAccessCodeByItem(item) {
			const entityId = item.entityId;
			if (entityId === 'user') {
				return `U${item.id}`;
			}
			if (entityId === 'department') {
				if (main_core.Type.isString(item.id) && item.id.endsWith(':F')) {
					const match = item.id.match(/^(\d+):F$/);
					const originalId = match ? match[1] : null;

					// only members of the department itself
					return `D${originalId}`;
				}

				// whole department recursively
				return `DR${item.id}`;
			}
			if (entityId === 'structure-node') {
				const itemNodeEntityType = this.getItemStructureNodeEntityTypeInfo(item, STRUCTURE_NODE_ENTITY_TYPE.TEAM);
				if (main_core.Type.isString(item.id) && item.id.endsWith(':F')) {
					const match = item.id.match(/^(\d+):F$/);
					const originalId = match ? match[1] : null;
					const prefix = itemNodeEntityType.commonPrefix;
					return `${prefix}${originalId}`;
				}
				const prefix = itemNodeEntityType.recursivePrefix;
				return `${prefix}${item.id}`;
			}
			if (entityId === 'site-groups') {
				return `G${item.id}`;
			}
			if (entityId === 'structure-role') {
				return item.id;
			}
			if (entityId === 'user-groups') {
				return item.id;
			}
			if (entityId === 'project-access-codes') {
				return item.id;
			}
			return '';
		}
		getItemIdsByAccessCodes(accessCodes) {
			const map = new Map();
			accessCodes.forEach(accessCode => {
				map.set(accessCode, this.getItemIdByAccessCode(accessCode));
			});
			return map;
		}
		getMemberByItem(item) {
			const type = this.getMemberTypeByItem(item);
			// the server also gives a workgroup without a picture the default avatar the selector shows
			const avatar = type === 'sonetgroups' ? item.getAvatar() : item.avatar;
			return {
				id: this.getAccessCodeByItem(item),
				type,
				name: item.title.text,
				avatar: main_core.Type.isStringFilled(avatar) ? avatar : null
			};
		}
	}

	class ServiceLocator {
		static #cache = new main_core.Cache.MemoryCache();

		/**
		 * `BX.UI.Hint.createInstance` takes up to 30% of CPU time when multiple hints are mounted on page
		 * (e.g. on a load, search), probably because of `Manager.initByClassName` call in `new Manager`.
		 * therefore, we share a Manager instance across all hints in the app
		 */
		static getHint(appGuid) {
			return this.#cache.remember(`hint-${appGuid}`, () => {
				return BX.UI.Hint.createInstance({
					id: `ui-access-rights-v2-hint-${appGuid}`,
					classNameIcon: 'ui-icon-set --o-question',
					// The air sign of a hint: the outlined question mark, not the filled circle of ui.hint.
					icon: ui_iconSet_api_core.Outline.QUESTION,
					popupParameters: {
						className: 'ui-access-rights-v2-popup-pointer-events ui-hint-popup',
						autoHide: true,
						darkMode: true,
						maxWidth: 280,
						offsetTop: 0,
						offsetLeft: 8,
						angle: true,
						animation: 'fading-slide'
					}
				});
			});
		}
		static getValueTypeByRight(right) {
			return this.getValueType(right.type);
		}
		static getValueType(type) {
			const stringType = String(type);
			return this.#cache.remember(stringType, () => {
				if (stringType === 'dependent_variables') {
					return new DependentVariables$2();
				}
				if (stringType === 'single_dependent_variables') {
					return new SingleDependentVariables();
				}
				if (stringType === 'multivariables') {
					return new Multivariables$2();
				}
				if (stringType === 'toggler') {
					return new Toggler$1();
				}
				if (stringType === 'variables') {
					return new Variables$2();
				}
				console.warn('ui.accessrights.v2: Unknown access right type', type);
				return null;
			});
		}
		static getSelectorService(memberOptions) {
			return new SelectorService(memberOptions);
		}
	}

	function shouldRowBeRendered(accessRightItem) {
		if (!accessRightItem.isShown) {
			return false;
		}
		return !accessRightItem.group || accessRightItem.isGroupExpanded;
	}
	function getSelectedVariables(variables, selected, isAllSelected) {
		if (isAllSelected) {
			return variables;
		}
		const selectedVariables = new Map();
		for (const [variableId, variable] of variables) {
			if (selected.has(variableId)) {
				selectedVariables.set(variableId, variable);
			}
		}
		return selectedVariables;
	}
	function isUseGroupHeadValuesInHintByVariables(selectedVariables) {
		return [...selectedVariables].some(([, value]) => value.isUseGroupHeadValuesInHint === true);
	}
	function getMultipleSelectedVariablesTitle(selectedVariables) {
		const lastVariable = [...selectedVariables.values()].pop();
		if (selectedVariables.size === 1) {
			return lastVariable.title;
		}
		return main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_HAS_SELECTED_ITEMS', {
			'#FIRST_ITEM_NAME#': cutLongTitle(lastVariable.title),
			'#COUNT_REST_ITEMS#': selectedVariables.size - 1
		});
	}
	function cutLongTitle(title) {
		const VARIABLE_TITLE_MAX_LENGTH = 15;
		if (title.length > VARIABLE_TITLE_MAX_LENGTH) {
			return `${title.slice(0, VARIABLE_TITLE_MAX_LENGTH)}...`;
		}
		return title;
	}
	function getMultipleSelectedVariablesHintHtml(selectedVariables, hintTitle, allVariables, isInherit = false, restItemsCount = 0) {
		if (!isInherit && !isHintWorthShowing(selectedVariables.size, restItemsCount)) {
			return '';
		}
		let listItems = '';
		for (const value of makeSortedVariablesArray(selectedVariables, allVariables)) {
			listItems += `<li>${main_core.Text.encode(value.title)}</li>`;
		}
		if (restItemsCount > 0) {
			const restItems = main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_HINT_REST_ITEMS', {
				'#COUNT#': restItemsCount
			});
			listItems += `<li>${main_core.Text.encode(restItems)}</li>`;
		}
		return `
		<p>${main_core.Text.encode(hintTitle)}</p>
		<ul>${listItems}</ul>
	`;
	}

	// the phrase of the host, or the phrase of ui when the host gives none
	function getReadOnlySectionHint(readOnlyHint) {
		return main_core.Type.isStringFilled(readOnlyHint) ? readOnlyHint : main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SECTION_READ_ONLY_HINT');
	}

	// without a list of values the hint starts with the full name of the value: the cell may cut it,
	// and a read only cell opens no selector to read it there
	function appendReadOnlyHintHtml(valuesHintHtml, readOnlyHint, valueTitle = '') {
		const phrase = main_core.Text.encode(getReadOnlySectionHint(readOnlyHint));
		let html = valuesHintHtml ?? '';
		if (!main_core.Type.isStringFilled(html.trim()) && main_core.Type.isStringFilled(valueTitle)) {
			html = `<p>${main_core.Text.encode(valueTitle)}</p>`;
		}
		return `${html}<div class="ui-access-rights-v2-read-only-section-hint-text">${phrase}</div>`;
	}

	// a single name is already shown in the cell itself, so the list pays off from the second one
	// or when the cell hides values whose names never arrived
	function isHintWorthShowing(shownCount, restItemsCount) {
		if (shownCount === 0) {
			return false;
		}
		return shownCount > 1 || restItemsCount > 0;
	}
	function makeSortedVariablesArray(toSort, example) {
		const orderMap = new Map();
		let index = 0;
		for (const [variableId] of example) {
			orderMap.set(variableId, index);
			index++;
		}
		return [...toSort.values()].sort((a, b) => {
			const indexA = orderMap.get(a.id);
			const indexB = orderMap.get(b.id);
			if (main_core.Type.isNil(indexA)) {
				return 1;
			}
			if (main_core.Type.isNil(indexB)) {
				return -1;
			}
			return indexA - indexB;
		});
	}
	const DEFAULT_ALIAS_SEPARATOR = '|';
	function parseAliasKey(key, separator = DEFAULT_ALIAS_SEPARATOR) {
		const parts = key.split(separator);
		return new Set(parts);
	}
	function compileAliasKey(parts, separator = DEFAULT_ALIAS_SEPARATOR) {
		const sortedParts = [...parts].sort();
		return sortedParts.join(separator);
	}
	function normalizeAliasKey(key, separator = DEFAULT_ALIAS_SEPARATOR) {
		const parsed = parseAliasKey(key, separator);
		return compileAliasKey(parsed, separator);
	}
	function saveSortConfigForAllUserGroups(categoryName, sortConfig) {
		return main_core.ajax.runAction('ui.accessrights.setUserSortConfig', {
			data: {
				name: categoryName,
				userSortConfig: sortConfig
			}
		});
	}

	// Shared Air-design switcher options (see #8). Pass a size to override the default 'extra-small'.
	function createAirSwitcherOptions(size = 'extra-small') {
		return {
			size,
			useAirDesign: true,
			style: ui_switcher.AirSwitcherStyle.SOLID
		};
	}

	// Shared hint popup options for the dependent-variables popup (see #7).
	function createHintOptions(text) {
		return {
			text,
			popupOptions: {
				bindOptions: {
					position: 'bottom'
				},
				width: 262,
				angle: {
					position: 'top',
					offset: 33
				}
			}
		};
	}

	class AccessRightsInternalizer {
		transform(externalSource) {
			const result = new Map();
			for (const external of externalSource) {
				const internalized = this.#internalizeExternalSection(external);
				result.set(internalized.sectionCode, internalized);
			}
			return result;
		}
		#internalizeExternalSection(externalSection) {
			const internalizedSection = {
				sectionCode: main_core.Type.isStringFilled(externalSection.sectionCode) ? externalSection.sectionCode : main_core.Text.getRandom(),
				sectionTitle: String(externalSection.sectionTitle),
				sectionSubTitle: main_core.Type.isStringFilled(externalSection.sectionSubTitle) ? externalSection.sectionSubTitle : null,
				sectionHint: main_core.Type.isStringFilled(externalSection.sectionHint) ? externalSection.sectionHint : null,
				sectionIcon: this.#internalizeExternalIcon(externalSection.sectionIcon),
				rights: new Map(),
				isExpanded: true,
				isShown: true,
				action: this.#internalizeExternalSectionAction(externalSection.action),
				isReadOnly: main_core.Type.isBoolean(externalSection.isReadOnly) ? externalSection.isReadOnly : false,
				readOnlyHint: main_core.Type.isStringFilled(externalSection.readOnlyHint) ? externalSection.readOnlyHint : null
			};
			for (const externalItem of externalSection.rights) {
				const internalizedItem = this.internalizeExternalItem(externalItem);
				internalizedSection.rights.set(internalizedItem.id, internalizedItem);
			}
			return internalizedSection;
		}
		#internalizeExternalIcon(externalIcon) {
			if (main_core.Type.isStringFilled(externalIcon?.type) && main_core.Type.isStringFilled(externalIcon?.bgColor)) {
				return {
					type: externalIcon.type,
					bgColor: externalIcon.bgColor
				};
			}
			return null;
		}

		// A dictionary of the titles: the strings of it are kept, anything else of it is dropped.
		internalizeValueMarkerTitles(externalTitles) {
			const titles = {};
			if (!main_core.Type.isPlainObject(externalTitles)) {
				return titles;
			}
			for (const [value, title] of Object.entries(externalTitles)) {
				if (main_core.Type.isStringFilled(title)) {
					titles[value] = title;
				}
			}
			return titles;
		}
		#internalizeValueMarker(externalMarker) {
			if (!main_core.Type.isPlainObject(externalMarker) || !main_core.Type.isStringFilled(externalMarker.pattern) || !main_core.Type.isStringFilled(externalMarker.icon) || !main_core.Type.isStringFilled(externalMarker.title)) {
				return null;
			}
			try {
				// eslint-disable-next-line no-new
				new RegExp(externalMarker.pattern);
			} catch {
				// a pattern the browser does not read marks nothing rather than breaking the whole matrix
				return null;
			}
			return {
				pattern: externalMarker.pattern,
				icon: externalMarker.icon,
				color: main_core.Type.isStringFilled(externalMarker.color) ? externalMarker.color : null,
				title: externalMarker.title,
				valueTitles: this.internalizeValueMarkerTitles(externalMarker.valueTitles)
			};
		}
		#internalizeExternalSectionAction(externalSectionAction) {
			if (main_core.Type.isStringFilled(externalSectionAction?.buttonText)) {
				return {
					buttonText: externalSectionAction.buttonText
				};
			}
			return null;
		}
		internalizeExternalItem(externalItem) {
			const [aliases, separator] = this.#internalizeSelectedVariablesAliases(externalItem.selectedVariablesAliases);
			const normalizedItem = {
				id: String(externalItem.id),
				type: String(externalItem.type),
				title: String(externalItem.title),
				subtitle: main_core.Type.isStringFilled(externalItem.subtitle) ? externalItem.subtitle : null,
				hint: main_core.Type.isStringFilled(externalItem.hint) ? externalItem.hint : null,
				group: main_core.Type.isNil(externalItem.group) ? null : String(externalItem.group),
				groupHead: main_core.Type.isBoolean(externalItem.groupHead) ? externalItem.groupHead : false,
				isShown: true,
				minValue: this.#internalizeValueSet(externalItem.minValue),
				maxValue: this.#internalizeValueSet(externalItem.maxValue),
				defaultValue: this.#internalizeValueSet(externalItem.defaultValue),
				emptyValue: this.#internalizeValueSet(externalItem.emptyValue),
				nothingSelectedValue: this.#internalizeValueSet(externalItem.nothingSelectedValue),
				setEmptyOnSetMinMaxValueInColumn: this.#internalizeSetEmptyOnSetMinMaxValueInColumn(externalItem),
				variables: main_core.Type.isArray(externalItem.variables) || main_core.Type.isMap(externalItem.variables) ? new Map() : null,
				presets: new Map(),
				allSelectedCode: main_core.Type.isStringFilled(externalItem.allSelectedCode) ? externalItem.allSelectedCode : null,
				allSelectedTitle: main_core.Type.isStringFilled(externalItem.allSelectedTitle) ? externalItem.allSelectedTitle : null,
				variablesSource: this.#internalizeVariablesSource(externalItem.variablesSource),
				unloadedVariableTitlePattern: main_core.Type.isStringFilled(externalItem.unloadedVariableTitlePattern) ? externalItem.unloadedVariableTitlePattern : null,
				selectedVariablesAliases: aliases,
				selectedVariablesAliasesSeparator: separator,
				enableSearch: main_core.Type.isBoolean(externalItem.enableSearch) ? externalItem.enableSearch : null,
				showAvatars: main_core.Type.isBoolean(externalItem.showAvatars) ? externalItem.showAvatars : null,
				compactView: main_core.Type.isBoolean(externalItem.compactView) ? externalItem.compactView : null,
				hintTitle: main_core.Type.isStringFilled(externalItem.hintTitle) ? externalItem.hintTitle : null,
				dependentVariablesPopupHint: main_core.Type.isStringFilled(externalItem.dependentVariablesPopupHint) ? externalItem.dependentVariablesPopupHint : null,
				iconClass: main_core.Type.isStringFilled(externalItem.iconClass) ? externalItem.iconClass : null,
				isClickable: main_core.Type.isBoolean(externalItem.isClickable) ? externalItem.isClickable : false,
				isValueClickable: main_core.Type.isBoolean(externalItem.isValueClickable) ? externalItem.isValueClickable : false,
				valueMarker: this.#internalizeValueMarker(externalItem.valueMarker),
				isDeletable: main_core.Type.isBoolean(externalItem.isDeletable) ? externalItem.isDeletable : false,
				isNew: main_core.Type.isBoolean(externalItem.isNew) ? externalItem.isNew : false,
				isModified: main_core.Type.isBoolean(externalItem.isModified) ? externalItem.isModified : false,
				isLocked: externalItem.isLocked === true,
				lockHint: main_core.Type.isStringFilled(externalItem.lockHint) ? externalItem.lockHint : null
			};
			if (normalizedItem.groupHead || normalizedItem.group) {
				normalizedItem.isGroupExpanded = false;
			}
			if (main_core.Type.isArray(externalItem.variables)) {
				for (const variable of externalItem.variables) {
					const normalizedVariable = this.#internalizeExternalVariable(variable);
					normalizedItem.variables.set(normalizedVariable.id, normalizedVariable);
				}
			} else if (main_core.Type.isMap(externalItem.variables)) {
				for (const variable of externalItem.variables.values()) {
					const normalizedVariable = this.#internalizeExternalVariable(variable);
					normalizedItem.variables.set(normalizedVariable.id, normalizedVariable);
				}
			}
			const knownVariableIds = new Set(normalizedItem.variables ? normalizedItem.variables.keys() : []);
			const externalPresets = main_core.Type.isMap(externalItem.presets) ? [...externalItem.presets.values()] : main_core.Type.isArray(externalItem.presets) ? externalItem.presets : [];
			for (const preset of externalPresets) {
				const normalizedPreset = this.#internalizePreset(preset, knownVariableIds);
				if (normalizedPreset) {
					normalizedItem.presets.set(normalizedPreset.id, normalizedPreset);
				}
			}
			return normalizedItem;
		}
		#internalizeSelectedVariablesAliases(externalAliases) {
			if (!main_core.Type.isPlainObject(externalAliases)) {
				return [new Map(), DEFAULT_ALIAS_SEPARATOR];
			}
			const separator = main_core.Type.isString(externalAliases.separator) ? externalAliases.separator : DEFAULT_ALIAS_SEPARATOR;
			const result = new Map();
			for (const [key, value] of Object.entries(externalAliases)) {
				if (key === 'separator') {
					continue;
				}
				result.set(normalizeAliasKey(key, separator), String(value));
			}
			return [result, separator];
		}
		#internalizeValueSet(value) {
			if (main_core.Type.isNil(value)) {
				return null;
			}
			if (main_core.Type.isArray(value)) {
				return new Set(value.map(item => String(item)));
			}
			if (main_core.Type.isSet(value)) {
				return new Set(Array.from(value, item => String(item)));
			}
			return new Set([String(value)]);
		}
		#internalizeSetEmptyOnSetMinMaxValueInColumn(externalItem) {
			const boolOrNull = x => main_core.Type.isBoolean(x) ? x : null;
			if (!main_core.Type.isUndefined(externalItem.setEmptyOnSetMinMaxValueInColumn)) {
				return boolOrNull(externalItem.setEmptyOnSetMinMaxValueInColumn);
			}

			// todo compatibility, can be removed when crm update is out
			return boolOrNull(externalItem.setEmptyOnGroupActions);
		}
		#internalizePreset(externalPreset, knownVariableIds) {
			if (!main_core.Type.isPlainObject(externalPreset) || main_core.Type.isNil(externalPreset.id)) {
				return null;
			}
			const variableIds = (main_core.Type.isArray(externalPreset.variableIds) ? externalPreset.variableIds : []).map(x => String(x)).filter(id => knownVariableIds.has(id));
			if (variableIds.length === 0) {
				return null;
			}
			return {
				id: String(externalPreset.id),
				title: main_core.Type.isStringFilled(externalPreset.title) ? String(externalPreset.title) : '',
				icon: main_core.Type.isStringFilled(externalPreset.icon) ? externalPreset.icon : null,
				description: main_core.Type.isStringFilled(externalPreset.description) ? externalPreset.description : null,
				showGroupHeadItems: main_core.Type.isBoolean(externalPreset.showGroupHeadItems) ? externalPreset.showGroupHeadItems : false,
				variableIds
			};
		}
		#internalizeExternalVariable(externalVariable) {
			return {
				id: String(externalVariable.id),
				title: String(externalVariable.title),
				entityId: main_core.Type.isStringFilled(externalVariable.entityId) ? externalVariable.entityId : null,
				supertitle: main_core.Type.isStringFilled(externalVariable.supertitle) ? externalVariable.supertitle : null,
				avatar: main_core.Type.isStringFilled(externalVariable.avatar) ? externalVariable.avatar : null,
				avatarOptions: main_core.Type.isPlainObject(externalVariable.avatarOptions) ? externalVariable.avatarOptions : null,
				conflictsWith: main_core.Type.isArray(externalVariable.conflictsWith) ? new Set(externalVariable.conflictsWith.map(x => String(x))) : null,
				requires: main_core.Type.isArray(externalVariable.requires) ? new Set(externalVariable.requires.map(x => String(x))) : null,
				dependant: main_core.Type.isArray(externalVariable.dependant) ? new Set(externalVariable.dependant.map(x => String(x))) : null,
				secondary: main_core.Type.isBoolean(externalVariable.secondary) ? externalVariable.secondary : null,
				hint: main_core.Type.isStringFilled(externalVariable.hint) ? externalVariable.hint : null,
				isUseGroupHeadValuesInHint: main_core.Type.isBoolean(externalVariable.isUseGroupHeadValuesInHint) ? externalVariable.isUseGroupHeadValuesInHint : false
			};
		}
		#internalizeVariablesSource(externalSource) {
			if (!main_core.Type.isPlainObject(externalSource) || !main_core.Type.isStringFilled(externalSource.entityId)) {
				return null;
			}
			if (externalSource.dynamicLoad === false) {
				// nothing else fills such a dialog, so the host module gets an empty list instead of its source
				console.warn('ui.accessrights.v2: variablesSource with dynamicLoad disabled leaves the dialog without items', {
					entityId: externalSource.entityId
				});
			}
			return {
				entityId: externalSource.entityId,
				dynamicLoad: main_core.Type.isBoolean(externalSource.dynamicLoad) ? externalSource.dynamicLoad : true,
				dynamicSearch: main_core.Type.isBoolean(externalSource.dynamicSearch) ? externalSource.dynamicSearch : true,
				dynamicSearchMatchMode: main_core.Type.isStringFilled(externalSource.dynamicSearchMatchMode) ? externalSource.dynamicSearchMatchMode : null,
				providerOptions: main_core.Type.isPlainObject(externalSource.providerOptions) ? externalSource.providerOptions : {},
				fillRecentItems: main_core.Type.isBoolean(externalSource.fillRecentItems) ? externalSource.fillRecentItems : false,
				itemEntityId: main_core.Type.isStringFilled(externalSource.itemEntityId) ? externalSource.itemEntityId : externalSource.entityId
			};
		}
	}

	const SingleMember = {
		name: 'SingleMember',
		props: {
			accessCode: {
				type: String,
				required: true
			},
			member: {
				/** @type Member */
				type: Object,
				required: true
			}
		},
		computed: {
			avatarBackgroundImage() {
				return `url('${encodeURI(this.member.avatar)}')`;
			},
			noAvatarClass() {
				if (this.member.type === 'groups') {
					return 'ui-icon-common-user-group';
				}
				if (this.member.type === 'sonetgroups' || this.member.type === 'departments' || this.member.type === 'structuredepartments') {
					return 'ui-icon-common-company';
				}
				if (this.member.type === 'usergroups') {
					return 'ui-icon-common-user-group';
				}
				if (this.member.type === 'structureteams') {
					return 'ui-icon-common-my-plan';
				}
				return 'ui-icon-common-user';
			},
			memberTitle() {
				if (main_core.Type.isStringFilled(this.member.name)) {
					return this.member.name;
				}
				return '';
			}
		},
		template: `
		<div
			class='ui-access-rights-v2-members-item'
			:data-testid="'ui-accessrights-member-' + accessCode"
		>
			<a
				v-if="member.avatar"
				class='ui-access-rights-v2-members-item-avatar'
				:title="memberTitle"
				:style="{
						backgroundImage: avatarBackgroundImage,
						backgroundSize: 'cover',
					}"
			>
			</a>
			<a v-else class='ui-icon ui-access-rights-v2-members-item-icon' :class="noAvatarClass" :title="memberTitle">
				<i></i>
			</a>
		</div>
	`
	};

	const MembersList = {
		name: 'MembersList',
		components: {
			SingleMember
		},
		props: {
			members: {
				/** @type MemberCollection */
				type: Map,
				required: true
			}
		},
		mounted() {
			void this.$nextTick(() => {
				// the keyboard user lands in the list, so Esc closes it right away
				this.$refs.list?.focus({
					preventScroll: true
				});
			});
		},
		methods: {
			contains(element) {
				return Boolean(element) && this.$el.contains(element);
			}
		},
		template: `
		<ul ref="list" class="ui-access-rights-v2-members-list" tabindex="-1">
			<li
				v-for="[accessCode, member] in members"
				:key="accessCode"
				class="ui-access-rights-v2-members-list-item"
			>
				<SingleMember :access-code="accessCode" :member="member"/>
				<span class="ui-access-rights-v2-members-list-name" :title="member.name">{{ member.name }}</span>
			</li>
		</ul>
	`
	};

	const Selector$1 = {
		name: 'Selector',
		emits: ['close'],
		props: {
			userGroup: {
				/** @type UserGroup */
				type: Object,
				required: true
			},
			bindNode: {
				type: HTMLElement,
				required: true
			}
		},
		computed: {
			selectedItems() {
				const result = [];
				for (const accessCode of this.userGroup.members.keys()) {
					result.push(this.getSelectorService().getItemIdByAccessCode(accessCode));
				}
				return result;
			},
			...ui_vue3_vuex.mapState({
				options: state => state.application.options,
				memberOptions: state => state.application.options.additionalMembersParams
			})
		},
		mounted() {
			this.getSelectorService().createDialog({
				targetNode: this.bindNode,
				preselectedItems: this.selectedItems,
				events: {
					onHide: this.onHide
				}
			}).show();
		},
		methods: {
			onHide(event) {
				const dialog = event.getTarget();
				const members = [];
				dialog.selectedItems.forEach(item => {
					members.push(this.getSelectorService().getMemberByItem(item));
				});
				this.$store.dispatch('userGroups/updateMembersForUserGroup', {
					userGroupId: this.userGroup.id,
					members
				});
				this.$emit('close');
			},
			getMemberFromEvent(event) {
				const {
					item
				} = event.getData();
				return this.getSelectorService().getMemberByItem(item);
			},
			getSelectorService() {
				return ServiceLocator.getSelectorService(this.memberOptions);
			}
		},
		// just a template stub
		template: '<div hidden></div>'
	};

	const MAX_SHOWN_MEMBERS$1 = 5;
	const Members = {
		name: 'Members',
		components: {
			SingleMember,
			Selector: Selector$1,
			Popup: ui_vue3_components_popup.Popup,
			MembersList
		},
		props: {
			userGroup: {
				/** @type UserGroup */
				type: Object,
				required: true
			}
		},
		data() {
			return {
				isSelectorShown: false,
				isSelectedMembersPopupShown: false,
				isMembersListShown: false
			};
		},
		popup: null,
		computed: {
			shownMembers() {
				if (this.userGroup.members.size <= MAX_SHOWN_MEMBERS$1) {
					return this.userGroup.members;
				}
				const shownKeyValuePairs = [...this.userGroup.members].slice(0, MAX_SHOWN_MEMBERS$1);
				return new Map(shownKeyValuePairs);
			},
			notShownMembersCount() {
				if (this.userGroup.members.size > MAX_SHOWN_MEMBERS$1) {
					return this.userGroup.members.size - MAX_SHOWN_MEMBERS$1;
				}
				return 0;
			},
			bindNode() {
				return this.$refs.container;
			},
			...ui_vue3_vuex.mapGetters({
				isUserGroupManagementDisabled: 'application/isUserGroupManagementDisabled'
			}),
			isReadOnly() {
				return this.userGroup.isReadOnly === true;
			},
			canChangeMembers() {
				return !this.isReadOnly && !this.isUserGroupManagementDisabled;
			},
			canViewMembersList() {
				return this.isUserGroupManagementDisabled && this.userGroup.members.size > 0;
			},
			membersButtonLabel() {
				const names = [...this.shownMembers.values()].map(member => member.name).filter(name => Boolean(name));
				if (this.notShownMembersCount > 0) {
					names.push(`+ ${this.notShownMembersCount}`);
				}
				return names.join(', ');
			},
			membersListPopupOptions() {
				return {
					bindElement: this.$refs.membersButton,
					autoHide: true,
					closeByEsc: true,
					cacheable: false,
					className: 'ui-access-rights-v2-members-list-popup'
				};
			}
		},
		methods: {
			handleClick() {
				if (!this.canChangeMembers) {
					return;
				}
				this.isSelectorShown = true;
			},
			showMembersList() {
				this.isMembersListShown = true;
			},
			onMembersListClose() {
				const focused = document.activeElement;
				const isFocusLeftInList = !focused || focused === document.body || this.$refs.membersList?.contains(focused);
				this.isMembersListShown = false;
				if (isFocusLeftInList) {
					// a click on another control keeps its focus, Esc returns the focus to the members
					this.$refs.membersButton?.focus({
						preventScroll: true
					});
				}
			}
		},
		template: `
		<div ref="container" class="ui-access-rights-v2-members-container" @click="handleClick">
			<button
				v-if="canViewMembersList"
				ref="membersButton"
				type="button"
				class="ui-access-rights-v2-members ui-access-rights-v2-members-button"
				:aria-label="membersButtonLabel"
				:aria-expanded="isMembersListShown ? 'true' : 'false'"
				@click.stop="showMembersList"
			>
				<SingleMember
					v-for="[accessCode, member] in shownMembers"
					:key="accessCode"
					:access-code="accessCode"
					:member="member"
				/>
				<span v-if="notShownMembersCount > 0" class="ui-access-rights-v2-members-more">
					+ {{ notShownMembersCount }}
				</span>
			</button>
			<div v-else-if="userGroup.members.size > 0" class='ui-access-rights-v2-members'>
				<SingleMember
					v-for="[accessCode, member] in shownMembers"
					:key="accessCode"
					:access-code="accessCode"
					:member="member"
				/>
				<span v-if="notShownMembersCount > 0" class="ui-access-rights-v2-members-more">
					+ {{ notShownMembersCount }}
				</span>
			</div>
			<div
				v-if="canChangeMembers"
				class='ui-access-rights-v2-members-item ui-access-rights-v2-members-item-add'
				:class="{
					'--show-always': userGroup.members.size <= 0,
					'--has-siblings': userGroup.members.size > 0,
				}"
			>
				<div class="ui-icon-set --plus-m"></div>
			</div>
			<Selector
				v-if="isSelectorShown"
				:user-group="userGroup"
				:bind-node="bindNode"
				@close="isSelectorShown = false"
			/>
			<Popup
				v-if="isMembersListShown"
				:options="membersListPopupOptions"
				@close="onMembersListClose"
			>
				<MembersList ref="membersList" :members="userGroup.members"/>
			</Popup>
		</div>
	`
	};

	const RoleHeading = {
		name: 'RoleHeading',
		components: {
			RichMenuPopup: ui_vue3_components_richMenu.RichMenuPopup,
			RichMenuItem: ui_vue3_components_richMenu.RichMenuItem
		},
		props: {
			userGroup: {
				/** @type UserGroup */
				type: Object,
				required: true
			}
		},
		data() {
			return {
				isEdit: false,
				isPopupShown: false
			};
		},
		computed: {
			RichMenuItemIcon: () => ui_vue3_components_richMenu.RichMenuItemIcon,
			...ui_vue3_vuex.mapState({
				isProgress: state => state.application.isProgress,
				guid: state => state.application.guid,
				maxVisibleUserGroups: state => state.application.options.maxVisibleUserGroups
			}),
			...ui_vue3_vuex.mapGetters({
				isMaxVisibleUserGroupsReached: 'userGroups/isMaxVisibleUserGroupsReached',
				isMaxValueSetForAny: 'accessRights/isMaxValueSetForAny',
				isMinValueSetForAny: 'accessRights/isMinValueSetForAny',
				isUserGroupManagementDisabled: 'application/isUserGroupManagementDisabled'
			}),
			isReadOnly() {
				return this.userGroup.isReadOnly === true;
			},
			canSetMaxValues() {
				return this.isMaxValueSetForAny && !this.isReadOnly;
			},
			canSetMinValues() {
				return this.isMinValueSetForAny && !this.isReadOnly;
			},
			canRename() {
				return !this.isReadOnly && !this.isUserGroupManagementDisabled;
			},
			canCopy() {
				return !this.isUserGroupManagementDisabled;
			},
			canRemove() {
				return !this.isReadOnly && !this.isUserGroupManagementDisabled;
			},
			hasMenuItems() {
				return this.canSetMaxValues || this.canSetMinValues || this.canRename || this.canCopy || this.canRemove;
			},
			title: {
				get() {
					return this.userGroup.title;
				},
				set(title) {
					this.$store.dispatch('userGroups/setRoleTitle', {
						userGroupId: this.userGroup.id,
						title
					});
				}
			}
		},
		watch: {
			isEdit(newValue) {
				if (newValue === true) {
					this.bindClickedOutsideHandler();
					void this.$nextTick(() => {
						const container = this.$refs.container;
						const scrollTarget = container.closest('.ui-access-rights-v2-column') ?? container;

						// no smooth behavior: SyncHorizontalScroll echoes scrollLeft back
						// and interrupts the animation in Firefox
						scrollTarget.scrollIntoView({
							block: 'nearest',
							inline: 'nearest'
						});

						// focus() scrolls on its own to the input edge and cuts the column off
						this.$refs.input.focus({
							preventScroll: true
						});
						this.$refs.input.select();
					});
				} else {
					this.unbindClickedOutsideHandler();
				}
			}
		},
		mounted() {
			// todo fix hide/show new role
			if (this.userGroup.isNew) {
				// start editing a newly created role right away
				this.isEdit = true;
			}
		},
		beforeUnmount() {
			this.unbindClickedOutsideHandler();
		},
		methods: {
			bindClickedOutsideHandler() {
				main_core.Event.bind(window, 'click', this.turnOffEditWhenClickedOutside, {
					capture: true
				});
			},
			unbindClickedOutsideHandler() {
				main_core.Event.unbind(window, 'click', this.turnOffEditWhenClickedOutside, {
					capture: true
				});
			},
			turnOffEditWhenClickedOutside(event) {
				if (event.target !== this.$refs.input) {
					this.isEdit = false;
				}
			},
			showDeleteConfirmation() {
				const popup = new main_popup.Popup({
					bindElement: this.$refs.container,
					width: 250,
					overlay: true,
					contentPadding: 10,
					content: this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_POPUP_REMOVE_ROLE'),
					className: 'ui-access-rights-del-role',
					animation: 'fading-slide',
					cacheable: false,
					buttons: [new ui_buttons.Button({
						text: this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_POPUP_REMOVE_ROLE_YES'),
						size: ui_buttons.ButtonSize.SMALL,
						color: ui_buttons.ButtonColor.PRIMARY,
						useAirDesign: true,
						events: {
							click: () => {
								popup.destroy();
								this.$store.dispatch('userGroups/removeUserGroup', {
									userGroupId: this.userGroup.id
								});
							}
						}
					}), new ui_buttons.CancelButton({
						text: this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_CANCEL'),
						size: ui_buttons.ButtonSize.SMALL,
						useAirDesign: true,
						style: ui_buttons.AirButtonStyle.OUTLINE,
						events: {
							click: () => {
								popup.destroy();
							}
						}
					})]
				});
				popup.show();
			},
			showActionsMenu() {
				if (!this.isProgress) {
					this.isPopupShown = true;
				}
			},
			onSetMaxValuesClick() {
				this.isPopupShown = false;
				this.$store.dispatch('userGroups/setMaxAccessRightValues', {
					userGroupId: this.userGroup.id
				});
			},
			onSetMinValuesClick() {
				this.isPopupShown = false;
				this.$store.dispatch('userGroups/setMinAccessRightValues', {
					userGroupId: this.userGroup.id
				});
			},
			onEnableEditClick() {
				this.isPopupShown = false;
				if (!this.canRename) {
					return;
				}
				this.isEdit = true;
			},
			onCopyRoleClick() {
				if (this.isMaxVisibleUserGroupsReached || !this.canCopy) {
					return;
				}
				this.isPopupShown = false;
				this.$store.dispatch('userGroups/copyUserGroup', {
					userGroupId: this.userGroup.id
				});
			},
			onDeleteRoleClick() {
				this.isPopupShown = false;
				if (!this.canRemove) {
					return;
				}
				this.showDeleteConfirmation();
			}
		},
		template: `
		<div ref="container" class='ui-access-rights-v2-role'>
			<div class="ui-access-rights-v2-role-value-container">
				<input
					v-if="isEdit && !isProgress && canRename"
					ref="input"
					type='text'
					class='ui-access-rights-v2-role-input'
					v-model="title"
					:placeholder="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_NAME')"
					@keydown.enter="isEdit = false"
				/>
				<div v-else class='ui-access-rights-v2-role-value' :title="title">{{ title }}</div>
			</div>
			<div
				v-if="hasMenuItems"
				ref="menu"
				class="ui-icon-set --more-l ui-access-rights-v2-icon-more"
				style="position: absolute; right: 11px; top: 5px;"
				@click="showActionsMenu"
			>
				<RichMenuPopup v-if="isPopupShown" @close="isPopupShown = false" :popup-options="{bindElement: $refs.menu}">
					<RichMenuItem
						v-if="canSetMaxValues"
						:icon="RichMenuItemIcon.check"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS')"
						:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS_SUBTITLE')"
						@click="onSetMaxValuesClick"
					/>
					<RichMenuItem
						v-if="canSetMinValues"
						:icon="RichMenuItemIcon['red-lock']"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS')"
						:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS_SUBTITLE')"
						@click="onSetMinValuesClick"
					/>
					<RichMenuItem
						v-if="canRename"
						:icon="RichMenuItemIcon.pencil"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_RENAME')"
						:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_RENAME_SUBTITLE')"
						@click="onEnableEditClick"
					/>
					<RichMenuItem
						v-if="canCopy"
						:icon="RichMenuItemIcon.copy"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_COPY')"
						:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_COPY_ROLE_SUBTITLE')"
						:disabled="isMaxVisibleUserGroupsReached"
						:hint="
							isMaxVisibleUserGroupsReached
								? $Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_COPYING_DISABLED', {
									'#COUNT#': maxVisibleUserGroups,
								})
								: null
						"
						@click="onCopyRoleClick"
					/>
					<RichMenuItem
						v-if="canRemove"
						:icon="RichMenuItemIcon['trash-bin']"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_REMOVE')"
						:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_REMOVE_SUBTITLE')"
						@click="onDeleteRoleClick"
					/>
				</RichMenuPopup>
			</div>
		</div>
	`
	};

	// what the host module puts in its title pattern where the value of the right goes
	const UNLOADED_VARIABLE_VALUE_PLACEHOLDER = '#VALUE#';
	class ItemsMapper {
		static mapUserGroups(userGroups) {
			const result = [];
			for (const userGroup of userGroups.values()) {
				result.push({
					id: userGroup.id,
					entityId: EntitySelectorEntities.ROLE,
					title: userGroup.title,
					supertitle: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE'),
					avatar: '/bitrix/js/ui/accessrights/v2/images/role-avatar.svg',
					tabs: ['recents']
				});
			}
			return result;
		}
		static mapVariables(variables) {
			const items = [];
			for (const variable of variables.values()) {
				const item = main_core.Runtime.clone(variable);
				item.entityId = item.entityId || EntitySelectorEntities.VARIABLE;
				item.tabs = 'recents';
				items.push(item);
			}
			return items;
		}

		/**
		 * A selected value the source did not return an item for: the title is the one the server already put in
		 * the variables of the right, so the value stays visible and can be unchecked like any other.
		 *
		 * The dialog builds a nameless placeholder for such a value on its own, so these options describe both a
		 * locally added item and the repair of that placeholder: hence the flags it has to override are explicit.
		 */
		static mapUnloadedVariable(entityId, value, variable, titlePattern = null) {
			return {
				id: value,
				entityId,
				title: ItemsMapper.#unloadedVariableTitle(value, variable, titlePattern),
				hidden: false,
				deselectable: true,
				saveable: false,
				selected: true,
				searchable: false,
				tabs: 'recents'
			};
		}

		/**
		 * The dictionary of the right names only part of the values a source-fed right may hold, so a value past
		 * that part is captioned by the pattern of the host module. Without a pattern the value itself is shown,
		 * the way it was before the pattern existed.
		 */
		static #unloadedVariableTitle(value, variable, titlePattern) {
			const dictionaryTitle = variable?.title ?? null;
			if (dictionaryTitle !== null) {
				return dictionaryTitle;
			}
			if (!main_core.Type.isStringFilled(titlePattern)) {
				return value;
			}
			return titlePattern.split(UNLOADED_VARIABLE_VALUE_PLACEHOLDER).join(value);
		}
		static mapAllSelectedVariable(right, isSelected) {
			return {
				id: right.allSelectedCode,
				// a synthetic entity keeps the choice out of the recent items the server knows about
				entityId: EntitySelectorEntities.VARIABLE,
				title: right.allSelectedTitle ?? main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ALL_ACCEPTED'),
				saveable: false,
				selected: isSelected,
				searchable: false,
				tabs: 'recents'
			};
		}
	}

	// userGroupId => rightId => subtitle; set by the host module, kept apart from the values and never saved

	// aka Role

	// access code => member

	// user/group/department/set of users

	const NEW_USER_GROUP_ID_PREFIX = 'new~~~';
	const SELECTED_ALL_USER_ID = 'all-users';
	class UserGroupsModel extends ui_vue3_vuex.BuilderModel {
		#initialUserGroups = new Map();
		#sortConfig = {};
		#selectedMember;
		getName() {
			return 'userGroups';
		}
		setInitialUserGroups(groups) {
			this.#initialUserGroups = groups;
			return this;
		}
		setSortConfig(sortConfig) {
			this.#sortConfig = sortConfig;
			return this;
		}
		setSelectedMember(selectedMember) {
			this.#selectedMember = selectedMember;
			return this;
		}
		getState() {
			return {
				collection: main_core.Runtime.clone(this.#initialUserGroups),
				deleted: new Set(),
				selectedMember: this.#selectedMember,
				sortConfig: this.#sortConfig,
				valueSubtitles: new Map()
			};
		}
		getElementState(params = {}) {
			return {
				id: `${NEW_USER_GROUP_ID_PREFIX}${main_core.Text.getRandom()}`,
				isNew: true,
				isModified: true,
				title: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_NAME'),
				accessRights: new Map(),
				members: new Map(),
				isReadOnly: false
			};
		}
		#getUserGroupsCollectionBySelectedMember(state) {
			const result = new Map();
			const selectedMemberId = state.selectedMember?.id ?? SELECTED_ALL_USER_ID;
			const accessCodes = state.selectedMember?.accessCodes ? [...state.selectedMember.accessCodes] : [];
			for (const [userGroupId, userGroup] of state.collection) {
				if (selectedMemberId === SELECTED_ALL_USER_ID || accessCodes.some(code => userGroup.members.has(code))) {
					result.set(userGroupId, userGroup);
				}
			}
			return result;
		}
		getGetters() {
			return {
				shown: (state, getters, rootState) => {
					const selectedMemberId = state.selectedMember?.id ?? SELECTED_ALL_USER_ID;
					const collection = this.#getUserGroupsCollectionBySelectedMember(state);
					if (!state.sortConfig || !state.sortConfig[selectedMemberId]) {
						if (rootState.application.options.maxVisibleUserGroups > 0) {
							return new Map([...collection].slice(0, rootState.application.options.maxVisibleUserGroups));
						}
						return collection;
					}
					const sortedGroups = [...collection].filter(([userGroupId]) => state.sortConfig[selectedMemberId][userGroupId] >= 0).sort(([idA], [idB]) => (state.sortConfig[selectedMemberId][idA] ?? Infinity) - (state.sortConfig[selectedMemberId][idB] ?? Infinity));
					if (rootState.application.options.maxVisibleUserGroups > 0) {
						return new Map(sortedGroups.slice(0, rootState.application.options.maxVisibleUserGroups));
					}
					return new Map(sortedGroups);
				},
				userGroupsBySelectedMember: state => {
					return this.#getUserGroupsCollectionBySelectedMember(state);
				},
				getEmptyAccessRightValue: (state, getters, rootState, rootGetters) => (userGroupId, sectionCode, valueId) => {
					const values = rootGetters['accessRights/getEmptyValue'](sectionCode, valueId);
					return {
						id: valueId,
						values,
						isModified: state.collection.get(userGroupId).isNew
					};
				},
				getAccessRightValue: (state, getters) => (userGroup, sectionCode, valueId) => {
					const value = userGroup.accessRights.get(valueId);
					return value ?? getters.getEmptyAccessRightValue(userGroup.id, sectionCode, valueId);
				},
				defaultAccessRightValues: (state, getters, rootState) => {
					const result = new Map();
					for (const section of rootState.accessRights.collection.values()) {
						if (section.isReadOnly === true) {
							// the host drops values of a read only section on save, so a new role gets none there
							continue;
						}
						for (const [rightId, right] of section.rights) {
							if (main_core.Type.isNil(right.defaultValue)) {
								continue;
							}
							result.set(rightId, {
								id: rightId,
								values: right.defaultValue,
								isModified: true
							});
						}
					}
					return result;
				},
				isModified: state => {
					if (state.deleted.size > 0) {
						return true;
					}
					for (const userGroup of state.collection.values()) {
						if (userGroup.isNew || userGroup.isModified) {
							return true;
						}
						for (const value of userGroup.accessRights.values()) {
							if (value.isModified) {
								return true;
							}
						}
					}
					return false;
				},
				getValueSubtitle: state => (userGroupId, rightId) => {
					return state.valueSubtitles.get(userGroupId)?.get(rightId) ?? null;
				},
				isMaxVisibleUserGroupsReached: (state, getters, rootState, rootGetters) => {
					if (!rootGetters['application/isMaxVisibleUserGroupsSet']) {
						return false;
					}
					return getters.shown.size >= rootState.application.options.maxVisibleUserGroups;
				}
			};
		}
		getActions() {
			return {
				setAccessRightValues: (store, payload) => {
					this.#setAccessRightValuesAction(store, payload);
				},
				setAccessRightValuesForShown: (store, payload) => {
					this.#setAccessRightValuesForShownAction(store, payload);
				},
				setMinAccessRightValues: (store, payload) => {
					this.#setMinAccessRightValuesAction(store, payload);
				},
				setMaxAccessRightValues: (store, payload) => {
					this.#setMaxAccessRightValuesAction(store, payload);
				},
				setMinAccessRightValuesInSection: (store, payload) => {
					this.#setMinAccessRightValuesInSectionAction(store, payload);
				},
				setMaxAccessRightValuesInSection: (store, payload) => {
					this.#setMaxAccessRightValuesInSectionAction(store, payload);
				},
				setMinAccessRightValuesForRight: (store, payload) => {
					this.#setMinAccessRightValuesForRight(store, payload);
				},
				setMaxAccessRightValuesForRight: (store, payload) => {
					this.#setMaxAccessRightValuesForRight(store, payload);
				},
				setRoleTitle: (store, payload) => {
					if (this.#isUserGroupManagementRefused(store, 'setRoleTitle', payload)) {
						return;
					}
					this.#setRoleTitleAction(store, payload);
				},
				addMember: (store, payload) => {
					if (this.#isUserGroupManagementRefused(store, 'addMember', payload)) {
						return;
					}
					this.#addMemberAction(store, payload);
				},
				removeMember: (store, payload) => {
					if (this.#isUserGroupManagementRefused(store, 'removeMember', payload)) {
						return;
					}
					this.#removeMemberAction(store, payload);
				},
				updateMembersForUserGroup: (store, payload) => {
					if (this.#isUserGroupManagementRefused(store, 'updateMembersForUserGroup', payload)) {
						return;
					}
					this.#updateMembersForUserGroupAction(store, payload);
				},
				copyUserGroup: (store, payload) => {
					if (this.#isUserGroupManagementRefused(store, 'copyUserGroup', payload)) {
						return;
					}
					this.#copyUserGroupAction(store, payload);
				},
				copySectionValues: (store, payload) => {
					this.#copySectionValuesAction(store, payload);
				},
				addUserGroup: store => {
					if (this.#isUserGroupManagementRefused(store, 'addUserGroup')) {
						return;
					}
					this.#addUserGroupAction(store);
				},
				removeUserGroup: (store, payload) => {
					if (this.#isUserGroupManagementRefused(store, 'removeUserGroup', payload)) {
						return;
					}
					this.#removeUserGroupAction(store, payload);
				},
				updateUserGroupSort: (store, payload) => {
					this.#updateUserGroupSortAction(store, payload);
				},
				updateSortConfigForSelectedMember: (store, payload) => {
					this.#updateSortConfigForSelectedMemberAction(store, payload);
				},
				updateSortConfig: (store, payload) => {
					this.#updateSortConfigAction(store, payload);
				},
				deleteRight: (store, payload) => {
					this.#deleteRightAction(store, payload);
				},
				copyRowValues: (store, payload) => {
					this.#copyRowValuesAction(store, payload);
				},
				selectMember: (store, payload) => {
					this.#selectMemberAction(store, payload);
				},
				setValueSubtitles: (store, payload) => {
					this.#setValueSubtitlesAction(store, payload);
				}
			};
		}
		#setValueSubtitlesAction(store, {
			items
		}) {
			const validItems = items.filter(item => {
				return main_core.Type.isPlainObject(item) && !main_core.Type.isNil(item.userGroupId) && !main_core.Type.isNil(item.rightId);
			});
			if (validItems.length !== items.length) {
				console.warn('ui.accessrights.v2: setValueSubtitles: some items are invalid and skipped', items);
			}
			if (validItems.length === 0) {
				return;
			}
			store.commit('setValueSubtitles', {
				items: validItems.map(item => ({
					userGroupId: String(item.userGroupId),
					rightId: String(item.rightId),
					// an empty string or null removes the subtitle
					subtitle: main_core.Type.isStringFilled(item.subtitle) ? item.subtitle : null
				}))
			});
		}
		#setAccessRightValuesAction(store, payload) {
			if (!main_core.Type.isSet(payload.values)) {
				console.warn('ui.accessrights.v2: Attempt to set not-Set values', payload);
				return;
			}
			if (!this.#isUserGroupExists(store, payload.userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to set value to a user group that dont exists', payload);
				return;
			}
			if (this.#isUserGroupReadOnly(store, payload.userGroupId)) {
				// mass actions legally target every shown group, so a read-only one is skipped without a warning
				return;
			}
			if (store.rootGetters['accessRights/isSectionReadOnly'](payload.sectionCode)) {
				// mass actions legally walk every section, so a read-only one is skipped without a warning
				return;
			}
			if (!this.#isValueExistsInStructure(store, payload.sectionCode, payload.valueId)) {
				console.warn('ui.accessrights.v2: Attempt to set value to a right that dont exists in structure', payload);
				return;
			}
			if (store.rootGetters['accessRights/getRightLock'](payload.sectionCode, payload.valueId).isLocked) {
				// mass actions legally target every right of a column or a section, so a locked one is skipped silently
				return;
			}
			const emptyValue = store.rootGetters['accessRights/getEmptyValue'](payload.sectionCode, payload.valueId);
			const storedValue = store.state.collection.get(payload.userGroupId).accessRights.get(payload.valueId);
			const currentValues = storedValue?.values ?? emptyValue;

			// use native Sets instead of Vue-wrapped proxy-sets, they throw an error on `symmetricDifference`
			const isChanged = !this.#isSetsEqual(new Set(currentValues), new Set(payload.values));
			const isModified = this.#isValueModified(payload.userGroupId, payload.valueId, payload.values, emptyValue);
			store.commit('setAccessRightValues', {
				userGroupId: payload.userGroupId,
				valueId: payload.valueId,
				values: payload.values,
				isModified
			});
			if (!isChanged) {
				// the commit is kept for an equal value: it records an explicit empty value the save payload relies on
				return;
			}
			main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onValueChange', {
				guid: store.rootGetters['application/guid'],
				sectionCode: payload.sectionCode,
				userGroupId: payload.userGroupId,
				rightId: payload.valueId,
				values: new Set(payload.values),
				isModified
			});
		}
		#setAccessRightValuesForShownAction(store, payload) {
			for (const userGroupId of store.getters.shown.keys()) {
				void store.dispatch('setAccessRightValues', {
					...payload,
					userGroupId
				});
			}
		}
		#setMinAccessRightValuesAction(store, {
			userGroupId
		}) {
			for (const sectionCode of store.rootState.accessRights.collection.keys()) {
				void store.dispatch('setMinAccessRightValuesInSection', {
					userGroupId,
					sectionCode
				});
			}
			void store.dispatch('accessRights/expandAllSections', null, {
				root: true
			});
		}
		#setMinAccessRightValuesInSectionAction(store, {
			userGroupId,
			sectionCode
		}) {
			const section = store.rootState.accessRights.collection.get(sectionCode);
			if (!section) {
				console.warn('ui.accessrights.v2: attempt to set min values in section that dont exists', {
					sectionCode
				});
				return;
			}
			for (const item of section.rights.values()) {
				const valueToSet = this.#getMinValueForColumnAction(item, store.rootGetters['accessRights/getEmptyValue'](section.sectionCode, item.id));
				if (main_core.Type.isNil(valueToSet)) {
					continue;
				}
				void store.dispatch('setAccessRightValues', {
					userGroupId,
					sectionCode: section.sectionCode,
					valueId: item.id,
					values: valueToSet
				});
			}
		}
		#setMinAccessRightValuesForRight(store, {
			sectionCode,
			rightId
		}) {
			const right = store.rootState.accessRights.collection.get(sectionCode)?.rights.get(rightId);
			if (!right) {
				console.warn('ui.accessrights.v2: attempt to set min values for right that dont exists', {
					sectionCode,
					rightId
				});
				return;
			}
			const valueToSet = this.#getMinValue(right);
			if (main_core.Type.isNil(valueToSet)) {
				console.warn('ui.accessrights.v2: attempt to set min values for right that dont have min value set', {
					sectionCode,
					rightId
				});
				return;
			}
			void store.dispatch('setAccessRightValuesForShown', {
				sectionCode,
				valueId: rightId,
				values: valueToSet
			});
		}
		#getMinValueForColumnAction(item, emptyValue) {
			const setEmpty = main_core.Type.isBoolean(item.setEmptyOnSetMinMaxValueInColumn) && item.setEmptyOnSetMinMaxValueInColumn;
			if (setEmpty) {
				return emptyValue;
			}
			return this.#getMinValue(item);
		}
		#getMinValue(item) {
			return ServiceLocator.getValueTypeByRight(item)?.getMinValue(item);
		}
		#setMaxAccessRightValuesAction(store, {
			userGroupId
		}) {
			for (const sectionCode of store.rootState.accessRights.collection.keys()) {
				void store.dispatch('setMaxAccessRightValuesInSection', {
					userGroupId,
					sectionCode
				});
			}
			void store.dispatch('accessRights/expandAllSections', null, {
				root: true
			});
		}
		#setMaxAccessRightValuesInSectionAction(store, {
			userGroupId,
			sectionCode
		}) {
			const section = store.rootState.accessRights.collection.get(sectionCode);
			if (!section) {
				console.warn('ui.accessrights.v2: attempt to set max values in section that dont exists', {
					sectionCode
				});
				return;
			}
			for (const item of section.rights.values()) {
				const valueToSet = this.#getMaxValueForColumnAction(item, store.rootGetters['accessRights/getEmptyValue'](section.sectionCode, item.id));
				if (main_core.Type.isNil(valueToSet)) {
					continue;
				}
				void store.dispatch('setAccessRightValues', {
					userGroupId,
					sectionCode: section.sectionCode,
					valueId: item.id,
					values: valueToSet
				});
			}
		}
		#setMaxAccessRightValuesForRight(store, {
			sectionCode,
			rightId
		}) {
			const right = store.rootState.accessRights.collection.get(sectionCode)?.rights.get(rightId);
			if (!right) {
				console.warn('ui.accessrights.v2: attempt to set max values for right that dont exists', {
					sectionCode,
					rightId
				});
				return;
			}
			const valueToSet = this.#getMaxValue(right);
			if (main_core.Type.isNil(valueToSet)) {
				console.warn('ui.accessrights.v2: attempt to set max values for right that dont have max value set', {
					sectionCode,
					rightId
				});
				return;
			}
			void store.dispatch('setAccessRightValuesForShown', {
				sectionCode,
				valueId: rightId,
				values: valueToSet
			});
		}
		#getMaxValueForColumnAction(item, emptyValue) {
			const setEmpty = main_core.Type.isBoolean(item.setEmptyOnSetMinMaxValueInColumn) && item.setEmptyOnSetMinMaxValueInColumn;
			if (setEmpty) {
				return emptyValue;
			}
			return this.#getMaxValue(item);
		}
		#getMaxValue(item) {
			return ServiceLocator.getValueTypeByRight(item)?.getMaxValue(item);
		}
		#copySectionValuesAction(store, payload) {
			const src = this.#getUserGroup(store.state, payload.srcUserGroupId);
			if (!src) {
				console.warn('ui.accessrights.v2: Attempt to copy values from user group that dont exists', payload);
				return;
			}
			const section = store.rootState.accessRights.collection.get(payload.sectionCode);
			if (!section) {
				console.warn('ui.accessrights.v2: Attempt to copy values for section that dont exists', payload);
				return;
			}
			for (const rightId of section.rights.keys()) {
				const value = src.accessRights.get(rightId);
				if (value) {
					void store.dispatch('setAccessRightValues', {
						userGroupId: payload.dstUserGroupId,
						sectionCode: section.sectionCode,
						valueId: value.id,
						values: value.values
					});
				} else {
					const emptyValue = store.rootGetters['accessRights/getEmptyValue'](section.sectionCode, rightId);
					void store.dispatch('setAccessRightValues', {
						userGroupId: payload.dstUserGroupId,
						sectionCode: section.sectionCode,
						valueId: rightId,
						values: emptyValue
					});
				}
			}
		}
		#setRoleTitleAction(store, payload) {
			if (!main_core.Type.isString(payload.title)) {
				console.warn('ui.accessrights.v2: Attempt to set role title with something other than string', payload);
				return;
			}
			if (!this.#isUserGroupExists(store, payload.userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to update user group that dont exists', payload);
				return;
			}
			if (this.#isUserGroupReadOnly(store, payload.userGroupId)) {
				// eslint-disable-next-line no-console
				console.warn('ui.accessrights.v2: Attempt to rename a read only user group', payload);
				return;
			}
			store.commit('setRoleTitle', payload);
		}
		#addMemberAction(store, payload) {
			if (!this.#isUserGroupExists(store, payload.userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to add member to a user group that dont exists', payload);
				return;
			}
			if (this.#isUserGroupReadOnly(store, payload.userGroupId)) {
				// eslint-disable-next-line no-console
				console.warn('ui.accessrights.v2: Attempt to add member to a read only user group', payload);
				return;
			}
			if (!main_core.Type.isStringFilled(payload.accessCode) || !this.#isMemberValid(payload)) {
				console.warn('ui.accessrights.v2: Attempt to add member with invalid payload', payload);
				return;
			}
			store.commit('addMember', payload);
		}
		#isMemberValid(payload) {
			return main_core.Type.isStringFilled(payload.member.id) && main_core.Type.isStringFilled(payload.member.type) && main_core.Type.isStringFilled(payload.member.name) && (main_core.Type.isNil(payload.member.avatar) || main_core.Type.isStringFilled(payload.member.avatar));
		}
		#removeMemberAction(store, payload) {
			if (!this.#isUserGroupExists(store, payload.userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to remove member from a user group that dont exists', payload);
				return;
			}
			if (this.#isUserGroupReadOnly(store, payload.userGroupId)) {
				// eslint-disable-next-line no-console
				console.warn('ui.accessrights.v2: Attempt to remove member from a read only user group', payload);
				return;
			}
			if (!main_core.Type.isStringFilled(payload.accessCode)) {
				console.warn('ui.accessrights.v2: Attempt to remove member with invalid payload', payload);
				return;
			}
			store.commit('removeMember', payload);
		}
		#updateMembersForUserGroupAction(store, payload) {
			if (!this.#isUserGroupExists(store, payload.userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to remove member from a user group that dont exists', payload);
				return;
			}
			if (this.#isUserGroupReadOnly(store, payload.userGroupId)) {
				// eslint-disable-next-line no-console
				console.warn('ui.accessrights.v2: Attempt to update members of a read only user group', payload);
				return;
			}
			const memberCollection = new Map();
			payload.members.forEach(member => {
				if (!main_core.Type.isStringFilled(member.id) || !main_core.Type.isStringFilled(member.type) || !main_core.Type.isStringFilled(member.name) || !(main_core.Type.isNil(member.avatar) || main_core.Type.isStringFilled(member.avatar))) {
					console.warn('ui.accessrights.v2: Attempt to add member with invalid payload', member);
				} else {
					memberCollection.set(member.id, member);
				}
			});
			store.commit('updateMembersForUserGroup', {
				userGroupId: payload.userGroupId,
				memberCollection
			});
		}
		#copyUserGroupAction(store, {
			userGroupId
		}) {
			const sourceGroup = this.#getUserGroup(store.state, userGroupId);
			if (!sourceGroup) {
				console.warn('ui.accessrights.v2: Attempt to copy user group that dont exists', {
					userGroupId
				});
				return;
			}
			const emptyGroup = this.getElementState();
			const copy = {
				...main_core.Runtime.clone(sourceGroup),
				id: emptyGroup.id,
				title: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_COPIED_ROLE_NAME', {
					'#ORIGINAL#': sourceGroup.title
				}),
				isNew: true,
				isModified: true,
				isReadOnly: false
			};
			for (const value of copy.accessRights.values()) {
				// is a new group all values are modified
				value.isModified = true;
			}
			for (const section of store.rootState.accessRights.collection.values()) {
				if (section.isReadOnly !== true) {
					continue;
				}

				// the host drops values of a read only section on save, so the copy carries none there
				for (const rightId of section.rights.keys()) {
					copy.accessRights.delete(rightId);
				}
			}
			const updatedSortConfig = this.#updateSortConfig(store.state.sortConfig, copy.id);
			this.#updateSortConfigAction(store, {
				sortConfig: updatedSortConfig
			});
			store.commit('addUserGroup', {
				userGroup: copy
			});

			// the copy is already in the state: the host copies its own data of the source role, which the matrix
			// does not know, and may set values of the copy right away
			main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onUserGroupCopy', {
				guid: store.rootGetters['application/guid'],
				sourceUserGroupId: userGroupId,
				userGroupId: copy.id
			});
		}
		#addUserGroupAction(store) {
			const newGroup = {
				...this.getElementState(),
				accessRights: main_core.Runtime.clone(store.getters.defaultAccessRightValues),
				members: new Map()
			};
			if (store.state.selectedMember && store.state.selectedMember.id !== SELECTED_ALL_USER_ID && store.state.selectedMember.member) {
				newGroup.members.set(store.state.selectedMember.member.id, store.state.selectedMember.member);
			}
			const updatedSortConfig = this.#updateSortConfig(store.state.sortConfig, newGroup.id, store.state.selectedMember?.id);
			this.#updateSortConfigAction(store, {
				sortConfig: updatedSortConfig
			});
			store.commit('addUserGroup', {
				userGroup: newGroup
			});
		}
		#removeUserGroupAction(store, {
			userGroupId
		}) {
			const userGroup = this.#getUserGroup(store.state, userGroupId);
			if (!userGroup) {
				console.warn('ui.accessrights.v2: Attempt to remove user group that dont exists', {
					userGroupId
				});
				return;
			}
			if (userGroup.isReadOnly) {
				// eslint-disable-next-line no-console
				console.warn('ui.accessrights.v2: Attempt to remove a read only user group', {
					userGroupId
				});
				return;
			}
			store.commit('removeUserGroup', {
				userGroupId
			});
			if (!userGroup.isNew) {
				store.commit('markUserGroupForDeletion', {
					userGroupId
				});
			}
		}
		#updateUserGroupSortAction(store, {
			userGroupId,
			sort
		}) {
			if (!this.#isUserGroupExists(store, userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to show user group that dont exists', {
					userGroupId
				});
				return;
			}
			store.commit('updateUserGroupSort', {
				userGroupId,
				sort
			});
		}
		#updateSortConfigForSelectedMemberAction(store, {
			sortConfigForSelectedMember
		}) {
			if (!this.#isValidSortConfigForSelectedMember(sortConfigForSelectedMember)) {
				console.warn('ui.accessrights.v2: Invalid sort configuration provided', sortConfigForSelectedMember);
				return;
			}
			store.commit('updateSortConfigForSelectedMember', {
				sortConfigForSelectedMember
			});
		}
		#updateSortConfigAction(store, {
			sortConfig
		}) {
			if (!this.#isValidSortConfig(sortConfig)) {
				console.warn('ui.accessrights.v2: Invalid sort configuration provided', sortConfig);
				return;
			}
			store.commit('updateSortConfig', {
				sortConfig
			});
		}
		#selectMemberAction(store, payload) {
			if (!this.#isValidSelectedMember(payload.member)) {
				console.warn('ui.accessrights.v2: Invalid selected member provided', payload.member);
				return;
			}
			store.commit('selectMember', main_core.Runtime.clone(payload));
		}
		#hideUserGroupAction(store, {
			userGroupId
		}) {
			if (!this.#isUserGroupExists(store, userGroupId)) {
				console.warn('ui.accessrights.v2: Attempt to shrink user group that dont exists', {
					userGroupId
				});
				return;
			}
			store.commit('hideUserGroup', {
				userGroupId
			});
		}
		#updateSortConfig(currentSorting, groupId, selectedMemberId) {
			const userIdsToUpdate = new Set([SELECTED_ALL_USER_ID]);
			if (selectedMemberId) {
				userIdsToUpdate.add(selectedMemberId);
			}
			const newSortConfig = {
				...currentSorting
			};
			for (const userId of userIdsToUpdate) {
				if (!newSortConfig[userId]) {
					continue;
				}
				const currentValues = Object.values(newSortConfig[userId]);
				const maxValue = currentValues.length > 0 ? Math.max(...currentValues) : 0;
				newSortConfig[userId] = {
					...newSortConfig[userId],
					[groupId]: maxValue + 1
				};
			}
			return newSortConfig;
		}
		#isUserGroupExists(store, userGroupId) {
			const group = this.#getUserGroup(store.state, userGroupId);
			return Boolean(group);
		}
		#isUserGroupManagementRefused(store, action, payload = null) {
			if (store.rootGetters['application/isUserGroupManagementDisabled'] !== true) {
				return false;
			}
			console.warn('ui.accessrights.v2: Attempt to manage user groups when it is disabled', {
				action,
				payload
			});
			return true;
		}
		#isUserGroupReadOnly(store, userGroupId) {
			return this.#getUserGroup(store.state, userGroupId)?.isReadOnly === true;
		}
		#isValidSortConfigForSelectedMember(config) {
			return Object.values(config).every(value => main_core.Type.isNumber(value));
		}
		#isValidSortConfig(config) {
			return Object.values(config).every(userConfig => this.#isValidSortConfigForSelectedMember(userConfig));
		}
		#isValidSelectedMember(selectedMember) {
			if (selectedMember.id === SELECTED_ALL_USER_ID) {
				return true;
			}
			return main_core.Type.isString(selectedMember.id) && main_core.Type.isObject(selectedMember.member) && main_core.Type.isArray(selectedMember.accessCodes);
		}
		#getUserGroup(state, userGroupId) {
			return state.collection.get(userGroupId);
		}
		#isValueExistsInStructure(store, sectionCode, valueId) {
			const section = store.rootState.accessRights.collection.get(sectionCode);
			return section?.rights.has(valueId);
		}

		// fills new rows of a group with the values the roles already have in the source rows
		#copyRowValuesAction(store, {
			sectionCode,
			valuesFrom
		}) {
			for (const userGroup of store.state.collection.values()) {
				for (const [rowId, sourceRightId] of valuesFrom) {
					const sourceValues = userGroup.accessRights.get(sourceRightId)?.values;
					if (!sourceValues || sourceValues.size === 0) {
						continue;
					}
					const values = new Set(sourceValues);
					if (userGroup.isReadOnly) {
						// a read-only role can not change, the copy only shows the value it already has in the source row
						store.commit('setAccessRightValues', {
							userGroupId: userGroup.id,
							valueId: rowId,
							values,
							isModified: false
						});
						continue;
					}
					void store.dispatch('setAccessRightValues', {
						sectionCode,
						userGroupId: userGroup.id,
						valueId: rowId,
						values
					});
				}
			}
		}
		#deleteRightAction(store, {
			rightId
		}) {
			store.commit('deleteRight', {
				rightId
			});
		}
		getMutations() {
			return {
				setAccessRightValues: (state, {
					userGroupId,
					valueId,
					values,
					isModified
				}) => {
					const userGroup = this.#getUserGroup(state, userGroupId);
					const accessRightValue = userGroup.accessRights.get(valueId);
					if (!accessRightValue) {
						userGroup.accessRights.set(valueId, {
							id: valueId,
							values,
							isModified
						});
						return;
					}
					accessRightValue.values = values;
					accessRightValue.isModified = isModified;
				},
				setRoleTitle: (state, {
					userGroupId,
					title
				}) => {
					const userGroup = this.#getUserGroup(state, userGroupId);
					userGroup.title = title;
					userGroup.isModified = this.#isUserGroupModified(userGroup);
				},
				addMember: (state, {
					userGroupId,
					accessCode,
					member
				}) => {
					const userGroup = this.#getUserGroup(state, userGroupId);
					userGroup.members.set(accessCode, member);
					userGroup.isModified = this.#isUserGroupModified(userGroup);
				},
				removeMember: (state, {
					userGroupId,
					accessCode
				}) => {
					const userGroup = this.#getUserGroup(state, userGroupId);
					userGroup.members.delete(accessCode);
					userGroup.isModified = this.#isUserGroupModified(userGroup);
				},
				updateMembersForUserGroup: (state, {
					userGroupId,
					memberCollection
				}) => {
					const userGroup = this.#getUserGroup(state, userGroupId);
					userGroup.members = memberCollection;
					userGroup.isModified = this.#isUserGroupModified(userGroup);
				},
				addUserGroup: (state, {
					userGroup
				}) => {
					state.collection.set(userGroup.id, userGroup);
				},
				removeUserGroup: (state, {
					userGroupId
				}) => {
					state.collection.delete(userGroupId);
					state.valueSubtitles.delete(userGroupId);
				},
				markUserGroupForDeletion: (state, {
					userGroupId
				}) => {
					state.deleted.add(userGroupId);
				},
				updateSortConfigForSelectedMember: (state, {
					sortConfigForSelectedMember
				}) => {
					const selectedMemberId = state.selectedMember?.id ?? SELECTED_ALL_USER_ID;
					// eslint-disable-next-line no-param-reassign
					state.sortConfig[selectedMemberId] = sortConfigForSelectedMember;
				},
				updateSortConfig: (state, {
					sortConfig
				}) => {
					// eslint-disable-next-line no-param-reassign
					state.sortConfig = sortConfig;
				},
				deleteRight: (state, {
					rightId
				}) => {
					for (const role of state.collection.values()) {
						if (role.accessRights.get(rightId)) {
							role.accessRights.delete(rightId);
						}
					}
					for (const [userGroupId, subtitles] of state.valueSubtitles) {
						subtitles.delete(rightId);
						if (subtitles.size === 0) {
							state.valueSubtitles.delete(userGroupId);
						}
					}
				},
				selectMember: (state, {
					member
				}) => {
					// eslint-disable-next-line no-param-reassign
					state.selectedMember = member;
				},
				setValueSubtitles: (state, {
					items
				}) => {
					for (const {
						userGroupId,
						rightId,
						subtitle
					} of items) {
						const subtitles = state.valueSubtitles.get(userGroupId);
						if (subtitle === null) {
							subtitles?.delete(rightId);
							if (subtitles?.size === 0) {
								state.valueSubtitles.delete(userGroupId);
							}
							continue;
						}
						if (subtitles) {
							subtitles.set(rightId, subtitle);
						} else {
							state.valueSubtitles.set(userGroupId, new Map([[rightId, subtitle]]));
						}
					}
				}
			};
		}
		#isValueModified(userGroupId, valueId, values, emptyValue) {
			const initialGroup = this.#initialUserGroups.get(userGroupId);
			if (!initialGroup) {
				// its a newly created group, all values are modified

				return true;
			}
			const initialValues = initialGroup.accessRights.get(valueId)?.values ?? emptyValue;

			// use native Sets instead of Vue-wrapped proxy-sets, they throw an error on `symmetricDifference`
			return !this.#isSetsEqual(new Set(initialValues), new Set(values));
		}
		#isSetsEqual(a, b) {
			if (main_core.Type.isFunction(a.symmetricDifference)) {
				// native way to compare sets for modern browsers
				return a.symmetricDifference(b).size === 0;
			}

			// polyfill

			if (a.size !== b.size) {
				return false;
			}
			for (const value of a) {
				if (!b.has(value)) {
					return false;
				}
			}
			for (const value of b) {
				if (!a.has(value)) {
					return false;
				}
			}
			return true;
		}
		#isUserGroupModified(userGroup) {
			if (userGroup.isNew) {
				return true;
			}
			const initialGroup = this.#initialUserGroups.get(userGroup.id);
			if (!initialGroup) {
				throw new Error('ui.accessrights.v2: initial user group not found');
			}
			if (userGroup.title !== initialGroup.title) {
				return true;
			}
			const initialAccessCodes = new Set(initialGroup.members.keys());
			const currentAccessCodes = new Set(userGroup.members.keys());
			return !this.#isSetsEqual(initialAccessCodes, currentAccessCodes);
		}
	}

	const CellLayout = {
		template: `
		<div class='ui-access-rights-v2-column-item'>
			<slot/>
		</div>
	`
	};

	const ColumnLayout = {
		template: `
		<div class='ui-access-rights-v2-column'>
			<slot/>
		</div>
	`
	};

	const RolesControl = {
		name: 'RolesControl',
		components: {
			CellLayout,
			ColumnLayout,
			RichMenuPopup: ui_vue3_components_richMenu.RichMenuPopup,
			RichMenuItem: ui_vue3_components_richMenu.RichMenuItem
		},
		props: {
			userGroups: {
				type: Map,
				required: true
			}
		},
		viewDialog: null,
		computed: {
			RichMenuItemIcon: () => ui_vue3_components_richMenu.RichMenuItemIcon,
			...ui_vue3_vuex.mapState({
				allUserGroups: state => state.userGroups.collection,
				maxVisibleUserGroups: state => state.application.options.maxVisibleUserGroups,
				guid: state => state.application.guid,
				userSortConfigName: state => state.application.options.userSortConfigName,
				selectedMember: state => state.userGroups.selectedMember,
				sortConfig: state => state.userGroups.sortConfig
			}),
			...ui_vue3_vuex.mapGetters({
				isMaxVisibleUserGroupsSet: 'application/isMaxVisibleUserGroupsSet',
				isMaxVisibleUserGroupsReached: 'userGroups/isMaxVisibleUserGroupsReached',
				userGroupsBySelectedMember: 'userGroups/userGroupsBySelectedMember',
				isUserGroupManagementDisabled: 'application/isUserGroupManagementDisabled'
			}),
			shownGroupsCounter() {
				return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_COUNTER', {
					'#VISIBLE_ROLES#': this.userGroups.size,
					'#ALL_ROLES#': this.userGroupsBySelectedMember.size,
					'#GREY_START#': '<span style="opacity: var(--ui-opacity-30)">',
					'#GREY_FINISH#': '</span>'
				});
			},
			copyDialogItems() {
				return ItemsMapper.mapUserGroups(this.userGroupsBySelectedMember);
			},
			viewDialogItems() {
				const result = [];
				const selectedMemberId = this.selectedMember?.id ? this.selectedMember.id : SELECTED_ALL_USER_ID;
				for (const copyDialogItem of ItemsMapper.mapUserGroups(this.userGroupsBySelectedMember)) {
					result.push({
						...copyDialogItem,
						selected: this.userGroups.has(copyDialogItem.id),
						sort: this.sortConfig[selectedMemberId] ? this.sortConfig[selectedMemberId][copyDialogItem.id] : null
					});
				}
				return result;
			}
		},
		data() {
			return {
				isPopupShown: false
			};
		},
		methods: {
			onCreateNewRoleClick() {
				if (this.isMaxVisibleUserGroupsReached || this.isUserGroupManagementDisabled) {
					return;
				}
				this.isPopupShown = false;
				this.$store.dispatch('userGroups/addUserGroup');
			},
			onRoleViewClick() {
				this.isPopupShown = false;
				this.showViewDialog(this.$refs.configure);
			},
			onCopyRoleClick() {
				if (this.isMaxVisibleUserGroupsReached || this.isUserGroupManagementDisabled) {
					return;
				}
				this.isPopupShown = false;
				this.showCopyDialog();
			},
			showCopyDialog() {
				const copyDialog = new ui_entitySelector.Dialog({
					context: EntitySelectorContext.ROLE,
					targetNode: this.$refs.configure,
					multiple: false,
					dropdownMode: true,
					enableSearch: true,
					cacheable: false,
					items: this.copyDialogItems,
					events: {
						'Item:onSelect': dialogEvent => {
							const {
								item
							} = dialogEvent.getData();
							this.$store.dispatch('userGroups/copyUserGroup', {
								userGroupId: item.getId()
							});
						}
					}
				});
				copyDialog.show();
			},
			showViewDialog(target) {
				this.viewDialog = new ui_accessrights_v2_itemListSelector.ItemListSelector({
					title: this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLES_SELECTOR_TITLE'),
					subtitle: this.maxVisibleUserGroups ? main_core.Loc.getMessagePlural('JS_UI_ACCESSRIGHTS_V2_ROLES_SELECTOR_SUBTITLE', this.maxVisibleUserGroups, {
						'#COUNT#': this.maxVisibleUserGroups
					}) : null,
					targetNode: target,
					items: this.viewDialogItems,
					maxSelected: this.maxVisibleUserGroups,
					events: {
						onSave: () => {
							const selectedItems = this.viewDialog.getSelectedItems();
							const userSortConfig = {};
							selectedItems.forEach((item, index) => {
								userSortConfig[item.id] = index;
							});
							this.$store.dispatch('userGroups/updateSortConfigForSelectedMember', {
								sortConfigForSelectedMember: userSortConfig
							});
							if (!this.selectedMember?.id || this.selectedMember.id === SELECTED_ALL_USER_ID) {
								saveSortConfigForAllUserGroups(this.userSortConfigName, userSortConfig);
							}
							this.viewDialog = null;
						},
						onHide: () => {
							this.viewDialog = null;
						}
					}
				});
				this.viewDialog.show();
			},
			toggleViewDialog(target) {
				if (this.viewDialog) {
					this.viewDialog.hide();
				} else {
					this.showViewDialog(target);
				}
			}
		},
		template: `
		<ColumnLayout>
			<CellLayout class="ui-access-rights-v2-header-roles-control">
				<div class='ui-access-rights-v2-column-item-text ui-access-rights-v2-header-roles-control-header'>
					<div>{{ $Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLES') }}</div>
					<div
						ref="configure"
						class="ui-icon-set --more-l ui-access-rights-v2-icon-more"
						style="position: absolute; right: 11px; top: 5px;"
						@click="isPopupShown = true"
					>
						<RichMenuPopup v-if="isPopupShown" @close="isPopupShown = false" :popup-options="{bindElement: $refs.configure}">
							<RichMenuItem
								v-if="!isUserGroupManagementDisabled"
								:icon="RichMenuItemIcon.role"
								:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_NEW_ROLE')"
								:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_NEW_ROLE_SUBTITLE')"
								:disabled="isMaxVisibleUserGroupsReached"
								:hint="
									isMaxVisibleUserGroupsReached
										? $Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_ADDING_DISABLED', {
											'#COUNT#': maxVisibleUserGroups,
										})
										: null
								"
								@click="onCreateNewRoleClick"
							/>
							<RichMenuItem
								v-if="!isUserGroupManagementDisabled"
								:icon="RichMenuItemIcon.copy"
								:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_COPY_ROLE')"
								:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_COPY_ROLE_SUBTITLE')"
								:disabled="isMaxVisibleUserGroupsReached"
								:hint="
									isMaxVisibleUserGroupsReached
										? $Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_COPYING_DISABLED', {
											'#COUNT#': maxVisibleUserGroups,
										})
										: null
								"
								@click="onCopyRoleClick"
							/>
							<RichMenuItem
								:icon="RichMenuItemIcon['opened-eye']"
								:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_VIEW')"
								:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ROLE_VIEW_SUBTITLE_MSGVER_1')"
								@click="onRoleViewClick"
							/>
						</RichMenuPopup>
					</div>
				</div>
				<div class="ui-access-rights-v2-header-roles-control-actions">
					<div
						ref="counter"
						class="ui-access-rights-v2-header-roles-control-counter"
						@click="toggleViewDialog($refs.counter)"
					>
						<div class="ui-icon-set --o-observer" style="--ui-icon-set__icon-size: 18px;"></div>
						<span v-html="shownGroupsCounter"></span>
						<div class="ui-icon-set --chevron-down ui-access-rights-v2-header-roles-control-chevron"></div>
					</div>
					<div class="ui-access-rights-v2-header-roles-control-expander">
						<div class="ui-access-rights-v2-header-roles-control-expander-button">
							<div
								class="ui-icon-set --collapse"
								:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_COLLAPSE_ALL_SECTIONS')"
								@click="$store.dispatch('accessRights/collapseAllSections')"
							></div>
						</div>
						<div class="ui-access-rights-v2-header-roles-control-expander-button">
							<div
								class="ui-icon-set --expand-1"
								:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_EXPAND_ALL_SECTIONS')"
								@click="$store.dispatch('accessRights/expandAllSections')"
							></div>
						</div>
					</div>
				</div>
			</CellLayout>
		</ColumnLayout>
	`
	};

	const isMaxListenersSet = new Map();
	const lastScrollLeft = new Map();

	/**
	 * A div without styling that synchronizes horizontal scroll of all elements wrapped in this component with other
	 * wrapped elements in this Vue application.
	 */
	const SyncHorizontalScroll = {
		name: 'SyncHorizontalScroll',
		data() {
			return {
				componentGuid: main_core.Text.getRandom(16)
			};
		},
		computed: {
			...ui_vue3_vuex.mapState({
				guid: state => state.application.guid
			})
		},
		throttledEmitScrollEvent: null,
		created() {
			this.throttledEmitScrollEvent = requestAnimationFrameThrottle(this.emitScrollEvent);
		},
		mounted() {
			if (!isMaxListenersSet.has(this.guid)) {
				// + 1 for header
				const sectionsNumber = this.$store.state.accessRights.collection.size + 1;

				// correctly notify about memory leak
				this.$Bitrix.eventEmitter.incrementMaxListeners('ui:accessrights:v2:syncScroll', sectionsNumber);
				isMaxListenersSet.set(this.guid, true);
			}
			this.$Bitrix.eventEmitter.subscribe('ui:accessrights:v2:syncScroll', this.handleScrollEvent);
			void this.$nextTick(() => {
				if (lastScrollLeft.has(this.guid)) {
					this.syncScroll(lastScrollLeft.get(this.guid));
				}
			});
		},
		beforeUnmount() {
			this.$Bitrix.eventEmitter.unsubscribe('ui:accessrights:v2:syncScroll', this.handleScrollEvent);
		},
		methods: {
			emitScrollEvent(event) {
				// this component instance is being scrolled, we need to notify other instances
				const {
					scrollLeft
				} = event.target;
				lastScrollLeft.set(this.guid, scrollLeft);

				// emit global application event so other SyncHorizontalScroll instances receive it
				this.$Bitrix.eventEmitter.emit('ui:accessrights:v2:syncScroll', {
					scrollLeft,
					componentGuid: this.componentGuid
				});
			},
			handleScrollEvent(event) {
				const {
					scrollLeft,
					componentGuid
				} = event.getData();
				if (this.componentGuid === componentGuid) {
					// this event was sent by this exact instance
					return;
				}
				this.syncScroll(scrollLeft);
			},
			syncScroll(scrollLeft) {
				// magic hack - don't update the element if value not changed.
				// I'm not sure whether this works, but why not
				if (this.$el.scrollLeft !== scrollLeft) {
					this.$el.scrollLeft = scrollLeft;
				}
			}
		},
		template: `
		<div @scroll="throttledEmitScrollEvent">
			<slot/>
		</div>
	`
	};

	/**
	 * Same as `Runtime.throttle`, but uses `requestAnimationFrame` instead of setTimeout.
	 * Why? To sync wait time with display refresh rate for smother animations.
	 */
	function requestAnimationFrameThrottle(func) {
		let callbackSet = false;
		let invoke = false;
		return function wrapper(...args) {
			invoke = true;
			if (!callbackSet) {
				const q = function q() {
					if (invoke) {
						func(...args);
						invoke = false;
						requestAnimationFrame(q);
						callbackSet = true;
					} else {
						callbackSet = false;
					}
				};
				q();
			}
		};
	}

	/**
	 * A special case of Section
	 */
	// @vue/component
	const Header$2 = {
		name: 'Header',
		components: {
			RoleHeading,
			SyncHorizontalScroll,
			Members,
			RolesControl,
			ColumnLayout,
			CellLayout
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			userGroups: {
				type: Map,
				required: true
			}
		},
		computed: {
			...ui_vue3_vuex.mapState({
				maxVisibleUserGroups: state => state.application.options.maxVisibleUserGroups
			}),
			...ui_vue3_vuex.mapGetters({
				isMaxVisibleUserGroupsReached: 'userGroups/isMaxVisibleUserGroupsReached',
				isUserGroupManagementDisabled: 'application/isUserGroupManagementDisabled'
			})
		},
		methods: {
			onCreateNewRoleClick() {
				if (this.isMaxVisibleUserGroupsReached || this.isUserGroupManagementDisabled) {
					return;
				}
				this.$store.dispatch('userGroups/addUserGroup');
			}
		},
		// data attributes are needed for e2e automated tests
		template: `
		<div class="ui-access-rights-v2-section ui-access-rights-v2--head-section">
			<div class='ui-access-rights-v2-section-container'>
				<div class='ui-access-rights-v2-section-head'>
					<RolesControl :user-groups="userGroups"/>
				</div>
				<div class='ui-access-rights-v2-section-content'>
					<SyncHorizontalScroll class='ui-access-rights-v2-section-wrapper'>
						<ColumnLayout
							v-for="[groupId, group] in userGroups" 
							:key="groupId"
							:data-accessrights-user-group-id="groupId"
						>
							<CellLayout class="ui-access-rights-v2-header-role-cell">
								<RoleHeading :user-group="group"/>
								<Members :user-group="group"/>
							</CellLayout>
						</ColumnLayout>
						<ColumnLayout>
							<div class="ui-access-rights-v2-header-role-add">
								<template v-if="!isUserGroupManagementDisabled">
									<button class="ui-btn ui-btn-light-border ui-btn-round ui-btn-disabled"
											v-if="isMaxVisibleUserGroupsReached"
											v-hint="$Bitrix.Loc.getMessage(
										 'JS_UI_ACCESSRIGHTS_V2_ROLE_ADDING_DISABLED', 
										 {'#COUNT#': maxVisibleUserGroups,})"
									>
										<div class="ui-icon-set --plus-20"/>
									</button>
									<button class="ui-btn ui-btn-light-border ui-btn-round"
											v-else
											@click="onCreateNewRoleClick"
									>
										<div class="ui-icon-set --plus-20"/>
									</button>
								</template>
							</div>
						</ColumnLayout>
					</SyncHorizontalScroll>
				</div>
			</div>
		</div>
	`
	};

	const SearchBox = {
		name: 'SearchBox',
		debouncedSetSearchQuery: null,
		created() {
			const setSearchQuery = query => {
				this.$store.dispatch('accessRights/search', {
					query
				});
			};
			this.debouncedSetSearchQuery = main_core.Runtime.debounce(setSearchQuery, 200);
		},
		computed: {
			searchQuery: {
				get() {
					return this.$store.state.accessRights.searchQuery;
				},
				set(query) {
					this.debouncedSetSearchQuery(query);
				}
			}
		},
		template: `
		<div
			class="ui-ctl ui-ctl-after-icon ui-access-rights-v2-search">
			<input
				type="text"
				class="ui-ctl-element ui-ctl-textbox ui-access-rights-v2-search-input"
				:placeholder="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SEARCH_PLACEHOLDER')"
				v-model="searchQuery"
				ref="searchInput"
			>
			<a 
				class="ui-icon-set --o-search ui-access-rights-v2-search-icon"
				@click="this.$refs.searchInput.focus()"
			></a>
		</div>
	`
	};

	const MemberSelector = {
		name: 'MemberSelector',
		components: {
			Chip: ui_system_chip_vue.Chip
		},
		data() {
			return {
				accessCodesCache: {}
			};
		},
		dialog: null,
		computed: {
			selectedMember: {
				get() {
					return this.$store.state.userGroups.selectedMember;
				},
				set(member) {
					this.$store.dispatch('userGroups/selectMember', {
						member
					});
				}
			},
			selectedMemberName() {
				if (!this.selectedMember.id || this.selectedMember.id === SELECTED_ALL_USER_ID || !this.selectedMember?.member?.name) {
					return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_USER_SELECTOR_ALL_USERS');
				}
				return this.selectedMember.member.name;
			},
			selectedMemberAvatar() {
				if (!this.selectedMember.id || this.selectedMember.id === SELECTED_ALL_USER_ID) {
					return null;
				}
				return this.selectedMember?.member?.avatar ?? '/bitrix/js/ui/accessrights/v2/images/user-avatar.svg';
			},
			chipImage() {
				if (!this.selectedMemberAvatar) {
					return null;
				}
				return {
					src: this.selectedMemberAvatar,
					alt: this.selectedMemberName
				};
			},
			avatarBackgroundImage() {
				return `url(${encodeURI(this.selectedMemberAvatar)})`;
			},
			selectedItems() {
				if (this.selectedMember && this.selectedMember.id && this.selectedMember.id !== SELECTED_ALL_USER_ID) {
					return [[this.selectedMember.entityType, this.selectedMember.entityId]];
				}
				return [['meta-user', SELECTED_ALL_USER_ID]];
			},
			...ui_vue3_vuex.mapState({
				memberOptions: state => state.application.options.additionalMembersParams
			})
		},
		methods: {
			toggleUserSelector() {
				if (this.dialog?.isOpen()) {
					this.dialog.hide();
					return;
				}
				this.dialog ??= this.getSelectorService().createDialog({
					targetNode: this.$refs.userSelector,
					preselectedItems: this.selectedItems,
					multiple: false,
					hideOnSelect: true,
					hideOnDeselect: true,
					events: {
						'Item:onSelect': this.onMemberSelect,
						'Item:onDeselect': this.onMemberDeselect,
						onDestroy: () => {
							this.dialog = null;
						}
					},
					entities: this.getEntities()
				});
				this.dialog.show();
			},
			getEntities() {
				const entities = this.getSelectorService().entities();
				entities.push({
					id: 'meta-user',
					options: {
						'all-users': true
					}
				});
				return entities;
			},
			onMemberSelect(event) {
				const {
					item
				} = event.getData();
				const cacheKey = item.id === SELECTED_ALL_USER_ID ? SELECTED_ALL_USER_ID : item.entityId + item.id;
				const newSelectedMember = {
					id: cacheKey,
					entityId: item.id,
					entityType: item.entityId,
					member: this.getSelectorService().getMemberByItem(item)
				};
				const cachedAccessCodes = this.getAccessCodesFromCache(cacheKey);
				if (cachedAccessCodes.length > 0 || item.id === SELECTED_ALL_USER_ID) {
					this.selectedMember = {
						...newSelectedMember,
						accessCodes: cachedAccessCodes
					};
					return;
				}
				if (!this.shouldUseAjax(item)) {
					this.selectedMember = {
						...newSelectedMember,
						accessCodes: this.getDefaultAccessCodesByItem(item)
					};
					return;
				}
				this.$store.commit('application/setProgress', true);
				main_core.ajax.runAction('ui.accessrights.getAccessCodes', {
					data: {
						id: newSelectedMember.member.id,
						params: this.$store.state.application.options.additionalSaveParams,
						moduleId: this.$store.state.application.options.moduleId
					}
				}).then(response => {
					let accessCodes = response.data ?? [];
					if (accessCodes.length === 0) {
						accessCodes = this.getDefaultAccessCodesByItem(item);
					}
					this.selectedMember = {
						...newSelectedMember,
						accessCodes
					};
					this.accessCodesCache[cacheKey] = new Set(accessCodes);
					this.$store.commit('application/setProgress', false);
				}).catch(() => {
					const accessCodes = this.getDefaultAccessCodesByItem(item);
					this.selectedMember = {
						...newSelectedMember,
						accessCodes
					};
					this.accessCodesCache[cacheKey] = accessCodes;
					this.$store.commit('application/setProgress', false);
				});
			},
			shouldUseAjax(item) {
				const entityTypes = ['user', 'department', 'structure-node'];
				return entityTypes.includes(item.entityId);
			},
			onMemberDeselect() {
				this.selectedMember = {
					id: SELECTED_ALL_USER_ID,
					entityId: SELECTED_ALL_USER_ID,
					entityType: 'meta-user',
					accessCodes: []
				};
			},
			getDefaultAccessCodesByItem(item) {
				if (item.entityId === 'structure-role') {
					const itemId = item.id.match(/^(?:ATD|ATE|ATT|AD|AE|AT)([1-9]\d*)$/)?.[1];
					const accessCodes = [this.getSelectorService().getAccessCodeByItem(item), `AE${itemId}`];
					return [...new Set(accessCodes)];
				}
				if (item.entityId === 'project-access-codes') {
					const itemId = item.id.match(/^SG(\d+)_([AEK])$/)?.[1];
					const accessCodes = [this.getSelectorService().getAccessCodeByItem(item), `SG${itemId}_K`];
					return [...new Set(accessCodes)];
				}
				return [this.getSelectorService().getAccessCodeByItem(item)];
			},
			getAccessCodesFromCache(id) {
				return this.accessCodesCache[id] || [];
			},
			getSelectorService() {
				return ServiceLocator.getSelectorService(this.memberOptions);
			}
		},
		template: `
		<div ref="userSelector" class="ui-access-rights-v2-user-selector">
			<Chip
				:image="chipImage"
				:dropdown="true"
				:text="selectedMemberName"
				@click="toggleUserSelector"
			/>
		</div>
	`
	};

	const MenuCell$1 = {
		name: 'MenuCell',
		components: {
			CellLayout,
			RichMenuPopup: ui_vue3_components_richMenu.RichMenuPopup,
			RichMenuItem: ui_vue3_components_richMenu.RichMenuItem
		},
		inject: ['section', 'userGroup'],
		data() {
			return {
				isMenuShown: false
			};
		},
		computed: {
			RichMenuItemIcon: () => ui_vue3_components_richMenu.RichMenuItemIcon,
			...ui_vue3_vuex.mapGetters({
				isMaxValueSetForAny: 'accessRights/isMaxValueSetForAny',
				isMinValueSetForAny: 'accessRights/isMinValueSetForAny'
			}),
			menuPopupOptions() {
				const width = 290;
				return {
					bindElement: this.$refs.icon,
					width,
					// by default popup is positioned so that the left top angle is below the bind element.
					// we need to position it in the center of the column
					offsetLeft: -Math.floor(width / 2) + 9
				};
			},
			applyTargetUserGroups() {
				const shown = this.$store.getters['userGroups/shown'];
				const targets = new Map();
				for (const [userGroupId, userGroup] of shown) {
					if (userGroupId !== this.userGroup.id && !userGroup.isReadOnly) {
						targets.set(userGroupId, userGroup);
					}
				}
				return main_core.Runtime.clone(targets);
			},
			applyDialogItems() {
				return ItemsMapper.mapUserGroups(this.applyTargetUserGroups);
			},
			isReadOnly() {
				return this.userGroup.isReadOnly === true;
			},
			isSectionReadOnly() {
				return this.section.isReadOnly === true;
			}
		},
		methods: {
			toggleMenu() {
				this.isMenuShown = !this.isMenuShown;
			},
			showApplyDialog() {
				this.isMenuShown = false;
				const applyDialog = new ui_entitySelector.Dialog({
					context: EntitySelectorContext.ROLE,
					targetNode: this.$refs.icon,
					multiple: false,
					dropdownMode: true,
					enableSearch: true,
					cacheable: false,
					items: this.applyDialogItems,
					events: {
						'Item:onSelect': dialogEvent => {
							const {
								item
							} = dialogEvent.getData();
							this.$store.dispatch('userGroups/copySectionValues', {
								srcUserGroupId: this.userGroup.id,
								dstUserGroupId: item.getId(),
								sectionCode: this.section.sectionCode
							});
						}
					}
				});
				applyDialog.show();
			},
			setMaxValuesInSection() {
				this.isMenuShown = false;
				this.$store.dispatch('userGroups/setMaxAccessRightValuesInSection', {
					userGroupId: this.userGroup.id,
					sectionCode: this.section.sectionCode
				});
			},
			setMinValuesInSection() {
				this.isMenuShown = false;
				this.$store.dispatch('userGroups/setMinAccessRightValuesInSection', {
					userGroupId: this.userGroup.id,
					sectionCode: this.section.sectionCode
				});
			}
		},
		template: `
		<CellLayout v-if="isSectionReadOnly" class="ui-access-rights-v2-menu-cell"/>
		<CellLayout v-else class="ui-access-rights-v2-menu-cell" style="cursor: pointer" @click="toggleMenu">
			<div
				ref="icon"
				class="ui-icon-set --more-l ui-access-rights-v2-icon-more"
			>
				<RichMenuPopup
					v-if="isMenuShown"
					@close="isMenuShown = false"
					:popup-options="menuPopupOptions"
				>
					<RichMenuItem
						v-if="isMaxValueSetForAny && !isReadOnly"
						:icon="RichMenuItemIcon.check"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS')"
						:subtitle="$Bitrix.Loc.getMessage(
							'JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS_SUBTITLE_SECTION',
							{
								'#SECTION#': section.sectionTitle + (section.sectionSubTitle ? (' ' + section.sectionSubTitle) : ''),
							}
						)"
						@click="setMaxValuesInSection"
					/>
					<RichMenuItem
						v-if="isMinValueSetForAny && !isReadOnly"
						:icon="RichMenuItemIcon['red-lock']"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS')"
						:subtitle="$Bitrix.Loc.getMessage(
							'JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS_SUBTITLE_SECTION',
							{
								'#SECTION#': section.sectionTitle + (section.sectionSubTitle ? (' ' + section.sectionSubTitle) : ''),
							}
						)"
						@click="setMinValuesInSection"
					/>
					<RichMenuItem
						:icon="RichMenuItemIcon.copy"
						:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_APPLY_TO_ROLE')"
						:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_APPLY_TO_ROLE_SUBTITLE')"
						@click="showApplyDialog"
					/>
				</RichMenuPopup>
			</div>
		</CellLayout>
	`
	};

	/**
	 * A special case of Hint. We don't need interactivity here, but we do need to wrap slot with a hint.
	 * Combine these properties in a single vue hint wrapper is impossible.
	 */
	const SelectedHint = {
		name: 'SelectedHint',
		props: {
			html: {
				type: String,
				required: true
			}
		},
		data() {
			return {
				isRendered: true
			};
		},
		watch: {
			html() {
				// force hint directive to re-render
				this.isRendered = false;
				void this.$nextTick(() => {
					this.isRendered = true;
				});
			}
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		// offsetTop is needed to fix infinite mouseenter/mouseleave loop in chromium. issue 204272
		template: `
		<div v-if="isRendered" v-hint="{
			html,
			popupOptions: {
				offsetTop: 3,
			},
		}" data-hint-init="vue">
			<slot/>
		</div>
	`
	};

	const Locator = {
		name: 'Locator',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		inject: ['section', 'right'],
		computed: {
			parentRight() {
				if (!this.right.group) {
					return null;
				}
				return this.section.rights.get(this.right.group) ?? null;
			},
			rightTitleText() {
				if (!this.parentRight) {
					return this.right.title;
				}
				return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_RIGHT_TITLE_WITH_PARENT', {
					'#PARENT#': this.parentRight.title,
					'#RIGHT#': this.right.title
				});
			},
			titleParts() {
				const template = this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_RIGHTS_TO');
				const [before = '', after = ''] = template.split('#RIGHT#');
				return {
					before,
					after
				};
			},
			sectionText() {
				if (this.section.sectionSubTitle) {
					return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SECTION_TITLE_WITH_SUBTITLE', {
						'#TITLE#': this.section.sectionTitle,
						'#SUBTITLE#': this.section.sectionSubTitle
					});
				}
				return this.section.sectionTitle;
			},
			iconColor() {
				return 'var(--ui-color-design-outline-content-label)';
			}
		},
		template: `
		<div class="ui-access-rights-v2-cell-popup-header-locator">
			<p class="ui-access-rights-v2-cell-popup-header-title">
				<span>{{ titleParts.before }}</span><span class="ui-access-rights-v2-cell-popup-header-title-right" :title="rightTitleText">{{ rightTitleText }}</span><span>{{ titleParts.after }}</span>
			</p>
			<div class="ui-access-rights-v2-cell-popup-header-section">
				<BIcon
					v-if="section.sectionIcon"
					:name="section.sectionIcon.type"
					:color="iconColor"
					:size="18"
				/>
				<span
					class="ui-access-rights-v2-text-ellipsis ui-access-rights-v2-cell-popup-header-section-title"
					:title="sectionText"
				>{{ sectionText }}</span>
			</div>
		</div>
	`
	};

	const MasterSwitcher = {
		name: 'MasterSwitcher',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher,
			UiLabel: ui_system_label_vue.Label
		},
		emits: ['check', 'uncheck'],
		props: {
			isChecked: {
				type: Boolean,
				required: true
			},
			showBadge: {
				type: Boolean,
				default: true
			},
			isInteractive: {
				type: Boolean,
				default: true
			}
		},
		inject: ['section', 'right'],
		computed: {
			switcherOptions() {
				return createAirSwitcherOptions('large');
			},
			badgeText() {
				const code = this.isChecked ? 'JS_UI_ACCESSRIGHTS_V2_AVAILABLE_FOR_ROLE' : 'JS_UI_ACCESSRIGHTS_V2_UNAVAILABLE_FOR_ROLE';
				return this.$Bitrix.Loc.getMessage(code);
			},
			badgeStyle() {
				return this.isChecked ? ui_system_label.LabelStyle.TINTED : ui_system_label.LabelStyle.TINTED_NO_ACCENT;
			},
			labelSize() {
				return ui_system_label.LabelSize.MD;
			}
		},
		template: `
		<div class="ui-access-rights-v2-cell-popup-header-master-switcher">
			<UiLabel
				v-if="showBadge && isInteractive"
				:value="badgeText"
				:style="badgeStyle"
				:size="labelSize"
			/>
			<div class="ui-access-rights-v2-cell-popup-header-master-switcher-row">
				<slot/>
				<div v-if="isInteractive" class="ui-access-rights-v2-cell-popup-header-toggle-container">
					<Switcher
						:is-checked="isChecked"
						@check="$emit('check')"
						@uncheck="$emit('uncheck')"
						:options="switcherOptions"
						data-accessrights-min-max
					/>
				</div>
			</div>
		</div>
	`
	};

	const CUSTOM_TAB_ID = 'custom';
	const Tabs = {
		name: 'DependentVariablesTabs',
		emits: ['selectTab'],
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			tabs: {
				type: Array,
				required: true
			},
			hasCustomTab: {
				type: Boolean,
				required: true
			},
			activeTab: {
				type: String,
				required: true
			}
		},
		watch: {
			activeTab(tabId) {
				void this.$nextTick(() => {
					this.scrollTabIntoCenter(tabId);
				});
			}
		},
		mounted() {
			// Center the initially active tab once the container and buttons exist in the DOM.
			void this.$nextTick(() => {
				this.scrollTabIntoCenter(this.activeTab);
			});
		},
		computed: {
			customTabTitle() {
				return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_CUSTOM_TAB_TITLE');
			},
			customTabIcon() {
				return ui_iconSet_api_core.Outline.FILTER_2_LINES;
			},
			buttonSize() {
				return ui_vue3_components_button.ButtonSize.MEDIUM;
			},
			customTabId() {
				return CUSTOM_TAB_ID;
			}
		},
		methods: {
			styleFor(tabId) {
				return this.activeTab === tabId ? ui_vue3_components_button.AirButtonStyle.OUTLINE_ACCENT_2 : ui_vue3_components_button.AirButtonStyle.OUTLINE_NO_ACCENT;
			},
			onClick(tabId) {
				if (this.activeTab === tabId) {
					return;
				}
				this.$emit('selectTab', tabId);
			},
			scrollTabIntoCenter(tabId) {
				const container = this.$refs.container;
				const tabElement = container?.querySelector(`[data-tab-id="${tabId}"]`) ?? null;
				if (!container || !tabElement) {
					return;
				}
				if (container.scrollWidth <= container.clientWidth) {
					return;
				}
				const tabOffset = tabElement.offsetLeft + tabElement.offsetWidth / 2;
				const targetScrollLeft = tabOffset - container.clientWidth / 2;
				container.scrollTo({
					left: targetScrollLeft,
					behavior: 'smooth'
				});
			},
			onWheel(event) {
				const container = event.currentTarget;
				if (container.scrollWidth <= container.clientWidth) {
					return;
				}
				const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
				if (delta === 0) {
					return;
				}
				event.preventDefault();
				container.scrollLeft += delta;
			}
		},
		template: `
		<div ref="container" class="ui-access-rights-v2-dv-tabs" @wheel="onWheel">
			<UiButton
				v-for="tab in tabs"
				:key="tab.id"
				:dataset="{ tabId: tab.id }"
				class="ui-access-rights-v2-dv-tabs-button"
				:text="tab.title"
				:left-icon="tab.icon"
				:size="buttonSize"
				:style="styleFor(tab.id)"
				@click="onClick(tab.id)"
			/>
			<UiButton
				v-if="hasCustomTab"
				:dataset="{ tabId: customTabId }"
				class="ui-access-rights-v2-dv-tabs-button"
				:text="customTabTitle"
				:left-icon="customTabIcon"
				:size="buttonSize"
				:style="styleFor(customTabId)"
				@click="onClick(customTabId)"
			/>
		</div>
	`
	};

	const PresetTabContent = {
		name: 'DependentVariablesPresetTabContent',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Checkbox: ui_system_checkbox_vue.Checkbox
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		inject: ['section', 'right'],
		props: {
			preset: {
				type: Object,
				required: true
			},
			userGroup: {
				type: Object,
				default: null
			}
		},
		computed: {
			description() {
				return this.preset.description ?? null;
			},
			groupHeadItems() {
				if (!this.preset.showGroupHeadItems || !this.right.group || !this.userGroup) {
					return [];
				}
				const parentRight = this.$store.getters['accessRights/getAccessRightItemById'](this.section.sectionCode, this.right.group);
				if (!parentRight) {
					return [];
				}
				const parentValue = this.$store.getters['userGroups/getAccessRightValue'](this.userGroup, this.section.sectionCode, this.right.group);
				const parentValues = parentValue.values;
				const result = [];
				for (const [variableId, parentVariable] of parentRight.variables) {
					if (parentValues.has(variableId)) {
						result.push({
							id: variableId,
							title: parentVariable.title,
							hint: parentVariable.hint ?? null
						});
					}
				}
				return result;
			},
			hintIcon() {
				return ui_iconSet_api_vue.Outline.QUESTION_M;
			},
			checkboxSize() {
				return ui_system_checkbox.CheckboxSize;
			}
		},
		methods: {
			getHintOptions(text) {
				return createHintOptions(text);
			}
		},
		template: `
		<div class="ui-access-rights-v2-dv-preset-content">
			<!--
				Security invariant: 'description' is HTML already escaped on the backend and may contain only
				controlled markup (<b>). User-supplied names are escaped in PHP via htmlspecialcharsbx.
				Never pass raw user text here. Re-escaping would break the intentional <b>, so v-html stays.
			-->
			<p v-if="description" class="ui-access-rights-v2-dv-preset-content-description" v-html="description"></p>
			<div v-if="groupHeadItems.length > 0" class="ui-access-rights-v2-dv-popup--line-container">
				<div
					v-for="item in groupHeadItems"
					:key="item.id"
					class="ui-access-rights-v2-dv-popup--line --disabled"
				>
					<div class="ui-access-rights-v2-dv-popup--line-title">
						<span class="ui-access-rights-v2-text-ellipsis" :title="item.title">{{ item.title }}</span>
						<BIcon
							v-if="item.hint"
							:name="hintIcon"
							:size="20"
							:color="'var(--ui-color-palette-gray-40)'"
							v-hint="getHintOptions(item.hint)"
						/>
					</div>
					<div class="ui-access-rights-v2-dv-popup--line-checkbox">
						<Checkbox
							:model-value="true"
							:disabled="true"
							:size="checkboxSize.Md"
						/>
					</div>
				</div>
			</div>
		</div>
	`
	};

	// Shared list of dependent-variable rows for both single-select (radio) and multi-select (checkbox + secondary
	// switchers) modes. Row markup, hints and data-* attributes are identical between modes; only the row control
	// differs, and multi-mode additionally renders the secondary switchers.
	const SelectList = {
		name: 'DependentVariablesSelectList',
		emits: ['selectVariable', 'toggleVariable', 'enableSecondary', 'disableSecondary'],
		components: {
			RadioButton: ui_system_radiobutton_vue.RadioButton,
			Switcher: ui_vue3_components_switcher.Switcher,
			Icon: ui_iconSet_api_vue.BIcon,
			Checkbox: ui_system_checkbox_vue.Checkbox
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			mode: {
				type: String,
				required: true,
				validator: value => ['single', 'multi'].includes(value)
			},
			variables: {
				type: Map,
				required: true
			},
			customValues: {
				type: Set,
				required: true
			},
			group: {
				type: String,
				default: ''
			},
			secondaryVariables: {
				type: Map,
				default: () => new Map()
			}
		},
		computed: {
			iconSet() {
				return ui_iconSet_api_vue.Set;
			},
			checkboxSize() {
				return ui_system_checkbox.CheckboxSize;
			},
			isSingle() {
				return this.mode === 'single';
			},
			secondarySwitcherOptions() {
				return createAirSwitcherOptions();
			}
		},
		methods: {
			getVariableHintOptions(variable) {
				return createHintOptions(variable.hint);
			},
			onRowClick(variable) {
				this.$emit(this.isSingle ? 'selectVariable' : 'toggleVariable', variable.id);
			},
			onRadioUpdate(variableId, value) {
				if (value) {
					this.$emit('selectVariable', variableId);
				}
			}
		},
		template: `
		<div class="ui-access-rights-v2-dv-popup--line-container">
			<div
				v-for="[variableId, variable] in variables"
				:key="variableId"
				class="ui-access-rights-v2-dv-popup--line --clickable"
				:class="{ '--checked': customValues.has(variable.id) }"
				@click="onRowClick(variable)"
			>
				<div class="ui-access-rights-v2-dv-popup--line-title">
					<span class="ui-access-rights-v2-text-ellipsis" :title="variable.title">{{ variable.title }}</span>
					<Icon v-if="variable.hint" :name="iconSet.INFO_1" :color="'var(--ui-color-palette-gray-40)'" :size="20" v-hint="getVariableHintOptions(variable)" @click.stop></Icon>
				</div>
				<div v-if="isSingle" class="ui-access-rights-v2-dv-popup--line-radio" @click.stop>
					<RadioButton
						:model-value="customValues.has(variable.id)"
						:group="group"
						:data-accessrights-variable-id="variable.id"
						@update:model-value="(value) => onRadioUpdate(variable.id, value)"
					/>
				</div>
				<div v-else class="ui-access-rights-v2-dv-popup--line-checkbox" @click.stop>
					<Checkbox
						:model-value="customValues.has(variable.id)"
						:size="checkboxSize.Md"
						:data-accessrights-variable-id="variable.id"
						@update:model-value="$emit('toggleVariable', variable.id)"
					/>
				</div>
			</div>
			<template v-if="!isSingle">
				<div
					v-for="[variableId, variable] in secondaryVariables"
					:key="variableId"
					class="ui-access-rights-v2-dv-popup--line --secondary"
				>
					<Switcher
						:is-checked="customValues.has(variable.id)"
						@check="$emit('enableSecondary', variable.id)"
						@uncheck="$emit('disableSecondary', variable.id)"
						:options="secondarySwitcherOptions"
						style="padding-right: 5px;"
						:data-accessrights-variable-id="variable.id"
					/>
					<span class="ui-access-rights-v2-text-ellipsis">{{ variable.title }}</span>
				</div>
			</template>
		</div>
	`
	};

	const PopupContent = {
		name: 'DependentVariablesPopupContent',
		emits: ['apply'],
		components: {
			Locator,
			MasterSwitcher,
			Tabs,
			PresetTabContent,
			SelectList,
			Icon: ui_iconSet_api_vue.BIcon
		},
		props: {
			// value for selector is id of a selected variable
			initialValues: {
				type: Set,
				default: () => new Set()
			},
			showMasterBadge: {
				type: Boolean,
				default: true
			},
			userGroup: {
				type: Object,
				default: null
			}
		},
		data() {
			const initial = this.computeInitialState();
			return {
				selectedPresetId: initial.selectedPresetId,
				customValues: initial.customValues
			};
		},
		inject: ['section', 'right', 'redefineApply'],
		computed: {
			presetVariableIds() {
				const ids = new Set();
				for (const preset of this.right.presets.values()) {
					for (const variableId of preset.variableIds) {
						ids.add(variableId);
					}
				}
				return ids;
			},
			presetTabs() {
				const result = [];
				for (const preset of this.right.presets.values()) {
					result.push({
						id: preset.id,
						title: preset.title,
						icon: preset.icon ?? null
					});
				}
				return result;
			},
			hasCustomTab() {
				for (const variableId of this.right.variables.keys()) {
					if (!this.presetVariableIds.has(variableId)) {
						return true;
					}
				}
				return false;
			},
			activeTab() {
				return this.selectedPresetId ?? CUSTOM_TAB_ID;
			},
			activePreset() {
				if (!this.selectedPresetId) {
					return null;
				}
				return this.right.presets.get(this.selectedPresetId) ?? null;
			},
			effectiveValues() {
				if (this.activePreset) {
					return new Set(this.activePreset.variableIds);
				}
				return this.customValues;
			},
			isMinMaxValuesSet() {
				return !main_core.Type.isNil(this.right.minValue) && !main_core.Type.isNil(this.right.maxValue);
			},
			isMasterChecked() {
				if (this.selectedPresetId) {
					return true;
				}
				if (!this.isMinMaxValuesSet) {
					return this.customValues.size > 0;
				}
				for (const variableId of this.customValues) {
					if (!this.right.minValue.has(variableId)) {
						return true;
					}
				}
				return false;
			},
			variablesShownInList() {
				// Shallow copy is enough: only Map keys are removed below, the Variable values are never mutated.
				const result = new Map(this.right.variables);
				if (this.isMinMaxValuesSet) {
					// minValue items are the floor — hidden from the list in both modes
					// (multi-mode pins them on; single-mode treats them as the master-OFF fallback).
					for (const variableId of this.right.minValue) {
						result.delete(variableId);
					}
				}
				for (const [variableId, variable] of result) {
					if (variable.secondary || this.presetVariableIds.has(variableId)) {
						result.delete(variableId);
					}
				}
				return result;
			},
			secondaryVariables() {
				const result = new Map();
				for (const [variableId, variable] of this.right.variables) {
					if (variable.secondary && !this.presetVariableIds.has(variableId)) {
						result.set(variableId, variable);
					}
				}
				return result;
			},
			nothingSelectedValues() {
				return this.$store.getters['accessRights/getNothingSelectedValue'](this.section.sectionCode, this.right.id);
			},
			iconSet() {
				return ui_iconSet_api_vue.Set;
			},
			isSingleSelect() {
				return this.right.type === 'single_dependent_variables';
			},
			radioGroupName() {
				return `ui-access-rights-v2-radio-${this.section.sectionCode}-${this.right.id}`;
			},
			customTabId() {
				return CUSTOM_TAB_ID;
			}
		},
		mounted() {
			this.redefineApply(() => {
				this.apply();
			});
		},
		methods: {
			addValue(variableId) {
				const variable = this.right.variables.get(variableId);
				if (!variable) {
					return;
				}
				this.customValues.add(variableId);
				if (!main_core.Type.isNil(variable.requires)) {
					for (const requiredId of variable.requires) {
						this.customValues.add(requiredId);
					}
				}
				if (!main_core.Type.isNil(variable.conflictsWith)) {
					// remove old variables that conflict with variable we want to add
					for (const conflictId of variable.conflictsWith) {
						this.customValues.delete(conflictId);
					}
				}
				for (const otherVariable of this.right.variables.values()) {
					if (otherVariable.id === variableId) {
						continue;
					}

					// if one of the current variables conflicts with newly added variables, we remove old variable
					if (this.customValues.has(otherVariable.id) && !main_core.Type.isNil(otherVariable.conflictsWith)) {
						for (const conflictId of otherVariable.conflictsWith) {
							if (this.customValues.has(conflictId)) {
								this.customValues.delete(otherVariable.id);
							}
						}
					}
				}
			},
			removeValue(variableId) {
				this.customValues.delete(variableId);
				for (const otherVariableId of this.customValues) {
					if (otherVariableId === variableId) {
						continue;
					}
					const otherVariable = this.right.variables.get(otherVariableId);
					if (!otherVariable) {
						continue;
					}
					if (!main_core.Type.isNil(otherVariable.requires) && otherVariable.requires.has(variableId)) {
						this.customValues.delete(otherVariableId);
					}
				}
			},
			setMaxValue() {
				if (!this.isMinMaxValuesSet) {
					return;
				}
				for (const variableId of this.right.maxValue) {
					const presetId = this.findPresetIdForVariable(variableId);
					if (presetId !== null) {
						this.selectTab(presetId);
						return;
					}
				}
				this.selectTab(CUSTOM_TAB_ID);
				if (this.isSingleSelect) {
					// pick the first maxValue id that is NOT pinned in minValue —
					// otherwise master ON would select an item hidden from the list and stay visually OFF.
					for (const variableId of this.right.maxValue) {
						if (!this.right.minValue.has(variableId)) {
							this.selectRadio(variableId);
							break;
						}
					}
					return;
				}
				for (const variableId of this.right.maxValue) {
					this.addValue(variableId);
				}
			},
			setMinValue() {
				if (!this.isMinMaxValuesSet) {
					return;
				}
				for (const variableId of this.right.minValue) {
					const presetId = this.findPresetIdForVariable(variableId);
					if (presetId !== null) {
						this.selectTab(presetId);
						return;
					}
				}
				this.selectTab(CUSTOM_TAB_ID);
				if (this.isSingleSelect) {
					const firstMinId = [...this.right.minValue].find(id => this.right.variables.has(id)) ?? null;
					this.customValues = firstMinId === null ? new Set() : new Set([firstMinId]);
					return;
				}
				this.customValues = new Set();
				for (const variableId of this.right.minValue) {
					this.addValue(variableId);
				}
			},
			apply() {
				let values = this.effectiveValues;
				if (values.size <= 0) {
					values = this.nothingSelectedValues;
				}
				this.$emit('apply', {
					values
				});
			},
			computeInitialState() {
				const stored = new Set();
				for (const value of this.initialValues) {
					if (this.right.variables.has(value)) {
						stored.add(value);
					}
				}
				const ownedByPreset = new Set();
				for (const preset of this.right.presets.values()) {
					for (const variableId of preset.variableIds) {
						ownedByPreset.add(variableId);
					}
					if (stored.size === preset.variableIds.length && preset.variableIds.every(variableId => stored.has(variableId))) {
						return {
							selectedPresetId: preset.id,
							customValues: new Set()
						};
					}
				}
				const customValues = new Set();
				for (const value of stored) {
					if (!ownedByPreset.has(value)) {
						customValues.add(value);
					}
				}
				if (this.right.type === 'single_dependent_variables' && customValues.size > 1) {
					const [first] = customValues;
					customValues.clear();
					customValues.add(first);
				}
				return {
					selectedPresetId: null,
					customValues
				};
			},
			findPresetIdForVariable(variableId) {
				for (const preset of this.right.presets.values()) {
					if (preset.variableIds.includes(variableId)) {
						return preset.id;
					}
				}
				return null;
			},
			toggleValue(variableId) {
				if (this.customValues.has(variableId)) {
					this.removeValue(variableId);
				} else {
					this.addValue(variableId);
				}
			},
			selectRadio(variableId) {
				if (this.right.variables.has(variableId)) {
					this.customValues = new Set([variableId]);
				}
			},
			selectTab(tabId) {
				if (tabId === CUSTOM_TAB_ID || !this.right.presets.has(tabId)) {
					this.selectedPresetId = null;
					return;
				}
				if (tabId === this.selectedPresetId) {
					return;
				}
				this.selectedPresetId = tabId;
			}
		},
		// data attributes are needed for e2e automated tests
		template: `
		<div>
			<Locator/>
			<div class="ui-access-rights-v2-dv-popup--body">
				<MasterSwitcher
					:is-checked="isMasterChecked"
					:show-badge="showMasterBadge"
					:is-interactive="isMinMaxValuesSet"
					@check="setMaxValue"
					@uncheck="setMinValue"
				>
					<slot name="role-title"/>
				</MasterSwitcher>
				<Tabs
					v-if="presetTabs.length > 0"
					:tabs="presetTabs"
					:has-custom-tab="hasCustomTab"
					:active-tab="activeTab"
					@select-tab="selectTab"
				/>
				<PresetTabContent
					v-if="activeTab !== customTabId && activePreset"
					:preset="activePreset"
					:user-group="userGroup"
				/>
				<SelectList
					v-else-if="isSingleSelect"
					mode="single"
					:variables="variablesShownInList"
					:custom-values="customValues"
					:group="radioGroupName"
					@select-variable="selectRadio"
				/>
				<SelectList
					v-else
					mode="multi"
					:variables="variablesShownInList"
					:custom-values="customValues"
					:secondary-variables="secondaryVariables"
					@toggle-variable="toggleValue"
					@enable-secondary="addValue"
					@disable-secondary="removeValue"
				/>
			</div>
			<div
				v-if="right.dependentVariablesPopupHint"
				class="ui-access-rights-v2-dv-popup--hint"
			>
				<Icon :name="iconSet.INFO_1" :color="'var(--ui-color-palette-gray-40)'" :size="20"></Icon>
				<span>{{ right.dependentVariablesPopupHint }}</span>
			</div>
		</div>
	`
	};

	const AllRolesTitle = {
		name: 'AllRolesTitle',
		template: `
		<div class="ui-access-rights-v2-cell-popup-header-all-role-container">
			<div class="ui-icon-set --persons-3" style="margin-right: 4px;"></div>
			<div class="ui-access-rights-v2-cell-popup-header-all-roles-caption">{{ 
				$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ALL_ROLES')
			}}</div>
		</div>
	`
	};

	const ValuePopup = {
		name: 'ValuePopup',
		components: {
			Popup: ui_vue3_components_popup.Popup
		},
		emits: ['close', 'apply'],
		provide() {
			return {
				redefineApply: func => {
					this.onApply = func;
				}
			};
		},
		data() {
			return {
				onApply: () => {
					this.$emit('apply');
				}
			};
		},
		computed: {
			popupOptions() {
				return {
					autoHide: true,
					closeEsc: true,
					cacheable: false,
					width: 439,
					padding: 24,
					className: 'ui-access-rights-v2-value-popup'
				};
			}
		},
		mounted() {
			void this.$nextTick(() => {
				const applyButton = new ui_buttons.ApplyButton({
					useAirDesign: true,
					style: ui_buttons.Button.AirStyle.FILLED,
					size: ui_buttons.Button.Size.LARGE,
					onclick: () => {
						this.apply();
						this.$emit('close');
					}
				});
				applyButton.renderTo(this.$refs['button-container']);
				const cancelButton = new ui_buttons.CancelButton({
					useAirDesign: true,
					style: ui_buttons.Button.AirStyle.OUTLINE,
					size: ui_buttons.Button.Size.LARGE,
					onclick: () => {
						this.$emit('close');
					},
					text: this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_CANCEL')
				});
				cancelButton.renderTo(this.$refs['button-container']);
			});
		},
		methods: {
			apply() {
				this.onApply();
			}
		},
		template: `
		<Popup @close="$emit('close')" :options="popupOptions">
			<slot/>
			<div ref="button-container" class="ui-access-rights-v2-value-popup-buttons"></div>
		</Popup>
	`
	};

	const DependentVariables$1 = {
		name: 'DependentVariables',
		components: {
			PopupContent,
			AllRolesTitle,
			ValuePopup
		},
		emits: ['close'],
		inject: ['section', 'right'],
		methods: {
			apply({
				values
			}) {
				this.$store.dispatch('userGroups/setAccessRightValuesForShown', {
					sectionCode: this.section.sectionCode,
					valueId: this.right.id,
					values
				});
			}
		},
		template: `
		<ValuePopup @close="$emit('close')">
			<PopupContent @apply="apply" :show-master-badge="false">
				<template #role-title>
					<AllRolesTitle/>
				</template>
			</PopupContent>
		</ValuePopup>
	`
	};

	class Footer extends ui_entitySelector.DefaultFooter {
		constructor(dialog, options) {
			super(dialog, options);
			this.selectAllButton = main_core.Tag.render`<div
			class="ui-selector-footer-link"
			data-testid="ui-accessrights-selector-footer-select-all"
		>${main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ALL_SELECT_LABEL')}</div>`;
			main_core.Dom.style(this.selectAllButton, 'display', 'none');
			main_core.Event.bind(this.selectAllButton, 'click', this.#selectAll.bind(this));
			this.deselectAllButton = main_core.Tag.render`<div
			class="ui-selector-footer-link"
			data-testid="ui-accessrights-selector-footer-deselect-all"
		>${main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ALL_DESELECT_LABEL')}</div>`;
			main_core.Dom.style(this.deselectAllButton, 'display', 'none');
			main_core.Event.bind(this.deselectAllButton, 'click', this.#deselectAll.bind(this));
			this.getDialog().subscribe('Item:onSelect', this.updateSelectButtons.bind(this));
			this.getDialog().subscribe('Item:onDeselect', this.updateSelectButtons.bind(this));
			// items of a server-fed dialog arrive after the footer is rendered and are selected silently
			this.getDialog().subscribe('onLoad', this.updateSelectButtons.bind(this));
		}
		getContent() {
			this.updateSelectButtons();
			return [this.selectAllButton, this.deselectAllButton];
		}

		// public because items put straight into the dialog raise no event: their owner asks for the recount
		updateSelectButtons() {
			if (this.getOption('hasVariablesSource') === true) {
				// 'select all' would only cover the loaded page of a partially fetched source
				main_core.Dom.style(this.selectAllButton, 'display', 'none');
				main_core.Dom.style(this.deselectAllButton, 'display', this.getDialog().getSelectedItems().length > 0 ? '' : 'none');
				return;
			}
			if (this.getDialog().getSelectedItems().length === this.getDialog().getItems().length) {
				main_core.Dom.style(this.selectAllButton, 'display', 'none');
				main_core.Dom.style(this.deselectAllButton, 'display', '');
			} else {
				main_core.Dom.style(this.selectAllButton, 'display', '');
				main_core.Dom.style(this.deselectAllButton, 'display', 'none');
			}
		}
		#selectAll() {
			this.getDialog().getItems().forEach(item => {
				item.select();
			});
		}
		#deselectAll() {
			this.getDialog().getSelectedItems().forEach(item => {
				item.deselect();
			});
		}
	}

	let Header$1 = class Header extends ui_entitySelector.BaseHeader {
		render() {
			return this.#renderVueApp();
		}
		#renderVueApp() {
			const container = main_core.Tag.render`<div style="padding: 20px 20px 0;"></div>`;
			const app = ui_vue3.BitrixVue.createApp(Locator);
			app.provide('section', this.getOption('section'));
			app.provide('right', this.getOption('right'));
			app.mount(container);
			return container;
		}
	};

	const Selector = {
		name: 'Selector',
		emits: ['apply', 'close'],
		props: {
			// value for selector is id of a selected variable
			initialValues: {
				type: Set,
				default: new Set()
			}
		},
		inject: ['section', 'right'],
		data() {
			return {
				// values modified during popup lifetime and not yet dispatched to store
				values: this.initialValues
			};
		},
		dialog: null,
		computed: {
			hasVariablesSource() {
				return this.right.variablesSource !== null;
			},
			isAllSelected() {
				return this.values.has(this.right.allSelectedCode);
			},
			selectedVariables() {
				return getSelectedVariables(this.right.variables, this.values, this.isAllSelected);
			},
			dialogModeOptions() {
				return this.hasVariablesSource ? this.sourceModeOptions : this.staticModeOptions;
			},
			staticModeOptions() {
				const items = ItemsMapper.mapVariables(this.right.variables);
				return {
					enableSearch: this.right.enableSearch,
					items,
					selectedItems: items.filter(item => this.selectedVariables.has(item.id)),
					entities: [{
						id: EntitySelectorEntities.VARIABLE
					}]
				};
			},
			sourceModeOptions() {
				const source = this.right.variablesSource;
				return {
					// without search only the first page of the source is reachable
					enableSearch: true,
					items: this.allSelectedItems,
					preselectedItems: this.preselectedItems,
					entities: [{
						id: source.entityId,
						options: source.providerOptions,
						dynamicLoad: source.dynamicLoad,
						dynamicSearch: source.dynamicSearch,
						dynamicSearchMatchMode: source.dynamicSearchMatchMode,
						fillRecentItems: source.fillRecentItems
					}],
					recentTabOptions: {
						stub: true,
						stubOptions: {
							title: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SELECTOR_EMPTY_STUB_TITLE')
						}
					}
				};
			},
			allSelectedItems() {
				if (!main_core.Type.isStringFilled(this.right.allSelectedCode)) {
					return [];
				}
				return [ItemsMapper.mapAllSelectedVariable(this.right, this.isAllSelected)];
			},
			itemEntityId() {
				return this.hasVariablesSource ? this.right.variablesSource.itemEntityId : null;
			},
			stateCodes() {
				// "all" and "nothing" are states of the value set, not ids the source could ever resolve;
				// "nothing" falls back to emptyValue when nothingSelectedValue is not set, see getNothingSelectedValue
				return new Set([this.right.allSelectedCode, ...(this.right.nothingSelectedValue ?? []), ...(this.right.emptyValue ?? [])]);
			},
			concreteValues() {
				return [...this.values].filter(value => !this.stateCodes.has(value));
			},
			preselectedItems() {
				return this.concreteValues.map(value => [this.itemEntityId, value]);
			}
		},
		mounted() {
			this.showSelector();
		},
		beforeUnmount() {
			this.dialog?.hide();
		},
		methods: {
			showSelector() {
				this.dialog = new ui_entitySelector.Dialog({
					height: 400,
					context: EntitySelectorContext.VARIABLE,
					multiple: true,
					autoHide: true,
					hideByEsc: true,
					dropdownMode: true,
					compactView: this.right.compactView,
					showAvatars: this.right.showAvatars,
					searchOptions: {
						allowCreateItem: false
					},
					cacheable: false,
					events: {
						'Item:onSelect': this.onItemSelect,
						'Item:onDeselect': this.onItemDeselect,
						onLoad: this.onDialogLoad,
						onHide: this.apply,
						onDestroy: () => {
							this.dialog = null;
						}
					},
					header: Header$1,
					headerOptions: {
						section: this.section,
						right: this.right
					},
					footer: Footer,
					footerOptions: {
						hasVariablesSource: this.hasVariablesSource
					},
					...this.dialogModeOptions
				});
				this.dialog.show();
			},
			onItemSelect(event) {
				const addedItem = event.getData().item;
				this.mergeVariable(addedItem);
				this.addValue(String(addedItem.getId()));
			},
			onItemDeselect(event) {
				const removedItem = event.getData().item;
				this.removeValue(String(removedItem.getId()));
			},
			onDialogLoad() {
				if (!this.hasVariablesSource) {
					return;
				}
				const unloadedValues = this.concreteValues.filter(value => {
					const item = this.dialog.getItem([this.itemEntityId, value]);
					return item === null || item.isHidden();
				});
				unloadedValues.forEach(value => {
					// a source-fed right may come with no dictionary at all, and a just picked value is not in it yet
					const variable = this.right.variables?.get(value) ?? null;
					const options = ItemsMapper.mapUnloadedVariable(this.itemEntityId, value, variable, this.right.unloadedVariableTitlePattern);
					this.revealUnloadedItem(options);
				});
				if (unloadedValues.length > 0) {
					// the footer counted the marks on its own load handler, when these items did not exist yet
					this.dialog.getFooter()?.updateSelectButtons();
				}

				// the response marks the values the dialog was opened with, and the set could have changed meanwhile
				this.syncDialogSelection();
			},
			// addItem() keeps the item it already holds and ignores the options passed with it, so the placeholder of
			// the dialog is brought to the same state by hand. The call itself is still needed for both cases: it
			// builds the item when there is none, and puts the placeholder into the tab it was created without.
			revealUnloadedItem(options) {
				const item = this.dialog.getItem(options);
				if (item !== null) {
					item.setTitle(options.title);
					item.setHidden(options.hidden);
					item.setDeselectable(options.deselectable);
					item.setSearchable(options.searchable);
					item.setSaveable(options.saveable);
				}
				this.dialog.addItem(options);
			},
			// the only way to show the title of a just picked value before the matrix is saved
			mergeVariable(item) {
				if (!this.hasVariablesSource) {
					return;
				}
				void this.$store.dispatch('accessRights/mergeRightVariables', {
					sectionCode: this.section.sectionCode,
					rightId: this.right.id,
					variables: [{
						id: String(item.getId()),
						title: item.getTitle()
					}]
				});
			},
			addValue(value) {
				if (value === this.right.allSelectedCode) {
					this.setValues(new Set([this.right.allSelectedCode]));
					return;
				}
				const newValues = main_core.Runtime.clone(this.values);
				for (const stateCode of this.stateCodes) {
					newValues.delete(stateCode);
				}
				newValues.add(value);

				// a source gives no total to compare with, so the set never collapses on its own
				if (!this.hasVariablesSource && newValues.size >= this.right.variables.size) {
					this.setValues(new Set([this.right.allSelectedCode]));
				} else {
					this.setValues(newValues);
				}
			},
			removeValue(value) {
				if (this.isAllSelected && !this.hasVariablesSource) {
					const allVariablesIds = [...this.right.variables.values()].map(variable => variable.id);
					const allVariablesIdsWithoutRemoved = new Set(allVariablesIds);
					allVariablesIdsWithoutRemoved.delete(value);
					this.setValues(allVariablesIdsWithoutRemoved);
					return;
				}
				const newValues = main_core.Runtime.clone(this.values);
				newValues.delete(value);
				this.setValues(newValues);
			},
			setValues(newValues) {
				this.values = newValues;
				this.syncDialogSelection();
			},
			// "all" and the concrete values exclude each other inside the value set only, while the dialog keeps its
			// own selection state: without this the marks would disagree with the set and the next click would be lost.
			// Static mode is left alone: there "all" is a state, not an item, and every value is already in the set.
			syncDialogSelection() {
				if (!this.hasVariablesSource || !this.dialog) {
					return;
				}
				let marksChanged = false;
				for (const item of this.dialog.getItems()) {
					const shouldBeSelected = this.values.has(String(item.getId()));
					if (shouldBeSelected === item.isSelected()) {
						continue;
					}

					// silently: these very events are what brought us here
					if (shouldBeSelected) {
						item.select({
							emitEvents: false
						});
					} else {
						item.deselect({
							emitEvents: false
						});
					}
					marksChanged = true;
				}
				if (marksChanged) {
					// the marks changed without events, so the footer has nothing to recount its buttons on
					this.dialog.getFooter()?.updateSelectButtons();
				}
			},
			apply() {
				this.setNothingSelectedValueIfNeeded();
				this.$emit('apply', {
					values: this.values
				});
				this.$emit('close');
			},
			setNothingSelectedValueIfNeeded() {
				if (this.values.size <= 0) {
					const nothingSelected = this.$store.getters['accessRights/getNothingSelectedValue'](this.section.sectionCode, this.right.id);
					for (const nothing of nothingSelected) {
						this.addValue(nothing);
					}
				}
			}
		},
		template: `
		<div data-testid="ui-accessrights-multivariables-selector"></div>
	`
	};

	const Multivariables$1 = {
		name: 'Multivariables',
		emits: ['close'],
		components: {
			Selector
		},
		inject: ['section', 'right'],
		methods: {
			apply({
				values
			}) {
				this.$store.dispatch('userGroups/setAccessRightValuesForShown', {
					sectionCode: this.section.sectionCode,
					valueId: this.right.id,
					values
				});
			},
			close() {
				this.$emit('close');
			}
		},
		template: `
		<Selector @apply="apply" @close="close"/>
	`
	};

	const POPUP_ID$1 = 'ui-access-rights-v2-row-value-variables';
	const Variables$1 = {
		name: 'Variables',
		emits: ['close'],
		inject: ['section', 'right'],
		mounted() {
			this.showSelector();
		},
		beforeUnmount() {
			this.closeSelector();
		},
		methods: {
			showSelector() {
				const menuItems = [];
				for (const variable of this.right.variables.values()) {
					menuItems.push({
						id: variable.id,
						text: variable.title,
						onclick: (innerEvent, item) => {
							item.getMenuWindow()?.close();
							this.setValue(variable.id);
						}
					});
				}
				main_popup.MenuManager.show({
					id: POPUP_ID$1,
					bindElement: this.$el,
					items: menuItems,
					autoHide: true,
					cacheable: false,
					events: {
						onClose: () => {
							this.$emit('close');
						}
					}
				});
			},
			setValue(value) {
				this.$store.dispatch('userGroups/setAccessRightValuesForShown', {
					sectionCode: this.section.sectionCode,
					valueId: this.right.id,
					values: new Set([value])
				});
			},
			closeSelector() {
				main_popup.MenuManager.getMenuById(POPUP_ID$1)?.close();
			}
		},
		// invisible div for binding selector to it
		template: `
		<div></div>
	`
	};

	const MAX_SHOWN_MEMBERS = 5;
	const SingleRoleTitle = {
		name: 'SingleRoleTitle',
		components: {
			SingleMember
		},
		props: {
			userGroup: {
				/** @type UserGroup */
				type: Object,
				required: true
			}
		},
		computed: {
			shownMembers() {
				if (this.userGroup.members.size <= MAX_SHOWN_MEMBERS) {
					return this.userGroup.members;
				}
				const shown = new Map();
				for (const [accessCode, member] of this.userGroup.members) {
					if (shown.size >= MAX_SHOWN_MEMBERS) {
						break;
					}
					shown.set(accessCode, member);
				}
				return shown;
			},
			notShownMembersCount() {
				if (this.userGroup.members.size > MAX_SHOWN_MEMBERS) {
					return this.userGroup.members.size - MAX_SHOWN_MEMBERS;
				}
				return 0;
			}
		},
		template: `
		<div class="ui-access-rights-v2-cell-popup-header-role-container">
			<div
				class="ui-access-rights-v2-cell-popup-header-role-title ui-access-rights-v2-text-ellipsis"
				:title="userGroup.title"
			>
				{{ userGroup.title }}
			</div>
			<div v-if="userGroup.members.size > 0" class="ui-access-rights-v2-cell-popup-header-role-members">
				<SingleMember v-for="[accessCode, member] in shownMembers" :key="accessCode" :member="member"/>
				<span v-if="notShownMembersCount > 0" class="ui-access-rights-v2-members-more">
					+ {{ notShownMembersCount }}
				</span>
			</div>
		</div>
	`
	};

	const DependentVariables = {
		name: 'DependentVariables',
		components: {
			ValuePopup,
			PopupContent,
			SelectedHint,
			SingleRoleTitle
		},
		props: {
			// value for selector is id of a selected variable
			value: {
				/** @type AccessRightValue */
				type: Object,
				required: true
			}
		},
		data() {
			return {
				isPopupShown: false
			};
		},
		inject: ['section', 'userGroup', 'right'],
		computed: {
			parentRight() {
				if (!this.right.group) {
					return null;
				}
				return this.$store.getters['accessRights/getAccessRightItemById'](this.section.sectionCode, this.right.group);
			},
			parentValue() {
				return this.$store.getters['userGroups/getAccessRightValue'](this.userGroup, this.section.sectionCode, this.parentRight.id);
			},
			selectedVariables() {
				return getSelectedVariables(this.right.variables, this.value.values, false);
			},
			parentSelectedVariables() {
				return getSelectedVariables(this.parentRight.variables, this.parentValue.values, false);
			},
			currentAlias() {
				return this.$store.getters['accessRights/getSelectedVariablesAlias'](this.section.sectionCode, this.value.id, this.value.values);
			},
			// false when the cell shows the "add" caption instead of a value
			hasValue() {
				return main_core.Type.isString(this.currentAlias) || this.selectedVariables.size > 0;
			},
			title() {
				if (main_core.Type.isString(this.currentAlias)) {
					return this.currentAlias;
				}
				if (this.selectedVariables.size <= 0) {
					return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ADD');
				}
				return getMultipleSelectedVariablesTitle(this.selectedVariables);
			},
			isUseGroupHeadValuesInHint() {
				return isUseGroupHeadValuesInHintByVariables(this.selectedVariables);
			},
			hintHtml() {
				if (this.section.isReadOnly === true) {
					return appendReadOnlyHintHtml(this.valuesHintHtml, this.section.readOnlyHint, this.hasValue ? this.title : '');
				}
				return this.valuesHintHtml;
			},
			valuesHintHtml() {
				if (this.right.group && this.isUseGroupHeadValuesInHint) {
					return getMultipleSelectedVariablesHintHtml(this.parentSelectedVariables, this.title, this.parentRight.variables, true);
				}
				return getMultipleSelectedVariablesHintHtml(this.selectedVariables, this.hintTitle, this.right.variables);
			},
			hintTitle() {
				if (main_core.Type.isString(this.right.hintTitle)) {
					return this.right.hintTitle;
				}
				return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SELECTED_ITEMS_TITLE');
			}
		},
		methods: {
			openPopup() {
				if (this.section.isReadOnly === true) {
					return;
				}
				this.isPopupShown = true;
			},
			apply({
				values
			}) {
				this.$store.dispatch('userGroups/setAccessRightValues', {
					sectionCode: this.section.sectionCode,
					userGroupId: this.userGroup.id,
					valueId: this.value.id,
					values
				});
			}
		},
		template: `
		<div class='ui-access-rights-v2-column-item-text-link' :class="{
			'ui-access-rights-v2-text-ellipsis': !hintHtml
		}" @click="openPopup">
			<SelectedHint v-if="hintHtml" :html="hintHtml">{{title}}</SelectedHint>
			<div v-else :title="title">{{title}}</div>
			<ValuePopup v-if="isPopupShown" @close="isPopupShown = false">
				<PopupContent
					@apply="apply"
					:initial-values="value.values"
					:user-group="userGroup"
				>
					<template #role-title>
						<SingleRoleTitle :user-group="userGroup"/>
					</template>
				</PopupContent>
			</ValuePopup>
		</div>
	`
	};

	const Multivariables = {
		name: 'Multivariables',
		components: {
			SelectedHint,
			Selector
		},
		props: {
			// value for selector is id of a selected variable
			value: {
				/** @type AccessRightValue */
				type: Object,
				required: true
			}
		},
		inject: ['section', 'userGroup', 'right'],
		data() {
			return {
				isSelectorShown: false
			};
		},
		computed: {
			isAllSelected() {
				return this.value.values.has(this.right.allSelectedCode);
			},
			hasVariablesSource() {
				return this.right.variablesSource !== null;
			},
			selectedVariables() {
				return getSelectedVariables(this.right.variables, this.value.values, this.isAllSelected);
			},
			selectedValuesCount() {
				// "all" and "nothing" are states of the cell with a caption of their own, not picked values;
				// "nothing" falls back to emptyValue when nothingSelectedValue is not set, see getNothingSelectedValue
				const stateCodes = new Set([this.right.allSelectedCode, ...(this.right.nothingSelectedValue ?? []), ...(this.right.emptyValue ?? [])]);
				return [...this.value.values].filter(value => !stateCodes.has(value)).length;
			},
			currentAlias() {
				return this.$store.getters['accessRights/getSelectedVariablesAlias'](this.section.sectionCode, this.value.id, this.value.values);
			},
			// false when the cell shows the "add" caption instead of a value
			hasValue() {
				return main_core.Type.isString(this.currentAlias) || this.isAllSelected || this.hasVariablesSource && this.selectedValuesCount > 0 || this.selectedVariables.size > 0;
			},
			title() {
				if (main_core.Type.isString(this.currentAlias)) {
					return this.currentAlias;
				}
				if (this.isAllSelected) {
					return this.right.allSelectedTitle ?? this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ALL_ACCEPTED');
				}

				// a source gives the dictionary only up to a threshold, so a role can hold values
				// no name arrived for - and it must not read as an empty cell
				if (this.hasVariablesSource && this.selectedValuesCount > 0) {
					return this.sourceModeTitle;
				}
				if (this.selectedVariables.size <= 0) {
					return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ADD');
				}
				return getMultipleSelectedVariablesTitle(this.selectedVariables);
			},
			// repeats getMultipleSelectedVariablesTitle on purpose: here the count comes from the picked values,
			// not from the named ones, and that utility is shared with other modules, so it must keep its own contract
			sourceModeTitle() {
				if (this.selectedVariables.size === 0) {
					return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SELECTED_COUNT', {
						'#COUNT#': this.selectedValuesCount
					});
				}
				const lastVariable = [...this.selectedVariables.values()].pop();
				if (this.selectedValuesCount === 1) {
					return lastVariable.title;
				}
				return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_HAS_SELECTED_ITEMS', {
					'#FIRST_ITEM_NAME#': cutLongTitle(lastVariable.title),
					'#COUNT_REST_ITEMS#': this.selectedValuesCount - 1
				});
			},
			hintHtml() {
				if (this.section.isReadOnly === true) {
					return appendReadOnlyHintHtml(this.valuesHintHtml, this.section.readOnlyHint, this.hasValue ? this.title : '');
				}
				return this.valuesHintHtml;
			},
			valuesHintHtml() {
				if (this.right.group && this.isUseGroupHeadValuesInHint) {
					return getMultipleSelectedVariablesHintHtml(this.parentSelectedVariables, this.title, this.parentRight.variables, true);
				}

				// under "all" the dictionary of a source holds an arbitrary subset gathered by other roles,
				// and the list would read as the whole set
				if (this.hasVariablesSource && this.isAllSelected) {
					return '';
				}
				return getMultipleSelectedVariablesHintHtml(this.selectedVariables, this.hintTitle, this.right.variables, false, this.hintRestItemsCount);
			},
			hintRestItemsCount() {
				if (!this.hasVariablesSource) {
					return 0;
				}
				return Math.max(this.selectedValuesCount - this.selectedVariables.size, 0);
			},
			hintTitle() {
				if (main_core.Type.isString(this.right.hintTitle)) {
					return this.right.hintTitle;
				}
				return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SELECTED_ITEMS_TITLE');
			},
			parentRight() {
				if (!this.right.group) {
					return null;
				}
				return this.$store.getters['accessRights/getAccessRightItemById'](this.section.sectionCode, this.right.group);
			},
			parentValue() {
				return this.$store.getters['userGroups/getAccessRightValue'](this.userGroup, this.section.sectionCode, this.parentRight.id);
			},
			parentSelectedVariables() {
				return getSelectedVariables(this.parentRight.variables, this.parentValue.values, false);
			},
			isUseGroupHeadValuesInHint() {
				return isUseGroupHeadValuesInHintByVariables(this.selectedVariables);
			}
		},
		methods: {
			showSelector() {
				if (this.section.isReadOnly === true) {
					return;
				}
				this.isSelectorShown = true;
			},
			setValues({
				values
			}) {
				this.$store.dispatch('userGroups/setAccessRightValues', {
					sectionCode: this.section.sectionCode,
					userGroupId: this.userGroup.id,
					valueId: this.value.id,
					values
				});
			}
		},
		template: `
		<SelectedHint
			v-if="hintHtml"
			:html="hintHtml"
			class='ui-access-rights-v2-column-item-text-link'
			@click="showSelector"
			data-testid="ui-accessrights-multivariables-cell"
			v-bind="$attrs"
		>
			{{ title }}
		</SelectedHint>
		<div
			v-else
			class='ui-access-rights-v2-column-item-text-link ui-access-rights-v2-text-ellipsis'
			@click="showSelector"
			:title="title"
			data-testid="ui-accessrights-multivariables-cell"
			v-bind="$attrs"
		>
			{{ title }}
		</div>
		<Selector
			v-if="isSelectorShown" 
			:initial-values="value.values"
			@close="isSelectorShown = false"
			@apply="setValues"
		/>
	`
	};

	const Toggler = {
		name: 'Toggler',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			value: {
				/** @type AccessRightValue */
				type: Object,
				required: true
			}
		},
		inject: ['section', 'userGroup', 'right'],
		computed: {
			isChecked() {
				return this.value.values.has('1');
			},
			isReadOnly() {
				return this.userGroup.isReadOnly === true || this.section?.isReadOnly === true || this.isLocked === true;
			},
			isLocked() {
				return this.$store.getters['accessRights/getRightLock'](this.section.sectionCode, this.right.id).isLocked;
			},
			readOnlyHintOptions() {
				return {
					text: getReadOnlySectionHint(this.section.readOnlyHint)
				};
			},
			switcherOptions() {
				return createAirSwitcherOptions();
			}
		},
		methods: {
			setValue(value) {
				this.$store.dispatch('userGroups/setAccessRightValues', {
					userGroupId: this.userGroup.id,
					sectionCode: this.section.sectionCode,
					valueId: this.value.id,
					values: new Set([value])
				});
			}
		},
		// eslint-disable-next-line quotes
		template: `
		<div
			v-if="section.isReadOnly"
			v-hint="readOnlyHintOptions"
			class="ui-access-rights-v2-read-only-section-hint"
		>
			<Switcher
				:is-checked="isChecked"
				:is-disabled="isReadOnly"
				:options="switcherOptions"
			/>
		</div>
		<Switcher
			v-else
			:is-checked="isChecked"
			:is-disabled="isReadOnly"
			@check="setValue('1')"
			@uncheck="setValue('0')"
			:options="switcherOptions"
		/>
	`
	};

	const POPUP_ID = 'ui-access-rights-v2-column-item-popup-variables';
	const Variables = {
		name: 'Variables',
		components: {
			SelectedHint
		},
		props: {
			// value for selector is id of a selected variable
			value: {
				/** @type AccessRightValue */
				type: Object,
				required: true
			}
		},
		inject: ['section', 'userGroup', 'right'],
		computed: {
			emptyVariableId() {
				const emptyValue = this.$store.getters['accessRights/getEmptyValue'](this.section.sectionCode, this.value.id);
				return emptyValue[0];
			},
			currentVariableId() {
				if (this.value.values.size <= 0) {
					return this.emptyVariableId;
				}
				const [firstItem] = this.value.values;
				return firstItem;
			},
			currentAlias() {
				return this.$store.getters['accessRights/getSelectedVariablesAlias'](this.section.sectionCode, this.value.id, this.value.values);
			},
			currentVariable() {
				if (main_core.Type.isString(this.currentAlias)) {
					return this.currentAlias;
				}
				return this.right.variables.get(this.currentVariableId);
			},
			currentVariableTitle() {
				const variable = this.currentVariable;
				if (!variable) {
					return this.$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_ADD');
				}
				return variable.title;
			},
			hintHtml() {
				if (this.section.isReadOnly === true) {
					return appendReadOnlyHintHtml(this.valuesHintHtml, this.section.readOnlyHint, this.currentVariable ? this.currentVariableTitle : '');
				}
				return this.valuesHintHtml;
			},
			valuesHintHtml() {
				if (this.right.group && this.isUseGroupHeadValuesInHint) {
					return getMultipleSelectedVariablesHintHtml(this.parentSelectedVariables, this.currentVariableTitle, this.parentRight.variables, true);
				}
				return '';
			},
			parentRight() {
				if (!this.right.group) {
					return null;
				}
				return this.$store.getters['accessRights/getAccessRightItemById'](this.section.sectionCode, this.right.group);
			},
			parentValue() {
				return this.$store.getters['userGroups/getAccessRightValue'](this.userGroup, this.section.sectionCode, this.parentRight.id);
			},
			parentSelectedVariables() {
				return getSelectedVariables(this.parentRight.variables, this.parentValue.values, false);
			},
			isUseGroupHeadValuesInHint() {
				const currentVariable = this.currentVariable;
				if (!currentVariable) {
					return false;
				}
				const variablesCollection = new Map([[currentVariable.id, currentVariable]]);
				return isUseGroupHeadValuesInHintByVariables(variablesCollection);
			}
		},
		methods: {
			showSelector(event) {
				if (this.section.isReadOnly === true) {
					return;
				}
				const menuItems = [];
				for (const variable of this.right.variables.values()) {
					menuItems.push({
						id: variable.id,
						text: variable.title,
						onclick: (innerEvent, item) => {
							item.getMenuWindow()?.close();
							this.setValue(variable.id);
						}
					});
				}
				main_popup.MenuManager.show({
					id: POPUP_ID,
					bindElement: event.target,
					items: menuItems,
					autoHide: true,
					cacheable: false
				});
			},
			setValue(value) {
				this.$store.dispatch('userGroups/setAccessRightValues', {
					sectionCode: this.section.sectionCode,
					userGroupId: this.userGroup.id,
					valueId: this.value.id,
					values: new Set([value])
				});
			}
		},
		template: `
		<div
			class='ui-access-rights-v2-column-item-text-link ui-access-rights-v2-text-ellipsis'
			:title="hintHtml ? '' : currentVariableTitle"
			@click="showSelector"
		>
			<SelectedHint v-if="hintHtml" :html="hintHtml">{{currentVariableTitle}}</SelectedHint>
			<template v-else>{{ currentVariableTitle }}</template>
		</div>
	`
	};

	const Cells = Object.freeze({
		DependentVariables: DependentVariables,
		Multivariables: Multivariables,
		Toggler: Toggler,
		Variables: Variables
	});
	const Rows = Object.freeze({
		DependentVariables: DependentVariables$1,
		Multivariables: Multivariables$1,
		// no row value for toggler
		Variables: Variables$1
	});
	function getValueComponent(accessRightItem) {
		const type = ServiceLocator.getValueTypeByRight(accessRightItem);
		if (!type) {
			// vue will render empty cell
			return '';
		}
		return type.getComponentName();
	}

	const ValueCell = {
		name: 'ValueCell',
		components: {
			CellLayout,
			BIcon: ui_iconSet_api_vue.BIcon,
			SelectedHint,
			...Cells
		},
		props: {
			right: {
				/** @type AccessRightItem */
				type: Object,
				required: true
			}
		},
		inject: ['section', 'userGroup'],
		// the right is provided as computed: after a reset or a change of the row by the host a mounted cell gets
		// another object of the same right, and the value components must not keep the former one
		provide() {
			return {
				right: ui_vue3.computed(() => this.right)
			};
		},
		computed: {
			...ui_vue3_vuex.mapState({
				guid: state => state.application.guid
			}),
			value() {
				const value = this.userGroup.accessRights.get(this.right.id);
				return value || this.$store.getters['userGroups/getEmptyAccessRightValue'](this.userGroup.id, this.section.sectionCode, this.right.id);
			},
			cellComponent() {
				return getValueComponent(this.right);
			},
			isReadOnly() {
				return this.userGroup.isReadOnly === true;
			},
			isSectionReadOnly() {
				return this.section.isReadOnly === true;
			},
			lock() {
				return this.$store.getters['accessRights/getRightLock'](this.section.sectionCode, this.right.id);
			},
			isLocked() {
				return this.lock.isLocked;
			},
			lockHint() {
				return this.isLocked ? this.lock.hint : null;
			},
			subtitle() {
				return this.$store.getters['userGroups/getValueSubtitle'](this.userGroup.id, this.right.id);
			},
			// the dictionary of a right is shared by every role and is merged into in place, so its own reference
			// never changes: the count is what invalidates the memoized cells when a picked value brings its title
			variablesCount() {
				return this.right.variables?.size ?? 0;
			},
			markedValues() {
				const marker = this.right.valueMarker;
				if (!marker) {
					return [];
				}
				const pattern = new RegExp(marker.pattern);
				return [...this.value.values].map(String).filter(value => pattern.test(value));
			},
			markedValuesCount() {
				return this.markedValues.length;
			},
			valueMarkerHead() {
				return this.right.valueMarker?.title ?? '';
			},
			// a value the host has not named yet is left out of the list, the head still counts it
			markedValueTitles() {
				const titles = this.right.valueMarker?.valueTitles ?? {};
				return this.markedValues.map(value => titles[value]).filter(Boolean);
			},
			// titles the host adds or changes later do not change the values: the memo of the cell watches this text
			valueMarkerTitle() {
				return this.markedValueTitles.length > 0 ? `${this.valueMarkerHead}: ${this.markedValueTitles.join('; ')}` : this.valueMarkerHead;
			},
			// the hint of the sign is laid out as the one of the values of the matrix, so both look alike
			valueMarkerHintHtml() {
				const items = this.markedValueTitles.map(title => `<li>${main_core.Text.encode(title)}</li>`).join('');
				return `<p>${main_core.Text.encode(this.valueMarkerHead)}</p>${items ? `<ul>${items}</ul>` : ''}`;
			},
			isValueClickable() {
				// the host editor must not open from a section the user may not change
				return this.right.isValueClickable === true && !this.isSectionReadOnly && !this.isLocked;
			},
			// a cell without the flag keeps its former markup: no attributes and no listeners at all
			valueClickableBindings() {
				if (!this.isValueClickable) {
					return {};
				}
				return {
					tabindex: 0,
					role: 'button',
					onClickCapture: this.onValueClickCapture,
					onKeydown: this.onValueKeydown
				};
			}
		},
		beforeUnmount() {
			this.hideLockHint();
		},
		methods: {
			showLockHint() {
				if (this.lockHint) {
					ServiceLocator.getHint(this.guid).show(this.$el, main_core.Text.encode(this.lockHint));
				}
			},
			hideLockHint() {
				if (this.lockHint) {
					ServiceLocator.getHint(this.guid).hide();
				}
			},
			// the capture phase stops the click before the value component opens its popup or switches the toggler
			onValueClickCapture(event) {
				event.stopPropagation();
				event.preventDefault();
				this.emitValueClick();
			},
			onValueKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ' || event.target !== this.$el) {
					return;
				}
				event.preventDefault();
				// a held key repeats keydown: the host gets one click per press, not a stream
				if (event.repeat) {
					return;
				}
				this.emitValueClick();
			},
			emitValueClick() {
				this.hideValueHints();
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onValueClick', {
					guid: this.$store.getters['application/guid'],
					sectionCode: this.section.sectionCode,
					right: this.right,
					userGroup: {
						id: this.userGroup.id,
						title: this.userGroup.title,
						isReadOnly: this.isReadOnly
					},
					values: new Set(this.value.values),
					bindElement: this.$el
				});
			},
			// Enter/Space and a click stopped before the hint has shown never reach the hint, so it would stay above
			// the host editor; mouseleave does not bubble and does not come back to the capture listener of the cell
			hideValueHints() {
				this.$el.querySelectorAll('[data-hint-init="vue"]').forEach(element => {
					element.dispatchEvent(new MouseEvent('mouseleave'));
				});
			}
		},
		// data attributes are needed for e2e automated tests
		template: `
		<CellLayout
			:class="{
				'ui-access-rights-v2-group-children': right.group,
				'--modified': value.isModified,
				'--read-only': isReadOnly,
				'--read-only-section': isSectionReadOnly,
				'--value-clickable': isValueClickable,
				'--locked': isLocked,
			}"
			v-bind="valueClickableBindings"
			v-memo="[
				userGroup.id,
				value.values,
				value.isModified,
				isReadOnly,
				section.isReadOnly,
				variablesCount,
				isValueClickable,
				valueMarkerTitle,
				isLocked,
				lockHint,
				subtitle,
			]"
			@mouseenter="showLockHint"
			@mouseleave="hideLockHint"
		>
			<div v-if="markedValuesCount > 0" class="ui-access-rights-v2-column-item-marked">
				<Component
					:is="cellComponent"
					:value="value"
					:data-accessrights-right-id="right.id"
				/>
				<div
					class="ui-access-rights-v2-value-marker"
					role="img"
					:aria-label="valueMarkerTitle"
					:style="right.valueMarker.color ? { '--ui-icon-set__icon-color': right.valueMarker.color } : null"
					data-accessrights-value-marker
				>
					<SelectedHint :html="valueMarkerHintHtml">
						<BIcon :name="right.valueMarker.icon" :size="16"/>
					</SelectedHint>
				</div>
			</div>
			<Component
				v-else
				:is="cellComponent"
				:value="value"
				:data-accessrights-right-id="right.id"
			/>
			<span
				v-if="subtitle"
				class="ui-access-rights-v2-column-item-value-subtitle ui-access-rights-v2-text-ellipsis"
				:title="subtitle"
			>{{ subtitle }}</span>
			<span
				v-if="lockHint"
				class="ui-access-rights-v2-visually-hidden"
			>{{ lockHint }}</span>
		</CellLayout>
	`
	};

	const Column = {
		name: 'Column',
		components: {
			ColumnLayout,
			ValueCell,
			MenuCell: MenuCell$1
		},
		props: {
			userGroup: {
				/** @type UserGroup */
				type: Object,
				required: true
			},
			rights: {
				type: Map,
				required: true
			}
		},
		provide() {
			return {
				userGroup: ui_vue3.computed(() => this.userGroup)
			};
		},
		computed: {
			renderedRights() {
				const result = new Map();
				for (const [rightId, right] of this.rights) {
					if (shouldRowBeRendered(right)) {
						result.set(rightId, right);
					}
				}
				return result;
			}
		},
		template: `
		<ColumnLayout ref="column">
			<MenuCell/>
			<ValueCell
				v-for="[rightId, accessRightItem] in renderedRights"
				:key="rightId"
				:right="accessRightItem"
			/>
		</ColumnLayout>
	`
	};

	const ColumnList = {
		name: 'ColumnList',
		components: {
			Column,
			SyncHorizontalScroll,
			ColumnLayout
		},
		props: {
			userGroups: {
				type: Map,
				required: true
			},
			rights: {
				type: Map,
				required: true
			}
		},
		throttledScrollHandler: null,
		throttledResizeHandler: null,
		ears: null,
		isEarsInited: false,
		data() {
			return {
				isLeftShadowShown: false,
				isRightShadowShown: false
			};
		},
		created() {
			this.throttledScrollHandler = main_core.Runtime.throttle(() => {
				this.adjustShadowsVisibility();
			}, 200);
			this.throttledResizeHandler = main_core.Runtime.throttle(() => {
				this.adjustShadowsVisibility();
				this.adjustEars();
			}, 200);
		},
		mounted() {
			main_core.Event.bind(window, 'resize', this.throttledResizeHandler);
			this.adjustShadowsVisibility();
			this.initEars();
		},
		beforeUnmount() {
			this.destroyEars();
			main_core.Event.unbind(window, 'resize', this.throttledResizeHandler);
		},
		watch: {
			userGroups(newValue, oldValue) {
				if (newValue.size !== oldValue.size) {
					this.adjustShadowsVisibility();
					this.adjustEars();
				}
			}
		},
		methods: {
			calculateShadowsVisibility() {
				if (!this.$refs['column-container']) {
					// in case it's accidentally called before mount or after unmount
					return {
						isLeftShadowShown: false,
						isRightShadowShown: false
					};
				}
				const scrollLeft = this.$refs['column-container'].$el.scrollLeft;
				const isLeftShadowShown = scrollLeft > 0;
				const offsetWidth = this.$refs['column-container'].$el.offsetWidth;
				return {
					isLeftShadowShown,
					isRightShadowShown: this.$refs['column-container'].$el.scrollWidth > Math.round(scrollLeft + offsetWidth)
				};
			},
			adjustShadowsVisibility() {
				// avoid "forced synchronous layout"
				requestAnimationFrame(() => {
					const {
						isLeftShadowShown,
						isRightShadowShown
					} = this.calculateShadowsVisibility();
					this.isLeftShadowShown = isLeftShadowShown;
					this.isRightShadowShown = isRightShadowShown;
				});
			},
			adjustEars() {
				if (!this.isEarsInited) {
					return;
				}

				// avoid "forced synchronous layout"
				requestAnimationFrame(() => {
					// force ears to recalculate its visibility
					this.ears.toggleEars();
				});
			},
			initEars() {
				if (!this.$refs['column-container']) {
					return;
				}
				if (this.ears) {
					return;
				}
				this.ears = new ui_ears.Ears({
					container: this.$refs['column-container'].$el,
					immediateInit: true,
					smallSize: true
				});

				// chrome is not happy when we query DOM values (scrollLeft, offsetWidth, ...) just after we've changed them
				// avoid "forced synchronous layout"
				requestAnimationFrame(() => {
					if (!this.ears || !this.$refs['column-container']) {
						this.ears = null;

						// sometimes the callback is fired after the component is unmounted
						return;
					}
					const scrollLeft = this.$refs['column-container'].$el.scrollLeft;
					this.ears.init();

					// Ears add wrapper around the container, and it breaks our markup a little. Fix it
					main_core.Dom.style(this.ears.getWrapper(), 'flex', 1);
					if (scrollLeft > 0) {
						// ears.init resets scrollLeft to 0
						this.$refs['column-container'].$el.scrollLeft = scrollLeft;
					}
					this.isEarsInited = true;
				});
			},
			destroyEars() {
				this.ears?.destroy();
				this.isEarsInited = false;
				this.ears = null;
			}
		},
		template: `
		<div
			class='ui-access-rights-v2-section-content'
			:class="{
				'ui-access-rights-v2-section-shadow-left-shown': isLeftShadowShown,
				'ui-access-rights-v2-section-shadow-right-shown': isRightShadowShown,
			}"
		>
			<SyncHorizontalScroll
				ref="column-container"
				class='ui-access-rights-v2-section-wrapper'
				@scroll="throttledScrollHandler"
			>
				<Column
					v-for="[groupId, group] in userGroups"
					:key="groupId"
					:user-group="group"
					:rights="rights"
					:data-accessrights-user-group-id="groupId"
				/>
				<ColumnLayout/>
			</SyncHorizontalScroll>
		</div>
	`
	};

	/**
	 * A special case of Hint that provides interactivity and reactivity.
	 */
	const Hint = {
		name: 'Hint',
		props: {
			html: {
				type: String,
				required: true
			}
		},
		computed: {
			...ui_vue3_vuex.mapState({
				guid: state => state.application.guid
			})
		},
		mounted() {
			this.renderHint();
		},
		watch: {
			html() {
				// make ui.hint reactive :(
				main_core.Dom.clean(this.$refs.container);
				this.renderHint();
			}
		},
		methods: {
			renderHint() {
				const hintIconWrapper = main_core.Tag.render`<span data-hint-html="true" data-hint-interactivity="true"></span>`;
				// Tag.render cant set prop value with HTML properly :(
				hintIconWrapper.setAttribute('data-hint', this.html);
				main_core.Dom.append(hintIconWrapper, this.$refs.container);
				this.getHintManager().initNode(hintIconWrapper);
			},
			getHintManager() {
				return ServiceLocator.getHint(this.guid);
			}
		},
		template: '<span class="ui-access-rights-v2-hint-container" ref="container"></span>'
	};

	const Icon = {
		name: 'Icon',
		inject: ['section'],
		computed: {
			iconBgColor() {
				if (this.section.sectionIcon.bgColor.startsWith('--')) {
					// css variable
					return `var(${this.section.sectionIcon.bgColor})`;
				}

				// we assume its hex
				return this.section.sectionIcon.bgColor;
			}
		},
		template: `
		<div v-if="section.sectionIcon" class="ui-access-rights-v2-section-header-icon" :style="{
			backgroundColor: iconBgColor,
		}">
			<div class="ui-icon-set" :class="'--' + section.sectionIcon.type"></div>
		</div>
	`
	};

	const Header = {
		name: 'Header',
		components: {
			Hint,
			Icon,
			UiButton: ui_vue3_components_button.Button
		},
		inject: ['section'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			readOnlyCaption() {
				return getReadOnlySectionHint(this.section.readOnlyHint);
			}
		},
		methods: {
			toggleSection() {
				this.$store.dispatch('accessRights/toggleSection', {
					sectionCode: this.section.sectionCode
				});
			},
			onSectionEventButtonClick() {
				const eventData = {
					guid: this.$store.getters['application/guid'],
					section: this.section
				};
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onSectionHeaderClick', eventData);
			}
		},
		template: `
		<div
			@click="toggleSection"
			class='ui-access-rights-v2-section-header'
			:class="{
				'--expanded': section.isExpanded,
			}" 
			v-memo="[section.isExpanded, section.isReadOnly, section.readOnlyHint]"
		>
			<div class="ui-access-rights-v2-section-header-expander">
				<div class='ui-icon-set' :class="{
					'--chevron-up': section.isExpanded,
					'--chevron-down': !section.isExpanded,
				}"
				></div>
			</div>
			<Icon/>
			<span
				class="ui-access-rights-v2-text-ellipsis ui-access-rights-v2-section-title"
				:id="section.isReadOnly ? section.titleId : null"
				:title="section.sectionTitle"
			>{{ section.sectionTitle }}</span>
			<span
				v-if="section.sectionSubTitle"
				class="ui-access-rights-v2-text-ellipsis ui-access-rights-v2-section-subtitle"
				:title="section.sectionSubTitle"
			>
				{{ section.sectionSubTitle }}
			</span>
			<Hint v-if="section.sectionHint" :html="section.sectionHint"/>
			<template v-if="section.isReadOnly">
				<span class="ui-icon-set --lock ui-access-rights-v2-section-read-only-lock" aria-hidden="true"></span>
				<span
					:id="section.readOnlyCaptionId"
					class="ui-access-rights-v2-section-read-only"
				>{{ readOnlyCaption }}</span>
			</template>
			<span v-else-if="section.action" class="ui-access-rights-v2-section-action" @click.stop>
				<UiButton
					:text="section.action.buttonText"
					:size="ButtonSize.EXTRA_SMALL"
					:style="AirButtonStyle.OUTLINE"
					@click="onSectionEventButtonClick"
				/>
			</span>
		</div>
	`
	};

	const MenuCell = {
		name: 'MenuCell',
		components: {
			CellLayout
		},
		template: `
		<CellLayout class="ui-access-rights-v2-menu-cell"/>
	`
	};

	const RowValue = {
		name: 'RowValue',
		components: {
			...Rows
		},
		emits: ['close'],
		inject: ['right'],
		computed: {
			component() {
				return getValueComponent(this.right);
			}
		},
		template: `
		<Component :is="component" @close="$emit('close')" />
	`
	};

	const TitleCell = {
		name: 'TitleCell',
		components: {
			Hint,
			RowValue,
			RichMenuItem: ui_vue3_components_richMenu.RichMenuItem,
			RichMenuPopup: ui_vue3_components_richMenu.RichMenuPopup
		},
		props: {
			right: {
				/** @type AccessRightItem */
				type: Object,
				required: true
			}
		},
		inject: ['section'],
		// the right is provided as computed: after a reset or a change of the row by the host a mounted cell gets
		// another object of the same right, and the value components must not keep the former one
		provide() {
			return {
				right: ui_vue3.computed(() => this.right)
			};
		},
		data() {
			return {
				isMenuShown: false,
				isRowValueShown: false
			};
		},
		computed: {
			RichMenuItemIcon: () => ui_vue3_components_richMenu.RichMenuItemIcon,
			isMinValueSet() {
				return this.$store.getters['accessRights/isMinValueSet'](this.section.sectionCode, this.right.id);
			},
			isMaxValueSet() {
				return this.$store.getters['accessRights/isMaxValueSet'](this.section.sectionCode, this.right.id);
			},
			isLocked() {
				return this.$store.getters['accessRights/getRightLock'](this.section.sectionCode, this.right.id).isLocked;
			},
			isRowValueConfigurable() {
				return ServiceLocator.getValueTypeByRight(this.right)?.isRowValueConfigurable() ?? false;
			},
			isRightDeletable() {
				return this.right.isDeletable;
			},
			isSectionReadOnly() {
				return this.section.isReadOnly === true;
			},
			// a locked row keeps only the deletion in its menu: without it the menu would open empty
			hasRowMenu() {
				return !this.isSectionReadOnly && (!this.isLocked || this.isRightDeletable);
			},
			isTitleClickable() {
				return this.right.isClickable && !this.isSectionReadOnly;
			},
			rightCellStyle() {
				return {
					'margin-left': !this.right.groupHead && !this.right.group && !this.right.iconClass ? '23px' : null,
					'max-width': this.right.iconClass ? 'calc(100% - 52px)' : 'auto'
				};
			}
		},
		methods: {
			toggleGroup(event) {
				if (!this.right.groupHead) {
					return;
				}

				// the title link belongs to the host; the click is not stopped so it still closes auto-hide popups
				if (event?.target?.closest?.('.ui-access-rights-v2-column-item-title-link')) {
					return;
				}
				this.$store.dispatch('accessRights/toggleGroup', {
					sectionCode: this.section.sectionCode,
					groupId: this.right.id
				});
			},
			toggleMenu() {
				this.isMenuShown = !this.isMenuShown;
			},
			setMaxValuesForRight() {
				this.isRowValueShown = false;
				this.isMenuShown = false;
				this.$store.dispatch('userGroups/setMaxAccessRightValuesForRight', {
					sectionCode: this.section.sectionCode,
					rightId: this.right.id
				});
			},
			setMinValuesForRight() {
				this.isRowValueShown = false;
				this.isMenuShown = false;
				this.$store.dispatch('userGroups/setMinAccessRightValuesForRight', {
					sectionCode: this.section.sectionCode,
					rightId: this.right.id
				});
			},
			openRowValue() {
				this.isMenuShown = false;

				// the host edits such a row itself, but only while it listens: otherwise the item works as before
				if (this.right.isValueClickable === true && main_core_events.EventEmitter.getListeners('BX.UI.AccessRights.V2:onRowValueClick').size > 0) {
					this.emitRowValueClick();
					return;
				}
				this.isRowValueShown = true;
			},
			emitRowValueClick() {
				const userGroups = [...this.$store.getters['userGroups/shown'].values()].map(userGroup => {
					const value = this.$store.getters['userGroups/getAccessRightValue'](userGroup, this.section.sectionCode, this.right.id);
					return {
						id: userGroup.id,
						title: userGroup.title,
						isReadOnly: userGroup.isReadOnly === true,
						values: new Set(value.values)
					};
				});
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onRowValueClick', {
					guid: this.$store.getters['application/guid'],
					sectionCode: this.section.sectionCode,
					right: this.right,
					userGroups,
					bindElement: this.$refs.icon
				});
			},
			onRightClick() {
				if (!this.isTitleClickable) {
					return;
				}
				const eventData = {
					guid: this.$store.getters['application/guid'],
					right: this.right
				};
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onRightClick', eventData);
			},
			deleteRight() {
				this.$store.dispatch('userGroups/deleteRight', {
					rightId: this.right.id
				});
				this.$store.dispatch('accessRights/deleteRight', {
					sectionCode: this.section.sectionCode,
					rightId: this.right.id
				});
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onRightDelete', {
					guid: this.$store.getters['application/guid'],
					right: this.right
				});
			}
		},
		// data attributes are needed for e2e automated tests
		template: `
		<div
			class='ui-access-rights-v2-column-item-text ui-access-rights-v2-column-item-title'
			@click="toggleGroup"
			:style="{
				cursor: right.groupHead ? 'pointer' : null,
			}"
			v-memo="[right, right.isGroupExpanded, right.groupHead, right.title, right.subtitle, right.isClickable, right.iconClass, section.isReadOnly]"
			:data-accessrights-right-id="right.id"
		>
			<span
				v-if="right.groupHead"
				class="ui-icon-set"
				:class="{
					'--o-circle-minus': right.isGroupExpanded,
					'--o-circle-plus': !right.isGroupExpanded,
				}"
			></span>
			<div 
				v-if="right.iconClass" 
				:class="right.iconClass"
				class="ui-access-rights-v2-column-item-title-icon"
			><i></i></div>
			<div class="ui-access-rights-v2-column-item-title-block" :style="rightCellStyle">
				<span
					v-if="isTitleClickable"
					class="ui-access-rights-v2-column-item-title-link ui-access-rights-v2-text-ellipsis"
					@click="onRightClick"
				>
					{{ right.title }}<Hint v-once v-if="right.hint" :html="right.hint"/>
				</span>
				<span 
					v-else 
					:class="right.subtitle ? 'ui-access-rights-v2-text-clamp' : 'ui-access-rights-v2-text-wrap'"
					:title="right.subtitle ? right.title : null"
				>
					{{ right.title }}<Hint v-once v-if="right.hint" :html="right.hint"/>
				</span>
				<span 
					v-if="right.subtitle" 
					class="ui-access-rights-v2-column-item-subtitle ui-access-rights-v2-text-ellipsis"
					:title="right.subtitle"
				>{{ right.subtitle }}</span>
			</div>
		</div>
		<div
			v-if="hasRowMenu"
			ref="icon"
			class="ui-icon-set --more-l ui-access-rights-v2-icon-more ui-access-rights-v2-title-column-menu" 
			@click="toggleMenu"
		>
			<RichMenuPopup
				v-if="isMenuShown"
				@close="isMenuShown = false"
				:popup-options="{bindElement: $refs.icon, width: 300}"
			>
				<RichMenuItem
					v-if="isMaxValueSet && !isLocked"
					:icon="RichMenuItemIcon.check"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS_ROW')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MAX_ACCESS_RIGHTS_ROW_SUBTITLE')"
					@click="setMaxValuesForRight"
				/>
				<RichMenuItem
					v-if="isMinValueSet && !isLocked"
					:icon="RichMenuItemIcon['red-lock']"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS_ROW')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SET_MIN_ACCESS_RIGHTS_ROW_SUBTITLE')"
					@click="setMinValuesForRight"
				/>
				<RichMenuItem
					v-if="isRowValueConfigurable && !isLocked"
					:icon="RichMenuItemIcon.settings"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_OPEN_ROW_VALUE')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_OPEN_ROW_VALUE_SUBTITLE')"
					@click="openRowValue"
				/>
				<RichMenuItem
					v-if="isRightDeletable"
					:icon="RichMenuItemIcon['trash-bin']"
					:title="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_DELETE_ROW')"
					:subtitle="$Bitrix.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_DELETE_ROW_SUBTITLE')"
					@click="deleteRight"
				/>
			</RichMenuPopup>
			<RowValue v-if="isRowValueShown" @close="isRowValueShown = false"/>
		</div>
	`
	};

	const TitleColumn = {
		name: 'TitleColumn',
		components: {
			TitleCell,
			ColumnLayout,
			CellLayout,
			MenuCell
		},
		props: {
			rights: {
				type: Map,
				required: true
			}
		},
		computed: {
			renderedRights() {
				const result = new Map();
				for (const [rightId, right] of this.rights) {
					if (shouldRowBeRendered(right)) {
						result.set(rightId, right);
					}
				}
				return result;
			}
		},
		template: `
		<ColumnLayout>
			<MenuCell/>
			<CellLayout
				v-for="[rightId, accessRightItem] in renderedRights"
				:key="rightId"
				:class="{
					'ui-access-rights-v2-group-children': accessRightItem.group,
				}"
			>
				<TitleCell :right="accessRightItem" />
			</CellLayout>
		</ColumnLayout>
	`
	};

	// @vue/component
	const Section = {
		name: 'Section',
		components: {
			Column,
			SyncHorizontalScroll,
			TitleColumn,
			Header,
			ColumnList
		},
		props: {
			userGroups: {
				type: Map,
				required: true
			},
			rights: {
				type: Map,
				required: true
			},
			code: {
				type: String,
				required: true
			},
			isExpanded: {
				type: Boolean,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			subTitle: {
				type: String
			},
			hint: {
				type: String
			},
			icon: {
				/** @type AccessRightSectionIcon */
				type: Object
			},
			action: {
				/** @type AccessRightSectionAction */
				type: Object
			},
			isReadOnly: {
				type: Boolean,
				default: false
			},
			readOnlyHint: {
				type: String,
				default: null
			}
		},
		data() {
			const uid = main_core.Text.getRandom(8);
			return {
				titleId: `ui-access-rights-v2-section-title-${uid}`,
				readOnlyCaptionId: `ui-access-rights-v2-section-read-only-${uid}`
			};
		},
		provide() {
			return {
				section: ui_vue3.computed(() => {
					return {
						sectionCode: this.code,
						sectionTitle: this.title,
						sectionSubTitle: this.subTitle,
						sectionIcon: this.icon,
						sectionHint: this.hint,
						isExpanded: this.isExpanded,
						rights: this.rights,
						action: this.action,
						isReadOnly: this.isReadOnly,
						readOnlyHint: this.readOnlyHint,
						titleId: this.titleId,
						readOnlyCaptionId: this.readOnlyCaptionId
					};
				})
			};
		},
		// data attributes are needed for e2e automated tests
		template: `
		<div
			class="ui-access-rights-v2-section"
			:data-accessrights-section-code="code"
			:role="isReadOnly ? 'group' : null"
			:aria-labelledby="isReadOnly ? titleId + ' ' + readOnlyCaptionId : null"
		>
			<Header/>
			<div v-if="isExpanded" class='ui-access-rights-v2-section-container'>
				<div class='ui-access-rights-v2-section-head'>
					<TitleColumn :rights="rights" />
				</div>
				<ColumnList :rights="rights" :user-groups="userGroups"/>
			</div>
		</div>
	`
	};

	const GridSkeleton = {
		name: 'GridSkeleton',
		template: `
		<div class="ui-access-rights-v2-grid-skeleton" />
	`
	};

	const Grid = {
		name: 'Grid',
		components: {
			Section,
			Header: Header$2,
			SearchBox,
			MemberSelector,
			GridSkeleton
		},
		loader: null,
		computed: {
			...ui_vue3_vuex.mapState({
				isProgress: state => state.application.isProgress,
				guid: state => state.application.guid,
				searchContainerSelector: state => state.application.options.searchContainerSelector,
				maxVisibleUserGroups: state => state.application.options.maxVisibleUserGroups,
				sortConfig: state => state.userGroups.sortConfig,
				selectedMember: state => state.userGroups.selectedMember
			}),
			...ui_vue3_vuex.mapGetters({
				shownSections: 'accessRights/shown',
				userGroups: 'userGroups/shown'
			})
		},
		mounted() {
			ServiceLocator.getHint(this.guid).initOwnerDocument(this.$refs.container);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:addRight', this.addRight);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:setGroupRows', this.setGroupRows);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:updateRightTitle', this.updateRightTitle);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:updateRightSubtitle', this.updateRightSubtitle);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:markRightAsModified', this.markRightAsModified);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:setAccessRightValues', this.setAccessRightValues);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:addValueMarkerTitles', this.addValueMarkerTitles);
			main_core_events.EventEmitter.subscribe('BX.UI.AccessRights.V2:setValueSubtitles', this.setValueSubtitles);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:addRight', this.addRight);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:setGroupRows', this.setGroupRows);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:updateRightTitle', this.updateRightTitle);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:updateRightSubtitle', this.updateRightSubtitle);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:markRightAsModified', this.markRightAsModified);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:setAccessRightValues', this.setAccessRightValues);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:addValueMarkerTitles', this.addValueMarkerTitles);
			main_core_events.EventEmitter.unsubscribe('BX.UI.AccessRights.V2:setValueSubtitles', this.setValueSubtitles);
		},
		methods: {
			scrollToSection(sectionCode) {
				const section = this.$refs.sections.find(item => item.code === sectionCode);
				if (section) {
					scrollTo({
						top: main_core.Dom.getPosition(section.$el).top - 155,
						behavior: 'smooth'
					});
				}
			},
			addRight(event) {
				const {
					guid,
					sectionCode,
					right
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: addRight: application guid should be passed in event data');
					return;
				}
				if (guid === this.$store.getters['application/guid']) {
					this.$store.dispatch('accessRights/addRight', {
						sectionCode,
						right
					});
				}
			},
			setGroupRows(event) {
				const {
					guid,
					sectionCode,
					groupId,
					rows,
					valuesFrom
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: setGroupRows: application guid should be passed in event data');
					return;
				}
				if (guid !== this.$store.getters['application/guid']) {
					return;
				}
				if (!main_core.Type.isArray(rows) || !main_core.Type.isNil(valuesFrom) && !main_core.Type.isPlainObject(valuesFrom)) {
					console.warn('ui.accessrights.v2: setGroupRows: rows should be an array and valuesFrom a plain object', event.data);
					return;
				}
				this.$store.dispatch('accessRights/setGroupRows', {
					sectionCode,
					groupId: String(groupId),
					rows,
					valuesFrom
				});
			},
			// The host names the values it adds to the cells, so the hint of the value marker can list them.
			addValueMarkerTitles(event) {
				const {
					guid,
					sectionCode,
					rightId,
					titles
				} = event.data;
				if (guid !== this.$store.getters['application/guid']) {
					return;
				}
				const normalized = new AccessRightsInternalizer().internalizeValueMarkerTitles(titles);
				this.$store.dispatch('accessRights/addValueMarkerTitles', {
					sectionCode,
					rightId,
					titles: normalized
				});
			},
			updateRightTitle(event) {
				const {
					guid,
					sectionCode,
					rightId,
					rightTitle
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: updateRightTitle: application guid should be passed in event data');
					return;
				}
				if (guid === this.$store.getters['application/guid']) {
					this.$store.dispatch('accessRights/updateRightTitle', {
						sectionCode,
						rightId,
						rightTitle
					});
				}
			},
			updateRightSubtitle(event) {
				const {
					guid,
					sectionCode,
					rightId,
					rightSubtitle
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: updateRightSubtitle: application guid should be passed in event data');
					return;
				}
				if (guid === this.$store.getters['application/guid']) {
					this.$store.dispatch('accessRights/updateRightSubtitle', {
						sectionCode,
						rightId,
						rightSubtitle
					});
				}
			},
			markRightAsModified(event) {
				const {
					guid,
					sectionCode,
					rightId,
					isModified
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: markRightAsModified: application guid should be passed in event data');
					return;
				}
				if (guid === this.$store.getters['application/guid']) {
					this.$store.dispatch('accessRights/markRightAsModified', {
						sectionCode,
						rightId,
						isModified
					});
				}
			},
			setAccessRightValues(event) {
				const {
					guid,
					sectionCode,
					userGroupId,
					rightId,
					values
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: setAccessRightValues: application guid should be passed in event data');
					return;
				}
				if (guid !== this.$store.getters['application/guid']) {
					return;
				}
				if (!main_core.Type.isArray(values) && !main_core.Type.isSet(values)) {
					console.warn('ui.accessrights.v2: setAccessRightValues: values should be a Set or an array', event.data);
					return;
				}
				this.$store.dispatch('userGroups/setAccessRightValues', {
					sectionCode,
					userGroupId: String(userGroupId),
					valueId: String(rightId),
					values: new Set([...values].map(String))
				});
			},
			setValueSubtitles(event) {
				const {
					guid,
					items
				} = event.data;
				if (!guid) {
					console.warn('ui.accessrights.v2: setValueSubtitles: application guid should be passed in event data');
					return;
				}
				if (guid !== this.$store.getters['application/guid']) {
					return;
				}
				if (!main_core.Type.isArray(items)) {
					console.warn('ui.accessrights.v2: setValueSubtitles: items should be an array', event.data);
					return;
				}
				this.$store.dispatch('userGroups/setValueSubtitles', {
					items
				});
			}
		},
		template: `
		<Teleport v-if="searchContainerSelector" :to="searchContainerSelector">
			<div class="ui-access-rights-v2-search-container">
				<MemberSelector/>
				<SearchBox/>
			</div>
		</Teleport>
		<div ref="container" class='ui-access-rights-v2'>
			<GridSkeleton v-if="isProgress" />
			<template v-else>
				<Header :user-groups="userGroups"/>
				<Section
					v-for="[sectionCode, accessRightSection] in shownSections"
					:key="sectionCode"
					:code="accessRightSection.sectionCode"
					:is-expanded="accessRightSection.isExpanded"
					:title="accessRightSection.sectionTitle"
					:sub-title="accessRightSection.sectionSubTitle"
					:hint="accessRightSection.sectionHint"
					:icon="accessRightSection.sectionIcon"
					:rights="accessRightSection.rights"
					:action="accessRightSection.action"
					:is-read-only="accessRightSection.isReadOnly"
					:read-only-hint="accessRightSection.readOnlyHint"
					:user-groups="userGroups"
					ref="sections"
				/>
			</template>
		</div>
	`
	};

	class AnalyticsManager {
		#store;
		#data;
		#isEnabled;
		#isCancelAlreadyRegistered = false;
		constructor(store, analyticsData) {
			this.#store = store;
			this.#data = analyticsData;

			// check 2 out of 3 required fields
			// 'event' field is provided by AnalyticsManager
			this.#isEnabled = Object.hasOwn(this.#data, 'tool') && Object.hasOwn(this.#data, 'category');
		}
		onSaveSuccess() {
			if (!this.#isEnabled) {
				return;
			}
			const {
				createdRoles,
				editedRoles,
				deletedRoles
			} = this.#analyzeRoles();
			for (let i = 0; i < createdRoles; i++) {
				this.#registerRoleCreateEvent('success');
			}
			for (let i = 0; i < editedRoles; i++) {
				this.#registerRoleEditEvent('success');
			}
			for (let i = 0; i < deletedRoles; i++) {
				this.#registerRoleDeleteEvent('success');
			}
		}
		onSaveError(response) {
			if (!this.#isEnabled) {
				return;
			}
			const status = this.#getSaveErrorStatus(response);
			const {
				createdRoles,
				editedRoles,
				deletedRoles
			} = this.#analyzeRoles();
			for (let i = 0; i < createdRoles; i++) {
				this.#registerRoleCreateEvent(status);
			}
			for (let i = 0; i < editedRoles; i++) {
				this.#registerRoleEditEvent(status);
			}
			for (let i = 0; i < deletedRoles; i++) {
				this.#registerRoleDeleteEvent(status);
			}
		}
		onCancelChanges() {
			if (!this.#isEnabled) {
				return;
			}
			if (this.#isCancelAlreadyRegistered) {
				return;
			}
			ui_analytics.sendData({
				...this.#data,
				event: 'settings_cancel'
			});
			this.#isCancelAlreadyRegistered = true;
		}
		onCloseWithoutSave() {
			if (!this.#isEnabled) {
				return;
			}
			ui_analytics.sendData({
				...this.#data,
				event: 'settings_pop_cancel'
			});
		}
		#analyzeRoles() {
			const result = {
				createdRoles: 0,
				editedRoles: 0,
				deletedRoles: this.#store.state.userGroups.deleted.size
			};
			for (const userGroup of this.#store.state.userGroups.collection.values()) {
				if (userGroup.isNew) {
					result.createdRoles++;
				} else if (this.#isUserGroupEdited(userGroup)) {
					result.editedRoles++;
				}
			}
			return result;
		}
		#isUserGroupEdited(userGroup) {
			if (userGroup.isModified) {
				return true;
			}
			for (const value of userGroup.accessRights.values()) {
				if (value.isModified) {
					return true;
				}
			}
			return false;
		}
		#getSaveErrorStatus(response) {
			if (!main_core.Type.isArrayFilled(response?.errors)) {
				return 'error';
			}
			for (const error of response.errors) {
				if (main_core.Type.isStringFilled(error?.code)) {
					return `error_${main_core.Text.toCamelCase(error.code)}`;
				}
			}
			return 'error';
		}
		#registerRoleCreateEvent(status) {
			const data = {
				...this.#data,
				event: 'role_create',
				status
			};
			this.#appendRoleCountView(data);
			ui_analytics.sendData(data);
		}
		#registerRoleEditEvent(status) {
			const data = {
				...this.#data,
				event: 'role_edit',
				status
			};
			this.#appendRoleCountView(data);
			ui_analytics.sendData(data);
		}
		#registerRoleDeleteEvent(status) {
			const data = {
				...this.#data,
				event: 'role_delete',
				status
			};
			this.#appendRoleCountView(data);
			ui_analytics.sendData(data);
		}
		#appendRoleCountView(data) {
			this.#appendP(data, 'roleCountView', this.#store.getters['userGroups/shown'].size);
		}
		#appendP(data, name, value) {
			for (const pName of ['p1', 'p2', 'p3', 'p4', 'p5']) {
				if (!Object.hasOwn(data, pName)) {
					// eslint-disable-next-line no-param-reassign
					data[pName] = `${name}_${value}`;
					return;
				}
			}
		}
	}

	class AccessRightsModel extends ui_vue3_vuex.BuilderModel {
		#initialRights = new Map();
		getName() {
			return 'accessRights';
		}
		setInitialAccessRights(rights) {
			this.#initialRights = rights;
			return this;
		}
		clearStateKeepingView() {
			const view = this.#captureView();
			this.clearState();
			this.#restoreView(view);
		}
		#captureView() {
			const state = this.store.state[this.getNamespace()];
			const expandedSections = new Map();
			const expandedGroups = new Map();
			for (const section of state.collection.values()) {
				expandedSections.set(section.sectionCode, section.isExpanded);
				const sectionGroups = new Map();
				for (const item of section.rights.values()) {
					if (item.groupHead) {
						sectionGroups.set(item.id, Boolean(item.isGroupExpanded));
					}
				}
				expandedGroups.set(section.sectionCode, sectionGroups);
			}
			return {
				searchQuery: state.searchQuery,
				expandedSections,
				expandedGroups
			};
		}
		#restoreView(view) {
			const namespace = this.getNamespace();
			const state = this.store.state[namespace];
			if (view.searchQuery !== '') {
				this.store.dispatch(`${namespace}/search`, {
					query: view.searchQuery
				});
			}
			for (const section of state.collection.values()) {
				const sectionCode = section.sectionCode;
				const sectionGroups = view.expandedGroups.get(sectionCode);
				for (const item of section.rights.values()) {
					const wasGroupExpanded = sectionGroups?.get(item.id);
					if (item.groupHead && main_core.Type.isBoolean(wasGroupExpanded) && wasGroupExpanded !== Boolean(item.isGroupExpanded)) {
						this.store.commit(`${namespace}/toggleGroup`, {
							sectionCode,
							groupId: item.id
						});
					}
				}
				const wasSectionExpanded = view.expandedSections.get(sectionCode);
				if (main_core.Type.isBoolean(wasSectionExpanded)) {
					const mutation = wasSectionExpanded ? 'expandSection' : 'collapseSection';
					this.store.commit(`${namespace}/${mutation}`, {
						sectionCode
					});
				}
			}
		}
		getState() {
			return {
				collection: main_core.Runtime.clone(this.#initialRights),
				searchQuery: '',
				deleted: new Set()
			};
		}
		getElementState(params = {}) {
			throw new Error('Cant create AccessRightSection. You are doing something wrong');
		}

		// eslint-disable-next-line max-lines-per-function
		getGetters() {
			return {
				shown: state => {
					const result = new Map();
					for (const [sectionCode, section] of state.collection) {
						if (section.isShown) {
							result.set(sectionCode, section);
						}
					}
					return result;
				},
				isMinValueSetForAny: (state, getters) => {
					for (const section of state.collection.values()) {
						for (const item of section.rights.values()) {
							const isSet = getters.isMinValueSet(section.sectionCode, item.id);
							if (isSet) {
								return true;
							}
						}
					}
					return false;
				},
				isMinValueSet: state => (sectionCode, rightId) => {
					const item = state.collection.get(sectionCode)?.rights.get(rightId);
					if (!item) {
						console.warn('ui.accessrights.v2: attempt to check if min value set for unknown right', {
							sectionCode,
							rightId
						});
						return false;
					}
					return !main_core.Type.isNil(item.minValue);
				},
				isMaxValueSetForAny: (state, getters) => {
					for (const section of state.collection.values()) {
						for (const item of section.rights.values()) {
							const isSet = getters.isMaxValueSet(section.sectionCode, item.id);
							if (isSet) {
								return true;
							}
						}
					}
					return false;
				},
				isMaxValueSet: state => (sectionCode, rightId) => {
					const item = state.collection.get(sectionCode)?.rights.get(rightId);
					if (!item) {
						console.warn('ui.accessrights.v2: attempt to check if max value set for unknown right', {
							sectionCode,
							rightId
						});
						return false;
					}
					return !main_core.Type.isNil(item.maxValue);
				},
				getEmptyValue: state => (sectionCode, valueId) => {
					const item = state.collection.get(sectionCode)?.rights.get(valueId);
					if (!item) {
						return new Set();
					}
					return ServiceLocator.getValueTypeByRight(item)?.getEmptyValue(item) ?? new Set();
				},
				getNothingSelectedValue: (state, getters) => (sectionCode, valueId) => {
					const item = state.collection.get(sectionCode)?.rights.get(valueId);
					return item?.nothingSelectedValue ?? getters.getEmptyValue(sectionCode, valueId);
				},
				getSelectedVariablesAlias: state => (sectionCode, valueId, values) => {
					const item = state.collection.get(sectionCode)?.rights.get(valueId);
					if (!item) {
						return null;
					}
					const key = compileAliasKey(values, item.selectedVariablesAliasesSeparator);
					return item.selectedVariablesAliases.get(key);
				},
				isModified: state => {
					if (state.deleted.size > 0) {
						return true;
					}
					for (const section of state.collection.values()) {
						for (const rightItem of section.rights.values()) {
							if (rightItem.isNew || rightItem.isModified) {
								return true;
							}
						}
					}
					return false;
				},
				getRightLock: state => (sectionCode, rightId) => {
					const item = state.collection.get(sectionCode)?.rights.get(rightId);
					if (!item?.isLocked) {
						return {
							isLocked: false,
							hint: null
						};
					}
					return {
						isLocked: true,
						hint: item.lockHint
					};
				},
				isSectionReadOnly: state => sectionCode => {
					return state.collection.get(sectionCode)?.isReadOnly === true;
				},
				getAccessRightItemById: state => (sectionCode, rightId) => {
					const item = state.collection.get(sectionCode)?.rights.get(rightId);
					if (!item) {
						return null;
					}
					return item;
				}
			};
		}
		getActions() {
			return {
				toggleSection: (store, {
					sectionCode
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Attempt to toggle section that dont exists', {
							sectionCode
						});
						return;
					}
					store.commit('toggleSection', {
						sectionCode
					});
				},
				expandAllSections: store => {
					for (const sectionCode of store.state.collection.keys()) {
						store.commit('expandSection', {
							sectionCode
						});
					}
				},
				collapseAllSections: store => {
					for (const sectionCode of store.state.collection.keys()) {
						store.commit('collapseSection', {
							sectionCode
						});
					}
				},
				toggleGroup: (store, {
					sectionCode,
					groupId
				}) => {
					const item = store.state.collection.get(sectionCode)?.rights.get(groupId);
					if (!item) {
						console.warn('ui.accessrights.v2: Attempt to toggle group that dont exists', {
							groupId
						});
						return;
					}
					if (!item.groupHead) {
						console.warn('ui.accessrights.v2: Attempt to toggle group that is not group head', {
							groupId
						});
						return;
					}
					store.commit('toggleGroup', {
						sectionCode,
						groupId
					});
				},
				search: (store, payload) => {
					this.#searchAction(store, payload);
				},
				addRight: (store, {
					sectionCode,
					right
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Adding right to section that doesn`t exists', {
							sectionCode
						});
						return;
					}
					if (store.getters.isSectionReadOnly(sectionCode)) {
						console.warn('ui.accessrights.v2: Attempt to add right to read only section', {
							sectionCode
						});
						return;
					}
					const section = store.state.collection.get(sectionCode);
					if (section) {
						const internalRight = new AccessRightsInternalizer().internalizeExternalItem(right);
						store.commit('expandSection', {
							sectionCode
						});
						store.commit('addRight', {
							sectionCode,
							right: internalRight
						});
					}
				},
				updateRightTitle: (store, {
					sectionCode,
					rightId,
					rightTitle
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Updating right in section that doesn`t exists', {
							sectionCode
						});
						return;
					}
					const section = store.state.collection.get(sectionCode);
					if (!section.rights.has(rightId)) {
						console.warn('ui.accessrights.v2: Updating right that doesn`t exists', {
							rightId
						});
						return;
					}
					store.commit('expandSection', {
						sectionCode
					});
					store.commit('setRightTitle', {
						sectionCode,
						rightId,
						title: rightTitle
					});
				},
				addValueMarkerTitles: (store, {
					sectionCode,
					rightId,
					titles
				}) => {
					const right = store.state.collection.get(sectionCode)?.rights.get(rightId);
					if (!right?.valueMarker) {
						console.warn('ui.accessrights.v2: Adding value titles to a right without a value marker', {
							rightId
						});
						return;
					}
					store.commit('addValueMarkerTitles', {
						sectionCode,
						rightId,
						titles
					});
				},
				updateRightSubtitle: (store, {
					sectionCode,
					rightId,
					rightSubtitle
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Updating right in section that doesn`t exists', {
							sectionCode
						});
						return;
					}
					const section = store.state.collection.get(sectionCode);
					if (!section.rights.has(rightId)) {
						console.warn('ui.accessrights.v2: Updating right that doesn`t exists', {
							rightId
						});
						return;
					}
					store.commit('expandSection', {
						sectionCode
					});
					store.commit('setRightSubtitle', {
						sectionCode,
						rightId,
						subtitle: rightSubtitle
					});
				},
				deleteRight: (store, {
					sectionCode,
					rightId
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Deleting right in section that doesn`t exists', {
							sectionCode
						});
						return;
					}
					if (store.getters.isSectionReadOnly(sectionCode)) {
						console.warn('ui.accessrights.v2: Attempt to delete right of read only section', {
							sectionCode
						});
						return;
					}
					const section = store.state.collection.get(sectionCode);
					if (!section.rights.has(rightId)) {
						console.warn('ui.accessrights.v2: Deleting right that doesn`t exists', {
							rightId
						});
						return;
					}
					store.commit('expandSection', {
						sectionCode
					});
					store.commit('deleteRight', {
						sectionCode,
						rightId
					});
				},
				setGroupRows: (store, payload) => {
					this.#setGroupRowsAction(store, payload);
				},
				markRightAsModified: (store, {
					sectionCode,
					rightId,
					isModified
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Updating right in section that doesn`t exists', {
							sectionCode
						});
						return;
					}
					const section = store.state.collection.get(sectionCode);
					if (!section.rights.has(rightId)) {
						console.warn('ui.accessrights.v2: Updating right that doesn`t exists', {
							rightId
						});
						return;
					}
					store.commit('expandSection', {
						sectionCode
					});
					store.commit('markRightAsModified', {
						sectionCode,
						rightId,
						isModified
					});
				},
				mergeRightVariables: (store, {
					sectionCode,
					rightId,
					variables
				}) => {
					if (!store.state.collection.has(sectionCode)) {
						console.warn('ui.accessrights.v2: Merging variables into section that doesn`t exists', {
							sectionCode
						});
						return;
					}
					const section = store.state.collection.get(sectionCode);
					if (!section.rights.has(rightId)) {
						console.warn('ui.accessrights.v2: Merging variables into right that doesn`t exists', {
							rightId
						});
						return;
					}

					// a right that came without the `variables` option has no dictionary to merge into
					if (section.rights.get(rightId).variables === null) {
						console.warn('ui.accessrights.v2: Merging variables into right without variables', {
							sectionCode,
							rightId
						});
						return;
					}
					store.commit('mergeRightVariables', {
						sectionCode,
						rightId,
						variables
					});
				}
			};
		}
		#setGroupRowsAction(store, {
			sectionCode,
			groupId,
			rows,
			valuesFrom
		}) {
			const section = store.state.collection.get(sectionCode);
			const head = section?.rights.get(groupId);
			if (!head || head.group) {
				console.warn('ui.accessrights.v2: Setting rows of a group that doesn`t exists', {
					sectionCode,
					groupId
				});
				return;
			}
			const previousRowIds = new Set();
			for (const item of section.rights.values()) {
				if (item.group === groupId && item.id !== groupId) {
					previousRowIds.add(item.id);
				}
			}
			const internalizer = new AccessRightsInternalizer();
			const items = [];
			const rowIds = new Set();
			for (const row of rows) {
				const item = internalizer.internalizeExternalItem(row);
				const isTakenElsewhere = item.id === groupId || section.rights.has(item.id) && !previousRowIds.has(item.id);
				if (isTakenElsewhere || rowIds.has(item.id)) {
					console.warn('ui.accessrights.v2: Skipping a group row with an id taken by another row', row);
					continue;
				}
				item.group = groupId;
				item.groupHead = false;
				this.#keepValueMarkerTitles(item, [previousRowIds.has(item.id) ? section.rights.get(item.id) : null, section.rights.get(String(valuesFrom?.[item.id] ?? ''))]);
				items.push(item);
				rowIds.add(item.id);
			}
			store.commit('setGroupRows', {
				sectionCode,
				groupId,
				items
			});
			const newRowsValuesFrom = new Map();
			for (const [rowId, sourceRightId] of Object.entries(valuesFrom ?? {})) {
				if (rowIds.has(rowId) && !previousRowIds.has(rowId)) {
					newRowsValuesFrom.set(rowId, String(sourceRightId));
				}
			}
			if (newRowsValuesFrom.size > 0) {
				void store.dispatch('userGroups/copyRowValues', {
					sectionCode,
					valuesFrom: newRowsValuesFrom
				}, {
					root: true
				});
			}

			// the values of removed rows go only after the copy: a removed row may be the source of a new one
			for (const rowId of previousRowIds) {
				if (!rowIds.has(rowId)) {
					// the host rebuilds the rows from its own data: a removed row is not a deleted right to save
					void store.dispatch('userGroups/deleteRight', {
						rightId: rowId
					}, {
						root: true
					});
				}
			}
			if (store.state.searchQuery !== '') {
				this.#searchAction(store, {
					query: store.state.searchQuery
				});
			}
		}

		/**
		 * A row the host builds anew knows no titles the host has added to the marker since the load: the row it replaces
		 * and the row its values come from still know them. The titles of the new row win.
		 */
		#keepValueMarkerTitles(item, sources) {
			if (!item.valueMarker) {
				return;
			}
			const titles = {};
			for (const source of sources) {
				Object.assign(titles, source?.valueMarker?.valueTitles ?? {});
			}
			item.valueMarker.valueTitles = {
				...titles,
				...item.valueMarker.valueTitles
			};
		}
		#searchAction(store, {
			query
		}) {
			if (!main_core.Type.isString(query)) {
				console.warn('ui.accessrights.v2: attempt to search with non-string search query');
				return;
			}
			store.commit('setSearchQuery', {
				query
			});
			if (query === '') {
				store.commit('showAll');
				return;
			}
			store.commit('hideAll');
			const lowerQuery = query.toLowerCase();
			for (const section of store.state.collection.values()) {
				if (section.sectionTitle.toLowerCase().includes(lowerQuery) || section.sectionSubTitle?.toLowerCase().includes(lowerQuery)) {
					store.commit('showSection', {
						sectionCode: section.sectionCode
					});
					continue;
				}
				for (const item of section.rights.values()) {
					if (!item.title.toLowerCase().includes(lowerQuery)) {
						continue;
					}
					if (item.groupHead) {
						store.commit('showGroup', {
							sectionCode: section.sectionCode,
							groupId: item.id
						});
					} else {
						store.commit('showItem', {
							sectionCode: section.sectionCode,
							itemId: item.id
						});
						if (item.group) {
							store.commit('expandGroup', {
								sectionCode: section.sectionCode,
								groupId: item.group
							});
						}
					}
				}
			}
		}
		#createVariable(id, title, entityId) {
			return {
				id,
				title,
				entityId,
				supertitle: null,
				avatar: null,
				avatarOptions: null,
				conflictsWith: null,
				requires: null,
				dependant: null,
				secondary: null,
				hint: null
			};
		}

		// eslint-disable-next-line max-lines-per-function
		getMutations() {
			return {
				addRight: (state, {
					sectionCode,
					right
				}) => {
					const section = state.collection.get(sectionCode);
					section.rights.set(right.id, right);
				},
				setGroupRows: (state, {
					sectionCode,
					groupId,
					items
				}) => {
					const section = state.collection.get(sectionCode);
					const head = section.rights.get(groupId);
					head.groupHead = items.length > 0;
					if (head.groupHead && !main_core.Type.isBoolean(head.isGroupExpanded)) {
						head.isGroupExpanded = false;
					}
					const rights = new Map();
					for (const [rightId, item] of section.rights) {
						if (item.group === groupId && rightId !== groupId) {
							continue;
						}
						rights.set(rightId, item);
						if (rightId !== groupId) {
							continue;
						}
						for (const newItem of items) {
							const existingItem = section.rights.get(newItem.id);
							// an existing row keeps its object: the cells inject it and keep the view state on it
							const row = existingItem ? Object.assign(existingItem, newItem) : newItem;
							row.isGroupExpanded = head.isGroupExpanded;
							row.isShown = head.isShown;
							rights.set(row.id, row);
						}
					}
					section.rights = rights;
				},
				addValueMarkerTitles: (state, {
					sectionCode,
					rightId,
					titles
				}) => {
					const marker = state.collection.get(sectionCode).rights.get(rightId).valueMarker;
					marker.valueTitles = {
						...marker.valueTitles,
						...titles
					};
				},
				setRightTitle: (state, {
					sectionCode,
					rightId,
					title
				}) => {
					const section = state.collection.get(sectionCode);
					section.rights.get(rightId).title = title;
				},
				setRightSubtitle: (state, {
					sectionCode,
					rightId,
					subtitle
				}) => {
					const section = state.collection.get(sectionCode);
					section.rights.get(rightId).subtitle = subtitle;
				},
				deleteRight: (state, {
					sectionCode,
					rightId
				}) => {
					const section = state.collection.get(sectionCode);
					section.rights.delete(rightId);
					state.deleted.add(rightId);
				},
				markRightAsModified: (state, {
					sectionCode,
					rightId,
					isModified
				}) => {
					const section = state.collection.get(sectionCode);
					section.rights.get(rightId).isModified = isModified;
				},
				mergeRightVariables: (state, {
					sectionCode,
					rightId,
					variables
				}) => {
					const right = state.collection.get(sectionCode).rights.get(rightId);
					const entityId = right.variablesSource?.itemEntityId ?? null;
					for (const item of variables) {
						const id = String(item.id);

						// 'all' is a mode of the right, not one of its variables
						if (id === right.allSelectedCode) {
							continue;
						}
						const knownVariable = right.variables.get(id);
						if (knownVariable) {
							knownVariable.title = String(item.title);
						} else {
							right.variables.set(id, this.#createVariable(id, String(item.title), entityId));
						}
					}
				},
				toggleSection: (state, {
					sectionCode
				}) => {
					const section = state.collection.get(sectionCode);
					section.isExpanded = !section.isExpanded;
				},
				expandSection: (state, {
					sectionCode
				}) => {
					const section = state.collection.get(sectionCode);
					section.isExpanded = true;
				},
				collapseSection: (state, {
					sectionCode
				}) => {
					const section = state.collection.get(sectionCode);
					section.isExpanded = false;
				},
				toggleGroup: (state, {
					sectionCode,
					groupId
				}) => {
					const section = state.collection.get(sectionCode);
					for (const item of section.rights.values()) {
						if (item.id === groupId && item.groupHead || item.group === groupId) {
							item.isGroupExpanded = !item.isGroupExpanded;
						}
					}
				},
				expandGroup: (state, {
					sectionCode,
					groupId
				}) => {
					const section = state.collection.get(sectionCode);
					section.isExpanded = true;
					for (const item of section.rights.values()) {
						if (item.id === groupId && item.groupHead || item.group === groupId) {
							item.isGroupExpanded = true;
						}
					}
				},
				showItem: (state, {
					sectionCode,
					itemId
				}) => {
					const section = state.collection.get(sectionCode);
					section.isShown = true;
					const item = section.rights.get(itemId);
					item.isShown = true;
					if (item.group) {
						section.rights.get(item.group).isShown = true;
					}
				},
				showGroup: (state, {
					sectionCode,
					groupId
				}) => {
					const section = state.collection.get(sectionCode);
					section.isShown = true;
					for (const item of section.rights.values()) {
						if (item.id === groupId && item.groupHead || item.group === groupId) {
							item.isShown = true;
						}
					}
				},
				showSection: (state, {
					sectionCode
				}) => {
					const section = state.collection.get(sectionCode);
					section.isShown = true;
					for (const item of section.rights.values()) {
						item.isShown = true;
					}
				},
				showAll: state => {
					for (const section of state.collection.values()) {
						section.isShown = true;
						for (const item of section.rights.values()) {
							item.isShown = true;
						}
					}
				},
				hideAll: state => {
					for (const section of state.collection.values()) {
						section.isShown = false;
						for (const item of section.rights.values()) {
							item.isShown = false;
						}
					}
				},
				setSearchQuery: (state, {
					query
				}) => {
					// eslint-disable-next-line no-param-reassign
					state.searchQuery = String(query);
				}
			};
		}
	}

	const ACTION_SAVE = 'save';
	const MODE = 'ajax';
	const BODY_TYPE = 'data';
	class ApplicationModel extends ui_vue3_vuex.BuilderModel {
		#guid;
		#options;
		getName() {
			return 'application';
		}
		setOptions(options) {
			this.#options = options;
			return this;
		}
		setGuid(guid) {
			this.#guid = guid;
			return this;
		}
		getState() {
			return {
				options: this.#options,
				guid: this.#guid,
				isProgress: false
			};
		}
		getGetters() {
			return {
				isMaxVisibleUserGroupsSet: state => {
					return state.options.maxVisibleUserGroups > 0;
				},
				isModified: (state, getters, rootState, rootGetters) => {
					return rootGetters['userGroups/isModified'] || rootGetters['accessRights/isModified'];
				},
				guid: state => {
					return state.guid;
				},
				additionalMembersParams: state => {
					return state.options.additionalMembersParams;
				},
				isUserGroupManagementDisabled: state => {
					return state.options.isUserGroupManagementDisabled === true;
				}
			};
		}
		getMutations() {
			return {
				setProgress: (state, isProgress) => {
					// eslint-disable-next-line no-param-reassign
					state.isProgress = Boolean(isProgress);
				}
			};
		}
	}

	function createStore(options, userGroups, accessRights, appGuid, userGroupsOption) {
		const sortConfig = userGroupsOption.sortConfig ?? {};
		const selectedMember = userGroupsOption.selectedMember ?? {};
		const userGroupsModel = UserGroupsModel.create().setInitialUserGroups(userGroups).setSortConfig(sortConfig).setSelectedMember(selectedMember);
		const accessRightsModel = AccessRightsModel.create().setInitialAccessRights(accessRights);
		const {
			store
		} = ui_vue3_vuex.Builder.init().addModel(ApplicationModel.create().setOptions(options).setGuid(appGuid)).addModel(accessRightsModel).addModel(userGroupsModel).syncBuild();
		return {
			store,
			resetState: () => {
				userGroupsModel.clearState();
				accessRightsModel.clearStateKeepingView();
				main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:onResetState', {
					guid: appGuid
				});
			},
			userGroupsModel,
			accessRightsModel
		};
	}

	class AccessRightsExporter {
		transform(source, appGuid) {
			const result = [];
			for (const accessRightSection of source.values()) {
				for (const accessRight of accessRightSection.rights.values()) {
					const data = {
						id: accessRight.id,
						name: accessRight.title,
						additionalRightData: {}
					};
					const eventResults = main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:additionalRightData', {
						guid: appGuid,
						right: accessRight
					});
					for (const eventResult of eventResults) {
						data.additionalRightData = {
							...data.additionalRightData,
							...eventResult.getData()?.additionalRightData
						};
					}
					result.push(data);
				}
			}
			return result;
		}
	}

	/**
	 * @abstract
	 */
	class BaseUserGroupsExporter {
		transform(source) {
			const result = [];
			for (const userGroup of source.values()) {
				result.push({
					id: userGroup.id.startsWith(NEW_USER_GROUP_ID_PREFIX) ? '0' : userGroup.id,
					title: userGroup.title,
					accessCodes: this.#transformAccessCodes(userGroup.members),
					accessRights: this.#transformAccessRightValues(userGroup)
				});
			}
			return result;
		}
		#transformAccessCodes(members) {
			const result = {};
			for (const [accessCode, member] of members) {
				result[accessCode] = member.type;
			}
			return result;
		}
		#transformAccessRightValues(userGroup) {
			const result = [];
			for (const accessRightValue of userGroup.accessRights.values()) {
				if (!this.shouldBeIncludedInExport(userGroup, accessRightValue)) {
					continue;
				}
				for (const singleValue of accessRightValue.values) {
					result.push({
						id: accessRightValue.id,
						value: singleValue
					});
				}
			}
			return result;
		}

		/**
		 * @abstract
		 * @protected
		 */
		shouldBeIncludedInExport(userGroup, accessRightValue) {
			throw new Error('Not implemented');
		}
	}

	class AllUserGroupsExporter extends BaseUserGroupsExporter {
		shouldBeIncludedInExport(userGroup, accessRightValue) {
			return true;
		}
	}

	class OnlyChangedUserGroupsExporter extends BaseUserGroupsExporter {
		shouldBeIncludedInExport(userGroup, accessRightValue) {
			return userGroup.isNew || accessRightValue.isModified;
		}
	}

	class ApplicationInternalizer {
		// noinspection OverlyComplexFunctionJS
		transform(externalSource) {
			// freeze tells vue that we don't need reactivity on this state
			// and prevents accidental modification as well
			return this.#deepFreeze({
				component: String(externalSource.component),
				actionSave: main_core.Type.isStringFilled(externalSource.actionSave) ? externalSource.actionSave : ACTION_SAVE,
				mode: main_core.Type.isStringFilled(externalSource.mode) ? externalSource.mode : MODE,
				bodyType: main_core.Type.isStringFilled(externalSource.bodyType) ? externalSource.bodyType : BODY_TYPE,
				additionalSaveParams: main_core.Type.isPlainObject(externalSource.additionalSaveParams) ? externalSource.additionalSaveParams : [],
				isSaveOnlyChangedRights: main_core.Type.isBoolean(externalSource.isSaveOnlyChangedRights) ? externalSource.isSaveOnlyChangedRights : false,
				maxVisibleUserGroups: main_core.Type.isInteger(externalSource.maxVisibleUserGroups) ? externalSource.maxVisibleUserGroups : null,
				searchContainerSelector: main_core.Type.isStringFilled(externalSource.searchContainerSelector) ? externalSource.searchContainerSelector : null,
				additionalMembersParams: main_core.Type.isPlainObject(externalSource.additionalMembersParams) ? {
					addUserGroupsProviderTab: Boolean(externalSource.additionalMembersParams?.addUserGroupsProviderTab ?? false),
					addProjectsProviderTab: Boolean(externalSource.additionalMembersParams?.addProjectsProviderTab ?? true),
					addStructureTeamsProviderTab: Boolean(externalSource.additionalMembersParams?.addStructureTeamsProviderTab ?? false),
					useStructureDepartmentsProviderTab: Boolean(externalSource.additionalMembersParams?.useStructureDepartmentsProviderTab ?? false),
					addStructureRolesProviderTab: Boolean(externalSource.additionalMembersParams?.addStructureRolesProviderTab ?? false)
				} : {
					addUserGroupsProviderTab: false,
					addProjectsProviderTab: true,
					addStructureTeamsProviderTab: false,
					useStructureDepartmentsProviderTab: false,
					addStructureRolesProviderTab: false
				},
				userSortConfigName: String(externalSource.userSortConfigName ?? externalSource.component),
				isSaveAccessRightsList: main_core.Type.isBoolean(externalSource.isSaveAccessRightsList) ? externalSource.isSaveAccessRightsList : false,
				moduleId: main_core.Type.isString(externalSource.moduleId) ? externalSource.moduleId : '',
				isUserGroupManagementDisabled: main_core.Type.isBoolean(externalSource.isUserGroupManagementDisabled) ? externalSource.isUserGroupManagementDisabled : false
			});
		}
		#deepFreeze(target) {
			if (main_core.Type.isObject(target)) {
				Object.values(target).forEach(value => {
					this.#deepFreeze(value);
				});
				return Object.freeze(target);
			}
			return target;
		}
	}

	class UserGroupsInternalizer {
		#maxVisibleUserGroups = null;
		constructor(maxVisibleUserGroups) {
			if (main_core.Type.isInteger(maxVisibleUserGroups)) {
				this.#maxVisibleUserGroups = maxVisibleUserGroups;
			}
		}
		transform(externalSource) {
			const result = new Map();
			for (const externalGroup of externalSource) {
				const internalGroup = this.#internalizeExternalGroup(externalGroup);
				result.set(internalGroup.id, internalGroup);
			}
			return result;
		}
		#internalizeExternalGroup(externalGroup) {
			const internalizedGroup = {
				id: String(externalGroup.id),
				isNew: false,
				isModified: false,
				title: String(externalGroup.title),
				accessRights: new Map(),
				members: new Map(),
				isReadOnly: main_core.Type.isBoolean(externalGroup.isReadOnly) ? externalGroup.isReadOnly : false
			};
			for (const externalValue of externalGroup.accessRights) {
				const internalizedValue = this.#internalizeExternalAccessRightsValue(externalValue);
				if (internalizedGroup.accessRights.has(internalizedValue.id)) {
					for (const previousValue of internalizedGroup.accessRights.get(internalizedValue.id).values) {
						internalizedValue.values.add(previousValue);
					}
				}
				internalizedGroup.accessRights.set(internalizedValue.id, internalizedValue);
			}
			for (const [accessCode, externalMember] of Object.entries(externalGroup.members)) {
				const internalizedAccessCode = this.#internalizeExternalAccessCode(accessCode);
				internalizedGroup.members.set(internalizedAccessCode, this.#internalizeExternalMember(externalMember));
			}
			return internalizedGroup;
		}
		#internalizeExternalAccessRightsValue(externalAccessRightsValue) {
			const valueId = String(externalAccessRightsValue.id);
			const internalized = {
				id: valueId,
				isModified: false
			};
			const values = main_core.Type.isArray(externalAccessRightsValue.value) ? externalAccessRightsValue.value : [externalAccessRightsValue.value];
			internalized.values = new Set(values.map(x => String(x)));
			return internalized;
		}
		#internalizeExternalAccessCode(accessCode) {
			let stringAccessCode = String(accessCode);
			if (/^IU(\d+)$/.test(stringAccessCode)) {
				// `IU` and `U` are basically the same in this extension. differentiation between them is not supported
				// for data consistency, force `U`
				stringAccessCode = stringAccessCode.replace('IU', 'U');
			}
			return stringAccessCode;
		}
		#internalizeExternalMember(externalMember) {
			return {
				id: String(externalMember.id),
				type: main_core.Type.isStringFilled(externalMember.type) ? externalMember.type : null,
				name: main_core.Type.isStringFilled(externalMember.name) ? externalMember.name : null,
				avatar: main_core.Type.isStringFilled(externalMember.avatar) ? externalMember.avatar : null
			};
		}
	}

	class ShownUserGroupsCopier {
		#srcUserGroups;
		#maxVisibleUserGroups = null;
		#sortConfig;
		constructor(srcUserGroups, maxVisibleUserGroups, sortConfig) {
			this.#srcUserGroups = srcUserGroups;
			if (main_core.Type.isInteger(maxVisibleUserGroups)) {
				this.#maxVisibleUserGroups = maxVisibleUserGroups;
			}
			this.#sortConfig = sortConfig;
		}

		/**
		 * WARNING! Mutates `externalSource`. Src is not copied for perf reasons, since we don't need it functionally
		 */
		transform(externalSource) {
			for (const [userGroupId, userGroup] of externalSource) {
				const srcUserGroup = this.#srcUserGroups.get(userGroupId);
				if (!srcUserGroup) {
					// likely it's a just created user group
					this.#addUserGroupInSortConfig(userGroup);
				}
			}
			return externalSource;
		}
		#addUserGroupInSortConfig(userGroup) {
			const updateUserSortConfig = userId => {
				if (!this.#sortConfig[userId]) {
					return;
				}
				const values = Object.values(this.#sortConfig[userId]);
				const maxSortValue = values.length > 0 ? Math.max(...values) : 0;
				this.#sortConfig[userId][userGroup.id] = maxSortValue + 1;
			};
			for (const [memberId] of userGroup.members) {
				updateUserSortConfig(memberId);
			}
			updateUserSortConfig(SELECTED_ALL_USER_ID);
		}
		getSortConfig() {
			return this.#sortConfig;
		}
	}

	/**
	 * @memberOf BX.UI.AccessRights.V2
	 */
	class App {
		#options = {};
		#renderTo;
		#buttonPanel;
		#guid;
		#isUserConfirmedClose = false;
		#handleSliderClose;
		#app;
		#rootComponent;
		#store;
		#resetState;
		#unwatch;
		#userGroupsModel;
		#accessRightsModel;
		#analyticsManager;
		#selectedMember;
		#sortConfigForAllUserGroups;
		#confirmationPopup = null;
		#isDestroyed = false;
		constructor(options) {
			this.#options = options || {};
			this.#renderTo = this.#getRenderTo();
			this.#buttonPanel = BX.UI.ButtonPanel || null;
			this.#sortConfigForAllUserGroups = options.sortConfigForAllUserGroups;
			this.#selectedMember = options.selectedMember;
			this.#options.userSortConfigName = options.userSortConfigName ?? options.component;
			this.#guid = main_core.Text.getRandom(16);
			this.#bindEvents();
		}
		#getRenderTo() {
			if (main_core.Type.isElementNode(this.#options.renderTo)) {
				return this.#options.renderTo;
			}
			return document.getElementById(this.#options.renderToContainerId);
		}
		#bindEvents() {
			this.#handleSliderClose = event => {
				const [sliderEvent] = event.getData();
				const isSliderBelongsToThisApp = BX.SidePanel?.Instance?.getSliderByWindow(window) === sliderEvent?.getSlider();
				if (!isSliderBelongsToThisApp) {
					return;
				}
				this.#confirmBeforeClosingModifiedSlider(sliderEvent);
			};
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onClose', this.#handleSliderClose);
		}
		#unbindEvents() {
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onClose', this.#handleSliderClose);
			this.#handleSliderClose = null;
		}
		fireEventReset() {
			const box = ui_dialogs_messagebox.MessageBox.create({
				message: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_MODIFIED_CANCEL_WARNING'),
				modal: true,
				buttons: [new ui_buttons.Button({
					color: ui_buttons.ButtonColor.PRIMARY,
					size: ui_buttons.ButtonSize.SMALL,
					text: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_MODIFIED_CANCEL_YES_CANCEL'),
					onclick: () => {
						this.#analyticsManager.onCancelChanges();
						this.#resetState();
						box.close();
					},
					useAirDesign: true
				}), new ui_buttons.Button({
					color: ui_buttons.ButtonColor.LINK,
					size: ui_buttons.ButtonSize.SMALL,
					text: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_MODIFIED_CANCEL_NO_CANCEL'),
					onclick: () => {
						box.close();
					},
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.OUTLINE
				})],
				useAirDesign: true
			});
			box.show();
		}
		#tryShowFeaturePromoter(response) {
			if (!main_core.Type.isArrayFilled(response?.errors)) {
				return false;
			}
			for (const error of response.errors) {
				if (main_core.Type.isStringFilled(error?.customData?.sliderCode)) {
					main_core.Runtime.loadExtension('ui.info-helper').then(({
						FeaturePromotersRegistry
					}) => {
						/** @see BX.UI.FeaturePromotersRegistry */
						FeaturePromotersRegistry.getPromoter({
							code: error.customData.sliderCode
						}).show();
					}).catch(loadError => {
						console.error('ui.accessrights.v2: could not load ui.info-helper', loadError);
					});
					return true;
				}
			}
			return false;
		}
		#showNotification(title) {
			BX.UI.Notification.Center.notify({
				content: title,
				position: 'top-right',
				autoHideDelay: 3000
			});
		}
		sendActionRequest() {
			return new Promise((resolve, reject) => {
				if (this.#store.state.application.isProgress || !this.#store.getters['application/isModified']) {
					resolve();
					return;
				}
				this.#store.commit('application/setProgress', true);
				this.#runSaveAjaxRequest().then(({
					userGroups,
					accessRights,
					sortConfig
				}) => {
					this.#analyticsManager.onSaveSuccess();
					this.#userGroupsModel.setInitialUserGroups(userGroups).setSortConfig(sortConfig).setSelectedMember(this.getSelectedMember());
					if (accessRights) {
						this.#accessRightsModel.setInitialAccessRights(accessRights);
					}
					const guid = this.#guid;
					main_core_events.EventEmitter.emit('BX.UI.AccessRights.V2:afterSave', {
						userGroups,
						accessRights,
						guid
					});

					// reset modification flags and stuff
					this.#resetState();
					this.#saveUserSortConfig(sortConfig[SELECTED_ALL_USER_ID]);
					this.#showNotification(main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_SETTINGS_HAVE_BEEN_SAVED'));
				}).catch(response => {
					this.#analyticsManager.onSaveError(response);
					console.warn('ui.accessrights.v2: error during save', response);
					if (this.#options.isSaveErrorHandled?.(response)) {
						reject(response);
						return;
					}
					if (this.#tryShowFeaturePromoter(response)) {
						reject(response);
						return;
					}
					this.#showNotification(response?.errors?.[0]?.message || 'Something went wrong');
					main_core_events.EventEmitter.emit('ui:accessRights:v2:onSaveError', {
						response
					});
					reject(response);
				}).finally(() => {
					const waitContainer = this.#buttonPanel?.getContainer().querySelector('.ui-btn-wait');
					main_core.Dom.removeClass(waitContainer, 'ui-btn-wait');
					this.#store.commit('application/setProgress', false);
					resolve();
				});
			});
		}
		#saveUserSortConfig(userSortConfig) {
			if (!main_core.Type.isObject(userSortConfig)) {
				return;
			}
			const userGroups = this.#store.state.userGroups.collection;
			const validUserSortConfig = {};
			for (const [groupId, sortValue] of Object.entries(userSortConfig)) {
				if (userGroups.has(groupId)) {
					validUserSortConfig[groupId] = sortValue;
				}
			}
			this.#sortConfigForAllUserGroups = validUserSortConfig;
			return saveSortConfigForAllUserGroups(this.#options.userSortConfigName, this.#sortConfigForAllUserGroups);
		}
		#runSaveAjaxRequest() {
			const internalUserGroups = this.#store.state.userGroups.collection;
			let userGroups = null;
			if (this.#store.state.application.options.isSaveOnlyChangedRights) {
				userGroups = new OnlyChangedUserGroupsExporter().transform(internalUserGroups);
			} else {
				userGroups = new AllUserGroupsExporter().transform(internalUserGroups);
			}
			const bodyType = this.#store.state.application.options.bodyType;
			let accessRights = null;
			let deletedAccessRights = null;
			if (this.#store.state.application.options.isSaveAccessRightsList) {
				accessRights = new AccessRightsExporter().transform(this.#store.state.accessRights.collection, this.#guid);
				deletedAccessRights = [...this.#store.state.accessRights.deleted.values()];
			}

			// wrap ajax in native promise
			return new Promise((resolve, reject) => {
				main_core.ajax.runComponentAction(this.#store.state.application.options.component, this.#store.state.application.options.actionSave, {
					mode: this.#store.state.application.options.mode,
					[bodyType]: {
						userGroups,
						deletedUserGroups: [...this.#store.state.userGroups.deleted.values()],
						parameters: this.#store.state.application.options.additionalSaveParams,
						accessRights,
						deletedAccessRights
					}
				}).then(response => {
					const maxVisibleUserGroups = this.#store.state.application.options.maxVisibleUserGroups;
					const sortConfig = this.#store.state.userGroups.sortConfig;
					const newUserGroups = new UserGroupsInternalizer(maxVisibleUserGroups).transform(response.data.USER_GROUPS);
					const transformer = new ShownUserGroupsCopier(internalUserGroups, maxVisibleUserGroups, sortConfig);
					transformer.transform(newUserGroups);
					const newSortConfig = transformer.getSortConfig();
					let newAccessRights = null;
					if (response.data.ACCESS_RIGHTS) {
						newAccessRights = new AccessRightsInternalizer().transform(response.data.ACCESS_RIGHTS);
					}
					resolve({
						userGroups: newUserGroups,
						sortConfig: newSortConfig,
						accessRights: newAccessRights
					});
				}).catch(reject);
			});
		}
		#confirmBeforeClosingModifiedSlider(sliderEvent) {
			if (!this.#store?.getters['application/isModified'] || this.#isUserConfirmedClose) {
				return;
			}
			sliderEvent.denyAction();
			if (this.#confirmationPopup && this.#confirmationPopup.getPopupWindow().isShown()) {
				return;
			}
			this.#confirmationPopup = ui_dialogs_messagebox.MessageBox.create({
				mediumButtonSize: false,
				title: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_MODIFIED_CLOSE_WARNING_TITLE'),
				message: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_MODIFIED_CLOSE_WARNING'),
				modal: true,
				buttons: [new ui_buttons.Button({
					color: ui_buttons.ButtonColor.PRIMARY,
					size: ui_buttons.ButtonSize.SMALL,
					text: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_MODIFIED_CLOSE_YES_CLOSE'),
					onclick: () => {
						this.#analyticsManager.onCloseWithoutSave();
						this.#isUserConfirmedClose = true;
						this.#confirmationPopup.close();
						this.#confirmationPopup = null;
						setTimeout(() => {
							sliderEvent.getSlider().close();
						});
					},
					useAirDesign: true
				}), new ui_buttons.CancelButton({
					size: ui_buttons.ButtonSize.SMALL,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					text: main_core.Loc.getMessage('JS_UI_ACCESSRIGHTS_V2_CANCEL'),
					onclick: () => {
						this.#confirmationPopup.close();
						this.#confirmationPopup = null;
					},
					useAirDesign: true
				})],
				popupOptions: {
					fixed: true
				},
				useAirDesign: true
			});
			this.#confirmationPopup.show();
		}
		#getSortConfigForAllUserGroups() {
			if (this.#sortConfigForAllUserGroups) {
				return Promise.resolve(this.#sortConfigForAllUserGroups);
			}
			return new Promise(resolve => {
				main_core.ajax.runAction('ui.accessrights.getUserSortConfig', {
					data: {
						name: this.#options.userSortConfigName
					}
				}).then(response => resolve(response.data ? {
					...response.data
				} : null)).catch(() => resolve(null));
			});
		}
		draw() {
			const loader = new main_loader.Loader({
				target: this.#renderTo
			});
			loader.show();
			this.#getSortConfigForAllUserGroups().then(result => {
				this.#sortConfigForAllUserGroups = result;
			}).catch(() => {
				this.#sortConfigForAllUserGroups = null;
			}).finally(() => {
				if (this.#isDestroyed) {
					return;
				}
				const applicationOptions = new ApplicationInternalizer().transform(this.#options);
				const userGroupsOptions = {
					sortConfig: {},
					selectedMember: this.#selectedMember
				};
				if (main_core.Type.isObject(this.#sortConfigForAllUserGroups)) {
					userGroupsOptions.sortConfig[SELECTED_ALL_USER_ID] = this.#sortConfigForAllUserGroups;
				}
				const {
					store,
					resetState,
					userGroupsModel,
					accessRightsModel
				} = createStore(applicationOptions, new UserGroupsInternalizer(applicationOptions.maxVisibleUserGroups).transform(this.#options.userGroups), new AccessRightsInternalizer().transform(this.#options.accessRights), this.#guid, userGroupsOptions);
				this.#store = store;
				this.#resetState = resetState;
				this.#userGroupsModel = userGroupsModel;
				this.#accessRightsModel = accessRightsModel;
				this.#unwatch = this.#store.watch((state, getters) => getters['application/isModified'], newValue => {
					if (newValue) {
						this.#buttonPanel?.show();
					} else {
						this.#buttonPanel?.hide();
					}
				});
				this.#app = ui_vue3.BitrixVue.createApp(Grid);
				this.#app.use(this.#store);
				loader.hide();
				main_core.Dom.clean(this.#renderTo);
				this.#rootComponent = this.#app.mount(this.#renderTo);
				this.#analyticsManager = new AnalyticsManager(this.#store, this.#options.analytics);
			});
		}
		destroy() {
			this.#isDestroyed = true;
			this.#analyticsManager = null;

			// The matrix is not mounted while draw() is waiting for the sort config.
			this.#app?.unmount();
			this.#app = null;
			this.#unbindEvents();
			this.#unwatch?.();
			this.#unwatch = null;
			this.#store = null;
			this.#resetState = null;
			this.#userGroupsModel = null;
			this.#options = null;
			this.#buttonPanel = null;
			main_core.Dom.clean(this.#renderTo);
			this.#renderTo = null;
			if (this.#confirmationPopup) {
				this.#confirmationPopup.close();
				this.#confirmationPopup.getPopupWindow().destroy();
				this.#confirmationPopup = null;
			}
		}
		hasUnsavedChanges() {
			return !(!this.#store?.getters['application/isModified'] || this.#isUserConfirmedClose);
		}
		scrollToSection(sectionCode) {
			this.#rootComponent?.scrollToSection(sectionCode);
		}
		getSelectedMember() {
			if (!this.#store) {
				return this.#selectedMember;
			}
			return this.#store.state.userGroups.selectedMember;
		}
		getGuid() {
			return this.#guid;
		}
	}

	exports.App = App;

})(this.BX.UI.AccessRights.V2 = this.BX.UI.AccessRights.V2 || {}, BX, BX.Event, BX.UI, BX.UI.Dialogs, BX.Vue3, BX.Vue3.Vuex, BX.UI.IconSet, BX.UI.EntitySelector, BX.UI, BX.UI.Vue3.Components, BX.Main, BX.UI.Vue3.Components, BX.UI.AccessRights.V2, BX.Vue3.Directives, BX.UI.System.Chip.Vue, BX.UI.IconSet, BX, window, BX.UI.Vue3.Components, BX.UI.System.Label.Vue, BX.UI.System.Label, BX.Vue3.Components, BX.UI.System.Checkbox.Vue, BX.UI.System.Checkbox, BX.UI.System.RadioButton, BX.UI.System.RadioButton.Vue, BX.UI, BX.UI, BX.UI.Notification, BX.UI.Analytics, BX);
//# sourceMappingURL=v2.bundle.js.map

import { Runtime, Type } from 'main.core';
import { type ActionTree, BuilderModel, type GetterTree, type MutationTree } from 'ui.vue3.vuex';
import { ServiceLocator } from '../../service/service-locator';
import { compileAliasKey } from '../../utils';
import { AccessRightsInternalizer } from './transformation/internalizer/access-rights-internalizer';

export type AccessRightsState = {
	collection: AccessRightsCollection,
	searchQuery: string,
	deleted: Set<string>,
}

export type AccessRightsCollection = Map<string, AccessRightSection>;

type AccessRightsView = {
	searchQuery: string,
	expandedSections: Map<string, boolean>,
	expandedGroups: Map<string, Map<string, boolean>>,
};

export type AccessRightSection = {
	sectionTitle: string,
	sectionSubTitle: ?string,
	sectionCode: string, // not sent to backend, frontend uses it only for indexing
	sectionHint: ?string,
	sectionIcon?: AccessRightSectionIcon,
	rights: Map<string, AccessRightItem>,
	isExpanded: boolean,
	isShown: boolean,
	action: ?AccessRightSectionAction,
	isReadOnly: boolean, // the host shows the section but forbids the current user to change it
	readOnlyHint: ?string, // host wording of the read only mode, the ui phrase is used when empty
};

export type AccessRightSectionIcon = {
	type: string, // icon name from 'ui.icon-set'
	bgColor: string, // hex or --ui-color-palette-* variable name
};

export type AccessRightSectionAction = {
	buttonText: string,
};

export type AccessRightItem = {
	id: string,
	type: string,
	title: string,
	subtitle: ?string,
	hint: ?string, // hint for row title in the title column
	group: ?string, // id of parent item id
	groupHead: boolean,
	isGroupExpanded: ?boolean, // only for group head and grouped items
	isShown: boolean,
	minValue?: Set<string>,
	maxValue?: Set<string>,
	defaultValue?: Set<string>,
	emptyValue?: Set<string>,
	nothingSelectedValue?: Set<string>,
	setEmptyOnSetMinMaxValueInColumn?: boolean,

	variables: VariableCollection, // options to choose from in variable-like controls
	presets: PresetCollection,

	// only for multivariable
	allSelectedCode: ?string,
	allSelectedTitle: ?string, // caption of the 'all selected' option, host-module wording
	variablesSource: ?VariablesSource, // when set, the dialog loads variables from the server instead of `variables`
	// caption of a value neither the source nor `variables` name, with UNLOADED_VARIABLE_VALUE_PLACEHOLDER
	// standing for the value itself
	unloadedVariableTitlePattern: ?string,
	selectedVariablesAliases: Map<string, string>,
	selectedVariablesAliasesSeparator: ?string,
	enableSearch?: boolean,
	showAvatars?: boolean,
	compactView?: boolean,
	hintTitle: ?string, // title for 'already selected values' hint in multivariable and dependent-variables selector
	dependentVariablesPopupHint: ?string, // hint in dependent-variables popup under all switchers

	// clickable right with icon
	iconClass: ?string,
	isClickable: boolean,
	// the host edits the value of the cell itself: a click on the cell sends onValueClick instead of the built-in popup
	isValueClickable: boolean,
	// values of the host the variables do not name, shown as a sign after the value of the cell
	valueMarker: ?ValueMarker,
	isDeletable: boolean,
	isNew: boolean,
	isModified: boolean,

	isLocked: boolean, // the host module forbids changing this right in every role
	lockHint: ?string,
};

export type AccessRightLock = {
	isLocked: boolean,
	hint: ?string,
};

export type ValueMarker = {
	pattern: string, // a regular expression of the values the sign counts, kept as a string: the store copies rights
	icon: string, // an icon of ui.icon-set
	color: ?string, // a CSS color of the icon, a design token as a rule; the secondary grey without it
	title: string, // the head of the hint and of the name read out
	valueTitles: { [value: string]: string }, // what the counted values are, listed in the hint; the host may add more
};

export type VariablesSource = {
	entityId: string, // 'ui.entity-selector' entity the dialog is built from
	dynamicLoad: boolean,
	dynamicSearch: boolean,
	dynamicSearchMatchMode: ?string,
	providerOptions: Object,
	fillRecentItems: boolean,
	itemEntityId: string, // entityId of the items the entity returns
};

export type VariableCollection = Map<string, Variable>;

export type PresetCollection = Map<string, Preset>;

export type Preset = {
	id: string,
	title: string,
	icon?: ?string,
	description?: ?string,
	showGroupHeadItems?: boolean,
	variableIds: Array<string>,
};

export type Variable = {
	id: string,
	title: string,
	// used only in multivariable selector
	entityId: ?string,
	supertitle: ?string,
	avatar: ?string,
	avatarOptions: ?Object,
	// used only in dependent-variables
	conflictsWith?: Set<string>,
	requires?: Set<string>,
	dependant?: Set<string>,
	secondary: ?boolean, // switcher color and size for dependent-variables
	hint: ?string,
}

export class AccessRightsModel extends BuilderModel
{
	#initialRights: AccessRightsCollection = new Map();

	getName(): string
	{
		return 'accessRights';
	}

	setInitialAccessRights(rights: AccessRightsCollection): AccessRightsModel
	{
		this.#initialRights = rights;

		return this;
	}

	clearStateKeepingView(): void
	{
		const view = this.#captureView();
		this.clearState();
		this.#restoreView(view);
	}

	#captureView(): AccessRightsView
	{
		const state: AccessRightsState = this.store.state[this.getNamespace()];
		const expandedSections = new Map();
		const expandedGroups = new Map();

		for (const section: AccessRightSection of state.collection.values())
		{
			expandedSections.set(section.sectionCode, section.isExpanded);

			const sectionGroups = new Map();
			for (const item: AccessRightItem of section.rights.values())
			{
				if (item.groupHead)
				{
					sectionGroups.set(item.id, Boolean(item.isGroupExpanded));
				}
			}

			expandedGroups.set(section.sectionCode, sectionGroups);
		}

		return {
			searchQuery: state.searchQuery,
			expandedSections,
			expandedGroups,
		};
	}

	#restoreView(view: AccessRightsView): void
	{
		const namespace = this.getNamespace();
		const state: AccessRightsState = this.store.state[namespace];

		if (view.searchQuery !== '')
		{
			this.store.dispatch(`${namespace}/search`, { query: view.searchQuery });
		}

		for (const section: AccessRightSection of state.collection.values())
		{
			const sectionCode = section.sectionCode;
			const sectionGroups = view.expandedGroups.get(sectionCode);

			for (const item: AccessRightItem of section.rights.values())
			{
				const wasGroupExpanded = sectionGroups?.get(item.id);
				if (
					item.groupHead
					&& Type.isBoolean(wasGroupExpanded)
					&& wasGroupExpanded !== Boolean(item.isGroupExpanded)
				)
				{
					this.store.commit(`${namespace}/toggleGroup`, { sectionCode, groupId: item.id });
				}
			}

			const wasSectionExpanded = view.expandedSections.get(sectionCode);
			if (Type.isBoolean(wasSectionExpanded))
			{
				const mutation = wasSectionExpanded ? 'expandSection' : 'collapseSection';
				this.store.commit(`${namespace}/${mutation}`, { sectionCode });
			}
		}
	}

	getState(): AccessRightsState
	{
		return {
			collection: Runtime.clone(this.#initialRights),
			searchQuery: '',
			deleted: new Set(),
		};
	}

	getElementState(params = {}): AccessRightSection
	{
		throw new Error('Cant create AccessRightSection. You are doing something wrong');
	}

	// eslint-disable-next-line max-lines-per-function
	getGetters(): GetterTree<AccessRightsState>
	{
		return {
			shown: (state): AccessRightsCollection => {
				const result = new Map();

				for (const [sectionCode, section] of state.collection)
				{
					if (section.isShown)
					{
						result.set(sectionCode, section);
					}
				}

				return result;
			},
			isMinValueSetForAny: (state, getters): boolean => {
				for (const section of state.collection.values())
				{
					for (const item of section.rights.values())
					{
						const isSet = getters.isMinValueSet(section.sectionCode, item.id);
						if (isSet)
						{
							return true;
						}
					}
				}

				return false;
			},
			isMinValueSet: (state) => (sectionCode: string, rightId: string): boolean => {
				const item = state.collection.get(sectionCode)?.rights.get(rightId);
				if (!item)
				{
					console.warn(
						'ui.accessrights.v2: attempt to check if min value set for unknown right',
						{ sectionCode, rightId },
					);

					return false;
				}

				return !Type.isNil(item.minValue);
			},
			isMaxValueSetForAny: (state, getters): boolean => {
				for (const section of state.collection.values())
				{
					for (const item of section.rights.values())
					{
						const isSet = getters.isMaxValueSet(section.sectionCode, item.id);
						if (isSet)
						{
							return true;
						}
					}
				}

				return false;
			},
			isMaxValueSet: (state) => (sectionCode: string, rightId: string): boolean => {
				const item = state.collection.get(sectionCode)?.rights.get(rightId);
				if (!item)
				{
					console.warn(
						'ui.accessrights.v2: attempt to check if max value set for unknown right',
						{ sectionCode, rightId },
					);

					return false;
				}

				return !Type.isNil(item.maxValue);
			},
			getEmptyValue: (state) => (sectionCode: string, valueId: string): Set<string> => {
				const item = state.collection.get(sectionCode)?.rights.get(valueId);
				if (!item)
				{
					return new Set();
				}

				return ServiceLocator.getValueTypeByRight(item)?.getEmptyValue(item) ?? new Set();
			},
			getNothingSelectedValue: (state, getters) => (sectionCode: string, valueId: string): Set<string> => {
				const item = state.collection.get(sectionCode)?.rights.get(valueId);

				return item?.nothingSelectedValue ?? getters.getEmptyValue(sectionCode, valueId);
			},
			getSelectedVariablesAlias: (state) => (sectionCode: string, valueId: string, values: Set<string>): ?string => {
				const item = state.collection.get(sectionCode)?.rights.get(valueId);
				if (!item)
				{
					return null;
				}

				const key = compileAliasKey(values, item.selectedVariablesAliasesSeparator);

				return item.selectedVariablesAliases.get(key);
			},
			isModified: (state): boolean => {
				if (state.deleted.size > 0)
				{
					return true;
				}

				for (const section: AccessRightSection of state.collection.values())
				{
					for (const rightItem: AccessRightItem of section.rights.values())
					{
						if (rightItem.isNew || rightItem.isModified)
						{
							return true;
						}
					}
				}

				return false;
			},
			getRightLock: (state) => (sectionCode: string, rightId: string): AccessRightLock => {
				const item = state.collection.get(sectionCode)?.rights.get(rightId);
				if (!item?.isLocked)
				{
					return { isLocked: false, hint: null };
				}

				return { isLocked: true, hint: item.lockHint };
			},
			isSectionReadOnly: (state) => (sectionCode: string): boolean => {
				return state.collection.get(sectionCode)?.isReadOnly === true;
			},
			getAccessRightItemById: (state) => (sectionCode: string, rightId: string): ?AccessRightItem => {
				const item = state.collection.get(sectionCode)?.rights.get(rightId);
				if (!item)
				{
					return null;
				}

				return item;
			},
		};
	}

	getActions(): ActionTree<AccessRightsState>
	{
		return {
			toggleSection: (store, { sectionCode }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn('ui.accessrights.v2: Attempt to toggle section that dont exists', { sectionCode });

					return;
				}

				store.commit('toggleSection', { sectionCode });
			},
			expandAllSections: (store): void => {
				for (const sectionCode of store.state.collection.keys())
				{
					store.commit('expandSection', { sectionCode });
				}
			},
			collapseAllSections: (store): void => {
				for (const sectionCode of store.state.collection.keys())
				{
					store.commit('collapseSection', { sectionCode });
				}
			},
			toggleGroup: (store, { sectionCode, groupId }): void => {
				const item = store.state.collection.get(sectionCode)?.rights.get(groupId);
				if (!item)
				{
					console.warn('ui.accessrights.v2: Attempt to toggle group that dont exists', { groupId });

					return;
				}

				if (!item.groupHead)
				{
					console.warn('ui.accessrights.v2: Attempt to toggle group that is not group head', { groupId });

					return;
				}

				store.commit('toggleGroup', { sectionCode, groupId });
			},
			search: (store, payload): void => {
				this.#searchAction(store, payload);
			},
			addRight: (store, { sectionCode, right }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn('ui.accessrights.v2: Adding right to section that doesn`t exists', { sectionCode });

					return;
				}

				if (store.getters.isSectionReadOnly(sectionCode))
				{
					console.warn('ui.accessrights.v2: Attempt to add right to read only section', { sectionCode });

					return;
				}

				const section: AccessRightSection = store.state.collection.get(sectionCode);
				if (section)
				{
					const internalRight: AccessRightItem = (new AccessRightsInternalizer()).internalizeExternalItem(right);
					store.commit('expandSection', { sectionCode });
					store.commit('addRight', { sectionCode, right: internalRight });
				}
			},
			updateRightTitle: (store, { sectionCode, rightId, rightTitle }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn('ui.accessrights.v2: Updating right in section that doesn`t exists', { sectionCode });

					return;
				}

				const section: AccessRightSection = store.state.collection.get(sectionCode);
				if (!section.rights.has(rightId))
				{
					console.warn('ui.accessrights.v2: Updating right that doesn`t exists', { rightId });

					return;
				}

				store.commit('expandSection', { sectionCode });
				store.commit('setRightTitle', { sectionCode, rightId, title: rightTitle });
			},
			addValueMarkerTitles: (store, { sectionCode, rightId, titles }): void => {
				const right: ?AccessRightItem = store.state.collection.get(sectionCode)?.rights.get(rightId);
				if (!right?.valueMarker)
				{
					console.warn('ui.accessrights.v2: Adding value titles to a right without a value marker', { rightId });

					return;
				}

				store.commit('addValueMarkerTitles', { sectionCode, rightId, titles });
			},
			updateRightSubtitle: (store, { sectionCode, rightId, rightSubtitle }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn('ui.accessrights.v2: Updating right in section that doesn`t exists', { sectionCode });

					return;
				}
				const section: AccessRightSection = store.state.collection.get(sectionCode);
				if (!section.rights.has(rightId))
				{
					console.warn('ui.accessrights.v2: Updating right that doesn`t exists', { rightId });

					return;
				}

				store.commit('expandSection', { sectionCode });
				store.commit('setRightSubtitle', { sectionCode, rightId, subtitle: rightSubtitle });
			},
			deleteRight: (store, { sectionCode, rightId }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn('ui.accessrights.v2: Deleting right in section that doesn`t exists', { sectionCode });

					return;
				}

				if (store.getters.isSectionReadOnly(sectionCode))
				{
					console.warn('ui.accessrights.v2: Attempt to delete right of read only section', { sectionCode });

					return;
				}

				const section: AccessRightSection = store.state.collection.get(sectionCode);
				if (!section.rights.has(rightId))
				{
					console.warn('ui.accessrights.v2: Deleting right that doesn`t exists', { rightId });

					return;
				}

				store.commit('expandSection', { sectionCode });
				store.commit('deleteRight', { sectionCode, rightId });
			},
			setGroupRows: (store, payload): void => {
				this.#setGroupRowsAction(store, payload);
			},
			markRightAsModified: (store, { sectionCode, rightId, isModified }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn('ui.accessrights.v2: Updating right in section that doesn`t exists', { sectionCode });

					return;
				}
				const section: AccessRightSection = store.state.collection.get(sectionCode);
				if (!section.rights.has(rightId))
				{
					console.warn('ui.accessrights.v2: Updating right that doesn`t exists', { rightId });

					return;
				}

				store.commit('expandSection', { sectionCode });
				store.commit('markRightAsModified', { sectionCode, rightId, isModified });
			},
			mergeRightVariables: (store, { sectionCode, rightId, variables }): void => {
				if (!store.state.collection.has(sectionCode))
				{
					console.warn(
						'ui.accessrights.v2: Merging variables into section that doesn`t exists',
						{ sectionCode },
					);

					return;
				}

				const section: AccessRightSection = store.state.collection.get(sectionCode);
				if (!section.rights.has(rightId))
				{
					console.warn('ui.accessrights.v2: Merging variables into right that doesn`t exists', { rightId });

					return;
				}

				// a right that came without the `variables` option has no dictionary to merge into
				if (section.rights.get(rightId).variables === null)
				{
					console.warn(
						'ui.accessrights.v2: Merging variables into right without variables',
						{ sectionCode, rightId },
					);

					return;
				}

				store.commit('mergeRightVariables', { sectionCode, rightId, variables });
			},
		};
	}

	#setGroupRowsAction(store, { sectionCode, groupId, rows, valuesFrom }): void
	{
		const section: ?AccessRightSection = store.state.collection.get(sectionCode);
		const head: ?AccessRightItem = section?.rights.get(groupId);
		if (!head || head.group)
		{
			console.warn('ui.accessrights.v2: Setting rows of a group that doesn`t exists', { sectionCode, groupId });

			return;
		}

		const previousRowIds = new Set();
		for (const item: AccessRightItem of section.rights.values())
		{
			if (item.group === groupId && item.id !== groupId)
			{
				previousRowIds.add(item.id);
			}
		}

		const internalizer = new AccessRightsInternalizer();
		const items: AccessRightItem[] = [];
		const rowIds = new Set();
		for (const row of rows)
		{
			const item: AccessRightItem = internalizer.internalizeExternalItem(row);
			const isTakenElsewhere = item.id === groupId
				|| (section.rights.has(item.id) && !previousRowIds.has(item.id))
			;
			if (isTakenElsewhere || rowIds.has(item.id))
			{
				console.warn('ui.accessrights.v2: Skipping a group row with an id taken by another row', row);

				continue;
			}

			item.group = groupId;
			item.groupHead = false;
			this.#keepValueMarkerTitles(item, [
				previousRowIds.has(item.id) ? section.rights.get(item.id) : null,
				section.rights.get(String(valuesFrom?.[item.id] ?? '')),
			]);
			items.push(item);
			rowIds.add(item.id);
		}

		store.commit('setGroupRows', { sectionCode, groupId, items });

		const newRowsValuesFrom = new Map();
		for (const [rowId, sourceRightId] of Object.entries(valuesFrom ?? {}))
		{
			if (rowIds.has(rowId) && !previousRowIds.has(rowId))
			{
				newRowsValuesFrom.set(rowId, String(sourceRightId));
			}
		}

		if (newRowsValuesFrom.size > 0)
		{
			void store.dispatch(
				'userGroups/copyRowValues',
				{ sectionCode, valuesFrom: newRowsValuesFrom },
				{ root: true },
			);
		}

		// the values of removed rows go only after the copy: a removed row may be the source of a new one
		for (const rowId of previousRowIds)
		{
			if (!rowIds.has(rowId))
			{
				// the host rebuilds the rows from its own data: a removed row is not a deleted right to save
				void store.dispatch('userGroups/deleteRight', { rightId: rowId }, { root: true });
			}
		}

		if (store.state.searchQuery !== '')
		{
			this.#searchAction(store, { query: store.state.searchQuery });
		}
	}

	/**
	 * A row the host builds anew knows no titles the host has added to the marker since the load: the row it replaces
	 * and the row its values come from still know them. The titles of the new row win.
	 */
	#keepValueMarkerTitles(item: AccessRightItem, sources: Array<?AccessRightItem>): void
	{
		if (!item.valueMarker)
		{
			return;
		}

		const titles = {};
		for (const source: ?AccessRightItem of sources)
		{
			Object.assign(titles, source?.valueMarker?.valueTitles ?? {});
		}

		item.valueMarker.valueTitles = { ...titles, ...item.valueMarker.valueTitles };
	}

	#searchAction(store, { query }): void
	{
		if (!Type.isString(query))
		{
			console.warn('ui.accessrights.v2: attempt to search with non-string search query');

			return;
		}

		store.commit('setSearchQuery', { query });
		if (query === '')
		{
			store.commit('showAll');

			return;
		}

		store.commit('hideAll');

		const lowerQuery = query.toLowerCase();

		for (const section: AccessRightSection of store.state.collection.values())
		{
			if (
				section.sectionTitle.toLowerCase().includes(lowerQuery)
				|| section.sectionSubTitle?.toLowerCase().includes(lowerQuery)
			)
			{
				store.commit('showSection', { sectionCode: section.sectionCode });
				continue;
			}

			for (const item: AccessRightItem of section.rights.values())
			{
				if (!item.title.toLowerCase().includes(lowerQuery))
				{
					continue;
				}

				if (item.groupHead)
				{
					store.commit('showGroup', { sectionCode: section.sectionCode, groupId: item.id });
				}
				else
				{
					store.commit('showItem', { sectionCode: section.sectionCode, itemId: item.id });
					if (item.group)
					{
						store.commit('expandGroup', { sectionCode: section.sectionCode, groupId: item.group });
					}
				}
			}
		}
	}

	#createVariable(id: string, title: string, entityId: ?string): Variable
	{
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
			hint: null,
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getMutations(): MutationTree<AccessRightsState>
	{
		return {
			addRight: (state, { sectionCode, right }): void => {
				const section = state.collection.get(sectionCode);
				section.rights.set(right.id, right);
			},
			setGroupRows: (state, { sectionCode, groupId, items }): void => {
				const section: AccessRightSection = state.collection.get(sectionCode);
				const head: AccessRightItem = section.rights.get(groupId);

				head.groupHead = items.length > 0;
				if (head.groupHead && !Type.isBoolean(head.isGroupExpanded))
				{
					head.isGroupExpanded = false;
				}

				const rights = new Map();
				for (const [rightId: string, item: AccessRightItem] of section.rights)
				{
					if (item.group === groupId && rightId !== groupId)
					{
						continue;
					}

					rights.set(rightId, item);
					if (rightId !== groupId)
					{
						continue;
					}

					for (const newItem: AccessRightItem of items)
					{
						const existingItem: ?AccessRightItem = section.rights.get(newItem.id);
						// an existing row keeps its object: the cells inject it and keep the view state on it
						const row = existingItem ? Object.assign(existingItem, newItem) : newItem;
						row.isGroupExpanded = head.isGroupExpanded;
						row.isShown = head.isShown;
						rights.set(row.id, row);
					}
				}

				section.rights = rights;
			},
			addValueMarkerTitles: (state, { sectionCode, rightId, titles }): void => {
				const marker: ValueMarker = state.collection.get(sectionCode).rights.get(rightId).valueMarker;
				marker.valueTitles = { ...marker.valueTitles, ...titles };
			},
			setRightTitle: (state, { sectionCode, rightId, title }): void => {
				const section = state.collection.get(sectionCode);
				section.rights.get(rightId).title = title;
			},
			setRightSubtitle: (state, { sectionCode, rightId, subtitle }): void => {
				const section = state.collection.get(sectionCode);
				section.rights.get(rightId).subtitle = subtitle;
			},
			deleteRight: (state, { sectionCode, rightId }): void => {
				const section: AccessRightSection = state.collection.get(sectionCode);
				section.rights.delete(rightId);
				state.deleted.add(rightId);
			},
			markRightAsModified: (state, { sectionCode, rightId, isModified }): void => {
				const section = state.collection.get(sectionCode);
				section.rights.get(rightId).isModified = isModified;
			},
			mergeRightVariables: (state, { sectionCode, rightId, variables }): void => {
				const right: AccessRightItem = state.collection.get(sectionCode).rights.get(rightId);
				const entityId = right.variablesSource?.itemEntityId ?? null;

				for (const item of variables)
				{
					const id = String(item.id);

					// 'all' is a mode of the right, not one of its variables
					if (id === right.allSelectedCode)
					{
						continue;
					}

					const knownVariable: ?Variable = right.variables.get(id);
					if (knownVariable)
					{
						knownVariable.title = String(item.title);
					}
					else
					{
						right.variables.set(id, this.#createVariable(id, String(item.title), entityId));
					}
				}
			},
			toggleSection: (state, { sectionCode }): void => {
				const section = state.collection.get(sectionCode);

				section.isExpanded = !section.isExpanded;
			},
			expandSection: (state, { sectionCode }): void => {
				const section = state.collection.get(sectionCode);

				section.isExpanded = true;
			},
			collapseSection: (state, { sectionCode }): void => {
				const section = state.collection.get(sectionCode);

				section.isExpanded = false;
			},
			toggleGroup: (state, { sectionCode, groupId }): void => {
				const section = state.collection.get(sectionCode);

				for (const item of section.rights.values())
				{
					if (
						(item.id === groupId && item.groupHead)
						|| item.group === groupId
					)
					{
						item.isGroupExpanded = !item.isGroupExpanded;
					}
				}
			},
			expandGroup: (state, { sectionCode, groupId }): void => {
				const section = state.collection.get(sectionCode);

				section.isExpanded = true;

				for (const item of section.rights.values())
				{
					if (
						(item.id === groupId && item.groupHead)
						|| item.group === groupId
					)
					{
						item.isGroupExpanded = true;
					}
				}
			},
			showItem: (state, { sectionCode, itemId }): void => {
				const section = state.collection.get(sectionCode);
				section.isShown = true;

				const item = section.rights.get(itemId);
				item.isShown = true;
				if (item.group)
				{
					section.rights.get(item.group).isShown = true;
				}
			},
			showGroup: (state, { sectionCode, groupId }): void => {
				const section = state.collection.get(sectionCode);

				section.isShown = true;

				for (const item of section.rights.values())
				{
					if (
						(item.id === groupId && item.groupHead)
						|| item.group === groupId
					)
					{
						item.isShown = true;
					}
				}
			},
			showSection: (state, { sectionCode }): void => {
				const section = state.collection.get(sectionCode);
				section.isShown = true;
				for (const item of section.rights.values())
				{
					item.isShown = true;
				}
			},
			showAll: (state): void => {
				for (const section of state.collection.values())
				{
					section.isShown = true;
					for (const item of section.rights.values())
					{
						item.isShown = true;
					}
				}
			},
			hideAll: (state): void => {
				for (const section of state.collection.values())
				{
					section.isShown = false;
					for (const item of section.rights.values())
					{
						item.isShown = false;
					}
				}
			},
			setSearchQuery: (state, { query }): void => {
				// eslint-disable-next-line no-param-reassign
				state.searchQuery = String(query);
			},
		};
	}
}

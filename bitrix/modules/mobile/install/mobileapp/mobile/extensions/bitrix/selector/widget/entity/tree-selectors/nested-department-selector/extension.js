/**
 * @module selector/widget/entity/tree-selectors/nested-department-selector
 */
jn.define('selector/widget/entity/tree-selectors/nested-department-selector', (require, exports, module) => {
	const { BaseTreeSelector } = require('selector/widget/entity/tree-selectors/base-tree-selector');
	const { NestedDepartmentSelectorEntity } = require('selector/widget/entity/tree-selectors/nested-department-selector-entity');
	const { ScopesIds } = require('selector/providers/tree-providers/nested-department-provider');
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { Navigator } = require('selector/widget/entity/tree-selectors/shared/navigator');
	const { Color } = require('tokens');

	/** @type {NestedDepartmentSelectorTabConfig} */
	const SCOPES = {
		[ScopesIds.RECENT]: {
			id: ScopesIds.RECENT,
			title: Loc.getMessage('NESTED_DEPARTMENT_PROVIDER_RECENT'),
		},
		[ScopesIds.DEPARTMENT]: {
			id: ScopesIds.DEPARTMENT,
			title: Loc.getMessage('NESTED_DEPARTMENT_PROVIDER_DEPARTMENTS'),
		},
		[ScopesIds.TEAM]: {
			id: ScopesIds.TEAM,
			title: Loc.getMessage('NESTED_DEPARTMENT_SELECTOR_TEAMS'),
		},
		[ScopesIds.PROJECT]: {
			id: ScopesIds.PROJECT,
			title: Loc.getMessage('NESTED_DEPARTMENT_PROVIDER_GROUPS'),
		},
	};
	const SUBORDINATE_DEPARTMENTS_ROOT = 'subordinate-departments-root';
	const TEAMS_ROOT = 'teams-root';

	class NestedDepartmentSelector extends BaseTreeSelector
	{
		/**
		 * @param {NestedDepartmentSelectorOptions} options
		 */
		constructor(options)
		{
			super(options);

			this.navigators = new Map([[ScopesIds.DEPARTMENT, this.navigator]]);

			this.entity.addEvents({
				onScopeChanged: this.#onScopeChanged,
				onItemSelected: this.onItemSelected,
			});

			this.recentTitle = this.options.widgetParams.title ?? NestedDepartmentSelectorEntity.getTitle();
			this.tabConfig = this.createTabConfig(options.customTabsConfig);
		}

		/** @return {boolean} */
		hasDepartmentScope()
		{
			return Object.prototype.hasOwnProperty.call(this.tabConfig, ScopesIds.DEPARTMENT);
		}

		hasTeamScope()
		{
			return Object.prototype.hasOwnProperty.call(this.tabConfig, ScopesIds.TEAM);
		}

		/** @return {typeof NestedDepartmentSelectorEntity} */
		getEntity()
		{
			return NestedDepartmentSelectorEntity;
		}

		/** @return {string} */
		getNodeEntityId()
		{
			return this.#getProvider().getNodeEntityId(this.#getStructuralScopeId());
		}

		getNavigator(scopeId = this.#getStructuralScopeId())
		{
			if (!this.navigators)
			{
				return this.navigator;
			}

			if (!this.navigators.has(scopeId))
			{
				this.navigators.set(scopeId, new Navigator({ onCurrentNodeChanged: this.onNodeChanged }));
			}

			this.navigator = this.navigators.get(scopeId);

			return this.navigator;
		}

		/**
		 * @param {NestedDepartmentSelectorOptions} options
		 * @return {NestedDepartmentSelectorPreparedOptions}
		 */
		prepareOptions(options)
		{
			return {
				...options,
				shouldAnimate: true,
			};
		}

		/**
		 * @param {NestedDepartmentSelectorOptions} options
		 * @return {NestedDepartmentSelectorOptions['provider']}
		 */
		prepareProvider(options)
		{
			const provider = { ...options.provider };
			const preparedProvider = Type.isPlainObject(provider) ? provider : {};
			const providerOptions = Type.isPlainObject(preparedProvider?.options) ? preparedProvider?.options : {};

			return {
				...provider,
				options: {
					...providerOptions,
					enabledTabs: this.createTabConfig(options.customTabsConfig),
					onItemsLoadedFromServer: (items) => this.#onItemsLoadedFromServer(items),
					onInitialItemsLoad: (items) => this.#onInitialItemsLoad(items),
					getScopeId: () => this.getCurrentScopeId(),
					findInTree: Navigator.findInTree,
				},
			};
		}

		/**
		 * @param {NestedDepartmentSelectorOptions} options
		 * @return {NestedDepartmentSelectorSearchOptions}
		 */
		prepareSearchOptions(options)
		{
			return {
				...options.searchOptions,
				onSearchCancelled: (data) => this.#onSearchCancelled(data),
				onSearch: (data) => this.#onSearch(data),
			};
		}

		/** @return {Array<Record<string, unknown>>} */
		getExternalLeftButtons()
		{
			return Type.isArrayFilled(this.options?.leftButtons) ? this.options?.leftButtons : [];
		}

		/** @return {NestedDepartmentSelectorScopeId} */
		getCurrentScopeId = () => {
			return this.scopeId || {};
		};

		/**
		 * @param {Array<string>|null} customTabsConfig
		 * @return {NestedDepartmentSelectorTabConfig}
		 */
		createTabConfig(customTabsConfig = null)
		{
			const defaultTabs = {
				[ScopesIds.RECENT]: SCOPES[ScopesIds.RECENT],
			};

			if (!customTabsConfig || !Type.isArrayFilled(customTabsConfig))
			{
				defaultTabs[ScopesIds.DEPARTMENT] = SCOPES[ScopesIds.DEPARTMENT];

				return defaultTabs;
			}

			customTabsConfig.forEach((id) => {
				if (SCOPES[id] && id !== ScopesIds.RECENT)
				{
					defaultTabs[id] = SCOPES[id];
				}
			});

			return defaultTabs;
		}

		/** @return {Array<NestedDepartmentSelectorScope>} */
		#getScopes()
		{
			return Object.entries(this.tabConfig)
				.map(([id, config]) => ({ id, title: config.title }))
			;
		}

		/**
		 * @param {Array<NestedDepartmentSelectorTreeItem>} items
		 * @return {void}
		 */
		#onInitialItemsLoad = (items) => {
			this.setTitle(this.recentTitle);

			this.#initializeDepartmentNavigator(items);

			if (this.hasTeamScope())
			{
				this.#initializeTeamNavigator(items);
			}
		};

		#initializeDepartmentNavigator(items)
		{
			const nodeEntityId = this.#getProvider().getNodeEntityId(ScopesIds.DEPARTMENT);
			const navigator = this.getNavigator(ScopesIds.DEPARTMENT);
			if (this.hasDepartmentScope() && this.#getProvider().getOptions().onlyManagedHierarchy)
			{
				const rootDepartments = items.filter(({ entityId }) => entityId === nodeEntityId);

				if (rootDepartments.length === 1)
				{
					navigator.init(rootDepartments[0]);
				}
				else if (rootDepartments.length > 1)
				{
					const rootDepartment = {
						id: SUBORDINATE_DEPARTMENTS_ROOT,
						entityId: nodeEntityId,
						title: Loc.getMessage('NESTED_DEPARTMENT_SELECTOR_MY_DEPARTMENTS'),
					};

					navigator.init(rootDepartment);
					navigator.setChildren({
						id: rootDepartment.id,
						entityId: rootDepartment.entityId,
						children: rootDepartments.map((department) => ({ ...department, type: 'button' })),
					});
				}
			}
			else
			{
				const rootDepartment = this.#getProvider().getDepartmentRoot(items, nodeEntityId);
				if (rootDepartment)
				{
					navigator.init(rootDepartment);
					this.setInitialRootChildren(rootDepartment);
				}
			}
		}

		#initializeTeamNavigator(items)
		{
			const nodeEntityId = this.#getProvider().getNodeEntityId(ScopesIds.TEAM);
			const rootTeams = items.filter(({ entityId }) => entityId === nodeEntityId);
			if (rootTeams.length === 0)
			{
				return;
			}

			const navigator = this.getNavigator(ScopesIds.TEAM);
			const root = {
				id: TEAMS_ROOT,
				entityId: nodeEntityId,
				title: SCOPES[ScopesIds.TEAM].title,
			};

			navigator.init(root);
			navigator.setChildren({
				...root,
				children: rootTeams.map((team) => ({ ...team, type: 'button' })),
			});
		}

		/**
		 * @param {NestedDepartmentSelectorTreeItem} rootDepartment
		 * @return {void}
		 */
		setInitialRootChildren(rootDepartment)
		{
			const provider = this.getSelector().getProvider();
			if (!provider.isRestrictedVirtualRoot?.(rootDepartment))
			{
				return;
			}

			this.getNavigator(ScopesIds.DEPARTMENT).setChildren({
				id: rootDepartment.id,
				entityId: rootDepartment.entityId,
				children: provider.getRestrictedVirtualRootChildren?.() ?? [],
			});
		}

		/**
		 * @param {Array<NestedDepartmentSelectorTreeItem>} items
		 * @return {void}
		 */
		#onItemsLoadedFromServer = (items) => {
			let scopes = null;
			if (items.some(({ entityId }) => entityId === this.getNodeEntityId() || this.options.customTabsConfig))
			{
				scopes = this.#getScopes().filter(({ id }) => (
					id !== ScopesIds.TEAM
					|| items.some(({ entityId }) => (
						entityId === this.#getProvider().getNodeEntityId(ScopesIds.TEAM)
					))
				));
			}
			else
			{
				const recentScope = this.#getScopes().find(({ id }) => id === ScopesIds.RECENT);

				scopes = [recentScope];
			}

			this.getSelector().getWidget()?.setScopes(scopes);
		};

		/**
		 * @param {NestedDepartmentSelectorScopeChangeParams} params
		 * @return {void}
		 */
		#onScopeChanged = ({ text, scope, shouldResetSearch = true }) => {
			this.scopeId = scope.id;

			if (scope.id === ScopesIds.DEPARTMENT || scope.id === ScopesIds.TEAM)
			{
				const navigator = this.getNavigator();

				navigator.setCurrentNodeById(navigator.getRootNode());
			}

			this.setLeftButtons();

			if (shouldResetSearch)
			{
				this.resetSearch();
			}

			this.#setItemsByScope({ text, scope });
		};

		/**
		 * @param {NestedDepartmentSelectorScopeChangeParams} params
		 * @return {void}
		 */
		#setItemsByScope = ({ text, scope }) => {
			const scopeHandlers = {
				[ScopesIds.RECENT]: () => this.recentTitle,
				[ScopesIds.DEPARTMENT]: () => this.getNavigator().getCurrentNode()?.title ?? '',
				[ScopesIds.TEAM]: () => this.getNavigator().getCurrentNode()?.title ?? '',
				[ScopesIds.PROJECT]: () => '',
			};

			const title = scopeHandlers[scope.id] ? scopeHandlers[scope.id]() : '';

			this.setTitle(title);

			this.#getItemsByScope()
				.then((items) => {
					this.getSelector().setItems(items);
				})
				.catch(console.error);
		};

		/**
		 * @param {NestedDepartmentSelectorSearchQueryData} data
		 * @return {void}
		 */
		#onSearch = ({ text }) => {
			this.setTitle(
				Loc.getMessage('NESTED_DEPARTMENT_SELECTOR_SEARCH_TITLE'),
			);

			this.#getProvider().doSearch(text);
		};

		/**
		 * @param {NestedDepartmentSelectorSearchCancelledData} data
		 * @return {void}
		 */
		#onSearchCancelled = ({ scope }) => {
			this.resetSearch();

			const title = ScopesIds.RECENT ? this.recentTitle : this.getNavigator().getCurrentNode().title;

			this.setTitle(title);

			if (this.getCurrentScopeId() !== scope.id)
			{
				this.#onScopeChanged({ scope });

				return;
			}

			this.#setItemsByScope({ scope });
		};

		/** @return {Array<NestedDepartmentSelectorTreeItem>} */
		getServiceElements()
		{
			const rootNode = this.getNavigator().getRootNode();
			const currentNode = this.getNavigator().getCurrentNode();
			const provider = this.#getProvider();
			if (
				provider.isRestrictedVirtualRoot?.(currentNode)
				|| currentNode?.id === SUBORDINATE_DEPARTMENTS_ROOT
				|| currentNode?.id === TEAMS_ROOT
			)
			{
				return [];
			}

			const { allowSelectRootDepartment, allowFlatDepartments } = provider.getOptions();
			const shouldRenderDepartmentItem = allowSelectRootDepartment || rootNode !== currentNode;
			const shouldRenderTeamItem = this.getCurrentScopeId() === ScopesIds.TEAM && rootNode !== currentNode;

			const commonParams = {
				type: 'selectable',
				// new styles' set up
				styles: {
					image: {
						image: {
							tintColor: Color.base1.toHex(),
							contentHeight: 26,
							borderRadiusPx: 6,
						},
						border: {
							color: Color.accentExtraAqua.toHex(),
							width: 2,
						},
					},
				},
				// old styles' set up
				typeIconFrame: 2,
				selectedTypeIconFrame: 1,
			};

			return [
				shouldRenderTeamItem && {
					...currentNode,
					shortTitle: currentNode.title,
					...commonParams,
				},
				this.getCurrentScopeId() === ScopesIds.DEPARTMENT && shouldRenderDepartmentItem && {
					...currentNode,
					title: Loc.getMessage('NESTED_DEPARTMENT_PROVIDER_ALL_USERS_AND_SUBDEPARTMENTS'),
					shortTitle: currentNode.title,
					...commonParams,
				},
				this.getCurrentScopeId() === ScopesIds.DEPARTMENT && allowFlatDepartments && {
					...currentNode,
					id: `${currentNode.id}:F`,
					title: Loc.getMessage('NESTED_DEPARTMENT_PROVIDER_ONLY_DEPARTMENT_USERS'),
					shortTitle: Loc.getMessage('NESTED_DEPARTMENT_PROVIDER_ONLY_DEPARTMENT_USERS_SHORT', {
						'#COMPANY_NAME#': currentNode.title,
					}),
					...commonParams,
				},
			].filter(Boolean);
		}

		async getOrLoadNodeChildren(node)
		{
			if (node.id !== SUBORDINATE_DEPARTMENTS_ROOT && node.id !== TEAMS_ROOT)
			{
				return super.getOrLoadNodeChildren(node);
			}

			const navigator = this.getNavigator();
			const children = navigator.getChildren(node);
			if (children)
			{
				return children;
			}

			this.getSelector().setItems([this.getLoadingItem()]);

			const { data: { dialog } } = await this.#getProvider().fetchItemsFromServer();
			const departments = dialog.items
				.filter(({ entityId }) => entityId === this.getNodeEntityId())
				.map((department) => ({ ...department, type: 'button' }))
			;

			navigator.setChildren({
				id: node.id,
				entityId: node.entityId,
				children: departments,
			});

			return departments;
		}

		/** @return {Promise<Array<NestedDepartmentSelectorTreeItem>>} */
		async #getItemsByScope()
		{
			const provider = this.#getProvider();

			const scopeHandlers = {
				[ScopesIds.DEPARTMENT]: async () => {
					const navigator = this.getNavigator();
					const children = await this.getOrLoadNodeChildren(navigator.getCurrentNode());

					return this.getPreparedItems(children);
				},
				[ScopesIds.TEAM]: async () => {
					const navigator = this.getNavigator();
					const children = await this.getOrLoadNodeChildren(navigator.getCurrentNode());

					return this.getPreparedItems(children);
				},
				[ScopesIds.RECENT]: async () => {
					return provider.prepareItems(provider.getRecentItems());
				},
				[ScopesIds.PROJECT]: async () => {
					const groups = await provider.loadGroups();

					return provider.prepareItems(groups);
				},
			};

			const currentScopeId = this.getCurrentScopeId();
			const handler = scopeHandlers[currentScopeId];

			return handler ? handler() : [];
		}

		#getProvider()
		{
			return this.getSelector().getProvider();
		}

		#getStructuralScopeId()
		{
			return this.getCurrentScopeId() === ScopesIds.TEAM ? ScopesIds.TEAM : ScopesIds.DEPARTMENT;
		}
	}

	module.exports = { NestedDepartmentSelector, findInTree: Navigator.findInTree };
});

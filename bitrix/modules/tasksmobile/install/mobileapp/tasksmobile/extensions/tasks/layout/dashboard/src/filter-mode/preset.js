/**
 * @module tasks/layout/dashboard/filter-mode/preset
 */
jn.define('tasks/layout/dashboard/filter-mode/preset', (require, exports, module) => {
	const { EmptyListCase } = require('tasks/layout/dashboard/filter-mode/empty-list-case');

	/**
	 * Mode of saved presets. The filter itself is `TasksDashboardFilter`, which the screen owns for
	 * its counters in both modes, so it arrives from there instead of being built here.
	 *
	 * @implements {DashboardFilterMode}
	 */
	class DashboardPresetFilterMode
	{
		/**
		 * @param {DashboardPresetFilterModeParams} params
		 */
		constructor({ filter, layout, defaultPresetId, projectId, handlers })
		{
			this.filter = filter;
			this.layoutRef = layout;
			this.defaultPresetId = defaultPresetId;
			this.projectId = projectId;
			this.handlers = handlers;
		}

		getSearchProps()
		{
			return {
				layout: this.layoutRef,
				id: 'my_tasks',
				cacheId: `my_tasks_${env.userId}`,
				presetId: this.defaultPresetId,
				searchDataAction: 'tasksmobile.Filter.getSearchBarPresets',
				badgeCode: 'tasks_search',
				searchDataActionParams: {
					groupId: this.projectId,
				},
				useCache: {
					onSearch: false,
					onCancel: true,
				},
				onSearch: this.handlers.onSearch,
				onCancel: this.handlers.onSearch,
				onCheckRestrictions: this.handlers.onCheckRestrictions,
			};
		}

		applySearch({ text, presetId })
		{
			this.filter.setPresetId(presetId);
			this.filter.setSearchString(text);
		}

		getRequestParams()
		{
			return {
				presetId: this.filter.getPresetId(),
				searchString: this.filter.getSearchString(),
			};
		}

		getRequestSearchString(searchParams)
		{
			return searchParams?.searchString;
		}

		getMenuButtons()
		{
			return [];
		}

		matchTask(task, { projectId, stageId, view })
		{
			return this.filter.isTaskSuitDashboard(task, projectId, stageId, view);
		}

		getActiveRole()
		{
			return this.filter.getRole();
		}

		/**
		 * A preset is the state: the screen starts under one and the role is known from that moment,
		 * so there is nothing to read and the reading never fails.
		 *
		 * @return {Promise<boolean>}
		 */
		readState()
		{
			return Promise.resolve(true);
		}

		hasDrawerSorting()
		{
			return false;
		}

		getOnboardingCases()
		{
			return [];
		}

		/**
		 * A preset is the reason the list is empty only while nothing else narrows it: the search
		 * string and the role of the user are conditions of their own, and the empty screen of a
		 * preset would then name the wrong one.
		 */
		getEmptyListCase()
		{
			if (!this.filter.isSearchStringEmpty() || !this.filter.isRoleForAll())
			{
				return { id: EmptyListCase.NOTHING_FOUND.getValue() };
			}

			if (this.filter.isEmptyPreset())
			{
				return { id: EmptyListCase.NOT_NARROWED.getValue() };
			}

			if (this.filter.isDefaultPreset())
			{
				return { id: EmptyListCase.DEFAULT_PRESET.getValue() };
			}

			const presetName = this.filter.getPresetName();

			return (presetName
				? { id: EmptyListCase.NAMED_PRESET.getValue(), presetName }
				: { id: EmptyListCase.NOTHING_FOUND.getValue() });
		}
	}

	module.exports = { DashboardPresetFilterMode };
});

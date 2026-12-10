/**
 * @module tasks/project-list/filter-mode/unified
 */
jn.define('tasks/project-list/filter-mode/unified', (require, exports, module) => {
	const { SearchLayout } = require('layout/ui/search-bar');
	const { ListFilterEntry } = require('layout/ui/field-filter/entry');
	const { getProjectListFilterConfig } = require('tasks/project-list/filter-mode/config');

	/**
	 * Mode of the unified drawer, see `ProjectListFilterMode`. The magnifier is search only: the
	 * presets moved into the drawer.
	 *
	 * @implements {ProjectListFilterMode}
	 */
	class ProjectListUnifiedFilterMode
	{
		/**
		 * @param {ProjectListUnifiedFilterModeParams} params
		 */
		constructor({ layout, mode, userId, getCounterFilter, onApply })
		{
			this.layoutRef = layout;
			this.getCounterFilter = getCounterFilter;
			this.onApply = onApply;
			/** @type {ListFilterInstance} */
			this.filter = new ListFilterEntry(getProjectListFilterConfig({
				mode,
				onApply: () => this.onApply(),
				// the drawer replaces the stand-in with the filter itself
				onResolve: (filter) => {
					this.filter = filter;
				},
			}));

			// the magnifier belongs here and not to the filter: the filter is replaced by itself once
			// the drawer is loaded, and the button of the navigation bar outlives that replacement
			this.searchBar = new SearchLayout({
				layout,
				id: mode,
				cacheId: `${mode}_${userId}`,
				badgeCode: `${mode}_SearchButton`,
				disablePresets: true,
				useCache: {
					onSearch: false,
					onCancel: true,
				},
				onSearch: ({ text }) => this.applySearch(text),
				onCancel: ({ text }) => this.applySearch(text),
			});
		}

		load()
		{
			// nothing to load: the dictionary of the filter arrives with its drawer, and until then
			// the list is answered under the filter the storage shared with the web holds
			// (ProjectFilterState)
		}

		/**
		 * @private
		 * @param {string} text
		 */
		applySearch(text)
		{
			this.filter.setSearch(text);
			this.onApply();
		}

		getButtons()
		{
			return [
				this.searchBar.getSearchButton(),
				// the drawer opens over the layout of this screen, so it is opened from here
				this.filter.getMenuButton(() => {
					void this.filter.open(this.layoutRef);
				}),
			];
		}

		getRequestFilter()
		{
			return {
				...this.filter.getFieldValues(),
				...this.getCounterFilter(),
			};
		}

		getRequestPresetId()
		{
			return this.filter.getPresetId();
		}

		isPlainList()
		{
			return !this.filter.isActive();
		}
	}

	module.exports = { ProjectListUnifiedFilterMode };
});

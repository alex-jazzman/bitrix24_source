/**
 * @module tasks/layout/project/list-v2/src/unified-filter
 */
jn.define('tasks/layout/project/list-v2/src/unified-filter', (require, exports, module) => {
	const { SearchLayout } = require('layout/ui/search-bar');
	const { requireLazy } = require('require-lazy');
	const { ListFilterEntry } = require('layout/ui/field-filter/entry');
	const { FILTER_ACTION_PREFIX, ENTITY_SELECTORS, TASK_FIELD_ICONS } = require('tasks/unified-filter');

	const SEARCH_BUTTON_REF = 'tasks_project_list_v2_search';
	const FILTER_BUTTON_REF = 'tasks_project_list_v2_filter';

	/**
	 * Unified filter of the project screen (mode "new filters"), answering the same questions as the
	 * search bar of the preset mode (see ProjectListSearch): what the request carries, whether the
	 * list is narrowed, which buttons the navigation bar shows. The screen holds one of the two and
	 * asks it - the mode is chosen once, and removing the flag removes one of the two classes.
	 *
	 * Mirrors the legacy screen: the magnifier is search only, every other condition lives in the
	 * drawer. The configuration is handed to `ListFilterEntry` and not to a subclass of `ListFilter`:
	 * the screen starts with the stand-in, and the drawer graph arrives when the filter is opened.
	 */
	class ProjectListUnifiedFilter
	{
		/**
		 * @param {ProjectListSearchConfig} config
		 */
		constructor({ layout, onChange })
		{
			this.layoutRef = layout;
			this.onChange = onChange;
			/** @type {ListFilterInstance} */
			this.filter = new ListFilterEntry({
				actionPrefix: FILTER_ACTION_PREFIX,
				context: { listType: 'projects', groupId: 0 },
				// one map for every list of the module: the project fields live in it next to the task
				// ones, so the rows of this list read the way the rows of the dashboard do
				fieldIcons: TASK_FIELD_ICONS,
				entitySelectors: ENTITY_SELECTORS,
				buttonRef: FILTER_BUTTON_REF,
				// the drawer lives in `mobile` and arrives when the user opens the filter, so the bundle
				// of the screen holds the stand-in alone
				loadListFilter: () => requireLazy('layout/ui/field-filter/list'),
				onApply: () => this.onChange?.(),
				// the drawer replaces the stand-in with the filter itself
				onResolve: (filter) => {
					this.filter = filter;
				},
			});

			// the magnifier belongs here and not to the filter: the filter is replaced by itself once
			// the drawer is loaded, and the button of the navigation bar outlives that replacement
			this.searchLayout = new SearchLayout({
				layout,
				id: 'tasks_project_list_v2',
				cacheId: `tasks_project_list_v2_${env.userId}`,
				badgeCode: SEARCH_BUTTON_REF,
				disablePresets: true,
				useCache: {
					onSearch: false,
					onCancel: true,
				},
				onSearch: ({ text }) => this.onSearch(text),
				onCancel: ({ text }) => this.onSearch(text),
			});
		}

		/**
		 * @private
		 * @param {string} text
		 */
		onSearch(text)
		{
			this.filter.setSearch(text);
			this.onChange?.();
		}

		/**
		 * The search string travels inside the field map as FIND, so `searchString` stays empty: the
		 * server layers an explicit one on top of the map.
		 *
		 * @return {ProjectListSearchParams}
		 */
		getParams()
		{
			const { tmpFields, presetId } = this.filter.getRequestFields();

			return { tmpFields, presetId };
		}

		/**
		 * @return {boolean}
		 */
		isActive()
		{
			return this.filter.isActive();
		}

		/**
		 * @return {object[]}
		 */
		getButtons()
		{
			return [
				this.searchLayout.getSearchButton(),
				// the drawer opens over the layout of this screen, so it is opened from here
				this.filter.getMenuButton(() => {
					void this.filter.open(this.layoutRef);
				}),
			];
		}

		close()
		{
			this.searchLayout?.close?.();
		}
	}

	module.exports = { ProjectListUnifiedFilter };
});

/**
 * @module tasks/project-list/filter-mode/preset
 */
jn.define('tasks/project-list/filter-mode/preset', (require, exports, module) => {
	const { debounce } = require('utils/function');
	const { RunActionExecutor } = require('rest/run-action-executor');
	const { PresetList } = require('tasks/layout/presetList');
	const {
		ProjectListMode,
		ProjectListPreset,
		ProjectListCounter,
	} = require('tasks/project-list/filter-mode/values');

	/** How long the list waits after a keystroke before it is asked again. */
	const SEARCH_DELAY = 500;

	/** Height of the strip of presets inside the magnifier. */
	const PRESET_LIST_HEIGHT = 46;

	/**
	 * Mode of saved presets: the magnifier holds the presets of the list next to the search string,
	 * and both are kept in the legacy filter of the screen - the object the screen owns in both modes
	 * for its counters.
	 *
	 * @implements {ProjectListFilterMode}
	 */
	class ProjectListPresetFilterMode
	{
		/**
		 * @param {ProjectListPresetFilterModeParams} params
		 */
		constructor({ layout, filter, mode, onApply })
		{
			this.layoutRef = layout;
			this.filter = filter;
			this.mode = mode;
			this.onApply = onApply;
			this.presets = [];
			this.presetList = null;
			this.isSearchBound = false;
			this.debounceSearch = debounce(
				(text) => {
					this.filter.setSearchText(text);
					this.onApply();
				},
				SEARCH_DELAY,
				this,
			);
		}

		/**
		 * The presets are shown inside the magnifier, so they are asked for before it is opened.
		 */
		load()
		{
			const methodName = (
				this.mode === ProjectListMode.SCRUM ? 'getScrumListPresets' : 'getProjectListPresets'
			);

			new RunActionExecutor(`tasksmobile.Filter.${methodName}`)
				.setHandler((response) => {
					this.presets = response.data;
					this.presetList?.updateState({
						presets: this.presets,
						currentPreset: this.filter.getPreset(),
					});
				})
				.call(false)
			;
		}

		getButtons()
		{
			const isDefaultSearch = (
				this.filter.getPreset() === ProjectListPreset.default
				&& !this.filter.getSearchText()
			);

			return [
				{
					type: 'search',
					badgeCode: `${this.mode}_SearchButton`,
					accent: !isDefaultSearch,
					callback: () => this.showSearchBar(),
				},
			];
		}

		/**
		 * @private
		 */
		showSearchBar()
		{
			this.bindSearchEvents();

			this.presetList = new PresetList({
				presets: this.presets,
				currentPreset: this.filter.getPreset(),
			});
			this.presetList.on('presetSelected', (preset) => this.applyPreset(preset));

			this.layoutRef.search.text = this.filter.getSearchText();
			this.layoutRef.search.show(this.presetList, PRESET_LIST_HEIGHT);
		}

		/**
		 * @private
		 */
		bindSearchEvents()
		{
			if (this.isSearchBound)
			{
				return;
			}
			this.isSearchBound = true;

			this.layoutRef.search.mode = 'layout';
			this.layoutRef.search.on('textChanged', ({ text }) => this.debounceSearch(text));
			this.layoutRef.search.on('cancel', () => this.cancelSearch());
		}

		/**
		 * @private
		 */
		cancelSearch()
		{
			if (!this.filter.getSearchText() && this.filter.getPreset() === ProjectListPreset.default)
			{
				return;
			}

			this.filter.setSearchText('');
			this.filter.setPreset(ProjectListPreset.default);

			this.onApply();
		}

		/**
		 * A preset and a counter narrow the list to different things, so selecting one drops the other.
		 *
		 * @private
		 */
		applyPreset(preset)
		{
			if (preset.id === this.filter.getPreset())
			{
				this.filter.setPreset(ProjectListPreset.none);
			}
			else
			{
				this.filter.setPreset(preset.id);
				this.filter.setCounter(ProjectListCounter.none);
			}

			this.onApply();
		}

		getRequestFilter()
		{
			return this.filter.get();
		}

		getRequestPresetId()
		{
			return this.filter.getPreset();
		}

		isPlainList()
		{
			return this.filter.isDefaultPreset();
		}
	}

	module.exports = { ProjectListPresetFilterMode };
});

/**
 * @module tasks/project-list/filter-mode
 */
jn.define('tasks/project-list/filter-mode', (require, exports, module) => {
	const {
		ProjectListMode,
		ProjectListPreset,
		ProjectListCounter,
		COUNTERS_FIELD_ID,
	} = require('tasks/project-list/filter-mode/values');
	const { getProjectListFilterConfig, FILTER_BUTTON_REF } = require('tasks/project-list/filter-mode/config');
	const { ProjectListPresetFilterMode } = require('tasks/project-list/filter-mode/preset');
	const { ProjectListUnifiedFilterMode } = require('tasks/project-list/filter-mode/unified');

	/**
	 * The two modes of the filter of the project list, as the screen sees them: saved presets behind
	 * the magnifier, or the unified drawer. Everything the two do differently is answered through one
	 * interface (`ProjectListFilterMode` in `types.d.ts`) - what the magnifier is, which buttons the
	 * navigation bar shows, what the request carries, whether the answer is the plain list worth
	 * caching. The screen chooses a mode once and asks it; removing the flag after the rollout removes
	 * one of the two classes and no branch inside the screen.
	 *
	 * The counters of the "---" menu are not part of this: they narrow the list next to the filter and
	 * are asked of the legacy filter of the screen in both modes.
	 */
	module.exports = {
		ProjectListMode,
		ProjectListPreset,
		ProjectListCounter,
		COUNTERS_FIELD_ID,
		FILTER_BUTTON_REF,
		getProjectListFilterConfig,
		ProjectListPresetFilterMode,
		ProjectListUnifiedFilterMode,
	};
});

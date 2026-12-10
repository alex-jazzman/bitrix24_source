/**
 * @module tasks/project-list/filter-mode/values
 */
jn.define('tasks/project-list/filter-mode/values', (require, exports, module) => {
	/**
	 * Which list of the screen is shown: the projects of the user or the scrums. The value is the id
	 * of the screen as the native layer knows it - the badge codes and the caches of the search are
	 * named after it.
	 * @type {Readonly<Record<string, string>>}
	 */
	const ProjectListMode = Object.freeze({
		PROJECT: 'tasks_project',
		SCRUM: 'tasks_scrum',
	});

	/** Presets of the list as the legacy filter of the screen names them. */
	const ProjectListPreset = Object.freeze({
		none: 'none',
		default: 'my',
	});

	/** Counters of the "---" menu; they narrow the list next to the filter, in both of its modes. */
	const ProjectListCounter = Object.freeze({
		none: 'none',
		sonetTotalExpired: 'sonetTotalExpired',
		sonetTotalComments: 'sonetTotalComments',
		sonetForeignExpired: 'sonetForeignExpired',
		sonetForeignComments: 'sonetForeignComments',
		scrumTotalComments: 'scrumTotalComments',
		scrumForeignComments: 'scrumForeignComments',
	});

	/**
	 * The list as the unified filter addresses it (`TasksMobile\Filter\ListType`): the field
	 * dictionary and the saved filters of a scrum list are not those of a project list.
	 * @type {Readonly<Record<string, string>>}
	 */
	const LIST_TYPE_BY_MODE = Object.freeze({
		[ProjectListMode.PROJECT]: 'projects',
		[ProjectListMode.SCRUM]: 'scrum',
	});

	/**
	 * Counters remain a mechanism of their own in the "---" menu, so their descriptor is kept out of
	 * the filter form: otherwise two controls would write the same request key.
	 * @type {string}
	 */
	const COUNTERS_FIELD_ID = 'COUNTERS';

	module.exports = {
		ProjectListMode,
		ProjectListPreset,
		ProjectListCounter,
		LIST_TYPE_BY_MODE,
		COUNTERS_FIELD_ID,
	};
});

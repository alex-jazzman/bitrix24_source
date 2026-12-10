/**
 * @module tasks/unified-filter/src/field-icons
 */
jn.define('tasks/unified-filter/src/field-icons', (require, exports, module) => {
	const { Icon } = require('assets/icons');
	const { CommonFieldIcons } = require('layout/ui/field-filter/icons');

	/**
	 * Leading icons of the field rows the task lists name themselves, spread over the vocabulary
	 * the portal shares (`CommonFieldIcons`). Covers every field a task list of the portal always
	 * has - the lists of projects, scrums and groups the same filter serves among them. The drawer
	 * is shared between lists and knows no task field codes, so the map lives here. A field the map
	 * says nothing about - every dynamic `UF_*` among them - is left without an icon, there is no
	 * neutral stand-in.
	 * @type {FieldIcons}
	 */
	const TASK_FIELD_ICONS = {
		...CommonFieldIcons,

		// people around a task
		ROLEID: Icon.PERSON_CHECKS,
		ACCOMPLICE: Icon.PERSON,
		AUDITOR: Icon.OBSERVER,

		// where it belongs and how it is marked
		// the status of a task is an hourglass wherever the product draws it (tasks/v2 fields/status)
		STATUS: Icon.HOURGLASS,
		GROUP_ID: Icon.FOLDER,
		FLOW: Icon.BOTTLENECK,
		PARAMS: Icon.CHECK_LIST,
		PRIORITY: Icon.FIRE,
		MARK: Icon.LIKE,
		PROBLEM: Icon.ALERT,
		COMMENT_SEARCH_INDEX: Icon.MESSAGE,

		// time of a task
		CREATED_DATE: Icon.CALENDAR,
		CLOSED_DATE: Icon.CALENDAR_WITH_CHECKS,
		DATE_START: Icon.CALENDAR,
		START_DATE_PLAN: Icon.PLANNING,
		END_DATE_PLAN: Icon.PLANNING,
		ACTIVITY_DATE: Icon.PULSE,
		// the span the task spent in work and not its status: the hourglass is taken by the status
		ACTIVE: Icon.CLOCK,
		ALLOW_TIME_TRACKING: Icon.TIMER,
		// a task that repeats itself, drawn the way the list of templates draws one
		REGULARITY: Icon.REPEAT,

		// lists of projects, scrums and groups
		OWNER: Icon.CROWN,
		MEMBER: Icon.THREE_PERSONS,
		PROJECT: Icon.FOLDER,
		SCRUM: Icon.SCRUM,
		PROJECT_DATE: Icon.CALENDAR,
		VISIBLE: Icon.EARTH,
		// an archived project, and not a task that is over
		CLOSED: Icon.BOX_WITH_LID,
		LANDING: Icon.SHARE,
		FAVORITES: Icon.FAVORITE,
		COUNTERS: Icon.ALERT,
		COMMON_COUNTERS: Icon.ALERT,
	};

	module.exports = { TASK_FIELD_ICONS };
});

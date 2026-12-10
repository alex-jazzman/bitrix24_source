/**
 * @module tasks/layout/dashboard/filter-mode/empty-list-case
 */
jn.define('tasks/layout/dashboard/filter-mode/empty-list-case', (require, exports, module) => {
	const { BaseEnum } = require('utils/enums/base');

	/**
	 * Why the list of the screen came back empty, as far as the filter can tell.
	 *
	 * The screen turns the answer into a text and a picture: the rest of the story - which stage of
	 * the kanban is open, whether this is a collab - the filter knows nothing about, and the words
	 * are the same whichever mode narrowed the list. So the reasons live in the modes and the words
	 * live in the screen, instead of each mode writing the empty screen of its own.
	 *
	 * @extends {BaseEnum<EmptyListCase>}
	 */
	class EmptyListCase extends BaseEnum
	{
		/** the conditions found nothing */
		static NOTHING_FOUND = new EmptyListCase('NOTHING_FOUND', 'nothing_found');

		/** nothing is narrowed, so the empty list is about the view and not about the filter */
		static NOT_NARROWED = new EmptyListCase('NOT_NARROWED', 'not_narrowed');

		/** the default preset of the list found nothing (the mode of presets only) */
		static DEFAULT_PRESET = new EmptyListCase('DEFAULT_PRESET', 'default_preset');

		/** a preset of the user found nothing, and it has a name to show (the mode of presets only) */
		static NAMED_PRESET = new EmptyListCase('NAMED_PRESET', 'named_preset');
	}

	module.exports = {
		EmptyListCase: EmptyListCase.export(),
	};
});

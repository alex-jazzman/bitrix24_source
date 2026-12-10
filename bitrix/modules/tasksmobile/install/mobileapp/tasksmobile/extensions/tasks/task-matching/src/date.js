/**
 * @module tasks/task-matching/date
 */
jn.define('tasks/task-matching/date', (require, exports, module) => {
	const { Type } = require('type');
	const { DateBoundaryPreset } = require('layout/ui/field-filter/values');

	const MS_PER_SECOND = 1000;
	const MS_PER_DAY = 86_400_000;

	const toTimestamp = (value) => {
		if (Type.isDate(value))
		{
			return value.getTime();
		}

		const number = Number(value);

		return Number.isFinite(number) ? number : null;
	};

	const startOfDay = (timestamp) => {
		const date = new Date(timestamp);
		date.setHours(0, 0, 0, 0);

		return date.getTime();
	};

	/**
	 * The moment an upper boundary of a period ends at. A boundary the user gave no time to is a day
	 * and not a midnight, and the server closes it at the end of that day (`Options::calcDates`,
	 * DateType::RANGE, `offset('1 days - 1 second')`); a boundary carrying a time stays the moment it
	 * names, the way the same branch keeps it.
	 *
	 * @param {number} timestamp
	 * @return {number}
	 */
	const endOfBoundary = (timestamp) => (
		timestamp === startOfDay(timestamp) ? timestamp + MS_PER_DAY - MS_PER_SECOND : timestamp
	);

	/**
	 * Only presets carrying explicit boundaries are evaluated offline: the rest are resolved
	 * server-side against the portal calendar, and guessing them here would filter tasks in
	 * or out differently from the list itself.
	 *
	 * @param {number|null|undefined} seconds task field value (unix seconds)
	 * @param {{ preset: string, from: *, to: * }} value
	 * @return {boolean}
	 */
	const matchDate = (seconds, value) => {
		if (!DateBoundaryPreset.isDefined(value?.preset))
		{
			return false;
		}

		if (!seconds)
		{
			return false;
		}

		const timestamp = Number(seconds) * MS_PER_SECOND;
		const from = toTimestamp(value.from);
		const to = toTimestamp(value.to);

		if (value.preset === DateBoundaryPreset.EXACT.getValue())
		{
			if (from === null)
			{
				return false;
			}

			const dayStart = startOfDay(from);

			return timestamp >= dayStart && timestamp < dayStart + MS_PER_DAY;
		}

		if (from !== null && timestamp < from)
		{
			return false;
		}

		return !(to !== null && timestamp > endOfBoundary(to));
	};

	/**
	 * A matcher of one date field of the task model, ready for the map of the fields.
	 *
	 * @param {string} taskField
	 * @return {function(TaskReduxModel, object): boolean}
	 */
	const dateFieldMatcher = (taskField) => (task, value) => matchDate(task[taskField], value);

	module.exports = { matchDate, dateFieldMatcher };
});

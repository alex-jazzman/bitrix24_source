/**
 * @module tasks/task-matching/multi-value
 */
jn.define('tasks/task-matching/multi-value', (require, exports, module) => {
	const { Type } = require('type');

	/**
	 * The value of a field that may hold one item or many: the drawer keeps a single choice as the
	 * value itself and a multiple one as an array, and both have to be answered the same way.
	 *
	 * @param {*} value
	 * @return {Array}
	 */
	const toArray = (value) => (Type.isArray(value) ? value : [value]);

	/**
	 * Whether the value names this id. Compared as text: an id read out of the storage shared with
	 * the web is a string, and the same id of a task model is a number.
	 *
	 * @param {*} value
	 * @param {*} id
	 * @return {boolean}
	 */
	const includesId = (value, id) => toArray(value).some((item) => String(item) === String(id));

	module.exports = { toArray, includesId };
});

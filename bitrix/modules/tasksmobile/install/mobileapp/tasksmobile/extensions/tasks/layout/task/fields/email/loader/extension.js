/**
 * @module tasks/layout/task/fields/email/loader
 */
jn.define('tasks/layout/task/fields/email/loader', (require, exports, module) => {
	const { Type } = require('type');
	// the module object, not the function out of it: the lazy loader is replaced in tests,
	// and a binding captured here would keep pointing at the original
	const lazy = require('require-lazy');

	const EMAIL_FIELD_EXTENSION = 'tasks:layout/task/fields/email';

	let loadedField = null;

	// Type.isStringFilled only rejects an empty string, and a letter reaches the card with whatever
	// its sender put in the header: a link of spaces alone would leave the block tappable towards nothing.
	const hasText = (value) => Type.isStringFilled(value) && value.trim() !== '';

	/**
	 * Whether the letter of a task is one the card can open. The predicate lives beside the loader
	 * and not inside the field: this is what the card asks before deciding to load anything.
	 *
	 * @param {?Object} email
	 * @return {boolean}
	 */
	const isTaskEmailValid = (email) => Type.isPlainObject(email) && hasText(email.link);

	/**
	 * Loads the email field and answers whether the card may place the block.
	 *
	 * The block is optional twice over: the feature has to be on, and the task has to carry a letter
	 * worth opening. A task without one - which is most of them - loads nothing at all, so the card
	 * never waits for an extension it has no use for.
	 *
	 * requireLazy() swallows a load failure and answers undefined, so the field is kept here and
	 * handed out from here: the form asks for what has arrived instead of requiring the extension a
	 * second time, and a field that never arrived is simply a card without the block.
	 *
	 * @param {boolean} isFeatureEnabled
	 * @param {?Object} email
	 * @return {Promise<boolean>}
	 */
	const loadTaskEmailField = async (isFeatureEnabled, email) => {
		if (isFeatureEnabled !== true || !isTaskEmailValid(email))
		{
			return false;
		}

		// no loading indicator over the whole app: the block is an optional part of a card the user
		// is already waiting for, and the indicator of requireLazy() is modal and abortable by a tap.
		// Asking a second time costs a lookup in the module map, not a second fetch.
		const extension = await lazy.requireLazy(EMAIL_FIELD_EXTENSION, false);
		loadedField = extension?.EmailField ?? null;

		return loadedField !== null;
	};

	/**
	 * The loaded field, or null while nothing has loaded it.
	 *
	 * @return {Function|null}
	 */
	const getTaskEmailField = () => loadedField;

	module.exports = {
		EMAIL_FIELD_EXTENSION,
		isTaskEmailValid,
		loadTaskEmailField,
		getTaskEmailField,
	};
});

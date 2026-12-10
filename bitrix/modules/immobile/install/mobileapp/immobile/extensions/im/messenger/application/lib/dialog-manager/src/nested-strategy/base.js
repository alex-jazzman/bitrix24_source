/**
 * @module im/messenger/application/lib/dialog-manager/src/nested-strategy/base
 */
jn.define('im/messenger/application/lib/dialog-manager/src/nested-strategy/base', (require, exports, module) => {
	/**
	 * @abstract
	 * @class BaseNestedStrategy
	 *
	 * A nested strategy raises whatever the dialog being opened belongs to — the tab navigation of
	 * a project, the channel of a comment chat — before the dialog itself is opened.
	 *
	 * Conditions of the strategies are explicit and mutually exclusive over {@link NestedStrategyFacts},
	 * so the order of the list in the manager means nothing. Facts come from the open context and not
	 * from the helper: the helper is null whenever a chat opens by chatType alone with no model
	 * loaded, and every strategy has to survive that.
	 */
	class BaseNestedStrategy
	{
		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {boolean}
		 */
		shouldApply(dialogHelper, facts)
		{
			throw new Error('BaseNestedStrategy: shouldApply must be implemented');
		}

		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {Promise<void>}
		 */
		async execute(dialogHelper, facts)
		{
			throw new Error('BaseNestedStrategy: execute must be implemented');
		}
	}

	module.exports = { BaseNestedStrategy };
});

/**
 * @module im/messenger/controller/chat-composer/lib/element/rule-divider
 */
jn.define('im/messenger/controller/chat-composer/lib/element/rule-divider', (require, exports, module) => {
	const { Theme } = require('im/lib/theme');

	/**
	 * The line between two neighbouring rows of a settings card.
	 */
	function RuleDivider()
	{
		return View({
			style: {
				width: '100%',
				bottom: 0,
				borderBottomWidth: 1,
				borderBottomColor: Theme.color.bgSeparatorPrimary.toHex(),
			},
		});
	}

	module.exports = { RuleDivider };
});

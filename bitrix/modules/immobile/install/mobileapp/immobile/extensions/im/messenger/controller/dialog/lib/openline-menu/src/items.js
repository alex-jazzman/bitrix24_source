/**
 * @module im/messenger/controller/dialog/lib/openline-menu/src/items
 */
jn.define('im/messenger/controller/dialog/lib/openline-menu/src/items', (require, exports, module) => {
	const { Type } = require('type');
	const { Icon } = require('assets/icons');

	const OpenlineHeaderMenuSectionCode = Object.freeze({
		actions: 'openline_actions',
		spam: 'openline_spam',
	});

	// The popup menu keeps its sections in the order they first appeared, so both are declared upfront.
	const OpenlineHeaderMenuSections = Object.freeze([
		Object.freeze({ id: OpenlineHeaderMenuSectionCode.actions }),
		Object.freeze({ id: OpenlineHeaderMenuSectionCode.spam }),
	]);

	const OpenlineHeaderMenuIcon = Object.freeze({
		answer: Icon.REPLY,
		skip: Icon.NEXT,
		transfer: Icon.FORWARD,
		finish: Icon.CIRCLE_CHECK,
		spam: Icon.ALERT_ACCENT,
	});

	const LOC_KEYS = Object.freeze({
		answer: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_ANSWER',
		skip: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_SKIP',
		transfer: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_TRANSFER',
		finish: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_FINISH',
		spam: 'IMMOBILE_MESSENGER_DIALOG_OPENLINE_MENU_SPAM',
	});

	/**
	 * @desc The items of the "more" menu in the header of the openline chat, built from the operator actions.
	 */
	class OpenlineHeaderMenu
	{
		/**
		 * @param {Array<OpenlineOperatorAction>} actions
		 * @return {Array<OpenlineHeaderMenuItem>}
		 */
		static buildItems(actions)
		{
			if (!Type.isArray(actions))
			{
				return [];
			}

			return actions
				.filter((action) => Type.isStringFilled(LOC_KEYS[action]))
				.map((action) => {
					const isSpam = action === 'spam';

					return {
						action,
						locKey: LOC_KEYS[action],
						testId: `dialog-header-menu-openline-${action}`,
						sectionCode: isSpam ? OpenlineHeaderMenuSectionCode.spam : OpenlineHeaderMenuSectionCode.actions,
						isDestructive: isSpam,
					};
				});
		}
	}

	module.exports = {
		OpenlineHeaderMenu,
		OpenlineHeaderMenuSections,
		OpenlineHeaderMenuIcon,
	};
});

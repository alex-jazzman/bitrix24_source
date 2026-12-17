/**
 * @module actions/go-to-web
 */
jn.define('actions/go-to-web', (require, exports, module) => {
	const { inAppUrl } = require('in-app-url');
	const { highlightMoreMenuItem } = require('actions/more-menu-highlight');

	const GO_TO_WEB_ITEM_ID = 'go_to_web';
	const GO_TO_WEB_PATH = '/settings/go-to-web';

	/**
	 * Leads to «Log in from a computer»: highlights its item in the More menu, so the person learns where it
	 * lives, and opens the screen itself when the menu cannot be asked.
	 *
	 * @param {GoToWebParams} params
	 */
	const openGoToWeb = ({ analyticsSection }) => {
		let highlighted = false;
		try
		{
			highlighted = highlightMoreMenuItem(GO_TO_WEB_ITEM_ID) === true;
		}
		catch (error)
		{
			console.error(error);
		}

		if (!highlighted)
		{
			inAppUrl.open(GO_TO_WEB_PATH, { analyticsSection });
		}
	};

	module.exports = { openGoToWeb };
});

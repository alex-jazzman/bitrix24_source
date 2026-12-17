/**
 * @module actions/intranet-invite
 */
jn.define('actions/intranet-invite', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { requireLazy } = require('require-lazy');
	const { Type } = require('type');

	const INVITE_OPENER = 'intranet:invite-opener-new';

	/**
	 * Opens the invitation of colleagues to the portal from any surface: a banner, a push, a slider. The opener
	 * lives in intranetmobile and loads lazily; a portal without it opens nothing and the caller goes on.
	 *
	 * @param {IntranetInviteParams} params
	 * @return {Promise<boolean>} whether the invitation was asked to open
	 */
	const openIntranetInvite = async ({ analyticsSection }) => {
		try
		{
			const opener = await requireLazy(INVITE_OPENER);
			if (!Type.isFunction(opener?.openIntranetInviteWidget))
			{
				return false;
			}

			opener.openIntranetInviteWidget({ analytics: new AnalyticsEvent().setSection(analyticsSection) });

			return true;
		}
		catch (error)
		{
			console.error(error);

			return false;
		}
	};

	module.exports = { openIntranetInvite };
});

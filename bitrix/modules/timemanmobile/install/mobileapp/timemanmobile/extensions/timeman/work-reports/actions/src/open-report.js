/**
 * @module timeman/work-reports/actions/src/open-report
 */
jn.define('timeman/work-reports/actions/src/open-report', (require, exports, module) => {
	const { getFeatureFlags, FeatureFlagType } = require('feature-flag');
	const { ComponentHelper } = require('helpers/component');
	const { Color } = require('tokens');
	const { Type } = require('type');

	const CARD_COMPONENT_NAME = 'timeman:work-report-detail';

	/**
	 * A second command for the same report, arriving while the first card is still on its way to the
	 * screen, would leave one card standing on top of the other. The native open answers nothing when it
	 * is done, so the id is held for a window wide enough to cover it and is released on its own: a card
	 * that never appeared must not lock its report out for the rest of the session.
	 */
	const REPEAT_OPEN_GUARD_MS = 1000;

	const reportIdsBeingOpened = new Set();

	/**
	 * The report card addressed by ids, the way a notification and a link address a report. Both callers
	 * run outside the UI context, where a widget opened from here never reaches the screen and its promise
	 * settles neither way, so the card is opened as a component of its own, allowed into the active
	 * navigation stack.
	 *
	 * The report is loaded by that component, and the message about a report nobody may read or one that
	 * is not there is shown by it as well: told from here, the message would be as invisible as the card.
	 *
	 * Every way into the card passes here, so the availability of the reports domain is read here as well,
	 * and the caller keeps no gate of its own. A link the card cannot serve opens the portal page it
	 * points at - what the tap did before the app began to intercept it; a command carrying no address
	 * has nothing to fall back to and ends here.
	 *
	 * @param {OpenReportParams} params
	 * @returns {Promise<void>}
	 */
	async function openReport({ reportId, userId, url } = {})
	{
		if (!isPositiveInteger(reportId) || reportIdsBeingOpened.has(reportId))
		{
			return;
		}

		reportIdsBeingOpened.add(reportId);
		setTimeout(() => reportIdsBeingOpened.delete(reportId), REPEAT_OPEN_GUARD_MS);

		const canShowCard = await areWorkReportsAvailable();

		if (!canShowCard)
		{
			openPortalPage(url);

			return;
		}

		// the component code is the same for every report: the card is created on each open and none of
		// them is a persistent screen, so there is nothing to tell apart by id
		ComponentHelper.openLayout({
			name: CARD_COMPONENT_NAME,
			canOpenInDefault: true,
			componentParams: {
				reportId,
				userId: isPositiveInteger(userId) ? userId : 0,
			},
			widgetParams: {
				backgroundColor: Color.bgContentSecondary.toHex(),
			},
		});
	}

	/**
	 * The AI flag is left out on purpose: reports without AI are a supported scheme, and the card reads
	 * the scheme from the server settings itself. A refused read is the same answer as a flag that is
	 * off - the card would have nothing to show either way.
	 *
	 * @returns {Promise<boolean>}
	 */
	async function areWorkReportsAvailable()
	{
		try
		{
			const { data } = await getFeatureFlags();

			return Boolean(data?.[FeatureFlagType.WORK_REPORTS]);
		}
		catch (error)
		{
			console.error(error);

			return false;
		}
	}

	/**
	 * The shared `in-app-url/portal-page` is deliberately not required here: the reports domain has to
	 * keep loading on a portal whose `mobile` module is older than that extension.
	 *
	 * @param {string} [url]
	 */
	function openPortalPage(url)
	{
		if (Type.isStringFilled(url))
		{
			PageManager.openPage({ bx24ModernStyle: true, url });
		}
	}

	/**
	 * @param {any} value
	 * @returns {boolean}
	 */
	function isPositiveInteger(value)
	{
		return Type.isInteger(value) && value > 0;
	}

	module.exports = {
		openReport,
	};
});

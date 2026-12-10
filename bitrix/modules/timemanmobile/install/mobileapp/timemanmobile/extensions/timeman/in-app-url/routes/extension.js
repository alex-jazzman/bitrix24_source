/**
 * @module timeman/in-app-url/routes
 */
jn.define('timeman/in-app-url/routes', (require, exports, module) => {
	const { openPortalPage } = require('in-app-url/portal-page');
	const { requireLazy } = require('require-lazy');
	const { toNumber } = require('utils/number');

	const WORK_REPORTS_ACTIONS = 'timeman:work-reports/actions';

	// Both ids of a work report link live in its hash fragment: the page carries no query string at
	// all, and query parsing cuts the fragment off anyway. Patterns are matched against the whole
	// address, so the fragment is read here as ordinary route parameters. The path is the default of
	// the timeman option WORK_REPORT_PATH, the only value of it a client knows.
	const WORK_REPORT_PATTERN = '/timeman/work_report\\.php#user_id=:userId&report=:reportId';

	// The owner is a hint the server restores from the stored row, so a link naming the report alone -
	// or naming the owner after it - is served just the same.
	const REPORT_ONLY_PATTERN = '/timeman/work_report\\.php#report=:reportId';

	/**
	 * The entry point lives in the reports domain and is taken on demand: this registrar is in the
	 * bundle of every cold start, and a static dependency would drag the whole domain in with it.
	 * A portal without the domain answers with undefined rather than a rejection.
	 *
	 * @return {Promise<Function|undefined>}
	 */
	const loadOpenReport = async () => {
		// no loading indicator: tapping it aborts the load into the very same undefined as a missing
		// extension, and the link would then open nothing at all
		const { openReport } = await requireLazy(WORK_REPORTS_ACTIONS, false) ?? {};

		return openReport;
	};

	/**
	 * @param {InAppUrl} inAppUrl
	 */
	module.exports = (inAppUrl) => {
		inAppUrl
			.addRoute(WORK_REPORT_PATTERN)
			.addRoute(REPORT_ONLY_PATTERN)
			.handler(async ({ userId, reportId }, { context, url }) => {
				const report = toNumber(reportId);
				const owner = toNumber(userId);
				const openReport = report > 0 ? await loadOpenReport() : null;

				if (!openReport)
				{
					openPortalPage(url, context);

					return;
				}

				await openReport({ reportId: report, userId: owner, url });
			})
			.name('timeman:work-report');
	};
});

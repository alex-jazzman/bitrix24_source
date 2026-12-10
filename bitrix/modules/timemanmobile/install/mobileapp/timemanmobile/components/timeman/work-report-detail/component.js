(async () => {
	const require = (extension) => jn.require(extension);
	const { showErrorToast } = require('toast');
	const { WorkReportsApi } = require('timeman/work-reports/api');
	const { Loc } = require('timeman/work-reports/loc');
	const { WorkReportDetail } = require('timeman/work-reports/review/detail');

	const reportId = BX.componentParameters.get('reportId', 0);
	const userId = BX.componentParameters.get('userId', 0);

	try
	{
		const { item, settings } = await (new WorkReportsApi()).getReport({ reportId, userId });

		// The period the card is named by is known only once the report is there, so the widget is titled here.
		layout.setTitle({ text: WorkReportDetail.getTitle(item) });
		layout.showComponent(new WorkReportDetail({ item, settings }));
	}
	catch (error)
	{
		console.error(error);

		// The toast is asked for before the widget goes: closing it takes this context down with it.
		showErrorToast({ message: Loc.getMessage('M_TIMEMAN_WORK_REPORTS_OPEN_REPORT_ERROR') });
		layout.back();
	}
})();

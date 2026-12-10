/**
 * @module tariff-plan-table
 */
jn.define('tariff-plan-table', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');
	const { BaseTariffPlanWindowComponent, openTariffPlanCheckout, BridgeEvent } = require('tariff-plan-checkout');
	const { normalizeTableScenario, buildTableQuery } = require('tariff-plan-table/src/scenario');

	const WINDOW_TITLE = Loc.getMessage('TARIFF_PLAN_TABLE_WINDOW_TITLE');

	/**
	 * @typedef {import('./types').TariffPlanTableProps} TariffPlanTableProps
	 * @extends {BaseTariffPlanWindowComponent<TariffPlanTableProps>}
	 *
	 * Tariff plan table screen: a WebView with the tariff comparison table plus the
	 * bridge glue to open checkout. Chrome-agnostic on purpose — the caller owns the
	 * surrounding widget's title and buttons (see openTariffPlanTable() below).
	 */
	class TariffPlanTableComponent extends BaseTariffPlanWindowComponent
	{
		// The table URL is built from the allowlisted scenario and current theme,
		// unlike checkout's URL supplied directly in props.
		getUrl()
		{
			return `${currentDomain}/mobile/bitrix24/index.php?${buildTableQuery(AppTheme.id || '', this.props)}`;
		}

		handleEvent({ name, payload })
		{
			if (name !== BridgeEvent.OPEN_CHECKOUT)
			{
				return;
			}

			openTariffPlanCheckout({
				product: payload.product,
				parentWidget: this.layout,
			});
		}
	}

	// parentWidget is required when the caller itself lives in an opened widget; entry
	// points calling this directly pass nothing and open from PageManager.
	function openTariffPlanTable({ parentWidget, tariffSelection, purchaseAction, tariffFocus } = {})
	{
		const opener = parentWidget || PageManager;
		const scenario = normalizeTableScenario({ tariffSelection, purchaseAction, tariffFocus });

		return opener.openWidget('layout', {
			modal: true,
			titleParams: {
				text: WINDOW_TITLE,
				type: 'wizard',
			},
		}).then((widget) => {
			widget.setRightButtons([
				{
					type: 'cross',
					callback: () => widget.close(),
				},
			]);
			widget.setLeftButtons([]);
			widget.showComponent(new TariffPlanTableComponent({
				layout: widget,
				testId: 'tariff-plan-table',
				tariffSelection: scenario.tariffSelection,
				purchaseAction: scenario.purchaseAction,
				tariffFocus: scenario.tariffFocus,
			}));
		}).catch(console.error);
	}

	module.exports = {
		TariffPlanTableComponent,
		openTariffPlanTable,
	};
});

/* eslint-disable */
(function (currency, main_core) {
	'use strict';

	class StoreSaleChartManager {
		#storeSaleChart;
		#boardId;
		#board;
		#widgetId;
		#widget;
		constructor(props) {
			if (props.chartProps.detailSliderUrl) {
				this.detailSliderUrl = props.chartProps.detailSliderUrl;
				props.chartProps.onChartClick = this.openDetailSlider.bind(this);
			}
			this.#widgetId = props.widgetId;
			this.#boardId = props.boardId;
			this.#board = BX.VisualConstructor.BoardRepository.getBoard(this.#boardId);
			this.#widget = this.#board.dashboard.getWidget(this.#widgetId);
			this.#storeSaleChart = new BX.Catalog.StoreSaleChart(props.chartProps);
			this.updateWidgetTitle();
		}
		updateWidgetTitle() {
			BX.clean(this.#widget.layout.titleContainer);
			this.#widget.layout.titleContainer.appendChild(main_core.Tag.render`
		<div class="chart-header">
			<div>${this.#widget.config.title}</div>
			${this.#storeSaleChart.getHelpdeskButton('16863272')}
		</div>
		`);
			this.#widget.layout.titleContainer.style.width = '100%';
		}
		openDetailSlider() {
			BX.SidePanel.Instance.open(this.detailSliderUrl, {
				title: BX.message('CATALOG_REPORT_STORE_SALE_CHART_STORES_SLIDER_ARIA'),
				cacheable: false,
				allowChangeTitle: false,
				allowChangeHistory: false
			});
		}
	}
	main_core.Reflection.namespace('BX.Catalog.Report').StoreSaleChartManager = StoreSaleChartManager;

})(BX, BX);
//# sourceMappingURL=script.js.map

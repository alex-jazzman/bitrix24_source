/* eslint-disable */
(function (currency, main_core) {
	'use strict';

	class StoreStockChartManager {
		#storeStockChart;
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
			this.#storeStockChart = new BX.Catalog.StoreStockChart(props.chartProps);
			this.updateWidgetTitle();
		}
		openDetailSlider() {
			BX.SidePanel.Instance.open(this.detailSliderUrl, {
				title: BX.message('CATALOG_REPORT_STORE_STOCK_SALECHART_STORES_SLIDER_ARIA'),
				cacheable: false,
				allowChangeTitle: false,
				allowChangeHistory: false
			});
		}
		updateWidgetTitle() {
			BX.clean(this.#widget.layout.titleContainer);
			this.#widget.layout.titleContainer.appendChild(main_core.Tag.render`
		<div class="chart-header">
			<div>${this.#widget.config.title}</div>
			${this.#storeStockChart.getHelpdeskButton('15503856')}
		</div>
		`);
			this.#widget.layout.titleContainer.style.width = '100%';
		}
	}
	main_core.Reflection.namespace('BX.Catalog.Report').StoreStockChartManager = StoreStockChartManager;

})(BX, BX);
//# sourceMappingURL=script.js.map

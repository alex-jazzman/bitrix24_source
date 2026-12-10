/* eslint-disable */
(function (main_core) {
	'use strict';

	class StoreStockGrid {
		#productListSliderUrl;
		#productListSliderFilter;
		constructor(options) {
			this.#productListSliderUrl = options.productListSliderUrl;
			this.#productListSliderFilter = options.productListSliderFilter;
		}
		openStoreProductListGrid(storeId) {
			BX.SidePanel.Instance.open(`${this.#productListSliderUrl}?storeId=${storeId}`, {
				title: BX.message('CATALOG_REPORT_STORE_STOCK_PRODUCTS_SLIDER_ARIA'),
				requestMethod: "post",
				requestParams: {
					filter: this.#productListSliderFilter,
					openedFromReport: true
				},
				cacheable: false
			});
		}
	}
	main_core.Reflection.namespace('BX.Catalog.Report.StoreStock').StoreGrid = StoreStockGrid;

})(BX);
//# sourceMappingURL=script.js.map

//@flow

import {Reflection} from "main.core";

type Options = {
	productListSliderUrl: string,
	productListSliderFilter: Object,
	gridId: string,
};

class StoreStockGrid
{
	#productListSliderUrl: string;
	#productListSliderFilter: Object;

	constructor(options: Options)
	{
		this.#productListSliderUrl = options.productListSliderUrl;
		this.#productListSliderFilter = options.productListSliderFilter;
	}

	openStoreProductListGrid(storeId: number)
	{
		BX.SidePanel.Instance.open(`${this.#productListSliderUrl}?storeId=${storeId}`,
			{
				title: BX.message('CATALOG_REPORT_STORE_STOCK_PRODUCTS_SLIDER_ARIA'),
				requestMethod: "post",
				requestParams: {
					filter: this.#productListSliderFilter,
					openedFromReport: true,
				},
				cacheable: false,
			});
	}
}

Reflection.namespace('BX.Catalog.Report.StoreStock').StoreGrid = StoreStockGrid;

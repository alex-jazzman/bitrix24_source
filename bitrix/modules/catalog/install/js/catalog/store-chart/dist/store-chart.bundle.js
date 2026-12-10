/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, currency_currencyCore) {
	'use strict';

	class StackedBarChart {
		#chartId;
		#chart;
		#chartPopup;
		#isChartCommon;
		#onChartClick;
		#onSeriesLabelLoadHandler;
		#legendIsPrepared = false;
		#axes = {
			categoryAxis: am4charts.CategoryAxis,
			valueAxis: am4charts.ValueAxis
		};
		#seriesList = [];
		#seriesLoadedLen = 0;
		#isPopupEnabled;
		constructor(props) {
			this.#isPopupEnabled = props?.isPopupEnabled;
			this.#chartPopup = null;
			this.#onChartClick = props.onChartClick;
			this.#onSeriesLabelLoadHandler = props?.onSeriesLabelLoad;
			this.#initializeChart(props.chartProps);
		}
		#initializeChart(chartProps) {
			window.am4core.useTheme(am4themes_animated);
			this.#chartId = chartProps.id;
			this.#chart = am4core.create(this.#chartId, am4charts.XYChart);
			this.#chart.data = [];
			this.#chart.zoomOutButton.readerTitle = main_core.Loc.getMessage('STORE_CHART_ZOOMOUT_TITLE');
			this.#chart.legend = new am4charts.Legend();
			this.#chart.legend.position = 'bottom';
			this.#initAxes();
			this.#initColumnsData(chartProps.columns);
			this.#initSeries(chartProps.seriesList);
			if (chartProps.isCommonChart) {
				this.#axes.categoryAxis.renderer.labels.template.html = chartProps.label;
			}
			this.#chart.events.on("inited", () => {
				this.#onChartLoaded();
			});
			this.#renderAccessibleSummary(chartProps);
		}

		/**
		 * The chart is drawn on a canvas-like SVG: screen readers get its name and a text list of the values.
		 */
		#renderAccessibleSummary(chartProps) {
			const container = document.getElementById(chartProps.id);
			if (!container || !chartProps.accessibleName) {
				return;
			}
			this.#chart.readerTitle = chartProps.accessibleName;
			const formatValue = chartProps.formatValue ?? (value => String(value));
			const summary = main_core.Tag.render`<ul class="catalog-store-chart-summary"></ul>`;
			summary.setAttribute('aria-label', chartProps.accessibleName);
			chartProps.columns.forEach(column => {
				chartProps.seriesList.forEach(series => {
					if (column[series.id] === undefined) {
						return;
					}
					const item = main_core.Tag.render`<li></li>`;
					const replacements = {
						'#STORE_NAME#': column.name,
						'#SERIES#': series.title,
						'#VALUE#': StackedBarChart.toPlainText(formatValue(Number(column[series.id])))
					};
					item.textContent = main_core.Type.isStringFilled(column.name) ? main_core.Loc.getMessage('CATALOG_STORE_CHART_COLUMN_ARIA', replacements) : main_core.Loc.getMessage('CATALOG_STORE_CHART_TOTAL_ARIA', replacements);
					summary.append(item);
				});
			});
			container.after(summary);
		}
		#initColumnsTitle() {
			this.#chart.data.forEach(columnData => {
				this.#axes.categoryAxis.dataItemsByCategory.getKey(columnData['id']).text = columnData['name'];
			});
		}
		#initAxes() {
			this.#axes.categoryAxis = this.#chart.xAxes.push(new am4charts.CategoryAxis());
			this.#axes.categoryAxis.dataFields.category = 'id';
			this.#axes.categoryAxis.renderer.grid.template.opacity = 0;
			this.#axes.valueAxis = this.#chart.yAxes.push(new am4charts.ValueAxis());
			this.#axes.valueAxis.min = 0;
			this.#axes.valueAxis.renderer.grid.template.opacity = 0;
			this.#axes.valueAxis.renderer.ticks.template.strokeOpacity = 0.5;
			this.#axes.valueAxis.renderer.ticks.template.length = 10;
			this.#axes.valueAxis.renderer.line.strokeOpacity = 0.5;
			this.#axes.valueAxis.renderer.baseGrid.disabled = true;
			this.#axes.valueAxis.renderer.minGridDistance = 40;
			this.#axes.valueAxis.calculateTotals = true;

			// some space needed for the total label
			this.#axes.categoryAxis.renderer.labels.template.marginRight = 40;
		}
		#initColumnsData(columnsData) {
			this.#chart.data = columnsData.map(columnData => {
				columnData.id = columnData.id ? columnData.id : BX.util.getRandomString(4);
				return columnData;
			});
		}
		#initSeries(seriesList) {
			const emptySeries = StackedBarChart.createSeries({
				id: 5,
				title: 'empty',
				color: '#ffffff'
			});
			emptySeries.hiddenInLegend = true;
			emptySeries.maskBullets = false;
			this.#chart.series.push(emptySeries);
			seriesList.sort((firstSeries, secondSeries) => {
				if (!firstSeries.weight) {
					return -1;
				}
				if (firstSeries.weight < secondSeries.weight) {
					return 1;
				} else if (firstSeries.weight > secondSeries.weight) {
					return -1;
				}
				return 0;
			});
			seriesList.forEach(seriesData => {
				const seriesObject = this.#chart.series.push(StackedBarChart.createSeries(seriesData));
				this.#seriesList[seriesData.id] = [seriesData, seriesObject];
				this.#seriesLoadedLen++;
				seriesObject.events.on("inited", eventObject => {
					this.#onSeriesLoaded(eventObject.target, seriesData.id);
				}, this);
			});
		}
		#onSeriesLoaded(event, seriesId) {
			if (this.#chart.legend.labels.values.length === this.#seriesLoadedLen) {
				this.#prepareChartLegend();
			}
			if (this.#isPopupEnabled) {
				this.#bindPopupEvents(event, seriesId);
			}
		}
		#prepareChartLegend() {
			if (this.#legendIsPrepared) {
				return;
			} else {
				this.#legendIsPrepared = true;
			}
			if (this.#onSeriesLabelLoadHandler instanceof Function) {
				this.#onSeriesLabelLoadHandler(this.#chart.legend.labels.values);
			}
		}
		#onChartLoaded() {
			if (!this.#isChartCommon) {
				this.#initColumnsTitle();
			} else {
				this.#axes.categoryAxis.dataItemsByCategory.getKey('0').text = '';
			}
		}
		#bindPopupEvents(seriesObject, seriesId) {
			for (let i = 0; i < seriesObject.columns.length; i++) {
				const [series] = this.#seriesList[seriesId];
				const column = {
					columnObject: seriesObject.columns.getIndex(i),
					columnSeries: series,
					storedData: this.#chart.data[i]
				};
				main_core.Event.bind(column.columnObject.group.node, 'mouseover', this.#onStuckMouseOver.bind(this, column));
				main_core.Event.bind(column.columnObject.group.node, 'mouseout', this.#onStuckMouseOut.bind(this, column));
				if (this.#onChartClick) {
					column.columnObject.group.node.style.cursor = 'pointer';
					main_core.Event.bind(column.columnObject.group.node, 'click', () => this.#onChartClick(column.storedData, series));
				}
			}
		}
		#onStuckMouseOver(column) {
			let popupContent = column.columnSeries?.getPopupContent(column.storedData);
			if (popupContent && !this.#chartPopup) {
				let popupTitle = column.columnSeries.title;
				if (typeof popupContent === 'object') {
					popupTitle = popupContent.title ? popupContent.title : popupTitle;
					popupContent = popupContent.content;
				}
				this.#chartPopup = new main_popup.Popup(`stacked-bar-chart-popup-${BX.util.getRandomString(4)}`, column.columnObject.group.node, {
					content: StackedBarChart.formPopupContent(column.columnSeries.color, popupTitle, popupContent),
					bindOptions: {
						position: "top"
					},
					offsetLeft: 30,
					offsetTop: -1,
					noAllPaddings: true,
					autoHide: false,
					draggable: {
						restrict: false
					},
					cacheable: false
				});
				this.#chartPopup.show();
			}
		}
		#onStuckMouseOut(column) {
			if (this.#chartPopup) {
				this.#chartPopup.close();
				this.#chartPopup.destroy();
				this.#chartPopup = null;
			}
		}
		static formPopupContent(color, title, innerContent) {
			return main_core.Tag.render`
			<div id="chart-popup-template" class="stacked-bar-chart-popup" style="border-color: ${color};">
				<div class="stacked-bar-chart-popup-head">
					<div id="chart-popup-template-title" class="stacked-bar-chart-popup-title">${title}</div>
				</div>
				<div class="stacked-bar-chart-popup-main">
					<div class="stacked-bar-chart-popup-info">
						${innerContent}
					</div>
				</div>
			</div>
		`;
		}
		static toPlainText(html) {
			// a textarea decodes entities of the formatted value without running any markup
			const decoder = document.createElement('textarea');
			decoder.innerHTML = String(html).replaceAll(/<[^>]+>/g, '');
			return decoder.value;
		}
		static createSeries(seriesData) {
			const series = new am4charts.ColumnSeries();
			series.columns.template.readerTitle = `${seriesData.title}: {valueY}`;
			series.dataFields.valueY = seriesData.id;
			series.dataFields.categoryX = 'id';
			series.stacked = true;
			series.name = seriesData.title;
			series.fill = am4core.color(seriesData.color);
			series.stroke = am4core.color('#ffffff');
			return series;
		}
	}

	class StoreStackedChart {
		#chart;
		#currency;
		constructor(props) {
			if (new.target === StoreStackedChart) {
				throw new Error('StoreStackedChart cannot be directly instantiated');
			}
			this.properties = props;
			this.loadCurrency();
			this.#chart = new StackedBarChart({
				chartProps: this.getFormedChartProps(),
				isPopupEnabled: this.properties.isPopupEnabled,
				onChartClick: this.properties.onChartClick,
				onSeriesLabelLoad: this.onChartLabelLoadHandler.bind(this)
			});
		}
		loadCurrency() {
			if (this.properties.currency) {
				this.#currency = this.properties.currency;
			} else {
				const extensionSettingsCollection = main_core.Extension.getSettings('catalog.store-chart');
				this.#currency = {
					id: extensionSettingsCollection.get('currency'),
					symbol: extensionSettingsCollection.get('currencySymbol'),
					format: extensionSettingsCollection.get('currencyFormat')
				};
			}
			currency_currencyCore.CurrencyCore.setCurrencyFormat(this.#currency.id, this.#currency.format);
		}
		getCurrency() {
			return this.#currency;
		}
		formatByCurrency(value) {
			return currency_currencyCore.CurrencyCore.currencyFormat(value, this.getCurrency().id, true);
		}
		getFormedChartProps() {
			return {
				id: this.properties.id,
				label: this.getChartLabel(),
				isCommonChart: this.isCommonChart(),
				seriesList: this.getChartSeries(),
				columns: this.getChartColumns(this.properties.stores),
				accessibleName: this.getAccessibleName(),
				formatValue: this.formatByCurrency.bind(this)
			};
		}
		getAccessibleName() {
			return '';
		}
		getHelpdeskButton(code) {
			const button = main_core.Tag.render`
			<div role="button" tabindex="0" class="how-it-works-guide-link">${main_core.Loc.getMessage('STORE_CHART_HINT_TITLE')}</div>
		`;
			const showHelp = () => top.BX.Helper.show(`redirect=detail&code=${code}`);
			main_core.Event.bind(button, 'click', showHelp);
			main_core.Event.bind(button, 'keydown', event => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					showHelp();
				}
			});
			return button;
		}
		getChartLabel() {
			return this.properties.label;
		}
		isCommonChart() {
			return this.properties.isCommonChart;
		}
		getChartSeries() {
			return [];
		}
		getChartColumns(columns) {
			return [];
		}
		onChartLabelLoadHandler(legendValues) {
			const currencyPostfix = ', ' + this.#currency.symbol;
			for (let i = 0; i < legendValues.length; i++) {
				legendValues[i].fill = am4core.color("#000000");
				legendValues[i].html = legendValues[i].currentText + currencyPostfix;
			}
		}
		getChart() {
			return this.#chart;
		}
	}

	class StoreStockChart extends StoreStackedChart {
		getChartLabel() {
			return super.getChartLabel();
		}
		isCommonChart() {
			return super.isCommonChart();
		}
		getAccessibleName() {
			return main_core.Loc.getMessage('CATALOG_STORE_CHART_STOCK_ARIA');
		}
		getChartSeries() {
			return [{
				id: 'sum_stored',
				color: '#42659B',
				title: main_core.Loc.getMessage('STORE_STOCK_CHART_SUM_STORED_SERIES_TITLE'),
				getPopupContent: storeData => {
					return {
						title: main_core.Loc.getMessage('STORE_STOCK_CHART_SUM_STORED_SERIES_POPUP_TITLE'),
						content: `
							<div class="stacked-bar-chart-popup-info-item" style="display: block">
								<div class="stacked-bar-chart-popup-info-subtitle">${main_core.Loc.getMessage('STORE_STOCK_CHART_SUM_STORED_SERIES_POPUP_SUM')}</div>
								<div class="stacked-bar-chart-popup-info-value-box">
									<div id="chart-popup-template-sum" class="stacked-bar-chart-popup-info-value">${this.formatByCurrency(storeData.sum_stored)}</div>
								</div>
							</div>
						`
					};
				}
			}];
		}
		getChartColumns(columns) {
			const stores = [];
			for (const storeId in columns) {
				stores.push(columns[storeId]);
			}
			return stores;
		}
	}

	class StoreSaleChart extends StoreStackedChart {
		getChartLabel() {
			return super.getChartLabel();
		}
		isCommonChart() {
			return super.isCommonChart();
		}
		getAccessibleName() {
			return main_core.Loc.getMessage('CATALOG_STORE_CHART_SALE_ARIA');
		}
		getChartSeries() {
			return [{
				id: 'sum_shipped',
				color: '#6DA3E6',
				title: main_core.Loc.getMessage('STORE_SALE_CHART_SUM_SHIPPED_SERIES_TITLE'),
				getPopupContent: storeData => {
					return {
						title: main_core.Loc.getMessage('STORE_SALE_CHART_SUM_SHIPPED_SERIES_POPUP_TITLE'),
						content: `
						<div class="stacked-bar-chart-popup-info-multiple">
							<div class="stacked-bar-chart-popup-info-item" style="display: block">
								<div class="stacked-bar-chart-popup-info-subtitle">${main_core.Loc.getMessage('STORE_SALE_CHART_SUM_SHIPPED_SERIES_POPUP_SUM')}</div>
								<div class="stacked-bar-chart-popup-info-value-box">
									<div id="chart-popup-template-sum" class="stacked-bar-chart-popup-info-value">${this.formatByCurrency(storeData.sum_shipped)}</div>
								</div>
							</div>
							<div class="stacked-bar-chart-popup-info-item">
								<div class="stacked-bar-chart-popup-info-subtitle">${main_core.Loc.getMessage('STORE_SALE_CHART_SUM_SHIPPED_SERIES_POPUP_SOLD_PERCENT')}</div>
								<div class="stacked-bar-chart-popup-info-value-box">
								<div class="stacked-bar-chart-popup-info-value">${storeData.sold_percent}%</div>
								</div>
							</div>
						</div>
						`
					};
				}
			}, {
				id: 'sum_arrived',
				color: '#42659B',
				title: main_core.Loc.getMessage('STORE_SALE_CHART_SUM_ARRIVED_SERIES_TITLE'),
				getPopupContent: storeData => {
					return {
						title: main_core.Loc.getMessage('STORE_SALE_CHART_SUM_ARRIVED_SERIES_POPUP_TITLE'),
						content: `
							<div class="stacked-bar-chart-popup-info-item" style="display: block">
								<div class="stacked-bar-chart-popup-info-subtitle">${main_core.Loc.getMessage('STORE_SALE_CHART_SUM_ARRIVED_SERIES_POPUP_SUM')}</div>
								<div class="stacked-bar-chart-popup-info-value-box">
									<div id="chart-popup-template-sum" class="stacked-bar-chart-popup-info-value">${this.formatByCurrency(storeData.sum_arrived)}</div>
								</div>
							</div>
						`
					};
				}
			}];
		}
		getChartColumns(columns) {
			const stores = [];
			for (const storeId in columns) {
				stores.push(columns[storeId]);
			}
			return stores;
		}
	}

	class LinearGraphBalloon {
		static renderBalloon(graphDataItem, graph) {
			const data = graphDataItem.dataContext.balloon;
			const items = data.items || [];
			const mainWrapper = main_core.Tag.render`<div class="store-chart-linear-graph-balloon-main"></div>`;
			const balloonContainer = main_core.Tag.render`
			<div class="store-chart-linear-graph-balloon-wrapper">
				<div class="store-chart-linear-graph-balloon-title">
					${main_core.Text.encode(data.title)}	
				</div>	
				${mainWrapper}
			</div>
		`;
			items.forEach(balloon => {
				const value = balloon.htmlValue || main_core.Text.encode(balloon.value);
				const item = main_core.Tag.render`
				<div class="store-chart-linear-graph-balloon-item">
					<div class="store-chart-linear-graph-balloon-subtitle">
						${main_core.Text.encode(balloon.title)}	
					</div>	
					<div class="store-chart-linear-graph-balloon-modal-content">
						<div class="store-chart-linear-graph-balloon-modal-value">
							${value}
						</div>
					</div>		
				</div>
			`;
				main_core.Dom.append(item, mainWrapper);
			});
			return balloonContainer.outerHTML;
		}
	}

	exports.LinearGraphBalloon = LinearGraphBalloon;
	exports.StackedBarChart = StackedBarChart;
	exports.StoreSaleChart = StoreSaleChart;
	exports.StoreStockChart = StoreStockChart;

})(this.BX.Catalog = this.BX.Catalog || {}, BX, BX.Main, BX.Currency);
//# sourceMappingURL=store-chart.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core_events, main_core, currency_currencyCore, catalog_moneyRounding) {
	'use strict';

	const MONEY_FIELD_SELECTOR = '.main-grid-editor-money[data-catalog-admin-money="Y"]';
	const registeredGridIds = new Set();
	main_core_events.EventEmitter.subscribe('Grid::beforeRequest', event => {
		const [gridData, request] = event.getData();
		const owner = window[request?.gridId];
		if (!registeredGridIds.has(request?.gridId) || owner?.publicMode !== true || main_core.Type.isStringFilled(request.url)) {
			return;
		}
		const baseUrl = gridData?.getParent()?.baseUrl;
		if (main_core.Type.isStringFilled(baseUrl)) {
			request.url = baseUrl;
		}
	});
	class AdminGridMoneyField {
		gridId;
		grid = null;
		constructor(gridId) {
			this.gridId = gridId;
			registeredGridIds.add(gridId);
			main_core.Event.bind(document, 'input', this.handleMoneyInput, true);
			main_core_events.EventEmitter.subscribe('Grid.MoneyField::change', this.handleMoneyChange);
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.handleBeforeRequest);
		}
		getGrid() {
			this.grid ??= BX.Main.gridManager.getInstanceById(this.gridId);
			return this.grid;
		}
		getDecimals(currency) {
			const decimals = currency_currencyCore.CurrencyCore.getCurrencyFormat(currency)?.DECIMALS;
			if (main_core.Type.isNumber(decimals)) {
				return decimals;
			}
			if (main_core.Type.isStringFilled(decimals)) {
				const parsed = Number.parseInt(decimals, 10);
				if (!Number.isNaN(parsed)) {
					return parsed;
				}
			}
			return 2;
		}
		setSaleField(data, name, productId, priceTypeId, value) {
			const fields = data[name] ?? {};
			const productFields = fields[productId] ?? {};
			Object.assign(productFields, {
				[priceTypeId]: value
			});
			Object.assign(fields, {
				[productId]: productFields
			});
			Object.assign(data, {
				[name]: fields
			});
		}
		setSalePriceData(field, input, raw, data) {
			const match = /^CATALOG_PRICE\[(\d+)]\[(\d+)]$/.exec(input.name);
			const currencyControl = field.querySelector('.main-grid-editor-money-currency');
			if (!match || !currencyControl) {
				return;
			}
			const [, productId, priceTypeId] = match;
			this.setSaleField(data, 'CATALOG_PRICE', productId, priceTypeId, raw);
			this.setSaleField(data, 'CATALOG_CURRENCY', productId, priceTypeId, currencyControl.dataset.value ?? '');
			const hiddenFields = new Set(['CATALOG_old_PRICE', 'CATALOG_old_CURRENCY', 'CATALOG_PRICE_ID', 'CATALOG_QUANTITY_FROM', 'CATALOG_QUANTITY_TO', 'CATALOG_EXTRA']);
			field.querySelectorAll('input[type="hidden"]').forEach(hidden => {
				for (const name of hiddenFields) {
					if (hidden.name === `${name}[${productId}][${priceTypeId}]`) {
						this.setSaleField(data, name, productId, priceTypeId, hidden.value);
						break;
					}
				}
			});
		}
		handleMoneyInput = event => {
			const input = event.target;
			if (!main_core.Type.isElementNode(input) || !main_core.Dom.hasClass(input, 'main-grid-editor-money-price')) {
				return;
			}
			const field = input.closest(MONEY_FIELD_SELECTOR);
			if (field && this.getGrid()?.getContainer().contains(field)) {
				field.setAttribute('data-money-raw', input.value);
			}
		};
		handleMoneyChange = async event => {
			const {
				field,
				values
			} = event.getData();
			if (!main_core.Type.isElementNode(field) || !field.matches(MONEY_FIELD_SELECTOR) || !this.getGrid()?.getContainer().contains(field)) {
				return;
			}
			const currency = values.currency;
			if (field.dataset.moneyCurrency === currency) {
				return;
			}
			field.dataset.moneyCurrency = currency;
			const input = field.querySelector('.main-grid-editor-money-price');
			const currencyControl = field.querySelector('.main-grid-editor-money-currency');
			if (!input || !currencyControl) {
				return;
			}
			const raw = field.getAttribute('data-money-raw') ?? input.value;
			const previousInput = input.value;
			if (currency && !currency_currencyCore.CurrencyCore.getCurrencyFormat(currency)) {
				const loading = currency_currencyCore.CurrencyCore.loadCurrencyFormat(currency);
				if (loading && main_core.Type.isFunction(loading.then)) {
					await loading.then(() => null, () => null);
				}
			}
			if (this.getGrid()?.getContainer().contains(field) && field.querySelector('.main-grid-editor-money-price') === input && currencyControl.dataset.value === currency && field.getAttribute('data-money-raw') === raw && input.value === previousInput) {
				input.value = catalog_moneyRounding.formatMoneyForDisplay(raw, this.getDecimals(currency));
			}
		};
		handleBeforeRequest = event => {
			const [, gridData] = event.getData();
			if (gridData?.gridId !== this.gridId || !gridData.data?.FIELDS) {
				return;
			}
			const grid = this.getGrid();
			for (const [rowId, rowFields] of Object.entries(gridData.data.FIELDS)) {
				const row = grid?.getRows().getById(rowId);
				if (!row?.isEdit()) {
					continue;
				}
				row.getNode().querySelectorAll(MONEY_FIELD_SELECTOR).forEach(field => {
					const cellName = field.getAttribute('data-name');
					const raw = field.getAttribute('data-money-raw');
					const priceInput = field.querySelector('.main-grid-editor-money-price');
					if (cellName === null || raw === null || !priceInput) {
						return;
					}
					const moneyData = rowFields[cellName];
					if (moneyData?.PRICE) {
						moneyData.PRICE.VALUE = raw;
					}
					this.setSalePriceData(field, priceInput, raw, gridData.data);
					const customFields = rowFields[`${cellName}_custom`];
					if (!customFields) {
						return;
					}
					for (const customField of Object.values(customFields)) {
						if (customField?.name === priceInput.name) {
							customField.value = raw;
							break;
						}
					}
					if (Object.prototype.hasOwnProperty.call(customFields, priceInput.name)) {
						customFields[priceInput.name] = raw;
					}
				});
			}
		};
	}

	exports.AdminGridMoneyField = AdminGridMoneyField;

})(this.BX.Catalog = this.BX.Catalog || {}, BX.Event, BX, BX.Currency, BX.Catalog);
//# sourceMappingURL=admin-grid-money-field.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core_events, main_core, currency_currencyCore, catalog_moneyRounding) {
	'use strict';

	class IblockProductListHints {
		/**
		 * @type {?BX.Main.grid}
		 */

		variations = new Map();
		variationsEditData = new Map();
		editedVariations = new Map();
		morePhotoChangedInputs = new Map();
		constructor(options = {}) {
			this.gridId = options.gridId;
			this.canEditPrice = options.canEditPrice === undefined ? true : options.canEditPrice === true;
			this.#addAccessDeniedHintForCreateButton();
			this.handleOnGridUpdatedHandler();
			main_core_events.EventEmitter.subscribe('Grid::updated', this.handleOnGridUpdatedHandler.bind(this));
		}
		getGrid() {
			if (!this.grid) {
				this.grid = BX.Main.gridManager.getInstanceById(this.gridId);
			}
			return this.grid;
		}
		handleOnGridUpdatedHandler() {
			if (!this.canEditPrice) {
				this.#addAccessDeniedHintForPriceColumns();
			}
		}
		#addAccessDeniedHintForPriceColumns() {
			this.getGrid().getHeaders().forEach(header => {
				const cellsTitles = header.querySelectorAll('.main-grid-cell-head[data-name^="CATALOG_GROUP_"] .main-grid-head-title, .main-grid-cell-head[data-name^="PRICE_"] .main-grid-head-title');
				cellsTitles.forEach(title => {
					const lockIcon = main_core.Tag.render`
					<span class="ui-btn ui-btn-link ui-btn-icon-lock ui-btn-xs catalog-product-grid-lock-hint"></span>
				`;
					lockIcon.dataset.hint = main_core.Loc.getMessage('CATALOG_IBLOCK_PRODUCT_LIST_PRICE_ACCESS_DENIED_HINT');
					lockIcon.dataset.hintNoIcon = true;
					BX.UI.Hint.createInstance({}).initNode(lockIcon);
					title.prepend(lockIcon);
				});
			});
		}
		#addAccessDeniedHintForCreateButton() {
			const button = document.querySelector('#create_new_product_button_access_denied');
			if (button) {
				button.classList.add('ui-btn-icon-lock', 'ui-btn-disabled');
				button.dataset.hint = main_core.Loc.getMessage('CATALOG_IBLOCK_PRODUCT_LIST_CREATE_ACCESS_DENIED_HINT');
				button.dataset.hintNoIcon = true;
				BX.UI.Hint.createInstance({}).initNode(button);
			}
		}
	}

	class IblockProductList {
		/**
		 * @type {?BX.Main.grid}
		 */

		variations = new Map();
		variationsEditData = new Map();
		editedVariations = new Map();
		morePhotoChangedInputs = new Map();
		onSettingsWindowSaveHandler = this.handleOnSettingsWindowSave.bind(this);
		onChangeVariationHandler = this.handleOnChangeVariation.bind(this);
		onBeforeGridRequestHandler = this.handleOnBeforeGridRequest.bind(this);
		onRowsEditStartHandler = this.handleOnRowsEditStart.bind(this);
		onRowsEditCancelHandler = this.handleOnRowsEditCancel.bind(this);
		onMoneyInputHandler = this.handleOnMoneyInput.bind(this);
		onMoneyChangeHandler = this.handleOnMoneyChange.bind(this);
		onFilterApplyHandler = this.handleOnFilterApply.bind(this);
		onSaveImageHandler = this.handleOnSaveImage.bind(this);
		constructor(options = {}) {
			this.gridId = options.gridId;
			this.rowIdMask = options.rowIdMask ?? '#ID#';
			this.variationFieldNames = options.variationFieldNames ?? [];
			this.productVariationMap = options.productVariationMap ?? {};
			this.createNewProductHref = options.createNewProductHref ?? '';
			this.showCatalogWithOffers = options.showCatalogWithOffers ?? false;
			this.addCustomClassToGrid();
			this.cacheSelectedVariation();
			main_core_events.EventEmitter.subscribe('BX.Grid.SettingsWindow:save', this.onSettingsWindowSaveHandler);
			main_core_events.EventEmitter.subscribe('SkuProperty::onChange', this.onChangeVariationHandler);
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.onBeforeGridRequestHandler);
			main_core_events.EventEmitter.subscribe('Grid.MoneyField::change', this.onMoneyChangeHandler);
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.onFilterApplyHandler);
			main_core_events.EventEmitter.subscribe('Catalog.ImageInput::save', this.onSaveImageHandler);
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onMessage', this.handlerOnSliderMessage.bind(this));
			main_core_events.EventEmitter.subscribe('Grid::thereEditedRows', this.onRowsEditStartHandler);
			main_core_events.EventEmitter.subscribe('Grid::noEditedRows', this.onRowsEditCancelHandler);
			main_core.Event.bind(document, 'input', this.onMoneyInputHandler, true);
			this.hints = new IblockProductListHints(options);
		}
		addCustomClassToGrid() {
			main_core.Dom.addClass(this.getGrid().getContainer(), 'catalog-product-grid');
		}
		cacheSelectedVariation() {
			this.getGrid().getRows().getBodyChild().forEach(row => {
				const rowId = row.getId();
				const productId = this.getProductIdByRowId(rowId);
				const variationId = this.getCurrentVariationIdByProduct(productId);
				if (variationId) {
					this.variations.set(variationId, row.getNode().cloneNode(true));
					this.variationsEditData.set(variationId, row.getEditData());
				}
			});
		}
		clearAllVariationCache() {
			this.variations.clear();
			this.variationsEditData.clear();
			this.editedVariations.clear();
			this.morePhotoChangedInputs.clear();
		}
		clearVariationCache(variationId) {
			this.variations.delete(variationId);
			this.variationsEditData.delete(variationId);
			this.editedVariations.delete(variationId);
		}
		bindMoneyRawForRow(row) {
			if (!row) {
				return;
			}
			const editData = row.getEditData();
			row.getNode().querySelectorAll('.main-grid-editor-money').forEach(field => {
				const moneyData = editData[field.getAttribute('data-name')];
				const raw = moneyData?.PRICE?.ATTRIBUTES?.['data-money-raw'];
				if (!field.hasAttribute('data-money-raw') && !main_core.Type.isNil(raw)) {
					field.setAttribute('data-money-raw', String(raw));
				}
				if (!field.hasAttribute('data-money-currency')) {
					field.setAttribute('data-money-currency', moneyData?.CURRENCY?.VALUE ?? '');
				}
			});
		}
		handleOnRowsEditStart() {
			this.getGrid().getRows().getBodyChild().forEach(row => {
				if (row.isEdit()) {
					this.bindMoneyRawForRow(row);
				}
			});
		}
		handleOnRowsEditCancel() {
			if (this.gridUpdateInProgress) {
				return;
			}
			if (this.getGrid().getRows().getBodyChild().some(row => row.isEdit())) {
				return;
			}
			this.editedVariations.clear();
			Object.entries(this.productVariationMap).forEach(([productId, variationId]) => {
				const originalEditData = this.variationsEditData.get(main_core.Text.toNumber(variationId));
				const row = this.getProductRow(main_core.Text.toNumber(productId));
				if (row && originalEditData) {
					row.setEditData(originalEditData);
				}
			});
		}
		handleOnMoneyInput(event) {
			const input = event.target;
			if (!main_core.Type.isElementNode(input) || !main_core.Dom.hasClass(input, 'main-grid-editor-money-price')) {
				return;
			}
			const field = input.closest('.main-grid-editor-money');
			if (field && this.getGrid().getContainer().contains(field)) {
				field.setAttribute('data-money-raw', input.value);
			}
		}
		async handleOnMoneyChange(event) {
			const {
				field,
				values
			} = event.getData();
			if (!main_core.Type.isElementNode(field) || !this.getGrid().getContainer().contains(field)) {
				return;
			}
			const currency = values.currency;
			if (field.dataset.moneyCurrency === currency) {
				return;
			}
			const row = this.getGrid().getRows().getById(field.closest('tr')?.id);
			this.bindMoneyRawForRow(row);
			field.dataset.moneyCurrency = currency;
			const input = field.querySelector('.main-grid-editor-money-price');
			const currencyControl = field.querySelector('.main-grid-editor-money-currency');
			if (!input || !currencyControl) {
				return;
			}
			const raw = field.getAttribute('data-money-raw') ?? input.value;
			const previousInput = input.value;
			const format = () => {
				if (!this.getGrid().getContainer().contains(field) || field.querySelector('.main-grid-editor-money-price') !== input || currencyControl.dataset.value !== currency || field.getAttribute('data-money-raw') !== raw || input.value !== previousInput) {
					return;
				}
				const decimals = this.getMoneyDecimals(currency);
				input.value = catalog_moneyRounding.formatMoneyForDisplay(raw, decimals);
			};
			if (currency && !currency_currencyCore.CurrencyCore.getCurrencyFormat(currency)) {
				const loading = currency_currencyCore.CurrencyCore.loadCurrencyFormat(currency);
				if (loading && main_core.Type.isFunction(loading.then)) {
					await loading.then(() => null, () => null);
				}
			}
			format();
		}
		getMoneyDecimals(currency) {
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
		getMoneyRawValue(moneyData) {
			return moneyData?.PRICE?.ATTRIBUTES?.['data-money-raw'] ?? null;
		}
		normalizeCachedMoneyValue(moneyData) {
			const raw = this.getMoneyRawValue(moneyData);
			return raw === null ? moneyData : {
				...moneyData,
				PRICE: {
					...moneyData.PRICE,
					VALUE: raw
				}
			};
		}
		normalizeRowMoneyValues(rowId, rowFields) {
			const row = this.getGrid().getRows().getById(rowId);
			if (!row) {
				return rowFields;
			}
			const normalizedFields = {
				...rowFields
			};
			this.bindMoneyRawForRow(row);
			row.getNode().querySelectorAll('.main-grid-editor-money').forEach(field => {
				const cellName = field.getAttribute('data-name');
				const raw = field.getAttribute('data-money-raw');
				const priceInput = field.querySelector('.main-grid-editor-money-price');
				if (raw === null || !priceInput || !normalizedFields[cellName]?.PRICE) {
					return;
				}
				normalizedFields[cellName] = {
					...normalizedFields[cellName],
					PRICE: {
						...normalizedFields[cellName].PRICE,
						VALUE: raw
					}
				};
				normalizedFields[`${cellName}_custom`] = {
					...normalizedFields[`${cellName}_custom`],
					[priceInput.name]: raw
				};
			});
			return normalizedFields;
		}

		/**
		 * @returns {?BX.Main.grid}
		 */
		getGrid() {
			if (!this.grid) {
				this.grid = BX.Main.gridManager.getInstanceById(this.gridId);
			}
			return this.grid;
		}
		handleOnSettingsWindowSave(event) {
			const [settingsWindow] = event.getCompatData();
			const selectedColumns = settingsWindow.getSelectedColumns();
			this.showCatalogWithOffers = selectedColumns.includes('CATALOG_PRODUCT');
		}
		handleOnChangeVariation(event) {
			const [skuFields] = event.getData();
			const productId = main_core.Text.toNumber(skuFields.PARENT_PRODUCT_ID);
			const variationId = main_core.Text.toNumber(skuFields.ID);
			if (productId <= 0 || variationId <= 0) {
				return;
			}
			const productRow = this.getProductRow(productId);
			if (productRow.isEdit()) {
				const values = this.getEditedVariationValues(productRow);
				const currentVariationId = this.getCurrentVariationIdByProduct(productId);
				this.editedVariations.set(currentVariationId, values);
			}
			if (productRow.isEdit() && this.editedVariations.has(variationId)) {
				const originalEditData = this.variationsEditData.get(variationId) ?? productRow.getEditData();
				const editData = {
					...originalEditData,
					...this.editedVariations.get(variationId)
				};
				productRow.setEditData(editData);
				productRow.editCancel();
				productRow.edit();
				this.bindMoneyRawForRow(productRow);
				this.productVariationMap[productId] = variationId;
				return;
			}
			this.getVariation(productId, variationId).then(variationNode => {
				this.updateProductRow(productId, variationId, variationNode);
				this.productVariationMap[productId] = variationId;
			});
		}
		getEditedVariationValues(row) {
			this.bindMoneyRawForRow(row);
			const currentEditorValues = row.getEditorValue();
			const headRow = this.getHeadRow();
			const values = {};
			let morePhotoHtml = null;
			[...row.getCells()].forEach((cell, index) => {
				const cellName = headRow.getCellNameByCellIndex(index);
				if (cellName !== 'MORE_PHOTO') {
					return;
				}
				const editorContainer = row.getEditorContainer(cell);
				if (editorContainer) {
					const imageBlock = editorContainer.querySelector('.catalog-image-input-wrapper');
					const id = imageBlock.id;
					if (this.morePhotoChangedInputs.has(id)) {
						morePhotoHtml = this.morePhotoChangedInputs.get(id);
					} else {
						morePhotoHtml = imageBlock.outerHTML;
					}
				}
			});
			for (const name in currentEditorValues) {
				if (!currentEditorValues.hasOwnProperty(name) || !this.variationFieldNames.includes(name)) {
					continue;
				}
				if (name === 'MORE_PHOTO' && !main_core.Type.isNil(morePhotoHtml)) {
					values[name] = morePhotoHtml;
				} else {
					values[name] = currentEditorValues[name];
					const moneyField = [...row.getNode().querySelectorAll('.main-grid-editor-money')].find(field => field.getAttribute('data-name') === name);
					if (moneyField && values[name]?.PRICE) {
						const original = row.getEditData()[name];
						const raw = moneyField.getAttribute('data-money-raw');
						values[name] = {
							...original,
							...values[name],
							PRICE: {
								...original?.PRICE,
								...values[name].PRICE,
								ATTRIBUTES: {
									...original?.PRICE?.ATTRIBUTES,
									...values[name].PRICE.ATTRIBUTES,
									'data-money-raw': raw
								}
							},
							CURRENCY: {
								...original?.CURRENCY,
								...values[name].CURRENCY
							},
							HIDDEN: original?.HIDDEN ?? values[name].HIDDEN,
							...(original?.ATTRIBUTES && {
								ATTRIBUTES: {
									...original.ATTRIBUTES,
									...values[name].ATTRIBUTES,
									'data-money-raw': raw,
									'data-money-currency': values[name].CURRENCY.VALUE
								}
							})
						};
					}
				}
			}
			return values;
		}
		getVariation(productId, variationId) {
			if (this.getProductRow(productId).isEdit() && this.editedVariations.has(variationId)) {
				return Promise.resolve(this.editedVariations.get(variationId));
			}
			if (this.variations.has(variationId)) {
				return Promise.resolve(this.variations.get(variationId));
			}
			return new Promise(resolve => {
				this.loadVariation(productId, variationId, resolve);
			}).then(variation => {
				if (main_core.Type.isDomNode(variation)) {
					this.variations.set(variationId, variation);
					return variation;
				}
				return null;
			});
		}
		loadVariation(productId, variationId, resolve) {
			const self = this;
			const url = '';
			const method = 'POST';
			const data = {
				productId,
				variationId
			};
			this.getProductRow(productId).stateLoad();
			this.getGrid().getData().request(url, method, data, 'changeVariation', function () {
				self.gridUpdateInProgress = true;
				try {
					main_core_events.EventEmitter.emit('Grid::updated', [self.getGrid()]);
				} finally {
					self.gridUpdateInProgress = false;
				}
				const row = self.getProductRow(productId);
				if (row) {
					row.stateUnload();
					resolve(this.getRowById(row.getId()));
				}
			});
		}
		getProductIdByRowId(rowId) {
			const mask = new RegExp(this.rowIdMask.replace('#ID#', '([0-9]+)'));
			const matches = rowId.match(mask);
			return main_core.Type.isArray(matches) ? main_core.Text.toNumber(matches[1]) : 0;
		}
		getRowIdByProductId(id) {
			return this.rowIdMask.replace('#ID#', id);
		}

		/**
		 * @param id
		 * @returns {?BX.Grid.Row}
		 */
		getProductRow(id) {
			const rowId = this.getRowIdByProductId(id);
			return this.getGrid().getRows().getById(rowId);
		}

		/**
		 * @returns {?BX.Grid.Row}
		 */
		getHeadRow() {
			return this.getGrid().getRows().getHeadFirstChild();
		}
		updateProductRow(productId, variationId, variationNode) {
			if (!productId || !main_core.Type.isDomNode(variationNode)) {
				return;
			}
			const headRow = this.getHeadRow();
			const productRow = this.getProductRow(productId);
			[...variationNode.cells].forEach((cell, index) => {
				const cellName = headRow.getCellNameByCellIndex(index);
				if (this.variationFieldNames.includes(cellName)) {
					const columnCell = productRow.getCellByIndex(index);
					if (columnCell) {
						const cellHtml = productRow.getContentContainer(cell).innerHTML;
						productRow.getContentContainer(columnCell).innerHTML = cellHtml;
					}
				}
			});
			if (this.variationsEditData.has(variationId)) {
				productRow.setEditData(this.variationsEditData.get(variationId));
			} else {
				productRow.resetEditData();
				this.variationsEditData.set(variationId, productRow.getEditData());
			}
			if (productRow.isEdit()) {
				productRow.editCancel();
				productRow.edit();
				this.bindMoneyRawForRow(productRow);
			}
		}
		collectMorePhotoValues(rowFields) {
			const newFilesRegExp = new RegExp(/(\w+?(_n\d+)*)\[([A-Z_a-z]+)]/);
			const morePhotoValues = {};
			if (!main_core.Type.isNil(rowFields.MORE_PHOTO_custom)) {
				for (const key in rowFields.MORE_PHOTO_custom) {
					if (!rowFields.MORE_PHOTO_custom.hasOwnProperty(key)) {
						continue;
					}
					const inputValue = rowFields.MORE_PHOTO_custom[key];
					if (!main_core.Type.isNil(inputValue)) {
						if (newFilesRegExp.test(inputValue.name)) {
							let fileCounter;
							let fileSetting;
							[, fileCounter,, fileSetting] = inputValue.name.match(newFilesRegExp);
							if (fileCounter && fileSetting) {
								morePhotoValues[fileCounter] = morePhotoValues[fileCounter] || {};
								morePhotoValues[fileCounter][fileSetting] = inputValue.value;
							}
						} else {
							morePhotoValues[inputValue.name] = inputValue.value;
						}
					}
				}
			}
			return morePhotoValues;
		}
		handleOnBeforeGridRequest(event) {
			const [, gridData] = event.getData();
			const submitData = BX.prop.get(gridData, 'data', {});

			// reload settings, columns or something else
			if (!submitData.productId && !submitData.FIELDS) {
				this.clearAllVariationCache();
			}
			if (submitData.FIELDS) {
				this.editedVariations.forEach((editFields, variationId) => {
					const rowId = this.getRowIdByProductId(variationId);
					submitData.FIELDS[rowId] = submitData.FIELDS[rowId] || {};
					Object.keys(editFields).map(cellName => {
						const raw = this.getMoneyRawValue(editFields[cellName]);
						if (cellName.includes('CATALOG_GROUP_')) {
							const groupPriceId = cellName.replace('CATALOG_GROUP_', '');
							if (!main_core.Type.isNil(editFields[cellName].PRICE)) {
								submitData.CATALOG_PRICE = submitData.CATALOG_PRICE || {};
								submitData.CATALOG_PRICE[variationId] = submitData.CATALOG_PRICE[variationId] || {};
								submitData.CATALOG_PRICE[variationId][groupPriceId] = raw ?? editFields[cellName].PRICE.VALUE;
							}
							if (!main_core.Type.isNil(editFields[cellName].CURRENCY)) {
								submitData.CATALOG_CURRENCY = submitData.CATALOG_CURRENCY || {};
								submitData.CATALOG_CURRENCY[variationId] = submitData.CATALOG_CURRENCY[variationId] || {};
								submitData.CATALOG_CURRENCY[variationId][groupPriceId] = editFields[cellName].CURRENCY.VALUE;
							}
						} else if (cellName !== 'MORE_PHOTO' && cellName !== 'MORE_PHOTO_custom') {
							submitData.FIELDS[rowId][cellName] = this.normalizeCachedMoneyValue(editFields[cellName]);
						}
					});
					this.clearVariationCache(variationId);
				});
				for (const rowId in submitData.FIELDS) {
					if (!submitData.FIELDS.hasOwnProperty(rowId)) {
						continue;
					}
					const productId = this.getProductIdByRowId(rowId);
					const variationId = this.getCurrentVariationIdByProduct(productId);
					const rowFields = this.normalizeRowMoneyValues(rowId, submitData.FIELDS[rowId]);
					submitData.FIELDS[rowId] = rowFields;
					rowFields.MORE_PHOTO = this.collectMorePhotoValues(rowFields);
					if (variationId && this.showCatalogWithOffers) {
						const variationRowId = this.getRowIdByProductId(variationId);
						// clear old cache
						this.clearVariationCache(variationId);
						submitData.FIELDS[variationRowId] = {};
						for (const fieldName of this.variationFieldNames) {
							if (!rowFields.hasOwnProperty(fieldName)) {
								continue;
							}
							submitData.FIELDS[variationRowId][fieldName] = rowFields[fieldName];
							delete submitData.FIELDS[rowId][fieldName];
							const customName = `${fieldName}_custom`;
							if (submitData.FIELDS[variationRowId][fieldName]?.PRICE && rowFields[customName]) {
								submitData.FIELDS[variationRowId][customName] = rowFields[customName];
								delete submitData.FIELDS[rowId][customName];
							}
						}
					}
				}
				this.morePhotoChangedInputs.clear();
			}
		}
		getCurrentVariationIdByProduct(productId) {
			return productId in this.productVariationMap ? main_core.Text.toNumber(this.productVariationMap[productId]) : null;
		}
		handleOnFilterApply(event) {
			const data = event.getData();
			const filterGridId = data[0];
			const filter = data[2] instanceof BX.Main.Filter ? event.getData()[2] : null;
			if (filter && filterGridId === this.gridId) {
				const filterFields = this.getFilterFields(filter);
				let sectionId = '0';
				if (main_core.Type.isArray(filterFields)) {
					const fieldSectionId = this.getFieldSectionId(filterFields);
					if (fieldSectionId) {
						const value = fieldSectionId.VALUE;
						if (main_core.Type.isObject(value)) {
							sectionId = value.VALUE;
						}
					}
				}
				this.setNewProductButtonHrefSectionId(sectionId);
			}
		}
		handleOnSaveImage(event) {
			const [id, inputId, response] = event.getData();
			this.morePhotoChangedInputs.set(id, response.data.input);
		}
		handlerOnSliderMessage(event) {
			const [sliderEvent] = event.getCompatData();
			if (sliderEvent.getEventId() === 'Catalog.ProductCard::onCreate' || sliderEvent.getEventId() === 'Catalog.ProductCard::onUpdate'
			// compatibility for admin forms
			|| sliderEvent.getEventId() === 'save' || sliderEvent.getEventId() === 'apply') {
				this.getGrid().reload();
			}
		}
		getFilterFields(filter) {
			const presets = filter.getParam('PRESETS');
			let tmpFilterPreset = null;
			if (main_core.Type.isArray(presets)) {
				tmpFilterPreset = presets.find(preset => {
					return preset.ID === 'tmp_filter';
				});
			}
			if (tmpFilterPreset) {
				return tmpFilterPreset.FIELDS || null;
			}
			return null;
		}
		getFieldSectionId(fields) {
			return fields.find(field => {
				return field.ID === 'field_SECTION_ID';
			});
		}
		setNewProductButtonHrefSectionId(sectionId) {
			const nodes = document.querySelectorAll('[data-grid-create-button]');
			if (nodes.length === 0) {
				return;
			}
			const buttonContainer = Array.prototype.find.call(nodes, item => item.dataset.gridCreateButton === this.gridId);
			if (main_core.Type.isDomNode(buttonContainer)) {
				const buttonObject = BX.UI.ButtonManager.getByUniqid(buttonContainer.dataset.btnUniqid);
				if (!buttonObject) {
					return;
				}

				// main
				const mainButton = buttonObject.getMainButton();
				if (mainButton && mainButton.getLink()) {
					const uri = new main_core.Uri(mainButton.getLink());
					uri.setQueryParams({
						IBLOCK_SECTION_ID: sectionId
					});
					mainButton.setLink(uri.toString());
				}

				// menu
				buttonObject.getMenuWindow()?.getMenuItems()?.forEach(item => {
					const link = item.getLayout().item;
					if (link.tagName === 'A') {
						const uri = new main_core.Uri(link.href);
						uri.setQueryParams({
							IBLOCK_SECTION_ID: sectionId
						});
						link.href = uri.toString();
					}
				});
			}
		}
	}

	exports.IblockProductList = IblockProductList;
	exports.IblockProductListHints = IblockProductListHints;

})(this.BX.Catalog = this.BX.Catalog || {}, BX.Event, BX, BX.Currency, BX.Catalog);
//# sourceMappingURL=iblock-product-list.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_forms, ui_notification, main_core_events, ui_entitySelector, catalog_storeSelector, catalog_productModel) {
	'use strict';

	class SelectorErrorCode {
		static NOT_SELECTED_STORE = 'NOT_SELECTED_STORE';
	}

	class StoreSearchInput {
		cache = new main_core.Cache.MemoryCache();
		constructor(id, options = {}) {
			this.id = id || main_core.Text.getRandom();
			this.selector = options.selector;
			if (!(this.selector instanceof catalog_storeSelector.StoreSelector)) {
				throw new Error('Store selector instance not found.');
			}
			this.isEnabledDetailLink = options.isEnabledDetailLink;
			this.inputName = options.inputName || '';
			this.allowCreateItem = options.allowCreateItem !== undefined ? options.allowCreateItem : true;
			this.disableByRights = options.disableByRights ?? false;
			this.disabledHint = options.disabledHint ?? main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_HAS_PERMISSION_VIEW_STORES_HINT');
		}
		getId() {
			return this.id;
		}
		toggleIcon(icon, value) {
			if (main_core.Type.isDomNode(icon)) {
				main_core.Dom.style(icon, 'display', value);
			}
		}
		getNameBlock() {
			if (this.disableByRights) {
				return main_core.Tag.render`
				<div
					class="ui-ctl ui-ctl-w100 ui-ctl-before-icon ui-ctl-after-icon ui-ctl-disabled"
					data-hint="${this.disabledHint}"
					data-hint-no-icon
				>
					<div class="ui-ctl-before catalog-store-field-input-access-denied-lock"></div>
					<div class="ui-ctl-after catalog-store-field-input-access-denied-hint"></div>
					<div class="ui-ctl-element">${main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_HAS_PERMISSION_VIEW_STORES_TITLE')}</div>
				</div>
			`;
			}
			return this.cache.remember('nameBlock', () => {
				return main_core.Tag.render`
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					${this.getNameInput()}
					${this.getHiddenNameInput()}
				</div>
			`;
			});
		}
		getNameInput() {
			return this.cache.remember('nameInput', () => {
				return main_core.Tag.render`
				<input type="text"
					class="ui-ctl-element ui-ctl-textbox"
					autocomplete="off"
					role="combobox"
					aria-expanded="false"
					aria-autocomplete="list"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_INPUT_ARIA'))}"
					value="${main_core.Text.encode(this.selector.getStoreTitle())}"
					placeholder="${main_core.Text.encode(this.getPlaceholder())}"
					title="${main_core.Text.encode(this.selector.getStoreTitle())}"
					onchange="${this.handleNameInputHiddenChange.bind(this)}"
				>
			`;
			});
		}
		getHiddenNameInput() {
			return this.cache.remember('hiddenNameInput', () => {
				return main_core.Tag.render`
				<input
				 	type="hidden"
					name="${main_core.Text.encode(this.inputName)}"
					value="${main_core.Text.encode(this.selector.getStoreTitle())}"
				>
			`;
			});
		}
		handleNameInputHiddenChange(event) {
			this.getHiddenNameInput().value = event.target.value;
		}
		getClearIcon() {
			return this.cache.remember('closeIcon', () => {
				return main_core.Tag.render`
				<button
					type="button"
					class="ui-ctl-after ui-ctl-icon-clear"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_CLEAR_ARIA'))}"
					onclick="${this.handleClearIconClick.bind(this)}"
				></button>
			`;
			});
		}
		getArrowIcon() {
			return this.cache.remember('arrowIcon', () => {
				return main_core.Tag.render`
				<a
					href="${this.selector.getDetailPath()}"
					target="_blank"
					class="ui-ctl-after ui-ctl-icon-forward"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_OPEN_ARIA'))}"
				></a>
			`;
			});
		}
		getSearchIcon() {
			return this.cache.remember('searchIcon', () => {
				return main_core.Tag.render`
				<button
					type="button"
					class="ui-ctl-after ui-ctl-icon-search"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_SEARCH_ARIA'))}"
					onclick="${this.handleSearchIconClick.bind(this)}"
				></button>
			`;
			});
		}
		clearInputCache() {
			this.cache.delete('dialog');
			this.cache.delete('nameBlock');
			this.cache.delete('nameInput');
			this.cache.delete('hiddenNameInput');
		}
		clearDialogCache() {
			this.cache.delete('dialog');
		}
		layout() {
			this.clearInputCache();
			const block = main_core.Tag.render`<div class="ui-ctl ui-ctl-w100 ui-ctl-after-icon"></div>`;
			main_core.Dom.append(this.getSearchIcon(), block);
			this.toggleIcon(this.getSearchIcon(), 'none');
			main_core.Dom.append(this.getClearIcon(), block);
			this.toggleIcon(this.getClearIcon(), 'none');
			if (this.showDetailLink() && main_core.Type.isStringFilled(this.selector.getStoreTitle())) {
				this.toggleIcon(this.getArrowIcon(), 'block');
				main_core.Dom.append(this.getArrowIcon(), block);
			} else {
				this.toggleIcon(this.getSearchIcon(), 'block');
			}
			main_core.Event.bind(this.getNameInput(), 'click', this.handleNameInputClick.bind(this));
			main_core.Event.bind(this.getNameInput(), 'input', this.handleNameInput.bind(this));
			main_core.Event.bind(this.getNameInput(), 'blur', this.handleNameInputBlur.bind(this));
			main_core.Event.bind(this.getNameInput(), 'keydown', this.handleNameInputKeyDown.bind(this));
			main_core.Dom.append(this.getNameBlock(), block);
			BX.UI.Hint.init(block);
			return block;
		}
		handleNameInputClick(event) {
			this.searchInDialog(event.target.value);
			this.handleIconsSwitchingOnNameInput(event);
		}
		handleNameInput(event) {
			if (!main_core.Type.isStringFilled(event.target.value)) {
				this.selector.onClear();
				return;
			}
			this.searchInDialog(event.target.value);
			this.handleIconsSwitchingOnNameInput(event);
		}
		showDetailLink() {
			return this.isEnabledDetailLink;
		}
		getDialog() {
			return this.cache.remember('dialog', () => {
				const stubOptions = {
					title: main_core.Tag.message`${'CATALOG_STORE_SELECTOR_IS_EMPTY_TITLE'}`
				};
				if (this.allowCreateItem) {
					stubOptions.subtitle = main_core.Tag.message`${'CATALOG_STORE_SELECTOR_IS_EMPTY_SUBTITLE'}`;
					stubOptions.arrow = true;
				}
				const params = {
					id: this.id + '_store',
					height: 300,
					context: 'catalog-store',
					targetNode: this.getNameInput(),
					enableSearch: false,
					multiple: false,
					dropdownMode: true,
					searchTabOptions: {
						stubOptions,
						stub: true
					},
					events: {
						onShow: this.handleDialogShow.bind(this),
						onHide: this.handleDialogHide.bind(this),
						'Item:onSelect': this.onStoreSelect.bind(this),
						'onSearch': this.onSearch.bind(this),
						'Search:onItemCreateAsync': this.createStore.bind(this)
					},
					entities: [{
						id: 'store',
						options: {
							productId: this.selector.getProductId()
						},
						searchFields: [{
							name: 'subtitle',
							type: 'string',
							system: true,
							searchable: false
						}],
						dynamicLoad: true,
						dynamicSearch: true
					}],
					searchOptions: {
						allowCreateItem: this.allowCreateItem
					}
				};
				return new ui_entitySelector.Dialog(params);
			});
		}
		handleDialogShow(event) {
			const input = this.getNameInput();
			main_core.Dom.attr(input, 'aria-expanded', 'true');
			const popupContainer = event.getTarget().getPopup().getPopupContainer();
			if (main_core.Type.isStringFilled(popupContainer?.id)) {
				main_core.Dom.attr(input, 'aria-controls', popupContainer.id);
			}
		}
		handleDialogHide() {
			main_core.Dom.attr(this.getNameInput(), 'aria-expanded', 'false');
		}
		handleNameInputKeyDown(event) {
			const dialog = this.getDialog();
			if (event.key === 'ArrowDown' && (event.altKey || !dialog.isOpen())) {
				event.preventDefault();
				if (!dialog.isOpen()) {
					this.searchInDialog(this.getNameInput().value);
				}
				return;
			}
			if (event.key === 'Enter' && dialog.isOpen()) {
				// the list is open: Enter picks an item and must not submit the form
				event.preventDefault();
			}
			if (event.key === 'Enter' && dialog.getActiveTab() === dialog.getSearchTab()) {
				// prevent a form submit
				event.preventDefault();
				if (main_core.Browser.isMac() && event.metaKey || event.ctrlKey) {
					dialog.getSearchTab().getFooter().createItem();
				}
			}
		}
		handleIconsSwitchingOnNameInput(event) {
			this.toggleIcon(this.getArrowIcon(), 'none');
			if (main_core.Type.isStringFilled(event.target.value)) {
				this.toggleIcon(this.getClearIcon(), 'block');
				this.toggleIcon(this.getSearchIcon(), 'none');
			} else {
				this.toggleIcon(this.getClearIcon(), 'none');
				this.toggleIcon(this.getSearchIcon(), 'block');
			}
		}
		handleClearIconClick(event) {
			this.selector.onClear();
			event.stopPropagation();
			event.preventDefault();
		}
		focusName() {
			requestAnimationFrame(() => this.getNameInput().focus());
		}
		searchInDialog(searchQuery = '') {
			const dialog = this.getDialog();
			if (dialog) {
				dialog.show();
				dialog.search(searchQuery);
			}
		}
		handleShowSearchDialog(event) {
			this.searchInDialog(event.target.value);
		}
		handleNameInputBlur(event) {
			// timeout to toggle clear icon handler while cursor is inside of name input
			setTimeout(() => {
				this.toggleIcon(this.getClearIcon(), 'none');
				if (this.showDetailLink() && main_core.Type.isStringFilled(this.selector.getStoreTitle())) {
					this.toggleIcon(this.getSearchIcon(), 'none');
					this.toggleIcon(this.getArrowIcon(), 'block');
				} else {
					this.toggleIcon(this.getArrowIcon(), 'none');
					this.toggleIcon(this.getSearchIcon(), 'block');
				}
			}, 200);
			if (this.selector.isDisabledEmpty()) {
				setTimeout(() => {
					if (this.selector.getStoreId() === '') {
						this.selector.setEmptyError();
					} else {
						this.selector.clearErrorLayout();
						this.selector.clearEmptyError();
					}
				}, 200);
			}
		}
		handleSearchIconClick(event) {
			this.searchInDialog();
			this.focusName();
			event.stopPropagation();
			event.preventDefault();
		}
		onSearch(event) {
			const {
				query
			} = event.getData();
			if (query === '' || query === this.selector.getStoreTitle()) {
				event.target?.searchTab?.getFooter()?.hide();
			} else {
				event.target?.searchTab?.getFooter()?.show();
			}
		}
		onStoreSelect(event) {
			const item = event.getData().item;
			item.getDialog().getTargetNode().value = item.getTitle();
			if (this.selector) {
				this.selector.onStoreSelect(item.getId(), item.getTitle());
			}
			this.toggleIcon(this.getSearchIcon(), 'none');
			this.selector.clearLayout();
			this.selector.layout();
			this.cache.delete('dialog');
		}
		createStore(event) {
			const {
				searchQuery
			} = event.getData();
			const name = searchQuery.getQuery();
			return new Promise((resolve, reject) => {
				if (!main_core.Type.isStringFilled(name)) {
					reject();
					return;
				}
				const dialog = event.getTarget();
				dialog.showLoader();
				main_core.ajax.runAction('catalog.storeSelector.createStore', {
					json: {
						name
					}
				}).then(response => {
					dialog.hideLoader();
					const id = main_core.Text.toInteger(response.data.id);
					const item = dialog.addItem({
						id,
						entityId: 'store',
						title: name,
						tabs: dialog.getRecentTab().getId()
					});
					if (item) {
						item.select();
					}
					dialog.hide();
					resolve();
				}).catch(response => {
					console.error(response);
					reject();
				});
			});
		}
		getPlaceholder() {
			return main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_BEFORE_SEARCH_TITLE');
		}
		disable(hint) {
			this.disableByRights = true;
			if (hint) {
				this.disabledHint = hint;
			}
		}
	}

	const instances = new Map();
	class StoreSelector extends main_core_events.EventEmitter {
		static MODE_VIEW = 'view';
		static MODE_EDIT = 'edit';
		static INPUT_FIELD_TITLE = 'STORE_TITLE';
		static INPUT_FIELD_ID = 'STORE_ID';
		static ErrorCodes = SelectorErrorCode;
		mode = StoreSelector.MODE_EDIT;
		productId = null;
		cache = new main_core.Cache.MemoryCache();
		#storeInfo = new Map();
		#model;
		static getById(id) {
			return instances.get(id) || null;
		}
		constructor(id, options = {}) {
			super();
			this.setEventNamespace('BX.Catalog.StoreSelector');
			this.id = id || main_core.Text.getRandom();
			options.inputFieldTitle = options.inputFieldTitle || StoreSelector.INPUT_FIELD_TITLE;
			options.inputFieldId = options.inputFieldId || StoreSelector.INPUT_FIELD_ID;
			options.isDisabledEmpty = !!options.isDisabledEmpty;
			this.options = options || {};
			this.setMode(options.mode);
			const settingsCollection = main_core.Extension.getSettings('catalog.store-selector');
			if (options.model instanceof catalog_productModel.ProductModel) {
				if (options.model.getField(options.inputFieldId) > 0) {
					this.#storeInfo.set('id', options.model.getField(options.inputFieldId));
					const name = main_core.Type.isStringFilled(options.model.getField(options.inputFieldTitle)) ? options.model.getField(options.inputFieldTitle) : '';
					this.setProductId(options.model.getSkuId());
					this.#storeInfo.set('title', name);
				} else if (!options.model.isCatalogExisted()) {
					this.#storeInfo.set('id', settingsCollection.get('defaultStoreId'));
					this.#storeInfo.set('title', settingsCollection.get('defaultStoreName'));
				}
				this.#model = options.model;
			} else {
				this.#storeInfo.set('id', settingsCollection.get('defaultStoreId'));
				this.#storeInfo.set('title', settingsCollection.get('defaultStoreName'));
			}
			this.searchInput = new StoreSearchInput(this.id, {
				selector: this,
				inputName: this.options.inputFieldTitle,
				allowCreateItem: this.options.allowCreateItem || settingsCollection.get('allowCreateItem'),
				disableByRights: settingsCollection.get('disableByRights')
			});

			// this.setDetailPath(this.getConfig('DETAIL_PATH'));
			this.layout();
			instances.set(this.id, this);
		}
		setMode(mode) {
			if (!main_core.Type.isNil(mode)) {
				this.mode = mode === StoreSelector.MODE_VIEW ? StoreSelector.MODE_VIEW : StoreSelector.MODE_EDIT;
			}
		}
		setProductId(productId) {
			productId = main_core.Text.toNumber(productId);
			if (productId > 0) {
				this.productId = productId;
			} else {
				this.productId = null;
			}
			this.searchInput?.clearDialogCache();
		}
		isViewMode() {
			return this.mode === StoreSelector.MODE_VIEW;
		}
		isDisabledEmpty() {
			return this.options.isDisabledEmpty;
		}
		getId() {
			return this.id;
		}
		getProductId() {
			return this.productId;
		}
		getConfig(name, defaultValue) {
			return BX.prop.get(this.options.config, name, defaultValue);
		}
		getDetailPath() {
			return this.getConfig('detailPath', '');
		}
		getWrapper() {
			if (!this.wrapper) {
				this.wrapper = document.getElementById(this.id);
			}
			return this.wrapper;
		}
		renderTo(node) {
			this.clearLayout();
			this.wrapper = node;
			this.layout();
		}
		layout() {
			const wrapper = this.getWrapper();
			if (!wrapper) {
				return;
			}
			this.defineWrapperClass(wrapper);
			const block = main_core.Tag.render`<div class="catalog-store-field-inner"></div>`;
			main_core.Dom.append(block, wrapper);
			main_core.Dom.append(this.getNameBlock(), block);
			main_core.Dom.append(this.getErrorBlock(), block);
			if (this.getStoreId() === '') {
				this.layoutEmptyError();
			}
		}
		setEmptyError() {
			this.#model.getErrorCollection().setError(SelectorErrorCode.NOT_SELECTED_STORE, main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_UNSELECTED'));
			this.layoutEmptyError();
		}
		clearEmptyError() {
			this.#model.getErrorCollection().removeError(SelectorErrorCode.NOT_SELECTED_STORE);
			return this;
		}
		layoutEmptyError() {
			this.getErrorBlock().innerHTML = '';
			main_core.Dom.append(main_core.Tag.render`<div class="catalog-store-field-error">${main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_UNSELECTED')}</div>`, this.getErrorBlock());
			if (this.searchInput) {
				main_core.Dom.addClass(this.getNameBlock(), 'ui-ctl-danger');
			}
			return this;
		}
		clearErrorLayout() {
			this.getErrorBlock().innerHTML = '';
			main_core.Dom.removeClass(this.getNameBlock(), 'ui-ctl-danger');
			return this;
		}
		focusName() {
			if (this.searchInput) {
				this.searchInput.focusName();
			}
			return this;
		}
		onClear() {
			this.clearState();
			this.clearLayout();
			this.layout();
			this.searchInput.searchInDialog();
			this.focusName();
			this.emit('onClear', {
				selectorId: this.getId(),
				rowId: this.getRowId(),
				fields: [{
					NAME: this.options.inputFieldId,
					VALUE: null
				}, {
					NAME: this.options.inputFieldTitle,
					VALUE: ''
				}]
			});
		}
		clearState() {
			this.#storeInfo.clear();
		}
		clearLayout() {
			const wrapper = this.getWrapper();
			if (wrapper) {
				wrapper.innerHTML = '';
			}
			this.nameBlock = null;
			this.clearErrorLayout();
		}
		unsubscribeEvents() {}
		defineWrapperClass(wrapper) {
			if (this.isViewMode()) {
				main_core.Dom.addClass(wrapper, 'catalog-store-view');
				main_core.Dom.removeClass(wrapper, 'catalog-store-edit');
			} else {
				main_core.Dom.addClass(wrapper, 'catalog-store-edit');
				main_core.Dom.removeClass(wrapper, 'catalog-store-view');
			}
		}
		getViewHtml() {
			const storeTitle = main_core.Text.encode(this.getStoreTitle());
			const titlePlaceholder = main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_VIEW_NAME_TITLE');
			if (this.getDetailPath()) {
				return main_core.Tag.render`
				<a href="${this.getDetailPath()}" title="${titlePlaceholder}">${storeTitle}</a>
			`;
			}
			return main_core.Tag.render`<span title="${titlePlaceholder}">${storeTitle}</span>`;
		}
		getNameBlock() {
			if (this.nameBlock) {
				return this.nameBlock;
			}
			const block = main_core.Tag.render`<div class="catalog-store-field-input"></div>`;
			if (this.isViewMode()) {
				main_core.Dom.append(this.getViewHtml(), block);
			} else {
				main_core.Dom.append(this.searchInput.layout(), block);
			}
			this.nameBlock = block;
			return this.nameBlock;
		}
		getErrorBlock() {
			if (!this.errorBlock) {
				this.errorBlock = main_core.Tag.render`<div class="catalog-store-field-error"></div>`;
			}
			return this.errorBlock;
		}
		getStoreTitle() {
			return this.#storeInfo.get('title') || '';
		}
		getStoreId() {
			return this.#storeInfo.get('id') || '';
		}
		onStoreSelect(storeId, storeTitle) {
			if (storeTitle === '') {
				storeTitle = main_core.Loc.getMessage('CATALOG_STORE_SELECTOR_EMPTY_STORE_TITLE');
			}
			this.#storeInfo.set('id', storeId);
			this.#storeInfo.set('title', storeTitle);
			this.clearLayout();
			this.clearEmptyError();
			this.layout();
			this.emit('onChange', {
				selectorId: this.id,
				rowId: this.getRowId(),
				fields: [{
					NAME: this.options.inputFieldId,
					VALUE: storeId
				}, {
					NAME: this.options.inputFieldTitle,
					VALUE: storeTitle
				}]
			});
		}
		getRowId() {
			return this.getConfig('ROW_ID');
		}
	}

	exports.StoreSelector = StoreSelector;

})(this.BX.Catalog = this.BX.Catalog || {}, BX, BX, BX.UI.Notification, BX.Event, BX.UI.EntitySelector, BX.Catalog, BX.Catalog);
//# sourceMappingURL=store-selector.bundle.js.map

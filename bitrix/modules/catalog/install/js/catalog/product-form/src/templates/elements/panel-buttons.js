import {Vuex} from 'ui.vue.vuex';
import {Popup} from 'main.popup';
import {ajax, Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {Vue} from "ui.vue";
import {config} from "../../config";
import "./panel-compilation";
import {EventEmitter} from "main.core.events";
import 'ui.hint';
import { MessageBox } from 'ui.dialogs.messagebox';
import { FocusTrap } from 'ui.a11y';
import { ProductCalculator } from 'catalog.product-calculator';
import { ProductSelector } from 'catalog.product-selector';
import { FormElementPosition } from '../../types/form-element-position';

Vue.component(config.templatePanelButtons,
{
	/**
	 * @emits 'changeRowData' {index: number, fields: object}
	 * @emits 'refreshBasket'
	 * @emits 'addItem'
	 */

	props: {
		options: Object,
		mode: String,
	},
	data()
	{
		return {
			isConfigPopupOpened: false,
		};
	},
	methods:
	{
		refreshBasket()
		{
			this.$emit('refreshBasket');
		},
		changeBasketItem(item)
		{
			this.$emit('changeRowData', item);
		},
		addBasketItemForm()
		{
			this.$emit('addItem');
			this.focusAddedRow();
		},
		focusAddedRow()
		{
			const basket = this.$store.getters['productList/getBasket']();
			const addedItem = this.options.newItemPosition === FormElementPosition.BOTTOM
				? basket[basket.length - 1]
				: basket[0]
			;
			if (!addedItem?.selectorId)
			{
				return;
			}

			// The row is rendered on the next tick; the name input exists only after that.
			this.$nextTick(() => {
				ProductSelector.getById(addedItem.selectorId)?.focusName();
			});
		},
		getInternalIndexByProductId(skuId)
		{
			const basket = this.$store.getters['productList/getBasket']();
			return Object
				.keys(basket)
				.findIndex((inx) =>{
					return parseInt(basket[inx].skuId) === parseInt(skuId)
				});
		},
		handleAddItem(id, params)
		{
			const skuType = 4;
			if (Text.toNumber(params.type) === skuType)
			{
				ajax.runAction(
					'catalog.productSelector.getSelectedSku',
					{
						json: {
							variationId: id,
							options: {
								priceId: this.options.basePriceId,
								urlBuilder: this.options.urlBuilder,
								currency: this.options.currency,
								resetSku: true
							}
						}
					}
				).then(response => this.processResponse(response, params.isAddAnyway));
			}
			else
			{
				ajax.runAction(
					'catalog.productSelector.getProduct',
					{
						json: {
							productId: id,
							options: {
								priceId: this.options.basePriceId,
								urlBuilder: this.options.urlBuilder,
								currency: this.options.currency,
							}
						}
					}
				).then(response => this.processResponse(response, params.isAddAnyway));
			}
		},
		processResponse(response, isAddAnyway)
		{
			const index = isAddAnyway ? -1 : this.getInternalIndexByProductId(response.data.skuId);
			if (index < 0)
			{
				const productData = response.data;
				productData.fields = productData.fields || {};
				const productBasePrice = Text.toNumber(productData.fields.BASE_PRICE);
				const productTaxRate = Text.toNumber(productData.fields.TAX_RATE);
				const productTaxIncluded = productData.fields.TAX_INCLUDED
					|| productData.fields.VAT_INCLUDED
					|| null;
				const basket = this.$store.getters['productList/getBasket']();
				const firstBasketItem = basket[0];
				const isFirstRealProduct = (
					basket.length === 0
					|| (
						basket.length === 1
						&& !(Text.toNumber(firstBasketItem?.fields?.productId) > 0)
						&& !(Text.toNumber(firstBasketItem?.fields?.skuId) > 0)
					)
				);

				const taxAware = this.options.showTaxSettingsSwitcher === 'Y';

				let basePrice = productBasePrice;
				let needsConversion = false;
				let rowTaxIncluded = null;

				if (taxAware)
				{
					if (
						isFirstRealProduct
						&& (productTaxIncluded === 'Y' || productTaxIncluded === 'N')
					)
					{
						this.$root.$app.options.taxIncluded = productTaxIncluded;
					}

					const formTaxIncluded = this.$root.$app.options.taxIncluded;
					if (!isFirstRealProduct)
					{
						const conversion = new ProductCalculator().convertBasePriceForTaxIncluded(
							productBasePrice,
							productTaxRate,
							productTaxIncluded,
							formTaxIncluded,
						);
						needsConversion = conversion.converted;
						if (needsConversion)
						{
							basePrice = conversion.price;
						}
					}

					rowTaxIncluded = isFirstRealProduct
						? (productTaxIncluded || this.options.taxIncluded)
						: formTaxIncluded;
				}

				let newItem = this.$store.getters['productList/getBaseProduct']();
				newItem.fields = Object.assign(newItem.fields, {
					price: basePrice,
					priceExclusive: basePrice,
					basePrice,
					name: productData.fields.NAME || '',
					productId: productData.productId,
					skuId: productData.skuId,
					measureCode: productData.fields.MEASURE_CODE,
					measureName: productData.fields.MEASURE_NAME,
					measureRatio: productData.fields.MEASURE_RATIO,
					properties: productData.fields.PROPERTIES,
					offerId: productData.skuId > 0 ? productData.skuId : productData.productId,
					module: 'catalog',
					isCustomPrice: needsConversion
						? 'Y'
						: (Type.isNil(productData.fields.PRICE) ? 'Y' : 'N'),
					discountType: this.options.defaultDiscountType,
					...(taxAware ? {
						taxId: productData.fields.VAT_ID,
						taxRate: productTaxRate,
						...(rowTaxIncluded ? { taxIncluded: rowTaxIncluded } : {}),
					} : {}),
				});

				delete(productData.fields);
				newItem = Object.assign(newItem, productData);
				newItem.sum = basePrice;

				this.$root.$app.addProduct(newItem);
				this.catalogAddedSelectorId = newItem.selectorId;
			}
		},
		onUpdateBasketItem(inx, item)
		{
			this.$store.dispatch('productList/changeRowData', {
				index : inx,
				fields : item
			});
			this.$store.dispatch('productList/changeProduct', {
				index : inx,
				fields : item.fields
			});
		},
		/*
		* By default, basket collection contains a fake|empty item,
		*  that is deleted when you select items from the catalog.
		* Also, products can be added to the form and become an empty string,
		*  while stay a item of basket collection
		* */
		removeEmptyItems()
		{
			const basket = this.$store.getters['productList/getBasket']();
			basket.forEach((item, i)=>{
				if(
					basket[i].name === ''
					&& basket[i].price < 1e-10
				)
				{
					this.$store.commit('productList/deleteItem', {
						index: i
					});
				}
			});
		},
		modifyBasketItem(params)
		{
			const skuId = parseInt(params.id);
			if(skuId > 0)
			{
				const index = this.getInternalIndexByProductId(skuId);
				if(index >= 0)
				{
					this.showDialogProductExists(params);
				}
				else
				{
					this.removeEmptyItems();
					this.handleAddItem(skuId, params);
				}
			}
		},
		showDialogProductExists(params)
		{
			MessageBox.confirm(
				Loc.getMessage('CATALOG_FORM_BLOCK_PROD_EXIST_DLG_TEXT_FOR_DOUBLE').replace('#NAME#', params.name),
				Loc.getMessage('CATALOG_FORM_BLOCK_PROD_EXIST_DLG_TITLE'),
				(messageBox) => {
					const productId = parseInt(params.id, 10);
					const index = this.getInternalIndexByProductId(productId);
					if (index >= 0)
					{
						this.handleAddItem(productId, {
							...params,
							isAddAnyway: true,
						});
					}
					messageBox.close();
				},
				Loc.getMessage('CATALOG_FORM_BLOCK_PROD_EXIST_DLG_OK'),
				(messageBox) => messageBox.close(),
				Loc.getMessage('CATALOG_FORM_BLOCK_PROD_EXIST_DLG_NO'),
			);
		},
		showDialogProductSearch()
		{
			const funcName = 'addBasketItemFromDialogProductSearch';
			const addFromDialog = (params) => this.modifyBasketItem(params);
			window[funcName] = addFromDialog;
			this.catalogAddedSelectorId = null;

			const size = this.getProductSearchDialogSize();
			const popup = new BX.CDialog({
				content_url: '/bitrix/tools/sale/product_search_dialog.php?'+
					//todo: 'lang='+this._settings.languageId+
					//todo: '&LID='+this._settings.siteId+
					'&caller=order_edit'+
					'&func_name='+funcName+
					'&STORE_FROM_ID=0'+
					'&public_mode=Y',
				height: size.height,
				width: size.width,
				draggable: true,
				resizable: true,
				min_height: Math.min(500, size.height),
				min_width: Math.min(800, size.width),
				zIndex: 3100
			});

			// A size kept from a previous resize of the window may not fit the current viewport.
			const contentSize = popup.GetInnerPos();
			if (contentSize.width > size.width || contentSize.height > size.height)
			{
				popup.SetSize({
					width: Math.min(contentSize.width, size.width),
					height: Math.min(contentSize.height, size.height),
				});
			}

			// The title is filled by the loaded content; SetTitle keeps the same node, so the id persists.
			const titleId = `catalog-pf-product-search-dialog-title-${Text.getRandom(8).toLowerCase()}`;
			popup.PARTS.TITLE_CONTAINER.id = titleId;
			Dom.attr(popup.DIV, {
				role: 'dialog',
				'aria-modal': 'true',
				'aria-labelledby': titleId,
			});

			// The window is registered once its content is loaded; Tab must not leave it for the page
			// or the slider underneath while it is open.
			const focusTrap = new FocusTrap(popup.DIV, {
				initialFocus: ['input[id$="_query"]', true],
				suppressFocusOnRestore: false,
			});
			focusTrap.captureActiveElement();
			const compatOptions = { compatMode: true };
			const onWindowRegister = () => focusTrap.activate();
			const onWindowClose = () => {
				EventEmitter.unsubscribe(popup, 'onWindowRegister', onWindowRegister, compatOptions);
				EventEmitter.unsubscribe(popup, 'onWindowClose', onWindowClose, compatOptions);
				if (window[funcName] === addFromDialog)
				{
					delete window[funcName];
				}
				focusTrap.destroy();
				this.focusRowAddedFromCatalog();
			};
			EventEmitter.subscribe(popup, 'onWindowRegister', onWindowRegister, compatOptions);
			EventEmitter.subscribe(popup, 'onWindowClose', onWindowClose, compatOptions);

			popup.Show();
		},
		// The content size of the window: the usual size on wide screens, never larger than the viewport
		// minus the frame of BX.CDialog (paddings, borders, title bar), so the whole window stays visible.
		getProductSearchDialogSize()
		{
			const frameWidth = 26;
			const frameHeight = 94;

			return {
				width: Math.max(
					0,
					Math.min(Math.max(800, window.innerWidth - 400), window.innerWidth - frameWidth),
				),
				height: Math.max(
					0,
					Math.min(Math.max(500, window.innerHeight - 400), window.innerHeight - frameHeight),
				),
			};
		},
		// The focus trap has already returned the focus to the opener, so the focus is never lost
		// while the added row is moved to.
		focusRowAddedFromCatalog()
		{
			const selectorId = this.catalogAddedSelectorId;
			this.catalogAddedSelectorId = null;
			if (!selectorId)
			{
				return;
			}

			// The row may still be rendering when the window is closed right after the product is added.
			this.$nextTick(() => {
				ProductSelector.getById(selectorId)?.focusName();
			});
		},
		setSetting(event)
		{
			if (event.target.dataset.settingId === 'taxIncludedOption')
			{
				const value = event.target.checked ? 'Y' : 'N';
				this.$root.$app.changeFormOption('taxIncluded', value);
			}
			else if (event.target.dataset.settingId === 'showDiscountInputOption')
			{
				const value = event.target.checked ? 'Y' : 'N';
				this.$root.$app.changeFormOption('showDiscountBlock', value);
			}
			else if (event.target.dataset.settingId === 'showTaxInputOption')
			{
				const value = event.target.checked ? 'Y' : 'N';
				this.$root.$app.changeFormOption('showTaxBlock', value);
			}
		},
		getSettingItem(item): HTMLElement
		{
			const input = Tag.render`
					<input type="checkbox"  class="ui-ctl-element">
				`;
			input.checked = item.checked;
			input.disabled = item.disabled ?? false;
			input.dataset.settingId = item.id;

			const hintNode = (
				Type.isStringFilled(item.hint)
					? Tag.render`<span class="catalog-product-form-setting-hint" data-hint="${item.hint}"></span>`
					: ''
			);

			const setting = Tag.render`
				<label class="ui-ctl ui-ctl-checkbox ui-ctl-w100">
					${input}
					<div class="ui-ctl-label-text ${item.disabled ? 'catalog-product-form-disabled-setting' : ''}">${item.title}${hintNode}</div>
				</label>
			`;

			BX.UI.Hint.init(setting);

			Event.bind(setting, 'change', this.setSetting.bind(this));

			return setting;
		},
		getSettingItems()
		{
			const items = [
				{
					id: 'showDiscountInputOption',
					checked: (this.options.showDiscountBlock !== 'N'),
					title: this.localize.CATALOG_FORM_ADD_SHOW_DISCOUNTS_OPTION,
				},
			];

			if (this.options.showTaxSettingsSwitcher === 'Y')
			{
				items.unshift({
					id: 'taxIncludedOption',
					checked: (this.options.taxIncluded === 'Y'),
					title: this.localize.CATALOG_FORM_ADD_TAX_INCLUDED,
				});

				items.push({
					id: 'showTaxInputOption',
					checked: (this.options.showTaxBlock !== 'N'),
					title: this.localize.CATALOG_FORM_ADD_SHOW_TAXES_OPTION,
				});
			}

			return items;
		},

		prepareSettingsContent(): HTMLElement
		{
			const content = Tag.render`
					<div class='catalog-pf-product-config-popup'></div>
				`;

			this.getSettingItems().forEach(item => {
				content.append(this.getSettingItem(item));
			});

			return content;
		},
		showConfigPopup(event)
		{
			// if (!this.popupMenu)
			// {
				this.popupMenu = new Popup(null, event.target,
					{
						autoHide: true,
						draggable: false,
						offsetLeft: 0,
						offsetTop: 0,
						noAllPaddings: true,
						bindOptions: {forceBindPosition: true},
						closeByEsc: true,
						focusTrap: true,
						ariaLabel: this.localize.CATALOG_FORM_DISCOUNT_EDIT_PAGE_URL_TITLE,
						events: {
							onShow: () => {
								this.isConfigPopupOpened = true;
							},
							onClose: () => {
								this.isConfigPopupOpened = false;
							},
						},
						content: this.prepareSettingsContent()
					}
				);
			// }

			this.popupMenu.show();
		},
		showConfigPopupFromKeyboard(event: KeyboardEvent): void
		{
			const trigger = event.currentTarget;
			this.showConfigPopup(event);

			const popup = this.popupMenu;
			const content = popup.getContentContainer();
			content?.querySelector('input:not([disabled])')?.focus();
			popup.subscribeOnce('onClose', () => {
				const focused = document.activeElement;
				if (!focused || focused === document.body || content?.contains(focused))
				{
					trigger.focus();
				}
			});
		},
		openSlider(url, options)
		{
			if(!Type.isPlainObject(options))
			{
				options = {};
			}
			options = {...{cacheable: false, allowChangeHistory: false, events: {}}, ...options};
			return new Promise((resolve) =>
				{
					if(Type.isString(url) && url.length > 1)
					{
						options.events.onClose = function(event)
							{
								resolve(event.getSlider());
					};
					BX.SidePanel.Instance.open(url, options);
				}
				else
				{
					resolve();
				}
			});
		}
	},
	computed:
	{
		hasAccessToCatalog()
		{
			return this.options.isCatalogAccess;
		},
		localize()
		{
			return Vue.getFilteredPhrases('CATALOG_');
		},
		countItems()
		{
			return this.order.basket.length;
		},
		isCatalogHidden()
		{
			return this.options.isCatalogHidden;
		},
		...Vuex.mapState({
			productList: state => state.productList,
		})
	},
	mounted()
	{
		BX.UI.Hint.init();
	},
	// language=Vue
	template: `
		<div>
			<div class="catalog-pf-product-add">
				<div class="catalog-pf-product-add-wrapper">
					<button
						type="button"
						class="catalog-pf-product-add-link"
						@click="addBasketItemForm"
						@keydown.enter.space.prevent="addBasketItemForm"
					>{{localize.CATALOG_FORM_ADD_PRODUCT}}</button>
					<button
						v-if="hasAccessToCatalog && !isCatalogHidden"
						type="button"
						class="catalog-pf-product-add-link catalog-pf-product-add-link--gray"
						aria-haspopup="dialog"
						@click="showDialogProductSearch"
						@keydown.enter.space.prevent="showDialogProductSearch"
					>{{localize.CATALOG_FORM_ADD_PRODUCT_FROM_CATALOG}}</button>
					<button
						v-else-if="!isCatalogHidden"
						type="button"
						class="catalog-pf-product-add-link catalog-pf-product-add-link--gray catalog-pf-product-add-link--disabled"
						tabindex="-1"
						aria-disabled="true"
						:data-hint="localize.CATALOG_FORM_ADD_PRODUCT_FROM_CATALOG_DENIED_HINT"
						data-hint-no-icon
					>{{localize.CATALOG_FORM_ADD_PRODUCT_FROM_CATALOG}}</button>
				</div>
				<button
					type="button"
					class="catalog-pf-product-configure-link"
					aria-haspopup="dialog"
					:aria-expanded="String(isConfigPopupOpened)"
					@click="showConfigPopup"
					@keydown.enter.space.prevent="showConfigPopupFromKeyboard"
				>{{localize.CATALOG_FORM_DISCOUNT_EDIT_PAGE_URL_TITLE}}</button>
			</div>
		</div>
	`
});

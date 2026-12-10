import { FormMode, ProductForm } from 'catalog.product-form';
import { CurrencyCore } from 'currency.currency-core';
import { MixinTemplatesType } from './components/templates-type-mixin';
import { ajax as Ajax, Event, Runtime, Type, Text, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import type { BaseEvent } from 'main.core.events';
import { ModeDictionary } from './const/mode-dictionary';
import { announceValue } from 'salescenter.a11y';

// Covers the debounce of the form fields before the form recalculates its total.
const TOTAL_COMMIT_SETTLE_DELAY = 600;

export default {
	mixins: [MixinTemplatesType],
	mounted()
	{
		const editable = this.$root.$app.options.templateMode !== 'view';

		this.$root.$emit('on-change-editable', editable);
		if (this.productForm)
		{
			this.productForm.setEditable(editable);
			const formWrapper = this.$root.$el.querySelector('.salescenter-app-form-wrapper');
			formWrapper.appendChild(this.productForm.layout());
			// the form root is replaced on mount, so the edits are listened to on the stable wrapper
			this.bindTotalCommit(formWrapper);
		}
	},
	created()
	{
		this.refreshId = null;

		const defaultCurrency = this.$root.$app.options.currencyCode || '';

		if (defaultCurrency)
		{
			CurrencyCore.loadCurrencyFormat(defaultCurrency);
		}

		this.$store.dispatch('orderCreation/setCurrency', defaultCurrency);
		if (Type.isArray(this.$root.$app.options.basket))
		{
			const fields = [];
			this.$root.$app.options.basket.forEach((item) => {
				fields.push(item.fields);
			});
			this.$store.commit('orderCreation/setBasket', fields);
		}

		if (Type.isObject(this.$root.$app.options.totals))
		{
			this.$store.commit('orderCreation/setTotal', this.$root.$app.options.totals);
		}

		const basketItems = Type.isArray(this.$root.$app.options.basket)
			? this.$root.$app.options.basket
			: []
		;
		const initialTaxIncluded = basketItems
			.map((item) => item?.fields?.taxIncluded)
			.find((value) => value === 'Y' || value === 'N')
			|| 'Y'
		;

		const productFormOptions = {
			currencySymbol: this.$root.$app.options.currencySymbol,
			currency: defaultCurrency,
			iblockId: this.$root.$app.options.catalogIblockId,
			basePriceId: this.$root.$app.options.basePriceId,
			basket: basketItems,
			totals: this.$root.$app.options.totals,
			taxRateList: this.$root.$app.options.vatRateList,
			measures: this.$root.$app.options.measures,
			showDiscountBlock: this.$root.$app.options.showProductDiscounts,
			showTaxBlock: this.$root.$app.options.showProductTaxes,
			showTaxSettingsSwitcher: 'Y',
			taxIncluded: initialTaxIncluded,
			totalResultLabel: this.$root.$app.options.mode === 'delivery' ? Loc.getMessage('SALESCENTER_SHIPMENT_PRODUCT_BLOCK_TOTAL') : null,
			urlBuilderContext: this.$root.$app.options.urlProductBuilderContext,
			isCatalogPriceEditEnabled: this.$root.$app.options.isCatalogPriceEditEnabled,
			isCatalogDiscountSetEnabled: this.$root.$app.options.isCatalogDiscountSetEnabled,
			fieldHints: this.$root.$app.options.fieldHints,
			hideUnselectedProperties: (this.$root.$app.options.templateMode === 'view'),
			showCompilationModeSwitcher: this.showCompilationModeSwitcher(),
			ownerId: this.$root.$app.options.ownerId,
			ownerTypeId: this.$root.$app.options.ownerTypeId,
			dialogId: this.$root.$app.options.dialogId,
			sessionId: this.$root.$app.options.sessionId,
			isShortProductViewFormat: true,
			enableEmptyProductError: false,
		};

		const pricePrecision = Text.toInteger(this.$root.$app.options.pricePrecision);
		if (pricePrecision > 0)
		{
			productFormOptions.pricePrecision = pricePrecision;
		}

		const displayPrecision = Text.toInteger(this.$root.$app.options.displayPrecision);
		if (displayPrecision >= 0)
		{
			productFormOptions.displayPrecision = displayPrecision;
		}

		this.productForm = new ProductForm(productFormOptions);

		this.announcedProductErrorText = '';
		this.subscribeOnSubmitBlocked();
		this.initTotalAnnouncement();

		this.checkProductErrors();

		EventEmitter.subscribe(
			this.productForm,
			'ProductForm:onBasketChange',
			Runtime.debounce(this.onBasketChange, 500, this),
		);

		EventEmitter.subscribe(
			this.productForm,
			'ProductForm:onErrorsChange',
			Runtime.debounce(this.checkProductErrors, 500, this),
		);

		EventEmitter.subscribe(
			this.productForm,
			'ProductForm:onModeChange',
			this.onProductFormModeChange,
		);

		EventEmitter.subscribe(
			this.productForm,
			'ProductForm:onCompilationCreated',
			this.onProductFormCompilationCreated.bind(this),
		);
	},
	beforeDestroy()
	{
		this.unsubscribeOnSubmitBlocked();
		this.unbindTotalCommit();
	},
	watch: {
		messageDataSenderCode()
		{
			this.productForm.setShowCompilationModeSwitcher(this.showCompilationModeSwitcher());
		},
	},
	computed: {
		messageDataSenderCode()
		{
			return this.$store.state.orderCreation.messageData.senderCode;
		},
	},
	methods: {
		showCompilationModeSwitcher(): boolean
		{
			return this.$root.$app.options.templateMode === 'create'
				&& this.$root.$app.options.showCompilationModeSwitcher === 'Y'
				&& this.$root.$app.options.mode === ModeDictionary.paymentDelivery
				&& this.messageDataSenderCode !== 'bitrix24'
			;
		},
		onProductFormCompilationCreated(event: BaseEvent)
		{
			const data = event.getData();
			this.$root.$app.newCompilationId = data.compilationId;
			this.$root.$app.ownerId = data.ownerId;
			this.$root.$app.options.ownerId = data.ownerId;
		},
		onProductFormModeChange(event: BaseEvent)
		{
			const mode = event.getData().mode;
			if (mode === FormMode.COMPILATION)
			{
				this.$store.commit('orderCreation/enableCompilationMode');
			}
			else
			{
				this.$store.commit('orderCreation/disableCompilationMode');
			}
			this.$emit('on-product-form-mode-change');
		},
		onBasketChange(event: BaseEvent)
		{
			const processRefreshRequest = (data) => {
				if (this.productForm)
				{
					const preparedBasket = [];
					data.basket.forEach((item) => {
						if (!Type.isStringFilled(item.innerId))
						{
							return;
						}
						preparedBasket.push({
							selectorId: item.innerId,
							fields: item,
						});
					});

					this.productForm.setData({
						...data,
						basket: preparedBasket,
					});

					if (Type.isArray(data.basket))
					{
						this.$store.commit('orderCreation/setBasket', data.basket);
					}

					if (Type.isObject(data.total))
					{
						this.$store.commit('orderCreation/setTotal', data.total);
						this.onTotalRecalculated();
					}
				}
			};

			const data = event.getData();
			if (!Type.isArray(data.basket))
			{
				return;
			}
			const fields = [];
			data.basket.forEach((item) => {
				fields.push(item.fields);
			});
			this.$store.commit('orderCreation/setBasket', fields);

			if (this.$root.$app.newCompilationId)
			{
				this.changeCompilationProducts();
			}

			if (this.isNeedDisableSubmit())
			{
				this.$store.commit('orderCreation/disableSubmit');
				this.$store.commit('orderCreation/setHasAvailableProducts', false);

				return;
			}

			this.$store.commit('orderCreation/enableSubmit');
			this.$store.commit('orderCreation/setHasAvailableProducts', true);

			const requestId = Text.getRandom(20);
			this.refreshId = requestId;
			Ajax.runAction(
				'salescenter.api.order.refreshBasket',
				{
					data: {
						orderId: this.$root.$app.orderId,
						basketItems: fields,
					},
				},
			)
				.then((result) => {
					if (this.refreshId !== requestId)
					{
						return;
					}

					const data = BX.prop.getObject(result, 'data', {});
					processRefreshRequest({
						total: BX.prop.getObject(
							data,
							'total',
							{
								discount: 0,
								result: 0,
								sum: 0,
								// resultNumeric: 0,
							},
						),
						basket: BX.prop.get(data, 'items', []),
					});
				})
				.catch((result) => {
					const data = BX.prop.getObject(result, 'data', {});
					processRefreshRequest({
						errors: BX.prop.get(result, 'errors', []),
						basket: BX.prop.get(data, 'items', []),
					});
				});
		},
		changeCompilationProducts()
		{
			const basketItems = this.$store.getters['orderCreation/getBasket']();
			const productIds = basketItems.map((basketItem) => {
				return basketItem.skuId;
			});
			const newCompilationId = this.$root.$app.newCompilationId;
			if (newCompilationId)
			{
				Ajax.runAction(
					'salescenter.compilation.updateCompilation',
					{
						data: {
							newCompilationId,
							productIds,
						},
					},
				);
			}
		},
		checkProductErrors()
		{
			if (this.isNeedDisableSubmit())
			{
				this.$store.commit('orderCreation/disableSubmit');
				this.$store.commit('orderCreation/setHasAvailableProducts', false);
			}
			else
			{
				this.$store.commit('orderCreation/enableSubmit');
				this.$store.commit('orderCreation/setHasAvailableProducts', true);
			}

			this.announceProductErrors();
		},
		subscribeOnSubmitBlocked()
		{
			this.onSubmitBlocked = (event) => {
				const blocked = event.getData() ?? {};
				// Left unannounced when there is nothing to say, so that the fallback phrase is used.
				blocked.isAnnounced = this.announceProductErrors(true, blocked.reasons ?? []);
			};
			EventEmitter.subscribe('BX.Salescenter.App::onSubmitBlocked', this.onSubmitBlocked);
		},
		unsubscribeOnSubmitBlocked()
		{
			EventEmitter.unsubscribe('BX.Salescenter.App::onSubmitBlocked', this.onSubmitBlocked);
		},
		announceProductErrors(force: boolean = false, extraReasons: string[] = []): boolean
		{
			let isAnnounced = false;
			const text = this.getProductErrorText();
			// the same set of errors is announced once, unless the user tries to submit the form again
			if (force || text !== this.announcedProductErrorText)
			{
				const fullText = [text, ...extraReasons].filter((part) => part !== '').join(' ');
				if (fullText !== '')
				{
					this.$root.$app.constructor.showError(fullText);
					isAnnounced = true;
				}
			}
			this.announcedProductErrorText = text;

			return isAnnounced;
		},
		getProductErrorText(): string
		{
			if (!this.productForm?.store)
			{
				return '';
			}

			const messages = this.productForm.store.getters['productList/getBasket']()
				.flatMap((item) => (Type.isArray(item.errors) ? item.errors : []))
				.map((error) => (Type.isStringFilled(error?.message) ? error.message.trim() : ''))
				.filter((message) => message !== '')
			;

			return [...new Set(messages)].join(' ');
		},
		initTotalAnnouncement()
		{
			this.isTotalCommitPending = false;
			this.totalCommitTimeout = null;
			this.announcedTotal = this.getTotalResult();
		},
		bindTotalCommit(element: HTMLElement)
		{
			this.unbindTotalCommit();
			this.totalCommitElement = element;
			this.onTotalCommit = () => this.handleTotalCommit();
			Event.bind(element, 'change', this.onTotalCommit);
			EventEmitter.subscribe('SkuProperty::onChange', this.onTotalCommit);
		},
		unbindTotalCommit()
		{
			clearTimeout(this.totalCommitTimeout);
			if (!this.onTotalCommit)
			{
				return;
			}

			if (this.totalCommitElement)
			{
				Event.unbind(this.totalCommitElement, 'change', this.onTotalCommit);
			}
			EventEmitter.unsubscribe('SkuProperty::onChange', this.onTotalCommit);
			this.totalCommitElement = null;
			this.onTotalCommit = null;
		},
		handleTotalCommit()
		{
			this.isTotalCommitPending = true;
			clearTimeout(this.totalCommitTimeout);
			// the form recalculates the shown total itself, the server answer may come much later or not at all
			this.totalCommitTimeout = setTimeout(() => this.onTotalRecalculated(), TOTAL_COMMIT_SETTLE_DELAY);
		},
		onTotalRecalculated()
		{
			if (!this.isTotalCommitPending)
			{
				return;
			}

			this.isTotalCommitPending = false;
			clearTimeout(this.totalCommitTimeout);

			const total = this.getTotalResult();
			if (total === null || total === this.announcedTotal)
			{
				return;
			}

			this.announcedTotal = total;
			announceValue(Loc.getMessage('SALESCENTER_A11Y_TOTAL_ARIA', { '#TOTAL#': this.formatTotal(total) }));
		},
		getTotalResult(): ?number
		{
			const formTotal = this.productForm?.store?.state?.productList?.total;
			const result = (formTotal ?? this.$store.getters['orderCreation/getTotal'])?.result;

			return Type.isNil(result) || result === '' ? null : Text.toNumber(result);
		},
		formatTotal(total: number): string
		{
			const currency = this.$root.$app.options.currencyCode || '';
			const formatted = currency ? CurrencyCore.currencyFormat(total, currency, true) : '';
			if (!Type.isStringFilled(formatted))
			{
				return String(total);
			}

			// the currency template may contain entities and markup
			const text = new DOMParser().parseFromString(formatted, 'text/html').body.textContent;

			return text.replaceAll(/\s+/g, ' ').trim();
		},
		isNeedDisableSubmit(): boolean
		{
			const basket = this.$store.getters['orderCreation/getBasket']();

			if (
				basket.length <= 0
				|| (this.productForm && Type.isFunction(this.productForm.hasErrors) && this.productForm.hasErrors())
			)
			{
				return true;
			}

			const filledProducts = basket.filter((item) => {
				return (Type.isStringFilled(item.module) && item.productId > 0) || item.name.length > 0;
			});

			return filledProducts.length <= 0;
		},
	},
	template: `
		<div class="salescenter-app-payment-side">
			<div class="salescenter-app-page-content">
				<div class="salescenter-app-form-wrapper"></div>
				<slot name="footer"></slot>
			</div>
		</div>
	`,
};

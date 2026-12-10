import {config} from "../config";
import {Vue} from "ui.vue";
import {Text, Type, Tag, Loc, Event} from "main.core";
import {EventEmitter} from "main.core.events";

import "catalog.product-selector";
import "ui.common";
import "ui.alerts";
import "ui.notification";
import {DiscountType} from "catalog.product-calculator";
import type {FieldScheme} from "catalog.product-calculator";
import {FormInputCode} from "../types/form-input-code";
import {FormErrorCode} from "../types/form-error-code";
import {FormMode} from "../types/form-mode";
import "./fields/quantity";
import "./fields/price";
import "./fields/discount";
import "./fields/tax";
import "./fields/inline-selector";
import "./fields/result-sum";
import {ProductModel} from "catalog.product-model";


Vue.component(config.templateRowName,
	{
		/**
		 * @emits 'changeProduct' {index: number, fields: object}
		 * @emits 'changeRowData' {index: number, fields: object}
		 * @emits 'emitErrorsChange' {index: number, errors: object}
		 * @emits 'refreshBasket'
		 * @emits 'removeItem' {index: number}
		 */

		props: {
			basketItem: Object,
			basketItemIndex: Number,
			basketLength: Number,
			countItems: Number,
			options: Object,
			mode: String,
		},

		data()
		{
			return {
				model: null,
				currencySymbol: null,
				productSelector: null,
				imageControlId: null,
				selectorId: this.basketItem.selectorId,
				defaultMeasure: {
					name: '',
					id: null,
				},
				blocks: {
					productSelector: FormInputCode.PRODUCT_SELECTOR,
					quantity: FormInputCode.QUANTITY,
					price: FormInputCode.PRICE,
					result: FormInputCode.RESULT,
					discount: FormInputCode.DISCOUNT,
					tax: FormInputCode.TAX,
					measure: FormInputCode.MEASURE,
				},
				errorCodes: {
					emptyProductSelector: FormErrorCode.EMPTY_PRODUCT_SELECTOR,
					emptyImage: FormErrorCode.EMPTY_IMAGE,
					emptyQuantity: FormErrorCode.EMPTY_QUANTITY,
					emptyPrice: FormErrorCode.EMPTY_PRICE,
				},
			};
		},
		created()
		{
			this.currencySymbol = this.options.currencySymbol;

			this.model = this.initModel();
			this.syncDefaultTaxFields();
			this.primeCalculator();
			if (Type.isArray(this.options.measures))
			{
				this.options.measures.map((measure) => {
					if (measure['IS_DEFAULT'] === 'Y')
					{
						this.defaultMeasure.name = measure.SYMBOL;
						this.defaultMeasure.code = measure.CODE;

						if (!this.basketItem.fields.measureName && !this.basketItem.fields.measureCode)
						{
							this.changeProductFields({
								measureCode: this.defaultMeasure.code,
								measureName: this.defaultMeasure.name
							});
						}
					}
				});
			}
		},
		methods:
			{
				prepareModelFields(): {}
				{
					const defaultFields = this.basketItem.fields;
					const defaultPrice = Text.toNumber(defaultFields.price);
					let basePrice = defaultFields.basePrice ? defaultFields.basePrice : defaultFields.price;
					if (!Type.isNil(basePrice))
					{
						basePrice = Text.toNumber(basePrice);
					}

					const explicitTaxRate = Text.toNumber(
						defaultFields.taxRate
						?? defaultFields.vatRate
						?? defaultFields.tax,
					);
					const taxId = this.resolveTaxIdFromList(defaultFields.taxId, explicitTaxRate);
					const isDefaultNoVat = (
						explicitTaxRate <= 0
						&&
						Text.toInteger(defaultFields.taxId) === 0
						&& taxId !== null
						&& taxId !== 0
					);
					const taxRate = isDefaultNoVat
						? 0
						: explicitTaxRate || this.resolveTaxRateFromList(taxId) || 0
					;

					return {
						NAME: this.basketItem.fields?.name || '',
						MODULE: this.basketItem.fields?.module || '',
						PROPERTIES: this.basketItem.fields?.properties || {},
						PRODUCT_ID: this.basketItem.fields?.productId,
						ID: this.basketItem.fields?.skuId || this.basketItem.fields?.productId,
						SKU_ID: this.basketItem.fields?.skuId,
						QUANTITY: Text.toNumber(defaultFields.quantity),
						BASE_PRICE: basePrice,
						PRICE: defaultPrice,
						PRICE_NETTO: basePrice,
						PRICE_BRUTTO: defaultPrice,
						PRICE_EXCLUSIVE: this.basketItem.fields.priceExclusive || defaultPrice,
						DISCOUNT_TYPE_ID: Text.toNumber(defaultFields.discountType) || DiscountType.PERCENTAGE,
						DISCOUNT_RATE: Text.toNumber(defaultFields.discountRate),
						DISCOUNT_SUM: Text.toNumber(defaultFields.discount),
						TAX_INCLUDED: this.resolveTaxIncluded(defaultFields) || this.options.taxIncluded,
						TAX_RATE: taxRate,
						TAX_ID: taxId,
						CUSTOMIZED: defaultFields.isCustomPrice || 'N',
						MEASURE_CODE: defaultFields.measureCode || this.defaultMeasure.code,
						MEASURE_NAME: defaultFields.measureName || this.defaultMeasure.name,
					}
				},
				resolveTaxIdFromList(taxId, taxRate = 0): ?number
				{
					const normalizedTaxId = Text.toInteger(taxId);
					const taxRateList = this.options.taxRateList;
					if (!Type.isArray(taxRateList))
					{
						return normalizedTaxId || null;
					}

					if (normalizedTaxId > 0)
					{
						return normalizedTaxId;
					}

					if (normalizedTaxId === 0 && Text.toNumber(taxRate) <= 0)
					{
						return taxRateList.find((item) => item.value === null)?.taxId
							?? null
						;
					}

					return normalizedTaxId;
				},
				resolveTaxRateFromList(taxId): number
				{
					if (!Type.isArray(this.options.taxRateList) || Type.isNil(taxId))
					{
						return 0;
					}

					const tax = this.options.taxRateList.find((item) => item.taxId === Text.toInteger(taxId));

					return Text.toNumber(tax?.value) || 0;
				},
				resolveTaxIncluded(fields: {}): ?string
				{
					const candidates = [fields.taxIncluded, fields.vatIncluded];
					for (const raw of candidates)
					{
						if (raw === true || raw === 'Y' || raw === 'y')
						{
							return 'Y';
						}
						if (raw === false || raw === 'N' || raw === 'n')
						{
							return 'N';
						}
					}

					return null;
				},
				syncDefaultTaxFields(): void
				{
					const modelFields = this.getProductFieldsFromModel();
					const currentTaxIncluded = this.resolveTaxIncluded(this.basketItem.fields ?? {});
					if (
						Type.isNil(modelFields.taxId)
						|| (
							Text.toInteger(this.basketItem.fields?.taxId) === Text.toInteger(modelFields.taxId)
							&& currentTaxIncluded === modelFields.taxIncluded
						)
					)
					{
						return;
					}

					this.changeProductFields({
						taxId: modelFields.taxId,
						taxRate: modelFields.taxRate,
						taxIncluded: modelFields.taxIncluded,
						taxSum: modelFields.taxSum,
					});
				},
				primeCalculator(): void
				{
					const calculator = this.model.getCalculator();
					const fields = calculator.getFields();
					const basePrice = Text.toNumber(fields.BASE_PRICE);
					if (basePrice > 0)
					{
						calculator.setFields(calculator.calculateBasePrice(basePrice));
					}
				},
				initModel(): ProductModel
				{
					const productId = Text.toNumber(this.basketItem.fields?.productId);
					const skuId = Text.toNumber(this.basketItem.fields?.skuId);
					const model = new ProductModel(
						{
							iblockId: Text.toNumber(this.options.iblockId),
							basePriceId: Text.toNumber(this.options.basePriceId),
							currency: this.options.currency,
							isStoreCollectable: false,
							isSimpleModel: (
								Type.isStringFilled(this.basketItem.fields?.name)
								&& productId <= 0
								&& skuId <= 0
							),
							fields: this.prepareModelFields(),
						}
					);

					EventEmitter.subscribe(model, 'onErrorsChange', this.onErrorsChange);

					return model;
				},
				onErrorsChange()
				{
					const errors = Object.values(this.model.getErrorCollection().getErrors());
					this.changeRowData({errors});
					this.$emit('emitErrorsChange', {
						index: this.basketItemIndex,
						errors,
					});
				},
				setCalculatedFields(fields: {}): void
				{
					this.model.getCalculator().setFields(fields);
					const map = {calculatedFields: fields};
					if (Text.toNumber(fields.SUM) >= 0)
					{
						map.sum = Text.toNumber(fields.SUM);
					}

					if (!Type.isNil(fields.ID))
					{
						map.offerId = Text.toNumber(fields.ID);
					}

					this.changeRowData(map);
				},
				getProductFieldsFromModel()
				{
					const modelFields = this.model.getFields();
					const calculatorFields = this.model.getCalculator().getFields();
					return {
						productId: modelFields.PRODUCT_ID,
						skuId: modelFields.SKU_ID,
						name: modelFields.NAME,
						module: modelFields.MODULE,
						basePrice: modelFields.BASE_PRICE,
						price: modelFields.PRICE,
						priceExclusive: modelFields.PRICE_EXCLUSIVE,
						quantity: modelFields.QUANTITY,
						discountRate: modelFields.DISCOUNT_RATE,
						discount: modelFields.DISCOUNT_SUM,
						discountType: modelFields.DISCOUNT_TYPE_ID,
						isCustomPrice: modelFields.CUSTOMIZED || 'N',
						measureCode: modelFields.MEASURE_CODE || '',
						measureName: modelFields.MEASURE_NAME || '',
						properties: modelFields.PROPERTIES || {},
						taxId: modelFields.TAX_ID ?? modelFields.VAT_ID,
						taxRate: Text.toNumber(modelFields.TAX_RATE) || 0,
						taxIncluded: modelFields.TAX_INCLUDED ?? modelFields.VAT_INCLUDED,
						taxSum: Text.toNumber(calculatorFields.TAX_SUM) || 0,
						type: modelFields.TYPE,
						morePhoto: modelFields.MORE_PHOTO,
					};
				},
				changeRowData(product: {}): void
				{
					this.$emit('changeRowData', {
						index: this.basketItemIndex,
						product
					});
				},
				changeProductFields(fields: {}): void
				{
					fields = Object.assign(this.basketItem.fields, fields);
					this.$emit('changeProduct', {
						index: this.basketItemIndex,
						product: {fields},
						skipFieldChecking: this.model.isSimple() && this.basketLength === 1,
					});
				},
				saveCatalogField(changedFields: []): ?Promise
				{
					return this.model.save(changedFields);
				},
				onProductChange(fields: {})
				{
					const calculator = this.model.getCalculator();
					const incomingTaxIncluded = (fields.TAX_INCLUDED === 'Y' || fields.TAX_INCLUDED === 'N')
						? fields.TAX_INCLUDED
						: null;
					let incomingTaxRate = Type.isNil(fields.TAX_RATE)
						? null
						: Text.toNumber(fields.TAX_RATE);

					const taxAware = this.options.showTaxSettingsSwitcher === 'Y';
					const hasIncomingTaxFields = (
						!Type.isUndefined(fields.TAX_RATE)
						|| !Type.isUndefined(fields.TAX_ID)
						|| !Type.isUndefined(fields.VAT_ID)
					);
					if (taxAware && hasIncomingTaxFields)
					{
						const incomingTaxId = fields.TAX_ID ?? fields.VAT_ID;
						const resolvedTaxId = this.resolveTaxIdFromList(incomingTaxId, incomingTaxRate);
						if (!Type.isNil(resolvedTaxId) && resolvedTaxId !== Text.toInteger(incomingTaxId))
						{
							incomingTaxRate = this.resolveTaxRateFromList(resolvedTaxId);
							fields.TAX_ID = resolvedTaxId;
							fields.TAX_RATE = incomingTaxRate;
						}
					}

					const isFirstRealProduct = (
						this.basketLength === 1
						&& !(Text.toNumber(this.basketItem.fields.productId) > 0)
						&& !(Text.toNumber(this.basketItem.fields.skuId) > 0)
					);
					if (taxAware && incomingTaxIncluded && isFirstRealProduct)
					{
						this.$root.$app.options.taxIncluded = incomingTaxIncluded;
					}

					const formTaxIncluded = this.$root.$app.options.taxIncluded;
					const canConvert = (
						taxAware
						&& !isFirstRealProduct
						&& incomingTaxRate !== null
						&& !Type.isUndefined(fields.BASE_PRICE)
					);
					const conversion = canConvert
						? calculator.convertBasePriceForTaxIncluded(
							Text.toNumber(fields.BASE_PRICE),
							incomingTaxRate,
							incomingTaxIncluded,
							formTaxIncluded,
						)
						: {converted: false};
					const needsConversion = conversion.converted;
					if (needsConversion)
					{
						fields.BASE_PRICE = conversion.price;
						fields.TAX_INCLUDED = formTaxIncluded;
						fields.CUSTOMIZED = 'Y';
					}

					const preTaxFields = {};
					const effectiveTaxIncluded = needsConversion ? formTaxIncluded : incomingTaxIncluded;
					if (effectiveTaxIncluded && calculator.getFields().TAX_INCLUDED !== effectiveTaxIncluded)
					{
						preTaxFields.TAX_INCLUDED = effectiveTaxIncluded;
					}
					if (
						incomingTaxRate !== null
						&& incomingTaxRate !== Text.toNumber(calculator.getFields().TAX_RATE)
					)
					{
						preTaxFields.TAX_RATE = incomingTaxRate;
					}
					if (Object.keys(preTaxFields).length > 0)
					{
						calculator.setFields(preTaxFields);
					}

					fields = Object.assign(
						Type.isUndefined(fields.BASE_PRICE)
							? calculator.getFields()
							: calculator.calculateBasePrice(fields.BASE_PRICE),
						fields,
					);

					this.changeRowData(
						{catalogPrice: fields.BASE_PRICE}
					);
					this.processFields(fields);
					this.setCalculatedFields(fields);
				},
				onProductSelect()
				{
					this.changeProductFields({
						additionalFields: {
							originBasketId: '',
							originProductId: '',
						},
					});
				},
				onProductClear()
				{
					/*const fields = this.model.getCalculator().calculatePrice(0);

					fields.BASE_PRICE = 0;
					fields.NAME = '';
					fields.ID = 0;
					fields.PRODUCT_ID = 0;
					fields.SKU_ID = 0;
					fields.MODULE = '';

					this.setCalculatedFields(fields);*/
				},
				onChangeSum(sum: number)
				{
					const priceItem = (sum / Text.toNumber(this.basketItem.fields.quantity));
					if (this.isEditablePrice())
					{
						const price = priceItem + Text.toNumber(this.basketItem.fields.discount);
						this.onChangePrice(price);
					}
					else if (this.isEditableDiscount())
					{
						const discount = this.basketItem.fields.basePrice - priceItem;
						this.toggleDiscount('Y');
						this.changeDiscountType(DiscountType.MONETARY);
						this.changeDiscount(discount);
					}

				},
				onChangePrice(newPrice)
				{
					this.changeBasePrice(newPrice);
					if (this.isSaveablePrice())
					{
						this.saveCatalogField(['BASE_PRICE']).then(()=>{
							this.changeRowData(
								{catalogPrice: newPrice}
							);
						});
					}
				},
				onSelectMeasure(measure: {})
				{
					this.changeMeasure(measure);
					this.model.showSaveNotifier(
						'measureChanger_' + this.selectorId,
						{
							title: Loc.getMessage('CATALOG_PRODUCT_MODEL_SAVING_NOTIFICATION_MEASURE_CHANGED_QUERY'),
							events: {
								onSave: () => {
									this.saveCatalogField(['MEASURE_CODE', 'MEASURE_NAME']);
								}
							},
						}
					);
				},
				toggleDiscount(value: string): void
				{
					if (this.isReadOnly)
					{
						return;
					}

					this.changeRowData(
						{showDiscount: value}
					);

					if (value === 'Y')
					{
						setTimeout(
							() => this.$refs?.discountWrapper?.$refs?.discountInput?.focus()
						);
					}
				},
				toggleTax(value: string): void
				{
					this.changeRowData(
						{showTax: value}
					);
				},
				processFields(fields: {}): void
				{
					this.model.getCalculator().setFields(fields);
					this.model.setFields(fields);

					if (!Type.isNil(fields.SUM))
					{
						this.changeRowData({sum: fields.SUM});
					}

					this.changeProductFields({...this.basketItem.fields, ...this.getProductFieldsFromModel()});
				},
				onChangeQuantity(quantity: number): void
				{
					this.model.getCalculator().setFields();
					this.processFields(
						this.model.getCalculator().calculateQuantity(quantity)
					);
				},
				changeMeasure(measure: {}): void
				{
					const productFields = this.basketItem.fields;
					productFields['measureCode'] = measure.code;
					productFields['measureName'] = measure.name;
					this.processFields({
						MEASURE_CODE: measure.code,
						MEASURE_NAME: measure.name,
					});
				},
				changeBasePrice(price: number): void
				{
					this.model.setField('BASE_PRICE', price);
					this.processFields(
						this.model.getCalculator().calculateBasePrice(price)
					);
				},
				changePrice(price: number): FieldScheme
				{
					this.model.getCalculator().setFields(
						this.model.getCalculator().calculateBasePrice(this.basketItem.catalogPrice)
					);
					const calculatedFields = this.model.getCalculator().calculatePrice(price);
					this.processFields(calculatedFields);
					return calculatedFields;
				},
				changeDiscountType(discountType: string): FieldScheme
				{
					const type = (Text.toNumber(discountType) === DiscountType.MONETARY) ?  DiscountType.MONETARY : DiscountType.PERCENTAGE;
					const calculatedFields = this.model.getCalculator().calculateDiscountType(type);
					this.processFields(calculatedFields);
					return calculatedFields;
				},
				changeDiscount(discount: number): FieldScheme
				{
					const calculatedFields = this.model.getCalculator().calculateDiscount(discount);
					this.processFields(calculatedFields);
					return  calculatedFields;
				},
				changeTax(fields)
				{
					const calculatedFields = this.model.getCalculator().calculateTax(Text.toNumber(fields.taxValue));
					calculatedFields.TAX_ID = fields.taxId;
					this.processFields(calculatedFields)
					return  calculatedFields;
				},
				changeTaxIncluded(taxIncluded)
				{
					const calculator = this.model.getCalculator();
					if (taxIncluded === calculator.getFields().TAX_INCLUDED)
					{
						return;
					}

					const calculatedFields = calculator.calculateTaxIncluded(taxIncluded);
					this.processFields(calculatedFields);
					return calculatedFields;
				},
				removeItem()
				{
					this.$emit('removeItem', {
						index: this.basketItemIndex
					});
				},
				isRequiredField(code: string): boolean
				{
					return Type.isArray(this.options.requiredFields) && this.options.requiredFields.includes(code);
				},
				isVisibleBlock(code): boolean
				{
					return Type.isArray(this.options.visibleBlocks) && this.options.visibleBlocks.includes(code)
				},
				isCompilationMode(): boolean
				{
					return this.mode === FormMode.COMPILATION;
				},
				getPriceValue()
				{
					if (this.isCompilationMode())
					{
						return this.isEditableField(this.blocks.price)
							? this.basketItem.fields.basePrice
							: this.basketItem.catalogPrice
						;
					}

					return this.basketItem.fields.basePrice;
				},
				getQuantityValue()
				{
					if ((this.isCompilationMode()))
					{
						return this.isEditableField(this.blocks.quantity)
							? this.basketItem.fields.quantity
							: 1
						;
					}

					return this.basketItem.fields.quantity;
				},
				getSumValue()
				{
					if ((this.isCompilationMode()))
					{
						return this.isEditableField(this.blocks.result)
							? this.basketItem.sum
							: this.basketItem.catalogPrice
						;
					}

					return this.basketItem.sum;
				},
				getDiscountValue()
				{
					if ((this.isCompilationMode()))
					{
						return this.isEditableField(this.blocks.discount)
							? this.basketItem.fields.discount
							: 0
						;
					}

					return this.basketItem.fields.discount;
				},
				getDiscountRateValue()
				{
					if ((this.isCompilationMode()))
					{
						return this.isEditableField(this.blocks.discount)
							? this.basketItem.fields.discountRate
							: 0
						;
					}

					return this.basketItem.fields.discountRate;
				},
				hasError(code): boolean
				{
					if (this.basketItem.errors.length === 0 || (this.model.isEmpty() && !this.model.isChanged()))
					{
						return false;
					}

					const filteredErrors = this.basketItem.errors.filter((error) => {
						return error.code === code
					});

					return filteredErrors.length > 0;
				},
				isEditablePrice(): boolean
				{
					return this.options?.editableFields.includes(FormInputCode.PRICE)
						&& (
							this.model.isNew()
							|| !this.model.isCatalogExisted()
							|| this.options?.isCatalogPriceEditEnabled
						)
					;
				},
				isEditableDiscount(): boolean
				{
					return this.options?.isCatalogDiscountSetEnabled;
				},
				isSaveablePrice(): boolean
				{
					return this.options.isCatalogPriceEditEnabled
						&& this.options.isCatalogPriceSaveEnabled
						&& this.model.isNew()
					;
				},
				isEditableField(code): boolean
				{
					if (code === FormInputCode.PRICE && !this.isEditablePrice())
					{
						return false;
					}
					else if (code === FormInputCode.DISCOUNT && !this.isEditableDiscount())
					{
						return false;
					}
					else if (
						code === FormInputCode.RESULT
						&& !this.options?.isCatalogDiscountSetEnabled
						&& !this.isEditablePrice()
					)
					{
						return false;
					}

					return this.options?.editableFields.includes(code);
				},
				getHint(code): ?{}
				{
					return this.options?.fieldHints[code];
				},
				hasHint(code): boolean
				{
					if (code === FormInputCode.PRICE && !this.options?.isCatalogPriceEditEnabled)
					{
						return !this.isEditablePrice();
					}

					return false;
				},
			},
		watch:
			{
				taxIncluded(value, oldValue){
					if (value !== oldValue)
					{
						this.changeTaxIncluded(value);
					}
				}
			},
		computed:
			{
				localize()
				{
					return Vue.getFilteredPhrases('CATALOG_FORM_');
				},
				showDiscount(): boolean
				{
					return this.showDiscountBlock && this.basketItem.showDiscount === 'Y';
				},
				getPriceExclusive(): ?number
				{
					return this.basketItem.fields.priceExclusive || this.basketItem.fields.price
				},
				showDiscountBlock(): boolean
				{
					return this.options.showDiscountBlock === 'Y'
						&& this.isVisibleBlock(this.blocks.discount)
						&& !this.isReadOnly
					;
				},
				showTaxBlock(): boolean
				{
					return this.options.showTaxBlock === 'Y'
						&& this.options.taxRateList.length > 0
						&& this.isVisibleBlock(this.blocks.tax)
						&& !this.isReadOnly
					;
				},
				showRemoveIcon(): boolean
				{
					if (this.isReadOnly)
					{
						return false;
					}

					if (this.countItems > 1)
					{
						return true;
					}

					return !Type.isNil(this.basketItem.offerId);
				},
				showTaxSelector(): boolean
				{
					return this.basketItem.showTax === 'Y';
				},
				showBasePrice(): boolean
				{
					return this.basketItem.fields.discount > 0
						|| (Text.toNumber(this.basketItem.fields.price) !== Text.toNumber(this.basketItem.fields.basePrice))
					;
				},
				getMeasureName(): string
				{
					return this.basketItem.fields.measureName || this.defaultMeasure.name;
				},
				getMeasureCode(): string
				{
					return this.basketItem.fields.measureCode || this.defaultMeasure.code;
				},
				taxSum(): number
				{
					if (this.taxRate <= 0)
					{
						return 0;
					}

					if (!Type.isNil(this.basketItem.fields?.taxSum))
					{
						return Text.toNumber(this.basketItem.fields.taxSum);
					}

					return Text.toNumber(this.basketItem.fields?.vatAmount) || 0;
				},
				taxRate(): number
				{
					const fromFields = Text.toNumber(this.basketItem.fields?.taxRate);
					if (fromFields > 0)
					{
						return fromFields;
					}

					return this.resolveTaxRateFromList(this.basketItem.fields?.taxId);
				},
				taxIncluded(): string
				{
					return this.basketItem.fields.taxIncluded;
				},
				isTaxIncluded(): boolean
				{
					return this.taxIncluded === 'Y';
				},
				isReadOnly(): boolean
				{
					return this.mode === FormMode.READ_ONLY;
				},
				getErrorsText(): string
				{
					let errorText = this.basketItem.errors.length !== 0 && !this.model.isEmpty() && this.model.isChanged()
						? Loc.getMessage('CATALOG_PRODUCT_MODEL_ERROR_NOTIFICATION')
						: ''
					;
					const basketItemOfferId = this.basketItem.offerId;

					return errorText;
				},
				hasSku()
				{
					return this.basketItem.skuTree !== '';
				},
			},
		// language=Vue
		template: `
		<div>
			<div class="catalog-pf-product-item" v-bind:class="{ 'catalog-pf-product-item--borderless': !isReadOnly && basketItemIndex === 0 }">
				<div class="catalog-pf-product-item--remove" @click="removeItem" v-if="showRemoveIcon"></div>
				<div class="catalog-pf-product-item--num">
					<div class="catalog-pf-product-index">{{basketItemIndex + 1}}</div>
				</div>
				<div class="catalog-pf-product-item--left">
					<div v-if="isVisibleBlock(blocks.productSelector)" class="catalog-pf-product-item-inline-selector">
						<div v-if="!this.isReadOnly" class="catalog-pf-product-item-section">
							<div class="catalog-pf-product-label">{{localize.CATALOG_FORM_NAME}}</div>
						</div>
						<${config.templateFieldInlineSelector}
							:basketItem="basketItem"
							:basketLength="basketLength"
							:options="options"
							:model="model"
							:editable="isEditableField(blocks.productSelector)"
							@onProductChange="onProductChange"
							@onProductSelect="onProductSelect"
							@onProductClear="onProductClear"
							@saveCatalogField="saveCatalogField"
						/>
					</div>
				</div>
				<div class="catalog-pf-product-item--right">
					<div class="catalog-pf-product-item-section">
						<div v-if="isVisibleBlock(blocks.price)" class="catalog-pf-product-label" style="width: 94px">
							{{localize.CATALOG_FORM_PRICE}}
						</div>
						<div v-if="isVisibleBlock(blocks.quantity)" class="catalog-pf-product-label" style="width: 72px">
							{{localize.CATALOG_FORM_QUANTITY}}
						</div>
						<div v-if="isVisibleBlock(blocks.result)" class="catalog-pf-product-label" style="width: 94px">
							{{localize.CATALOG_FORM_RESULT}}
						</div>
					</div>
					<div class="catalog-pf-product-item-section">
	
						<div v-if="isVisibleBlock(blocks.price)" class="catalog-pf-product-control" style="width: 94px">
							<${config.templateFieldPrice}
								:selectorId="basketItem.selectorId"
								:price="getPriceValue()"
								:options="options"
								:editable="isEditableField(blocks.price)"
								:hasError="hasError(errorCodes.emptyPrice)"
								@onChangePrice="onChangePrice"
								@saveCatalogField="saveCatalogField"
							/>
						</div>
	
						<div v-if="isVisibleBlock(blocks.quantity)" class="catalog-pf-product-control" style="width: 72px">
							<${config.templateFieldQuantity}
								:quantity="getQuantityValue()"
								:measureCode="getMeasureCode"
								:measureRatio="basketItem.fields.measureRatio"
								:measureName="getMeasureName"
								:hasError="hasError(errorCodes.emptyQuantity)"
								:options="options"
								:editable="isEditableField(blocks.quantity)"
								@onChangeQuantity="onChangeQuantity"
								@onSelectMeasure="onSelectMeasure"
							/>
						</div>
	
						<div v-if="isVisibleBlock(blocks.result)" class="catalog-pf-product-control" style="width: 94px">
							<${config.templateFieldResultSum}
									data-testid="catalog-product-form-row-result"
									:sum="getSumValue()"
									:options="options"
									:editable="isEditableField(blocks.result)"
									@onChangeSum="onChangeSum"
							/>
						</div>
					</div>
					<div v-if="hasError(errorCodes.emptyQuantity)" class="catalog-pf-product-item-section">
						<div class="catalog-product-error">{{localize.CATALOG_FORM_ERROR_EMPTY_QUANTITY_1}}</div>
					</div>
					<div v-if="hasError(errorCodes.emptyPrice)" class="catalog-pf-product-item-section">
						<div v-if="isEditableField(blocks.price)" class="catalog-product-error">{{localize.CATALOG_FORM_ERROR_EMPTY_PRICE_1}}</div>
						<div v-else class="catalog-product-error">{{localize.CATALOG_FORM_ERROR_EMPTY_PRICE_FILL_IN_CARD}}</div>
					</div>
					<div v-if="showDiscountBlock" class="catalog-pf-product-item-section">
						<div
							v-if="showDiscount"
							class="catalog-pf-product-link-toggler catalog-pf-product-link-toggler--hide"
							role="button"
							tabindex="0"
							aria-expanded="true"
							@click="toggleDiscount('N')"
							@keydown.enter.space.prevent="toggleDiscount('N')"
						>{{localize.CATALOG_FORM_DISCOUNT_TITLE}}</div>
						<div
							v-else
							class="catalog-pf-product-link-toggler catalog-pf-product-link-toggler--show"
							role="button"
							tabindex="0"
							aria-expanded="false"
							@click="toggleDiscount('Y')"
							@keydown.enter.space.prevent="toggleDiscount('Y')"
						>{{localize.CATALOG_FORM_DISCOUNT_TITLE}}</div>
					</div>
	
					<div v-if="showDiscount" class="catalog-pf-product-item-section">
						<${config.templateFieldDiscount}
							:discount="getDiscountValue()"
							:discountType="basketItem.fields.discountType"
							:discountRate="getDiscountRateValue()"
							:options="options"
							:editable="isEditableField(blocks.discount)"
							ref="discountWrapper"
							@changeDiscount="changeDiscount"
							@changeDiscountType="changeDiscountType"
						/>
					</div>
	
					<div v-if="showTaxBlock" class="catalog-pf-product-item-section catalog-pf-product-item-section--dashed">
						<div
							v-if="showTaxSelector"
							data-testid="catalog-product-form-tax-toggle"
							class="catalog-pf-product-link-toggler catalog-pf-product-link-toggler--hide"
							role="button"
							tabindex="0"
							aria-expanded="true"
							@click="toggleTax('N')"
							@keydown.enter.space.prevent="toggleTax('N')"
						>{{localize.CATALOG_FORM_TAX_TITLE}}</div>
						<div
							v-else
							data-testid="catalog-product-form-tax-toggle"
							class="catalog-pf-product-link-toggler catalog-pf-product-link-toggler--show"
							role="button"
							tabindex="0"
							aria-expanded="false"
							@click="toggleTax('Y')"
							@keydown.enter.space.prevent="toggleTax('Y')"
						>{{localize.CATALOG_FORM_TAX_TITLE}}</div>
					</div>
					<div v-if="showTaxSelector && showTaxBlock" class="catalog-pf-product-item-section">
						<${config.templateFieldTax}
							:taxId="basketItem.fields.taxId"
							:options="options"
							:editable="isEditableField(blocks.tax)"
							:taxRate="taxRate"
							:taxSum="taxSum"
							:currencySymbol="currencySymbol"
							@changeTax="changeTax"
						/>
					</div>
					<div class="catalog-pf-product-item-section catalog-pf-product-item-section--dashed"></div>
				</div>
				<div class="catalog-pf-product-item">
				</div>
			</div>
			<div>
				<div class="catalog-product-error" v-html="getErrorsText"></div>
			</div>
		</div>
	`
	});

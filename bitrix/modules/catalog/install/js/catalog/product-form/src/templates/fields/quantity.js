import {Menu} from 'main.popup';
import type {MenuItem} from 'main.popup';
import {Loc, Runtime, Type, Text} from 'main.core';
import {Vue} from "ui.vue";
import {config} from "../../config";
import type {BaseEvent} from "main.core.events";

Vue.component(config.templateFieldQuantity,
{
	/**
	 * @emits 'onChangeQuantity' {quantity: number}
	 * @emits 'onSelectMeasure' {quantity: number, }
	 */

	props: {
		measureCode: Number,
		measureRatio: Number,
		measureName: String,
		quantity: Number,
		editable: Boolean,
		saveableMeasure: Boolean,
		hasError: Boolean,
		options: Object,
	},
	data()
	{
		return {
			isMenuOpened: false,
		};
	},
	computed:
	{
		localize()
		{
			return Vue.getFilteredPhrases('CATALOG_');
		},
		isMeasureSelectable(): boolean
		{
			return this.editable && Type.isArrayFilled(this.options?.measures);
		},
		measureAriaLabel(): ?string
		{
			if (!this.isMeasureSelectable)
			{
				return null;
			}

			return Loc.getMessage('CATALOG_FORM_MEASURE_ARIA', {
				'#VALUE#': this.measureName,
			});
		},
	},
	beforeDestroy()
	{
		this.popupMenu?.destroy();
	},
	created()
	{
		this.onInputQuantityHandler = Runtime.debounce(this.onInputQuantity, 500, this);
	},
	methods:
	{
		onInputQuantity(event: BaseEvent): void
		{
			if (!this.editable)
			{
				return;
			}

			event.target.value = event.target.value.replace(/[^.\d]/g,'.');
			const newQuantity = Text.toNumber(event.target.value);
			const lastSymbol = event.target.value.substr(-1);

			if (lastSymbol === '.')
			{
				return;
			}

			this.changeQuantity(newQuantity);
		},
		calculateCorrectionFactor(quantity, measureRatio)
		{
			let factoredQuantity = quantity;
			let factoredRatio = measureRatio;
			let correctionFactor = 1;

			while (!(Number.isInteger(factoredQuantity) && Number.isInteger(factoredRatio)))
			{
				correctionFactor *= 10;
				factoredQuantity = quantity * correctionFactor;
				factoredRatio = measureRatio * correctionFactor;
			}

			return correctionFactor;
		},
		incrementValue()
		{
			if (!this.editable)
			{
				return;
			}

			const correctionFactor = this.calculateCorrectionFactor(this.quantity, this.measureRatio);
			const quantity = (this.quantity * correctionFactor + this.measureRatio * correctionFactor) / correctionFactor;
			this.changeQuantity(quantity);
		},
		decrementValue()
		{
			if (this.quantity > this.measureRatio && this.editable)
			{
				const correctionFactor = this.calculateCorrectionFactor(this.quantity, this.measureRatio);
				const quantity = (this.quantity * correctionFactor - this.measureRatio * correctionFactor) / correctionFactor;
				this.changeQuantity(quantity);
			}
		},
		changeQuantity(value: number)
		{
			this.$emit('onChangeQuantity', value);
		},
		showPopupMenu(target: HTMLElement, isKeyboard: boolean = false)
		{
			if (!this.editable || !Type.isArray(this.options.measures))
			{
				return;
			}

			const menuItems = [];
			this.options.measures.forEach((item) => {
				menuItems.push({
					text: item.SYMBOL,
					item: item,
					onclick: this.selectMeasure,
				})
			});

			const selectedIndex = this.options.measures.findIndex(
				(item) => Text.toNumber(item.CODE) === Text.toNumber(this.measureCode),
			);

			if (menuItems.length > 0)
			{
				this.popupMenu?.destroy();
				this.popupMenu = new Menu({
					bindElement: target,
					items: menuItems,
					// Destroy the menu after it closes, otherwise every opening leaves its DOM nodes behind.
					cacheable: false,
					// Menu navigation moves focus into the menu only when it has a focus trap,
					// which is disabled by default unless the dialog focus trap setting is on.
					focusTrap: isKeyboard ? { initialFocus: 'container' } : undefined,
					events: {
						onShow: () => {
							this.isMenuOpened = true;
							if (isKeyboard)
							{
								// The menu focuses its first item; move focus to the current value.
								this.popupMenu?.getMenuItems()[selectedIndex]?.focus(true);
							}
						},
						onClose: () => {
							this.isMenuOpened = false;
						},
					},
				});

				this.popupMenu.show();
			}
		},
		selectMeasure(event: BaseEvent, params: MenuItem)
		{
			this.$emit('onSelectMeasure', {
				code: params.options?.item.CODE,
				name: params.options?.item.SYMBOL,
			});

			if (this.popupMenu)
			{
				this.popupMenu.close();
			}
		},
	},
	// language=Vue
	template: `
		<div class="catalog-pf-product-input-wrapper" v-bind:class="{ 'ui-ctl-danger': hasError }">
			<input 	
				type="text" class="catalog-pf-product-input"
				v-bind:class="{ 'catalog-pf-product-input--disabled': !editable }"
				:value="quantity"
				@input="onInputQuantityHandler"
				:disabled="!editable"
				:aria-label="localize.CATALOG_FORM_QUANTITY"
				data-name="quantity"
				:data-value="quantity"
			>
			<div
				class="catalog-pf-product-input-info catalog-pf-product-input-info--action"
				:role="isMeasureSelectable ? 'button' : null"
				:tabindex="isMeasureSelectable ? 0 : null"
				:aria-label="measureAriaLabel"
				:aria-haspopup="isMeasureSelectable ? 'menu' : null"
				:aria-expanded="isMeasureSelectable ? String(isMenuOpened) : null"
				@click="showPopupMenu($event.target)"
				@keydown.enter.space.down.prevent="showPopupMenu($event.currentTarget, true)"
			>
				<span :title="measureName">{{ measureName }}</span>
			</div>
		</div>
	`
});
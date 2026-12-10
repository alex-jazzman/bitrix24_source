/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_fonts_opensans, main_core) {
	'use strict';

	class CounterColor {
		static DANGER = 'ui-counter-danger';
		static WARNING = 'ui-counter-warning';
		static SUCCESS = 'ui-counter-success';
		static PRIMARY = 'ui-counter-primary';
		static GRAY = 'ui-counter-gray';
		static LIGHT = 'ui-counter-light';
		static WHITE = 'ui-counter-white';
		static DARK = 'ui-counter-dark';
		static THEME = 'ui-counter-theme';
	}

	class CounterSize {
		static SMALL = 'ui-counter-sm';
		static LARGE = 'ui-counter-lg';
		static MEDIUM = 'ui-counter-md';
	}

	class CounterStyle {
		static FILLED_EXTRA = '--style-filled-extra';
		static FILLED = '--style-filled';
		static FILLED_INVERTED = '--style-filled-inverted';
		static FILLED_ALERT = '--style-filled-alert';
		static FILLED_ALERT_INVERTED = '--style-filled-alert-inverted';
		static FILLED_WARNING = '--style-filled-warning';
		static FILLED_SUCCESS = '--style-filled-success';
		static FILLED_SUCCESS_INVERTED = '--style-filled-success-inverted';
		static FILLED_NO_ACCENT = '--style-filled-no-accent';
		static FILLED_NO_ACCENT_INVERTED = '--style-filled-no-accent-inverted';
		static TINTED_NO_ACCENT = '--style-tinted-no-accent';
		static OUTLINE_NO_ACCENT = '--style-outline-no-accent';
	}

	class Counter {
		static Color = CounterColor;
		static Size = CounterSize;
		static Style = CounterStyle;
		static BaseClassname = 'ui-counter';
		options;
		container;
		counterContainer;
		secondaryContainer;
		animate;
		isDouble;
		value;
		maxValue;
		size;
		color;
		secondaryColor;
		border;
		#usePercentSymbol = false;
		#useAirDesign = false;
		#style = CounterStyle.FILLED;
		#hideIfZero = false;
		#node;
		#id = undefined;
		#animationTimers = new Set();
		static initFromCounterNode(node) {
			if (main_core.Dom.hasClass(node, Counter.BaseClassname) === false) {
				return null;
			}
			const options = {};
			options.useAirDesign = main_core.Dom.hasClass(node, '--air');
			options.style = Counter.#findClassValue(node, Counter.Style) ?? Counter.Style.FILLED;
			options.color = Counter.#findClassValue(node, Counter.Color) ?? Counter.Color.PRIMARY;
			options.size = Counter.#findClassValue(node, Counter.Size) ?? Counter.Size.MEDIUM;
			options.value = parseInt(main_core.Dom.attr(node, 'data-value'), 10);
			options.hideIfZero = main_core.Dom.hasClass(node, '--hide-zero');
			options.border = main_core.Dom.hasClass(node, 'ui-counter-border');
			const innerText = node.querySelector(':scope > .ui-counter-inner')?.textContent.trim() ?? '';
			options.usePercentSymbol = innerText.endsWith('%');
			const secondaryNode = node.querySelector(':scope > .ui-counter-secondary');
			options.isDouble = secondaryNode !== null;
			if (secondaryNode) {
				options.secondaryColor = Counter.#findClassValue(secondaryNode, Counter.Color) ?? Counter.Color.PRIMARY;
			}
			options.node = node;
			options.id = node.id;
			return new Counter(options);
		}
		static #findClassValue(node, values) {
			return Object.values(values).find(value => {
				return main_core.Dom.hasClass(node, value);
			});
		}
		static updateCounterNodeValue(node, value) {
			const counter = Counter.initFromCounterNode(node);
			if (counter && main_core.Type.isNumber(value)) {
				counter.update(value);
			}
		}
		constructor(options = {}) {
			this.options = main_core.Type.isPlainObject(options) ? options : {};
			this.#useAirDesign = this.options.useAirDesign === true;
			this.#node = this.options.node ?? null;
			this.container = null;
			this.counterContainer = null;
			this.secondaryContainer = null;
			this.animate = main_core.Type.isBoolean(this.options.animate) ? this.options.animate : false;
			this.isDouble = main_core.Type.isBoolean(this.options.isDouble) ? this.options.isDouble : false;
			this.value = 0;
			this.#setPositiveValue(this.options.value);
			this.maxValue = main_core.Type.isNumber(this.options.maxValue) ? Math.max(0, this.options.maxValue) : 99;
			this.size = main_core.Type.isString(this.options.size) ? this.options.size : CounterSize.MEDIUM;
			this.color = main_core.Type.isString(this.options.color) ? this.options.color : CounterColor.PRIMARY;
			this.secondaryColor = main_core.Type.isString(this.options.secondaryColor) ? this.options.secondaryColor : CounterColor.PRIMARY;
			this.border = main_core.Type.isBoolean(this.options.border) ? this.options.border : false;
			this.#usePercentSymbol = this.options?.usePercentSymbol === true;
			this.#style = this.options.style ?? CounterStyle.FILLED;
			this.#hideIfZero = this.options.hideIfZero === true;
			this.#id = this.options.id;
		}
		setValue(value) {
			this.#setPositiveValue(value);
			main_core.Dom.attr(this.getContainer(), 'data-value', this.value);
			main_core.Dom.removeClass(this.getContainer(), '--one-digit');
			if (this.value < 10 && this.#usePercentSymbol === false) {
				main_core.Dom.addClass(this.getContainer(), '--one-digit');
			}
			return this;
		}
		getValue() {
			if (this.#usePercentSymbol) {
				return this.value;
			}
			if (this.value <= this.maxValue) {
				return this.value;
			}
			return `${this.maxValue}+`;
		}
		getRealValue() {
			return this.value;
		}
		setMaxValue(value) {
			if (main_core.Type.isNumber(value)) {
				this.maxValue = value < 0 ? 0 : value;
			}
			return this;
		}
		getMaxValue() {
			return this.maxValue;
		}
		getId() {
			return this.#id;
		}
		isBorder() {
			return this.border;
		}
		setAirDesign(flag = true) {
			this.#useAirDesign = flag === true;
			if (!this.container) {
				return this;
			}
			if (this.#useAirDesign) {
				main_core.Dom.addClass(this.container, '--air');
			} else {
				main_core.Dom.removeClass(this.container, '--air');
			}
			return this;
		}
		setColor(color) {
			if (main_core.Type.isStringFilled(color)) {
				this.getContainer();
				main_core.Dom.removeClass(this.container, this.color);
				this.color = color;
				main_core.Dom.addClass(this.container, this.color);
			}
			return this;
		}
		setStyle(style) {
			if (this.container && this.#useAirDesign) {
				main_core.Dom.removeClass(this.container, this.#style);
				main_core.Dom.addClass(this.container, style);
			}
			this.#style = style;
			return this;
		}
		setSize(size) {
			if (main_core.Type.isStringFilled(size)) {
				main_core.Dom.removeClass(this.container, this.size);
				this.size = size;
				main_core.Dom.addClass(this.container, this.size);
			}
			return this;
		}
		setAnimate(animate) {
			if (main_core.Type.isBoolean(animate)) {
				this.animate = animate;
			}
			return this;
		}
		createSecondaryContainer() {
			if (!this.isDouble) {
				return;
			}
			this.secondaryContainer = main_core.Tag.render`
			<div class="ui-counter-secondary"></div>
		`;
			main_core.Dom.append(this.secondaryContainer, this.container);
		}
		setSecondaryColor() {
			if (this.secondaryContainer === null) {
				return;
			}
			main_core.Dom.removeClass(this.secondaryContainer, this.secondaryColor);
			main_core.Dom.addClass(this.secondaryContainer, this.secondaryColor);
		}
		setBorder(border) {
			if (!main_core.Type.isBoolean(border)) {
				console.warn('Parameter "border" is not boolean');
				return this;
			}
			this.border = border;
			const borderedCounterClassname = this.#getBorderClassname(true);
			if (border) {
				main_core.Dom.addClass(this.container, borderedCounterClassname);
			} else {
				main_core.Dom.removeClass(this.container, borderedCounterClassname);
			}
			return this;
		}
		setUsePercentSymbol(flag) {
			const usePercentSymbol = flag === true;
			if (usePercentSymbol === this.#usePercentSymbol) {
				return this;
			}
			this.#usePercentSymbol = usePercentSymbol;
			if (this.container || this.#node) {
				this.#renderValue(this.value);
			}
			return this;
		}
		isUsePercentSymbol() {
			return this.#usePercentSymbol;
		}
		#getBorderClassname(border) {
			if (border) {
				return 'ui-counter-border';
			}
			return '';
		}
		update(value) {
			this.getContainer();
			if (Boolean(this.animate) === true && this.#useAirDesign === false) {
				this.updateAnimated(value);
			} else {
				this.#renderValue(value);
			}
		}
		#renderValue(value) {
			this.setValue(value);
			if (this.#useAirDesign) {
				const oldCounterContainer = this.counterContainer;
				this.counterContainer = null;
				this.counterContainer = this.getCounterContainer();
				main_core.Dom.replace(oldCounterContainer, this.counterContainer);
			} else {
				main_core.Dom.adjust(this.getCounterContainer(), {
					text: this.#getDisplayText()
				});
			}
		}
		updateAnimated(value) {
			this.getContainer();
			const previousValue = this.value;
			this.#setPositiveValue(value);
			if (this.value > previousValue && previousValue < this.maxValue) {
				main_core.Dom.addClass(this.counterContainer, 'ui-counter-plus');
			} else if (this.value < previousValue && previousValue < this.maxValue) {
				main_core.Dom.addClass(this.counterContainer, 'ui-counter-minus');
			}
			this.#startAnimationTimer(() => {
				this.setValue(this.value);
				main_core.Dom.adjust(this.getCounterContainer(), {
					text: this.#getDisplayText()
				});
			}, 250);
			this.#startAnimationTimer(() => {
				main_core.Dom.removeClass(this.counterContainer, 'ui-counter-plus');
				main_core.Dom.removeClass(this.counterContainer, 'ui-counter-minus');
			}, 500);
		}
		#startAnimationTimer(callback, delay) {
			const timer = setTimeout(() => {
				this.#animationTimers.delete(timer);
				callback();
			}, delay);
			this.#animationTimers.add(timer);
		}
		show() {
			this.getContainer();
			main_core.Dom.addClass(this.container, 'ui-counter-show');
			main_core.Dom.removeClass(this.container, 'ui-counter-hide');
		}
		hide() {
			this.getContainer();
			main_core.Dom.addClass(this.container, 'ui-counter-hide');
			main_core.Dom.removeClass(this.container, 'ui-counter-show');
		}
		getCounterContainer() {
			if (this.counterContainer === null && this.#useAirDesign) {
				this.counterContainer = this.#createAirCounterContainer();
			} else if (this.counterContainer === null) {
				this.counterContainer = main_core.Tag.render`
				<div class="ui-counter-inner">${this.#getDisplayText()}</div>
			`;
			}
			return this.counterContainer;
		}
		#getDisplayText() {
			const percentSymbol = this.#usePercentSymbol ? '%' : '';
			return `${this.getValue()}${percentSymbol}`;
		}
		#createAirCounterContainer() {
			let symbol = '';
			let value = this.value;
			if (this.#usePercentSymbol) {
				symbol = '%';
			} else if (this.value > this.maxValue) {
				value = this.maxValue;
				symbol = '+';
			}
			const valueContainer = main_core.Tag.render`<span class="ui-counter__value">${value}</span>`;
			const symbolContainer = main_core.Tag.render`<span class="ui-counter__symbol">${symbol}</span>`;
			return main_core.Tag.render`
			<div class="ui-counter-inner">
				${valueContainer}
				${symbolContainer}
			</div>
		`;
		}
		createContainer(node = null) {
			if (this.container === null) {
				if (node) {
					this.container = node;
					main_core.Dom.addClass(this.container, ['ui-counter', 'ui-counter__scope']);
					main_core.Dom.clean(this.container);
					main_core.Dom.append(this.getCounterContainer(), this.container);
				} else {
					this.container = main_core.Tag.render`
					<div class="ui-counter ui-counter__scope">${this.getCounterContainer()}</div>
				`;
				}
				if (this.#hideIfZero) {
					main_core.Dom.addClass(this.container, '--hide-zero');
				}
				if (this.#id) {
					main_core.Dom.attr(this.container, 'id', this.#id);
				}
				this.setAirDesign(this.#useAirDesign);
				this.setSize(this.size);
				this.setColor(this.color);
				this.setStyle(this.#style);
				this.setBorder(this.border);
				this.setValue(this.value);
				this.createSecondaryContainer();
				this.setSecondaryColor();
			}
			return this.container;
		}
		getContainer() {
			return this.createContainer(this.#node);
		}
		renderTo(node) {
			if (main_core.Type.isDomNode(node)) {
				main_core.Dom.append(this.getContainer(), node);
				return this.getContainer();
			}
			return null;
		}
		renderOnNode(node) {
			this.createContainer(node);
		}
		render() {
			return this.getContainer();
		}
		destroy() {
			this.#animationTimers.forEach(timer => clearTimeout(timer));
			this.#animationTimers.clear();
			main_core.Dom.remove(this.container);
			this.container = null;
			this.secondaryContainer = null;
			Object.keys(this).forEach(property => {
				if (Object.prototype.hasOwnProperty.call(this, property)) {
					delete this[property];
				}
			});
			Object.setPrototypeOf(this, null);
		}
		#setPositiveValue(value) {
			if (main_core.Type.isNumber(value)) {
				this.value = value < 0 ? 0 : value;
			}
		}
	}

	exports.Counter = Counter;
	exports.CounterColor = CounterColor;
	exports.CounterSize = CounterSize;
	exports.CounterStyle = CounterStyle;

})(this.BX.UI = this.BX.UI || {}, BX, BX);
//# sourceMappingURL=cnt.bundle.js.map

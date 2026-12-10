import { Dom, Tag, Type } from 'main.core';
import 'ui.design-tokens.air';

import CounterColor, { type CounterColorValue } from './cnt-color';
import CounterSize, { type CounterSizeValue } from './cnt-size';
import { CounterStyle, type CounterStyleValue } from './cnt-style';

import './air.css';

export type CounterOptions = {
	useAirDesign?: boolean;
	style?: CounterStyleValue;
	value?: number;
	maxValue?: number;
	color?: CounterColorValue;
	secondaryColor?: CounterColorValue;
	border?: boolean;
	size?: CounterSizeValue;
	isDouble?: boolean;
	animate?: boolean;
	usePercentSymbol?: boolean;
	hideIfZero?: boolean;
	node?: HTMLElement | null;
	id?: string;
};

export default class Counter
{
	static Color = CounterColor;
	static Size = CounterSize;
	static Style = CounterStyle;
	static BaseClassname = 'ui-counter';

	options: CounterOptions;
	container: HTMLElement | null;
	counterContainer: HTMLElement | null;
	secondaryContainer: HTMLElement | null;
	animate: boolean;
	isDouble: boolean;
	value: number;
	maxValue: number;
	size: CounterSizeValue;
	color: CounterColorValue;
	secondaryColor: CounterColorValue;
	border: boolean;

	#usePercentSymbol: boolean = false;
	#useAirDesign: boolean = false;
	#style: CounterStyleValue = CounterStyle.FILLED;
	#hideIfZero: boolean = false;
	#node: HTMLElement | null;
	#id: string | undefined = undefined;
	#animationTimers: Set<ReturnType<typeof setTimeout>> = new Set();

	static initFromCounterNode(node: HTMLElement): Counter | null
	{
		if (Dom.hasClass(node, Counter.BaseClassname) === false)
		{
			return null;
		}

		const options: CounterOptions = {};

		options.useAirDesign = Dom.hasClass(node, '--air');
		options.style = Counter.#findClassValue(node, Counter.Style) ?? Counter.Style.FILLED;
		options.color = Counter.#findClassValue(node, Counter.Color) ?? Counter.Color.PRIMARY;
		options.size = Counter.#findClassValue(node, Counter.Size) ?? Counter.Size.MEDIUM;
		options.value = parseInt(Dom.attr(node, 'data-value'), 10);
		options.hideIfZero = Dom.hasClass(node, '--hide-zero');
		options.border = Dom.hasClass(node, 'ui-counter-border');

		const innerText = node.querySelector(':scope > .ui-counter-inner')?.textContent.trim() ?? '';
		options.usePercentSymbol = innerText.endsWith('%');

		const secondaryNode = node.querySelector<HTMLElement>(':scope > .ui-counter-secondary');
		options.isDouble = secondaryNode !== null;
		if (secondaryNode)
		{
			options.secondaryColor = Counter.#findClassValue(secondaryNode, Counter.Color) ?? Counter.Color.PRIMARY;
		}

		options.node = node;
		options.id = node.id;

		return new Counter(options);
	}

	static #findClassValue<T extends object>(node: HTMLElement, values: T): T[Exclude<keyof T, 'prototype'>] | undefined
	{
		return (Object.values(values) as T[Exclude<keyof T, 'prototype'>][]).find((value) => {
			return Dom.hasClass(node, value as string);
		});
	}

	static updateCounterNodeValue(node: HTMLElement, value: number): void
	{
		const counter = Counter.initFromCounterNode(node);

		if (counter && Type.isNumber(value))
		{
			counter.update(value);
		}
	}

	constructor(options: CounterOptions = {})
	{
		this.options = Type.isPlainObject(options) ? options : {};

		this.#useAirDesign = this.options.useAirDesign === true;
		this.#node = this.options.node ?? null;
		this.container = null;
		this.counterContainer = null;
		this.secondaryContainer = null;
		this.animate = Type.isBoolean(this.options.animate) ? this.options.animate : false;
		this.isDouble = Type.isBoolean(this.options.isDouble) ? this.options.isDouble : false;
		this.value = 0;
		this.#setPositiveValue(this.options.value);
		this.maxValue = Type.isNumber(this.options.maxValue) ? Math.max(0, this.options.maxValue) : 99;
		this.size = Type.isString(this.options.size) ? this.options.size : CounterSize.MEDIUM;
		this.color = Type.isString(this.options.color) ? this.options.color : CounterColor.PRIMARY;
		this.secondaryColor = Type.isString(this.options.secondaryColor)
			? this.options.secondaryColor
			: CounterColor.PRIMARY
		;
		this.border = Type.isBoolean(this.options.border) ? this.options.border : false;
		this.#usePercentSymbol = this.options?.usePercentSymbol === true;
		this.#style = this.options.style ?? CounterStyle.FILLED;
		this.#hideIfZero = this.options.hideIfZero === true;
		this.#id = this.options.id;
	}

	// region Parameters
	setValue(value: number): this
	{
		this.#setPositiveValue(value);

		Dom.attr(this.getContainer(), 'data-value', this.value);
		Dom.removeClass(this.getContainer(), '--one-digit');

		if (this.value < 10 && this.#usePercentSymbol === false)
		{
			Dom.addClass(this.getContainer(), '--one-digit');
		}

		return this;
	}

	getValue(): number | string
	{
		if (this.#usePercentSymbol)
		{
			return this.value;
		}

		if (this.value <= this.maxValue)
		{
			return this.value;
		}

		return `${this.maxValue}+`;
	}

	getRealValue(): number
	{
		return this.value;
	}

	setMaxValue(value: number): this
	{
		if (Type.isNumber(value))
		{
			this.maxValue = (value < 0) ? 0 : value;
		}

		return this;
	}

	getMaxValue(): number
	{
		return this.maxValue;
	}

	getId(): string | undefined
	{
		return this.#id;
	}

	isBorder(): boolean
	{
		return this.border;
	}

	setAirDesign(flag: boolean = true): this
	{
		this.#useAirDesign = flag === true;

		if (!this.container)
		{
			return this;
		}

		if (this.#useAirDesign)
		{
			Dom.addClass(this.container, '--air');
		}
		else
		{
			Dom.removeClass(this.container, '--air');
		}

		return this;
	}

	setColor(color: CounterColorValue): this
	{
		if (Type.isStringFilled(color))
		{
			this.getContainer();
			Dom.removeClass(this.container, this.color);
			this.color = color;
			Dom.addClass(this.container, this.color);
		}

		return this;
	}

	setStyle(style: CounterStyleValue): this
	{
		if (this.container && this.#useAirDesign)
		{
			Dom.removeClass(this.container, this.#style);
			Dom.addClass(this.container, style);
		}

		this.#style = style;

		return this;
	}

	setSize(size: CounterSizeValue): this
	{
		if (Type.isStringFilled(size))
		{
			Dom.removeClass(this.container, this.size);
			this.size = size;
			Dom.addClass(this.container, this.size);
		}

		return this;
	}

	setAnimate(animate: boolean): this
	{
		if (Type.isBoolean(animate))
		{
			this.animate = animate;
		}

		return this;
	}

	createSecondaryContainer(): void
	{
		if (!this.isDouble)
		{
			return;
		}

		this.secondaryContainer = Tag.render<HTMLElement>`
			<div class="ui-counter-secondary"></div>
		`;
		Dom.append(this.secondaryContainer, this.container);
	}

	setSecondaryColor(): void
	{
		if (this.secondaryContainer === null)
		{
			return;
		}

		Dom.removeClass(this.secondaryContainer, this.secondaryColor);
		Dom.addClass(this.secondaryContainer, this.secondaryColor);
	}

	setBorder(border: boolean): this
	{
		if (!Type.isBoolean(border))
		{
			console.warn('Parameter "border" is not boolean');

			return this;
		}

		this.border = border;
		const borderedCounterClassname = this.#getBorderClassname(true);

		if (border)
		{
			Dom.addClass(this.container, borderedCounterClassname);
		}
		else
		{
			Dom.removeClass(this.container, borderedCounterClassname);
		}

		return this;
	}

	setUsePercentSymbol(flag: boolean): this
	{
		const usePercentSymbol = flag === true;
		if (usePercentSymbol === this.#usePercentSymbol)
		{
			return this;
		}

		this.#usePercentSymbol = usePercentSymbol;

		// A counter restored from server markup has a node but no container until something asks for it.
		if (this.container || this.#node)
		{
			this.#renderValue(this.value);
		}

		return this;
	}

	isUsePercentSymbol(): boolean
	{
		return this.#usePercentSymbol;
	}

	#getBorderClassname(border: boolean): string
	{
		if (border)
		{
			return 'ui-counter-border';
		}

		return '';
	}

	// endregion

	// region Counter
	update(value: number): void
	{
		this.getContainer();

		if (Boolean(this.animate) === true && this.#useAirDesign === false)
		{
			this.updateAnimated(value);
		}
		else
		{
			this.#renderValue(value);
		}
	}

	#renderValue(value: number): void
	{
		this.setValue(value);

		if (this.#useAirDesign)
		{
			const oldCounterContainer = this.counterContainer;
			this.counterContainer = null;
			this.counterContainer = this.getCounterContainer();
			Dom.replace(oldCounterContainer, this.counterContainer);
		}
		else
		{
			Dom.adjust(this.getCounterContainer(), {
				text: this.#getDisplayText(),
			});
		}
	}

	updateAnimated(value: number): void
	{
		this.getContainer();

		const previousValue = this.value;
		this.#setPositiveValue(value);

		if (this.value > previousValue && previousValue < this.maxValue)
		{
			Dom.addClass(this.counterContainer, 'ui-counter-plus');
		}
		else if (this.value < previousValue && previousValue < this.maxValue)
		{
			Dom.addClass(this.counterContainer, 'ui-counter-minus');
		}

		this.#startAnimationTimer(() => {
			this.setValue(this.value);

			Dom.adjust(this.getCounterContainer(), {
				text: this.#getDisplayText(),
			});
		}, 250);

		this.#startAnimationTimer(() => {
			Dom.removeClass(this.counterContainer, 'ui-counter-plus');
			Dom.removeClass(this.counterContainer, 'ui-counter-minus');
		}, 500);
	}

	#startAnimationTimer(callback: () => void, delay: number): void
	{
		const timer = setTimeout(() => {
			this.#animationTimers.delete(timer);
			callback();
		}, delay);

		this.#animationTimers.add(timer);
	}

	show(): void
	{
		this.getContainer();

		Dom.addClass(this.container, 'ui-counter-show');
		Dom.removeClass(this.container, 'ui-counter-hide');
	}

	hide(): void
	{
		this.getContainer();

		Dom.addClass(this.container, 'ui-counter-hide');
		Dom.removeClass(this.container, 'ui-counter-show');
	}

	getCounterContainer(): HTMLElement
	{
		if (this.counterContainer === null && this.#useAirDesign)
		{
			this.counterContainer = this.#createAirCounterContainer();
		}
		else if (this.counterContainer === null)
		{
			this.counterContainer = Tag.render<HTMLElement>`
				<div class="ui-counter-inner">${this.#getDisplayText()}</div>
			`;
		}

		return this.counterContainer;
	}

	#getDisplayText(): string
	{
		const percentSymbol = this.#usePercentSymbol ? '%' : '';

		return `${this.getValue()}${percentSymbol}`;
	}

	#createAirCounterContainer(): HTMLElement
	{
		let symbol = '';
		let value = this.value;

		if (this.#usePercentSymbol)
		{
			symbol = '%';
		}
		else if (this.value > this.maxValue)
		{
			value = this.maxValue;
			symbol = '+';
		}

		const valueContainer = Tag.render`<span class="ui-counter__value">${value}</span>`;
		const symbolContainer = Tag.render`<span class="ui-counter__symbol">${symbol}</span>`;

		return Tag.render`
			<div class="ui-counter-inner">
				${valueContainer}
				${symbolContainer}
			</div>
		`;
	}

	// node params used only for vue3 component
	createContainer(node: HTMLElement | null = null): HTMLElement
	{
		if (this.container === null)
		{
			if (node)
			{
				this.container = node;
				// The node may belong to someone else (the root of the vue3 component): keep its own classes.
				Dom.addClass(this.container, ['ui-counter', 'ui-counter__scope']);
				Dom.clean(this.container);
				Dom.append(this.getCounterContainer(), this.container);
			}
			else
			{
				this.container = Tag.render<HTMLElement>`
					<div class="ui-counter ui-counter__scope">${this.getCounterContainer()}</div>
				`;
			}

			if (this.#hideIfZero)
			{
				Dom.addClass(this.container, '--hide-zero');
			}

			if (this.#id)
			{
				Dom.attr(this.container, 'id', this.#id);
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

	// endregion

	getContainer(): HTMLElement
	{
		return this.createContainer(this.#node);
	}

	renderTo(node: HTMLElement): HTMLElement | null
	{
		if (Type.isDomNode(node))
		{
			Dom.append(this.getContainer(), node);

			return this.getContainer();
		}

		return null;
	}

	/** @deprecated used only for vue3 component */
	renderOnNode(node: HTMLElement): void
	{
		this.createContainer(node);
	}

	render(): HTMLElement
	{
		return this.getContainer();
	}

	destroy(): void
	{
		this.#animationTimers.forEach((timer) => clearTimeout(timer));
		this.#animationTimers.clear();

		Dom.remove(this.container);
		this.container = null;
		this.secondaryContainer = null;

		Object.keys(this).forEach((property) => {
			if (Object.prototype.hasOwnProperty.call(this, property))
			{
				delete (this as unknown as Record<string, unknown>)[property];
			}
		});

		Object.setPrototypeOf(this, null);
	}

	#setPositiveValue(value: number | undefined): void
	{
		if (Type.isNumber(value))
		{
			this.value = (value < 0) ? 0 : value;
		}
	}
}

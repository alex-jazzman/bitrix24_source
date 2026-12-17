import { Dom, Event, Tag, Type } from 'main.core';
import ProgressBarColor from './progressbar-color';
import ProgressBarSize from './progressbar-size';
import ProgressBarStatus from './progressbar-status';

import './css/style.css';

export type ProgressBarOptions = {
	value?: number;
	maxValue?: number;
	color?: string;
	size?: string | number;
	width?: number;
	textBefore?: string;
	textAfter?: string;
	colorTrack?: string;
	colorBar?: string;
	statusType?: string;
	lineSize?: number;
	fill?: boolean;
	column?: boolean;
	finished?: boolean;
	rotation?: boolean;
	infiniteLoading?: boolean;
	clickAfterCallback?: (event: MouseEvent) => void;
};

export class ProgressBar
{
	static Color = ProgressBarColor;
	static Size = ProgressBarSize;
	static Status = ProgressBarStatus;

	options: ProgressBarOptions;
	value: number;
	maxValue: number;
	bar: HTMLElement | null;
	container: HTMLElement | null;
	status: HTMLElement | null;
	finished: boolean;
	fill: boolean;
	column: boolean;
	statusPercent: number;
	statusCounter: string;
	textBefore: string | null;
	textBeforeContainer: HTMLElement | null;
	textAfter: string | null;
	clickAfterCallback: ((event: MouseEvent) => void) | null;
	textAfterContainer: HTMLElement | null;
	statusType: string;
	size: string | number;
	colorTrack: string | null;
	colorBar: string | null;
	color: string;
	infiniteLoading: boolean;
	#finishTimeoutId: number | null = null;

	constructor(options: ProgressBarOptions = {})
	{
		this.options = Type.isPlainObject(options) ? options : {};

		this.value = Type.isNumber(this.options.value) ? this.options.value : 0;
		this.maxValue = Type.isNumber(this.options.maxValue) ? this.options.maxValue : 100;
		this.bar = null;
		this.container = null;
		this.status = null;
		this.finished = false;
		this.fill = Type.isBoolean(this.options.fill) ? this.options.fill : false;
		this.column = Type.isBoolean(this.options.column) ? this.options.column : false;
		this.statusPercent = 0;
		this.statusCounter = '0 / 0';
		this.textBefore = Type.isString(this.options.textBefore) ? this.options.textBefore : null;
		this.textBeforeContainer = null;
		this.textAfter = Type.isString(this.options.textAfter) ? this.options.textAfter : null;
		this.clickAfterCallback = Type.isFunction(this.options.clickAfterCallback) ? this.options.clickAfterCallback : null;
		this.textAfterContainer = null;
		this.statusType = Type.isString(this.options.statusType) ? this.options.statusType : ProgressBarStatus.NONE;
		this.size = (Type.isStringFilled(this.options.size) || Type.isNumber(this.options.size))
			? this.options.size
			: ProgressBarSize.MEDIUM;
		this.colorTrack = Type.isString(this.options.colorTrack) ? this.options.colorTrack : null;
		this.colorBar = Type.isString(this.options.colorBar) ? this.options.colorBar : null;
		this.color = Type.isString(this.options.color) ? this.options.color : ProgressBarColor.PRIMARY;
		this.infiniteLoading = Type.isBoolean(this.options.infiniteLoading) ? this.options.infiniteLoading : false;

		// this.setStatusType(options.statusType);
		// this.setColorTrack(options.colorTrack);
		// this.setColorBar(options.colorBar);
	}

	// region Parameters
	setValue(value: number): this
	{
		if (Type.isNumber(value))
		{
			this.value = value > this.maxValue ? this.maxValue : value;
		}

		return this;
	}

	getValue(): number
	{
		return this.value;
	}

	setMaxValue(value: number): this
	{
		if (Type.isNumber(value))
		{
			this.maxValue = value;
		}

		return this;
	}

	getMaxValue(): number
	{
		return this.maxValue;
	}

	finish(): void
	{
		this.update(this.maxValue);
	}

	isFinish(): boolean
	{
		return this.finished;
	}

	setColor(color: string): this
	{
		if (Type.isStringFilled(color))
		{
			const container = this.getContainer();

			Dom.removeClass(container, this.color);
			this.color = color;
			Dom.addClass(container, this.color);
		}

		return this;
	}

	setColorBar(color: string | null): this
	{
		if (Type.isStringFilled(color))
		{
			this.colorBar = color;
			this.#setCustomColor('--ui-current-bar-color', color);
		}

		return this;
	}

	setColorTrack(color: string | null): this
	{
		if (Type.isStringFilled(color))
		{
			this.colorTrack = color;
			this.#setCustomColor('--ui-current-bar-bg-track-color', color);
		}

		return this;
	}

	#setCustomColor(property: string, color: string): void
	{
		this.setFill(false);
		this.setColor(ProgressBarColor.NONE);

		Dom.style(this.getContainer(), property, color);
	}

	setSize(size: string | number): this
	{
		const container = this.getContainer();

		if (Type.isStringFilled(size))
		{
			if (Type.isString(this.size))
			{
				Dom.removeClass(container, this.size);
			}
			this.size = size;
			Dom.addClass(container, this.size);
			Dom.style(container, '--ui-current-bar-size', null);
		}
		else if (Type.isNumber(size))
		{
			Dom.style(container, '--ui-current-bar-size', `${size}px`);
			this.size = size;
		}

		return this;
	}

	setFill(fill: boolean): this
	{
		if (fill)
		{
			Dom.addClass(this.getContainer(), 'ui-progressbar-bg');
		}
		else
		{
			Dom.removeClass(this.getContainer(), 'ui-progressbar-bg');
		}

		return this;
	}

	setColumn(column: boolean): this
	{
		if (column === true)
		{
			Dom.addClass(this.getContainer(), 'ui-progressbar-column');
		}
		else
		{
			Dom.removeClass(this.getContainer(), 'ui-progressbar-column');
		}

		return this;
	}

	// endregion

	// region Text
	setTextBefore(text: string): this
	{
		if (Type.isStringFilled(text))
		{
			this.textBefore = text;
			if (this.textBeforeContainer)
			{
				Dom.adjust(this.textBeforeContainer, {
					html: text,
				});
			}
			else
			{
				this.createTextBefore(text);
				if (this.container && this.textBeforeContainer)
				{
					Dom.insertBefore(this.textBeforeContainer, this.getStatus());
				}
			}
		}

		return this;
	}

	clearTextBefore(): this
	{
		Dom.remove(this.textBeforeContainer);
		this.textBeforeContainer = null;
		this.textBefore = null;

		return this;
	}

	createTextBefore(text: string | null): void
	{
		if (!this.textBeforeContainer && Type.isStringFilled(text))
		{
			this.textBeforeContainer = Tag.render`
				<div class="ui-progressbar-text-before">${text}</div>
			`;
		}
	}

	getTextBefore(): HTMLElement | null
	{
		if (!this.textBeforeContainer)
		{
			this.createTextBefore(this.textBefore);
		}

		return this.textBeforeContainer;
	}

	setClickAfterCallback(callback: (event: MouseEvent) => void): this
	{
		if (Type.isFunction(this.clickAfterCallback) && this.textAfterContainer)
		{
			Event.unbind(this.textAfterContainer, 'click', this.clickAfterCallback);
		}
		this.clickAfterCallback = callback;

		if (Type.isFunction(this.clickAfterCallback) && this.textAfterContainer)
		{
			Event.bind(this.textAfterContainer, 'click', this.clickAfterCallback);
		}

		return this;
	}

	setTextAfter(text: string | null): this
	{
		if (Type.isStringFilled(text))
		{
			this.textAfter = text;
			if (this.textAfterContainer)
			{
				Dom.adjust(this.textAfterContainer, {
					text,
				});
			}
			else
			{
				this.createTextAfter(text);
				if (this.container && this.textAfterContainer)
				{
					Dom.prepend(this.textAfterContainer, this.container);
				}
			}

			if (this.clickAfterCallback && this.textAfterContainer)
			{
				Event.unbind(this.textAfterContainer, 'click', this.clickAfterCallback);
				Event.bind(this.textAfterContainer, 'click', this.clickAfterCallback);
			}
		}

		return this;
	}

	clearTextAfter(): this
	{
		Dom.remove(this.textAfterContainer);
		this.textAfterContainer = null;
		this.textAfter = null;

		return this;
	}

	createTextAfter(text: string | null): void
	{
		if (this.textAfterContainer || !Type.isStringFilled(text))
		{
			return;
		}

		this.textAfterContainer = Dom.create('div', {
			props: { className: 'ui-progressbar-text-after' },
			text,
		});
	}

	getTextAfter(): HTMLElement | null
	{
		if (!this.textAfterContainer)
		{
			this.createTextAfter(this.textAfter);
		}

		return this.textAfterContainer;
	}

	// endregion

	// region Status
	setStatus(): void
	{
		const status = this.getStatus();
		if (this.getStatusType() === ProgressBarStatus.COUNTER)
		{
			Dom.adjust(status, {
				text: this.getStatusCounter(),
			});
		}
		else if (this.getStatusType() === ProgressBarStatus.PERCENT)
		{
			Dom.adjust(status.firstChild as HTMLElement, {
				text: String(this.getStatusPercent()),
			});
		}
	}

	getStatus(): HTMLElement
	{
		if (!this.status)
		{
			if (this.getStatusType() === ProgressBarStatus.COUNTER)
			{
				this.status = Tag.render`
					<div class="ui-progressbar-status">${this.getStatusCounter()}</div>
				`;
			}
			else if (this.getStatusType() === ProgressBarStatus.PERCENT)
			{
				this.status = Tag.render`
					<div class="ui-progressbar-status-percent">
						<span class="ui-progressbar-status-percent-value">${this.getStatusPercent()}</span>
						<span class="ui-progressbar-status-percent-sign">%</span>
					</div>
				`;
			}
			else
			{
				this.status = Dom.create('span', {});
			}
		}

		return this.status as HTMLElement;
	}

	getStatusPercent(): number
	{
		if (this.maxValue === 0)
		{
			return 0;
		}

		this.statusPercent = Math.round(this.getValue() / (this.getMaxValue() / 100));
		if (this.statusPercent > 100)
		{
			this.statusPercent = 100;
		}

		return this.statusPercent;
	}

	getStatusCounter(): string
	{
		if (Math.round(this.getValue()) > Math.round(this.getMaxValue()))
		{
			this.statusCounter = `${Math.round(this.getMaxValue())} / ${Math.round(this.getMaxValue())}`;
		}
		else
		{
			this.statusCounter = `${Math.round(this.getValue())} / ${Math.round(this.getMaxValue())}`;
		}

		return this.statusCounter;
	}

	getStatusType(): string
	{
		return this.statusType;
	}

	setStatusType(type: string): void
	{
		if (!Type.isStringFilled(type) || type === this.statusType)
		{
			return;
		}

		this.statusType = type;

		if (this.status)
		{
			const previousStatus = this.status;
			this.status = null;
			Dom.replace(previousStatus, this.getStatus());
		}
	}

	// endregion

	// region ProgressBar
	createContainer(): HTMLElement
	{
		if (this.container === null)
		{
			this.container = Dom.create('div', {
				props: { className: 'ui-progressbar' },
				children: [
					this.getTextAfter(),
					this.getTextBefore(),
					this.getStatus(),
					Dom.create('div', {
						props: { className: 'ui-progressbar-track' },
						children: [this.getBar()],
					}),
				].filter((child: HTMLElement | null): child is HTMLElement => child !== null),
			});

			this.setColor(this.color);
			this.setColumn(this.column);
			this.setSize(this.size);
			this.setFill(this.fill);
			this.setColorTrack(this.colorTrack);
			this.setColorBar(this.colorBar);
			this.setTextAfter(this.textAfter);
		}

		return this.container;
	}

	getBar(): HTMLElement
	{
		if (this.bar === null)
		{
			this.bar = Dom.create('div', {
				props: {
					className: this.infiniteLoading ? 'ui-progressbar-bar infinite-loading' : 'ui-progressbar-bar',
				},
				style: {
					width: `${this.getStatusPercent()}%`,
				},
			});
		}

		return this.bar;
	}

	update(value: number): void
	{
		const container = this.getContainer();

		this.setValue(value);

		this.#cancelFinish();

		if (value >= this.maxValue)
		{
			this.#finishTimeoutId = setTimeout(() => {
				this.#finishTimeoutId = null;
				Dom.addClass(container, 'ui-progressbar-finished');
			}, 300);
			this.finished = true;
		}
		else
		{
			Dom.removeClass(container, 'ui-progressbar-finished');
			this.finished = false;
		}

		this.setStatus();

		Dom.adjust(this.getBar(), {
			style: { width: `${this.getStatusPercent()}%` },
		});
	}

	#cancelFinish(): void
	{
		if (this.#finishTimeoutId !== null)
		{
			clearTimeout(this.#finishTimeoutId);
			this.#finishTimeoutId = null;
		}
	}

	// endregion

	getContainer(): HTMLElement
	{
		return this.createContainer();
	}

	renderTo(node: HTMLElement): HTMLElement | null
	{
		if (Type.isDomNode(node))
		{
			const container = this.getContainer();
			Dom.append(container, node);

			return container;
		}

		return null;
	}

	destroy(): void
	{
		this.#cancelFinish();
		Dom.remove(this.container);
		this.container = null;
		this.finished = false;
		this.textAfterContainer = null;
		this.textBeforeContainer = null;
		this.bar = null;

		Object.keys(this).forEach((property: string): void => {
			delete (this as Record<string, unknown>)[property];
		});

		Object.setPrototypeOf(this, null);
	}
}

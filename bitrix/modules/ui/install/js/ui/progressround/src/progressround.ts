import { Dom, Tag, Text, Type } from 'main.core';
import { Text as UiText, Headline as UiHeadline } from 'ui.system.typography';

import ProgressRoundColor from './progressround-color';
import ProgressRoundStatus from './progressround-status';

export type ProgressRoundOptions = {
	value?: number;
	maxValue?: number;
	color?: string;
	width?: number;
	textBefore?: string;
	textAfter?: string;
	colorTrack?: string;
	colorBar?: string;
	statusType?: string;
	lineSize?: number;
	/**
	 * @deprecated Not applied by the constructor: enable the track background
	 * with setFill() or a non-empty colorTrack.
	 */
	fill?: boolean;
	/**
	 * @deprecated Not applied by the constructor: the finished state is set by update() and finish().
	 */
	finished?: boolean;
	rotation?: boolean;
	useAirDesign?: boolean;
};

export default class ProgressRound
{
	static Color: typeof ProgressRoundColor = ProgressRoundColor;
	static Status: typeof ProgressRoundStatus = ProgressRoundStatus;

	declare options: ProgressRoundOptions;
	declare value: number;
	declare maxValue: number;
	declare bar: Element | null;
	declare container: HTMLElement | null;
	declare width: number;
	declare useAirDesign: boolean;
	declare lineSize: number;
	declare status: HTMLElement | null;
	declare statusType: string;
	declare statusPercent: string | number;
	declare statusCounter: string;
	declare textBefore: string | null;
	declare textBeforeContainer: HTMLElement | null;
	declare textAfter: string | null;
	declare textAfterContainer: HTMLElement | null;
	declare fill: boolean;
	declare finished: boolean;
	#finishTimer: ReturnType<typeof setTimeout> | null = null;
	declare rotation: boolean;
	declare colorTrack: string | null;
	declare colorBar: string | null;
	declare color: string;
	declare svg?: SVGSVGElement | null;
	declare progressBg?: SVGCircleElement;
	declare progressMove?: SVGCircleElement;
	declare airBarGradientId?: string;
	declare airTrackGradientId?: string;

	constructor(options?: ProgressRoundOptions)
	{
		this.options = Type.isPlainObject(options) ? options : {};

		this.value = Type.isNumber(this.options.value) ? this.options.value : 0;
		this.maxValue = Type.isNumber(this.options.maxValue) ? this.options.maxValue : 100;
		this.bar = null;
		this.container = null;
		this.width = Type.isNumber(this.options.width) ? this.options.width : 100;
		this.useAirDesign = this.options.useAirDesign === true;
		this.lineSize = Type.isNumber(this.options.lineSize) ? this.options.lineSize : (this.useAirDesign ? 8 : 5);
		this.status = null;
		this.statusType = Type.isString(this.options.statusType) ? this.options.statusType : ProgressRoundStatus.NONE;
		this.statusPercent = '0%';
		this.statusCounter = '0 / 0';
		this.textBefore = Type.isString(this.options.textBefore) ? this.options.textBefore : null;
		this.textBeforeContainer = null;
		this.textAfter = Type.isString(this.options.textAfter) ? this.options.textAfter : null;
		this.textAfterContainer = null;
		this.fill = false;
		this.finished = false;
		this.rotation = Type.isBoolean(this.options.rotation) ? this.options.rotation : false;
		this.colorTrack = Type.isString(this.options.colorTrack) ? this.options.colorTrack : null;
		this.colorBar = Type.isString(this.options.colorBar) ? this.options.colorBar : null;
		this.color = Type.isString(this.options.color) ? this.options.color : ProgressRoundColor.PRIMARY;
	}

	isAirDesign(): boolean
	{
		return this.useAirDesign;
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

	setWidth(value: number): this
	{
		if (Type.isNumber(value))
		{
			this.width = value;
		}

		return this;
	}

	getWidth(): number
	{
		return this.width;
	}

	setLineSize(value: number): this
	{
		if (Type.isNumber(value))
		{
			this.lineSize = value > this.width / 2 ? this.width / 2 : value;
		}

		return this;
	}

	getLineSize(): number
	{
		return this.lineSize;
	}

	setColor(color: string): this
	{
		if (Type.isStringFilled(color))
		{
			if (this.container === null)
			{
				this.createContainer();
			}

			Dom.removeClass(this.container, this.color);
			this.color = color;
			Dom.addClass(this.container, this.color);
		}

		return this;
	}

	setColorBar(color: string | null): this
	{
		if (Type.isStringFilled(color))
		{
			this.colorBar = color;
			this.#setCustomColors(`--ui-current-round-color:${color};`);
		}

		return this;
	}

	setColorTrack(color: string | null): this
	{
		if (Type.isStringFilled(color))
		{
			this.colorTrack = color;
			this.setFill(true);
			this.#setCustomColors(`--ui-current-round-bg-track-color:${color};`);
		}

		return this;
	}

	#setCustomColors(value: string): void
	{
		if (this.container === null)
		{
			this.createContainer();
		}

		const currentAttribute = (this.container as HTMLElement).getAttribute('style');
		const customColorsValue = currentAttribute ? currentAttribute + value : value;
		(this.container as HTMLElement).setAttribute('style', customColorsValue);
	}

	setFill(fill: boolean): this
	{
		if (this.container === null)
		{
			this.createContainer();
		}

		if (Type.isBoolean(fill))
		{
			this.fill = fill;

			if (fill === true)
			{
				Dom.addClass(this.container, 'ui-progressround-bg');
			}
			else
			{
				Dom.removeClass(this.container, 'ui-progressround-bg');
			}
		}

		return this;
	}

	setRotation(rotation: boolean): this
	{
		if (this.container === null)
		{
			this.createContainer();
		}

		if (Type.isBoolean(rotation))
		{
			this.rotation = rotation;

			if (rotation === true)
			{
				Dom.addClass(this.container, 'ui-progressround-rotation');
			}
			else
			{
				Dom.removeClass(this.container, 'ui-progressround-rotation');
			}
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
				Dom.adjust(this.textBeforeContainer, this.useAirDesign ? { text } : { html: text });
			}
			else
			{
				this.createTextBefore(text);
				this.#mountText(this.textBeforeContainer, this.textAfterContainer);
			}
		}

		return this;
	}

	createTextBefore(text: string | null): void
	{
		if (!this.textBeforeContainer && Type.isStringFilled(text))
		{
			if (this.useAirDesign)
			{
				this.textBeforeContainer = UiText.render(text, {
					size: 'md',
					tag: 'div',
					className: 'ui-progressround-text-before',
				});
			}
			else
			{
				this.textBeforeContainer = Tag.render`
					<div class="ui-progressround-text-before">${text}</div>
				`;
			}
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

	setTextAfter(text: string): this
	{
		if (Type.isStringFilled(text))
		{
			this.textAfter = text;
			if (this.textAfterContainer)
			{
				Dom.adjust(this.textAfterContainer, this.useAirDesign ? { text } : { html: text });
			}
			else
			{
				this.createTextAfter(text);
				this.#mountText(this.textAfterContainer, null);
			}
		}

		return this;
	}

	/**
	 * Inserts a text node created after the container was built, keeping the createContainer() order:
	 * text after, text before, track.
	 */
	#mountText(node: HTMLElement | null, previous: HTMLElement | null): void
	{
		if (this.container === null || node === null)
		{
			return;
		}

		if (previous !== null && previous.parentNode === this.container)
		{
			Dom.insertAfter(node, previous);
		}
		else
		{
			Dom.prepend(node, this.container);
		}
	}

	createTextAfter(text: string | null): void
	{
		if (!this.textAfterContainer && Type.isStringFilled(text))
		{
			if (this.useAirDesign)
			{
				this.textAfterContainer = UiText.render(text, {
					size: 'md',
					tag: 'div',
					className: 'ui-progressround-text-after',
				});
			}
			else
			{
				this.textAfterContainer = Tag.render`
					<div class="ui-progressround-text-after">${text}</div>
				`;
			}
		}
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
		if (this.useAirDesign)
		{
			this.#updateAirStatus();

			return;
		}

		if (this.#getStatusClassName(this.getStatusType()) !== null)
		{
			Dom.adjust(this.status as HTMLElement, {
				text: this.#getClassicStatusText(),
			});
		}
	}

	getStatus(): HTMLElement
	{
		if (!this.status)
		{
			const className = this.#getStatusClassName(this.getStatusType());

			if (className === null)
			{
				this.status = Dom.create('span', {});
			}
			else if (this.useAirDesign)
			{
				this.status = Dom.create('div', {
					props: { className },
					children: this.#renderAirStatusContent(),
				});
			}
			else
			{
				this.status = Dom.create('div', {
					props: { className },
					text: this.#getClassicStatusText(),
				});
			}
		}

		return this.status as HTMLElement;
	}

	#getStatusClassName(type: string): string | null
	{
		switch (type)
		{
			case ProgressRoundStatus.COUNTER:
				return 'ui-progressround-status';
			case ProgressRoundStatus.PERCENT:
				return 'ui-progressround-status-percent';
			case ProgressRoundStatus.INCIRCLE:
				return 'ui-progressround-status-percent-incircle';
			case ProgressRoundStatus.INCIRCLECOUNTER:
				return 'ui-progressround-status-incircle';
			default:
				return null;
		}
	}

	#isCounterStatus(type: string): boolean
	{
		return type === ProgressRoundStatus.COUNTER || type === ProgressRoundStatus.INCIRCLECOUNTER;
	}

	#getClassicStatusText(): string
	{
		return this.#isCounterStatus(this.getStatusType()) ? this.getStatusCounter() : this.getStatusPercent();
	}

	getStatusPercent(): string
	{
		if (this.maxValue === 0)
		{
			return '0%';
		}
		this.statusPercent = Math.round(this.getValue() / (this.getMaxValue() / 100));
		if (this.statusPercent > 100)
		{
			this.statusPercent = 100;
		}

		return `${this.statusPercent}%`;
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

	setStatusType(type: string): this
	{
		if (Type.isStringFilled(type))
		{
			this.statusType = type;
		}

		return this;
	}

	#updateAirStatus(): void
	{
		if (!this.status || this.getStatusType() === ProgressRoundStatus.NONE)
		{
			return;
		}

		Dom.clean(this.status);
		this.#renderAirStatusContent().forEach((node) => {
			Dom.append(node, this.status);
		});
	}

	#renderAirStatusContent(): Array<HTMLElement>
	{
		const type = this.getStatusType();

		if (this.#isCounterStatus(type))
		{
			const current = Math.min(Math.round(this.getValue()), Math.round(this.getMaxValue()));
			const max = Math.round(this.getMaxValue());

			return [
				UiText.render(String(current), { size: 'md', tag: 'span', accent: true }),
				UiText.render('/', { size: 'md', tag: 'span', className: 'ui-progressround-status-divider' }),
				UiText.render(String(max), { size: 'md', tag: 'span', accent: true }),
			];
		}

		const percent = (this.getMaxValue() === 0)
			? 0
			: Math.min(100, Math.round(this.getValue() / (this.getMaxValue() / 100)));

		if (type === ProgressRoundStatus.INCIRCLE)
		{
			return [
				UiHeadline.render(String(percent), { size: 'xl', tag: 'span' }),
				UiText.render('%', { size: 'md', tag: 'span', className: 'ui-progressround-status-symbol' }),
			];
		}

		return [
			UiText.render(String(percent), { size: 'md', tag: 'span', accent: true }),
			UiText.render('%', { size: 'md', tag: 'span', className: 'ui-progressround-status-symbol' }),
		];
	}

	// endregion

	// region ProgressRound
	createContainer(): void
	{
		if (this.container === null)
		{
			this.container = Dom.create('div', {
				props: { className: 'ui-progressround' },
				children: [
					this.getTextAfter() as HTMLElement,
					this.getTextBefore() as HTMLElement,
					Dom.create('div', {
						props: { className: 'ui-progressround-track' },
						children: [this.getStatus(), this.getBar()],
					}),
				],
			});

			if (this.useAirDesign)
			{
				Dom.addClass(this.container, '--air');

				Dom.style(this.container, '--ui-progressround-air-bg-inset', `${this.lineSize}px`);

				this.#setCustomColors(
					`--ui-progressround-air-bar-stroke:url(#${this.airBarGradientId});`
					+ `--ui-progressround-air-track-stroke:url(#${this.airTrackGradientId});`,
				);
			}

			this.setStatusType(this.statusType);
			this.setColor(this.color);
			this.setRotation(this.rotation);
			this.setFill(this.fill);
			this.setColorTrack(this.colorTrack);
			this.setColorBar(this.colorBar);
		}
	}

	getCircleFerence(): number
	{
		return (this.width / 2 - this.lineSize / 2) * 2 * 3.14;
	}

	getCircleProgress(): number
	{
		return this.getCircleFerence() - (this.getCircleFerence() / this.maxValue) * this.value;
	}

	/* eslint-disable @bitrix24/bitrix24-rules/no-native-dom-methods -- SVG nodes; Dom.append takes HTMLElement */
	getBar(): SVGSVGElement
	{
		const factRadius = this.width / 2 - this.lineSize / 2;

		this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		this.svg.setAttributeNS(null, 'class', 'ui-progressround-track-bar');
		this.svg.setAttributeNS(null, 'viewport', `0 0 ${this.width} ${this.width}`);
		this.svg.setAttributeNS(null, 'width', String(this.width));
		this.svg.setAttributeNS(null, 'height', String(this.width));

		if (this.useAirDesign)
		{
			this.svg.appendChild(this.#createAirGradientDefs());
		}

		this.progressBg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		this.progressBg.setAttributeNS(null, 'r', String(factRadius));
		this.progressBg.setAttributeNS(null, 'cx', String(this.width / 2));
		this.progressBg.setAttributeNS(null, 'cy', String(this.width / 2));
		this.progressBg.setAttributeNS(null, 'stroke-width', String(this.lineSize));
		this.progressBg.setAttributeNS(null, 'class', 'ui-progressround-track-bar-bg');

		this.svg.appendChild(this.progressBg);

		this.progressMove = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		this.progressMove.setAttributeNS(null, 'r', String(factRadius));
		this.progressMove.setAttributeNS(null, 'cx', String(this.width / 2));
		this.progressMove.setAttributeNS(null, 'cy', String(this.width / 2));
		this.progressMove.setAttributeNS(null, 'stroke-width', String(this.lineSize));
		this.progressMove.setAttributeNS(null, 'stroke-dasharray', String(this.getCircleFerence()));
		this.progressMove.setAttributeNS(null, 'stroke-dashoffset', String(this.getCircleFerence()));
		this.progressMove.setAttributeNS(null, 'class', 'ui-progressround-track-bar-progress');

		this.svg.appendChild(this.progressMove);

		return this.svg;
	}

	#createAirGradientDefs(): Element
	{
		const ns = 'http://www.w3.org/2000/svg';

		this.airBarGradientId = `ui-progressround-air-bar-${Text.getRandom(8)}`;
		this.airTrackGradientId = `ui-progressround-air-track-${Text.getRandom(8)}`;

		const defs = document.createElementNS(ns, 'defs');

		const barGradient = document.createElementNS(ns, 'linearGradient');
		barGradient.setAttributeNS(null, 'id', this.airBarGradientId);
		barGradient.setAttributeNS(null, 'gradientUnits', 'userSpaceOnUse');
		barGradient.setAttributeNS(null, 'x1', String(this.width * 0.924));
		barGradient.setAttributeNS(null, 'y1', String(this.width * 0.674));
		barGradient.setAttributeNS(null, 'x2', String(this.width * 0.076));
		barGradient.setAttributeNS(null, 'y2', String(this.width * 0.229));

		const barStop1 = document.createElementNS(ns, 'stop');
		barStop1.setAttributeNS(null, 'offset', '0%');
		barStop1.setAttributeNS(null, 'class', 'ui-progressround-air-stop-1');

		const barStop2 = document.createElementNS(ns, 'stop');
		barStop2.setAttributeNS(null, 'offset', '100%');
		barStop2.setAttributeNS(null, 'class', 'ui-progressround-air-stop-2');

		barGradient.appendChild(barStop1);
		barGradient.appendChild(barStop2);

		const trackGradientRadius = this.width * 0.772;
		const trackGradientOffset = this.width * 0.364;
		const trackOffsetComponent = trackGradientOffset * 0.7071;

		const trackGradient = document.createElementNS(ns, 'radialGradient');
		trackGradient.setAttributeNS(null, 'id', this.airTrackGradientId);
		trackGradient.setAttributeNS(null, 'gradientUnits', 'userSpaceOnUse');
		trackGradient.setAttributeNS(null, 'cx', String(this.width / 2 + trackOffsetComponent));
		trackGradient.setAttributeNS(null, 'cy', String(this.width / 2 + trackOffsetComponent));
		trackGradient.setAttributeNS(null, 'r', String(trackGradientRadius));

		const trackStop1 = document.createElementNS(ns, 'stop');
		trackStop1.setAttributeNS(null, 'offset', '0%');
		trackStop1.setAttributeNS(null, 'class', 'ui-progressround-air-track-stop-1');

		const trackStop2 = document.createElementNS(ns, 'stop');
		trackStop2.setAttributeNS(null, 'offset', '100%');
		trackStop2.setAttributeNS(null, 'class', 'ui-progressround-air-track-stop-2');

		trackGradient.appendChild(trackStop1);
		trackGradient.appendChild(trackStop2);

		defs.appendChild(barGradient);
		defs.appendChild(trackGradient);

		return defs;
	}
	/* eslint-enable @bitrix24/bitrix24-rules/no-native-dom-methods */

	animateProgressBar(): void
	{
		(this.svg as SVGSVGElement).setAttributeNS(
			null,
			'class',
			'task-report-circle-bar task-report-circle-bar-animate',
		);

		const progressDashoffset = this.maxValue === 0 ? this.getCircleFerence() : this.getCircleProgress();

		(this.progressMove as SVGCircleElement).setAttributeNS(null, 'stroke-dashoffset', String(progressDashoffset));
	}

	update(value: number): void
	{
		if (this.container === null)
		{
			this.createContainer();
		}

		this.setValue(value);

		if (value >= this.maxValue)
		{
			// Repeated update(max) must not postpone the class that is already pending or set.
			if (this.#finishTimer === null && !Dom.hasClass(this.container, 'ui-progressround-finished'))
			{
				this.#finishTimer = setTimeout(() => {
					this.#finishTimer = null;
					Dom.addClass(this.container, 'ui-progressround-finished');
				}, 300);
			}
			this.finished = true;
		}
		else
		{
			this.#clearFinishTimer();
			Dom.removeClass(this.container, 'ui-progressround-finished');
			this.finished = false;
		}

		this.setStatus();

		if (this.svg === null)
		{
			this.getBar();
		}

		this.animateProgressBar();
	}

	// endregion

	getContainer(): HTMLElement
	{
		if (this.container === null)
		{
			this.createContainer();
		}

		this.animateProgressBar();

		return this.container as HTMLElement;
	}

	renderTo(node: Element | DocumentFragment): HTMLElement | null
	{
		if (Type.isDomNode(node))
		{
			const container = this.getContainer();
			// Dom.append() is typed for HTMLElement but appends into any parent node.
			Dom.append(container, node as HTMLElement);

			return container;
		}

		return null;
	}

	#clearFinishTimer(): void
	{
		if (this.#finishTimer !== null)
		{
			clearTimeout(this.#finishTimer);
			this.#finishTimer = null;
		}
	}

	destroy(): void
	{
		this.#clearFinishTimer();
		Dom.remove(this.container);
		this.container = null;
		this.finished = false;
		this.textAfterContainer = null;
		this.textBeforeContainer = null;
		this.bar = null;
		this.svg = null;

		Object.keys(this).forEach((property) => {
			delete (this as Record<string, unknown>)[property];
		});

		Object.setPrototypeOf(this, null);
	}
}

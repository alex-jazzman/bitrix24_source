import {
	Counter,
	CounterColor as ButtonCounterColor,
	CounterSize as ButtonCounterSize,
	CounterStyle as ButtonCounterStyle,
	type CounterColorValue,
	type CounterSizeValue,
	type CounterStyleValue,
} from 'ui.cnt';

export type ButtonCounterOptions = {
	color?: string | null;
	style?: string | null;
	size?: string | null;
	value?: number | null;
	maxValue?: number | null;
	useSymbolPercent?: boolean;
};

export class ButtonCounter
{
	#counter: Counter;

	constructor(options: ButtonCounterOptions)
	{
		this.validateOptions(options);

		// Counter options come from markup and server payloads as plain strings
		this.#counter = new Counter({
			color: (options.color ?? ButtonCounterColor.DANGER) as CounterColorValue,
			style: (options.style ?? ButtonCounterStyle.FILLED_ALERT) as CounterStyleValue,
			size: (options.size ?? ButtonCounterSize.MEDIUM) as CounterSizeValue,
			value: options.value ?? undefined,
			maxValue: options.maxValue ?? undefined,
			usePercentSymbol: options.useSymbolPercent,
			useAirDesign: true,
		});
	}

	render(): HTMLElement
	{
		return this.#counter.render();
	}

	getValue(): number | string
	{
		return this.#counter.getValue();
	}

	setValue(value: number): void
	{
		this.#counter.update(value);
	}

	/*
	@deprecated use setStyle instead
	 */
	setColor(color: string): void
	{
		this.#counter.setColor(color as CounterColorValue);
	}

	setStyle(style: string): void
	{
		this.#counter.setStyle(style as CounterStyleValue);
	}

	validateOptions(options: ButtonCounterOptions): void
	{
		// todo add implementation
	}
}

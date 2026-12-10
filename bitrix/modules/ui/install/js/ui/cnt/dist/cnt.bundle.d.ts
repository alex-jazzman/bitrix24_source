/* eslint-disable */
declare global {
	namespace BX.UI {
		type CounterOptions = {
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

		type CounterStyleValue = typeof CounterStyle[Exclude<keyof typeof CounterStyle, 'prototype'>];

		type CounterColorValue = typeof CounterColor[Exclude<keyof typeof CounterColor, 'prototype'>];

		type CounterSizeValue = typeof CounterSize[Exclude<keyof typeof CounterSize, 'prototype'>];

		/**
		 * @namespace {BX.UI}
		 */
		class CounterStyle {
			static readonly FILLED_EXTRA = "--style-filled-extra";
			static readonly FILLED = "--style-filled";
			static readonly FILLED_INVERTED = "--style-filled-inverted";
			static readonly FILLED_ALERT = "--style-filled-alert";
			static readonly FILLED_ALERT_INVERTED = "--style-filled-alert-inverted";
			static readonly FILLED_WARNING = "--style-filled-warning";
			static readonly FILLED_SUCCESS = "--style-filled-success";
			static readonly FILLED_SUCCESS_INVERTED = "--style-filled-success-inverted";
			static readonly FILLED_NO_ACCENT = "--style-filled-no-accent";
			static readonly FILLED_NO_ACCENT_INVERTED = "--style-filled-no-accent-inverted";
			static readonly TINTED_NO_ACCENT = "--style-tinted-no-accent";
			static readonly OUTLINE_NO_ACCENT = "--style-outline-no-accent";
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CounterColor {
			static readonly DANGER = "ui-counter-danger";
			static readonly WARNING = "ui-counter-warning";
			static readonly SUCCESS = "ui-counter-success";
			static readonly PRIMARY = "ui-counter-primary";
			static readonly GRAY = "ui-counter-gray";
			static readonly LIGHT = "ui-counter-light";
			static readonly WHITE = "ui-counter-white";
			static readonly DARK = "ui-counter-dark";
			static readonly THEME = "ui-counter-theme";
		}

		/**
		 * @namespace {BX.UI}
		 */
		class CounterSize {
			static readonly SMALL = "ui-counter-sm";
			static readonly LARGE = "ui-counter-lg";
			static readonly MEDIUM = "ui-counter-md";
		}

		class Counter {
			static Color: typeof CounterColor;
			static Size: typeof CounterSize;
			static Style: typeof CounterStyle;
			static BaseClassname: string;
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
			static initFromCounterNode(node: HTMLElement): Counter | null;
			static updateCounterNodeValue(node: HTMLElement, value: number): void;
			constructor(options?: CounterOptions);
			setValue(value: number): this;
			getValue(): number | string;
			getRealValue(): number;
			setMaxValue(value: number): this;
			getMaxValue(): number;
			getId(): string | undefined;
			isBorder(): boolean;
			setAirDesign(flag?: boolean): this;
			setColor(color: CounterColorValue): this;
			setStyle(style: CounterStyleValue): this;
			setSize(size: CounterSizeValue): this;
			setAnimate(animate: boolean): this;
			createSecondaryContainer(): void;
			setSecondaryColor(): void;
			setBorder(border: boolean): this;
			setUsePercentSymbol(flag: boolean): this;
			isUsePercentSymbol(): boolean;
			update(value: number): void;
			updateAnimated(value: number): void;
			show(): void;
			hide(): void;
			getCounterContainer(): HTMLElement;
			createContainer(node?: HTMLElement | null): HTMLElement;
			getContainer(): HTMLElement;
			renderTo(node: HTMLElement): HTMLElement | null;
			/** @deprecated used only for vue3 component */
			renderOnNode(node: HTMLElement): void;
			render(): HTMLElement;
			destroy(): void;
		}
	}
}

export {};

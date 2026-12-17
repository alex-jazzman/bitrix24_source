/* eslint-disable */
declare global {
	namespace BX.UI {
		type ProgressBarOptions = {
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

		class ProgressBar {
			static Color: typeof ProgressBarColor;
			static Size: typeof ProgressBarSize;
			static Status: typeof ProgressBarStatus;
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
			constructor(options?: ProgressBarOptions);
			setValue(value: number): this;
			getValue(): number;
			setMaxValue(value: number): this;
			getMaxValue(): number;
			finish(): void;
			isFinish(): boolean;
			setColor(color: string): this;
			setColorBar(color: string | null): this;
			setColorTrack(color: string | null): this;
			setSize(size: string | number): this;
			setFill(fill: boolean): this;
			setColumn(column: boolean): this;
			setTextBefore(text: string): this;
			clearTextBefore(): this;
			createTextBefore(text: string | null): void;
			getTextBefore(): HTMLElement | null;
			setClickAfterCallback(callback: (event: MouseEvent) => void): this;
			setTextAfter(text: string | null): this;
			clearTextAfter(): this;
			createTextAfter(text: string | null): void;
			getTextAfter(): HTMLElement | null;
			setStatus(): void;
			getStatus(): HTMLElement;
			getStatusPercent(): number;
			getStatusCounter(): string;
			getStatusType(): string;
			setStatusType(type: string): void;
			createContainer(): HTMLElement;
			getBar(): HTMLElement;
			update(value: number): void;
			getContainer(): HTMLElement;
			renderTo(node: HTMLElement): HTMLElement | null;
			destroy(): void;
		}
	}
}

/**
 * @namespace {BX.UI}
 */
declare class ProgressBarColor {
	static NONE: string;
	static DANGER: string;
	static SUCCESS: string;
	static PRIMARY: string;
	static WARNING: string;
}

/**
 * @namespace {BX.UI}
 */
declare class ProgressBarSize {
	static MEDIUM: string;
	static LARGE: string;
}

/**
 * @namespace {BX.UI}
 */
declare class ProgressBarStatus {
	static COUNTER: string;
	static PERCENT: string;
	static NONE: string;
}

export {};

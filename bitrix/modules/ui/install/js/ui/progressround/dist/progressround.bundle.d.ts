/* eslint-disable */
declare global {
	namespace BX.UI {
		type ProgressRoundOptions = {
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

		class ProgressRound {
			static Color: typeof ProgressRoundColor;
			static Status: typeof ProgressRoundStatus;
			options: ProgressRoundOptions;
			value: number;
			maxValue: number;
			bar: Element | null;
			container: HTMLElement | null;
			width: number;
			useAirDesign: boolean;
			lineSize: number;
			status: HTMLElement | null;
			statusType: string;
			statusPercent: string | number;
			statusCounter: string;
			textBefore: string | null;
			textBeforeContainer: HTMLElement | null;
			textAfter: string | null;
			textAfterContainer: HTMLElement | null;
			fill: boolean;
			finished: boolean;
			rotation: boolean;
			colorTrack: string | null;
			colorBar: string | null;
			color: string;
			svg?: SVGSVGElement | null;
			progressBg?: SVGCircleElement;
			progressMove?: SVGCircleElement;
			airBarGradientId?: string;
			airTrackGradientId?: string;
			constructor(options?: ProgressRoundOptions);
			isAirDesign(): boolean;
			setValue(value: number): this;
			getValue(): number;
			setMaxValue(value: number): this;
			getMaxValue(): number;
			finish(): void;
			isFinish(): boolean;
			setWidth(value: number): this;
			getWidth(): number;
			setLineSize(value: number): this;
			getLineSize(): number;
			setColor(color: string): this;
			setColorBar(color: string | null): this;
			setColorTrack(color: string | null): this;
			setFill(fill: boolean): this;
			setRotation(rotation: boolean): this;
			setTextBefore(text: string): this;
			createTextBefore(text: string | null): void;
			getTextBefore(): HTMLElement | null;
			setTextAfter(text: string): this;
			createTextAfter(text: string | null): void;
			getTextAfter(): HTMLElement | null;
			setStatus(): void;
			getStatus(): HTMLElement;
			getStatusPercent(): string;
			getStatusCounter(): string;
			getStatusType(): string;
			setStatusType(type: string): this;
			createContainer(): void;
			getCircleFerence(): number;
			getCircleProgress(): number;
			getBar(): SVGSVGElement;
			animateProgressBar(): void;
			update(value: number): void;
			getContainer(): HTMLElement;
			renderTo(node: Element | DocumentFragment): HTMLElement | null;
			destroy(): void;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ProgressRoundColor {
			static DEFAULT: string;
			static DANGER: string;
			static SUCCESS: string;
			static PRIMARY: string;
			static WARNING: string;
		}

		/**
		 * @namespace {BX.UI}
		 */
		class ProgressRoundStatus {
			static COUNTER: string;
			static PERCENT: string;
			static INCIRCLE: string;
			static INCIRCLECOUNTER: string;
			static NONE: string;
		}
	}
}

export {};

/* eslint-disable */
declare global {
	namespace BX.UI {
		type EarsOptions = {
			container?: HTMLElement | null;
			smallSize?: boolean | null;
			noScrollbar?: boolean;
			className?: string | null;
			mousewheel?: boolean | null;
			touchScroll?: boolean | null;
			vertical?: boolean | null;
			itemsInShow?: number | null;
			immediateInit?: boolean;
		};

		type EarsScrollDirection = 'left' | 'right' | 'top' | 'bottom';

		class Ears extends BX.Event.EventEmitter {
			container: HTMLElement | null;
			smallSize: boolean | null;
			noScrollbar: boolean;
			className: string | null;
			mousewheel: boolean | null;
			touchScroll: boolean | null;
			vertical: boolean | null;
			itemsInShow: number | null;
			immediateInit: boolean;
			itemSize: number | null;
			/** @deprecated Always null, use getWrapper(). */
			wrapper: HTMLElement | null;
			/** @deprecated Always null, use getLeftEar(). */
			leftEar: HTMLElement | null;
			/** @deprecated Always null, use getRightEar(). */
			rightEar: HTMLElement | null;
			/** @deprecated Always null, use getTopEar(). */
			topEar: HTMLElement | null;
			/** @deprecated Always null, use getBottomEar(). */
			bottomEar: HTMLElement | null;
			parentContainer: HTMLElement | null;
			delay: number;
			scrollTimeout: ReturnType<typeof setTimeout> | null;
			scrollInterval?: ReturnType<typeof setInterval> | 0;
			initTimeout?: ReturnType<typeof setTimeout>;
			activeItemInterval?: ReturnType<typeof setInterval>;
			cache: InstanceType<typeof BX.Cache.MemoryCache<HTMLElement>> | null;
			touchController: TouchController | null;
			left?: boolean;
			right?: boolean;
			top?: boolean;
			bottom?: boolean;
			constructor(options: EarsOptions);
			bindEvents(): void;
			init(): this | undefined;
			destroy(): void;
			scrollToPrev(): void;
			scrollToNext(): void;
			scrollToActiveItem(activeItem: HTMLElement): void;
			onWheel(event: WheelEvent): void;
			getItemSize(): number;
			setWrapper(): void;
			getWrapper(): HTMLElement;
			getTopEar(): HTMLElement;
			getBottomEar(): HTMLElement;
			getLeftEar(): HTMLElement;
			getRightEar(): HTMLElement;
			toggleEars(): void;
			toggleTopEar(): void;
			toggleBottomEar(): void;
			toggleRightEar(): void;
			toggleLeftEar(): void;
			scrollTop(): void;
			scrollBottom(): void;
			scrollLeft(): void;
			scrollRight(): void;
			setDelay(): void;
			stopScroll(direction?: EarsScrollDirection | globalThis.Event): void;
			initTouchScroll(): void;
		}
	}
}

type ScrollPosition = {
	top: number;
	left: number;
	x: number;
	y: number;
};

type TouchControllerOptions = {
	target: HTMLElement | null | undefined;
};

declare class TouchController {
	target: HTMLElement | null;
	pos: ScrollPosition;
	touchInit: boolean;
	constructor({ target }: TouchControllerOptions);
	init(): void;
	destroy(): void;
	mouseDownHandler(ev: MouseEvent): void;
	mouseMoveHandler(ev: MouseEvent): void;
	mouseUpHandler(): void;
}

export {};

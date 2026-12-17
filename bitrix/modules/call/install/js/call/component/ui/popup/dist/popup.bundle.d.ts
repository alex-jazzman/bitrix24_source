/* eslint-disable */
type CallPopupBindOptions = BX.Main.PopupTargetOptions;

type CallPopupAngle = BX.Main.PopupOptions['angle'];

type CallPopupFocusTrap = BX.Main.PopupOptions['focusTrap'];

type CallPopupState = {
	isDismissed: boolean;
	frameKey: number;
};

type CallPopupFrameListeners = {
	close: () => void;
};

type UiPopupInstance = {
	container: HTMLElement | null;
	adjustPosition: () => void;
};

type FocusTrapOptions = {
	initialFocus?: InitialFocus | InitialFocus[];
	forceInitialFocus?: boolean;
	restoreFocus?: RestoreFocus;
	preventScroll?: boolean;
	suppressFocusOnRestore?: boolean;
	isolateOutside?: boolean;
	outsideExceptionSelectors?: string[];
	looped?: boolean;
	startBoundary?: FocusBoundaryTarget;
	endBoundary?: FocusBoundaryTarget;
};

type InitialFocus = 'first-tabbable' | 'container' | string | boolean | (() => HTMLElement | null);

type RestoreFocus = boolean | string | HTMLElement | (() => HTMLElement | null);

type FocusBoundaryTarget = string | HTMLElement | (() => HTMLElement | null);

declare namespace BX.Call.Component.Ui {
	const CallPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		open: {
			type: BooleanConstructor;
			default: boolean;
		};
		bindElement: {
			type: {
				new (): HTMLElement;
				prototype: HTMLElement;
			};
			default: null;
		};
		bindOptions: {
			type: BX.Vue3.PropType<CallPopupBindOptions>;
			default: () => CallPopupBindOptions;
		};
		offsetLeft: {
			type: NumberConstructor;
			default: number;
		};
		angle: {
			type: BX.Vue3.PropType<CallPopupAngle>;
			default: boolean;
		};
		maxHeight: {
			type: NumberConstructor;
			default: null;
		};
		focusTrap: {
			type: BX.Vue3.PropType<CallPopupFocusTrap>;
			default: boolean;
		};
		closeByEsc: {
			type: BooleanConstructor;
			default: boolean;
		};
		ariaLabel: {
			type: StringConstructor;
			default: null;
		};
		className: {
			type: StringConstructor;
			default: null;
		};
	}>, {}, CallPopupState, {
		isShown(): boolean;
		popupOptions(): BX.Main.PopupOptions;
		frameListeners(): CallPopupFrameListeners;
	}, {
		adjustPosition(): void;
		getUiPopup(): UiPopupInstance | null;
		contains(node: Node): boolean;
		isPressOutside(event: MouseEvent): boolean;
		listenToFrame(): void;
		isCurrentFrame(frame: EventTarget | null): boolean;
		handleFramePointerEnter(event: MouseEvent): void;
		handleFramePointerLeave(event: MouseEvent): void;
		handleFrameClose(frameKey: number): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("hidden" | "pointer-enter" | "pointer-leave")[], "hidden" | "pointer-enter" | "pointer-leave", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		open: {
			type: BooleanConstructor;
			default: boolean;
		};
		bindElement: {
			type: {
				new (): HTMLElement;
				prototype: HTMLElement;
			};
			default: null;
		};
		bindOptions: {
			type: BX.Vue3.PropType<CallPopupBindOptions>;
			default: () => CallPopupBindOptions;
		};
		offsetLeft: {
			type: NumberConstructor;
			default: number;
		};
		angle: {
			type: BX.Vue3.PropType<CallPopupAngle>;
			default: boolean;
		};
		maxHeight: {
			type: NumberConstructor;
			default: null;
		};
		focusTrap: {
			type: BX.Vue3.PropType<CallPopupFocusTrap>;
			default: boolean;
		};
		closeByEsc: {
			type: BooleanConstructor;
			default: boolean;
		};
		ariaLabel: {
			type: StringConstructor;
			default: null;
		};
		className: {
			type: StringConstructor;
			default: null;
		};
	}>> & Readonly<{
		onHidden?: ((...args: any[]) => any) | undefined;
		"onPointer-enter"?: ((...args: any[]) => any) | undefined;
		"onPointer-leave"?: ((...args: any[]) => any) | undefined;
	}>, {
		open: boolean;
		bindElement: HTMLElement;
		bindOptions: BX.Main.PopupTargetOptions;
		offsetLeft: number;
		angle: boolean | {
			offset: number;
			position?: 'top' | 'bottom' | 'left' | 'right';
		} | undefined;
		maxHeight: number;
		focusTrap: boolean | FocusTrapOptions | undefined;
		closeByEsc: boolean;
		ariaLabel: string;
		className: string;
	}, {}, {
		UiPopup: {
			props: {
				id: {
					type: StringConstructor;
					default: () => string;
				};
				options: {
					type: BX.Main.PopupOptions;
					default: null;
				};
			};
			emits: string[];
			computed: {
				popupContainer(): string;
				container(): HTMLElement;
				popupOptions(): BX.Main.PopupOptions;
				defaultOptions(): BX.Main.PopupOptions;
			};
			created(): void;
			beforeMount(): void;
			mounted(): void;
			beforeUnmount(): void;
			unmounted(): void;
			methods: {
				contains(element: HTMLElement): boolean;
				adjustPosition(): void;
				freeze(): void;
				unfreeze(): void;
				getPopupInstance(): import("main.popup").Popup;
				autoHideHandler({ target }: {
					target: any;
				}): boolean;
				closePopup(): void;
			};
			template: string;
		};
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}

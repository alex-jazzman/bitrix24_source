/* eslint-disable */
type PickerData = {
	selectedSendAt: number;
	isSelectionInWindow: boolean;
	datePicker: BX.UI.DatePicker.DatePicker | null;
};

type Preset = {
	label: string;
	value: Date;
};

type DialogOptions = {
	title?: string;
	subtitle?: string;
	hasCloseButton?: boolean;
	content: HTMLElement;
	leftButtons?: Button[];
	centerButtons?: Button[];
	rightButtons?: Button[];
	hasVerticalPadding?: boolean;
	hasHorizontalPadding?: boolean;
	events?: DialogEvents;
	hasOverlay?: boolean;
	disableScrolling?: boolean;
	closeByEsc?: boolean;
	closeByClickOutside?: boolean;
	background?: DialogBackground;
};

type DialogEvents = {
	onHide: DialogEventHandler | null;
	onAfterHide: DialogEventHandler | null;
	onShow: DialogEventHandler | null;
	onAfterShow: DialogEventHandler | null;
	onBeforeShow?: DialogEventHandler;
};

type DialogEventHandler = (event: BX.Event.BaseEvent) => void;

declare namespace BX.Messenger.v2.Component.Elements {
	const ScheduledMessagePicker: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		initialSendAt: {
			type: NumberConstructor;
			default: number;
		};
		isSubmitting: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>, Object, PickerData, {
		isConfirmDisabled(): boolean;
		presets(): Preset[];
	}, {
		getInitialSendAt(): number;
		getCalendarNode(): HTMLElement;
		getPickerOptions(): BX.UI.DatePicker.DatePickerOptions;
		handlePickerSelect(event: BX.Event.BaseEvent): void;
		handleCalendarClick(event: MouseEvent): void;
		selectCorrectedSendAt(event: MouseEvent): void;
		keepFromCalendar(event: MouseEvent): void;
		refreshWindowState(): void;
		handleConfirm(): void;
		handleClose(): void;
		loc(phraseCode: string): string;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("close" | "select")[], "close" | "select", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		dialogId: {
			type: StringConstructor;
			required: true;
		};
		initialSendAt: {
			type: NumberConstructor;
			default: number;
		};
		isSubmitting: {
			type: BooleanConstructor;
			default: boolean;
		};
	}>> & Readonly<{
		onClose?: ((...args: any[]) => any) | undefined;
		onSelect?: ((...args: any[]) => any) | undefined;
	}>, {
		initialSendAt: number;
		isSubmitting: boolean;
	}, {}, {
		MessengerAirPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				required: true;
			};
			testId: {
				type: StringConstructor;
				default: string;
			};
			title: {
				type: StringConstructor;
				default: string;
			};
			width: {
				type: NumberConstructor;
				default: number;
			};
			className: {
				type: StringConstructor;
				default: string;
			};
			hasOverlay: {
				type: BooleanConstructor;
				default: boolean;
			};
			hasHorizontalPadding: {
				type: BooleanConstructor;
				default: boolean;
			};
			hasVerticalPadding: {
				type: BooleanConstructor;
				default: boolean;
			};
			closeByEsc: {
				type: BooleanConstructor;
				default: boolean;
			};
			closeByClickOutside: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {
			dialog: BX.UI.System.Dialog | null;
			contentContainer: HTMLElement | null;
			sizeObserver: ResizeObserver | null;
		}, {
			contentSelector(): string;
			testAnchor(): string;
		}, {
			createContentContainer(): HTMLElement;
			getDialogOptions(content: HTMLElement): Omit<DialogOptions, "events"> & {
				width?: number;
				events?: Partial<DialogEvents>;
			};
			pinPopupToViewport(): void;
			observePopupSize(): void;
			adjustPopupPosition(): void;
			getPopup(): BX.Main.Popup | null;
			onDialogHide(): void;
			updateTitle(): void;
			getTitleNode(): Element | null;
			setAccessibleNames(): void;
			nameCloseButton(): void;
			nameDialog(): void;
			markTestAnchors(): void;
			getCloseButtonNode(): HTMLButtonElement | null;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				required: true;
			};
			testId: {
				type: StringConstructor;
				default: string;
			};
			title: {
				type: StringConstructor;
				default: string;
			};
			width: {
				type: NumberConstructor;
				default: number;
			};
			className: {
				type: StringConstructor;
				default: string;
			};
			hasOverlay: {
				type: BooleanConstructor;
				default: boolean;
			};
			hasHorizontalPadding: {
				type: BooleanConstructor;
				default: boolean;
			};
			hasVerticalPadding: {
				type: BooleanConstructor;
				default: boolean;
			};
			closeByEsc: {
				type: BooleanConstructor;
				default: boolean;
			};
			closeByClickOutside: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onClose?: ((...args: any[]) => any) | undefined;
		}>, {
			testId: string;
			title: string;
			width: number;
			className: string;
			hasOverlay: boolean;
			hasHorizontalPadding: boolean;
			hasVerticalPadding: boolean;
			closeByEsc: boolean;
			closeByClickOutside: boolean;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		UiButton: {
			button: BX.UI.Button | null;
		} | import("ui.vue3").BitrixVueComponentProps;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}

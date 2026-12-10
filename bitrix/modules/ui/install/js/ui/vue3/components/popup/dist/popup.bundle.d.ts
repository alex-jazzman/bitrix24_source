/* eslint-disable */
declare global {
	namespace BX.UI.Vue3.Components {
		const Popup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: () => string;
			};
			options: {
				type: BX.Vue3.PropType<BX.Main.PopupOptions | null>;
				default: null;
			};
		}>, PopupSetup, {}, {
			popupContainer(): string;
			container(): HTMLElement;
			popupOptions(): BX.Main.PopupOptions & {
				id: string;
			};
			defaultOptions(): BX.Main.PopupOptions;
		}, {
			contains(element: HTMLElement): boolean;
			adjustPosition(): void;
			freeze(): void;
			unfreeze(): void;
			freezeBy(owner: string): void;
			unfreezeBy(owner: string): void;
			getPopupInstance(): BX.Main.Popup;
			autoHideHandler({ target }: MouseEvent): boolean;
			closePopup(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: () => string;
			};
			options: {
				type: BX.Vue3.PropType<BX.Main.PopupOptions | null>;
				default: null;
			};
		}>> & Readonly<{
			onClose?: ((...args: any[]) => any) | undefined;
		}>, {
			id: string;
			options: BX.Main.PopupOptions | null;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

type PopupSetup = {
	instance: BX.Main.Popup | null;
	popupHTML: string | null;
	freezeOwners: Set<string>;
};

export {};

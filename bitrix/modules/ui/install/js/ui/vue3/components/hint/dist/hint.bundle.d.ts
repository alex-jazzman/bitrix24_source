/* eslint-disable */
declare global {
	namespace BX.Vue3.Components {
		const Hint: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			text: {
				type: StringConstructor;
				default: string;
			};
			html: {
				type: StringConstructor;
				default: string;
			};
			position: {
				type: BX.Vue3.PropType<'top' | 'bottom'>;
				default: string;
			};
			size: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
			outline: {
				type: BooleanConstructor;
				default: boolean;
			};
			icon: {
				type: BooleanConstructor;
				default: boolean;
			};
			iconName: {
				type: BX.Vue3.PropType<string | Record<string, string> | null>;
				default: null;
			};
			popupOptions: {
				type: BX.Vue3.PropType<BX.Main.PopupOptions>;
				default(): BX.Main.PopupOptions;
			};
		}>, {}, {}, {
			hintClasses(): string[];
			resolvedIcon(): string;
			wrapperClasses(): string;
			hintParams(): BX.Vue3.Directives.HintParams;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			text: {
				type: StringConstructor;
				default: string;
			};
			html: {
				type: StringConstructor;
				default: string;
			};
			position: {
				type: BX.Vue3.PropType<'top' | 'bottom'>;
				default: string;
			};
			size: {
				type: BX.Vue3.PropType<string | null>;
				default: null;
			};
			outline: {
				type: BooleanConstructor;
				default: boolean;
			};
			icon: {
				type: BooleanConstructor;
				default: boolean;
			};
			iconName: {
				type: BX.Vue3.PropType<string | Record<string, string> | null>;
				default: null;
			};
			popupOptions: {
				type: BX.Vue3.PropType<BX.Main.PopupOptions>;
				default(): BX.Main.PopupOptions;
			};
		}>> & Readonly<{}>, {
			text: string;
			html: string;
			position: "bottom" | "top";
			size: string | null;
			outline: boolean;
			icon: boolean;
			iconName: string | Record<string, string> | null;
			popupOptions: BX.Main.PopupOptions;
		}, {}, {
			BIcon: typeof BX.UI.IconSet.BIcon;
		}, {
			hint: typeof BX.Vue3.Directives.hint;
		}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

export {};

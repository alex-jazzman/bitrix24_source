/* eslint-disable */
declare global {
	namespace BX.UI.System.Menu {
		const BMenu: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: () => string;
			};
			options: {
				type: BX.Vue3.PropType<BX.UI.System.MenuOptions>;
				required: true;
			};
		}>, {
			menu: BX.UI.System.Menu | null;
			closeReported: boolean;
		}, {}, {
			menuOptions(): BX.UI.System.MenuOptions;
		}, {
			handleClose(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			id: {
				type: StringConstructor;
				default: () => string;
			};
			options: {
				type: BX.Vue3.PropType<BX.UI.System.MenuOptions>;
				required: true;
			};
		}>> & Readonly<{
			onClose?: ((...args: any[]) => any) | undefined;
		}>, {
			id: string;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

export {};

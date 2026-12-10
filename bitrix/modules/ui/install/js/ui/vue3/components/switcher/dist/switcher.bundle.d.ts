/* eslint-disable */
declare global {
	namespace BX.UI.Vue3.Components {
		const Switcher: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			isChecked: {
				type: BooleanConstructor;
				required: true;
			};
			isDisabled: {
				type: BooleanConstructor;
				default: boolean;
			};
			options: {
				type: BX.Vue3.PropType<BX.UI.SwitcherOptions>;
				default: () => BX.UI.SwitcherOptions;
			};
		}>, SwitcherSetup, {}, {}, {
			renderSwitcher(): void;
			isOptionsEqual(newOptions: BX.UI.SwitcherOptions, oldOptions: BX.UI.SwitcherOptions): boolean;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("check" | "uncheck")[], "check" | "uncheck", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			isChecked: {
				type: BooleanConstructor;
				required: true;
			};
			isDisabled: {
				type: BooleanConstructor;
				default: boolean;
			};
			options: {
				type: BX.Vue3.PropType<BX.UI.SwitcherOptions>;
				default: () => BX.UI.SwitcherOptions;
			};
		}>> & Readonly<{
			onCheck?: ((...args: any[]) => any) | undefined;
			onUncheck?: ((...args: any[]) => any) | undefined;
		}>, {
			isDisabled: boolean;
			options: BX.UI.SwitcherOptions;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

type SwitcherSetup = {
	switcher: BX.UI.Switcher | null;
};

export {};

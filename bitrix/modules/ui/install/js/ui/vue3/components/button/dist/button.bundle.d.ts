/* eslint-disable */
declare global {
	namespace BX.Vue3.Components {
		const Button: BX.Vue3.DefineComponent<{
			id: string;
			idKey: string;
			class?: string | undefined;
			text: string;
			link: string;
			tag: "" | BX.UI.ButtonTagValue;
			size?: BX.UI.ButtonSizeValue | null | undefined;
			state?: BX.UI.ButtonStateValue | null | undefined;
			style: BX.UI.AirButtonStyleValue | null;
			noCaps: boolean;
			disabled: boolean;
			loading: boolean;
			dropdown: boolean;
			wide: boolean;
			collapsed: boolean;
			type: string;
			dataset: Record<string, string | number | null>;
			leftIcon: string | null;
			rightIcon: string | null;
			collapsedIcon: string | null;
			leftCounterColor: string | null;
			rightCounterColor: string | null;
			leftCounterValue: number;
			rightCounterValue: number;
			removeLeftCorners: boolean;
			removeRightCorners: boolean;
			shimmer: boolean;
			onClick?: ((...args: any[]) => any) | undefined;
			onClickSecondary?: ((...args: any[]) => any) | undefined;
		}, {
			button: BX.UI.Button;
		}, ButtonData, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("click" | "clickSecondary")[], "click" | "clickSecondary", BX.Vue3.PublicProps, Readonly<{
			id: string;
			idKey: string;
			class?: string | undefined;
			text: string;
			link: string;
			tag: "" | BX.UI.ButtonTagValue;
			size?: BX.UI.ButtonSizeValue | null | undefined;
			state?: BX.UI.ButtonStateValue | null | undefined;
			style: BX.UI.AirButtonStyleValue | null;
			noCaps: boolean;
			disabled: boolean;
			loading: boolean;
			dropdown: boolean;
			wide: boolean;
			collapsed: boolean;
			type: string;
			dataset: Record<string, string | number | null>;
			leftIcon: string | null;
			rightIcon: string | null;
			collapsedIcon: string | null;
			leftCounterColor: string | null;
			rightCounterColor: string | null;
			leftCounterValue: number;
			rightCounterValue: number;
			removeLeftCorners: boolean;
			removeRightCorners: boolean;
			shimmer: boolean;
			onClick?: ((...args: any[]) => any) | undefined;
			onClickSecondary?: ((...args: any[]) => any) | undefined;
		}> & Readonly<{
			onClick?: ((...args: any[]) => any) | undefined;
			onClickSecondary?: ((...args: any[]) => any) | undefined;
		}>, {
			id: string;
			idKey: string;
			class: string | undefined;
			text: string;
			link: string;
			tag: "" | BX.UI.ButtonTagValue;
			size: BX.UI.ButtonSizeValue | null | undefined;
			state: BX.UI.ButtonStateValue | null | undefined;
			style: BX.UI.AirButtonStyleValue | null;
			noCaps: boolean;
			disabled: boolean;
			loading: boolean;
			dropdown: boolean;
			wide: boolean;
			collapsed: boolean;
			type: string;
			dataset: Record<string, string | number | null>;
			leftIcon: string | null;
			rightIcon: string | null;
			collapsedIcon: string | null;
			leftCounterColor: string | null;
			rightCounterColor: string | null;
			leftCounterValue: number;
			rightCounterValue: number;
			removeLeftCorners: boolean;
			removeRightCorners: boolean;
			shimmer: boolean;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

type ButtonData = {
	isMounted: boolean;
};

export {};

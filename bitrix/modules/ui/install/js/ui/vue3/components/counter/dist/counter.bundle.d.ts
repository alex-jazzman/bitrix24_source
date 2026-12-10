/* eslint-disable */
declare global {
	namespace BX.UI.Vue3.Components {
		const Counter: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			value: {
				type: NumberConstructor;
				default: number;
			};
			maxValue: {
				type: NumberConstructor;
				default: number;
			};
			style: {
				type: BX.Vue3.PropType<BX.UI.CounterStyleValue>;
				required: false;
				default: string;
				validator: (value: BX.UI.CounterStyleValue) => boolean;
			};
			size: {
				type: BX.Vue3.PropType<BX.UI.CounterSizeValue>;
				required: false;
				default: string;
				validator: (value: BX.UI.CounterSizeValue) => boolean;
			};
			border: {
				type: BooleanConstructor;
				default: boolean;
			};
			percent: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			counter: BX.UI.Counter | null;
		}, {}, {
			valueWithLimit(): [number, number];
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			value: {
				type: NumberConstructor;
				default: number;
			};
			maxValue: {
				type: NumberConstructor;
				default: number;
			};
			style: {
				type: BX.Vue3.PropType<BX.UI.CounterStyleValue>;
				required: false;
				default: string;
				validator: (value: BX.UI.CounterStyleValue) => boolean;
			};
			size: {
				type: BX.Vue3.PropType<BX.UI.CounterSizeValue>;
				required: false;
				default: string;
				validator: (value: BX.UI.CounterSizeValue) => boolean;
			};
			border: {
				type: BooleanConstructor;
				default: boolean;
			};
			percent: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			value: number;
			maxValue: number;
			style: BX.UI.CounterStyleValue;
			size: BX.UI.CounterSizeValue;
			border: boolean;
			percent: boolean;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

export {};

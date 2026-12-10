import { defineComponent, type PropType } from 'ui.vue3';
import {
	Counter as JsCounter,
	CounterSize,
	CounterStyle,
	type CounterSizeValue,
	type CounterStyleValue,
} from 'ui.cnt';

// @vue/component
export const Counter = defineComponent({
	name: 'BCounter',
	props: {
		value: {
			type: Number,
			default: 0,
		},
		maxValue: {
			type: Number,
			default: 99,
		},
		style: {
			type: String as PropType<CounterStyleValue>,
			required: false,
			default: CounterStyle.FILLED_ALERT,
			validator: (value: CounterStyleValue): boolean => {
				return Object.values(CounterStyle).includes(value);
			},
		},
		size: {
			type: String as PropType<CounterSizeValue>,
			required: false,
			default: CounterSize.MEDIUM,
			validator: (value: CounterSizeValue): boolean => {
				return Object.values(CounterSize).includes(value);
			},
		},
		border: {
			type: Boolean,
			default: false,
		},
		percent: {
			type: Boolean,
			default: false,
		},
	},
	// The instance is no state of the template: it lives in a non-reactive setup binding, not in data.
	setup(): { counter: JsCounter | null }
	{
		return { counter: null };
	},
	computed: {
		// One source for both: value and maxValue changed in the same tick then redraw the counter once.
		valueWithLimit(): [number, number]
		{
			return [this.value, this.maxValue];
		},
	},
	watch: {
		valueWithLimit([value, maxValue]: [number, number]): void
		{
			this.counter?.setMaxValue(maxValue);
			this.counter?.update(value);
		},
		style(newStyle: CounterStyleValue): void
		{
			this.counter?.setStyle(newStyle);
		},
		size(newSize: CounterSizeValue): void
		{
			this.counter?.setSize(newSize);
		},
		border(useBorder: boolean): void
		{
			this.counter?.setBorder(useBorder);
		},
		percent(usePercent: boolean): void
		{
			this.counter?.setUsePercentSymbol(usePercent);
		},
	},
	// The counter is created only once its node exists: a prop changed before that is read here, while an update
	// of an instance created earlier would render it into a detached container of its own.
	mounted(): void
	{
		this.counter = new JsCounter({
			useAirDesign: true,
			style: this.style,
			size: this.size,
			value: this.value,
			maxValue: this.maxValue,
			usePercentSymbol: this.percent,
			border: this.border,
		});
		this.counter.renderOnNode(this.$refs.root as HTMLElement);
	},
	unmounted(): void
	{
		this.counter?.destroy();
		this.counter = null;
	},
	template: `
		<div ref="root"></div>
	`,
});

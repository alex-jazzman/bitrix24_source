/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Vue3 = this.BX.UI.Vue3 || {};
(function (exports, ui_vue3, ui_cnt) {
	'use strict';

	const Counter = ui_vue3.defineComponent({
		name: 'BCounter',
		props: {
			value: {
				type: Number,
				default: 0
			},
			maxValue: {
				type: Number,
				default: 99
			},
			style: {
				type: String,
				required: false,
				default: ui_cnt.CounterStyle.FILLED_ALERT,
				validator: value => {
					return Object.values(ui_cnt.CounterStyle).includes(value);
				}
			},
			size: {
				type: String,
				required: false,
				default: ui_cnt.CounterSize.MEDIUM,
				validator: value => {
					return Object.values(ui_cnt.CounterSize).includes(value);
				}
			},
			border: {
				type: Boolean,
				default: false
			},
			percent: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				counter: null
			};
		},
		computed: {
			valueWithLimit() {
				return [this.value, this.maxValue];
			}
		},
		watch: {
			valueWithLimit([value, maxValue]) {
				this.counter?.setMaxValue(maxValue);
				this.counter?.update(value);
			},
			style(newStyle) {
				this.counter?.setStyle(newStyle);
			},
			size(newSize) {
				this.counter?.setSize(newSize);
			},
			border(useBorder) {
				this.counter?.setBorder(useBorder);
			},
			percent(usePercent) {
				this.counter?.setUsePercentSymbol(usePercent);
			}
		},
		mounted() {
			this.counter = new ui_cnt.Counter({
				useAirDesign: true,
				style: this.style,
				size: this.size,
				value: this.value,
				maxValue: this.maxValue,
				usePercentSymbol: this.percent,
				border: this.border
			});
			this.counter.renderOnNode(this.$refs.root);
		},
		unmounted() {
			this.counter?.destroy();
			this.counter = null;
		},
		template: `
		<div ref="root"></div>
	`
	});

	exports.Counter = Counter;

})(this.BX.UI.Vue3.Components = this.BX.UI.Vue3.Components || {}, BX.Vue3, BX.UI);
//# sourceMappingURL=counter.bundle.js.map

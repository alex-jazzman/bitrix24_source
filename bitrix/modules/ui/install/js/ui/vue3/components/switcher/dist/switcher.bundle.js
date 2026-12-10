/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Vue3 = this.BX.UI.Vue3 || {};
(function (exports, main_core, ui_switcher, ui_vue3) {
	'use strict';

	const Switcher = ui_vue3.defineComponent({
		name: 'Switcher',
		props: {
			isChecked: {
				type: Boolean,
				required: true
			},
			isDisabled: {
				type: Boolean,
				default: false
			},
			options: {
				type: Object,
				default: () => ({})
			}
		},
		emits: ['check', 'uncheck'],
		setup() {
			return {
				switcher: null
			};
		},
		watch: {
			isChecked() {
				this.switcher?.check(this.isChecked, false);
			},
			isDisabled() {
				this.switcher?.disable(this.isDisabled, false);
			},
			options(newOptions, oldOptions) {
				if (this.isOptionsEqual(newOptions, oldOptions)) {
					return;
				}
				this.switcher?.destroy();
				this.switcher = null;
				main_core.Dom.clean(this.$refs.container);
				this.renderSwitcher();
			}
		},
		mounted() {
			this.renderSwitcher();
		},
		beforeUnmount() {
			this.switcher?.destroy();
			this.switcher = null;
		},
		methods: {
			renderSwitcher() {
				const switcher = ui_vue3.markRaw(new ui_switcher.Switcher({
					...this.options,
					checked: this.isChecked,
					disabled: this.isDisabled,
					handlers: {
						checked: () => {
							switcher.check(this.isChecked, false);
							this.$emit('uncheck');
						},
						unchecked: () => {
							switcher.check(this.isChecked, false);
							this.$emit('check');
						}
					}
				}));
				this.switcher = switcher;
				switcher.renderTo(this.$refs.container);
			},
			isOptionsEqual(newOptions, oldOptions) {
				if (Object.keys(newOptions).length !== Object.keys(oldOptions).length) {
					return false;
				}
				for (const [key, value] of Object.entries(newOptions)) {
					if (!Object.hasOwn(oldOptions, key)) {
						return false;
					}
					if (value !== oldOptions[key]) {
						return false;
					}
				}
				return true;
			}
		},
		template: '<a ref="container"></a>'
	});

	exports.Switcher = Switcher;

})(this.BX.UI.Vue3.Components = this.BX.UI.Vue3.Components || {}, BX, BX.UI, BX.Vue3);
//# sourceMappingURL=switcher.bundle.js.map

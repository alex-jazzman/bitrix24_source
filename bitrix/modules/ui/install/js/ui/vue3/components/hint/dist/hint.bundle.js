/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vue3 = this.BX.Vue3 || {};
(function (exports, ui_vue3_directives_hint, ui_iconSet_api_vue, main_core, ui_vue3) {
	'use strict';

	const Hint = ui_vue3.defineComponent({
		name: 'UiHint',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			text: {
				type: String,
				default: ''
			},
			html: {
				type: String,
				default: ''
			},
			position: {
				type: String,
				default: 'bottom'
			},
			size: {
				type: String,
				default: null
			},
			outline: {
				type: Boolean,
				default: false
			},
			icon: {
				type: Boolean,
				default: true
			},
			iconName: {
				type: [String, Object],
				default: null
			},
			popupOptions: {
				type: Object,
				default() {
					return {};
				}
			}
		},
		computed: {
			hintClasses() {
				const classes = [];
				if (this.size) {
					classes.push(`--ui-hint-size-${this.size.toLowerCase()}`);
				}
				return classes;
			},
			resolvedIcon() {
				if (this.iconName) {
					if (main_core.Type.isString(this.iconName)) {
						return this.iconName;
					}
					if (main_core.Type.isObject(this.iconName) && Object.values(this.iconName).length > 0) {
						return Object.values(this.iconName)[0];
					}
				}
				return this.outline ? ui_iconSet_api_vue.Outline.QUESTION : ui_iconSet_api_vue.Main.HELP;
			},
			wrapperClasses() {
				return this.icon ? 'ui-hint' : '';
			},
			hintParams() {
				const {
					text,
					html,
					position,
					popupOptions
				} = this;
				return {
					text,
					html,
					position,
					popupOptions
				};
			}
		},
		template: `
			<span
				:class="[wrapperClasses, ...hintClasses]"
				v-hint="hintParams"
				data-hint-init="vue"
				>
			<BIcon
				v-if="icon"
				class="ui-hint-icon"
				:name="resolvedIcon"
			/>
			<slot v-else></slot>
		</span>
	`
	});

	exports.Hint = Hint;

})(this.BX.Vue3.Components = this.BX.Vue3.Components || {}, BX.Vue3.Directives, BX.UI.IconSet, BX, BX.Vue3);
//# sourceMappingURL=hint.bundle.js.map

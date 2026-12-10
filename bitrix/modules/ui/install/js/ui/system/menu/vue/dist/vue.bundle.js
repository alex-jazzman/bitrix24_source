/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.System = this.BX.UI.System || {};
(function (exports, main_core, ui_vue3, ui_system_menu) {
	'use strict';

	const toEventSets = events => {
		if (!events) {
			return [];
		}
		return main_core.Type.isArray(events) ? events : [events];
	};
	const BMenu = ui_vue3.defineComponent({
		name: 'BMenu',
		props: {
			id: {
				type: String,
				default: () => `ui-vue3-menu-${main_core.Text.getRandom()}`
			},
			options: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		setup() {
			return {
				menu: null,
				closeReported: false
			};
		},
		computed: {
			menuOptions() {
				return {
					id: this.id,
					cacheable: false,
					animation: 'fading',
					...this.options,
					events: [{
						onShow: () => {
							this.closeReported = false;
						},
						onClose: this.handleClose,
						onDestroy: this.handleClose
					}, ...toEventSets(this.options.events)]
				};
			}
		},
		watch: {
			'options.items': {
				deep: true,
				handler(items) {
					this.menu?.updateItems(items ?? []);
				}
			}
		},
		mounted() {
			this.menu = new ui_system_menu.Menu(this.menuOptions);
			this.menu.show();
		},
		unmounted() {
			const popup = this.menu?.getPopup();
			if (popup?.isShown()) {
				popup.setCacheable(false);
				if (!this.closeReported) {
					this.menu?.close();
				}
			} else {
				this.menu?.destroy();
			}
		},
		methods: {
			handleClose() {
				if (this.closeReported) {
					return;
				}
				this.closeReported = true;
				this.$emit('close');
			}
		},
		template: `
		<div v-if="false"></div>
	`
	});

	exports.Menu = ui_system_menu.Menu;
	exports.MenuItemDesign = ui_system_menu.MenuItemDesign;
	exports.MenuRichHeaderDesign = ui_system_menu.MenuRichHeaderDesign;
	exports.MenuSectionDesign = ui_system_menu.MenuSectionDesign;
	exports.BMenu = BMenu;

})(this.BX.UI.System.Menu = this.BX.UI.System.Menu || {}, BX, BX.Vue3, BX.UI.System);
//# sourceMappingURL=vue.bundle.js.map

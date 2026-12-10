/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_iconSet_api_vue, ui_vue3, im_v2_lib_feature, im_v2_lib_menu) {
	'use strict';

	const ReadAllButton = ui_vue3.defineComponent({
		name: 'ImListContainerReadAllButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			folderId: {
				type: Number,
				default: null
			}
		},
		data() {
			return {
				isMenuOpened: false,
				readAllMenu: null
			};
		},
		computed: {
			folder() {
				return this.$store.getters['recent/folders/getById'](this.folderId) ?? null;
			},
			iconName: () => ui_iconSet_api_vue.Outline.CHATS_WITH_CHECK,
			isAvailable() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatShellNavigationWebAvailable) && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isReadAllButtonAvailable) && im_v2_lib_menu.ReadAllOperation.isAvailableFor(this.folder);
			}
		},
		created() {
			this.readAllMenu = ui_vue3.markRaw(new im_v2_lib_menu.ReadAllMenu());
			this.readAllMenu.subscribe(im_v2_lib_menu.ReadAllMenu.events.close, this.handleMenuClose);
		},
		beforeUnmount() {
			this.readAllMenu?.unsubscribe(im_v2_lib_menu.ReadAllMenu.events.close, this.handleMenuClose);
			this.readAllMenu?.destroy();
		},
		methods: {
			handleClick(event) {
				if (this.isMenuOpened) {
					this.readAllMenu?.close();
					return;
				}
				this.readAllMenu?.openMenu({
					folder: this.folder
				}, event.currentTarget);
				this.isMenuOpened = true;
			},
			handleMenuClose() {
				this.isMenuOpened = false;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<button
			v-if="isAvailable"
			type="button"
			class="bx-im-list-container-read-all-button__container --focus-visible"
			:class="{ '--menu-opened': isMenuOpened }"
			data-testid="im-list-read-all-btn"
			:title="loc('IM_LIST_CONTAINER_READ_ALL_BUTTON')"
			:aria-label="loc('IM_LIST_CONTAINER_READ_ALL_BUTTON')"
			aria-haspopup="menu"
			:aria-expanded="isMenuOpened ? 'true' : 'false'"
			@click="handleClick"
		>
			<BIcon
				class="bx-im-list-container-read-all-button__icon"
				:name="iconName"
				:aria-hidden="true"
			/>
		</button>
	`
	});

	exports.ReadAllButton = ReadAllButton;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX.UI.IconSet, BX.Vue3, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=read-all-button.bundle.js.map

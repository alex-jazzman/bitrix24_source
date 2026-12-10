/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3, im_v2_component_elements_loader, im_v2_lib_feature) {
	'use strict';

	// @vue/component
	const CreateChatButton = ui_vue3.defineComponent({
		name: 'CreateChatButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Spinner: im_v2_component_elements_loader.Spinner
		},
		props: {
			isLoading: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			SpinnerSize: () => im_v2_component_elements_loader.SpinnerSize,
			SpinnerColor: () => im_v2_component_elements_loader.SpinnerColor,
			isAirDesignEnabled() {
				return im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isAirDesignEnabled);
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			},
			handleActivationKeydown(event) {
				// Only the button itself reacts; keydowns bubbling up from nested controls stay with them.
				if (event.target !== event.currentTarget) {
					return;
				}
				if (event.key === 'Enter' || event.key === ' ') {
					// Synthesize the native click the mouse path uses: consumers bind @click, which falls
					// through to this root element, so keyboard and mouse share one handler.
					event.preventDefault();
					this.$el.click();
				}
			}
		},
		template: `
		<div
			class="bx-im-list-container-create-chat__container --focus-visible"
			data-testid="im-create-chat-button"
			role="button"
			tabindex="0"
			:aria-label="loc('IM_LIST_CONTAINER_CREATE_CHAT_BUTTON_ARIA')"
			@keydown="handleActivationKeydown"
		>
			<Spinner v-if="isLoading" :size="SpinnerSize.XS" :color="SpinnerColor.grey" />
			<BIcon
				v-else-if="isAirDesignEnabled"
				:name="Outline.PLUS_L"
				class="bx-im-list-container-create-chat__icon-air"
			/>
			<div v-else class="bx-im-list-container-create-chat__icon"></div>
		</div>
	`
	});

	exports.CreateChatButton = CreateChatButton;

})(this.BX.Messenger.v2.Component.List = this.BX.Messenger.v2.Component.List || {}, BX.UI.IconSet, window, BX.Vue3, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib);
//# sourceMappingURL=create-chat-button.bundle.js.map

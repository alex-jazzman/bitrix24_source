import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent } from 'ui.vue3';

import { Spinner, SpinnerSize, SpinnerColor } from 'im.v2.component.elements.loader';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import 'im.v2.css.classes';

import './css/create-chat-button.css';

// @vue/component
export const CreateChatButton = defineComponent({
	name: 'CreateChatButton',
	components: { BIcon, Spinner },
	props: {
		isLoading: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		Outline: () => Outline,
		SpinnerSize: () => SpinnerSize,
		SpinnerColor: () => SpinnerColor,
		isAirDesignEnabled(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isAirDesignEnabled);
		},
	},
	methods: {
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
		handleActivationKeydown(event: KeyboardEvent): void
		{
			// Only the button itself reacts; keydowns bubbling up from nested controls stay with them.
			if (event.target !== event.currentTarget)
			{
				return;
			}

			if (event.key === 'Enter' || event.key === ' ')
			{
				// Synthesize the native click the mouse path uses: consumers bind @click, which falls
				// through to this root element, so keyboard and mouse share one handler.
				event.preventDefault();
				this.$el.click();
			}
		},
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
	`,
});

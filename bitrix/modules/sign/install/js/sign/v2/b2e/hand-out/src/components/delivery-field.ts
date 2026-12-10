import { Text } from 'main.core';
// the size comes from the base extension on purpose: the vue wrapper of the checkbox does not declare it
// as its own dependency, and the wrapper alone leaves the base unloaded
import { CheckboxSize } from 'ui.system.checkbox';
import { Checkbox } from 'ui.system.checkbox.vue';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { mapWritableState } from 'ui.vue3.pinia';

import { useHandOutStore } from '../store';

/** How employees receive documents and how the officer receives the result of the hand-out. */
export const DeliveryField = defineComponent({
	name: 'SignB2eHandOutDeliveryField',
	components: {
		Checkbox,
		TextSm,
	},
	setup(): Object
	{
		return { CheckboxSize };
	},
	data(): { chatInputId: string, archiveInputId: string, labelId: string }
	{
		return {
			chatInputId: `sign-b2e-hand-out-delivery-chat-${Text.getRandom()}`,
			archiveInputId: `sign-b2e-hand-out-delivery-archive-${Text.getRandom()}`,
			labelId: `sign-b2e-hand-out-delivery-label-${Text.getRandom()}`,
		};
	},
	computed: {
		...mapWritableState(useHandOutStore, ['chatDelivery', 'archiveDelivery']),
	},
	template: `
		<div
			class="sign-b2e-hand-out-field"
			role="group"
			:aria-labelledby="labelId"
			data-testid="sign-b2e-hand-out-delivery"
		>
			<TextSm tag="div" :id="labelId" class="sign-b2e-hand-out-field__label">
				{{ loc('SIGN_B2E_HAND_OUT_DELIVERY_LABEL') }}
			</TextSm>
			<div class="sign-b2e-hand-out-delivery__option">
				<Checkbox
					v-model="chatDelivery"
					:id="chatInputId"
					:size="CheckboxSize.Md"
					data-testid="sign-b2e-hand-out-delivery-chat"
				/>
				<TextSm tag="label" :for="chatInputId" class="sign-b2e-hand-out-delivery__label">
					{{ loc('SIGN_B2E_HAND_OUT_DELIVERY_CHAT') }}
				</TextSm>
			</div>
			<div class="sign-b2e-hand-out-delivery__option">
				<Checkbox
					v-model="archiveDelivery"
					:id="archiveInputId"
					:size="CheckboxSize.Md"
					data-testid="sign-b2e-hand-out-delivery-archive"
				/>
				<TextSm tag="label" :for="archiveInputId" class="sign-b2e-hand-out-delivery__label">
					{{ loc('SIGN_B2E_HAND_OUT_DELIVERY_ARCHIVE') }}
				</TextSm>
			</div>
		</div>
	`,
});

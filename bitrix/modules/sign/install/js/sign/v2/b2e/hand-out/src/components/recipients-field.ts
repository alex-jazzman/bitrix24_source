import { type Item } from 'ui.entity-selector';
import { defineComponent } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { RECIPIENT_ENTITIES } from '../const';
import { type RecipientEntry, useHandOutStore } from '../store';
import { SelectorField, type SelectorFieldChip } from './selector-field';

const TEST_ID = 'sign-b2e-hand-out-recipients';
const SELECTOR_CONTEXT = 'sign_b2e_hand_out_recipients';

export const RecipientsField = defineComponent({
	name: 'SignB2eHandOutRecipientsField',
	components: {
		SelectorField,
	},
	setup(): Object
	{
		return { TEST_ID, SELECTOR_CONTEXT, RECIPIENT_ENTITIES };
	},
	computed: {
		...mapState(useHandOutStore, ['recipients', 'preselectedRecipients']),
		chips(): SelectorFieldChip[]
		{
			return this.recipients.map((recipient: RecipientEntry): SelectorFieldChip => ({
				key: `${recipient.entityType}:${recipient.entityId}`,
				text: recipient.title,
				itemId: [recipient.entityType, recipient.entityId],
			}));
		},
	},
	methods: {
		...mapActions(useHandOutStore, ['setRecipients']),
		handleChange(items: Item[]): void
		{
			this.setRecipients(items.map((item: Item): RecipientEntry => ({
				entityType: item.getEntityId(),
				entityId: item.getId(),
				title: item.getTitle(),
			})));
		},
	},
	template: `
		<SelectorField
			:test-id="TEST_ID"
			:selector-context="SELECTOR_CONTEXT"
			:entities="RECIPIENT_ENTITIES"
			:preselected="preselectedRecipients"
			:chips="chips"
			label-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_LABEL"
			selector-aria-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_SELECTOR_ARIA"
			select-aria-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_SELECT_ARIA"
			add-aria-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_ADD_ARIA"
			@change="handleChange"
		/>
	`,
});

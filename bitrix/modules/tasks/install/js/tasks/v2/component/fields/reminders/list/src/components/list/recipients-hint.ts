import { BIcon } from 'ui.icon-set.api.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { type ReminderRecipient } from 'tasks.v2.model.reminders';

import './recipients-hint.css';

export type RecipientView = {
	id: ReminderRecipient,
	icon: string,
	title: string,
	listTitle: string,
};

// @vue/component
export const RecipientsHint = defineComponent({
	name: 'TasksRemindersRecipientsHint',
	components: {
		BIcon,
	},
	props: {
		recipients: {
			type: Array as PropType<RecipientView[]>,
			required: true,
		},
	},
	template: `
		<div class="tasks-field-reminders-recipients-hint" data-testid="tasks-reminders-recipients-hint">
			<span
				v-for="recipient in recipients"
				:key="recipient.id"
				class="tasks-field-reminders-recipients-hint-row"
				:data-testid="'tasks-reminders-recipients-hint-row-' + recipient.id"
			>
				<BIcon :name="recipient.icon" aria-hidden="true"/>
				{{ recipient.listTitle }}
			</span>
		</div>
	`,
});

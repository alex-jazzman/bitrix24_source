import { BLine } from 'ui.system.skeleton.vue';
import { defineComponent } from 'ui.vue3';

// @vue/component
export const ListItemSkeleton = defineComponent({
	name: 'TasksRemindersListItemSkeleton',
	components: {
		BLine,
	},
	template: `
		<div
			class="tasks-field-reminders-row"
			role="row"
			aria-hidden="true"
			data-testid="tasks-reminders-list-item-skeleton"
		>
			<div class="tasks-field-reminders-column --via">
				<BLine :width="96" :height="20"/>
			</div>
			<div class="tasks-field-reminders-column --date">
				<BLine :width="200" :height="20"/>
			</div>
			<div class="tasks-field-reminders-column --recipients">
				<BLine :width="72" :height="20"/>
			</div>
		</div>
	`,
});

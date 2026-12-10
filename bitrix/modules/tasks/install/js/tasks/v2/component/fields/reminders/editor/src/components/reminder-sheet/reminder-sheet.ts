import { defineComponent, type PropType } from 'ui.vue3';

import { BottomSheet, type SheetBindProps } from 'tasks.v2.component.elements.bottom-sheet';
import { ReminderSheetContent } from './reminder-sheet-content';

type ReminderSheetData = {
	isSheetOpened: boolean,
};

// @vue/component
export const ReminderSheet = defineComponent({
	name: 'TaskReminderSheet',
	components: {
		BottomSheet,
		ReminderSheetContent,
	},
	props: {
		reminderId: {
			type: [Number, String],
			default: 0,
		},
		sheetBindProps: {
			type: Object as PropType<SheetBindProps>,
			required: true,
		},
	},
	emits: ['close'],
	data(): ReminderSheetData
	{
		return {
			isSheetOpened: false,
		};
	},
	template: `
		<BottomSheet
			:sheetBindProps
			customClass="tasks-bottom-sheet-reminder-content"
			:ariaLabel="loc(reminderId ? 'TASKS_V2_REMINDERS_UPDATE_SHEET' : 'TASKS_V2_REMINDERS_ADD_SHEET')"
			@close="$emit('close')"
			@opened="isSheetOpened = true"
		>
			<ReminderSheetContent
				:reminderId
				:isSheetOpened
				:close="() => $emit('close')"
			/>
		</BottomSheet>
	`,
});

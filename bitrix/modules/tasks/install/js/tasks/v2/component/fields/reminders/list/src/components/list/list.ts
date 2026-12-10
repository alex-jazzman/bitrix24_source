import { defineComponent, inject, type PropType } from 'ui.vue3';

import { LiveAnnouncer } from 'ui.a11y';

import { Core } from 'tasks.v2.core';
import { type SheetBindProps } from 'tasks.v2.component.elements.bottom-sheet';
import { Model } from 'tasks.v2.const';

import { ListHeader } from './list-header';
import { ListItem } from './list-item';
import { ListItemSkeleton } from './list-item-skeleton';

import './list.css';

type ListSetup = {
	taskId: number,
};

const deleteButtonSelector = '[data-testid="tasks-reminders-delete-btn"]';

// @vue/component
export const List = defineComponent({
	name: 'TasksRemindersList',
	components: {
		ListHeader,
		ListItem,
		ListItemSkeleton,
	},
	props: {
		numbers: {
			type: Number,
			required: true,
		},
		loading: {
			type: Boolean,
			required: true,
		},
		sheetBindProps: {
			type: Object as PropType<SheetBindProps>,
			required: true,
		},
	},
	setup(): ListSetup
	{
		return {
			taskId: inject<number>('taskId') as number,
		};
	},
	computed: {
		remindersIds(): number[]
		{
			return this.$store.getters[`${Model.Reminders}/getIds`](this.taskId, Core.getParams().currentUser.id);
		},
		skeletonNumbers(): number
		{
			return Math.min(this.numbers, 10);
		},
	},
	watch: {
		// Every mutation refills the whole task in the store, so only loading itself is a reliable
		// event here: the id list passes through zero and its length says nothing about what happened.
		loading(isLoading: boolean): void
		{
			if (!isLoading)
			{
				LiveAnnouncer.announce(this.loc('TASKS_V2_REMINDERS_LOADED_NOTICE'), 'polite');
			}
		},
	},
	methods: {
		// The removed row reports its own position and identity: by the time the deletion resolves,
		// the row is out of the document and the focus is off its disabled button, so neither can be
		// read here. Deleting a single occurrence keeps the series listed, and the list is sorted by
		// the next occurrence, so the same row lands on a position of its own.
		async handleItemRemoved(removedIndex: number, reminderId: number, hadFocus: boolean): Promise<void>
		{
			const keptIndex = this.remindersIds.indexOf(reminderId);
			const isRowKept = keptIndex !== -1;

			LiveAnnouncer.announce(
				this.loc(isRowKept
					? 'TASKS_V2_REMINDERS_OCCURRENCE_REMOVED_NOTICE'
					: 'TASKS_V2_REMINDERS_REMOVED_NOTICE'),
				'polite',
			);

			if (!hadFocus)
			{
				return;
			}

			await this.$nextTick();

			const buttons = this.getDeleteButtons();
			const targetIndex = isRowKept ? keptIndex : removedIndex;
			const nextButton = buttons[Math.min(targetIndex, buttons.length - 1)];

			(nextButton ?? this.$refs.table as HTMLElement).focus();
		},
		getDeleteButtons(): HTMLElement[]
		{
			const table = this.$refs.table as HTMLElement | undefined;

			return [...(table?.querySelectorAll(deleteButtonSelector) ?? [])] as HTMLElement[];
		},
	},
	template: `
		<div
			class="tasks-field-reminders-list"
			role="table"
			ref="table"
			tabindex="-1"
			:aria-label="loc('TASKS_V2_REMINDERS_TITLE_SHEET')"
			:aria-busy="String(loading)"
			data-testid="tasks-reminders-list"
		>
			<div class="tasks-field-reminders-list-header" role="rowgroup">
				<ListHeader/>
			</div>
			<div class="tasks-field-reminders-list-content" role="rowgroup">
				<template v-if="loading">
					<ListItemSkeleton v-for="key in skeletonNumbers" :key/>
				</template>
				<template v-else v-for="(reminderId, index) in remindersIds" :key="reminderId">
					<ListItem
						:reminderId
						:sheetBindProps
						:onRemoved="(hadFocus) => handleItemRemoved(index, reminderId, hadFocus)"
					/>
				</template>
			</div>
		</div>
	`,
});

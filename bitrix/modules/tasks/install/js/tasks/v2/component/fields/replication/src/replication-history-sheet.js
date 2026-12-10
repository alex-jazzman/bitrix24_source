import { Core } from 'tasks.v2.core';
import { BottomSheet } from 'tasks.v2.component.elements.bottom-sheet';

import { ReplicationSheetHeader } from './components/replication-sheet/header/replication-sheet-header';
import { ReplicationHistorySheetContent } from './components/replication-history-sheet/replication-history-sheet-content';
import { ReplicationHistoryGridContent } from './components/replication-history-sheet/replication-history-grid-content';

// @vue/component
export const ReplicationHistorySheets = {
	name: 'ReplicationHistorySheets',
	components: {
		BottomSheet,
		ReplicationSheetHeader,
		ReplicationHistorySheetContent,
		ReplicationHistoryGridContent,
	},
	props: {
		sheetBindProps: {
			type: Object,
			required: true,
		},
		initialRange: {
			/** @type {{ from: ?number, to: ?number }} */
			type: Object,
			default: null,
		},
	},
	emits: ['close', 'update'],
	computed: {
		// Agenda lives on the section controllers: with the section off they answer with an error,
		// so the sheet falls back to the server-side history grid it showed before the section.
		isAgendaAvailable(): boolean
		{
			return Boolean(Core.getParams().features?.isRegularTasksSectionEnabled);
		},
	},
	methods: {
		update(params: Partial<TaskReplicateParams>): void
		{
			this.$emit('update', params);
		},
	},
	template: `
		<BottomSheet
			v-if="isAgendaAvailable"
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_REPLICATION_HISTORY_SHEET')"
			:padding="0"
			:popupPadding="0"
			@close="$emit('close')"
		>
			<div class="tasks-field-replication-sheet">
				<ReplicationHistorySheetContent :initialRange @close="$emit('close')"/>
			</div>
		</BottomSheet>
		<BottomSheet
			v-else
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_REPLICATION_HISTORY_SHEET')"
			@close="$emit('close')"
		>
			<div class="tasks-field-replication-sheet">
				<ReplicationSheetHeader @close="$emit('close')"/>
				<ReplicationHistoryGridContent/>
			</div>
		</BottomSheet>
	`,
};

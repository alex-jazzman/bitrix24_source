import { ReplicationAgenda, AgendaScope, AgendaVariant, AgendaGrouping } from 'tasks.v2.component.replication-agenda';

import { idUtils } from 'tasks.v2.lib.id-utils';
import { timezone } from 'tasks.v2.lib.timezone';

/**
 * History bottom-sheet content of the replication field: mounts the agenda in drawer variant
 * instead of the server-side history grid.
 */
// @vue/component
export const ReplicationHistorySheetContent = {
	name: 'ReplicationHistorySheetContent',
	components: {
		ReplicationAgenda,
	},
	inject: {
		task: { default: null },
		taskId: {},
	},
	props: {
		// The period the sheet was opened with (a click on a period cell in the section).
		// From then on the range belongs to the sheet - the user drives it with the agenda controls.
		initialRange: {
			/** @type {{ from: ?number, to: ?number }} */
			type: Object,
			default: null,
		},
	},
	emits: ['close'],
	setup(): Object
	{
		return {
			AgendaScope,
			AgendaVariant,
			AgendaGrouping,
		};
	},
	data(): Object
	{
		return {
			range: {
				from: this.initialRange?.from ?? null,
				to: this.initialRange?.to ?? null,
			},
			statusFilter: 'all',
		};
	},
	computed: {
		templateId(): number
		{
			return idUtils.unbox(this.taskId)
				?? this.task?.replicateTemplate?.id
				?? this.task?.forkedByTemplate?.id;
		},
		// viewer timezone offset: unix + tzOffset = local time (sec).
		// Profile timezone, not the browser one: the agenda applies tzOffset to server timestamps, and a
		// browser in another timezone would show times that disagree with the card.
		tzOffset(): number
		{
			return Math.round(timezone.getTimezoneOffset(Date.now()) / 1000);
		},
	},
	methods: {
		handleOpenTask(taskId: number): void
		{
			BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({ taskId });
		},
	},
	template: `
		<div class="tasks-field-replication-sheet__history-agenda-container">
			<ReplicationAgenda
				v-model:range="range"
				v-model:statusFilter="statusFilter"
				:scope="AgendaScope.Template"
				:templateId="templateId"
				:variant="AgendaVariant.Drawer"
				:grouping="AgendaGrouping.Week"
				:tzOffset="tzOffset"
				showClose
				@open-task="handleOpenTask"
				@close="$emit('close')"
			/>
		</div>
	`,
};

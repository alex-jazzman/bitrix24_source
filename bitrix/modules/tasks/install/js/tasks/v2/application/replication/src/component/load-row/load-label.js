import { Loc } from 'main.core';

import { TextSm, TextXs } from 'ui.system.typography.vue';

/**
 * Label for the "Workload" row in the NAME column ("Regular task"): a header and a summary
 * "Sum: N task instances across all M templates". Mounted on the server anchor
 * `[data-replication-workload-label]`; the number strip is rendered separately in the
 * SCHEDULE column ({@see LoadRow}).
 */
// @vue/component
export const LoadLabel = {
	name: 'ReplicationLoadLabel',
	components: {
		TextSm,
		TextXs,
	},
	props: {
		store: {
			type: Object,
			required: true,
		},
		templateCount: {
			type: Number,
			default: 0,
		},
	},
	computed: {
		load(): Object
		{
			return this.store.state.load;
		},
		summaryText(): string
		{
			return Loc.getMessage('TASKS_V2_REPLICATION_LOAD_SUMMARY', {
				'#TOTAL#': this.load.grandTotal ?? 0,
				'#COUNT#': this.templateCount,
			});
		},
	},
	template: `
		<div class="tasks-replication-load-label">
			<TextSm accent>{{ loc('TASKS_V2_REPLICATION_LOAD_TITLE') }}</TextSm>
			<TextXs>{{ summaryText }}</TextXs>
		</div>
	`,
};

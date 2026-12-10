import { Text3Xs } from 'ui.system.typography.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { DeadlineField } from './deadline-field';

import './deadline-editor.css';

/**
 * The deadline of the task. The constructor is shown only while the deadline is on: the switch itself is
 * an ordinary field of the form, and turning it off leaves the task without a deadline at all (AC-032).
 */
// @vue/component
export const DeadlineEditor = {
	name: 'BizprocTaskNodeDeadlineEditor',
	components: {
		DeadlineField,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		deadline: {
			/** @type TaskNodeDeadline */
			type: Object,
			required: true,
		},
	},
	emits: ['update:deadline'],
	template: `
		<div class="bizproc-task-node-deadline" data-testid="bizproc-task-node-deadline">
			<BxText3Xs class="bizproc-task-node-deadline__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_DEADLINE_HINT') }}
			</BxText3Xs>
			<DeadlineField
				:deadline="deadline"
				required
				testId="bizproc-task-node-deadline"
				@update:deadline="$emit('update:deadline', $event)"
			/>
		</div>
	`,
};

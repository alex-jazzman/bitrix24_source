import { Text3Xs } from 'ui.system.typography.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { orderButtons } from '../../lib/buttons';
import { isContinueButtonMissing, isEmptyChainButtonMissing } from '../../lib/chain-rules';
import { type TaskNodeButton, type TaskNodeChainRules } from '../../types';

import './chain-editor.css';

type ComponentThis = {
	rules: TaskNodeChainRules,
	buttons: TaskNodeButton[],
	orderedButtons: TaskNodeButton[],
	isContinueMissing: boolean,
	isEmptyChainMissing: boolean,
	loc: (code: string, replacements?: Record<string, string>) => string,
	$emit: (event: string, rules: TaskNodeChainRules) => void,
};

/**
 * The two answers the sequential mode is driven by (C2). The continuing one hands the task to the next
 * step of the chain and closes the node by its own port once the chain is walked; every other answer
 * finishes the node at once. The second choice is the outcome of a chain that turned out to be empty:
 * without it the absence of a manager would read either as an approval or as a rejection. Both are
 * mandatory while the mode is on - the refusal belongs to the save, here an unfilled choice is only
 * shown as such.
 */
// @vue/component
export const ChainEditor = {
	name: 'BizprocTaskNodeChainEditor',
	components: {
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		rules: {
			/** @type TaskNodeChainRules */
			type: Object,
			required: true,
		},
		buttons: {
			/** @type TaskNodeButton[] */
			type: Array,
			required: true,
		},
	},
	emits: ['update:rules'],
	computed:
	{
		/** Both answers are chosen among the buttons in the order they are shown in the task. */
		orderedButtons(this: ComponentThis): TaskNodeButton[]
		{
			return orderButtons(this.buttons);
		},
		isContinueMissing(this: ComponentThis): boolean
		{
			return isContinueButtonMissing(this.rules, this.buttons);
		},
		isEmptyChainMissing(this: ComponentThis): boolean
		{
			return isEmptyChainButtonMissing(this.rules, this.buttons);
		},
	},
	methods:
	{
		/** A button the author has not named yet is still an answer: it says so instead of showing nothing. */
		buttonTitle(this: ComponentThis, button: TaskNodeButton): string
		{
			return button.title.trim() === ''
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_BUTTON_UNNAMED')
				: button.title
			;
		},
		onContinueChange(this: ComponentThis, buttonId: string): void
		{
			this.$emit('update:rules', { ...this.rules, continueButtonId: buttonId });
		},
		onEmptyChainChange(this: ComponentThis, buttonId: string): void
		{
			this.$emit('update:rules', { ...this.rules, emptyChainButtonId: buttonId });
		},
	},
	template: `
		<div class="bizproc-task-node-chain" data-testid="bizproc-task-node-chain">
			<div class="bizproc-task-node-chain__field">
				<BxText3Xs class="bizproc-task-node-chain__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE') }}
				</BxText3Xs>
				<select
					class="bizproc-task-node-control"
					:value="rules.continueButtonId"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE')"
					data-testid="bizproc-task-node-chain-continue"
					@change="onContinueChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_BUTTON_PLACEHOLDER') }}
					</option>
					<option v-for="button in orderedButtons" :key="button.id" :value="button.id">
						{{ buttonTitle(button) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isContinueMissing"
					class="bizproc-task-node-chain__hint --required"
					data-testid="bizproc-task-node-chain-continue-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE_REQUIRED') }}
				</BxText3Xs>
				<BxText3Xs class="bizproc-task-node-chain__hint">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_CONTINUE_HINT') }}
				</BxText3Xs>
			</div>

			<div class="bizproc-task-node-chain__field">
				<BxText3Xs class="bizproc-task-node-chain__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_EMPTY') }}
				</BxText3Xs>
				<select
					class="bizproc-task-node-control"
					:value="rules.emptyChainButtonId"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_EMPTY')"
					data-testid="bizproc-task-node-chain-empty"
					@change="onEmptyChainChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_BUTTON_PLACEHOLDER') }}
					</option>
					<option v-for="button in orderedButtons" :key="button.id" :value="button.id">
						{{ buttonTitle(button) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isEmptyChainMissing"
					class="bizproc-task-node-chain__hint --required"
					data-testid="bizproc-task-node-chain-empty-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_CHAIN_EMPTY_REQUIRED') }}
				</BxText3Xs>
			</div>
		</div>
	`,
};

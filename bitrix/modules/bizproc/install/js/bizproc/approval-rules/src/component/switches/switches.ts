import { Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { Switcher } from 'ui.vue3.components.switcher';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import './switches.css';

/**
 * The two personal switches of the employee, side by side. They are independent: the automation is
 * about who closes the approval tasks, the notifications - about whether the employee hears of the
 * decisions the automation took, including the decisions of a set their head handed them. Turning the
 * automation off leaves the rules and the notification switch as they were.
 */
export const Switches = defineComponent({
	name: 'BizprocApprovalRulesSwitches',
	components: {
		Switcher,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		enabled: {
			type: Boolean,
			required: true,
		},
		notify: {
			type: Boolean,
			required: true,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		/** the automation switch is being written: it waits for the answer before it moves again */
		enabledBusy: {
			type: Boolean,
			default: false,
		},
		notifyBusy: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update:enabled', 'update:notify'],
	computed: {
		isAutomationLocked(): boolean
		{
			return this.readOnly || this.enabledBusy;
		},
		isNotifyLocked(): boolean
		{
			return this.readOnly || this.notifyBusy;
		},
	},
	methods: {
		onAutomation(value: boolean): void
		{
			if (!this.isAutomationLocked && value !== this.enabled)
			{
				this.$emit('update:enabled', value);
			}
		},
		onNotify(value: boolean): void
		{
			if (!this.isNotifyLocked && value !== this.notify)
			{
				this.$emit('update:notify', value);
			}
		},
	},
	template: `
		<div class="bizproc-approval-rules-switches" data-testid="bizproc-approval-rules-switches">
			<div class="bizproc-approval-rules-switches__row">
				<Switcher
					:isChecked="enabled"
					:isDisabled="isAutomationLocked"
					:options="{ size: 'small' }"
					data-testid="bizproc-approval-rules-switch-automation"
					@check="onAutomation(true)"
					@uncheck="onAutomation(false)"
				/>
				<div class="bizproc-approval-rules-switches__text">
					<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_AUTOMATION') }}</BxTextSm>
					<BxText3Xs class="bizproc-approval-rules-switches__hint">
						{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_AUTOMATION_HINT') }}
					</BxText3Xs>
				</div>
			</div>

			<div class="bizproc-approval-rules-switches__row">
				<Switcher
					:isChecked="notify"
					:isDisabled="isNotifyLocked"
					:options="{ size: 'small' }"
					data-testid="bizproc-approval-rules-switch-notify"
					@check="onNotify(true)"
					@uncheck="onNotify(false)"
				/>
				<div class="bizproc-approval-rules-switches__text">
					<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_NOTIFY') }}</BxTextSm>
					<BxText3Xs class="bizproc-approval-rules-switches__hint">
						{{ loc('BIZPROC_APPROVAL_RULES_SWITCH_NOTIFY_HINT') }}
					</BxText3Xs>
				</div>
			</div>
		</div>
	`,
});

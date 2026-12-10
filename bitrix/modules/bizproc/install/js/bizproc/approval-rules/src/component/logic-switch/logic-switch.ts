import { Text3Xs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LOGIC, LOGIC_PHRASES } from '../../const/approval';
import { type Logic } from '../../const/types';

import './logic-switch.css';

/**
 * «И» or «ИЛИ», and nothing else. The switch is used twice and means different things: over the
 * conditions of a group it joins the conditions, over the groups of a rule it joins the groups. The
 * caption says which, so the two are never read as one.
 */
export const LogicSwitch = defineComponent({
	name: 'BizprocApprovalRulesLogicSwitch',
	components: {
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		logic: {
			type: String,
			required: true,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		caption: {
			type: String,
			default: '',
		},
		testId: {
			type: String,
			default: 'bizproc-approval-rules-logic',
		},
	},
	emits: ['update:logic'],
	setup(): Object
	{
		return { LOGIC };
	},
	methods:
	{
		logicTitle(logic: Logic): string
		{
			return this.loc(LOGIC_PHRASES[logic]);
		},
		onSelect(logic: Logic): void
		{
			if (!this.readOnly && logic !== this.logic)
			{
				this.$emit('update:logic', logic);
			}
		},
	},
	template: `
		<div class="bizproc-approval-rules-logic" :data-testid="testId">
			<BxText3Xs v-if="caption" class="bizproc-approval-rules-logic__caption">{{ caption }}</BxText3Xs>
			<div class="bizproc-approval-rules-logic__options" role="group" :aria-label="caption">
				<button
					v-for="option in LOGIC"
					:key="option"
					type="button"
					class="bizproc-approval-rules-logic__option"
					:class="{ '--selected': option === logic }"
					:aria-pressed="option === logic"
					:disabled="readOnly"
					:data-testid="testId + '-' + option"
					@click="onSelect(option)"
				>
					<BxText3Xs tag="span">{{ logicTitle(option) }}</BxText3Xs>
				</button>
			</div>
		</div>
	`,
});

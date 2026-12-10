import { Label } from 'ui.system.label.vue';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { type Rule, type RuleSet } from '../../const/types';
import { resolveUserNames } from '../../lib/user-name/user-name';
import { RuleList } from '../rule-list/rule-list';

import './assigned-sets.css';

/**
 * The sets the heads of the employee handed them. The employee reads them and changes nothing: the
 * rules are the rules of the head. Each set says who handed it out, and the whole block says in what
 * order the sets are parsed - the personal rules of the employee are asked first, and a rule of
 * theirs with the outcome «leave it to me» ends the parsing before any head is reached.
 */
export const AssignedSets = defineComponent({
	name: 'BizprocApprovalRulesAssignedSets',
	components: {
		RuleList,
		UiLabel: Label,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		sets: {
			type: Array as PropType<RuleSet[]>,
			required: true,
		},
	},
	setup(): Object
	{
		return { LabelSize, LabelStyle };
	},
	data(): { names: Record<number, string> }
	{
		return {
			names: {},
		};
	},
	computed:
	{
		hasSets(): boolean
		{
			return this.sets.length > 0;
		},
	},
	watch: {
		sets(): void
		{
			void this.loadNames();
		},
	},
	async created(): Promise<void>
	{
		await this.loadNames();
	},
	methods:
	{
		/** The sets arrive with the id of the head who handed them out, and a name is what is shown. */
		async loadNames(): Promise<void>
		{
			const resolved = await resolveUserNames(
				this.sets
					.map((set: RuleSet) => set.assignedBy ?? 0)
					.filter((userId: number) => userId > 0),
			);
			const names: Record<number, string> = {};

			resolved.forEach((name: string, userId: number) => {
				names[userId] = name;
			});

			this.names = names;
		},
		setTitle(set: RuleSet): string
		{
			const name = set.assignedBy === null ? '' : (this.names[set.assignedBy] ?? '');

			return name === ''
				? this.loc('BIZPROC_APPROVAL_RULES_ASSIGNED_TITLE')
				: this.loc('BIZPROC_APPROVAL_RULES_ASSIGNED_BY', { '#NAME#': name })
			;
		},
		/** A set of a head is read and nothing else, so the list of its rules gets no controls at all. */
		listProps(set: RuleSet): { rules: Rule[], readOnly: boolean }
		{
			return { rules: set.rules, readOnly: true };
		},
	},
	template: `
		<div
			v-if="hasSets"
			class="bizproc-approval-rules-assigned"
			data-testid="bizproc-approval-rules-assigned-sets"
		>
			<BxText3Xs class="bizproc-approval-rules-assigned__order">
				{{ loc('BIZPROC_APPROVAL_RULES_ASSIGNED_ORDER_HINT') }}
			</BxText3Xs>

			<div
				v-for="set in sets"
				:key="set.id"
				class="bizproc-approval-rules-assigned__set"
				:data-testid="'bizproc-approval-rules-assigned-set-' + set.id"
			>
				<div class="bizproc-approval-rules-assigned__header">
					<BxTextSm>{{ setTitle(set) }}</BxTextSm>
					<UiLabel
						v-if="!set.isActive"
						:value="loc('BIZPROC_APPROVAL_RULES_ASSIGNED_OFF')"
						:style="LabelStyle.TINTED_NO_ACCENT"
						:size="LabelSize.XS"
					/>
				</div>

				<RuleList v-bind="listProps(set)"/>
			</div>
		</div>
	`,
});

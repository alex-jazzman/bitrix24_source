import { Dom } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Draggable } from 'ui.draganddrop.draggable';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { HeadlineXs, Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { Switcher } from 'ui.vue3.components.switcher';
import { hint } from 'ui.vue3.directives.hint';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { LIMIT, OUTCOME, OUTCOMES, OUTCOME_PHRASES } from '../../const/approval';
import {
	type ConditionGroup,
	type DocumentField,
	type Logic,
	type Outcome,
	type Rule,
	type ValidationError,
} from '../../const/types';
import {
	addGroup,
	hasAiCondition,
	moveGroup,
	orderGroups,
	removeGroup,
	reorderGroups,
	replaceGroup,
} from '../../lib/condition/condition';
import { createGroup } from '../../lib/rule-order/rule-order';
import { ConditionGroupEditor } from '../condition-group/condition-group';
import { LogicSwitch } from '../logic-switch/logic-switch';
import { SelectField, type SelectOption } from '../select-field/select-field';

import './rule-editor.css';

const HINT_MAX_WIDTH = 320;
const GROUP_SELECTOR = '.bizproc-approval-rules-group';
const DRAG_HANDLE_SELECTOR = '.bizproc-approval-rules-group__drag-handle';
// The default of the library: the options of `Draggable` ask for it explicitly.
const DRAG_TRANSITION_DURATION = 150;
// Own mark of the group a drop would land on: the class the library sets is internal to it.
const GROUP_OVER_CLASS = '--over';

/** The group the drag entered or left, as `ui.draganddrop.draggable` names it in its events. */
type DragGroupEvent = BaseEvent<{ enter?: HTMLElement, out?: HTMLElement }>;

/**
 * One rule: what the automation does with the task and under which conditions. Three things the rule
 * decides are the employee's to understand here rather than from the documentation.
 *
 * The outcome «оставить вручную» is a decision, not an absence of one: the rule that gives it stops
 * the parsing, and the sets the heads handed are not asked at all.
 *
 * The logic of the rule joins its groups; the logic inside a group joins the conditions of that
 * group. Two switches, two captions - they are never the same switch.
 *
 * A rule that asks the model may end up without a verdict, and then it gives no outcome whatever its
 * logic says; the parsing goes on to the next rule, and the task may well be left to the employee.
 */
export const RuleEditor = defineComponent({
	name: 'BizprocApprovalRulesRuleEditor',
	components: {
		Alert,
		BIcon,
		ConditionGroupEditor,
		LogicSwitch,
		SelectField,
		Switcher,
		UiButton,
		BxHeadlineXs: HeadlineXs,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	directives: { hint },
	mixins: [locMixin],
	props: {
		rule: {
			type: Object as PropType<Rule>,
			required: true,
		},
		/** the fields of the document type the editor was opened for; empty when no type is known */
		fields: {
			type: Array as PropType<DocumentField[]>,
			default: () => [],
		},
		/** signed document type the rule may be bound to; null leaves the rule for every type */
		documentType: {
			type: String,
			default: null,
		},
		aiAvailable: {
			type: Boolean,
			default: false,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		errors: {
			type: Array as PropType<ValidationError[]>,
			default: () => [],
		},
	},
	emits: ['update:rule', 'back'],
	setup(): Object
	{
		return { AirButtonStyle, AlertDesign, ButtonSize, Outline };
	},
	data(): { pendingOutcome: Outcome | null, dragList: Draggable | null, overGroup: HTMLElement | null }
	{
		// «Отклонить» is irreversible for the employee it acts for, so it waits for a confirmation
		return { pendingOutcome: null, dragList: null, overGroup: null };
	},
	computed:
	{
		orderedGroups(): ConditionGroup[]
		{
			return orderGroups(this.rule.groups);
		},
		canEdit(): boolean
		{
			return !this.readOnly;
		},
		canAddGroup(): boolean
		{
			return this.canEdit && this.rule.groups.length < LIMIT.GROUPS;
		},
		outcomeOptions(): SelectOption[]
		{
			return OUTCOMES.map((outcome: Outcome) => ({
				id: outcome,
				title: this.loc(OUTCOME_PHRASES[outcome]),
			}));
		},
		isTerminalOutcome(): boolean
		{
			return this.rule.outcome === OUTCOME.MANUAL;
		},
		/** The outcome that stops the parsing says so where it is chosen. */
		outcomeHint(): string
		{
			return this.rule.outcome === OUTCOME.MANUAL ? 'BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL_HINT' : '';
		},
		isRejectPending(): boolean
		{
			return this.pendingOutcome === OUTCOME.REJECT;
		},
		/** The logic of the rule joins groups: with a single group there is nothing to join. */
		showsRuleLogic(): boolean
		{
			return this.rule.groups.length > 1;
		},
		canBind(): boolean
		{
			return this.documentType !== null;
		},
		isBound(): boolean
		{
			return this.rule.documentType !== null;
		},
		/**
		 * The fields a condition is written from. A rule bound to the document type the editor stands on
		 * takes the fields of that type - the very list the server checks it against; a rule left for
		 * every type compares a field by its identifier, and the editor has no list to offer for all
		 * types at once. A rule bound to another type is offered none either: the fields of the type it
		 * belongs to are not the ones shown, and the ones shown are not its own.
		 */
		availableFields(): DocumentField[]
		{
			return this.rule.documentType === this.documentType ? this.fields : [];
		},
		aiHint(): string
		{
			return hasAiCondition(this.rule) ? 'BIZPROC_APPROVAL_RULES_AI_NO_VERDICT_HINT' : '';
		},
		ruleError(): string
		{
			return this.errors.find((error: ValidationError) => error.groupIndex === null)?.message ?? '';
		},
		addHintOptions(): Record<string, unknown> | null
		{
			return this.canAddGroup
				? null
				: {
					text: this.loc('BIZPROC_APPROVAL_RULES_GROUP_LIMIT_HINT', {
						'#LIMIT#': String(LIMIT.GROUPS),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
	},
	/**
	 * The groups are dragged by the shared library of the platform, the same way the rules of the list
	 * are: a drag starts on the handle only, and a rule that is only read is never dragged at all.
	 */
	mounted(): void
	{
		const container = this.$refs.groups as HTMLElement | undefined;
		if (!container || !this.canEdit)
		{
			return;
		}

		const dragList = new Draggable({
			container,
			draggable: GROUP_SELECTOR,
			dragElement: DRAG_HANDLE_SELECTOR,
			type: Draggable.MOVE,
			// a group leaves the rule by the delete action only, never by a drop
			dropzone: [],
			transitionDuration: DRAG_TRANSITION_DURATION,
		});

		dragList.subscribe('enter', this.onDragEnter);
		dragList.subscribe('out', this.onDragOut);
		dragList.subscribe('end', this.onDragEnd);

		// the library keeps private fields, and a reactive proxy would cut them off
		this.dragList = markRaw(dragList);
	},
	beforeUnmount(): void
	{
		this.dragList?.destroy();
		this.dragList = null;
		this.overGroup = null;
	},
	methods:
	{
		change(rule: Rule): void
		{
			this.$emit('update:rule', rule);
		},
		/**
		 * «Отклонить» asks first: the decision is taken for the employee and cannot be taken back,
		 * while the other two either leave the task where it is or approve what was going to be
		 * approved by hand anyway.
		 */
		onOutcomeChange(outcome: Outcome): void
		{
			if (!this.canEdit || outcome === this.rule.outcome)
			{
				return;
			}

			if (outcome === OUTCOME.REJECT)
			{
				this.pendingOutcome = outcome;

				return;
			}

			this.applyOutcome(outcome);
		},
		confirmOutcome(): void
		{
			const outcome = this.pendingOutcome;
			this.pendingOutcome = null;
			if (outcome !== null)
			{
				this.applyOutcome(outcome);
			}
		},
		cancelOutcome(): void
		{
			this.pendingOutcome = null;
		},
		applyOutcome(outcome: Outcome): void
		{
			this.change({ ...this.rule, outcome });
		},
		onLogicChange(logic: Logic): void
		{
			if (this.canEdit)
			{
				this.change({ ...this.rule, logic });
			}
		},
		/**
		 * The rule is bound to the document type the editor was opened for, or to none at all: the
		 * fields of another type the employee has not been shown are not offered and not accepted.
		 */
		onBindChange(bound: boolean): void
		{
			if (this.canEdit)
			{
				this.change({ ...this.rule, documentType: bound ? this.documentType : null });
			}
		},
		onGroupChange(group: ConditionGroup): void
		{
			this.change({ ...this.rule, groups: replaceGroup(this.rule.groups, group) });
		},
		onGroupRemove(clientId: string): void
		{
			if (this.canEdit)
			{
				this.change({ ...this.rule, groups: removeGroup(this.rule.groups, clientId) });
			}
		},
		onAddGroup(): void
		{
			if (this.canAddGroup)
			{
				this.change({ ...this.rule, groups: addGroup(this.rule.groups, createGroup()) });
			}
		},
		onMoveGroup(clientId: string, offset: number): void
		{
			const moved = moveGroup(this.rule.groups, clientId, offset);
			if (this.canEdit && moved !== this.rule.groups)
			{
				this.change({ ...this.rule, groups: moved });
			}
		},
		errorsOfGroup(groupIndex: number): ValidationError[]
		{
			return this.errors.filter((error: ValidationError) => error.groupIndex === groupIndex);
		},
		/** The order of the groups on the screen, the drag of the library included. */
		groupOrder(): string[]
		{
			const container = this.$refs.groups as HTMLElement | undefined;

			return container
				? [...container.children]
					.map((node) => (node as HTMLElement).dataset.groupId)
					.filter((clientId): clientId is string => Boolean(clientId))
				: []
			;
		},
		onDragEnter(event: DragGroupEvent): void
		{
			const group = event.getData()?.enter ?? null;
			if (group !== null)
			{
				Dom.addClass(group, GROUP_OVER_CLASS);
				this.overGroup = group;
			}
		},
		onDragOut(event: DragGroupEvent): void
		{
			const group = event.getData()?.out ?? null;
			if (group !== null)
			{
				Dom.removeClass(group, GROUP_OVER_CLASS);
			}

			if (this.overGroup === group)
			{
				this.overGroup = null;
			}
		},
		/**
		 * The library has already left the groups in the order they were dropped in, so the order of
		 * the DOM is the order the employee sees - and it becomes the order of the groups.
		 */
		onDragEnd(): void
		{
			// a drop leaves no `out` for the group it landed on, so the mark of the editor goes here
			if (this.overGroup)
			{
				Dom.removeClass(this.overGroup, GROUP_OVER_CLASS);
				this.overGroup = null;
			}

			const reordered = reorderGroups(this.rule.groups, this.groupOrder());
			if (reordered !== this.rule.groups)
			{
				this.change({ ...this.rule, groups: reordered });
			}
		},
		back(): void
		{
			this.$emit('back');
		},
	},
	template: `
		<div class="bizproc-approval-rules-editor" data-testid="bizproc-approval-rules-editor">
			<div class="bizproc-approval-rules-editor__header">
				<button
					type="button"
					class="bizproc-approval-rules-editor__back"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_RULE_BACK')"
					data-testid="bizproc-approval-rules-editor-back"
					@click="back"
				>
					<BIcon :name="Outline.CHEVRON_LEFT_L" :size="20" aria-hidden="true"/>
				</button>
				<BxHeadlineXs>{{ loc('BIZPROC_APPROVAL_RULES_RULE_TITLE') }}</BxHeadlineXs>
			</div>

			<div class="bizproc-approval-rules-editor__outcome">
				<SelectField
					:modelValue="rule.outcome"
					:options="outcomeOptions"
					:label="loc('BIZPROC_APPROVAL_RULES_RULE_OUTCOME')"
					:disabled="readOnly"
					testId="bizproc-approval-rules-outcome"
					@update:modelValue="onOutcomeChange"
				/>
				<BxText3Xs
					v-if="outcomeHint"
					class="bizproc-approval-rules-editor__hint"
					:class="{ '--terminal': isTerminalOutcome }"
					data-testid="bizproc-approval-rules-outcome-hint"
				>
					{{ loc(outcomeHint) }}
				</BxText3Xs>
			</div>

			<Alert
				v-if="isRejectPending"
				:design="AlertDesign.tintedAlert"
				data-testid="bizproc-approval-rules-reject-confirm"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_OUTCOME_REJECT_CONFIRM') }}
				<div class="bizproc-approval-rules-editor__confirm-actions">
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_OUTCOME_REJECT_CONFIRM_YES')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.FILLED_ALERT"
						data-testid="bizproc-approval-rules-reject-confirm-yes"
						@click="confirmOutcome"
					/>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_CANCEL')"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-reject-confirm-no"
						@click="cancelOutcome"
					/>
				</div>
			</Alert>

			<div v-if="canBind" class="bizproc-approval-rules-editor__binding">
				<Switcher
					:isChecked="isBound"
					:isDisabled="readOnly"
					:options="{ size: 'small' }"
					data-testid="bizproc-approval-rules-binding"
					@check="onBindChange(true)"
					@uncheck="onBindChange(false)"
				/>
				<div class="bizproc-approval-rules-editor__binding-text">
					<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_RULE_BINDING') }}</BxTextSm>
					<BxText3Xs class="bizproc-approval-rules-editor__hint">
						{{ loc('BIZPROC_APPROVAL_RULES_RULE_BINDING_HINT') }}
					</BxText3Xs>
				</div>
			</div>

			<LogicSwitch
				v-if="showsRuleLogic"
				:logic="rule.logic"
				:readOnly="readOnly"
				:caption="loc('BIZPROC_APPROVAL_RULES_RULE_LOGIC')"
				testId="bizproc-approval-rules-rule-logic"
				@update:logic="onLogicChange"
			/>

			<div ref="groups" class="bizproc-approval-rules-editor__groups">
				<ConditionGroupEditor
					v-for="(group, groupIndex) in orderedGroups"
					:key="group.clientId"
					:group="group"
					:fields="availableFields"
					:aiAvailable="aiAvailable"
					:readOnly="readOnly"
					:errors="errorsOfGroup(groupIndex)"
					:index="groupIndex"
					:total="orderedGroups.length"
					@update:group="onGroupChange"
					@remove="onGroupRemove"
					@move="onMoveGroup"
				/>
			</div>

			<div v-if="canEdit && orderedGroups.length > 1" class="bizproc-approval-rules-editor__group-order">
				<BxText3Xs class="bizproc-approval-rules-editor__hint">
					{{ loc('BIZPROC_APPROVAL_RULES_GROUP_ORDER_HINT') }}
				</BxText3Xs>
			</div>

			<BxText3Xs
				v-if="ruleError"
				class="bizproc-approval-rules-editor__error"
				data-testid="bizproc-approval-rules-rule-error"
			>
				{{ ruleError }}
			</BxText3Xs>

			<Alert
				v-if="aiHint"
				:design="AlertDesign.tinted"
				data-testid="bizproc-approval-rules-ai-rule-hint"
			>
				{{ loc(aiHint) }}
			</Alert>

			<button
				v-if="canEdit"
				v-hint="addHintOptions"
				type="button"
				class="bizproc-approval-rules-editor__add"
				:class="{ '--disabled': !canAddGroup }"
				:aria-disabled="!canAddGroup"
				data-testid="bizproc-approval-rules-group-add"
				@click="onAddGroup"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<BxTextSm tag="span">{{ loc('BIZPROC_APPROVAL_RULES_GROUP_ADD') }}</BxTextSm>
			</button>
		</div>
	`,
});

// Root component mounted into the `crm-duplicate-search-rule-root` slider. Owns the
// rule being built and everything that reads or feeds it: the field list, the condition rows, the
// hints, the template bar and the start button. Talks to the host (`application/duplicate-search`)
// through two events only — `runStarted` (close the slider, mount the progress panel) and
// `restricted` (gate the whole tool) — everything else is handled locally.
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Switcher } from 'ui.vue3.components.switcher';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import {
	addCondition, canAddCondition, createEmptyRule, exceedsConditionLimit, MAX_RULE_CONDITIONS,
	pickDefaultStrictness, removeCondition, removeConditionAtIndex, setJoiner, setStrictness,
} from '../../model/rule/rule';
import { groupByFlag } from '../../lib/group-by-flag/group-by-flag';
import { loadRuleEditorData, resetRule } from '../../feature/load-fields/load-fields';
import { inspectRule, type RuleHint } from '../../feature/inspect-rule/inspect-rule';
import { startRun } from '../../feature/start-run/start-run';
import { loadExclusionCount } from '../../feature/load-exclusion-count/load-exclusion-count';
import { ConditionRow } from '../condition-row/condition-row';
import { FieldPicker } from '../field-picker/field-picker';
import { RuleHints } from '../rule-hints/rule-hints';
import { TemplateBar } from '../template-bar/template-bar';
import { type StrictnessValue } from '../../const/strictness';
import { type RuleCondition, type RuleField, type RunSnapshot, type SearchRule, type Template } from '../../types';
import './rule-editor.css';

/**
 * The heading of one set of AND-joined conditions — see `conditionSets` below. Three wordings, and
 * the count is what picks between them: "оба" is only true of a pair, and reading it over three
 * conditions would understate what the set demands. Exported (not just a component method) so the
 * wording rule can be unit-tested without mounting Vue.
 */
export function setHeadLangKey(conditionCount: number): string
{
	if (conditionCount === 1)
	{
		return 'CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_ONE';
	}

	if (conditionCount === 2)
	{
		return 'CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_TWO';
	}

	return 'CRM_DUPLICATE_SEARCH_RULE_SET_HEAD_MANY';
}

type FieldsStatus = 'loading' | 'error' | 'ready';

type ConditionRowViewModel = {
	condition: RuleCondition,
	index: number,
	field: RuleField | null,
	isMissing: boolean,
	hints: RuleHint[],
	canSplit: boolean,
	canMerge: boolean,
};

type RuleEditorData = {
	rule: SearchRule,
	fieldsStatus: FieldsStatus,
	fields: RuleField[],
	fieldsErrorMessage: string,
	templates: Template[],
	missingFieldIds: string[],
	isStarting: boolean,
	isResetting: boolean,
	autoMerge: boolean,
	startErrorMessage: string,
	exclusionCount: number | null,
	exclusionCountGeneration: number,
	isNewSetPending: boolean,
};

export const RuleEditor = defineComponent({
	name: 'CrmDuplicateSearchRuleEditor',

	components: {
		Alert,
		UiButton,
		Switcher,
		TextSm,
		TextXs,
		FieldPicker,
		ConditionRow,
		RuleHints,
		TemplateBar,
	},

	props: {
		entityTypeId: {
			type: Number,
			required: true,
		},
		gridId: {
			type: String,
			required: true,
		},
		entityIds: {
			type: Array as PropType<number[] | null>,
			default: null,
		},
	},

	emits: ['runStarted', 'restricted', 'onboardingReady', 'openExclusions'],

	setup()
	{
		return {
			startButtonStyle: AirButtonStyle.FILLED,
			startButtonSize: ButtonSize.MEDIUM,
			addSetButtonStyle: AirButtonStyle.OUTLINE_ACCENT_1,
			cancelButtonStyle: AirButtonStyle.PLAIN_ACCENT,
			maxRuleConditions: MAX_RULE_CONDITIONS,
			setButtonSize: ButtonSize.SMALL,
			errorAlertDesign: AlertDesign.tintedAlert,
		};
	},

	data(): RuleEditorData
	{
		return {
			rule: createEmptyRule(),
			fieldsStatus: 'loading',
			fields: [],
			fieldsErrorMessage: '',
			templates: [],
			missingFieldIds: [],
			isStarting: false,
			isResetting: false,
			autoMerge: false,
			startErrorMessage: '',
			exclusionCount: null,
			exclusionCountGeneration: 0,
			isNewSetPending: false,
		};
	},

	computed: {
		selectedFieldIds(): string[]
		{
			return this.rule.map((condition: RuleCondition): string => condition.fieldId);
		},

		fieldById(): Map<string, RuleField>
		{
			return new Map(this.fields.map((field: RuleField): [string, RuleField] => [field.id, field]));
		},

		hints(): RuleHint[]
		{
			return inspectRule(this.rule, this.fields);
		},

		globalHints(): RuleHint[]
		{
			return this.hints.filter((hint: RuleHint): boolean => hint.type === 'emptyField');
		},

		rows(): ConditionRowViewModel[]
		{
			return this.rule.map((condition: RuleCondition, index: number): ConditionRowViewModel => ({
				condition,
				index,
				field: this.fieldById.get(condition.fieldId) ?? null,
				isMissing: !this.fieldById.has(condition.fieldId) || this.missingFieldIds.includes(condition.fieldId),
				hints: this.hints.filter((hint: RuleHint): boolean => 'fieldId' in hint && hint.fieldId === condition.fieldId),
				// The very first condition heads the rule itself: it has no set in front of it to leave
				// or to rejoin, so it offers neither move.
				canSplit: index > 0 && !condition.isOrJoined,
				canMerge: condition.isOrJoined,
			}));
		},

		/**
		 * Rows split into their AND-joined sets — a new set starts at every row whose own condition
		 * is OR-joined to what came before it. With zero or one condition this is a single (possibly
		 * empty) set, so the template's set markup degrades to the plain list it always was.
		 */
		conditionSets(): ConditionRowViewModel[][]
		{
			return groupByFlag(this.rows, (row: ConditionRowViewModel): boolean => row.condition.isOrJoined);
		},

		/** A single condition has nothing to group — a frame and a heading would explain a choice the user never made. */
		showSets(): boolean
		{
			return this.rule.length > 1;
		},

		/** The lead-in and the set numbers both exist to tell sets apart; over a lone set they name nothing. */
		hasSeveralSets(): boolean
		{
			return this.conditionSets.length > 1;
		},

		canStart(): boolean
		{
			return this.fieldsStatus === 'ready'
				&& this.fields.length > 0
				&& this.rule.length > 0
				&& !exceedsConditionLimit(this.rule)
				&& !this.isStarting
				&& !this.isResetting
				&& this.rows.every((row: ConditionRowViewModel): boolean => !row.isMissing)
			;
		},

		canAddCondition(): boolean
		{
			return canAddCondition(this.rule);
		},

		exceedsConditionLimit(): boolean
		{
			return exceedsConditionLimit(this.rule);
		},

		canResetRule(): boolean
		{
			return this.fieldsStatus === 'ready'
				&& this.rows.some((row: ConditionRowViewModel): boolean => row.isMissing)
				&& !this.isResetting
			;
		},
	},

	mounted(): void
	{
		void this.loadData();
		void this.refreshExclusionCount();
	},

	methods: {
		setHeadLangKey,

		async refreshExclusionCount(): Promise<void>
		{
			this.exclusionCountGeneration++;
			const generation = this.exclusionCountGeneration;
			const result = await loadExclusionCount(this.entityTypeId);
			if (generation === this.exclusionCountGeneration)
			{
				this.exclusionCount = result.type === 'success' ? result.count : null;
			}
		},

		openExclusions(): void
		{
			this.$emit('openExclusions', (): void => {
				void this.refreshExclusionCount();
			});
		},

		async loadData(): Promise<void>
		{
			this.fieldsStatus = 'loading';
			this.fieldsErrorMessage = '';

			const result = await loadRuleEditorData(this.entityTypeId);

			if (result.status === 'success')
			{
				this.fields = result.fields;
				this.templates = result.templates;
				this.applyOpeningRule(result.rule);
				this.fieldsStatus = 'ready';
				await this.$nextTick();
				this.$emit('onboardingReady');

				return;
			}

			if (result.view.branch === 'restricted')
			{
				this.$emit('restricted', result.view.message);

				return;
			}

			this.fieldsStatus = 'error';
			this.fieldsErrorMessage = result.view.message;
		},

		/**
		 * The rule the server hands back with the fields — the user's own saved rule, else the
		 * type's starter rule, else nothing. Only ever fills an empty editor: `loadData()` is
		 * reachable a second time through the field list's "Повторить" (error branch only,
		 * `field-picker`), and a suggestion has no business overwriting conditions the user put
		 * there themselves.
		 */
		applyOpeningRule(rule: SearchRule): void
		{
			if (this.rule.length > 0)
			{
				return;
			}

			this.rule = rule;
		},

		handleToggleField(field: RuleField): void
		{
			if (this.selectedFieldIds.includes(field.id))
			{
				this.rule = removeCondition(this.rule, field.id);
				this.missingFieldIds = this.missingFieldIds.filter((id: string): boolean => id !== field.id);

				return;
			}

			if (!this.canAddCondition)
			{
				return;
			}
			this.missingFieldIds = this.missingFieldIds.filter((id: string): boolean => id !== field.id);

			const withField = addCondition(this.rule, field.id, pickDefaultStrictness(field.allowedStrictness));

			// "Добавить набор" cannot create the set on its own — a set is its conditions, and an empty one
			// has nowhere to live in the rule. It arms this flag instead, and the next field opens the set.
			this.rule = this.isNewSetPending
				? setJoiner(withField, withField.length - 1, true)
				: withField
			;
			this.isNewSetPending = false;
		},

		handleAddSet(): void
		{
			if (this.canAddCondition)
			{
				this.isNewSetPending = true;
			}
		},

		handleCancelNewSet(): void
		{
			this.isNewSetPending = false;
		},

		handleSplitToNewSet(fieldId: string): void
		{
			this.rule = setJoiner(this.rule, this.indexOfCondition(fieldId), true);
		},

		handleMergeIntoPreviousSet(fieldId: string): void
		{
			this.rule = setJoiner(this.rule, this.indexOfCondition(fieldId), false);
		},

		handleRemoveCondition(index: number): void
		{
			const fieldId = this.rule[index]?.fieldId;
			this.rule = removeConditionAtIndex(this.rule, index);
			if (!this.rule.some((condition: RuleCondition): boolean => condition.fieldId === fieldId))
			{
				this.missingFieldIds = this.missingFieldIds.filter((id: string): boolean => id !== fieldId);
			}
			this.startErrorMessage = '';
		},

		async handleResetRule(): Promise<void>
		{
			if (!this.canResetRule)
			{
				return;
			}

			this.isResetting = true;
			this.startErrorMessage = '';

			const result = await resetRule(this.entityTypeId);

			this.isResetting = false;

			if (result.status === 'success')
			{
				this.rule = result.rule;
				this.missingFieldIds = [];
				this.isNewSetPending = false;
			}
			else if (result.view.branch === 'restricted')
			{
				this.$emit('restricted', result.view.message);
			}
			else
			{
				this.startErrorMessage = result.view.message;
			}
		},

		indexOfCondition(fieldId: string): number
		{
			return this.rule.findIndex((condition: RuleCondition): boolean => condition.fieldId === fieldId);
		},

		handleSetStrictness(fieldId: string, strictness: StrictnessValue): void
		{
			this.rule = setStrictness(this.rule, fieldId, strictness);
		},

		handleApplyTemplate(newRule: SearchRule): void
		{
			this.rule = newRule;
			this.missingFieldIds = [];
			this.startErrorMessage = '';
			this.isNewSetPending = false;
		},

		handleTemplatesUpdated(templates: Template[]): void
		{
			this.templates = templates;
		},

		handleFixStrictness({ fieldId, allowedStrictness }: { fieldId: string, allowedStrictness: string[] }): void
		{
			this.rule = setStrictness(this.rule, fieldId, pickDefaultStrictness(allowedStrictness as StrictnessValue[]));
		},

		handleRestricted(message: string): void
		{
			this.$emit('restricted', message);
		},

		async handleStart(): Promise<void>
		{
			if (!this.canStart)
			{
				return;
			}

			this.isStarting = true;
			this.startErrorMessage = '';

			const outcome = await startRun(this.entityTypeId, this.gridId, this.entityIds, this.rule, this.autoMerge);

			this.isStarting = false;

			switch (outcome.type)
			{
				case 'started':
					this.$emit('runStarted', outcome.run);
					break;

				case 'restricted':
					this.$emit('restricted', outcome.message);
					break;

				case 'fieldUnknown':
					this.missingFieldIds = outcome.missingFieldIds;
					this.startErrorMessage = outcome.message;
					break;

				case 'strictnessNotAllowed':
					this.rule = setStrictness(
						this.rule,
						outcome.fieldId,
						pickDefaultStrictness(outcome.allowedStrictness as StrictnessValue[]),
					);
					this.startErrorMessage = outcome.message;
					break;

				default:
					this.startErrorMessage = outcome.message;
			}
		},
	},

	template: `
		<div class="crm-duplicate-search-rule-editor">
			<TemplateBar
				data-onboarding="templates"
				:templates="templates"
				:entity-type-id="entityTypeId"
				:has-rule="rule.length > 0"
				:current-rule="rule"
				@apply="handleApplyTemplate"
				@update:templates="handleTemplatesUpdated"
				@restricted="handleRestricted"
				@fix-strictness="handleFixStrictness"
			/>

			<div class="crm-duplicate-search-rule-editor__body">
				<FieldPicker
					class="crm-duplicate-search-rule-editor__fields"
					data-onboarding="fields"
					:status="fieldsStatus"
					:fields="fields"
					:selected-field-ids="selectedFieldIds"
					:can-add-condition="canAddCondition"
					:error-message="fieldsErrorMessage"
					@toggle-field="handleToggleField"
					@retry="loadData"
				/>

				<div class="crm-duplicate-search-rule-editor__conditions" data-onboarding="rule">
					<RuleHints :hints="globalHints" />
					<Alert v-if="!canAddCondition" :design="errorAlertDesign" role="status">
						<TextSm tag="span">{{ loc(exceedsConditionLimit
							? 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_LIMIT_EXCEEDED'
							: 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_LIMIT_REACHED', { '#LIMIT#': String(maxRuleConditions) }) }}</TextSm>
					</Alert>

					<TextSm
						v-if="hasSeveralSets"
						tag="div"
						data-testid="crm-duplicate-search-rule-sets-intro"
						class="crm-duplicate-search-rule-editor__sets-intro"
					>{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_INTRO') }}</TextSm>

					<template v-for="(conditionSet, setIndex) in conditionSets" :key="'set-' + setIndex">
						<div
							v-if="setIndex > 0"
							class="crm-duplicate-search-rule-editor__set-or"
							:data-testid="'crm-duplicate-search-rule-set-or-' + setIndex"
						>
							<TextXs tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_OR') }}</TextXs>
						</div>

						<div
							:class="showSets ? 'crm-duplicate-search-rule-editor__set' : null"
							:data-testid="showSets ? 'crm-duplicate-search-rule-set-box-' + setIndex : null"
						>
							<div v-if="showSets" class="crm-duplicate-search-rule-editor__set-head">
								<TextXs
									v-if="hasSeveralSets"
									tag="span"
									:data-testid="'crm-duplicate-search-rule-set-number-' + setIndex"
									class="crm-duplicate-search-rule-editor__set-number"
								>{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_NUMBER', { '#NUMBER#': String(setIndex + 1) }) }}</TextXs>
								<TextXs
									tag="span"
									:data-testid="'crm-duplicate-search-rule-set-head-' + setIndex"
								>{{ loc(setHeadLangKey(conditionSet.length)) }}</TextXs>
							</div>

							<ConditionRow
								v-for="row in conditionSet"
								:key="row.index"
								:index="row.index"
								:condition="row.condition"
								:field="row.field"
								:is-missing="row.isMissing"
								:hints="row.hints"
								:can-split="row.canSplit"
								:can-merge="row.canMerge"
								@set-strictness="handleSetStrictness"
								@split-to-new-set="handleSplitToNewSet"
								@merge-into-previous-set="handleMergeIntoPreviousSet"
								@remove-condition="handleRemoveCondition"
							/>
						</div>
					</template>

					<div
						v-if="isNewSetPending && rule.length > 0"
						class="crm-duplicate-search-rule-editor__set-or"
						data-testid="crm-duplicate-search-rule-set-or-pending"
					>
						<TextXs tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_OR') }}</TextXs>
					</div>

					<div
						v-if="isNewSetPending"
						class="crm-duplicate-search-rule-editor__set-pending"
						data-testid="crm-duplicate-search-rule-set-pending"
					>
						<TextSm tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_SET_PENDING') }}</TextSm>
						<UiButton
							:text="loc('CRM_DUPLICATE_SEARCH_RULE_SET_PENDING_CANCEL')"
							:style="cancelButtonStyle"
							:size="setButtonSize"
							@click="handleCancelNewSet"
						/>
					</div>

					<UiButton
						v-else-if="rule.length > 0"
						:dataset="{ testid: 'crm-duplicate-search-rule-set-add-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_SET_ADD')"
						:style="addSetButtonStyle"
						:size="setButtonSize"
						:disabled="!canAddCondition"
						@click="handleAddSet"
					/>

					<UiButton
						v-if="canResetRule"
						:dataset="{ testid: 'crm-duplicate-search-rule-reset-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_RULE_RESET')"
						:style="cancelButtonStyle"
						:size="setButtonSize"
						:loading="isResetting"
						@click="handleResetRule"
					/>

					<TextSm
						v-if="rule.length === 0 && fieldsStatus === 'ready'"
						tag="div"
						class="crm-duplicate-search-rule-editor__empty-rule"
					>
						{{ loc('CRM_DUPLICATE_SEARCH_RULE_NO_CONDITIONS') }}
					</TextSm>

					<div class="crm-duplicate-search-rule-editor__start" data-onboarding="start">
						<UiButton
							:dataset="{ testid: 'crm-duplicate-search-rule-start-btn' }"
							:text="loc('CRM_DUPLICATE_SEARCH_RULE_START_BUTTON')"
							:style="startButtonStyle"
							:size="startButtonSize"
							:disabled="!canStart"
							:loading="isStarting"
							@click="handleStart"
						/>
						<UiButton
							v-if="exclusionCount > 0"
							:dataset="{ testid: 'crm-duplicate-search-exclusion-entry' }"
							:text="loc('CRM_DUPLICATE_SEARCH_EXCLUSIONS_ENTRY', { '#COUNT#': String(exclusionCount) })"
							:style="cancelButtonStyle"
							:size="setButtonSize"
							@click="openExclusions"
						/>
						<TextSm v-if="rule.length === 0" tag="span" class="crm-duplicate-search-rule-editor__start-hint">
							{{ loc('CRM_DUPLICATE_SEARCH_RULE_START_HINT_EMPTY') }}
						</TextSm>
					</div>
					<div class="crm-duplicate-search-rule-editor__auto-merge">
						<Switcher
							data-testid="crm-duplicate-search-rule-auto-merge"
							:is-checked="autoMerge"
							:options="{
								accessible: true,
								ariaLabelledBy: 'crm-duplicate-search-rule-auto-merge-label',
							}"
							@check="autoMerge = true"
							@uncheck="autoMerge = false"
						/>
						<TextSm id="crm-duplicate-search-rule-auto-merge-label" tag="span">
							{{ loc('CRM_DUPLICATE_SEARCH_RULE_AUTO_MERGE') }}
						</TextSm>
					</div>

					<Alert v-if="startErrorMessage" :design="errorAlertDesign">
						<TextSm tag="span">{{ startErrorMessage }}</TextSm>
					</Alert>
				</div>
			</div>
		</div>
	`,
});

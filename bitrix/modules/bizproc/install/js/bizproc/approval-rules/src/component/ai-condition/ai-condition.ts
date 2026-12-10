import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
// namespace provider for ui.system.checkbox.vue
import 'ui.system.checkbox';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
// namespace provider for ui.system.radiobutton.vue
import 'ui.system.radiobutton';
import { RadioButton, RadioButtonSize } from 'ui.system.radiobutton.vue';
import { Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { AI_SCOPE, AI_SCOPES, AI_SCOPE_PHRASES, LIMIT } from '../../const/approval';
import { type AiCondition, type AiScope, type DocumentField } from '../../const/types';
import { changeQuestion, setAiScope, toggleAiField } from '../../lib/condition/condition';

import './ai-condition.css';

const QUESTION_ROWS = 3;

/** A list of fields longer than this is searched rather than looked through. */
const SEARCH_THRESHOLD = 20;

/**
 * How many fields the narrow scope draws at once. A document type of the portal declares as many
 * fields as it likes - the widest of a bare portal has upwards of a thousand and half - and every AI
 * condition of a rule draws a list of its own, so what it costs may not follow the length of the list.
 */
const FIELD_LIMIT = 50;

/**
 * The condition that asks the model instead of comparing a field. Two things about it are the
 * employee's to know, and both are said here rather than in the documentation.
 *
 * What leaves the portal: the whole application sends the printed values of every field of the
 * document - the ones the employee sees in the task themselves - and the narrow scope sends only the
 * fields listed in the condition.
 *
 * What happens when the model says nothing: a refusal, a silence, a spent limit or an answer nobody
 * could read leaves the rule without a verdict, and then the rule gives no outcome at all - whatever
 * its logic and its outcome say - and the task travels on to the next rule or to the employee.
 *
 * The AI flag being off does not erase a condition written while it was on: the server lets a stored
 * one through untouched, so the condition is shown as it is and says why it cannot be edited.
 *
 * A long list of fields is searched instead of being drawn whole, the way the field of a condition is:
 * by the name of a field and by its identifier, up to `FIELD_LIMIT` at a time, with the fields the
 * condition already lists kept in sight whatever the search finds.
 */
export const AiConditionEditor = defineComponent({
	name: 'BizprocApprovalRulesAiCondition',
	components: {
		Alert,
		BIcon,
		BInput,
		Checkbox,
		RadioButton,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		condition: {
			type: Object as PropType<AiCondition>,
			required: true,
		},
		fields: {
			type: Array as PropType<DocumentField[]>,
			required: true,
		},
		/** the AI flag is on and the agreement is accepted: without both the condition is read-only */
		available: {
			type: Boolean,
			default: false,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		error: {
			type: String,
			default: '',
		},
		index: {
			type: Number,
			default: 0,
		},
	},
	emits: ['update:condition', 'remove'],
	setup(): Object
	{
		return {
			AI_SCOPE,
			AI_SCOPES,
			AlertDesign,
			CheckboxSize,
			InputDesign,
			InputSize,
			Outline,
			QUESTION_ROWS,
			RadioButtonSize,
		};
	},
	data(): { query: string }
	{
		return { query: '' };
	},
	computed:
	{
		isEditable(): boolean
		{
			return this.available && !this.readOnly;
		},
		isWholeScope(): boolean
		{
			return this.condition.scope === AI_SCOPE.WHOLE;
		},
		/** The whole application is the default (ADR Q1), so the editor says what it sends. */
		scopeWarning(): string
		{
			return this.isWholeScope ? 'BIZPROC_APPROVAL_RULES_AI_SCOPE_WHOLE_WARNING' : '';
		},
		verdictHint(): string
		{
			return 'BIZPROC_APPROVAL_RULES_AI_NO_VERDICT_HINT';
		},
		unavailableHint(): string
		{
			return this.available ? '' : 'BIZPROC_APPROVAL_RULES_AI_UNAVAILABLE_HINT';
		},
		isQuestionMissing(): boolean
		{
			return this.condition.question.trim() === '';
		},
		areFieldsMissing(): boolean
		{
			return !this.isWholeScope && this.condition.fields.length === 0;
		},
		/** The server bounds the list of fields the narrow scope sends, so the editor bounds it too. */
		isFieldLimitReached(): boolean
		{
			return this.condition.fields.length >= LIMIT.AI_FIELDS;
		},
		isSearchable(): boolean
		{
			return this.fields.length > SEARCH_THRESHOLD;
		},
		matchedFields(): DocumentField[]
		{
			const query = this.query.trim().toLowerCase();
			if (!this.isSearchable || query === '')
			{
				return this.fields;
			}

			return this.fields.filter((field: DocumentField) => {
				return field.name.toLowerCase().includes(query) || field.id.toLowerCase().includes(query);
			});
		},
		/** What the search found, cut to what the list draws. */
		foundFields(): DocumentField[]
		{
			return this.matchedFields.slice(0, FIELD_LIMIT);
		},
		/**
		 * What was found, with the listed fields kept in sight whatever the search says about them: the
		 * employee must see everything the condition sends, and there are at most `LIMIT.AI_FIELDS` of them.
		 */
		shownFields(): DocumentField[]
		{
			const found = this.foundFields;
			const listed = this.fields.filter((field: DocumentField) => {
				return this.isFieldListed(field.id)
					&& !found.some((shown: DocumentField) => shown.id === field.id)
				;
			});

			return [...listed, ...found];
		},
		hiddenCount(): number
		{
			return this.matchedFields.length - this.foundFields.length;
		},
	},
	methods:
	{
		scopeTitle(scope: AiScope): string
		{
			return this.loc(AI_SCOPE_PHRASES[scope]);
		},
		scopeGroupName(): string
		{
			return `bizproc-approval-rules-ai-scope-${this.condition.clientId}`;
		},
		isFieldListed(fieldId: string): boolean
		{
			return this.condition.fields.includes(fieldId);
		},
		isFieldDisabled(fieldId: string): boolean
		{
			return !this.isEditable || (this.isFieldLimitReached && !this.isFieldListed(fieldId));
		},
		onQuestionChange(question: string): void
		{
			if (this.isEditable)
			{
				this.$emit('update:condition', changeQuestion(this.condition, question));
			}
		},
		onScopeChange(scope: AiScope): void
		{
			if (this.isEditable && scope !== this.condition.scope)
			{
				// the list is hidden while the scope is whole, so it comes back with a search nobody typed
				this.query = '';
				this.$emit('update:condition', setAiScope(this.condition, scope));
			}
		},
		onQueryChange(query: string): void
		{
			this.query = query;
		},
		onFieldToggle(fieldId: string): void
		{
			if (this.isEditable && !this.isFieldDisabled(fieldId))
			{
				this.$emit('update:condition', toggleAiField(this.condition, fieldId));
			}
		},
		/** A condition nobody can edit is still a condition the employee may drop. */
		onRemove(): void
		{
			if (!this.readOnly)
			{
				this.$emit('remove', this.condition.clientId);
			}
		},
	},
	template: `
		<div
			class="bizproc-approval-rules-ai-condition"
			:class="{ '--unavailable': !available }"
			:data-testid="'bizproc-approval-rules-ai-condition-' + index"
		>
			<div class="bizproc-approval-rules-ai-condition__header">
				<BIcon :name="Outline.AI_STARS" :size="20" aria-hidden="true"/>
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_AI_CONDITION') }}</BxTextSm>
				<button
					v-if="!readOnly"
					type="button"
					class="bizproc-approval-rules-ai-condition__remove"
					:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_DELETE')"
					:data-testid="'bizproc-approval-rules-ai-condition-delete-' + index"
					@click="onRemove"
				>
					<BIcon :name="Outline.CROSS_L" :size="18" aria-hidden="true"/>
				</button>
			</div>

			<Alert
				v-if="unavailableHint"
				:design="AlertDesign.tinted"
				:data-testid="'bizproc-approval-rules-ai-condition-unavailable-' + index"
			>
				{{ loc(unavailableHint) }}
			</Alert>

			<BInput
				:modelValue="condition.question"
				:label="loc('BIZPROC_APPROVAL_RULES_AI_QUESTION')"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_AI_QUESTION_PLACEHOLDER')"
				:error="error"
				:rowsQuantity="QUESTION_ROWS"
				resize="vertical"
				:size="InputSize.Sm"
				:design="isEditable ? InputDesign.Grey : InputDesign.Disabled"
				:readonly="!isEditable"
				stretched
				:data-testid="'bizproc-approval-rules-ai-question-' + index"
				@update:modelValue="onQuestionChange"
			/>
			<BxText3Xs
				v-if="isQuestionMissing"
				class="bizproc-approval-rules-ai-condition__required"
				:data-testid="'bizproc-approval-rules-ai-question-missing-' + index"
			>
				{{ loc('BIZPROC_APPROVAL_RULES_ERROR_AI_QUESTION_EMPTY') }}
			</BxText3Xs>

			<div class="bizproc-approval-rules-ai-condition__scope" role="radiogroup"
				:aria-label="loc('BIZPROC_APPROVAL_RULES_AI_SCOPE')"
			>
				<BxText3Xs class="bizproc-approval-rules-ai-condition__caption">
					{{ loc('BIZPROC_APPROVAL_RULES_AI_SCOPE') }}
				</BxText3Xs>
				<label
					v-for="scope in AI_SCOPES"
					:key="scope"
					class="bizproc-approval-rules-ai-condition__scope-option"
				>
					<RadioButton
						:modelValue="scope === condition.scope"
						:group="scopeGroupName()"
						:size="RadioButtonSize.Sm"
						:disabled="!isEditable"
						:data-testid="'bizproc-approval-rules-ai-scope-' + scope + '-' + index"
						@update:modelValue="onScopeChange(scope)"
					/>
					<BxText3Xs tag="span">{{ scopeTitle(scope) }}</BxText3Xs>
				</label>
			</div>

			<Alert
				v-if="scopeWarning"
				:design="AlertDesign.tintedWarning"
				:data-testid="'bizproc-approval-rules-ai-scope-warning-' + index"
			>
				{{ loc(scopeWarning) }}
			</Alert>

			<div v-else class="bizproc-approval-rules-ai-condition__fields">
				<BInput
					v-if="isSearchable"
					:modelValue="query"
					:placeholder="loc('BIZPROC_APPROVAL_RULES_SELECT_SEARCH')"
					:ariaLabel="loc('BIZPROC_APPROVAL_RULES_SELECT_SEARCH')"
					:size="InputSize.Sm"
					:design="InputDesign.Grey"
					withSearch
					stretched
					:data-testid="'bizproc-approval-rules-ai-fields-search-' + index"
					@update:modelValue="onQueryChange"
				/>
				<div class="bizproc-approval-rules-ai-condition__field-list">
					<label
						v-for="field in shownFields"
						:key="field.id"
						class="bizproc-approval-rules-ai-condition__field"
					>
						<Checkbox
							:modelValue="isFieldListed(field.id)"
							:size="CheckboxSize.Sm"
							:disabled="isFieldDisabled(field.id)"
							:data-testid="'bizproc-approval-rules-ai-field-' + field.id + '-' + index"
							@update:modelValue="onFieldToggle(field.id)"
						/>
						<BxText3Xs tag="span">{{ field.name }}</BxText3Xs>
					</label>
				</div>
				<BxText3Xs v-if="fields.length === 0" class="bizproc-approval-rules-ai-condition__caption">
					{{ loc('BIZPROC_APPROVAL_RULES_AI_FIELDS_UNKNOWN') }}
				</BxText3Xs>
				<template v-else>
					<BxText3Xs
						v-if="hiddenCount > 0"
						class="bizproc-approval-rules-ai-condition__caption"
						:data-testid="'bizproc-approval-rules-ai-fields-more-' + index"
					>
						{{ loc('BIZPROC_APPROVAL_RULES_SELECT_MORE', { '#COUNT#': String(hiddenCount) }) }}
					</BxText3Xs>
					<BxText3Xs
						v-if="areFieldsMissing"
						class="bizproc-approval-rules-ai-condition__required"
						:data-testid="'bizproc-approval-rules-ai-fields-missing-' + index"
					>
						{{ loc('BIZPROC_APPROVAL_RULES_ERROR_AI_FIELDS_EMPTY') }}
					</BxText3Xs>
				</template>
			</div>

			<BxText3Xs
				class="bizproc-approval-rules-ai-condition__caption"
				:data-testid="'bizproc-approval-rules-ai-verdict-hint-' + index"
			>
				{{ loc(verdictHint) }}
			</BxText3Xs>
		</div>
	`,
});

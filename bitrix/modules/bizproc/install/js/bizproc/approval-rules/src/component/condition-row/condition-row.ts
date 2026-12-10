import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { Text3Xs } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { OPERATOR_PHRASES } from '../../const/approval';
import { type DocumentField, type FieldCondition } from '../../const/types';
import {
	changeField,
	changeOperator,
	changeValue,
	isRegexpOperator,
	isRegexpValid,
	needsValue,
	operatorsOfField,
} from '../../lib/condition/condition';
import { SelectField, type SelectOption } from '../select-field/select-field';

import './condition-row.css';

/**
 * One condition: a field of the document, an operator and the value the employee compares with. Which
 * operators the field allows is the answer of the server - it hands them with the fields themselves -
 * so the row offers nothing the save would be refused for.
 *
 * A rule bound to no document type has no list of fields to pick from: the field is named by its
 * identifier, exactly as the server reads it for such a rule.
 */
export const ConditionRow = defineComponent({
	name: 'BizprocApprovalRulesConditionRow',
	components: {
		BIcon,
		BInput,
		SelectField,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		condition: {
			type: Object as PropType<FieldCondition>,
			required: true,
		},
		fields: {
			type: Array as PropType<DocumentField[]>,
			required: true,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		/** what the server or the check of the editor refused about this very condition */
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
		return { InputDesign, InputSize, Outline };
	},
	computed:
	{
		hasFieldList(): boolean
		{
			return this.fields.length > 0;
		},
		fieldOptions(): SelectOption[]
		{
			return this.fields.map((field: DocumentField) => ({ id: field.id, title: field.name }));
		},
		operatorOptions(): SelectOption[]
		{
			return operatorsOfField(this.fields, this.condition.field).map((operator: string) => ({
				id: operator,
				title: this.loc(OPERATOR_PHRASES[operator] ?? operator),
			}));
		},
		hasValue(): boolean
		{
			return needsValue(this.condition.operator);
		},
		/** A pattern the browser refuses is refused here, on the spot rather than on the save. */
		regexpError(): string
		{
			return isRegexpOperator(this.condition.operator) && !isRegexpValid(this.condition.value)
				? this.loc('BIZPROC_APPROVAL_RULES_ERROR_REGEXP_BROKEN')
				: ''
			;
		},
		valueError(): string
		{
			return this.regexpError === '' ? this.error : this.regexpError;
		},
	},
	methods:
	{
		onFieldChange(fieldId: string): void
		{
			if (!this.readOnly)
			{
				this.$emit('update:condition', changeField(this.condition, fieldId, this.fields));
			}
		},
		onOperatorChange(operator: string): void
		{
			if (!this.readOnly)
			{
				this.$emit('update:condition', changeOperator(this.condition, operator));
			}
		},
		onValueChange(value: string): void
		{
			if (!this.readOnly)
			{
				this.$emit('update:condition', changeValue(this.condition, value));
			}
		},
		onRemove(): void
		{
			if (!this.readOnly)
			{
				this.$emit('remove', this.condition.clientId);
			}
		},
	},
	template: `
		<div class="bizproc-approval-rules-condition" :data-testid="'bizproc-approval-rules-condition-' + index">
			<SelectField
				v-if="hasFieldList"
				class="bizproc-approval-rules-condition__field"
				:modelValue="condition.field"
				:options="fieldOptions"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD')"
				:disabled="readOnly"
				:testId="'bizproc-approval-rules-condition-field-' + index"
				@update:modelValue="onFieldChange"
			/>
			<BInput
				v-else
				class="bizproc-approval-rules-condition__field"
				:modelValue="condition.field"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD_CODE')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_FIELD_CODE')"
				:size="InputSize.Sm"
				:design="readOnly ? InputDesign.Disabled : InputDesign.Grey"
				:readonly="readOnly"
				stretched
				:data-testid="'bizproc-approval-rules-condition-field-code-' + index"
				@update:modelValue="onFieldChange"
			/>

			<SelectField
				class="bizproc-approval-rules-condition__operator"
				:modelValue="condition.operator"
				:options="operatorOptions"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_OPERATOR')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_OPERATOR')"
				:disabled="readOnly"
				:testId="'bizproc-approval-rules-condition-operator-' + index"
				@update:modelValue="onOperatorChange"
			/>

			<BInput
				v-if="hasValue"
				class="bizproc-approval-rules-condition__value"
				:modelValue="condition.value"
				:placeholder="loc('BIZPROC_APPROVAL_RULES_CONDITION_VALUE')"
				:ariaLabel="loc('BIZPROC_APPROVAL_RULES_CONDITION_VALUE')"
				:error="valueError"
				:size="InputSize.Sm"
				:design="readOnly ? InputDesign.Disabled : InputDesign.Grey"
				:readonly="readOnly"
				stretched
				:data-testid="'bizproc-approval-rules-condition-value-' + index"
				@update:modelValue="onValueChange"
			/>
			<BxText3Xs
				v-else-if="error"
				class="bizproc-approval-rules-condition__error"
				:data-testid="'bizproc-approval-rules-condition-error-' + index"
			>
				{{ error }}
			</BxText3Xs>

			<button
				v-if="!readOnly"
				type="button"
				class="bizproc-approval-rules-condition__remove"
				:aria-label="loc('BIZPROC_APPROVAL_RULES_CONDITION_DELETE')"
				:data-testid="'bizproc-approval-rules-condition-delete-' + index"
				@click="onRemove"
			>
				<BIcon :name="Outline.CROSS_L" :size="18" aria-hidden="true"/>
			</button>
		</div>
	`,
});

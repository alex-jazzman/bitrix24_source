// Presentation-only list of a type's rule fields. Network calls and error recovery are
// decided by the parent (`rule-editor`, via `feature/load-fields`); this component only renders
// whatever `status` it is handed and emits the two things the user can do — toggle a field, retry.
import { Checkbox } from 'ui.system.checkbox.vue';
// Side-effect import: ui.system.checkbox.vue's own config.php does not declare the vanilla
// ui.system.checkbox as a dependency, so BX.UI.System.Checkbox (the parent namespace Checkbox.Vue
// attaches to) is not guaranteed to exist when this bundle runs. Importing it here makes chef record the
// dependency in this extension's config.php and closes that gap.
import 'ui.system.checkbox';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import type { RuleField } from '../../types';
import './field-picker.css';

const SKELETON_ROW_COUNT = 6;

export const FieldPicker = defineComponent({
	name: 'CrmDuplicateSearchFieldPicker',

	components: {
		Checkbox,
		BInput,
		BLine,
		Alert,
		UiButton,
		Text2Xs,
		TextSm,
	},

	props: {
		status: {
			type: String as PropType<'loading' | 'error' | 'ready'>,
			required: true,
		},
		fields: {
			type: Array as PropType<RuleField[]>,
			default: (): RuleField[] => [],
		},
		selectedFieldIds: {
			type: Array as PropType<string[]>,
			required: true,
		},
		canAddCondition: {
			type: Boolean,
			default: true,
		},
		errorMessage: {
			type: String,
			default: '',
		},
	},

	emits: ['toggleField', 'retry'],

	setup()
	{
		return {
			inputDesign: InputDesign.LightGrey,
			alertDesign: AlertDesign.tintedAlert,
			retryButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			retryButtonSize: ButtonSize.SMALL,
			skeletonRows: Array.from(
				{ length: SKELETON_ROW_COUNT },
				(unusedValue: undefined, index: number): number => index,
			),
		};
	},

	data(): { search: string }
	{
		return { search: '' };
	},

	computed: {
		visibleFields(): RuleField[]
		{
			return filterFields(this.fields, this.search);
		},
	},

	methods: {
		isSelected(fieldId: string): boolean
		{
			return this.selectedFieldIds.includes(fieldId);
		},

		handleToggle(field: RuleField): void
		{
			if (!this.canAddCondition && !this.isSelected(field.id))
			{
				return;
			}

			this.$emit('toggleField', field);
		},

		handleRetry(): void
		{
			this.$emit('retry');
		},
	},

	template: `
		<div class="crm-duplicate-search-field-picker">
			<BInput
				v-if="status !== 'error'"
				data-testid="crm-duplicate-search-rule-field-search"
				v-model="search"
				:design="inputDesign"
				withSearch
				:placeholder="loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_SEARCH_PLACEHOLDER')"
				class="crm-duplicate-search-field-picker__search"
			/>

			<Alert v-if="status === 'error'" :design="alertDesign" class="crm-duplicate-search-field-picker__error">
				<TextSm tag="div">{{ errorMessage }}</TextSm>
				<UiButton
					:text="loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_RETRY')"
					:style="retryButtonStyle"
					:size="retryButtonSize"
					@click="handleRetry"
				/>
			</Alert>

			<div v-else class="crm-duplicate-search-field-picker__viewport">
				<div v-if="status === 'loading'" class="crm-duplicate-search-field-picker__list">
					<div
						v-for="row in skeletonRows"
						:key="row"
						class="crm-duplicate-search-field-picker__skeleton-row"
					>
						<BLine :width="18" :height="18" :radius="4" />
						<BLine :width="180" :height="14" />
					</div>
				</div>

				<div v-else class="crm-duplicate-search-field-picker__list">
					<TextSm v-if="visibleFields.length === 0" tag="div" class="crm-duplicate-search-field-picker__empty">
						{{ loc(fields.length === 0
							? 'CRM_DUPLICATE_SEARCH_RULE_FIELD_CATALOG_EMPTY'
							: 'CRM_DUPLICATE_SEARCH_RULE_FIELD_EMPTY') }}
					</TextSm>
					<label
						v-for="field in visibleFields"
						:key="field.id"
						class="crm-duplicate-search-field-picker__row"
					>
						<Checkbox
							:data-testid="'crm-duplicate-search-rule-field-' + field.id"
							:modelValue="isSelected(field.id)"
							:disabled="!canAddCondition && !isSelected(field.id)"
							@update:modelValue="handleToggle(field)"
						/>
						<span class="crm-duplicate-search-field-picker__row-text">
							<TextSm tag="span">{{ field.title }}</TextSm>
							<Text2Xs v-if="field.isMultiple" tag="span" class="crm-duplicate-search-field-picker__multi-hint">
								{{ loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_MULTIPLE_HINT') }}
							</Text2Xs>
						</span>
					</label>
				</div>
			</div>
		</div>
	`,
});

export function filterFields(fields: readonly RuleField[], query: string): RuleField[]
{
	const normalized = query.trim().toLowerCase();
	if (normalized === '')
	{
		return [...fields];
	}

	return fields.filter((field: RuleField): boolean => field.title.toLowerCase().includes(normalized));
}

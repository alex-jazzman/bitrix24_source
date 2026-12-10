import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BLine } from 'ui.system.skeleton.vue';
import 'ui.a11y';
import type { BitrixVueComponentProps } from 'ui.vue3';

/**
 * A rule of the rows chosen for the cell: the sign of a filter, its text with the code of the field under it and
 * a cross that takes it off. The text of a rule comes from the server, so until it is there the row is a skeleton.
 */
export const RuleItem: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessRuleItem',
	components: {
		BIcon,
		BLine,
	},
	props: {
		text: {
			type: String,
			default: '',
		},
		fieldCode: {
			type: String,
			default: '',
		},
		isLoading: {
			type: Boolean,
			default: false,
		},
		isMissing: {
			type: Boolean,
			default: false,
		},
		// The text could not be loaded: the rule stays in the cell all the same.
		isFailed: {
			type: Boolean,
			default: false,
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['remove'],
	compilerOptions: {
		// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	computed: {
		iconSet(): typeof Outline
		{
			return Outline;
		},
		label(): string
		{
			if (this.isMissing)
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_MISSING');
			}

			return this.isFailed ? this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_FAILED') : this.text;
		},
		removeLabel(): string
		{
			if (this.isLoading)
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVE_LOADING_ARIA');
			}

			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVE_ARIA', { '#TEXT#': this.label });
		},
	},
	// language=Vue
	template: `
		<li
			class="biconnector-table-access-rule"
			:class="{ '--missing': isMissing || isFailed }"
			:aria-busy="isLoading ? 'true' : null"
			data-testid="biconnector-table-access-rule"
		>
			<span class="biconnector-table-access-rule__icon" aria-hidden="true">
				<BIcon :name="iconSet.FILTER" :size="18"/>
			</span>
			<div v-if="isLoading" class="biconnector-table-access-rule__content">
				<visually-hidden>
					{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_LOADING_ARIA') }}
				</visually-hidden>
				<BLine :height="14" :radius="4"/>
				<BLine :width="120" :height="10" :radius="4"/>
			</div>
			<div v-else class="biconnector-table-access-rule__content">
				<div class="biconnector-table-access-rule__text">{{ label }}</div>
				<div
					v-if="fieldCode && !isMissing"
					class="biconnector-table-access-rule__field"
					data-testid="biconnector-table-access-rule-field"
				>{{ fieldCode }}</div>
			</div>
			<button
				v-if="!isReadOnly"
				type="button"
				class="biconnector-table-access-rule__remove"
				:aria-label="removeLabel"
				data-testid="biconnector-table-access-rule-remove"
				@click="$emit('remove')"
			>
				<BIcon
					:name="iconSet.CROSS_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				/>
			</button>
		</li>
	`,
};

import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { RightsSection } from './components/rights-section';
import { RulesSection } from './components/rules-section';
import type { TableAccessState } from './model/table-access-value';

/**
 * The window of the rights of a table for a role: the table it is about, its rights, the rules of its rows and the
 * buttons that apply or drop what is set.
 */
export const App: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessApp',
	components: {
		BIcon,
		RightsSection,
		RulesSection,
		UiButton,
	},
	emits: ['apply', 'cancel'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize, iconSet: Outline };
	},
	computed: {
		isReadOnly(): boolean
		{
			return this.$store.state.isReadOnly;
		},
		cancelText(): string
		{
			const phraseId: string = this.isReadOnly ? 'BI_TABLE_ACCESS_POPUP_CLOSE' : 'BI_TABLE_ACCESS_POPUP_CANCEL';

			return this.$Bitrix.Loc.getMessage(phraseId);
		},
		// A table without a name of its own is called by its code, and the code is not repeated under it.
		title(): string
		{
			const { title, code } = this.$store.state.table;

			return title === '' ? code : title;
		},
		code(): string
		{
			const { title, code } = this.$store.state.table;

			return title === '' || title === code ? '' : code;
		},
		titleId(): string
		{
			return `biconnector-table-access-title-${this.$.uid}`;
		},
	},
	methods: {
		apply(): void
		{
			const result: TableAccessState = this.$store.getters.result;
			this.$emit('apply', result);
		},
		cancel(): void
		{
			this.$emit('cancel');
		},
	},
	// language=Vue
	template: `
		<div class="biconnector-table-access" :aria-labelledby="titleId" role="group">
			<div class="biconnector-table-access__header">
				<div class="biconnector-table-access__heading">
					<h2 :id="titleId" class="biconnector-table-access__title">{{ title }}</h2>
					<div
						v-if="code"
						class="biconnector-table-access__code"
						data-testid="biconnector-table-access-code"
					>{{ code }}</div>
				</div>
				<button
					type="button"
					class="biconnector-table-access__close"
					data-testid="biconnector-table-access-close"
					:aria-label="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_CLOSE_ARIA')"
					@click="cancel"
				>
					<BIcon :name="iconSet.CROSS_L" :size="24" aria-hidden="true"/>
				</button>
			</div>
			<RightsSection/>
			<div class="biconnector-table-access__divider"></div>
			<RulesSection/>
			<div class="biconnector-table-access__footer">
				<UiButton
					v-if="!isReadOnly"
					:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_APPLY')"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:dataset="{ testid: 'biconnector-table-access-apply' }"
					@click="apply"
				/>
				<UiButton
					:text="cancelText"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.OUTLINE"
					:dataset="{ testid: 'biconnector-table-access-cancel' }"
					@click="cancel"
				/>
			</div>
		</div>
	`,
};

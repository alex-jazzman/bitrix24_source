import { Dom } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
// The title is the headline of the dialogs of the design system: its styles come with ui.system.typography.
import 'ui.system.typography';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { RightsSection } from './components/rights-section';
import { RulesSection } from './components/rules-section';
import type { TableAccessState } from './model/table-access-value';

/**
 * The window of the rights of a table for a role, laid out as the one of the rights of CRM: the table it is about,
 * then a card of its rights and a card of the rules of its rows, and the buttons that apply or drop what is set.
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
		// A table without a name of its own is called by its code, and the code is not repeated in brackets.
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
		// The table is put into the phrase as the right is in the window of the rights of CRM: it is told apart by
		// its colour, so the words around it come from the phrase and the title from the table.
		titleParts(): { before: string, after: string }
		{
			const [before = '', after = ''] = this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_TITLE').split('#TABLE#');

			return { before, after };
		},
		roleScopeText(): string
		{
			const roleScope: { count: number } | null = this.$store.state.roleScope;

			return roleScope
				? this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_ALL_ROLES', { '#COUNT#': roleScope.count })
				: '';
		},
		titleId(): string
		{
			return `biconnector-table-access-title-${this.$.uid}`;
		},
		roleTitle(): string
		{
			return this.$store.state.role?.title ?? '';
		},
		// The whole popup is about one role, the rights and the rules of the rows alike: it is named under the title.
		roleParts(): { before: string, after: string }
		{
			const [before = '', after = ''] = this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_ROLE').split('#ROLE#');

			return { before, after };
		},
		roleScopeId(): string
		{
			return `biconnector-table-access-role-scope-${this.$.uid}`;
		},
		// The warning that the rules of the roles are replaced describes the button that replaces them.
		differentRulesNoteId(): string | null
		{
			return this.$store.state.hasDifferentRules ? `biconnector-table-access-rules-differ-${this.$.uid}` : null;
		},
	},
	mounted(): void
	{
		// The button of the design system lives outside the template: the description is put on the button itself.
		const applyButton: HTMLElement | null = this.$refs.applyButton?.button?.getContainer() ?? null;
		if (applyButton)
		{
			Dom.attr(applyButton, { 'aria-describedby': this.differentRulesNoteId });
		}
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
		<div
			class="biconnector-table-access"
			:aria-labelledby="titleId"
			:aria-describedby="roleScopeText ? roleScopeId : null"
			role="group"
		>
			<div class="biconnector-table-access__header">
				<div class="biconnector-table-access__heading">
					<h2 :id="titleId" class="biconnector-table-access__title ui-headline --md">
						<span>{{ titleParts.before }}</span><span
							class="biconnector-table-access__title-table"
							data-testid="biconnector-table-access-title"
						>{{ title }}</span><span
							v-if="code"
							class="biconnector-table-access__title-code"
						> (<span data-testid="biconnector-table-access-code">{{ code }}</span>)</span><span
						>{{ titleParts.after }}</span>
					</h2>
					<div
						v-if="roleTitle !== ''"
						class="biconnector-table-access__role"
						data-testid="biconnector-table-access-role-line"
					>{{ roleParts.before }}<span
						class="biconnector-table-access__role-name"
						data-testid="biconnector-table-access-role"
					>{{ roleTitle }}</span>{{ roleParts.after }}</div>
					<div
						v-if="roleScopeText"
						:id="roleScopeId"
						class="biconnector-table-access__role-scope"
						data-testid="biconnector-table-access-role-scope"
					>
						<BIcon
							class="biconnector-table-access__role-scope-icon"
							:name="iconSet.THREE_PERSONS"
							:size="18"
							aria-hidden="true"
						/>
						<span>{{ roleScopeText }}</span>
					</div>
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
			<div class="biconnector-table-access__cards">
				<RightsSection/>
				<RulesSection :differentRulesNoteId="differentRulesNoteId"/>
			</div>
			<div class="biconnector-table-access__footer">
				<UiButton
					v-if="!isReadOnly"
					ref="applyButton"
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

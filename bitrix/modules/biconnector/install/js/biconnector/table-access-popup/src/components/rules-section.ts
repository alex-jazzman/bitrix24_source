import { Dom, Text } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { LiveAnnouncer } from 'ui.a11y';
import { Center as NotificationCenter } from 'ui.notification';
import type { BitrixVueComponentProps } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonIcon, ButtonSize, ButtonState } from 'ui.vue3.components.button';
import { REMOVE_RULE_SELECTOR, RULE_LIMIT_NOTIFICATION_ID } from '../const';
import { MAX_RULES } from '../model/table-access-value';
import type { RuleText, RuleView } from '../type';
import { Checkbox } from 'ui.system.checkbox.vue';
import { CheckboxSize } from 'ui.system.checkbox';
import { DifferLabel } from './differ-label';
import { RuleItem } from './rule-item';
import { loadRuleTexts } from '../service/rule-loader';
import { RuleSelector } from './rule-selector';

/**
 * The rules of the rows of the cell: the role sees the rows where all of them hold. The rules are picked in the
 * selector of the rules of the table, at most ten of them; a rule deleted elsewhere holds no place.
 */
export const RulesSection: BitrixVueComponentProps = {
	name: 'BIConnectorTableAccessRules',
	props: {
		// The id of the text of the warning that the rules of the roles differ: it describes the button of apply.
		differentRulesNoteId: {
			type: String,
			default: null,
		},
	},
	components: {
		BIcon,
		Checkbox,
		DifferLabel,
		RuleItem,
		UiButton,
	},
	setup(): Object
	{
		return { AirButtonStyle, ButtonIcon, ButtonSize, ButtonState, CheckboxSize, iconSet: Outline };
	},
	created(): void
	{
		// The selector stays out of the reactive state: the private fields of its dialog break through Vue's proxy.
		this.selector = null;
		this.isUnmounted = false;
	},
	computed: {
		canEditRules(): boolean
		{
			return this.$store.state.canManageRules && !this.isReadOnly;
		},
		tableCode(): string
		{
			return this.$store.state.table.code;
		},
		isReadOnly(): boolean
		{
			return this.$store.state.isReadOnly;
		},
		rules(): RuleView[]
		{
			return this.$store.getters.rules;
		},
		ruleCount(): number
		{
			return this.$store.getters.ruleCount;
		},
		isRuleLimitReached(): boolean
		{
			return this.$store.getters.isRuleLimitReached;
		},
		ruleCounter(): string
		{
			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_COUNTER', {
				'#COUNT#': this.ruleCount,
				'#MAX#': MAX_RULES,
			});
		},
		// The rules of several roles are told of in the plural.
		isForRoles(): boolean
		{
			return this.$store.state.roleScope !== null;
		},
		hasDifferentRules(): boolean
		{
			return this.$store.state.hasDifferentRules;
		},
		keepRoleRules(): boolean
		{
			return this.$store.state.keepRoleRules;
		},
		// The roles held rules of their own and they are no longer kept: applying the empty list deletes them.
		areRulesDropped(): boolean
		{
			return this.hasDifferentRules && !this.keepRoleRules;
		},
		// Not kept, the rules of the roles give way to the rules of the window.
		areRulesReplaced(): boolean
		{
			return this.areRulesDropped && this.rules.length > 0;
		},
		keepRulesId(): string
		{
			return `biconnector-table-access-keep-rules-${this.$.uid}`;
		},
		hintText(): string
		{
			const phraseId: string = this.isForRoles
				? 'BI_TABLE_ACCESS_POPUP_RULES_HINT_ROLES'
				: 'BI_TABLE_ACCESS_POPUP_RULES_HINT';

			return this.$Bitrix.Loc.getMessage(phraseId);
		},
		emptyText(): string
		{
			if (this.keepRoleRules)
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_EMPTY_KEPT');
			}

			if (this.areRulesDropped)
			{
				return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_EMPTY_DROPPED');
			}

			const phraseId: string = this.isForRoles
				? 'BI_TABLE_ACCESS_POPUP_RULES_EMPTY_ROLES'
				: 'BI_TABLE_ACCESS_POPUP_RULES_EMPTY';

			return this.$Bitrix.Loc.getMessage(phraseId);
		},
		ruleLimitHint(): string
		{
			return this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_LIMIT', { '#MAX#': MAX_RULES });
		},
		titleId(): string
		{
			return `biconnector-table-access-rules-title-${this.$.uid}`;
		},
		ruleLimitHintId(): string
		{
			return `biconnector-table-access-rules-limit-${this.$.uid}`;
		},
	},
	watch: {
		isRuleLimitReached(): void
		{
			this.$nextTick(() => this.syncAddButton());
		},
	},
	mounted(): void
	{
		this.initSelector();
		this.syncAddButton();
	},
	beforeUnmount(): void
	{
		this.isUnmounted = true;
		this.selector?.destroy();
		this.selector = null;
	},
	methods: {
		initSelector(): void
		{
			// Without a table there is nothing to choose from: the provider offers the rules of one table.
			if (this.tableCode === '')
			{
				return;
			}

			// A read-only cell has nothing to pick: only the texts of its rules are read, without a dialog.
			if (this.isReadOnly)
			{
				this.loadTexts();

				return;
			}

			this.selector = new RuleSelector({
				tableCode: this.tableCode,
				canManageRules: this.$store.state.canManageRules,
				ruleIds: (): number[] => this.$store.state.value.ruleIds,
				canAdd: (): boolean => this.$store.getters.canAddRule,
				targetNode: (): HTMLElement | null => this.addRuleButtonNode(),
				onSelect: (id: number, text: RuleText): void => {
					this.$store.commit('addRule', { id, text });
				},
				onDeselect: (id: number): void => {
					this.$store.commit('removeRule', id);
				},
				onTexts: (texts: Map<number, RuleText>): void => {
					this.$store.commit('mergeTexts', texts);
				},
				onLimit: (): void => this.showRuleLimit(),
			});
			this.selector.load();
		},
		loadTexts(): void
		{
			const ruleIds: number[] = this.$store.state.value.ruleIds;
			if (ruleIds.length === 0)
			{
				return;
			}

			void loadRuleTexts(this.tableCode, ruleIds).then((texts: Map<number, RuleText>) => {
				if (!this.isUnmounted)
				{
					this.$store.commit('mergeTexts', texts);
				}
			});
		},
		addRuleButtonNode(): HTMLElement | null
		{
			return this.$refs.addRuleButton?.button?.getContainer() ?? null;
		},
		removeRule(ruleId: number): void
		{
			// The cross goes away with its row: the focus moves on before, to the next cross, the previous one or the
			// button that adds a rule.
			const crosses: HTMLElement[] = [...this.$el.querySelectorAll(REMOVE_RULE_SELECTOR)];
			const index: number = this.$store.state.value.ruleIds.indexOf(ruleId);
			const next: HTMLElement | null = crosses[index + 1] ?? crosses[index - 1] ?? this.addRuleButtonNode();
			next?.focus({ preventScroll: true });

			this.$store.commit('removeRule', ruleId);
			this.selector?.deselect(ruleId);
			LiveAnnouncer.announce(this.$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULE_REMOVED_ARIA', {
				'#COUNT#': this.ruleCount,
				'#MAX#': MAX_RULES,
			}));
		},
		editRule(ruleId: number): void
		{
			this.selector?.editRule(ruleId);
		},
		addRule(): void
		{
			// At the limit the button stays in reach and tells why nothing is added.
			if (this.isRuleLimitReached)
			{
				this.showRuleLimit();

				return;
			}

			this.selector?.show();
		},
		showRuleLimit(): void
		{
			LiveAnnouncer.announce(this.ruleLimitHint);
			NotificationCenter.notify({
				id: RULE_LIMIT_NOTIFICATION_ID,
				content: Text.encode(this.ruleLimitHint),
				autoHideDelay: 3000,
			});
		},
		/**
		 * The button of the design system lives outside the template: what it opens and why it is held back are
		 * put on the button itself. Held back, it is not disabled natively: it keeps the focus, which comes back to
		 * it from the selector.
		 */
		syncAddButton(): void
		{
			const button: HTMLElement | null = this.addRuleButtonNode();
			if (button)
			{
				Dom.attr(button, {
					'aria-describedby': this.isRuleLimitReached ? this.ruleLimitHintId : null,
					'aria-disabled': this.isRuleLimitReached ? 'true' : null,
					'aria-haspopup': this.selector ? 'dialog' : null,
					'aria-expanded': this.selector ? String(this.selector.isOpen()) : null,
				});
			}
		},
	},
	// language=Vue
	template: `
		<section
			class="biconnector-table-access__card --rules"
			:aria-labelledby="titleId"
			data-testid="biconnector-table-access-rules"
		>
			<div class="biconnector-table-access__rules-header">
				<div class="biconnector-table-access__title-row">
					<div :id="titleId" class="biconnector-table-access__section-title">
						{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_TITLE') }}
					</div>
					<DifferLabel
						v-if="hasDifferentRules"
						:id="isReadOnly ? differentRulesNoteId : null"
						:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_DIFFER')"
						data-testid="biconnector-table-access-rules-differ"
					/>
					<div
						v-if="hasDifferentRules && !isReadOnly"
						:id="differentRulesNoteId"
						class="biconnector-table-access__keep"
						data-testid="biconnector-table-access-keep-rules"
					>
						<label :for="keepRulesId">{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_KEEP_RULES') }}</label>
						<Checkbox
							:id="keepRulesId"
							:modelValue="keepRoleRules"
							:size="CheckboxSize.Sm"
							data-testid="biconnector-table-access-keep-rules-checkbox"
							@update:modelValue="$store.commit('setKeepRoleRules', $event)"
						/>
					</div>
				</div>
				<div class="biconnector-table-access__hint-row">
					<div
						class="biconnector-table-access__hint"
						data-testid="biconnector-table-access-rules-description"
					>
						{{ hintText }}
					</div>
					<div
						class="biconnector-table-access__counter"
						data-testid="biconnector-table-access-rules-counter"
					>{{ ruleCounter }}</div>
				</div>
				<div
					v-if="areRulesReplaced"
					class="biconnector-table-access__replaced"
					data-testid="biconnector-table-access-rules-replaced"
				>{{ $Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_REPLACED') }}</div>
			</div>
			<div class="biconnector-table-access__rules-body">
				<div class="biconnector-table-access__rules-area" :class="{ '--empty': rules.length === 0 }">
					<ul v-if="rules.length > 0" class="biconnector-table-access__rules">
						<RuleItem
							v-for="rule in rules"
							:key="rule.id"
							:text="rule.text"
							:fieldCode="rule.fieldCode"
							:description="rule.description"
							:isLoading="rule.isLoading"
							:isMissing="rule.isMissing"
							:isFailed="rule.isFailed"
							:isReadOnly="isReadOnly"
							:isEditable="canEditRules && !rule.isLoading && !rule.isMissing && !rule.isFailed"
							@remove="removeRule(rule.id)"
							@edit="editRule(rule.id)"
						/>
					</ul>
					<div
						v-else
						class="biconnector-table-access__empty"
						data-testid="biconnector-table-access-rules-empty"
					>
						<span
							class="biconnector-table-access__empty-icon"
							aria-hidden="true"
							data-testid="biconnector-table-access-rules-empty-icon"
						>
							<BIcon :name="iconSet.FILTER" :size="40"/>
						</span>
						<span
							class="biconnector-table-access__empty-text"
							:class="{ '--dropped': areRulesDropped }"
						>{{ emptyText }}</span>
					</div>
				</div>
				<div
					v-if="!isReadOnly"
					class="biconnector-table-access__add-rule"
					:title="isRuleLimitReached ? ruleLimitHint : null"
				>
					<UiButton
						ref="addRuleButton"
						:text="$Bitrix.Loc.getMessage('BI_TABLE_ACCESS_POPUP_RULES_ADD')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE_ACCENT_2"
						wide
						:leftIcon="ButtonIcon.ADD"
						:state="isRuleLimitReached ? ButtonState.DISABLED : undefined"
						:dataset="{ testid: 'biconnector-table-access-rules-add' }"
						@click="addRule"
					/>
					<div
						v-if="isRuleLimitReached"
						:id="ruleLimitHintId"
						class="biconnector-table-access__hint"
						data-testid="biconnector-table-access-rules-limit"
					>{{ ruleLimitHint }}</div>
				</div>
			</div>
		</section>
	`,
};

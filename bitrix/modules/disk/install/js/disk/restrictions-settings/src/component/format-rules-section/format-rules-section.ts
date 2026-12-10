import { Loc } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
// The pictures of the outline set live in a bundle of their own, which the icon does not ask for.
import 'ui.icon-set.outline';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Label as UiLabel } from 'ui.system.label.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { HeadlineXs, Text2Xs, TextSm, TextXs } from 'ui.system.typography.vue';
import { Avatar } from 'ui.vue3.components.avatar';
import { AirButtonStyle, Button as UiButton, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';

import {
	type FormatRulePage,
	loadFormatRule,
	loadFormatRulePage,
} from '../../feature/load-format-rules/load-format-rules';
import { removeFormatRule } from '../../feature/remove-format-rule/remove-format-rule';
import { ConfirmDialog } from '../../lib/confirm-dialog/confirm-dialog';
import {
	type FormatPolicySnapshot,
	type FormatPreset,
} from '../../model/format-policy/types';
import { type FormatRule } from '../../model/format-rule/format-rule';
import { type AddresseeType } from '../../model/format-rule/types';
import { FormatRuleList } from '../../model/format-rule-list/format-rule-list';
import { EffectivePolicyDialog } from '../effective-policy-dialog/effective-policy-dialog';
import { FormatRuleEditor } from '../format-rule-editor/format-rule-editor';
import { QuotaPagination } from '../quota-pagination/quota-pagination';

import './format-rules-section.css';

export const FORMAT_RULES_PAGE_SIZE = 50;

const FIRST_PAGE = 1;
const AVATAR_SIZE = 32;
const ICON_SIZE = 20;
const META_SEPARATOR = ' \u00B7 ';

const TYPE_PHRASES: Record<AddresseeType, string> = {
	user: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_USER',
	department: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_DEPARTMENT',
	team: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_TEAM',
};

/**
 * The private rules under the global one: who has a rule of their own, how far it reaches, whether
 * it adds to the global rule or takes its place, and what it bans in the end. A rule is opened in
 * the editor from its row and removed from it after a question; the list is read anew after every
 * change, since the order of a page is the server's. The server lists the rules in the order they
 * were created, so a created rule is looked for on the last page.
 *
 * The rules of deactivated employees are kept by the server and not listed (AC-034).
 */
export const FormatRulesSection = defineComponent({
	name: 'DiskRestrictionsSettingsFormatRulesSection',
	components: {
		Alert,
		Avatar,
		BIcon,
		BLine,
		EffectivePolicyDialog,
		FormatRuleEditor,
		HeadlineXs,
		QuotaPagination,
		Text2Xs,
		TextSm,
		TextXs,
		UiButton,
		UiLabel,
	},
	props: {
		global: {
			type: Object as PropType<FormatPolicySnapshot>,
			required: true,
		},
		presetMap: {
			type: Array as PropType<FormatPreset[]>,
			default: (): FormatPreset[] => [],
		},
		departmentsAvailable: {
			type: Boolean,
			required: true,
		},
		teamsAvailable: {
			type: Boolean,
			required: true,
		},
		rulesLimit: {
			type: Number,
			required: true,
		},
		// The first page already asked for by the page, so the list does not wait for the policy.
		initialPage: {
			type: Object as PropType<Promise<[string | null, FormatRulePage | null]> | null>,
			default: null,
		},
	},
	// Whether an open editor holds a draft that closing the page would lose.
	emits: ['unsavedRuleChange'],
	// The asker reads through private fields of its own and stays out of the reactive state.
	setup(): {
		AirButtonStyle: typeof AirButtonStyle,
		AlertDesign: typeof AlertDesign,
		ButtonIcon: typeof ButtonIcon,
		ButtonSize: typeof ButtonSize,
		LabelSize: typeof LabelSize,
		LabelStyle: typeof LabelStyle,
		avatarSize: number,
		iconSize: number,
		confirmation: ConfirmDialog,
		}
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonIcon,
			ButtonSize,
			LabelSize,
			LabelStyle,
			avatarSize: AVATAR_SIZE,
			iconSize: ICON_SIZE,
			confirmation: new ConfirmDialog(),
		};
	},
	data(): {
		list: FormatRuleList,
		page: number,
		isLoaded: boolean,
		loadError: string | null,
		actionError: string | null,
		isEditorOpen: boolean,
		isEffectiveOpen: boolean,
		editedRule: FormatRule | null,
		opener: HTMLElement | null,
		readCount: number,
		}
	{
		const list = new FormatRuleList();
		list.setLimit(this.rulesLimit);

		return {
			list,
			page: FIRST_PAGE,
			isLoaded: false,
			loadError: null,
			actionError: null,
			isEditorOpen: false,
			isEffectiveOpen: false,
			editedRule: null,
			opener: null,
			readCount: 0,
		};
	},
	computed: {
		pageCount(): number
		{
			return pageOf(this.list.total);
		},
		isAddDisabled(): boolean
		{
			return !this.isLoaded || this.list.isLimitReached();
		},
		limitText(): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULES_LIMIT', {
				'#LIMIT#': String(this.rulesLimit),
			}) ?? '';
		},
	},
	async created(): Promise<void>
	{
		await this.readPage(FIRST_PAGE, this.initialPage);
	},
	beforeUnmount(): void
	{
		this.confirmation.destroy();
	},
	methods: {
		async readPage(
			page: number,
			pending: Promise<[string | null, FormatRulePage | null]> | null = null,
		): Promise<void>
		{
			this.readCount += 1;
			const read = this.readCount;

			const [message, loaded] = await (pending ?? loadFormatRulePage(page, FORMAT_RULES_PAGE_SIZE));

			// A page asked for while the answer travelled makes the answer stale.
			if (read !== this.readCount)
			{
				return;
			}

			if (loaded === null)
			{
				this.loadError = message;

				return;
			}

			// A page left empty by a removal gives way to the one before it.
			if (loaded.items.length === 0 && page > FIRST_PAGE && loaded.total > 0)
			{
				await this.readPage(pageOf(loaded.total));

				return;
			}

			this.list.applyPage(loaded);
			this.page = page;
			this.isLoaded = true;
			this.loadError = null;
		},
		async handlePageChange(page: number): Promise<void>
		{
			await this.readPage(page);
		},
		typeText(rule: FormatRule): string
		{
			return phrase(TYPE_PHRASES[rule.addressee?.type ?? 'user']);
		},
		metaText(rule: FormatRule): string
		{
			const parts = [this.typeText(rule)];
			if (rule.addressee !== null && rule.addressee.type !== 'user')
			{
				parts.push(phrase(rule.includeNested
					? 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_NESTED_SHORT'
					: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_ONLY_SHORT'));
			}

			parts.push(phrase(rule.mode === 'replace'
				? 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_REPLACE_SHORT'
				: 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_APPEND_SHORT'));

			return parts.join(META_SEPARATOR);
		},
		// What the addressee ends up banned from, counted against the saved global rule.
		totalText(rule: FormatRule): string
		{
			const breakdown = rule.breakdown(this.global);
			const count = breakdown.total.length;
			const noExtension = breakdown.noExtension.total;

			if (count === 0)
			{
				return phrase(noExtension
					? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_NO_EXTENSION'
					: 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EMPTY');
			}

			return Loc.getMessage(noExtension
				? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS_AND_NO_EXTENSION'
				: 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS', { '#COUNT#': String(count) }) ?? '';
		},
		iconName(rule: FormatRule): string
		{
			return rule.addressee?.type === 'team' ? Outline.TEAMS : Outline.DEPARTMENT;
		},
		isUser(rule: FormatRule): boolean
		{
			return rule.addressee?.type === 'user';
		},
		avatarOptions(rule: FormatRule): { size: number, userName: string, userpicPath: string }
		{
			return {
				size: AVATAR_SIZE,
				userName: rule.addressee?.title ?? '',
				userpicPath: rule.addressee?.avatar ?? '',
			};
		},
		editLabel(rule: FormatRule): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_EDIT_ARIA', { '#TITLE#': rule.addressee?.title ?? '' }) ?? '';
		},
		removeLabel(rule: FormatRule): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_ARIA', { '#TITLE#': rule.addressee?.title ?? '' }) ?? '';
		},
		handleAdd(): void
		{
			this.openEditor(null);
		},
		handleEdit(rule: FormatRule): void
		{
			this.openEditor(rule);
		},
		// The keyboard comes back to what opened the editor once the editor is gone.
		openEditor(rule: FormatRule | null): void
		{
			const opener = document.activeElement;

			this.actionError = null;
			this.editedRule = rule;
			this.opener = opener instanceof HTMLElement ? opener : null;
			this.isEditorOpen = true;
		},
		closeEditor(): void
		{
			this.isEditorOpen = false;
			this.editedRule = null;
			this.returnFocus();
		},
		// The row shows the rule as it was stored at once, without waiting for the page to be read again.
		async handleSaved(rule: FormatRule | null): Promise<void>
		{
			const isCreated = this.editedRule === null;
			if (rule !== null)
			{
				this.list.replace(rule);
			}

			this.closeEditor();
			await this.readPage(isCreated ? pageOf(this.list.total + 1) : this.page);
		},
		handleCheckEmployee(): void
		{
			const opener = document.activeElement;

			this.actionError = null;
			this.opener = opener instanceof HTMLElement ? opener : null;
			this.isEffectiveOpen = true;
		},
		closeEffective(): void
		{
			this.isEffectiveOpen = false;
			this.returnFocus();
		},
		// A rule the effective policy came from opens in the editor in place of the check.
		async handleEffectiveRule(ruleId: number): Promise<void>
		{
			this.isEffectiveOpen = false;
			await this.handleOpenRule(ruleId);
		},
		returnFocus(): void
		{
			const opener = this.opener;
			this.opener = null;
			void this.$nextTick((): void => {
				if (opener !== null && document.contains(opener))
				{
					opener.focus();
				}
			});
		},
		// The addressee already has a rule: the editor gives way to that rule, wherever it stands in the list.
		async handleOpenRule(ruleId: number): Promise<void>
		{
			const [message, rule] = await loadFormatRule(ruleId);
			if (rule === null)
			{
				this.actionError = message;

				return;
			}

			this.isEditorOpen = false;
			await this.$nextTick();
			this.editedRule = rule;
			this.isEditorOpen = true;
		},
		async handleRemove(rule: FormatRule): Promise<void>
		{
			if (rule.id === null)
			{
				return;
			}

			this.actionError = null;

			const isConfirmed = await this.confirmation.ask({
				title: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_CONFIRM_TITLE'),
				message: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_CONFIRM_TEXT', {
					'#TITLE#': rule.addressee?.title ?? '',
				}) ?? '',
				box: 'disk-restrictions-rules-delete-confirm-box',
				confirm: {
					text: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_CONFIRM_OK'),
					testId: 'disk-restrictions-rules-delete-confirm-btn',
				},
				cancel: {
					text: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_CANCEL'),
					testId: 'disk-restrictions-rules-delete-cancel-btn',
				},
				// The row goes away with the rule, and the keyboard with it: the button of the list takes it.
				focusBack: (isRemoved: boolean): HTMLElement | null => (isRemoved ? this.addButton() : null),
			});

			if (!isConfirmed)
			{
				return;
			}

			const message = await removeFormatRule(rule.id);
			if (message !== null)
			{
				this.actionError = message;
				LiveAnnouncer.announce(message);

				return;
			}

			this.list.remove(rule.id);
			LiveAnnouncer.announce(phrase('DISK_RESTRICTIONS_SETTINGS_RULE_DELETED_ANNOUNCE'));
			await this.readPage(this.page);
		},
		addButton(): HTMLElement | null
		{
			return this.$el?.querySelector?.('[data-testid="disk-restrictions-rules-add-btn"]') ?? null;
		},
	},
	template: `
		<section class="disk-restrictions-settings-rules" data-testid="disk-restrictions-rules-section-box">
			<div class="disk-restrictions-settings-rules__head">
				<div class="disk-restrictions-settings-rules__title">
					<HeadlineXs tag="h2" data-testid="disk-restrictions-rules-title">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULES_TITLE') }}
					</HeadlineXs>
					<Text2Xs class="disk-restrictions-settings-rules__hint" data-testid="disk-restrictions-rules-hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULES_HINT') }}
					</Text2Xs>
				</div>
				<div class="disk-restrictions-settings-rules__head-actions">
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_RULES_CHECK_USER')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.MEDIUM"
					:dataset="{ testid: 'disk-restrictions-rules-check-user-btn' }"
					@click="handleCheckEmployee"
				/>
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_RULES_ADD')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.MEDIUM"
					:leftIcon="ButtonIcon.ADD_M"
					:disabled="isAddDisabled"
					:dataset="{ testid: 'disk-restrictions-rules-add-btn' }"
					@click="handleAdd"
				/>
				</div>
			</div>
			<Text2Xs
				v-if="isLoaded && list.isLimitReached() && rulesLimit > 0"
				class="disk-restrictions-settings-rules__hint"
				data-testid="disk-restrictions-rules-limit"
			>
				{{ limitText }}
			</Text2Xs>
			<div v-if="!isLoaded && loadError === null" class="disk-restrictions-settings-rules__loading">
				<BLine :width="320" :height="14"/>
				<BLine :width="220" :height="14"/>
			</div>
			<Alert
				v-else-if="loadError !== null"
				:design="AlertDesign.tintedAlert"
				data-testid="disk-restrictions-rules-load-error"
			>
				{{ loadError }}
			</Alert>
			<TextSm
				v-else-if="list.items.length === 0"
				class="disk-restrictions-settings-rules__empty"
				data-testid="disk-restrictions-rules-empty"
			>
				{{ loc('DISK_RESTRICTIONS_SETTINGS_RULES_EMPTY') }}
			</TextSm>
			<ul v-else class="disk-restrictions-settings-rules__list" data-testid="disk-restrictions-rules-list">
				<li
					v-for="rule in list.items"
					:key="rule.id"
					class="disk-restrictions-settings-rules__row"
					:data-testid="'disk-restrictions-rules-row-' + rule.id"
				>
					<Avatar
						v-if="isUser(rule)"
						:options="avatarOptions(rule)"
						aria-hidden="true"
					/>
					<span
						v-else
						class="disk-restrictions-settings-rules__icon"
						aria-hidden="true"
						data-testid="disk-restrictions-rules-row-icon"
					>
						<BIcon :name="iconName(rule)" :size="iconSize"/>
					</span>
					<div class="disk-restrictions-settings-rules__identity">
						<div class="disk-restrictions-settings-rules__name-row">
							<TextSm
								tag="button"
								type="button"
								class="disk-restrictions-settings-rules__name"
								wrap="truncate"
								:aria-label="editLabel(rule)"
								data-testid="disk-restrictions-rules-row-name"
								@click="handleEdit(rule)"
							>
								{{ rule.addressee?.title ?? '' }}
							</TextSm>
							<UiLabel
								v-if="rule.addressee !== null && !rule.addressee.isAvailable"
								:value="loc('DISK_RESTRICTIONS_SETTINGS_RULE_UNAVAILABLE')"
								:style="LabelStyle.FILLED"
								:size="LabelSize.SM"
								data-testid="disk-restrictions-rules-row-unavailable"
							/>
						</div>
						<Text2Xs class="disk-restrictions-settings-rules__meta" data-testid="disk-restrictions-rules-row-meta">
							{{ metaText(rule) }}
						</Text2Xs>
						<Text2Xs class="disk-restrictions-settings-rules__meta" data-testid="disk-restrictions-rules-row-total">
							{{ totalText(rule) }}
						</Text2Xs>
					</div>
					<UiButton
						:text="removeLabel(rule)"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:size="ButtonSize.EXTRA_SMALL"
						:leftIcon="ButtonIcon.REMOVE"
						:dataset="{ testid: 'disk-restrictions-rules-row-delete-btn' }"
						collapsed
						@click="handleRemove(rule)"
					/>
				</li>
			</ul>
			<Alert
				v-if="actionError !== null"
				:design="AlertDesign.tintedAlert"
				role="alert"
				data-testid="disk-restrictions-rules-action-error"
			>
				{{ actionError }}
			</Alert>
			<QuotaPagination
				v-if="pageCount > 1"
				:page="page"
				:pageCount="pageCount"
				:label="loc('DISK_RESTRICTIONS_SETTINGS_RULES_PAGES_ARIA')"
				testIdPrefix="disk-restrictions-rules"
				@pageChange="handlePageChange"
			/>
			<EffectivePolicyDialog
				v-if="isEffectiveOpen"
				@close="closeEffective"
				@openRule="handleEffectiveRule"
			/>
			<FormatRuleEditor
				v-if="isEditorOpen"
				:rule="editedRule"
				:global="global"
				:presetMap="presetMap"
				:departmentsAvailable="departmentsAvailable"
				:teamsAvailable="teamsAvailable"
				@saved="handleSaved"
				@close="closeEditor"
				@openRule="handleOpenRule"
				@unsavedChange="$emit('unsavedRuleChange', $event)"
			/>
		</section>
	`,
});

// The page a rule at this position of the list stands on; an empty list still has its first page.
function pageOf(position: number): number
{
	return Math.max(FIRST_PAGE, Math.ceil(position / FORMAT_RULES_PAGE_SIZE));
}

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

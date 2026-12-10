import { Dom, Loc } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { Dialog as DialogShell, type DialogOptions } from 'ui.system.dialog';
import { RadioButton, RadioButtonSize } from 'ui.system.radiobutton.vue';
// The Vue controls live inside the bundles of their vanilla extensions, which their own Vue
// extensions do not ask for.
import 'ui.system.checkbox';
import 'ui.system.radiobutton';
import { Text2Xs, TextSm, TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { saveFormatRule } from '../../feature/save-format-rule/save-format-rule';
import { ConfirmDialog } from '../../lib/confirm-dialog/confirm-dialog';
import { returnFocusIfLost } from '../../lib/return-focus/return-focus';
import { FormatPolicy } from '../../model/format-policy/format-policy';
import {
	type FormatPolicySnapshot,
	type FormatPreset,
} from '../../model/format-policy/types';
import { FormatRule } from '../../model/format-rule/format-rule';
import {
	type Addressee,
	type AddresseeType,
	type FormatRuleBreakdown,
	type FormatRuleMode,
} from '../../model/format-rule/types';
import { AddresseeSelector } from '../addressee-selector/addressee-selector';
import { FormatChips } from '../format-chips/format-chips';
import { FormatInput } from '../format-input/format-input';

import './format-rule-editor.css';

const DIALOG_WIDTH = 640;

const RULE_PREFIX = 'rule';

const ADDRESSEE_INPUT_ID = 'disk-restrictions-rule-addressee-input';
const ADDRESSEE_ERROR_ID = 'disk-restrictions-rule-addressee-error';
const SCOPE_ERROR_ID = 'disk-restrictions-rule-scope-error';
const FORMATS_HINT_ID = 'disk-restrictions-rule-formats-hint';
const NO_EXTENSION_ID = 'disk-restrictions-rule-no-extension';
const SCOPE_GROUP = 'disk-restrictions-rule-scope';
const MODE_GROUP = 'disk-restrictions-rule-mode';

type WideDialogOptions = DialogOptions & { width: number };

const REPLACE_HINT_PHRASES: Record<AddresseeType, string> = {
	user: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_HINT_USER',
	department: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_HINT_DEPARTMENT',
	team: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_HINT_TEAM',
};

const REPLACE_EMPTY_PHRASES: Record<AddresseeType, string> = {
	user: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_USER',
	department: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_DEPARTMENT',
	team: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_TEAM',
};

// Only rules of the same level are summed up, so a node speaks of its own kind (AC-038, AC-039).
const REPLACE_WARNING_PHRASES: Partial<Record<AddresseeType, string>> = {
	department: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_WARNING_DEPARTMENT',
	team: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_WARNING_TEAM',
};

type ScopePhrases = { only: string, nested: string };

// A department and a team both have nested nodes to reach (AC-010).
const SCOPE_PHRASES: Partial<Record<AddresseeType, ScopePhrases>> = {
	department: {
		only: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_ONLY_DEPARTMENT',
		nested: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_NESTED_DEPARTMENT',
	},
	team: {
		only: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_ONLY_TEAM',
		nested: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_NESTED_TEAM',
	},
};

type Duplicate = {
	ruleId: number,
	message: string,
};

/**
 * The dialog a private rule is created and changed in: whom it is for, how far it reaches in the
 * structure, whether it adds to the global rule or takes its place, and what it bans - with what the
 * addressee ends up banned from shown apart: what comes from the global rule, what the rule adds and
 * the result.
 *
 * The lists are edited by the same field and chips as the global rule, through a policy of their own
 * standing in for the lists of the rule. A refusal keeps everything entered where it was.
 *
 * The frame has no cross and does not close by Esc on its own: closing goes through one place that
 * asks first when something was changed. While a save is on its way the form stands still: nothing
 * entered then would reach the server, and a closed editor would never hear the answer.
 */
export const FormatRuleEditor = defineComponent({
	name: 'DiskRestrictionsSettingsFormatRuleEditor',
	components: {
		AddresseeSelector,
		Alert,
		Checkbox,
		FormatChips,
		FormatInput,
		RadioButton,
		Text2Xs,
		TextSm,
		TextXs,
		UiButton,
	},
	props: {
		// A stored rule, or nothing where a rule is being created.
		rule: {
			type: Object as PropType<FormatRule | null>,
			default: null,
		},
		// The saved global rule, which the breakdown of the rule is counted against.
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
	},
	emits: ['saved', 'close', 'openRule', 'unsavedChange'],
	// The frame and the asker read through private fields of their own and stay out of the reactive state.
	setup(): {
		AirButtonStyle: typeof AirButtonStyle,
		AlertDesign: typeof AlertDesign,
		ButtonSize: typeof ButtonSize,
		CheckboxSize: typeof CheckboxSize,
		RadioButtonSize: typeof RadioButtonSize,
		rulePrefix: string,
		addresseeInputId: string,
		addresseeErrorId: string,
		scopeErrorId: string,
		formatsHintId: string,
		noExtensionId: string,
		scopeGroup: string,
		modeGroup: string,
		content: HTMLElement,
		shell: DialogShell | null,
		confirmation: ConfirmDialog,
		}
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			CheckboxSize,
			RadioButtonSize,
			rulePrefix: RULE_PREFIX,
			addresseeInputId: ADDRESSEE_INPUT_ID,
			addresseeErrorId: ADDRESSEE_ERROR_ID,
			scopeErrorId: SCOPE_ERROR_ID,
			formatsHintId: FORMATS_HINT_ID,
			noExtensionId: NO_EXTENSION_ID,
			scopeGroup: SCOPE_GROUP,
			modeGroup: MODE_GROUP,
			content: Dom.create('div', {
				props: { className: 'disk-restrictions-settings-rule-editor' },
				attrs: { 'data-testid': 'disk-restrictions-rule-editor-box' },
			}),
			shell: null,
			confirmation: new ConfirmDialog(),
		};
	},
	data(): {
		draft: FormatRule,
		lists: FormatPolicy,
		addresseeError: string | null,
		isScopeChosen: boolean,
		scopeError: string | null,
		formError: string | null,
		duplicate: Duplicate | null,
		isSaving: boolean,
		}
	{
		const draft = this.rule === null ? new FormatRule() : FormatRule.fromData(this.rule.toData());
		const lists = new FormatPolicy();
		lists.setPresetMap(this.presetMap);
		lists.applySnapshot({
			version: 0,
			extensions: [...draft.extensions],
			presets: [...draft.presets],
			blockNoExtension: draft.blockNoExtension,
			savedAt: 0,
		});

		return {
			draft,
			lists,
			addresseeError: null,
			// A stored rule carries the scope it was saved with; a new one has none until it is chosen (AC-010).
			isScopeChosen: draft.id !== null,
			scopeError: null,
			formError: null,
			duplicate: null,
			isSaving: false,
		};
	},
	computed: {
		isEditing(): boolean
		{
			return this.draft.id !== null;
		},
		// The rule as it would be saved: the lists are edited apart and joined here.
		composed(): FormatRule
		{
			return FormatRule.fromData({
				...this.draft.toData(),
				extensions: [...this.lists.extensions],
				presets: [...this.lists.presets],
				blockNoExtension: this.lists.blockNoExtension,
			});
		},
		hasUnsavedChanges(): boolean
		{
			return this.draft.isDirty() || this.lists.isDirty();
		},
		// Changes only when the content of the form does, unlike the object it is made of.
		composedSnapshot(): string
		{
			return JSON.stringify(this.composed.toData());
		},
		addresseeType(): AddresseeType | null
		{
			return this.draft.addressee?.type ?? null;
		},
		scopePhrases(): ScopePhrases | null
		{
			return this.addresseeType === null ? null : (SCOPE_PHRASES[this.addresseeType] ?? null);
		},
		hasScope(): boolean
		{
			return this.scopePhrases !== null;
		},
		addresseeLabel(): string
		{
			return phrase(this.departmentsAvailable
				? 'DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_LABEL'
				: 'DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_USER_LABEL');
		},
		scopeOptions(): { value: boolean, text: string, testId: string }[]
		{
			if (this.scopePhrases === null)
			{
				return [];
			}

			return [
				{
					value: false,
					text: phrase(this.scopePhrases.only),
					testId: 'disk-restrictions-rule-scope-only',
				},
				{
					value: true,
					text: phrase(this.scopePhrases.nested),
					testId: 'disk-restrictions-rule-scope-nested',
				},
			];
		},
		modeOptions(): { value: FormatRuleMode, text: string, testId: string }[]
		{
			return [
				{
					value: 'append',
					text: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_MODE_APPEND'),
					testId: 'disk-restrictions-rule-mode-append',
				},
				{
					value: 'replace',
					text: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_MODE_REPLACE'),
					testId: 'disk-restrictions-rule-mode-replace',
				},
			];
		},
		breakdown(): FormatRuleBreakdown
		{
			return this.composed.breakdown(this.global);
		},
		summaryFromGlobal(): string
		{
			if (this.draft.mode === 'replace')
			{
				return phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_GLOBAL_OFF');
			}

			return describeList(this.breakdown.fromGlobal, this.breakdown.noExtension.fromGlobal);
		},
		summaryOwn(): string
		{
			return describeList(this.breakdown.own, this.breakdown.noExtension.own);
		},
		summaryTotal(): string
		{
			return describeList(this.breakdown.total, this.breakdown.noExtension.total);
		},
		/**
		 * What a replacement means for the addressee, said before it is saved (AC-018). An empty one
		 * is said in the words of SC-003.
		 */
		replaceHint(): string | null
		{
			if (this.draft.mode !== 'replace' || this.addresseeType === null)
			{
				return null;
			}

			return phrase(this.composed.isEmpty()
				? REPLACE_EMPTY_PHRASES[this.addresseeType]
				: REPLACE_HINT_PHRASES[this.addresseeType]);
		},
		replaceWarning(): string | null
		{
			const code = this.addresseeType === null ? undefined : REPLACE_WARNING_PHRASES[this.addresseeType];

			return this.draft.mode === 'replace' && code !== undefined ? phrase(code) : null;
		},
		title(): string
		{
			return phrase(this.isEditing ? 'DISK_RESTRICTIONS_SETTINGS_RULE_EDIT_TITLE' : 'DISK_RESTRICTIONS_SETTINGS_RULE_ADD_TITLE');
		},
	},
	watch: {
		hasUnsavedChanges(isUnsaved: boolean): void
		{
			this.$emit('unsavedChange', isUnsaved);
		},
		composedSnapshot(): void
		{
			// A refusal answers the rule it was given for; an edit makes it an answer to nothing.
			this.formError = null;
		},
	},
	mounted(): void
	{
		const options: WideDialogOptions = {
			title: this.title,
			content: this.content,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			hasCloseButton: false,
			closeByEsc: false,
			// The picker of the addressee and the menu of presets are windows of their own outside this one.
			closeByClickOutside: false,
		};

		const shell = new DialogShell(options);
		shell.subscribe('onHide', (): void => {
			this.$emit('close');
		});

		this.shell = shell;
		shell.show();

		this.focusFirstField();
	},
	beforeUnmount(): void
	{
		// The draft goes away with the editor, and nothing is left unsaved behind it.
		if (this.hasUnsavedChanges)
		{
			this.$emit('unsavedChange', false);
		}

		this.confirmation.destroy();
		this.shell?.unsubscribeAll('onHide');
		this.shell?.hide();
		this.shell = null;
	},
	methods: {
		handleAddressee(addressee: Addressee): void
		{
			this.draft.setAddressee(addressee);
			this.draft.setIncludeNested(false);
			this.isScopeChosen = false;
			this.scopeError = null;

			this.addresseeError = null;
			this.duplicate = null;
		},
		handleScope(includeNested: boolean): void
		{
			this.draft.setIncludeNested(includeNested);
			this.isScopeChosen = true;
			this.scopeError = null;
		},
		handleMode(mode: FormatRuleMode): void
		{
			this.draft.setMode(mode);
		},
		handleNoExtension(value: boolean): void
		{
			this.lists.setBlockNoExtension(value);
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape')
			{
				return;
			}

			event.preventDefault();
			void this.requestClose();
		},
		/**
		 * Closing with edits asks first; the answer no leaves the dialog as it was.
		 */
		async requestClose(): Promise<void>
		{
			if (this.isSaving)
			{
				return;
			}

			if (this.hasUnsavedChanges)
			{
				const isConfirmed = await this.confirmation.ask({
					title: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TITLE'),
					message: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TEXT'),
					box: 'disk-restrictions-rule-unsaved-confirm-box',
					confirm: { text: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CONFIRM'), testId: 'disk-restrictions-rule-unsaved-confirm-btn' },
					cancel: { text: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CANCEL'), testId: 'disk-restrictions-rule-unsaved-cancel-btn' },
				});

				if (!isConfirmed)
				{
					return;
				}
			}

			this.$emit('close');
		},
		async handleSubmit(): Promise<void>
		{
			if (this.isSaving)
			{
				return;
			}

			this.formError = null;
			this.duplicate = null;

			// The scope of a department or a team is chosen explicitly and never assumed (AC-010).
			if (this.hasScope && !this.isScopeChosen)
			{
				this.scopeError = phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_REQUIRED');
				LiveAnnouncer.announce(this.scopeError);

				return;
			}

			const pressed = document.activeElement;
			this.isSaving = true;

			const result = await saveFormatRule(this.composed, this.confirmEmptyReplace);

			this.isSaving = false;

			if (result.status === 'saved')
			{
				LiveAnnouncer.announce(phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SAVED_ANNOUNCE'));
				this.$emit('saved', result.rule);

				return;
			}

			switch (result.status)
			{
				case 'invalid':
					this.showFault(result.reason === 'no-addressee', result.message);
					break;
				case 'refused-addressee':
					this.showFault(true, result.message);
					break;
				case 'duplicate':
					this.duplicate = { ruleId: result.ruleId, message: result.message };
					LiveAnnouncer.announce(result.message);
					break;
				case 'failed':
					this.formError = describeFailure(result.message, [...result.rejectedExtensions, ...result.rejectedPresets]);
					LiveAnnouncer.announce(this.formError);
					break;
				default:
					break;
			}

			void this.$nextTick((): void => {
				returnFocusIfLost(pressed);
			});
		},
		showFault(isAddressee: boolean, message: string): void
		{
			if (isAddressee)
			{
				this.addresseeError = message;
			}
			else
			{
				this.formError = message;
			}

			LiveAnnouncer.announce(message);
		},
		confirmEmptyReplace(): Promise<boolean>
		{
			return this.confirmation.ask({
				title: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_EMPTY_REPLACE_TITLE'),
				message: this.replaceHint ?? phrase('DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_USER'),
				box: 'disk-restrictions-rule-empty-replace-confirm-box',
				confirm: {
					text: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_EMPTY_REPLACE_OK'),
					testId: 'disk-restrictions-rule-empty-replace-confirm-btn',
				},
				cancel: {
					text: phrase('DISK_RESTRICTIONS_SETTINGS_RULE_CANCEL'),
					testId: 'disk-restrictions-rule-empty-replace-cancel-btn',
				},
			});
		},
		handleOpenExisting(): void
		{
			if (this.duplicate !== null)
			{
				this.$emit('openRule', this.duplicate.ruleId);
			}
		},
		focusFirstField(): void
		{
			const selector = this.$refs.addressee as { focus?: () => void } | undefined;
			if (!this.isEditing && selector?.focus)
			{
				selector.focus();

				return;
			}

			(this.content.querySelector('input[type="radio"]:checked') as HTMLElement | null)?.focus();
		},
	},
	template: `
		<Teleport :to="content">
			<div class="disk-restrictions-settings-rule-editor__body" @keydown="handleKeydown">
				<div class="disk-restrictions-settings-rule-editor__field" data-testid="disk-restrictions-rule-addressee-box">
					<TextSm tag="label" class="disk-restrictions-settings-rule-editor__label" :for="addresseeInputId">
						{{ addresseeLabel }}
					</TextSm>
					<AddresseeSelector
						ref="addressee"
						:modelValue="draft.addressee"
						:departmentsAvailable="departmentsAvailable"
						:teamsAvailable="teamsAvailable"
						:disabled="isEditing || isSaving"
						:inputId="addresseeInputId"
						:invalid="addresseeError !== null"
						:describedBy="addresseeError === null ? '' : addresseeErrorId"
						@update:modelValue="handleAddressee"
					/>
					<Text2Xs
						v-if="addresseeError !== null"
						:id="addresseeErrorId"
						class="disk-restrictions-settings-rule-editor__error"
						data-testid="disk-restrictions-rule-addressee-error"
					>
						{{ addresseeError }}
					</Text2Xs>
				</div>
				<fieldset
					v-if="hasScope"
					class="disk-restrictions-settings-rule-editor__group"
					data-testid="disk-restrictions-rule-scope-box"
				>
					<TextSm tag="legend" class="disk-restrictions-settings-rule-editor__label">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_LEGEND') }}
					</TextSm>
					<div v-for="option in scopeOptions" :key="option.testId" class="disk-restrictions-settings-rule-editor__option">
						<RadioButton
							:id="option.testId"
							:group="scopeGroup"
							:modelValue="isScopeChosen && draft.includeNested === option.value"
							:disabled="isSaving"
							:aria-invalid="scopeError === null ? null : 'true'"
							:aria-describedby="scopeError === null ? null : scopeErrorId"
							:size="RadioButtonSize.Md"
							:data-testid="option.testId"
							@update:modelValue="handleScope(option.value)"
						/>
						<TextXs tag="label" :for="option.testId">{{ option.text }}</TextXs>
					</div>
					<Text2Xs
						v-if="scopeError !== null"
						:id="scopeErrorId"
						class="disk-restrictions-settings-rule-editor__error"
						data-testid="disk-restrictions-rule-scope-error"
					>
						{{ scopeError }}
					</Text2Xs>
				</fieldset>
				<fieldset class="disk-restrictions-settings-rule-editor__group" data-testid="disk-restrictions-rule-mode-box">
					<TextSm tag="legend" class="disk-restrictions-settings-rule-editor__label">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_MODE_LEGEND') }}
					</TextSm>
					<div v-for="option in modeOptions" :key="option.testId" class="disk-restrictions-settings-rule-editor__option">
						<RadioButton
							:id="option.testId"
							:group="modeGroup"
							:modelValue="draft.mode === option.value"
							:disabled="isSaving"
							:size="RadioButtonSize.Md"
							:data-testid="option.testId"
							@update:modelValue="handleMode(option.value)"
						/>
						<TextXs tag="label" :for="option.testId">{{ option.text }}</TextXs>
					</div>
				</fieldset>
				<Alert
					v-if="replaceHint !== null"
					:design="replaceWarning === null ? AlertDesign.tinted : AlertDesign.tintedWarning"
					data-testid="disk-restrictions-rule-replace-hint"
				>
					<div class="disk-restrictions-settings-rule-editor__notes">
						<TextSm>{{ replaceHint }}</TextSm>
						<TextSm v-if="replaceWarning !== null" data-testid="disk-restrictions-rule-replace-warning">
							{{ replaceWarning }}
						</TextSm>
					</div>
				</Alert>
				<div class="disk-restrictions-settings-rule-editor__field" data-testid="disk-restrictions-rule-formats-box">
					<TextSm class="disk-restrictions-settings-rule-editor__label">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_FORMATS_LABEL') }}
					</TextSm>
					<Text2Xs :id="formatsHintId" class="disk-restrictions-settings-rule-editor__hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_LIST_HINT') }}
					</Text2Xs>
					<FormatInput
						:policy="lists"
						:hintId="formatsHintId"
						:testIdPrefix="rulePrefix"
						:idPrefix="rulePrefix"
						:disabled="isSaving"
					/>
					<FormatChips :policy="lists" :testIdPrefix="rulePrefix" :idPrefix="rulePrefix" :disabled="isSaving"/>
					<div class="disk-restrictions-settings-rule-editor__option">
						<Checkbox
							:id="noExtensionId"
							:modelValue="lists.blockNoExtension"
							:disabled="isSaving"
							:size="CheckboxSize.Md"
							data-testid="disk-restrictions-rule-no-extension-checkbox"
							@update:modelValue="handleNoExtension"
						/>
						<TextXs tag="label" :for="noExtensionId">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_NO_EXTENSION') }}
						</TextXs>
					</div>
				</div>
				<dl class="disk-restrictions-settings-rule-editor__summary" data-testid="disk-restrictions-rule-summary-box">
					<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_GLOBAL') }}</TextXs>
					<TextXs tag="dd" data-testid="disk-restrictions-rule-summary-global">{{ summaryFromGlobal }}</TextXs>
					<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_OWN') }}</TextXs>
					<TextXs tag="dd" data-testid="disk-restrictions-rule-summary-own">{{ summaryOwn }}</TextXs>
					<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_TOTAL') }}</TextXs>
					<TextXs tag="dd" data-testid="disk-restrictions-rule-summary-total">{{ summaryTotal }}</TextXs>
				</dl>
				<Alert
					v-if="duplicate !== null"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-rule-duplicate"
				>
					<div class="disk-restrictions-settings-rule-editor__notes">
						<TextSm>{{ duplicate.message }}</TextSm>
						<UiButton
							:text="loc('DISK_RESTRICTIONS_SETTINGS_RULE_OPEN_EXISTING')"
							:style="AirButtonStyle.OUTLINE"
							:size="ButtonSize.SMALL"
							:dataset="{ testid: 'disk-restrictions-rule-open-existing-btn' }"
							@click="handleOpenExisting"
						/>
					</div>
				</Alert>
				<Alert
					v-if="formError !== null"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-rule-error"
				>
					{{ formError }}
				</Alert>
				<div class="disk-restrictions-settings-rule-editor__actions" data-testid="disk-restrictions-rule-actions-box">
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_RULE_CANCEL')"
						:style="AirButtonStyle.OUTLINE"
						:size="ButtonSize.LARGE"
						:disabled="isSaving"
						:dataset="{ testid: 'disk-restrictions-rule-cancel-btn' }"
						@click="requestClose"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_SAVE')"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:loading="isSaving"
						:dataset="{ testid: 'disk-restrictions-rule-save-btn' }"
						@click="handleSubmit"
					/>
				</div>
			</div>
		</Teleport>
	`,
});

// A list of what is banned, the files without an extension among it, or a word that nothing is.
function describeList(extensions: string[], noExtension: boolean): string
{
	const items = [...extensions];
	if (noExtension)
	{
		items.push(phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NO_EXTENSION_ITEM'));
	}

	return items.length === 0 ? phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NOTHING') : items.join(', ');
}

function describeFailure(message: string, rejected: string[]): string
{
	if (rejected.length === 0)
	{
		return message;
	}

	return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_SAVE_REJECTED', {
		'#MESSAGE#': message,
		'#ITEMS#': rejected.join(', '),
	}) ?? '';
}

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

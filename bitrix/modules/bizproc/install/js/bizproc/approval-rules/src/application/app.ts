import { Loc } from 'main.core';
import { BLine } from 'ui.system.skeleton.vue';
import { HeadlineMd, Text3Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { AssignedSets } from '../component/assigned-sets/assigned-sets';
import { Assignment } from '../component/assignment/assignment';
import { RuleEditor } from '../component/rule-editor/rule-editor';
import { RuleList } from '../component/rule-list/rule-list';
import { SelectField, type SelectOption } from '../component/select-field/select-field';
import { type SuggestedRules, SuggestRules } from '../component/suggest-rules/suggest-rules';
import { Switches } from '../component/switches/switches';
import { TextMode } from '../component/text-mode/text-mode';
import {
	type ApprovalRulesState,
	type Assignment as AssignmentRow,
	type DocumentField,
	type DocumentTypeOption,
	type Rule,
	type RuleSet,
	type ValidationError,
} from '../const/types';
import { loadAssignable } from '../feature/assign-set/assign-set';
import { loadState } from '../feature/load-set/load-set';
import { saveSet } from '../feature/save-set/save-set';
import { setAutomationEnabled, setNotifyEnabled } from '../feature/switch-approval/switch-approval';
import { addAssignment, removeAssignment } from '../lib/assignment-list/assignment-list';
import { notifyError } from '../lib/notify/notify';
import { orderRules, replaceRule } from '../lib/rule-order/rule-order';

import './app.css';

type AppData = {
	loading: boolean,
	saving: boolean,
	loadFailed: boolean,
	/** the type the fields are asked for; null while the employee has no type to write rules for */
	documentType: string | null,
	typeSwitching: boolean,
	set: RuleSet | null,
	userSwitch: boolean,
	notifySwitch: boolean,
	/** a switch being written takes no second press: the answer of the first one decides where it stands */
	userSwitchBusy: boolean,
	notifySwitchBusy: boolean,
	isAiEnabled: boolean,
	assignedSets: RuleSet[],
	fields: DocumentField[],
	/** the fields of every type the employee has already looked at, so a return to one costs nothing */
	fieldsByType: Map<string, DocumentField[]>,
	/** who the own set may be handed to; read beside the set, it depends on nothing in it */
	assignableIds: number[],
	errors: ValidationError[],
	editedRuleId: string | null,
	isUnsaved: boolean,
	/** how many decisions each suggested rule rests on, until the set is saved or read again */
	basisByClientId: Map<string, number>,
};

/** The set the employee edits before they ever saved one. */
function emptySet(): RuleSet
{
	return {
		id: null,
		ownerId: null,
		name: Loc.getMessage('BIZPROC_APPROVAL_RULES_DEFAULT_NAME') ?? '',
		isActive: true,
		assignedBy: null,
		rules: [],
		assignedTo: [],
	};
}

/**
 * The editor of the personal rules of automatic approval: the set of the employee, the order its rules
 * are parsed in and the two switches that say whether the automation acts at all and whether the
 * employee hears about its decisions.
 */
export const App = defineComponent({
	name: 'BizprocApprovalRulesApp',
	components: {
		AssignedSets,
		Assignment,
		BLine,
		RuleEditor,
		RuleList,
		SelectField,
		SuggestRules,
		Switches,
		TextMode,
		UiButton,
		BxHeadlineMd: HeadlineMd,
		BxTextSm: TextSm,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		/** the document types the surface that opened the editor offers; the employee picks one of them */
		documentTypes: {
			type: Array as PropType<DocumentTypeOption[]>,
			default: () => [],
		},
		/** the editor closes the surface it was opened on - the slider owns it, not the application */
		onClose: {
			type: Function,
			default: null,
		},
	},
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	data(): AppData
	{
		return {
			loading: true,
			saving: false,
			loadFailed: false,
			// the first of the offered types leads: the mode of the description and the fields of a rule
			// are both about a type, and an editor that opens on none of them offers neither
			documentType: this.documentTypes[0]?.id ?? null,
			typeSwitching: false,
			set: null,
			userSwitch: false,
			notifySwitch: true,
			userSwitchBusy: false,
			notifySwitchBusy: false,
			isAiEnabled: false,
			assignedSets: [],
			fields: [],
			// a map of read types is state of the editor, not of the screen: Vue has nothing to watch here
			fieldsByType: markRaw(new Map<string, DocumentField[]>()),
			assignableIds: [],
			errors: [],
			/** the rule the employee opened; the list is shown while nothing is opened */
			editedRuleId: null,
			/** the rules were drafted from a description and nobody has saved them yet */
			isUnsaved: false,
			// nothing in the map is watched: a new map replaces the old one whenever it changes
			basisByClientId: markRaw(new Map<string, number>()),
		};
	},
	computed:
	{
		rules(): Rule[]
		{
			return this.set?.rules ?? [];
		},
		editedRule(): Rule | null
		{
			return this.rules.find((rule: Rule) => rule.clientId === this.editedRuleId) ?? null;
		},
		/** The errors are addressed by the place of the rule in the parsing, the one it is saved in. */
		editedRuleIndex(): number
		{
			return orderRules(this.rules).findIndex((rule: Rule) => rule.clientId === this.editedRuleId);
		},
		editedRuleErrors(): ValidationError[]
		{
			return this.errors.filter((error: ValidationError) => error.ruleIndex === this.editedRuleIndex);
		},
		/** Who the own set is handed to. A set that was never saved is handed to nobody yet. */
		assignments(): AssignmentRow[]
		{
			return this.set?.assignedTo ?? [];
		},
		setId(): number | null
		{
			return this.set?.id ?? null;
		},
		/** the automation is off: the rules are kept and shown, only quieted down */
		isDimmed(): boolean
		{
			return !this.userSwitch;
		},
		/** The AI flag is off: the mode goes whole, and the rest of the set is written as ever. */
		isTextModeAvailable(): boolean
		{
			return this.isAiEnabled;
		},
		/** Nothing to pick from is nothing to show: the set is written without a type all the same. */
		hasDocumentTypes(): boolean
		{
			return this.documentTypes.length > 0;
		},
		documentTypeOptions(): SelectOption[]
		{
			return this.documentTypes.map((type: DocumentTypeOption) => ({
				id: type.id,
				title: type.name,
			}));
		},
		commonError(): string
		{
			return this.errors.find((error: ValidationError) => error.ruleIndex === null)?.message ?? '';
		},
	},
	async created(): Promise<void>
	{
		await this.load();
	},
	methods:
	{
		async load(): Promise<void>
		{
			this.loading = true;
			try
			{
				// the list of the subordinates depends on nothing the state brings, so it is asked for
				// beside it rather than after it
				const assignable = loadAssignable();
				const state: ApprovalRulesState = await loadState(this.documentType);

				this.set = state.set ?? emptySet();
				this.userSwitch = state.userSwitch;
				this.notifySwitch = state.notifySwitch;
				this.isAiEnabled = state.isAiEnabled;
				this.assignedSets = state.assignedSets;
				this.rememberFields(this.documentType, state.fields);
				this.loadFailed = false;
				this.isUnsaved = false;
				this.forgetBasis();
				// a set just read from the server has been refused nothing: what a previous attempt
				// left over is about rules that are no longer on the screen
				this.errors = [];
				this.assignableIds = await assignable;
			}
			catch (error)
			{
				this.loadFailed = true;
				notifyError(error instanceof Error ? error.message : '');
			}
			finally
			{
				this.loading = false;
			}
		},
		/** The fields of a type are read once: an editor open is short, and a type does not change under it. */
		rememberFields(documentType: string | null, fields: DocumentField[]): void
		{
			this.fields = fields;
			if (documentType !== null)
			{
				this.fieldsByType.set(documentType, fields);
			}
		},
		/**
		 * Another type is another list of fields, and nothing else: the set the employee is editing
		 * stays where it is, unsaved changes and all, so the choice costs them no work. A type the
		 * employee has already looked at is remembered, so going back to it asks the server nothing.
		 */
		async onDocumentTypeChange(documentType: string): Promise<void>
		{
			if (documentType === this.documentType)
			{
				return;
			}

			this.documentType = documentType;

			const remembered = this.fieldsByType.get(documentType);
			if (remembered !== undefined)
			{
				this.fields = remembered;

				return;
			}

			this.typeSwitching = true;
			try
			{
				this.rememberFields(documentType, (await loadState(documentType)).fields);
			}
			catch (error)
			{
				this.fields = [];
				notifyError(error instanceof Error ? error.message : '');
			}
			finally
			{
				this.typeSwitching = false;
			}
		},
		onRulesChange(rules: Rule[]): void
		{
			if (this.set !== null)
			{
				this.set = { ...this.set, rules };
				this.errors = [];
			}
		},
		/**
		 * The rules drafted from a description of the employee take the place of the ones in the list -
		 * the mode has asked about that already. They arrive as a draft and are shown by the ordinary
		 * list and the ordinary editor: nothing of them is written until the employee saves the set.
		 */
		onDraft(draft: RuleSet): void
		{
			const current = this.set ?? emptySet();

			this.set = {
				...current,
				name: draft.name === '' ? current.name : draft.name,
				rules: draft.rules,
			};
			this.errors = [];
			this.isUnsaved = true;
		},
		/**
		 * The suggested rules join the end of the form as a draft: the rules already there, the name
		 * and the activity of the set stay as they are, and nothing is written until the employee saves.
		 */
		onSuggestions({ added, basisByClientId }: SuggestedRules): void
		{
			const current = this.set ?? emptySet();

			this.set = { ...current, rules: [...current.rules, ...added] };
			this.basisByClientId = markRaw(new Map([...this.basisByClientId, ...basisByClientId]));
			this.errors = [];
			this.isUnsaved = true;
		},
		forgetBasis(): void
		{
			this.basisByClientId = markRaw(new Map<string, number>());
		},
		onRuleEdit(clientId: string): void
		{
			this.editedRuleId = clientId;
		},
		/**
		 * The rule comes back from its editor into the set it belongs to, in the place it holds.
		 *
		 * The refusals addressed to that rule go with the version of it they were about: a rule the
		 * employee has just changed is neither refused nor accepted until the next save checks it,
		 * and a mark left over from what it used to be says something that is no longer true. The
		 * refusals of the other rules and of the set as a whole are untouched - nothing happened to
		 * what they are about, and dropping them would hide refusals that still hold.
		 */
		onRuleChange(rule: Rule): void
		{
			if (this.set === null)
			{
				return;
			}

			const changed = orderRules(this.set.rules).findIndex(
				(item: Rule) => item.clientId === rule.clientId,
			);

			this.errors = this.errors.filter((error: ValidationError) => error.ruleIndex !== changed);
			this.set = { ...this.set, rules: replaceRule(this.set.rules, rule) };
		},
		onRuleEditorClose(): void
		{
			this.editedRuleId = null;
		},
		/**
		 * The hand-outs are written on their own, the moment the head changes them, and the set they
		 * belong to keeps the list the server confirmed - saving the set never touches them. Each
		 * confirmed change is applied to the list as it is now, not to the one it was pressed on.
		 */
		onAssign(userId: number): void
		{
			if (this.set !== null)
			{
				this.set = { ...this.set, assignedTo: addAssignment(this.set.assignedTo, userId) };
			}
		},
		onUnassign(userId: number): void
		{
			if (this.set !== null)
			{
				this.set = { ...this.set, assignedTo: removeAssignment(this.set.assignedTo, userId) };
			}
		},
		/**
		 * The switch moves at once and is written on its own: it is a setting of the employee rather
		 * than a part of the set, and the set may well stay unsaved beside it. It is locked until the
		 * server answers, so no later press is overtaken by the answer to an earlier one, and a refusal
		 * puts it back where it stood before the press.
		 */
		async onAutomationSwitch(enabled: boolean): Promise<void>
		{
			if (this.userSwitchBusy)
			{
				return;
			}

			const before = this.userSwitch;
			this.userSwitch = enabled;
			this.userSwitchBusy = true;
			try
			{
				this.userSwitch = (await setAutomationEnabled(enabled)) ?? before;
			}
			finally
			{
				this.userSwitchBusy = false;
			}
		},
		async onNotifySwitch(enabled: boolean): Promise<void>
		{
			if (this.notifySwitchBusy)
			{
				return;
			}

			const before = this.notifySwitch;
			this.notifySwitch = enabled;
			this.notifySwitchBusy = true;
			try
			{
				this.notifySwitch = (await setNotifyEnabled(enabled)) ?? before;
			}
			finally
			{
				this.notifySwitchBusy = false;
			}
		},
		async onSave(): Promise<void>
		{
			if (this.set === null || this.saving)
			{
				return;
			}

			this.saving = true;
			try
			{
				const saved = await saveSet(this.set, this.fieldsByType);

				this.errors = saved.errors;
				if (saved.setId !== null)
				{
					this.isUnsaved = false;
					this.forgetBasis();
					this.close();
				}
			}
			finally
			{
				this.saving = false;
			}
		},
		close(): void
		{
			this.onClose?.();
		},
	},
	template: `
		<div class="bizproc-approval-rules --ui-context-content-light" data-testid="bizproc-approval-rules">
			<div class="bizproc-approval-rules__header">
				<BxHeadlineMd>{{ loc('BIZPROC_APPROVAL_RULES_TITLE') }}</BxHeadlineMd>
				<BxTextSm class="bizproc-approval-rules__description">
					{{ loc('BIZPROC_APPROVAL_RULES_DESCRIPTION') }}
				</BxTextSm>
			</div>

			<div v-if="loading" class="bizproc-approval-rules__loader" data-testid="bizproc-approval-rules-loader">
				<BLine v-for="line in 3" :key="line"/>
			</div>

			<div
				v-else-if="loadFailed"
				class="bizproc-approval-rules__failed"
				data-testid="bizproc-approval-rules-failed"
			>
				<BxTextSm>{{ loc('BIZPROC_APPROVAL_RULES_LOAD_FAILED') }}</BxTextSm>
				<UiButton
					:text="loc('BIZPROC_APPROVAL_RULES_RETRY')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE"
					@click="load"
				/>
			</div>

			<RuleEditor
				v-else-if="editedRule"
				:rule="editedRule"
				:fields="fields"
				:documentType="documentType"
				:aiAvailable="isAiEnabled"
				:errors="editedRuleErrors"
				@update:rule="onRuleChange"
				@back="onRuleEditorClose"
			/>

			<template v-else>
				<Switches
					:enabled="userSwitch"
					:notify="notifySwitch"
					:enabledBusy="userSwitchBusy"
					:notifyBusy="notifySwitchBusy"
					@update:enabled="onAutomationSwitch"
					@update:notify="onNotifySwitch"
				/>

				<SelectField
					v-if="hasDocumentTypes"
					:modelValue="documentType ?? ''"
					:options="documentTypeOptions"
					:label="loc('BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE')"
					:placeholder="loc('BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE_PLACEHOLDER')"
					:disabled="typeSwitching"
					testId="bizproc-approval-rules-document-type"
					@update:modelValue="onDocumentTypeChange"
				/>

				<BxText3Xs v-if="hasDocumentTypes" class="bizproc-approval-rules__type-hint">
					{{ loc('BIZPROC_APPROVAL_RULES_DOCUMENT_TYPE_HINT') }}
				</BxText3Xs>

				<TextMode
					v-if="isTextModeAvailable"
					:documentType="documentType"
					:hasRules="rules.length > 0"
					@draft="onDraft"
				/>

				<SuggestRules
					v-if="hasDocumentTypes"
					:documentType="documentType"
					:formRules="rules"
					@suggest="onSuggestions"
				/>

				<BxTextSm
					v-if="isUnsaved"
					class="bizproc-approval-rules__unsaved"
					data-testid="bizproc-approval-rules-unsaved"
				>
					{{ loc('BIZPROC_APPROVAL_RULES_DRAFT_UNSAVED') }}
				</BxTextSm>

				<RuleList
					:rules="rules"
					:documentType="documentType"
					:dimmed="isDimmed"
					:errors="errors"
					:basisByClientId="basisByClientId"
					@change="onRulesChange"
					@edit="onRuleEdit"
				/>

				<Assignment
					:setId="setId"
					:assignments="assignments"
					:assignableIds="assignableIds"
					@assign="onAssign"
					@unassign="onUnassign"
				/>

				<AssignedSets :sets="assignedSets"/>

				<BxText3Xs v-if="commonError" class="bizproc-approval-rules__error">{{ commonError }}</BxText3Xs>

				<div class="bizproc-approval-rules__footer">
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_SAVE')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.FILLED"
						:loading="saving"
						data-testid="bizproc-approval-rules-save"
						@click="onSave"
					/>
					<UiButton
						:text="loc('BIZPROC_APPROVAL_RULES_CANCEL')"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.PLAIN"
						data-testid="bizproc-approval-rules-cancel"
						@click="close"
					/>
				</div>
			</template>
		</div>
	`,
});

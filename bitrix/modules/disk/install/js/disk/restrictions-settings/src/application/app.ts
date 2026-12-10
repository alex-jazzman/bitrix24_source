import { Event, Loc } from 'main.core';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Label } from 'ui.system.label.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { HeadlineLg, HeadlineXs, Text2Xs, TextXs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
// The pictures of the button icons live inside the bundle of ui.buttons.icons, and the buttons do
// not ask for that bundle: the toolbar of the slider used to bring it, and the page has no toolbar
// any more, so without this line every icon of the section is a filled square.
import 'ui.buttons.icons';

import { FormatChips } from '../component/format-chips/format-chips';
import { FormatInput } from '../component/format-input/format-input';
import {
	FORMAT_RULES_PAGE_SIZE,
	FormatRulesSection,
} from '../component/format-rules-section/format-rules-section';
import {
	type QuotaFilterOptions,
	type QuotaGridOptions,
	QuotaSection,
} from '../component/quota-section/quota-section';
import { SectionRail } from '../component/section-rail/section-rail';
import { loadFormatPolicy } from '../feature/load-format-policy/load-format-policy';
import { type FormatRulePage, loadFormatRulePage } from '../feature/load-format-rules/load-format-rules';
import {
	type FormatPolicySaveFailure,
	saveFormatPolicy,
} from '../feature/save-format-policy/save-format-policy';
import { UnsavedChangesGuard } from '../lib/unsaved-changes-guard/unsaved-changes-guard';
import { FormatPolicy } from '../model/format-policy/format-policy';
import { type FormatPreset } from '../model/format-policy/types';
import { Sections } from '../model/sections/sections';

import './app.css';

// The hint of the card is what the field of the section is described by.
const HINT_ID = 'disk-restrictions-settings-formats-hint';

// The checkbox is a bare box, and the text next to it names it through this id.
const NO_EXTENSION_ID = 'disk-restrictions-settings-formats-global-no-extension';

const FIRST_RULES_PAGE = 1;

export const App = defineComponent({
	name: 'DiskRestrictionsSettingsApp',
	components: {
		Alert,
		BLine,
		Checkbox,
		FormatChips,
		FormatInput,
		FormatRulesSection,
		HeadlineLg,
		HeadlineXs,
		Label,
		QuotaSection,
		SectionRail,
		Text2Xs,
		TextXs,
		UiButton,
	},
	// <visually-hidden> is an element of ui.a11y, not a component of the section.
	compilerOptions: {
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	props: {
		// The page tells its composition; the model of the sections is what the page is laid out by.
		availableSections: {
			type: Array as PropType<string[]>,
			default: (): string[] => [],
		},
		initialSection: {
			type: String as PropType<string | null>,
			default: null,
		},
		// The filter of the limits list the page drew; the section of the limits takes it over.
		quotaFilter: {
			type: Object as PropType<QuotaFilterOptions | null>,
			default: null,
		},
		// The grid of the limits list the page drew; the section of the limits takes it over too.
		quotaGrid: {
			type: Object as PropType<QuotaGridOptions | null>,
			default: null,
		},
		// The layout of a standalone page draws the title of the page itself, so the rail keeps its
		// own title off the screen there.
		showRailTitle: {
			type: Boolean,
			default: true,
		},
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			CheckboxSize,
			LabelSize,
			LabelStyle,
			hintId: HINT_ID,
			noExtensionId: NO_EXTENSION_ID,
		};
	},
	data(): {
		sections: Sections,
		policy: FormatPolicy,
		departmentsAvailable: boolean,
		teamsAvailable: boolean,
		rulesLimit: number,
		errorMessage: string | null,
		saveFailure: FormatPolicySaveFailure | null,
		isSaving: boolean,
		isPolicyRequested: boolean,
		rulesPrefetch: Promise<[string | null, FormatRulePage | null]> | null,
		hasUnsavedRule: boolean,
		guard: UnsavedChangesGuard | null,
		}
	{
		return {
			sections: new Sections(this.availableSections, this.initialSection),
			policy: new FormatPolicy(),
			departmentsAvailable: false,
			teamsAvailable: false,
			rulesLimit: 0,
			errorMessage: null,
			saveFailure: null,
			isSaving: false,
			isPolicyRequested: false,
			rulesPrefetch: null,
			hasUnsavedRule: false,
			guard: null,
		};
	},
	computed: {
		isFormatsOpen(): boolean
		{
			return this.sections.current === 'formats';
		},
		isQuotaOpen(): boolean
		{
			return this.sections.current === 'quota';
		},
		// The policy holds the read snapshot, so it answers whether the section has its ground yet.
		isLoading(): boolean
		{
			return this.policy.snapshot === null && this.errorMessage === null;
		},
		forbiddenCount(): string
		{
			return String(this.policy.extensions.length);
		},
		// The badge is a bare number on the screen, and a bare number is what it would be read as.
		forbiddenCountText(): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_COUNT_ARIA', {
				'#COUNT#': this.forbiddenCount,
			}) ?? '';
		},
		/**
		 * What the global rule bans as it stands on the screen. An empty rule is a rule too: it lifts
		 * the global restrictions, and the save is offered for it like for any other.
		 */
		globalSummary(): string
		{
			const count = this.policy.extensions.length;
			const blocksNoExtension = this.policy.blockNoExtension;

			if (count === 0)
			{
				return phrase(blocksNoExtension
					? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_NO_EXTENSION'
					: 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EMPTY');
			}

			const code = blocksNoExtension
				? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS_AND_NO_EXTENSION'
				: 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS';

			return Loc.getMessage(code, { '#COUNT#': String(count) }) ?? '';
		},
		// The edits the saved snapshot does not hold yet: what the save is offered for and what
		// leaving the page would cost.
		hasUnsavedChanges(): boolean
		{
			return this.policy.isDirty();
		},
		// What closing the slider would lose: the edits of the global rule and the draft of an open private rule.
		hasUnsavedEdits(): boolean
		{
			return this.hasUnsavedChanges || this.hasUnsavedRule;
		},
		// There is nothing to save while the list stands as it was saved, and nothing to send twice.
		isSaveDisabled(): boolean
		{
			return this.isSaving || !this.hasUnsavedChanges;
		},
		/**
		 * A refusal of the checks names the items it refused, and they are what the administrator
		 * looks for; a refusal without them - a broken transport, a closed section - speaks alone.
		 */
		saveFailureText(): string
		{
			if (this.saveFailure === null)
			{
				return '';
			}

			const rejectedItems = [
				...this.saveFailure.rejectedExtensions,
				// The server names a preset by its id, and the id is nowhere on the screen: the title
				// is how the administrator knows the preset in the list it is chosen from.
				...this.saveFailure.rejectedPresets.map((id: string): string => this.presetTitle(id)),
			];

			if (rejectedItems.length === 0)
			{
				return this.saveFailure.message;
			}

			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_SAVE_REJECTED', {
				'#MESSAGE#': this.saveFailure.message,
				'#ITEMS#': rejectedItems.join(', '),
			}) ?? '';
		},
	},
	watch: {
		hasUnsavedChanges(isUnsaved: boolean): void
		{
			this.holdLeavingWhileUnsaved(isUnsaved);
			// The refusal names the items the server refused, and the list they were named for is
			// gone once it stands as it was saved: the refusal has nothing left to be about.
			this.saveFailure = null;
		},
		isFormatsOpen(isOpen: boolean): void
		{
			if (isOpen)
			{
				void this.readPolicyOnce();
			}
		},
	},
	// The section opened first is read straight away; a page opened on another one waits for the
	// rail, and a page without the section of the formats at all never reads the policy.
	async created(): Promise<void>
	{
		if (this.isFormatsOpen)
		{
			await this.readPolicyOnce();
		}
	},
	mounted(): void
	{
		// The guard holds a dialog of its own and reads private fields through it: a reactive
		// proxy over the instance would break that.
		this.guard = markRaw(new UnsavedChangesGuard({
			hasUnsavedChanges: (): boolean => this.hasUnsavedEdits,
			texts: {
				title: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TITLE'),
				message: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TEXT'),
				confirm: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CONFIRM'),
				cancel: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CANCEL'),
			},
		}));
	},
	beforeUnmount(): void
	{
		this.holdLeavingWhileUnsaved(false);
		this.guard?.destroy();
		this.guard = null;
	},
	methods: {
		/**
		 * The saved policy is the ground of the section of the formats, and it is read for that
		 * section alone. Returning to it asks no second time, and neither does a return while the
		 * first read is still on its way.
		 *
		 * The first page of the private rules does not depend on the policy, so it is asked for at
		 * the same time and handed to the list once the list is mounted.
		 */
		async readPolicyOnce(): Promise<void>
		{
			if (this.isPolicyRequested)
			{
				return;
			}

			this.isPolicyRequested = true;

			const policyRead = loadFormatPolicy();
			this.rulesPrefetch = markRaw(loadFormatRulePage(FIRST_RULES_PAGE, FORMAT_RULES_PAGE_SIZE));

			const [errorMessage, loaded] = await policyRead;
			this.errorMessage = errorMessage;

			if (loaded === null)
			{
				return;
			}

			this.departmentsAvailable = loaded.departmentsAvailable;
			this.teamsAvailable = loaded.teamsAvailable;
			this.rulesLimit = loaded.rulesLimit;
			this.policy.setPresetMap(loaded.presetMap);
			this.policy.applySnapshot(loaded.policy);
		},
		/**
		 * Title the preset is known by in the list it is chosen from. A preset the section does not
		 * know - one dropped by the server between the load and the save - is left as it came: an
		 * unknown id tells more than a blank.
		 */
		presetTitle(id: string): string
		{
			const preset = this.policy.presetMap.find(
				(candidate: FormatPreset): boolean => candidate.id === id,
			);

			return preset === undefined || preset.title === '' ? id : preset.title;
		},
		/**
		 * The section is opened by a slider from the settings menu and by its own address alike.
		 * Closing the slider is held by the guard with the dialog of the layout; leaving the page
		 * is a navigation of the browser, and the only thing standing in its way is the native
		 * warning. It is asked for while the list carries edits and given up as soon as the saved
		 * snapshot is the ground again.
		 */
		// The prefetched page belongs to the first mount of the list: a list mounted again on the way
		// back to the section reads the page anew.
		dropRulesPrefetch(): void
		{
			this.rulesPrefetch = null;
		},
		holdLeavingWhileUnsaved(isHeld: boolean): void
		{
			if (isHeld)
			{
				Event.bind(window, 'beforeunload', this.handleBeforeUnload);

				return;
			}

			Event.unbind(window, 'beforeunload', this.handleBeforeUnload);
		},
		/**
		 * Refusing the leaving is the whole of the asking: the warning itself is the browser's own.
		 * The refusal alone is not taken everywhere - engines older than the current rule read the
		 * legacy field instead, and it holds the page only while it is not empty.
		 */
		handleBeforeUnload(e: BeforeUnloadEvent): void
		{
			e.preventDefault();
			e.returnValue = true;
		},
		async handleSave(): Promise<void>
		{
			this.isSaving = true;
			// The answer of the previous save is not the answer of this one: leaving it on the screen
			// would say "saving" and "the save failed" at once, and a repeated refusal of the same
			// wording would not be announced again if its node never left the markup.
			this.saveFailure = null;

			const [failure, snapshot] = await saveFormatPolicy({
				extensions: [...this.policy.extensions],
				presets: [...this.policy.presets],
				blockNoExtension: this.policy.blockNoExtension,
			});

			this.isSaving = false;
			this.saveFailure = failure;

			if (snapshot === null)
			{
				return;
			}

			this.policy.applySnapshot(snapshot);
			// A save that went through leaves nothing on the screen: the button simply goes
			// inactive again, and that alone is said to no one.
			LiveAnnouncer.announce(phrase('DISK_RESTRICTIONS_SETTINGS_SAVE_SUCCESS'));
		},
	},
	template: `
		<div class="disk-restrictions-settings" data-testid="disk-restrictions-formats-shell-box">
			<SectionRail :sections="sections" :show-title="showRailTitle"/>
			<div class="disk-restrictions-settings__content">
				<div
					v-if="isFormatsOpen"
					class="disk-restrictions-settings__section"
					data-testid="disk-restrictions-formats-section-box"
				>
					<div
						class="disk-restrictions-settings__head"
						data-testid="disk-restrictions-formats-head-box"
					>
						<HeadlineLg tag="h1" data-testid="disk-restrictions-formats-title">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE') }}
						</HeadlineLg>
						<TextXs
							class="disk-restrictions-settings__subtitle"
							data-testid="disk-restrictions-formats-subtitle"
						>
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_SUBTITLE') }}
						</TextXs>
					</div>
					<div
						v-if="isLoading"
						class="disk-restrictions-settings__loading"
						data-testid="disk-restrictions-formats-loading"
					>
						<BLine :width="320" :height="14"/>
						<BLine :width="220" :height="14"/>
					</div>
					<Alert
						v-else-if="errorMessage !== null"
						:design="AlertDesign.tintedAlert"
						data-testid="disk-restrictions-formats-error"
					>
						{{ errorMessage }}
					</Alert>
					<template v-else>
						<div
							class="disk-restrictions-settings__panel"
							data-testid="disk-restrictions-formats-panel-box"
						>
							<div
								class="disk-restrictions-settings__panel-head"
								data-testid="disk-restrictions-formats-panel-head-box"
							>
								<div
									class="disk-restrictions-settings__panel-title-row"
									data-testid="disk-restrictions-formats-panel-title-row"
								>
									<HeadlineXs tag="h2" data-testid="disk-restrictions-formats-panel-title">
										{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_LIST_TITLE') }}
									</HeadlineXs>
									<Label
										:value="forbiddenCount"
										:style="LabelStyle.FILLED"
										:size="LabelSize.SM"
										aria-hidden="true"
										data-testid="disk-restrictions-formats-count-badge"
									/>
									<visually-hidden data-testid="disk-restrictions-formats-count-text">
										{{ forbiddenCountText }}
									</visually-hidden>
								</div>
								<Text2Xs
									:id="hintId"
									class="disk-restrictions-settings__panel-hint"
									data-testid="disk-restrictions-formats-panel-hint"
								>
									{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_LIST_HINT') }}
								</Text2Xs>
							</div>
							<FormatInput :policy="policy" :hintId="hintId"/>
							<FormatChips :policy="policy"/>
							<div
								class="disk-restrictions-settings__option"
								data-testid="disk-restrictions-formats-global-no-extension-box"
							>
								<Checkbox
									:id="noExtensionId"
									:modelValue="policy.blockNoExtension"
									:size="CheckboxSize.Md"
									data-testid="disk-restrictions-formats-global-no-extension-checkbox"
									@update:modelValue="policy.setBlockNoExtension($event)"
								/>
								<TextXs
									tag="label"
									:for="noExtensionId"
									class="disk-restrictions-settings__option-label"
									data-testid="disk-restrictions-formats-global-no-extension-label"
								>
									{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_NO_EXTENSION') }}
								</TextXs>
							</div>
							<Text2Xs
								class="disk-restrictions-settings__summary"
								data-testid="disk-restrictions-formats-global-summary"
							>
								{{ globalSummary }}
							</Text2Xs>
						</div>
						<Alert
							v-if="saveFailure !== null"
							:design="AlertDesign.tintedAlert"
							role="alert"
							data-testid="disk-restrictions-formats-save-error"
						>
							{{ saveFailureText }}
						</Alert>
						<div
							class="disk-restrictions-settings__actions"
							data-testid="disk-restrictions-formats-actions-box"
						>
							<UiButton
								:text="loc('DISK_RESTRICTIONS_SETTINGS_SAVE')"
								:style="AirButtonStyle.FILLED"
								:size="ButtonSize.MEDIUM"
								:disabled="isSaveDisabled"
								:loading="isSaving"
								:dataset="{ testid: 'disk-restrictions-formats-save-btn' }"
								@click="handleSave"
							/>
						</div>
						<FormatRulesSection
							:global="policy.snapshot"
							:presetMap="policy.presetMap"
							:departmentsAvailable="departmentsAvailable"
							:teamsAvailable="teamsAvailable"
							:rulesLimit="rulesLimit"
							:initialPage="rulesPrefetch"
							@unsavedRuleChange="hasUnsavedRule = $event"
							@vue:mounted="dropRulesPrefetch"
						/>
					</template>
				</div>
				<QuotaSection
					v-if="availableSections.includes('quota')"
					v-show="isQuotaOpen"
					:isOpen="isQuotaOpen"
					:filter="quotaFilter"
					:grid="quotaGrid"
				/>
			</div>
		</div>
	`,
});

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

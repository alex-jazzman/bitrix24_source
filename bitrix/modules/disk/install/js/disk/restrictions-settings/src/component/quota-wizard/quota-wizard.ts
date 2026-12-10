import { Dom, Loc } from 'main.core';
import { SidePanel, type Slider, type SliderEvent } from 'main.sidepanel';
import { BitrixVue, defineComponent, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { Center as Notifications } from 'ui.notification';
import { TextSm } from 'ui.system.typography.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { BYTES_IN_GIGABYTE } from '../../const/quota-limit';
import { describeQuotaSelection } from '../../feature/resolve-quota-recipients/resolve-quota-recipients';
import { MAX_BATCH_SIZE } from '../../infrastructure/service/quota/quota';
import { getRootDocument, getRootRuntime } from '../../lib/root-runtime/root-runtime';
import { QuotaRecipientSelection } from '../../model/quota-recipient-selection/quota-recipient-selection';
import { type BatchOutcome, type CoveredDepartment, type QuotaRow } from '../../model/quota-list/types';
import { QuotaLimitStep } from '../quota-limit-step/quota-limit-step';
import { QuotaRecipientsStep } from '../quota-recipients-step/quota-recipients-step';
import { formatInteger } from '../../lib/format-number/format-number';

import './quota-wizard.css';

// The slider manager keeps one slider per id, and the wizard is opened anew every time.
const SLIDER_ID = 'disk-restrictions-quota-wizard';

const SLIDER_WIDTH = 640;

const LAYOUT_EXTENSION = 'ui.sidepanel.layout';

const RECIPIENTS_TITLE_ID = 'disk-restrictions-quota-wizard-recipients-title';
const LIMIT_TITLE_ID = 'disk-restrictions-quota-wizard-limit-title';

export type QuotaWizardMode = 'assign' | 'edit';

export type QuotaWizardOptions = {
	mode: QuotaWizardMode,
	// The rows marked in the list whose limits are being changed; only in the mode of editing.
	rows?: QuotaRow[],
	departmentsAvailable: boolean,
	// Told after every attempt that assigned somebody, so the list behind the slider is read anew.
	onApplied: (outcome: BatchOutcome) => void,
};

// The layout of the slider, fetched in the top window; written out so that it is not a dependency.
type SliderLayout = {
	createContent: (options: {
		extensions: string[],
		title: string,
		content: () => HTMLElement,
		buttons: () => HTMLElement[],
		design: { section: boolean, alignButtonsLeft: boolean },
	}) => Promise<HTMLElement>,
};

/**
 * Opens the slider a limit is assigned or changed in. The slider is the one of the top window, and
 * the wizard is a Vue application of its own mounted into it; it is taken down with the slider.
 */
export function openQuotaWizard(options: QuotaWizardOptions): void
{
	const sliderDocument = getRootDocument();
	const content = Dom.create(
		'div',
		{ props: { className: 'disk-restrictions-settings-quota-wizard-host' } },
		sliderDocument,
	);
	const footer = Dom.create(
		'div',
		{ props: { className: 'disk-restrictions-settings-quota-wizard-footer' } },
		sliderDocument,
	);
	const title = phrase(options.mode === 'edit'
		? 'DISK_RESTRICTIONS_SETTINGS_QUOTA_EDIT_TITLE'
		: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_TITLE');

	let app: ReturnType<typeof BitrixVue.createApp> | null = null;
	let wizard: { focusStep: () => void } | null = null;
	let isBusy = false;

	SidePanel.Instance.open(SLIDER_ID, {
		width: SLIDER_WIDTH,
		cacheable: false,
		allowChangeHistory: false,
		contentCallback: (slider: Slider): Promise<HTMLElement> => {
			const props = {
				mode: options.mode,
				rows: options.rows ?? [],
				departmentsAvailable: options.departmentsAvailable,
				footer,
				onApplied: (outcome: BatchOutcome): void => {
					options.onApplied(outcome);
				},
				onClose: (): void => {
					slider.close();
				},
				onBusy: (busy: boolean): void => {
					isBusy = busy;
				},
			};
			app = BitrixVue.createApp(QuotaWizard, props);
			app.mixin(locMixin);
			wizard = app.mount(content) as unknown as { focusStep: () => void };

			return getRootRuntime().loadExtension(LAYOUT_EXTENSION).then((extension: unknown): Promise<HTMLElement> => {
				const { Layout } = extension as { Layout: SliderLayout };

				return Layout.createContent({
					// The styles of the wizard are needed in the top window, where the slider is drawn.
					extensions: ['disk.restrictions-settings'],
					title,
					content: (): HTMLElement => content,
					buttons: (): HTMLElement[] => [footer],
					design: { section: false, alignButtonsLeft: true },
				});
			});
		},
		events: {
			onLoad: (): void => {
				wizard?.focusStep();
			},
			onClose: (event: SliderEvent): void => {
				if (isBusy)
				{
					event.denyAction();
				}
			},
			onDestroy: (): void => {
				app?.unmount();
				app = null;
				wizard = null;
			},
		},
	});
}

/**
 * One form of two numbered sections: whom the limit goes to and what limit each of them gets.
 *
 * Both sections stand open at once, and a change of the recipients counts the total and the
 * warnings anew (AC-001). An edit of rows marked in the list starts from exactly those rows, folded
 * into departments where they take one in whole, and from their limit where all of them share one
 * (AC-013, AC-016); the limits in place are replaced by it without being asked about. Once some
 * employees were refused, the form gives way to what came of it.
 */
export const QuotaWizard = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaWizard',
	components: {
		QuotaLimitStep,
		QuotaRecipientsStep,
		TextSm,
	},
	props: {
		mode: {
			type: String as PropType<QuotaWizardMode>,
			default: 'assign',
		},
		rows: {
			type: Array as PropType<QuotaRow[]>,
			default: (): QuotaRow[] => [],
		},
		departmentsAvailable: {
			type: Boolean,
			required: true,
		},
		footer: {
			type: null as unknown as PropType<HTMLElement | null>,
			default: null,
		},
		previewDelay: {
			type: Number,
			default: undefined,
		},
	},
	emits: ['applied', 'close', 'busy'],
	data(): {
		selection: QuotaRecipientSelection,
		isLoading: boolean,
		isResolving: boolean,
		isApplying: boolean,
		hasFailures: boolean,
		wantsFocus: boolean,
	}
	{
		return {
			selection: new QuotaRecipientSelection(),
			isLoading: this.mode === 'edit' && this.rows.length > 0,
			isResolving: false,
			isApplying: false,
			hasFailures: false,
			wantsFocus: false,
		};
	},
	computed: {
		// The limit the rows share, or nothing where they differ - an empty field removes nothing.
		initialLimitGb(): number | null
		{
			if (this.mode !== 'edit' || this.rows.length === 0)
			{
				return null;
			}

			const sizes = new Set(this.rows.map((row: QuotaRow): number => row.quotaSize));
			if (sizes.size !== 1)
			{
				return null;
			}

			return Math.round(this.rows[0].quotaSize / BYTES_IN_GIGABYTE);
		},
		isEdit(): boolean
		{
			return this.mode === 'edit';
		},
		recipientsTitleId(): string
		{
			return RECIPIENTS_TITLE_ID;
		},
		limitTitleId(): string
		{
			return LIMIT_TITLE_ID;
		},
	},
	created(): void
	{
		if (this.isLoading)
		{
			void this.loadSelection();
		}
	},
	methods: {
		/**
		 * Builds the selection an edit starts from. Where the departments cannot be named, the rows
		 * stand each as a chip of their own: the selection is the same either way.
		 */
		async loadSelection(): Promise<void>
		{
			const userIds = this.rows.map((row: QuotaRow): number => row.userId);
			let covered: CoveredDepartment[] = [];

			if (userIds.length <= MAX_BATCH_SIZE)
			{
				try
				{
					covered = await describeQuotaSelection(userIds);
				}
				catch
				{
					covered = [];
				}
			}

			this.selection = QuotaRecipientSelection.fromRows(this.rows, covered);
			this.isLoading = false;

			if (this.wantsFocus)
			{
				await this.$nextTick();
				this.focusStep();
			}
		},
		handleBusy(isApplying: boolean): void
		{
			this.isApplying = isApplying;
			this.$emit('busy', isApplying);
		},
		handleApplied(outcome: BatchOutcome): void
		{
			this.hasFailures = outcome.failed.length > 0;
			this.$emit('applied', outcome);

			if (outcome.failed.length === 0)
			{
				this.reportAssigned(outcome.assigned.length);
				this.$emit('close');
			}
		},
		reportAssigned(count: number): void
		{
			const title = phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_ASSIGNED_TITLE');
			Notifications.notify({
				content: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ASSIGNED_TEXT', {
					'#COUNT#': formatInteger(count),
				}) ?? '',
			});
			LiveAnnouncer.announce(title);
		},
		/**
		 * A change starts at the limit - the employees came from the list already - and an
		 * assignment at the employees. A form still being filled from the list is focused once it is.
		 */
		focusStep(): void
		{
			if (this.isLoading)
			{
				this.wantsFocus = true;

				return;
			}

			if (this.isEdit)
			{
				(this.$refs.limit as { focusLimit?: () => void } | undefined)?.focusLimit?.();

				return;
			}

			(this.$refs.recipients as { focus?: () => void } | undefined)?.focus?.();
		},
	},
	template: `
		<div
			class="disk-restrictions-settings-quota-wizard"
			:aria-busy="isLoading ? 'true' : null"
			data-testid="disk-restrictions-quota-wizard"
		>
			<template v-if="!isLoading">
				<section
					v-if="!hasFailures"
					class="disk-restrictions-settings-quota-wizard__section"
					:aria-labelledby="recipientsTitleId"
					data-testid="disk-restrictions-quota-wizard-section-1"
				>
					<TextSm
						:id="recipientsTitleId"
						tag="h3"
						accent
						class="disk-restrictions-settings-quota-wizard__section-title"
					>
						<span class="disk-restrictions-settings-quota-wizard__section-number" aria-hidden="true">1</span>
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_WIZARD_STEP_RECIPIENTS') }}
					</TextSm>
					<QuotaRecipientsStep
						ref="recipients"
						:selection="selection"
						:departmentsAvailable="departmentsAvailable"
						:locked="isApplying"
						@pending="isResolving = $event"
					/>
				</section>
				<section
					class="disk-restrictions-settings-quota-wizard__section"
					:aria-labelledby="hasFailures ? null : limitTitleId"
					data-testid="disk-restrictions-quota-wizard-section-2"
				>
					<TextSm
						v-if="!hasFailures"
						:id="limitTitleId"
						tag="h3"
						accent
						class="disk-restrictions-settings-quota-wizard__section-title"
					>
						<span class="disk-restrictions-settings-quota-wizard__section-number" aria-hidden="true">2</span>
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_WIZARD_STEP_LIMIT') }}
					</TextSm>
					<QuotaLimitStep
						ref="limit"
						:selection="selection"
						:initialLimitGb="initialLimitGb"
						:replaceImplied="isEdit"
						:recipientsPending="isResolving"
						:footer="footer"
						:previewDelay="previewDelay"
						@applied="handleApplied"
						@close="$emit('close')"
						@busy="handleBusy"
					/>
				</section>
			</template>
		</div>
	`,
});

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

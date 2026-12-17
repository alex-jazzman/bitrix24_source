import { Dom, Loc, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { BInput, InputDesign, InputSize } from 'ui.system.input.vue';
import { HeadlineSm, Text2Xs, TextSm, TextXs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { hint, type HintParams } from 'ui.vue3.directives.hint';

import { MAX_QUOTA_GB, MIN_QUOTA_GB } from '../../const/quota-limit';
import { assignQuotas, REQUEST_FAILED_CODE } from '../../feature/assign-quotas/assign-quotas';
import { previewQuotaAssignment } from '../../feature/preview-quota-assignment/preview-quota-assignment';
import { MAX_BATCH_SIZE } from '../../infrastructure/service/quota/quota';
import { formatInteger } from '../../lib/format-number/format-number';
import { QuotaRecipientSelection } from '../../model/quota-recipient-selection/quota-recipient-selection';
import {
	type AssignBatchRequest,
	type AssignmentPreview,
	type BatchFailure,
	type BatchOutcome,
	type ExcludedRecipient,
	type RecipientChip,
} from '../../model/quota-list/types';

import './quota-limit-step.css';

// A limit is a count of whole gigabytes written in figures; the bounds are judged after this.
const WHOLE_NUMBER = /^\d+$/;

// How long the typing has to stop before the assignment is counted on the server.
const PREVIEW_DELAY = 400;

const LIMIT_INPUT_ID = 'disk-restrictions-quota-limit-input';
const LIMIT_ERROR_ID = 'disk-restrictions-quota-limit-fault';
const LIMIT_HINT_ID = 'disk-restrictions-quota-limit-hint';
const REPLACE_NOTE_ID = 'disk-restrictions-quota-replace-note';
const APPLY_TEST_ID = 'disk-restrictions-quota-limit-apply-btn';
const SLIDER_CONTAINER_SELECTOR = '.side-panel-content-container';
const CONFIRM_BELOW_USAGE_ID = 'disk-restrictions-quota-confirm-below-usage';
const CONFIRM_UNKNOWN_USAGE_ID = 'disk-restrictions-quota-confirm-unknown-usage';

const RETRY_TEST_ID = 'disk-restrictions-quota-limit-retry-btn';

type Confirmations = {
	belowUsage: boolean,
	unknownUsage: boolean,
};

type Progress = {
	done: number,
	total: number,
};

/**
 * The second section of the wizard: the limit each selected employee gets, what assigning it would
 * do and what came of it.
 *
 * Once a sound limit is typed, the assignment is counted on the server, and counted anew whenever
 * the employees of the first section change (AC-001): employees it cannot reach are named and left
 * out, and the limits it would replace or put below the space taken are confirmed one by one before
 * anything is written (AC-009, AC-010, AC-031). A change of limits chosen in the list replaces them
 * by its very nature, so the replacement is not asked about there. The assignment goes
 * batch by batch; the employees a batch refused are named afterwards, and only they are sent again
 * (AC-029, AC-034). A failure of the whole attempt is shown at the button and keeps what was typed.
 */
export const QuotaLimitStep = defineComponent({
	name: 'DiskRestrictionsSettingsQuotaLimitStep',
	components: {
		Alert,
		BIcon,
		BInput,
		Checkbox,
		HeadlineSm,
		Text2Xs,
		TextSm,
		TextXs,
		UiButton,
	},
	props: {
		selection: {
			type: Object as PropType<QuotaRecipientSelection>,
			required: true,
		},
		// The limit the rows being edited share, or nothing where they differ or nothing is edited.
		initialLimitGb: {
			type: Number as PropType<number | null>,
			default: null,
		},
		// The limits are being changed rather than given, so the ones in place are replaced unasked.
		replaceImplied: {
			type: Boolean,
			default: false,
		},
		// The first section still turns a chip into employees; nothing is sent until it is done.
		recipientsPending: {
			type: Boolean,
			default: false,
		},
		footer: {
			type: null as unknown as PropType<HTMLElement | null>,
			default: null,
		},
		previewDelay: {
			type: Number,
			default: PREVIEW_DELAY,
		},
	},
	emits: ['applied', 'close', 'busy'],
	directives: { hint },
	setup(): {
		Outline: typeof Outline,
		AirButtonStyle: typeof AirButtonStyle,
		AlertDesign: typeof AlertDesign,
		ButtonSize: typeof ButtonSize,
		CheckboxSize: typeof CheckboxSize,
		InputDesign: typeof InputDesign,
		InputSize: typeof InputSize,
		limitInputId: string,
		limitErrorId: string,
		limitHintId: string,
		confirmBelowUsageId: string,
		confirmUnknownUsageId: string,
		previewTimer: number | null,
		previewRequest: number,
	}
	{
		return {
			Outline,
			AirButtonStyle,
			AlertDesign,
			ButtonSize,
			CheckboxSize,
			InputDesign,
			InputSize,
			limitInputId: LIMIT_INPUT_ID,
			limitErrorId: LIMIT_ERROR_ID,
			limitHintId: LIMIT_HINT_ID,
			confirmBelowUsageId: CONFIRM_BELOW_USAGE_ID,
			confirmUnknownUsageId: CONFIRM_UNKNOWN_USAGE_ID,
			previewTimer: null,
			previewRequest: 0,
		};
	},
	data(): {
		limit: string,
		isTouched: boolean,
		preview: AssignmentPreview | null,
		previewedKey: string | null,
		isPreviewing: boolean,
		hasPreviewError: boolean,
		excluded: ExcludedRecipient[],
		confirmations: Confirmations,
		isApplying: boolean,
		progress: Progress | null,
		assignError: string | null,
		askedCount: number,
		assignedCount: number,
		failures: BatchFailure[],
		canRetry: boolean,
		lastRequest: AssignBatchRequest | null,
	}
	{
		return {
			limit: this.initialLimitGb === null ? '' : String(this.initialLimitGb),
			isTouched: false,
			preview: null,
			previewedKey: null,
			isPreviewing: false,
			hasPreviewError: false,
			excluded: [],
			confirmations: { belowUsage: false, unknownUsage: false },
			isApplying: false,
			progress: null,
			assignError: null,
			askedCount: 0,
			assignedCount: 0,
			failures: [],
			canRetry: true,
			lastRequest: null,
		};
	},
	computed: {
		// The hint is put inside the slider of the wizard: on the body of the page it stays under the slider.
		totalNoteHint(): () => HintParams
		{
			return (): HintParams => ({
				text: phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE'),
				popupOptions: {
					maxWidth: 280,
					targetContainer: (this.$el as HTMLElement).closest<HTMLElement>(SLIDER_CONTAINER_SELECTOR) ?? document.body,
				},
			});
		},
		limitHint(): () => HintParams
		{
			return (): HintParams => ({
				text: phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT'),
				popupOptions: {
					maxWidth: 280,
					targetContainer: (this.$el as HTMLElement).closest<HTMLElement>(SLIDER_CONTAINER_SELECTOR) ?? document.body,
				},
			});
		},
		/**
		 * Limits being changed are changed, and limits being given are set: the button says which.
		 * Where limits in place would be replaced, the button says so with their number, and pressing
		 * it is the consent (AC-009): no box of its own is asked to be checked.
		 */
		applyText(): string
		{
			if (this.replaceImplied)
			{
				return phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_EDIT_SUBMIT');
			}

			if (this.needsReplace)
			{
				return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_SUBMIT_REPLACE', {
					'#COUNT#': formatInteger(this.currentPreview?.existingCount ?? 0),
				}) ?? '';
			}

			return phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_SUBMIT');
		},
		limitFault(): string | null
		{
			const typed = this.limit.trim();
			if (typed === '')
			{
				return phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_REQUIRED');
			}

			if (!WHOLE_NUMBER.test(typed))
			{
				return phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_WHOLE');
			}

			const quotaGb = Number(typed);
			if (quotaGb < MIN_QUOTA_GB || quotaGb > MAX_QUOTA_GB)
			{
				return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_RANGE', {
					'#MIN#': formatInteger(MIN_QUOTA_GB),
					'#MAX#': formatInteger(MAX_QUOTA_GB),
				}) ?? '';
			}

			return null;
		},
		// An empty field is not argued with until it was left: a limit not typed yet is no wrong one.
		limitError(): string | null
		{
			return (this.limit.trim() === '' && !this.isTouched) ? null : this.limitFault;
		},
		quotaGb(): number | null
		{
			return this.limitFault === null ? Number(this.limit.trim()) : null;
		},
		count(): number
		{
			return this.selection.count;
		},
		// What the preview answers for: the employees and the limit it was counted over.
		previewKey(): string | null
		{
			if (this.quotaGb === null || this.count === 0)
			{
				return null;
			}

			return `${this.selection.userIds.join(',')}|${this.quotaGb}`;
		},
		isPreviewCurrent(): boolean
		{
			return this.preview !== null && this.previewKey !== null && this.previewedKey === this.previewKey;
		},
		totalText(): string
		{
			if (this.quotaGb === null || this.count === 0)
			{
				return '';
			}

			return Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL', this.count, {
				'#COUNT#': formatInteger(this.count),
				'#LIMIT#': formatInteger(this.quotaGb),
				'#TOTAL#': formatInteger(this.count * this.quotaGb),
			}) ?? '';
		},
		currentPreview(): AssignmentPreview | null
		{
			return this.isPreviewCurrent ? this.preview : null;
		},
		replaceText(): string
		{
			return countPhrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_REPLACE_WARNING', this.currentPreview?.existingCount ?? 0);
		},
		belowUsageText(): string
		{
			return countPhrase(
				'DISK_RESTRICTIONS_SETTINGS_QUOTA_BELOW_USAGE_WARNING',
				this.currentPreview?.belowUsageCount ?? 0,
			);
		},
		unknownUsageText(): string
		{
			return countPhrase(
				'DISK_RESTRICTIONS_SETTINGS_QUOTA_UNKNOWN_USAGE_WARNING',
				this.currentPreview?.unknownUsageCount ?? 0,
			);
		},
		needsReplace(): boolean
		{
			return !this.replaceImplied && (this.currentPreview?.existingCount ?? 0) > 0;
		},
		needsBelowUsage(): boolean
		{
			return (this.currentPreview?.belowUsageCount ?? 0) > 0;
		},
		needsUnknownUsage(): boolean
		{
			return (this.currentPreview?.unknownUsageCount ?? 0) > 0;
		},
		isConfirmed(): boolean
		{
			return (!this.needsBelowUsage || this.confirmations.belowUsage)
				&& (!this.needsUnknownUsage || this.confirmations.unknownUsage);
		},
		// The employees left out stay named while a chip of the first section still names them.
		shownExcluded(): ExcludedRecipient[]
		{
			const named = new Set<number>(this.selection.entries.flatMap(
				(entry: { userIds: number[] }): number[] => entry.userIds,
			));

			return this.excluded.filter((recipient: ExcludedRecipient): boolean => named.has(recipient.userId));
		},
		// Nobody is left only after the preview left everybody out; an empty first section is no news.
		isNobodyLeft(): boolean
		{
			return this.count === 0 && this.shownExcluded.length > 0;
		},
		hasResult(): boolean
		{
			return this.failures.length > 0;
		},
		canApply(): boolean
		{
			return !this.isApplying && !this.recipientsPending && this.isPreviewCurrent && this.isConfirmed;
		},
		progressText(): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ASSIGN_PROGRESS_ARIA', {
				'#DONE#': formatInteger(this.progress?.done ?? 0),
				'#TOTAL#': formatInteger(this.progress?.total ?? 0),
			}) ?? '';
		},
		progressPercent(): number
		{
			return this.progress === null || this.progress.total === 0
				? 0
				: Math.round(this.progress.done * 100 / this.progress.total);
		},
		resultText(): string
		{
			return Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_RESULT_SUMMARY', this.assignedCount, {
				'#ASSIGNED#': formatInteger(this.assignedCount),
				'#TOTAL#': formatInteger(this.askedCount),
				'#FAILED#': formatInteger(this.failures.length),
			}) ?? '';
		},
		retryText(): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RETRY_FAILED', {
				'#COUNT#': formatInteger(this.failures.length),
			}) ?? '';
		},
	},
	watch: {
		// The slider is not to be closed while batches are still being sent. The word goes at once:
		// a finished assignment closes the slider in the same tick, before a deferred watcher runs.
		isApplying: {
			handler(isApplying: boolean): void
			{
				this.$emit('busy', isApplying);
			},
			flush: 'sync',
		},
		previewKey: {
			handler(key: string | null): void
			{
				this.cancelPreview();
				if (key !== null && key !== this.previewedKey)
				{
					this.previewTimer = window.setTimeout((): void => {
						this.previewTimer = null;
						void this.runPreview();
					}, this.previewDelay);
				}
			},
			immediate: true,
		},
	},
	mounted(): void
	{
		this.nameFields();
	},
	updated(): void
	{
		this.nameFields();
	},
	beforeUnmount(): void
	{
		this.cancelPreview();
		this.previewRequest++;
	},
	methods: {
		formatInteger,
		sizeText(gigabytes: number | null): string
		{
			return phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_SIZE')
				.replace('#SIZE#', formatInteger(gigabytes ?? 0));
		},
		handleLimitChange(limit: string): void
		{
			this.limit = limit;
		},
		handleLimitBlur(): void
		{
			this.isTouched = true;
		},
		cancelPreview(): void
		{
			if (this.previewTimer !== null)
			{
				clearTimeout(this.previewTimer);
				this.previewTimer = null;
			}
		},
		/**
		 * Counts what the assignment would do. Employees it cannot reach are left out of the selection
		 * at once, so the number and the total on the screen are the ones that will be assigned; the
		 * answer is then taken as the answer for the selection without them.
		 */
		async runPreview(): Promise<void>
		{
			const quotaGb = this.quotaGb;
			if (quotaGb === null || this.count === 0)
			{
				return;
			}

			const request = ++this.previewRequest;
			const key = this.previewKey;
			this.isPreviewing = true;
			this.hasPreviewError = false;

			try
			{
				const preview = await previewQuotaAssignment(this.selection.userIds, quotaGb);
				// The employees or the limit changed while it was being counted: the answer is for
				// somebody else, and the count that follows the change answers instead.
				if (request !== this.previewRequest || key !== this.previewKey)
				{
					return;
				}

				if (preview.excluded.length > 0)
				{
					this.selection.exclude(preview.excluded.map((recipient: ExcludedRecipient): number => recipient.userId));
					this.excluded = [...this.excluded, ...preview.excluded];
					LiveAnnouncer.announce(phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_EXCLUDED_TITLE'));
				}

				this.preview = preview;
				this.confirmations = { belowUsage: false, unknownUsage: false };
				this.previewedKey = this.previewKey;
			}
			catch
			{
				if (request === this.previewRequest)
				{
					this.preview = null;
					this.hasPreviewError = true;
				}
			}
			finally
			{
				if (request === this.previewRequest)
				{
					this.isPreviewing = false;
				}
			}
		},
		handleConfirm(kind: keyof Confirmations, value: boolean): void
		{
			this.confirmations = { ...this.confirmations, [kind]: value };
		},
		async handleApply(): Promise<void>
		{
			if (!this.canApply || this.quotaGb === null)
			{
				return;
			}

			this.askedCount = this.count;
			await this.send({
				userIds: this.selection.userIds,
				quotaGb: this.quotaGb,
				// The button named the replacement, so pressing it agreed to it.
				confirmReplace: this.replaceImplied || this.needsReplace,
				// An employee whose space is counted only after the assignment may turn out to be
				// over the limit as well; the administrator accepted that too.
				confirmBelowUsage: this.confirmations.belowUsage || this.confirmations.unknownUsage,
			});
		},
		// Sends the assignment again to the employees it failed for, and to nobody else.
		async handleRetry(): Promise<void>
		{
			if (this.isApplying || !this.canRetry || this.lastRequest === null || this.failures.length === 0)
			{
				return;
			}

			await this.send({
				...this.lastRequest,
				userIds: this.failures.map((failure: BatchFailure): number => failure.userId),
			});
		},
		async send(request: AssignBatchRequest): Promise<void>
		{
			this.isApplying = true;
			this.assignError = null;
			this.lastRequest = request;
			this.progress = request.userIds.length > MAX_BATCH_SIZE
				? { done: 0, total: request.userIds.length }
				: null;

			const outcome = await assignQuotas(request, (done: number, total: number): void => {
				if (this.progress !== null)
				{
					this.progress = { done, total };
				}
			});

			this.isApplying = false;
			this.progress = null;

			if (isWholeFailure(outcome))
			{
				this.assignError = outcome.failed.find((failure: BatchFailure): boolean => failure.message !== '')
					?.message ?? phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR');
				LiveAnnouncer.announce(phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR_TITLE'));

				return;
			}

			// A refusal a repeated attempt met again word for word is met on every attempt after it too.
			this.canRetry = !isSameRefusal(this.failures, outcome);
			this.assignedCount += outcome.assigned.length;
			this.failures = outcome.failed;
			this.$emit('applied', outcome);

			if (this.failures.length > 0)
			{
				LiveAnnouncer.announce(this.resultText);
				void this.$nextTick((): void => {
					(this.$refs.result as HTMLElement | undefined)?.focus();
				});
			}
		},
		// The name the server gave, or the one the field showed, or the number of the employee.
		failureName(failure: BatchFailure): string
		{
			if (failure.name !== '')
			{
				return failure.name;
			}

			const chip = this.selection.chips.find(
				(candidate: RecipientChip): boolean => candidate.key === `user:${failure.userId}`,
			);

			return chip?.title ?? (Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RESULT_UNNAMED', {
				'#ID#': String(failure.userId),
			}) ?? '');
		},
		failureReason(failure: BatchFailure): string
		{
			return failure.message === '' ? phrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR') : failure.message;
		},
		focusLimit(): void
		{
			const limit: { focus?: () => void } = this.$refs.limitInput ?? {};
			limit.focus?.();
		},
		// The field of the design system hands nothing written on its own tag down to the input.
		nameFields(): void
		{
			const box = this.$refs.limitField;
			const input = Type.isElementNode(box) ? box.querySelector('input') : null;
			Dom.attr(input, 'id', LIMIT_INPUT_ID);
			Dom.attr(input, 'inputmode', 'numeric');
			// A limit is no value of the browser to remember: its suggestions would paint the field over.
			Dom.attr(input, 'autocomplete', 'off');
			Dom.attr(input, 'aria-invalid', this.limitError === null ? null : 'true');
			Dom.attr(
				input,
				'aria-describedby',
				this.limitError === null ? LIMIT_HINT_ID : `${LIMIT_ERROR_ID} ${LIMIT_HINT_ID}`,
			);

			const footer = this.footer ?? this.$el;
			const retry = Type.isElementNode(footer)
				? footer.querySelector<HTMLElement>(`[data-testid="${RETRY_TEST_ID}"]`)
				: null;
			Dom.attr(retry, 'aria-label', this.hasResult
				? Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RETRY_FAILED_ARIA', {
					'#COUNT#': formatInteger(this.failures.length),
				})
				: null);

			// The button names the replacement; the note over it tells whose limits go.
			const apply = Type.isElementNode(footer)
				? footer.querySelector<HTMLElement>(`[data-testid="${APPLY_TEST_ID}"]`)
				: null;
			Dom.attr(apply, 'aria-describedby', this.needsReplace ? REPLACE_NOTE_ID : null);
		},
	},
	template: `
		<div class="disk-restrictions-settings-quota-limit-step" data-testid="disk-restrictions-quota-limit-step">
			<template v-if="hasResult">
				<div
					ref="result"
					class="disk-restrictions-settings-quota-limit-step__result"
					tabindex="-1"
					data-testid="disk-restrictions-quota-limit-result"
				>
					<TextSm tag="p" data-testid="disk-restrictions-quota-limit-result-summary">{{ resultText }}</TextSm>
					<ul
						class="disk-restrictions-settings-quota-limit-step__failures"
						data-testid="disk-restrictions-quota-limit-failures"
					>
						<li
							v-for="failure in failures"
							:key="failure.userId"
							class="disk-restrictions-settings-quota-limit-step__failure"
							:data-testid="'disk-restrictions-quota-limit-failure-' + failure.userId"
						>
							<TextSm>{{ failureName(failure) }}</TextSm>
							<Text2Xs class="disk-restrictions-settings-quota-limit-step__reason">
								{{ failureReason(failure) }}
							</Text2Xs>
						</li>
					</ul>
				</div>
			</template>
			<template v-else>
				<!-- The wizard puts the choice of employees here: both fields stand in one card. -->
				<div class="disk-restrictions-settings-quota-limit-step__card" data-testid="disk-restrictions-quota-limit-card">
				<slot name="recipients"/>
				<div
					ref="limitField"
					class="disk-restrictions-settings-quota-limit-step__field"
					data-testid="disk-restrictions-quota-limit-field"
				>
					<div class="disk-restrictions-settings-quota-limit-step__label-row">
						<TextSm tag="label" class="disk-restrictions-settings-quota-limit-step__label" :for="limitInputId">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_LABEL') }}
						</TextSm>
						<BIcon
							v-hint="limitHint"
							class="disk-restrictions-settings-quota-limit-step__hint-icon"
							:name="Outline.QUESTION"
							:size="18"
							color="var(--ui-color-base-4)"
							tabindex="0"
							role="img"
							:aria-label="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT')"
							data-testid="disk-restrictions-quota-limit-hint-icon"
						/>
					</div>
					<div class="disk-restrictions-settings-quota-limit-step__limit">
						<BInput
							ref="limitInput"
							:modelValue="limit"
							:size="InputSize.Md"
							:placeholder="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_PLACEHOLDER')"
							:design="isApplying ? InputDesign.Disabled : InputDesign.Grey"
							stretched
							data-testid="disk-restrictions-quota-limit-input"
							@update:modelValue="handleLimitChange"
							@blur="handleLimitBlur"
						/>
						<Text2Xs class="disk-restrictions-settings-quota-limit-step__unit" aria-hidden="true">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_UNIT') }}
						</Text2Xs>
					</div>
					<Text2Xs
						v-if="limitError !== null"
						:id="limitErrorId"
						class="disk-restrictions-settings-quota-limit-step__error"
						role="alert"
						data-testid="disk-restrictions-quota-limit-error"
					>
						{{ limitError }}
					</Text2Xs>
					<visually-hidden :id="limitHintId" data-testid="disk-restrictions-quota-limit-hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT') }}
					</visually-hidden>
				</div>
				</div>
				<div
					v-if="totalText !== ''"
					class="disk-restrictions-settings-quota-limit-step__total"
					data-testid="disk-restrictions-quota-limit-total"
				>
					<div class="disk-restrictions-settings-quota-limit-step__stats" aria-hidden="true">
						<div class="disk-restrictions-settings-quota-limit-step__stat">
							<span class="disk-restrictions-settings-quota-limit-step__stat-icon">
								<BIcon :name="Outline.GROUP" :size="20" color="var(--ui-color-accent-main-primary)"/>
							</span>
							<div class="disk-restrictions-settings-quota-limit-step__stat-text">
								<TextXs class="disk-restrictions-settings-quota-limit-step__stat-label">
									{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_EMPLOYEES') }}
								</TextXs>
								<HeadlineSm data-testid="disk-restrictions-quota-limit-stat-employees">
									{{ formatInteger(count) }}
								</HeadlineSm>
							</div>
						</div>
						<div class="disk-restrictions-settings-quota-limit-step__stat">
							<span class="disk-restrictions-settings-quota-limit-step__stat-icon">
								<BIcon :name="Outline.STORAGE" :size="20" color="var(--ui-color-accent-main-primary)"/>
							</span>
							<div class="disk-restrictions-settings-quota-limit-step__stat-text">
								<TextXs class="disk-restrictions-settings-quota-limit-step__stat-label">
									{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_EACH') }}
								</TextXs>
								<HeadlineSm data-testid="disk-restrictions-quota-limit-stat-each">
									{{ sizeText(quotaGb) }}
								</HeadlineSm>
							</div>
						</div>
						<div class="disk-restrictions-settings-quota-limit-step__stat">
							<span class="disk-restrictions-settings-quota-limit-step__stat-icon">
								<BIcon :name="Outline.DATABASE" :size="20" color="var(--ui-color-accent-main-primary)"/>
							</span>
							<div class="disk-restrictions-settings-quota-limit-step__stat-text">
								<div class="disk-restrictions-settings-quota-limit-step__stat-label-row">
									<TextXs class="disk-restrictions-settings-quota-limit-step__stat-label">
										{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_TOTAL') }}
									</TextXs>
									<BIcon
										v-hint="totalNoteHint"
										class="disk-restrictions-settings-quota-limit-step__hint-icon"
										:name="Outline.INFO_CIRCLE"
										:size="16"
										color="var(--ui-color-base-4)"
										tabindex="0"
										role="img"
										:aria-label="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE')"
										data-testid="disk-restrictions-quota-limit-total-note-icon"
									/>
							</div>
							<HeadlineSm data-testid="disk-restrictions-quota-limit-stat-total">
								{{ sizeText(count * quotaGb) }}
							</HeadlineSm>
							</div>
						</div>
					</div>
					<visually-hidden>{{ totalText }}</visually-hidden>
					<visually-hidden>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE') }}</visually-hidden>
				</div>
				<Alert
					v-if="shownExcluded.length > 0"
					:design="AlertDesign.tintedWarning"
					data-testid="disk-restrictions-quota-limit-excluded"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_EXCLUDED_TITLE') }}</TextSm>
						<ul class="disk-restrictions-settings-quota-limit-step__excluded">
							<li
								v-for="recipient in shownExcluded"
								:key="recipient.userId"
								:data-testid="'disk-restrictions-quota-limit-excluded-' + recipient.userId"
							>
								<TextSm>{{ recipient.name }}</TextSm>
							</li>
						</ul>
					</div>
				</Alert>
				<Alert
					v-if="isNobodyLeft"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-quota-limit-nobody"
				>
					<TextSm>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_EXCLUDED_EMPTY') }}</TextSm>
				</Alert>
				<Alert
					v-if="hasPreviewError"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-quota-limit-preview-error"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_PREVIEW_ERROR') }}</TextSm>
						<div>
							<UiButton
								:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_PREVIEW_RETRY')"
								:style="AirButtonStyle.OUTLINE"
								:size="ButtonSize.SMALL"
								:dataset="{ testid: 'disk-restrictions-quota-limit-preview-retry-btn' }"
								@click="runPreview"
							/>
						</div>
					</div>
				</Alert>
				<div
					v-if="needsBelowUsage || needsUnknownUsage"
					class="disk-restrictions-settings-quota-limit-step__confirmations"
				>
					<Alert
						v-if="needsBelowUsage"
						:design="AlertDesign.tintedWarning"
						data-testid="disk-restrictions-quota-limit-below-usage"
					>
						<div class="disk-restrictions-settings-quota-limit-step__warning">
							<TextSm>{{ belowUsageText }}</TextSm>
							<div class="disk-restrictions-settings-quota-limit-step__confirm">
								<Checkbox
									:id="confirmBelowUsageId"
									:modelValue="confirmations.belowUsage"
									:disabled="isApplying"
									:size="CheckboxSize.Md"
									data-testid="disk-restrictions-quota-limit-confirm-below-usage"
									@update:modelValue="handleConfirm('belowUsage', $event)"
								/>
								<TextXs tag="label" :for="confirmBelowUsageId">
									{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BELOW_USAGE_CONFIRM') }}
								</TextXs>
							</div>
						</div>
					</Alert>
					<Alert
						v-if="needsUnknownUsage"
						:design="AlertDesign.tintedWarning"
						data-testid="disk-restrictions-quota-limit-unknown-usage"
					>
						<div class="disk-restrictions-settings-quota-limit-step__warning">
							<TextSm>{{ unknownUsageText }}</TextSm>
							<div class="disk-restrictions-settings-quota-limit-step__confirm">
								<Checkbox
									:id="confirmUnknownUsageId"
									:modelValue="confirmations.unknownUsage"
									:disabled="isApplying"
									:size="CheckboxSize.Md"
									data-testid="disk-restrictions-quota-limit-confirm-unknown-usage"
									@update:modelValue="handleConfirm('unknownUsage', $event)"
								/>
								<TextXs tag="label" :for="confirmUnknownUsageId">
									{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_UNKNOWN_USAGE_CONFIRM') }}
								</TextXs>
							</div>
						</div>
					</Alert>
				</div>
			</template>
			<div
				v-if="progress !== null"
				class="disk-restrictions-settings-quota-limit-step__progress"
				data-testid="disk-restrictions-quota-limit-progress"
			>
				<TextSm aria-hidden="true">{{ progressText }}</TextSm>
				<div
					class="disk-restrictions-settings-quota-limit-step__bar"
					role="progressbar"
					aria-valuemin="0"
					:aria-valuemax="progress.total"
					:aria-valuenow="progress.done"
					:aria-valuetext="progressText"
				>
					<div class="disk-restrictions-settings-quota-limit-step__bar-fill" :style="{ width: progressPercent + '%' }"/>
				</div>
			</div>
			<Alert
				v-if="assignError !== null"
				:design="AlertDesign.tintedAlert"
				role="alert"
				data-testid="disk-restrictions-quota-limit-assign-error"
			>
				<div class="disk-restrictions-settings-quota-limit-step__warning">
					<TextSm accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR_TITLE') }}</TextSm>
					<TextSm>{{ assignError }}</TextSm>
				</div>
			</Alert>
			<Teleport :to="footer ?? 'body'" :disabled="footer === null">
				<div v-if="hasResult" class="disk-restrictions-settings-quota-wizard__actions">
					<UiButton
						v-if="canRetry"
						:text="retryText"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:loading="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-limit-retry-btn' }"
						@click="handleRetry"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_CLOSE')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						:disabled="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-limit-close-btn' }"
						@click="$emit('close')"
					/>
				</div>
				<div v-else class="disk-restrictions-settings-quota-wizard__panel">
				<!-- The replacement is told beside the button that does it, not in the body of the slider. -->
				<div
					v-if="needsReplace"
					id="disk-restrictions-quota-replace-note"
					class="disk-restrictions-settings-quota-wizard__note"
					data-testid="disk-restrictions-quota-limit-replace"
				>
					<BIcon :name="Outline.INFO_CIRCLE" :size="18" color="var(--ui-color-base-3)" aria-hidden="true"/>
					<TextSm>{{ replaceText }}</TextSm>
				</div>
				<div class="disk-restrictions-settings-quota-wizard__actions">
					<UiButton
						:text="applyText"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:disabled="!canApply"
						:loading="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-limit-apply-btn' }"
						@click="handleApply"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_CANCEL')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						:disabled="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-wizard-cancel-btn' }"
						@click="$emit('close')"
					/>
				</div>
				</div>
			</Teleport>
		</div>
	`,
});

// An attempt that wrote nothing because no batch of it went through at all.
function isWholeFailure(outcome: BatchOutcome): boolean
{
	return outcome.assigned.length === 0
		&& outcome.failed.length > 0
		&& outcome.failed.every((failure: BatchFailure): boolean => failure.code === REQUEST_FAILED_CODE);
}

function countPhrase(code: string, count: number): string
{
	return Loc.getMessagePlural(code, count, { '#COUNT#': formatInteger(count) }) ?? '';
}

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

function isSameRefusal(before: BatchFailure[], after: BatchOutcome): boolean
{
	if (before.length === 0 || after.assigned.length > 0 || before.length !== after.failed.length)
	{
		return false;
	}

	return after.failed.every((failure: BatchFailure, index: number): boolean => {
		return failure.userId === before[index].userId
			&& failure.code === before[index].code
			&& failure.message === before[index].message;
	});
}

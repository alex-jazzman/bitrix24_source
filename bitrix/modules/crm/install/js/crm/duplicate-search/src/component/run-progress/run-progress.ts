// Progress panel mounted under the list — `application/duplicate-search` mounts it into
// the container it was constructed with (itself resolved via `ProgressBarRepository` one level up,
// in `crm.entity-list.panel`). Reads the `Run` model through its pub/sub (`vue-components.md`: a
// vanilla class instance cannot become reactive `data`), never mutates it directly — mutating
// actions go through `feature/stop-run`, per the component -> model rule in `architecture.md` § 7.
// Polling itself (`feature/watch-run`) lives one level up, in the extension class, so it survives
// this component being unmounted and remounted with the slider.
import { Dialog } from 'ui.system.dialog';
import { Loc, Tag } from 'main.core';
import { ProgressBar } from 'ui.progressbar';
import { Button, type ButtonOptions } from 'ui.buttons';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { LiveAnnouncer } from 'ui.a11y';
import { TextSm, Text2Xs } from 'ui.system.typography.vue';
import { defineComponent, markRaw } from 'vue';

import { getRunStateView, ProgressBarKind } from '../../lib/run-state-view/run-state-view';
import type { ProgressBarKindValue } from '../../lib/run-state-view/run-state-view';
import type { RunStateView } from '../../lib/run-state-view/run-state-view';
import { getRunErrorMessageKey } from '../../lib/run-error-view/run-error-view';
import { getStallMessage } from '../../feature/detect-stall/detect-stall';
import type { StallMessage } from '../../feature/detect-stall/detect-stall';
import { stopRun } from '../../feature/stop-run/stop-run';
import { markRunClosed } from '../../feature/close-run/close-run';
import { ActiveRunStates, FinalRunStates, RunState } from '../../const/run-state';
import type { RunStateValue } from '../../const/run-state';
import type { Run } from '../../model/run/run';
import type { PhaseTiming } from '../../types';
import './run-progress.css';

function createDialogButton(options: Partial<ButtonOptions>): Button
{
	return new Button(options as ButtonOptions);
}

let nextProgressId = 0;

type RunProgressData = {
	state: RunStateValue | null,
	processedItems: number,
	totalItems: number,
	totalEntities: number | null,
	processedEntities: number | null,
	resultIncomplete: boolean,
	foundGroups: number,
	isStalled: boolean,
	isAgentAlive: boolean,
	errorCode: string | null,
	phaseTimings: PhaseTiming[],
	isStateAvailable: boolean,
	isStopping: boolean,
	isAlreadyFinished: boolean,
	stopErrorMessage: string,
	unsubscribeFields: (() => void) | null,
	unsubscribeAvailability: (() => void) | null,
	// Held only so that unmounting can take it off the screen: a confirmation whose component is
	// gone answers to nobody, and "Да" would call `doStop()` on a dead instance.
	stopDialog: Dialog | null,
	progressBar: ProgressBar | null,
	activeProgressBarKind: ProgressBarKindValue | null,
	progressTitleId: string,
};

export const RunProgress = defineComponent({
	name: 'CrmDuplicateSearchRunProgress',

	components: {
		UiButton,
		Alert,
		TextSm,
		Text2Xs,
	},

	props: {
		run: {
			/** @type Run */
			type: Object,
			required: true,
		},
	},

	emits: ['retryState', 'openResult', 'restricted', 'runNotFound', 'closed'],

	setup()
	{
		return {
			stopButtonStyle: AirButtonStyle.OUTLINE_NO_ACCENT,
			resultLinkStyle: AirButtonStyle.PLAIN_ACCENT,
			closeButtonStyle: AirButtonStyle.PLAIN_NO_ACCENT,
			buttonSize: ButtonSize.SMALL,
			warningAlertDesign: AlertDesign.tintedWarning,
			errorAlertDesign: AlertDesign.tintedAlert,
		};
	},

	data(): RunProgressData
	{
		const run = this.run as Run;

		return {
			state: run.state,
			processedItems: run.processedItems,
			totalItems: run.totalItems,
			totalEntities: run.totalEntities,
			processedEntities: run.processedEntities,
			resultIncomplete: run.resultIncomplete,
			foundGroups: run.foundGroups,
			isStalled: run.isStalled,
			isAgentAlive: run.isAgentAlive,
			errorCode: run.errorCode,
			phaseTimings: run.phaseTimings,
			isStateAvailable: run.isStateAvailable,
			isStopping: false,
			isAlreadyFinished: false,
			stopErrorMessage: '',
			unsubscribeFields: null,
			unsubscribeAvailability: null,
			stopDialog: null,
			progressBar: null,
			activeProgressBarKind: null,
			progressTitleId: `crm-duplicate-search-progress-title-${++nextProgressId}`,
		};
	},

	computed: {
		runStateView(): RunStateView
		{
			return getRunStateView(this.state ?? RunState.Cancelled, {
				processedItems: this.processedItems,
				totalItems: this.totalItems,
				foundGroups: this.foundGroups,
				totalEntities: this.totalEntities,
				processedEntities: this.processedEntities,
				resultIncomplete: this.resultIncomplete,
			});
		},

		runStateAnnouncement(): string
		{
			const { titleKey } = this.runStateView;

			return titleKey ? this.loc(titleKey) : '';
		},

		stallMessage(): StallMessage
		{
			if (!this.isStateAvailable)
			{
				return { show: false, messageKey: null };
			}

			return getStallMessage(this.state ?? RunState.Cancelled, this.isStalled, this.isAgentAlive);
		},

		subtitleText(): string
		{
			const { subtitle } = this.runStateView;
			if (subtitle === null)
			{
				return '';
			}

			const replacements = {
				'#PROCESSED#': String(subtitle.processedItems),
				'#TOTAL#': String(subtitle.totalItems),
			};
			if (subtitle.unit === 'entities')
			{
				return this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_OF_TOTAL', replacements);
			}

			const key = subtitle.unit === 'buckets'
				? 'CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_BUCKETS_OF_TOTAL'
				: 'CRM_DUPLICATE_SEARCH_PROGRESS_PROCESSED_MERGE_GROUPS_OF_TOTAL'
			;

			return Loc.getMessagePlural(key, subtitle.totalItems, replacements) ?? '';
		},

		foundGroupsText(): string
		{
			return Loc.getMessagePlural('CRM_DUPLICATE_SEARCH_PROGRESS_FOUND_GROUPS', this.foundGroups, {
				'#COUNT#': String(this.foundGroups),
			}) ?? '';
		},

		totalEntitiesText(): string
		{
			if (this.totalEntities === null)
			{
				return '';
			}

			return Loc.getMessagePlural('CRM_DUPLICATE_SEARCH_PROGRESS_TOTAL_ENTITIES', this.totalEntities, {
				'#TOTAL#': String(this.totalEntities),
			}) ?? '';
		},

		showStopButton(): boolean
		{
			return this.runStateView.showStopButton && !this.isAlreadyFinished;
		},

		/** `errorCode` is the *last pass's* error, not the request's — it
		 * keeps polling and may clear on the next pass, so it is only worth surfacing while the run
		 * is still active; a final state's own title (`runStateView.titleKey`) already explains the
		 * outcome. */
		runErrorMessage(): string | null
		{
			if (this.errorCode === null || !ActiveRunStates.includes(this.state ?? RunState.Cancelled))
			{
				return null;
			}

			return getRunErrorMessageKey(this.errorCode);
		},

		/** Shown once a run is final so the user has a way to dismiss it — otherwise, now that
		 * `restore()` raises the panel on every list load, a finished run's panel
		 * would sit under the list forever (task requirement following that fix). `cancelled` is
		 * excluded on purpose: `runStateView.isHidden` already keeps this whole block from
		 * rendering for it, nothing to close. */
		showCloseButton(): boolean
		{
			return FinalRunStates.includes(this.state ?? RunState.Cancelled) && this.state !== RunState.Cancelled;
		},

		phaseTimingRows(): Array<PhaseTiming & { titleKey: string }>
		{
			return this.phaseTimings.map((timing) => ({
				...timing,
				titleKey: timing.phase === 'groups'
					? 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_GROUPING'
					: 'CRM_DUPLICATE_SEARCH_PROGRESS_STATE_COLLECTING_KEYS',
			}));
		},
	},

	watch: {
		runStateAnnouncement(message: string, previousMessage: string): void
		{
			if (previousMessage !== '' && message !== '' && message !== previousMessage)
			{
				LiveAnnouncer.announce(message, 'polite');
			}
		},

		runStateView(): void
		{
			void this.$nextTick(() => this.syncProgressBar());
		},
		isStateAvailable(): void
		{
			void this.$nextTick(() => this.syncProgressBar());
		},
	},

	mounted(): void
	{
		const run = this.run as Run;

		this.unsubscribeFields = run.subscribe((fields) => {
			this.state = fields.state;
			this.processedItems = fields.processedItems;
			this.totalItems = fields.totalItems;
			this.totalEntities = fields.totalEntities;
			this.processedEntities = fields.processedEntities;
			this.resultIncomplete = fields.resultIncomplete;
			this.foundGroups = fields.foundGroups;
			this.isStalled = fields.isStalled;
			this.isAgentAlive = fields.isAgentAlive;
			this.errorCode = fields.errorCode;
			this.phaseTimings = fields.phaseTimings;

			// A fresh, authoritative snapshot landed (a poll, a pull event, a restore) — whatever
			// the previous stop attempt left behind no longer describes the current run.
			// `stopErrorMessage` would otherwise sit under a panel that has since reached `done`
			// without this reset; `isAlreadyFinished` is a stand-in for what this same snapshot now
			// states directly, so it should never disagree with it.
			this.stopErrorMessage = '';
			this.isAlreadyFinished = false;
		});

		this.unsubscribeAvailability = run.subscribeAvailability((isStateAvailable) => {
			this.isStateAvailable = isStateAvailable;
		});
		void this.$nextTick(() => this.syncProgressBar());
	},

	beforeUnmount(): void
	{
		this.unsubscribeFields?.();
		this.unsubscribeAvailability?.();
		this.closeStopDialog();
		this.destroyProgressBar();
	},

	methods: {
		syncProgressBar(): void
		{
			const host = this.$refs.progressBarHost as HTMLElement | undefined;
			if (!this.isStateAvailable || this.runStateView.progressBarKind === ProgressBarKind.None || !host)
			{
				this.destroyProgressBar();
				return;
			}

			const progressBarKind = this.runStateView.progressBarKind;
			const isIndeterminate = progressBarKind === ProgressBarKind.Indeterminate;
			const value = isIndeterminate ? 30 : (this.runStateView.progressRatio ?? 0) * 100;
			if (
				this.progressBar !== null
				&& (
					this.activeProgressBarKind !== progressBarKind
					|| (progressBarKind === ProgressBarKind.Determinate && this.progressBar.getValue() >= 100 && value < 100)
				)
			)
			{
				this.destroyProgressBar();
			}
			if (this.progressBar === null)
			{
				this.progressBar = markRaw(new ProgressBar({ value, maxValue: 100, infiniteLoading: isIndeterminate }));
				this.activeProgressBarKind = progressBarKind;
				this.progressBar.renderTo(host);
			}
			this.progressBar.update(value);
		},

		destroyProgressBar(): void
		{
			this.progressBar?.destroy();
			this.progressBar = null;
			this.activeProgressBarKind = null;
		},

		handleRetryState(): void
		{
			this.$emit('retryState');
		},

		handleOpenResult(): void
		{
			this.$emit('openResult');
		},

		handleCloseClick(): void
		{
			const { runId } = this.run as Run;
			if (runId !== null)
			{
				markRunClosed(runId);
			}

			this.$emit('closed');
		},

		handleStopClick(): void
		{
			if (this.isStopping)
			{
				return;
			}

			// `markRaw`, per the Vue-component reference: `Dialog` keeps private `#` fields, and
			// reaching them through Vue's reactive proxy throws.
			const dialog = markRaw(new Dialog({
				title: this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_TITLE'),
				content: Tag.render`<div>${this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_TEXT')}</div>`,
				hasOverlay: true,
				rightButtons: [
					createDialogButton({
						text: this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_YES'),
						useAirDesign: true,
						style: AirButtonStyle.FILLED_ALERT,
						onclick: (): {} => {
							this.closeStopDialog();
							void this.doStop();

							return {};
						},
					}),
					createDialogButton({
						text: this.loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_CONFIRM_CANCEL'),
						useAirDesign: true,
						style: AirButtonStyle.PLAIN,
						onclick: (): {} => {
							this.closeStopDialog();

							return {};
						},
					}),
				],
			}));

			this.stopDialog = dialog;
			dialog.show();
		},

		closeStopDialog(): void
		{
			this.stopDialog?.hide();
			this.stopDialog = null;
		},

		async doStop(): Promise<void>
		{
			if (this.isStopping)
			{
				return;
			}

			this.isStopping = true;
			this.stopErrorMessage = '';

			const result = await stopRun(this.run as Run);

			this.isStopping = false;

			if (result.status === 'success' || result.status === 'alreadyFinished')
			{
				this.isAlreadyFinished = result.status === 'alreadyFinished';

				return;
			}

			if (result.status === 'runNotFound')
			{
				this.$emit('runNotFound');

				return;
			}

			if (result.outcome.type === 'restricted')
			{
				this.$emit('restricted', result.outcome.message);

				return;
			}

			this.stopErrorMessage = result.outcome.message;
		},
	},

	template: `
		<div class="crm-duplicate-search-progress" data-testid="crm-duplicate-search-progress-root">
			<div v-if="!isStateAvailable" class="crm-duplicate-search-progress__unavailable">
				<Alert :design="errorAlertDesign">
					<TextSm tag="span">{{ loc('CRM_DUPLICATE_SEARCH_PROGRESS_UNAVAILABLE') }}</TextSm>
				</Alert>
				<UiButton
					:dataset="{ testid: 'crm-duplicate-search-progress-retry-btn' }"
					:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_UNAVAILABLE_RETRY')"
					:style="stopButtonStyle"
					:size="buttonSize"
					@click="handleRetryState"
				/>
			</div>

			<template v-else-if="!runStateView.isHidden">
				<div class="crm-duplicate-search-progress__header">
					<TextSm :id="progressTitleId" tag="span" data-testid="crm-duplicate-search-progress-state">
						{{ loc(runStateView.titleKey) }}
					</TextSm>

					<UiButton
						v-if="showStopButton"
						:dataset="{ testid: 'crm-duplicate-search-progress-stop-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_STOP_BUTTON')"
						:style="stopButtonStyle"
						:size="buttonSize"
						:loading="isStopping"
						@click="handleStopClick"
					/>

					<UiButton
						v-if="showCloseButton"
						:dataset="{ testid: 'crm-duplicate-search-progress-close-btn' }"
						:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_CLOSE_BUTTON')"
						:style="closeButtonStyle"
						:size="buttonSize"
						@click="handleCloseClick"
					/>
				</div>

				<Text2Xs v-if="subtitleText" tag="div" class="crm-duplicate-search-progress__subtitle">
					{{ subtitleText }}
				</Text2Xs>
				<Text2Xs v-if="runStateView.showFoundGroups" tag="div">{{ foundGroupsText }}</Text2Xs>
				<Text2Xs v-if="runStateView.showTotalEntities" tag="div">{{ totalEntitiesText }}</Text2Xs>

				<div
					v-if="runStateView.progressBarKind !== 'none'"
					class="crm-duplicate-search-progress__bar"
					role="progressbar"
					:aria-labelledby="progressTitleId"
					aria-valuemin="0"
					aria-valuemax="100"
					:aria-valuenow="runStateView.progressRatio === null ? null : runStateView.progressRatio * 100"
					:aria-valuetext="subtitleText || null"
				>
					<div ref="progressBarHost" class="crm-duplicate-search-progress__bar-host" aria-hidden="true"></div>
				</div>

				<Alert
					v-if="stallMessage.show"
					data-testid="crm-duplicate-search-progress-stalled-alert"
					:design="warningAlertDesign"
				>
					<TextSm tag="span">{{ loc(stallMessage.messageKey) }}</TextSm>
				</Alert>

				<Alert v-if="runErrorMessage" :design="warningAlertDesign">
					<TextSm tag="span">{{ loc(runErrorMessage) }}</TextSm>
				</Alert>

				<Alert v-if="stopErrorMessage" :design="errorAlertDesign">
					<TextSm tag="span">{{ stopErrorMessage }}</TextSm>
				</Alert>

				<div v-if="phaseTimingRows.length > 0" class="crm-duplicate-search-progress__phase-timings" data-testid="crm-duplicate-search-progress-phase-timings">
					<div
						v-for="timing in phaseTimingRows"
						:key="timing.phase + timing.startedAt"
						class="crm-duplicate-search-progress__phase-timing"
					>
						<Text2Xs tag="span">{{ loc(timing.titleKey) }}</Text2Xs>
						<Text2Xs tag="span">{{ timing.startedAt }} — {{ timing.finishedAt }} · {{ timing.durationMs }} мс · {{ timing.status }}</Text2Xs>
					</div>
				</div>

				<UiButton
					v-if="runStateView.showResultLink"
					class="crm-duplicate-search-progress__result-link"
					:dataset="{ testid: 'crm-duplicate-search-progress-result-link' }"
					:text="loc('CRM_DUPLICATE_SEARCH_PROGRESS_RESULT_LINK')"
					:style="resultLinkStyle"
					:size="buttonSize"
					@click="handleOpenResult"
				/>
			</template>
		</div>
	`,
});

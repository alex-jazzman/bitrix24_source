import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm } from 'ui.system.typography.vue';
import { IllustrationName } from 'ui.system.illustration.vue';

import { QueueIssueKind, queueStatusIssueKind, type QueueView } from 'disk.docked-uploader.internal.model';
import { QueueAction } from 'disk.docked-uploader.internal.const.action';
import { IssueCard, type IssueCardQueueChip } from 'disk.docked-uploader.internal.component.issue-card';
import { LimitPopup } from 'disk.docked-uploader.internal.feature.limit-popup';
import { QueueActions } from 'disk.docked-uploader.internal.feature.queue-actions';

import './status-banner.css';

// What each status block says, by the kind the model resolved. The kinds name the PATH out of
// the stop, not the portal the queue runs on: a storage quota puts a cloud portal on the
// non-commercial path exactly as a box one does (AC-064). The lang keys they point at keep
// their historical cloud/box wording - the same reading the ADR prescribes for the wire value
// `error_quota_box`.
type BannerPresentation = { tone: string; illustration: string; titleKey: string; textKey: string };

const PRESENTATION: Record<string, BannerPresentation> = {
	[QueueIssueKind.QuotaTariff]: {
		tone: 'error',
		illustration: IllustrationName.STORAGE__ALERT,
		titleKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_CLOUD_TITLE',
		textKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_CLOUD_TEXT',
	},
	// The non-commercial stop carries its way out in the TEXT and in no button of its own:
	// AC-033 is met by DISK_DOCKED_UPLOADER_BANNER_QUOTA_BOX_TEXT ("free some space or ask
	// the administrator"), so rewording that phrase silently drops a MUST criterion. The
	// secondary actions this banner used to emit were removed on purpose and are not to be
	// restored until a contractual target exists for them - a button that opens nothing is
	// the defect this decision avoids. Open product question: the InfoHelper codes tracked
	// in QUESTIONS-infohelper-codes-2026-08-10.md.
	[QueueIssueKind.QuotaStorage]: {
		tone: 'error',
		illustration: IllustrationName.STORAGE__ALERT,
		titleKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_BOX_TITLE',
		textKey: 'DISK_DOCKED_UPLOADER_BANNER_QUOTA_BOX_TEXT',
	},
	[QueueIssueKind.Error]: {
		tone: 'error',
		illustration: IllustrationName.CLOUD__ALERT,
		titleKey: 'DISK_DOCKED_UPLOADER_BANNER_ERROR_TITLE',
		textKey: 'DISK_DOCKED_UPLOADER_BANNER_ERROR_OTHER_TEXT',
	},
};

/**
 * Queue-level status block (P3.T2 / P6.T2 / P9.T4): a stop for space or a retriable-error
 * state, read strictly from the DTO - queue displayStatus / quotaScenario / availableActions -
 * never by decoding errorCode or by recomposing what the server composed. The fork itself
 * lives in the model beside the predicate the section header paints itself with, so the two
 * cannot disagree about the state of one queue.
 *
 * It is rendered as the active card of the single stack of attention blocks, which names the
 * queue it belongs to with the `meta` caption (the block no longer stands inside its section).
 *
 * The commercial part belongs to an external module: the tariff path offers a details link
 * that opens the limit popup by the queue infoHelperCode, and the widget never renders a
 * buy-plan or enable-demo control of its own (AC-030/031/053). Retry-all delegates to the
 * queue-actions use-case and stays scoped to the queues of the block (AC-075).
 *
 * One block stands for every queue in the same trouble: `queue` is the first of them and
 * decides the kind, `queues` lists them all, and the ways out act on each of them.
 */
export const StatusBanner = defineComponent({
	name: 'DiskDockedUploaderStatusBanner',
	components: { IssueCard, UiButton, TextSm },
	props: {
		queue: {
			type: Object as PropType<QueueView>,
			required: true,
		},
		// Every queue of the block, the first one included; empty means `queue` alone.
		queues: {
			type: Array as PropType<QueueView[]>,
			default: () => [],
		},
		// The chips naming the queues of the block, resolved by the stack.
		queueChips: {
			type: Array as PropType<IssueCardQueueChip[]>,
			default: () => [],
		},
		// "Storage · Folder" of the queue, resolved by the stack.
		meta: {
			type: String,
			default: '',
		},
		// Whether the caption is for a screen reader only - decided by the stack.
		metaForReader: {
			type: Boolean,
			default: false,
		},
	},
	setup()
	{
		return { AirButtonStyle, ButtonSize };
	},
	computed: {
		presentation(): BannerPresentation | null
		{
			const kind = queueStatusIssueKind(this.queue);

			return kind === null ? null : PRESENTATION[kind];
		},
		// Every kind says in a sentence what happened and what to do about it; for a stop for
		// space it is the only place that does (AC-033), and the details link follows it.
		textKey(): string
		{
			return this.presentation ? this.presentation.textKey : '';
		},
		showDetails(): boolean
		{
			return queueStatusIssueKind(this.queue) === QueueIssueKind.QuotaTariff;
		},
		showRetryAll(): boolean
		{
			return queueStatusIssueKind(this.queue) === QueueIssueKind.Error;
		},
		// Restoring is offered strictly by the token: its gate is the STORED stop for space,
		// which the client cannot tell from a composed `requires_action` and must not try to
		// (AC-054/094). Both stop paths get the same button - they differ in the error beside
		// it and in the details link, not in the way out.
		showResume(): boolean
		{
			return this.blockQueues.some((queue: QueueView) => queue.availableActions.includes(QueueAction.Resume));
		},
		blockQueues(): QueueView[]
		{
			return this.queues.length > 0 ? this.queues : [this.queue];
		},
		// An empty action row would still cost the gap under the caption.
		hasActions(): boolean
		{
			return this.showRetryAll || this.showResume;
		},
	},
	methods: {
		// The popup hangs on the link itself, and the link is rendered by this component, so
		// its node lives in the tree Vue owns and comes straight off the ref. That is why the
		// affordance is a plain element and not a DS button: ui.vue3.components.button builds
		// the real <button> through ui.buttons and inserts it NEXT TO its placeholder, outside
		// that tree, leaving the component root an empty fragment whose $el is an anchor
		// comment - an anchor LimitPopup refuses, and the only way out of the stop would
		// silently do nothing.
		onDetails(): void
		{
			LimitPopup.openForQueue(this.queue, this.$refs.detailsLink as HTMLElement);
		},
		onRetryAll(): void
		{
			this.blockQueues
				.filter((queue: QueueView) => queue.availableActions.includes(QueueAction.RetryFailed))
				.forEach((queue: QueueView) => {
					void QueueActions.retryAllFailed(queue.queueId);
				});
		},
		onResume(): void
		{
			this.blockQueues
				.filter((queue: QueueView) => queue.availableActions.includes(QueueAction.Resume))
				.forEach((queue: QueueView) => {
					void QueueActions.resume(queue.queueId);
				});
		},
	},
	template: `
		<IssueCard
			v-if="presentation"
			testId="disk-docked-uploader-status-banner"
			nodePrefix="disk-docked-uploader-banner"
			:illustration="presentation.illustration"
			:title="loc(presentation.titleKey)"
			:text="textKey ? loc(textKey) : ''"
			:meta="meta"
			:metaForReader="metaForReader"
			:queueChips="queueChips"
		>
			<template v-if="showDetails" #textAfter>
				<button
					ref="detailsLink"
					type="button"
					class="disk-docked-uploader-status-banner__link"
					aria-haspopup="dialog"
					data-testid="disk-docked-uploader-banner-details-link"
					@click="onDetails"
				>
					<TextSm className="disk-docked-uploader-status-banner__link-text">
						{{ loc('DISK_DOCKED_UPLOADER_BANNER_DETAILS') }}
					</TextSm>
				</button>
			</template>
			<template v-if="hasActions" #actions>
				<UiButton
					v-if="showResume"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc('DISK_DOCKED_UPLOADER_ACTION_RESUME')"
					:dataset="{ testid: 'disk-docked-uploader-banner-resume-btn' }"
					@click="onResume"
				/>
				<UiButton
					v-if="showRetryAll"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc('DISK_DOCKED_UPLOADER_ACTION_RETRY_ALL')"
					:dataset="{ testid: 'disk-docked-uploader-banner-retry-all-btn' }"
					@click="onRetryAll"
				/>
			</template>
		</IssueCard>
	`,
});

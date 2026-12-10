import { defineComponent } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';
import { Loc } from 'main.core';

import {
	ItemType,
	QueueIssueKind,
	collectQueueIssues,
	queueStatusIssueKind,
	useQueueStore,
	type ItemView,
	type QueueIssue,
	type QueueView,
} from 'disk.docked-uploader.internal.model';
import { DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { ItemAction } from 'disk.docked-uploader.internal.const.action';
import { CollapsedBar } from 'disk.docked-uploader.internal.component.collapsed-bar';
import { DockedHeader } from 'disk.docked-uploader.internal.component.docked-header';
import { OverallProgress, type OverallView } from 'disk.docked-uploader.internal.component.overall-progress';
import { IssueStack } from 'disk.docked-uploader.internal.component.issue-stack';
import { QueuePanel } from 'disk.docked-uploader.internal.component.queue-panel';
import { LiveRegion } from 'disk.docked-uploader.internal.component.live-region';
import { QueueActions } from 'disk.docked-uploader.internal.feature.queue-actions';
import { PickFiles } from 'disk.docked-uploader.internal.feature.pick-files';
import {
	BizProcGate,
	bizProcScenarioForItem,
	bizProcTargetForItem,
} from 'disk.docked-uploader.internal.feature.bizproc-gate';
import { type BizProcScenario } from 'disk.docked-uploader.internal.feature.bizproc-params';
import { type BizProcTarget } from 'disk.docked-uploader.internal.infrastructure.service.bizproc-service';
import { showDismissConfirm } from 'disk.docked-uploader.internal.component.dismiss-confirm';
import { showReplaceConfirm } from 'disk.docked-uploader.internal.component.replace-confirm';
import { openBizProcDrawer } from 'disk.docked-uploader.internal.component.bizproc-drawer';

import './docked-widget.css';

const ERROR_STATUSES = new Set<string>([
	DisplayStatus.Error,
	DisplayStatus.ErrorConnection,
	DisplayStatus.ErrorQuotaCloud,
	DisplayStatus.ErrorQuotaBox,
	DisplayStatus.ErrorPermission,
	DisplayStatus.ErrorSize,
	DisplayStatus.ErrorEmpty,
	DisplayStatus.ErrorFormat,
	DisplayStatus.ErrorBlocked,
	DisplayStatus.ErrorRestriction,
	DisplayStatus.ErrorBizprocParams,
]);

const TERMINAL_STATUSES = new Set<string>([DisplayStatus.Success, DisplayStatus.Cancelled]);

// The states that move on without the user: a transfer running or waiting its turn, and one
// the queue limit holds back until a slot frees up. The states that wait for a PERSON
// (interrupted_needs_file, duplicate_conflict, error_bizproc_params) are deliberately absent -
// next to a failure they mean the work has stopped, not that it carries on.
const RUNNING_STATUSES = new Set<string>([
	DisplayStatus.Queued,
	DisplayStatus.Uploading,
	DisplayStatus.Blocked,
]);

/**
 * The rows of one (storage, scenario) pair the banner acts on: the ones the server failed
 * for missing parameters (they are requeued) and the ones a decline is holding back, whose
 * transfer never started and only has to be let go (AC-096).
 */
type PairRows = {
	storageId: number | null;
	scenario: BizProcScenario;
	// Target of the first row of the group - what the server authorizes the collection by.
	// Any row of the pair would do: they are all rows the user is entitled to commit.
	target: BizProcTarget;
	failedItemIds: string[];
	waitingItemIds: string[];
};

/**
 * Root widget component: collapsed bar vs expanded panel by the local store state.
 * It aggregates the byte totals, the remaining count and the summary status across all
 * restored queues and feeds them to the children. Three independent actions meet here and
 * are routed to the queue-actions use-case: the cross of ONE queue cancels that queue
 * (AC-088), the widget cross closes the whole widget after a confirmation of its own
 * (SC-015) and a row action names its element.
 * Collapse / expand are local store state handled by the header / bar.
 */
export const DockedWidget = defineComponent({
	name: 'DiskDockedUploaderWidget',
	components: { CollapsedBar, DockedHeader, OverallProgress, IssueStack, QueuePanel, LiveRegion },
	computed: {
		...mapState(useQueueStore, [
			'collapsed',
			'queueList',
			'itemList',
			'getTopLevelItems',
			'analyzingRows',
			'queuesNeedingBizProcParams',
			'queuesWaitingForBizProcParams',
			'queuesWithActiveBizProcParams',
		]),
		// Whether the cards of the stack already word what the line under the bar would say, so
		// the line does not repeat it. Only cards that explain THAT state count: a parameter card
		// says nothing of a file refused for rights, and a refusal no retry cures has no card at
		// all - the line is then the only place the failure is told.
		hasStatusStrip(): boolean
		{
			const kinds = new Set(collectQueueIssues(this.queueList, {
				needing: this.queuesNeedingBizProcParams,
				waiting: this.queuesWaitingForBizProcParams,
				active: this.queuesWithActiveBizProcParams,
			}).map((issue: QueueIssue) => issue.kind));

			if (this.overallStatus === 'quota')
			{
				return kinds.has(QueueIssueKind.QuotaTariff);
			}

			if (this.overallStatus === 'no_space')
			{
				return kinds.has(QueueIssueKind.QuotaStorage);
			}

			const failed = this.itemList.filter((item: ItemView) => ERROR_STATUSES.has(item.displayStatus));

			return failed.length > 0 && failed.every((item: ItemView) => {
				if (item.displayStatus === DisplayStatus.ErrorBizprocParams)
				{
					return kinds.has(QueueIssueKind.BizProcFill);
				}

				return item.availableActions.includes(ItemAction.Retry) && kinds.has(QueueIssueKind.Error);
			});
		},
		// Folders still being traversed come last: that is where their real rows will
		// appear once the queue is created, so nothing moves when they take over.
		rows(): ItemView[]
		{
			return [
				...this.queueList.flatMap((queue: QueueView) => this.getTopLevelItems(queue.queueId)),
				...this.analyzingRows,
			];
		},
		overall(): OverallView
		{
			let total = 0;
			let uploaded = 0;
			this.queueList.forEach((queue: QueueView) => {
				total += queue.totalSize;
				uploaded += queue.uploadedSize;
			});

			const remaining = this.rows.filter((item: ItemView) => !TERMINAL_STATUSES.has(item.displayStatus)).length;

			return {
				total,
				uploaded,
				remaining,
				status: this.overallStatus,
				running: this.isTransferring,
				waiting: this.isWaitingForNetwork,
			};
		},
		// Files that would be on their way but for the network: nothing moves, yet the upload is
		// not stuck - it goes on by itself once the link is back.
		isWaitingForNetwork(): boolean
		{
			return this.itemList.some((item: ItemView) => {
				return RUNNING_STATUSES.has(item.displayStatus) && item.waitingForNetwork;
			});
		},
		// Whether bytes are actually on their way now - the running work less the files that
		// wait for the network to come back: the bars move only while this holds.
		isTransferring(): boolean
		{
			return this.analyzingRows.length > 0
				|| this.itemList.some((item: ItemView) => {
					return RUNNING_STATUSES.has(item.displayStatus) && !item.waitingForNetwork;
				});
		},
		// Whether anything is still going to move by itself. Folders being traversed count as
		// work of their own: they live outside itemList and become rows of a queue once the
		// traversal ends (AC-013).
		hasRunningWork(): boolean
		{
			return this.analyzingRows.length > 0
				|| this.itemList.some((item: ItemView) => RUNNING_STATUSES.has(item.displayStatus));
		},
		overallStatus(): string
		{
			// Which stop it was is the model's classification, asked here exactly as the
			// banner asks it. The tariff stop is `quota` and carries the storage glyph; a storage
			// limit is `no_space` - the same words, the warning glyph of SC-008.
			if (this.queueList.some((queue: QueueView) => queueStatusIssueKind(queue) === QueueIssueKind.QuotaTariff))
			{
				return 'quota';
			}

			// A storage out of space parks its queue in `requires_action`: the summary says so in
			// the words of the stop, not as a failure to retry - a retry cannot cure it.
			if (this.queueList.some((queue: QueueView) => queueStatusIssueKind(queue) === QueueIssueKind.QuotaStorage))
			{
				return 'no_space';
			}

			const failed = this.itemList.filter((item: ItemView) => ERROR_STATUSES.has(item.displayStatus));
			if (failed.length > 0)
			{
				// Only a failure a retry can cure asks to try again; one that no retry helps
				// (rights, size, a blocked or restricted disk) says that not every file made it.
				const retriable = failed.some((item: ItemView) => item.availableActions.includes(ItemAction.Retry));
				const stem = retriable ? 'failed' : 'incomplete';

				return this.hasRunningWork ? `${stem}_active` : stem;
			}

			if (this.queueList.length > 0
				&& this.queueList.every((queue: QueueView) => queue.displayStatus === QueueDisplayStatus.Completed))
			{
				// `completed` says every element is terminal, not that every element landed:
				// a queue that ended through cancel is completed too (AC-021). Calling that
				// "Done" next to a percentage well under 100 reads as "all uploaded".
				return this.itemList.some((item: ItemView) => item.displayStatus === DisplayStatus.Cancelled)
					? 'cancelled'
					: 'completed';
			}

			return 'active';
		},
		// Queues that reached `completed` in this session - watched to schedule their
		// client-local auto-hide (AC-005).
		completedQueueIds(): string[]
		{
			return this.queueList
				.filter((queue: QueueView) => queue.displayStatus === QueueDisplayStatus.Completed)
				.map((queue: QueueView) => queue.queueId);
		},
		// The uploader session as a single value, so the watcher below fires on its boundary
		// and on nothing else (AC-093).
		sessionSignature(): string
		{
			const store = useQueueStore();

			return `${store.sessionSeq}:${store.sessionOpen ? 'open' : 'closed'}`;
		},
		// The widget is the last node of the body and belongs to no section of the page, so
		// without a landmark of its own a user arriving by Tab hears a bare button and cannot
		// reach it by region navigation at all (WCAG 1.3.1/2.4.6). The name is the title the
		// panel already carries; Loc rather than loc() because the landmark must hold even
		// where the app is mounted without the localization mixin.
		widgetLabel(): string
		{
			return Loc.getMessage('DISK_DOCKED_UPLOADER_TITLE') ?? '';
		},
	},
	watch: {
		completedQueueIds: {
			handler(ids: string[]): void
			{
				ids.forEach((queueId) => QueueActions.scheduleAutoHide(queueId));
			},
			immediate: true,
		},
		// The session closes when the last of its queues is over; the parameter sets, their
		// versions and the API-05 descriptors go with it, so the first queue of the next
		// session determines its parameters afresh (AC-093).
		sessionSignature: {
			handler(): void
			{
				BizProcGate.syncSession();
			},
			immediate: true,
		},
	},
	methods: {
		// Row actions bubble up as { action, itemId }; cancel/retry go to the queue-actions
		// use-case straight away, replace through its confirmation below. selectFile (P3.T3)
		// and the blocked-storage InfoHelper (P3.T2) are handled at the row, where the click /
		// bind element live.
		onRowAction({ action, itemId }: { action: string; itemId: string }): void
		{
			switch (action)
			{
				case ItemAction.Retry:
					void QueueActions.retryItem(itemId);
					break;
				case ItemAction.Cancel:
					void QueueActions.cancelItem(itemId);
					break;
				case ItemAction.Replace:
					void this.replaceConflicting(itemId);
					break;
				default:
					break;
			}
		},
		/**
		 * Replace of a duplicate-name element (SC-011): the layout asks it in a modal of its
		 * own, so the row's button opens the question and nothing else. A declined question
		 * touches neither the element nor the queue - it keeps waiting in duplicate_conflict
		 * with both of its actions - and only the answer goes on down the ordinary replace
		 * path, where the queue-actions gate collects the edit-scenario BizProc parameters
		 * through the drawer before the request (SC-012).
		 */
		async replaceConflicting(itemId: string): Promise<void>
		{
			const item = useQueueStore().getItem(itemId);
			if (item === undefined || !(await showReplaceConfirm(item.name)))
			{
				return;
			}

			await QueueActions.resolveConflict(itemId, 'replace', openBizProcDrawer);
		},
		onCancelQueue(queueId: string): void
		{
			void QueueActions.cancelQueue(queueId);
		},
		// Closing addresses the widget, so it names no queue; the confirmation dialog is
		// injected as a callback, keeping the use-case free of the component layer.
		onClose(): void
		{
			void QueueActions.dismiss((count: number) => showDismissConfirm(count));
		},
		// The traversal / policy dialog window has no queue yet, so calling it off is not
		// a dismiss: nothing exists server-side to close (P2.T1).
		onCancelPending(): void
		{
			PickFiles.cancelPending();
		},
		// Re-opens the blocking BizProc collection from the block CTA (P3.T4/SC-012). A failed
		// row is re-driven by its OWN (storage, scenario) pair - the very pair its commit will
		// read (upload-transport takes both off the element): a resolved-replace row commits a
		// new version (Edit-event parameters) while a fresh-file row commits the Create-event
		// ones, and a queue put in a group-disk slider belongs to a storage the widget context
		// no longer names. So the failed rows are grouped by the pair; each present pair is
		// collected once through the gate, then its rows are requeued in one batched retry
		// (CONTRACT-API-06) - the byte-less re-commit then carries the matching set. A declined
		// collection leaves that pair's rows failed (AC-051); a not-required one still requeues,
		// letting the server re-verdict instead of stranding the user on the banner. The retry
		// stays queue-scoped (AC-075). `done` re-arms the banner CTA once the dispatch is over.
		async onCollectBizProc({ queueId, done }: { queueId: string; done?: () => void }): Promise<void>
		{
			try
			{
				const rowsByPair = this.collectRowsByPair(queueId);
				for (const { storageId, scenario, target, failedItemIds, waitingItemIds } of rowsByPair)
				{
					// eslint-disable-next-line no-await-in-loop
					const outcome = await BizProcGate.ensureCollected(storageId, scenario, openBizProcDrawer, target);
					if (outcome === 'cancelled')
					{
						// AC-096: a second decline changes nothing either - the rows keep their
						// statuses, the queue keeps waiting and the button stays where it is.
						continue;
					}

					if (failedItemIds.length > 0)
					{
						// eslint-disable-next-line no-await-in-loop
						await QueueActions.retryItems(failedItemIds);
					}

					QueueActions.startWaiting(waitingItemIds);
				}
			}
			finally
			{
				done?.();
			}
		},
		/**
		 * `Change parameters` (AC-078): the same drawer on the values in force, once per pair
		 * the queue actually holds. It does not stop the upload and requeues nothing - the new
		 * version simply becomes the one every following fixation of that pair applies.
		 */
		async onChangeBizProc({ queueId, done }: { queueId: string; done?: () => void }): Promise<void>
		{
			try
			{
				for (const { storageId, scenario, target } of BizProcGate.pairsOfQueue(queueId))
				{
					// eslint-disable-next-line no-await-in-loop
					await BizProcGate.changeParameters(storageId, scenario, openBizProcDrawer, target);
				}
			}
			finally
			{
				done?.();
			}
		},
		// The rows of one queue the parameter affordance acts on, grouped by the pair their
		// commit reads. A row's own storage (contract value, else the enqueue stamp) decides:
		// a restored row of a foreign storage must not collect for the page it was reloaded
		// on, and the widget context stands in only for a row that carries neither.
		collectRowsByPair(queueId: string): PairRows[]
		{
			const store = useQueueStore();
			const queue = store.getQueue(queueId);
			if (queue === undefined)
			{
				return [];
			}

			const byPair = new Map<string, PairRows>();
			queue.itemIds.forEach((itemId) => {
				const item = store.getItem(itemId);
				if (item === undefined)
				{
					return;
				}

				const storageId = item.storageId ?? store.context.storageId;
				const scenario = bizProcScenarioForItem(item);
				const failed = item.displayStatus === DisplayStatus.ErrorBizprocParams;
				// Only leaves are held back by a wait: a folder-item carries no bytes of its
				// own, and handing one to the transport would send it down the reselect path.
				const waiting = item.type === ItemType.File
					&& item.displayStatus === DisplayStatus.Queued
					&& BizProcGate.isWaiting(storageId, scenario);
				if (!failed && !waiting)
				{
					return;
				}

				const key = `${storageId}:${scenario}`;
				const pair = byPair.get(key) ?? {
					storageId,
					scenario,
					target: bizProcTargetForItem(item),
					failedItemIds: [],
					waitingItemIds: [],
				};
				if (failed)
				{
					pair.failedItemIds.push(itemId);
				}
				else
				{
					pair.waitingItemIds.push(itemId);
				}

				byPair.set(key, pair);
			});

			return [...byPair.values()];
		},
	},
	template: `
		<div
			class="disk-docked-uploader-widget"
			role="region"
			:aria-label="widgetLabel"
			data-testid="disk-docked-uploader-root"
		>
			<LiveRegion/>
			<CollapsedBar
				v-if="collapsed"
				:overall="overall"
				@close="onClose"
			/>
			<template v-else>
				<div class="disk-docked-uploader-widget__header">
					<DockedHeader @close="onClose"/>
					<div class="disk-docked-uploader-widget__issues" data-testid="disk-docked-uploader-widget-issues">
						<IssueStack @collectBizProc="onCollectBizProc" @changeBizProc="onChangeBizProc"/>
					</div>
					<OverallProgress :overall="overall" :wordingInStrip="hasStatusStrip"/>
				</div>
				<div class="disk-docked-uploader-widget__body">
					<QueuePanel
						:queues="queueList"
						@action="onRowAction"
						@cancelQueue="onCancelQueue"
						@cancelPending="onCancelPending"
					/>
				</div>
			</template>
		</div>
	`,
});

import { defineComponent } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';
import { Loc } from 'main.core';

import {
	QueueIssueKind,
	collectQueueIssues,
	queueCaptionAt,
	useQueueStore,
	type QueueIssue,
	type QueueView,
} from 'disk.docked-uploader.internal.model';
import { StatusBanner } from 'disk.docked-uploader.internal.component.status-banner';
import { BizProcBanner } from 'disk.docked-uploader.internal.component.bizproc-banner';
import { A11yAnnouncer } from 'disk.docked-uploader.internal.feature.a11y-announcer';
import type { IssueCardQueueChip } from 'disk.docked-uploader.internal.component.issue-card';

import './issue-stack.css';

// How many decorative layers peek out from under the active card. Two is what the layout
// draws: the stack says "there is more behind this one", not how much more.
const MAX_LAYERS = 2;

// One block of the stack: the issues it stands for. A stop for space or a failure that one
// retry solves is the same trouble whichever queue it hit, so one block gathers every queue
// in it and names them by chips; the process parameters are asked queue by queue.
type IssueBlock = {
	key: string;
	kind: string;
	issues: QueueIssue[];
};

const QUEUE_BY_QUEUE_KINDS = new Set<string>([QueueIssueKind.BizProcFill, QueueIssueKind.BizProcChange]);

// The order blocks are stacked in, the most important first. The summary line under the bar
// gives way to the cards, so the card on top must be the one that explains the state: a stop
// for space, then a failure, and only then the process parameters.
const KIND_RANK: ReadonlyArray<string> = [
	QueueIssueKind.QuotaTariff,
	QueueIssueKind.QuotaStorage,
	QueueIssueKind.Error,
	QueueIssueKind.BizProcFill,
	QueueIssueKind.BizProcChange,
];

function rankOf(kind: string): number
{
	const rank = KIND_RANK.indexOf(kind);

	return rank === -1 ? KIND_RANK.length : rank;
}

/**
 * The single stack of attention blocks of the widget (MD-07..MD-10), between the summary
 * progress and the list of queue sections.
 *
 * The blocks are ordered by importance (KIND_RANK): the stop for space first, then the
 * failure, then the process parameters; blocks of one kind keep the order of their queues.
 *
 * Only ONE block is live - the first, most important of them; the rest are represented by up
 * to two purely decorative layers peeking out from under it. The user works the stack down:
 * a block whose reason is gone disappears and the next one takes its place, which is why the
 * layers carry no content and no gesture of their own (nothing to click there, per the layout).
 *
 * Every block names its queue with the caption of that queue's section - with one block on
 * screen at a time, that caption is the only thing tying it to a section.
 */
export const IssueStack = defineComponent({
	name: 'DiskDockedUploaderIssueStack',
	components: { StatusBanner, BizProcBanner },
	emits: ['collectBizProc', 'changeBizProc'],
	computed: {
		...mapState(useQueueStore, [
			'queueList',
			'queuesNeedingBizProcParams',
			'queuesWaitingForBizProcParams',
			'queuesWithActiveBizProcParams',
		]),
		issues(): QueueIssue[]
		{
			return collectQueueIssues(this.queueList, {
				needing: this.queuesNeedingBizProcParams,
				waiting: this.queuesWaitingForBizProcParams,
				active: this.queuesWithActiveBizProcParams,
			});
		},
		blocks(): IssueBlock[]
		{
			const blocks: IssueBlock[] = [];
			const byKind = new Map<string, IssueBlock>();
			this.issues.forEach((issue: QueueIssue) => {
				if (QUEUE_BY_QUEUE_KINDS.has(issue.kind))
				{
					blocks.push({ key: issue.key, kind: issue.kind, issues: [issue] });

					return;
				}

				let block = byKind.get(issue.kind);
				if (!block)
				{
					block = { key: `kind:${issue.kind}`, kind: issue.kind, issues: [] };
					byKind.set(issue.kind, block);
					blocks.push(block);
				}
				block.issues.push(issue);
			});

			// Array.prototype.sort is stable, so blocks of one kind keep the queue order.
			return blocks.sort((a: IssueBlock, b: IssueBlock) => rankOf(a.kind) - rankOf(b.kind));
		},
		activeBlock(): IssueBlock | null
		{
			return this.blocks[0] ?? null;
		},
		// The first issue of the active block: its queue decides the kind and the reading order.
		active(): QueueIssue | null
		{
			return this.activeBlock?.issues[0] ?? null;
		},
		activeQueues(): QueueView[]
		{
			return this.activeBlock ? this.activeBlock.issues.map((issue: QueueIssue) => issue.queue) : [];
		},
		// The queues of the active block, each by the caption of its section and its storage.
		queueChips(): IssueCardQueueChip[]
		{
			if (!this.activeBlock)
			{
				return [];
			}

			// The separator of "Storage · Folder", read off the phrase rather than assumed.
			const separator = Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_TARGET', {
				'#STORAGE#': '',
				'#FOLDER#': '',
			}) ?? '';

			return this.activeBlock.issues.map((issue: QueueIssue) => {
				const caption = queueCaptionAt(this.queueList, issue.position);
				const storage = issue.queue.storageName ?? '';
				const hasFolder = storage !== ''
					&& Boolean(issue.queue.targetFolderName)
					&& separator !== ''
					&& caption.startsWith(storage + separator);

				return {
					caption,
					storagePart: hasFolder ? storage : undefined,
					separator: hasFolder ? separator : undefined,
					folderPart: hasFolder ? caption.slice(storage.length + separator.length) : undefined,
					storageName: issue.queue.storageName,
					storageKind: issue.queue.storageKind ?? null,
					storageImageSrc: issue.queue.storageImageSrc ?? null,
				};
			});
		},
		// The blocks behind the active one, capped at what the layout draws.
		layerCount(): number
		{
			return Math.min(Math.max(this.blocks.length - 1, 0), MAX_LAYERS);
		},
		isBizProcIssue(): boolean
		{
			return this.active !== null
				&& (this.active.kind === QueueIssueKind.BizProcFill
					|| this.active.kind === QueueIssueKind.BizProcChange);
		},
		bizProcMode(): string
		{
			return this.active !== null && this.active.kind === QueueIssueKind.BizProcChange ? 'change' : 'fill';
		},
		innerClass(): string
		{
			return this.layerCount > 0
				? 'disk-docked-uploader-issue-stack__inner --stacked'
				: 'disk-docked-uploader-issue-stack__inner';
		},
		// The destination of the queue, falling back on its place in the list when the answer
		// carried no names - the same caption its section header shows.
		caption(): string
		{
			return this.active === null
				? ''
				: queueCaptionAt(this.queueList, this.active.position);
		},
		// The queues are named by the chips of the block; the plain caption line is not drawn
		// besides them.
		isCaptionForReader(): boolean
		{
			return true;
		},
		activeQueueId(): string
		{
			return this.active === null ? '' : this.active.queue.queueId;
		},
	},
	watch: {
		// The block gives way to one of ANOTHER queue: what is heard is the reason of the switch
		// (the transition that lifted the previous block), not the fact that a different queue is
		// now the one asking for attention (A11Y-F5, WCAG 4.1.3). A block that opens on an empty
		// stack says nothing - the state behind it has just announced itself; neither does a block
		// of the same queue changing in place, which the bizproc banner speaks for.
		activeQueueId(next: string, previous: string): void
		{
			if (next === '' || previous === '')
			{
				return;
			}

			A11yAnnouncer.announce(Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_ISSUE_SWITCHED', {
				'#QUEUE#': this.caption,
			}) ?? '');
		},
	},
	template: `
		<div
			v-if="active"
			class="disk-docked-uploader-issue-stack"
			data-testid="disk-docked-uploader-issue-stack-wrap"
		>
			<div :class="innerClass" data-testid="disk-docked-uploader-issue-stack-inner">
				<div
					v-if="layerCount > 1"
					class="disk-docked-uploader-issue-stack__layer --back"
					aria-hidden="true"
					data-testid="disk-docked-uploader-issue-stack-layer-back"
				/>
				<div
					v-if="layerCount > 0"
					class="disk-docked-uploader-issue-stack__layer --mid"
					aria-hidden="true"
					data-testid="disk-docked-uploader-issue-stack-layer-mid"
				/>
				<div
					class="disk-docked-uploader-issue-stack__active"
					data-testid="disk-docked-uploader-issue-active-card"
				>
					<BizProcBanner
						v-if="isBizProcIssue"
						:key="active.queue.queueId"
						:mode="bizProcMode"
						:meta="caption"
						:metaForReader="isCaptionForReader"
						:queueChips="queueChips"
						@collect="(done) => $emit('collectBizProc', { queueId: active.queue.queueId, done })"
						@change="(done) => $emit('changeBizProc', { queueId: active.queue.queueId, done })"
					/>
					<StatusBanner
						v-else
						:queue="active.queue"
						:queues="activeQueues"
						:queueChips="queueChips"
						:meta="caption"
						:metaForReader="isCaptionForReader"
					/>
				</div>
			</div>
		</div>
	`,
});

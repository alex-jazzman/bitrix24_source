import { defineComponent, type PropType } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';
import { Loc } from 'main.core';
import { TextXs } from 'ui.system.typography.vue';

import { useQueueStore } from 'disk.docked-uploader.internal.model';
import { formatSize } from 'disk.docked-uploader.internal.lib.format-size';
import { computePercent, holdUntilConfirmed } from 'disk.docked-uploader.internal.lib.progress';

import './overall-progress.css';

export type OverallView = {
	total: number;
	uploaded: number;
	remaining: number;
	// 'active' | 'completed' | 'cancelled' | 'quota' | 'no_space' | 'failed' | 'failed_active'
	// | 'incomplete' | 'incomplete_active'
	status: string;
	// Whether any file is actually on its way - transferring, queued or waiting for a slot. A
	// queue that only waits for a person (a name conflict, a file to pick again) is not.
	// Left out, the work counts as running.
	running?: boolean;
	// Whether files wait for the network to come back: nothing moves, but nothing is stuck.
	waiting?: boolean;
};

const STATUS_LABEL_KEY: Record<string, string> = {
	completed: 'DISK_DOCKED_UPLOADER_OVERALL_DONE',
	cancelled: 'DISK_DOCKED_UPLOADER_OVERALL_CANCELLED',
	quota: 'DISK_DOCKED_UPLOADER_OVERALL_NO_SPACE',
	// A storage out of space: the same words as the tariff stop - a retry cannot cure it.
	no_space: 'DISK_DOCKED_UPLOADER_OVERALL_NO_SPACE',
	failed: 'DISK_DOCKED_UPLOADER_OVERALL_FAILED',
	failed_active: 'DISK_DOCKED_UPLOADER_OVERALL_FAILED',
	// Failures no retry can cure: the summary does not ask to try again.
	incomplete: 'DISK_DOCKED_UPLOADER_OVERALL_INCOMPLETE',
	incomplete_active: 'DISK_DOCKED_UPLOADER_OVERALL_INCOMPLETE',
};

// A failure or a stop for space - the states the status strip over the bar words. The fill
// turns red with them only once nothing is on its way any more: while other files still move,
// the bar keeps showing them moving and the red wording beside it tells the failure.
const ALERT_FILL_STATUSES = new Set<string>([
	'quota',
	'no_space',
	'failed',
	'failed_active',
	'incomplete',
	'incomplete_active',
]);

// The wording follows the failure whatever the queue is doing: the short summary is all the
// collapsed bar has room for, and the user has to learn that a file did not make it without
// waiting for the queue to drain (AC-024).
const ALERT_TEXT_STATUSES = ALERT_FILL_STATUSES;

// The states in which bytes are still on their way: only these animate the fill.
const MOVING_STATUSES = new Set<string>(['active', 'failed_active', 'incomplete_active']);

// A stop for space holds one queue, not the whole upload: while another queue still
// transfers, the bar keeps moving and the wording beside it tells the stop.
const STOP_STATUSES = new Set<string>(['quota', 'no_space']);

// The glowing edge of the fill fades out from here on, before it reaches the percent
// written at the right end of the bar.
const EDGE_GLOW_BELOW = 88;
// ...and shows up only once the fill is wide enough not to be all spot.
const EDGE_GLOW_FROM = 3;

/**
 * Byte-based aggregate progress with a short status. The byte numbers come live from
 * the store (owner: transport bytes + committed; other tabs/restore: the contract
 * aggregate) - progress is by data volume, not file count. The status token and the
 * remaining count are widget-derived and passed in.
 */
export const OverallProgress = defineComponent({
	name: 'DiskDockedUploaderOverallProgress',
	components: { TextXs },
	props: {
		overall: {
			type: Object as PropType<OverallView>,
			required: true,
		},
		// The status strip of the panel already words the trouble, with its way out: the line
		// under the bar then shows what is left instead of repeating it, and keeps the wording
		// for a screen reader only. The collapsed bar has no strip and words it itself.
		wordingInStrip: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		...mapState(useQueueStore, ['overallProgress']),
		percent(): number
		{
			return holdUntilConfirmed(computePercent(this.overallProgress), !this.isMoving);
		},
		hasAlertFill(): boolean
		{
			return ALERT_FILL_STATUSES.has(this.overall.status) && !this.isMoving;
		},
		hasAlertText(): boolean
		{
			return ALERT_TEXT_STATUSES.has(this.overall.status);
		},
		// Bytes are on their way: the bar may move by itself.
		isMoving(): boolean
		{
			if (STOP_STATUSES.has(this.overall.status))
			{
				return this.overall.running === true;
			}

			return MOVING_STATUSES.has(this.overall.status) && this.overall.running !== false;
		},
		// Nothing has landed yet while the work runs or waits for the network: a short segment
		// sweeps the empty track, so a long wait for the first bytes does not read as a stuck upload.
		isIndeterminate(): boolean
		{
			const isWorking = this.isMoving || this.overall.waiting === true;

			return isWorking && !this.hasAlertFill && this.percent === 0;
		},
		trackClass(): string
		{
			const track = 'disk-docked-uploader-progress-track';

			return this.isIndeterminate ? `${track} --indeterminate` : track;
		},
		fillClass(): string
		{
			const fill = 'disk-docked-uploader-progress-track__fill';
			if (this.hasAlertFill)
			{
				return `${fill} --alert`;
			}

			// The work is over and something landed: a part cancelled on the way does not take the
			// success away from what did get uploaded. Nothing landed at all stays neutral.
			if (this.overall.status === 'completed' || (this.overall.status === 'cancelled' && this.percent > 0))
			{
				return `${fill} --done`;
			}

			if (this.isMoving)
			{
				const edge = this.percent >= EDGE_GLOW_FROM && this.percent < EDGE_GLOW_BELOW ? ' --edge' : '';

				return `${fill} --active${edge}`;
			}

			return fill;
		},
		statusClass(): string
		{
			return this.hasAlertText ? 'disk-docked-uploader-text --error' : 'disk-docked-uploader-text --dim';
		},
		percentText(): string
		{
			return Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_STATUS_PERCENT', {
				'#PERCENT#': String(this.percent),
			}) ?? '';
		},
		// The light copy of the percent shows exactly where the fill runs under it.
		onFillClip(): Record<string, string>
		{
			return { clipPath: `inset(0 ${100 - this.percent}% 0 0)` };
		},
		// Once every file has landed "22 MB of 22 MB" only repeats itself: the volume is told once.
		volumeText(): string
		{
			const total = formatSize(this.overallProgress.total);
			if (this.overall.status === 'completed')
			{
				return total;
			}

			return Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_VOLUME', {
				'#UPLOADED#': formatSize(this.overallProgress.uploaded),
				'#TOTAL#': total,
			}) ?? '';
		},
		isWordingInStrip(): boolean
		{
			return this.wordingInStrip && this.hasAlertText;
		},
		remainingText(): string
		{
			return Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_REMAINING', {
				'#COUNT#': String(this.overall.remaining),
			}) ?? '';
		},
		statusText(): string
		{
			const key = STATUS_LABEL_KEY[this.overall.status];
			if (key)
			{
				return Loc.getMessage(key) ?? '';
			}

			return this.remainingText;
		},
	},
	template: `
		<div class="disk-docked-uploader-overall" data-testid="disk-docked-uploader-overall-progress">
			<div :class="trackClass" data-testid="disk-docked-uploader-overall-track">
				<div :class="fillClass" :style="{ width: percent + '%' }" data-testid="disk-docked-uploader-overall-fill"/>
				<span
					v-if="!isIndeterminate"
					class="disk-docked-uploader-progress-track__label"
					aria-hidden="true"
					data-testid="disk-docked-uploader-overall-percent"
				>
					<TextXs className="disk-docked-uploader-text --dim">{{ percentText }}</TextXs>
				</span>
				<span
					v-if="!isIndeterminate"
					class="disk-docked-uploader-progress-track__label --on-fill"
					aria-hidden="true"
					:style="onFillClip"
				>
					<TextXs className="disk-docked-uploader-text --on-fill">{{ percentText }}</TextXs>
				</span>
			</div>
			<div class="disk-docked-uploader-overall__meta" data-testid="disk-docked-uploader-overall-meta">
				<span class="disk-docked-uploader-overall__label" data-testid="disk-docked-uploader-overall-label">
					<span class="disk-docked-uploader-overall__for-reader">{{ percentText }} </span>
					<TextXs className="disk-docked-uploader-text --dim">{{ volumeText }}</TextXs>
				</span>
				<span
					v-if="isWordingInStrip && overall.remaining > 0"
					class="disk-docked-uploader-overall__status"
					aria-hidden="true"
				>
					<TextXs className="disk-docked-uploader-text --dim">{{ remainingText }}</TextXs>
				</span>
				<span
					class="disk-docked-uploader-overall__status"
					:class="{ 'disk-docked-uploader-overall__for-reader': isWordingInStrip }"
					data-testid="disk-docked-uploader-overall-status"
				>
					<TextXs :className="statusClass">{{ statusText }}</TextXs>
				</span>
			</div>
		</div>
	`,
});

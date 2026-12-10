import { defineComponent, type PropType } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';
import { Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Avatar } from 'ui.vue3.components.avatar';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';

import {
	hasQueueProblem,
	isQueueStoppedForSpace,
	queueCaption,
	useQueueStore,
	type ItemView,
	type QueueView,
} from 'disk.docked-uploader.internal.model';
import { QueueAction } from 'disk.docked-uploader.internal.const.action';
import { DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { computePercent, holdUntilConfirmed } from 'disk.docked-uploader.internal.lib.progress';
import { setButtonAriaLabel } from 'disk.docked-uploader.internal.lib.aria-label';

import './queue-toolbar.css';

const CAPTION_CLASS = 'disk-docked-uploader-queue-toolbar__label-text';

// The rows that are on their way by themselves: transferring, queued, or waiting for a slot.
const RUNNING_STATUSES = new Set<string>([DisplayStatus.Queued, DisplayStatus.Uploading, DisplayStatus.Blocked]);

// The glowing edge of the fill fades out from here on, before it reaches the percent
// written at the right end of the bar - the same bound the overall bar keeps.
const EDGE_GLOW_BELOW = 88;
// ...and shows up only once the fill is wide enough not to be all spot.
const EDGE_GLOW_FROM = 3;

// The avatar of the storage beside the caption: as tall as the caption line.
const STORAGE_AVATAR_SIZE = 20;
// The shape tells the kind of storage the way the product draws its owners: a person is
// round, a group is a hexagon, the common storage and anything else a square.
const STORAGE_AVATAR_TYPE: Record<string, string> = {
	user: 'round',
	group: 'hexagon',
};
const STORAGE_AVATAR_TYPE_DEFAULT = 'square';

/**
 * Header of one queue section: where the queue uploads to, how far it has got, and the
 * cancel of THAT queue (AC-075). The cancel takes the unfinished elements of this queue,
 * keeps the successful ones, leaves the neighbour queues alone and never closes the widget
 * (AC-088/089). Availability is the queue's own `cancelAll` token - the server offers it
 * exactly while the queue holds something unfinished. Closing the widget is an affordance
 * of the header, not of a queue.
 *
 * `queue` is null for the group of folders still being traversed: no element exists
 * server-side yet, so the only thing on offer is calling the pick off (P2.T1).
 */
export const QueueToolbar = defineComponent({
	name: 'DiskDockedUploaderQueueToolbar',
	components: { Avatar, BIcon, UiButton, HeadlineXs, TextXs },
	props: {
		queue: {
			type: Object as PropType<QueueView | null>,
			default: null,
		},
		// Caption to fall back on when the destination of the queue is unknown - an older
		// server or a target that no longer resolves. It names the queue by its position,
		// which only the panel knows.
		fallbackLabel: {
			type: String,
			default: '',
		},
		// Whether the queue is held back for BizProc parameters (AC-051/063/096). Resolved by
		// the panel, which reads the same gate state for the prompt it raises beside the rows.
		awaitingParams: {
			type: Boolean,
			default: false,
		},
		// Caption the panel worked out over all the queues - it alone sees that two of them go
		// to the same place and tells them apart. Empty falls back on the queue's own caption.
		caption: {
			type: String,
			default: '',
		},
		// Whether the rows of the queue are folded under the header; null offers no fold at all
		// (the group of folders being traversed).
		rowsCollapsed: {
			type: Boolean,
			default: null,
		},
		// Name of the list of rows the fold shows and hides.
		rowsLabel: {
			type: String,
			default: '',
		},
	},
	emits: ['cancelQueue', 'cancelPending', 'toggleRows'],
	setup()
	{
		return { Outline, AirButtonStyle, ButtonSize, CAPTION_CLASS };
	},
	computed: {
		...mapState(useQueueStore, ['queueProgress', 'getTopLevelItems']),
		canCancel(): boolean
		{
			return this.queue !== null && this.queue.availableActions.includes(QueueAction.CancelAll);
		},
		// Destination of the queue, "Storage · Folder". The block this queue raises in the stack
		// of attention blocks names it with the very same caption - that caption is the only
		// tie the block has to a section, so both read it from one helper.
		sectionCaption(): string
		{
			return this.caption || queueCaption(this.queue, this.fallbackLabel);
		},
		// The storage is drawn only when the server named it: a queue known by its number alone
		// has no destination to picture.
		hasStorageAvatar(): boolean
		{
			return this.queue !== null && Boolean(this.queue.storageName);
		},
		storageAvatarType(): string
		{
			return STORAGE_AVATAR_TYPE[this.queue?.storageKind ?? ''] ?? STORAGE_AVATAR_TYPE_DEFAULT;
		},
		// Without a picture of its own a personal storage shows the silhouette of the design
		// system; a group or the common storage show the initials of their title instead, as
		// a silhouette would picture a person there.
		storageAvatarOptions(): Record<string, string | number>
		{
			const options: Record<string, string | number> = { size: STORAGE_AVATAR_SIZE };
			if (this.queue?.storageImageSrc)
			{
				options.picPath = this.queue.storageImageSrc;
			}
			else if (this.storageAvatarType !== STORAGE_AVATAR_TYPE.user)
			{
				options.title = this.queue?.storageName ?? '';
			}

			return options;
		},
		// The avatar reads its options once, when it is created: a picture or a kind that comes
		// later (the names of a queue may arrive after its first answer) re-creates it.
		storageAvatarKey(): string
		{
			return `${this.storageAvatarType}:${this.queue?.storageImageSrc ?? ''}:${this.queue?.storageName ?? ''}`;
		},
		// The avatar, the caption and the chevron are one target that shows and hides the rows.
		// The design system has no disclosure of its own, and every pressable of it writes its
		// text in a muted tone: the caption keeps the dark headline of the section, so the target
		// is a plain button that holds the pieces of the design system.
		hasFold(): boolean
		{
			return this.hasRowsToggle && this.sectionCaption !== '';
		},
		foldAttrs(): Record<string, string | null>
		{
			if (!this.hasFold)
			{
				return {};
			}

			return {
				type: 'button',
				'aria-expanded': this.rowsCollapsed === true ? 'false' : 'true',
				'aria-label': this.rowsLabel === '' ? null : this.rowsLabel,
				'data-testid': this.testId('toggle-btn'),
			};
		},
		hasRowsToggle(): boolean
		{
			return this.queue !== null && this.rowsCollapsed !== null;
		},
		// Byte progress of THIS queue, taken from the store: the contract numerator alone
		// travels with a whole QueueDto only, so a section built on it stood still between
		// the answers that carry one (see the store getter).
		percent(): number
		{
			if (this.queue === null)
			{
				return 0;
			}

			const isWorking = this.queue.displayStatus === QueueDisplayStatus.Active
				|| this.queue.displayStatus === QueueDisplayStatus.Pending;

			return holdUntilConfirmed(computePercent(this.queueProgress(this.queue.queueId)), !isWorking);
		},
		isStoppedForSpace(): boolean
		{
			return isQueueStoppedForSpace(this.queue);
		},
		// What the section paints in the alert accent is exactly what puts the queue into the
		// stack of attention blocks, so the header and the stack share the predicate.
		hasProblem(): boolean
		{
			return hasQueueProblem(this.queue);
		},
		statusText(): string
		{
			// A finished queue tells its outcome on its rows (uploaded, cancelled); a percent
			// beside them would count the cancelled bytes as missing.
			if (this.queue === null || this.queue.displayStatus === QueueDisplayStatus.Completed)
			{
				return '';
			}

			if (this.isStoppedForSpace)
			{
				return Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_NO_SPACE') ?? '';
			}

			if (this.awaitingParams)
			{
				return Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_STATUS_BIZPROC_WAIT') ?? '';
			}

			// Whatever is left of hasProblem here is the failure: both stops for space are worded
			// above. It is worded too, like they are - the alert accent alone leaves the section
			// with no trace of the trouble once the failed rows fall out of the render window
			// (A11Y-F3, WCAG 1.4.1). How far the queue got is still drawn on the bar below.
			if (this.hasProblem)
			{
				return Loc.getMessage('DISK_DOCKED_UPLOADER_OVERALL_FAILED') ?? '';
			}

			return Loc.getMessage('DISK_DOCKED_UPLOADER_QUEUE_STATUS_PERCENT', {
				'#PERCENT#': String(this.percent),
			}) ?? '';
		},
		statusClass(): string
		{
			return this.hasProblem ? 'disk-docked-uploader-text --error' : 'disk-docked-uploader-text --muted';
		},
		// A plain percent is written on the bar itself; a worded status - a stop, a wait or a
		// failure - stays a line of the header, as it does not fit a bar.
		isPercentOnBar(): boolean
		{
			return this.showProgress && !this.isStoppedForSpace && !this.awaitingParams && !this.hasProblem;
		},
		// The failure and the stop for space of a queue are worded once, under the overall bar.
		// The section keeps the words for a screen reader only: without them it would tell its
		// trouble by the alert accent alone (A11Y-F3, WCAG 1.4.1).
		isStatusOnlyForReader(): boolean
		{
			return this.isStoppedForSpace || (!this.awaitingParams && this.hasProblem);
		},
		// The light copy of the percent shows exactly where the fill runs under it.
		onFillClip(): Record<string, string>
		{
			return { clipPath: `inset(0 ${100 - this.percent}% 0 0)` };
		},
		isMoving(): boolean
		{
			return this.queue !== null
				&& this.queue.displayStatus === QueueDisplayStatus.Active
				&& !this.awaitingParams
				&& this.getTopLevelItems(this.queue.queueId).some((item: ItemView) => {
					return RUNNING_STATUSES.has(item.displayStatus) && !item.waitingForNetwork;
				});
		},
		fillClass(): string
		{
			const fill = 'disk-docked-uploader-progress-track__fill';
			if (this.hasProblem)
			{
				return `${fill} --alert`;
			}

			// Only a queue whose bytes are moving animates its bar; one held back for the process
			// parameters or waiting for a person stands still. A finished queue has no bar to
			// finish on (showProgress).
			if (this.isMoving)
			{
				const edge = this.percent >= EDGE_GLOW_FROM && this.percent < EDGE_GLOW_BELOW ? ' --edge' : '';

				return `${fill} --active${edge}`;
			}

			return fill;
		},
		// Nothing to draw for a group with no queue behind it, for a queue whose volume is
		// unknown (a bar frozen at 0% reads as stuck) and for one that is over - its rows
		// already say they landed, and a full bar under them only repeats it.
		showProgress(): boolean
		{
			return this.queue !== null
				&& this.queue.totalSize > 0
				&& this.queue.displayStatus !== QueueDisplayStatus.Completed
				&& this.queue.displayStatus !== QueueDisplayStatus.Dismissed;
		},
		// The cancel is an icon alone, so its name can no longer come from what is written on
		// it: it is spelled out with the caption of the section. Several queues put several
		// identical crosses on the screen, and the caption beside them is a plain span tied to
		// the button by nothing (WCAG 2.4.6/4.1.2).
		cancelAriaLabel(): string
		{
			if (this.sectionCaption === '')
			{
				return Loc.getMessage('DISK_DOCKED_UPLOADER_ACTION_CANCEL_QUEUE') ?? '';
			}

			return Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_CANCEL_QUEUE', { '#QUEUE#': this.sectionCaption }) ?? '';
		},
	},
	mounted(): void
	{
		this.applyCancelAriaLabel();
	},
	updated(): void
	{
		// The button is rebuilt whenever the cancel token comes back, and the caption follows
		// the destination the server names, so the name is re-applied after every re-render.
		this.applyCancelAriaLabel();
	},
	methods: {
		testId(suffix: string): string
		{
			return this.queue === null
				? `disk-docked-uploader-pending-${suffix}`
				: `disk-docked-uploader-queue-${suffix}-${this.queue.queueId}`;
		},
		applyCancelAriaLabel(): void
		{
			setButtonAriaLabel(this.$refs.cancelBtn, this.cancelAriaLabel);
		},
	},
	template: `
		<div class="disk-docked-uploader-queue-toolbar" :data-testid="testId('toolbar')">
			<div class="disk-docked-uploader-queue-toolbar__head">
				<component
					:is="hasFold ? 'button' : 'span'"
					v-if="sectionCaption"
					class="disk-docked-uploader-queue-toolbar__caption"
					:class="{ '--fold': hasFold }"
					v-bind="foldAttrs"
					@click="hasFold && $emit('toggleRows', queue.queueId)"
				>
					<span
						v-if="hasStorageAvatar"
						class="disk-docked-uploader-queue-toolbar__avatar"
						aria-hidden="true"
						:data-testid="testId('avatar')"
					>
						<Avatar :key="storageAvatarKey" :type="storageAvatarType" :options="storageAvatarOptions"/>
					</span>
					<span class="disk-docked-uploader-queue-toolbar__label" :data-testid="testId('label')">
						<HeadlineXs wrap="truncate" :className="CAPTION_CLASS">{{ sectionCaption }}</HeadlineXs>
					</span>
					<BIcon
						v-if="hasFold"
						class="disk-docked-uploader-queue-toolbar__chevron"
						:name="rowsCollapsed ? Outline.CHEVRON_DOWN_M : Outline.CHEVRON_TOP_M"
						:size="20"
						color="var(--ui-color-base-4)"
					/>
				</component>
				<span
					v-if="statusText && !isPercentOnBar"
					class="disk-docked-uploader-queue-toolbar__status"
					:class="{ '--for-reader': isStatusOnlyForReader }"
					:data-testid="testId('status')"
				>
					<TextXs :className="statusClass">{{ statusText }}</TextXs>
				</span>
				<UiButton
					v-if="queue === null"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.EXTRA_SMALL"
					:text="loc('DISK_DOCKED_UPLOADER_ACTION_CANCEL_PENDING')"
					:dataset="{ testid: testId('cancel-btn') }"
					@click="$emit('cancelPending')"
				/>
				<span v-else-if="canCancel" class="disk-docked-uploader-queue-toolbar__cancel">
					<UiButton
						ref="cancelBtn"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:size="ButtonSize.SMALL"
						:leftIcon="Outline.CROSS_M"
						:dataset="{ testid: testId('cancel-all-btn') }"
						collapsed
						@click="$emit('cancelQueue', queue.queueId)"
					/>
				</span>
			</div>
			<div v-if="showProgress" class="disk-docked-uploader-queue-toolbar__progress">
				<div class="disk-docked-uploader-progress-track" :data-testid="testId('mini-progress-track')">
					<div :class="fillClass" :style="{ width: percent + '%' }" :data-testid="testId('mini-progress-fill')"/>
					<span
						v-if="isPercentOnBar"
						class="disk-docked-uploader-progress-track__label"
						:data-testid="testId('status')"
					>
						<TextXs className="disk-docked-uploader-text --dim">{{ statusText }}</TextXs>
					</span>
					<span
						v-if="isPercentOnBar"
						class="disk-docked-uploader-progress-track__label --on-fill"
						aria-hidden="true"
						:style="onFillClip"
					>
						<TextXs className="disk-docked-uploader-text --on-fill">{{ statusText }}</TextXs>
					</span>
				</div>
			</div>
		</div>
	`,
});

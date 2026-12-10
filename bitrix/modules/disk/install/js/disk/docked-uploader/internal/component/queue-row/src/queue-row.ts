import { defineComponent, type PropType } from 'ui.vue3';
import { mapState } from 'ui.vue3.pinia';
import { Dom, Loc, Type } from 'main.core';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import { Icon } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import 'ui.icon-set.disk';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm, TextXs } from 'ui.system.typography.vue';

import { type FileNameParts, splitFileName } from 'disk.air-message-box';
import { type ItemView, ItemType, useQueueStore } from 'disk.docked-uploader.internal.model';
import { ClientStatus, DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { ItemAction } from 'disk.docked-uploader.internal.const.action';
import { formatSize } from 'disk.docked-uploader.internal.lib.format-size';
import { type ByteProgress, computePercent } from 'disk.docked-uploader.internal.lib.progress';
import { ReselectFile } from 'disk.docked-uploader.internal.feature.reselect-file';
import { ReselectFolder } from 'disk.docked-uploader.internal.feature.reselect-folder';
import { LimitPopup } from 'disk.docked-uploader.internal.feature.limit-popup';
import { setButtonAriaLabel } from 'disk.docked-uploader.internal.lib.aria-label';

import { FOLDER_GLYPH, fileGlyph } from './file-glyph';
import './queue-row.css';

type StatePresentation = { labelKey: string; icon: string | null; tone: string };
type TextActionButton = { action: string; labelKey: string; a11yLabelKey: string; testid: string };

// Ref name of one text button. Its own key per action, because a `ref` shared by a v-for
// is collected into an array whose order Vue does not promise to keep - and a name put on
// the wrong button is worse than no name at all.
const ACTION_REF_PREFIX = 'actionBtn-';

// displayStatus -> row state presentation. Pure lookup driven by the backend
// value (DTO-01); the frontend never composes it from raw ItemStatus/QueueStatus.
const STATE_PRESENTATION: Record<string, StatePresentation> = {
	[DisplayStatus.Queued]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_QUEUED', icon: null, tone: 'muted' },
	// Client-local, and the only key here that is not a backend displayStatus: the row
	// of a folder still being traversed (AC-013), which has no element behind it yet.
	[ClientStatus.Analyzing]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_ANALYZING', icon: null, tone: 'muted' },
	[DisplayStatus.Success]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_SUCCESS', icon: Solid.CHECK, tone: 'success' },
	// The cancel mark of the collapsed bar, in the same muted tone: a cancelled row must
	// read as cancelled by its look, not by its label alone.
	[DisplayStatus.Cancelled]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_CANCELLED', icon: Outline.CIRCLE_CROSS, tone: 'muted' },
	[DisplayStatus.Error]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_ERROR', icon: Outline.CROSS_M, tone: 'error' },
	[DisplayStatus.ErrorConnection]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_CONNECTION', icon: Outline.CROSS_M, tone: 'error' },
	[DisplayStatus.ErrorQuotaCloud]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_QUOTA', icon: Outline.ALERT_ACCENT, tone: 'warning' },
	[DisplayStatus.ErrorQuotaBox]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_QUOTA', icon: Outline.ALERT_ACCENT, tone: 'warning' },
	[DisplayStatus.ErrorPermission]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_PERMISSION', icon: Outline.CROSS_M, tone: 'error' },
	[DisplayStatus.ErrorSize]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_SIZE', icon: Outline.CROSS_M, tone: 'error' },
	[DisplayStatus.ErrorEmpty]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_EMPTY', icon: Outline.CROSS_M, tone: 'error' },
	[DisplayStatus.ErrorFormat]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_FORMAT', icon: Outline.CROSS_M, tone: 'error' },
	[DisplayStatus.ErrorBlocked]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_BLOCKED_STORAGE', icon: Outline.ALERT_ACCENT, tone: 'warning' },
	[DisplayStatus.ErrorRestriction]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_RESTRICTION', icon: Outline.ALERT_ACCENT, tone: 'warning' },
	[DisplayStatus.ErrorBizprocParams]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_BIZPROC_PARAMS', icon: Outline.ALERT_ACCENT, tone: 'warning' },
	// Held back by the queue limit: the whole row is dimmed and the state stays bare (UX).
	// Nothing is wrong with the file, so it carries neither a mark nor a warning tone.
	[DisplayStatus.Blocked]: { labelKey: 'DISK_DOCKED_UPLOADER_STATUS_BLOCKED', icon: null, tone: 'muted' },
	[DisplayStatus.DuplicateConflict]: {
		labelKey: 'DISK_DOCKED_UPLOADER_STATUS_NAME_TAKEN',
		icon: Outline.ALERT_ACCENT,
		tone: 'warning',
	},
	[DisplayStatus.InterruptedNeedsFile]: {
		labelKey: 'DISK_DOCKED_UPLOADER_STATUS_INTERRUPTED_REPICK',
		icon: Outline.ALERT_ACCENT,
		tone: 'warning',
	},
};

// availableActions token -> text button (cancel is a separate icon button). `a11yLabelKey`
// is what the button is CALLED: a panel of ten rows repeats "Retry" ten times over, and what
// is written on the button says nothing about which file it takes back (WCAG 2.4.6/4.1.2).
// Each of these phrases opens with the visible caption, so the name a voice command speaks
// still matches what is on the screen (WCAG 2.5.3).
const TEXT_ACTIONS: Record<string, TextActionButton> = {
	[ItemAction.Retry]: {
		action: ItemAction.Retry,
		labelKey: 'DISK_DOCKED_UPLOADER_ACTION_RETRY',
		a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_RETRY_ITEM',
		testid: 'retry',
	},
	[ItemAction.Replace]: {
		action: ItemAction.Replace,
		labelKey: 'DISK_DOCKED_UPLOADER_ACTION_REPLACE',
		a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_REPLACE_ITEM',
		testid: 'replace',
	},
	[ItemAction.SelectFile]: {
		action: ItemAction.SelectFile,
		labelKey: 'DISK_DOCKED_UPLOADER_ACTION_SELECT_FILE',
		a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_SELECT_FILE_ITEM',
		testid: 'pick-file',
	},
};

// The same `selectFile` token reaches a folder row: item actions are derived from the
// blocking leaf below it, so the contract names the action of the leaf. What the user is
// asked for there is the FOLDER - a file dialog cannot hand one over - hence a button of
// its own on top of the one token.
const SELECT_FOLDER_ACTION: TextActionButton = {
	action: ItemAction.SelectFile,
	labelKey: 'DISK_DOCKED_UPLOADER_ACTION_SELECT_FOLDER',
	a11yLabelKey: 'DISK_DOCKED_UPLOADER_A11Y_SELECT_FOLDER_ITEM',
	testid: 'pick-folder',
};

// A folder-item carries no bytes of its own, so while its sub-tree is still moving the
// row shows the aggregated progress instead of a state. Every other displayStatus the
// backend derives for a folder (terminal or blocked) renders as icon + label.
const FOLDER_PROGRESS_STATUSES: Set<string> = new Set([DisplayStatus.Uploading, DisplayStatus.Queued]);

// Folder states that are over: only then is "how many files did not make it" a final
// number worth showing next to the file count.
const FOLDER_TERMINAL_STATUSES: Set<string> = new Set([DisplayStatus.Success, DisplayStatus.Cancelled]);

const META_SEPARATOR = ' · ';

// Geometry of the file-type glyph (UX): 28px. Every glyph is a tile of the `Disk` set, which
// carries its own colors.
const GLYPH_SIZE = 28;

// displayStatus -> how the name of the element is written. A cancelled name is struck
// through and dimmed (the upload it stood for did not happen); an element held back by the
// queue limit is only dimmed - nothing is wrong with the file, it has not had its turn yet.
const NAME_CLASS: Record<string, string> = {
	[DisplayStatus.Cancelled]: 'disk-docked-uploader-text --cancelled',
	[DisplayStatus.Blocked]: 'disk-docked-uploader-text --muted',
};

const TONE_ICON_COLOR: Record<string, string> = {
	success: 'var(--ui-color-accent-main-success)',
	error: 'var(--ui-color-accent-main-alert)',
	warning: 'var(--ui-color-accent-main-warning)',
	muted: 'var(--ui-color-base-4)',
};

const ROW_TONE_CLASS: Record<string, string> = {
	success: '--success',
	error: '--error',
	warning: '--warning',
};

/**
 * Pure view over a single queue element (DTO-01): glyph, name, size/aggregate,
 * the state (progress bar while uploading, otherwise an icon + label) and exactly
 * the buttons named in availableActions[]. Actions are delegated upward via an
 * `action` event (wired to feature/queue-actions in P3).
 */
export const QueueRow = defineComponent({
	name: 'DiskDockedUploaderQueueRow',
	components: { BIcon, UiButton, TextSm, TextXs },
	props: {
		item: {
			type: Object as PropType<ItemView>,
			required: true,
		},
		index: {
			type: Number,
			default: 0,
		},
	},
	emits: ['action'],
	setup()
	{
		return { Outline, AirButtonStyle, ButtonSize, ItemAction };
	},
	computed: {
		...mapState(useQueueStore, ['folderProgress']),
		isFolder(): boolean
		{
			return this.item.type === ItemType.Folder;
		},
		// QA 257447: a name too long for the row is cut in the middle - the head gives way with
		// an ellipsis, the tail with the extension stays on screen. The split is the one of the
		// Disk delete confirmation, so both cut the same name the same way.
		nameParts(): FileNameParts
		{
			return splitFileName(this.item.name);
		},
		nameTextClass(): Array<string | null>
		{
			return ['disk-docked-uploader-queue-row__name-text', this.nameClass];
		},
		glyphIcon(): string
		{
			return this.isFolder ? FOLDER_GLYPH : fileGlyph(this.item.name);
		},
		sizeText(): string
		{
			const size = formatSize(this.item.size ?? 0);
			if (!this.isFolder)
			{
				return size;
			}

			// A folder whose files have not been counted yet (the traversal is still
			// running) has no meta to show - "0 files, 0 B" would be a wrong number,
			// not a pending one.
			if (this.item.itemsCount === null)
			{
				return '';
			}

			const meta = Loc.getMessagePlural('DISK_DOCKED_UPLOADER_FOLDER_META', this.item.itemsCount, {
				'#COUNT#': String(this.item.itemsCount),
				'#SIZE#': size,
			}) ?? '';

			return this.skippedText === '' ? meta : meta + META_SEPARATOR + this.skippedText;
		},
		// Files the folder queued but never stored (skipped by the conflict policy or
		// cancelled). The count is a contract field - the row only picks the plural form.
		skippedText(): string
		{
			const skipped = this.item.skippedCount ?? 0;
			if (skipped <= 0 || !FOLDER_TERMINAL_STATUSES.has(this.item.displayStatus))
			{
				return '';
			}

			return Loc.getMessagePlural('DISK_DOCKED_UPLOADER_FOLDER_SKIPPED', skipped, {
				'#COUNT#': String(skipped),
			}) ?? '';
		},
		// Byte progress of a folder: aggregated over the whole sub-tree by the store.
		folderAggregate(): ByteProgress
		{
			return this.folderProgress(this.item.itemId);
		},
		showProgress(): boolean
		{
			if (this.isFolder)
			{
				return FOLDER_PROGRESS_STATUSES.has(this.item.displayStatus)
					&& this.folderAggregate.uploaded > 0;
			}

			// waitingForTransfer is owner-local and false everywhere else (another tab, a
			// fresh restore), so those roles keep rendering an uploading row as before.
			return this.item.displayStatus === DisplayStatus.Uploading && !this.item.waitingForTransfer;
		},
		// Byte progress: a folder takes its store aggregate, a file its own transferred
		// bytes (owner-local).
		progressPercent(): number
		{
			if (this.isFolder)
			{
				return computePercent(this.folderAggregate);
			}

			return computePercent({ uploaded: this.item.bytesSent, total: this.item.size ?? 0 });
		},
		isWaitingForNetwork(): boolean
		{
			return this.showProgress && this.item.waitingForNetwork;
		},
		// Every byte of the file has left and the server is saving it to Disk. Nothing is on its
		// way any more, and a cancel here no longer promises anything: the server may already
		// have saved the file, or remove it only after it showed up in the folder.
		isSaving(): boolean
		{
			const size = this.item.size ?? 0;

			return !this.isFolder
				&& this.showProgress
				&& !this.isWaitingForNetwork
				&& size > 0
				&& this.item.bytesSent >= size;
		},
		progressLabelClass(): string
		{
			if (this.isWaitingForNetwork)
			{
				return 'disk-docked-uploader-text --warning';
			}

			return `disk-docked-uploader-text ${this.isSaving ? '--dim' : '--progress'}`;
		},
		progressLabel(): string
		{
			if (this.isWaitingForNetwork)
			{
				return Loc.getMessage('DISK_DOCKED_UPLOADER_STATUS_WAITING_NETWORK') ?? '';
			}

			if (this.isSaving)
			{
				return Loc.getMessage('DISK_DOCKED_UPLOADER_STATUS_SAVING') ?? '';
			}

			return `${this.progressPercent}%`;
		},
		presentation(): StatePresentation | null
		{
			// STATE_PRESENTATION has no `uploading` key by design - an uploading row is the
			// progress bar. A row that is uploading server-side while nothing moves yet is
			// exactly "queued" to the user, and without this it would render an empty slot.
			if (this.item.displayStatus === DisplayStatus.Uploading && !this.showProgress)
			{
				return STATE_PRESENTATION[DisplayStatus.Queued];
			}

			return STATE_PRESENTATION[this.item.displayStatus] ?? null;
		},
		stateLabelClass(): string
		{
			return `disk-docked-uploader-text --${this.presentation ? this.presentation.tone : 'muted'}`;
		},
		nameClass(): string | null
		{
			return NAME_CLASS[this.item.displayStatus] ?? null;
		},
		// A row in trouble is told by its tint and its wording; the glyph stays in the markup,
		// where AC-003 and its acceptance checks read it, but is not drawn.
		isStateIconHidden(): boolean
		{
			return this.presentation !== null && ['error', 'warning'].includes(this.presentation.tone);
		},
		stateIconColor(): string
		{
			return this.presentation ? (TONE_ICON_COLOR[this.presentation.tone] ?? '') : '';
		},
		// The whole row is tinted by the outcome of its file; a row in transfer is filled by
		// its progress instead, and the muted tone (queued, cancelled) keeps the plain row.
		rowToneClass(): string | null
		{
			if (this.showProgress || !this.presentation)
			{
				return null;
			}

			if (this.item.displayStatus === DisplayStatus.Blocked)
			{
				return '--blocked';
			}

			return ROW_TONE_CLASS[this.presentation.tone] ?? null;
		},
		hasCancel(): boolean
		{
			return this.item.availableActions.includes(ItemAction.Cancel) && !this.isSaving;
		},
		// ERR-016: the company storage switched off by the tariff is the one element state
		// whose way out is commercial, so it is the only one carrying an item-level InfoHelper
		// code. The code comes only from the DTO; without one there is nothing to open and the
		// row keeps its caption alone.
		isBlockedStorage(): boolean
		{
			return this.item.displayStatus === DisplayStatus.ErrorBlocked
				&& Type.isStringFilled(this.item.infoHelperCode);
		},
		// Name of the cross of THIS row. The queue cancel next to it is named the same way,
		// with the caption of its section (queue-toolbar) - here it is the element itself.
		cancelAriaLabel(): string
		{
			return this.itemAriaLabel('DISK_DOCKED_UPLOADER_A11Y_CANCEL_ITEM_NAMED');
		},
		detailsAriaLabel(): string
		{
			return this.itemAriaLabel('DISK_DOCKED_UPLOADER_A11Y_DETAILS_ITEM');
		},
		textActions(): TextActionButton[]
		{
			return this.item.availableActions
				.map((action) => {
					return action === ItemAction.SelectFile && this.isFolder
						? SELECT_FOLDER_ACTION
						: TEXT_ACTIONS[action];
				})
				.filter((button): button is TextActionButton => Boolean(button));
		},
	},
	data(): { paintedGlyph: string | null }
	{
		// What is currently painted in the glyph slot. No part of the template reads it, so
		// keeping it here costs no render - it only spares a rebuild of the icon on every
		// progress tick.
		return { paintedGlyph: null };
	},
	mounted(): void
	{
		this.applyButtonAriaLabels();
		this.drawGlyph();
	},
	updated(): void
	{
		// The DS buttons are re-created whenever they re-appear (e.g. a row goes error ->
		// retry -> uploading) and the name of each follows the element it acts on, so
		// mounted() names only the first instance: re-apply after every re-render.
		this.applyButtonAriaLabels();
		this.drawGlyph();
	},
	methods: {
		testId(suffix: string): string
		{
			return `disk-docked-uploader-${suffix}-${this.index}`;
		},
		/**
		 * Paints the file-type glyph into the slot the row owns. The `Disk` icons are
		 * full-color artwork, and only the vanilla Icon of the DS draws them as such - BIcon
		 * knows nothing of that set and would mask every one of them into a flat silhouette.
		 * The host node stays ours, so the test id and the layout do not move.
		 */
		drawGlyph(): void
		{
			const host = this.$refs.glyph as HTMLElement | undefined;
			if (host === undefined || this.paintedGlyph === this.glyphIcon)
			{
				return;
			}

			this.paintedGlyph = this.glyphIcon;
			Dom.clean(host);
			Dom.append(new Icon({ icon: this.glyphIcon, size: GLYPH_SIZE }).render(), host);
		},
		actionRefName(action: string): string
		{
			return ACTION_REF_PREFIX + action;
		},
		itemAriaLabel(phraseKey: string): string
		{
			return Loc.getMessage(phraseKey, { '#NAME#': this.item.name }) ?? '';
		},
		applyButtonAriaLabels(): void
		{
			setButtonAriaLabel(this.$refs.cancelBtn, this.cancelAriaLabel);
			this.textActions.forEach((button: TextActionButton) => {
				const held = this.$refs[this.actionRefName(button.action)];
				setButtonAriaLabel(Array.isArray(held) ? held[0] : held, this.itemAriaLabel(button.a11yLabelKey));
			});
		},
		emitAction(action: string): void
		{
			if (action === ItemAction.SelectFile)
			{
				// The picker must open from this click to keep the user gesture; reselect
				// owns the local file, so it runs at the row (P3.T3) rather than bubbling up.
				// A folder element asks for the folder back and matches its files against the
				// leaves below it - a single file would fit none of them (P10.T1).
				if (this.isFolder)
				{
					ReselectFolder.execute(this.item);
				}
				else
				{
					ReselectFile.execute(this.item);
				}

				return;
			}

			this.$emit('action', { action, itemId: this.item.itemId });
		},
		// The popup hangs on the link itself, so the anchor has to be a real element - which
		// is why this affordance is a plain button and not a DS one: ui.vue3.components.button
		// inserts the real <button> next to its placeholder, outside the tree Vue owns, and
		// leaves behind an anchor comment LimitPopup refuses (same note in status-banner).
		onDetails(): void
		{
			LimitPopup.openForItem(this.item, this.$refs.detailsLink as HTMLElement);
		},
	},
	template: `
		<div
			class="disk-docked-uploader-queue-row"
			:class="rowToneClass"
			role="listitem"
			:data-testid="testId('queue-row')"
		>
			<div
				v-if="showProgress"
				class="disk-docked-uploader-queue-row__progress"
				:data-testid="testId('queue-progress-track')"
			>
				<div
					class="disk-docked-uploader-queue-row__progress-fill"
					:style="{ width: progressPercent + '%' }"
					:data-testid="testId('queue-progress-fill')"
				/>
			</div>
			<span
				class="disk-docked-uploader-queue-row__glyph"
				ref="glyph"
				:data-testid="testId('queue-glyph')"
			></span>
			<div class="disk-docked-uploader-queue-row__body" :data-testid="testId('queue-body')">
				<div class="disk-docked-uploader-queue-row__meta" :data-testid="testId('queue-meta')">
					<span
						class="disk-docked-uploader-queue-row__name"
						:title="item.name"
						:data-testid="testId('queue-name')"
					>
						<TextSm :className="nameTextClass"><span
							class="disk-docked-uploader-queue-row__name-head"
						>{{ nameParts.head }}</span><span
							class="disk-docked-uploader-queue-row__name-tail"
						>{{ nameParts.tail }}</span></TextSm>
					</span>
					<span class="disk-docked-uploader-queue-row__size" :data-testid="testId('queue-size')">
						<TextXs className="disk-docked-uploader-text --dim">{{ sizeText }}</TextXs>
					</span>
				</div>
				<span v-if="showProgress" :data-testid="testId('queue-state-label')">
					<TextXs :className="progressLabelClass">{{ progressLabel }}</TextXs>
				</span>
				<div
					v-else-if="presentation"
					class="disk-docked-uploader-queue-row__state"
					:data-testid="testId('queue-state')"
				>
					<BIcon
						v-if="presentation.icon"
						class="disk-docked-uploader-queue-row__state-icon"
						:class="{ '--hidden': isStateIconHidden }"
						:name="presentation.icon"
						:size="18"
						:color="stateIconColor"
						:data-testid="testId('queue-state-icon')"
					/>
					<span
						class="disk-docked-uploader-queue-row__state-label"
						:data-testid="testId('queue-state-label')"
					>
						<TextXs :className="stateLabelClass">{{ loc(presentation.labelKey) }}</TextXs>
					</span>
				</div>
			</div>
			<button
				v-if="isBlockedStorage"
				ref="detailsLink"
				type="button"
				class="disk-docked-uploader-queue-row__details"
				aria-haspopup="dialog"
				:aria-label="detailsAriaLabel"
				:data-testid="testId('queue-details-link')"
				@click="onDetails"
			>
				<TextXs className="disk-docked-uploader-queue-row__details-text">
					{{ loc('DISK_DOCKED_UPLOADER_ACTION_DETAILS') }}
				</TextXs>
			</button>
			<UiButton
				v-for="button in textActions"
				:key="button.action"
				:ref="actionRefName(button.action)"
				:style="AirButtonStyle.OUTLINE"
				:size="ButtonSize.EXTRA_SMALL"
				:text="loc(button.labelKey)"
				:dataset="{ testid: testId('queue-' + button.testid + '-btn') }"
				@click="emitAction(button.action)"
			/>
			<UiButton
				v-if="hasCancel"
				ref="cancelBtn"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:size="ButtonSize.SMALL"
				:leftIcon="Outline.CROSS_M"
				:dataset="{ testid: testId('queue-cancel-btn') }"
				collapsed
				@click="emitAction(ItemAction.Cancel)"
			/>
		</div>
	`,
});

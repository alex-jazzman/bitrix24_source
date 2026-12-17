import { DiskIconType } from 'ui.icon-set.api.disk';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Label as UiLabel } from 'ui.system.label.vue';
import { TextMd } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { NameConflictPolicy, VerdictReason } from '../../const/destination';
import { expandFolder } from '../../feature/expand-folder/expand-folder';
import { onIntent, onIntentCancelled } from '../../feature/prefetch-level/prefetch-level';
import { isTargetableFolder, selectFolder } from '../../feature/select-folder/select-folder';
import { submitOperation } from '../../feature/submit-operation/submit-operation';
import { type DestinationFolder, useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';

import { FolderGlyph } from './folder-glyph';

const CHEVRON_SIZE = 20;
// Rows of a level that enter one after another rather than all at once.
const STAGGER_ROWS = 6;
// The entrance of a row, as folder-tree.css times it: the state duration of the dialog plus
// the step the stagger adds per row. The mark of the entrance is taken off by the clock and
// not by `animationend`: a row built while the popup is still hidden never runs the animation
// at all, so the event never comes and the mark would stay on the row for good.
const ENTER_DURATION = 240;
const ENTER_STAGGER_STEP = 25;
type RowState = {
	toggling: boolean,
	entering: boolean,
	enterTimeoutId: number | null,
};

// Wording of the row label per denying reason. `source_subtree` is missing on
// purpose: the server sends it both for the source folder and for every folder
// inside it, and only the source itself is labelled - told apart by the id.
const NOTE_MESSAGES: { [key: string]: string } = Object.freeze({
	[VerdictReason.NoRights]: 'DISK_DESTINATION_PICKER_FOLDER_NOTE_READ_ONLY',
	[VerdictReason.FolderGone]: 'DISK_DESTINATION_PICKER_FOLDER_NOTE_UNAVAILABLE',
	[VerdictReason.AlreadyHere]: 'DISK_DESTINATION_PICKER_FOLDER_NOTE_ALREADY_HERE',
});

const SOURCE_NOTE_MESSAGE = 'DISK_DESTINATION_PICKER_FOLDER_NOTE_SOURCE';

/**
 * One row of the destination tree: expansion arrow, folder glyph, name and the label
 * of what stands in the way.
 *
 * The row draws the verdict that came with the level and never derives one of its
 * own; the confirm button is driven by the precheck the pick starts, so the two may
 * legally disagree and the precheck wins (ADR, invariant).
 *
 * A folder of the source subtree is the only one the row refuses to point at: a
 * folder cannot be moved into itself (PRD FR-3). Everything else - a folder without
 * write rights, a folder that is gone, the folder the object is already in - is
 * picked, and the reason arrives with the precheck instead of a silent nothing
 * (LBS item 3).
 *
 * The row is one item of the tree: its level, its place in that level and its
 * expansion are stated on the row itself, because the levels are flattened and
 * cannot be read off the DOM. The arrow is decorative - the state it draws is
 * already announced by the row, and the keys that fold and open a level are the
 * arrow keys of the tree.
 */
export const FolderNode = defineComponent({
	name: 'DiskDestinationPickerFolderNode',
	components: {
		BIcon,
		FolderGlyph,
		TextMd,
		UiLabel,
	},
	props: {
		folder: {
			type: Object as PropType<DestinationFolder>,
			required: true,
		},
		depth: {
			type: Number,
			default: 0,
		},
		// Running number of the row across the visible tree: the mockup numbers the
		// rows this way and the automated tests address them by it.
		index: {
			type: Number,
			required: true,
		},
		// Place of the row inside its own level. The levels are flattened into one
		// list, so the position a screen reader announces cannot be read off the DOM
		// and is stated outright.
		position: {
			type: Number,
			required: true,
		},
		levelSize: {
			type: Number,
			required: true,
		},
		// The one row of the tree the Tab order stops at (roving tabindex): the arrows
		// move it, so a person tabs into the tree once instead of once per folder.
		active: {
			type: Boolean,
			default: false,
		},
	},
	setup(): Object
	{
		return { LabelSize, CHEVRON_SIZE };
	},
	data(): RowState
	{
		return {
			// Set while the press belongs to the arrow: the arrow is a part of the row, and
			// without this the row answered its press by giving under it.
			toggling: false,
			enterTimeoutId: null,
			// The row is entering only while its own animation runs. The mark is taken off as
			// soon as it ends, so that later, when the row is picked or unpicked, the browser
			// has no entrance left to replay: a change of `animation-name` on a live element
			// starts that animation again, and the row that had just been the target twitched.
			entering: true,
		};
	},
	computed: {
		expandable(): boolean
		{
			return this.folder.hasSubFolders;
		},
		expanded(): boolean
		{
			return useFolderTreeStore().isExpanded(this.folder.id);
		},
		// The node is opening and its level is on its way: the end of the wait is told by
		// the node itself, so nothing has to be announced when it comes (WCAG 4.1.2).
		levelLoading(): boolean
		{
			const tree = useFolderTreeStore();

			return tree.isExpanded(this.folder.id) && tree.isLevelLoading(this.folder.id);
		},
		selected(): boolean
		{
			return useSessionStore().targetFolderId === this.folder.id;
		},
		// The row a new folder is being typed in stands inside this one: the name offered
		// there is free of the names this folder already holds, and without the marking the
		// number in it is explained by a level nobody is looking at.
		draftParent(): boolean
		{
			return useFolderTreeStore().draftParentId === this.folder.id;
		},
		// An object of the operation itself - any folder of a selection. Only these carry
		// the DISK_DESTINATION_PICKER_FOLDER_NOTE_SOURCE label; the folders under them
		// share their verdict and stay unlabelled.
		isSource(): boolean
		{
			return useSessionStore().isSourceId(this.folder.id);
		},
		selectable(): boolean
		{
			return isTargetableFolder(this.folder.id);
		},
		unavailable(): boolean
		{
			return this.folder.verdict.reason === VerdictReason.FolderGone;
		},
		noteCode(): string | null
		{
			const reason = this.folder.verdict.reason;
			if (reason === VerdictReason.SourceSubtree)
			{
				return this.isSource ? SOURCE_NOTE_MESSAGE : null;
			}

			return reason === null ? null : (NOTE_MESSAGES[reason] ?? null);
		},
		// Three shades for three kinds of note: a folder that is gone is a refusal, the
		// source folder names where the object comes from and is worth the accent, and
		// everything else stays quiet.
		noteStyle(): string
		{
			if (this.unavailable)
			{
				return LabelStyle.TINTED_ALERT;
			}

			return this.noteCode === SOURCE_NOTE_MESSAGE ? LabelStyle.TINTED : LabelStyle.TINTED_NO_ACCENT;
		},
		// On the filled row the muted grey of the base scale sank into the gradient: the arrow
		// takes the same white the name does, kept translucent so it stays quieter than the name.
		chevronColor(): string
		{
			return this.selected
				? 'color-mix(in srgb, var(--ui-color-base-white-fixed) 70%, transparent)'
				: 'var(--ui-color-base-4)'
			;
		},
		chevronIcon(): string
		{
			// One glyph for both states: an open level turns it a quarter, and a swap of
			// two glyphs has nothing to turn.
			return Outline.CHEVRON_RIGHT_M;
		},
		iconType(): string
		{
			// A folder-link keeps its own glyph; the real folder behind it is
			// substituted by the server, so the pick itself is unaffected (LBS item 21).
			return this.folder.isLink ? DiskIconType.folderShared : DiskIconType.folder;
		},
		rowClass(): { [key: string]: boolean }
		{
			return {
				'--selected': this.selected,
				'--locked': !this.selectable,
				'--unavailable': this.unavailable,
				'--toggling': this.toggling,
				'--fresh': this.fresh,
				'--entering': this.entering,
				'--draft-parent': this.draftParent,
			};
		},
		// The level inset of the mockup: one arrow box per level, counted from the
		// row inset of the first level.
		rowStyle(): { [key: string]: string }
		{
			return {
				'--disk-destination-picker-folder-depth': String(this.depth),
				// How far down the level the row stands, for the delay it enters with. Only
				// the head of a level is staggered: past that the level would look slow
				// rather than alive, so everything deeper enters together.
				'--disk-destination-picker-row-index': String(Math.min(this.position - 1, STAGGER_ROWS)),
			};
		},
		// The folder that has just been created, drawn the moment the server answered for
		// it. It is marked once, for the row that carries it into the level.
		fresh(): boolean
		{
			return useFolderTreeStore().createdFolderId === this.folder.id;
		},
	},
	mounted(): void
	{
		const delay = Math.min(this.position - 1, STAGGER_ROWS) * ENTER_STAGGER_STEP;
		this.enterTimeoutId = setTimeout(() => {
			this.enterTimeoutId = null;
			this.entering = false;
		}, ENTER_DURATION + delay);
	},
	// A row taken out from under the cursor sends no `mouseleave`: folding the level
	// above it, picking another storage and closing the popup all take it away that
	// way, and the intent it was holding has to go with it.
	beforeUnmount(): void
	{
		if (this.enterTimeoutId !== null)
		{
			clearTimeout(this.enterTimeoutId);
			this.enterTimeoutId = null;
		}

		onIntentCancelled(this.folder.id);
	},
	methods: {
		handleSelect(): void
		{
			if (!this.selectable)
			{
				return;
			}

			void selectFolder(this.folder.id);
		},
		// The focus stays on the row after a pick, so Enter on the folder already picked is
		// the confirmation the person means: picking it once more changed nothing (#259849).
		// While the operation may not run, Enter picks the folder again as before, and the
		// precheck that comes with the pick is asked anew.
		handleEnter(event: KeyboardEvent): void
		{
			if (!this.selected || !useSessionStore().canConfirm)
			{
				return;
			}

			event.preventDefault();
			void submitOperation(NameConflictPolicy.Report);
		},
		handleTogglePress(): void
		{
			this.toggling = true;
		},
		handleToggleRelease(): void
		{
			this.toggling = false;
		},
		handleToggle(): void
		{
			const tree = useFolderTreeStore();
			if (this.expanded)
			{
				tree.collapse(this.folder.id);

				return;
			}

			void expandFolder(this.folder.id);
		},
		// Reaching for a row is what declares the intent to open it. The row decides
		// nothing about it: whether the level is worth fetching, and how long the cursor
		// has to rest before it is, belongs to the scenario.
		handleIntent(): void
		{
			onIntent(this.folder.id);
		},
		handleIntentCancelled(): void
		{
			onIntentCancelled(this.folder.id);
		},
	},
	template: `
		<button
			type="button"
			role="treeitem"
			class="disk-destination-picker-folder-node"
			:class="rowClass"
			:style="rowStyle"
			:tabindex="active ? 0 : -1"
			:data-folder-id="folder.id"
			:data-testid="'disk-move-copy-folder-row-' + index"
			:aria-level="depth + 1"
			:aria-posinset="position"
			:aria-setsize="levelSize"
			:aria-expanded="expandable ? expanded : null"
			:aria-busy="levelLoading ? 'true' : null"
			:aria-selected="selected"
			:aria-disabled="selectable ? null : 'true'"
			@click="handleSelect"
			@keydown.enter="handleEnter"
			@mouseenter="handleIntent"
			@mouseleave="handleIntentCancelled"
		>
			<span
				class="disk-destination-picker-folder-node__icon"
				:data-testid="'disk-move-copy-folder-icon-' + index"
				aria-hidden="true"
			><FolderGlyph :type="iconType"/></span>
			<TextMd
				class="disk-destination-picker-folder-node__name"
				wrap="truncate"
				:title="folder.name"
				:data-testid="'disk-move-copy-folder-name-' + index"
			>{{ folder.name }}</TextMd>
			<span
				v-if="noteCode"
				class="disk-destination-picker-folder-node__note"
				:data-testid="'disk-move-copy-folder-note-' + index"
			>
				<UiLabel :value="loc(noteCode)" :style="noteStyle" :size="LabelSize.SM"/>
			</span>
			<span
				v-if="expandable"
				class="disk-destination-picker-folder-node__toggle"
				:class="{ '--expanded': expanded }"
				:data-testid="'disk-move-copy-folder-toggle-' + index"
				aria-hidden="true"
				@pointerdown="handleTogglePress"
				@pointerup="handleToggleRelease"
				@pointerleave="handleToggleRelease"
				@pointercancel="handleToggleRelease"
				@click.stop="handleToggle"
			>
				<BIcon
					:data-testid="'disk-move-copy-folder-chevron-' + index"
					:name="chevronIcon"
					:size="CHEVRON_SIZE"
					:color="chevronColor"
				/>
			</span>
			<span
				v-else
				class="disk-destination-picker-folder-node__toggle"
				:data-testid="'disk-move-copy-folder-toggle-' + index"
				aria-hidden="true"
			></span>
		</button>
	`,
});

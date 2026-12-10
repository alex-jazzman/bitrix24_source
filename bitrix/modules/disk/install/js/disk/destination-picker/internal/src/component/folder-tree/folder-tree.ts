import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { IllustrationName } from 'ui.system.illustration.vue';
import { BLine } from 'ui.system.skeleton.vue';
import { Text2Xs } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { DestinationErrorCode } from '../../const/destination';
import { expandFolder } from '../../feature/expand-folder/expand-folder';
import { loadStorages } from '../../feature/load-storages/load-storages';
import { type DestinationFolder, useFolderTreeStore } from '../../model/folder-tree/folder-tree';
import { useSessionStore } from '../../model/session/session';
import { useStorageStore } from '../../model/storage/storage';
import { EmptyState } from '../empty-state/empty-state';

import { FolderCreateRow } from './folder-create-row';
import { FolderNode } from './folder-node';

import './folder-tree.css';

type FolderRow = {
	kind: 'folder',
	key: string,
	index: number,
	depth: number,
	// Place of the row inside its own level, and the size of that level.
	position: number,
	levelSize: number,
	folder: DestinationFolder,
};

type LevelErrorRow = {
	kind: 'error',
	key: string,
	depth: number,
	folderId: number,
};

// A level slow enough to be worth saying so, standing under the node it was asked for.
type LevelPendingRow = {
	kind: 'pending',
	key: string,
	depth: number,
	folderId: number,
};

// The row a new folder is being typed in, standing at the end of the level it will
// belong to.
type DraftRow = {
	kind: 'draft',
	key: string,
	depth: number,
};

// What the tree tells its host: what the area shows and the row the Tab order stops at.
export type FolderTreeState = {
	view: string,
	tabbableFolderId: number | null,
};

type TreeRow = FolderRow | LevelErrorRow | LevelPendingRow | DraftRow;

// The walk lays the levels out; the running number of a row is put on afterwards, so
// only folder rows are counted and a failed level does not shift the numbering.
type FlatNode = Omit<FolderRow, 'index'> | LevelErrorRow | LevelPendingRow | DraftRow;

type PendingRow = {
	index: number,
	depth: number,
	width: number,
};

// Placeholder rows of a level on its way, in the proportions of the loading mockup.
const PENDING_ROWS: PendingRow[] = [
	{ index: 0, depth: 0, width: 256 },
	{ index: 1, depth: 1, width: 340 },
	{ index: 2, depth: 1, width: 222 },
];

const LINE_HEIGHT = 12;
const PILL_RADIUS = 20;
const GLYPH_SIZE = 20;
const GLYPH_RADIUS = 4;
const PENDING_LEVEL_WIDTH = 256;

// What the work area shows in place of the tree when its root cannot be listed and
// asking again would change nothing.
type RootFailure = {
	image: string,
	title: string,
	text: string,
	testId: string,
};

// The three failures that end the tree instead of interrupting it: the picked storage
// is gone, the object of the operation is gone, or the feature was switched off while
// the popup was open. None of them can be waited out, so each names its own reason
// rather than falling into "could not load the folders" with a retry that never passes.
// The column of disks answers for itself, but says so where the folders would be: a
// refusal drawn in the narrow column was a line of grey text beside an empty work area,
// while the area the person is looking at stayed blank. The states below are the ones the
// list of disks ends with; the tree draws them in its own place, with an illustration and
// the wording of an empty state.
const STORAGES_FAILURE: { [key: string]: RootFailure } = Object.freeze({
	[DestinationErrorCode.ObjectGone]: {
		// The plain sign of attention rather than a document or a folder: this state is
		// mostly reached by the very answer that would have brought the type, so a drawing
		// of either kind would name what the wording deliberately leaves open.
		image: IllustrationName.WARNING_GENERIC,
		title: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE',
		text: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TEXT',
		testId: 'disk-move-copy-tree-object-gone',
	},
	[DestinationErrorCode.FeatureDisabled]: {
		image: IllustrationName.WARNING_GENERIC,
		// Title is set by the operation the person started: see `withOperationTitle`.
		title: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE',
		text: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT',
		testId: 'disk-move-copy-tree-feature-disabled',
	},
});

const ROOT_FAILURE: { [key: string]: RootFailure } = Object.freeze({
	[DestinationErrorCode.StorageGone]: {
		image: IllustrationName.STORAGE__ALERT,
		title: 'DISK_DESTINATION_PICKER_STORAGE_GONE_TITLE',
		text: 'DISK_DESTINATION_PICKER_STORAGE_GONE_TEXT',
		testId: 'disk-move-copy-empty-state',
	},
	[DestinationErrorCode.ObjectGone]: {
		image: IllustrationName.WARNING_GENERIC,
		title: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE',
		text: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TEXT',
		testId: 'disk-move-copy-tree-object-gone',
	},
	[DestinationErrorCode.FeatureDisabled]: {
		image: IllustrationName.WARNING_GENERIC,
		// Title is set by the operation the person started: see `withOperationTitle`.
		title: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE',
		text: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_TEXT',
		testId: 'disk-move-copy-tree-feature-disabled',
	},
});

// The keys of the tree. Everything else - Tab, Enter and Space above all - is left to
// the browser: the row is a button, and the browser turns Enter and Space on it into
// a click of its own accord.
const NAVIGATION_KEYS: readonly string[] = Object.freeze([
	'ArrowDown',
	'ArrowUp',
	'ArrowRight',
	'ArrowLeft',
	'Home',
	'End',
]);

/**
 * The destination tree of the picked storage.
 *
 * The root of the storage has no row of its own: the tree starts at its children,
 * the way the mockup lays the levels out, and the root shows up in the breadcrumbs.
 * Expanded levels are flattened into one list of rows carrying their level, so the
 * inset of a row is arithmetic rather than nesting.
 *
 * The component asks nothing of the server itself: opening a node and pointing the
 * operation at a folder are both features, and a level already answered is served
 * from the store without a request (LBS item 8).
 *
 * Flat rows and the tree role go together: the level of a row is stated on the row,
 * which is a valid way to build a tree and the only one available here. Keyboard: the
 * arrows walk the visible rows, open a node and fold it or step out to its parent, as
 * the tree of the former dialog did (LBS item 9). What the arrows never do is point
 * the operation at a folder - every pick costs a precheck request, so choosing stays
 * an act of its own, on Enter or Space.
 */
export const FolderTree = defineComponent({
	name: 'DiskDestinationPickerFolderTree',
	emits: ['view-change', 'tree-state'],
	components: {
		BLine,
		EmptyState,
		FolderCreateRow,
		FolderNode,
		Text2Xs,
	},
	setup(): Object
	{
		return {
			IllustrationName,
			PENDING_ROWS,
			LINE_HEIGHT,
			PILL_RADIUS,
			GLYPH_SIZE,
			GLYPH_RADIUS,
			PENDING_LEVEL_WIDTH,
		};
	},
	data(): { keyboardFolderId: number | null }
	{
		// The row the arrows have walked to. Kept apart from the chosen folder: moving
		// through the tree is not choosing.
		return { keyboardFolderId: null };
	},
	computed: {
		rootFolderId(): number | null
		{
			return useFolderTreeStore().rootFolderId;
		},
		rootLoading(): boolean
		{
			const rootId = this.rootFolderId;

			return rootId !== null && useFolderTreeStore().isLevelLoading(rootId);
		},
		rootError(): string | null
		{
			const rootId = this.rootFolderId;

			return rootId === null ? null : useFolderTreeStore().levelError(rootId);
		},
		// The picked storage is gone: a `404` alone would not tell it apart from a folder
		// that is gone, so the named code decides. Either request may be the one that
		// finds out - the level that could not be listed or the precheck of a target.
		storageGone(): boolean
		{
			return this.rootError === DestinationErrorCode.StorageGone
				|| useSessionStore().verdictError === DestinationErrorCode.StorageGone
			;
		},
		rootFailure(): RootFailure | null
		{
			const code = this.storageGone ? DestinationErrorCode.StorageGone : this.rootError;

			return code === null ? null : this.withOperationTitle(code, ROOT_FAILURE[code] ?? null);
		},
		rows(): TreeRow[]
		{
			const rootId = this.rootFolderId;
			if (rootId === null)
			{
				return [];
			}

			let index = 0;

			return this.collectNodes(rootId, 0).map((node: FlatNode): TreeRow => {
				if (node.kind !== 'folder')
				{
					return node;
				}

				const row = { ...node, index };
				index += 1;

				return row;
			});
		},
		// A storage whose root level came back without a single folder: a normal
		// state of the tree, not a failure.
		isEmpty(): boolean
		{
			const rootId = this.rootFolderId;

			return rootId !== null && useFolderTreeStore().hasLevel(rootId) && this.rows.length === 0;
		},
		// A refusal of the list of disks that nothing can be waited out: named here, in
		// place of the tree, the way the failures of the tree itself are.
		storagesFailure(): RootFailure | null
		{
			const code = useStorageStore().error;

			return code === null ? null : this.withOperationTitle(code, STORAGES_FAILURE[code] ?? null);
		},
		// A refusal a retry may still pass: the area offers the retry rather than naming
		// a reason it does not know.
		storagesError(): boolean
		{
			const store = useStorageStore();

			return store.error !== null && this.storagesFailure === null;
		},
		// Not a failure: the person simply has nowhere to move or copy to.
		storagesEmpty(): boolean
		{
			const store = useStorageStore();

			return store.answered && !store.loading && store.error === null && store.isEmpty;
		},
		// One name for what the area shows, so the role below and the branch drawn
		// cannot drift apart.
		view(): string
		{
			if (this.storagesFailure !== null)
			{
				return 'storagesFailure';
			}

			if (this.storagesError)
			{
				return 'storagesError';
			}

			if (this.storagesEmpty)
			{
				return 'storagesEmpty';
			}

			if (this.rootFailure !== null)
			{
				return 'rootFailure';
			}

			if (this.rootError !== null)
			{
				return 'rootError';
			}

			if (this.rootLoading)
			{
				return 'rootLoading';
			}

			return this.isEmpty ? 'empty' : 'rows';
		},
		// The area is a tree only while it holds rows: an empty state, a failure or a
		// level on its way stands in their place and is no tree at all.
		treeRole(): string | null
		{
			return this.view === 'rows' && this.rows.length > 0 ? 'tree' : null;
		},
		// A level that failed leaves a row of its own inside the tree; the count is what
		// tells a new failure from a redraw.
		levelErrorCount(): number
		{
			return this.rows.filter((row: TreeRow) => row.kind === 'error').length;
		},
		// Levels slow enough to be drawn as a placeholder, the root among them: the count
		// is what tells a new wait from a redraw. A level answered inside the threshold
		// never gets here, so a fast load is not announced at all.
		pendingLevelCount(): number
		{
			const rootId = this.rootFolderId;
			const rootPending = rootId !== null && useFolderTreeStore().isLevelPending(rootId);

			return this.rows.filter((row: TreeRow) => row.kind === 'pending').length + (rootPending ? 1 : 0);
		},
		visibleFolderIds(): number[]
		{
			const ids: number[] = [];
			this.rows.forEach((row: TreeRow) => {
				if (row.kind === 'folder')
				{
					ids.push(row.folder.id);
				}
			});

			return ids;
		},
		// The single row the Tab order stops at: the one the arrows walked to, else the
		// chosen folder, else the first row. A row that is gone hands the stop back, so
		// the tree is never entered onto a row that is not there.
		tabbableFolderId(): number | null
		{
			const ids = this.visibleFolderIds;
			if (this.keyboardFolderId !== null && ids.includes(this.keyboardFolderId))
			{
				return this.keyboardFolderId;
			}

			const targetId = useSessionStore().targetFolderId;

			return targetId !== null && ids.includes(targetId) ? targetId : (ids[0] ?? null);
		},
		treeState(): FolderTreeState
		{
			return { view: this.view, tabbableFolderId: this.tabbableFolderId };
		},
	},
	watch: {
		// The failed level says so in a row of the tree, which is no live region, so
		// the announcer is what carries it to a screen reader (WCAG 4.1.3).
		levelErrorCount(value: number, previous: number): void
		{
			if (value > previous)
			{
				LiveAnnouncer.announce(Loc.getMessage('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED') ?? '');
			}
		},
		// A root that failed stands as an empty state in place of the whole tree, which
		// is no live region either, and no row of the tree carries it - the guard above
		// counts rows and never sees it (WCAG 4.1.3). The root level is asked for by the
		// guard below, that is, after this one is set, so the refusal always arrives as
		// a change and an immediate guard would only double the retry.
		// The placeholder of a slow level is no live region either. Only the start of the
		// wait is said: its end is told by the node in focus (`aria-expanded`, `aria-busy`).
		pendingLevelCount(value: number, previous: number): void
		{
			if (value > previous)
			{
				LiveAnnouncer.announce(Loc.getMessage('DISK_DESTINATION_PICKER_LOADING_FOLDERS') ?? '');
			}
		},
		view(value: string): void
		{
			// The owner of the popup decides where the focus goes by what the area shows.
			this.$emit('view-change', value);

			if (value === 'rootError')
			{
				LiveAnnouncer.announce(Loc.getMessage('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED') ?? '');

				return;
			}

			if (value === 'rootFailure')
			{
				LiveAnnouncer.announce(Loc.getMessage(this.rootFailure?.title ?? '') ?? '');

				return;
			}

			if (value === 'storagesError')
			{
				LiveAnnouncer.announce(Loc.getMessage('DISK_DESTINATION_PICKER_STORAGES_LOAD_FAILED') ?? '');

				return;
			}

			if (value === 'storagesFailure')
			{
				LiveAnnouncer.announce(Loc.getMessage(this.storagesFailure?.title ?? '') ?? '');
			}
		},
		// Picking a storage re-roots the tree; the first level of the new root is
		// asked for here, so the tree follows the column without knowing about it.
		rootFolderId: {
			immediate: true,
			handler(folderId: number | null): void
			{
				if (folderId !== null)
				{
					void expandFolder(folderId);
				}
			},
		},
		// Declared after the root on purpose: the immediate root guard starts the load
		// first, so the report made at creation already says the root is on its way.
		treeState: {
			immediate: true,
			handler(state: FolderTreeState): void
			{
				this.$emit('tree-state', state);
			},
		},
	},
	methods: {
		// Two of the states say more than their own wording carries: the switch turns both
		// operations off at once while the person runs one of them, and the object that is
		// gone is a file or a folder. The type is known from the answer of the list of
		// disks - a refusal may arrive with that very answer, and then neither is named.
		withOperationTitle(code: string, failure: RootFailure | null): RootFailure | null
		{
			if (failure === null)
			{
				return failure;
			}

			if (code === DestinationErrorCode.FeatureDisabled)
			{
				const title = useSessionStore().operation === 'copy'
					? 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_COPY_TITLE'
					: 'DISK_DESTINATION_PICKER_ALERT_FEATURE_DISABLED_MOVE_TITLE'
				;

				return { ...failure, title };
			}

			const isFolder = useSessionStore().objectIsFolder;
			if (code !== DestinationErrorCode.ObjectGone || isFolder === null)
			{
				return failure;
			}

			const title = isFolder
				? 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FOLDER'
				: 'DISK_DESTINATION_PICKER_ALERT_OBJECT_GONE_TITLE_FILE'
			;

			return { ...failure, title };
		},
		// Walks the expanded levels in the order they are shown, so nesting turns into
		// one list where the level of a row is a number rather than a container.
		collectNodes(parentId: number, depth: number): FlatNode[]
		{
			const tree = useFolderTreeStore();
			const nodes: FlatNode[] = [];
			const children = tree.childrenOf(parentId);

			children.forEach((folder: DestinationFolder, position: number) => {
				nodes.push({
					kind: 'folder',
					key: `folder-${folder.id}`,
					depth,
					position: position + 1,
					levelSize: children.length,
					folder,
				});

				if (!tree.isExpanded(folder.id))
				{
					return;
				}

				if (tree.isLevelPending(folder.id))
				{
					nodes.push({
						kind: 'pending',
						key: `pending-${folder.id}`,
						depth: depth + 1,
						folderId: folder.id,
					});

					return;
				}

				if (tree.levelError(folder.id) === null)
				{
					nodes.push(...this.collectNodes(folder.id, depth + 1));

					return;
				}

				nodes.push({
					kind: 'error',
					key: `error-${folder.id}`,
					depth: depth + 1,
					folderId: folder.id,
				});
			});

			if (tree.draftParentId === parentId)
			{
				nodes.push({ kind: 'draft', key: 'draft', depth });
			}

			return nodes;
		},
		depthStyle(depth: number): { [key: string]: string }
		{
			return { '--disk-destination-picker-folder-depth': String(depth) };
		},
		handleRetry(folderId: number): void
		{
			void expandFolder(folderId);
		},
		handleStoragesRetry(): void
		{
			void loadStorages();
		},
		handleRootRetry(): void
		{
			const rootId = this.rootFolderId;
			if (rootId !== null)
			{
				this.handleRetry(rootId);
			}
		},
		// Keys are read from the row they were pressed on, so the name of a new folder
		// keeps its own arrows and the retry of a failed level keeps its own Enter.
		handleKeydown(event: KeyboardEvent): void
		{
			if (!NAVIGATION_KEYS.includes(event.key))
			{
				return;
			}

			const row = (event.target as HTMLElement | null)?.closest?.('[data-folder-id]') ?? null;
			if (row === null)
			{
				return;
			}

			event.preventDefault();
			const folderId = Number((row as HTMLElement).dataset.folderId);
			this.runNavigationKey(event.key, folderId);
		},
		runNavigationKey(key: string, folderId: number): void
		{
			if (key === 'ArrowDown' || key === 'ArrowUp')
			{
				this.moveFocus(folderId, key === 'ArrowDown' ? 1 : -1);

				return;
			}

			if (key === 'Home' || key === 'End')
			{
				this.moveFocusToEdge(key === 'Home');

				return;
			}

			if (key === 'ArrowRight')
			{
				this.openOrEnter(folderId);

				return;
			}

			this.foldOrLeave(folderId);
		},
		// Up and down walk the rows as they are seen: the walk that laid the levels out
		// is already the order of the visible tree.
		moveFocus(folderId: number, step: number): void
		{
			const ids = this.visibleFolderIds;
			const nextId = ids[ids.indexOf(folderId) + step];
			if (nextId !== undefined)
			{
				this.focusRow(nextId);
			}
		},
		// Home and End jump to the first and the last row as they are seen, a nested one
		// included; like the arrows, they never point the operation at a folder.
		moveFocusToEdge(first: boolean): void
		{
			const ids = this.visibleFolderIds;
			const edgeId = first ? ids[0] : ids.at(-1);
			if (edgeId !== undefined)
			{
				this.focusRow(edgeId);
			}
		},
		// Right opens a node that is closed and steps into one that is open.
		openOrEnter(folderId: number): void
		{
			const tree = useFolderTreeStore();
			if (tree.nodeById(folderId)?.hasSubFolders !== true)
			{
				return;
			}

			if (!tree.isExpanded(folderId))
			{
				void expandFolder(folderId);

				return;
			}

			const firstChild = tree.childrenOf(folderId)[0] ?? null;
			if (firstChild !== null)
			{
				this.focusRow(firstChild.id);
			}
		},
		// Left folds an open node and otherwise steps out to the parent. The root has no
		// row of its own, so a first-level row stays where it is (LBS item 2).
		foldOrLeave(folderId: number): void
		{
			const tree = useFolderTreeStore();
			if (tree.nodeById(folderId)?.hasSubFolders === true && tree.isExpanded(folderId))
			{
				tree.collapse(folderId);

				return;
			}

			const parentId = tree.parents[folderId] ?? null;
			if (parentId !== null && this.visibleFolderIds.includes(parentId))
			{
				this.focusRow(parentId);
			}
		},
		focusRow(folderId: number): void
		{
			this.keyboardFolderId = folderId;
			const row = (this.$el as HTMLElement).querySelector(`[data-folder-id="${folderId}"]`);
			(row as HTMLElement | null)?.focus();
		},
	},
	template: `
		<div
			class="disk-destination-picker-folder-tree"
			data-testid="disk-move-copy-folder-tree"
			:role="treeRole"
			:aria-label="treeRole === null ? null : loc('DISK_DESTINATION_PICKER_FOLDERS_TREE')"
			@keydown="handleKeydown"
		>
			<EmptyState
				v-if="view === 'storagesFailure'"
				:image="storagesFailure.image"
				:title="loc(storagesFailure.title)"
				:description="loc(storagesFailure.text)"
				:test-id="storagesFailure.testId"
			/>
			<EmptyState
				v-else-if="view === 'storagesError'"
				:image="IllustrationName.REFRESH_ISSUE"
				:title="loc('DISK_DESTINATION_PICKER_STORAGES_LOAD_FAILED')"
				:action-label="loc('DISK_DESTINATION_PICKER_RETRY')"
				test-id="disk-move-copy-tree-storages-error"
				action-test-id="disk-move-copy-tree-storages-retry-btn"
				@action="handleStoragesRetry"
			/>
			<EmptyState
				v-else-if="view === 'storagesEmpty'"
				:image="IllustrationName.STORAGE__WARNING"
				:title="loc('DISK_DESTINATION_PICKER_STORAGES_EMPTY')"
				test-id="disk-move-copy-tree-storages-empty"
			/>
			<EmptyState
				v-else-if="view === 'rootFailure'"
				:image="rootFailure.image"
				:title="loc(rootFailure.title)"
				:description="loc(rootFailure.text)"
				:test-id="rootFailure.testId"
			/>
			<EmptyState
				v-else-if="view === 'rootError'"
				:image="IllustrationName.CONNECTION_ERROR"
				:title="loc('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED')"
				:action-label="loc('DISK_DESTINATION_PICKER_RETRY')"
				test-id="disk-move-copy-tree-error"
				action-test-id="disk-move-copy-tree-retry-btn"
				@action="handleRootRetry"
			/>
			<div
				v-else-if="view === 'rootLoading'"
				class="disk-destination-picker-folder-tree__pending"
				data-testid="disk-move-copy-tree-pending-list"
				aria-hidden="true"
			>
				<div
					v-for="row in PENDING_ROWS"
					:key="row.index"
					class="disk-destination-picker-folder-tree__pending-row"
					:style="depthStyle(row.depth)"
					:data-testid="'disk-move-copy-tree-pending-row-' + row.index"
				>
					<BLine :width="GLYPH_SIZE" :height="GLYPH_SIZE" :radius="GLYPH_RADIUS"/>
					<BLine :width="row.width" :height="LINE_HEIGHT" :radius="PILL_RADIUS"/>
				</div>
			</div>
			<EmptyState
				v-else-if="view === 'empty'"
				:image="IllustrationName.FOLDER"
				:title="loc('DISK_DESTINATION_PICKER_FOLDERS_EMPTY')"
				test-id="disk-move-copy-tree-empty"
			/>
			<template v-else>
				<template v-for="row in rows" :key="row.key">
					<FolderNode
						v-if="row.kind === 'folder'"
						:folder="row.folder"
						:depth="row.depth"
						:index="row.index"
						:position="row.position"
						:level-size="row.levelSize"
						:active="row.folder.id === tabbableFolderId"
					/>
					<FolderCreateRow
						v-else-if="row.kind === 'draft'"
						:depth="row.depth"
						role="treeitem"
						:aria-level="row.depth + 1"
						:aria-label="loc('DISK_DESTINATION_PICKER_FOLDER_NAME')"
					/>
					<div
						v-else-if="row.kind === 'pending'"
						class="disk-destination-picker-folder-tree__pending-row"
						:style="depthStyle(row.depth)"
						:data-testid="'disk-move-copy-tree-level-pending-' + row.folderId"
						role="treeitem"
						:aria-level="row.depth + 1"
						aria-busy="true"
						:aria-label="loc('DISK_DESTINATION_PICKER_LOADING_FOLDERS')"
					>
						<BLine :width="GLYPH_SIZE" :height="GLYPH_SIZE" :radius="GLYPH_RADIUS"/>
						<BLine :width="PENDING_LEVEL_WIDTH" :height="LINE_HEIGHT" :radius="PILL_RADIUS"/>
					</div>
					<div
						v-else
						class="disk-destination-picker-folder-tree__level-error"
						:style="depthStyle(row.depth)"
						:data-testid="'disk-move-copy-tree-level-error-' + row.folderId"
						role="treeitem"
						:aria-level="row.depth + 1"
					>
						<Text2Xs>{{ loc('DISK_DESTINATION_PICKER_FOLDERS_LOAD_FAILED') }}</Text2Xs>
						<button
							type="button"
							class="disk-destination-picker-folder-tree__retry"
							:data-testid="'disk-move-copy-tree-level-retry-btn-' + row.folderId"
							@click="handleRetry(row.folderId)"
						>
							<Text2Xs>{{ loc('DISK_DESTINATION_PICKER_RETRY') }}</Text2Xs>
						</button>
					</div>
				</template>
			</template>
		</div>
	`,
});

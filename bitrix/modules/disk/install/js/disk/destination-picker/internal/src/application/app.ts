import { Event, Extension, Loc } from 'main.core';
import { FocusNavigator, InteractivityChecker, RESTORE_FOCUS_EVENT } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { IllustrationName } from 'ui.system.illustration.vue';
import { TextLg, TextSm } from 'ui.system.typography.vue';
import { defineComponent } from 'ui.vue3';

import { Breadcrumbs } from '../component/breadcrumbs/breadcrumbs';
import { CreateFolderButton } from '../component/create-folder-button/create-folder-button';
import { FolderTree, type FolderTreeState } from '../component/folder-tree/folder-tree';
import { LoadingSkeleton } from '../component/loading-skeleton/loading-skeleton';
import { NameConflictDialog } from '../component/name-conflict-dialog/name-conflict-dialog';
import { ObjectGlyph } from '../component/object-glyph/object-glyph';
import { PickerFooter } from '../component/picker-footer/picker-footer';
import { PickerLayout } from '../component/picker-layout/picker-layout';
import { StorageSidebar } from '../component/storage-sidebar/storage-sidebar';
import { SubmitSpinner } from '../component/submit-spinner/submit-spinner';
import { VerdictCard } from '../component/verdict-card/verdict-card';
import { NameConflictPolicy } from '../const/destination';
import { startFolderCreation } from '../feature/create-folder/create-folder';
import { loadStorages } from '../feature/load-storages/load-storages';
import { submitOperation } from '../feature/submit-operation/submit-operation';
import { preventWheelScrollChaining } from '../lib/scroll-boundary/scroll-boundary';
import { useFolderTreeStore } from '../model/folder-tree/folder-tree';
import { useSessionStore } from '../model/session/session';
import { useStorageStore } from '../model/storage/storage';

import './app.css';

// The glyph beside the name of the disk in the header control of a phone.
const DISKS_CHEVRON_SIZE = 16;

// Where the focus goes when it has nowhere to stay, in order: the first one present
// and able to take it wins. The spinner stands in place of the tree while sending.
const SPINNER_SELECTOR = '[data-testid="disk-move-copy-submit-spinner-area"]';
const TABBABLE_ROW_SELECTOR = '[data-testid="disk-move-copy-folder-tree"] [role="treeitem"][tabindex="0"]';
const SUBMIT_SELECTOR = '[data-testid="disk-move-copy-submit-btn"]';
const CANCEL_SELECTOR = '[data-testid="disk-move-copy-cancel-btn"]';
const CREATE_FOLDER_SELECTOR = '[data-testid="disk-move-copy-create-folder-btn"]';
// The search button stands in the folded rail; on a phone it is hidden, and the control
// that opened the column is the one left to take the focus.
const NAV_SEARCH_SELECTOR = '[data-testid="disk-move-copy-nav-search-btn"]';
const DISKS_SELECTOR = '[data-testid="disk-move-copy-picker-disks-btn"]';

// Numbers the pickers on the page, so the column of each keeps an id of its own.
let appInstanceCount = 0;

type FocusState = {
	// Open transitions: while any is open, a restore of the focus inside the
	// application is cancelled, so the focus waits on <body> for the transition to
	// decide where it goes.
	transitions: number,
	// What the tree looked like when the row of a new folder opened.
	draftCreatedFolderId: number | null,
	draftEpoch: number | null,
	// The focus is held on the root of the application until the tree, whose root is
	// still being read, shows what it has. Set only while the root is loading.
	pendingTreeFocus: boolean,
	// The opening hands the focus to the tree once its first row is drawn. Set when the
	// application is created - the facade mounts it anew for every opening - and spent on
	// the first drawn row, whether the focus moves there or stays where the person put it.
	pendingOpeningFocus: boolean,
};

// Root of the popup application. It owns three things the frame below it must not
// know about: the wheel boundary that keeps the page behind the popup still, the
// session handed over by the facade on start(), and the live region the message
// card is spoken through.
//
// Escape is not handled here on purpose. The popup of the facade closes on it by
// itself, the row of a new folder keeps the key to itself while a name is being
// typed, and the conflict dialog is the newer popup, which is the one the manager
// hands the key to. A handler of our own would take the key away from the dialog
// whenever the focus stood behind it (PRD, AC-024).
export const App = defineComponent({
	name: 'DiskDestinationPickerApp',
	components: {
		BIcon,
		Breadcrumbs,
		CreateFolderButton,
		FolderTree,
		LoadingSkeleton,
		NameConflictDialog,
		ObjectGlyph,
		PickerFooter,
		PickerLayout,
		StorageSidebar,
		SubmitSpinner,
		TextLg,
		TextSm,
		VerdictCard,
	},
	setup(): Object
	{
		return { Outline, DISKS_CHEVRON_SIZE };
	},
	data(): { navExpanded: boolean, navId: string, treeView: string | null, focusState: FocusState }
	{
		appInstanceCount += 1;

		return {
			// The destination column stands as a rail only on a narrow window, and only
			// its own search asks for the width back, so the state lives with the frame
			// that owns the columns rather than in the session.
			navExpanded: false,
			navId: `disk-destination-picker-nav-${appInstanceCount}`,
			// What the tree showed in its last report; nothing before the first one.
			treeView: null,
			focusState: {
				transitions: 0,
				draftCreatedFolderId: null,
				draftEpoch: null,
				pendingTreeFocus: false,
				pendingOpeningFocus: true,
			},
		};
	},
	computed: {
		// The disk the tree stands in, as the control in the header names it. Before a disk
		// is picked the control names what it opens instead.
		storageName(): string
		{
			return useStorageStore().selectedStorage?.name ?? '';
		},
		// The illustration of a broken connection is asked for exactly when the network
		// can no longer deliver it, so the card came up bare. A node carrying the design
		// system class fetches the file while the popup opens and the network still
		// answers; the class is built from the name, so the path stays with the system.
		connectionErrorIllustrationClass(): string[]
		{
			return ['ui-illustration', `--${IllustrationName.CONNECTION_ERROR}`];
		},
		initialized(): boolean
		{
			return useSessionStore().initialized;
		},
		started(): boolean
		{
			return useSessionStore().isStarted;
		},
		// What is being moved or copied, as the header names it. Empty whenever the
		// host named nothing: then the header stays as bare as it was before.
		objectName(): string
		{
			return useSessionStore().objectName;
		},
		// Until the server has said what the object is, the header draws no glyph rather
		// than guessing: a file and a folder are told apart by the answer, not by the name.
		objectIsFolder(): boolean | null
		{
			return useSessionStore().objectIsFolder;
		},
		// A selection is named by its size: the names would not fit the header, and the
		// objects are of different kinds, so there is no glyph either.
		selectionTitle(): string
		{
			const session = useSessionStore();
			if (!session.isGroup)
			{
				return '';
			}

			const count = session.objectIds.length;

			return Loc.getMessagePlural('DISK_DESTINATION_PICKER_HEADER_SELECTION', count, {
				'#COUNT#': String(count),
			}) ?? '';
		},
		// The card answers the folder that was picked, and while a name is being typed
		// the pick is not what the person is doing: the card stands right under the row
		// and its refusal reads as a refusal of the name. It comes back with the row.
		creatingFolder(): boolean
		{
			return useFolderTreeStore().draft !== null;
		},
		submitting(): boolean
		{
			return useSessionStore().submitting;
		},
		// A taken name is the dialog's business, not the card's: the card would say the
		// operation failed where the person is being offered a way through it.
		operationErrorCode(): string | null
		{
			return useSessionStore().operationError;
		},
		conflictPending(): boolean
		{
			return useSessionStore().conflictPending;
		},
		selectedStorageId(): number | null
		{
			return useStorageStore().selectedStorageId;
		},
		// While the root is on its way the area holds only a drawing, and Chromium would stop
		// Tab on the scroller itself. The spinner stands in place of the tree while sending.
		treeOutOfTabOrder(): boolean
		{
			return !this.submitting && this.treeView === 'rootLoading';
		},
	},
	watch: {
		// The facade mounts the application first and hands over the session second, so
		// the first request waits for the operation instead of the mount.
		started(value: boolean): void
		{
			if (value)
			{
				void loadStorages();
			}
		},
		// The row of a new folder goes away on Escape and on a creation alike, and the
		// field it took the focus with goes with it (WCAG 2.4.3). Which of the two it was
		// is told by the mark of a fresh folder: a mark set while the row was open and
		// pointing at another folder than before. A tree replaced meanwhile is a storage
		// picked: the row belonged to the tree that is gone, and so does the decision.
		creatingFolder(value: boolean): void
		{
			const tree = useFolderTreeStore();
			if (value)
			{
				this.focusState.draftCreatedFolderId = tree.createdFolderId;
				this.focusState.draftEpoch = tree.epoch;
				// The control the click came from goes down under the focus; the field of
				// the row takes the focus over by itself.
				this.runTransition(() => {});

				return;
			}

			const rememberedId = this.focusState.draftCreatedFolderId;
			const rememberedEpoch = this.focusState.draftEpoch;
			this.runTransition(() => {
				if (tree.epoch !== rememberedEpoch || !this.isFocusStranded())
				{
					return;
				}

				const createdId = tree.createdFolderId;
				if (createdId !== null && createdId !== rememberedId)
				{
					const folderTree = this.$refs.folderTree as { focusRow: (folderId: number) => void } | undefined;
					folderTree?.focusRow(createdId);

					return;
				}

				this.focusFirst([CREATE_FOLDER_SELECTOR]);
			});
		},
		// The tree goes away for the spinner and comes back when the operation is
		// refused; the confirm control is down in between (WCAG 2.4.3). A taken name is
		// the dialog's turn: it takes the focus itself.
		submitting(value: boolean): void
		{
			if (value)
			{
				this.focusState.pendingTreeFocus = false;
			}

			this.runTransition(() => {
				if (!this.isFocusStranded() || (!value && this.conflictPending))
				{
					return;
				}

				if (value)
				{
					this.focusChain();

					return;
				}

				this.focusTree();
			});
		},
		// The dialog takes the focus and leaves it behind when it goes; where it goes then
		// is decided by the way out the person took (handleKeepBoth, handleConflictCancel).
		conflictPending(): void
		{
			this.runTransition(() => {});
		},
		// Folding the column hides the field of the rail, and on a phone the whole column
		// with the row the focus stood on (WCAG 2.4.3). The focus is moved only if it has
		// nowhere to stay: in the wide layout the field remains. Opening the column does
		// not move it - the control is a disclosure.
		navExpanded(value: boolean): void
		{
			this.runTransition(() => {
				if (value || !this.isFocusStranded())
				{
					return;
				}

				const search = (this.$el as HTMLElement).querySelector<HTMLElement>(NAV_SEARCH_SELECTOR);
				if (search !== null && InteractivityChecker.isFocusable(search))
				{
					FocusNavigator.focusTarget(search);

					return;
				}

				this.focusFirst([DISKS_SELECTOR]);
			});
		},
		// The root the intent waits for belongs to the storage that was left.
		selectedStorageId(): void
		{
			this.focusState.pendingTreeFocus = false;
		},
	},
	mounted(): void
	{
		Event.bind(this.$el, RESTORE_FOCUS_EVENT, this.handleRestoreFocus as EventListener);
	},
	beforeUnmount(): void
	{
		Event.unbind(this.$el, RESTORE_FOCUS_EVENT, this.handleRestoreFocus as EventListener);
	},
	methods: {
		getStoragePickerTitle(): string
		{
			const code = 'DISK_DESTINATION_PICKER_STORAGES';
			const settings = Extension.getSettings('disk.destination-picker.internal');
			const filesTitle = settings.get('filesTerminologyEnabled', false)
				? Loc.getMessage(`${code}_FILES`)
				: null;

			return filesTitle ?? Loc.getMessage(code) ?? '';
		},
		// The focus has nowhere to stay: it fell onto <body>, stays on an element that
		// can no longer take it (hidden or disabled, until the next paint), or stands on
		// a container of the picker, which has no name and no action. A focus the person
		// moved elsewhere is not touched. Only the focused element is checked: a target
		// may still be fading in.
		isFocusStranded(): boolean
		{
			if (FocusNavigator.isFocusLost())
			{
				return true;
			}

			const active = document.activeElement as HTMLElement;
			if (!InteractivityChecker.isFocusable(active))
			{
				return true;
			}

			// The root of the application, the node it is mounted in and the popup
			// around it all contain the root.
			return active.contains(this.$el);
		},
		// The first target of the chain that is there and can take the focus.
		focusChain(): HTMLElement | null
		{
			const selectors = [TABBABLE_ROW_SELECTOR, SUBMIT_SELECTOR, CANCEL_SELECTOR];
			if (this.submitting)
			{
				selectors.unshift(SPINNER_SELECTOR);
			}

			return this.focusFirst(selectors);
		},
		// Holds the focus inside the picker while the area it is going to has nothing
		// to take it yet.
		focusRoot(): HTMLElement
		{
			return FocusNavigator.focusContainer(this.$el);
		},
		// The chain, unless the root of the tree is still being read: then there is no
		// row yet, and the chain would fall through to Cancel. The focus waits on the
		// root of the application for what the tree shows next.
		focusTree(): void
		{
			const folderTree = this.$refs.folderTree as { view: string } | undefined;
			if (folderTree?.view === 'rootLoading')
			{
				this.focusState.pendingTreeFocus = true;
				this.focusRoot();

				return;
			}

			this.focusChain();
		},
		// What the tree shows has changed. The view is announced before the render, so the
		// targets are looked for after it.
		handleTreeViewChange(view: string): void
		{
			if (!this.focusState.pendingTreeFocus || view === 'rootLoading')
			{
				return;
			}

			this.focusState.pendingTreeFocus = false;
			void this.$nextTick(() => {
				if (!this.isFocusStranded())
				{
					return;
				}

				if (view === 'rows')
				{
					this.focusChain();

					return;
				}

				this.focusFirst([SUBMIT_SELECTOR, CANCEL_SELECTOR]);
			});
		},
		// The tree reports at once, before its render, what it shows and which row holds the
		// stop of the Tab order. A row is looked for after the render.
		handleTreeState(state: FolderTreeState): void
		{
			this.treeView = state.view;
			if (!this.focusState.pendingOpeningFocus)
			{
				return;
			}

			if (state.tabbableFolderId !== null || state.view === 'rows')
			{
				void this.$nextTick(() => this.settleOpeningFocus());
			}
		},
		// Several reports may arrive before one render: the first check that finds a row
		// spends the intent, the rest find it spent. No row drawn yet - a failure stands
		// over the rows, or the root has none - and the intent waits for the next report.
		settleOpeningFocus(): void
		{
			if (!this.focusState.pendingOpeningFocus)
			{
				return;
			}

			const row = (this.$el as HTMLElement).querySelector<HTMLElement>(TABBABLE_ROW_SELECTOR);
			if (row === null)
			{
				return;
			}

			this.focusState.pendingOpeningFocus = false;
			if (this.isFocusStranded())
			{
				FocusNavigator.focusTarget(row);
			}
		},
		focusFirst(selectors: string[]): HTMLElement | null
		{
			for (const selector of selectors)
			{
				const target = (this.$el as HTMLElement).querySelector<HTMLElement>(selector);
				if (target !== null && !(target as HTMLButtonElement).disabled)
				{
					return FocusNavigator.focusTarget(target);
				}
			}

			return null;
		},
		openTransition(): void
		{
			this.focusState.transitions += 1;
		},
		closeTransition(): void
		{
			this.focusState.transitions = Math.max(0, this.focusState.transitions - 1);
		},
		// A transition lasts from the change of the state to the render that follows it,
		// and ends there whatever it decided: a restore of the focus the platform runs
		// later on is somebody else's and is left alone.
		runTransition(settle: () => void): void
		{
			this.openTransition();
			void this.$nextTick(() => {
				this.closeTransition();
				settle();
			});
		},
		// FocusMonitor of Safari and Firefox restores the focus from a MutationObserver,
		// during the render and ahead of $nextTick, onto the last element of its history.
		// While a transition is open the decision is ours (ui.a11y, RESTORE_FOCUS_EVENT).
		handleRestoreFocus(event: CustomEvent): void
		{
			if (this.focusState.transitions > 0)
			{
				event.preventDefault();
			}
		},
		// The row appears inside the chosen folder, so the screen does not change and
		// the pick behind it is kept (AC-022).
		handleCreateFolder(): void
		{
			void startFolderCreation();
		},
		handleBoundaryWheel(event: WheelEvent): void
		{
			preventWheelScrollChaining(event);
		},
		// Closing is the host's call: the facade tears the popup down and only then
		// unmounts this application. After notifyClosing() the callbacks are gone, so
		// a late click cannot re-enter a session that is already closing.
		handleClose(): void
		{
			useSessionStore().callbacks?.requestCancel();
		},
		handleSubmit(): void
		{
			void submitOperation(NameConflictPolicy.Report);
		},
		// The same call again, with the answer the person gave to the dialog.
		// The focus stands on the dialog that is going away, so it follows the answer
		// whatever the general rule says: to the spinner, and back to the pick on refusal.
		handleKeepBoth(): void
		{
			useSessionStore().dismissNameConflict();
			void submitOperation(NameConflictPolicy.KeepBoth);
			void this.$nextTick(() => this.focusChain());
		},
		// Refusing the dialog closes the dialog alone: the pick behind it is kept.
		handleConflictCancel(): void
		{
			useSessionStore().dismissNameConflict();
			void this.$nextTick(() => this.focusChain());
		},
	},
	template: `
		<div class="disk-destination-picker__root" @wheel="handleBoundaryWheel">
			<div
				class="disk-destination-picker__illustration-preload"
				:class="connectionErrorIllustrationClass"
				aria-hidden="true"
			></div>
			<LoadingSkeleton v-if="!initialized" @cancel="handleClose"/>
			<PickerLayout
				v-else
				:nav-expanded="navExpanded"
				:nav-id="navId"
				:tree-out-of-tab-order="treeOutOfTabOrder"
			>
				<template #header>
					<div v-if="selectionTitle" class="disk-destination-picker__header-object">
						<TextLg
							accent
							wrap="truncate"
							data-testid="disk-move-copy-picker-header-selection"
						>{{ selectionTitle }}</TextLg>
					</div>
					<div v-else-if="objectName" class="disk-destination-picker__header-object">
						<ObjectGlyph
							v-if="objectIsFolder !== null"
							class="disk-destination-picker__header-glyph"
							data-testid="disk-move-copy-picker-header-item-glyph"
							:name="objectName"
							:is-folder="objectIsFolder"
						/>
						<TextLg
							accent
							wrap="truncate"
							data-testid="disk-move-copy-picker-header-item-name"
						>{{ objectName }}</TextLg>
					</div>
					<button
						type="button"
						class="disk-destination-picker__disks"
						data-testid="disk-move-copy-picker-disks-btn"
						:aria-expanded="navExpanded ? 'true' : 'false'"
						:aria-controls="navId"
						@click="navExpanded = !navExpanded"
					>
						<TextSm
							class="disk-destination-picker__disks-name"
							wrap="truncate"
						>{{ storageName || getStoragePickerTitle() }}</TextSm>
						<BIcon
							:name="Outline.CHEVRON_DOWN_M"
							:size="DISKS_CHEVRON_SIZE"
							color="var(--ui-color-base-4)"
						/>
					</button>
				</template>
				<template #sidebar>
					<StorageSidebar
						:expanded="navExpanded"
						:nav-id="navId"
						@expand="navExpanded = true"
						@collapse="navExpanded = false"
					/>
				</template>
				<template #breadcrumbs>
					<Breadcrumbs/>
				</template>
				<template #breadcrumbsActions>
					<CreateFolderButton @create-folder="handleCreateFolder"/>
				</template>
				<template #tree>
					<SubmitSpinner v-if="submitting"/>
					<FolderTree
							v-else
							ref="folderTree"
							@view-change="handleTreeViewChange"
							@tree-state="handleTreeState"
						/>
				</template>
				<template #alert>
					<div role="status" data-testid="disk-move-copy-alert-live-region">
						<VerdictCard
							v-if="!creatingFolder"
							:operation-error-code="operationErrorCode"
							@retry="handleSubmit"
						/>
					</div>
				</template>
				<template #footer>
					<PickerFooter @cancel="handleClose" @submit="handleSubmit"/>
				</template>
			</PickerLayout>
			<NameConflictDialog
				v-if="conflictPending"
				@keep-both="handleKeepBoth"
				@cancel="handleConflictCancel"
			/>
		</div>
	`,
});

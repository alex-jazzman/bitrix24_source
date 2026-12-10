import { Event, Loc, Tag, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { markRaw } from 'ui.vue3';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Hint } from 'ui.hint';
import 'ui.notification';
// Live updates come through the global BX.PULL, which no import names: without this the page
// could be loaded on a portal where the client has not been pulled in, and it would quietly stop
// refreshing itself instead of failing loudly.
import 'pull.client';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { NoteThemeContext } from 'note.ui.theme-context';
import {
	DocumentList,
	AirBulkActionsPanel,
	createLevelLoader,
	createSelection,
	collectVisibleNodes,
	isWhollyShown,
	KIND_COLLECTION,
	sectionLevelId,
	TEMPLATES_SECTION,
} from 'note.ui.document-list';
import { ActionMenuService, openConfirmSheet, openMenuSheet } from 'note.ui.action-menu';
import { createPageShellHeader, NoteNativeSheet } from 'note.ui.mobile-bridge';
import { NoteEvent } from 'note.sidebar';
import { notify, notifyError } from 'note.ui.notify';
import { RecycleBinService } from './services/recyclebin-service';
import { openBulkRestorePopup } from './bulk-restore-popup';
import { openOrphanRestorePopup } from './orphan-restore-popup';

const PAGE_SIZE = 50;

// Pushes that move something in or out of the recycle bin. The payload is not applied as data -
// it is a reason to re-read the section, otherwise the counter of a collapsed section lies
// silently: in a flat list the drift was visible, here it is not. A whole base moves the same way:
// it arrives in the bin as a section of its own, and leaves it restored or gone for good.
const TRASH_PULL_COMMANDS = new Set([
	'documentDelete',
	'documentRestore',
	'documentHardDelete',
	'collectionDelete',
	'collectionRestoreFromBin',
	'collectionHardDelete',
]);

// How long a burst of server events is collected before the page re-reads the list once.
const REMOTE_RELOAD_DELAY_MS = 400;

// A bulk operation touching more branches than this re-reads the page instead of asking for a
// level per branch: the fan-out grows with the selection, the re-read does not.
const MAX_LEVEL_REFRESH_FAN_OUT = 8;

export const NoteRecycleBinPageComponent = {
	name: 'NoteRecycleBinPage',
	components: {
		BIcon,
		DocumentList,
		AirBulkActionsPanel,
	},
	inject: {
		sidebarState: { from: 'noteSidebarState', default: null },
	},
	emits: ['open'],
	data()
	{
		const tree = createLevelLoader({
			load: (params) => this.service.level(params),
			// A screenful of sections in one request. The list opens its sections and only the first
			// few arrive with their content, so one request per section grew with the number of bases
			// the reader happens to have rather than with anything they did.
			loadMany: (params) => this.service.levels(params),
			limit: PAGE_SIZE,
			onError: (error) => this.showErrorToast(error?.message || ''),
		});

		return {
			// AC-015: the "More" trigger tells assistive technology whether its menu is open.
			moreMenuOpen: false,
			sections: [],
			// The answer says the list of bases was cut at the ceiling - the page tells the reader so.
			hasMoreSections: false,
			// Key of the base the last page of sections stopped at. The bases are read a page at a
			// time, exactly like the content inside a section.
			sectionCursor: null,
			sectionsLoading: false,
			// The last page of sections came back with a failure: automatic paging stops until the
			// reader asks again, or every re-render walks the page into the same failing request.
			sectionsLoadFailed: false,
			tree,
			loading: false,
			restoringAll: false,
			emptyingTrash: false,
			hasError: false,
			requestId: 0,
			selection: createSelection(),
			// "Select all" latch: routes bulk restore/hard-delete to the over-section endpoints
			// (restoreAll/empty). Any manual toggle drops it.
			allSelected: false,
			// The set began as "select all" and was trimmed by hand since. It goes by the ticked records
			// alone: the cards left unticked inside a ticked branch must not come back through it.
			pickedFromAll: false,
			bulkBusy: false,
			// The base whose return is in flight - its action waits for the answer.
		};
	},
	computed: {
		Outline: (): typeof Outline => Outline,
		isMobile(): boolean
		{
			return Boolean(this.sidebarState?.isMobile);
		},
		canCreateCollection(): boolean
		{
			return Boolean(this.sidebarState?.permissions?.canEditCollections);
		},
		selectedCount(): number
		{
			return this.selection.count;
		},
		// The bulk actions panel stands in for the heading while anything is picked.
		bulkPanelShown(): boolean
		{
			return this.selectedCount > 0;
		},
		selectedCollectionCount(): number
		{
			return this.selection.collectionIds.length;
		},
		// Bases picked whole, for the cards drawn under them: they are ticked because the base is
		// going back, not because they are in the selection themselves.
		coveredCollectionIds(): Object
		{
			return new Set(this.selection.collectionIds);
		},
		// Destroying for good is not offered for a whole base from a list: what is going away has to
		// be visible before it goes, and that is the page of the base. The button stays where it is
		// and says so - it may not run over the documents alone and call that the selection.
		showSelectButton(): boolean
		{
			return !this.hasError && this.hasItems;
		},
		// Top-level nodes of every section that is loaded - the units of selection and of the
		// "select all" latch. What lies deeper inside a branch the server unfolds itself.
		loadedRoots(): Array
		{
			return this.sections.flatMap(
				(section) => this.tree.children({ collectionId: sectionLevelId(section), documentId: null }),
			);
		},
		// What one press of "select all" amounts to: every record on screen, the open levels inside
		// the branches included. A base lying in the bin is one unit here and its content is not named
		// at all: the server refuses a record whose base is in the bin, and the pre-flight of the
		// restore refuses the whole selection because of it.
		selectableUnits(): Array
		{
			const units = [];
			for (const section of this.sections)
			{
				const collectionId = sectionLevelId(section);
				if (this.isTrashedBase(section))
				{
					units.push({ kind: KIND_COLLECTION, collectionId });

					continue;
				}

				for (const node of this.sectionVisibleNodes(collectionId))
				{
					units.push(this.selectionUnit(node));
				}
			}

			return units;
		},
		hasUnloadedPages(): boolean
		{
			return this.sections.some(
				(section) => Boolean(this.tree.level(sectionLevelId(section), null).cursor),
			);
		},
		// What the panel reads as "all selected": the press of the button, or a pick by hand that
		// leaves nothing out - every section loaded, every branch open and read to the end, and every
		// unit of it ticked. A base in the bin is whole by itself.
		allSelectedShown(): boolean
		{
			if (this.allSelected)
			{
				return true;
			}

			const units = this.selectableUnits;

			return !this.hasMoreSections
				&& !this.hasUnloadedPages
				&& units.length > 0
				&& this.sections.every((section) => this.isTrashedBase(section) || isWhollyShown(
					this.tree,
					this.tree.children({ collectionId: sectionLevelId(section), documentId: null }),
				))
				&& units.every((unit) => this.selection.has(unit));
		},
		titleText(): string
		{
			return Loc.getMessage('NOTE_RECYCLEBIN_PAGE_TITLE') || '';
		},
		breadcrumbRoot(): string
		{
			return Loc.getMessage('NOTE_RECYCLEBIN_BREADCRUMB_ROOT') || '';
		},
		subtitleText(): string
		{
			return Loc.getMessage('NOTE_RECYCLEBIN_PAGE_SUBTITLE') || '';
		},
		emptyHint(): string
		{
			return Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_HINT') || '';
		},
		moreMenuLabel(): string
		{
			return Loc.getMessage('NOTE_RECYCLEBIN_PAGE_MORE_LABEL') || '';
		},
		hasItems(): boolean
		{
			return this.sections.length > 0;
		},
		headerMenuItems(): Array
		{
			const items = [];

			items.push({
				text: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || '',
				iconModifier: 'o-undo',
				testId: 'note-trash-menu-restore-all',
				disabled: this.restoringAll || this.loading,
				onClick: () => { void this.onRestoreAll(); },
			});

			items.push({
				text: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_ACTION') || '',
				iconModifier: 'o-trashcan',
				testId: 'note-trash-menu-delete-all',
				danger: true,
				disabled: this.emptyingTrash || this.loading,
				onClick: () => { void this.onEmptyTrash(); },
			});

			return items;
		},
		// The header of the page for the native header of the app; outside it the adapter sets nothing.
		shellHeaderInput(): Object
		{
			const buttons = this.hasItems
				? [{
					id: 'more',
					icon: 'more',
					label: this.moreMenuLabel,
					onPress: ({ target }) => this.onShellMore(target),
				}]
				: []
			;

			return { title: this.titleText, buttons };
		},
	},
	watch: {
		// Watchers of the Options API exist before `created`, which applies the first header itself.
		shellHeaderInput(header: Object): void
		{
			this.shellHeader?.apply(header);
		},
		// "Select all" names the whole bin, so a unit that comes into view after the press - the next
		// page of a section, a section of its own, a branch opened - arrives ticked like the rest.
		selectableUnits(units: Array): void
		{
			if (!this.allSelected || !this.selection.mode)
			{
				return;
			}

			for (const unit of units)
			{
				if (!this.selection.has(unit))
				{
					this.selection.add(unit);
				}
			}
		},
	},
	created()
	{
		this.service = new RecycleBinService();
		this.actionMenuService = markRaw(new ActionMenuService({ popupClass: 'note-action-menu' }));
		this.pullUnsubscribe = null;
		this.remoteReloadTimer = null;
		void this.loadSections();
		this.subscribeToServerEvents();
		this.shellHeader = createPageShellHeader('recyclebin');
		this.shellHeader.apply(this.shellHeaderInput);
	},
	mounted()
	{
		Hint.init(this.$el);
	},
	beforeUnmount()
	{
		this.pullUnsubscribe?.();
		this.pullUnsubscribe = null;
		clearTimeout(this.remoteReloadTimer);
		this.remoteReloadTimer = null;
		this.actionMenuService?.destroy?.();
		this.actionMenuService = null;
		// The question belongs to this page: left open, it would hang over the next one with a live button.
		this.confirmDialog?.hide();
		this.confirmDialog = null;
		if (this.confirmSheetOpen)
		{
			NoteNativeSheet.close();
		}
		this.shellHeader?.release();
		this.shellHeader = null;
	},
	methods: {
		goRoot(): void
		{
			this.$router.push({ name: 'recyclebin' });
		},
		// One request: the sections arrive with the content of the ones on the first screen, the rest
		// is pulled by the list itself as they come into view.
		async loadSections({ keepLevels = false }: { keepLevels?: boolean } = {}): Promise<void>
		{
			const currentRequestId = ++this.requestId;
			this.loading = true;
			this.hasError = false;
			this.sectionsLoadFailed = false;

			try
			{
				if (!keepLevels)
				{
					this.tree.reset();
				}
				const { sections, hasMoreSections, nextSectionCursor, levels } = await this.service.sections();

				if (currentRequestId !== this.requestId)
				{
					return;
				}

				// The order of the sections is the server's: the recycle bin goes by the freshness
				// of the last operation, and the page does not re-sort what it was given.
				this.sections = sections;
				this.hasMoreSections = hasMoreSections;
				this.sectionCursor = nextSectionCursor;
				this.tree.seedSections(levels);
			}
			catch (error)
			{
				if (currentRequestId !== this.requestId)
				{
					return;
				}

				this.hasError = true;
				this.showErrorToast(error?.message || '');
			}
			finally
			{
				if (currentRequestId === this.requestId)
				{
					this.loading = false;
				}
			}
		},
		// The next page of bases. It is appended and never re-sorted: the order is the server's, and
		// the cursor continues it.
		async loadMoreSections(): Promise<void>
		{
			if (this.sectionsLoading || this.sectionCursor === null)
			{
				return;
			}

			const currentRequestId = this.requestId;
			this.sectionsLoading = true;

			try
			{
				const { sections, hasMoreSections, nextSectionCursor, levels } =
					await this.service.sections(this.sectionCursor);

				if (currentRequestId !== this.requestId)
				{
					return;
				}

				this.sections = [...this.sections, ...sections];
				this.hasMoreSections = hasMoreSections;
				this.sectionCursor = nextSectionCursor;
				this.tree.seedSections(levels);
			}
			catch (error)
			{
				this.sectionsLoadFailed = true;
				this.showErrorToast(error?.message || '');
			}
			finally
			{
				this.sectionsLoading = false;
			}
		},
		// The page of sections stopped after a failure, and this is the way back: the reader asks
		// again, and only then does the automatic paging resume.
		retryLoadMoreSections(): void
		{
			this.sectionsLoadFailed = false;
			void this.loadMoreSections();
		},

		// Whether the page may draw the result itself instead of asking for it. The server reports an
		// operation in counts, never in records: it says how many went through, not which ones. So
		// the answer has to leave nothing to guess - everything that was ticked went through, nothing
		// beyond it did, and none of it had documents inside, whose new place only the server knows.
		canApplyLocally(entries: Array<Object>, outcome: ?Object): boolean
		{
			if (!outcome || outcome.limitExceeded === true)
			{
				return false;
			}

			if (Number(outcome.skippedCount) !== 0 || Number(outcome.processedCount) !== entries.length)
			{
				return false;
			}

			return entries.every((entry) => entry.hasChildren !== true);
		},
		// The records are out of the bin and the page knows exactly which: they leave their levels,
		// and the counters of their bases go down with them. Not a single request.
		applyRemoval(entries: Array<Object>): void
		{
			const removed = new Map();
			for (const entry of entries)
			{
				const collectionId = entry.collectionId ?? null;
				// The header counts what lies at the top of a section, so a record taken out of the
				// depth of a branch changes nothing there. Read before the removal forgets the parent.
				const atTop = this.tree.parentOf(collectionId, entry.documentId) === null;
				this.tree.remove(collectionId, entry.documentId);
				if (atTop)
				{
					const key = collectionId ?? 'none';
					removed.set(key, (removed.get(key) || 0) + 1);
				}
			}

			this.sections = this.sections
				.map((section) => {
					const gone = removed.get(sectionLevelId(section) ?? 'none') || 0;

					return gone === 0
						? section
						: { ...section, count: Math.max(0, (Number(section.count) || 0) - gone) };
				})
				// A base whose last record left the bin leaves the list with it - unless the base itself
				// is in the bin. That section stands for the base and is the only way back to it, so it
				// stays with a counter of zero, exactly as the server draws it.
				.filter((section) => (Number(section.count) || 0) > 0 || section.state === 'trashed')
			;
		},
		// What an operation of this page leaves stale: the levels the records sat in, and the list of
		// sections with its counters. That is two requests, and the branches the reader opened stay
		// open - re-reading the page whole would close all of them and ask for one level per base.
		async refreshAfterBulk(entries: Array<Object>, outcome: ?Object = null): Promise<void>
		{
			if (entries.length === 0)
			{
				await this.loadSections();

				return;
			}

			if (this.canApplyLocally(entries, outcome))
			{
				this.applyRemoval(entries);

				return;
			}

			// Every parent is read before any branch is dropped: a pick holds a card together with the
			// cards inside it, and dropping the outer one first forgets where the inner ones sat.
			const levels = new Map();
			for (const entry of entries)
			{
				const collectionId = entry.collectionId ?? null;
				const parentId = this.tree.parentOf(collectionId, entry.documentId);
				levels.set(`${collectionId ?? 'none'}:${parentId ?? 'root'}`, { collectionId, parentId });
			}

			for (const entry of entries)
			{
				// The records are out of the bin (or out of existence): what was loaded under them
				// has no card to hang on any more.
				this.tree.dropBranch(entry.collectionId ?? null, entry.documentId);
			}

			if (levels.size > MAX_LEVEL_REFRESH_FAN_OUT)
			{
				// A selection spread over many branches would ask for one level per branch at once.
				// Past this many, one re-read of the page answers for all of them: it costs the reader
				// the branches they had opened, and that is cheaper than the burst.
				await this.loadSections();

				return;
			}

			await Promise.all([
				this.loadSections({ keepLevels: true }),
				...[...levels.values()].map(({ collectionId, parentId }) => this.tree.refresh(collectionId, parentId)),
			]);
		},
		subscribeToServerEvents(): void
		{
			if (typeof BX?.PULL?.subscribe !== 'function')
			{
				return;
			}

			this.pullUnsubscribe = BX.PULL.subscribe({
				moduleId: 'note',
				callback: (data) => this.onServerEvent(data),
			});
		},
		onServerEvent(data: ?Object): void
		{
			const command = String(data?.command || '');
			const params = data?.params || {};

			if (!TRASH_PULL_COMMANDS.has(command))
			{
				return;
			}

			// The payload is not applied as data - it is a reason to re-read. Only the touched base
			// is dropped: an alien deletion in another base must not collapse an open tree here.
			this.tree.reset(Number(params.collectionId) || null);
			this.scheduleRemoteReload();
		},
		// One operation elsewhere arrives as a burst of pushes - one per base, and a restore adds a
		// second one per document. They mean the same thing, so they cost one re-read between them.
		scheduleRemoteReload(): void
		{
			if (this.remoteReloadTimer !== null)
			{
				return;
			}

			this.remoteReloadTimer = setTimeout(() => {
				this.remoteReloadTimer = null;
				void this.loadSections({ keepLevels: true });
			}, REMOTE_RELOAD_DELAY_MS);
		},
		resetSelection(): void
		{
			// Hand focus back to the list when the floating bulk-actions bar (teleported to <body>)
			// is about to hide, so keyboard/AT focus is not lost (WCAG 2.4.3). A soft exit from
			// unticking the last card leaves focus on that card and must be left alone.
			const restoreFocus = this.isFocusInsideBulkBar();
			this.allSelected = false;
			this.pickedFromAll = false;
			this.selection.exit();
			if (restoreFocus)
			{
				void this.$nextTick(() => this.$refs.documentList?.focusRoot());
			}
		},
		isFocusInsideBulkBar(): boolean
		{
			return Boolean(document.activeElement?.closest?.('.ui-air-action-panel'));
		},
		onSelect({ id, collectionId, documentId, hasChildren, selected, activate }): void
		{
			// `id` is the recycle-bin record id; the pair (base, document) says which node it is.
			const entry = { id: Number(id) || 0, collectionId: this.levelOf(id, collectionId), documentId, hasChildren };
			if (entry.id <= 0)
			{
				return;
			}

			// Desktop hover checkbox: enter selection mode before applying the toggle.
			if (activate && !this.selection.mode)
			{
				this.selection.enter();
			}

			if (this.selection.has(entry) !== selected)
			{
				this.selection.toggle(entry);
			}

			// Deselecting the last item leaves selection mode so the checkboxes do not linger.
			if (this.selection.count === 0)
			{
				this.resetSelection();

				return;
			}

			// A set touched card by card is the set of the named records, however much of the list it
			// covers: the latch would send the action to the over-section endpoints and take the nested
			// records nobody ticked along with it - for good, on a hard delete. Whether the panel reads
			// "all selected" is allSelectedShown's answer.
			this.allSelected = false;
		},
		// "Everything in this section". For a live base that is its deleted documents on screen, one by
		// one and the open levels included - they are what the request carries. For a base that is
		// itself in the bin it is the base:
		// one unit, coming back whole with the tree it had. Sending its documents instead is refused
		// by the server, so the interface does not offer it.
		onSectionSelect({ collectionId, state, selected }): void
		{
			if (!this.selection.mode)
			{
				this.selection.enter();
			}

			const units = collectionId !== null && state === 'trashed'
				? [{ kind: KIND_COLLECTION, collectionId }]
				: this.sectionVisibleNodes(collectionId ?? null).map((node) => this.selectionUnit(node))
			;

			for (const unit of units)
			{
				if (selected)
				{
					this.selection.add(unit);
				}
				else
				{
					this.selection.remove(unit);
				}
			}

			if (this.selection.count === 0)
			{
				this.resetSelection();

				return;
			}

			// A header tick is a tick by hand too: it names the cards of one section, not the bin.
			this.allSelected = false;
		},
		// What the header of a section shows: nothing of it picked, some of it, or all of it.
		sectionSelectionState(section: Object): string
		{
			const collectionId = sectionLevelId(section);
			if (collectionId !== null && section?.state === 'trashed')
			{
				return this.selection.has({ kind: KIND_COLLECTION, collectionId }) ? 'all' : 'none';
			}

			const nodes = this.sectionVisibleNodes(collectionId);
			if (nodes.length === 0)
			{
				return 'none';
			}

			const picked = nodes.filter((node) => this.selection.has(node)).length;
			if (picked === 0)
			{
				return 'none';
			}

			return picked === nodes.length ? 'all' : 'partial';
		},
		onSelectAll(): void
		{
			if (this.allSelectedShown)
			{
				this.resetSelection();

				return;
			}

			this.allSelected = true;
			this.pickedFromAll = true;
			// The open levels are ticked too: "all" includes what lies inside the cards, and each of
			// them can be unticked on its own afterwards.
			this.selection.set(this.selectableUnits);
		},
		// hasChildren travels with the pick: the confirmation reads it to decide whether to offer the
		// branch at all, and a record without it would look like a leaf.
		selectionUnit(node: Object): Object
		{
			return {
				id: Number(node.id) || 0,
				collectionId: this.levelOf(node.id, node.collectionId),
				documentId: node.documentId,
				hasChildren: node.hasChildren === true,
			};
		},
		// A template names no base, like an orphan, but its card lies in the section of the templates and
		// the levels of the page know it by that section.
		levelOf(id: number, collectionId: ?number): ?number | string
		{
			if ((collectionId ?? null) !== null)
			{
				return collectionId;
			}

			const inTemplates = this.tree.children({ collectionId: TEMPLATES_SECTION, documentId: null })
				.some((node) => Number(node.id) === Number(id));

			return inTemplates ? TEMPLATES_SECTION : null;
		},
		// The cards of one section on screen: its top level and every level open under it.
		sectionVisibleNodes(collectionId: ?number): Array<Object>
		{
			return collectVisibleNodes(this.tree, this.tree.children({ collectionId, documentId: null }));
		},
		isTrashedBase(section: Object): boolean
		{
			return (section?.collectionId ?? null) !== null && section?.state === 'trashed';
		},
		onBulkClear(): void
		{
			this.resetSelection();
		},
		onBulkAction({ type }): void
		{
			if (this.bulkBusy)
			{
				return;
			}

			if (type === 'restore')
			{
				void this.runRestore();
			}
			else if (type === 'hardDelete')
			{
				void this.runHardDelete();
			}
		},
		async runRestore(): Promise<void>
		{
			// "Select all" reuses the over-section restore (orphan-aware, covers unloaded records).
			if (this.allSelected)
			{
				await this.onRestoreAll();
				this.resetSelection();

				return;
			}

			// Restore brings back exactly the records that were ticked: the endpoint takes them one
			// by one and knows nothing of branches, so a document deeper in the branch stays in the
			// bin until it is ticked itself. Nothing to ask about, and no promise to make. A base
			// picked whole is the exception and is not a record at all: it comes back with its tree.
			const ids = [...this.selection.ids];
			const collectionIds = this.selection.collectionIds;
			if (ids.length === 0 && collectionIds.length === 0)
			{
				return;
			}

			await this.restoreSelection(ids, collectionIds);
		},
		// Which of the selected records are orphans - the ones whose knowledge base is gone for good.
		// They are exactly the content of the technical section, so the card needs no flag of its
		// own: lying there IS the answer - at any depth of it, as a branch opened there is ticked by
		// "select all" too. Read BEFORE restoring, so the target is asked for first.
		selectionOrphanIds(recycleBinIds: number[]): number[]
		{
			const orphanIds = new Set(this.sectionVisibleNodes(null).map((node) => Number(node.id)));

			return recycleBinIds
				.map((id) => Number(id))
				.filter((id) => orphanIds.has(id));
		},
		async restoreSelection(recycleBinIds: number[], collectionIds: number[] = []): Promise<void>
		{
			// Read before the operation runs: the selection is dropped the moment it succeeds, and
			// these entries are what says which levels of the page went stale. A base coming back
			// takes its whole section off the list, and no level refresh says that - the page is
			// re-read instead, which is what an empty list of entries asks for.
			const affected = collectionIds.length > 0 ? [] : this.selection.list;
			const orphanIds = this.selectionOrphanIds(recycleBinIds);
			const orphanIdSet = new Set(orphanIds);

			// A target is needed for a real orphan, whose base is gone for good. Asked BEFORE anything
			// is restored, so pressing Cancel truly cancels.
			let target = null;
			if (orphanIds.length > 0)
			{
				target = await this.askRestoreTarget();
				if (!target)
				{
					return;
				}
			}

			this.bulkBusy = true;
			let totalProcessed = 0;
			// Both phases are one operation for the reader, so their tails add up: a record skipped in
			// the first call must not disappear from the line the second call produces.
			let totalSkipped = 0;
			// Only the untargeted phase carries bases, and the reader is told about them apart from articles.
			let totalBases = 0;
			let lastOutcome = null;
			// The whole answer of the operation, as the page below has to read it. Stays null on
			// every path that did not get one - and then the levels are re-read instead.
			let applied = null;
			try
			{
				// Two phases, because the restore target applies to every record of the call it is passed
				// with: records whose own base is alive go back to it in a call without a target, the
				// orphans in a call with one. Both calls run only after the popup was confirmed.
				const targetedIdSet = new Set(orphanIdSet);
				const plainIds = recycleBinIds
					.map((id) => Number(id))
					.filter((id) => !targetedIdSet.has(id));
				const targetedIds = recycleBinIds
					.map((id) => Number(id))
					.filter((id) => targetedIdSet.has(id));

				// The bases travel with the untargeted phase: a base goes back to where it was, and the
				// target names a destination for homeless documents alone. Sent even when no plain
				// record was picked, so a selection of bases only is still one call.
				if (plainIds.length > 0 || collectionIds.length > 0)
				{
					lastOutcome = await this.service.restore(plainIds, null, collectionIds);
					totalProcessed += Number(lastOutcome?.processedCount) || 0;
					totalSkipped += Number(lastOutcome?.skippedCount) || 0;
					totalBases += Number(lastOutcome?.baseCount) || 0;
					this.reportFailedCollections(lastOutcome?.failedCollections);
				}
				if (targetedIds.length > 0)
				{
					lastOutcome = await this.service.restore(targetedIds, this.toRestoreTarget(target));
					totalProcessed += Number(lastOutcome?.processedCount) || 0;
					totalSkipped += Number(lastOutcome?.skippedCount) || 0;
				}

				applied = {
					...(lastOutcome || {}),
					processedCount: totalProcessed,
					skippedCount: totalSkipped,
					baseCount: totalBases,
				};
				this.finishRestore(applied);
			}
			catch (error)
			{
				// The phase that went through is not undone by the one that failed: its records are out
				// of the bin, and the reader has to be told so - otherwise the selection still holds them
				// and the next press sends them again. `applied` stays null all the same: the counts of a
				// half-done operation say nothing about which levels are stale, so they are re-read.
				if (totalProcessed > 0)
				{
					this.finishRestore({
						...(lastOutcome || {}),
						processedCount: totalProcessed,
						skippedCount: totalSkipped,
						baseCount: totalBases,
					});
				}
				this.showBulkError(error);
			}
			finally
			{
				this.bulkBusy = false;
				await this.refreshAfterBulk(affected, applied);
			}
		},
		// Bases that stayed in the bin although they were picked: past their retention, already being
		// destroyed, or held by an operation somebody else started. Said out loud - the count of what
		// came back would otherwise be the only sign, and it says nothing about which.
		reportFailedCollections(failed: mixed): void
		{
			const count = Array.isArray(failed) ? failed.length : 0;
			if (count === 0)
			{
				return;
			}

			this.showErrorToast(
				Loc.getMessage('NOTE_RECYCLEBIN_BULK_RESTORE_COLLECTIONS_FAILED', { '#COUNT#': count }) || '',
			);
		},
		// The tail of a restore, whether or not every phase of it went through: the reader is told
		// what landed, the sidebar learns the tree grew back, and the selection lets go of records
		// that are no longer in the bin.
		finishRestore(outcome: Object): void
		{
			this.reportRestoreOutcome(outcome, false);
			if ((Number(outcome?.processedCount) || 0) > 0)
			{
				this.emitBulkRestored();
			}
			this.resetSelection();
		},
		// One question per operation: asked here, outside the loop of records, so a batch of orphans
		// is answered once.
		askRestoreTarget(): Promise<?Object>
		{
			return openOrphanRestorePopup({
				bodyText: Loc.getMessage('NOTE_RECYCLEBIN_BULK_ORPHAN_TARGET_TEXT') || '',
				canCreateCollection: this.canCreateCollection,
				onCreateCollection: (name) => this.createCollectionForRestore(name),
			});
		},
		async createCollectionForRestore(name: string): Promise<{ id: number, title: string } | null>
		{
			try
			{
				return await this.service.createCollection(name);
			}
			catch (error)
			{
				this.showErrorToast(error?.message || (Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || ''));

				return null;
			}
		},
		// The answer of the popup in the shape the restore action asks for.
		toRestoreTarget(choice: ?Object): ?Object
		{
			return choice === null
				? null
				: { kind: 'collection', collectionId: Number(choice.collectionId) || 0 };
		},
		async runHardDelete(): Promise<void>
		{
			if (this.allSelected)
			{
				await this.onEmptyTrash();
				this.resetSelection();

				return;
			}

			if (this.selection.count === 0)
			{
				return;
			}

			// reinforced confirm - hard delete is permanent and cannot be undone. The
			// checkbox is offered only when something is actually nested inside the pick, and it
			// starts off: an irreversible deletion takes exactly what was ticked unless asked to
			// take more.
			// A base goes away with everything inside it, and the question says so: what the reader
			// ticked is a base, not the articles they can see under it.
			const collectionIds = this.selection.collectionIds;
			const message = collectionIds.length > 0
				? Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_MESSAGE_BASES')
				: Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_MESSAGE')
			;
			const confirmed = await this.confirm({
				title: Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_TITLE') || '',
				message: message || '',
				okText: Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_ACTION') || '',
				danger: true,
				// A "select all" trimmed by hand goes by the ticked records: that is the answer already.
				nested: this.selectionHasBranch() && !this.pickedFromAll ? { initial: false } : null,
			});
			if (!confirmed)
			{
				return;
			}

			const withNested = confirmed.withNested === true;
			const ids = this.selectionRootIds(withNested);
			if (ids.length === 0 && collectionIds.length === 0)
			{
				return;
			}

			// Same as the restore: the levels to re-read are known from the pick, which the success
			// path is about to drop.
			const affected = this.selection.list;
			this.bulkBusy = true;
			let applied = null;
			try
			{
				applied = await this.service.hardDeleteMany(ids, withNested, collectionIds);
				// A base carries every document it ever had, so a selection of them can outgrow one
				// request. What is left keeps its place in the bin and the reader is told to repeat
				// rather than left believing it is gone.
				if (applied?.completed === false)
				{
					this.showErrorToast(Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_PARTIAL') || '');
				}
				else
				{
					this.reportRestoreOutcome(applied, false, 'delete');
				}
				this.resetSelection();
			}
			catch (error)
			{
				this.showBulkError(error);
			}
			finally
			{
				this.bulkBusy = false;
				await this.refreshAfterBulk(affected, applied);
			}
		},
		emitBulkRestored(): void
		{
			EventEmitter.emit(NoteEvent.DOCUMENTS_BULK_RESTORED, new BaseEvent({
				data: { restoredCollections: [] },
			}));
		},
		reportRestoreOutcome(outcome: ?Object, orphanPending: boolean, action: 'restore' | 'delete' = 'restore'): void
		{
			if (outcome?.limitExceeded)
			{
				this.showErrorToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');

				return;
			}

			const processed = Number(outcome?.processedCount) || 0;
			const skipped = Number(outcome?.skippedCount) || 0;
			const noAccess = Number(outcome?.skippedByAccessCount) || 0;
			const orphan = Number(outcome?.skippedOrphanCount) || 0;

			if (processed === 0)
			{
				// A pending-orphan restore isn't a failure: nothing landed yet because the user
				// still has to pick a target — keep the explanatory line instead of "no access".
				if (orphanPending && orphan > 0)
				{
					this.showSuccessToast(Loc.getMessage('NOTE_RECYCLEBIN_BULK_ORPHAN_PENDING') || '');
				}
				else if (skipped > 0 && noAccess === skipped)
				{
					this.showErrorToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL') || '');
				}
				else
				{
					this.showSuccessToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NOTHING') || '');
				}

				return;
			}

			this.showSuccessToast(this.outcomeLine(action, processed, skipped, Number(outcome?.baseCount) || 0));

			// Orphan tail is a self-contained sentence shown as its own toast, never glued onto
			// the result line. Currently unreachable — all callers pass orphanPending=false.
			if (orphanPending && orphan > 0)
			{
				this.showSuccessToast(Loc.getMessage('NOTE_RECYCLEBIN_BULK_ORPHAN_PENDING') || '');
			}
		},
		// One whole phrase per shape of the result: articles alone, bases alone, or both, each with
		// or without a skipped tail. A base is one unit of processedCount, but it is not an article.
		outcomeLine(action: 'restore' | 'delete', processed: number, skipped: number, baseCount: number): string
		{
			const bases = Math.min(baseCount, processed);
			const articles = processed - bases;
			const restore = action !== 'delete';

			if (bases === 0)
			{
				if (skipped === 0)
				{
					const key = restore
						? 'NOTE_DOCUMENT_LIST_BULK_DONE_RESTORE'
						: 'NOTE_RECYCLEBIN_BULK_DONE_DELETE'
					;

					return Loc.getMessagePlural(key, processed, { '#COUNT#': processed });
				}

				const key = restore
					? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_RESTORE'
					: 'NOTE_RECYCLEBIN_BULK_PARTIAL_DELETE'
				;

				return Loc.getMessagePlural(key, processed, { '#DONE#': processed, '#SKIPPED#': skipped });
			}

			if (articles === 0)
			{
				if (skipped === 0)
				{
					const key = restore
						? 'NOTE_RECYCLEBIN_BULK_DONE_RESTORE_BASES'
						: 'NOTE_RECYCLEBIN_BULK_DONE_DELETE_BASES'
					;

					return Loc.getMessagePlural(key, bases, { '#COUNT#': bases });
				}

				const key = restore
					? 'NOTE_RECYCLEBIN_BULK_PARTIAL_RESTORE_BASES'
					: 'NOTE_RECYCLEBIN_BULK_PARTIAL_DELETE_BASES'
				;

				return Loc.getMessagePlural(key, bases, { '#DONE#': bases, '#SKIPPED#': skipped });
			}

			const replacements = { '#BASES#': bases, '#ARTICLES#': articles, '#SKIPPED#': skipped };
			if (skipped === 0)
			{
				const key = restore
					? 'NOTE_RECYCLEBIN_BULK_DONE_RESTORE_MIXED'
					: 'NOTE_RECYCLEBIN_BULK_DONE_DELETE_MIXED'
				;

				return Loc.getMessage(key, replacements) || '';
			}

			const key = restore
				? 'NOTE_RECYCLEBIN_BULK_PARTIAL_RESTORE_MIXED'
				: 'NOTE_RECYCLEBIN_BULK_PARTIAL_DELETE_MIXED'
			;

			return Loc.getMessage(key, replacements) || '';
		},
		showBulkError(error: mixed): void
		{
			const code = String(error?.code || '');
			if (code === 'NOTE_BULK_LIMIT_EXCEEDED')
			{
				this.showErrorToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');

				return;
			}

			this.showErrorToast(error?.message || (Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || ''));
		},
		async onRestoreAll(): Promise<void>
		{
			if (this.restoringAll)
			{
				return;
			}

			let stats;
			try
			{
				stats = await this.service.getStats();
			}
			catch (error)
			{
				this.showErrorToast(error?.message || '');
				return;
			}

			if (stats.total <= 0)
			{
				return;
			}

			let orphanTargetCollectionId = null;

			if (stats.orphanCount > 0)
			{
				const popupResult = await openBulkRestorePopup({
					total: stats.total,
					orphanCount: stats.orphanCount,
					canCreateCollection: this.canCreateCollection,
					onCreateCollection: (name) => this.createCollectionForRestore(name),
				});
				if (!popupResult.confirmed)
				{
					return;
				}

				orphanTargetCollectionId = popupResult.orphanTargetCollectionId;
			}
			else
			{
				const confirmed = await this.confirm({
					title: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || '',
					message: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_RESTORE_ALL') || '',
					okText: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || '',
				});
				if (!confirmed)
				{
					return;
				}
			}

			this.restoringAll = true;

			try
			{
				const {
					restoredCount,
					skippedOrphan,
					failedCollections,
				} = await this.service.restoreAll({ orphanTargetCollectionId });
				this.reportFailedCollections(failedCollections);
				if (restoredCount > 0)
				{
					EventEmitter.emit(NoteEvent.DOCUMENTS_BULK_RESTORED, new BaseEvent({
						data: { restoredCollections: [] },
					}));
				}
				await this.loadSections();
				const message = (
					skippedOrphan > 0
						? (Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL_SUCCESS_WITH_SKIPPED') || '')
						: (Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL_SUCCESS') || '')
				)
					.replace('#COUNT#', String(restoredCount))
					.replace('#SKIPPED#', String(skippedOrphan))
				;
				this.showSuccessToast(message);
			}
			catch (error)
			{
				this.showErrorToast(error?.message || '');
			}
			finally
			{
				this.restoringAll = false;
			}
		},
		async onEmptyTrash(): Promise<void>
		{
			if (this.emptyingTrash)
			{
				return;
			}

			const confirmed = await this.confirm({
				title: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_ACTION_TITLE') || '',
				message: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_EMPTY') || '',
				okText: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_ACTION_CONFIRM') || '',
				danger: true,
			});
			if (!confirmed)
			{
				return;
			}

			this.emptyingTrash = true;

			try
			{
				const { deletedCount, completed } = await this.service.empty();
				await this.loadSections();
				// A big bin does not fit into one request: what is left stays in the list, so the
				// message says the bin is not empty yet instead of claiming it is.
				const phrase = completed
					? 'NOTE_RECYCLEBIN_PAGE_EMPTY_SUCCESS'
					: 'NOTE_RECYCLEBIN_PAGE_EMPTY_PARTIAL';
				const message = (Loc.getMessage(phrase) || '')
					.replace('#COUNT#', String(deletedCount))
				;
				this.showSuccessToast(message);
			}
			catch (error)
			{
				this.showErrorToast(error?.message || '');
			}
			finally
			{
				this.emptyingTrash = false;
			}
		},
		onOpen(item): void
		{
			this.$emit('open', { documentId: item.documentId });
		},
		onOpenCollection({ collectionId }): void
		{
			if (!collectionId)
			{
				return;
			}
			this.$router.push({ name: 'workspace', params: { id: collectionId } });
		},
		async onShellMore(target: ?HTMLElement): Promise<void>
		{
			if (!await openMenuSheet(this.headerMenuItems))
			{
				this.openMoreMenu({ currentTarget: target ?? this.$el });
			}
		},
		openMoreMenu(event: MouseEvent): void
		{
			const target = event?.currentTarget;
			if (!this.actionMenuService || !(target instanceof HTMLElement))
			{
				return;
			}

			const items = this.headerMenuItems;
			if (items.length === 0)
			{
				return;
			}

			this.actionMenuService.open(items, target, {
				key: 'recyclebin-header',
				popupClass: 'note-action-menu',
				onClose: () => {
					this.moreMenuOpen = false;
				},
			});

			// The same press can just as well have closed an open menu, so the flag is taken from
			// the menu that is there now, not from the intent of the click.
			this.moreMenuOpen = this.actionMenuService.isOpen();
		},
		// Answers `null` when the reader backs out, and `{ withNested }` when they go on. The flag is
		// the answer to the checkbox - where it is not offered, it comes back as it went in.
		// The checkbox of the confirmation: whether what lies inside the picked documents goes with
		// them. The pick itself stays exactly what was ticked - this is the one place where the
		// branch is decided, and it is the reader who decides it.
		renderNestedToggle(initial: boolean, onChange: (value: boolean) => void): HTMLElement
		{
			const input = document.createElement('input');
			input.type = 'checkbox';
			input.className = 'ui-checkbox__input';
			input.checked = initial;

			const box = Tag.render`
				<span class="ui-checkbox__box" aria-hidden="true">
					<span class="ui-checkbox__icon"><span class="ui-icon-set --check-m"></span></span>
				</span>
			`;
			const text = Tag.render`<span class="ui-checkbox__label-text"></span>`;
			text.textContent = Loc.getMessage('NOTE_RECYCLEBIN_BULK_WITH_NESTED') || '';

			const label = Tag.render`<label class="ui-checkbox --size-md note-recyclebin-confirm-toggle"></label>`;
			label.classList.toggle('--checked', initial);
			label.append(input, box, text);
			Event.bind(input, 'change', () => {
				label.classList.toggle('--checked', input.checked);
				onChange(input.checked);
			});

			return label;
		},
		// Does the pick hold anything that has documents inside it? Only then is there a question
		// to ask: a handful of leaves is done the same way whatever the answer would be.
		selectionHasBranch(): boolean
		{
			return this.selection.list.some((entry) => entry.hasChildren === true);
		},
		// What the operation is told about. With the nested ones going along, a card picked inside
		// another picked branch is already done by that branch - naming it twice makes the server
		// do the same work twice and report the second pass back as skipped.
		selectionRootIds(withNested: boolean): number[]
		{
			const list = this.selection.list;
			if (!withNested)
			{
				return list.map((entry) => Number(entry.id));
			}

			return this.tree.pickOutermost(list).map((entry) => Number(entry.id));
		},
		// In the app the question is the native sheet the tree asks with: "back" closes it as a refusal.
		async confirm({ title, message, okText, danger = false, nested = null }: {
			title: string,
			message: string,
			okText: string,
			danger?: boolean,
			nested?: ?{ initial: boolean },
		}): Promise<?Object>
		{
			this.confirmSheetOpen = true;
			const answer = await openConfirmSheet({
				title,
				message,
				confirmLabel: okText,
				destructive: danger,
				toggle: nested === null ? null : {
					label: Loc.getMessage('NOTE_RECYCLEBIN_BULK_WITH_NESTED') || '',
					value: nested.initial === true,
				},
			}).finally(() => {
				this.confirmSheetOpen = false;
			});
			if (answer !== null)
			{
				return answer.confirmed ? { withNested: nested !== null && answer.value } : null;
			}

			return new Promise((resolve) => {
				let isResolved = false;
				const finish = (value) => {
					if (isResolved)
					{
						return;
					}

					isResolved = true;
					resolve(value);
				};

				let withNested = nested !== null && nested.initial === true;
				const content = Tag.render`
					<div class="note-recyclebin-confirm-content">
						${String(message || '')}
					</div>
				`;
				if (nested !== null)
				{
					content.append(this.renderNestedToggle(withNested, (next) => {
						withNested = next;
					}));
				}
				// Destructive actions mirror the single-delete dialog: no red button, inverted
				// order (prominent Cancel on the left, understated action on the right).
				const okButton = new Button({
					text: String(okText || ''),
					dataset: { testid: 'note-dialog-confirm' },
					size: ButtonSize.LARGE,
					style: danger ? AirButtonStyle.PLAIN : AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						finish({ withNested });
						dialog.hide();
					},
				});
				const cancelButton = new Button({
					text: Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_CANCEL') || '',
					dataset: { testid: 'note-dialog-cancel' },
					size: ButtonSize.LARGE,
					style: danger ? AirButtonStyle.FILLED : AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => {
						finish(null);
						dialog.hide();
					},
				});
				const dialog = new Dialog({
					title: String(title || ''),
					content,
					hasOverlay: true,
					overlay: true,
					width: 420,
					centerButtons: danger ? [cancelButton, okButton] : [okButton, cancelButton],
					events: {
						onHide: () => {
							if (this.confirmDialog === dialog)
							{
								this.confirmDialog = null;
							}
							finish(null);
						},
					},
				});

				NoteThemeContext.themeDialog(dialog, content);
				this.confirmDialog?.hide();
				this.confirmDialog = dialog;
				dialog.show();
			});
		},
		showSuccessToast(text: string): void
		{
			if (!Type.isStringFilled(text))
			{
				return;
			}

			notify({ content: text, position: 'top-right' });
		},
		showErrorToast(text: string): void
		{
			const message = Type.isStringFilled(text)
				? text
				: (Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '')
			;
			if (!Type.isStringFilled(message))
			{
				return;
			}

			notifyError({ content: message, position: 'top-right' });
		},
	},
	// language=Vue
	template: `
		<div class="note-recyclebin-page">
			<teleport to="#note-page-header-slot">
				<div class="note-page-document-header">
					<div class="note-page-document-titles">
						<div class="note-page-breadcrumb">
							<button
								type="button"
								class="note-page-breadcrumb-link"
								@click="goRoot"
							>{{ breadcrumbRoot }}</button>
						</div>
					</div>
					<div class="note-page-document-header-right">
						<div class="note-page-document-actions">
							<button
								v-if="hasItems"
								type="button"
								class="note-page-document-action-icon"
								:title="moreMenuLabel"
								:aria-label="moreMenuLabel"
								data-testid="note-trash-more"
								aria-haspopup="menu"
								:aria-expanded="moreMenuOpen ? 'true' : 'false'"
								@click="openMoreMenu"
							>
								<div class="ui-icon-set --more-l"></div>
							</button>
						</div>
					</div>
				</div>
			</teleport>
			<div class="note-recyclebin-page__body">
				<!-- Renders the point the bulk actions panel follows: in place of the heading at rest, pinned
				     over the page header once the list is scrolled. Must stand right before the heading. -->
				<AirBulkActionsPanel
					section="recycle"
					:selected-count="selectedCount"
					:collection-count="selectedCollectionCount"
					:all-selected="allSelectedShown"
					:is-mobile="isMobile"
					@action="onBulkAction"
					@select-all="onSelectAll"
					@clear="onBulkClear"
				/>
				<div
					class="note-recyclebin-page-heading"
					:class="{ 'note-recyclebin-page-heading--covered': bulkPanelShown }"
				>
					<div class="note-recyclebin-page-title-row">
						<!-- The glyph of the section, the same one and in the same colour as the row of the
								 sidebar the reader came from: the heading reads as its continuation. -->
						<BIcon
							class="note-recyclebin-page-title-icon"
							name="o-trashcan"
							:size="26"
							color="var(--ui-color-accent-main-primary)"
						/>
						<!-- The "?" of the design system: ui.hint draws the icon itself. It stands inside the
								 heading, in its line, so the line aligns it - see the styles. No data-hint-center -
								 that mode centres the arrow inside the popup, which suits a wide anchor like a line
								 of text; on an icon that size it left the arrow pointing beside the heading. -->
						<!-- The name of the heading is its own: the "?" lies inside the line, and without this
								 the heading would be read out together with the whole sentence of the hint. -->
						<!-- The glyph carries the sentence of the hint as its own name, and a name is allowed
								 only on an element that has a role to be named - hence role="img": an icon whose
								 meaning is that text. -->
						<h2 class="note-recyclebin-page-title" :aria-label="titleText">{{ titleText }}<span
							v-if="subtitleText"
							class="note-recyclebin-page-title-hint"
							:data-hint="subtitleText"
							data-hint-size="l"
							role="img"
							:aria-label="subtitleText"
						></span></h2>
					</div>
				</div>
				<DocumentList
					v-if="!hasError && (loading || hasItems)"
					ref="documentList"
					mode="detailed"
					show-emoji
					:sections="sections"
					:has-more-sections="hasMoreSections"
					:sections-loading="sectionsLoading"
					:sections-load-failed="sectionsLoadFailed"
					:tree="tree"
					:loading="loading"
					:selection-enabled="selection.mode"
					:selectable="showSelectButton"
					:is-mobile="isMobile"
					:selected-ids="selection.entries"
					:section-selectable="showSelectButton"
					:section-state="sectionSelectionState"
					:covered-collection-ids="coveredCollectionIds"
					@open="onOpen"
					@open-collection="onOpenCollection"
					@load-more-sections="loadMoreSections"
					@retry-load-more-sections="retryLoadMoreSections"
					@select="onSelect"
					@section-select="onSectionSelect"
				/>
				<div
					v-else-if="!hasError"
					class="note-recyclebin-page-empty-hint"
				>
					{{ emptyHint }}
				</div>
			</div>
		</div>
	`,
};

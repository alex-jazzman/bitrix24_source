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
} from 'note.ui.document-list';
import { ActionMenuService, openConfirmSheet, openMenuSheet } from 'note.ui.action-menu';
import { createPageShellHeader, NoteNativeSheet } from 'note.ui.mobile-bridge';
import { NoteEvent } from 'note.sidebar';
import { notify, notifyError } from 'note.ui.notify';
import { ArchiveService } from './services/archive-service';

const PAGE_SIZE = 50;

// How long a burst of server events is collected before the page re-reads the list once.
const REMOTE_RELOAD_DELAY_MS = 400;

// A bulk operation touching more branches than this re-reads the page instead of asking for a
// level per branch: the fan-out grows with the selection, the re-read does not.
const MAX_LEVEL_REFRESH_FAN_OUT = 8;

// Pushes that move something in or out of the archive. The payload is not applied as data - it is
// a reason to re-read, otherwise the counter of a collapsed section lies silently. A base of its
// own enters or leaves as a whole section - including the way back out of the recycle bin, which
// returns an archived base here - and that asks for the same answer.
const ARCHIVE_PULL_COMMANDS = new Set([
	'documentArchive',
	'documentRestore',
	'documentDelete',
	'collectionArchive',
	'collectionRestore',
	'collectionDelete',
	'collectionRestoreFromBin',
	'collectionHardDelete',
]);

export const NoteArchivePageComponent = {
	name: 'NoteArchivePage',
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
			// Key of the base the last page of sections stopped at - the bases are read a page at a
			// time, exactly like the content inside a section.
			sectionCursor: null,
			sectionsLoading: false,
			// The last page of sections came back with a failure: automatic paging stops until the
			// reader asks again, or every re-render walks the page into the same failing request.
			sectionsLoadFailed: false,
			tree,
			loading: false,
			restoringAll: false,
			deletingAll: false,
			hasError: false,
			requestId: 0,
			selection: createSelection(),
			// "Select all" latch: routes bulk restore/delete to the over-section endpoints
			// (restoreAll/deleteAll). Any manual toggle drops it.
			allSelected: false,
			// The set began as "select all" and was trimmed by hand since. It goes by the ticked cards
			// alone: the cards left unticked inside a ticked branch must not come back through it.
			pickedFromAll: false,
			bulkBusy: false,
			// The base being taken out of the archive - its action waits for the answer.
		};
	},
	computed: {
		Outline: (): typeof Outline => Outline,
		isMobile(): boolean
		{
			return Boolean(this.sidebarState?.isMobile);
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
		showSelectButton(): boolean
		{
			return !this.hasError && this.hasItems;
		},
		// Top-level nodes of every section that is loaded - the units of selection and of the
		// "select all" latch. What lies deeper inside a branch the server unfolds itself.
		loadedRoots(): Array
		{
			return this.sections.flatMap(
				(section) => this.tree.children({ collectionId: section.collectionId, documentId: null }),
			);
		},
		// Every card on screen, the open levels inside the branches included - what "select all"
		// ticks, and what a card paged in or opened under it joins while the latch is up.
		visibleNodes(): Array
		{
			return collectVisibleNodes(this.tree, this.loadedRoots);
		},
		hasUnloadedPages(): boolean
		{
			return this.sections.some(
				(section) => Boolean(this.tree.level(section.collectionId, null).cursor),
			);
		},
		// What the panel reads as "all selected": the press of the button, or a pick by hand that
		// leaves nothing out - every section loaded, every branch open and read to the end, and every
		// card of it ticked.
		allSelectedShown(): boolean
		{
			if (this.allSelected)
			{
				return true;
			}

			return !this.hasMoreSections
				&& !this.hasUnloadedPages
				&& this.visibleNodes.length > 0
				&& isWhollyShown(this.tree, this.loadedRoots)
				&& this.visibleNodes.every((node) => this.selection.has(node));
		},
		titleText(): string
		{
			return Loc.getMessage('NOTE_ARCHIVE_PAGE_TITLE') || '';
		},
		breadcrumbRoot(): string
		{
			return Loc.getMessage('NOTE_ARCHIVE_BREADCRUMB_ROOT') || '';
		},
		subtitleText(): string
		{
			return Loc.getMessage('NOTE_ARCHIVE_PAGE_SUBTITLE') || '';
		},
		emptyHint(): string
		{
			return Loc.getMessage('NOTE_ARCHIVE_PAGE_EMPTY_HINT') || '';
		},
		moreMenuLabel(): string
		{
			return Loc.getMessage('NOTE_ARCHIVE_PAGE_MORE_LABEL') || '';
		},
		canRestoreAny(): boolean
		{
			return this.loadedRoots.some((node) => node.canRestore);
		},
		hasItems(): boolean
		{
			return this.sections.length > 0;
		},
		headerMenuItems(): Array
		{
			const items = [];

			items.push({
				text: Loc.getMessage('NOTE_ARCHIVE_PAGE_RESTORE_ALL') || '',
				iconModifier: 'o-undo',
				testId: 'note-archive-menu-restore-all',
				disabled: !this.canRestoreAny || this.restoringAll || this.loading,
				onClick: () => { void this.onRestoreAll(); },
			});

			items.push({
				text: Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL') || '',
				iconModifier: 'o-trashcan',
				testId: 'note-archive-menu-delete-all',
				danger: true,
				disabled: !this.hasItems || this.deletingAll || this.restoringAll || this.loading,
				onClick: () => { void this.onDeleteAll(); },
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
		// "Select all" names the whole archive, so a card that comes into view after the press - the
		// next page of a section, a section of its own, a branch opened - arrives ticked like the rest.
		visibleNodes(nodes: Array): void
		{
			if (!this.allSelected || !this.selection.mode)
			{
				return;
			}

			for (const node of nodes)
			{
				if (!this.selection.has(node))
				{
					this.selection.add(this.selectionUnit(node));
				}
			}
		},
	},
	created()
	{
		this.service = new ArchiveService();
		this.actionMenuService = markRaw(new ActionMenuService({ popupClass: 'note-action-menu' }));
		this.pullUnsubscribe = null;
		this.remoteReloadTimer = null;
		void this.loadSections();
		this.subscribeToServerEvents();
		this.shellHeader = createPageShellHeader('archive');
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
			this.$router.push({ name: 'archive' });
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
		// The next page of bases, appended to what is on screen: the order is alphabetical and the
		// cursor continues it, so nothing is re-sorted here.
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

			if (!ARCHIVE_PULL_COMMANDS.has(command))
			{
				return;
			}

			// Only the touched base is dropped: an alien change in another base must not collapse
			// an open tree here.
			this.tree.reset(Number(params.collectionId) || null);
			this.scheduleRemoteReload();
		},
		// One operation elsewhere arrives as a burst of pushes - one per base, and often one per
		// document on top. They mean the same thing, so they cost one re-read between them.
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
			// The pair (base, document) says which branch the pick belongs to.
			const entry = { id: Number(id) || 0, collectionId, documentId, hasChildren };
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

			// A set touched card by card is the set of the named cards, however much of the list it
			// covers: the latch would send the action to the over-section endpoints and take the nested
			// documents nobody ticked along with it. Whether the panel reads "all selected" is
			// allSelectedShown's answer.
			this.allSelected = false;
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
			this.selection.set(this.visibleNodes.map((node) => this.selectionUnit(node)));
		},
		// hasChildren travels with the pick: the confirmation reads it to decide whether to offer the
		// branch at all, and a record without it would look like a leaf.
		selectionUnit(node: Object): Object
		{
			return {
				id: Number(node.id) || 0,
				collectionId: node.collectionId,
				documentId: node.documentId,
				hasChildren: node.hasChildren === true,
			};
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
			else if (type === 'delete')
			{
				void this.runDelete();
			}
		},
		async runRestore(): Promise<void>
		{
			// "Select all" reuses the over-section restore (covers unloaded documents).
			if (this.allSelected)
			{
				await this.onRestoreAll();
				this.resetSelection();

				return;
			}

			if (this.selection.count === 0)
			{
				return;
			}

			// A pick of leaves has no question to answer, and the restore stays one click. Neither has
			// a "select all" trimmed by hand: it goes by the ticked cards, which is the answer already.
			let withNested = false;
			if (this.selectionHasBranch() && !this.pickedFromAll)
			{
				const answer = await this.openBulkConfirm({
					title: Loc.getMessage('NOTE_ARCHIVE_BULK_RESTORE_TITLE') || '',
					okText: Loc.getMessage('NOTE_ARCHIVE_BULK_RESTORE_ACTION') || '',
					countKey: 'NOTE_DOCUMENT_LIST_BULK_RESTORE_COUNT',
					count: this.selection.count,
					nested: { initial: true },
				});
				if (!answer)
				{
					return;
				}

				withNested = answer.withNested === true;
			}

			const ids = this.selectionRootIds(withNested);
			if (ids.length === 0)
			{
				return;
			}

			await this.runBulk(() => this.service.restoreMany(ids, withNested), { restored: true });
		},
		async runDelete(): Promise<void>
		{
			if (this.allSelected)
			{
				await this.onDeleteAll();
				this.resetSelection();

				return;
			}

			if (this.selection.count === 0)
			{
				return;
			}

			const confirmed = await this.confirmBulkDelete(this.selection.count);
			if (!confirmed)
			{
				return;
			}

			const withNested = confirmed.withNested === true;
			const ids = this.selectionRootIds(withNested);
			if (ids.length === 0)
			{
				return;
			}

			await this.runBulk(() => this.service.deleteMany(ids, withNested), { restored: false });
		},
		confirmBulkDelete(count: number): Promise<?Object>
		{
			// The checkbox appears only when something is actually nested inside the pick; otherwise
			// the deletion takes exactly the documents that were ticked. It starts off, as it does in
			// the workspace: a deletion reaches no further than what was ticked unless asked to.
			return this.openBulkConfirm({
				title: Loc.getMessage('NOTE_ARCHIVE_BULK_DELETE_TITLE') || '',
				okText: Loc.getMessage('NOTE_ARCHIVE_BULK_DELETE_ACTION') || '',
				countKey: 'NOTE_DOCUMENT_LIST_BULK_DELETE_COUNT',
				count,
				nested: this.selectionHasBranch() && !this.pickedFromAll ? { initial: false } : null,
			});
		},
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
			text.textContent = Loc.getMessage('NOTE_ARCHIVE_BULK_WITH_NESTED') || '';

			const label = Tag.render`<label class="ui-checkbox --size-md note-archive-bulk-confirm-toggle"></label>`;
			label.classList.toggle('--checked', initial);
			label.append(input, box, text);
			Event.bind(input, 'change', () => {
				label.classList.toggle('--checked', input.checked);
				onChange(input.checked);
			});

			return label;
		},
		// Does the pick hold anything that has documents inside it? Only then is there a question to
		// ask: a handful of leaves is done the same way whatever the answer would be.
		selectionHasBranch(): boolean
		{
			return this.selection.list.some((entry) => entry.hasChildren === true);
		},
		// What the operation is told about. With the nested ones going along, a card picked inside
		// another picked branch is already done by that branch - naming it twice makes the server do
		// the same work twice and report the second pass back as skipped.
		selectionRootIds(withNested: boolean): number[]
		{
			const list = this.selection.list;
			if (!withNested)
			{
				return list.map((entry) => Number(entry.id));
			}

			return this.tree.pickOutermost(list).map((entry) => Number(entry.id));
		},
		async runBulk(operation: () => Promise<Object>, { restored }: { restored: boolean }): Promise<void>
		{
			// Read before the operation runs: the selection is dropped the moment it succeeds, and
			// these entries are what says which levels of the page went stale.
			const affected = this.selection.list;
			this.bulkBusy = true;
			// The whole answer of the operation, as refreshAfterBulk has to read it. Stays null when
			// the operation never got one - and then the levels are re-read instead.
			let applied = null;
			try
			{
				const outcome = await operation();
				applied = outcome;
				this.reportOutcome(outcome, restored ? 'restore' : 'delete');
				if (restored && Number(outcome?.processedCount) > 0)
				{
					this.emitBulkRestored();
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
			}

			// Re-read on both success and failure so the list reflects the server's authoritative
			// state - but only the part of it the operation could have changed.
			await this.refreshAfterBulk(affected, applied);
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
		// The documents are out of the archive and the page knows exactly which: they leave their
		// levels, and the counters of their bases go down with them. Not a single request.
		applyRemoval(entries: Array<Object>): void
		{
			const removed = new Map();
			for (const entry of entries)
			{
				const collectionId = entry.collectionId ?? null;
				// The header counts what lies at the top of a section, so a document taken out of the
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
					const gone = removed.get(section.collectionId ?? 'none') || 0;

					return gone === 0
						? section
						: { ...section, count: Math.max(0, (Number(section.count) || 0) - gone) };
				})
				// A base whose last document left the archive leaves the list with it.
				.filter((section) => (Number(section.count) || 0) > 0)
			;
		},
		// What an operation of this page leaves stale: the levels the documents sat in, and the list
		// of sections with its counters. That is two requests, and the branches the reader opened
		// stay open - re-reading the page whole would close all of them and ask for one level per
		// base.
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
				// The documents left the archive (or the list altogether): what was loaded under them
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
		emitBulkRestored(): void
		{
			EventEmitter.emit(NoteEvent.DOCUMENTS_BULK_RESTORED, new BaseEvent({
				data: { restoredCollections: [] },
			}));
		},
		reportOutcome(outcome: Object, action: 'restore' | 'delete'): void
		{
			if (outcome?.limitExceeded)
			{
				this.showErrorToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');

				return;
			}

			const processed = Number(outcome?.processedCount) || 0;
			const skipped = Number(outcome?.skippedCount) || 0;
			const noAccess = Number(outcome?.skippedByAccessCount) || 0;

			if (processed === 0)
			{
				if (skipped > 0 && noAccess === skipped)
				{
					this.showErrorToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL') || '');
				}
				else
				{
					this.showSuccessToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NOTHING') || '');
				}

				return;
			}

			if (skipped === 0)
			{
				const key = action === 'restore' ? 'NOTE_DOCUMENT_LIST_BULK_DONE_RESTORE' : 'NOTE_DOCUMENT_LIST_BULK_DONE_DELETE';
				this.showSuccessToast(Loc.getMessagePlural(key, processed, { '#COUNT#': processed }));

				return;
			}

			// Partial success: a single whole phrase pluralised on the processed count.
			const partialKey = action === 'restore' ? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_RESTORE' : 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_DELETE';
			this.showSuccessToast(Loc.getMessagePlural(partialKey, processed, { '#DONE#': processed, '#SKIPPED#': skipped }));
		},
		showBulkError(error: mixed): void
		{
			const code = String(error?.code || '');
			if (code === 'NOTE_BULK_LIMIT_EXCEEDED')
			{
				this.showErrorToast(Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');

				return;
			}

			this.showErrorToast(error?.message || (Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_ERROR') || ''));
		},
		// Answers `null` when the reader backs out, and `{ withNested }` when they go on - the flag
		// comes back as it went in wherever the checkbox is not offered.
		openBulkConfirm({ title, okText, countKey, count, nested = null }): Promise<?Object>
		{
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

				const formatCount = (n) => (Loc.getMessagePlural(countKey, n, { '#COUNT#': n }) || '');
				const pickedCount = Number(count) || 0;

				const textNode = Tag.render`<div class="note-archive-bulk-confirm-text"></div>`;
				textNode.textContent = formatCount(pickedCount);

				const limitNode = Tag.render`<div class="note-archive-bulk-confirm-limit"></div>`;
				limitNode.style.display = 'none';
				limitNode.textContent = Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '';

				const content = Tag.render`
					<div class="note-archive-bulk-confirm-content">
						${textNode}
					</div>
				`;
				let withNested = nested !== null && nested.initial === true;
				let toggleNode = null;
				let countRequestId = 0;
				let okButton = null;

				// How many documents the action really takes with the answer as it stands. The line
				// above the checkbox has to follow it: "1 document" over a ticked "with the nested ones"
				// is a promise the action does not keep.
				const refreshCount = () => {
					const requestId = ++countRequestId;
					okButton?.setWaiting(true);
					this.service.resolveBulkSelection(this.selectionRootIds(withNested), withNested)
						.then((resolution) => {
							if (requestId !== countRequestId)
							{
								return;
							}

							okButton?.setWaiting(false);
							const limitExceeded = resolution?.limitExceeded === true;
							limitNode.style.display = limitExceeded ? '' : 'none';
							textNode.style.display = limitExceeded ? 'none' : '';
							textNode.textContent = formatCount(Number(resolution?.affectedCount) || 0);
							okButton?.setDisabled(limitExceeded);
						})
						.catch(() => {
							if (requestId === countRequestId)
							{
								okButton?.setWaiting(false);
							}
						})
					;
				};

				if (nested !== null)
				{
					toggleNode = this.renderNestedToggle(withNested, (next) => {
						withNested = next;
						refreshCount();
					});
					// Hidden until the dry-run below says the nested ones reach past what was ticked:
					// a checkbox that changes nothing is one more thing to puzzle over.
					toggleNode.style.display = 'none';
					content.append(toggleNode);
				}
				content.append(limitNode);

				// Matches the single-delete dialog: no red button, inverted order
				// (prominent Cancel on the left, understated Delete on the right).
				okButton = new Button({
					text: String(okText || ''),
					dataset: { testid: 'note-dialog-confirm' },
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => {
						finish({ withNested });
						dialog.hide();
					},
				});

				const cancelButton = new Button({
					text: Loc.getMessage('NOTE_ARCHIVE_BULK_CANCEL') || '',
					dataset: { testid: 'note-dialog-cancel' },
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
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
					centerButtons: [cancelButton, okButton],
					events: {
						onHide: () => {
							finish(null);
						},
					},
				});

				NoteThemeContext.themeDialog(dialog, content);
				dialog.show();

				// One dry-run on open: does "with the nested ones" reach past the documents that were
				// ticked? Only then is the checkbox worth showing, and only then does the count line
				// have to be corrected - the answer arrives before the dialog can be answered.
				if (toggleNode !== null)
				{
					const probeId = ++countRequestId;
					okButton.setWaiting(true);
					this.service.resolveBulkSelection(this.selectionRootIds(true), true)
						.then((resolution) => {
							if (probeId !== countRequestId)
							{
								return;
							}

							okButton.setWaiting(false);
							const expanded = Number(resolution?.affectedCount) || 0;
							toggleNode.style.display = expanded > pickedCount ? '' : 'none';
							if (withNested)
							{
								const limitExceeded = resolution?.limitExceeded === true;
								limitNode.style.display = limitExceeded ? '' : 'none';
								textNode.style.display = limitExceeded ? 'none' : '';
								textNode.textContent = formatCount(expanded);
								okButton.setDisabled(limitExceeded);
							}
						})
						.catch(() => {
							if (probeId !== countRequestId)
							{
								return;
							}

							okButton.setWaiting(false);
							// The question stays askable when the dry-run fails: the checkbox is the only
							// way to say "just these documents".
							toggleNode.style.display = '';
						})
					;
				}
			});
		},
		async onRestoreAll(): Promise<void>
		{
			if (this.restoringAll || !this.canRestoreAny)
			{
				return;
			}

			this.restoringAll = true;

			try
			{
				const { restoredCount, restoredCollections } = await this.service.restoreAll();
				if (restoredCount > 0)
				{
					EventEmitter.emit(NoteEvent.DOCUMENTS_BULK_RESTORED, new BaseEvent({
						data: {
							restoredCollections: Array.isArray(restoredCollections) ? restoredCollections : [],
						},
					}));
				}
				await this.loadSections();
				const message = (Loc.getMessage('NOTE_ARCHIVE_PAGE_RESTORE_ALL_SUCCESS') || '')
					.replace('#COUNT#', String(restoredCount))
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
		async onDeleteAll(): Promise<void>
		{
			if (this.deletingAll || this.restoringAll || !this.hasItems)
			{
				return;
			}

			const confirmed = await this.confirm({
				title: Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_CONFIRM_TITLE') || '',
				message: Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_CONFIRM_MESSAGE') || '',
				okText: Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_ACTION') || '',
				danger: true,
			});
			if (!confirmed)
			{
				return;
			}

			this.deletingAll = true;

			try
			{
				const { deletedCount } = await this.service.deleteAll();
				await this.loadSections();
				if (deletedCount > 0)
				{
					const message = (Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_SUCCESS') || '')
						.replace('#COUNT#', String(deletedCount))
					;
					this.showSuccessToast(message);
				}
				else
				{
					this.showSuccessToast(Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_NOTHING') || '');
				}
			}
			catch (error)
			{
				this.showErrorToast(error?.message || '');
			}
			finally
			{
				this.deletingAll = false;
			}
		},
		// In the app the question is the native sheet the tree asks with: "back" closes it as a refusal.
		async confirm({ title, message, okText, danger = false }: {
			title: string,
			message: string,
			okText: string,
			danger?: boolean,
		}): Promise<boolean>
		{
			this.confirmSheetOpen = true;
			const answer = await openConfirmSheet({
				title,
				message,
				confirmLabel: okText,
				destructive: danger,
			}).finally(() => {
				this.confirmSheetOpen = false;
			});
			if (answer !== null)
			{
				return answer.confirmed;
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

				const content = Tag.render`
					<div class="note-archive-confirm-content">
						${String(message || '')}
					</div>
				`;
				const dialog = new Dialog({
					title: String(title || ''),
					content,
					hasOverlay: true,
					overlay: true,
					width: 420,
					centerButtons: [
						new Button({
							text: Loc.getMessage('NOTE_ARCHIVE_PAGE_CONFIRM_CANCEL') || '',
							dataset: { testid: 'note-dialog-cancel' },
							size: ButtonSize.LARGE,
							style: AirButtonStyle.FILLED,
							useAirDesign: true,
							onclick: () => {
								finish(false);
								dialog.hide();
							},
						}),
						new Button({
							text: String(okText || ''),
							dataset: { testid: 'note-dialog-confirm' },
							size: ButtonSize.LARGE,
							style: AirButtonStyle.PLAIN,
							useAirDesign: true,
							onclick: () => {
								finish(true);
								dialog.hide();
							},
						}),
					],
					events: {
						onHide: () => {
							if (this.confirmDialog === dialog)
							{
								this.confirmDialog = null;
							}
							finish(false);
						},
					},
				});

				NoteThemeContext.themeDialog(dialog, content);
				this.confirmDialog?.hide();
				this.confirmDialog = dialog;
				dialog.show();
			});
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
				key: 'archive-header',
				popupClass: 'note-action-menu',
				onClose: () => {
					this.moreMenuOpen = false;
				},
			});

			// The same press can just as well have closed an open menu, so the flag is taken from
			// the menu that is there now, not from the intent of the click.
			this.moreMenuOpen = this.actionMenuService.isOpen();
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
				: (Loc.getMessage('NOTE_ARCHIVE_PAGE_ERROR_GENERIC') || '')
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
		<div class="note-archive-page">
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
								data-testid="note-archive-more"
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
			<div class="note-archive-page__body">
				<!-- Renders the point the bulk actions panel follows: in place of the heading at rest, pinned
				     over the page header once the list is scrolled. Must stand right before the heading. -->
				<AirBulkActionsPanel
					section="archive"
					:selected-count="selectedCount"
					:all-selected="allSelectedShown"
					:is-mobile="isMobile"
					@action="onBulkAction"
					@select-all="onSelectAll"
					@clear="onBulkClear"
				/>
				<div
					class="note-archive-page-heading"
					:class="{ 'note-archive-page-heading--covered': bulkPanelShown }"
				>
					<div class="note-archive-page-title-row">
						<!-- The glyph of the section, the same one and in the same colour as the row of the
								 sidebar the reader came from: the heading reads as its continuation. -->
						<BIcon
							class="note-archive-page-title-icon"
							name="o-box-with-lid"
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
						<h2 class="note-archive-page-title" :aria-label="titleText">{{ titleText }}<span
							v-if="subtitleText"
							class="note-archive-page-title-hint"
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
					@open="onOpen"
					@open-collection="onOpenCollection"
					@load-more-sections="loadMoreSections"
					@retry-load-more-sections="retryLoadMoreSections"
					@select="onSelect"
				/>
				<div
					v-else-if="!hasError"
					class="note-archive-page-empty-hint"
				>
					{{ emptyHint }}
				</div>
			</div>
		</div>
	`,
};

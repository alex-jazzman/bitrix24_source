/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_buttons, ui_system_dialog, ui_hint, ui_notification, pull_client, ui_iconSet_api_vue, note_ui_themeContext, note_ui_documentList, note_ui_actionMenu, note_ui_mobileBridge, note_sidebar, note_ui_notify, note_client) {
	'use strict';

	// Sections of the archive and the content of one level.
	const ACTION_SECTIONS = 'note.infrastructure.DocumentController.archiveSections';
	const ACTION_LEVEL = 'note.infrastructure.DocumentController.archiveLevel';
	const ACTION_LEVELS = 'note.infrastructure.DocumentController.archiveLevels';
	const ACTION_RESTORE = 'note.infrastructure.DocumentController.restore';
	const ACTION_RESTORE_ALL = 'note.infrastructure.DocumentController.restoreAll';
	const ACTION_DELETE_ALL = 'note.infrastructure.DocumentController.deleteAllArchived';
	const ACTION_RESOLVE_BULK = 'note.infrastructure.DocumentController.resolveBulkSelection';
	const ACTION_RESTORE_MANY = 'note.infrastructure.DocumentController.restoreMany';
	const ACTION_DELETE_MANY = 'note.infrastructure.DocumentController.deleteMany';
	const SECTION_ARCHIVE = 'archive';

	// DTO-01: outcome of a bulk operation. On limitExceeded the counters are all zero and nothing was applied.

	class ArchiveService {
		// The page builds the service itself, so the client comes from the module point of note.client.
		#client = note_client.getNoteClient();

		// The order of the sections in the archive is alphabetical: there is no freshness of an
		// operation here to sort by, and the page itself does not re-sort what it was given.
		// The bases arrive a page at a time, like the content inside a section: the answer names the base
		// it stopped at, and that key comes back with the request for the page after it.
		async sections(cursor = null) {
			try {
				const data = cursor === null ? {} : {
					cursor
				};
				const response = await main_core.ajax.runAction(ACTION_SECTIONS, {
					data
				});
				const raw = response?.data?.sections;
				return {
					sections: (Array.isArray(raw) ? raw : []).map(section => note_ui_documentList.normalizeSection(section)),
					hasMoreSections: response?.data?.hasMoreSections === true,
					nextSectionCursor: response?.data?.nextSectionCursor ?? null,
					// First page of the sections the reader lands on, shipped with the list itself.
					levels: note_ui_documentList.normalizePreloadedLevels(response?.data?.levels)
				};
			} catch (error) {
				throw this.#wrapError(error);
			}
		}

		// One level: the top of a section (parentId null) or the children of a node.
		async level({
			collectionId = null,
			parentId = null,
			cursor = null,
			limit = 50
		} = {}) {
			try {
				const response = await main_core.ajax.runAction(ACTION_LEVEL, {
					data: {
						collectionId,
						parentId,
						cursor: cursor || null,
						limit
					}
				});
				return note_ui_documentList.normalizeLevel(response?.data);
			} catch (error) {
				throw this.#wrapError(error);
			}
		}

		/**
		 * Top levels of several sections at once - the ones the reader scrolled to, past those whose
		 * content travelled with the list. The map comes in the shape the section list carries it, so
		 * both are read by the same parser.
		 *
		 * A section the answer does not name is one there was nothing to answer for: an id naming no
		 * base, a base this reader may not see, one emptied between the two requests. That is not an
		 * error, and the caller reads the absence as such.
		 */
		async levels({
			collectionIds = [],
			limit = 50
		} = {}) {
			try {
				const response = await main_core.ajax.runAction(ACTION_LEVELS, {
					data: {
						collectionIds,
						limit
					}
				});
				return note_ui_documentList.normalizePreloadedLevels(response?.data?.levels);
			} catch (error) {
				throw this.#wrapError(error);
			}
		}
		async restore(id) {
			await this.#client.run(ACTION_RESTORE, {
				id
			});
		}
		async restoreAll() {
			const data = await this.#client.run(ACTION_RESTORE_ALL);
			return {
				restoredCount: Number(data?.restoredCount) || 0,
				restoredCollections: Array.isArray(data?.restoredCollections) ? data.restoredCollections : []
			};
		}
		async deleteAll() {
			const data = await this.#client.run(ACTION_DELETE_ALL);
			return {
				deletedCount: Number(data?.deletedCount) || 0
			};
		}

		// API-08 dry-run: true affected volume (roots + descendants) for an explicit archive selection.
		async resolveBulkSelection(ids, withNested) {
			const data = await this.#client.run(ACTION_RESOLVE_BULK, {
				documentIds: this.#normalizeIds(ids),
				section: SECTION_ARCHIVE,
				withNested: withNested ? 1 : 0
			});
			return {
				affectedCount: Number(data?.affectedCount) || 0,
				limitExceeded: data?.limitExceeded === true
			};
		}

		// API-03
		async restoreMany(ids, withNested = false) {
			return this.#runBulk(ACTION_RESTORE_MANY, {
				documentIds: this.#normalizeIds(ids),
				withNested: withNested ? 1 : 0
			});
		}

		// API-02
		async deleteMany(ids, withNested) {
			return this.#runBulk(ACTION_DELETE_MANY, {
				documentIds: this.#normalizeIds(ids),
				section: SECTION_ARCHIVE,
				withNested: withNested ? 1 : 0
			});
		}
		async #runBulk(action, data) {
			const response = await this.#client.run(action, data);
			return this.#parseOutcome(response?.outcome);
		}
		#parseOutcome(raw) {
			const outcome = main_core.Type.isPlainObject(raw) ? raw : {};
			return {
				processedCount: Number(outcome.processedCount) || 0,
				skippedCount: Number(outcome.skippedCount) || 0,
				skippedByAccessCount: Number(outcome.skippedByAccessCount) || 0,
				skippedOrphanCount: Number(outcome.skippedOrphanCount) || 0,
				limitExceeded: outcome.limitExceeded === true
			};
		}
		#normalizeIds(ids) {
			const source = ids instanceof Set ? [...ids] : Array.isArray(ids) ? ids : [];
			return source.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		}
		#wrapError(error) {
			const code = String(error?.errors?.[0]?.code || error?.code || '');
			const wrapped = new Error(this.#extractErrorMessage(error));
			wrapped.code = code;
			return wrapped;
		}
		#extractErrorMessage(error) {
			if (main_core.Type.isPlainObject(error)) {
				const firstError = error?.errors?.[0]?.message;
				if (main_core.Type.isStringFilled(firstError)) {
					return firstError;
				}
				if (main_core.Type.isStringFilled(error.message)) {
					return error.message;
				}
			}
			return 'Archive request failed';
		}
	}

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
	const ARCHIVE_PULL_COMMANDS = new Set(['documentArchive', 'documentRestore', 'documentDelete', 'collectionArchive', 'collectionRestore', 'collectionDelete', 'collectionRestoreFromBin', 'collectionHardDelete']);
	const NoteArchivePageComponent = {
		name: 'NoteArchivePage',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			DocumentList: note_ui_documentList.DocumentList,
			AirBulkActionsPanel: note_ui_documentList.AirBulkActionsPanel
		},
		inject: {
			sidebarState: {
				from: 'noteSidebarState',
				default: null
			}
		},
		emits: ['open'],
		data() {
			const tree = note_ui_documentList.createLevelLoader({
				load: params => this.service.level(params),
				// A screenful of sections in one request. The list opens its sections and only the first
				// few arrive with their content, so one request per section grew with the number of bases
				// the reader happens to have rather than with anything they did.
				loadMany: params => this.service.levels(params),
				limit: PAGE_SIZE,
				onError: error => this.showErrorToast(error?.message || '')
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
				selection: note_ui_documentList.createSelection(),
				// "Select all" latch: routes bulk restore/delete to the over-section endpoints
				// (restoreAll/deleteAll). Any manual toggle drops it.
				allSelected: false,
				// The set began as "select all" and was trimmed by hand since. It goes by the ticked cards
				// alone: the cards left unticked inside a ticked branch must not come back through it.
				pickedFromAll: false,
				bulkBusy: false
				// The base being taken out of the archive - its action waits for the answer.
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			isMobile() {
				return Boolean(this.sidebarState?.isMobile);
			},
			selectedCount() {
				return this.selection.count;
			},
			// The bulk actions panel stands in for the heading while anything is picked.
			bulkPanelShown() {
				return this.selectedCount > 0;
			},
			showSelectButton() {
				return !this.hasError && this.hasItems;
			},
			// Top-level nodes of every section that is loaded - the units of selection and of the
			// "select all" latch. What lies deeper inside a branch the server unfolds itself.
			loadedRoots() {
				return this.sections.flatMap(section => this.tree.children({
					collectionId: section.collectionId,
					documentId: null
				}));
			},
			// Every card on screen, the open levels inside the branches included - what "select all"
			// ticks, and what a card paged in or opened under it joins while the latch is up.
			visibleNodes() {
				return note_ui_documentList.collectVisibleNodes(this.tree, this.loadedRoots);
			},
			hasUnloadedPages() {
				return this.sections.some(section => Boolean(this.tree.level(section.collectionId, null).cursor));
			},
			// What the panel reads as "all selected": the press of the button, or a pick by hand that
			// leaves nothing out - every section loaded, every branch open and read to the end, and every
			// card of it ticked.
			allSelectedShown() {
				if (this.allSelected) {
					return true;
				}
				return !this.hasMoreSections && !this.hasUnloadedPages && this.visibleNodes.length > 0 && note_ui_documentList.isWhollyShown(this.tree, this.loadedRoots) && this.visibleNodes.every(node => this.selection.has(node));
			},
			titleText() {
				return main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_TITLE') || '';
			},
			breadcrumbRoot() {
				return main_core.Loc.getMessage('NOTE_ARCHIVE_BREADCRUMB_ROOT') || '';
			},
			subtitleText() {
				return main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_SUBTITLE') || '';
			},
			emptyHint() {
				return main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_EMPTY_HINT') || '';
			},
			moreMenuLabel() {
				return main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_MORE_LABEL') || '';
			},
			canRestoreAny() {
				return this.loadedRoots.some(node => node.canRestore);
			},
			hasItems() {
				return this.sections.length > 0;
			},
			headerMenuItems() {
				const items = [];
				items.push({
					text: main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_RESTORE_ALL') || '',
					iconModifier: 'o-undo',
					testId: 'note-archive-menu-restore-all',
					disabled: !this.canRestoreAny || this.restoringAll || this.loading,
					onClick: () => {
						void this.onRestoreAll();
					}
				});
				items.push({
					text: main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL') || '',
					iconModifier: 'o-trashcan',
					testId: 'note-archive-menu-delete-all',
					danger: true,
					disabled: !this.hasItems || this.deletingAll || this.restoringAll || this.loading,
					onClick: () => {
						void this.onDeleteAll();
					}
				});
				return items;
			},
			// The header of the page for the native header of the app; outside it the adapter sets nothing.
			shellHeaderInput() {
				const buttons = this.hasItems ? [{
					id: 'more',
					icon: 'more',
					label: this.moreMenuLabel,
					onPress: ({
						target
					}) => this.onShellMore(target)
				}] : [];
				return {
					title: this.titleText,
					buttons
				};
			}
		},
		watch: {
			// Watchers of the Options API exist before `created`, which applies the first header itself.
			shellHeaderInput(header) {
				this.shellHeader?.apply(header);
			},
			// "Select all" names the whole archive, so a card that comes into view after the press - the
			// next page of a section, a section of its own, a branch opened - arrives ticked like the rest.
			visibleNodes(nodes) {
				if (!this.allSelected || !this.selection.mode) {
					return;
				}
				for (const node of nodes) {
					if (!this.selection.has(node)) {
						this.selection.add(this.selectionUnit(node));
					}
				}
			}
		},
		created() {
			this.service = new ArchiveService();
			this.actionMenuService = ui_vue3.markRaw(new note_ui_actionMenu.ActionMenuService({
				popupClass: 'note-action-menu'
			}));
			this.pullUnsubscribe = null;
			this.remoteReloadTimer = null;
			void this.loadSections();
			this.subscribeToServerEvents();
			this.shellHeader = note_ui_mobileBridge.createPageShellHeader('archive');
			this.shellHeader.apply(this.shellHeaderInput);
		},
		mounted() {
			ui_hint.Hint.init(this.$el);
		},
		beforeUnmount() {
			this.pullUnsubscribe?.();
			this.pullUnsubscribe = null;
			clearTimeout(this.remoteReloadTimer);
			this.remoteReloadTimer = null;
			this.actionMenuService?.destroy?.();
			this.actionMenuService = null;
			// The question belongs to this page: left open, it would hang over the next one with a live button.
			this.confirmDialog?.hide();
			this.confirmDialog = null;
			if (this.confirmSheetOpen) {
				note_ui_mobileBridge.NoteNativeSheet.close();
			}
			this.shellHeader?.release();
			this.shellHeader = null;
		},
		methods: {
			goRoot() {
				this.$router.push({
					name: 'archive'
				});
			},
			// One request: the sections arrive with the content of the ones on the first screen, the rest
			// is pulled by the list itself as they come into view.
			async loadSections({
				keepLevels = false
			} = {}) {
				const currentRequestId = ++this.requestId;
				this.loading = true;
				this.hasError = false;
				this.sectionsLoadFailed = false;
				try {
					if (!keepLevels) {
						this.tree.reset();
					}
					const {
						sections,
						hasMoreSections,
						nextSectionCursor,
						levels
					} = await this.service.sections();
					if (currentRequestId !== this.requestId) {
						return;
					}
					this.sections = sections;
					this.hasMoreSections = hasMoreSections;
					this.sectionCursor = nextSectionCursor;
					this.tree.seedSections(levels);
				} catch (error) {
					if (currentRequestId !== this.requestId) {
						return;
					}
					this.hasError = true;
					this.showErrorToast(error?.message || '');
				} finally {
					if (currentRequestId === this.requestId) {
						this.loading = false;
					}
				}
			},
			// The next page of bases, appended to what is on screen: the order is alphabetical and the
			// cursor continues it, so nothing is re-sorted here.
			async loadMoreSections() {
				if (this.sectionsLoading || this.sectionCursor === null) {
					return;
				}
				const currentRequestId = this.requestId;
				this.sectionsLoading = true;
				try {
					const {
						sections,
						hasMoreSections,
						nextSectionCursor,
						levels
					} = await this.service.sections(this.sectionCursor);
					if (currentRequestId !== this.requestId) {
						return;
					}
					this.sections = [...this.sections, ...sections];
					this.hasMoreSections = hasMoreSections;
					this.sectionCursor = nextSectionCursor;
					this.tree.seedSections(levels);
				} catch (error) {
					this.sectionsLoadFailed = true;
					this.showErrorToast(error?.message || '');
				} finally {
					this.sectionsLoading = false;
				}
			},
			// The page of sections stopped after a failure, and this is the way back: the reader asks
			// again, and only then does the automatic paging resume.
			retryLoadMoreSections() {
				this.sectionsLoadFailed = false;
				void this.loadMoreSections();
			},
			subscribeToServerEvents() {
				if (typeof BX?.PULL?.subscribe !== 'function') {
					return;
				}
				this.pullUnsubscribe = BX.PULL.subscribe({
					moduleId: 'note',
					callback: data => this.onServerEvent(data)
				});
			},
			onServerEvent(data) {
				const command = String(data?.command || '');
				const params = data?.params || {};
				if (!ARCHIVE_PULL_COMMANDS.has(command)) {
					return;
				}

				// Only the touched base is dropped: an alien change in another base must not collapse
				// an open tree here.
				this.tree.reset(Number(params.collectionId) || null);
				this.scheduleRemoteReload();
			},
			// One operation elsewhere arrives as a burst of pushes - one per base, and often one per
			// document on top. They mean the same thing, so they cost one re-read between them.
			scheduleRemoteReload() {
				if (this.remoteReloadTimer !== null) {
					return;
				}
				this.remoteReloadTimer = setTimeout(() => {
					this.remoteReloadTimer = null;
					void this.loadSections({
						keepLevels: true
					});
				}, REMOTE_RELOAD_DELAY_MS);
			},
			resetSelection() {
				// Hand focus back to the list when the floating bulk-actions bar (teleported to <body>)
				// is about to hide, so keyboard/AT focus is not lost (WCAG 2.4.3). A soft exit from
				// unticking the last card leaves focus on that card and must be left alone.
				const restoreFocus = this.isFocusInsideBulkBar();
				this.allSelected = false;
				this.pickedFromAll = false;
				this.selection.exit();
				if (restoreFocus) {
					void this.$nextTick(() => this.$refs.documentList?.focusRoot());
				}
			},
			isFocusInsideBulkBar() {
				return Boolean(document.activeElement?.closest?.('.ui-air-action-panel'));
			},
			onSelect({
				id,
				collectionId,
				documentId,
				hasChildren,
				selected,
				activate
			}) {
				// The pair (base, document) says which branch the pick belongs to.
				const entry = {
					id: Number(id) || 0,
					collectionId,
					documentId,
					hasChildren
				};
				if (entry.id <= 0) {
					return;
				}

				// Desktop hover checkbox: enter selection mode before applying the toggle.
				if (activate && !this.selection.mode) {
					this.selection.enter();
				}
				if (this.selection.has(entry) !== selected) {
					this.selection.toggle(entry);
				}

				// Deselecting the last item leaves selection mode so the checkboxes do not linger.
				if (this.selection.count === 0) {
					this.resetSelection();
					return;
				}

				// A set touched card by card is the set of the named cards, however much of the list it
				// covers: the latch would send the action to the over-section endpoints and take the nested
				// documents nobody ticked along with it. Whether the panel reads "all selected" is
				// allSelectedShown's answer.
				this.allSelected = false;
			},
			onSelectAll() {
				if (this.allSelectedShown) {
					this.resetSelection();
					return;
				}
				this.allSelected = true;
				this.pickedFromAll = true;
				// The open levels are ticked too: "all" includes what lies inside the cards, and each of
				// them can be unticked on its own afterwards.
				this.selection.set(this.visibleNodes.map(node => this.selectionUnit(node)));
			},
			// hasChildren travels with the pick: the confirmation reads it to decide whether to offer the
			// branch at all, and a record without it would look like a leaf.
			selectionUnit(node) {
				return {
					id: Number(node.id) || 0,
					collectionId: node.collectionId,
					documentId: node.documentId,
					hasChildren: node.hasChildren === true
				};
			},
			onBulkClear() {
				this.resetSelection();
			},
			onBulkAction({
				type
			}) {
				if (this.bulkBusy) {
					return;
				}
				if (type === 'restore') {
					void this.runRestore();
				} else if (type === 'delete') {
					void this.runDelete();
				}
			},
			async runRestore() {
				// "Select all" reuses the over-section restore (covers unloaded documents).
				if (this.allSelected) {
					await this.onRestoreAll();
					this.resetSelection();
					return;
				}
				if (this.selection.count === 0) {
					return;
				}

				// A pick of leaves has no question to answer, and the restore stays one click. Neither has
				// a "select all" trimmed by hand: it goes by the ticked cards, which is the answer already.
				let withNested = false;
				if (this.selectionHasBranch() && !this.pickedFromAll) {
					const answer = await this.openBulkConfirm({
						title: main_core.Loc.getMessage('NOTE_ARCHIVE_BULK_RESTORE_TITLE') || '',
						okText: main_core.Loc.getMessage('NOTE_ARCHIVE_BULK_RESTORE_ACTION') || '',
						countKey: 'NOTE_DOCUMENT_LIST_BULK_RESTORE_COUNT',
						count: this.selection.count,
						nested: {
							initial: true
						}
					});
					if (!answer) {
						return;
					}
					withNested = answer.withNested === true;
				}
				const ids = this.selectionRootIds(withNested);
				if (ids.length === 0) {
					return;
				}
				await this.runBulk(() => this.service.restoreMany(ids, withNested), {
					restored: true
				});
			},
			async runDelete() {
				if (this.allSelected) {
					await this.onDeleteAll();
					this.resetSelection();
					return;
				}
				if (this.selection.count === 0) {
					return;
				}
				const confirmed = await this.confirmBulkDelete(this.selection.count);
				if (!confirmed) {
					return;
				}
				const withNested = confirmed.withNested === true;
				const ids = this.selectionRootIds(withNested);
				if (ids.length === 0) {
					return;
				}
				await this.runBulk(() => this.service.deleteMany(ids, withNested), {
					restored: false
				});
			},
			confirmBulkDelete(count) {
				// The checkbox appears only when something is actually nested inside the pick; otherwise
				// the deletion takes exactly the documents that were ticked. It starts off, as it does in
				// the workspace: a deletion reaches no further than what was ticked unless asked to.
				return this.openBulkConfirm({
					title: main_core.Loc.getMessage('NOTE_ARCHIVE_BULK_DELETE_TITLE') || '',
					okText: main_core.Loc.getMessage('NOTE_ARCHIVE_BULK_DELETE_ACTION') || '',
					countKey: 'NOTE_DOCUMENT_LIST_BULK_DELETE_COUNT',
					count,
					nested: this.selectionHasBranch() && !this.pickedFromAll ? {
						initial: false
					} : null
				});
			},
			// The checkbox of the confirmation: whether what lies inside the picked documents goes with
			// them. The pick itself stays exactly what was ticked - this is the one place where the
			// branch is decided, and it is the reader who decides it.
			renderNestedToggle(initial, onChange) {
				const input = document.createElement('input');
				input.type = 'checkbox';
				input.className = 'ui-checkbox__input';
				input.checked = initial;
				const box = main_core.Tag.render`
				<span class="ui-checkbox__box" aria-hidden="true">
					<span class="ui-checkbox__icon"><span class="ui-icon-set --check-m"></span></span>
				</span>
			`;
				const text = main_core.Tag.render`<span class="ui-checkbox__label-text"></span>`;
				text.textContent = main_core.Loc.getMessage('NOTE_ARCHIVE_BULK_WITH_NESTED') || '';
				const label = main_core.Tag.render`<label class="ui-checkbox --size-md note-archive-bulk-confirm-toggle"></label>`;
				label.classList.toggle('--checked', initial);
				label.append(input, box, text);
				main_core.Event.bind(input, 'change', () => {
					label.classList.toggle('--checked', input.checked);
					onChange(input.checked);
				});
				return label;
			},
			// Does the pick hold anything that has documents inside it? Only then is there a question to
			// ask: a handful of leaves is done the same way whatever the answer would be.
			selectionHasBranch() {
				return this.selection.list.some(entry => entry.hasChildren === true);
			},
			// What the operation is told about. With the nested ones going along, a card picked inside
			// another picked branch is already done by that branch - naming it twice makes the server do
			// the same work twice and report the second pass back as skipped.
			selectionRootIds(withNested) {
				const list = this.selection.list;
				if (!withNested) {
					return list.map(entry => Number(entry.id));
				}
				return this.tree.pickOutermost(list).map(entry => Number(entry.id));
			},
			async runBulk(operation, {
				restored
			}) {
				// Read before the operation runs: the selection is dropped the moment it succeeds, and
				// these entries are what says which levels of the page went stale.
				const affected = this.selection.list;
				this.bulkBusy = true;
				// The whole answer of the operation, as refreshAfterBulk has to read it. Stays null when
				// the operation never got one - and then the levels are re-read instead.
				let applied = null;
				try {
					const outcome = await operation();
					applied = outcome;
					this.reportOutcome(outcome, restored ? 'restore' : 'delete');
					if (restored && Number(outcome?.processedCount) > 0) {
						this.emitBulkRestored();
					}
					this.resetSelection();
				} catch (error) {
					this.showBulkError(error);
				} finally {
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
			canApplyLocally(entries, outcome) {
				if (!outcome || outcome.limitExceeded === true) {
					return false;
				}
				if (Number(outcome.skippedCount) !== 0 || Number(outcome.processedCount) !== entries.length) {
					return false;
				}
				return entries.every(entry => entry.hasChildren !== true);
			},
			// The documents are out of the archive and the page knows exactly which: they leave their
			// levels, and the counters of their bases go down with them. Not a single request.
			applyRemoval(entries) {
				const removed = new Map();
				for (const entry of entries) {
					const collectionId = entry.collectionId ?? null;
					// The header counts what lies at the top of a section, so a document taken out of the
					// depth of a branch changes nothing there. Read before the removal forgets the parent.
					const atTop = this.tree.parentOf(collectionId, entry.documentId) === null;
					this.tree.remove(collectionId, entry.documentId);
					if (atTop) {
						const key = collectionId ?? 'none';
						removed.set(key, (removed.get(key) || 0) + 1);
					}
				}
				this.sections = this.sections.map(section => {
					const gone = removed.get(section.collectionId ?? 'none') || 0;
					return gone === 0 ? section : {
						...section,
						count: Math.max(0, (Number(section.count) || 0) - gone)
					};
				})
				// A base whose last document left the archive leaves the list with it.
				.filter(section => (Number(section.count) || 0) > 0);
			},
			// What an operation of this page leaves stale: the levels the documents sat in, and the list
			// of sections with its counters. That is two requests, and the branches the reader opened
			// stay open - re-reading the page whole would close all of them and ask for one level per
			// base.
			async refreshAfterBulk(entries, outcome = null) {
				if (entries.length === 0) {
					await this.loadSections();
					return;
				}
				if (this.canApplyLocally(entries, outcome)) {
					this.applyRemoval(entries);
					return;
				}

				// Every parent is read before any branch is dropped: a pick holds a card together with the
				// cards inside it, and dropping the outer one first forgets where the inner ones sat.
				const levels = new Map();
				for (const entry of entries) {
					const collectionId = entry.collectionId ?? null;
					const parentId = this.tree.parentOf(collectionId, entry.documentId);
					levels.set(`${collectionId ?? 'none'}:${parentId ?? 'root'}`, {
						collectionId,
						parentId
					});
				}
				for (const entry of entries) {
					// The documents left the archive (or the list altogether): what was loaded under them
					// has no card to hang on any more.
					this.tree.dropBranch(entry.collectionId ?? null, entry.documentId);
				}
				if (levels.size > MAX_LEVEL_REFRESH_FAN_OUT) {
					// A selection spread over many branches would ask for one level per branch at once.
					// Past this many, one re-read of the page answers for all of them: it costs the reader
					// the branches they had opened, and that is cheaper than the burst.
					await this.loadSections();
					return;
				}
				await Promise.all([this.loadSections({
					keepLevels: true
				}), ...[...levels.values()].map(({
					collectionId,
					parentId
				}) => this.tree.refresh(collectionId, parentId))]);
			},
			emitBulkRestored() {
				main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.DOCUMENTS_BULK_RESTORED, new main_core_events.BaseEvent({
					data: {
						restoredCollections: []
					}
				}));
			},
			reportOutcome(outcome, action) {
				if (outcome?.limitExceeded) {
					this.showErrorToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');
					return;
				}
				const processed = Number(outcome?.processedCount) || 0;
				const skipped = Number(outcome?.skippedCount) || 0;
				const noAccess = Number(outcome?.skippedByAccessCount) || 0;
				if (processed === 0) {
					if (skipped > 0 && noAccess === skipped) {
						this.showErrorToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL') || '');
					} else {
						this.showSuccessToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NOTHING') || '');
					}
					return;
				}
				if (skipped === 0) {
					const key = action === 'restore' ? 'NOTE_DOCUMENT_LIST_BULK_DONE_RESTORE' : 'NOTE_DOCUMENT_LIST_BULK_DONE_DELETE';
					this.showSuccessToast(main_core.Loc.getMessagePlural(key, processed, {
						'#COUNT#': processed
					}));
					return;
				}

				// Partial success: a single whole phrase pluralised on the processed count.
				const partialKey = action === 'restore' ? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_RESTORE' : 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_DELETE';
				this.showSuccessToast(main_core.Loc.getMessagePlural(partialKey, processed, {
					'#DONE#': processed,
					'#SKIPPED#': skipped
				}));
			},
			showBulkError(error) {
				const code = String(error?.code || '');
				if (code === 'NOTE_BULK_LIMIT_EXCEEDED') {
					this.showErrorToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');
					return;
				}
				this.showErrorToast(error?.message || main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_ERROR') || '');
			},
			// Answers `null` when the reader backs out, and `{ withNested }` when they go on - the flag
			// comes back as it went in wherever the checkbox is not offered.
			openBulkConfirm({
				title,
				okText,
				countKey,
				count,
				nested = null
			}) {
				return new Promise(resolve => {
					let isResolved = false;
					const finish = value => {
						if (isResolved) {
							return;
						}
						isResolved = true;
						resolve(value);
					};
					const formatCount = n => main_core.Loc.getMessagePlural(countKey, n, {
						'#COUNT#': n
					}) || '';
					const pickedCount = Number(count) || 0;
					const textNode = main_core.Tag.render`<div class="note-archive-bulk-confirm-text"></div>`;
					textNode.textContent = formatCount(pickedCount);
					const limitNode = main_core.Tag.render`<div class="note-archive-bulk-confirm-limit"></div>`;
					limitNode.style.display = 'none';
					limitNode.textContent = main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '';
					const content = main_core.Tag.render`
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
						this.service.resolveBulkSelection(this.selectionRootIds(withNested), withNested).then(resolution => {
							if (requestId !== countRequestId) {
								return;
							}
							okButton?.setWaiting(false);
							const limitExceeded = resolution?.limitExceeded === true;
							limitNode.style.display = limitExceeded ? '' : 'none';
							textNode.style.display = limitExceeded ? 'none' : '';
							textNode.textContent = formatCount(Number(resolution?.affectedCount) || 0);
							okButton?.setDisabled(limitExceeded);
						}).catch(() => {
							if (requestId === countRequestId) {
								okButton?.setWaiting(false);
							}
						});
					};
					if (nested !== null) {
						toggleNode = this.renderNestedToggle(withNested, next => {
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
					okButton = new ui_buttons.Button({
						text: String(okText || ''),
						dataset: {
							testid: 'note-dialog-confirm'
						},
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.PLAIN,
						useAirDesign: true,
						onclick: () => {
							finish({
								withNested
							});
							dialog.hide();
						}
					});
					const cancelButton = new ui_buttons.Button({
						text: main_core.Loc.getMessage('NOTE_ARCHIVE_BULK_CANCEL') || '',
						dataset: {
							testid: 'note-dialog-cancel'
						},
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.FILLED,
						useAirDesign: true,
						onclick: () => {
							finish(null);
							dialog.hide();
						}
					});
					const dialog = new ui_system_dialog.Dialog({
						title: String(title || ''),
						content,
						hasOverlay: true,
						overlay: true,
						width: 420,
						centerButtons: [cancelButton, okButton],
						events: {
							onHide: () => {
								finish(null);
							}
						}
					});
					note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
					dialog.show();

					// One dry-run on open: does "with the nested ones" reach past the documents that were
					// ticked? Only then is the checkbox worth showing, and only then does the count line
					// have to be corrected - the answer arrives before the dialog can be answered.
					if (toggleNode !== null) {
						const probeId = ++countRequestId;
						okButton.setWaiting(true);
						this.service.resolveBulkSelection(this.selectionRootIds(true), true).then(resolution => {
							if (probeId !== countRequestId) {
								return;
							}
							okButton.setWaiting(false);
							const expanded = Number(resolution?.affectedCount) || 0;
							toggleNode.style.display = expanded > pickedCount ? '' : 'none';
							if (withNested) {
								const limitExceeded = resolution?.limitExceeded === true;
								limitNode.style.display = limitExceeded ? '' : 'none';
								textNode.style.display = limitExceeded ? 'none' : '';
								textNode.textContent = formatCount(expanded);
								okButton.setDisabled(limitExceeded);
							}
						}).catch(() => {
							if (probeId !== countRequestId) {
								return;
							}
							okButton.setWaiting(false);
							// The question stays askable when the dry-run fails: the checkbox is the only
							// way to say "just these documents".
							toggleNode.style.display = '';
						});
					}
				});
			},
			async onRestoreAll() {
				if (this.restoringAll || !this.canRestoreAny) {
					return;
				}
				this.restoringAll = true;
				try {
					const {
						restoredCount,
						restoredCollections
					} = await this.service.restoreAll();
					if (restoredCount > 0) {
						main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.DOCUMENTS_BULK_RESTORED, new main_core_events.BaseEvent({
							data: {
								restoredCollections: Array.isArray(restoredCollections) ? restoredCollections : []
							}
						}));
					}
					await this.loadSections();
					const message = (main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_RESTORE_ALL_SUCCESS') || '').replace('#COUNT#', String(restoredCount));
					this.showSuccessToast(message);
				} catch (error) {
					this.showErrorToast(error?.message || '');
				} finally {
					this.restoringAll = false;
				}
			},
			async onDeleteAll() {
				if (this.deletingAll || this.restoringAll || !this.hasItems) {
					return;
				}
				const confirmed = await this.confirm({
					title: main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_CONFIRM_TITLE') || '',
					message: main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_CONFIRM_MESSAGE') || '',
					okText: main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_ACTION') || '',
					danger: true
				});
				if (!confirmed) {
					return;
				}
				this.deletingAll = true;
				try {
					const {
						deletedCount
					} = await this.service.deleteAll();
					await this.loadSections();
					if (deletedCount > 0) {
						const message = (main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_SUCCESS') || '').replace('#COUNT#', String(deletedCount));
						this.showSuccessToast(message);
					} else {
						this.showSuccessToast(main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_DELETE_ALL_NOTHING') || '');
					}
				} catch (error) {
					this.showErrorToast(error?.message || '');
				} finally {
					this.deletingAll = false;
				}
			},
			// In the app the question is the native sheet the tree asks with: "back" closes it as a refusal.
			async confirm({
				title,
				message,
				okText,
				danger = false
			}) {
				this.confirmSheetOpen = true;
				const answer = await note_ui_actionMenu.openConfirmSheet({
					title,
					message,
					confirmLabel: okText,
					destructive: danger
				}).finally(() => {
					this.confirmSheetOpen = false;
				});
				if (answer !== null) {
					return answer.confirmed;
				}
				return new Promise(resolve => {
					let isResolved = false;
					const finish = value => {
						if (isResolved) {
							return;
						}
						isResolved = true;
						resolve(value);
					};
					const content = main_core.Tag.render`
					<div class="note-archive-confirm-content">
						${String(message || '')}
					</div>
				`;
					const dialog = new ui_system_dialog.Dialog({
						title: String(title || ''),
						content,
						hasOverlay: true,
						overlay: true,
						width: 420,
						centerButtons: [new ui_buttons.Button({
							text: main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_CONFIRM_CANCEL') || '',
							dataset: {
								testid: 'note-dialog-cancel'
							},
							size: ui_buttons.ButtonSize.LARGE,
							style: ui_buttons.AirButtonStyle.FILLED,
							useAirDesign: true,
							onclick: () => {
								finish(false);
								dialog.hide();
							}
						}), new ui_buttons.Button({
							text: String(okText || ''),
							dataset: {
								testid: 'note-dialog-confirm'
							},
							size: ui_buttons.ButtonSize.LARGE,
							style: ui_buttons.AirButtonStyle.PLAIN,
							useAirDesign: true,
							onclick: () => {
								finish(true);
								dialog.hide();
							}
						})],
						events: {
							onHide: () => {
								if (this.confirmDialog === dialog) {
									this.confirmDialog = null;
								}
								finish(false);
							}
						}
					});
					note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
					this.confirmDialog?.hide();
					this.confirmDialog = dialog;
					dialog.show();
				});
			},
			onOpen(item) {
				this.$emit('open', {
					documentId: item.documentId
				});
			},
			onOpenCollection({
				collectionId
			}) {
				if (!collectionId) {
					return;
				}
				this.$router.push({
					name: 'workspace',
					params: {
						id: collectionId
					}
				});
			},
			async onShellMore(target) {
				if (!(await note_ui_actionMenu.openMenuSheet(this.headerMenuItems))) {
					this.openMoreMenu({
						currentTarget: target ?? this.$el
					});
				}
			},
			openMoreMenu(event) {
				const target = event?.currentTarget;
				if (!this.actionMenuService || !(target instanceof HTMLElement)) {
					return;
				}
				const items = this.headerMenuItems;
				if (items.length === 0) {
					return;
				}
				this.actionMenuService.open(items, target, {
					key: 'archive-header',
					popupClass: 'note-action-menu',
					onClose: () => {
						this.moreMenuOpen = false;
					}
				});

				// The same press can just as well have closed an open menu, so the flag is taken from
				// the menu that is there now, not from the intent of the click.
				this.moreMenuOpen = this.actionMenuService.isOpen();
			},
			showSuccessToast(text) {
				if (!main_core.Type.isStringFilled(text)) {
					return;
				}
				note_ui_notify.notify({
					content: text,
					position: 'top-right'
				});
			},
			showErrorToast(text) {
				const message = main_core.Type.isStringFilled(text) ? text : main_core.Loc.getMessage('NOTE_ARCHIVE_PAGE_ERROR_GENERIC') || '';
				if (!main_core.Type.isStringFilled(message)) {
					return;
				}
				note_ui_notify.notifyError({
					content: message,
					position: 'top-right'
				});
			}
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
	`
	};

	exports.NoteArchivePageComponent = NoteArchivePageComponent;

})(this.BX.Note = this.BX.Note || {}, BX, BX.Event, BX.Vue3, BX.UI, BX.UI.System, BX.UI, BX.UI.Notification, BX, BX.UI.IconSet, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX.Note.Sidebar, BX.Note.Ui, BX.Note);
//# sourceMappingURL=archive.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_buttons, ui_system_dialog, ui_hint, ui_notification, pull_client, ui_iconSet_api_vue, note_ui_themeContext, note_ui_documentList, note_ui_actionMenu, note_ui_mobileBridge, note_sidebar, note_ui_notify, note_client, note_analytics, note_ui_collectionPicker) {
	'use strict';

	// Sections of the recycle bin and the content of one level.
	const ACTION_SECTIONS = 'note.infrastructure.RecycleBinController.sections';
	const ACTION_LEVEL = 'note.infrastructure.RecycleBinController.level';
	const ACTION_LEVELS = 'note.infrastructure.RecycleBinController.levels';
	const ACTION_STATS = 'note.infrastructure.RecycleBinController.getStats';
	const ACTION_RESTORE = 'note.infrastructure.RecycleBinController.restoreDocument';
	const ACTION_RESTORE_ALL = 'note.infrastructure.RecycleBinController.restoreAll';
	const ACTION_HARD_DELETE = 'note.infrastructure.RecycleBinController.hardDeleteDocument';
	const ACTION_EMPTY = 'note.infrastructure.RecycleBinController.empty';
	const ACTION_HARD_DELETE_MANY = 'note.infrastructure.RecycleBinController.hardDeleteMany';
	// A knowledge base as a whole: it went to the bin as one, and it comes back or goes away as one.
	const ACTION_HARD_DELETE_COLLECTION = 'note.infrastructure.RecycleBinController.hardDeleteCollection';
	// restore with a target - a live base of one's choosing, or, when none is given, the
	// document's own base (only possible while that base is still live).
	const ACTION_RESTORE_WITH_TARGET = 'note.infrastructure.RecycleBinController.restore';
	// A brand-new base created on the fly as a restore target: an orphan has none of its own left
	// to restore into, so the picker lets the user create one instead of choosing an existing one.
	const ACTION_CREATE_COLLECTION = 'note.infrastructure.CollectionController.create';
	const RESTORE_PICKER_CREATE_STATS = {
		admin: 1,
		reductorsCount: 0,
		viewersCount: 0,
		customCount: 0
	};
	const ORPHAN_TARGET_REQUIRED_CODE = 'NOTE_RECYCLE_BIN_ORPHAN_TARGET_REQUIRED';

	// Target of a restore: an existing base, or the document's own one brought back with it.

	// DTO-01: outcome of a bulk operation. On limitExceeded the counters are all zero and nothing was applied.

	class RecycleBinServiceError extends Error {
		// Present on the orphan double-signal: the rejection carries the partial outcome alongside the code.

		constructor(message, code = '') {
			super(message);
			this.code = code;
			this.outcome = null;
		}
	}
	class RecycleBinService {
		// The page builds the service itself, so the client comes from the module point of note.client.
		#client = note_client.getNoteClient();
		async createCollection(name) {
			try {
				const response = await this.#client.run(ACTION_CREATE_COLLECTION, {
					name,
					position: 0
				});
				const collection = main_core.Type.isPlainObject(response) ? response : {};
				const id = Number(collection.id);
				if (!Number.isInteger(id) || id <= 0) {
					note_analytics.NoteAnalytics.collectionCreated(RESTORE_PICKER_CREATE_STATS, false);
					return null;
				}
				note_analytics.NoteAnalytics.collectionCreated(RESTORE_PICKER_CREATE_STATS, true);
				return {
					id,
					title: String(collection.name || name)
				};
			} catch (error) {
				note_analytics.NoteAnalytics.collectionCreated(RESTORE_PICKER_CREATE_STATS, false);
				throw error;
			}
		}

		// Sections in the order the surface sets: the recycle bin goes by the freshness of the
		// last operation, and the page does no sorting of its own.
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
					// The first page of the sections the reader lands on travels with the list, so opening
					// the bin is one request instead of one per knowledge base.
					levels: note_ui_documentList.normalizePreloadedLevels(response?.data?.levels)
				};
			} catch (error) {
				throw this.#toServiceError(error);
			}
		}

		// One level: the top of a section (parentId null) or the children of a node. The section of the
		// templates names no base: it is asked for by its kind, and it is flat.
		async level({
			collectionId = null,
			parentId = null,
			cursor = null,
			limit = 50
		} = {}) {
			const isTemplates = collectionId === note_ui_documentList.TEMPLATES_SECTION;
			try {
				const response = await main_core.ajax.runAction(ACTION_LEVEL, {
					data: {
						collectionId: isTemplates ? null : collectionId,
						parentId: isTemplates ? null : parentId,
						cursor: cursor || null,
						limit,
						...(isTemplates ? {
							section: note_ui_documentList.TEMPLATES_SECTION
						} : {})
					}
				});
				return note_ui_documentList.normalizeLevel(response?.data);
			} catch (error) {
				throw this.#toServiceError(error);
			}
		}

		/**
		 * Top levels of several sections at once - the ones the reader scrolled to, past those whose
		 * content travelled with the list. The answer carries the map in the shape the section list
		 * carries it, so both are read by the same parser.
		 *
		 * A section the answer does not name is one there was nothing to answer for: an id naming no
		 * base, a base this reader may not see, one purged between the two requests. That is not an
		 * error, and the caller reads the absence as such.
		 */
		async levels({
			collectionIds = [],
			limit = 50
		} = {}) {
			// The batch names bases; the section of the templates is read on its own and joins the answer.
			const bases = collectionIds.filter(id => id !== note_ui_documentList.TEMPLATES_SECTION);
			const templates = bases.length === collectionIds.length ? null : this.level({
				collectionId: note_ui_documentList.TEMPLATES_SECTION,
				limit
			});
			try {
				const response = bases.length > 0 ? await main_core.ajax.runAction(ACTION_LEVELS, {
					data: {
						collectionIds: bases,
						limit
					}
				}) : null;
				const levels = note_ui_documentList.normalizePreloadedLevels(response?.data?.levels);
				return templates === null ? levels : {
					...levels,
					[note_ui_documentList.TEMPLATES_SECTION]: await templates
				};
			} catch (error) {
				void templates?.catch(() => {});
				throw error instanceof RecycleBinServiceError ? error : this.#toServiceError(error);
			}
		}
		async restoreDocument(recycleBinId, targetCollectionId = null) {
			const data = {
				recycleBinId
			};
			if (targetCollectionId !== null && targetCollectionId !== undefined) {
				data.targetCollectionId = Number(targetCollectionId);
			}
			const payload = await this.#client.run(ACTION_RESTORE, data);
			return {
				documentId: Number(payload?.documentId) || 0
			};
		}
		async getStats() {
			const data = await this.#client.run(ACTION_STATS);
			return {
				total: Number(data?.total) || 0,
				orphanCount: Number(data?.orphanCount) || 0
			};
		}
		async restoreAll({
			orphanTargetCollectionId = null
		} = {}) {
			const data = {};
			if (orphanTargetCollectionId !== null && orphanTargetCollectionId !== undefined) {
				data.orphanTargetCollectionId = Number(orphanTargetCollectionId);
			}
			const payload = await this.#client.run(ACTION_RESTORE_ALL, data);
			return {
				// Bases count as units of the restore exactly as they do in the selection: the
				// emptying takes a base away as one, and the restore brings it back as one.
				restoredCount: (Number(payload?.restored) || 0) + (Number(payload?.restoredCollections) || 0),
				skippedOrphan: Number(payload?.skippedOrphan) || 0,
				restoredCollections: Number(payload?.restoredCollections) || 0,
				failedCollections: Array.isArray(payload?.failedCollections) ? payload.failedCollections : []
			};
		}
		async hardDeleteDocument(recycleBinId) {
			const data = await this.#client.run(ACTION_HARD_DELETE, {
				recycleBinId
			});
			return {
				documentId: Number(data?.documentId) || 0
			};
		}
		async hardDeleteCollection(collectionId) {
			const data = await this.#client.run(ACTION_HARD_DELETE_COLLECTION, {
				collectionId: Number(collectionId)
			});
			return {
				deletedCount: Number(data?.deleted) || 0
			};
		}

		// The bin is emptied one request-sized slice at a time: `completed` is false when the server
		// stopped on its budget and part of the bin is still there.
		async empty() {
			const data = await this.#client.run(ACTION_EMPTY);
			return {
				deletedCount: Number(data?.deleted) || 0,
				completed: data?.completed !== false
			};
		}

		// One question per operation, so one call per operation: every record of the batch is
		// restored into the same target.
		/**
		 * Restore of a selection. Whole knowledge bases travel with it: the reader made one choice, so
		 * it is one call, and a base is one unit of it however many documents lie inside.
		 */
		async restore(recycleBinIds, target = null, collectionIds = []) {
			const entryIds = this.#normalizeIds(recycleBinIds);
			const baseIds = this.#normalizeIds(collectionIds);
			try {
				const response = await main_core.ajax.runAction(ACTION_RESTORE_WITH_TARGET, {
					data: {
						entryIds,
						target,
						collectionIds: baseIds
					}
				});
				const payload = response?.data ?? {};
				const restoredIds = Array.isArray(payload.restoredIds) ? payload.restoredIds : [];
				const restoredCollectionIds = Array.isArray(payload.restoredCollectionIds) ? payload.restoredCollectionIds : [];
				// A base that stayed where it was, named with the reason. It is not a failure of the call -
				// what did come back came back - so it travels in the answer instead of an exception.
				const failedCollections = Array.isArray(payload.failedCollections) ? payload.failedCollections : [];

				// The answer names what came back, and the difference from what was asked for is the
				// tail that did not: a record already swept away by the cleanup agent, for one. The
				// caller reports that tail instead of quietly returning less than was selected.
				const outcome = this.#parseOutcome({
					processedCount: restoredIds.length + restoredCollectionIds.length,
					skippedCount: Math.max(entryIds.length - restoredIds.length, 0) + Math.max(baseIds.length - restoredCollectionIds.length, 0)
				});
				return {
					...outcome,
					baseCount: restoredCollectionIds.length,
					restoredCollectionIds,
					failedCollections
				};
			} catch (error) {
				throw this.#withPartialOutcome(error);
			}
		}

		// API-04
		// `withNested` is the answer to the checkbox of the confirmation: off, only the records named
		// here go; on, the server unfolds what lies inside each of them.
		/**
		 * Whole knowledge bases travel with the selection here too, and a base goes away with everything
		 * inside it. What the request did not reach stays in the bin: `completed` says so.
		 */
		async hardDeleteMany(recycleBinIds, withNested = false, collectionIds = []) {
			const entryIds = this.#normalizeIds(recycleBinIds);
			const baseIds = this.#normalizeIds(collectionIds);
			try {
				const response = await main_core.ajax.runAction(ACTION_HARD_DELETE_MANY, {
					data: {
						recycleBinIds: entryIds,
						withNested: withNested ? 1 : 0,
						collectionIds: baseIds
					}
				});
				const payload = response?.data ?? {};
				const deletedCollectionIds = Array.isArray(payload.deletedCollectionIds) ? payload.deletedCollectionIds : [];
				// A base held by an operation somebody else started stays where it is; the rest of the
				// selection went away, so this travels in the answer instead of an exception.
				const failedCollections = Array.isArray(payload.failedCollections) ? payload.failedCollections : [];
				const outcome = this.#parseOutcome(payload.outcome);
				return {
					...outcome,
					processedCount: outcome.processedCount + deletedCollectionIds.length,
					baseCount: deletedCollectionIds.length,
					deletedCollectionIds,
					failedCollections,
					// Absent for a selection of records alone: nothing there outgrows one request.
					completed: payload.completed !== false
				};
			} catch (error) {
				throw this.#withPartialOutcome(error);
			}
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

		// Orphan double-signal: the server both refuses (code ORPHAN_TARGET_REQUIRED) and reports what it
		// did manage to do. The refusal keeps the whole answer, so the partial outcome is taken from there
		// and put on the error - the orphan retry must not discard progress.
		#withPartialOutcome(error) {
			const rawOutcome = main_core.Type.isPlainObject(error?.response?.data) ? error.response.data.outcome : null;
			if (main_core.Type.isPlainObject(rawOutcome)) {
				error.outcome = this.#parseOutcome(rawOutcome);
			}
			return error;
		}
		#toServiceError(error) {
			if (main_core.Type.isPlainObject(error)) {
				const errors = Array.isArray(error?.errors) ? error.errors : [];
				for (const item of errors) {
					if (!main_core.Type.isPlainObject(item)) {
						continue;
					}
					const message = main_core.Type.isStringFilled(item.message) ? item.message : '';
					const code = main_core.Type.isStringFilled(item.code) ? item.code : '';
					if (message || code) {
						return new RecycleBinServiceError(message, code);
					}
				}
				if (main_core.Type.isStringFilled(error.message)) {
					return new RecycleBinServiceError(error.message);
				}
			}
			return new RecycleBinServiceError('Recycle bin request failed');
		}
	}

	function openBulkRestorePopup(options) {
		const total = Math.max(0, Number(options?.total) || 0);
		const orphanCount = Math.max(0, Number(options?.orphanCount) || 0);
		const hasOrphans = orphanCount > 0;
		const onCreateCollection = main_core.Type.isFunction(options?.onCreateCollection) ? options.onCreateCollection : null;
		const canCreateCollection = Boolean(options?.canCreateCollection && onCreateCollection);
		return new Promise(resolve => {
			let isResolved = false;
			let restoreButton = null;
			const finish = value => {
				if (isResolved) {
					return;
				}
				isResolved = true;
				resolve(value);
			};
			const headlineNode = main_core.Tag.render`
			<div class="note-recyclebin-bulk-popup-text"></div>
		`;
			headlineNode.textContent = buildHeadline(total);
			const orphanHintNode = hasOrphans ? main_core.Tag.render`<div class="note-recyclebin-bulk-popup-hint"></div>` : null;
			if (orphanHintNode) {
				orphanHintNode.textContent = buildOrphanHint(orphanCount);
			}
			const getSelectedCollectionId = () => {
				const selected = picker ? picker.getSelectedCollection() : null;
				return selected ? selected.id : 0;
			};
			const updateRestoreState = () => {
				if (!restoreButton) {
					return;
				}
				if (!hasOrphans) {
					restoreButton.setDisabled(false);
					return;
				}
				restoreButton.setDisabled(getSelectedCollectionId() <= 0);
			};

			// Selector is only shown when part of the selection has lost its source collection.
			const picker = hasOrphans ? note_ui_collectionPicker.createCollectionSelector({
				placeholder: main_core.Loc.getMessage('NOTE_RECYCLEBIN_ORPHAN_POPUP_PLACEHOLDER') || '',
				accessLevel: 'manage',
				mobileDropdownHeight: 240,
				allowCreateItem: canCreateCollection,
				createFooterLabel: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_FOOTER_CREATE') || '',
				onItemCreateAsync: onCreateCollection,
				confirmAfterCreate: true,
				onSelectionChange: () => updateRestoreState()
			}) : null;
			const content = main_core.Tag.render`
			<div class="note-recyclebin-bulk-popup-content">
				${headlineNode}
				${orphanHintNode}
				${picker ? picker.node : ''}
			</div>
		`;
			restoreButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || '',
				dataset: {
					testid: 'note-dialog-confirm'
				},
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				disabled: hasOrphans,
				onclick: () => {
					if (hasOrphans) {
						const id = getSelectedCollectionId();
						if (id <= 0) {
							return;
						}
						finish({
							confirmed: true,
							orphanTargetCollectionId: id
						});
					} else {
						finish({
							confirmed: true,
							orphanTargetCollectionId: null
						});
					}
					dialog.hide();
				}
			});
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_CANCEL') || '',
				dataset: {
					testid: 'note-dialog-cancel'
				},
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				useAirDesign: true,
				onclick: () => {
					finish({
						confirmed: false,
						orphanTargetCollectionId: null
					});
					dialog.hide();
				}
			});
			const dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_POPUP_TITLE') || '',
				content,
				hasOverlay: true,
				overlay: true,
				width: 480,
				centerButtons: [restoreButton, cancelButton],
				events: {
					onAfterShow: () => {
						if (picker) {
							picker.applyTheme();
						}
						updateRestoreState();
					},
					onHide: () => {
						if (picker) {
							picker.destroy();
						}
						finish({
							confirmed: false,
							orphanTargetCollectionId: null
						});
					}
				}
			});
			note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
			dialog.show();
		});
	}
	function buildHeadline(total) {
		return (main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_POPUP_TEXT_MSGVER_1') || '').replace('#COUNT#', String(total));
	}
	function buildOrphanHint(orphanCount) {
		return (main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_POPUP_ORPHAN_HINT') || '').replace('#COUNT#', String(orphanCount));
	}

	/**
	 * Where to put a document whose base is not there to take it.
	 *
	 * The question is asked once per operation, not once per document: a batch out of one deleted base
	 * shares one answer.
	 */
	async function openOrphanRestorePopup(options = {}) {
		const documentTitle = String(options?.documentTitle || '');
		const bodyOverride = String(options?.bodyText || '');
		const onCreateCollection = main_core.Type.isFunction(options?.onCreateCollection) ? options.onCreateCollection : null;
		const canCreateCollection = Boolean(options?.canCreateCollection && onCreateCollection);
		const picked = await note_ui_collectionPicker.openCollectionPicker({
			title: main_core.Loc.getMessage('NOTE_RECYCLEBIN_ORPHAN_POPUP_TITLE') || '',
			description: bodyOverride || buildBodyText(documentTitle),
			placeholder: main_core.Loc.getMessage('NOTE_RECYCLEBIN_ORPHAN_POPUP_PLACEHOLDER') || '',
			primaryLabel: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE') || '',
			cancelLabel: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_CANCEL') || '',
			accessLevel: 'manage',
			canCreateCollection,
			createFooterLabel: main_core.Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_FOOTER_CREATE') || '',
			onCreateCollection,
			confirmAfterCreate: true
		});
		return picked === null ? null : {
			kind: 'collection',
			collectionId: Number(picked.collectionId) || 0,
			collectionTitle: String(picked.collectionTitle || '')
		};
	}
	function buildBodyText(documentTitle) {
		return (main_core.Loc.getMessage('NOTE_RECYCLEBIN_ORPHAN_POPUP_TEXT_MSGVER_1') || '').replace('#DOCUMENT#', documentTitle);
	}

	const PAGE_SIZE = 50;

	// Pushes that move something in or out of the recycle bin. The payload is not applied as data -
	// it is a reason to re-read the section, otherwise the counter of a collapsed section lies
	// silently: in a flat list the drift was visible, here it is not. A whole base moves the same way:
	// it arrives in the bin as a section of its own, and leaves it restored or gone for good.
	const TRASH_PULL_COMMANDS = new Set(['documentDelete', 'documentRestore', 'documentHardDelete', 'collectionDelete', 'collectionRestoreFromBin', 'collectionHardDelete']);

	// How long a burst of server events is collected before the page re-reads the list once.
	const REMOTE_RELOAD_DELAY_MS = 400;

	// A bulk operation touching more branches than this re-reads the page instead of asking for a
	// level per branch: the fan-out grows with the selection, the re-read does not.
	const MAX_LEVEL_REFRESH_FAN_OUT = 8;
	const NoteRecycleBinPageComponent = {
		name: 'NoteRecycleBinPage',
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
				selection: note_ui_documentList.createSelection(),
				// "Select all" latch: routes bulk restore/hard-delete to the over-section endpoints
				// (restoreAll/empty). Any manual toggle drops it.
				allSelected: false,
				// The set began as "select all" and was trimmed by hand since. It goes by the ticked records
				// alone: the cards left unticked inside a ticked branch must not come back through it.
				pickedFromAll: false,
				bulkBusy: false
				// The base whose return is in flight - its action waits for the answer.
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			isMobile() {
				return Boolean(this.sidebarState?.isMobile);
			},
			canCreateCollection() {
				return Boolean(this.sidebarState?.permissions?.canEditCollections);
			},
			selectedCount() {
				return this.selection.count;
			},
			// The bulk actions panel stands in for the heading while anything is picked.
			bulkPanelShown() {
				return this.selectedCount > 0;
			},
			selectedCollectionCount() {
				return this.selection.collectionIds.length;
			},
			// Bases picked whole, for the cards drawn under them: they are ticked because the base is
			// going back, not because they are in the selection themselves.
			coveredCollectionIds() {
				return new Set(this.selection.collectionIds);
			},
			// Destroying for good is not offered for a whole base from a list: what is going away has to
			// be visible before it goes, and that is the page of the base. The button stays where it is
			// and says so - it may not run over the documents alone and call that the selection.
			showSelectButton() {
				return !this.hasError && this.hasItems;
			},
			// Top-level nodes of every section that is loaded - the units of selection and of the
			// "select all" latch. What lies deeper inside a branch the server unfolds itself.
			loadedRoots() {
				return this.sections.flatMap(section => this.tree.children({
					collectionId: note_ui_documentList.sectionLevelId(section),
					documentId: null
				}));
			},
			// What one press of "select all" amounts to: every record on screen, the open levels inside
			// the branches included. A base lying in the bin is one unit here and its content is not named
			// at all: the server refuses a record whose base is in the bin, and the pre-flight of the
			// restore refuses the whole selection because of it.
			selectableUnits() {
				const units = [];
				for (const section of this.sections) {
					const collectionId = note_ui_documentList.sectionLevelId(section);
					if (this.isTrashedBase(section)) {
						units.push({
							kind: note_ui_documentList.KIND_COLLECTION,
							collectionId
						});
						continue;
					}
					for (const node of this.sectionVisibleNodes(collectionId)) {
						units.push(this.selectionUnit(node));
					}
				}
				return units;
			},
			hasUnloadedPages() {
				return this.sections.some(section => Boolean(this.tree.level(note_ui_documentList.sectionLevelId(section), null).cursor));
			},
			// What the panel reads as "all selected": the press of the button, or a pick by hand that
			// leaves nothing out - every section loaded, every branch open and read to the end, and every
			// unit of it ticked. A base in the bin is whole by itself.
			allSelectedShown() {
				if (this.allSelected) {
					return true;
				}
				const units = this.selectableUnits;
				return !this.hasMoreSections && !this.hasUnloadedPages && units.length > 0 && this.sections.every(section => this.isTrashedBase(section) || note_ui_documentList.isWhollyShown(this.tree, this.tree.children({
					collectionId: note_ui_documentList.sectionLevelId(section),
					documentId: null
				}))) && units.every(unit => this.selection.has(unit));
			},
			titleText() {
				return main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_TITLE') || '';
			},
			breadcrumbRoot() {
				return main_core.Loc.getMessage('NOTE_RECYCLEBIN_BREADCRUMB_ROOT') || '';
			},
			subtitleText() {
				return main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_SUBTITLE') || '';
			},
			emptyHint() {
				return main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_HINT') || '';
			},
			moreMenuLabel() {
				return main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_MORE_LABEL') || '';
			},
			hasItems() {
				return this.sections.length > 0;
			},
			headerMenuItems() {
				const items = [];
				items.push({
					text: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || '',
					iconModifier: 'o-undo',
					testId: 'note-trash-menu-restore-all',
					disabled: this.restoringAll || this.loading,
					onClick: () => {
						void this.onRestoreAll();
					}
				});
				items.push({
					text: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_ACTION') || '',
					iconModifier: 'o-trashcan',
					testId: 'note-trash-menu-delete-all',
					danger: true,
					disabled: this.emptyingTrash || this.loading,
					onClick: () => {
						void this.onEmptyTrash();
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
			// "Select all" names the whole bin, so a unit that comes into view after the press - the next
			// page of a section, a section of its own, a branch opened - arrives ticked like the rest.
			selectableUnits(units) {
				if (!this.allSelected || !this.selection.mode) {
					return;
				}
				for (const unit of units) {
					if (!this.selection.has(unit)) {
						this.selection.add(unit);
					}
				}
			}
		},
		created() {
			this.service = new RecycleBinService();
			this.actionMenuService = ui_vue3.markRaw(new note_ui_actionMenu.ActionMenuService({
				popupClass: 'note-action-menu'
			}));
			this.pullUnsubscribe = null;
			this.remoteReloadTimer = null;
			void this.loadSections();
			this.subscribeToServerEvents();
			this.shellHeader = note_ui_mobileBridge.createPageShellHeader('recyclebin');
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
					name: 'recyclebin'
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

					// The order of the sections is the server's: the recycle bin goes by the freshness
					// of the last operation, and the page does not re-sort what it was given.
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
			// The next page of bases. It is appended and never re-sorted: the order is the server's, and
			// the cursor continues it.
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
			// The records are out of the bin and the page knows exactly which: they leave their levels,
			// and the counters of their bases go down with them. Not a single request.
			applyRemoval(entries) {
				const removed = new Map();
				for (const entry of entries) {
					const collectionId = entry.collectionId ?? null;
					// The header counts what lies at the top of a section, so a record taken out of the
					// depth of a branch changes nothing there. Read before the removal forgets the parent.
					const atTop = this.tree.parentOf(collectionId, entry.documentId) === null;
					this.tree.remove(collectionId, entry.documentId);
					if (atTop) {
						const key = collectionId ?? 'none';
						removed.set(key, (removed.get(key) || 0) + 1);
					}
				}
				this.sections = this.sections.map(section => {
					const gone = removed.get(note_ui_documentList.sectionLevelId(section) ?? 'none') || 0;
					return gone === 0 ? section : {
						...section,
						count: Math.max(0, (Number(section.count) || 0) - gone)
					};
				})
				// A base whose last record left the bin leaves the list with it - unless the base itself
				// is in the bin. That section stands for the base and is the only way back to it, so it
				// stays with a counter of zero, exactly as the server draws it.
				.filter(section => (Number(section.count) || 0) > 0 || section.state === 'trashed');
			},
			// What an operation of this page leaves stale: the levels the records sat in, and the list of
			// sections with its counters. That is two requests, and the branches the reader opened stay
			// open - re-reading the page whole would close all of them and ask for one level per base.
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
					// The records are out of the bin (or out of existence): what was loaded under them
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
				if (!TRASH_PULL_COMMANDS.has(command)) {
					return;
				}

				// The payload is not applied as data - it is a reason to re-read. Only the touched base
				// is dropped: an alien deletion in another base must not collapse an open tree here.
				this.tree.reset(Number(params.collectionId) || null);
				this.scheduleRemoteReload();
			},
			// One operation elsewhere arrives as a burst of pushes - one per base, and a restore adds a
			// second one per document. They mean the same thing, so they cost one re-read between them.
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
				// `id` is the recycle-bin record id; the pair (base, document) says which node it is.
				const entry = {
					id: Number(id) || 0,
					collectionId: this.levelOf(id, collectionId),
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
			onSectionSelect({
				collectionId,
				state,
				selected
			}) {
				if (!this.selection.mode) {
					this.selection.enter();
				}
				const units = collectionId !== null && state === 'trashed' ? [{
					kind: note_ui_documentList.KIND_COLLECTION,
					collectionId
				}] : this.sectionVisibleNodes(collectionId ?? null).map(node => this.selectionUnit(node));
				for (const unit of units) {
					if (selected) {
						this.selection.add(unit);
					} else {
						this.selection.remove(unit);
					}
				}
				if (this.selection.count === 0) {
					this.resetSelection();
					return;
				}

				// A header tick is a tick by hand too: it names the cards of one section, not the bin.
				this.allSelected = false;
			},
			// What the header of a section shows: nothing of it picked, some of it, or all of it.
			sectionSelectionState(section) {
				const collectionId = note_ui_documentList.sectionLevelId(section);
				if (collectionId !== null && section?.state === 'trashed') {
					return this.selection.has({
						kind: note_ui_documentList.KIND_COLLECTION,
						collectionId
					}) ? 'all' : 'none';
				}
				const nodes = this.sectionVisibleNodes(collectionId);
				if (nodes.length === 0) {
					return 'none';
				}
				const picked = nodes.filter(node => this.selection.has(node)).length;
				if (picked === 0) {
					return 'none';
				}
				return picked === nodes.length ? 'all' : 'partial';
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
				this.selection.set(this.selectableUnits);
			},
			// hasChildren travels with the pick: the confirmation reads it to decide whether to offer the
			// branch at all, and a record without it would look like a leaf.
			selectionUnit(node) {
				return {
					id: Number(node.id) || 0,
					collectionId: this.levelOf(node.id, node.collectionId),
					documentId: node.documentId,
					hasChildren: node.hasChildren === true
				};
			},
			// A template names no base, like an orphan, but its card lies in the section of the templates and
			// the levels of the page know it by that section.
			levelOf(id, collectionId) {
				if ((collectionId ?? null) !== null) {
					return collectionId;
				}
				const inTemplates = this.tree.children({
					collectionId: note_ui_documentList.TEMPLATES_SECTION,
					documentId: null
				}).some(node => Number(node.id) === Number(id));
				return inTemplates ? note_ui_documentList.TEMPLATES_SECTION : null;
			},
			// The cards of one section on screen: its top level and every level open under it.
			sectionVisibleNodes(collectionId) {
				return note_ui_documentList.collectVisibleNodes(this.tree, this.tree.children({
					collectionId,
					documentId: null
				}));
			},
			isTrashedBase(section) {
				return (section?.collectionId ?? null) !== null && section?.state === 'trashed';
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
				} else if (type === 'hardDelete') {
					void this.runHardDelete();
				}
			},
			async runRestore() {
				// "Select all" reuses the over-section restore (orphan-aware, covers unloaded records).
				if (this.allSelected) {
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
				if (ids.length === 0 && collectionIds.length === 0) {
					return;
				}
				await this.restoreSelection(ids, collectionIds);
			},
			// Which of the selected records are orphans - the ones whose knowledge base is gone for good.
			// They are exactly the content of the technical section, so the card needs no flag of its
			// own: lying there IS the answer - at any depth of it, as a branch opened there is ticked by
			// "select all" too. Read BEFORE restoring, so the target is asked for first.
			selectionOrphanIds(recycleBinIds) {
				const orphanIds = new Set(this.sectionVisibleNodes(null).map(node => Number(node.id)));
				return recycleBinIds.map(id => Number(id)).filter(id => orphanIds.has(id));
			},
			async restoreSelection(recycleBinIds, collectionIds = []) {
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
				if (orphanIds.length > 0) {
					target = await this.askRestoreTarget();
					if (!target) {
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
				try {
					// Two phases, because the restore target applies to every record of the call it is passed
					// with: records whose own base is alive go back to it in a call without a target, the
					// orphans in a call with one. Both calls run only after the popup was confirmed.
					const targetedIdSet = new Set(orphanIdSet);
					const plainIds = recycleBinIds.map(id => Number(id)).filter(id => !targetedIdSet.has(id));
					const targetedIds = recycleBinIds.map(id => Number(id)).filter(id => targetedIdSet.has(id));

					// The bases travel with the untargeted phase: a base goes back to where it was, and the
					// target names a destination for homeless documents alone. Sent even when no plain
					// record was picked, so a selection of bases only is still one call.
					if (plainIds.length > 0 || collectionIds.length > 0) {
						lastOutcome = await this.service.restore(plainIds, null, collectionIds);
						totalProcessed += Number(lastOutcome?.processedCount) || 0;
						totalSkipped += Number(lastOutcome?.skippedCount) || 0;
						totalBases += Number(lastOutcome?.baseCount) || 0;
						this.reportFailedCollections(lastOutcome?.failedCollections);
					}
					if (targetedIds.length > 0) {
						lastOutcome = await this.service.restore(targetedIds, this.toRestoreTarget(target));
						totalProcessed += Number(lastOutcome?.processedCount) || 0;
						totalSkipped += Number(lastOutcome?.skippedCount) || 0;
					}
					applied = {
						...(lastOutcome || {}),
						processedCount: totalProcessed,
						skippedCount: totalSkipped,
						baseCount: totalBases
					};
					this.finishRestore(applied);
				} catch (error) {
					// The phase that went through is not undone by the one that failed: its records are out
					// of the bin, and the reader has to be told so - otherwise the selection still holds them
					// and the next press sends them again. `applied` stays null all the same: the counts of a
					// half-done operation say nothing about which levels are stale, so they are re-read.
					if (totalProcessed > 0) {
						this.finishRestore({
							...(lastOutcome || {}),
							processedCount: totalProcessed,
							skippedCount: totalSkipped,
							baseCount: totalBases
						});
					}
					this.showBulkError(error);
				} finally {
					this.bulkBusy = false;
					await this.refreshAfterBulk(affected, applied);
				}
			},
			// Bases that stayed in the bin although they were picked: past their retention, already being
			// destroyed, or held by an operation somebody else started. Said out loud - the count of what
			// came back would otherwise be the only sign, and it says nothing about which.
			reportFailedCollections(failed) {
				const count = Array.isArray(failed) ? failed.length : 0;
				if (count === 0) {
					return;
				}
				this.showErrorToast(main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_RESTORE_COLLECTIONS_FAILED', {
					'#COUNT#': count
				}) || '');
			},
			// The tail of a restore, whether or not every phase of it went through: the reader is told
			// what landed, the sidebar learns the tree grew back, and the selection lets go of records
			// that are no longer in the bin.
			finishRestore(outcome) {
				this.reportRestoreOutcome(outcome, false);
				if ((Number(outcome?.processedCount) || 0) > 0) {
					this.emitBulkRestored();
				}
				this.resetSelection();
			},
			// One question per operation: asked here, outside the loop of records, so a batch of orphans
			// is answered once.
			askRestoreTarget() {
				return openOrphanRestorePopup({
					bodyText: main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_ORPHAN_TARGET_TEXT') || '',
					canCreateCollection: this.canCreateCollection,
					onCreateCollection: name => this.createCollectionForRestore(name)
				});
			},
			async createCollectionForRestore(name) {
				try {
					return await this.service.createCollection(name);
				} catch (error) {
					this.showErrorToast(error?.message || main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '');
					return null;
				}
			},
			// The answer of the popup in the shape the restore action asks for.
			toRestoreTarget(choice) {
				return choice === null ? null : {
					kind: 'collection',
					collectionId: Number(choice.collectionId) || 0
				};
			},
			async runHardDelete() {
				if (this.allSelected) {
					await this.onEmptyTrash();
					this.resetSelection();
					return;
				}
				if (this.selection.count === 0) {
					return;
				}

				// reinforced confirm - hard delete is permanent and cannot be undone. The
				// checkbox is offered only when something is actually nested inside the pick, and it
				// starts off: an irreversible deletion takes exactly what was ticked unless asked to
				// take more.
				// A base goes away with everything inside it, and the question says so: what the reader
				// ticked is a base, not the articles they can see under it.
				const collectionIds = this.selection.collectionIds;
				const message = collectionIds.length > 0 ? main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_MESSAGE_BASES') : main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_MESSAGE');
				const confirmed = await this.confirm({
					title: main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_TITLE') || '',
					message: message || '',
					okText: main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_ACTION') || '',
					danger: true,
					// A "select all" trimmed by hand goes by the ticked records: that is the answer already.
					nested: this.selectionHasBranch() && !this.pickedFromAll ? {
						initial: false
					} : null
				});
				if (!confirmed) {
					return;
				}
				const withNested = confirmed.withNested === true;
				const ids = this.selectionRootIds(withNested);
				if (ids.length === 0 && collectionIds.length === 0) {
					return;
				}

				// Same as the restore: the levels to re-read are known from the pick, which the success
				// path is about to drop.
				const affected = this.selection.list;
				this.bulkBusy = true;
				let applied = null;
				try {
					applied = await this.service.hardDeleteMany(ids, withNested, collectionIds);
					// A base carries every document it ever had, so a selection of them can outgrow one
					// request. What is left keeps its place in the bin and the reader is told to repeat
					// rather than left believing it is gone.
					if (applied?.completed === false) {
						this.showErrorToast(main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_HARD_DELETE_PARTIAL') || '');
					} else {
						this.reportRestoreOutcome(applied, false, 'delete');
					}
					this.resetSelection();
				} catch (error) {
					this.showBulkError(error);
				} finally {
					this.bulkBusy = false;
					await this.refreshAfterBulk(affected, applied);
				}
			},
			emitBulkRestored() {
				main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.DOCUMENTS_BULK_RESTORED, new main_core_events.BaseEvent({
					data: {
						restoredCollections: []
					}
				}));
			},
			reportRestoreOutcome(outcome, orphanPending, action = 'restore') {
				if (outcome?.limitExceeded) {
					this.showErrorToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');
					return;
				}
				const processed = Number(outcome?.processedCount) || 0;
				const skipped = Number(outcome?.skippedCount) || 0;
				const noAccess = Number(outcome?.skippedByAccessCount) || 0;
				const orphan = Number(outcome?.skippedOrphanCount) || 0;
				if (processed === 0) {
					// A pending-orphan restore isn't a failure: nothing landed yet because the user
					// still has to pick a target — keep the explanatory line instead of "no access".
					if (orphanPending && orphan > 0) {
						this.showSuccessToast(main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_ORPHAN_PENDING') || '');
					} else if (skipped > 0 && noAccess === skipped) {
						this.showErrorToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL') || '');
					} else {
						this.showSuccessToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_NOTHING') || '');
					}
					return;
				}
				this.showSuccessToast(this.outcomeLine(action, processed, skipped, Number(outcome?.baseCount) || 0));

				// Orphan tail is a self-contained sentence shown as its own toast, never glued onto
				// the result line. Currently unreachable — all callers pass orphanPending=false.
				if (orphanPending && orphan > 0) {
					this.showSuccessToast(main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_ORPHAN_PENDING') || '');
				}
			},
			// One whole phrase per shape of the result: articles alone, bases alone, or both, each with
			// or without a skipped tail. A base is one unit of processedCount, but it is not an article.
			outcomeLine(action, processed, skipped, baseCount) {
				const bases = Math.min(baseCount, processed);
				const articles = processed - bases;
				const restore = action !== 'delete';
				if (bases === 0) {
					if (skipped === 0) {
						const key = restore ? 'NOTE_DOCUMENT_LIST_BULK_DONE_RESTORE' : 'NOTE_RECYCLEBIN_BULK_DONE_DELETE';
						return main_core.Loc.getMessagePlural(key, processed, {
							'#COUNT#': processed
						});
					}
					const key = restore ? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_RESTORE' : 'NOTE_RECYCLEBIN_BULK_PARTIAL_DELETE';
					return main_core.Loc.getMessagePlural(key, processed, {
						'#DONE#': processed,
						'#SKIPPED#': skipped
					});
				}
				if (articles === 0) {
					if (skipped === 0) {
						const key = restore ? 'NOTE_RECYCLEBIN_BULK_DONE_RESTORE_BASES' : 'NOTE_RECYCLEBIN_BULK_DONE_DELETE_BASES';
						return main_core.Loc.getMessagePlural(key, bases, {
							'#COUNT#': bases
						});
					}
					const key = restore ? 'NOTE_RECYCLEBIN_BULK_PARTIAL_RESTORE_BASES' : 'NOTE_RECYCLEBIN_BULK_PARTIAL_DELETE_BASES';
					return main_core.Loc.getMessagePlural(key, bases, {
						'#DONE#': bases,
						'#SKIPPED#': skipped
					});
				}
				const replacements = {
					'#BASES#': bases,
					'#ARTICLES#': articles,
					'#SKIPPED#': skipped
				};
				if (skipped === 0) {
					const key = restore ? 'NOTE_RECYCLEBIN_BULK_DONE_RESTORE_MIXED' : 'NOTE_RECYCLEBIN_BULK_DONE_DELETE_MIXED';
					return main_core.Loc.getMessage(key, replacements) || '';
				}
				const key = restore ? 'NOTE_RECYCLEBIN_BULK_PARTIAL_RESTORE_MIXED' : 'NOTE_RECYCLEBIN_BULK_PARTIAL_DELETE_MIXED';
				return main_core.Loc.getMessage(key, replacements) || '';
			},
			showBulkError(error) {
				const code = String(error?.code || '');
				if (code === 'NOTE_BULK_LIMIT_EXCEEDED') {
					this.showErrorToast(main_core.Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') || '');
					return;
				}
				this.showErrorToast(error?.message || main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '');
			},
			async onRestoreAll() {
				if (this.restoringAll) {
					return;
				}
				let stats;
				try {
					stats = await this.service.getStats();
				} catch (error) {
					this.showErrorToast(error?.message || '');
					return;
				}
				if (stats.total <= 0) {
					return;
				}
				let orphanTargetCollectionId = null;
				if (stats.orphanCount > 0) {
					const popupResult = await openBulkRestorePopup({
						total: stats.total,
						orphanCount: stats.orphanCount,
						canCreateCollection: this.canCreateCollection,
						onCreateCollection: name => this.createCollectionForRestore(name)
					});
					if (!popupResult.confirmed) {
						return;
					}
					orphanTargetCollectionId = popupResult.orphanTargetCollectionId;
				} else {
					const confirmed = await this.confirm({
						title: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || '',
						message: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_RESTORE_ALL') || '',
						okText: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL') || ''
					});
					if (!confirmed) {
						return;
					}
				}
				this.restoringAll = true;
				try {
					const {
						restoredCount,
						skippedOrphan,
						failedCollections
					} = await this.service.restoreAll({
						orphanTargetCollectionId
					});
					this.reportFailedCollections(failedCollections);
					if (restoredCount > 0) {
						main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.DOCUMENTS_BULK_RESTORED, new main_core_events.BaseEvent({
							data: {
								restoredCollections: []
							}
						}));
					}
					await this.loadSections();
					const message = (skippedOrphan > 0 ? main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL_SUCCESS_WITH_SKIPPED') || '' : main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_ALL_SUCCESS') || '').replace('#COUNT#', String(restoredCount)).replace('#SKIPPED#', String(skippedOrphan));
					this.showSuccessToast(message);
				} catch (error) {
					this.showErrorToast(error?.message || '');
				} finally {
					this.restoringAll = false;
				}
			},
			async onEmptyTrash() {
				if (this.emptyingTrash) {
					return;
				}
				const confirmed = await this.confirm({
					title: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_ACTION_TITLE') || '',
					message: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_EMPTY') || '',
					okText: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_EMPTY_ACTION_CONFIRM') || '',
					danger: true
				});
				if (!confirmed) {
					return;
				}
				this.emptyingTrash = true;
				try {
					const {
						deletedCount,
						completed
					} = await this.service.empty();
					await this.loadSections();
					// A big bin does not fit into one request: what is left stays in the list, so the
					// message says the bin is not empty yet instead of claiming it is.
					const phrase = completed ? 'NOTE_RECYCLEBIN_PAGE_EMPTY_SUCCESS' : 'NOTE_RECYCLEBIN_PAGE_EMPTY_PARTIAL';
					const message = (main_core.Loc.getMessage(phrase) || '').replace('#COUNT#', String(deletedCount));
					this.showSuccessToast(message);
				} catch (error) {
					this.showErrorToast(error?.message || '');
				} finally {
					this.emptyingTrash = false;
				}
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
					key: 'recyclebin-header',
					popupClass: 'note-action-menu',
					onClose: () => {
						this.moreMenuOpen = false;
					}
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
				text.textContent = main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_WITH_NESTED') || '';
				const label = main_core.Tag.render`<label class="ui-checkbox --size-md note-recyclebin-confirm-toggle"></label>`;
				label.classList.toggle('--checked', initial);
				label.append(input, box, text);
				main_core.Event.bind(input, 'change', () => {
					label.classList.toggle('--checked', input.checked);
					onChange(input.checked);
				});
				return label;
			},
			// Does the pick hold anything that has documents inside it? Only then is there a question
			// to ask: a handful of leaves is done the same way whatever the answer would be.
			selectionHasBranch() {
				return this.selection.list.some(entry => entry.hasChildren === true);
			},
			// What the operation is told about. With the nested ones going along, a card picked inside
			// another picked branch is already done by that branch - naming it twice makes the server
			// do the same work twice and report the second pass back as skipped.
			selectionRootIds(withNested) {
				const list = this.selection.list;
				if (!withNested) {
					return list.map(entry => Number(entry.id));
				}
				return this.tree.pickOutermost(list).map(entry => Number(entry.id));
			},
			// In the app the question is the native sheet the tree asks with: "back" closes it as a refusal.
			async confirm({
				title,
				message,
				okText,
				danger = false,
				nested = null
			}) {
				this.confirmSheetOpen = true;
				const answer = await note_ui_actionMenu.openConfirmSheet({
					title,
					message,
					confirmLabel: okText,
					destructive: danger,
					toggle: nested === null ? null : {
						label: main_core.Loc.getMessage('NOTE_RECYCLEBIN_BULK_WITH_NESTED') || '',
						value: nested.initial === true
					}
				}).finally(() => {
					this.confirmSheetOpen = false;
				});
				if (answer !== null) {
					return answer.confirmed ? {
						withNested: nested !== null && answer.value
					} : null;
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
					let withNested = nested !== null && nested.initial === true;
					const content = main_core.Tag.render`
					<div class="note-recyclebin-confirm-content">
						${String(message || '')}
					</div>
				`;
					if (nested !== null) {
						content.append(this.renderNestedToggle(withNested, next => {
							withNested = next;
						}));
					}
					// Destructive actions mirror the single-delete dialog: no red button, inverted
					// order (prominent Cancel on the left, understated action on the right).
					const okButton = new ui_buttons.Button({
						text: String(okText || ''),
						dataset: {
							testid: 'note-dialog-confirm'
						},
						size: ui_buttons.ButtonSize.LARGE,
						style: danger ? ui_buttons.AirButtonStyle.PLAIN : ui_buttons.AirButtonStyle.FILLED,
						useAirDesign: true,
						onclick: () => {
							finish({
								withNested
							});
							dialog.hide();
						}
					});
					const cancelButton = new ui_buttons.Button({
						text: main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_CONFIRM_CANCEL') || '',
						dataset: {
							testid: 'note-dialog-cancel'
						},
						size: ui_buttons.ButtonSize.LARGE,
						style: danger ? ui_buttons.AirButtonStyle.FILLED : ui_buttons.AirButtonStyle.PLAIN,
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
						centerButtons: danger ? [cancelButton, okButton] : [okButton, cancelButton],
						events: {
							onHide: () => {
								if (this.confirmDialog === dialog) {
									this.confirmDialog = null;
								}
								finish(null);
							}
						}
					});
					note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
					this.confirmDialog?.hide();
					this.confirmDialog = dialog;
					dialog.show();
				});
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
				const message = main_core.Type.isStringFilled(text) ? text : main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '';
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
	`
	};

	exports.NoteRecycleBinPageComponent = NoteRecycleBinPageComponent;
	exports.ORPHAN_TARGET_REQUIRED_CODE = ORPHAN_TARGET_REQUIRED_CODE;
	exports.RecycleBinService = RecycleBinService;
	exports.openBulkRestorePopup = openBulkRestorePopup;
	exports.openOrphanRestorePopup = openOrphanRestorePopup;

})(this.BX.Note = this.BX.Note || {}, BX, BX.Event, BX.Vue3, BX.UI, BX.UI.System, BX.UI, BX.UI.Notification, BX, BX.UI.IconSet, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX.Note.Sidebar, BX.Note.Ui, BX.Note, BX.Note, BX.Note.Ui);
//# sourceMappingURL=recyclebin.bundle.js.map

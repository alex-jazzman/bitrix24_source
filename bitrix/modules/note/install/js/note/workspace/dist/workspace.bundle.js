/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_buttons, ui_designTokens_air, ui_iconSet_outline, main_core, main_core_events, main_date, ui_vue3, ui_notification, ui_system_dialog, ui_iconSet_api_vue, ui_iconSet_solid, note_ui_documentList, note_ui_actionMenu, note_ui_mobileBridge, note_permissions, note_sidebar, note_ui_themeContext, note_ui_documentHistory, note_analytics, note_ui_emojiPicker, note_editor, note_ui_notify, note_client) {
	'use strict';

	const ACTION_LIST = 'note.infrastructure.DocumentController.listByCollection';
	const ACTION_ARCHIVE_COLLECTION = 'note.infrastructure.CollectionController.archive';
	// A base lying in the bin: brought back whole, or removed for good from its own page.
	const ACTION_RESTORE_COLLECTION = 'note.infrastructure.RecycleBinController.restoreCollection';
	const ACTION_HARD_DELETE_COLLECTION = 'note.infrastructure.RecycleBinController.hardDeleteCollection';
	const ACTION_DELETE_COLLECTION = 'note.infrastructure.CollectionController.delete';
	const ACTION_RESOLVE_BULK = 'note.infrastructure.DocumentController.resolveBulkSelection';
	const ACTION_ARCHIVE_MANY = 'note.infrastructure.DocumentController.archiveMany';
	const ACTION_DELETE_MANY = 'note.infrastructure.DocumentController.deleteMany';
	const ACTION_MOVE_MANY = 'note.infrastructure.DocumentController.moveMany';
	const ACTION_ARCHIVE_ALL = 'note.infrastructure.DocumentController.archiveAllInCollection';
	const ACTION_DELETE_ALL = 'note.infrastructure.DocumentController.deleteAllInCollection';
	const ACTION_ARCHIVE_ALL_OWNED = 'note.infrastructure.DocumentController.archiveAllOwnedInCollection';
	const ACTION_DELETE_ALL_OWNED = 'note.infrastructure.DocumentController.deleteAllOwnedInCollection';
	const ACTION_COUNT_OWNED = 'note.infrastructure.DocumentController.countOwnedInCollection';
	const ACTION_MOVE_ALL = 'note.infrastructure.DocumentController.moveAllInCollection';
	const ACTION_MOVE_ALL_OWNED = 'note.infrastructure.DocumentController.moveAllOwnedInCollection';
	const ACTION_COUNT_ALL = 'note.infrastructure.DocumentController.countInCollection';
	// The public read action. It takes no arguments at all: the visitor's link points at exactly one
	// knowledge base and the pre-filter of the contour has already checked it.
	const ACTION_PUBLIC_DESCRIPTION = 'note.external.DescriptionController.get';
	// The "All articles" tab of a visitor. Takes no knowledge base: the link points at exactly one, and
	// the pre-filter of the contour has already resolved it out of the token.
	const ACTION_PUBLIC_LIST = 'note.external.DocumentController.list';
	const SECTION_ACTIVE = 'active';

	// Outcome of a bulk operation. On limitExceeded the counters are all zero and nothing was applied.
	// deferredTail says the answer came before the work was over: the counters are of the synchronous
	// part, and the rest of the set travels in the background.

	class WorkspaceService {
		// The pages build the service themselves, so the client comes from the module point of
		// note.client instead of the constructor: the public contour substitutes it once at start.
		#client = note_client.getNoteClient();

		// A visitor gets 401 on the combat listing, so the circuit is decided here rather than in the
		// page: one reading, one place where its action is chosen.
		#publicMode = false;
		constructor({
			publicMode = false
		} = {}) {
			this.#publicMode = publicMode === true;
		}
		async list({
			collectionId,
			ownedByMe = false,
			limit = 50,
			afterCursor = null,
			rootsOnly = false
		}) {
			if (this.#publicMode) {
				return this.#listPublic({
					limit,
					afterCursor
				});
			}
			const data = await this.#client.run(ACTION_LIST, {
				collectionId,
				ownedByMe: ownedByMe ? 1 : 0,
				limit,
				afterCursor: afterCursor || null,
				rootsOnly: rootsOnly ? 1 : 0
			});
			const items = main_core.Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];
			return {
				items: items.map(doc => ({
					id: Number(doc.id) || 0,
					parentId: doc.parentId == null ? null : Number(doc.parentId),
					title: String(doc.title || ''),
					emoji: main_core.Type.isStringFilled(doc.emoji) ? doc.emoji : null,
					position: Number(doc.position) || 0,
					updatedAt: doc.updatedAt ? String(doc.updatedAt) : null,
					excerpt: String(doc.excerpt || ''),
					hasChildren: doc.hasChildren === true,
					childCount: Number(doc.childCount) || 0,
					author: main_core.Type.isPlainObject(doc.author) ? {
						id: Number(doc.author.id) || 0,
						name: String(doc.author.name || ''),
						photoUrl: doc.author.photoUrl ? String(doc.author.photoUrl) : null,
						color: doc.author.color ? String(doc.author.color) : null,
						isSystem: doc.author.isSystem === true
					} : null
				})),
				nextCursor: main_core.Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null,
				collection: this.#normalizeCollection(data?.collection)
			};
		}

		// The list of articles of a visitor is the ordinary list, asked of the public action of the same
		// name: same order, same paging, same preview under the title. It used to be flattened here out
		// of the tree of the link, and the cards came out without a preview - the tree carries none, and
		// rightly so, it is read for the panel where a preview on every node of the base is dead weight.
		//
		// What the row loses to the circuit is the author, and with it the parent and the "has nested"
		// flag: employees are not shown outside the portal, and the other two only serve actions a
		// visitor does not have.
		async #listPublic({
			limit,
			afterCursor
		}) {
			const data = await this.#client.run(ACTION_PUBLIC_LIST, {
				limit,
				afterCursor: afterCursor || null
			});
			const items = main_core.Type.isPlainObject(data) && Array.isArray(data.items) ? data.items : [];
			return {
				items: items.map(doc => ({
					id: Number(doc.id) || 0,
					parentId: null,
					title: String(doc.title || ''),
					emoji: main_core.Type.isStringFilled(doc.emoji) ? doc.emoji : null,
					position: Number(doc.position) || 0,
					updatedAt: doc.updatedAt ? String(doc.updatedAt) : null,
					excerpt: String(doc.excerpt || ''),
					hasChildren: false,
					childCount: 0,
					author: null
				})),
				nextCursor: main_core.Type.isPlainObject(data?.nextCursor) ? data.nextCursor : null,
				collection: null
			};
		}

		// The description of the knowledge base for a visitor. The answer carries exactly one content key
		// - `yjsState` for a description under collaborative editing, `markdown` for one that is not - so
		// the payload is handed over as it came and read by the key present (see extractDocumentText).
		// The hidden main document carrying the description is never named outwards.
		async getPublicDescription() {
			const data = await this.#client.run(ACTION_PUBLIC_DESCRIPTION, {});
			return main_core.Type.isPlainObject(data) ? data : {};
		}
		async archiveCollection(id) {
			await this.#client.run(ACTION_ARCHIVE_COLLECTION, {
				id: Number(id)
			});
		}
		async restoreCollection(id) {
			await this.#client.run(ACTION_RESTORE_COLLECTION, {
				collectionId: Number(id)
			});
		}

		// A base goes away one request-sized slice at a time: `completed` is false when the server
		// stopped on its budget and the base is still in the bin with the rest of its articles.
		async hardDeleteCollection(id) {
			const data = await this.#client.run(ACTION_HARD_DELETE_COLLECTION, {
				collectionId: Number(id)
			});
			return {
				deleted: Number(data?.deleted) || 0,
				completed: data?.completed !== false
			};
		}
		async deleteCollection(id) {
			await this.#client.run(ACTION_DELETE_COLLECTION, {
				id: Number(id)
			});
		}

		// API-08 dry-run: returns the true affected volume (roots + descendants) for an explicit selection.
		async resolveBulkSelection(ids, withNested) {
			const data = await this.#client.run(ACTION_RESOLVE_BULK, {
				documentIds: this.#normalizeIds(ids),
				section: SECTION_ACTIVE,
				withNested: withNested ? 1 : 0
			});
			return {
				affectedCount: Number(data?.affectedCount) || 0,
				limitExceeded: data?.limitExceeded === true,
				hasNested: data?.hasNested === true
			};
		}

		// API-01
		async archiveDocuments(ids, withNested) {
			return this.#runBulk(ACTION_ARCHIVE_MANY, {
				documentIds: this.#normalizeIds(ids),
				withNested: withNested ? 1 : 0
			});
		}

		// API-02
		async deleteDocuments(ids, withNested) {
			return this.#runBulk(ACTION_DELETE_MANY, {
				documentIds: this.#normalizeIds(ids),
				section: SECTION_ACTIVE,
				withNested: withNested ? 1 : 0
			});
		}

		// API-05, API-MOVE-SELECTED: selectedOnly leaves the unselected nested documents in the source
		// collection instead of taking the whole subtree along. `operationId` names the move in its push,
		// for the tab that made it to know it as its own.
		async moveDocuments(ids, targetCollectionId, targetParentId, selectedOnly = false, operationId = null) {
			return this.#runBulk(ACTION_MOVE_MANY, this.#withOperation({
				documentIds: this.#normalizeIds(ids),
				targetCollectionId: Number(targetCollectionId),
				targetParentId: targetParentId == null ? null : Number(targetParentId),
				selectedOnly: selectedOnly ? 1 : 0
			}, operationId));
		}

		// API-06
		async archiveAllInCollection(collectionId) {
			return this.#runBulk(ACTION_ARCHIVE_ALL, {
				collectionId: Number(collectionId)
			});
		}

		// API-07
		async deleteAllInCollection(collectionId) {
			return this.#runBulk(ACTION_DELETE_ALL, {
				collectionId: Number(collectionId)
			});
		}

		// API-OWNED-ARCHIVE
		async archiveAllOwnedInCollection(collectionId) {
			return this.#runBulk(ACTION_ARCHIVE_ALL_OWNED, {
				collectionId: Number(collectionId)
			});
		}

		// API-OWNED-DELETE
		async deleteAllOwnedInCollection(collectionId) {
			return this.#runBulk(ACTION_DELETE_ALL_OWNED, {
				collectionId: Number(collectionId)
			});
		}

		// API-OWNED-COUNT: how many documents of mine "select all" would touch in this base. The volume
		// is printed in the confirmation, so the refusal of note.client goes up untouched: it already
		// carries every code it came with, and an empty message where the server named none - which is
		// what lets the page say it in the language of the portal instead of in ours.
		async countOwnedInCollection(collectionId) {
			const data = await this.#client.run(ACTION_COUNT_OWNED, {
				collectionId: Number(collectionId)
			});
			return Number(data?.affectedCount) || 0;
		}

		// API-MOVE-ALL: every live article of the base with what lies under it; the archive and the recycle
		// bin stay where they are.
		async moveAllInCollection(collectionId, targetCollectionId, targetParentId, operationId = null) {
			return this.#runBulk(ACTION_MOVE_ALL, this.#withOperation(this.#moveAllPayload(collectionId, targetCollectionId, targetParentId), operationId));
		}

		// API-MOVE-ALL-OWNED: every document of mine in the base - alone with selectedOnly, else each top one
		// of them with what lies under it.
		async moveAllOwnedInCollection(collectionId, targetCollectionId, targetParentId, selectedOnly = true, operationId = null) {
			return this.#runBulk(ACTION_MOVE_ALL_OWNED, this.#withOperation({
				...this.#moveAllPayload(collectionId, targetCollectionId, targetParentId),
				selectedOnly: selectedOnly ? 1 : 0
			}, operationId));
		}

		// API-COUNT-ALL: the live volume of the base, printed in the confirmation of "move everything".
		async countInCollection(collectionId) {
			const data = await this.#client.run(ACTION_COUNT_ALL, {
				collectionId: Number(collectionId)
			});
			return Number(data?.affectedCount) || 0;
		}
		#moveAllPayload(collectionId, targetCollectionId, targetParentId) {
			return {
				collectionId: Number(collectionId),
				targetCollectionId: Number(targetCollectionId),
				targetParentId: main_core.Type.isNil(targetParentId) ? null : Number(targetParentId)
			};
		}
		#withOperation(data, operationId) {
			return main_core.Type.isStringFilled(operationId) ? {
				...data,
				operationId
			} : data;
		}
		async #runBulk(action, data) {
			const response = await this.#client.run(action, data);
			const outcome = response?.outcome ?? {};
			return {
				processedCount: Number(outcome.processedCount) || 0,
				skippedCount: Number(outcome.skippedCount) || 0,
				skippedByAccessCount: Number(outcome.skippedByAccessCount) || 0,
				skippedOrphanCount: Number(outcome.skippedOrphanCount) || 0,
				limitExceeded: outcome.limitExceeded === true,
				// The tail lies beside the outcome, not inside it, and only the author-scoped move of a
				// whole set ever raises it. Everywhere else it reads false.
				deferredTail: response?.deferredTail === true
			};
		}
		#normalizeIds(ids) {
			const source = ids instanceof Set ? [...ids] : Array.isArray(ids) ? ids : [];
			return source.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		}
		#normalizeCollection(raw) {
			if (!main_core.Type.isPlainObject(raw)) {
				return null;
			}
			const id = Number(raw.id);
			if (!Number.isInteger(id) || id <= 0) {
				return null;
			}
			return {
				...raw,
				id,
				name: String(raw.name ?? ''),
				position: Number.isFinite(Number(raw.position)) ? Number(raw.position) : 0,
				canEditCollection: Boolean(raw.canEditCollection),
				canManagePermissions: Boolean(raw.canManagePermissions),
				policyLevel: String(raw.policyLevel ?? 'none'),
				hasDescription: Boolean(raw.hasDescription),
				mainDocumentId: Number(raw.mainDocumentId) || 0,
				subscribed: Boolean(raw.subscribed),
				state: String(raw.state ?? 'live'),
				trashedAt: raw.trashedAt ? String(raw.trashedAt) : null,
				trashExpiresAt: raw.trashExpiresAt ? String(raw.trashExpiresAt) : null,
				trashedBy: main_core.Type.isPlainObject(raw.trashedBy) ? {
					id: Number(raw.trashedBy.id) || 0,
					name: String(raw.trashedBy.name || ''),
					photoUrl: raw.trashedBy.photoUrl ? String(raw.trashedBy.photoUrl) : null
				} : null
			};
		}
	}

	// Mirror of NoteDocumentEmbedComponent's `state-change` payload (owned by note.editor). Declared
	// locally because a cross-extension type import would have to be re-exported from the note.editor
	// facade; keep this shape in sync with the emitter.

	// Payload this panel reports up to the workspace top bar through `state-change`.

	// Renders the collection's main document (the "About" description) inline, using the shared
	// note.editor engine through NoteDocumentEmbedComponent. The edit trigger lives in the workspace
	// page "..." menu and the "Done" control in its top bar - this panel owns only the
	// document surface and reports its state upward via `state-change`, while the parent drives
	// enterEditMode()/finishEdit() through a template ref. Autosave flows through the editor's
	// collaboration provider, exactly like a regular document. The main document
	// always exists (eager-created + backfilled), so an empty description is just an empty main
	// document waiting to be filled.
	const AboutPanel = {
		name: 'NoteWorkspaceAboutPanel',
		components: {
			NoteDocumentEmbedComponent: note_editor.NoteDocumentEmbedComponent
		},
		props: {
			mainDocumentId: {
				type: Number,
				default: 0
			},
			hasDescription: {
				type: Boolean,
				default: false
			},
			canManage: {
				type: Boolean,
				default: false
			}
		},
		emits: ['open-internal-link', 'state-change'],
		data() {
			return {
				embedReady: false,
				embedError: false,
				isEditMode: false,
				isSaving: false,
				// Set true when the admin chooses to add a description for an empty (unmounted) doc: it
				// mounts the editor, then onEmbedReady enters edit on the freshly mounted surface.
				pendingEdit: false,
				// Live emptiness of the description. Seeded from hasDescription until the embed loads,
				// then driven by the editor's real content so a freshly filled/cleared description
				// switches between editor and empty state without a stale placeholder.
				contentEmpty: !this.hasDescription,
				// Document-level editability reported by the embed. Null while unknown (editor not mounted
				// or not yet reported); the collection-level `canManage` seeds the affordance until then.
				embedCanEdit: null,
				// Why saving is unavailable, or null when it is available. Reported by the embed and passed
				// on to the top bar, which owns the "Done" button this panel does not render.
				saveBlockedReason: null
			};
		},
		computed: {
			messages() {
				return {
					emptyReader: main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_EMPTY_READER') || '',
					emptyAdmin: main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_EMPTY_ADMIN') || ''
				};
			},
			hasMainDocument() {
				return Number(this.mainDocumentId) > 0;
			},
			canEdit() {
				// Before the embed reports its document-level right, fall back to the collection-level
				// seed so an empty (unmounted) description can still offer "Add description". Once the
				// editor is mounted and has reported, honor the real document-level editability so the
				// menu never offers "Edit" for a document the editor will not let this user edit.
				if (this.embedCanEdit === null) {
					return Boolean(this.canManage);
				}
				return this.embedCanEdit;
			},
			hasContent() {
				return !this.contentEmpty;
			},
			// Mount the collaborative editor only when there is content to render, the user is
			// entering/using edit mode, or a load error must stay visible. An empty description in view
			// mode skips the whole tiptap/yjs stack (provider.connect, PULL, compaction, idle tracker).
			shouldMountEmbed() {
				return this.hasMainDocument && (this.hasContent || this.isEditMode || this.pendingEdit || this.embedError);
			},
			// Empty + view: nothing to load, so the panel is ready immediately and the top bar can offer
			// "Add description". When the editor is mounted, readiness follows the embed.
			isReady() {
				return this.shouldMountEmbed ? this.embedReady : this.hasMainDocument;
			},
			// Placeholder for an empty description with nobody editing. For the unmounted empty case it
			// is driven purely by the server seed (contentEmpty), without waiting for the editor to load.
			showEmptyState() {
				if (this.embedError || this.isEditMode || this.pendingEdit) {
					return false;
				}
				if (!this.shouldMountEmbed) {
					return this.hasMainDocument && this.contentEmpty;
				}
				return this.embedReady && this.contentEmpty;
			},
			emptyText() {
				return this.canEdit ? this.messages.emptyAdmin : this.messages.emptyReader;
			}
		},
		watch: {
			mainDocumentId() {
				this.resetState();
			},
			hasDescription(next) {
				// Only the seed matters - once the embed reports real content, it owns contentEmpty.
				if (!this.embedReady) {
					this.contentEmpty = !next;
					this.emitState();
				}
			}
		},
		mounted() {
			// The top bar renders as soon as this panel mounts; hand it the initial (not-yet-ready) state.
			this.emitState();
		},
		methods: {
			resetState() {
				this.embedReady = false;
				this.embedError = false;
				this.isEditMode = false;
				this.isSaving = false;
				this.pendingEdit = false;
				this.contentEmpty = !this.hasDescription;
				this.embedCanEdit = null;
				this.saveBlockedReason = null;
				this.emitState();
			},
			emitState() {
				const payload = {
					ready: this.isReady,
					error: this.embedError,
					isEditMode: this.isEditMode,
					isSaving: this.isSaving,
					isEmpty: this.contentEmpty,
					canEdit: this.canEdit,
					saveBlockedReason: this.saveBlockedReason
				};
				this.$emit('state-change', payload);
			},
			onEmbedReady(payload) {
				this.embedReady = true;
				this.embedError = false;
				this.contentEmpty = Boolean(payload?.isEmpty);

				// Deferred-edit path: the editor was mounted because the admin chose to add a
				// description; enter edit now that the freshly mounted surface is ready.
				if (this.pendingEdit) {
					this.pendingEdit = false;
					this.$refs.embed?.enterEditMode?.();
				}
				this.emitState();
			},
			onEmbedStateChange(payload) {
				this.isEditMode = Boolean(payload?.isEditMode);
				this.isSaving = Boolean(payload?.isSaving);
				this.saveBlockedReason = payload?.saveBlockedReason ?? null;
				// Emptiness becomes authoritative only once the embed has loaded (the `ready` event
				// delivers the first payload-based value). The embed also emits `state-change` mid-load
				// when canEdit/isEditMode settle, and at that point its `contentEmpty` is still the stale
				// mount-time default (true). Trusting it here would flip contentEmpty -> true, drop
				// shouldMountEmbed, and unmount the embed before `ready` fires - leaving the empty-state
				// placeholder over a document that actually has a description. So hold the server seed
				// (hasDescription) until ready; after that, follow the editor's live emptiness.
				if (this.embedReady) {
					this.contentEmpty = Boolean(payload?.isEmpty);
				}
				// The embed owns document-level editability once mounted; from here the affordance
				// follows the editor's real canEdit instead of the collection-level seed.
				this.embedCanEdit = Boolean(payload?.canEdit);
				this.emitState();
			},
			onEmbedError() {
				this.embedError = true;
				this.embedReady = false;
				// embedError keeps the surface mounted (shouldMountEmbed) so the error stays visible.
				this.pendingEdit = false;
				this.emitState();
			},
			onOpenInternalLink(payload) {
				this.$emit('open-internal-link', payload);
			},
			// Public API driven by the workspace page top bar (through a template ref).
			enterEditMode() {
				const embed = this.$refs.embed;
				if (embed && this.embedReady) {
					embed.enterEditMode?.();
					return;
				}

				// Either the editor is not mounted yet (empty description in view mode - PERF: no
				// collaborative stack for an empty doc), or it is still loading because the tab has just
				// been switched. Both cases arm the deferred entry: enterEditMode() is a no-op while the
				// document loads, so onEmbedReady performs it once the surface is live.
				this.pendingEdit = true;
			},
			finishEdit() {
				this.$refs.embed?.finishEdit?.();
			}
		},
		// language=Vue
		template: `
		<div
			class="note-workspace-about"
			:class="{ 'note-workspace-about--editing': isEditMode }"
			data-testid="note-about-panel"
		>
			<NoteDocumentEmbedComponent
				v-if="shouldMountEmbed"
				ref="embed"
				:key="mainDocumentId"
				:document-id="mainDocumentId"
				@ready="onEmbedReady"
				@state-change="onEmbedStateChange"
				@load-error="onEmbedError"
				@open-internal-link="onOpenInternalLink"
			/>

			<div
				v-if="showEmptyState"
				class="note-workspace-page__empty note-workspace-about__empty"
				:data-testid="canEdit ? 'note-about-panel-empty-admin' : 'note-about-panel-empty-reader'"
			>
				<div class="note-workspace-page__empty-image" aria-hidden="true"></div>
				<p class="note-workspace-page__empty-text">{{ emptyText }}</p>
			</div>
		</div>
	`
	};

	/**
	 * Is there anything to show in the content of a description.
	 *
	 * "Nothing to show" is not "no letters in it": a picture, a table or a date node is content a
	 * visitor came for. Only what an untouched document is made of - empty paragraphs and nothing else -
	 * counts as no description at all.
	 */
	function isEmptyDocumentContent(content) {
		if (main_core.Type.isString(content)) {
			return content.trim() === '';
		}
		if (!main_core.Type.isPlainObject(content)) {
			return true;
		}
		const nodes = Array.isArray(content.content) ? content.content : [];
		return nodes.every(node => main_core.Type.isPlainObject(node) && node.type === 'paragraph' && !(Array.isArray(node.content) && node.content.length > 0));
	}

	/**
	 * The description of a knowledge base as a visitor gets it: the same engine the workspace draws a
	 * document with, mounted read-only, so pictures, tables, dates and lists arrive by themselves
	 * instead of being flattened into a line of text. There is no text digest to fall back to - a
	 * description a visitor cannot be shown is an error on screen, not a quietly emptier page.
	 *
	 * Not AboutPanel's embedded surface: that one is driven by the id of the hidden main document, and
	 * a visitor is deliberately never told it. The content therefore arrives as a value, the
	 * editor is given no document id, and nothing here can write anything back - the toolbar and the
	 * activity line are off, `editable` and `readOnly` say the same thing from both sides.
	 */
	const PublicAboutPanel = {
		name: 'NoteWorkspacePublicAboutPanel',
		components: {
			DocumentEditorComponent: note_editor.DocumentEditorComponent
		},
		props: {
			// Content of the public answer in the shape DocumentEditorComponent takes: the document as
			// JSON, or markdown as a string.
			content: {
				type: [Object, String],
				default: null
			},
			// The answer has arrived, whatever it said. Until then neither the description nor the
			// "no description" stub is the truth, so the surface stays blank.
			settled: {
				type: Boolean,
				default: false
			},
			// The answer never arrived, or arrived unusable. Named apart from an empty description on
			// purpose: a failure shown as "no description" is exactly how a filled description looked
			// absent for a month.
			failed: {
				type: Boolean,
				default: false
			},
			// The base of the addresses of this circuit - `/pub/note/{token}/` for a visitor. The editor
			// needs it for both forms of a move inside the text: the `href` an internal link is rewritten
			// to (a new tab, a middle click, "copy link address") and the address of a mention of an
			// available document. Without it the read-only surface hands a visitor addresses inside the
			// portal, which he cannot open.
			routerBase: {
				type: String,
				default: '/note/'
			}
		},
		// The largest HTML file the Disk viewer shows in a frame, provided by the application.
		inject: {
			htmlViewerMaxSize: {
				default: 0
			}
		},
		emits: ['open-internal-link'],
		computed: {
			viewerMaxSize() {
				return note_editor.normalizeHtmlViewerMaxSize(this.htmlViewerMaxSize);
			},
			isEmpty() {
				return isEmptyDocumentContent(this.content);
			},
			showDocument() {
				return this.settled && !this.failed && !this.isEmpty;
			},
			showStub() {
				return this.settled && !this.failed && this.isEmpty;
			},
			// The reader's wording: "add a description" belongs to an employee, and a visitor has nowhere
			// to add it.
			emptyText() {
				return main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_EMPTY_READER') || '';
			},
			errorText() {
				return main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_LOAD_ERROR') || '';
			},
			// Files and mentions of the description are asked about by a source of their own: the
			// addresses the content carries point at the combat actions, and the document carrying the
			// description is the one thing a visitor may not name, so nothing here is asked by id.
			descriptionSource() {
				return note_editor.DESCRIPTION_SOURCE;
			}
		},
		methods: {
			// A mention of a document reachable by the link is the one chip a visitor may follow, and it
			// is followed by the router of the application rather than by the browser. The editor reports
			// a click on it through a callback instead of an event (see MentionNodeView), so the two forms
			// of a move - a plain link and a mention - are bridged here into the single event the page
			// already knows how to handle.
			onMentionClick(payload) {
				if (payload?.type === 'document' || payload?.type === 'collection') {
					this.$emit('open-internal-link', payload);
				}
			}
		},
		// language=Vue
		template: `
		<div class="note-workspace-about">
			<DocumentEditorComponent
				v-if="showDocument"
				data-testid="note-public-collection-description"
				:content="content"
				:editable="false"
				:read-only="true"
				:show-toolbar="false"
				:show-activity-line="false"
				:is-public-mode="true"
				:content-source="descriptionSource"
				:router-base="routerBase"
				:html-viewer-max-size="viewerMaxSize"
				:on-mention-click="onMentionClick"
				@open-internal-link="$emit('open-internal-link', $event)"
			/>
			<div
				v-else-if="showStub"
				class="note-workspace-page__empty note-workspace-about__empty"
				data-testid="note-public-collection-description-empty"
			>
				<div class="note-workspace-page__empty-image" aria-hidden="true"></div>
				<p class="note-workspace-page__empty-text">{{ emptyText }}</p>
			</div>
			<div
				v-else-if="failed"
				class="note-workspace-page__empty note-workspace-about__empty"
				data-testid="note-public-collection-description-error"
			>
				<p class="note-workspace-page__empty-text">{{ errorText }}</p>
			</div>
		</div>
	`
	};

	const PAGE_SIZE = 50;
	const TAB_ABOUT = 'about';
	const TAB_ALL = 'all';
	const TAB_MINE = 'mine';
	// The tab a panel is named by has to be addressable by id, and the id of a tab has to be readable
	// back as its key: the keyboard walks the buttons in DOM order and needs to know which tab it landed on.
	const TAB_ID_PREFIX = 'note-workspace-tab-';
	const TAB_PANEL_ID = 'note-workspace-tabpanel';
	const QUERY_KEY_ALL = 'all';
	const QUERY_KEY_MINE = 'mine';

	// The only place that decides which tabs narrow the list to the current user. Both the request
	// and the key that files its answer are built from it, so they cannot start disagreeing.
	function isOwnedByMe(tab) {
		return tab === TAB_MINE;
	}

	// Effective query behind a tab of a collection: the description tab shows the same documents as
	// "All documents", so switching between the two keeps the loaded pages instead of refetching them.
	// The collection belongs in the key because the request is parameterized by it as well - a key that
	// describes less than the request lets the answer to one query be filed under another.
	function listQueryKey(collectionId, tab) {
		return `${collectionId}:${isOwnedByMe(tab) ? QUERY_KEY_MINE : QUERY_KEY_ALL}`;
	}
	const NoteWorkspaceEmptyStateComponent = {
		name: 'NoteWorkspaceEmptyState',
		props: {
			text: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="note-workspace-page__empty" data-testid="note-workspace-empty-state">
			<div class="note-workspace-page__empty-image" aria-hidden="true"></div>
			<p class="note-workspace-page__empty-text">{{ text }}</p>
			<slot/>
		</div>
	`
	};
	const NoteWorkspacePageComponent = {
		name: 'NoteWorkspacePage',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			DocumentList: note_ui_documentList.DocumentList,
			DocumentSection: note_ui_documentList.DocumentSection,
			AboutPanel,
			PublicAboutPanel,
			AirBulkActionsPanel: note_ui_documentList.AirBulkActionsPanel,
			NoteWorkspaceEmptyStateComponent,
			EmojiSlot: note_ui_emojiPicker.EmojiSlot
		},
		inject: {
			sidebarActions: {
				from: 'noteSidebarActions',
				default: null
			},
			sidebarState: {
				from: 'noteSidebarState',
				default: null
			},
			sidebarStore: {
				from: 'noteSidebarStore',
				default: null
			},
			documentActions: {
				from: 'noteDocumentActions',
				default: null
			},
			// The single source of the public flag, provided by the application once.
			isPublicMode: {
				default: false
			},
			// The base of the addresses of the circuit, provided by the application once beside the flag.
			// The page hands it to the read-only editor of the description, which builds addresses of its
			// own from it.
			routerBase: {
				from: 'noteRouterBase',
				default: '/note/'
			},
			// Feature flag of the external-access entry point, provided by the application once.
			externalAccessEnabled: {
				default: false
			}
		},
		props: {
			collectionId: {
				type: Number,
				required: true
			}
		},
		emits: ['open', 'archived', 'not-found'],
		data() {
			// The levels opened under the cards are the branch of the sidebar - the very one its own rows
			// walk. Read from the store, a rename or a move reaches the card and the row at once, and a
			// branch the sidebar already holds opens here without a request.
			const tree = ui_vue3.markRaw(note_sidebar.createSidebarBranchTree({
				state: this.sidebarState,
				store: this.sidebarStore
			}));
			return {
				tree,
				// AC-015: the "More" trigger tells assistive technology whether its menu is open.
				moreMenuOpen: false,
				activeTab: TAB_ALL,
				// True once the user picks a tab manually, so a late-arriving "About" tab does not
				// override an explicit choice (see the mainDocumentId watcher / applyDefaultTab).
				userChoseTab: false,
				items: [],
				loading: false,
				hasMore: false,
				// The first page failed, so there is nothing usable on screen. A failed next page is a
				// different fact and lives in loadMoreFailed: what is already loaded stays usable.
				hasError: false,
				// The next page failed. Paging stops asking on its own and offers an explicit retry
				// instead (see DocumentList.loadMoreFailed / onRetryLoadMore).
				loadMoreFailed: false,
				// Message of the failed list load, kept for the section on the description tab; the toast
				// is fired from loadPage() for every tab and does not depend on this.
				listError: null,
				// Query key the message above belongs to. Same discipline as loadedQueryKey: a failure of
				// another tab or another knowledge base is not this tab's failure.
				listErrorQueryKey: null,
				// Whether that failure belongs to the description tab - the surface the documents section
				// lives on. The key alone cannot say: the description tab and "All documents" share one,
				// so a failure the user is waiting out on the description tab looks exactly like one
				// left behind on the neighbouring tab. Set where the failure happens, dropped whenever
				// the tab or the knowledge base changes - what is opened anew waits for its own content
				// instead of rising with a loader in it.
				listErrorInSection: false,
				// Query key the currently loaded pages belong to (see listQueryKey - collection and tab
				// both). Null means nothing usable is loaded yet.
				loadedQueryKey: null,
				// Query key of the request on its way. Lets a tab or collection switch tell "this query
				// is already being loaded" from "this query needs a request of its own".
				inflightQueryKey: null,
				// A list that is already on screen is being reloaded. The section on the description tab
				// stays mounted for it and lets DocumentList draw its own loader (see showAboutDocuments).
				reloadingShownList: false,
				nextCursor: null,
				requestId: 0,
				isRenamingTitle: false,
				titleDraft: '',
				isLocalDestruction: false,
				// Meta of the base as the first page of the list reported it, used while the sidebar has
				// not got to it yet.
				loadedCollection: null,
				// Mirror of the "About" description surface, reported by AboutPanel via `state-change`.
				// The description's edit trigger lives in this page's "..." menu and its "Done" control in
				// the top bar, so the page keeps the panel's state to render them; meaningful only while
				// the "About" tab is active (AboutPanel mounted).
				aboutReady: false,
				aboutError: false,
				aboutEditMode: false,
				aboutSaving: false,
				aboutEmpty: true,
				aboutCanEdit: false,
				// Why saving the description is unavailable, or null when it is available. The right to edit
				// is unaffected: the body stays editable so the text in it can be copied out, and only the
				// top-bar "Done" is closed.
				aboutSaveBlockedReason: null,
				// One action of a base in the bin is running. Both close the page when they succeed, so
				// there is nothing to do after them but wait.
				isRestoringCollection: false,
				isHardDeletingCollection: false,
				// The description of the knowledge base in the public circuit, as content for the
				// read-only editor of PublicAboutPanel: the collaborative embed of AboutPanel needs the id
				// of the hidden main document, and that id is deliberately never exposed outwards,
				// so the content travels as a value instead.
				publicDescriptionContent: null,
				// The answer has arrived, whatever it said - including an empty description.
				publicDescriptionSettled: false,
				// The answer never arrived. Kept apart from an empty description: a failure is shown as a
				// failure and not as a knowledge base without a description.
				publicDescriptionFailed: false,
				isTogglingSubscription: false,
				isTogglingFavorite: false,
				selection: note_ui_documentList.createSelection(),
				// The routing half of "select all": the set reaches past the loaded pages, so bulk
				// archive/delete go to the over-collection endpoints. Raised by the button alone, and only
				// over a list with pages left; dropped again by any tick made by hand. What the panel
				// highlights is allSelectedShown.
				allInCollection: false,
				// The visual half of a press of "select all", whatever the list holds: the press names the
				// whole base, so the panel says so even where a card has nested ones left unticked. Dropped
				// by any tick made by hand.
				allPicked: false,
				// The set began as "select all" and was trimmed by hand since. It goes by the ticked cards
				// alone: the cards left unticked inside a ticked branch must not come back through the
				// "with nested" toggle.
				pickedFromAll: false,
				// Volume of the set behind that latch on "My documents", as the server counted it when the
				// latch was raised. Null everywhere else and until the count arrives: the confirmation of a
				// destructive action is the one place the number is needed, and the panel never shows it.
				allOwnedCount: null,
				// Generation of the selection: every reset and every tick by hand moves it on. A bulk flow
				// that waits on the server remembers it together with the base and the tab, and compares
				// all three when it comes back - the set it was started over may be gone by then.
				selectionEpoch: 0,
				bulkBusy: false,
				// The volume of "select all" is asked for over the network, and until the answer arrives
				// the button would otherwise take a second press and send a second count.
				selectAllBusy: false
			};
		},
		computed: {
			Outline: () => ui_iconSet_api_vue.Outline,
			Solid: () => ui_iconSet_api_vue.Solid,
			isSubscribed() {
				return Boolean(this.collection?.subscribed);
			},
			// Is this knowledge base in the personal favorites list. The sidebar store is the owner
			// of the flag when the sidebar is on the page (its stars and EVENT-01 pushes both land there), so
			// adding the base with a star lights the bell here without a reload; the meta of the first page
			// answers when there is no sidebar.
			isFavorite() {
				const favorites = this.sidebarState?.favorites;
				if (favorites && typeof favorites.isFavorite === 'function') {
					return favorites.isFavorite('collection', Number(this.collectionId));
				}
				return Boolean(this.collection?.isFavorite);
			},
			// Notifications live on favorites: the bell is offered for a base in the list, and for
			// one whose subscription is still in force after the star came off - otherwise there would be no
			// way to switch that subscription off.
			//
			// MODES-01: and only while the shipping has a mode for a knowledge base at all. A base is
			// subscribed with `all`, which is not shipped, so the header offers no bell - read from the
			// policy, so widening the shipping brings it back without touching the button or its handler.
			showSubscribeToggle() {
				return !this.isTrashed && Boolean(this.collection) && note_ui_documentHistory.hasSubscriptionSurface(note_ui_documentHistory.SUBSCRIPTION_SCOPE_COLLECTION, this.notificationsEnabled) && (this.isFavorite || this.isSubscribed);
			},
			collection() {
				const collections = this.sidebarState?.collections;
				const fromSidebar = Array.isArray(collections) ? collections.find(c => Number(c.id) === Number(this.collectionId)) : null;
				return fromSidebar || this.loadedCollection || null;
			},
			title() {
				return String(this.collection?.name ?? '');
			},
			// The last word of the title goes to a new line together with the buttons after it, so the buttons
			// never stand on a line of their own.
			titleParts() {
				const match = this.title.match(/^([\s\S]*\s)(\S+)$/);
				return match ? {
					head: match[1],
					last: match[2]
				} : {
					head: '',
					last: this.title
				};
			},
			// A base lying in the bin. Its page is read-only: everything that writes is hidden, because
			// the server refuses it anyway and a control that is always refused is worse than none.
			isTrashed() {
				return String(this.collection?.state ?? 'live') === 'trashed';
			},
			canManagePermissions() {
				return !this.isTrashed && Boolean(this.collection?.canManagePermissions ?? false);
			},
			isMobile() {
				return Boolean(this.sidebarState?.isMobile);
			},
			canCreateDocuments() {
				return !this.isTrashed && Boolean(this.collection?.canEditCollection);
			},
			canRenameCollection() {
				return !this.isTrashed && Boolean(this.collection?.canEditCollection);
			},
			collectionEmoji() {
				const emoji = this.collection?.emoji;
				return main_core.Type.isStringFilled(emoji) ? emoji : null;
			},
			canChangeCollectionEmoji() {
				return this.canRenameCollection && !this.isPublicMode && Boolean(this.sidebarActions);
			},
			hasDescription() {
				return Boolean(this.collection?.hasDescription);
			},
			mainDocumentId() {
				return Number(this.collection?.mainDocumentId) || 0;
			},
			listItems() {
				return this.items.map(item => ({
					id: item.id,
					title: item.title,
					emoji: item.emoji || null,
					excerpt: item.excerpt || '',
					author: item.author || null,
					// The card prints the date of the last change in its title row, and the list answers
					// with it under the name the document itself carries.
					changedAt: item.updatedAt || null,
					documentId: item.id,
					// The base is half the identity of a node: the level opened under a card is keyed by
					// the pair (base, document), and the cards of that level are stamped with it.
					collectionId: this.collectionId,
					// Whether anything lies inside, and how many: the first draws the sole of the card,
					// the second the counter on it.
					hasChildren: item.hasChildren === true,
					childCount: Number(item.childCount) || 0
				}));
			},
			showEmpty() {
				return !this.loading && !this.hasError && this.items.length === 0;
			},
			breadcrumbRoot() {
				return main_core.Loc.getMessage('NOTE_WORKSPACE_BREADCRUMB_ROOT') || '';
			},
			// The root of the path is the list of knowledge bases of the portal. A visitor has no list:
			// the link opens exactly one base and leads nowhere above it, so his path starts at that base
			// and names no section he can neither see nor reach (same reasoning as the copy-link
			// button - a place of the portal, not a right).
			showBreadcrumbRoot() {
				return !this.isPublicMode;
			},
			messages() {
				return {
					createDocument: main_core.Loc.getMessage('NOTE_WORKSPACE_CREATE_DOCUMENT') || '',
					copyLink: main_core.Loc.getMessage('NOTE_WORKSPACE_COPY_LINK') || '',
					linkCopied: main_core.Loc.getMessage('NOTE_WORKSPACE_LINK_COPIED') || '',
					more: main_core.Loc.getMessage('NOTE_WORKSPACE_MORE') || '',
					tabAbout: main_core.Loc.getMessage('NOTE_WORKSPACE_TAB_ABOUT') || '',
					tabAll: main_core.Loc.getMessage('NOTE_WORKSPACE_TAB_ALL') || '',
					tabMine: main_core.Loc.getMessage('NOTE_WORKSPACE_TAB_MINE') || '',
					tabsLabel: main_core.Loc.getMessage('NOTE_WORKSPACE_TABS_LABEL') || '',
					renameCollection: main_core.Loc.getMessage('NOTE_WORKSPACE_RENAME_COLLECTION') || '',
					descriptionEdit: main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_EDIT') || '',
					descriptionAdd: main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_ADD') || '',
					descriptionDone: main_core.Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_DONE') || '',
					menuPermissions: main_core.Loc.getMessage('NOTE_WORKSPACE_MENU_PERMISSIONS') || '',
					menuArchive: main_core.Loc.getMessage('NOTE_WORKSPACE_MENU_ARCHIVE') || '',
					menuDelete: main_core.Loc.getMessage('NOTE_WORKSPACE_MENU_DELETE') || '',
					trashRestore: this.locMessage('NOTE_WORKSPACE_TRASHED_RESTORE'),
					trashRestoreError: this.locMessage('NOTE_WORKSPACE_TRASHED_RESTORE_ERROR'),
					trashHardDelete: this.locMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE'),
					trashHardDeleteConfirmTitle: this.locMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_TITLE'),
					trashHardDeleteError: this.locMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_ERROR'),
					emptyText: main_core.Loc.getMessage('NOTE_WORKSPACE_EMPTY_TEXT') || '',
					documentsSection: main_core.Loc.getMessage('NOTE_WORKSPACE_DOCUMENTS_SECTION') || '',
					listRetry: main_core.Loc.getMessage('NOTE_WORKSPACE_LIST_RETRY') || '',
					listLoadError: main_core.Loc.getMessage('NOTE_WORKSPACE_LIST_LOAD_ERROR') || '',
					confirmArchiveCollection: main_core.Loc.getMessage('NOTE_WORKSPACE_CONFIRM_ARCHIVE_COLLECTION') || '',
					confirmArchiveCollectionTitle: main_core.Loc.getMessage('NOTE_WORKSPACE_CONFIRM_ARCHIVE_COLLECTION_TITLE') || '',
					archive: main_core.Loc.getMessage('NOTE_WORKSPACE_ARCHIVE') || '',
					errorArchive: main_core.Loc.getMessage('NOTE_COLLECTION_ARCHIVE_ERROR') || '',
					favoriteOn: main_core.Loc.getMessage('NOTE_WORKSPACE_FAVORITE_ON') || '',
					favoriteOff: main_core.Loc.getMessage('NOTE_WORKSPACE_FAVORITE_OFF') || '',
					subscribe: main_core.Loc.getMessage('NOTE_WORKSPACE_SUBSCRIBE') || '',
					subscribed: main_core.Loc.getMessage('NOTE_WORKSPACE_SUBSCRIBED') || '',
					subscriptionError: main_core.Loc.getMessage('NOTE_WORKSPACE_SUBSCRIPTION_ERROR') || ''
				};
			},
			menuItems() {
				// A base in the bin has two answers and no others: bring it back, or take it away for good.
				// Everything that writes is refused by the server anyway. Both handlers decline to run while
				// the other is in flight, so the items stay safe against a second press.
				if (this.isTrashed) {
					return [{
						text: this.messages.trashRestore,
						iconModifier: 'o-undo',
						testId: 'note-collection-trash-restore',
						onClick: () => {
							void this.onRestoreCollection();
						}
					}, {
						text: this.messages.trashHardDelete,
						iconModifier: 'o-trashcan',
						testId: 'note-collection-trash-hard-delete',
						danger: true,
						onClick: () => {
							void this.onHardDeleteCollection();
						}
					}];
				}
				const items = [];
				if (this.canManagePermissions) {
					items.push({
						text: this.messages.menuArchive,
						iconModifier: 'o-box-with-lid',
						testId: 'note-collection-menu-archive',
						onClick: () => {
							void this.onArchive();
						}
					});
					items.push({
						text: this.messages.menuPermissions,
						iconModifier: 'o-settings',
						testId: 'note-collection-menu-permissions',
						onClick: () => this.onPermissions()
					});
				}

				// "Edit/Add description" lives only here, right above "Delete", on every platform: the
				// top bar is reserved for the create/copy-link row. Off the "About" tab the item switches
				// the tab first (see onAboutEdit).
				if (this.canEditAbout) {
					items.push({
						text: this.aboutEditLabel,
						iconModifier: 'edit-l',
						testId: 'note-collection-menu-description-edit',
						onClick: () => this.onAboutEdit()
					});
				}
				if (this.canManagePermissions) {
					items.push({
						text: this.messages.menuDelete,
						iconModifier: 'o-trashcan',
						testId: 'note-collection-menu-delete',
						danger: true,
						onClick: () => {
							void this.onDelete();
						}
					});
				}
				return items;
			},
			hasMenu() {
				return this.menuItems.length > 0;
			},
			isAboutTab() {
				return this.activeTab === TAB_ABOUT;
			},
			// The same warning the page of a document in the bin carries, about the base instead: since
			// when it lies there and when the cleanup agent takes it away. Retention can be switched off,
			// and then there is no deadline to name - the phrase without it is a separate one, not the
			// same phrase with a gap. Who deleted the base the notice does not say, and it carries no
			// actions: those live in the more menu.
			trashNoticeText() {
				const trashedAt = this.formatTrashMoment(this.collection?.trashedAt);
				if (trashedAt === '') {
					return this.locMessage('NOTE_WORKSPACE_TRASHED_NOTICE_RETENTION');
				}
				const expiresAt = this.formatTrashMoment(this.collection?.trashExpiresAt);
				return expiresAt === '' ? main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_NOTICE', {
					'#DATE#': trashedAt
				}) || '' : main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_NOTICE_EXPIRES', {
					'#DATE#': trashedAt,
					'#EXPIRES_DATE#': expiresAt
				}) || '';
			},
			trashActionsBusy() {
				return this.isRestoringCollection || this.isHardDeletingCollection;
			},
			activeTabId() {
				return `${TAB_ID_PREFIX}${this.activeTab}`;
			},
			// In the combat circuit the tab exists while there is a description surface behind it - the
			// main document of the collection.
			//
			// A visitor is offered it always (owner's decision): the description of a knowledge base is
			// what the link is opened for, so the tab may not depend on the answer about the text
			// arriving, on it arriving non-empty, or on it arriving at all. A base without a description
			// says so on the tab itself instead of losing it.
			hasAboutTab() {
				return this.isPublicMode || this.mainDocumentId > 0;
			},
			// "Edit/Add description" is offered whenever the collection has a description surface at all,
			// for a KB admin, and only outside description edit mode. On the "About" tab the mounted panel
			// reports the real document-level right, so honor it once it has loaded; on the documents tabs
			// the panel is unmounted and the collection-level right (MODERATE, the main document's write
			// threshold) is the only thing known - the same seed AboutPanel itself falls back to.
			canEditAbout() {
				if (this.isPublicMode) {
					return false;
				}
				if (this.isTrashed || this.mainDocumentId <= 0) {
					return false;
				}
				if (this.isAboutTab) {
					return this.aboutReady && !this.aboutError && this.aboutCanEdit && !this.aboutEditMode;
				}
				return this.canManagePermissions;
			},
			// Top-bar "Done" + sync badge replace the edit control while the description is being edited.
			showAboutDone() {
				return this.isAboutTab && this.aboutReady && !this.aboutError && this.aboutEditMode;
			},
			isAboutDoneBlocked() {
				return main_core.Type.isStringFilled(this.aboutSaveBlockedReason);
			},
			// Keeps the visible label first, so voice control still reaches the button by what it reads
			// (WCAG 2.5.3), and appends the reason a sighted user gets from the tooltip.
			aboutDoneAriaLabel() {
				return this.isAboutDoneBlocked ? `${this.messages.descriptionDone}. ${this.aboutSaveBlockedReason}` : this.messages.descriptionDone;
			},
			aboutEditLabel() {
				// Off the "About" tab the panel is unmounted, so emptiness comes from the collection meta.
				const isEmpty = this.isAboutTab ? this.aboutEmpty : !this.hasDescription;
				return isEmpty ? this.messages.descriptionAdd : this.messages.descriptionEdit;
			},
			// "Create document" stays visible everywhere except while editing the description, where the
			// top bar is reserved for the sync badge and "Done".
			showCreateButton() {
				return this.canCreateDocuments && !(this.isAboutTab && this.aboutEditMode);
			},
			// notifications_enabled bootstrap flag (from the injected sidebar root state) -
			// gates the collection subscription toggle in the header.
			notificationsEnabled() {
				return Boolean(this.sidebarState?.notificationsEnabled);
			},
			mobileMenuItems() {
				// On mobile the copy-link icon is dropped from the header row; it lives
				// in the more menu instead (mirrors the document page). Behind the same flag as the icon
				// of the full layout (showCopyLink): the two layouts offer a visitor the same nothing,
				// instead of the mobile one letting an address of the portal through a side door.
				const items = [...this.menuItems];
				if (this.showCopyLink) {
					items.unshift({
						text: this.messages.copyLink,
						iconModifier: 'o-link',
						testId: 'note-collection-menu-copy-link',
						onClick: () => {
							void this.onCopyLink();
						}
					});
				}
				return items;
			},
			// The three dots stand for the items behind them: with nothing left to offer - the case of a
			// visitor, who holds no rights on the collection either - the button is not drawn at all.
			hasMobileMenu() {
				return this.mobileMenuItems.length > 0;
			},
			// The buttons of the mobile header row, in its order, for the native header of the app.
			shellHeaderInput() {
				const buttons = [];
				if (this.showAboutDone) {
					buttons.push({
						id: 'done',
						icon: 'done',
						label: this.messages.descriptionDone,
						onPress: () => this.onAboutDone()
					});
				}
				if (this.showCreateButton) {
					buttons.push({
						id: 'create',
						icon: 'create',
						label: this.messages.createDocument,
						onPress: () => this.onCreateDocument()
					});
				}
				if (this.hasMobileMenu) {
					buttons.push({
						id: 'more',
						icon: 'more',
						label: this.messages.more,
						onPress: ({
							target
						}) => this.onShellMore(target)
					});
				}
				return {
					title: this.title,
					buttons
				};
			},
			// The tabs are a list, not three blocks of markup: a tab is drawn only if it declares
			// itself here, so a tab added later cannot reach a visitor by the mere act of being written
			// into the template. "My documents" is a slice by the current user - a visitor has no account
			// at all, and the permission dictionary of a collection has no key for a personal slice.
			visibleTabs() {
				const tabs = [];
				if (this.hasAboutTab) {
					tabs.push({
						id: TAB_ABOUT,
						label: this.messages.tabAbout,
						testId: 'note-workspace-about-tab'
					});
				}
				tabs.push({
					id: TAB_ALL,
					label: this.messages.tabAll,
					testId: 'note-workspace-all-tab'
				});
				if (!this.isPublicMode) {
					tabs.push({
						id: TAB_MINE,
						label: this.messages.tabMine,
						testId: 'note-workspace-mine-tab'
					});
				}
				return tabs;
			},
			// The personal favorites of an account. A visitor has none, and the dictionary keeps rights on
			// collections rather than personal lists, so the flag hides the toggle.
			showFavoriteToggle() {
				return Boolean(this.collection) && !this.isPublicMode && !this.isTrashed;
			},
			// The address this button copies is an internal one: outside the portal it is useless and
			// misleading. Same reason and same flag as the copy-link button of the document header
			// - an address of the portal is not a right, so the dictionary says nothing about it.
			showCopyLink() {
				return !this.isPublicMode;
			},
			// Bulk moving, archiving and deletion are document-level rights, and a visitor holds none of
			// them: the bar is not offered at all instead of being offered and refused.
			showBulkActions() {
				return !this.isPublicMode;
			},
			selectedCount() {
				return this.selection.count;
			},
			// The bulk actions panel stands in for the tab row while anything is picked.
			bulkPanelShown() {
				return this.showBulkActions && this.selectedCount > 0;
			},
			// Every card of the list is ticked and nothing is left to page - the visual half of what used
			// to be a single latch. It lights the "select all" pill and lets the panel read "all
			// selected"; where an action is sent is decided by allInCollection alone. The "nothing left to
			// page" half stays as it was: under this flag the panel stops printing "Selected: N", and over
			// a half-loaded list that would be a claim about a set the user has never seen. A card with
			// nested ones counts as unfinished: what lies inside it stays unticked, and "all selected"
			// would argue with the list unless its level is open, read to the end and ticked as well.
			allVisibleSelected() {
				return !this.hasMore && this.visibleItems.length > 0 && note_ui_documentList.isWhollyShown(this.listTree, this.listItems) && this.visibleItems.every(item => this.selection.has(Number(item.id) || 0));
			},
			// The tree the cards open their levels from: none on "My documents", where the list is flat.
			listTree() {
				return isOwnedByMe(this.activeTab) ? null : this.tree;
			},
			// Every card on screen, the open levels inside the cards included - what "select all" ticks,
			// and what a card paged in or opened under it joins while the press stands.
			visibleItems() {
				// The cards as the list draws them: stamped with the base, which keys the levels under them.
				return note_ui_documentList.collectVisibleNodes(this.listTree, this.listItems);
			},
			allSelectedShown() {
				return this.allInCollection || this.allPicked || this.allVisibleSelected;
			},
			// Feeds DocumentList's `selectable`: whether the cards may offer selection at all. Cards on
			// screen are selectable, and that is the whole rule - a failed next page must not take the
			// checkbox away from the pages that did arrive (a failed first page leaves no cards anyway).
			// A visitor selects nothing: with no bulk bar a checked card would lead nowhere.
			selectionAvailable() {
				return !this.isTrashed && this.items.length > 0 && this.showBulkActions;
			},
			// One source of truth for the list: the description tab renders it inside a section, the
			// documents tabs render it directly, and both get the same params and the same handlers.
			documentListBindings() {
				return {
					items: this.listItems,
					hasMore: this.hasMore,
					loading: this.loading,
					mode: 'cards',
					showEmoji: true,
					// The cards open their own levels - the same view of a branch the block of nested
					// documents inside a document shows. Off on "My documents": the list there is already
					// flat, and an opened level would print the same article a second time.
					tree: this.tree,
					expandNodes: this.listTree !== null,
					selectionEnabled: this.selection.mode,
					selectable: this.selectionAvailable,
					isMobile: this.isMobile,
					// The map itself, not the derived set of ids: its identity holds while cards are
					// picked one by one, so a tick redraws the card that was ticked instead of every
					// card on the page.
					selectedIds: this.selection.entries,
					loadMoreFailed: this.loadMoreFailed,
					onOpen: this.onOpen,
					onLoadMore: this.onLoadMore,
					onRetryLoadMore: this.onRetryLoadMore,
					onSelect: this.onSelect
				};
			},
			// Anything about the loaded list is unfinished business: the first page failed, or the next
			// one did.
			hasFailedLoad() {
				return this.hasError || this.loadMoreFailed;
			},
			// The failure message of the query on screen right now. A load that failed on another tab or
			// in another knowledge base left its message behind, and that message describes neither.
			currentListError() {
				const queryKey = listQueryKey(this.collectionId, this.activeTab);
				return this.listErrorQueryKey === queryKey ? this.listError : null;
			},
			// The section rises for a failure of its own tab only: the load failed on the description tab
			// and the user has not left it since. A failure of "All documents" shares the query key but
			// not the surface, and nothing of it belongs here.
			sectionHoldingFailure() {
				return this.listErrorInSection && this.currentListError !== null;
			},
			// The failure message yields to the list while a retry is in flight: DocumentList draws its
			// own loader for an empty loading list, so the section keeps its place instead of collapsing.
			showListError() {
				return this.currentListError !== null && !this.loading;
			},
			// The description tab keeps the documents of the knowledge base under the description itself.
			// The section waits for both: a loaded non-empty list (an empty one means "nothing to show
			// here", never "still loading") and a rendered description, so it neither blinks during the
			// load nor is pushed down when the lazily mounted editor takes its place. A load that failed
			// on this tab keeps the section up - it carries its own message and retry. So does a
			// reload of a list already on screen (bulk archive, delete, move): the section holds its
			// place and the list shows its own loader instead of the page collapsing under the
			// description and springing back.
			showAboutDocuments() {
				const descriptionRendered = this.isPublicMode ? this.publicDescriptionSettled : this.aboutReady || this.aboutError;
				return this.isAboutTab && !this.aboutEditMode && descriptionRendered && (this.items.length > 0 || this.sectionHoldingFailure || this.reloadingShownList);
			}
		},
		watch: {
			// Watchers of the Options API exist before `created`, which applies the first header itself;
			// another base opened on the same page arrives here.
			shellHeaderInput(header) {
				this.shellHeader?.apply(header);
			},
			// "Select all" names the whole base, so a card that comes into view after the press - the next
			// page or a level opened under a card - joins the selection and is drawn ticked like the rest.
			// Added one by one rather than rebuilt from the ids: a record carries the branch flag the
			// operation reads once a tick by hand drops the latch and the set goes by its named ids.
			visibleItems(items) {
				if (!this.allPicked || !this.selection.mode) {
					return;
				}
				for (const item of items) {
					const id = Number(item.id) || 0;
					if (id > 0 && !this.selection.has(id)) {
						this.selection.add(this.selectionUnit(item));
					}
				}
			},
			collectionId: {
				handler() {
					this.isLocalDestruction = false;
					const previousTab = this.activeTab;
					// Another knowledge base is another list, and the activeTab watcher below does not
					// fire when the tab stays the same. Without this the message of the previous base
					// would be waiting for its key to come back - which it does, on the way back to it.
					this.listErrorInSection = false;
					this.applyDefaultTab();
					this.isRenamingTitle = false;
					this.titleDraft = '';
					this.resetSelection();
					// If applyDefaultTab switched the active tab, the activeTab watcher fires and loads
					// the list (and resets the About state); loading here too would send a redundant
					// second service.list. Load directly only when the tab did not change (collection
					// swap on the default tab, where the activeTab watcher will not fire).
					if (previousTab === this.activeTab) {
						void this.loadPage(false);
					}
				}
			},
			activeTab(next) {
				this.resetSelection();
				// A tab just opened waits for its own content: the message of a failure the user has
				// walked away from no longer holds a place, however well its query key matches.
				this.listErrorInSection = false;

				// Leaving "About" unmounts AboutPanel, so drop its state - otherwise the top bar could
				// briefly show stale description controls when the tab is reopened.
				if (next !== TAB_ABOUT) {
					this.resetAboutState();
				}

				// The request on its way answers this tab too. A second identical one would only throw
				// the first answer away and restart the loader.
				if (this.loading && listQueryKey(this.collectionId, next) === this.inflightQueryKey) {
					return;
				}

				// Same effective query - the loaded pages already answer it. A failed load, of the first
				// page or of the next one, is the one case worth retrying on the way back.
				if (listQueryKey(this.collectionId, next) === this.loadedQueryKey && !this.hasFailedLoad) {
					return;
				}
				void this.loadPage(false);
			},
			aboutEditMode(next) {
				// Editing the description hides the section, and the bulk bar is teleported to
				// body - left alone it would keep offering archive/delete for cards nobody can see.
				if (next) {
					this.resetSelection();
				}
			},
			collection(next, prev) {
				// Managed deletion and archive remove the current entry locally.
				if (prev && !next && !this.isLocalDestruction) {
					this.$emit('not-found', {
						collectionId: this.collectionId
					});
				}
			},
			mainDocumentId(next) {
				// On direct open of a not-yet-hydrated collection the main document id can arrive only
				// after loadPage merges the collection meta. Honor the "About by default" landing as soon
				// as the tab becomes available, unless the user already switched to a documents list.
				if (next > 0 && !this.userChoseTab && this.activeTab === TAB_ALL) {
					this.activeTab = TAB_ABOUT;
					return;
				}

				// The main document is gone (deleted, moved out), and with it the tab that stood for it.
				// A selected tab that no longer exists leaves the whole row without a tab stop - every
				// remaining tab carries tabindex="-1" - and the panel points its name at a missing id.
				if (next <= 0 && this.activeTab === TAB_ABOUT) {
					this.activeTab = TAB_ALL;
				}
			}
		},
		created() {
			this.service = new WorkspaceService({
				publicMode: this.isPublicMode
			});
			this.actionMenuService = ui_vue3.markRaw(new note_ui_actionMenu.ActionMenuService({
				popupClass: 'note-action-menu'
			}));
			// In the app the questions are the native confirm sheets of the tree, which "back" closes.
			this.dialogService = ui_vue3.markRaw(new note_sidebar.DialogService({
				sheetPort: note_sidebar.createRowSheetPort()
			}));
			this.collectionDeletionStatusHandler = event => {
				this.onCollectionDeletionStatus(event);
			};
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.COLLECTION_DELETION_STARTED, this.collectionDeletionStatusHandler);
			if (this.isPublicMode) {
				void this.loadPublicDescription();
			}
			const initialTab = this.activeTab;
			this.applyDefaultTab();
			// Same bookkeeping as the collectionId watcher: when applyDefaultTab lands on another tab,
			// the activeTab watcher is the one that loads the first page - loading here too would send
			// a second, identical service.list.
			if (initialTab === this.activeTab) {
				void this.loadPage(false);
			}
			this.shellHeader = note_ui_mobileBridge.createPageShellHeader('workspace');
			this.shellHeader.apply(this.shellHeaderInput);
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.COLLECTION_DELETION_STARTED, this.collectionDeletionStatusHandler);
			this.collectionDeletionStatusHandler = null;
			this.actionMenuService?.destroy?.();
			this.actionMenuService = null;
			this.dialogService?.close();
			this.dialogService = null;
			this.shellHeader?.release();
			this.shellHeader = null;
		},
		methods: {
			async loadPublicDescription() {
				try {
					const payload = await this.service.getPublicDescription();
					const content = note_editor.extractDocumentContent(payload);
					// An answer that came and could not be read is not a base without a description: the
					// two look the same on screen only if the surface refuses to tell them apart.
					this.publicDescriptionFailed = note_editor.isUnreadableContent(content);
					this.publicDescriptionContent = this.publicDescriptionFailed ? null : content;
				} catch {
					// Not an empty description: the tab says the description could not be loaded, because
					// a failure told as an absence is what made a filled description look empty.
					this.publicDescriptionContent = null;
					this.publicDescriptionFailed = true;
				} finally {
					this.publicDescriptionSettled = true;
				}
			},
			async loadPage(append) {
				// One snapshot of the effective query, taken before the await: the same collection and tab
				// build the request and mark its result, so a switch during the flight can no longer file
				// the answer under someone else's query.
				const {
					collectionId
				} = this;
				const ownedByMe = isOwnedByMe(this.activeTab);
				const queryKey = listQueryKey(collectionId, this.activeTab);
				if (!append) {
					// Only a reload of the very same query keeps the section up: another collection or
					// another tab is a different list, and an empty one must not flash a loader first.
					this.reloadingShownList = this.items.length > 0 && this.loadedQueryKey === queryKey;
					this.items = [];
					// What is open belongs to the cards that are going: another tab, another base, or the
					// same list read anew. The documents inside are the sidebar's and stay where they
					// are - only the open marks are ours to drop.
					this.tree.reset();
					this.nextCursor = null;
					this.hasMore = false;
					this.hasError = false;
					// Paging starts over, so the latch of its failure goes with it.
					this.loadMoreFailed = false;
					// Nothing usable is loaded until the answer arrives.
					this.loadedQueryKey = null;
				}
				this.inflightQueryKey = queryKey;
				const currentRequestId = ++this.requestId;
				this.loading = true;
				try {
					const response = await this.service.list({
						collectionId,
						ownedByMe,
						limit: PAGE_SIZE,
						afterCursor: append ? this.nextCursor : null,
						// Roots only, unless the tab is narrowed to my documents: a card of the level opens
						// what lies under it in place, so a flat page of the whole collection would print
						// the same article twice - once as a root card and once inside its parent. On "My
						// documents" the cards open nothing, and the list is flat by design: mine may sit
						// at any depth, under a foreign root included.
						rootsOnly: !ownedByMe
					});
					if (currentRequestId !== this.requestId || this.isLocalDestruction) {
						return;
					}
					this.items = append ? [...this.items, ...response.items] : response.items;
					this.nextCursor = response.nextCursor;
					this.hasMore = Boolean(response.nextCursor);
					if (!append) {
						this.loadedQueryKey = queryKey;
						// Cleared on success, not when the request starts: the section on the description
						// tab stays mounted through a retry and swaps the message for the list loader
						// instead of disappearing and shifting the page.
						this.listError = null;
						this.listErrorQueryKey = null;
						this.listErrorInSection = false;
					}
					if (!append && response.collection) {
						this.loadedCollection = response.collection;
						this.publishCollectionToSidebar(response.collection);
					}
				} catch (error) {
					if (currentRequestId !== this.requestId || this.isLocalDestruction) {
						return;
					}
					const code = String(error?.code || '');
					if (code === 'COLLECTION_NOT_FOUND' || code === 'ACCESS_DENIED') {
						this.$emit('not-found', {
							collectionId: this.collectionId
						});
						return;
					}
					if (append) {
						// The pages already on screen are still good, so this is not hasError: the list
						// keeps them, stops paging by itself and offers the retry inside its own footer.
						this.loadMoreFailed = true;
					} else {
						this.hasError = true;
						// Kept for diagnostics only. The transport speaks English ("Network error"), so
						// what the section renders is the localized phrase, never this string.
						this.listError = String(error?.message || '');
						this.listErrorQueryKey = queryKey;
						this.listErrorInSection = this.isAboutTab;
					}

					// Same rule as the section message: the transport speaks English, the user reads
					// the localized phrase. error.message stays in listError for diagnostics.
					// The toast says it and announces it: the phrase is spoken from one place, through the
					// region of the module, and the visible block keeps role="status" with aria-live off.
					this.showErrorToast(this.messages.listLoadError);
				} finally {
					if (currentRequestId === this.requestId) {
						this.loading = false;
						this.inflightQueryKey = null;
						this.reloadingShownList = false;
					}
				}
			},
			onCollectionDeletionStatus(event) {
				const {
					collectionId,
					status
				} = event.getData();
				if (Number(collectionId) !== Number(this.collectionId)) {
					return;
				}
				if (status === 'started') {
					this.startLocalDestruction();
					return;
				}
				if (status !== 'cancelled') {
					return;
				}
				this.isLocalDestruction = false;
				if (!this.collection) {
					this.$emit('not-found', {
						collectionId: this.collectionId
					});
					return;
				}
				this.loading = false;
				// Every tab, the description one included: its documents section shows the same list, and
				// startLocalDestruction has already thrown away the answer the section was waiting for.
				void this.loadPage(false);
			},
			startLocalDestruction() {
				this.isLocalDestruction = true;
				this.requestId += 1;
			},
			// The automatic path, driven by the sentinel coming into view. It never repeats a page that
			// failed: the same viewport keeps the sentinel visible, so retrying here would be a loop.
			onLoadMore() {
				if (this.loading || this.loadMoreFailed || !this.hasMore) {
					return;
				}
				void this.loadPage(true);
			},
			// The user's own request for that page. Lifting the latch is what tells it apart from the
			// automatic path above.
			onRetryLoadMore() {
				this.loadMoreFailed = false;
				this.onLoadMore();
			},
			onRetryList() {
				// The button sits inside the error block and the reload unmounts that block, so the
				// focus has to leave before the click is acted upon. The section stays mounted through
				// both states and holds the heading and the list the user asked to reload, which is why
				// the template makes it programmatically focusable (WCAG 2.4.3).
				const section = this.$refs.aboutDocumentsSection?.$el;
				if (section instanceof HTMLElement) {
					section.focus();
				}
				void this.loadPage(false);
			},
			// Collapsing the section takes the cards off the screen, and the bulk bar is teleported to
			// body - the same hole the aboutEditMode watcher closes, reached through the other control.
			onAboutDocumentsToggle(collapsed) {
				if (collapsed) {
					this.resetSelection();
				}
			},
			onOpen(item) {
				note_analytics.NoteAnalytics.documentViewed('docs_list');
				// A card of a nested level comes from the sidebar branch store, whose node carries the id
				// alone: `documentId` is stamped only onto the roots the page loads itself.
				this.$emit('open', {
					documentId: item.documentId ?? item.id
				});
			},
			setTab(tab) {
				if (tab === this.activeTab) {
					return;
				}
				this.userChoseTab = true;
				this.activeTab = tab;
			},
			// Tabs in DOM order: the "About" tab is conditional, so the set the arrows walk is read from
			// the markup instead of being assembled a second time next to the v-if.
			tabElements() {
				const tabs = this.$refs.tabs;
				return tabs instanceof HTMLElement ? [...tabs.querySelectorAll('.note-workspace-page__tab')] : [];
			},
			// Automatic activation: a tab switch shows lists that are already loaded, so selecting on
			// arrival costs nothing and spares the keyboard an extra confirming keypress.
			activateTabAt(index) {
				const elements = this.tabElements();
				if (elements.length === 0) {
					return;
				}
				const clamped = Math.max(0, Math.min(elements.length - 1, index));
				const element = elements[clamped];
				const tab = element?.id?.slice(TAB_ID_PREFIX.length);
				if (!tab) {
					return;
				}
				this.setTab(tab);
				element.focus();
			},
			onTabsKeydown(event) {
				const elements = this.tabElements();
				const current = elements.indexOf(event.target);
				if (current === -1) {
					return;
				}
				switch (event.key) {
					case 'ArrowLeft':
						event.preventDefault();
						this.activateTabAt(current - 1);
						break;
					case 'ArrowRight':
						event.preventDefault();
						this.activateTabAt(current + 1);
						break;
					case 'Home':
						event.preventDefault();
						this.activateTabAt(0);
						break;
					case 'End':
						event.preventDefault();
						this.activateTabAt(elements.length - 1);
						break;
				}
			},
			applyDefaultTab() {
				// Landing view is "About knowledge base" whenever it exists (a main document is present);
				// only fall back to the documents list when the collection has no main document.
				this.userChoseTab = false;
				this.activeTab = this.hasAboutTab ? TAB_ABOUT : TAB_ALL;
			},
			onAboutStateChange(payload) {
				this.aboutReady = Boolean(payload?.ready);
				this.aboutError = Boolean(payload?.error);
				this.aboutEditMode = Boolean(payload?.isEditMode);
				this.aboutSaving = Boolean(payload?.isSaving);
				this.aboutEmpty = Boolean(payload?.isEmpty);
				this.aboutCanEdit = Boolean(payload?.canEdit);
				this.aboutSaveBlockedReason = payload?.saveBlockedReason ?? null;
			},
			resetAboutState() {
				this.aboutReady = false;
				this.aboutError = false;
				this.aboutEditMode = false;
				this.aboutSaving = false;
				this.aboutEmpty = true;
				this.aboutCanEdit = false;
				this.aboutSaveBlockedReason = null;
			},
			onAboutEdit() {
				// Invoked from a documents tab: land on "About" first. The panel mounts on the next tick,
				// and its enterEditMode() arms a deferred entry until the embedded editor is loaded.
				if (!this.isAboutTab) {
					this.setTab(TAB_ABOUT);
					this.$nextTick(() => {
						this.$refs.about?.enterEditMode?.();
					});
					return;
				}
				this.$refs.about?.enterEditMode?.();
			},
			onAboutDone() {
				this.$refs.about?.finishEdit?.();

				// Blocked means the session did not end: the controller answers with the reason and keeps
				// the body editable, because the text in it is the only copy left. Moving focus away from it
				// then would take the caret out of the field the user has to select and copy from.
				if (this.isAboutDoneBlocked) {
					return;
				}

				// A11Y (WCAG 2.4.3 Focus Order): the "Done" button unmounts on exit, so return focus
				// to the "..." button that now carries the edit action. Wait one tick for the DOM to settle.
				this.$nextTick(() => {
					this.$refs.moreButton?.focus?.();
				});
			},
			onOpenInternalLink(payload) {
				if (!payload) {
					return;
				}

				// Internal mention links inside the description navigate the workspace router:
				// documents reuse the existing open-document flow, collections switch the workspace.
				// Anchor links stay inside the embed and never reach here.
				const id = Number(payload.id);
				if (!Number.isInteger(id) || id <= 0) {
					return;
				}
				if (payload.type === 'document') {
					if (main_core.Type.isFunction(this.documentActions?.openInternalDocument)) {
						void this.documentActions.openInternalDocument({
							id,
							hash: payload.hash,
							origin: payload.origin
						});
					} else {
						this.$emit('open', {
							documentId: id
						});
					}
					return;
				}
				if (payload.type === 'collection' && this.$router) {
					this.$router.push({
						name: 'workspace',
						params: {
							id
						}
					});
				}
			},
			onCreateDocument() {
				const collection = this.collection;
				if (!collection || !this.sidebarActions) {
					return;
				}
				void this.sidebarActions.createDocumentForCollection(collection);
			},
			async onCopyLink() {
				const url = String(window.location.href || '');
				if (url === '') {
					return;
				}
				let success = false;
				try {
					if (navigator?.clipboard?.writeText) {
						await navigator.clipboard.writeText(url);
						success = true;
					} else if (window.BX?.clipboard?.copy) {
						// BX.clipboard.copy has no reliable return value; treat absence of a throw as success.
						window.BX.clipboard.copy(url);
						success = true;
					}
				} catch {
					success = false;
				}
				note_analytics.NoteAnalytics.collectionLinkCopied(success);
				note_ui_notify.notify({
					content: this.messages.linkCopied,
					position: 'top-right'
				});
			},
			onPermissions() {
				const collection = this.collection;
				if (!collection) {
					return;
				}
				void note_permissions.App.openCollectionPopup(Number(collection.id), {
					collectionName: String(collection.name || ''),
					externalAccessEnabled: this.externalAccessEnabled === true
				});
			},
			async onArchive() {
				const collection = this.collection;
				if (!collection || !this.canManagePermissions || !this.dialogService) {
					return;
				}
				const confirmed = await this.dialogService.confirm(this.messages.confirmArchiveCollection, this.messages.confirmArchiveCollectionTitle, this.messages.archive);
				if (!confirmed) {
					return;
				}
				const collectionId = Number(collection.id);
				try {
					await this.service.archiveCollection(collectionId);
				} catch (error) {
					this.showErrorToast(error?.message || this.messages.errorArchive);
					return;
				}
				this.startLocalDestruction();
				this.sidebarStore?.removeArchivedCollectionLocal?.(collectionId);
				if (this.sidebarStore?.isCollectionSelected?.(collectionId)) {
					this.sidebarStore.clearCollectionSelection?.();
				}
				this.$emit('archived', {
					collectionId
				});
			},
			async onDelete() {
				const collection = this.collection;
				if (!collection || !this.sidebarActions) {
					return;
				}
				const deleted = await this.sidebarActions.deleteCollection(collection);
				if (!deleted) {
					return;
				}
			},
			async onShellMore(target) {
				if (!(await note_ui_actionMenu.openMenuSheet(this.mobileMenuItems))) {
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
				const items = this.isMobile ? this.mobileMenuItems : this.menuItems;
				if (items.length === 0) {
					return;
				}
				this.actionMenuService.open(items, target, {
					key: `workspace-header-${this.collectionId}`,
					popupClass: 'note-action-menu',
					onClose: () => {
						this.moreMenuOpen = false;
					}
				});

				// The same press can just as well have closed an open menu, so the flag is taken from
				// the menu that is there now, not from the intent of the click.
				this.moreMenuOpen = this.actionMenuService.isOpen();
			},
			formatTrashMoment(value) {
				if (!main_core.Type.isStringFilled(value)) {
					return '';
				}
				const ms = Date.parse(value);
				return Number.isNaN(ms) ? '' : main_date.DateTimeFormat.format('j F', Math.floor(ms / 1000));
			},
			// Brought back whole, with the tree it had. The page is then the page of a live base, and
			// the shortest way to a page that tells the truth is to let the router open it anew.
			async onRestoreCollection() {
				const collectionId = Number(this.collectionId);
				if (this.trashActionsBusy || collectionId <= 0) {
					return;
				}
				this.isRestoringCollection = true;
				try {
					await this.service.restoreCollection(collectionId);
				} catch (error) {
					this.isRestoringCollection = false;
					this.showErrorToast(error?.message || this.messages.trashRestoreError);
					return;
				}
				this.showSuccessToast(main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_RESTORED', {
					'#NAME#': main_core.Text.encode(String(this.title || ''))
				}) || '');
				// The page stays where it is and becomes the page of a live base: the meta it reads the
				// notice from arrives with the first page of the list, so re-reading it is what turns the
				// screen back. The sidebar learns of the base from its own pull command.
				//
				// The old meta is kept until that answer replaces it. Dropping it first emptied
				// `collection` for a tick - a base in the bin has no sidebar entry to fall back on - and
				// the watcher below reads an emptied `collection` as a base that is gone: the page
				// reported `not-found` and left for the root.
				this.isRestoringCollection = false;
				void this.loadPage(false);
			},
			// The one irreversible action on the page, so the question names what goes: this base and
			// everything in it.
			async onHardDeleteCollection() {
				const collectionId = Number(this.collectionId);
				if (this.trashActionsBusy || collectionId <= 0 || !this.dialogService) {
					return;
				}
				const name = String(this.title || '');
				const plainMessage = main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_CONFIRM', {
					'#NAME#': name
				}) || '';
				const confirmed = await this.dialogService.confirm(main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_CONFIRM', {
					'#NAME#': main_core.Text.encode(name)
				}) || '', this.messages.trashHardDeleteConfirmTitle, this.messages.trashHardDelete, {
					destructive: true,
					plainMessage
				});
				if (!confirmed) {
					return;
				}
				this.isHardDeletingCollection = true;
				let answer = null;
				try {
					answer = await this.service.hardDeleteCollection(collectionId);
				} catch (error) {
					this.isHardDeletingCollection = false;
					this.showErrorToast(error?.message || this.messages.trashHardDeleteError);
					return;
				}

				// A big base does not fit into one request: what is left of it stays in the bin, so the
				// page stays where it is and says so instead of claiming the base is gone.
				if (answer?.completed === false) {
					this.isHardDeletingCollection = false;
					this.showSuccessToast(main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_PARTIAL', {
						'#NAME#': main_core.Text.encode(String(this.title || '')),
						'#COUNT#': String(answer?.deleted ?? 0)
					}) || '');
					return;
				}
				this.startLocalDestruction();
				this.showSuccessToast(main_core.Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETED', {
					'#NAME#': main_core.Text.encode(String(this.title || ''))
				}) || '');
				this.$emit('hard-deleted', {
					collectionId
				});
			},
			// The sidebar lists live bases, and a base in the bin is not one: handing it over would put
			// it back in the tree the moment its page is opened.
			publishCollectionToSidebar(collection) {
				if (collection.state === 'trashed') {
					return;
				}
				this.sidebarStore?.insertCollectionLocal?.(collection);
			},
			showErrorToast(text) {
				if (!main_core.Type.isStringFilled(text)) {
					return;
				}
				note_ui_notify.notifyError({
					content: text,
					position: 'top-right'
				});
			},
			// Star of the knowledge base, next to the bell exactly as in the activity line of a
			// document. The store owns the flag and the transport (optimistic flip, EVENT-01, the local
			// announcement every other star listens to), so the page only asks it to toggle.
			async onToggleFavorite() {
				const collectionId = Number(this.collectionId);
				if (this.isTogglingFavorite || !(collectionId > 0) || !this.sidebarStore?.toggleFavorite) {
					return;
				}
				this.isTogglingFavorite = true;
				try {
					await this.sidebarStore.toggleFavorite({
						entityType: 'collection',
						entityId: collectionId
					},
					// The name the page already shows, so the row of the block appears with the press.
					{
						title: this.title,
						emoji: this.collectionEmoji
					});
				} finally {
					this.isTogglingFavorite = false;
				}
			},
			// Collection bell: a plain on/off toggle (no scope popover — the whole knowledge base is the
			// only scope for a collection subscription, MODE_ALL). Optimistically flips the store this
			// frame and rolls back on failure. State is bundled into the list response (see
			// WorkspaceService / DocumentProvider::getListByCollection), so no separate getState fires.
			async onToggleSubscription() {
				if (this.isTogglingSubscription) {
					return;
				}
				const collectionId = Number(this.collectionId);
				if (!(collectionId > 0)) {
					return;
				}
				const wasSubscribed = this.isSubscribed;
				this.sidebarStore?.updateCollectionLocal?.(collectionId, {
					subscribed: !wasSubscribed
				});
				this.isTogglingSubscription = true;
				try {
					if (wasSubscribed) {
						await note_ui_documentHistory.SubscriptionApi.remove({
							scope: note_ui_documentHistory.SUBSCRIPTION_SCOPE_COLLECTION,
							entityId: collectionId
						});
					} else {
						await note_ui_documentHistory.SubscriptionApi.set({
							scope: note_ui_documentHistory.SUBSCRIPTION_SCOPE_COLLECTION,
							entityId: collectionId,
							mode: note_ui_documentHistory.SUBSCRIPTION_MODE_ALL
						});
					}

					// Broadcast this collection's subscription change over the general event bus.
					main_core_events.EventEmitter.emit('Note:subscriptionChanged');
				} catch {
					this.sidebarStore?.updateCollectionLocal?.(collectionId, {
						subscribed: wasSubscribed
					});
					this.showErrorToast(this.messages.subscriptionError);
				} finally {
					this.isTogglingSubscription = false;
				}
			},
			// The sidebar patches its store at once, saves it and rolls back on refusal; the heading reads that store.
			onCollectionEmojiChange(emoji) {
				void this.sidebarActions?.setCollectionEmoji?.(Number(this.collectionId), emoji);
			},
			onStartRenameTitle() {
				if (!this.canRenameCollection) {
					return;
				}
				this.titleDraft = this.title;
				this.isRenamingTitle = true;
				this.$nextTick(() => {
					const el = this.$refs.titleInput;
					if (el) {
						el.focus();
						el.select();
					}
				});
			},
			onTitleEnter(event) {
				event.preventDefault();
				const target = event.target;
				if (target && typeof target.blur === 'function') {
					target.blur();
				}
			},
			onTitleEscape() {
				this.titleDraft = '';
				this.isRenamingTitle = false;
			},
			onTitleBlur() {
				if (!this.isRenamingTitle) {
					return;
				}
				const value = String(this.titleDraft || '').trim();
				this.isRenamingTitle = false;
				this.titleDraft = '';
				if (!value || value === this.title) {
					return;
				}
				void this.sidebarActions?.confirmRenameCollection(Number(this.collectionId), value);
			},
			resetSelection() {
				// If focus currently sits on the floating bulk-actions bar (its X, the select-all toggle,
				// or an action button that just ran), the bar is about to hide — hand focus back to the
				// list so it is not lost (WCAG 2.4.3). A soft exit triggered by unticking the last card
				// leaves focus on that card, so it must not be yanked away.
				const restoreFocus = this.isFocusInsideBulkBar();
				this.allInCollection = false;
				this.allPicked = false;
				this.pickedFromAll = false;
				this.allOwnedCount = null;
				this.selectionEpoch += 1;
				this.selection.exit();
				if (restoreFocus) {
					void this.$nextTick(() => this.$refs.documentList?.focusRoot());
				}
			},
			isFocusInsideBulkBar() {
				return Boolean(document.activeElement?.closest?.('.ui-air-action-panel'));
			},
			// What a bulk flow is about at the moment it starts: the base, the tab and the generation of
			// the selection. Every request it makes on the way is answered later than that, and by then
			// the user may be looking at another base, another tab or another set entirely.
			selectionContext() {
				return {
					collectionId: Number(this.collectionId),
					tab: this.activeTab,
					epoch: this.selectionEpoch
				};
			},
			isSameSelectionContext(context) {
				return context.collectionId === Number(this.collectionId) && context.tab === this.activeTab && context.epoch === this.selectionEpoch;
			},
			onSelect({
				id,
				selected,
				activate,
				hasChildren
			}) {
				const key = Number(id) || 0;
				if (key <= 0) {
					return;
				}

				// A click on the desktop hover checkbox arrives with activate=true — switch into
				// selection mode first, then apply the toggle.
				if (activate && !this.selection.mode) {
					this.selection.enter();
				}
				if (this.selection.has(key) !== selected) {
					// The record, not the bare id: a card ticked inside an opened level is not among the
					// items of the page, and its branch would have nowhere else to be remembered.
					this.selection.toggle({
						id: key,
						hasChildren: hasChildren === true
					});
				}

				// A set the user has touched card by card is no longer the one the server would resolve:
				// every id in it is named here, and the operation goes by those ids. The visual half is
				// computed and keeps its own answer.
				this.allInCollection = false;
				this.allPicked = false;
				this.allOwnedCount = null;
				this.selectionEpoch += 1;

				// Deselecting the last item leaves selection mode — the checkboxes should not
				// linger once nothing is selected (desktop reverts to the hover affordance).
				if (this.selection.count === 0) {
					this.resetSelection();
				}
			},
			async onSelectAll() {
				if (this.selectAllBusy) {
					return;
				}

				// Toggle the selection: the second press on a set that is already whole clears it, whether
				// that set was named by this button or ticked card by card.
				if (this.allSelectedShown) {
					this.resetSelection();
					return;
				}

				// The routing latch is raised only over a list with pages left: that is the one case where
				// the set holds documents this page cannot name. With everything loaded the ids are all
				// known, and the action goes the explicit way - the way that touches exactly them.
				if (this.hasMore) {
					// The set of "My documents" is every document of mine in this base, at any depth, and
					// only the server knows how big it is. A refused count leaves the selection as the user
					// left it, and the latch stays down rather than routing an operation of unknown volume.
					if (isOwnedByMe(this.activeTab)) {
						const context = this.selectionContext();
						let counted = 0;
						this.selectAllBusy = true;
						try {
							counted = await this.service.countOwnedInCollection(context.collectionId);
						} catch (error) {
							// Deliberately not symmetric with the silent success below, here and in
							// resolveOwnedVolume(): a refused count is the answer to a press the user made,
							// and swallowing it because the screen has moved on is worse than saying it a
							// moment later than it was wanted.
							this.showBulkError(error);
							return;
						} finally {
							this.selectAllBusy = false;
						}

						// The press belonged to a base, a tab and a set that may all be gone by now - the
						// answer is about none of them, and raising the latch on it would route the next
						// action at whatever is on screen instead. Leave without a word: the user has moved
						// on and never asked for this.
						if (!this.isSameSelectionContext(context)) {
							return;
						}
						this.allOwnedCount = counted;
					}
					this.allInCollection = true;
				}
				this.allPicked = true;
				this.pickedFromAll = true;
				// The open levels are ticked too: "all" includes what lies inside the cards, and each of
				// them can be unticked on its own afterwards.
				this.selection.set(this.visibleItems.map(item => this.selectionUnit(item)));
			},
			// Records rather than ids: with the latch down the operation goes the explicit way and asks
			// the selection whether anything is picked that holds documents inside it.
			selectionUnit(item) {
				return {
					id: Number(item.id) || 0,
					hasChildren: item.hasChildren === true
				};
			},
			// A "select all" trimmed by hand goes by the ticked cards: the toggle would bring back the
			// nested ones unticked on purpose, so it is not offered and the answer is "no".
			trimmedFromAll() {
				return this.pickedFromAll && !this.allPicked;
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
				if (type === 'archive') {
					void this.runArchive();
				} else if (type === 'delete') {
					void this.runDelete();
				} else if (type === 'move') {
					void this.runMove();
				}
			},
			async runArchive() {
				if (this.allInCollection) {
					await this.runAllInCollection('archive');
					return;
				}
				const ids = [...this.selection.ids];
				if (ids.length === 0) {
					return;
				}
				const confirmed = await this.confirmBulkOnSelection({
					ids,
					title: this.locMessage('NOTE_WORKSPACE_BULK_ARCHIVE_TITLE'),
					okText: this.locMessage('NOTE_WORKSPACE_BULK_ARCHIVE_ACTION'),
					countKey: 'NOTE_WORKSPACE_BULK_ARCHIVE_COUNT',
					danger: false,
					// On "My documents" the operation goes by the ticked cards: what lies under my article
					// may well belong to someone else, so the question is not asked and not defaulted to yes.
					withNested: !isOwnedByMe(this.activeTab) && !this.trimmedFromAll(),
					offerNested: isOwnedByMe(this.activeTab) || this.trimmedFromAll() ? false : null
				});
				if (!confirmed) {
					return;
				}
				await this.runBulk(() => this.service.archiveDocuments(ids, confirmed.withNested), 'archive');
			},
			async runDelete() {
				if (this.allInCollection) {
					await this.runAllInCollection('delete');
					return;
				}
				const ids = [...this.selection.ids];
				if (ids.length === 0) {
					return;
				}
				const confirmed = await this.confirmBulkOnSelection({
					ids,
					title: this.locMessage('NOTE_WORKSPACE_BULK_DELETE_TITLE'),
					okText: this.locMessage('NOTE_WORKSPACE_BULK_DELETE_ACTION'),
					countKey: 'NOTE_DOCUMENT_LIST_BULK_DELETE_COUNT',
					danger: true,
					// A deletion reaches no further than what was ticked unless asked to - except under
					// "select all" left whole, which already said "everything".
					withNested: this.allPicked && !isOwnedByMe(this.activeTab),
					offerNested: isOwnedByMe(this.activeTab) || this.trimmedFromAll() ? false : null
				});
				if (!confirmed) {
					return;
				}
				await this.runBulk(() => this.service.deleteDocuments(ids, confirmed.withNested), 'delete');
			},
			// "Move articles" is the window a single article moves in, opened by the sidebar: it picks the place
			// and holds a refusal, the page names the set and makes the move. Its outcome is told once the
			// window is gone, the way the other bulk actions tell theirs. What is told is the answer to the last
			// request, not the way the window went: one closed while the move was on its way is answered too.
			async runMove() {
				const ids = [...this.selection.ids];
				const openDialog = this.sidebarActions?.openMoveDocumentsDialog;
				if (ids.length === 0 || !main_core.Type.isFunction(openDialog)) {
					return;
				}
				const context = this.selectionContext();
				const latched = this.allInCollection;
				const plan = latched ? this.moveAllPlan(context) : this.moveSelectionPlan(ids, context);
				const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
				let request = null;
				let answered = false;
				await openDialog({
					...plan.window,
					sourceCollectionId: context.collectionId,
					opener,
					focusAfterMove: () => this.focusListAfterMove(),
					onSubmit: async (destination, {
						withNested,
						operationId
					}) => {
						// The set was named over the base, the tab and the selection the window was opened on;
						// with any of them gone it names nothing the user is looking at.
						if (!this.isSameSelectionContext(context) || this.allInCollection !== latched) {
							return {
								moved: false,
								dismissed: true
							};
						}
						answered = false;
						request = this.submitMove(() => plan.request(destination, withNested, operationId));
						const answer = await request;
						answered = true;
						return answer;
					}
				});
				if (request === null) {
					return;
				}

				// The window is gone; a refusal it never got to show is said over the page.
				const unseen = !answered;
				const answer = await request;
				if (answer.moved) {
					await this.runBulk(() => Promise.resolve(answer.outcome), 'move');
					return;
				}
				if (unseen) {
					this.showErrorToast(answer.error?.message || this.locMessage('NOTE_DOCUMENT_LIST_BULK_ERROR'));
				}

				// A refusal may follow a part already applied: the list is read as the server has it.
				await this.loadPage(false);
			},
			// The set of "select all" under the routing latch, named by the server: on "My articles" every
			// article of mine in the base, on "All articles" every live one with what lies under it.
			moveAllPlan(context) {
				const source = context.collectionId;
				if (isOwnedByMe(context.tab)) {
					const me = Number(main_core.Loc.getMessage('USER_ID')) || 0;
					return {
						window: {
							documents: [],
							// Mine in this base are moved, so none of them is a place; what lies under them is out of
							// reach. Mine in another base stay where they are, a place like any other.
							excludeRow: row => me > 0 && Number(row?.createdBy) === me && Number(row?.collectionId) === source,
							count: this.resolveOwnedVolume(context),
							// What lies under my article may well be someone else's: it stays unless asked.
							nested: {
								shown: true,
								checked: false
							}
						},
						request: (target, withNested, operationId) => this.service.moveAllOwnedInCollection(source, target.collectionId, target.parentId, !withNested, operationId)
					};
				}
				return {
					window: {
						documents: [],
						// The whole base goes, so nothing in it is a place, its root being where it all stands.
						excludeRow: row => Number(row?.collectionId) === source,
						place: {
							collectionId: source,
							parentId: null
						},
						count: this.service.countInCollection(source),
						nested: null
					},
					request: (target, withNested, operationId) => this.service.moveAllInCollection(source, target.collectionId, target.parentId, operationId)
				};
			},
			// The set ticked card by card, or "select all" over a list loaded to the end. The tab sets the
			// default of the toggle: on "All articles" the subtree has always travelled with the card, on "My
			// articles" what lies under my article may belong to someone else. "Select all" left whole on
			// "All articles" already said "everything", and asks nothing.
			moveSelectionPlan(ids, context) {
				const ownedOnly = isOwnedByMe(context.tab);
				const askNested = (ownedOnly || !this.allPicked) && this.selectionLeavesNested(ids);
				return {
					window: {
						documents: this.moveDocumentsOf(ids, context.collectionId),
						nested: {
							shown: askNested,
							checked: !ownedOnly
						}
					},
					request: (target, withNested, operationId) => this.service.moveDocuments(ids, target.collectionId, target.parentId, !withNested, operationId)
				};
			},
			// Where each ticked article stands, for the window to tell the place they share. One it cannot
			// place (ticked inside a level closed since) shares none.
			moveDocumentsOf(ids, collectionId) {
				const known = new Map(this.visibleItems.map(item => [Number(item.id) || 0, item]));
				return ids.map(id => {
					const item = known.get(Number(id)) ?? this.sidebarStore?.queries?.findLoadedDocument?.(collectionId, Number(id)) ?? null;
					return item === null ? {
						id,
						collectionId: null,
						parentId: null
					} : {
						id,
						collectionId,
						parentId: item.parentId ?? null
					};
				});
			},
			// Whether the set leaves a nested article out: a ticked card holds one that is not ticked. A level
			// not read to the end counts as left out - nobody has seen, let alone ticked, what lies in it.
			selectionLeavesNested(ids) {
				const picked = new Set(ids.map(id => Number(id)));
				const tree = this.listTree;
				const collectionId = Number(this.collectionId);
				const leavesOut = id => {
					const level = tree?.level(collectionId, id) ?? null;
					const items = level?.items ?? [];
					if (level === null || level.loading === true || level.cursor || items.length === 0) {
						return true;
					}
					return items.some(child => {
						const childId = Number(child.id ?? child.documentId) || 0;
						return !picked.has(childId) || child.hasChildren === true && leavesOut(childId);
					});
				};
				return this.selection.list.some(entry => {
					return picked.has(Number(entry.id)) && entry.hasChildren === true && leavesOut(Number(entry.id));
				});
			},
			// The move itself, answered in the window: a refusal and an outcome that moved nothing keep it open
			// with the reason, the rest closes it.
			async submitMove(request) {
				this.bulkBusy = true;
				let outcome = null;
				try {
					outcome = await request();
				} catch (error) {
					// A move of my articles goes in chunks: part of the set may be gone, and the counted
					// volume with it.
					this.allOwnedCount = null;
					return {
						moved: false,
						error: this.moveRefusal(error)
					};
				} finally {
					this.bulkBusy = false;
				}
				const unmoved = this.moveOutcomeRefusal(outcome);
				return unmoved === null ? {
					moved: true,
					outcome
				} : {
					moved: false,
					error: unmoved
				};
			},
			moveRefusal(error) {
				const codes = main_core.Type.isArray(error?.codes) ? error.codes.map(String) : [];
				const code = String(error?.code || codes[0] || '');
				let message = error?.message || this.locMessage('NOTE_DOCUMENT_LIST_BULK_ERROR');
				if (code === 'NOTE_BULK_LIMIT_EXCEEDED') {
					message = this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT');
				} else if (code === 'NOTE_INVALID_TARGET' || codes.includes('NOTE_INVALID_TARGET')) {
					message = this.locMessage('NOTE_WORKSPACE_BULK_INVALID_TARGET');
				}
				return {
					code,
					codes: codes.length > 0 ? codes : [code].filter(Boolean),
					message
				};
			},
			// An answer that moved nothing, in the words reportOutcome() would have used for its toast.
			moveOutcomeRefusal(outcome) {
				if (outcome?.limitExceeded) {
					return {
						message: this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT')
					};
				}
				const processed = Number(outcome?.processedCount) || 0;
				if (processed > 0 || outcome?.deferredTail === true) {
					return null;
				}
				const skipped = Number(outcome?.skippedCount) || 0;
				const noAccess = Number(outcome?.skippedByAccessCount) || 0;
				return {
					message: this.locMessage(skipped > 0 && noAccess === skipped ? 'NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL' : 'NOTE_DOCUMENT_LIST_BULK_NOTHING')
				};
			},
			// The bulk bar goes with the moved set: the focus goes to the list it was moved from.
			focusListAfterMove() {
				const list = this.$refs.documentList;
				if (!list) {
					return false;
				}
				list.focusRoot();
				return true;
			},
			async runAllInCollection(action) {
				const isDelete = action === 'delete';
				const context = this.selectionContext();
				// The tab decides both the pair of endpoints and what the confirmation is allowed to say:
				// on "My documents" the set is mine alone, and nothing about it may speak of the base.
				const ownedOnly = isOwnedByMe(context.tab);
				const countKey = isDelete ? 'NOTE_DOCUMENT_LIST_BULK_DELETE_COUNT' : 'NOTE_WORKSPACE_BULK_ARCHIVE_COUNT';
				const volume = ownedOnly ? await this.resolveOwnedVolume(context) : null;
				if (ownedOnly && volume === null) {
					return;
				}
				const confirmed = await this.openBulkConfirm({
					title: this.locMessage(isDelete ? 'NOTE_WORKSPACE_BULK_DELETE_TITLE' : 'NOTE_WORKSPACE_BULK_ARCHIVE_TITLE'),
					okText: this.locMessage(isDelete ? 'NOTE_WORKSPACE_BULK_DELETE_ACTION' : 'NOTE_WORKSPACE_BULK_ARCHIVE_ACTION'),
					danger: isDelete,
					// My set is named by its volume - the count the server gave when the latch was raised,
					// in the same phrases an explicit selection uses. The base-wide operation has no number
					// of its own and names the base in words instead.
					countKey: ownedOnly ? countKey : null,
					initialCount: ownedOnly ? volume : null,
					bodyText: ownedOnly ? null : this.locMessage(isDelete ? 'NOTE_WORKSPACE_BULK_DELETE_ALL_CONFIRM' : 'NOTE_WORKSPACE_BULK_ARCHIVE_ALL_CONFIRM')
				});
				if (!confirmed)
					// openBulkConfirm resolves {withNested} or null
					{
						return;
					}

				// The confirmation is a wait like any other: the base it named, the tab that chose the
				// endpoints and the latch that made the set the server's are all read from before it.
				if (!this.isSameSelectionContext(context) || !this.allInCollection) {
					return;
				}
				await this.runBulk(() => this.runAllInCollectionRequest(action, context.collectionId, ownedOnly), action);
			},
			// The volume of the set behind the latch on "My documents": the count taken when the latch was
			// raised, asked for again when a failed operation dropped it - by then part of the set is
			// already applied and the old number describes nothing. Null means the caller has no volume to
			// print and no business going on: the count was refused, or the user has moved elsewhere.
			async resolveOwnedVolume(context) {
				if (this.allOwnedCount !== null) {
					return this.allOwnedCount;
				}
				let counted = 0;
				// The action is under way from the press, not from the request it ends with: this count
				// runs before any dialog is open, and onBulkAction() reads the same flag to turn a second
				// press away - otherwise it opens a second window over the same destructive action.
				this.bulkBusy = true;
				try {
					counted = await this.service.countOwnedInCollection(context.collectionId);
				} catch (error) {
					this.showBulkError(error);
					return null;
				} finally {
					this.bulkBusy = false;
				}
				if (!this.isSameSelectionContext(context)) {
					return null;
				}
				this.allOwnedCount = counted;
				return counted;
			},
			runAllInCollectionRequest(action, collectionId, ownedOnly) {
				if (action === 'delete') {
					return ownedOnly ? this.service.deleteAllOwnedInCollection(collectionId) : this.service.deleteAllInCollection(collectionId);
				}
				return ownedOnly ? this.service.archiveAllOwnedInCollection(collectionId) : this.service.archiveAllInCollection(collectionId);
			},
			// Whether any selected document has live children — read from the selection itself, where the
			// flag was put when the card was ticked, so the decision needs no dry-run round-trip. The list
			// of items cannot answer: it holds the top level alone, and a card ticked inside an opened
			// level is not in it - the very case the "with nested" toggle exists for.
			selectionHasNested(ids) {
				const picked = new Set(ids.map(id => Number(id)));
				return this.selection.list.some(entry => picked.has(Number(entry.id)) && entry.hasChildren === true);
			},
			confirmBulkOnSelection({
				ids,
				title,
				okText,
				countKey,
				danger,
				withNested,
				offerNested = null
			}) {
				// Offer the "with nested" toggle only when the selection actually contains documents with
				// live children (E) — determined locally, no server call. The caller may answer the
				// question outright instead, and a "no" from it closes the dry-run along with the toggle:
				// the dry-run exists only to price a subtree nobody is going to take.
				const hasNested = offerNested === null ? this.selectionHasNested(ids) : offerNested === true;

				// Memoize the subtree dry-run so toggling back and forth never re-hits the server for the
				// same selection (ids are fixed for this confirm).
				let expandedResolution = null;
				return this.openBulkConfirm({
					title,
					okText,
					danger,
					withNested,
					offerNested: hasNested,
					countKey,
					// Roots-only volume is exact whenever the selection can't expand (no children, or the
					// toggle is off), so the common case shows the count immediately with no dry-run.
					initialCount: ids.length,
					// The dry-run is consulted only to expand a subtree; the roots-only branch
					// resolves locally. Absent entirely when nothing can expand.
					resolveCount: hasNested ? nextWithNested => {
						if (!nextWithNested) {
							return Promise.resolve({
								affectedCount: ids.length,
								limitExceeded: false,
								hasNested: true
							});
						}
						if (expandedResolution) {
							return Promise.resolve(expandedResolution);
						}
						return this.service.resolveBulkSelection(ids, true).then(resolution => {
							expandedResolution = resolution;
							return resolution;
						});
					} : null
				});
			},
			async runBulk(operation, action) {
				this.bulkBusy = true;
				let succeeded = false;
				try {
					const outcome = await operation();
					this.reportOutcome(outcome, action);

					// Limit exceeded means nothing was applied: keep the selection so the user can trim
					// it and skip the reload — the list is unchanged.
					if (outcome?.limitExceeded) {
						return;
					}
					this.resetSelection();
					// Signal a change only when something was actually processed; an empty result must
					// not refresh the sidebar (parity with archive/recyclebin). A deferred tail is a
					// change too: the documents are on their way even if the synchronous part moved none.
					succeeded = Number(outcome?.processedCount) > 0 || outcome?.deferredTail === true;
				} catch (error) {
					this.showBulkError(error);
					// Author-scoped archive and delete apply in chunks, so a refusal regularly means part of
					// the set is already gone: the counted volume describes nothing any more and would be
					// printed before the next destructive action as if it did. The routing latch stays up -
					// the server resolves the set anew, and dropping it would silently change the operation.
					this.allOwnedCount = null;
				} finally {
					this.bulkBusy = false;
				}

				// Re-fetch on both success and failure so the list reflects the server's authoritative state.
				await this.loadPage(false);

				// The initiator is excluded from the bulk pull fan-out, so refresh the sidebar tree
				// locally — otherwise the moved/archived/deleted documents linger in the sidebar.
				if (succeeded) {
					main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.DOCUMENTS_BULK_CHANGED, new main_core_events.BaseEvent({
						data: {}
					}));
				}
			},
			reportOutcome(outcome, action) {
				if (outcome?.limitExceeded) {
					this.showErrorToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT'));
					return;
				}

				// The answer came before the work was over: the counters cover the part that went through
				// synchronously, and the rest of the set is still travelling. A number here would read as
				// the whole set, so the phrase says what happened instead of counting it.
				if (outcome?.deferredTail === true) {
					this.showSuccessToast(this.locMessage('NOTE_WORKSPACE_BULK_MOVE_DEFERRED_TAIL'));
					return;
				}
				const processed = Number(outcome?.processedCount) || 0;
				const skipped = Number(outcome?.skippedCount) || 0;
				const noAccess = Number(outcome?.skippedByAccessCount) || 0;

				// Nothing applied: either the selection was already empty of eligible docs, or every
				// item was blocked. Say why instead of a cheerful "done".
				if (processed === 0) {
					if (skipped > 0 && noAccess === skipped) {
						this.showErrorToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL'));
					} else {
						this.showSuccessToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_NOTHING'));
					}
					return;
				}

				// Full success: one short, action-specific line — no "processed/skipped" bookkeeping.
				if (skipped === 0) {
					this.showSuccessToast(this.bulkDoneMessage(action, processed));
					return;
				}

				// Partial success: a single whole phrase (no fragment gluing), pluralised on the
				// processed count; the skipped count rides along as a bare number.
				this.showSuccessToast(this.bulkPartialMessage(action, processed, skipped));
			},
			bulkDoneMessage(action, count) {
				const key = action === 'delete' ? 'NOTE_DOCUMENT_LIST_BULK_DONE_DELETE' : action === 'move' ? 'NOTE_DOCUMENT_LIST_BULK_DONE_MOVE' : 'NOTE_DOCUMENT_LIST_BULK_DONE_ARCHIVE';
				return main_core.Loc.getMessagePlural(key, count, {
					'#COUNT#': count
				});
			},
			bulkPartialMessage(action, done, skipped) {
				const key = action === 'delete' ? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_DELETE' : action === 'move' ? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_MOVE' : 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_ARCHIVE';
				return main_core.Loc.getMessagePlural(key, done, {
					'#DONE#': done,
					'#SKIPPED#': skipped
				});
			},
			showBulkError(error) {
				const code = String(error?.code || '');
				if (code === 'NOTE_BULK_LIMIT_EXCEEDED') {
					this.showErrorToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT'));
					return;
				}
				if (code === 'NOTE_INVALID_TARGET') {
					this.showErrorToast(this.locMessage('NOTE_WORKSPACE_BULK_INVALID_TARGET'));
					return;
				}
				this.showErrorToast(error?.message || this.locMessage('NOTE_DOCUMENT_LIST_BULK_ERROR'));
			},
			openBulkConfirm({
				title,
				okText,
				danger,
				bodyText,
				withNested,
				offerNested,
				countKey,
				initialCount,
				resolveCount
			}) {
				// Show the "with nested" toggle only when the backend reports live children among the
				// selection (offerNested); otherwise the default withNested is returned untouched (E).
				const hasToggle = withNested !== undefined && withNested !== null && offerNested === true;
				const hasCount = typeof countKey === 'string' && typeof initialCount === 'number';
				return new Promise(resolve => {
					let isResolved = false;
					let currentWithNested = Boolean(withNested);
					let countRequestId = 0;
					let okButton = null;
					const finish = value => {
						if (isResolved) {
							return;
						}
						isResolved = true;
						resolve(value);
					};
					const formatCount = count => main_core.Loc.getMessagePlural(countKey, count, {
						'#COUNT#': count
					}) || '';
					const textNode = main_core.Tag.render`<div class="note-workspace-bulk-confirm-text"></div>`;
					textNode.textContent = hasCount ? formatCount(initialCount) : '';

					// The volume and the explanation are two lines, not one slot for either.
					let bodyNode = null;
					if (main_core.Type.isStringFilled(bodyText)) {
						bodyNode = main_core.Tag.render`<div class="note-workspace-bulk-confirm-text --body"></div>`;
						bodyNode.textContent = bodyText;
					}
					const limitNode = main_core.Tag.render`<div class="note-workspace-bulk-confirm-limit"></div>`;
					limitNode.style.display = 'none';
					limitNode.textContent = this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT');
					let toggleInput = null;
					let toggleNode = null;
					if (hasToggle) {
						toggleInput = document.createElement('input');
						toggleInput.type = 'checkbox';
						toggleInput.className = 'ui-checkbox__input';
						toggleInput.checked = currentWithNested;
						const boxSpan = main_core.Tag.render`
						<span class="ui-checkbox__box" aria-hidden="true">
							<span class="ui-checkbox__icon"><span class="ui-icon-set --check-m"></span></span>
						</span>
					`;
						const textSpan = main_core.Tag.render`<span class="ui-checkbox__label-text"></span>`;
						textSpan.textContent = this.locMessage('NOTE_WORKSPACE_BULK_NESTED_TOGGLE');
						toggleNode = main_core.Tag.render`<label class="ui-checkbox --size-md note-workspace-bulk-confirm-toggle"></label>`;
						if (currentWithNested) {
							toggleNode.classList.add('--checked');
						}
						toggleNode.append(toggleInput, boxSpan, textSpan);
						// Hidden until the on-open probe confirms nested actually expands the selection —
						// avoids a toggle that appears then vanishes for an already-complete subtree.
						toggleNode.style.display = 'none';
					}
					const content = main_core.Tag.render`
					<div class="note-workspace-bulk-confirm-content">
						${textNode}
						${bodyNode}
						${toggleNode}
						${limitNode}
					</div>
				`;
					const refreshCount = ({
						immediate = false
					} = {}) => {
						if (!hasCount || !resolveCount) {
							return;
						}
						const requestId = ++countRequestId;
						let settled = false;
						let loaderTimer = null;
						// On open with the toggle already on (archive) the recount is a guaranteed server
						// round-trip, so block the button immediately — no available→loading→available flicker.
						// On toggle changes, delay the waiting state: local and cached branches settle
						// synchronously and shouldn't flash a spinner.
						if (immediate) {
							okButton?.setWaiting(true);
						} else {
							loaderTimer = setTimeout(() => {
								if (settled || requestId !== countRequestId) {
									return;
								}
								okButton?.setWaiting(true);
							}, 120);
						}
						resolveCount(currentWithNested).then(resolution => {
							settled = true;
							if (loaderTimer) {
								clearTimeout(loaderTimer);
							}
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
							settled = true;
							if (loaderTimer) {
								clearTimeout(loaderTimer);
							}
							if (requestId !== countRequestId) {
								return;
							}
							okButton?.setWaiting(false);
						});
					};
					if (toggleInput) {
						toggleInput.addEventListener('change', () => {
							currentWithNested = toggleInput.checked;
							toggleNode.classList.toggle('--checked', currentWithNested);
							refreshCount();
						});
					}

					// All bulk confirms mirror the single-delete dialog: prominent Cancel first (FILLED),
					// understated action second (PLAIN) — regardless of the danger flag (C).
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
								withNested: currentWithNested
							});
							dialog.hide();
						}
					});
					const cancelButton = new ui_buttons.Button({
						text: this.locMessage('NOTE_WORKSPACE_BULK_CANCEL'),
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

					// A selection that contains parents needs one server dry-run to know whether "with
					// nested" would pull in anything beyond the explicit picks. Open with the button
					// spinning and the toggle hidden; reveal it only if the subtree truly extends past the
					// selection. This decides visibility from real data before the popup is interactive, so
					// the toggle never appears-then-vanishes and never sits there doing nothing.
					if (hasToggle && resolveCount) {
						const probeId = ++countRequestId;
						okButton?.setWaiting(true);
						resolveCount(true).then(resolution => {
							if (probeId !== countRequestId) {
								return;
							}
							okButton?.setWaiting(false);
							const limitExceeded = resolution?.limitExceeded === true;
							const expanded = Number(resolution?.affectedCount) || 0;
							// Show the toggle only when nested reaches past the explicit selection.
							toggleNode.style.display = expanded > initialCount ? '' : 'none';
							// Archive defaults the toggle on, so reflect the real expanded volume at once;
							// delete keeps the roots-only count until the user opts in.
							if (currentWithNested) {
								limitNode.style.display = limitExceeded ? '' : 'none';
								textNode.style.display = limitExceeded ? 'none' : '';
								textNode.textContent = formatCount(expanded);
								okButton?.setDisabled(limitExceeded);
							}
						}).catch(() => {
							if (probeId !== countRequestId) {
								return;
							}
							okButton?.setWaiting(false);
							// Fall back to showing the toggle so the control stays available on error.
							toggleNode.style.display = '';
						});
					}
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
			locMessage(id) {
				return main_core.Loc.getMessage(id) || '';
			}
		},
		// language=Vue
		template: `
		<div class="note-workspace-page" data-testid="note-workspace-page">
			<teleport to="#note-page-header-slot">
				<div class="note-page-document-header">
					<div class="note-page-document-titles">
						<div class="note-page-breadcrumb">
							<span v-if="showBreadcrumbRoot" class="note-page-breadcrumb-root">{{ breadcrumbRoot }}</span>
							<template v-if="title">
								<BIcon
									v-if="showBreadcrumbRoot"
									class="note-page-breadcrumb-separator"
									name="chevron-right-s"
									:size="24"
								/>
								<span class="note-page-breadcrumb-current"><span
									v-if="collectionEmoji"
									class="note-workspace-page__crumb-emoji"
									aria-hidden="true"
								>{{ collectionEmoji }}</span>{{ title }}</span>
							</template>
						</div>
					</div>
					<div class="note-page-document-header-right">
						<div class="note-page-document-actions">
							<template v-if="isMobile">
								<button
									v-if="showAboutDone"
									type="button"
									class="ui-btn --air ui-btn-md --style-filled ui-btn-no-caps"
									:class="{ 'ui-btn-disabled': isAboutDoneBlocked }"
									:aria-disabled="isAboutDoneBlocked ? 'true' : null"
									:title="isAboutDoneBlocked ? aboutSaveBlockedReason : null"
									:aria-label="aboutDoneAriaLabel"
									data-testid="note-workspace-description-done-btn"
									@click="onAboutDone"
								>
									{{ messages.descriptionDone }}
								</button>
								<button
									v-if="showCreateButton"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.createDocument"
									:aria-label="messages.createDocument"
									data-testid="note-collection-create-document"
									@click="onCreateDocument"
								>
									<div class="ui-icon-set --plus-l"></div>
								</button>
								<button
									v-if="hasMobileMenu"
									ref="moreButton"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.more"
									:aria-label="messages.more"
									data-testid="note-collection-more"
									aria-haspopup="menu"
									:aria-expanded="moreMenuOpen ? 'true' : 'false'"
									@click="openMoreMenu"
								>
									<div class="ui-icon-set --more-l"></div>
								</button>
							</template>
							<template v-else>
								<div
									v-if="showAboutDone"
									class="note-workspace-about-sync"
									:class="{ 'note-workspace-about-sync--saving': aboutSaving }"
									aria-hidden="true"
									data-testid="note-workspace-description-sync-badge"
								>
									<span class="note-workspace-about-sync__dot"></span>
								</div>
								<button
									v-if="showAboutDone"
									type="button"
									class="ui-btn --air ui-btn-md --style-filled ui-btn-no-caps"
									:class="{ 'ui-btn-disabled': isAboutDoneBlocked }"
									:aria-disabled="isAboutDoneBlocked ? 'true' : null"
									:title="isAboutDoneBlocked ? aboutSaveBlockedReason : null"
									:aria-label="aboutDoneAriaLabel"
									data-testid="note-workspace-description-done-btn"
									@click="onAboutDone"
								>
									{{ messages.descriptionDone }}
								</button>
								<button
									v-if="showCreateButton"
									type="button"
									class="ui-btn --air ui-btn-md --style-filled ui-btn-no-caps --with-left-icon"
									data-testid="note-collection-create-document"
									@click="onCreateDocument"
								>
									<div class="ui-icon-set --plus-30"></div>
									{{ messages.createDocument }}
								</button>
								<button
									v-if="showCopyLink"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.copyLink"
									:aria-label="messages.copyLink"
									data-testid="note-collection-copy-link"
									@click="onCopyLink"
								>
									<div class="ui-icon-set --o-link"></div>
								</button>
								<button
									v-if="hasMenu"
									ref="moreButton"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.more"
									:aria-label="messages.more"
									data-testid="note-collection-more"
									aria-haspopup="menu"
									:aria-expanded="moreMenuOpen ? 'true' : 'false'"
									@click="openMoreMenu"
								>
									<div class="ui-icon-set --more-l"></div>
								</button>
							</template>
						</div>
					</div>
				</div>
			</teleport>

			<div class="note-workspace-page__body">
			<!-- The deletion frames how the whole page is read, so it stands above the name, not as a
					 caption under it. It only tells, the same way the warning above a document in the bin
					 does: what may be done about the base lives in the more menu. -->
			<div v-if="isTrashed" class="note-workspace-page__trash-notice" role="status">
				<BIcon
					class="note-workspace-page__trash-notice-icon"
					:name="Outline.EXCLAMATION_CIRCLE"
					:size="16"
					aria-hidden="true"
				/>
				<span class="note-workspace-page__trash-notice-text">{{ trashNoticeText }}</span>
			</div>
			<div class="note-workspace-page__title-row">
				<EmojiSlot
					v-if="collection"
					:key="collectionId"
					kind="collection"
					:emoji="collectionEmoji"
					:editable="canChangeCollectionEmoji"
					@change="onCollectionEmojiChange"
				/>
				<input
					v-if="isRenamingTitle"
					ref="titleInput"
					class="note-workspace-page__title-input"
					type="text"
					v-model="titleDraft"
					@keydown.enter="onTitleEnter($event)"
					@keydown.escape="onTitleEscape"
					@blur="onTitleBlur"
				/>
				<!-- The controls sit inside the heading to ride its baseline, so its accessible name is
						 pinned to the title alone: computed from the content it would read out the label of every
						 button after it. The buttons keep their own names and stay reachable. -->
				<h2 v-else class="note-workspace-page__title" :aria-label="title">{{ titleParts.head }}<span
					class="note-workspace-page__title-tail"
				>{{ titleParts.last }}<span
					v-if="canRenameCollection || showFavoriteToggle || showSubscribeToggle"
					class="note-workspace-page__title-actions"
				><button
					v-if="canRenameCollection"
					type="button"
					class="note-workspace-page__title-edit"
					:aria-label="messages.renameCollection"
					@click="onStartRenameTitle"
				><span class="ui-icon-set --edit-m" aria-hidden="true"></span></button><button
					v-if="showFavoriteToggle"
					type="button"
					class="note-workspace-page__favorite"
					:class="{ '--on': isFavorite }"
					:title="isFavorite ? messages.favoriteOff : messages.favoriteOn"
					:aria-label="isFavorite ? messages.favoriteOff : messages.favoriteOn"
					:aria-pressed="isFavorite ? 'true' : 'false'"
					:disabled="isTogglingFavorite"
					@click="onToggleFavorite"
				><BIcon :name="isFavorite ? Solid.FAVORITE : Outline.FAVORITE" :size="20" class="note-workspace-page__favorite-icon" /></button><button
					v-if="showSubscribeToggle"
					type="button"
					class="note-workspace-page__subscribe"
					:class="{ '--on': isSubscribed }"
					:title="isSubscribed ? messages.subscribed : messages.subscribe"
					:aria-label="isSubscribed ? messages.subscribed : messages.subscribe"
					:aria-pressed="isSubscribed ? 'true' : 'false'"
					:disabled="isTogglingSubscription"
					@click="onToggleSubscription"
				><BIcon :name="isSubscribed ? Solid.NOTIFICATION : Outline.NOTIFICATION" :size="20" class="note-workspace-page__subscribe-icon" /></button></span></span></h2>
			</div>

			<!-- Renders the point the bulk actions panel follows: in place of the tab row at rest, pinned
					 over the page header once the list is scrolled. Must stand right before the tab row. -->
			<AirBulkActionsPanel
				v-if="showBulkActions"
				section="active"
				:selected-count="selectedCount"
				:all-selected="allSelectedShown"
				:is-mobile="isMobile"
				@action="onBulkAction"
				@select-all="onSelectAll"
				@clear="onBulkClear"
			/>
			<div
				ref="tabs"
				class="note-workspace-page__tabs"
				:class="{ 'note-workspace-page__tabs--covered': bulkPanelShown }"
				role="tablist"
				:aria-label="messages.tabsLabel"
				@keydown="onTabsKeydown"
			>
				<button
					v-for="tab in visibleTabs"
					:key="tab.id"
					type="button"
					:id="'${TAB_ID_PREFIX}' + tab.id"
					class="note-workspace-page__tab"
					:data-testid="tab.testId"
					:class="{ 'note-workspace-page__tab--active': activeTab === tab.id }"
					role="tab"
					aria-controls="${TAB_PANEL_ID}"
					:aria-selected="activeTab === tab.id"
					:tabindex="activeTab === tab.id ? 0 : -1"
					@click="setTab(tab.id)"
				>
					{{ tab.label }}
				</button>
			</div>

			<div
				id="${TAB_PANEL_ID}"
				class="note-workspace-page__tabpanel"
				role="tabpanel"
				:aria-labelledby="activeTabId"
			>
			<template v-if="isAboutTab">
				<!-- A visitor keeps the tab whatever the answer is: the description is what the link is
						 opened for, and a base without one says so on the tab itself. -->
				<PublicAboutPanel
					v-if="isPublicMode"
					:content="publicDescriptionContent"
					:settled="publicDescriptionSettled"
					:failed="publicDescriptionFailed"
					:router-base="routerBase"
					@open-internal-link="onOpenInternalLink"
				/>
				<AboutPanel
					v-else
					ref="about"
					:main-document-id="mainDocumentId"
					:has-description="hasDescription"
					:can-manage="canManagePermissions"
					@state-change="onAboutStateChange"
					@open-internal-link="onOpenInternalLink"
				/>
				<DocumentSection
					v-if="showAboutDocuments"
					ref="aboutDocumentsSection"
					tabindex="-1"
					:label="messages.documentsSection"
					:heading-level="3"
					:loading="loading"
					test-id="note-workspace-about-documents"
					@toggle="onAboutDocumentsToggle"
				>
					<div
						v-if="showListError"
						class="note-workspace-page__empty"
						role="status"
						aria-live="off"
						data-testid="note-workspace-about-documents-error"
					>
						<p class="note-workspace-page__empty-text note-workspace-page__empty-text--error">
							{{ messages.listLoadError }}
						</p>
						<button
							type="button"
							class="ui-btn --air ui-btn-md --style-tinted ui-btn-no-caps"
							data-testid="note-workspace-about-documents-retry"
							@click="onRetryList"
						>
							{{ messages.listRetry }}
						</button>
					</div>
					<DocumentList
						v-else
						ref="documentList"
						data-testid="note-workspace-about-documents-list"
						v-bind="documentListBindings"
					/>
				</DocumentSection>
			</template>
			<template v-else>
				<NoteWorkspaceEmptyStateComponent v-if="showEmpty" :text="messages.emptyText" />
				<DocumentList v-else-if="!hasError" ref="documentList" v-bind="documentListBindings" />
			</template>
			</div>
			</div>

		</div>
	`
	};

	exports.NoteWorkspaceEmptyStateComponent = NoteWorkspaceEmptyStateComponent;
	exports.NoteWorkspacePageComponent = NoteWorkspacePageComponent;

})(this.BX.Note = this.BX.Note || {}, BX.UI, window, window, BX, BX.Event, BX.Main, BX.Vue3, BX.UI.Notification, BX.UI.System, BX.UI.IconSet, window, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, BX.Note.Permissions, BX.Note.Sidebar, BX.Note.Ui, BX.Note.Ui, BX.Note, BX.Note.Ui, BX.Note.Editor, BX.Note.Ui, BX.Note);
//# sourceMappingURL=workspace.bundle.js.map

/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, main_core_events, im_v2_application_core, im_v2_const, im_v2_lib_logger, ui_dexie, im_v2_lib_localStorage) {
	'use strict';

	const DB_NAME = 'bx-im-drafts';
	const recentDraftLocalStorageKey = 'recentDraft';
	const copilotDraftLocalStorageKey = 'copilotDraft';
	class IndexedDbManager {
		static getInstance() {
			if (!this.instance) {
				this.instance = new this();
			}
			return this.instance;
		}
		constructor() {
			this.db = new ui_dexie.Dexie(DB_NAME);
			this.db.version(1).stores({
				drafts: ''
			});
		}
		async migrateFromLocalStorage() {
			const migrationStatus = await this.db.drafts.get('migration_status');
			if (migrationStatus) {
				return;
			}
			const recentDrafts = im_v2_lib_localStorage.LocalStorageManager.getInstance().get(recentDraftLocalStorageKey, {});
			this.set(recentDraftLocalStorageKey, recentDrafts);
			im_v2_lib_localStorage.LocalStorageManager.getInstance().remove(recentDraftLocalStorageKey);
			const copilotDrafts = im_v2_lib_localStorage.LocalStorageManager.getInstance().get(copilotDraftLocalStorageKey, {});
			this.set(copilotDraftLocalStorageKey, copilotDrafts);
			im_v2_lib_localStorage.LocalStorageManager.getInstance().remove(copilotDraftLocalStorageKey);
			this.setMigrationFinished();
		}
		set(key, value) {
			this.db.drafts.put(value, key);
		}
		setMigrationFinished() {
			const result = {
				[recentDraftLocalStorageKey]: true,
				[copilotDraftLocalStorageKey]: true
			};
			this.db.drafts.put(result, 'migration_status');
		}
		async get(key, defaultValue = null) {
			await this.migrateFromLocalStorage();
			const value = await this.db.drafts.get(key);
			return value || defaultValue;
		}
		async update(key, mutator) {
			await this.migrateFromLocalStorage();
			await this.db.transaction('rw', this.db.drafts, async () => {
				const current = await this.db.drafts.get(key);
				const copy = main_core.Type.isPlainObject(current) ? {
					...current
				} : {};
				await this.db.drafts.put(mutator(copy), key);
			});
		}
	}

	const WRITE_TO_STORAGE_TIMEOUT = 1000;
	const SHOW_DRAFT_IN_RECENT_TIMEOUT = 1500;
	const STORAGE_KEY = 'recentDraft';
	const NOT_AVAILABLE_CHAT_TYPES = new Set([im_v2_const.ChatType.comment]);
	const STANDALONE_SECTION_CHAT_TYPES = new Set([im_v2_const.ChatType.taskComments, im_v2_const.ChatType.lines]);
	class DraftManager {
		static instance = null;
		inited = false;
		drafts = {};
		#changedDialogIds = new Set();
		#changeVersions = new Map();
		#changeCounter = 0;
		#editSessions = new Map();
		#isSubscribedToRecentItems = false;
		static getInstance() {
			if (!DraftManager.instance) {
				DraftManager.instance = new DraftManager();
			}
			return DraftManager.instance;
		}
		constructor() {
			main_core_events.EventEmitter.subscribe(im_v2_const.EventType.layout.onLayoutChange, this.#onLayoutChange.bind(this));
		}
		async initDraftHistory() {
			let draftHistory = null;
			try {
				draftHistory = await IndexedDbManager.getInstance().get(STORAGE_KEY, {});
			} catch (error) {
				// eslint-disable-next-line no-console
				console.error('DraftManager: error initing draft history', error);
				return;
			}
			this.#fillDraftsFromStorage(draftHistory);
			this.#subscribeRecentItems();
			im_v2_lib_logger.Logger.warn('DraftManager: initDrafts:', this.drafts);
			this.#setRecentListDraftText();
			this.inited = true;
		}
		setDraftText(dialogId, text) {
			if (!this.#canWriteDraft(dialogId)) {
				return;
			}
			if (!this.drafts[dialogId]) {
				this.drafts[dialogId] = {};
			}
			this.drafts[dialogId].text = text;
			this.#markChanged(dialogId);
			this.#refreshSaveTimeout();
		}
		setDraftPanel(dialogId, panelType, panelContext) {
			if (!this.#canWriteDraft(dialogId) || panelType === im_v2_const.TextareaPanelType.edit) {
				return;
			}
			const hasNothingToRemember = !this.drafts[dialogId] && panelType === im_v2_const.TextareaPanelType.none;
			if (hasNothingToRemember) {
				return;
			}
			if (!this.drafts[dialogId]) {
				this.drafts[dialogId] = {};
			}
			this.drafts[dialogId].panelType = panelType;
			this.drafts[dialogId].panelContext = this.#copyPanelContext(panelContext);
			this.#markChanged(dialogId);
			this.#refreshSaveTimeout();
		}
		setDraftMentions(dialogId, mentions) {
			if (!this.#canWriteDraft(dialogId)) {
				return;
			}
			if (!this.drafts[dialogId]) {
				this.drafts[dialogId] = {};
			}
			this.drafts[dialogId].mentions = mentions;
			this.#markChanged(dialogId);
			this.#refreshSaveTimeout();
		}
		startEditSession(dialogId) {
			if (!this.#isValidDialogId(dialogId)) {
				return;
			}
			if (!this.#editSessions.has(dialogId)) {
				this.#editSessions.set(dialogId, null);
			}
		}
		setEditSession(dialogId, session) {
			if (!this.isInEditSession(dialogId)) {
				return;
			}
			this.#editSessions.set(dialogId, {
				...session,
				mentions: {
					...session.mentions
				}
			});
		}
		getEditSession(dialogId) {
			const session = this.#editSessions.get(dialogId);
			if (!session) {
				return undefined;
			}
			return {
				...session,
				mentions: {
					...session.mentions
				}
			};
		}
		finishEditSession(dialogId) {
			this.#editSessions.delete(dialogId);
			return this.peekDraft(dialogId);
		}
		isInEditSession(dialogId) {
			return this.#editSessions.has(dialogId);
		}
		peekDraft(dialogId) {
			const draft = this.drafts[dialogId];
			if (!draft) {
				return {};
			}
			const copy = {
				...draft
			};
			if (main_core.Type.isPlainObject(draft.mentions)) {
				copy.mentions = {
					...draft.mentions
				};
			}
			if (draft.panelContext) {
				copy.panelContext = this.#copyPanelContext(draft.panelContext);
			}
			return copy;
		}
		getReplyMessageId(dialogId) {
			if (this.isInEditSession(dialogId)) {
				return undefined;
			}
			const draft = this.drafts[dialogId];
			if (draft?.panelType !== im_v2_const.TextareaPanelType.reply) {
				return undefined;
			}
			return draft.panelContext?.messageId;
		}
		async getDraft(dialogId) {
			if (!this.#isValidDialogId(dialogId)) {
				return {};
			}
			if (!this.inited) {
				await this.initDraftHistory();
			}
			return this.drafts[dialogId] ?? {};
		}
		async reloadDraftFromStorage(dialogId) {
			if (!this.#isValidDialogId(dialogId)) {
				return;
			}
			this.#forceSavePendingChanges();
			if (!this.inited) {
				await this.initDraftHistory();
				return;
			}
			let draftHistory = null;
			try {
				draftHistory = await IndexedDbManager.getInstance().get(STORAGE_KEY, {});
			} catch (error) {
				// eslint-disable-next-line no-console
				console.error('DraftManager: error reloading draft from storage', error);
				return;
			}
			if (!main_core.Type.isPlainObject(draftHistory)) {
				return;
			}
			if (this.#hasUnsavedChanges(dialogId)) {
				return;
			}
			const storedDraft = draftHistory[dialogId];
			if (main_core.Type.isPlainObject(storedDraft)) {
				this.drafts[dialogId] = storedDraft;
			} else {
				delete this.drafts[dialogId];
			}
		}
		clearDraft(dialogId) {
			if (!this.#isValidDialogId(dialogId)) {
				return;
			}
			delete this.drafts[dialogId];
			this.#markChanged(dialogId);
			this.#saveImmediately();
			this.#setRecentItemDraftText(dialogId, '');
		}
		async setRecentDraftText(dialogId) {
			if (!this.#isValidDialogId(dialogId)) {
				return;
			}
			const {
				text = ''
			} = await this.getDraft(dialogId);
			this.#setRecentItemDraftText(dialogId, text.trim());
		}
		#fillDraftsFromStorage(draftHistory) {
			if (!main_core.Type.isPlainObject(draftHistory)) {
				return;
			}
			Object.entries(draftHistory).forEach(([dialogId, draft]) => {
				if (!main_core.Type.isPlainObject(draft) || !this.#isValidDialogId(dialogId) || this.#hasUnsavedChanges(dialogId)) {
					return;
				}
				this.drafts[dialogId] = draft;
			});
		}
		#setRecentListDraftText() {
			Object.entries(this.drafts).forEach(([dialogId, draft]) => {
				this.#setRecentItemDraftText(dialogId, (draft.text ?? '').trim());
			});
		}
		#subscribeRecentItems() {
			if (this.#isSubscribedToRecentItems) {
				return;
			}
			this.#isSubscribedToRecentItems = true;

			// DraftManager is a page singleton with no teardown point, so the subscription is never disposed.
			im_v2_application_core.Core.getStore().subscribeAction({
				after: action => {
					if (action.type !== 'recent/set') {
						return;
					}
					const items = main_core.Type.isArray(action.payload) ? action.payload : [action.payload];
					items.forEach(item => {
						const dialogId = String(item?.dialogId ?? item?.id ?? '');
						const text = (this.drafts[dialogId]?.text ?? '').trim();
						if (!text) {
							return;
						}
						this.#setRecentItemDraftText(dialogId, text, {
							addFakeItems: false
						});
					});
				}
			});
		}
		#setRecentItemDraftText(dialogId, text, {
			addFakeItems
		} = {}) {
			if (!this.#canSetRecentItemDraftText(dialogId)) {
				return;
			}
			void im_v2_application_core.Core.getStore().dispatch('recent/setDraft', {
				dialogId,
				text,
				addFakeItems: addFakeItems ?? this.#canUseFakeItems(dialogId)
			});
		}
		#onLayoutChange(event) {
			const {
				from
			} = event.getData();
			const dialogId = from.entityId;
			if (!this.#isValidDialogId(dialogId)) {
				return;
			}
			setTimeout(async () => {
				const {
					text = ''
				} = await this.getDraft(dialogId);
				this.#setRecentItemDraftText(dialogId, text.trim());
			}, SHOW_DRAFT_IN_RECENT_TIMEOUT);
		}
		#refreshSaveTimeout() {
			clearTimeout(this.writeToStorageTimeout);
			this.writeToStorageTimeout = setTimeout(() => {
				this.writeToStorageTimeout = null;
				void this.#saveToIndexedDb();
			}, WRITE_TO_STORAGE_TIMEOUT);
		}
		#forceSavePendingChanges() {
			if (!this.writeToStorageTimeout) {
				return;
			}
			this.#saveImmediately();
		}
		#saveImmediately() {
			clearTimeout(this.writeToStorageTimeout);
			this.writeToStorageTimeout = null;
			void this.#saveToIndexedDb();
		}
		async #saveToIndexedDb() {
			if (this.#changedDialogIds.size === 0) {
				return;
			}
			const writtenVersions = new Map([...this.#changedDialogIds].map(dialogId => [dialogId, this.#changeVersions.get(dialogId)]));
			try {
				await IndexedDbManager.getInstance().update(STORAGE_KEY, storedDrafts => {
					const result = {
						...storedDrafts
					};
					writtenVersions.forEach((_, dialogId) => {
						const draft = this.#prepareDraft(dialogId);
						if (draft) {
							result[dialogId] = draft;
						} else {
							delete result[dialogId];
						}
					});
					return result;
				});
			} catch (error) {
				console.error('DraftManager: error saving drafts', error);
				return;
			}
			writtenVersions.forEach((version, dialogId) => {
				if (this.#changeVersions.get(dialogId) !== version) {
					return;
				}
				this.#changedDialogIds.delete(dialogId);
				this.#changeVersions.delete(dialogId);
			});
		}
		#prepareDraft(dialogId) {
			const draft = this.drafts[dialogId];
			const text = (draft?.text ?? '').trim();
			if (!text) {
				return null;
			}
			return {
				text,
				mentions: draft.mentions
			};
		}
		#markChanged(dialogId) {
			this.#changeCounter++;
			this.#changedDialogIds.add(dialogId);
			this.#changeVersions.set(dialogId, this.#changeCounter);
		}
		#hasUnsavedChanges(dialogId) {
			return this.#changedDialogIds.has(dialogId);
		}
		#canWriteDraft(dialogId) {
			return this.#isValidDialogId(dialogId) && !this.isInEditSession(dialogId);
		}
		#copyPanelContext(panelContext) {
			if (!main_core.Type.isPlainObject(panelContext)) {
				return panelContext;
			}
			const copy = {
				...panelContext
			};
			if (main_core.Type.isArray(panelContext.messagesIds)) {
				copy.messagesIds = [...panelContext.messagesIds];
			}
			return copy;
		}
		#canSetRecentItemDraftText(dialogId) {
			const chat = this.#getChat(dialogId);
			if (!chat) {
				return false;
			}
			return !NOT_AVAILABLE_CHAT_TYPES.has(chat.type);
		}
		#getChat(dialogId) {
			return im_v2_application_core.Core.getStore().getters['chats/get'](dialogId);
		}
		#isValidDialogId(dialogId) {
			return main_core.Type.isStringFilled(dialogId) && dialogId !== '0';
		}
		#canUseFakeItems(dialogId) {
			const {
				type: chatType,
				parentChatId
			} = this.#getChat(dialogId);
			const isStandaloneSection = STANDALONE_SECTION_CHAT_TYPES.has(chatType);
			const isNestedChat = parentChatId > 0;
			return !isStandaloneSection && !isNestedChat;
		}
	}

	exports.DraftManager = DraftManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Event, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.DexieExport, BX.Messenger.v2.Lib);
//# sourceMappingURL=draft.bundle.js.map

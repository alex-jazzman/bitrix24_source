/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, crm_autorun, main_core_events, ui_buttons, ui_dialogs_messagebox, ui_entitySelector, ui_notification) {
	'use strict';

	const LINKS_CHANGED_EVENT = 'BX.Crm.ClientTab:onLinksChanged';
	const RUN_STATE_CHANGE_EVENT = 'BX.Crm.Autorun.BatchManager:onRunStateChange';
	const MERGE_COMPLETE_EVENT = 'BX.Crm.BatchMergeManager:onComplete';
	const EDITOR_EVENT_NAMESPACE = 'BX.Crm.EntityEditor';

	// the ids of BX.CrmEntityType.enumeration, the extension doesn't depend on crm.common
	const CONTACT_ENTITY_TYPE_ID$1 = 3;
	const COMPANY_ENTITY_TYPE_ID$1 = 4;
	const REQUEST_TIMEOUT = 15000;
	const MAX_RELOAD_ATTEMPTS = 3;
	const NOTIFICATION_AUTO_HIDE_DELAY$1 = 5000;
	const LockReason = Object.freeze({
		autorun: 'autorun',
		inline: 'inline',
		tabAction: 'tabAction',
		refresh: 'refresh'
	});
	/**
	 * Keeps the grid of a client tab and the field "Client" of the card (the field "Companies" of a contact) in step.
	 *
	 * The links of the owner change beside the editor: the processes of crm.autorun over the grid, the edit of a row,
	 * the merge, the own actions of the tab and the sliders of the children opened from it. While a change goes,
	 * the field is locked and sends nothing, so a save of its section can't bring the old links back.
	 * After the change the field is read again from the server: its unsaved changes are dropped,
	 * the editor is reloaded, and the lock is released only when the reload has come.
	 */
	class EditorSync {
		#settings;
		#lockHolders = new Map();
		#isFieldLocked = false;
		#isResetNotified = false;
		#isRefreshing = false;
		#isRefreshQueued = false;
		#isRefreshFailed = false;
		#isWaitingForSave = false;
		#reloadAttempts = 0;
		#reloadTimeoutId = null;
		#completionTimeoutId = null;
		#failureNotification = null;
		#inlineTimeoutId = null;
		#isRefreshPending = false;
		#isChangedDuringSave = false;
		#modeChangeEditor = null;
		#modeChangeListener = null;
		#confirmPromise = null;
		#customEventSubscriptions = [];
		#unsubscribeFromEntityEvents = null;
		#linksChangedHandler = null;
		#isDestroyed = false;
		constructor(settings) {
			this.#settings = {
				gridId: String(settings.gridId),
				ownerEntityTypeId: main_core.Text.toInteger(settings.ownerEntityTypeId),
				ownerEntityId: main_core.Text.toInteger(settings.ownerEntityId),
				childEntityTypeId: main_core.Text.toInteger(settings.childEntityTypeId),
				clientFieldName: main_core.Type.isStringFilled(settings.clientFieldName) ? settings.clientFieldName : ''
			};
			this.#subscribe();
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.#isDestroyed = true;
			for (const [eventName, handler] of this.#customEventSubscriptions) {
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
				BX.removeCustomEvent(window, eventName, handler);
			}
			this.#customEventSubscriptions = [];
			this.#unsubscribeFromEntityEvents?.();
			this.#unsubscribeFromEntityEvents = null;
			this.#unsubscribeFromModeChange();
			this.#isRefreshPending = false;
			this.#isChangedDuringSave = false;
			if (this.#linksChangedHandler) {
				main_core_events.EventEmitter.unsubscribe(LINKS_CHANGED_EVENT, this.#linksChangedHandler);
				this.#linksChangedHandler = null;
			}
			this.#clearReloadTimeout();
			this.#clearInlineTimeout();
			clearTimeout(this.#completionTimeoutId);
			this.#completionTimeoutId = null;
			this.#closeFailureNotification();
		}
		isDestroyed() {
			return this.#isDestroyed;
		}

		// region Editor
		getEditor() {
			const editor = main_core.Reflection.getClass('BX.Crm.EntityEditor')?.getDefault?.() ?? null;
			if (!editor) {
				return null;
			}

			// the default editor is the one of the card that holds the tab, a list opened by itself has none of the owner
			if (main_core.Type.isFunction(editor.getEntityTypeId) && main_core.Text.toInteger(editor.getEntityTypeId()) !== this.#settings.ownerEntityTypeId) {
				return null;
			}
			if (main_core.Type.isFunction(editor.getEntityId) && main_core.Text.toInteger(editor.getEntityId()) !== this.#settings.ownerEntityId) {
				return null;
			}
			return editor;
		}
		getField() {
			if (!main_core.Type.isStringFilled(this.#settings.clientFieldName)) {
				return null;
			}
			const field = this.getEditor()?.getControlById?.(this.#settings.clientFieldName) ?? null;
			if (!field || !main_core.Type.isFunction(field.setExternalLock)) {
				return null;
			}
			return field;
		}
		// endregion

		// region Lock
		acquireLock(reason) {
			if (this.#isDestroyed) {
				return;
			}
			this.#lockHolders.set(reason, (this.#lockHolders.get(reason) ?? 0) + 1);
			this.#applyLock();
		}
		releaseLock(reason) {
			const count = this.#lockHolders.get(reason) ?? 0;
			if (count <= 0) {
				return;
			}
			if (count === 1) {
				this.#lockHolders.delete(reason);
			} else {
				this.#lockHolders.set(reason, count - 1);
			}
			this.#applyLock();
		}
		isLocked() {
			return this.#lockHolders.size > 0 || this.#isRefreshFailed;
		}
		#hasLockHolder(reason) {
			return this.#lockHolders.has(reason);
		}
		#applyLock() {
			if (this.#isDestroyed) {
				return;
			}
			const isLocked = this.isLocked();
			const field = this.getField();
			if (field) {
				if (isLocked) {
					const hint = this.#isRefreshFailed ? main_core.Loc.getMessage('CRM_CLIENT_TAB_FIELD_REFRESH_FAILED') : this.#getLockHint();
					if (field.setExternalLock(true, hint) === true) {
						this.#notifyChangesReset();
					}
				} else if (this.#isFieldLocked) {
					field.setExternalLock(false);
				}
			}
			this.#isFieldLocked = isLocked;
			if (!isLocked) {
				// the next operation tells about its own reset
				this.#isResetNotified = false;
			}
		}
		#getLockHint() {
			return this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID$1 ? main_core.Loc.getMessage('CRM_CLIENT_TAB_FIELD_LOCK_HINT_COMPANIES') : main_core.Loc.getMessage('CRM_CLIENT_TAB_FIELD_LOCK_HINT');
		}
		#notifyChangesReset() {
			if (this.#isResetNotified) {
				return;
			}
			this.#isResetNotified = true;
			ui_notification.UI.Notification.Center.notify({
				content: main_core.Text.encode(main_core.Loc.getMessage('CRM_CLIENT_TAB_FIELD_CHANGES_RESET')),
				autoHide: true,
				autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY$1
			});
		}
		// endregion

		// region Refresh
		/**
		 * Reads the field again: locks it, drops its unsaved changes and reloads the editor.
		 * The field is opened when the reload has come. A call during a reload is done once after it.
		 */
		refreshClientField() {
			if (this.#isDestroyed) {
				return;
			}
			const field = this.getField();
			if (!field) {
				return;
			}

			// the reload brings the fresh counters of the window, the refresh after the edit isn't needed anymore
			this.#isRefreshPending = false;
			this.#isChangedDuringSave = false;
			if (this.#isRefreshing) {
				this.#isRefreshQueued = true;
				return;
			}
			this.#isRefreshing = true;
			this.#isRefreshFailed = false;
			this.#closeFailureNotification();
			this.acquireLock(LockReason.refresh);
			this.#startRefreshCycle(field);
		}
		isRefreshing() {
			return this.#isRefreshing;
		}
		#startRefreshCycle(field) {
			this.#reloadAttempts = 0;
			if (field.discardChanges() === true) {
				this.#notifyChangesReset();
			}
			this.#requestReload();
		}
		#requestReload() {
			this.#clearReloadTimeout();
			const editor = this.getEditor();
			if (this.#isEditorBusy(editor)) {
				// a reload during a request of the editor is ignored by it, so it is asked again after the save
				this.#isWaitingForSave = true;
			} else {
				this.#isWaitingForSave = false;
				this.#reloadAttempts++;
				editor?.reload();
			}
			this.#reloadTimeoutId = setTimeout(() => this.#onReloadTimeout(), REQUEST_TIMEOUT);
		}
		#isEditorBusy(editor) {
			// eslint-disable-next-line no-underscore-dangle
			return editor?._isRequestRunning === true;
		}

		/**
		 * The timeout doesn't open the field: a heavy card reloads longer, and the field with the old links
		 * would bring them back on save. A busy editor is waited for longer, a free one is asked again.
		 */
		#onReloadTimeout() {
			this.#reloadTimeoutId = null;
			if (!this.#isRefreshing) {
				return;
			}
			if (this.#isEditorBusy(this.getEditor())) {
				this.#isWaitingForSave = true;
				this.#reloadTimeoutId = setTimeout(() => this.#onReloadTimeout(), REQUEST_TIMEOUT);
				return;
			}
			if (this.#reloadAttempts < MAX_RELOAD_ATTEMPTS) {
				this.#requestReload();
				return;
			}
			this.#failRefresh();
		}
		#failRefresh() {
			this.#isRefreshing = false;
			this.#isRefreshQueued = false;
			this.#isWaitingForSave = false;
			// the flag keeps the field locked with the explanation of the failure until a retry or a late reload
			this.#isRefreshFailed = true;
			this.releaseLock(LockReason.refresh);
			this.#closeFailureNotification();
			this.#failureNotification = ui_notification.UI.Notification.Center.notify({
				content: main_core.Text.encode(main_core.Loc.getMessage('CRM_CLIENT_TAB_FIELD_REFRESH_FAILED')),
				autoHide: false,
				actions: [{
					title: main_core.Loc.getMessage('CRM_CLIENT_TAB_FIELD_REFRESH_RETRY'),
					events: {
						click: (event, balloon) => {
							balloon?.close?.();
							this.refreshClientField();
						}
					}
				}]
			});
		}
		#onEditorReloaded(params) {
			if (!this.#isOwnEditorEvent(params)) {
				return;
			}
			if (!this.#isRefreshing && !this.#isRefreshFailed) {
				return;
			}
			this.#clearReloadTimeout();

			// the editor puts the new data into the model after the event, the field is redrawn from it
			clearTimeout(this.#completionTimeoutId);
			this.#completionTimeoutId = setTimeout(() => this.#completeRefresh(), 0);
		}
		#completeRefresh() {
			this.#completionTimeoutId = null;
			if (this.#isDestroyed) {
				return;
			}
			const wasRefreshing = this.#isRefreshing;
			this.#isWaitingForSave = false;
			this.#isRefreshFailed = false;
			this.#closeFailureNotification();

			// the editor redraws only the controls in view mode, the field is redrawn explicitly
			const field = this.getField();
			field?.reset?.();
			field?.refreshLayout?.();
			if (this.#isRefreshQueued && field && wasRefreshing) {
				// the queued refresh goes on under the same lock, the field doesn't open in between
				this.#isRefreshQueued = false;
				this.#startRefreshCycle(field);
				return;
			}
			this.#isRefreshQueued = false;
			this.#isRefreshing = false;
			if (wasRefreshing) {
				this.releaseLock(LockReason.refresh);
			} else {
				this.#applyLock();
			}
		}
		#onEditorSaveFinished() {
			if (!this.#isRefreshing || !this.#isWaitingForSave) {
				return;
			}

			// the editor ends its request after the event handlers
			clearTimeout(this.#completionTimeoutId);
			this.#completionTimeoutId = setTimeout(() => {
				this.#completionTimeoutId = null;
				if (this.#isRefreshing && this.#isWaitingForSave) {
					this.#requestReload();
				}
			}, 0);
		}
		#isOwnEditorEvent(params) {
			const editor = this.getEditor();
			if (!editor || !main_core.Type.isObject(params)) {
				return false;
			}
			if (main_core.Type.isObject(params.sender)) {
				return params.sender === editor;
			}

			// the reload error comes without a sender
			return main_core.Text.toInteger(params.entityId) === this.#settings.ownerEntityId;
		}
		#clearReloadTimeout() {
			clearTimeout(this.#reloadTimeoutId);
			this.#reloadTimeoutId = null;
		}
		#closeFailureNotification() {
			this.#failureNotification?.close?.();
			this.#failureNotification = null;
		}
		// endregion

		// region Confirmation
		/**
		 * Asks to drop the unsaved changes of the field before an own action of the tab.
		 * Resolves true right away when there is nothing to drop; false keeps the field and its changes.
		 */
		confirmDiscardIfDirty() {
			if (this.#confirmPromise) {
				return this.#confirmPromise;
			}
			const field = this.getField();
			if (!field || !field.hasUnsavedChanges()) {
				return Promise.resolve(true);
			}
			this.#confirmPromise = new Promise(resolve => {
				let isSettled = false;
				const settle = isConfirmed => {
					if (isSettled) {
						return;
					}
					isSettled = true;
					this.#confirmPromise = null;
					if (isConfirmed) {
						this.getField()?.discardChanges();
					}
					resolve(isConfirmed);
				};
				const fieldTitle = this.#getFieldTitle(field);
				const messageBox = ui_dialogs_messagebox.MessageBox.create({
					// the title goes to the popup as text, the message as markup
					title: fieldTitle === '' ? main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TITLE_NO_FIELD') : main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TITLE', {
						'#FIELD#': fieldTitle
					}),
					message: fieldTitle === '' ? main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TEXT_NO_FIELD') : main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TEXT', {
						'#FIELD#': main_core.Text.encode(fieldTitle)
					}),
					okCaption: main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_OK'),
					cancelCaption: main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_CANCEL'),
					buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
					useAirDesign: true,
					onOk: () => {
						settle(true);
						return true;
					},
					onCancel: () => {
						settle(false);
						return true;
					},
					popupOptions: {
						events: {
							onClose: () => settle(false)
						}
					}
				});
				messageBox.show();
			});
			return this.#confirmPromise;
		}

		/**
		 * The title of the field as the card shows it: the user may have renamed it.
		 */
		#getFieldTitle(field) {
			const title = main_core.Type.isFunction(field.getTitle) ? field.getTitle() : '';
			return main_core.Type.isStringFilled(title) ? title.trim() : '';
		}
		// endregion

		// region Sources
		#subscribe() {
			const {
				gridId,
				ownerEntityTypeId,
				ownerEntityId,
				childEntityTypeId
			} = this.#settings;

			// (a) the processes of crm.autorun over the grid, in this window only
			this.#addCustomEvent(RUN_STATE_CHANGE_EVENT, (manager, isRunning) => {
				if (manager?.getGridId?.() !== gridId) {
					return;
				}
				if (isRunning) {
					this.acquireLock(LockReason.autorun);
				} else if (this.#hasLockHolder(LockReason.autorun)) {
					this.refreshClientField();
					this.releaseLock(LockReason.autorun);
				}
			});

			// (b) the edit of a row
			this.#addCustomEvent('Grid::beforeRequest', (gridData, eventArgs) => {
				if (eventArgs?.gridId !== gridId) {
					return;
				}
				if (this.#hasLockHolder(LockReason.inline)) {
					// the previous save of a row came without Grid::updated
					this.#finishInlineEdit();
				}
				const data = main_core.Type.isPlainObject(eventArgs.data) ? eventArgs.data : {};
				if (data[`action_button_${gridId}`] === 'edit') {
					this.acquireLock(LockReason.inline);
					this.#inlineTimeoutId = setTimeout(() => this.#finishInlineEdit(), REQUEST_TIMEOUT);
				}
			});
			this.#addCustomEvent('Grid::updated', grid => {
				if (grid?.getId?.() === gridId && this.#hasLockHolder(LockReason.inline)) {
					this.#finishInlineEdit();
				}
			});

			// (c) the merge goes beside crm.autorun
			this.#addCustomEvent(MERGE_COMPLETE_EVENT, manager => {
				if (manager?.getId?.() === gridId) {
					this.refreshClientField();
				}
			});

			// (d) the own actions of the tab and the sliders of the children opened from it
			this.#linksChangedHandler = event => {
				const data = event.getData() ?? {};
				if (data.gridId === gridId && main_core.Text.toInteger(data.ownerEntityTypeId) === ownerEntityTypeId && main_core.Text.toInteger(data.ownerEntityId) === ownerEntityId) {
					this.refreshClientField();
				}
			};
			main_core_events.EventEmitter.subscribe(LINKS_CHANGED_EVENT, this.#linksChangedHandler);
			const entityEvent = main_core.Reflection.getClass('BX.Crm.EntityEvent');
			if (entityEvent && main_core.Type.isFunction(entityEvent.subscribeToEntityType)) {
				this.#subscribeToChildEvents(entityEvent, childEntityTypeId);
			}

			// the save of the card
			this.#addCustomEvent('onCrmEntityUpdate', params => {
				if (!this.#isOwnEditorEvent(params)) {
					return;
				}
				BX.Main?.gridManager?.getInstanceById?.(gridId)?.reload();
				this.#onEditorSaveSucceeded();
				this.#onEditorSaveFinished();
			});
			this.#addCustomEvent('onCrmEntityUpdateError', params => {
				if (this.#isOwnEditorEvent(params)) {
					this.#isChangedDuringSave = false;
					this.#onEditorSaveFinished();
				}
			});
			this.#addCustomEvent(`${EDITOR_EVENT_NAMESPACE}:onEntitySaveFailure`, params => {
				if (this.#isOwnEditorEvent(params)) {
					this.#isChangedDuringSave = false;
					this.#onEditorSaveFinished();
				}
			});
			this.#addCustomEvent(`${EDITOR_EVENT_NAMESPACE}:onEntityReload`, params => this.#onEditorReloaded(params));
			this.#addCustomEvent(`${EDITOR_EVENT_NAMESPACE}:onEntityReloadError`, params => this.#onEditorReloaded(params));
		}
		#subscribeToChildEvents(entityEvent, childEntityTypeId) {
			const changingEvents = new Set([entityEvent.names.update, entityEvent.names.delete]);
			this.#unsubscribeFromEntityEvents = entityEvent.subscribeToEntityType(childEntityTypeId, (eventName, params) => {
				const isActivityUpdate = eventName === entityEvent.names.update && entityEvent.updateSources?.activity && params?.updateSource === entityEvent.updateSources.activity;
				if (!isActivityUpdate && changingEvents.has(eventName)) {
					this.#onChildChanged(main_core.Text.toInteger(params?.entityId));
				}
			});
		}
		#onChildChanged(entityId) {
			if (this.#isLinkedChild(entityId)) {
				this.refreshClientField();
			} else if (this.#mayBeLinkedBeyondWindow(entityId)) {
				this.#refreshWhenFieldIdle();
			}
		}

		/**
		 * The entity events come from all the windows of the browser and about any item of the type.
		 * Only a child of the owner is worth the refresh: a row of the loaded page of the tab or a link of the field
		 * in the model of the editor. The unsaved changes of the field are not dropped for a stranger.
		 */
		#isLinkedChild(entityId) {
			if (entityId <= 0) {
				return false;
			}
			const grid = BX.Main?.gridManager?.getInstanceById?.(this.#settings.gridId);
			if (grid?.getRows?.()?.getById?.(entityId)) {
				return true;
			}
			return this.#getFieldLinkedIds(this.#getFieldInfo()).includes(entityId);
		}

		/**
		 * With an incomplete window of contacts the model holds only the first of them, and the event doesn't tell
		 * the former link: an unknown contact may be linked beyond the window.
		 */
		#mayBeLinkedBeyondWindow(entityId) {
			return entityId > 0 && this.#isContactsWindowIncomplete(this.#getFieldInfo());
		}

		/**
		 * The counters of the window are read again at once only for a field in the view mode. A field in the edit,
		 * even without changes yet, is not touched: the refresh waits for the editor to leave the edit.
		 * A save takes the fresh window from its answer, unless the change came during its request.
		 */
		#refreshWhenFieldIdle() {
			if (this.#isFieldIdle()) {
				this.refreshClientField();
				return;
			}
			this.#isRefreshPending = true;
			const editor = this.getEditor();
			if (this.#isEditorBusy(editor)) {
				this.#isChangedDuringSave = true;
			}
			this.#subscribeToModeChange(editor);
		}
		#isEditorInViewMode(editor) {
			const viewMode = main_core.Reflection.getClass('BX.UI.EntityEditorMode')?.view;
			if (!main_core.Type.isFunction(editor.getMode) || !main_core.Type.isNumber(viewMode)) {
				return true;
			}
			return editor.getMode() === viewMode;
		}
		#isFieldIdle() {
			const field = this.getField();
			return !field?.isInEditMode?.() && !field?.hasUnsavedChanges?.();
		}
		#onEditorSaveSucceeded() {
			if (this.#isChangedDuringSave) {
				this.#isChangedDuringSave = false;
				return;
			}
			this.#isRefreshPending = false;
		}

		/**
		 * The editor tells about any change of its mode, the entry into the edit as well.
		 * The pending refresh is done only on the change to the view mode: on the cancel or after the save.
		 */
		#subscribeToModeChange(editor) {
			if (this.#modeChangeEditor === editor) {
				return;
			}
			this.#unsubscribeFromModeChange();
			if (!editor || !main_core.Type.isFunction(editor.addModeChangeListener)) {
				return;
			}
			this.#modeChangeListener = sender => this.#onEditorModeChange(sender);
			editor.addModeChangeListener(this.#modeChangeListener);
			this.#modeChangeEditor = editor;
		}
		#unsubscribeFromModeChange() {
			if (this.#modeChangeEditor && this.#modeChangeListener) {
				this.#modeChangeEditor.removeModeChangeListener?.(this.#modeChangeListener);
			}
			this.#modeChangeEditor = null;
			this.#modeChangeListener = null;
		}
		#onEditorModeChange(sender) {
			const editor = this.#modeChangeEditor;
			if (!editor || sender !== editor) {
				return;
			}
			if (!this.#isRefreshPending || !this.#isEditorInViewMode(editor) || !this.#isFieldIdle()) {
				return;
			}
			this.#isRefreshPending = false;
			this.#isChangedDuringSave = false;
			this.refreshClientField();
		}
		#getFieldInfo() {
			const field = this.getField();
			const schemeElement = field?.getSchemeElement?.();
			const model = field?.getModel?.();
			if (!schemeElement || !main_core.Type.isFunction(model?.getSchemeField)) {
				return null;
			}
			const info = model.getSchemeField(schemeElement, 'info', null);
			return main_core.Type.isPlainObject(info) ? info : null;
		}
		#getFieldLinkedIds(info) {
			const dataKey = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID$1 ? 'COMPANY_DATA' : 'CONTACT_DATA';
			const items = info && main_core.Type.isArray(info[dataKey]) ? info[dataKey] : [];
			return items.map(item => main_core.Text.toInteger(item?.id)).filter(id => id > 0);
		}
		#isContactsWindowIncomplete(info) {
			if (this.#settings.childEntityTypeId !== CONTACT_ENTITY_TYPE_ID$1) {
				return false;
			}
			const contactsWindow = info?.CONTACTS_WINDOW;
			if (!main_core.Type.isPlainObject(contactsWindow) || contactsWindow.ENABLED !== true) {
				return false;
			}
			const windowSize = main_core.Type.isArray(contactsWindow.IDS) ? contactsWindow.IDS.length : 0;
			return main_core.Text.toInteger(contactsWindow.TOTAL) > windowSize;
		}
		#finishInlineEdit() {
			this.#clearInlineTimeout();
			// the field is read again before the row lock goes, so it doesn't open with the old links
			this.refreshClientField();
			this.releaseLock(LockReason.inline);
		}
		#clearInlineTimeout() {
			clearTimeout(this.#inlineTimeoutId);
			this.#inlineTimeoutId = null;
		}
		#addCustomEvent(eventName, handler) {
			// the managers and the editor send their events with BX.onCustomEvent
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
			BX.addCustomEvent(window, eventName, handler);
			this.#customEventSubscriptions.push([eventName, handler]);
		}
		// endregion
	}

	const BIND_ACTION = 'crm.api.clienttab.binding.bind';
	const SET_PRIMARY_ACTION = 'crm.api.clienttab.binding.setPrimary';
	// one request is one save of the owner, the server takes no more
	const MAX_BIND_IDS = 100;

	// the ids of BX.CrmEntityType.enumeration, the extension doesn't depend on crm.common
	const CONTACT_ENTITY_TYPE_ID = 3;
	const COMPANY_ENTITY_TYPE_ID = 4;
	const NOTIFICATION_AUTO_HIDE_DELAY = 5000;
	/**
	 * The contacts (companies) tab of a card: binds, creates, unbinds and makes primary the children of the owner.
	 * The own actions ask to drop the unsaved changes of the field "Client" first and lock the field until they end.
	 */
	class ClientTab {
		#settings;
		#hiddenIds = new Set();
		#editorSync;
		#bindDialog = null;
		#createContextIds = new Set();
		#unsubscribeFromCreation = null;
		#isDestroyed = false;
		#isUnbindConfirmShown = false;
		constructor(settings) {
			this.#settings = ClientTab.normalizeSettings(settings);
			this.#editorSync = new EditorSync({
				gridId: this.#settings.gridId,
				ownerEntityTypeId: this.#settings.ownerEntityTypeId,
				ownerEntityId: this.#settings.ownerEntityId,
				childEntityTypeId: this.#settings.childEntityTypeId,
				clientFieldName: this.#settings.clientFieldName
			});
			this.update(settings);
		}
		static normalizeSettings(settings) {
			const source = main_core.Type.isPlainObject(settings) ? settings : {};
			return {
				gridId: main_core.Type.isStringFilled(source.gridId) ? source.gridId : '',
				ownerEntityTypeId: main_core.Text.toInteger(source.ownerEntityTypeId),
				ownerEntityId: main_core.Text.toInteger(source.ownerEntityId),
				childEntityTypeId: main_core.Text.toInteger(source.childEntityTypeId),
				canUpdateOwner: source.canUpdateOwner === true,
				clientFieldName: main_core.Type.isStringFilled(source.clientFieldName) ? source.clientFieldName : '',
				createUrl: main_core.Type.isStringFilled(source.createUrl) ? source.createUrl : '',
				supportsPrimary: source.supportsPrimary === true,
				hiddenIds: ClientTab.normalizeIds(source.hiddenIds),
				canBind: source.canBind === true,
				canCreate: source.canCreate === true,
				progressBarContainerId: main_core.Type.isStringFilled(source.progressBarContainerId) ? source.progressBarContainerId : ''
			};
		}
		static normalizeIds(ids) {
			if (!main_core.Type.isArray(ids)) {
				return [];
			}
			const result = ids.map(id => main_core.Text.toInteger(id)).filter(id => id > 0);
			return [...new Set(result)];
		}

		/**
		 * The grid of the tab is redrawn with every page, the page brings its own hidden rows and rights.
		 */
		update(settings) {
			const normalized = ClientTab.normalizeSettings(settings);
			this.#settings = {
				...normalized,
				gridId: this.#settings.gridId,
				ownerEntityTypeId: this.#settings.ownerEntityTypeId,
				ownerEntityId: this.#settings.ownerEntityId,
				childEntityTypeId: this.#settings.childEntityTypeId,
				clientFieldName: this.#settings.clientFieldName
			};
			this.#hiddenIds = new Set(this.#settings.hiddenIds);
			this.#installSelectedIdsFilter();
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.#isDestroyed = true;
			this.#getPanel()?.setSelectedIdsFilter?.(this.#settings.gridId, null);
			this.#editorSync.destroy();
			this.#unsubscribeFromCreation?.();
			this.#unsubscribeFromCreation = null;
			this.#createContextIds.clear();
			this.#bindDialog?.destroy?.();
			this.#bindDialog = null;
		}
		isDestroyed() {
			return this.#isDestroyed;
		}
		getGridId() {
			return this.#settings.gridId;
		}
		getOwnerEntityTypeId() {
			return this.#settings.ownerEntityTypeId;
		}
		getOwnerEntityId() {
			return this.#settings.ownerEntityId;
		}
		getChildEntityTypeId() {
			return this.#settings.childEntityTypeId;
		}
		getEditorSync() {
			return this.#editorSync;
		}

		// region Hidden rows
		/**
		 * The standard group actions over the children don't reach the rows the user can't read.
		 * The own "Unbind" goes beside the panel router and keeps them.
		 */
		#installSelectedIdsFilter() {
			this.#getPanel()?.setSelectedIdsFilter?.(this.#settings.gridId, (eventName, ids) => ids.filter(id => !this.#hiddenIds.has(main_core.Text.toInteger(id))));
		}
		#getPanel() {
			return main_core.Reflection.getClass('BX.Crm.EntityList.Panel');
		}
		// endregion

		// region Bind
		openBindDialog(target) {
			if (!this.#settings.canBind || this.#isDestroyed) {
				return;
			}
			void this.#editorSync.confirmDiscardIfDirty().then(isConfirmed => {
				if (isConfirmed && !this.#isDestroyed) {
					this.#showBindDialog(target);
				}
			});
		}
		#showBindDialog(target) {
			const targetNode = main_core.Type.isStringFilled(target) ? document.getElementById(target) : target;
			this.#bindDialog?.destroy?.();
			const applyButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('CRM_CLIENT_TAB_BIND_DIALOG_APPLY'),
				size: ui_buttons.ButtonSize.SMALL,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				props: {
					type: 'button'
				},
				dataset: {
					role: 'crm-client-tab-bind-apply'
				}
			}).getContainer();
			const dialog = new ui_entitySelector.Dialog({
				targetNode: main_core.Type.isElementNode(targetNode) ? targetNode : null,
				multiple: true,
				enableSearch: true,
				dropdownMode: true,
				hideOnDeselect: false,
				context: `CRM_CLIENT_TAB_BIND_${this.#settings.childEntityTypeId}`,
				entities: [this.#getSelectorEntity()],
				footer: [applyButton]
			});
			main_core.Event.bind(applyButton, 'click', () => {
				const ids = ClientTab.normalizeIds(dialog.getSelectedItems().map(item => item.getId()));
				dialog.hide();
				if (ids.length > 0) {
					void this.bind(ids);
				}
			});
			this.#bindDialog = dialog;
			dialog.show();
		}
		#getSelectorEntity() {
			const isCompany = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID;
			return {
				id: isCompany ? 'company' : 'contact',
				dynamicLoad: true,
				dynamicSearch: true,
				options: isCompany ? {
					excludeMyCompany: true
				} : {}
			};
		}

		/**
		 * Binds the children to the owner: by 100 ids a request, one after another, a request is one save of the owner.
		 * The field "Client" is locked from the first request till the answer to the last one and is read again once,
		 * the errors of all the requests come in one notification.
		 */
		bind(ids) {
			return this.#bindIds(ids, {
				notifyErrors: true
			}).then(result => result.errors.length === 0);
		}
		async #bindIds(ids, {
			notifyErrors
		}) {
			const normalizedIds = ClientTab.normalizeIds(ids);
			if (normalizedIds.length === 0 || this.#isDestroyed) {
				return {
					isChanged: false,
					boundIds: [],
					alreadyBoundIds: [],
					errors: []
				};
			}
			this.#editorSync.acquireLock(LockReason.tabAction);
			const boundIds = [];
			const alreadyBoundIds = [];
			const errors = [];
			try {
				for (let offset = 0; offset < normalizedIds.length; offset += MAX_BIND_IDS) {
					// eslint-disable-next-line no-await-in-loop
					const response = await this.#runAction(BIND_ACTION, {
						ownerEntityTypeId: this.#settings.ownerEntityTypeId,
						ownerEntityId: this.#settings.ownerEntityId,
						childEntityTypeId: this.#settings.childEntityTypeId,
						ids: normalizedIds.slice(offset, offset + MAX_BIND_IDS)
					});

					// a failed request doesn't stop the rest: the saved portions are not rolled back
					boundIds.push(...ClientTab.normalizeIds(response.data?.boundIds));
					alreadyBoundIds.push(...ClientTab.normalizeIds(response.data?.alreadyBoundIds));
					errors.push(...response.errors);
				}
			} finally {
				this.#finishAction(boundIds.length > 0);
			}
			if (notifyErrors) {
				this.#notifyErrors(errors);
			}
			return {
				isChanged: boundIds.length > 0,
				boundIds,
				alreadyBoundIds,
				errors
			};
		}
		// endregion

		// region Create
		openCreateSlider() {
			if (!this.#settings.canCreate || !main_core.Type.isStringFilled(this.#settings.createUrl) || this.#isDestroyed) {
				return;
			}
			void this.#editorSync.confirmDiscardIfDirty().then(isConfirmed => {
				if (isConfirmed && !this.#isDestroyed) {
					this.#openCreateSlider();
				}
			});
		}
		#openCreateSlider() {
			const contextId = `CRM_CLIENT_TAB_${this.#settings.gridId}_${main_core.Text.getRandom(6).toUpperCase()}`;
			this.#createContextIds.add(contextId);
			this.#subscribeToCreation();
			const url = BX.util.add_url_param(this.#settings.createUrl, {
				external_context_id: contextId
			});
			const sidePanel = main_core.Reflection.getClass('BX.SidePanel.Instance');
			if (sidePanel) {
				sidePanel.open(url);
			} else {
				window.open(url, '_blank');
			}
		}
		#subscribeToCreation() {
			if (this.#unsubscribeFromCreation) {
				return;
			}
			const entityEvent = main_core.Reflection.getClass('BX.Crm.EntityEvent');
			if (!entityEvent || !main_core.Type.isFunction(entityEvent.subscribeToEntityType)) {
				return;
			}
			this.#unsubscribeFromCreation = entityEvent.subscribeToEntityType(this.#settings.childEntityTypeId, (eventName, params) => {
				if (eventName !== entityEvent.names.create || !this.#createContextIds.has(params.context)) {
					return;
				}
				this.#createContextIds.delete(params.context);
				const entityId = main_core.Text.toInteger(params.entityId);
				if (entityId > 0) {
					void this.#bindCreated(entityId);
				}
			});
		}

		/**
		 * The created item is bound by the second request, the user was asked before the slider was opened.
		 */
		async #bindCreated(entityId) {
			const {
				errors
			} = await this.#bindIds([entityId], {
				notifyErrors: false
			});
			if (errors.length === 0) {
				return;
			}
			const itemUrl = this.#getItemUrl(entityId);
			const messageCode = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID ? 'CRM_CLIENT_TAB_BIND_AFTER_CREATE_FAILED_COMPANIES' : 'CRM_CLIENT_TAB_BIND_AFTER_CREATE_FAILED';
			ui_notification.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage(messageCode, {
					'#LINK_START#': `<a href="${main_core.Text.encode(itemUrl)}">`,
					'#LINK_END#': '</a>'
				}),
				autoHide: false
			});
		}
		#getItemUrl(entityId) {
			// the url of creation is the detail url of the item 0
			return this.#settings.createUrl.replace(/\/0\/(?=$|[#?])/, `/${entityId}/`);
		}
		// endregion

		// region Unbind
		unbind(ids) {
			const normalizedIds = ClientTab.normalizeIds(ids);
			if (normalizedIds.length === 0 || this.#isDestroyed) {
				return;
			}
			void this.#editorSync.confirmDiscardIfDirty().then(isConfirmed => {
				if (isConfirmed && !this.#isDestroyed) {
					this.#runUnbind(normalizedIds);
				}
			});
		}

		/**
		 * The checked rows of the page, the hidden ones among them: "Unbind" is the only action that reaches them.
		 * The button of the panel asks first, as its standard "Delete" does; then, the unsaved changes of the field.
		 */
		unbindSelected() {
			const grid = this.#getGrid();
			const selectedIds = ClientTab.normalizeIds(grid?.getRows?.()?.getSelectedIds?.() ?? []);
			if (selectedIds.length === 0 || this.#isDestroyed || this.#isUnbindConfirmShown) {
				return;
			}
			this.#isUnbindConfirmShown = true;
			let isSettled = false;
			const settle = isConfirmed => {
				if (isSettled) {
					return;
				}
				isSettled = true;
				this.#isUnbindConfirmShown = false;
				if (isConfirmed && !this.#isDestroyed) {
					this.unbind(selectedIds);
				}
			};
			const isCompany = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID;
			ui_dialogs_messagebox.MessageBox.create({
				title: main_core.Loc.getMessage(isCompany ? 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TITLE_COMPANIES' : 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TITLE'),
				message: main_core.Loc.getMessage(isCompany ? 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TEXT_COMPANIES' : 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TEXT'),
				okCaption: main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_UNBIND_OK'),
				cancelCaption: main_core.Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_UNBIND_CANCEL'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
				useAirDesign: true,
				onOk: () => {
					settle(true);
					return true;
				},
				onCancel: () => {
					settle(false);
					return true;
				},
				popupOptions: {
					events: {
						onClose: () => settle(false)
					}
				}
			}).show();
		}
		#runUnbind(ids) {
			const managerId = this.#getUnbindManagerId();
			let manager = crm_autorun.BatchClientUnbindManager.getItem(managerId);
			if (manager?.isRunning()) {
				return;
			}
			if (!manager) {
				manager = crm_autorun.BatchClientUnbindManager.create(managerId, {
					gridId: this.#settings.gridId,
					entityTypeId: this.#settings.childEntityTypeId,
					container: this.#getProgressBarContainerId(),
					extras: {
						ownerEntityTypeId: this.#settings.ownerEntityTypeId,
						ownerEntityId: this.#settings.ownerEntityId
					}
				});
			}

			// the field is locked and read again by the run state of the process, as for the other processes of the grid
			manager.setEntityIds(ids);
			manager.execute();
		}
		#getUnbindManagerId() {
			const {
				gridId,
				ownerEntityTypeId,
				ownerEntityId
			} = this.#settings;
			return `${gridId}_${ownerEntityTypeId}_${ownerEntityId}`;
		}
		#getProgressBarContainerId() {
			const containerId = main_core.Type.isStringFilled(this.#settings.progressBarContainerId) ? this.#settings.progressBarContainerId : this.#getDefaultProgressBarContainerId();
			let container = document.getElementById(containerId);
			if (!container) {
				container = main_core.Tag.render`<div id="${main_core.Text.encode(containerId)}"></div>`;
				const gridNode = document.getElementById(this.#settings.gridId);
				if (gridNode?.parentNode) {
					main_core.Dom.insertBefore(container, gridNode);
				} else {
					main_core.Dom.append(container, document.body);
				}
			}
			return new crm_autorun.ProgressBarRepository(container, this.#settings.gridId).getOrCreateProgressBarContainer('client-unbind').id;
		}
		#getDefaultProgressBarContainerId() {
			return this.#settings.childEntityTypeId === CONTACT_ENTITY_TYPE_ID ? 'crm-contact-list-progress-bar-container' : 'crm-company-list-progress-bar-container';
		}
		// endregion

		// region Primary
		setPrimary(id) {
			const childId = main_core.Text.toInteger(id);
			if (childId <= 0 || !this.#settings.supportsPrimary || this.#isDestroyed) {
				return Promise.resolve();
			}
			return this.#editorSync.confirmDiscardIfDirty().then(async isConfirmed => {
				if (!isConfirmed || this.#isDestroyed) {
					return;
				}
				this.#editorSync.acquireLock(LockReason.tabAction);
				let response = null;
				try {
					response = await this.#runAction(SET_PRIMARY_ACTION, {
						ownerEntityTypeId: this.#settings.ownerEntityTypeId,
						ownerEntityId: this.#settings.ownerEntityId,
						childEntityTypeId: this.#settings.childEntityTypeId,
						childId
					});
				} finally {
					this.#finishAction(response !== null && response.errors.length === 0);
				}
				this.#notifyErrors(response?.errors ?? []);
			});
		}
		// endregion

		// region Common
		async #runAction(action, data) {
			try {
				const response = await BX.ajax.runAction(action, {
					data
				});
				return {
					data: response?.data ?? null,
					errors: []
				};
			} catch (response) {
				const errors = main_core.Type.isArrayFilled(response?.errors) ? response.errors : [{
					message: main_core.Loc.getMessage('CRM_CLIENT_TAB_ACTION_ERROR')
				}];

				// a partial result comes with the errors of the rest
				return {
					data: response?.data ?? null,
					errors
				};
			}
		}

		/**
		 * The field is read again before its lock goes, so it doesn't open with the old links between the two.
		 */
		#finishAction(isChanged) {
			if (isChanged && !this.#isDestroyed) {
				this.#getGrid()?.reload();
				main_core_events.EventEmitter.emit(LINKS_CHANGED_EVENT, new main_core_events.BaseEvent({
					data: {
						gridId: this.#settings.gridId,
						ownerEntityTypeId: this.#settings.ownerEntityTypeId,
						ownerEntityId: this.#settings.ownerEntityId
					}
				}));
			}
			this.#editorSync.releaseLock(LockReason.tabAction);
		}
		#notifyErrors(errors) {
			const messages = [...new Set(errors.map(error => error?.message).filter(message => main_core.Type.isStringFilled(message)))];
			if (messages.length === 0) {
				return;
			}
			ui_notification.UI.Notification.Center.notify({
				content: messages.map(message => main_core.Text.encode(message)).join('<br>'),
				autoHide: true,
				autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY
			});
		}
		#getGrid() {
			return BX.Main?.gridManager?.getInstanceById?.(this.#settings.gridId) ?? null;
		}
		// endregion
	}

	// by grid and owner: every card is its own window, the grids of the cards of one type have the same id
	const tabs = new Map();
	const tabsByGridId = new Map();
	let isUnloadHandlerBound = false;
	function makeKey(settings) {
		return `${settings.gridId}|${settings.ownerEntityTypeId}|${settings.ownerEntityId}`;
	}
	function bindUnloadHandler() {
		if (isUnloadHandlerBound) {
			return;
		}
		isUnloadHandlerBound = true;

		// a slider removes the frame of the card, and the frame hides its page
		main_core.Event.bind(window, 'pagehide', event => {
			if (!event.persisted) {
				Manager.destroy();
			}
		});
	}

	/**
	 * @memberOf BX.Crm.ClientTab
	 */
	const Manager = {
		/**
		 * Called by the template of the list in the mode of a tab every time the grid is drawn.
		 * The second call for the same grid and owner updates the tab and doesn't subscribe it again.
		 */
		init(settings) {
			const normalized = ClientTab.normalizeSettings(settings);
			if (normalized.gridId === '' || normalized.ownerEntityTypeId <= 0 || normalized.ownerEntityId <= 0) {
				console.error('crm.client-tab: gridId and owner are required', settings);
				return null;
			}
			const key = makeKey(normalized);
			let tab = tabs.get(key);
			if (tab && !tab.isDestroyed()) {
				tab.update(settings);
			} else {
				tab = new ClientTab(settings);
				tabs.set(key, tab);
			}
			tabsByGridId.set(normalized.gridId, tab);
			bindUnloadHandler();
			return tab;
		},
		getByGridId(gridId) {
			const tab = tabsByGridId.get(gridId) ?? null;
			return tab && !tab.isDestroyed() ? tab : null;
		},
		/**
		 * Destroys the tabs of the grid, or all the tabs of the window without the grid id.
		 */
		destroy(gridId = null) {
			for (const [key, tab] of tabs) {
				if (gridId === null || tab.getGridId() === gridId) {
					tab.destroy();
					tabs.delete(key);
					if (tabsByGridId.get(tab.getGridId()) === tab) {
						tabsByGridId.delete(tab.getGridId());
					}
				}
			}
		}
	};

	exports.ClientTab = ClientTab;
	exports.EditorSync = EditorSync;
	exports.LINKS_CHANGED_EVENT = LINKS_CHANGED_EVENT;
	exports.Manager = Manager;

})(this.BX.Crm.ClientTab = this.BX.Crm.ClientTab || {}, BX, BX.Crm.Autorun, BX.Event, BX.UI, BX.UI.Dialogs, BX.UI.EntitySelector, BX.UI.Notification);
//# sourceMappingURL=client-tab.bundle.js.map

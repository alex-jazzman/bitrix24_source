import { Loc, Reflection, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { UI } from 'ui.notification';

export const LINKS_CHANGED_EVENT = 'BX.Crm.ClientTab:onLinksChanged';

const RUN_STATE_CHANGE_EVENT = 'BX.Crm.Autorun.BatchManager:onRunStateChange';
const MERGE_COMPLETE_EVENT = 'BX.Crm.BatchMergeManager:onComplete';
const EDITOR_EVENT_NAMESPACE = 'BX.Crm.EntityEditor';

// the ids of BX.CrmEntityType.enumeration, the extension doesn't depend on crm.common
const CONTACT_ENTITY_TYPE_ID = 3;
const COMPANY_ENTITY_TYPE_ID = 4;

const REQUEST_TIMEOUT = 15000;
const MAX_RELOAD_ATTEMPTS = 3;
const NOTIFICATION_AUTO_HIDE_DELAY = 5000;

export const LockReason = Object.freeze({
	autorun: 'autorun',
	inline: 'inline',
	tabAction: 'tabAction',
	refresh: 'refresh',
});

export type EditorSyncSettings = {
	gridId: string,
	ownerEntityTypeId: number,
	ownerEntityId: number,
	childEntityTypeId: number,
	clientFieldName: string,
};

type CustomEventSubscription = [string, Function];

/**
 * Keeps the grid of a client tab and the field "Client" of the card (the field "Companies" of a contact) in step.
 *
 * The links of the owner change beside the editor: the processes of crm.autorun over the grid, the edit of a row,
 * the merge, the own actions of the tab and the sliders of the children opened from it. While a change goes,
 * the field is locked and sends nothing, so a save of its section can't bring the old links back.
 * After the change the field is read again from the server: its unsaved changes are dropped,
 * the editor is reloaded, and the lock is released only when the reload has come.
 */
export class EditorSync
{
	#settings: EditorSyncSettings;

	#lockHolders: Map<string, number> = new Map();
	#isFieldLocked: boolean = false;
	#isResetNotified: boolean = false;

	#isRefreshing: boolean = false;
	#isRefreshQueued: boolean = false;
	#isRefreshFailed: boolean = false;
	#isWaitingForSave: boolean = false;
	#reloadAttempts: number = 0;
	#reloadTimeoutId: ?number = null;
	#completionTimeoutId: ?number = null;
	#failureNotification: ?Object = null;

	#inlineTimeoutId: ?number = null;

	#isRefreshPending: boolean = false;
	#isChangedDuringSave: boolean = false;
	#modeChangeEditor: ?Object = null;
	#modeChangeListener: ?Function = null;

	#confirmPromise: ?Promise<boolean> = null;

	#customEventSubscriptions: CustomEventSubscription[] = [];
	#unsubscribeFromEntityEvents: ?Function = null;
	#linksChangedHandler: ?Function = null;
	#isDestroyed: boolean = false;

	constructor(settings: EditorSyncSettings)
	{
		this.#settings = {
			gridId: String(settings.gridId),
			ownerEntityTypeId: Text.toInteger(settings.ownerEntityTypeId),
			ownerEntityId: Text.toInteger(settings.ownerEntityId),
			childEntityTypeId: Text.toInteger(settings.childEntityTypeId),
			clientFieldName: Type.isStringFilled(settings.clientFieldName) ? settings.clientFieldName : '',
		};

		this.#subscribe();
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}
		this.#isDestroyed = true;

		for (const [eventName, handler] of this.#customEventSubscriptions)
		{
			// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
			BX.removeCustomEvent(window, eventName, handler);
		}
		this.#customEventSubscriptions = [];

		this.#unsubscribeFromEntityEvents?.();
		this.#unsubscribeFromEntityEvents = null;

		this.#unsubscribeFromModeChange();
		this.#isRefreshPending = false;
		this.#isChangedDuringSave = false;

		if (this.#linksChangedHandler)
		{
			EventEmitter.unsubscribe(LINKS_CHANGED_EVENT, this.#linksChangedHandler);
			this.#linksChangedHandler = null;
		}

		this.#clearReloadTimeout();
		this.#clearInlineTimeout();
		clearTimeout(this.#completionTimeoutId);
		this.#completionTimeoutId = null;
		this.#closeFailureNotification();
	}

	isDestroyed(): boolean
	{
		return this.#isDestroyed;
	}

	// region Editor
	getEditor(): ?Object
	{
		const editor = Reflection.getClass('BX.Crm.EntityEditor')?.getDefault?.() ?? null;
		if (!editor)
		{
			return null;
		}

		// the default editor is the one of the card that holds the tab, a list opened by itself has none of the owner
		if (
			Type.isFunction(editor.getEntityTypeId)
			&& Text.toInteger(editor.getEntityTypeId()) !== this.#settings.ownerEntityTypeId
		)
		{
			return null;
		}

		if (
			Type.isFunction(editor.getEntityId)
			&& Text.toInteger(editor.getEntityId()) !== this.#settings.ownerEntityId
		)
		{
			return null;
		}

		return editor;
	}

	getField(): ?Object
	{
		if (!Type.isStringFilled(this.#settings.clientFieldName))
		{
			return null;
		}

		const field = this.getEditor()?.getControlById?.(this.#settings.clientFieldName) ?? null;
		if (!field || !Type.isFunction(field.setExternalLock))
		{
			return null;
		}

		return field;
	}
	// endregion

	// region Lock
	acquireLock(reason: string): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		this.#lockHolders.set(reason, (this.#lockHolders.get(reason) ?? 0) + 1);
		this.#applyLock();
	}

	releaseLock(reason: string): void
	{
		const count = this.#lockHolders.get(reason) ?? 0;
		if (count <= 0)
		{
			return;
		}

		if (count === 1)
		{
			this.#lockHolders.delete(reason);
		}
		else
		{
			this.#lockHolders.set(reason, count - 1);
		}

		this.#applyLock();
	}

	isLocked(): boolean
	{
		return this.#lockHolders.size > 0 || this.#isRefreshFailed;
	}

	#hasLockHolder(reason: string): boolean
	{
		return this.#lockHolders.has(reason);
	}

	#applyLock(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const isLocked = this.isLocked();
		const field = this.getField();
		if (field)
		{
			if (isLocked)
			{
				const hint = this.#isRefreshFailed
					? Loc.getMessage('CRM_CLIENT_TAB_FIELD_REFRESH_FAILED')
					: this.#getLockHint()
				;
				if (field.setExternalLock(true, hint) === true)
				{
					this.#notifyChangesReset();
				}
			}
			else if (this.#isFieldLocked)
			{
				field.setExternalLock(false);
			}
		}

		this.#isFieldLocked = isLocked;
		if (!isLocked)
		{
			// the next operation tells about its own reset
			this.#isResetNotified = false;
		}
	}

	#getLockHint(): string
	{
		return this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID
			? Loc.getMessage('CRM_CLIENT_TAB_FIELD_LOCK_HINT_COMPANIES')
			: Loc.getMessage('CRM_CLIENT_TAB_FIELD_LOCK_HINT')
		;
	}

	#notifyChangesReset(): void
	{
		if (this.#isResetNotified)
		{
			return;
		}
		this.#isResetNotified = true;

		UI.Notification.Center.notify({
			content: Text.encode(Loc.getMessage('CRM_CLIENT_TAB_FIELD_CHANGES_RESET')),
			autoHide: true,
			autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY,
		});
	}
	// endregion

	// region Refresh
	/**
	 * Reads the field again: locks it, drops its unsaved changes and reloads the editor.
	 * The field is opened when the reload has come. A call during a reload is done once after it.
	 */
	refreshClientField(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}

		const field = this.getField();
		if (!field)
		{
			return;
		}

		// the reload brings the fresh counters of the window, the refresh after the edit isn't needed anymore
		this.#isRefreshPending = false;
		this.#isChangedDuringSave = false;

		if (this.#isRefreshing)
		{
			this.#isRefreshQueued = true;

			return;
		}

		this.#isRefreshing = true;
		this.#isRefreshFailed = false;
		this.#closeFailureNotification();

		this.acquireLock(LockReason.refresh);
		this.#startRefreshCycle(field);
	}

	isRefreshing(): boolean
	{
		return this.#isRefreshing;
	}

	#startRefreshCycle(field: Object): void
	{
		this.#reloadAttempts = 0;

		if (field.discardChanges() === true)
		{
			this.#notifyChangesReset();
		}

		this.#requestReload();
	}

	#requestReload(): void
	{
		this.#clearReloadTimeout();

		const editor = this.getEditor();
		if (this.#isEditorBusy(editor))
		{
			// a reload during a request of the editor is ignored by it, so it is asked again after the save
			this.#isWaitingForSave = true;
		}
		else
		{
			this.#isWaitingForSave = false;
			this.#reloadAttempts++;
			editor?.reload();
		}

		this.#reloadTimeoutId = setTimeout(() => this.#onReloadTimeout(), REQUEST_TIMEOUT);
	}

	#isEditorBusy(editor: ?Object): boolean
	{
		// eslint-disable-next-line no-underscore-dangle
		return editor?._isRequestRunning === true;
	}

	/**
	 * The timeout doesn't open the field: a heavy card reloads longer, and the field with the old links
	 * would bring them back on save. A busy editor is waited for longer, a free one is asked again.
	 */
	#onReloadTimeout(): void
	{
		this.#reloadTimeoutId = null;
		if (!this.#isRefreshing)
		{
			return;
		}

		if (this.#isEditorBusy(this.getEditor()))
		{
			this.#isWaitingForSave = true;
			this.#reloadTimeoutId = setTimeout(() => this.#onReloadTimeout(), REQUEST_TIMEOUT);

			return;
		}

		if (this.#reloadAttempts < MAX_RELOAD_ATTEMPTS)
		{
			this.#requestReload();

			return;
		}

		this.#failRefresh();
	}

	#failRefresh(): void
	{
		this.#isRefreshing = false;
		this.#isRefreshQueued = false;
		this.#isWaitingForSave = false;
		// the flag keeps the field locked with the explanation of the failure until a retry or a late reload
		this.#isRefreshFailed = true;
		this.releaseLock(LockReason.refresh);

		this.#closeFailureNotification();
		this.#failureNotification = UI.Notification.Center.notify({
			content: Text.encode(Loc.getMessage('CRM_CLIENT_TAB_FIELD_REFRESH_FAILED')),
			autoHide: false,
			actions: [
				{
					title: Loc.getMessage('CRM_CLIENT_TAB_FIELD_REFRESH_RETRY'),
					events: {
						click: (event, balloon) => {
							balloon?.close?.();
							this.refreshClientField();
						},
					},
				},
			],
		});
	}

	#onEditorReloaded(params: ?Object): void
	{
		if (!this.#isOwnEditorEvent(params))
		{
			return;
		}

		if (!this.#isRefreshing && !this.#isRefreshFailed)
		{
			return;
		}

		this.#clearReloadTimeout();

		// the editor puts the new data into the model after the event, the field is redrawn from it
		clearTimeout(this.#completionTimeoutId);
		this.#completionTimeoutId = setTimeout(() => this.#completeRefresh(), 0);
	}

	#completeRefresh(): void
	{
		this.#completionTimeoutId = null;
		if (this.#isDestroyed)
		{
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

		if (this.#isRefreshQueued && field && wasRefreshing)
		{
			// the queued refresh goes on under the same lock, the field doesn't open in between
			this.#isRefreshQueued = false;
			this.#startRefreshCycle(field);

			return;
		}

		this.#isRefreshQueued = false;
		this.#isRefreshing = false;
		if (wasRefreshing)
		{
			this.releaseLock(LockReason.refresh);
		}
		else
		{
			this.#applyLock();
		}
	}

	#onEditorSaveFinished(): void
	{
		if (!this.#isRefreshing || !this.#isWaitingForSave)
		{
			return;
		}

		// the editor ends its request after the event handlers
		clearTimeout(this.#completionTimeoutId);
		this.#completionTimeoutId = setTimeout(() => {
			this.#completionTimeoutId = null;
			if (this.#isRefreshing && this.#isWaitingForSave)
			{
				this.#requestReload();
			}
		}, 0);
	}

	#isOwnEditorEvent(params: ?Object): boolean
	{
		const editor = this.getEditor();
		if (!editor || !Type.isObject(params))
		{
			return false;
		}

		if (Type.isObject(params.sender))
		{
			return params.sender === editor;
		}

		// the reload error comes without a sender
		return Text.toInteger(params.entityId) === this.#settings.ownerEntityId;
	}

	#clearReloadTimeout(): void
	{
		clearTimeout(this.#reloadTimeoutId);
		this.#reloadTimeoutId = null;
	}

	#closeFailureNotification(): void
	{
		this.#failureNotification?.close?.();
		this.#failureNotification = null;
	}
	// endregion

	// region Confirmation
	/**
	 * Asks to drop the unsaved changes of the field before an own action of the tab.
	 * Resolves true right away when there is nothing to drop; false keeps the field and its changes.
	 */
	confirmDiscardIfDirty(): Promise<boolean>
	{
		if (this.#confirmPromise)
		{
			return this.#confirmPromise;
		}

		const field = this.getField();
		if (!field || !field.hasUnsavedChanges())
		{
			return Promise.resolve(true);
		}

		this.#confirmPromise = new Promise((resolve) => {
			let isSettled = false;
			const settle = (isConfirmed: boolean) => {
				if (isSettled)
				{
					return;
				}
				isSettled = true;
				this.#confirmPromise = null;

				if (isConfirmed)
				{
					this.getField()?.discardChanges();
				}

				resolve(isConfirmed);
			};

			const fieldTitle = this.#getFieldTitle(field);
			const messageBox = MessageBox.create({
				// the title goes to the popup as text, the message as markup
				title: fieldTitle === ''
					? Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TITLE_NO_FIELD')
					: Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TITLE', { '#FIELD#': fieldTitle }),
				message: fieldTitle === ''
					? Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TEXT_NO_FIELD')
					: Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_TEXT', { '#FIELD#': Text.encode(fieldTitle) }),
				okCaption: Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_OK'),
				cancelCaption: Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_DISCARD_CANCEL'),
				buttons: MessageBoxButtons.OK_CANCEL,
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
						onClose: () => settle(false),
					},
				},
			});
			messageBox.show();
		});

		return this.#confirmPromise;
	}

	/**
	 * The title of the field as the card shows it: the user may have renamed it.
	 */
	#getFieldTitle(field: Object): string
	{
		const title = Type.isFunction(field.getTitle) ? field.getTitle() : '';

		return Type.isStringFilled(title) ? title.trim() : '';
	}
	// endregion

	// region Sources
	#subscribe(): void
	{
		const { gridId, ownerEntityTypeId, ownerEntityId, childEntityTypeId } = this.#settings;

		// (a) the processes of crm.autorun over the grid, in this window only
		this.#addCustomEvent(RUN_STATE_CHANGE_EVENT, (manager, isRunning) => {
			if (manager?.getGridId?.() !== gridId)
			{
				return;
			}

			if (isRunning)
			{
				this.acquireLock(LockReason.autorun);
			}
			else if (this.#hasLockHolder(LockReason.autorun))
			{
				this.refreshClientField();
				this.releaseLock(LockReason.autorun);
			}
		});

		// (b) the edit of a row
		this.#addCustomEvent('Grid::beforeRequest', (gridData, eventArgs) => {
			if (eventArgs?.gridId !== gridId)
			{
				return;
			}

			if (this.#hasLockHolder(LockReason.inline))
			{
				// the previous save of a row came without Grid::updated
				this.#finishInlineEdit();
			}

			const data = Type.isPlainObject(eventArgs.data) ? eventArgs.data : {};
			if (data[`action_button_${gridId}`] === 'edit')
			{
				this.acquireLock(LockReason.inline);
				this.#inlineTimeoutId = setTimeout(() => this.#finishInlineEdit(), REQUEST_TIMEOUT);
			}
		});
		this.#addCustomEvent('Grid::updated', (grid) => {
			if (grid?.getId?.() === gridId && this.#hasLockHolder(LockReason.inline))
			{
				this.#finishInlineEdit();
			}
		});

		// (c) the merge goes beside crm.autorun
		this.#addCustomEvent(MERGE_COMPLETE_EVENT, (manager) => {
			if (manager?.getId?.() === gridId)
			{
				this.refreshClientField();
			}
		});

		// (d) the own actions of the tab and the sliders of the children opened from it
		this.#linksChangedHandler = (event: BaseEvent) => {
			const data = event.getData() ?? {};
			if (
				data.gridId === gridId
				&& Text.toInteger(data.ownerEntityTypeId) === ownerEntityTypeId
				&& Text.toInteger(data.ownerEntityId) === ownerEntityId
			)
			{
				this.refreshClientField();
			}
		};
		EventEmitter.subscribe(LINKS_CHANGED_EVENT, this.#linksChangedHandler);

		const entityEvent = Reflection.getClass('BX.Crm.EntityEvent');
		if (entityEvent && Type.isFunction(entityEvent.subscribeToEntityType))
		{
			this.#subscribeToChildEvents(entityEvent, childEntityTypeId);
		}

		// the save of the card
		this.#addCustomEvent('onCrmEntityUpdate', (params) => {
			if (!this.#isOwnEditorEvent(params))
			{
				return;
			}

			BX.Main?.gridManager?.getInstanceById?.(gridId)?.reload();
			this.#onEditorSaveSucceeded();
			this.#onEditorSaveFinished();
		});
		this.#addCustomEvent('onCrmEntityUpdateError', (params) => {
			if (this.#isOwnEditorEvent(params))
			{
				this.#isChangedDuringSave = false;
				this.#onEditorSaveFinished();
			}
		});
		this.#addCustomEvent(`${EDITOR_EVENT_NAMESPACE}:onEntitySaveFailure`, (params) => {
			if (this.#isOwnEditorEvent(params))
			{
				this.#isChangedDuringSave = false;
				this.#onEditorSaveFinished();
			}
		});

		this.#addCustomEvent(`${EDITOR_EVENT_NAMESPACE}:onEntityReload`, (params) => this.#onEditorReloaded(params));
		this.#addCustomEvent(`${EDITOR_EVENT_NAMESPACE}:onEntityReloadError`, (params) => this.#onEditorReloaded(params));
	}

	#subscribeToChildEvents(entityEvent: Object, childEntityTypeId: number): void
	{
		const changingEvents = new Set([entityEvent.names.update, entityEvent.names.delete]);
		this.#unsubscribeFromEntityEvents = entityEvent.subscribeToEntityType(
			childEntityTypeId,
			(eventName, params) => {
				const isActivityUpdate = eventName === entityEvent.names.update
					&& entityEvent.updateSources?.activity
					&& params?.updateSource === entityEvent.updateSources.activity;
				if (!isActivityUpdate && changingEvents.has(eventName))
				{
					this.#onChildChanged(Text.toInteger(params?.entityId));
				}
			},
		);
	}

	#onChildChanged(entityId: number): void
	{
		if (this.#isLinkedChild(entityId))
		{
			this.refreshClientField();
		}
		else if (this.#mayBeLinkedBeyondWindow(entityId))
		{
			this.#refreshWhenFieldIdle();
		}
	}

	/**
	 * The entity events come from all the windows of the browser and about any item of the type.
	 * Only a child of the owner is worth the refresh: a row of the loaded page of the tab or a link of the field
	 * in the model of the editor. The unsaved changes of the field are not dropped for a stranger.
	 */
	#isLinkedChild(entityId: number): boolean
	{
		if (entityId <= 0)
		{
			return false;
		}

		const grid = BX.Main?.gridManager?.getInstanceById?.(this.#settings.gridId);
		if (grid?.getRows?.()?.getById?.(entityId))
		{
			return true;
		}

		return this.#getFieldLinkedIds(this.#getFieldInfo()).includes(entityId);
	}

	/**
	 * With an incomplete window of contacts the model holds only the first of them, and the event doesn't tell
	 * the former link: an unknown contact may be linked beyond the window.
	 */
	#mayBeLinkedBeyondWindow(entityId: number): boolean
	{
		return entityId > 0 && this.#isContactsWindowIncomplete(this.#getFieldInfo());
	}

	/**
	 * The counters of the window are read again at once only for a field in the view mode. A field in the edit,
	 * even without changes yet, is not touched: the refresh waits for the editor to leave the edit.
	 * A save takes the fresh window from its answer, unless the change came during its request.
	 */
	#refreshWhenFieldIdle(): void
	{
		if (this.#isFieldIdle())
		{
			this.refreshClientField();

			return;
		}

		this.#isRefreshPending = true;
		const editor = this.getEditor();
		if (this.#isEditorBusy(editor))
		{
			this.#isChangedDuringSave = true;
		}

		this.#subscribeToModeChange(editor);
	}

	#isEditorInViewMode(editor: Object): boolean
	{
		const viewMode = Reflection.getClass('BX.UI.EntityEditorMode')?.view;
		if (!Type.isFunction(editor.getMode) || !Type.isNumber(viewMode))
		{
			return true;
		}

		return editor.getMode() === viewMode;
	}

	#isFieldIdle(): boolean
	{
		const field = this.getField();

		return !field?.isInEditMode?.() && !field?.hasUnsavedChanges?.();
	}

	#onEditorSaveSucceeded(): void
	{
		if (this.#isChangedDuringSave)
		{
			this.#isChangedDuringSave = false;

			return;
		}

		this.#isRefreshPending = false;
	}

	/**
	 * The editor tells about any change of its mode, the entry into the edit as well.
	 * The pending refresh is done only on the change to the view mode: on the cancel or after the save.
	 */
	#subscribeToModeChange(editor: ?Object): void
	{
		if (this.#modeChangeEditor === editor)
		{
			return;
		}

		this.#unsubscribeFromModeChange();
		if (!editor || !Type.isFunction(editor.addModeChangeListener))
		{
			return;
		}

		this.#modeChangeListener = (sender) => this.#onEditorModeChange(sender);
		editor.addModeChangeListener(this.#modeChangeListener);
		this.#modeChangeEditor = editor;
	}

	#unsubscribeFromModeChange(): void
	{
		if (this.#modeChangeEditor && this.#modeChangeListener)
		{
			this.#modeChangeEditor.removeModeChangeListener?.(this.#modeChangeListener);
		}

		this.#modeChangeEditor = null;
		this.#modeChangeListener = null;
	}

	#onEditorModeChange(sender: ?Object): void
	{
		const editor = this.#modeChangeEditor;
		if (!editor || sender !== editor)
		{
			return;
		}

		if (!this.#isRefreshPending || !this.#isEditorInViewMode(editor) || !this.#isFieldIdle())
		{
			return;
		}

		this.#isRefreshPending = false;
		this.#isChangedDuringSave = false;
		this.refreshClientField();
	}

	#getFieldInfo(): ?Object
	{
		const field = this.getField();
		const schemeElement = field?.getSchemeElement?.();
		const model = field?.getModel?.();
		if (!schemeElement || !Type.isFunction(model?.getSchemeField))
		{
			return null;
		}

		const info = model.getSchemeField(schemeElement, 'info', null);

		return Type.isPlainObject(info) ? info : null;
	}

	#getFieldLinkedIds(info: ?Object): number[]
	{
		const dataKey = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID ? 'COMPANY_DATA' : 'CONTACT_DATA';
		const items = info && Type.isArray(info[dataKey]) ? info[dataKey] : [];

		return items.map((item) => Text.toInteger(item?.id)).filter((id) => id > 0);
	}

	#isContactsWindowIncomplete(info: ?Object): boolean
	{
		if (this.#settings.childEntityTypeId !== CONTACT_ENTITY_TYPE_ID)
		{
			return false;
		}

		const contactsWindow = info?.CONTACTS_WINDOW;
		if (!Type.isPlainObject(contactsWindow) || contactsWindow.ENABLED !== true)
		{
			return false;
		}

		const windowSize = Type.isArray(contactsWindow.IDS) ? contactsWindow.IDS.length : 0;

		return Text.toInteger(contactsWindow.TOTAL) > windowSize;
	}

	#finishInlineEdit(): void
	{
		this.#clearInlineTimeout();
		// the field is read again before the row lock goes, so it doesn't open with the old links
		this.refreshClientField();
		this.releaseLock(LockReason.inline);
	}

	#clearInlineTimeout(): void
	{
		clearTimeout(this.#inlineTimeoutId);
		this.#inlineTimeoutId = null;
	}

	#addCustomEvent(eventName: string, handler: Function): void
	{
		// the managers and the editor send their events with BX.onCustomEvent
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		BX.addCustomEvent(window, eventName, handler);
		this.#customEventSubscriptions.push([eventName, handler]);
	}
	// endregion
}

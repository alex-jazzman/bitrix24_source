import { BatchClientUnbindManager, ProgressBarRepository } from 'crm.autorun';
import { Dom, Event, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { Dialog } from 'ui.entity-selector';
import { UI } from 'ui.notification';
import { EditorSync, LINKS_CHANGED_EVENT, LockReason } from './editor-sync';

export const BIND_ACTION = 'crm.api.clienttab.binding.bind';
export const SET_PRIMARY_ACTION = 'crm.api.clienttab.binding.setPrimary';
// one request is one save of the owner, the server takes no more
export const MAX_BIND_IDS = 100;

// the ids of BX.CrmEntityType.enumeration, the extension doesn't depend on crm.common
const CONTACT_ENTITY_TYPE_ID = 3;
const COMPANY_ENTITY_TYPE_ID = 4;

const NOTIFICATION_AUTO_HIDE_DELAY = 5000;

export type ClientTabSettings = {
	gridId: string,
	ownerEntityTypeId: number,
	ownerEntityId: number,
	childEntityTypeId: number,
	canUpdateOwner: boolean,
	clientFieldName: string,
	createUrl: string,
	supportsPrimary: boolean,
	hiddenIds: number[],
	canBind: boolean,
	canCreate: boolean,
	progressBarContainerId?: string,
};

type BindResult = {
	isChanged: boolean,
	boundIds: number[],
	alreadyBoundIds: number[],
	errors: Array<{ message: string }>,
};

/**
 * The contacts (companies) tab of a card: binds, creates, unbinds and makes primary the children of the owner.
 * The own actions ask to drop the unsaved changes of the field "Client" first and lock the field until they end.
 */
export class ClientTab
{
	#settings: ClientTabSettings;
	#hiddenIds: Set<number> = new Set();
	#editorSync: EditorSync;

	#bindDialog: ?Dialog = null;
	#createContextIds: Set<string> = new Set();
	#unsubscribeFromCreation: ?Function = null;
	#isDestroyed: boolean = false;
	#isUnbindConfirmShown: boolean = false;

	constructor(settings: ClientTabSettings)
	{
		this.#settings = ClientTab.normalizeSettings(settings);
		this.#editorSync = new EditorSync({
			gridId: this.#settings.gridId,
			ownerEntityTypeId: this.#settings.ownerEntityTypeId,
			ownerEntityId: this.#settings.ownerEntityId,
			childEntityTypeId: this.#settings.childEntityTypeId,
			clientFieldName: this.#settings.clientFieldName,
		});

		this.update(settings);
	}

	static normalizeSettings(settings: Object): ClientTabSettings
	{
		const source = Type.isPlainObject(settings) ? settings : {};

		return {
			gridId: Type.isStringFilled(source.gridId) ? source.gridId : '',
			ownerEntityTypeId: Text.toInteger(source.ownerEntityTypeId),
			ownerEntityId: Text.toInteger(source.ownerEntityId),
			childEntityTypeId: Text.toInteger(source.childEntityTypeId),
			canUpdateOwner: source.canUpdateOwner === true,
			clientFieldName: Type.isStringFilled(source.clientFieldName) ? source.clientFieldName : '',
			createUrl: Type.isStringFilled(source.createUrl) ? source.createUrl : '',
			supportsPrimary: source.supportsPrimary === true,
			hiddenIds: ClientTab.normalizeIds(source.hiddenIds),
			canBind: source.canBind === true,
			canCreate: source.canCreate === true,
			progressBarContainerId: Type.isStringFilled(source.progressBarContainerId) ? source.progressBarContainerId : '',
		};
	}

	static normalizeIds(ids: any): number[]
	{
		if (!Type.isArray(ids))
		{
			return [];
		}

		const result = ids.map((id) => Text.toInteger(id)).filter((id) => id > 0);

		return [...new Set(result)];
	}

	/**
	 * The grid of the tab is redrawn with every page, the page brings its own hidden rows and rights.
	 */
	update(settings: Object): void
	{
		const normalized = ClientTab.normalizeSettings(settings);
		this.#settings = {
			...normalized,
			gridId: this.#settings.gridId,
			ownerEntityTypeId: this.#settings.ownerEntityTypeId,
			ownerEntityId: this.#settings.ownerEntityId,
			childEntityTypeId: this.#settings.childEntityTypeId,
			clientFieldName: this.#settings.clientFieldName,
		};
		this.#hiddenIds = new Set(this.#settings.hiddenIds);

		this.#installSelectedIdsFilter();
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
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

	isDestroyed(): boolean
	{
		return this.#isDestroyed;
	}

	getGridId(): string
	{
		return this.#settings.gridId;
	}

	getOwnerEntityTypeId(): number
	{
		return this.#settings.ownerEntityTypeId;
	}

	getOwnerEntityId(): number
	{
		return this.#settings.ownerEntityId;
	}

	getChildEntityTypeId(): number
	{
		return this.#settings.childEntityTypeId;
	}

	getEditorSync(): EditorSync
	{
		return this.#editorSync;
	}

	// region Hidden rows
	/**
	 * The standard group actions over the children don't reach the rows the user can't read.
	 * The own "Unbind" goes beside the panel router and keeps them.
	 */
	#installSelectedIdsFilter(): void
	{
		this.#getPanel()?.setSelectedIdsFilter?.(
			this.#settings.gridId,
			(eventName: string, ids: number[]) => ids.filter((id) => !this.#hiddenIds.has(Text.toInteger(id))),
		);
	}

	#getPanel(): ?Object
	{
		return Reflection.getClass('BX.Crm.EntityList.Panel');
	}
	// endregion

	// region Bind
	openBindDialog(target: HTMLElement | string): void
	{
		if (!this.#settings.canBind || this.#isDestroyed)
		{
			return;
		}

		void this.#editorSync.confirmDiscardIfDirty().then((isConfirmed) => {
			if (isConfirmed && !this.#isDestroyed)
			{
				this.#showBindDialog(target);
			}
		});
	}

	#showBindDialog(target: HTMLElement | string): void
	{
		const targetNode = Type.isStringFilled(target) ? document.getElementById(target) : target;

		this.#bindDialog?.destroy?.();

		const applyButton = new Button({
			text: Loc.getMessage('CRM_CLIENT_TAB_BIND_DIALOG_APPLY'),
			size: ButtonSize.SMALL,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			props: { type: 'button' },
			dataset: { role: 'crm-client-tab-bind-apply' },
		}).getContainer();

		const dialog = new Dialog({
			targetNode: Type.isElementNode(targetNode) ? targetNode : null,
			multiple: true,
			enableSearch: true,
			dropdownMode: true,
			hideOnDeselect: false,
			context: `CRM_CLIENT_TAB_BIND_${this.#settings.childEntityTypeId}`,
			entities: [this.#getSelectorEntity()],
			footer: [applyButton],
		});

		Event.bind(applyButton, 'click', () => {
			const ids = ClientTab.normalizeIds(dialog.getSelectedItems().map((item) => item.getId()));
			dialog.hide();
			if (ids.length > 0)
			{
				void this.bind(ids);
			}
		});

		this.#bindDialog = dialog;
		dialog.show();
	}

	#getSelectorEntity(): Object
	{
		const isCompany = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID;

		return {
			id: isCompany ? 'company' : 'contact',
			dynamicLoad: true,
			dynamicSearch: true,
			options: isCompany ? { excludeMyCompany: true } : {},
		};
	}

	/**
	 * Binds the children to the owner: by 100 ids a request, one after another, a request is one save of the owner.
	 * The field "Client" is locked from the first request till the answer to the last one and is read again once,
	 * the errors of all the requests come in one notification.
	 */
	bind(ids: number[]): Promise<boolean>
	{
		return this.#bindIds(ids, { notifyErrors: true }).then((result) => result.errors.length === 0);
	}

	async #bindIds(ids: number[], { notifyErrors }: { notifyErrors: boolean }): Promise<BindResult>
	{
		const normalizedIds = ClientTab.normalizeIds(ids);
		if (normalizedIds.length === 0 || this.#isDestroyed)
		{
			return { isChanged: false, boundIds: [], alreadyBoundIds: [], errors: [] };
		}

		this.#editorSync.acquireLock(LockReason.tabAction);

		const boundIds = [];
		const alreadyBoundIds = [];
		const errors = [];
		try
		{
			for (let offset = 0; offset < normalizedIds.length; offset += MAX_BIND_IDS)
			{
				// eslint-disable-next-line no-await-in-loop
				const response = await this.#runAction(BIND_ACTION, {
					ownerEntityTypeId: this.#settings.ownerEntityTypeId,
					ownerEntityId: this.#settings.ownerEntityId,
					childEntityTypeId: this.#settings.childEntityTypeId,
					ids: normalizedIds.slice(offset, offset + MAX_BIND_IDS),
				});

				// a failed request doesn't stop the rest: the saved portions are not rolled back
				boundIds.push(...ClientTab.normalizeIds(response.data?.boundIds));
				alreadyBoundIds.push(...ClientTab.normalizeIds(response.data?.alreadyBoundIds));
				errors.push(...response.errors);
			}
		}
		finally
		{
			this.#finishAction(boundIds.length > 0);
		}

		if (notifyErrors)
		{
			this.#notifyErrors(errors);
		}

		return { isChanged: boundIds.length > 0, boundIds, alreadyBoundIds, errors };
	}
	// endregion

	// region Create
	openCreateSlider(): void
	{
		if (!this.#settings.canCreate || !Type.isStringFilled(this.#settings.createUrl) || this.#isDestroyed)
		{
			return;
		}

		void this.#editorSync.confirmDiscardIfDirty().then((isConfirmed) => {
			if (isConfirmed && !this.#isDestroyed)
			{
				this.#openCreateSlider();
			}
		});
	}

	#openCreateSlider(): void
	{
		const contextId = `CRM_CLIENT_TAB_${this.#settings.gridId}_${Text.getRandom(6).toUpperCase()}`;
		this.#createContextIds.add(contextId);
		this.#subscribeToCreation();

		const url = BX.util.add_url_param(this.#settings.createUrl, { external_context_id: contextId });
		const sidePanel = Reflection.getClass('BX.SidePanel.Instance');
		if (sidePanel)
		{
			sidePanel.open(url);
		}
		else
		{
			window.open(url, '_blank');
		}
	}

	#subscribeToCreation(): void
	{
		if (this.#unsubscribeFromCreation)
		{
			return;
		}

		const entityEvent = Reflection.getClass('BX.Crm.EntityEvent');
		if (!entityEvent || !Type.isFunction(entityEvent.subscribeToEntityType))
		{
			return;
		}

		this.#unsubscribeFromCreation = entityEvent.subscribeToEntityType(
			this.#settings.childEntityTypeId,
			(eventName: string, params: Object) => {
				if (eventName !== entityEvent.names.create || !this.#createContextIds.has(params.context))
				{
					return;
				}
				this.#createContextIds.delete(params.context);

				const entityId = Text.toInteger(params.entityId);
				if (entityId > 0)
				{
					void this.#bindCreated(entityId);
				}
			},
		);
	}

	/**
	 * The created item is bound by the second request, the user was asked before the slider was opened.
	 */
	async #bindCreated(entityId: number): Promise<void>
	{
		const { errors } = await this.#bindIds([entityId], { notifyErrors: false });
		if (errors.length === 0)
		{
			return;
		}

		const itemUrl = this.#getItemUrl(entityId);
		const messageCode = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID
			? 'CRM_CLIENT_TAB_BIND_AFTER_CREATE_FAILED_COMPANIES'
			: 'CRM_CLIENT_TAB_BIND_AFTER_CREATE_FAILED'
		;
		UI.Notification.Center.notify({
			content: Loc.getMessage(messageCode, {
				'#LINK_START#': `<a href="${Text.encode(itemUrl)}">`,
				'#LINK_END#': '</a>',
			}),
			autoHide: false,
		});
	}

	#getItemUrl(entityId: number): string
	{
		// the url of creation is the detail url of the item 0
		return this.#settings.createUrl.replace(/\/0\/(?=$|[#?])/, `/${entityId}/`);
	}
	// endregion

	// region Unbind
	unbind(ids: number[]): void
	{
		const normalizedIds = ClientTab.normalizeIds(ids);
		if (normalizedIds.length === 0 || this.#isDestroyed)
		{
			return;
		}

		void this.#editorSync.confirmDiscardIfDirty().then((isConfirmed) => {
			if (isConfirmed && !this.#isDestroyed)
			{
				this.#runUnbind(normalizedIds);
			}
		});
	}

	/**
	 * The checked rows of the page, the hidden ones among them: "Unbind" is the only action that reaches them.
	 * The button of the panel asks first, as its standard "Delete" does; then, the unsaved changes of the field.
	 */
	unbindSelected(): void
	{
		const grid = this.#getGrid();
		const selectedIds = ClientTab.normalizeIds(grid?.getRows?.()?.getSelectedIds?.() ?? []);
		if (selectedIds.length === 0 || this.#isDestroyed || this.#isUnbindConfirmShown)
		{
			return;
		}

		this.#isUnbindConfirmShown = true;
		let isSettled = false;
		const settle = (isConfirmed: boolean) => {
			if (isSettled)
			{
				return;
			}
			isSettled = true;
			this.#isUnbindConfirmShown = false;

			if (isConfirmed && !this.#isDestroyed)
			{
				this.unbind(selectedIds);
			}
		};

		const isCompany = this.#settings.childEntityTypeId === COMPANY_ENTITY_TYPE_ID;
		MessageBox.create({
			title: Loc.getMessage(isCompany ? 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TITLE_COMPANIES' : 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TITLE'),
			message: Loc.getMessage(isCompany ? 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TEXT_COMPANIES' : 'CRM_CLIENT_TAB_CONFIRM_UNBIND_TEXT'),
			okCaption: Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_UNBIND_OK'),
			cancelCaption: Loc.getMessage('CRM_CLIENT_TAB_CONFIRM_UNBIND_CANCEL'),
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
		}).show();
	}

	#runUnbind(ids: number[]): void
	{
		const managerId = this.#getUnbindManagerId();
		let manager = BatchClientUnbindManager.getItem(managerId);
		if (manager?.isRunning())
		{
			return;
		}

		if (!manager)
		{
			manager = BatchClientUnbindManager.create(managerId, {
				gridId: this.#settings.gridId,
				entityTypeId: this.#settings.childEntityTypeId,
				container: this.#getProgressBarContainerId(),
				extras: {
					ownerEntityTypeId: this.#settings.ownerEntityTypeId,
					ownerEntityId: this.#settings.ownerEntityId,
				},
			});
		}

		// the field is locked and read again by the run state of the process, as for the other processes of the grid
		manager.setEntityIds(ids);
		manager.execute();
	}

	#getUnbindManagerId(): string
	{
		const { gridId, ownerEntityTypeId, ownerEntityId } = this.#settings;

		return `${gridId}_${ownerEntityTypeId}_${ownerEntityId}`;
	}

	#getProgressBarContainerId(): string
	{
		const containerId = Type.isStringFilled(this.#settings.progressBarContainerId)
			? this.#settings.progressBarContainerId
			: this.#getDefaultProgressBarContainerId()
		;

		let container = document.getElementById(containerId);
		if (!container)
		{
			container = Tag.render`<div id="${Text.encode(containerId)}"></div>`;
			const gridNode = document.getElementById(this.#settings.gridId);
			if (gridNode?.parentNode)
			{
				Dom.insertBefore(container, gridNode);
			}
			else
			{
				Dom.append(container, document.body);
			}
		}

		return new ProgressBarRepository(container, this.#settings.gridId)
			.getOrCreateProgressBarContainer('client-unbind')
			.id
		;
	}

	#getDefaultProgressBarContainerId(): string
	{
		return this.#settings.childEntityTypeId === CONTACT_ENTITY_TYPE_ID
			? 'crm-contact-list-progress-bar-container'
			: 'crm-company-list-progress-bar-container'
		;
	}
	// endregion

	// region Primary
	setPrimary(id: number): Promise<void>
	{
		const childId = Text.toInteger(id);
		if (childId <= 0 || !this.#settings.supportsPrimary || this.#isDestroyed)
		{
			return Promise.resolve();
		}

		return this.#editorSync.confirmDiscardIfDirty().then(async (isConfirmed) => {
			if (!isConfirmed || this.#isDestroyed)
			{
				return;
			}

			this.#editorSync.acquireLock(LockReason.tabAction);
			let response = null;
			try
			{
				response = await this.#runAction(SET_PRIMARY_ACTION, {
					ownerEntityTypeId: this.#settings.ownerEntityTypeId,
					ownerEntityId: this.#settings.ownerEntityId,
					childEntityTypeId: this.#settings.childEntityTypeId,
					childId,
				});
			}
			finally
			{
				this.#finishAction(response !== null && response.errors.length === 0);
			}

			this.#notifyErrors(response?.errors ?? []);
		});
	}
	// endregion

	// region Common
	async #runAction(action: string, data: Object): Promise<{ data: ?Object, errors: Array<{ message: string }> }>
	{
		try
		{
			const response = await BX.ajax.runAction(action, { data });

			return { data: response?.data ?? null, errors: [] };
		}
		catch (response)
		{
			const errors = Type.isArrayFilled(response?.errors)
				? response.errors
				: [{ message: Loc.getMessage('CRM_CLIENT_TAB_ACTION_ERROR') }]
			;

			// a partial result comes with the errors of the rest
			return { data: response?.data ?? null, errors };
		}
	}

	/**
	 * The field is read again before its lock goes, so it doesn't open with the old links between the two.
	 */
	#finishAction(isChanged: boolean): void
	{
		if (isChanged && !this.#isDestroyed)
		{
			this.#getGrid()?.reload();
			EventEmitter.emit(LINKS_CHANGED_EVENT, new BaseEvent({
				data: {
					gridId: this.#settings.gridId,
					ownerEntityTypeId: this.#settings.ownerEntityTypeId,
					ownerEntityId: this.#settings.ownerEntityId,
				},
			}));
		}

		this.#editorSync.releaseLock(LockReason.tabAction);
	}

	#notifyErrors(errors: Array<{ message: string }>): void
	{
		const messages = [...new Set(
			errors.map((error) => error?.message).filter((message) => Type.isStringFilled(message)),
		)];
		if (messages.length === 0)
		{
			return;
		}

		UI.Notification.Center.notify({
			content: messages.map((message) => Text.encode(message)).join('<br>'),
			autoHide: true,
			autoHideDelay: NOTIFICATION_AUTO_HIDE_DELAY,
		});
	}

	#getGrid(): ?Object
	{
		return BX.Main?.gridManager?.getInstanceById?.(this.#settings.gridId) ?? null;
	}
	// endregion
}

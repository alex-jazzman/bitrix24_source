/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_dialogs_messagebox) {
	'use strict';

	/* eslint-disable @bitrix24/bitrix24-rules/no-pseudo-private, no-underscore-dangle */
	class BatchMergeManager {
		constructor() {
			this._id = "";
			this._settings = {};
			this._grid = null;
			this._kanban = null;
			this._entityTypeId = BX.CrmEntityType.enumeration.undefined;
			this._entityIds = null;
			this._errors = null;
			this._isRunning = false;
			this._isClosedFieldsConfirmed = false;
			this._documentUnloadHandler = BX.delegate(this.onDocumentUnload, this);
			this._requestCompleteHandler = BX.delegate(this.onRequestComplete, this);
			this._externalEventHandler = null;
			this._mergerCloseHandler = null;
		}
		initialize(id, settings) {
			this._id = main_core.Type.isStringFilled(id) ? id : "crm_batch_merge_mgr_" + Math.random().toString().substring(2);
			this._settings = settings ? settings : {};
			const gridId = BX.prop.getString(this._settings, "gridId", null);
			if (gridId && BX.Main.gridManager) {
				this._grid = BX.Main.gridManager.getInstanceById(gridId);
			}
			this._kanban = BX.prop.get(this._settings, "kanban", null);
			this._entityTypeId = BX.prop.getInteger(this._settings, "entityTypeId", BX.CrmEntityType.enumeration.undefined);
			this._errors = [];
		}
		getId() {
			return this._id;
		}
		getMessage(name) {
			return this.getMessageFromSettings(name) ?? this.getMessageFromLocalization(name);
		}
		getEntityIds() {
			return this._entityIds;
		}
		getEntityTypeId() {
			return this._entityTypeId;
		}
		getMessageFromSettings(name) {
			return this._settings?.messages?.[name] ?? null;
		}

		/**
		 * CRM_BATCH_MERGER_MANAGER_LEAD_TITLE
		 * CRM_BATCH_MERGER_MANAGER_LEAD_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_LEAD_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_LEAD_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_LEAD_SUMMARYFAILED
		 * CRM_BATCH_MERGER_MANAGER_DEAL_TITLE
		 * CRM_BATCH_MERGER_MANAGER_DEAL_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_DEAL_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_DEAL_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_DEAL_SUMMARYFAILED
		 * CRM_BATCH_MERGER_MANAGER_CONTACT_TITLE
		 * CRM_BATCH_MERGER_MANAGER_CONTACT_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_CONTACT_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_CONTACT_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_CONTACT_SUMMARYFAILED
		 * CRM_BATCH_MERGER_MANAGER_COMPANY_TITLE
		 * CRM_BATCH_MERGER_MANAGER_COMPANY_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_COMPANY_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_COMPANY_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_COMPANY_SUMMARYFAILED
		 * CRM_BATCH_MERGER_MANAGER_SMART_INVOICE_TITLE
		 * CRM_BATCH_MERGER_MANAGER_SMART_INVOICE_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_SMART_INVOICE_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_SMART_INVOICE_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_SMART_INVOICE_SUMMARYFAILED
		 * CRM_BATCH_MERGER_MANAGER_QUOTE_TITLE
		 * CRM_BATCH_MERGER_MANAGER_QUOTE_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_QUOTE_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_QUOTE_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_QUOTE_SUMMARYFAILED
		 * CRM_BATCH_MERGER_MANAGER_DYNAMIC_TITLE
		 * CRM_BATCH_MERGER_MANAGER_DYNAMIC_CONFIRMATION
		 * CRM_BATCH_MERGER_MANAGER_DYNAMIC_SUMMARYCAPTION
		 * CRM_BATCH_MERGER_MANAGER_DYNAMIC_SUMMARYSUCCEEDED
		 * CRM_BATCH_MERGER_MANAGER_DYNAMIC_SUMMARYFAILED
		 *
		 * @param name
		 * @returns {string|null}
		 */
		getMessageFromLocalization(name) {
			const phraseCode = 'CRM_BATCH_MERGER_MANAGER_#ENTITY_TYPE_NAME#_#NAME#'.replace('#ENTITY_TYPE_NAME#', this.getMessageEntityTypeName()).replace('#NAME#', name.toUpperCase());
			return main_core.Loc.getMessage(phraseCode);
		}
		getMessageEntityTypeName() {
			const entityTypeName = BX.CrmEntityType.isDynamicTypeByTypeId(this.getEntityTypeId()) ? BX.CrmEntityType.names.dynamic : BX.CrmEntityType.resolveName(this.getEntityTypeId());
			return entityTypeName.toUpperCase();
		}
		setEntityIds(entityIds) {
			this._entityIds = main_core.Type.isArray(entityIds) ? entityIds : [];
		}
		resetEntityIds() {
			this._entityIds = [];
		}
		getErrors() {
			return this._errors ? this._errors : [];
		}
		execute() {
			let dialogId = this._id.toLowerCase();
			let dialog = BX.Crm.ConfirmationDialog.get(dialogId);
			if (!dialog) {
				dialog = BX.Crm.ConfirmationDialog.create(dialogId, {
					title: this.getMessage("title"),
					content: this.getMessage("confirmation")
				});
			}
			if (!dialog.isOpened()) {
				dialog.open().then(function (result) {
					if (!BX.prop.getBoolean(result, "cancel", true)) {
						this.startRequest();
					} else {
						this.release();
					}
				}.bind(this));
			}
		}
		isRunning() {
			return this._isRunning;
		}
		startRequest(isClosedFieldsConfirmed = false) {
			if (this._isRunning) {
				return;
			}
			if (main_core.Type.isFunction(this._settings.canStartRequest) && !this._settings.canStartRequest()) {
				if (main_core.Type.isFunction(this._settings.onRequestBlocked)) {
					this._settings.onRequestBlocked();
				}
				return;
			}
			this._isRunning = true;
			this._isClosedFieldsConfirmed = isClosedFieldsConfirmed;
			this.disableItemsList();
			BX.bind(window, "beforeunload", this._documentUnloadHandler);
			let params = {
				entityTypeId: this._entityTypeId,
				extras: BX.prop.getObject(this._settings, "extras", {}),
				checkClosedFields: 'Y',
				closedFieldsConfirmed: isClosedFieldsConfirmed ? 'Y' : 'N'
			};
			if (main_core.Type.isArray(this._entityIds) && this._entityIds.length > 0) {
				params["entityIds"] = this._entityIds;
			}
			BX.ajax.runAction("crm.api.entity.mergeBatch", {
				data: {
					params: params
				}
			}).then(this._requestCompleteHandler).catch(this._requestCompleteHandler);
		}
		disableItemsList() {
			if (this._grid) {
				this._grid.tableFade();
			}
			if (this._kanban) {
				this._kanban.fadeOut();
			}
		}
		enableItemsList() {
			if (this._grid) {
				this._grid.tableUnfade();
			}
			if (this._kanban) {
				this._kanban.fadeIn();
			}
		}
		reloadItemsList() {
			if (this._grid) {
				this._grid.reload();
			}
			if (this._kanban) {
				this._kanban.reload();
			}
		}
		onRequestComplete(response) {
			this.enableItemsList();
			BX.unbind(window, "beforeunload", this._documentUnloadHandler);
			this._isRunning = false;
			this._errors = [];
			let status = BX.prop.getString(response, "status", "");
			let data = BX.prop.getObject(response, "data", {});
			if (status === "success" && BX.prop.getString(data, "STATUS", "") === "CLOSED_FIELDS") {
				this.confirmClosedFields();
				return;
			}
			if (status === "error") {
				if (BX.prop.getString(data, "STATUS", "") === "CONFLICT") {
					this.openMerger();
					this.release(true);
					return;
				}
				let errorInfos = BX.prop.getArray(response, "errors", []);
				const hasStaleError = errorInfos.some(errorInfo => errorInfo?.code === 'DUPLICATE_SEARCH_RESULT_STALE');
				if (hasStaleError && main_core.Type.isFunction(this._settings.onStaleMerge)) {
					this._settings.onStaleMerge();
				}
				this._settings.onStaleMerge = null;
				for (let i = 0, length = errorInfos.length; i < length; i++) {
					this._errors.push(BX.prop.getString(errorInfos[i], "message"));
				}
			}
			this.displaySummary();
			if (this._errors.length === 0) {
				window.setTimeout(this.complete.bind(this), 0);
			} else {
				this.release();
			}
		}
		confirmClosedFields() {
			ui_dialogs_messagebox.MessageBox.confirm(main_core.Loc.getMessage('CRM_BATCH_MERGER_MANAGER_SYSTEM_FIELDS_CLOSED'), () => {
				this.startRequest(true);
				return true;
			}, main_core.Loc.getMessage('CRM_BATCH_MERGER_MANAGER_SYSTEM_FIELDS_CLOSED_MERGE'));
		}
		displaySummary() {
			let messages = [this.getMessage("summaryCaption")];
			if (this._errors.length > 0) {
				messages.push(this.getMessage("summaryFailed").replace(/#number#/gi, this._entityIds.length));
				messages = messages.concat(this._errors);
			} else {
				messages.push(this.getMessage("summarySucceeded").replace(/#number#/gi, this._entityIds.length));
			}
			BX.UI.Notification.Center.notify({
				content: messages.join("<br/>"),
				position: "top-center",
				autoHideDelay: 5000
			});
		}
		openMerger() {
			this._contextId = this._id + "_" + BX.util.getRandomString(6).toUpperCase();
			BX.Crm.Page.open(this.#getMergerUrl());
			if (!this._externalEventHandler) {
				this._externalEventHandler = BX.delegate(this.onExternalEvent, this);
				BX.addCustomEvent(window, "onLocalStorageSet", this._externalEventHandler);
			}
			if (!this._mergerCloseHandler) {
				this._mergerCloseHandler = BX.delegate(this.onMergerClose, this);
				BX.addCustomEvent(window, "SidePanel.Slider:onCloseComplete", this._mergerCloseHandler);
			}
		}
		#getMergerUrl() {
			const mergerBaseUrl = BX.prop.getString(this._settings, 'mergerUrl', this.#getDefaultMergerUrl());
			const uri = new main_core.Uri(mergerBaseUrl);
			uri.setQueryParams({
				externalContextId: this._contextId,
				id: this._entityIds
			});
			const duplicateSearch = this._settings?.extras?.duplicateSearch;
			if (main_core.Type.isPlainObject(duplicateSearch)) {
				const {
					runId,
					groupId
				} = duplicateSearch;
				if (main_core.Type.isNumber(runId) && runId > 0 && main_core.Type.isNumber(groupId) && groupId > 0) {
					uri.setQueryParams({
						duplicateSearchRunId: runId,
						duplicateSearchGroupId: groupId
					});
				}
			}
			if (this._isClosedFieldsConfirmed) {
				uri.setQueryParam('closedFieldsConfirmed', 'Y');
			}
			return uri.toString();
		}
		#getDefaultMergerUrl() {
			const lowerEntityTypeName = BX.CrmEntityType.resolveName(this._entityTypeId).toLowerCase();
			return `/crm/${lowerEntityTypeName}/merge/`;
		}
		complete() {
			this.release();
			BX.onCustomEvent(window, "BX.Crm.BatchMergeManager:onComplete", [this]);
			this.reloadItemsList();
		}
		release(keepMergerListeners = false) {
			if (!keepMergerListeners) {
				if (this._externalEventHandler) {
					BX.removeCustomEvent(window, "onLocalStorageSet", this._externalEventHandler);
					this._externalEventHandler = null;
				}
				if (this._mergerCloseHandler) {
					BX.removeCustomEvent(window, "SidePanel.Slider:onCloseComplete", this._mergerCloseHandler);
					this._mergerCloseHandler = null;
				}
			}
			this._settings.onStaleMerge = null;
			if (this._settings.isDuplicateSearchGroupManager === true) {
				delete BatchMergeManager.items[this._id];
			}
		}
		onMergerClose(event) {
			const slider = event?.getSlider?.();
			if (!slider) {
				return;
			}
			const sliderUrl = new main_core.Uri(slider.getUrl());
			if (sliderUrl.getQueryParam('externalContextId') === this._contextId) {
				this.release();
			}
		}
		onDocumentUnload(e) {
			return e.returnValue = this.getMessage("windowCloseConfirm");
		}
		onExternalEvent(params) {
			let eventName = BX.prop.getString(params, "key", "");
			if (eventName !== "onCrmEntityMergeComplete") {
				return;
			}
			let value = BX.prop.getObject(params, "value", {});
			if (this._contextId !== BX.prop.getString(value, "context", "")) {
				return;
			}
			BX.removeCustomEvent(window, "onLocalStorageSet", this._externalEventHandler);
			this._externalEventHandler = null;
			this.displaySummary();
			window.setTimeout(this.complete.bind(this), 0);
		}
		static getItem(id) {
			return BX.prop.get(this.items, id, null);
		}
		static isDuplicateSearchRunning(runId) {
			return Object.values(this.items).some(manager => manager._settings?.extras?.duplicateSearch?.runId === runId && manager.isRunning());
		}
		static create(id, settings) {
			let self = new BatchMergeManager();
			self.initialize(id, settings);
			this.items[self.getId()] = self;
			return self;
		}
	}
	BatchMergeManager.messages = {};
	BatchMergeManager.items = {};

	exports.BatchMergeManager = BatchMergeManager;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.UI.Dialogs);
//# sourceMappingURL=manager.bundle.js.map

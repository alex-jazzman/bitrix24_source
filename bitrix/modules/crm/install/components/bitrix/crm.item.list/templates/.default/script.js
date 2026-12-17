/* eslint-disable */
(function (main_core, main_core_events, ui_dialogs_messagebox, ui_notification, crm_entityList_panel, crm_router, crm_settingsButtonExtender, crm_duplicateSearchOnboarding) {
	'use strict';

	/**
	 * Every load of the list (e.g. a reload of an entity detail tab) creates a new component instance,
	 * while global events (delete, export, entity changes) reach all of them.
	 * The registry keeps a single live instance per grid and releases the stale ones.
	 */
	class ItemListInstances {
		#byGridId = new Map();
		#lastByEntityTypeId = new Map();
		register(instance) {
			[...this.#byGridId.entries()].forEach(([gridId, registered]) => {
				if (gridId === instance.gridId || !registered.isGridInDocument()) {
					this.unregister(registered);
					registered.destroy();
				}
			});
			if (instance.gridId) {
				this.#byGridId.set(instance.gridId, instance);
			}
			this.#lastByEntityTypeId.set(instance.entityTypeId, instance);
		}
		unregister(instance) {
			if (instance.gridId && this.#byGridId.get(instance.gridId) === instance) {
				this.#byGridId.delete(instance.gridId);
			}
			if (this.#lastByEntityTypeId.get(instance.entityTypeId) === instance) {
				this.#lastByEntityTypeId.delete(instance.entityTypeId);
			}
		}
		isResponsibleForDelete(instance, data) {
			const gridId = data?.gridId;
			if (main_core.Type.isStringFilled(gridId)) {
				return gridId === instance.gridId && this.#byGridId.get(gridId) === instance;
			}

			// an event without a grid id is handled once, by the last list of this entity type
			const entityTypeId = main_core.Text.toInteger(data?.entityTypeId);
			return this.#lastByEntityTypeId.get(entityTypeId) === instance;
		}
	}

	const namespace = main_core.Reflection.namespace('BX.Crm');
	const instances = new ItemListInstances();
	class ItemListComponent {
		#isIframe = false;
		// is the list is embedded in another entity detail tab
		#isEmbedded = false;
		#settingsButtonExtenderParams;
		#duplicateSearchOnboardingConfig = null;
		#duplicateSearchOnboarding = null;
		#settingsButtonExtender = null;
		#unsubscribers = [];
		#isDestroyed = false;
		constructor(params) {
			this.exportPopups = {};
			if (main_core.Type.isPlainObject(params)) {
				this.entityTypeId = main_core.Text.toInteger(params.entityTypeId);
				this.exportComponentName = params.exportComponentName;
				this.exportSignedParameters = params.exportSignedParameters;
				this.entityTypeName = params.entityTypeName;
				this.categoryId = main_core.Text.toInteger(params.categoryId);
				this.analytics = main_core.Type.isPlainObject(params.analytics) ? params.analytics : {};
				if (main_core.Type.isString(params.gridId)) {
					this.gridId = params.gridId;
				}
				this.progressBarContainerId = String(params.progressBarContainerId);
				if (this.gridId && BX.Main.grid && BX.Main.gridManager) {
					this.grid = BX.Main.gridManager.getInstanceById(this.gridId);
					if (this.grid && params.backendUrl) {
						const onBeforeGridRequest = (gridData, requestParams) => {
							if (!gridData.parent || gridData.parent !== this.grid) {
								return;
							}
							const currentUrl = new main_core.Uri(requestParams.url);
							const backendUrl = new main_core.Uri(params.backendUrl);
							if (currentUrl.getPath() !== backendUrl.getPath()) {
								currentUrl.setPath(backendUrl.getPath());
								currentUrl.setQueryParams({
									...currentUrl.getQueryParams(),
									...backendUrl.getQueryParams()
								});
							}

							// the grid reads the url back from the request params it passed here
							// eslint-disable-next-line no-param-reassign
							requestParams.url = currentUrl.toString();
						};
						main_core.addCustomEvent(window, 'Grid::beforeRequest', onBeforeGridRequest);
						this.#unsubscribers.push(() => main_core.removeCustomEvent(window, 'Grid::beforeRequest', onBeforeGridRequest));
					}
				}
				if (main_core.Type.isElementNode(params.errorTextContainer)) {
					this.errorTextContainer = params.errorTextContainer;
				}
				if (main_core.Type.isBoolean(params.isIframe)) {
					this.#isIframe = params.isIframe;
				}
				if (main_core.Type.isBoolean(params.isEmbedded)) {
					this.#isEmbedded = params.isEmbedded;
				}
				if (main_core.Type.isPlainObject(params.settingsButtonExtenderParams)) {
					this.#settingsButtonExtenderParams = params.settingsButtonExtenderParams;
				}
				if (main_core.Type.isPlainObject(params.duplicateSearchOnboarding)) {
					this.#duplicateSearchOnboardingConfig = params.duplicateSearchOnboarding;
				}
				this.isLinkWithProductsEnabled = params.isLinkWithProductsEnabled === true;
			}
			this.reloadGridTimeoutId = 0;
		}
		init() {
			// releases the previous instance of the same grid, so it stops reacting to global events
			instances.register(this);
			this.#configureDuplicateSearchOnboarding();
			this.bindEvents();
			this.#initSettingsButtonExtender();
			this.#initGridPanel();
		}
		destroy() {
			if (this.#isDestroyed) {
				return;
			}
			this.#isDestroyed = true;
			this.#settingsButtonExtender?.destroy();
			this.#settingsButtonExtender = null;
			if (this.gridId) {
				crm_entityList_panel.dispose(this.gridId);
			}
			if (this.#duplicateSearchOnboarding && this.gridId) {
				this.#duplicateSearchOnboarding.disposeGrid(this.gridId);
				this.#duplicateSearchOnboarding = null;
			}
			this.#unsubscribers.forEach(unsubscribe => unsubscribe());
			this.#unsubscribers = [];
			if (this.reloadGridTimeoutId > 0) {
				clearTimeout(this.reloadGridTimeoutId);
				this.reloadGridTimeoutId = 0;
			}
			instances.unregister(this);
		}
		isGridInDocument() {
			// the grid container has the grid id, see main.ui.grid template
			return main_core.Type.isStringFilled(this.gridId) && main_core.Type.isElementNode(document.getElementById(this.gridId));
		}
		#subscribe(eventName, handler) {
			main_core_events.EventEmitter.subscribe(eventName, handler);
			this.#unsubscribers.push(() => main_core_events.EventEmitter.unsubscribe(eventName, handler));
		}
		bindEvents() {
			this.#subscribe('BX.Crm.ItemListComponent:onClickDelete', this.handleItemDelete.bind(this));
			this.#subscribe('BX.Crm.ItemListComponent:onStartExportCsv', event => {
				this.handleStartExport(event, 'csv');
			});
			this.#subscribe('BX.Crm.ItemListComponent:onStartExportExcel', event => {
				this.handleStartExport(event, 'excel');
			});
			const toolbarComponent = this.#getToolbarComponent();
			if (toolbarComponent) {
				// the toolbar has no public unsubscribe for these events, so a destroyed instance just ignores them
				toolbarComponent.subscribeTypeUpdatedEvent(() => {
					if (this.#isDestroyed) {
						return;
					}
					const newUrl = crm_router.Router.Instance.getItemListUrl(this.entityTypeId, this.categoryId);
					if (newUrl) {
						window.location.href = newUrl;
						return;
					}
					window.location.reload();
				});
				if (this.grid) {
					toolbarComponent.subscribeCategoriesUpdatedEvent(() => {
						this.reloadGridAfterTimeout();
					});
				}
			}
			this.#subscribe('Crm.EntityConverter.Converted', event => {
				const parameters = event.data;
				if (!main_core.Type.isArray(parameters) || !parameters[1]) {
					return;
				}
				const eventData = parameters[1];
				if (!this.entityTypeName || !eventData.entityTypeName) {
					return;
				}
				this.reloadGridAfterTimeout();
			});
			const unsubscribeFromEntityEvents = BX.Crm.EntityEvent.subscribeToEntityType(this.entityTypeId, () => this.reloadGridAfterTimeout());
			if (main_core.Type.isFunction(unsubscribeFromEntityEvents)) {
				this.#unsubscribers.push(unsubscribeFromEntityEvents);
			}
			const addItemButton = document.querySelector(`[data-role="add-new-item-button-${this.gridId}"]`);
			if (addItemButton) {
				const detailUrl = addItemButton.href;
				// the click is handled below, the link must not navigate
				// eslint-disable-next-line no-script-url
				addItemButton.href = 'javascript: void(0);';
				const onAddItemButtonClick = event => {
					event.preventDefault();
					event.stopPropagation();
					main_core_events.EventEmitter.emit('BX.Crm.ItemListComponent:onAddNewItemButtonClick', {
						detailUrl,
						entityTypeId: this.entityTypeId
					});
				};
				main_core.Event.bind(addItemButton, 'click', onAddItemButtonClick);
				this.#unsubscribers.push(() => {
					main_core.Event.unbind(addItemButton, 'click', onAddItemButtonClick);
					// the button may outlive this instance, so the next instance should get the original url
					addItemButton.href = detailUrl;
				});
			}
		}
		#getToolbarComponent() {
			const component = main_core.Reflection.getClass('BX.Crm.ToolbarComponent');
			return component ? component.Instance : null;
		}
		#initSettingsButtonExtender() {
			if (this.#isIframe || this.#isEmbedded || !this.#settingsButtonExtenderParams) {
				return;
			}
			const toolbar = this.#getToolbarComponent();
			if (!toolbar) {
				console.error('BX.Crm.ToolbarComponent not found');
				return;
			}
			const settingsButton = toolbar.getSettingsButton();
			const settingsMenu = settingsButton?.getMenuWindow();
			if (settingsMenu) {
				this.#settingsButtonExtenderParams.grid = this.grid;
				this.#settingsButtonExtenderParams.rootMenu = settingsMenu;
				this.#settingsButtonExtenderParams.onboardingTarget = settingsButton?.getContainer() ?? null;

				/** @see BX.Crm.SettingsButtonExtender */
				this.#settingsButtonExtender = new crm_settingsButtonExtender.SettingsButtonExtender(this.#settingsButtonExtenderParams);
			}
		}
		#configureDuplicateSearchOnboarding() {
			if (!this.gridId || !this.#duplicateSearchOnboardingConfig) {
				return;
			}
			crm_settingsButtonExtender.SettingsButtonExtender.destroyInstance(this.gridId);
			this.#duplicateSearchOnboarding = crm_duplicateSearchOnboarding.DuplicateSearchOnboarding.getInstance();
			this.#duplicateSearchOnboarding.configure(this.gridId, this.#duplicateSearchOnboardingConfig);
		}
		#initGridPanel() {
			crm_entityList_panel.init({
				gridId: this.gridId,
				progressBarContainerId: this.progressBarContainerId,
				entityTypeId: this.entityTypeId
			});
		}
		reloadGridAfterTimeout() {
			if (!this.grid || this.#isDestroyed) {
				return;
			}
			if (this.reloadGridTimeoutId > 0) {
				clearTimeout(this.reloadGridTimeoutId);
				this.reloadGridTimeoutId = 0;
			}
			this.reloadGridTimeoutId = setTimeout(() => {
				if (BX.CrmEntityType.isDynamicTypeByTypeId(this.entityTypeId)) {
					const currentPage = this.grid.getCurrentPage();
					this.grid.reloadTable('POST', {
						page: currentPage
					}, () => {
						if (!this.#isDestroyed && currentPage > 1 && this.grid.getCurrentPage() === currentPage && this.grid.getRows().getCountDisplayed() === 0) {
							this.grid.reload();
						}
					});
					return;
				}
				this.grid.reload();
			}, 1000);
		}
		showErrors(errors) {
			let text = '';
			errors.forEach(message => {
				text = `${text + message} `;
			});
			if (main_core.Type.isElementNode(this.errorTextContainer)) {
				this.errorTextContainer.innerText = text;
				main_core.Dom.style(this.errorTextContainer.parentElement, 'display', 'block');
			} else {
				console.error(text);
			}
		}
		hideErrors() {
			if (main_core.Type.isElementNode(this.errorTextContainer)) {
				this.errorTextContainer.innerText = '';
				main_core.Dom.style(this.errorTextContainer.parentElement, 'display', 'none');
			}
		}
		showErrorsFromResponse({
			errors
		}) {
			const messages = [];
			errors.forEach(({
				message
			}) => messages.push(message));
			this.showErrors(messages);
		}

		// region EventHandlers
		handleItemDelete(event) {
			if (this.#isDestroyed || !instances.isResponsibleForDelete(this, event.data)) {
				return;
			}
			const entityTypeId = main_core.Text.toInteger(event.data.entityTypeId);
			const id = main_core.Text.toInteger(event.data.id);
			if (!entityTypeId) {
				this.showErrors([main_core.Loc.getMessage('CRM_TYPE_TYPE_NOT_FOUND')]);
				return;
			}
			if (!id) {
				this.showErrors([main_core.Loc.getMessage('CRM_TYPE_ITEM_NOT_FOUND')]);
				return;
			}
			ui_dialogs_messagebox.MessageBox.show({
				title: main_core.Loc.getMessage('CRM_TYPE_ITEM_DELETE_CONFIRMATION_TITLE'),
				message: main_core.Loc.getMessage('CRM_TYPE_ITEM_DELETE_CONFIRMATION_MESSAGE'),
				modal: true,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_CANCEL,
				onYes: messageBox => {
					main_core.ajax.runAction('crm.controller.item.delete', {
						data: {
							entityTypeId,
							id,
							analytics: this.analytics
						}
					}).then(() => {
						BX.UI.Notification.Center.notify({
							content: main_core.Loc.getMessage('CRM_TYPE_ITEM_DELETE_NOTIFICATION')
						});
						this.reloadGridAfterTimeout();
					}).catch(this.showErrorsFromResponse.bind(this));
					messageBox.close();
				}
			});
		}
		handleStartExport(event, exportType) {
			this.getExportPopup(exportType).then(process => process.showDialog()).catch(error => console.error(error));
		}
		// endregion

		getExportPopup(exportType) {
			if (this.exportPopups[exportType]) {
				return Promise.resolve(this.exportPopups[exportType]);
			}
			return main_core.Runtime.loadExtension('ui.stepprocessing').then(exports$1 => {
				const optionsFields = {};
				if (this.isLinkWithProductsEnabled) {
					optionsFields.EXPORT_PRODUCT_FIELDS = {
						name: 'EXPORT_PRODUCT_FIELDS',
						type: 'checkbox',
						title: main_core.Loc.getMessage('CRM_ITEM_EXPORT_OPTION_EXPORT_PRODUCT_FIELDS'),
						value: 'N'
					};
				}
				const exportParams = {
					SITE_ID: main_core.Loc.getMessage('SITE_ID'),
					entityTypeId: this.entityTypeId,
					categoryId: this.categoryId,
					EXPORT_TYPE: exportType,
					COMPONENT_NAME: this.exportComponentName
				};
				if (this.exportSignedParameters) {
					exportParams.signedParameters = this.exportSignedParameters;
				}
				this.exportPopups[exportType] = exports$1.ProcessManager.create({
					id: `crm.item.list.export.${exportType}`,
					controller: 'bitrix:crm.api.itemExport',
					queue: [{
						action: 'dispatcher'
					}],
					params: exportParams,
					optionsFields,
					messages: {
						DialogTitle: main_core.Loc.getMessage(`CRM_ITEM_EXPORT_${exportType.toUpperCase()}_TITLE`),
						DialogSummary: main_core.Loc.getMessage(`CRM_ITEM_EXPORT_${exportType.toUpperCase()}_SUMMARY`)
					},
					dialogMaxWidth: '650'
				});
				this.exportPopups[exportType].setHandler(BX.UI.StepProcessing.ProcessCallback.StepCompleted, (formatInner => {
					return () => {
						delete this.exportPopups[formatInner];
					};
				})(exportType));
				this.exportPopups[exportType].setHandler(BX.UI.StepProcessing.ProcessCallback.RequestStart,
				// the process calls the handler with itself as this
				function (actionData) {
					// eslint-disable-next-line no-invalid-this
					const initialOptions = this.getDialog().getOptionFieldValues();
					Object.keys(initialOptions).forEach(name => {
						if (!(initialOptions[name] instanceof File)) {
							actionData.append(`INITIAL_OPTIONS[${name}]`, initialOptions[name]);
						}
					});
				});
				return this.exportPopups[exportType];
			});
		}
	}
	namespace.ItemListComponent = ItemListComponent;

})(BX, BX.Event, BX.UI.Dialogs, BX.UI.Notification, BX.Crm.EntityList.Panel, BX.Crm, BX.Crm, BX.Crm);
//# sourceMappingURL=script.js.map

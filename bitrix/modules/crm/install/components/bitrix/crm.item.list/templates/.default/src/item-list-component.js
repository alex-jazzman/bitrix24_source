import {
	addCustomEvent,
	ajax as Ajax,
	Dom,
	Event,
	Loc,
	Reflection,
	removeCustomEvent,
	Runtime,
	Text,
	Type,
	Uri,
} from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import 'ui.notification';

import { dispose as disposeGridPanel, init as initGridPanel } from 'crm.entity-list.panel';
import { Router } from 'crm.router';
import { SettingsButtonExtender, type SettingsButtonExtenderParams } from 'crm.settings-button-extender';
import {
	DuplicateSearchOnboarding,
	type OnboardingConfig,
} from 'crm.duplicate-search-onboarding';

import { ItemListInstances } from './item-list-instances';

const namespace = Reflection.namespace('BX.Crm');
const instances = new ItemListInstances();

class ItemListComponent
{
	entityTypeId: number;
	categoryId: number;
	gridId: string;
	progressBarContainerId: string;
	grid: BX.Main.grid;
	errorTextContainer: Element;
	entityTypeName: string;
	reloadGridTimeoutId: number;
	exportPopups: Object;
	exportComponentName: string;
	exportSignedParameters: ?string;
	#isIframe: boolean = false;
	// is the list is embedded in another entity detail tab
	#isEmbedded: boolean = false;
	#settingsButtonExtenderParams: ?SettingsButtonExtenderParams;
	#duplicateSearchOnboardingConfig: ?OnboardingConfig = null;
	#duplicateSearchOnboarding: ?DuplicateSearchOnboarding = null;
	#settingsButtonExtender: ?SettingsButtonExtender = null;
	analytics: ?Object;
	#unsubscribers: Array<() => void> = [];
	#isDestroyed: boolean = false;

	constructor(params): void
	{
		this.exportPopups = {};
		if (Type.isPlainObject(params))
		{
			this.entityTypeId = Text.toInteger(params.entityTypeId);
			this.exportComponentName = params.exportComponentName;
			this.exportSignedParameters = params.exportSignedParameters;
			this.entityTypeName = params.entityTypeName;
			this.categoryId = Text.toInteger(params.categoryId);
			this.analytics = Type.isPlainObject(params.analytics) ? params.analytics : {};

			if (Type.isString(params.gridId))
			{
				this.gridId = params.gridId;
			}
			this.progressBarContainerId = String(params.progressBarContainerId);

			if (this.gridId && BX.Main.grid && BX.Main.gridManager)
			{
				this.grid = BX.Main.gridManager.getInstanceById(this.gridId);
				if (this.grid && params.backendUrl)
				{
					const onBeforeGridRequest = (gridData, requestParams) => {
						if (!gridData.parent || gridData.parent !== this.grid)
						{
							return;
						}

						const currentUrl = new Uri(requestParams.url);
						const backendUrl = new Uri(params.backendUrl);

						if (currentUrl.getPath() !== backendUrl.getPath())
						{
							currentUrl.setPath(backendUrl.getPath());
							currentUrl.setQueryParams({ ...currentUrl.getQueryParams(), ...backendUrl.getQueryParams() });
						}

						// the grid reads the url back from the request params it passed here
						// eslint-disable-next-line no-param-reassign
						requestParams.url = currentUrl.toString();
					};
					addCustomEvent(window, 'Grid::beforeRequest', onBeforeGridRequest);
					this.#unsubscribers.push(() => removeCustomEvent(window, 'Grid::beforeRequest', onBeforeGridRequest));
				}
			}

			if (Type.isElementNode(params.errorTextContainer))
			{
				this.errorTextContainer = params.errorTextContainer;
			}

			if (Type.isBoolean(params.isIframe))
			{
				this.#isIframe = params.isIframe;
			}

			if (Type.isBoolean(params.isEmbedded))
			{
				this.#isEmbedded = params.isEmbedded;
			}

			if (Type.isPlainObject(params.settingsButtonExtenderParams))
			{
				this.#settingsButtonExtenderParams = params.settingsButtonExtenderParams;
			}
			if (Type.isPlainObject(params.duplicateSearchOnboarding))
			{
				this.#duplicateSearchOnboardingConfig = params.duplicateSearchOnboarding;
			}
			this.isLinkWithProductsEnabled = params.isLinkWithProductsEnabled === true;
		}

		this.reloadGridTimeoutId = 0;
	}

	init(): void
	{
		// releases the previous instance of the same grid, so it stops reacting to global events
		instances.register(this);
		this.#configureDuplicateSearchOnboarding();

		this.bindEvents();

		this.#initSettingsButtonExtender();
		this.#initGridPanel();
	}

	destroy(): void
	{
		if (this.#isDestroyed)
		{
			return;
		}
		this.#isDestroyed = true;
		this.#settingsButtonExtender?.destroy();
		this.#settingsButtonExtender = null;
		if (this.gridId)
		{
			disposeGridPanel(this.gridId);
		}
		if (this.#duplicateSearchOnboarding && this.gridId)
		{
			this.#duplicateSearchOnboarding.disposeGrid(this.gridId);
			this.#duplicateSearchOnboarding = null;
		}

		this.#unsubscribers.forEach((unsubscribe) => unsubscribe());
		this.#unsubscribers = [];

		if (this.reloadGridTimeoutId > 0)
		{
			clearTimeout(this.reloadGridTimeoutId);
			this.reloadGridTimeoutId = 0;
		}

		instances.unregister(this);
	}

	isGridInDocument(): boolean
	{
		// the grid container has the grid id, see main.ui.grid template
		return Type.isStringFilled(this.gridId) && Type.isElementNode(document.getElementById(this.gridId));
	}

	#subscribe(eventName: string, handler: (event: BaseEvent) => void): void
	{
		EventEmitter.subscribe(eventName, handler);
		this.#unsubscribers.push(() => EventEmitter.unsubscribe(eventName, handler));
	}

	bindEvents(): void
	{
		this.#subscribe('BX.Crm.ItemListComponent:onClickDelete', this.handleItemDelete.bind(this));

		this.#subscribe('BX.Crm.ItemListComponent:onStartExportCsv', (event) => {
			this.handleStartExport(event, 'csv');
		});
		this.#subscribe('BX.Crm.ItemListComponent:onStartExportExcel', (event) => {
			this.handleStartExport(event, 'excel');
		});

		const toolbarComponent = this.#getToolbarComponent();

		if (toolbarComponent)
		{
			// the toolbar has no public unsubscribe for these events, so a destroyed instance just ignores them
			toolbarComponent.subscribeTypeUpdatedEvent(() => {
				if (this.#isDestroyed)
				{
					return;
				}

				const newUrl = Router.Instance.getItemListUrl(this.entityTypeId, this.categoryId);
				if (newUrl)
				{
					window.location.href = newUrl;

					return;
				}

				window.location.reload();
			});
			if (this.grid)
			{
				toolbarComponent.subscribeCategoriesUpdatedEvent(() => {
					this.reloadGridAfterTimeout();
				});
			}
		}

		this.#subscribe('Crm.EntityConverter.Converted', (event) => {
			const parameters = event.data;
			if (!Type.isArray(parameters) || !parameters[1])
			{
				return;
			}
			const eventData = parameters[1];
			if (!this.entityTypeName || !eventData.entityTypeName)
			{
				return;
			}

			this.reloadGridAfterTimeout();
		});

		const unsubscribeFromEntityEvents = BX.Crm.EntityEvent.subscribeToEntityType(
			this.entityTypeId,
			() => this.reloadGridAfterTimeout(),
		);
		if (Type.isFunction(unsubscribeFromEntityEvents))
		{
			this.#unsubscribers.push(unsubscribeFromEntityEvents);
		}

		const addItemButton = document.querySelector(`[data-role="add-new-item-button-${this.gridId}"]`);
		if (addItemButton)
		{
			const detailUrl = addItemButton.href;
			// the click is handled below, the link must not navigate
			// eslint-disable-next-line no-script-url
			addItemButton.href = 'javascript: void(0);';
			const onAddItemButtonClick = (event) => {
				event.preventDefault();
				event.stopPropagation();

				EventEmitter.emit('BX.Crm.ItemListComponent:onAddNewItemButtonClick', {
					detailUrl,
					entityTypeId: this.entityTypeId,
				});
			};
			Event.bind(addItemButton, 'click', onAddItemButtonClick);
			this.#unsubscribers.push(() => {
				Event.unbind(addItemButton, 'click', onAddItemButtonClick);
				// the button may outlive this instance, so the next instance should get the original url
				addItemButton.href = detailUrl;
			});
		}
	}

	#getToolbarComponent(): ?BX.Crm.ToolbarComponent
	{
		const component = Reflection.getClass('BX.Crm.ToolbarComponent');

		return component ? component.Instance : null;
	}

	#initSettingsButtonExtender(): void
	{
		if (this.#isIframe || this.#isEmbedded || !this.#settingsButtonExtenderParams)
		{
			return;
		}

		const toolbar = this.#getToolbarComponent();
		if (!toolbar)
		{
			console.error('BX.Crm.ToolbarComponent not found');

			return;
		}

		const settingsButton = toolbar.getSettingsButton();
		const settingsMenu = settingsButton?.getMenuWindow();
		if (settingsMenu)
		{
			this.#settingsButtonExtenderParams.grid = this.grid;
			this.#settingsButtonExtenderParams.rootMenu = settingsMenu;
			this.#settingsButtonExtenderParams.onboardingTarget = settingsButton?.getContainer() ?? null;

			/** @see BX.Crm.SettingsButtonExtender */
			this.#settingsButtonExtender = new SettingsButtonExtender(this.#settingsButtonExtenderParams);
		}
	}

	#configureDuplicateSearchOnboarding(): void
	{
		if (!this.gridId || !this.#duplicateSearchOnboardingConfig)
		{
			return;
		}

		SettingsButtonExtender.destroyInstance(this.gridId);
		this.#duplicateSearchOnboarding = DuplicateSearchOnboarding.getInstance();
		this.#duplicateSearchOnboarding.configure(this.gridId, this.#duplicateSearchOnboardingConfig);
	}

	#initGridPanel(): void
	{
		initGridPanel({
			gridId: this.gridId,
			progressBarContainerId: this.progressBarContainerId,
			entityTypeId: this.entityTypeId,
		});
	}

	reloadGridAfterTimeout()
	{
		if (!this.grid || this.#isDestroyed)
		{
			return;
		}

		if (this.reloadGridTimeoutId > 0)
		{
			clearTimeout(this.reloadGridTimeoutId);
			this.reloadGridTimeoutId = 0;
		}

		this.reloadGridTimeoutId = setTimeout(() => {
			if (BX.CrmEntityType.isDynamicTypeByTypeId(this.entityTypeId))
			{
				const currentPage = this.grid.getCurrentPage();
				this.grid.reloadTable('POST', { page: currentPage }, () => {
					if (
						!this.#isDestroyed
						&& currentPage > 1
						&& this.grid.getCurrentPage() === currentPage
						&& this.grid.getRows().getCountDisplayed() === 0
					)
					{
						this.grid.reload();
					}
				});

				return;
			}

			this.grid.reload();
		}, 1000);
	}

	showErrors(errors: []): void
	{
		let text = '';
		errors.forEach((message) => {
			text = `${text + message} `;
		});

		if (Type.isElementNode(this.errorTextContainer))
		{
			this.errorTextContainer.innerText = text;
			Dom.style(this.errorTextContainer.parentElement, 'display', 'block');
		}
		else
		{
			console.error(text);
		}
	}

	hideErrors(): void
	{
		if (Type.isElementNode(this.errorTextContainer))
		{
			this.errorTextContainer.innerText = '';
			Dom.style(this.errorTextContainer.parentElement, 'display', 'none');
		}
	}

	showErrorsFromResponse({ errors }): void
	{
		const messages = [];
		errors.forEach(({ message }) => messages.push(message));
		this.showErrors(messages);
	}

	// region EventHandlers
	handleItemDelete(event: BaseEvent): void
	{
		if (this.#isDestroyed || !instances.isResponsibleForDelete(this, event.data))
		{
			return;
		}

		const entityTypeId = Text.toInteger(event.data.entityTypeId);
		const id = Text.toInteger(event.data.id);

		if (!entityTypeId)
		{
			this.showErrors([Loc.getMessage('CRM_TYPE_TYPE_NOT_FOUND')]);

			return;
		}

		if (!id)
		{
			this.showErrors([Loc.getMessage('CRM_TYPE_ITEM_NOT_FOUND')]);

			return;
		}

		MessageBox.show({
			title: Loc.getMessage('CRM_TYPE_ITEM_DELETE_CONFIRMATION_TITLE'),
			message: Loc.getMessage('CRM_TYPE_ITEM_DELETE_CONFIRMATION_MESSAGE'),
			modal: true,
			buttons: MessageBoxButtons.YES_CANCEL,
			onYes: (messageBox) => {
				Ajax.runAction(
					'crm.controller.item.delete',
					{
						data:
							{
								entityTypeId,
								id,
								analytics: this.analytics,
							},
					},
				).then(() => {
					BX.UI.Notification.Center.notify({
						content: Loc.getMessage('CRM_TYPE_ITEM_DELETE_NOTIFICATION'),
					});

					this.reloadGridAfterTimeout();
				}).catch(this.showErrorsFromResponse.bind(this));

				messageBox.close();
			},
		});
	}

	handleStartExport(event: BaseEvent, exportType: string): void
	{
		this.getExportPopup(exportType)
			.then((process) => process.showDialog())
			.catch((error) => console.error(error))
		;
	}
	// endregion

	getExportPopup(exportType: string): Promise
	{
		if (this.exportPopups[exportType])
		{
			return Promise.resolve(this.exportPopups[exportType]);
		}

		return Runtime.loadExtension('ui.stepprocessing').then((exports) => {
			const optionsFields = {};
			if (this.isLinkWithProductsEnabled)
			{
				optionsFields.EXPORT_PRODUCT_FIELDS = {
					name: 'EXPORT_PRODUCT_FIELDS',
					type: 'checkbox',
					title: Loc.getMessage('CRM_ITEM_EXPORT_OPTION_EXPORT_PRODUCT_FIELDS'),
					value: 'N',
				};
			}

			const exportParams = {
				SITE_ID: Loc.getMessage('SITE_ID'),
				entityTypeId: this.entityTypeId,
				categoryId: this.categoryId,
				EXPORT_TYPE: exportType,
				COMPONENT_NAME: this.exportComponentName,
			};
			if (this.exportSignedParameters)
			{
				exportParams.signedParameters = this.exportSignedParameters;
			}

			this.exportPopups[exportType] = exports.ProcessManager.create({
				id: `crm.item.list.export.${exportType}`,
				controller: 'bitrix:crm.api.itemExport',
				queue: [{ action: 'dispatcher' }],
				params: exportParams,
				optionsFields,
				messages: {
					DialogTitle: Loc.getMessage(`CRM_ITEM_EXPORT_${exportType.toUpperCase()}_TITLE`),
					DialogSummary: Loc.getMessage(`CRM_ITEM_EXPORT_${exportType.toUpperCase()}_SUMMARY`),
				},
				dialogMaxWidth: '650',
			});
			this.exportPopups[exportType].setHandler(BX.UI.StepProcessing.ProcessCallback.StepCompleted, ((formatInner) => {
				return () => {
					delete this.exportPopups[formatInner];
				};
			})(exportType));
			this.exportPopups[exportType].setHandler(
				BX.UI.StepProcessing.ProcessCallback.RequestStart,
				// the process calls the handler with itself as this
				function(actionData)
				{
					// eslint-disable-next-line no-invalid-this
					const initialOptions = this.getDialog().getOptionFieldValues();
					Object.keys(initialOptions).forEach((name) => {
						if (!(initialOptions[name] instanceof File))
						{
							actionData.append(`INITIAL_OPTIONS[${name}]`, initialOptions[name]);
						}
					});
				},
			);

			return this.exportPopups[exportType];
		});
	}
}

namespace.ItemListComponent = ItemListComponent;

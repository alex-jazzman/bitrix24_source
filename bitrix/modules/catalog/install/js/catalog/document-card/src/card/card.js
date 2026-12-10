import { BaseCard } from 'catalog.entity-card';
import { announceError, announceOperationResult, withDialogDefaults, withMenuDefaults } from 'catalog.store-a11y';
import { AnalyticsContextList, EnableWizardOpener } from 'catalog.store-enable-wizard';
import { Dom, Event, Loc, Reflection, Tag, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { MenuManager, Popup } from 'main.popup';
import { Button } from 'ui.buttons';
import { Dialog } from 'ui.entity-selector';
import { Label, LabelOptions, LabelSize } from 'ui.label';
import StoreDocumentFieldConfigurationManager from '../configurator/store-document-field-configurator-manager';
import ControllersFactory from '../controllers-factory';
import FieldsFactory from '../editor-fields/fields-factory';
import ModelFactory from '../model/model-factory';
import ProductListController from '../product-list/controller';

const CREATED_DOCUMENT_MAX_AGE = 60_000;
const PENDING_ACTION_MAX_AGE = 60 * 1000;
const RELOADING_ACTIONS = new Set(['CONDUCT', 'CANCEL_CONDUCT']);

class DocumentCard extends BaseCard
{
	static #instance;

	static #fieldFactory;
	static #modelFactory;
	static #controllersFactory;

	constructor(id, settings)
	{
		super(id, settings);
		this.documentType = settings.documentType;
		this.isDocumentConducted = settings.documentStatus === 'Y';
		this.componentName = settings.componentName;
		this.signedParameters = settings.signedParameters;
		this.isConductLocked = settings.isConductLocked;
		this.masterSliderUrl = settings.masterSliderUrl;
		this.isInventoryManagementDisabled = settings.isInventoryManagementDisabled;
		this.inventoryManagementFeatureCode = settings.inventoryManagementFeatureCode;
		this.editorName = settings.includeCrmEntityEditor ? 'BX.Crm.EntityEditor' : 'BX.UI.EntityEditor';
		this.inventoryManagementSource = settings.inventoryManagementSource;
		this.lockedCancellation = settings.lockedCancellation || false;
		this.activeTabId = 'main';
		this.insidePageTitleConfig = settings.insidePageTitleConfig || {};
		this.pageTitle = Type.isStringFilled(settings.pageTitle) ? settings.pageTitle : '';

		this.isTabAnalyticsSent = false;

		if (Type.isPlainObject(this.insidePageTitleConfig))
		{
			this.appendInsidePageTitle(this.insidePageTitleConfig);
		}

		this.setSliderText();
		this.addCopyLinkPopup();
		this.subscribeToEvents();

		if (settings.documentTypeSelector)
		{
			this.initDocumentTypeSelector();
		}

		DocumentCard.#instance = this;

		// setting this to true so that we can decide
		// whether to close the slider or not on the fly on backend (closeOnSave=Y)
		BX.UI.SidePanel.Wrapper.setParam('closeAfterSave', true);
		this.showNotificationOnClose = false;
	}

	static getInstance()
	{
		return DocumentCard.#instance;
	}

	appendInsidePageTitle(config: Object): void
	{
		const toolbar = BX.UI?.ToolbarManager?.getDefaultToolbar();
		const titleContainer = toolbar?.titleContainer.querySelector('.ui-toolbar-title-item-box');

		if (!titleContainer)
		{
			return;
		}

		let editButton = null;
		let pageLink = null;
		if (config.enableEditTitle)
		{
			editButton = DocumentCard.makeKeyboardButton(
				Tag.render`<span id="pagetitle_edit" class="pagetitle-edit-button"></span>`,
				Loc.getMessage('CATALOG_DOCUMENT_CARD_EDIT_TITLE_ARIA'),
			);
		}
		if (config.enablePageLink)
		{
			pageLink = DocumentCard.makeKeyboardButton(
				Tag.render`<span id="${this.settings.copyLinkButtonId}" class="page-link-btn"></span>`,
				Loc.getMessage('CATALOG_DOCUMENT_CARD_COPY_LINK_ARIA'),
			);
		}
		if (editButton || pageLink)
		{
			const buttonContainer = Tag.render`
				<span id="pagetitle_btn_wrapper" class="pagetitile-button-container"></span>
			`;
			if (editButton)
			{
				Dom.append(editButton, buttonContainer);
			}
			if (pageLink)
			{
				Dom.append(pageLink, buttonContainer);
			}
			Dom.append(buttonContainer, titleContainer);
		}

		if (config.enableStatusLabel)
		{
			const labelOptions: LabelOptions = {
				text: config.statusLabel.text,
				color: config.statusLabel.color,
				size: LabelSize.LG,
				link: '',
				fill: true,
				customClass: 'document-status-label',
			};

			const label = new Label(labelOptions);

			Dom.append(label.render(), titleContainer);
		}
	}

	/**
	 * The CRM entity editor puts the caption of the document into the page title, and the caption of a new
	 * document is empty. The page title also names the slider of the card, so the title given by the server is kept.
	 */
	static restorePageTitle(pageTitle: string): void
	{
		if (Type.isStringFilled(pageTitle) && document.title.trim() === '')
		{
			document.title = pageTitle;
		}
	}

	/**
	 * The title icons are spans handled by click (the edit button by ui.entity-editor): they get a button role,
	 * a name and activation by Enter and Space.
	 */
	static makeKeyboardButton(node: HTMLElement, accessibleName: string): HTMLElement
	{
		Dom.attr(node, {
			role: 'button',
			tabindex: 0,
			'aria-label': accessibleName,
		});
		Dom.addClass(node, 'catalog-store-a11y-focusable');
		Event.bind(node, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ')
			{
				event.preventDefault();
				node.click();
			}
		});

		return node;
	}

	initDocumentTypeSelector()
	{
		const documentTypeSelector = this.settings.documentTypeSelector;
		const documentTypeSelectorTypes = this.settings.documentTypeSelectorTypes;
		if (!documentTypeSelector || !documentTypeSelectorTypes)
		{
			return;
		}

		const menuItems = [];
		documentTypeSelectorTypes.forEach((type) => {
			menuItems.push({
				text: Loc.getMessage(`DOC_TYPE_SHORT_${type}`),
				onclick: (e) => {
					const slider = BX.SidePanel.Instance.getTopSlider();
					if (slider)
					{
						slider.url = BX.Uri.addParam(slider.getUrl(), { DOCUMENT_TYPE: type });
						slider.url = BX.Uri.removeParam(slider.url, ['firstTime', 'focusedTab']);

						if (this.activeTabId !== 'main')
						{
							slider.url = BX.Uri.addParam(slider.getUrl(), { focusedTab: this.activeTabId });
						}

						if (type === 'A' || type === 'S')
						{
							slider.requestMethod = 'post';
							slider.requestParams = {
								preloadedFields: {
									DOCUMENT_FIELDS: this.getDocumentFieldsForTypeSwitching(),
									PRODUCTS: this.getProductsForTypeSwitching(),
								},
							};
						}

						slider.setFrameSrc();
					}
				},
			});
		});
		Dom.attr(documentTypeSelector, {
			role: 'button',
			tabindex: 0,
			'aria-haspopup': 'menu',
			'aria-expanded': 'false',
		});
		const popupMenu = MenuManager.create(withMenuDefaults({
			id: 'document-type-selector',
			bindElement: documentTypeSelector,
			items: menuItems,
			focusTrap: { initialFocus: 'container' },
			events: {
				onShow: () => Dom.attr(documentTypeSelector, 'aria-expanded', 'true'),
				onClose: () => Dom.attr(documentTypeSelector, 'aria-expanded', 'false'),
			},
		}, Loc.getMessage('CATALOG_DOCUMENT_CARD_TYPE_MENU_ARIA')));

		documentTypeSelector.addEventListener('click', (e) => {
			e.preventDefault();
			popupMenu.show();
		});
		Event.bind(documentTypeSelector, 'keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown')
			{
				e.preventDefault();
				popupMenu.show();
			}
		});
	}

	getDocumentFieldsForTypeSwitching()
	{
		const documentFields = {};
		const editor = this.getEditorInstance();
		if (!editor)
		{
			return documentFields;
		}

		const form = editor.getFormElement();
		const formData = new FormData(form);
		const formProps = Object.fromEntries(formData);

		const fieldsToTransfer = ['TITLE', 'CURRENCY', 'TOTAL'];
		fieldsToTransfer.forEach((field) => {
			documentFields[field] = formProps[field] ?? '';
		});

		return documentFields;
	}

	getProductsForTypeSwitching()
	{
		const products = [];
		if (!Reflection.getClass('BX.Catalog.Store.ProductList.Instance'))
		{
			return products;
		}

		const productFields = ['ID', 'STORE_TO', { ELEMENT_ID: 'SKU_ID' }, 'AMOUNT', 'PURCHASING_PRICE', 'BASE_PRICE', 'BASE_PRICE_EXTRA', 'BASE_PRICE_EXTRA_RATE'];
		BX.Catalog.Store.ProductList.Instance.getProductsFields().forEach((productRow) => {
			const product = {};
			productFields.forEach((field) => {
				if (Type.isObject(field))
				{
					const destinationField = Object.keys(field)[0];
					const sourceField = field[destinationField];
					product[destinationField] = productRow[sourceField] ?? '';
				}
				else
				{
					product[field] = productRow[field] ?? '';
				}
			});
			products.push(product);
		});

		return products;
	}

	openMasterSlider()
	{
		const card = this;

		new EnableWizardOpener().open(
			this.masterSliderUrl,
			{
				urlParams: {
					analyticsContextSection: AnalyticsContextList.DOCUMENT_CARD,
				},
				data: {
					openGridOnDone: false,
				},
				events: {
					onCloseComplete: function(event) {
						const slider = event.getSlider();
						if (!slider)
						{
							return;
						}

						if (slider.getData().get('isInventoryManagementEnabled'))
						{
							card.isConductLocked = false;

							BX.SidePanel.Instance.getOpenSliders().forEach((slider) => {
								if (slider.getWindow()?.BX.Catalog?.DocumentGridManager)
								{
									slider.allowChangeHistory = false;
									slider.getWindow().location.reload();
								}
							});
						}
					},
				},
			},
		);
	}

	adjustToolPanel()
	{}

	focusOnTab(tabId)
	{
		EventEmitter.emit('BX.Catalog.EntityCard.TabManager:onOpenTab', { tabId: tabId });
	}

	// deprecated
	setViewModeButtons(editor)
	{
		editor._toolPanel.showViewModeButtons();
	}

	// deprecated
	setEditModeButtons(editor)
	{
		editor._toolPanel.showEditModeButtons();
	}

	getEditorInstance()
	{
		const editorInstance = Reflection.getClass(this.editorName);
		if (editorInstance)
		{
			return editorInstance.getDefault();
		}

		return null;
	}

	subscribeToEvents()
	{
		EventEmitter.subscribe(`${this.editorName}:onInit`, () => {
			DocumentCard.restorePageTitle(this.pageTitle);
		});
		this.subscribeToUserSelectorEvent();
		this.subscribeToValidationFailedEvent();
		this.subscribeToOnSaveEvent();
		this.subscribeToTabOpenEvent();
		this.subscribeToDirectActionEvent();
		this.subscribeToEntityCreateEvent();
		this.subscribeToBeforeEntityRedirectEvent();
		this.subscribeToCreateUserFieldEvent();
		this.subscribeToFieldConfiguratorEvent();
		this.subscribeToAnnouncementEvents();
	}

	subscribeToAnnouncementEvents()
	{
		this.pendingActionId = null;

		EventEmitter.subscribe(`${this.editorName}:onSave`, (event) => {
			this.pendingActionId = event.data[1]?.cancel ? null : (event.data[1]?.actionId || 'SAVE');
		});
		EventEmitter.subscribe(`${this.editorName}:onDirectAction`, (event) => {
			if (event.data[1]?.cancel)
			{
				// The request is not sent: the card is not reloaded, and nothing is announced after a reload.
				this.takePendingAction();
				this.pendingActionId = null;

				return;
			}

			this.pendingActionId = event.data[1]?.actionId || null;
		});
		EventEmitter.subscribe(`${this.editorName}:onFailedValidation`, (event) => {
			this.announceValidationFailure(event.data[1]);
		});
		const announceSaved = (event: BaseEvent) => {
			if (RELOADING_ACTIONS.has(this.pendingActionId))
			{
				// Conducting and cancelling reload the card, and the reloaded card announces the outcome.
				this.pendingActionId = null;

				return;
			}

			const savedTitle = DocumentCard.getSavedDocumentTitle(event);
			const createdId = Number(event?.data?.[0]?.entityId ?? 0);
			if (savedTitle === '' && this.entityId <= 0 && createdId > 0)
			{
				// The title of a new document is given by the server: the card it reloads into announces it.
				DocumentCard.rememberCreatedDocument(createdId, this.pendingActionId || 'SAVE');
				this.pendingActionId = null;

				return;
			}

			this.announceActionSuccess(savedTitle || this.getDocumentTitle());
		};
		EventEmitter.subscribe(this.getEditorGlobalEventName('onEntityUpdate'), announceSaved);
		EventEmitter.subscribe(this.getEditorGlobalEventName('onEntityCreate'), announceSaved);

		this.announceReloadedActionOutcome();
		EventEmitter.subscribe('beforeEntityRedirect', () => {
			const actionId = this.takePendingAction();
			if (actionId)
			{
				this.pendingActionId = actionId;
				this.announceActionSuccess();
			}
		});
		Event.bind(document, 'click', this.onToolPanelClick.bind(this), true);
		this.observeToolPanelErrors();
	}

	/**
	 * The CRM editor fires the global events of the entity under its own names.
	 */
	getEditorGlobalEventName(eventName: string): string
	{
		if (this.editorName !== 'BX.Crm.EntityEditor')
		{
			return eventName;
		}

		const aliases = {
			onEntityUpdate: 'onCrmEntityUpdate',
			onEntityCreate: 'onCrmEntityCreate',
		};

		return aliases[eventName] ?? eventName;
	}

	/**
	 * The title of the document as saved: a new document gets its title on the server,
	 * while the page still shows the title of the creation form.
	 */
	static getSavedDocumentTitle(event: ?BaseEvent): string
	{
		const params = Type.isArray(event?.data) ? event.data[0] : event?.data;
		const title = params?.entityData?.TITLE;

		return Type.isStringFilled(title) ? title.trim() : '';
	}

	static getCreatedDocumentKey(entityId): string
	{
		return `catalog-document-card-created-${entityId}`;
	}

	static rememberCreatedDocument(entityId: number, actionId: string): void
	{
		try
		{
			sessionStorage.setItem(DocumentCard.getCreatedDocumentKey(entityId), `${actionId}|${Date.now()}`);
		}
		catch
		{
			// Storage is unavailable: the saving of a new document stays unannounced.
		}
	}

	/**
	 * The action that created this document, if the card was opened right after it.
	 */
	takeCreatedAction(now: number = Date.now()): ?string
	{
		try
		{
			const key = DocumentCard.getCreatedDocumentKey(this.entityId);
			const [actionId, at] = String(sessionStorage.getItem(key) ?? '').split('|');
			sessionStorage.removeItem(key);

			return actionId && DocumentCard.isRecent(at, CREATED_DOCUMENT_MAX_AGE, now) ? actionId : null;
		}
		catch
		{
			return null;
		}
	}

	static getPendingActionKey(entityId): string
	{
		return `catalog-document-card-pending-action-${entityId}`;
	}

	/**
	 * Conducting and cancelling reload the card: the action is remembered before the request
	 * and its outcome is announced by the reloaded card.
	 */
	rememberPendingAction(actionId: string, now: number = Date.now()): void
	{
		try
		{
			sessionStorage.setItem(DocumentCard.getPendingActionKey(this.entityId), `${actionId}|${now}`);
		}
		catch
		{
			// Storage is unavailable: the outcome after the reload stays unannounced.
		}
	}

	/**
	 * The action remembered for this document, if it was remembered recently enough
	 * to be the one whose outcome the card shows.
	 */
	takePendingAction(now: number = Date.now()): ?string
	{
		try
		{
			const key = DocumentCard.getPendingActionKey(this.entityId);
			const [actionId, at] = String(sessionStorage.getItem(key) ?? '').split('|');
			sessionStorage.removeItem(key);

			return RELOADING_ACTIONS.has(actionId) && DocumentCard.isRecent(at, PENDING_ACTION_MAX_AGE, now)
				? actionId
				: null
			;
		}
		catch
		{
			return null;
		}
	}

	static isRecent(at: string, maxAge: number, now: number): boolean
	{
		const age = now - Number(at);

		return age >= 0 && age < maxAge;
	}

	/**
	 * Records left by the cards of other documents are removed once they are too old to be announced.
	 */
	static forgetOutdatedActions(now: number = Date.now()): void
	{
		try
		{
			const maxAges = {
				[DocumentCard.getPendingActionKey('')]: PENDING_ACTION_MAX_AGE,
				[DocumentCard.getCreatedDocumentKey('')]: CREATED_DOCUMENT_MAX_AGE,
			};
			const outdatedKeys = [];
			for (let index = 0; index < sessionStorage.length; index++)
			{
				const key = sessionStorage.key(index) ?? '';
				const prefix = Object.keys(maxAges).find((keyPrefix) => key.startsWith(keyPrefix));
				const at = String(sessionStorage.getItem(key) ?? '').split('|')[1];
				if (prefix && !DocumentCard.isRecent(at, maxAges[prefix], now))
				{
					outdatedKeys.push(key);
				}
			}
			outdatedKeys.forEach((key) => sessionStorage.removeItem(key));
		}
		catch
		{
			// Storage is unavailable: there is nothing to clean up.
		}
	}

	announceReloadedActionOutcome(): void
	{
		DocumentCard.forgetOutdatedActions();

		const createdActionId = this.takeCreatedAction();
		if (createdActionId && (createdActionId !== 'SAVE_AND_CONDUCT' || this.isDocumentConducted))
		{
			this.pendingActionId = createdActionId;
			this.announceActionSuccess();

			return;
		}

		const actionId = this.takePendingAction();
		if (actionId === 'CONDUCT' && this.isDocumentConducted)
		{
			this.pendingActionId = actionId;
			this.announceActionSuccess();
		}
		else if (actionId === 'CANCEL_CONDUCT' && !this.isDocumentConducted)
		{
			this.pendingActionId = actionId;
			this.announceActionSuccess();
		}
	}

	onToolPanelClick(event: MouseEvent): void
	{
		const actionId = [...RELOADING_ACTIONS].find((id) => event.target?.closest?.(`#ui-entity-section-control-${id}`));
		if (actionId)
		{
			// A cancellation that opens the confirmation dialog is dropped by the cancelled direct action
			// and remembered again when it is confirmed.
			this.rememberPendingAction(actionId);
		}
	}

	/**
	 * Request errors are shown in the error block of the tool panel of the card editor;
	 * the editor is laid out after the card is created.
	 */
	observeToolPanelErrors(): void
	{
		this.observedErrorBlocks = new WeakSet();
		this.observeEditorToolPanelErrors(this.getEditorInstance());
		EventEmitter.subscribe(`${this.editorName}:onInit`, (event) => {
			this.observeEditorToolPanelErrors(event.data[0]);
		});
	}

	observeEditorToolPanelErrors(editor): void
	{
		const errorBlock = editor?._toolPanel?._errorContainer;
		if (!Type.isDomNode(errorBlock) || this.observedErrorBlocks.has(errorBlock) || !this.isOwnEditor(editor))
		{
			return;
		}

		this.observedErrorBlocks.add(errorBlock);
		const announced = new WeakSet();
		const observer = new MutationObserver(() => {
			const texts = [...errorBlock.querySelectorAll('.ui-entity-section-control-error-text')]
				.filter((node) => !announced.has(node))
				.map((node) => {
					announced.add(node);

					return node.textContent;
				})
			;
			if (texts.length > 0)
			{
				const reloadActionId = this.takePendingAction();
				this.announceActionFailure(texts, this.pendingActionId ?? reloadActionId);
			}
		});
		observer.observe(errorBlock, { childList: true });
	}

	isOwnEditor(editor): boolean
	{
		const editorContainer = Type.isFunction(editor?.getContainer) ? editor.getContainer() : null;

		return !Type.isDomNode(this.container)
			|| !Type.isDomNode(editorContainer)
			|| this.container.contains(editorContainer)
		;
	}

	announceActionSuccess(documentTitle: string = this.getDocumentTitle()): void
	{
		const phrases = {
			SAVE: 'CATALOG_DOCUMENT_CARD_SAVED_ARIA',
			SAVE_AND_CONDUCT: 'CATALOG_DOCUMENT_CARD_CONDUCTED_ARIA',
			CONDUCT: 'CATALOG_DOCUMENT_CARD_CONDUCTED_ARIA',
			CANCEL_CONDUCT: 'CATALOG_DOCUMENT_CARD_CONDUCT_CANCELLED_ARIA',
		};
		const phrase = phrases[this.pendingActionId] ?? phrases.SAVE;
		this.pendingActionId = null;

		announceOperationResult(
			Loc.getMessage(phrase, { '#DOCUMENT_TITLE#': documentTitle }),
			false,
		);
	}

	announceActionFailure(errors, actionId: ?string = this.pendingActionId): void
	{
		const phrase = DocumentCard.getActionFailurePhrase(actionId);
		this.pendingActionId = null;
		const texts = DocumentCard.extractErrorTexts(errors);
		if (texts.length === 0)
		{
			announceOperationResult(
				Loc.getMessage(phrase, { '#DOCUMENT_TITLE#': this.getDocumentTitle() }),
				true,
			);

			return;
		}

		announceError(texts.join(' '));
	}

	/**
	 * Every request of the card goes through the editor save, which defaults to SAVE,
	 * or through conducting and cancelling, which are remembered before the request.
	 */
	static getActionFailurePhrase(actionId: ?string): string
	{
		const phrases = {
			SAVE: 'CATALOG_DOCUMENT_CARD_SAVE_FAILED_ARIA',
			SAVE_AND_CONDUCT: 'CATALOG_DOCUMENT_CARD_CONDUCT_FAILED_ARIA',
			CONDUCT: 'CATALOG_DOCUMENT_CARD_CONDUCT_FAILED_ARIA',
			CANCEL_CONDUCT: 'CATALOG_DOCUMENT_CARD_CANCEL_CONDUCT_FAILED_ARIA',
		};

		return phrases[actionId] ?? phrases.SAVE;
	}

	/**
	 * The request is not sent when the fields fail validation: the errors shown under the fields are announced,
	 * and the action remembered for the reload is dropped.
	 */
	announceValidationFailure(result): void
	{
		this.takePendingAction();
		this.announceActionFailure(DocumentCard.getValidationErrorTexts(result));
	}

	/**
	 * The fields that failed validation, each with the error shown under it.
	 */
	static getValidationErrorTexts(result): string[]
	{
		const errors = Type.isFunction(result?.getErrors) ? result.getErrors() : [];
		const texts = errors.map((error) => {
			const field = Type.isFunction(error?.getField) ? error.getField() : null;
			const wrapper = Type.isFunction(field?.getWrapper) ? field.getWrapper() : null;
			const shownText = Type.isDomNode(wrapper)
				? wrapper.querySelector('.ui-entity-editor-field-error-text')?.textContent
				: '';
			const errorMessage = Type.isFunction(error?.getMessage) ? error.getMessage() : '';
			const message = String(errorMessage || shownText || '').trim();
			const title = String(Type.isFunction(field?.getTitle) ? field.getTitle() : '').trim();

			return [title, message].filter((part) => part !== '').join(': ');
		});

		return [...new Set(texts.filter((text) => text !== ''))];
	}

	getDocumentTitle(): string
	{
		return document.title.trim();
	}

	static extractErrorTexts(errors): string[]
	{
		const list = Type.isArray(errors) ? errors : [errors];

		return list
			.map((error) => {
				const text = Type.isPlainObject(error) ? (error.message ?? error.text ?? '') : error;
				if (!Type.isStringFilled(text))
				{
					return '';
				}

				return Text.decode(text.replaceAll(/<br\s*\/?>/gi, ' ').replaceAll(/<[^>]+>/g, ''))
					.replaceAll(/\s+/g, ' ')
					.trim()
				;
			})
			.filter((text) => text !== '')
		;
	}

	subscribeToFieldConfiguratorEvent()
	{
		EventEmitter.subscribe('BX.UI.EntityConfigurationManager:onInitialize', this.onConfigurationManagerInit.bind(this));
	}

	onConfigurationManagerInit(event: BaseEvent)
	{
		const [, eventArgs] = event.getCompatData();

		if (!eventArgs.type || eventArgs.type === 'editor')
		{
			eventArgs.configurationFieldManager = StoreDocumentFieldConfigurationManager.create(this.id, eventArgs);
		}

		event.stopImmediatePropagation();
	}

	subscribeToCreateUserFieldEvent()
	{
		EventEmitter.subscribe('BX.UI.EntityConfigurationManager:onCreateClick', ((e) => {
			e.data.isCanceled = true;

			const editor = this.getEditorInstance();
			const createUrl = editor.getConfigurationFieldManager().getCreationPageUrl('custom');

			if (createUrl)
			{
				top.BX.SidePanel.Instance.open(createUrl);
			}
		}));
	}

	subscribeToUserSelectorEvent()
	{
		if (this.editorName !== 'BX.UI.EntityEditor')
		{
			return;
		}

		EventEmitter.subscribe('BX.UI.EntityEditorUser:openSelector', (event) => {
			const eventData = event.data[1];
			const dialog = new Dialog({
				targetNode: eventData.anchor,
				enableSearch: true,
				multiple: false,
				context: 'CATALOG_DOCUMENT',
				entities: [
					{
						id: 'user',
					},
					{
						id: 'department',
					},
				],
				events: {
					'Item:onSelect': (onSelectEvent) => {
						const fieldId = eventData.id;
						const selectedItem = onSelectEvent.data.item;
						const userData = {
							entityId: selectedItem.id,
							avatar: selectedItem.avatar,
							name: Text.encode(selectedItem.title.text),
						};

						if (this.entityId > 0)
						{
							const fields = {};
							fields[fieldId] = selectedItem.id;
							BX.ajax.runComponentAction(
								this.componentName,
								'save',
								{
									mode: 'class',
									signedParameters: this.signedParameters,
									data: {
										fields: fields,
									},
								},
							).then((result) => {
								eventData.callback(dialog, userData);
							});
						}
						else
						{
							eventData.callback(dialog, userData);
						}
					},
				},
			});
			dialog.show();
		});
	}

	subscribeToValidationFailedEvent()
	{
		EventEmitter.subscribe(`${this.editorName}:onFailedValidation`, (event) => {
			EventEmitter.emit('BX.Catalog.EntityCard.TabManager:onOpenTab', { tabId: 'main' });
		});
		EventEmitter.subscribe('onProductsCheckFailed', (event) => {
			EventEmitter.emit('BX.Catalog.EntityCard.TabManager:onOpenTab', { tabId: 'tab_products' });
		});
	}

	subscribeToOnSaveEvent()
	{
		EventEmitter.subscribe(`${this.editorName}:onSave`, (event) => {
			const eventEditor = event.data[0];
			const action = event.data[1]?.actionId;
			if (eventEditor && eventEditor._ajaxForm)
			{
				eventEditor._toolPanel?.clearErrors();

				if (this.isInventoryManagementDisabled && this.inventoryManagementFeatureCode)
				{
					event.data[1].cancel = true;
					event.data[0]._toolPanel?.setLocked(false);
					top.BX.UI.InfoHelper.show(this.inventoryManagementFeatureCode);

					return;
				}

				if (action === 'SAVE_AND_CONDUCT')
				{
					if (this.isConductLocked)
					{
						event.data[1].cancel = true;
						event.data[0]._toolPanel?.setLocked(false);
						this.openMasterSlider();

						return;
					}

					if (!this.validateControllers(eventEditor.getControllers()))
					{
						event.data[1].cancel = true;
						eventEditor._toolPanel?.setLocked(false);

						return;
					}

					if (event.data[1].cancel)
					{
						return;
					}
				}

				const form = eventEditor._ajaxForms[action];
				if (form)
				{
					form.addUrlParams({
						documentType: this.documentType,
						isNewDocument: this.entityId <= 0 ? 'Y' : 'N',
						inventoryManagementSource: this.inventoryManagementSource,
					});
				}
			}
		});
	}

	subscribeToTabOpenEvent()
	{
		EventEmitter.subscribe('BX.Catalog.EntityCard.TabManager:onSelectItem', (event) => {
			const tabId = event.data.tabId;
			if (tabId === 'tab_products' && !this.isTabAnalyticsSent)
			{
				this.sendAnalyticsData({
					tab: 'products',
					isNewDocument: this.entityId <= 0 ? 'Y' : 'N',
					documentType: this.documentType,
					inventoryManagementSource: this.inventoryManagementSource,
				});
				this.isTabAnalyticsSent = true;
			}

			if (tabId)
			{
				this.activeTabId = tabId;
			}
		});
	}

	subscribeToDirectActionEvent()
	{
		EventEmitter.subscribe(`${this.editorName}:onDirectAction`, (event) => {
			const eventEditor = event.data[0];

			if (this.isInventoryManagementDisabled && this.inventoryManagementFeatureCode)
			{
				event.data[1].cancel = true;
				event.data[0]._toolPanel?.setLocked(false);
				top.BX.UI.InfoHelper.show(this.inventoryManagementFeatureCode);

				return;
			}

			if (event.data[1]?.actionId === 'CONDUCT')
			{
				eventEditor._toolPanel?.clearErrors();

				if (this.isConductLocked)
				{
					event.data[1].cancel = true;
					event.data[0]._toolPanel?.setLocked(false);
					this.openMasterSlider();

					return;
				}

				if (!this.validateControllers(eventEditor.getControllers()))
				{
					event.data[1].cancel = true;
					eventEditor._toolPanel?.setLocked(false);

					return;
				}

				event.data[0]._ajaxForms.CONDUCT.addUrlParams({
					documentType: this.documentType,
					inventoryManagementSource: this.inventoryManagementSource,
				});
			}

			if (event.data[1]?.actionId === 'CANCEL_CONDUCT')
			{
				if (this.isLockedCancellation())
				{
					this.showCancellationInfo();
					event.data[1].cancel = true;
					event.data[0]._toolPanel?.setLocked(false);

					return;
				}

				event.data[0]._ajaxForms.CANCEL_CONDUCT.addUrlParams({
					documentType: this.documentType,
					inventoryManagementSource: this.inventoryManagementSource,
				});
			}
		});
	}

	subscribeToEntityCreateEvent()
	{
		EventEmitter.subscribe('onEntityCreate', (event) => {
			window.top.BX.onCustomEvent('DocumentCard:onEntityCreate');
			BX.SidePanel.Instance.getOpenSliders().forEach((slider) => {
				if (slider.getWindow()?.BX.Catalog?.DocumentGridManager)
				{
					slider.getWindow().BX.onCustomEvent('DocumentCard:onEntityCreate');
				}
			});

			const editor = event?.data[0]?.sender;
			if (editor)
			{
				editor._toolPanel.disableSaveButton();
				editor.hideToolPanel();
			}
		});
	}

	subscribeToBeforeEntityRedirectEvent()
	{
		EventEmitter.subscribe('beforeEntityRedirect', (event) => {
			window.top.BX.onCustomEvent('DocumentCard:onBeforeEntityRedirect');
			BX.SidePanel.Instance.getOpenSliders().forEach((slider) => {
				slider.getWindow().BX.onCustomEvent('DocumentCard:onBeforeEntityRedirect');
			});
			const editor = event?.data[0]?.sender;
			if (editor)
			{
				editor._toolPanel.disableSaveButton();
				editor.hideToolPanel();

				this.showNotificationOnClose = event?.data[0]?.showNotificationOnClose === 'Y';

				if (this.showNotificationOnClose)
				{
					let url = event.data[0].redirectUrl;
					if (!url)
					{
						return;
					}
					url = BX.Uri.removeParam(url, 'closeOnSave');

					window.top.BX.UI.Notification.Center.notify({
						content: Loc.getMessage('DOCUMENT_CONDUCT_SUCCESSFUL'),
						actions: [
							{
								title: Loc.getMessage('DOCUMENT_CONDUCT_SUCCESSFUL_VIEW'),
								href: url,
								events: {
									click: function(event, balloon, action) {
										balloon.close();
									},
								},
							},
						],
					});
				}
			}
		});
	}

	validateControllers(controllers)
	{
		let validateResult = true;
		if (Array.isArray(controllers))
		{
			controllers.forEach((controller) => {
				if (controller instanceof ProductListController && !controller.validateProductList())
				{
					validateResult = false;
				}
			});
		}
		else
		{
			validateResult = false;
		}

		return validateResult;
	}

	sendAnalyticsData(data)
	{
		BX.ajax.runAction(
			'catalog.analytics.sendAnalyticsLabel',
			{
				analyticsLabel: data,
			},
		);
	}

	addCopyLinkPopup()
	{
		const copyLinkButton = document.getElementById(this.settings.copyLinkButtonId);
		if (!copyLinkButton)
		{
			return;
		}

		copyLinkButton.onclick = () => {
			this.copyDocumentLinkToClipboard();
		};
	}

	copyDocumentLinkToClipboard()
	{
		const url = BX.util.remove_url_param(window.location.href, ['IFRAME', 'IFRAME_TYPE']);
		if (!BX.clipboard.copy(url))
		{
			return;
		}

		var popup = new BX.PopupWindow(
			'catalog_copy_document_url_to_clipboard',
			document.getElementById(this.settings.copyLinkButtonId),
			{
				content: Loc.getMessage('DOCUMENT_LINK_COPIED'),
				darkMode: true,
				autoHide: true,
				zIndex: 1000,
				angle: true,
				bindOptions: { position: 'top' },
			},
		);
		popup.show();
		announceOperationResult(Loc.getMessage('DOCUMENT_LINK_COPIED'), false);

		setTimeout(() => { popup.close(); }, 1500);
	}

	static registerFieldFactory()
	{
		DocumentCard.#fieldFactory = new FieldsFactory();
	}

	static registerModelFactory()
	{
		DocumentCard.#modelFactory = new ModelFactory();
	}

	static registerDocumentControllersFactory(eventName)
	{
		DocumentCard.#controllersFactory = new ControllersFactory(eventName);
	}

	setSliderText()
	{
		const slider = BX.SidePanel.Instance.getTopSlider();
		if (slider)
		{
			slider.getLabel().setText(Loc.getMessage(`SLIDER_LABEL_${this.documentType}`));
		}
	}

	disableSaveAndConductButton()
	{
		if (!this.conductAndSaveButton)
		{
			return;
		}

		this.conductAndSaveButton.disabled = true;
		BX.addClass(this.conductAndSaveButton, 'ui-btn-disabled');
	}

	enableSaveAndConductButton()
	{
		if (!this.conductAndSaveButton)
		{
			return;
		}

		this.conductAndSaveButton.disabled = false;
		BX.removeClass(this.conductAndSaveButton, 'ui-btn-disabled');
	}

	isLockedCancellation(): boolean
	{
		return this.lockedCancellation;
	}

	showCancellationInfo(): void
	{
		const popup = new Popup(null, null, withDialogDefaults({
			events: {
				onPopupClose: () => {
					popup.destroy();
				},
			},
			content: this.getCancellationPopupContent(),
			overlay: true,
			buttons: [
				new Button({
					text: Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_YES'),
					color: Button.Color.PRIMARY,
					onclick: () => {
						this.lockedCancellation = false;
						this.rememberPendingAction('CANCEL_CONDUCT');

						this.getEditorInstance()?.performAction('CANCEL_CONDUCT');

						popup.close();
					},
				}),
				new BX.UI.Button({
					text: Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_NO'),
					color: BX.UI.Button.Color.LINK,
					onclick: () => {
						popup.close();
					},
				}),
			],
		}, Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_TITLE')));

		popup.show();
	}

	getCancellationPopupContent(): HTMLElement
	{
		const moreLink = Tag.render`<a href="#" class="ui-form-link">${Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_LINK')}</a>`;

		Event.bind(moreLink, 'click', () => {
			const articleId = 17858278;
			top.BX.Helper.show(`redirect=detail&code=${articleId}`);
		});

		const descriptionHtml = Tag.render`
			<div>${Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_HINT', {'#HELP_LINK#': '<help-link></help-link>'})}</div>
		`;

		Dom.replace(descriptionHtml.querySelector('help-link'), moreLink);

		return Tag.render`
			<div>
				<h3>${Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_TITLE')}</h3>
				<div>${Text.encode(Loc.getMessage('CANCEL_CONDUCT_CANCELLATION_POPUP_QUESTION'))}
				<br>${descriptionHtml}<div>
			</div>
		`;
	}
}

export default DocumentCard;

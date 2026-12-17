import { ClientSelector, type Communication, type CommunicationItem } from 'crm.client-selector';
import { Builder, Dictionary } from 'crm.integration.analytics';
import { ConditionChecker, Types as SenderTypes } from 'crm.messagesender';
import { ajax, Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { type Menu, type MenuItem, type MenuItemOptions, MenuManager } from 'main.popup';
import { sendData } from 'ui.analytics';
import { Button } from 'ui.buttons';
import { Dialog } from 'ui.entity-selector';
import { Dialog as EditorUnsavedChangesDialog, DialogBackground } from 'ui.system.dialog';
import 'ui.icon-set.actions';
import 'ui.icon-set.main';
import 'ui.icon-set.social';

import Context from '../../context';
import Item from '../../item';
import './gotochat.css';
import ServicesConfig from './services-config';
import type { Channel, ChatService, Config, Entity, OpenLinesList } from './types';

const MENU_ITEM_STUB_ID = 'stub';
const ACTIVE_MENU_ITEM_CLASS = 'menu-popup-item-accept';
const DEFAULT_MENU_ITEM_CLASS = 'menu-popup-item-none';
const TOOLBAR_CONTAINER_CLASS = 'crm-entity-stream-content-gotochat-toolbar-container';
const BUTTONS_CONTAINER_CLASS = 'crm-entity-stream-content-gotochat-buttons-container';
const CLIENTS_SELECTOR_TITLE_CLASS = 'crm-entity-stream-content-gotochat-clients-selector-title';

const HELP_ARTICLE_CODE = '18114500';
const RECEIVERS_CHANGED_EVENT = 'BX.Crm.MessageSender.ReceiverRepository:OnReceiversChanged';

/** @memberof BX.Crm.Timeline.MenuBar */
export default class GoToChat extends Item
{
	#context: Context = null;

	selectedClient: Entity = null;
	settingsMenu: Menu = null;
	channels: Channel[] = [];
	communications: Communication[] = [];
	currentChannelId: ?string = null;
	fromPhoneId: ?string = null;
	toName: ?string = null;
	toPhoneId: ?string = null;
	openLineItems: OpenLinesList = null;
	hasClients: boolean = false;

	isFetchedConfig: boolean = false;
	isSending: boolean = false;

	#chatServiceButtons: Map<string, Button> = new Map();
	#region: ?string = null;
	#isBox: ?string = null;
	#entityEditor: ?BX.Crm.EntityEditor = null;
	marketplaceUrl: string = '';
	#userSelectorDialog: ?BX.UI.EntitySelector.Dialog = null;
	#clientSelector: ?ClientSelector = null;
	#services: {[key: string]: string} = {};

	initialize(context: Context, settings: ?Object): void
	{
		super.initialize(context, settings);

		this.#context = context;

		this.onSelectClient = this.onSelectClient.bind(this);
		this.onSelectClientPhone = this.onSelectClientPhone.bind(this);
		this.onSelectSender = this.onSelectSender.bind(this);
		this.onSelectSenderPhone = this.onSelectSenderPhone.bind(this);
	}

	initializeLayout()
	{
		super.initializeLayout();
		this.#subscribeToReceiversChanges();
	}

	#subscribeToReceiversChanges(): void
	{
		EventEmitter.subscribe(RECEIVERS_CHANGED_EVENT, this.#onReceiversChanged);
	}

	#onReceiversChanged = (event: BaseEvent): void => {
		const { item } = event.getData();

		if (this.getEntityTypeId() !== item?.entityTypeId || this.getEntityId() !== item?.entityId)
		{
			return;
		}

		this.#hideContent();
		this.#removeCurrentClient();

		this.#fetchConfig(true);
	};

	destroy(): void
	{
		super.destroy();
		EventEmitter.unsubscribe(RECEIVERS_CHANGED_EVENT, this.#onReceiversChanged);
	}

	initializeSettings(): void
	{
		this.#region = this.getSetting('region');
		this.#isBox = this.getSetting('isBox');
	}

	activate()
	{
		super.activate();

		this.#fetchConfig();
	}

	#fetchConfig(force: boolean = false): void
	{
		if (this.isFetchedConfig && !force)
		{
			return;
		}

		this.isFetchedConfig = false;

		if (!this.#context.getEntityId())
		{
			return;
		}

		const ajaxParameters = {
			entityTypeId: this.#context.getEntityTypeId(),
			entityId: this.#context.getEntityId(),
		};

		ajax.runAction('crm.activity.gotochat.getConfig', { data: ajaxParameters })
			.then(({ data }) => {
				this.isFetchedConfig = true;
				this.#prepareParams(data);
				this.#hideLoader();
				this.adjustLayout();
			})
			.catch(() => this.#showNotify(Loc.getMessage('CRM_TIMELINE_GOTOCHAT_CONFIG_ERROR')))
		;
	}

	#prepareParams(data: Config): void
	{
		const {
			currentChannelId,
			channels,
			communications,
			openLineItems,
			marketplaceUrl,
			services,
			hasClients,
		} = data;

		this.currentChannelId = currentChannelId;
		this.channels = channels;

		this.communications = communications;
		this.hasClients = hasClients;
		this.openLineItems = openLineItems;
		this.marketplaceUrl = marketplaceUrl;
		this.#services = services;

		this.#setCommunicationsParams();
		this.#setChannelDefaultPhoneId();
	}

	#setCommunicationsParams(): void
	{
		if (this.communications.length === 0)
		{
			this.toPhoneId = null;
			this.selectedClient = null;
			this.toName = null;

			return;
		}

		const communication = this.communications[0];

		if (Array.isArray(communication.phones) && communication.phones.length > 0)
		{
			this.toPhoneId = communication.phones[0].id;
		}

		this.selectedClient = {
			entityId: communication.entityId,
			entityTypeId: communication.entityTypeId,
		};

		this.toName = communication.caption;
	}

	#setChannelDefaultPhoneId(): void
	{
		const channel = this.#getCurrentChannel();

		if (
			!channel
			|| !Array.isArray(channel.fromList)
			|| channel.fromList.length === 0
		)
		{
			return;
		}

		const { fromList } = channel;
		const defaultPhone = fromList.find((item) => item.default);

		this.fromPhoneId = defaultPhone ? defaultPhone.id : fromList[0].id;
	}

	#getCurrentChannel(): ?Channel
	{
		const channel = this.channels.find((item) => item.id === this.currentChannelId);

		return (channel ?? null);
	}

	createLayout(): HTMLElement
	{
		return Tag.render`<div class="crm-entity-stream-content-new-detail crm-entity-stream-content-new-detail-gotochat --hidden --skeleton">
			<div class="crm-entity-stream-content-new-detail-gotochat-container hidden">
				<div class="crm-entity-stream-content-gotochat-settings-container">
					<div class="crm-entity-stream-content-gotochat-clients-selector-container">
						<div class="${CLIENTS_SELECTOR_TITLE_CLASS}">
							${this.#getClientTitleHtmlElement()}
						</div>
						<div class="crm-entity-stream-content-gotochat-clients-selector-description">
							${Loc.getMessage('CRM_TIMELINE_GOTOCHAT_CLIENT_SELECTOR_DESCRIPTION_MSGVER_2')}
						</div>
					</div>
					<div class="${TOOLBAR_CONTAINER_CLASS}">
						<button 
							class="ui-btn ui-btn-link ui-btn-xs ui-btn-icon-help"
							onclick="${this.#showHelp}"
						></button>
						<button
							class="ui-btn ui-btn-link ui-btn-xs ui-btn-icon-setting"
							onclick="${this.#showSettingsMenu.bind(this)}"
						></button>
					</div>
				</div>
				${this.#getServiceButtons()}
			</div>
		</div>`;
	}

	#getClientTitleHtmlElement(): HTMLElement
	{
		const clientStart = '<span id="crm-gotochat-client-selector" class="crm-entity-stream-content-gotochat-user-selector-link">';
		const clientFinish = '</span>';
		const titleContainer = Tag.render`
			<span>
				${Loc.getMessage('CRM_TIMELINE_GOTOCHAT_CLIENT_SELECTOR_TITLE', {
					'[client]': clientStart,
					'[/client]': clientFinish,
				})}
			</span>
		`;

		Event.bind(titleContainer.childNodes[0], 'click', this.onToggleClientSelector.bind(this));

		return titleContainer;
	}

	onToggleClientSelector()
	{
		const id = 'client-selector-dialog';
		const { entityTypeId } = this.#getOwnerEntity();
		const context = `CRM_TIMELINE_GOTOCHAT-${entityTypeId}`;

		if (!this.#userSelectorDialog)
		{
			this.#userSelectorDialog = new Dialog({
				id,
				context,
				targetNode: this.#getUserSelectorDialogTargetNode(),
				multiple: false,
				dropdownMode: false,
				showAvatars: true,
				enableSearch: true,
				width: 450,
				zIndex: 2500,
				entities: this.#getClientSelectorEntities(),
				events: {
					'Item:onSelect': this.onSelectClient,
				},
			});
		}

		if (this.#userSelectorDialog.isOpen())
		{
			this.#userSelectorDialog.hide();
		}
		else
		{
			this.#userSelectorDialog.setTargetNode(this.#getUserSelectorDialogTargetNode());
			this.#userSelectorDialog.show();
		}
	}

	#getUserSelectorDialogTargetNode(): HTMLElement
	{
		return document.getElementById('crm-gotochat-client-selector');
	}

	#getClientSelectorEntities(): Array
	{
		const contact = {
			id: 'contact',
			dynamicLoad: true,
			dynamicSearch: true,
			options: {
				showTab: true,
				showPhones: true,
				showMails: true,
			},
		};

		const company = {
			id: 'company',
			dynamicLoad: true,
			dynamicSearch: true,
			options: {
				excludeMyCompany: true,
				showTab: true,
				showPhones: true,
				showMails: true,
			},
		};

		const { entityTypeId } = this.#getOwnerEntity();
		if (entityTypeId === BX.CrmEntityType.enumeration.contact)
		{
			return [company];
		}

		if (entityTypeId === BX.CrmEntityType.enumeration.company)
		{
			return [contact];
		}

		return [contact, company];
	}

	async onSelectClient(event: BaseEvent)
	{
		const { item } = event.getData();

		this.selectedClient = {
			entityId: item.id,
			entityTypeId: BX.CrmEntityType.resolveId(item.entityId),
		};

		const isBound = await this.#bindClient();
		if (isBound)
		{
			this.adjustLayout();
			BX.Crm.EntityEditor.getDefault().reload();
		}
	}

	async #bindClient(): Promise
	{
		const { entityId, entityTypeId } = this.#getOwnerEntity();
		const { entityId: clientId, entityTypeId: clientTypeId } = this.selectedClient;

		const ajaxParams = {
			entityId,
			entityTypeId,
			clientId,
			clientTypeId,
		};

		return new Promise((resolve) => {
			ajax.runAction('crm.activity.gotochat.bindClient', { data: ajaxParams })
				.then(({ data }) => {
					if (!data)
					{
						resolve(false);
					}

					const { channels, communications, currentChannelId } = data;
					this.channels = channels;
					this.communications = communications;
					this.currentChannelId = currentChannelId;

					this.#setCommunicationsParams();
					this.#setChannelDefaultPhoneId();

					resolve(true);
				})
				.catch((data) => {
					if (data.errors.length > 0)
					{
						this.#showNotify(data.errors[0].message);

						return;
					}

					this.#showNotify(Loc.getMessage('CRM_TIMELINE_GOTOCHAT_BIND_CLIENT_ERROR'));
				})
			;
		});
	}

	#getOwnerEntity(): Entity
	{
		const context = this.#context;

		return {
			entityId: context.getEntityId(),
			entityTypeId: context.getEntityTypeId(),
		};
	}

	// eslint-disable-next-line class-methods-use-this
	#showHelp(): void
	{
		top.BX.Helper.show(`redirect=detail&code=${HELP_ARTICLE_CODE}`);
	}

	#showSettingsMenu(): void
	{
		if (!this.selectedClient)
		{
			this.#showNotSelectedClientNotify();

			return;
		}

		if (!this.settingsMenu)
		{
			this.initSettingsMenu();
		}

		this.settingsMenu.show();
	}

	initSettingsMenu(): void
	{
		const menuId = 'crm-gotochat-channels-settings-menu';
		const items = this.#getSubmenuStubItems();

		this.settingsMenu = MenuManager.create({
			id: menuId,
			bindElement: document.querySelector(`.${TOOLBAR_CONTAINER_CLASS}`),
			items: [
				{
					delimiter: true,
					text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_SETTINGS'),
				},
				{
					id: 'channelSubmenu',
					text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_SENDER_SELECTOR'),
					items,
					events: {
						onSubMenuShow: (event: BaseEvent) => {
							this.#onSubMenuShow(event, this.getChannelsSubmenuItems());
						},
					},
				},
				{
					id: 'phoneSubmenu',
					text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_NUMBER_SELECTOR'),
					items,
					disabled: !Type.isArrayFilled(this.getPhoneSubMenuItems()),
					events: {
						onSubMenuShow: (event: BaseEvent) => {
							this.#onSubMenuShow(event, this.getPhoneSubMenuItems());
						},
					},
				},
				{
					delimiter: true,
					text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_CONNECTOR_SETTINGS'),
				},
				{
					id: 'telegramBotSubmenu',
					text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_TELEGRAMBOT_OPENLINE_SELECTOR'),
					items,
					disabled: !this.openLineItems.telegrambot?.selected,
					events: {
						onSubMenuShow: (event: BaseEvent) => {
							this.#onSubMenuShow(event, this.getOpenLinesSubMenuItems('telegrambot'));
						},
					},
				},
				...(this.#isServiceSupportedInRegion(ServicesConfig.get('max'))
					? [{
						id: 'maxSubmenu',
						text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_MAX_OPENLINE_SELECTOR'),
						items,
						disabled: !this.openLineItems.max?.selected,
						events: {
							onSubMenuShow: (event: BaseEvent) => {
								this.#onSubMenuShow(event, this.getOpenLinesSubMenuItems('max'));
							},
						},
					}]
					: []
				),
			],
		});
	}

	// eslint-disable-next-line class-methods-use-this
	#getSubmenuStubItems(): MenuItemOptions[]
	{
		// needed for emitted the onSubMenuShow event
		return [
			{
				id: MENU_ITEM_STUB_ID,
			},
		];
	}

	// eslint-disable-next-line class-methods-use-this
	#onSubMenuShow(event: BaseEvent, items: MenuItemOptions[]): void
	{
		const target: MenuItem = event.getTarget();

		for (const itemOptionsToAdd of items)
		{
			target.getSubMenu()?.addMenuItem(itemOptionsToAdd);
		}

		target.getSubMenu()?.removeMenuItem(MENU_ITEM_STUB_ID);
	}

	onShowClientPhoneSelector()
	{
		const targetNode = document.getElementById('crm-gotochat-client-selector--selected');

		if (this.#clientSelector && this.#clientSelector.isOpen())
		{
			this.#clientSelector.hide();
		}
		else
		{
			this.#clientSelector = ClientSelector.createFromCommunications({
				targetNode,
				communications: this.communications,
				events: {
					onSelect: this.onSelectClientPhone,
				},
			});

			this.#clientSelector
				.setSelected([this.toPhoneId])
				.show()
			;
		}
	}

	onSelectClientPhone(event: BaseEvent): void
	{
		const { item: { id, customData } } = event.getData();

		this.selectedClient = {
			entityId: customData.get('entityId'),
			entityTypeId: customData.get('entityTypeId'),
		};

		this.toName = this.getCurrentCommunication().caption;
		this.toPhoneId = id;

		this.adjustLayout();
	}

	getCurrentPhone(): ?CommunicationItem
	{
		const client = this.getCurrentCommunication();

		if (!client || !Type.isObjectLike(client.phones))
		{
			return null;
		}

		return client.phones.find((phone) => phone.id === this.toPhoneId);
	}

	getCurrentCommunication(): ?Communication
	{
		if (!this.selectedClient)
		{
			return null;
		}

		const { entityTypeId, entityId } = this.selectedClient;

		return this.communications.find(
			(communication) => {
				return (
					Number(communication.entityTypeId) === Number(entityTypeId)
					&& Number(communication.entityId) === Number(entityId)
				);
			},
		);
	}

	adjustLayout(): void
	{
		this.#adjustClientTitle();
		this.#adjustChatServiceButtons();
		this.#showContent();
	}

	#adjustClientTitle(): void
	{
		const client = this.getCurrentCommunication();
		if (!client)
		{
			this.#showContent();
			this.#showAddClientTitle();

			return;
		}

		const phone = this.getCurrentPhone();
		if (!phone)
		{
			/*
			now the situation of the absence of the client's phone
			has not been worked out by the product manager in any way

			@todo need handle this situation
			 */
			this.#showContent();
			this.#showAddClientTitle();

			return;
		}

		const clientElement = Tag.render`
			<span 
				id="crm-gotochat-client-selector--selected" 
				class="crm-entity-stream-content-gotochat-user-selector-link --selected" 
				onclick="${this.onShowClientPhoneSelector.bind(this)}"
			>
				<span 
					class="crm-entity-stream-content-gotochat-client-avatar"
					style="background-image: url('${this.getEntityAvatarPath(client.entityTypeName.toLowerCase())}');"
				>
				</span>
				${Text.encode(client.caption)}, ${Text.encode(phone.valueFormatted)}
				<span class="crm-entity-stream-content-gotochat-client-chevron"></span>
			</span>
		`;
		const titleContainer = Tag.render`
			<span>
				${Loc.getMessage('CRM_TIMELINE_GOTOCHAT_SELECTED_CLIENT_TITLE_MSGVER_2')}
			</span>
		`;
		const titleElement = titleContainer.firstChild;

		const labelIndex = titleElement.textContent.indexOf('#CLIENT_NAME#');
		titleElement.nodeValue = titleElement.nodeValue.replace('#CLIENT_NAME#', '');

		Dom.insertBefore(clientElement, titleElement.splitText(labelIndex));

		const container = document.querySelector(`.${CLIENTS_SELECTOR_TITLE_CLASS}`);
		Dom.clean(container);
		Dom.append(titleContainer, container);
	}

	// eslint-disable-next-line class-methods-use-this
	#showContent(): void
	{
		Dom.removeClass(
			document.querySelector('.crm-entity-stream-content-new-detail-gotochat-container'),
			'hidden',
		);

		Dom.removeClass(
			document.querySelector('.crm-entity-stream-content-new-detail-gotochat'),
			'--skeleton',
		);
	}

	#showAddClientTitle(): void
	{
		const container = document.querySelector(`.${CLIENTS_SELECTOR_TITLE_CLASS}`);
		Dom.clean(container);
		Dom.append(this.#getClientTitleHtmlElement(), container);
	}

	// eslint-disable-next-line class-methods-use-this
	#hideContent(): void
	{
		Dom.addClass(
			document.querySelector('.crm-entity-stream-content-new-detail-gotochat-container'),
			'hidden',
		);

		Dom.addClass(
			document.querySelector('.crm-entity-stream-content-new-detail-gotochat'),
			'--skeleton',
		);
	}

	#removeCurrentClient(): void
	{
		this.selectedClient = null;
		this.fromPhoneId = null;
	}

	#adjustChatServiceButtons(): void
	{
		const oldContainer = document.querySelector(`.${BUTTONS_CONTAINER_CLASS}`);
		const newContainer = this.#getServiceButtons();

		Dom.replace(oldContainer, newContainer);
	}

	#getServiceButtons(): HTMLElement
	{
		this.#fillChatServiceButtons();

		const wrappers = [...this.#chatServiceButtons.values()].map((button) => {
			const wrapper = Tag.render`<div class="crm-entity-stream-content-gotochat-button"></div>`;
			wrapper.appendChild(button.render());

			return wrapper;
		});

		const buttonsContainer = Tag.render`
			<div class="${BUTTONS_CONTAINER_CLASS}">
				${wrappers}
			</div>
		`;

		BX.UI.Hint.init(buttonsContainer);

		return buttonsContainer;
	}

	#fillChatServiceButtons(): void
	{
		ServicesConfig.forEach((service: ChatService) => {
			if (!this.#isServiceSupportedInRegion(service))
			{
				return;
			}

			if (service.hideOnBox === true && this.#isBox)
			{
				return;
			}

			const button = this.#createChatServiceButton(service);
			this.#chatServiceButtons.set(service.id, button);
		});
	}

	#isServiceSupportedInRegion(service: ChatService): boolean
	{
		if (!service.region || !this.#region)
		{
			return true;
		}

		if (Array.isArray(service.region))
		{
			return service.region.includes(this.#region);
		}

		if (service.region !== this.#region && service.region[0] !== '!')
		{
			return false;
		}

		return (service.region !== `!${this.#region}`);
	}

	#createChatServiceButton(service: ChatService): Button
	{
		const isDisabled = !this.#isAvailableService(service.id);
		const isReady = !isDisabled && this.#isServiceSelected(service);

		let style;
		let text;

		if (isDisabled)
		{
			style = Button.AirStyle.OUTLINE;
			text = service.disabledLabel || service.soonLabel;
		}
		else if (isReady)
		{
			style = Button.AirStyle.FILLED;
			text = service.inviteLabel;
		}
		else
		{
			style = Button.AirStyle.OUTLINE_ACCENT_2;
			text = service.connectLabel;
		}

		const dataset: { [key: string]: string } = { code: service.id };
		if (isDisabled && Type.isStringFilled(service.disabledHint))
		{
			dataset.hint = service.disabledHint;
			dataset.hintNoIcon = 'Y';
			dataset.hintCenter = 'Y';
		}

		return new Button({
			text,
			size: Button.Size.EXTRA_LARGE,
			useAirDesign: true,
			style,
			icon: service.iconClass,
			round: true,
			wide: true,
			disabled: isDisabled,
			dataset,
			onclick: () => this.showRegistrarAndSend(service.id),
		});
	}

	#isServiceSelected(service: ChatService): boolean
	{
		const id = service.checkServiceId ?? service.id;

		return this.openLineItems?.[id]?.selected;
	}

	async showRegistrarAndSend(code: string): Promise<void>
	{
		if (this.isSending || !this.#isAvailableService(code))
		{
			return;
		}

		if (this.#isEntityInEditorMode())
		{
			const shouldContinueToChat = await this.#showEditorInEditModePopup();
			if (!shouldContinueToChat)
			{
				return;
			}
		}

		if (!this.selectedClient && !this.hasClients)
		{
			this.#showNotSelectedClientNotify();

			return;
		}

		if (!this.toPhoneId)
		{
			const content = Loc.getMessage('CRM_TIMELINE_GOTOCHAT_CLIENT_HAVE_NO_PHONE');
			this.#showNotify(content);

			return;
		}

		this.showButtonLoader(code);

		const service = this.#getServiceConfigByCode(code);
		const isInvite = service ? this.#isServiceSelected(service) : false;
		const { entityTypeId } = this.#getOwnerEntity();
		const lineId = await ConditionChecker.checkAndGetLine({
			openLineCode: service.connectorId,
			senderType: this.getSenderType(),
			openLineItems: this.openLineItems,
			serviceId: service.id,
			entityTypeId,
		});

		if (lineId === null)
		{
			this.#restoreButton(code);
		}
		else
		{
			if (!isInvite && service)
			{
				this.#sendClickAnalytics(service, false);
			}
			this.send(lineId, code);
		}
	}

	#getServiceConfigByCode(code: string): ?ChatService
	{
		return ServicesConfig.get(code) || null;
	}

	#sendClickAnalytics(service: ChatService, isInvite: boolean): void
	{
		const EventBuilder = isInvite
			? Builder.Communication.Channel.InviteEvent
			: Builder.Communication.Channel.ConnectEvent
		;

		const analyticsData = (new EventBuilder())
			.setChannelId(service.id)
			.setSubSection(Dictionary.SUB_SECTION_DETAILS)
			.setSection(this.getExtras()?.analytics?.c_section)
			.setElement(Dictionary.ELEMENT_GOTOCHAT)
			.buildData()
		;

		sendData(analyticsData);
	}

	#isAvailableService(code: string): boolean
	{
		return this.#services[code] ?? false;
	}

	#isEntityInEditorMode(): boolean
	{
		return (this.#getEntityEditor().getMode() === BX.UI.EntityEditorMode.edit);
	}

	async #showEditorInEditModePopup(): Promise<boolean>
	{
		const { entityTypeId } = this.#getOwnerEntity();
		const entityType = BX.CrmEntityType.resolveName(entityTypeId);
		const dynamicKey = `CRM_TIMELINE_GOTOCHAT_EDITOR_HAVE_UNSAVED_CHANGES_TEXT_${entityType}`;
		const message = (
			Loc.hasMessage(dynamicKey)
				? Loc.getMessage(dynamicKey)
				: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_EDITOR_HAVE_UNSAVED_CHANGES_TEXT')
		);

		const outcome = await new Promise((resolve) => {
			const dialog = new EditorUnsavedChangesDialog({
				content: Tag.render`<div data-testid="crm-timeline-gotochat-unsaved-dialog">${message}</div>`,
				hasOverlay: true,
				background: DialogBackground.vibrant,
				centerButtons: [
					new Button({
						text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_EDITOR_HAVE_UNSAVED_CHANGES_SAVE_AND_CONTINUE'),
						size: Button.Size.LARGE,
						useAirDesign: true,
						style: Button.AirStyle.FILLED,
						dataset: { testid: 'crm-timeline-gotochat-save-continue-btn' },
						onclick: () => {
							resolve('saveAndLeave');
							dialog.hide();
						},
					}),
					new Button({
						text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_EDITOR_HAVE_UNSAVED_CHANGES_FORCE_CONTINUE'),
						size: Button.Size.LARGE,
						useAirDesign: true,
						style: Button.AirStyle.OUTLINE,
						dataset: { testid: 'crm-timeline-gotochat-leave-without-saving-btn' },
						onclick: () => {
							resolve('leaveWithoutSaving');
							dialog.hide();
						},
					}),
				],
				events: {
					onHide: () => resolve('stay'),
				},
			});

			dialog.show();
		});

		if (outcome === 'saveAndLeave')
		{
			this.saveEntityEditor();
		}

		return (outcome !== 'stay');
	}

	saveEntityEditor(): void
	{
		this.#getEntityEditor().saveChanged();
	}

	#getEntityEditor(): BX.Crm.EntityEditor
	{
		if (!this.#entityEditor)
		{
			this.#entityEditor = BX.Crm.EntityEditor.getDefault();
		}

		return this.#entityEditor;
	}

	#showNotSelectedClientNotify(): void
	{
		const content = Loc.getMessage('CRM_TIMELINE_GOTOCHAT_NO_SELECTED_CLIENT');
		this.#showNotify(content);
	}

	// eslint-disable-next-line class-methods-use-this
	#showNotify(content: string): void
	{
		BX.UI.Notification.Center.notify({ content });
	}

	send(lineId: string, code: string): void
	{
		this.isSending = true;

		const { entityTypeId: ownerTypeId, entityId: ownerId } = this.#getOwnerEntity();
		const senderType = this.getSenderType();
		const senderId = this.currentChannelId;
		const from = this.fromPhoneId;
		const to = this.toPhoneId;
		const service = this.#getServiceConfigByCode(code);
		const connectorId = service.connectorId;

		const ajaxParameters = {
			ownerTypeId,
			ownerId,
			params: {
				senderType,
				senderId,
				from,
				to,
				lineId,
				connectorId,
			},
		};

		ajax.runAction('crm.activity.gotochat.send', { data: ajaxParameters })
			.then(() => {
				this.isSending = false;

				this.#setOpenLineItemIsSelected(code);
				this.#restoreButton(code);
				this.#sendClickAnalytics(service, true);

				this.#showNotify(Loc.getMessage('CRM_TIMELINE_GOTOCHAT_SEND_SUCCESS'));
				this.emitFinishEditEvent();
			})
			.catch((data) => {
				this.isSending = false;
				this.#restoreButton(code);

				if (data.errors.length > 0)
				{
					this.#showNotify(data.errors[0].message);

					return;
				}

				this.#showNotify(Loc.getMessage('CRM_TIMELINE_GOTOCHAT_SEND_ERROR'));
			})
		;
	}

	#setOpenLineItemIsSelected(code: string): void
	{
		const service = this.#getServiceById(code);

		this.openLineItems[service?.checkServiceId ?? code].selected = true;
	}

	#getServiceById(id: string): ?ChatService
	{
		return [...ServicesConfig.values()].find((item) => item.id === id) ?? null;
	}

	#restoreButton(code: string): void
	{
		const oldButton = this.#chatServiceButtons.get(code);
		const newButton = this.#createChatServiceButton(ServicesConfig.get(code));

		this.#chatServiceButtons.set(code, newButton);

		Dom.replace(oldButton.render(), newButton.render());
	}

	showButtonLoader(code: string): void
	{
		const button = this.#chatServiceButtons.get(code);
		if (button)
		{
			button.setWaiting(true);
		}
	}

	getSenderType(): string
	{
		return (this.currentChannelId === SenderTypes.bitrix24 ? SenderTypes.bitrix24 : SenderTypes.sms);
	}

	// eslint-disable-next-line class-methods-use-this
	getEntityAvatarPath(entityTypeName: string): string
	{
		// eslint-disable-next-line no-param-reassign
		entityTypeName = entityTypeName.toLowerCase();

		const whiteList = [
			'contact',
			'company',
			'lead',
		];

		if (!whiteList.includes(entityTypeName))
		{
			return '';
		}

		return `/bitrix/images/crm/entity_provider_icons/${entityTypeName}.svg`;
	}

	getChannelsSubmenuItems(): MenuItemOptions[]
	{
		const items = [];
		this.channels.forEach(({ id, shortName: text, canUse, fromList }) => {
			const className = (id === this.currentChannelId ? ACTIVE_MENU_ITEM_CLASS : DEFAULT_MENU_ITEM_CLASS);
			items.push({
				id,
				text,
				className,
				disabled: !canUse || !Type.isArrayFilled(fromList),
				onclick: this.onSelectSender,
			});
		});

		return [
			...items,
			{
				id: 'connectOtherSenderDelimiter',
				delimiter: true,
			},
			{
				id: 'connectOtherSender',
				text: Loc.getMessage('CRM_TIMELINE_GOTOCHAT_CONNECT_OTHER_SENDER_SERVICE'),
				className: DEFAULT_MENU_ITEM_CLASS,
				onclick: () => BX.SidePanel.Instance.open(this.marketplaceUrl),
			},
		];
	}

	onSelectSender(event, { id })
	{
		this.currentChannelId = id;

		const channel = this.#getChannelById(id);
		this.fromPhoneId = channel.fromList[0].id;

		this.#refreshSettingsMenu();
	}

	getPhoneSubMenuItems(): Array
	{
		const currentChannel = this.#getChannelById(this.currentChannelId);
		const items = [];

		if (currentChannel)
		{
			currentChannel.fromList.forEach(({ id, name: text }) => {
				const className = (id === this.fromPhoneId ? ACTIVE_MENU_ITEM_CLASS : DEFAULT_MENU_ITEM_CLASS);
				items.push({
					id,
					text,
					className,
					onclick: this.onSelectSenderPhone,
				});
			});
		}

		return items;
	}

	getOpenLinesSubMenuItems(connectorCode: string): Array
	{
		const openLineItem = this.openLineItems?.[connectorCode] ?? {};

		const items = [];
		if (!openLineItem.list)
		{
			return items;
		}

		openLineItem.list.forEach(({ id, name, selected }) => {
			const className = (selected ? ACTIVE_MENU_ITEM_CLASS : DEFAULT_MENU_ITEM_CLASS);

			items.push({
				id,
				text: name,
				className,
				onclick: (event, menuItem) => this.onSelectOpenLineId(event, menuItem, connectorCode),
			});
		});

		return items;
	}

	#getChannelById(id: string): Channel
	{
		return this.channels.find((channel) => channel.id === id);
	}

	onSelectSenderPhone(event: BaseEvent, { id }): void
	{
		this.fromPhoneId = id;

		this.#refreshSettingsMenu();
	}

	onSelectOpenLineId(event: BaseEvent, { id }, connectorCode: string): void
	{
		const list = this.openLineItems?.[connectorCode]?.list ?? null;
		if (list === null)
		{
			return;
		}

		const selectedItem = list.find((item) => item.selected);
		if (!selectedItem)
		{
			return;
		}

		if (selectedItem.id === id)
		{
			return;
		}

		// eslint-disable-next-line no-return-assign
		list.forEach((item) => item.selected = false);
		list.find((item) => item.id === id).selected = true;

		BX.userOptions.save('crm', 'gotochat-selected-openline-ids', connectorCode, id);

		this.#refreshSettingsMenu();
	}

	#refreshSettingsMenu(): void
	{
		this.settingsMenu.destroy();
		this.initSettingsMenu();
	}

	#getLoader(): Loader
	{
		if (!this.loader)
		{
			this.loader = new Loader({
				color: '#2fc6f6',
				size: 36,
			});
		}

		return this.loader;
	}

	onHide(): void
	{
		if (this.loader)
		{
			this.loader.destroy();
		}
	}

	#hideLoader(): void
	{
		if (this.loader)
		{
			void this.loader.hide();
		}
	}
}

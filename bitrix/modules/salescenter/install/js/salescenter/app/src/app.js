import { ajax as Ajax, Event, Loc, Tag, Text, Type } from 'main.core';
import { replaceCustomMessagePlaceholders } from 'crm.messagesender.editor';
import { EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { MenuManager, Popup } from 'main.popup';
import { rest as Rest } from 'rest.client';
import { Manager } from 'salescenter.manager';
import { Button } from 'ui.buttons';
import { PhoneVerify } from 'bitrix24.phoneverify';
import 'ui.design-tokens';
import 'ui.fonts.opensans';
import { UI } from 'ui.notification';
import { MessageBox } from 'ui.dialogs.messagebox';
import { Vue } from 'ui.vue';
import { VuexBuilder } from 'ui.vue.vuex';
import Chat from './chat';
import { ContextDictionary } from './const/context-dictionary';
import './css/component.css';
import Deal from './deal';
import { ApplicationModel } from './models/application';
import { Backend } from 'landing.backend';
import { DocumentSelectorModel } from './models/document-selector';
import { OrderCreationModel } from './models/ordercreation';
import 'ui.icon-set.actions';
import { MobileAppInstallPopup } from './components/deal-terminal-payment/mobile-app-install-popup';
import { Builder, Dictionary } from 'crm.integration.analytics';
import { sendData } from 'ui.analytics';
import { announceError, announceResult, bindMenuButton, withDialogDefaults, withMenuDefaults } from 'salescenter.a11y';


export class App
{
	constructor(options = {
		dialogId: null,
		sessionId: null,
		lineId: null,
		orderAddPullTag: null,
		landingPublicationPullTag: null,
		landingUnPublicationPullTag: null,
		isFrame: true,
		isOrderPublicUrlAvailable: false,
		isCatalogAvailable: false,
		isOrderPublicUrlExists: false,
		isWithOrdersMode: true,
		documentSelector: DocumentSelectorParams|null,
	})
	{
		this.slider = BX.SidePanel.Instance.getTopSlider();
		this.dialogId = options.dialogId;
		this.sessionId = parseInt(options.sessionId);
		this.lineId = parseInt(options.lineId);
		this.orderAddPullTag = options.orderAddPullTag;
		this.landingPublicationPullTag = options.landingPublicationPullTag;
		this.landingUnPublicationPullTag = options.landingUnPublicationPullTag;
		this.paySystemList = options.paySystemList;
		this.cashboxList = options.cashboxList;
		this.options = options;
		this.isProgress = false;
		this.fillPagesTimeout = false;
		this.disableSendButton = false;
		this.context = '';
		this.fillPagesQueue = [];
		this.ownerTypeId = '';
		this.ownerId = '';
		this.orderId = parseInt(options.orderId);
		this.stageOnOrderPaid = null;
		this.stageOnDeliveryFinished = null;
		this.sendingMethod = '';
		this.sendingMethodDesc = {};
		this.orderPublicUrl = '';
		this.fileControl = options.fileControl;
		this.currencyCode = options.currencyCode;
		this.newCompilationId = null;
		this.assignedById = options.assignedById;
		this.isPhoneConfirmed = options.isPhoneConfirmed;

		if(Type.isString(options.stageOnOrderPaid))
		{
			this.stageOnOrderPaid = options.stageOnOrderPaid;
		}

		if(Type.isString(options.stageOnDeliveryFinished))
		{
			this.stageOnDeliveryFinished = options.stageOnDeliveryFinished;
		}

		if(Type.isBoolean(options.isFrame))
		{
			this.isFrame = options.isFrame;
		}
		else
		{
			this.isFrame = true;
		}

		if(Type.isBoolean(options.isOrderPublicUrlAvailable))
		{
			this.isOrderPublicUrlAvailable = options.isOrderPublicUrlAvailable;
		}
		else
		{
			this.isOrderPublicUrlAvailable = false;
		}

		if(Type.isBoolean(options.isOrderPublicUrlExists))
		{
			this.isOrderPublicUrlExists = options.isOrderPublicUrlExists;
		}
		else
		{
			this.isOrderPublicUrlExists = false;
		}

		if(Type.isString(options.orderPublicUrl))
		{
			this.orderPublicUrl = options.orderPublicUrl;
		}

		if(Type.isBoolean(options.isCatalogAvailable))
		{
			this.isCatalogAvailable = options.isCatalogAvailable;
		}
		else
		{
			this.isCatalogAvailable = false;
		}

		if(Type.isBoolean(options.isWithOrdersMode))
		{
			this.isWithOrdersMode = options.isWithOrdersMode;
		}
		else
		{
			this.isWithOrdersMode = false;
		}

		if(Type.isBoolean(options.disableSendButton))
		{
			this.disableSendButton = options.disableSendButton;
		}

		if(options.ownerTypeId)
		{
			this.ownerTypeId = options.ownerTypeId;
		}

		if(options.ownerId)
		{
			this.ownerId = options.ownerId;
		}

		if(Type.isString(options.context) && options.context.length > 0)
		{
			this.context = options.context;
		}
		else if(this.sessionId && this.dialogId)
		{
			this.context = ContextDictionary.imOpenlines;
		}

		if(Type.isBoolean(options.isPaymentsLimitReached))
		{
			this.isPaymentsLimitReached = options.isPaymentsLimitReached;
		}
		else
		{
			this.isPaymentsLimitReached = false;
		}

		if(!Type.isUndefined(options.sendingMethod))
		{
			this.sendingMethod = options.sendingMethod;
		}
		if(!Type.isUndefined(options.sendingMethodDesc))
		{
			this.sendingMethodDesc = this.options.sendingMethodDesc;
		}

		this.isPaymentCreationAvailable = (
			(this.sessionId > 0 && this.dialogId.length > 0) || (this.ownerTypeId && this.ownerId)
		);
		this.connector = Type.isString(options.connector) ? options.connector : '';

		if (Type.isPlainObject(options.documentSelector))
		{
			this.documentSelector = options.documentSelector;
			this.documentSelector.paymentId = this.options.paymentId;
		}

		Event.ready(() =>
		{
			this.pull = BX.PULL;
			this.initPull();
			this.isSiteExists = Manager.isSiteExists;
		});

		App.initStore()
			.then((result) => this.initTemplate(result))
			.catch((error) => App.showError(error))
		;
	}

	static initStore()
	{
		const builder = new VuexBuilder();

		return builder.addModel(ApplicationModel.create())
			.addModel(OrderCreationModel.create())
			.addModel(DocumentSelectorModel.create())
			.useNamespace(true)
			.build();
	}

	sendMessageAnalytic(): void
	{
		const messageData = this.store.getters['orderCreation/getMessageData'];
		const channelId = messageData?.channelId;
		if (!channelId)
		{
			return;
		}

		const eventData = Builder.Communication.Editor.SendEvent.createDefault(channelId)
			.setSection(Dictionary.SECTION_SALESCENTER_SLIDER)
			.buildData()
		;

		sendData(eventData);
	}

	initPull()
	{
		if(this.pull)
		{
			if(Type.isString(this.orderAddPullTag))
			{
				this.pull.subscribe({
					moduleId: 'salescenter',
					command: this.orderAddPullTag,
					callback: (params) =>
					{
						if(parseInt(params.sessionId) === this.sessionId && params.orderId > 0)
						{
							Manager.showOrdersListAfterCreate(params.orderId);
						}
					},
				});
			}

			if(Type.isString(this.landingPublicationPullTag))
			{
				this.pull.subscribe({
					moduleId: 'salescenter',
					command: this.landingPublicationPullTag,
					callback: (params) =>
					{
						if(parseInt(params.landingId) > 0)
						{
							this.fillPages();
						}
						if(params.hasOwnProperty('isOrderPublicUrlAvailable') && Type.isBoolean(params.isOrderPublicUrlAvailable))
						{
							this.isOrderPublicUrlAvailable = params.isOrderPublicUrlAvailable;
							this.isOrderPublicUrlExists = true;
						}
					},
				});
			}

			if(Type.isString(this.landingUnPublicationPullTag))
			{
				this.pull.subscribe({
					moduleId: 'salescenter',
					command: this.landingUnPublicationPullTag,
					callback: (params) =>
					{
						if(parseInt(params.landingId) > 0)
						{
							this.fillPages();
						}
						if(params.hasOwnProperty('isOrderPublicUrlAvailable') && Type.isBoolean(params.isOrderPublicUrlAvailable))
						{
							this.isOrderPublicUrlAvailable = params.isOrderPublicUrlAvailable;
							this.isOrderPublicUrlExists = true;
						}
					},
				});
			}
		}
	}

	initTemplate(result)
	{
		return new Promise((resolve) =>
		{
			const context = this;
			this.store = result.store;

			this.templateEngine = Vue.create({
				el: document.getElementById('salescenter-app-root'),
				components: {
					'chat': Chat,
					'deal': Deal,
				},
				template:
					this.isPaymentMode()
						? `<deal :key="componentKey" @on-reload="reload"/>`
						: `<chat :key="componentKey" @on-reload="reload"/>`
					,
				store: this.store,
				created()
				{
					this.$app = context;
					this.$nodes = {
						footer: document.getElementById('footer'),
						leftPanel: document.getElementById('left-panel'),
						title: document.getElementById('pagetitle'),
						paymentsLimit: document.getElementById('salescenter-payment-limit-container'),
						orderSelector: document.getElementById('salescenter-app-order-selector'),
					};
					this.initOrderSelector();
					if (context.documentSelector)
					{
						this.$store.commit('documentSelector/fillState', context.documentSelector);
					}

					if (this.$app.options.showCompilationModeSwitcher === 'N')
					{
						this.$store.commit('orderCreation/enableCompilationMode');
					}
				},
				mounted()
				{
					context.announceScreenReady();
					resolve();
				},
				methods: {
					reload(arParams)
					{
						const shouldRestoreFocus = this.$root.$app.isFocusWithinApp(this.$el);
						this.$root.$app.getLoader().show(document.body);

						Ajax.runComponentAction(
							'bitrix:salescenter.app',
							'getComponentResult',
							{
								mode: 'class',
								data: {
									arParams
								}
							}
						).then(function(response) {
							if (response.data)
							{
								this.$root.$app.options = response.data;
								this.$root.$app.orderId = this.$root.$app.options.orderId;
								this.remount(shouldRestoreFocus);

								this.$root.$app.getLoader().hide();
							}
						}.bind(this), () => {
							this.remount(shouldRestoreFocus);
							this.$root.$app.getLoader().hide();

							UI.Notification.Center.notify({
								content: Loc.getMessage('SALESCENTER_DATA_UPDATE_ERROR'),
							});
						});
					},
					remount(shouldRestoreFocus: boolean)
					{
						this.componentKey += 1;
						if (shouldRestoreFocus)
						{
							// The focused element is removed together with the old content.
							this.$nextTick(() => this.$root.$app.restoreFocusAfterReload(this.$el));
						}
					},
					initOrderSelector()
					{
						try
						{
							if
							(
								this.$app.options.orderList.length < 2
								|| this.$app.options.templateMode !== 'create'
								|| !this.$app.options.orderId
							)
							{
								return;
							}

							const orderSelectorBtn = this.$nodes.orderSelector.querySelector('.salescenter-app-order-selector-text');
							if (!orderSelectorBtn)
							{
								return;
							}

							orderSelectorBtn.innerText = Loc.getMessage('SALESCENTER_ORDER_SELECTOR_ORDER_NUM')
								.replace('#ORDER_ID#', this.$app.options.orderId);

							orderSelectorBtn.setAttribute('data-hint', Loc.getMessage('SALESCENTER_ORDER_SELECTOR_TOOLTIP'));

							let popupMenu;
							let menuItems = [];
							this.$app.options.orderList.map(orderId => {
								const orderCaption = Loc.getMessage('SALESCENTER_ORDER_SELECTOR_ORDER_NUM').replace('#ORDER_ID#', orderId);
								menuItems.push({
									text: orderCaption,
									onclick: event => {
										popupMenu.close();
										orderSelectorBtn.innerText = orderCaption;
										this.reload({
											context: this.$app.options.context,
											orderId: orderId,
											ownerTypeId: this.$app.options.ownerTypeId,
											ownerId: this.$app.options.ownerId,
											templateMode: this.$app.options.templateMode,
											mode: this.$app.options.mode,
											initialMode: this.$app.options.initialMode,
										});
									}
								});
							});
							popupMenu = MenuManager.create(withMenuDefaults(
								{
									id: 'deal-order-selector',
									bindElement: orderSelectorBtn,
									items: menuItems,
								},
								Loc.getMessage('SALESCENTER_A11Y_ORDER_MENU_ARIA'),
							));
							bindMenuButton(orderSelectorBtn, popupMenu);

							this.$nodes.orderSelector.classList.remove('is-hidden');
							this.$nodes.orderSelector.addEventListener('click', e => {
								e.preventDefault();
								popupMenu.show();
								BX.UI.Hint.hide();
							});
							Event.bind(orderSelectorBtn, 'keydown', (event) => {
								if (['Enter', ' ', 'ArrowDown'].includes(event.key))
								{
									event.preventDefault();
									popupMenu.show();
								}
							});

							BX.UI.Hint.init(this.$nodes.orderSelector);
						}
						catch (err)
						{
							//
						}
					},
				},
				data() {
					return {
						componentKey: 0,
					};
				},
			});
		});
	}

	closeApplication()
	{
		if(this.slider)
		{
			this.slider.close();
		}
	}

	fillPages()
	{
		return new Promise((resolve) =>
		{
			if(this.isProgress)
			{
				this.fillPagesQueue.push(resolve);
			}
			else
			{
				if(this.fillPagesTimeout)
				{
					clearTimeout(this.fillPagesTimeout);
				}
				this.fillPagesTimeout = setTimeout(() =>
				{
					this.startProgress();
					Rest.callMethod('salescenter.page.list', {}).then((result) => {
						this.store.commit('application/setPages', {pages: result.answer.result.pages});
						this.stopProgress();
						resolve();
						this.fillPagesQueue.forEach((item) =>
						{
							item();
						});
						this.fillPagesQueue = [];
					});
				}, 100);
			}
		});
	}

	announceScreenReady(): void
	{
		// The slider is announced as a dialog while the application is still loading,
		// so the moment it becomes usable is announced separately.
		const title = (document.getElementById('pagetitle')?.textContent ?? '').trim();

		announceResult(
			title === ''
				? Loc.getMessage('SALESCENTER_A11Y_SCREEN_READY_NO_TITLE_ARIA')
				: Loc.getMessage('SALESCENTER_A11Y_SCREEN_READY_ARIA', { '#TITLE#': title }),
		);
	}

	isFocusWithinApp(container: ?HTMLElement): boolean
	{
		const ownerDocument = container?.ownerDocument ?? document;
		const activeElement = ownerDocument.activeElement;
		if (!activeElement || activeElement === ownerDocument.body || activeElement === ownerDocument.documentElement)
		{
			return true;
		}

		return Type.isElementNode(container) && container.contains(activeElement);
	}

	restoreFocusAfterReload(container: ?HTMLElement): void
	{
		if (!Type.isElementNode(container))
		{
			return;
		}

		const ownerDocument = container.ownerDocument;
		const activeElement = ownerDocument.activeElement;
		const isFocusLost = !activeElement
			|| !activeElement.isConnected
			|| activeElement === ownerDocument.body
			|| activeElement === ownerDocument.documentElement
		;
		if (!isFocusLost)
		{
			return;
		}

		const activeMenuLink = container.querySelector('.ui-sidepanel-menu-link[aria-current="page"]');
		if (!activeMenuLink)
		{
			return;
		}

		activeMenuLink.focus({ preventScroll: true });
		if (ownerDocument.activeElement !== activeMenuLink)
		{
			return;
		}

		// ui.a11y noticed the removal of the focused element and may return the focus a frame later
		// to an element remembered before the reload.
		const onRestoreFocus = (event: Event) => {
			if (event.target !== activeMenuLink && ownerDocument.activeElement === activeMenuLink)
			{
				event.preventDefault();
			}
		};
		const onBlur = () => {
			Event.unbind(ownerDocument, 'a11y:restore-focus', onRestoreFocus, { capture: true });
			Event.unbind(activeMenuLink, 'blur', onBlur);
		};
		Event.bind(ownerDocument, 'a11y:restore-focus', onRestoreFocus, { capture: true });
		Event.bind(activeMenuLink, 'blur', onBlur);
	}

	announceOrderResult(phraseCode: string, order: ?Object): void
	{
		const orderNumber = order?.number || order?.id || this.orderId;
		if (!orderNumber)
		{
			return;
		}

		announceResult(Loc.getMessage(phraseCode, { '#ORDER#': orderNumber }));
	}

	static showError(error)
	{
		announceError(App.getErrorText(error));
	}

	static getErrorText(error): string
	{
		if (Type.isString(error))
		{
			return error.trim();
		}

		if (error instanceof Error)
		{
			return error.message.trim();
		}

		if (Type.isArray(error?.errors))
		{
			return error.errors
				.map((item) => (Type.isString(item?.message) ? item.message.trim() : ''))
				.filter((message) => message !== '')
				.join(' ')
			;
		}

		return '';
	}

	getLoader()
	{
		if(!this.loader)
		{
			this.loader = new Loader({size: 200, mode: 'custom'});
		}

		return this.loader;
	}

	showLoader()
	{
		if(this.templateEngine)
		{
			this.getLoader().show(this.templateEngine.$el);
		}
	}

	hideLoader()
	{
		this.getLoader().hide();
	}

	startProgress(buttonEvent = null)
	{
		this.isProgress = true;
		this.templateEngine.$emit('on-start-progress');
		this.showLoader();
		if (Type.isDomNode(buttonEvent))
		{
			buttonEvent.classList.add('ui-btn-wait');
		}
	}

	stopProgress(buttonEvent = null)
	{
		this.isProgress = false;
		this.templateEngine.$emit('on-stop-progress');
		this.hideLoader();
		if (Type.isDomNode(buttonEvent))
		{
			buttonEvent.classList.remove('ui-btn-wait');
		}
	}

	hidePage(page)
	{
		return new Promise((resolve, reject) => {
			let promise;
			if(page.landingId > 0)
			{
				promise = Manager.hidePage(page);
			}
			else
			{
				promise = Manager.deleteUrl(page);
			}
			promise.then(() =>
			{
				this.store.commit('application/removePage', {page});
				resolve();
			}).catch((result) =>
			{
				App.showError(result.answer.error_description);
				reject(result.answer.error_description);
			});
		});
	}

	sendPage(pageId)
	{
		if(this.isProgress)
		{
			return;
		}
		if(this.disableSendButton)
		{
			return;
		}
		const pages = this.store.getters['application/getPages']();
		let page;
		for(let index in pages)
		{
			if(pages.hasOwnProperty(index) && pages[index].id === pageId)
			{
				page = pages[index];
				break;
			}
		}
		let source = 'other';
		if(page.landingId > 0)
		{
			if(parseInt(page.siteId) === parseInt(Manager.connectedSiteId))
			{
				source = 'landing_store_chat';
			}
			else
			{
				source = 'landing_other';
			}
		}
		if(!this.dialogId)
		{
			this.slider.data.set('action', 'sendPage');
			this.slider.data.set('page', page);
			this.slider.data.set('pageId', pageId);
			if(this.context === ContextDictionary.sms)
			{
				this.startProgress();
				BX.Salescenter.Manager.addAnalyticAction({
					analyticsLabel: 'salescenterSendSms',
					context: this.context,
					source: source,
					type: page.isWebform ? 'form' : 'info',
					code: page.code,
				}).then(() =>
				{
					this.stopProgress();
					this.closeApplication();
				});
			}
			else
			{
				this.closeApplication();
			}
			return;
		}
		this.startProgress();

		Ajax.runAction('salescenter.page.send', {
			analyticsLabel: 'salescenterSendChat',
			getParameters: {
				dialogId: this.dialogId,
				context: this.context,
				source: source,
				type: page.isWebform ? 'form' : 'info',
				connector: this.connector,
				code: page.code,
			},
			data: {
				id: pageId,
				options: {
					dialogId: this.dialogId,
					sessionId: this.sessionId,
				},
			}
		}).then(() =>
		{
			this.stopProgress();
			this.closeApplication();
		}).catch((result) =>
		{
			App.showError(result.errors.pop().message);
			this.stopProgress();
		});
	}

	sendCompilation(buttonEvent = null): void
	{
		if (!this.isPaymentCreationAvailable)
		{
			this.closeApplication();

			return;
		}

		if (!this.store.getters['orderCreation/isAllowedSubmit'] || this.isProgress)
		{
			return;
		}

		this.emitGlobalEvent('salescenter.app:onbeforepaymentsend');

		this.startProgress(buttonEvent);

		let options = {
			dialogId: this.dialogId,
			sendingMethod: this.sendingMethod,
			sendingMethodDesc: this.sendingMethodDesc,
			ownerTypeId: this.ownerTypeId,
			ownerId: this.ownerId,
			connector: this.connector,
			sessionId: this.sessionId,
			compilationId: this.newCompilationId,
			editable: this.options.templateMode === 'create',
			messageData: this.getMessageDataForBackend(),
		};

		if (this.stageOnOrderPaid !== null)
		{
			options.stageOnOrderPaid = this.stageOnOrderPaid;
		}
		if (this.stageOnDeliveryFinished !== null)
		{
			options.stageOnDeliveryFinished = this.stageOnDeliveryFinished;
		}

		this.sendCompilationAjaxAction(buttonEvent, options);
	}

	publishShop(): void
	{
		if (!this.isPhoneConfirmed)
		{
			return;
		}

		this.showLoader();

		Backend.getInstance().action('Site::publication', {
			id: Manager.connectedSiteId,
		})
			.then(() => {
				this.slider.reload();
			})
			.catch((data) => {
				this.getLoader().hide();

				if (data.type === 'error' && !Type.isUndefined(data.result[0]))
				{
					const errorCode = data.result[0].error;

					switch (errorCode)
					{
						case 'PUBLIC_SITE_REACHED': {
							Manager.openLimitShopNumberInfoHelper();

							break;
						}

						case 'PUBLIC_SITE_REACHED_FREE': {
							Manager.openFreeTarifInfoHelper();

							break;
						}

						case 'FREE_DOMAIN_IS_NOT_ALLOWED': {
							Manager.openFreeDomenInfoHelper();

							break;
						}

						case 'PHONE_NOT_CONFIRMED': {
							this.showPhoneConfirmPopup();

							break;
						}

						case 'EMAIL_NOT_CONFIRMED': {
							this.showEmailConfirmPopup();

							break;
						}

						default: {
							MessageBox.alert(
								data.result[0].error_description,
							);
						}
					}
				}
			});
	}

	confirmPhoneNumber()
	{
		if (!BX.Type.isObject(PhoneVerify))
		{
			return;
		}

		PhoneVerify
			.getInstance()
			.setEntityType('landing_site')
			.setEntityId(Manager.connectedSiteId)
			.startVerify({
				mandatory: false,
				callback: (verified) => {
					if (verified)
					{
						this.isPhoneConfirmed = true;
						EventEmitter.emit('BX.Salescenter.App::onPhoneConfirmed');
					}
				},
			})
		;
	}

	showPhoneConfirmPopup()
	{
		MessageBox.confirm(
			Loc.getMessage('SALESCENTER_PHONE_CONFIRMATION_POPUP_MESSAGE'),
			Loc.getMessage('SALESCENTER_PHONE_CONFIRMATION_POPUP_TITLE'),
			(messageBox) => {
				messageBox.close();
				this.confirmPhoneNumber();
			},
			Loc.getMessage('SALESCENTER_CONFIRMATION_POPUP_OK_CAPTION'),
			(messageBox) => messageBox.close(),
			Loc.getMessage('SALESCENTER_CONFIRMATION_POPUP_CANCEL_CAPTION'),
		);
	}

	showEmailConfirmPopup()
	{
		MessageBox.confirm(
			Loc.getMessage('SALESCENTER_EMAIL_CONFIRMATION_POPUP_MESSAGE'),
			Loc.getMessage('SALESCENTER_EMAIL_CONFIRMATION_POPUP_TITLE'),
			(messageBox) => {
				messageBox.close();
				Manager.openConfirmEmailInfoHelper();
			},
			Loc.getMessage('SALESCENTER_CONFIRMATION_POPUP_OK_CAPTION'),
			(messageBox) => messageBox.close(),
			Loc.getMessage('SALESCENTER_CONFIRMATION_POPUP_CANCEL_CAPTION'),
		);
	}

	sendCompilationAjaxAction(buttonEvent, options)
	{
		const basketItems = this.store.getters['orderCreation/getBasket']();
		const productIds = basketItems.map((basketItem) => {
			return basketItem.skuId;
		});
		Ajax.runAction('salescenter.compilation.sendCompilation', {
			data: {
				productIds,
				options,
			},
			analyticsLabel: 'salescenterCreateCompilation',
		}).then((result) => {
			this.sendMessageAnalytic();
			this.store.dispatch('orderCreation/resetBasket');
			this.stopProgress(buttonEvent);

			if (result.data && result.data.compilation)
			{
				this.slider.data.set('action', 'sendCompilation');
				this.slider.data.set('compilation', result.data.compilation);
			}

			this.closeApplication();
			this.emitGlobalEvent('salescenter.app:oncompilationcreated');
		}).catch((data) => {
			data.errors.forEach((error) => {
				alert(error.message);
			});
			this.stopProgress(buttonEvent);
			App.showError(data);
		});
	}

	sendShipment(buttonEvent)
	{
		if (!this.isPaymentCreationAvailable)
		{
			this.closeApplication();
			return null;
		}

		if (!this.store.getters['orderCreation/isAllowedSubmit'] || this.isProgress)
		{
			return null;
		}

		this.startProgress(buttonEvent);

		let data = {
			ownerTypeId: this.ownerTypeId,
			ownerId: this.ownerId,
			orderId: this.orderId,
			deliveryId: this.store.getters['orderCreation/getDeliveryId'],
			deliveryPrice: this.store.getters['orderCreation/getDelivery'],
			expectedDeliveryPrice: this.store.getters['orderCreation/getExpectedDelivery'],
			deliveryResponsibleId: this.store.getters['orderCreation/getDeliveryResponsibleId'],
			personTypeId: this.store.getters['orderCreation/getPersonTypeId'],
			shipmentPropValues: this.store.getters['orderCreation/getPropertyValues'],
			deliveryExtraServicesValues: this.store.getters['orderCreation/getDeliveryExtraServicesValues'],
		};

		if (this.stageOnDeliveryFinished !== null)
		{
			data.stageOnDeliveryFinished = this.stageOnDeliveryFinished;
		}

		Ajax.runAction('salescenter.order.createShipment', {
			data: {
				basketItems: this.store.getters['orderCreation/getBasket'](),
				options: data,
			},
			analyticsLabel: 'salescenterCreateShipment',
		}).then((result) =>
		{
			this.store.dispatch('orderCreation/resetBasket');
			this.stopProgress(buttonEvent);

			if (result.data)
			{
				if (result.data.order)
				{
					this.slider.data.set('order', result.data.order);
				}
				if (result.data.deal)
				{
					this.slider.data.set('deal', result.data.deal);
				}
			}

			this.announceOrderResult('SALESCENTER_A11Y_SHIPMENT_CREATED_ARIA', result.data?.order);
			this.closeApplication();
			this.emitGlobalEvent('salescenter.app:onshipmentcreated');
		}).catch((data) =>
		{
			data.errors.forEach((error) => {
				alert(error.message);
			});
			this.stopProgress(buttonEvent);
			App.showError(data);
		});
	}

	sendPayment(buttonEvent, skipPublicMessage = 'n')
	{
		if (!this.isPaymentCreationAvailable)
		{
			this.closeApplication();
			return null;
		}

		if (!this.store.getters['orderCreation/isAllowedSubmit'] || this.isProgress)
		{
			return null;
		}

		// Trigger the message-editor save-flow while the editor is still alive:
		// payment send closes the slider (and destroys the editor) before the
		// `onpaymentcreated` event, so the snapshot must be captured up front.
		this.emitGlobalEvent('salescenter.app:onbeforepaymentsend');

		this.startProgress(buttonEvent);

		const data = {
			dialogId: this.dialogId,
			sendingMethod: this.sendingMethod,
			sendingMethodDesc: this.sendingMethodDesc,
			sessionId: this.sessionId,
			lineId: this.lineId,
			ownerTypeId: this.ownerTypeId,
			orderId: this.orderId,
			ownerId: this.ownerId,
			mode: this.options.mode,
			skipPublicMessage,
			deliveryId: this.store.getters['orderCreation/getDeliveryId'],
			deliveryPrice: this.store.getters['orderCreation/getDelivery'],
			expectedDeliveryPrice: this.store.getters['orderCreation/getExpectedDelivery'],
			deliveryResponsibleId: this.store.getters['orderCreation/getDeliveryResponsibleId'],
			personTypeId: this.store.getters['orderCreation/getPersonTypeId'],
			shipmentPropValues: this.store.getters['orderCreation/getPropertyValues'],
			deliveryExtraServicesValues: this.store.getters['orderCreation/getDeliveryExtraServicesValues'],
			availablePaySystemsIds: this.store.getters['orderCreation/getAvailablePaySystemsIds'],
			connector: this.connector,
			context: this.context,
			currency: this.currencyCode,
			assignedById: this.assignedById,
			messageData: this.getMessageDataForBackend(),
		};

		if (this.documentSelector)
		{
			data.boundDocumentId = this.store.getters['documentSelector/getBoundDocumentId'];
			data.selectedTemplateId = this.store.getters['documentSelector/getSelectedTemplateId'];
		}

		if (this.stageOnOrderPaid !== null)
		{
			data.stageOnOrderPaid = this.stageOnOrderPaid;
		}
		if (this.stageOnDeliveryFinished !== null)
		{
			data.stageOnDeliveryFinished = this.stageOnDeliveryFinished;
		}

		Ajax.runAction('salescenter.order.createPayment', {
			data: {
				basketItems: this.store.getters['orderCreation/getBasket'](),
				options: data,
			},
			analyticsLabel: (this.context === ContextDictionary.deal) ? 'salescenterCreatePaymentSms' : 'salescenterCreatePayment',
			getParameters: {
				dialogId: this.dialogId,
				context: this.context,
				connector: this.connector,
				skipPublicMessage: skipPublicMessage,
			}
		}).then((result) =>
		{
			this.sendMessageAnalytic();
			this.store.dispatch('orderCreation/resetBasket');
			this.stopProgress(buttonEvent);
			if (skipPublicMessage === 'y')
			{
				let notify = {
					content: Loc.getMessage('SALESCENTER_ORDER_CREATE_NOTIFICATION').replace('#ORDER_ID#', result.data.order.number),
				};
				notify.actions = [{
					title: Loc.getMessage('SALESCENTER_VIEW'),
					events: {
						click() {
							Manager.showOrderAdd(result.data.order.id);
						},
					},
				}];
				BX.UI.Notification.Center.notify(notify);
				this.announceOrderResult('SALESCENTER_A11Y_PAYMENT_CREATED_ARIA', result.data.order);
				Manager.showOrdersList({
					orderId: result.data.order.id,
					ownerId: this.ownerId,
					ownerTypeId: this.ownerTypeId,
					context: this.context,
				});
			}
			else
			{
				this.slider.data.set('action', 'sendPayment');
				this.slider.data.set('order', result.data.order);

				if (result.data.deal)
				{
					this.slider.data.set('deal', result.data.deal);
				}

				if (result.data.entity)
				{
					this.slider.data.set('entity', result.data.entity);
				}

				this.announceOrderResult('SALESCENTER_A11Y_PAYMENT_SENT_ARIA', result.data.order);
				this.closeApplication();
			}
			this.emitGlobalEvent('salescenter.app:onpaymentcreated');
		}).catch((data) =>
		{

			data.errors.forEach((error) => {
				top.BX.UI.Notification.Center.notify({
					content: Text.encode(error.message),
					// The error is announced once, by App.showError (assertive).
					announce: false,
				});
			});
			this.stopProgress(buttonEvent);
			App.showError(data);

			if(this.needCloseApplication(data.errors))
			{
				this.closeApplication();
			}
		});
	}

	sendTerminalPayment(buttonEvent)
	{
		if (!this.isPaymentCreationAvailable)
		{
			this.closeApplication();

			return null;
		}

		if (!this.store.getters['orderCreation/isAllowedSubmit'] || this.isProgress)
		{
			return null;
		}

		this.startProgress(buttonEvent);

		const data = {
			ownerTypeId: this.ownerTypeId,
			ownerId: this.ownerId,
			orderId: this.orderId,
			paymentResponsibleId: this.store.getters['orderCreation/getPaymentResponsibleId'],
			context: this.context,
			currency: this.currencyCode,
			assignedById: this.assignedById,
		};

		if (this.stageOnOrderPaid !== null)
		{
			data.stageOnOrderPaid = this.stageOnOrderPaid;
		}

		const isMobileInstalledForResponsible = this.store.getters['orderCreation/isMobileInstalledForResponsible'];

		Ajax.runAction('salescenter.order.createTerminalPayment', {
			data: {
				basketItems: this.store.getters['orderCreation/getBasket'](),
				options: data,
			},
			analyticsLabel: 'salescenterCreateTerminalPayment',
			getParameters: {
				context: this.context,
			},
		}).then((result) => {
			this.store.dispatch('orderCreation/resetBasket');
			this.stopProgress(buttonEvent);
			this.slider.data.set('action', 'sendPayment');
			this.slider.data.set('order', result.data.order);

			if (result.data.deal)
			{
				this.slider.data.set('deal', result.data.deal);
			}

			if (result.data.entity)
			{
				this.slider.data.set('entity', result.data.entity);
			}

			this.announceOrderResult('SALESCENTER_A11Y_TERMINAL_PAYMENT_CREATED_ARIA', result.data.order);

			if (isMobileInstalledForResponsible)
			{
				this.closeApplication();
			}
			else
			{
				this.showMobileAppInstallLinkPopup();
			}

			this.emitGlobalEvent('salescenter.app:onterminalpaymentcreated');
		}).catch((data) => {
			data.errors.forEach((error) => {
				top.BX.UI.Notification.Center.notify({
					content: Text.encode(error.message),
					// The error is announced once, by App.showError (assertive).
					announce: false,
				});
			});
			this.stopProgress(buttonEvent);
			App.showError(data);

			if (this.needCloseApplication(data.errors))
			{
				this.closeApplication();
			}
		});
	}

	showMobileAppInstallLinkPopup()
	{
		const responsiblePhoneNumbers = this.store.getters['orderCreation/getResponsiblePhoneNumbers'];

		(new MobileAppInstallPopup({
			sendersConfig: this.options.senders,
			phoneNumbers: responsiblePhoneNumbers,
			userId: this.store.getters['orderCreation/getPaymentResponsibleId'],
			root: this,
		})).render();
	}

	updateTerminalPayment(buttonEvent)
	{
		if (!this.store.getters['orderCreation/isAllowedSubmit'] || this.isProgress)
		{
			return null;
		}

		this.startProgress(buttonEvent);

		const data = {
			paymentResponsibleId: this.store.getters['orderCreation/getPaymentResponsibleId'],
		};

		Ajax.runAction('salescenter.order.updateTerminalPayment', {
			data: {
				paymentId: this.options.paymentId,
				options: data,
			},
			analyticsLabel: 'salescenterUpdateTerminalPayment',
			getParameters: {
				context: this.context,
			},
		}).then((result) => {
			this.store.dispatch('orderCreation/resetBasket');
			this.stopProgress(buttonEvent);
			this.slider.data.set('action', 'sendPayment');
			this.slider.data.set('order', result.data.order);

			if (result.data.deal)
			{
				this.slider.data.set('deal', result.data.deal);
			}

			if (result.data.entity)
			{
				this.slider.data.set('entity', result.data.entity);
			}

			this.closeApplication();
			this.emitGlobalEvent('salescenter.app:onterminalpaymentupdated');
		}).catch((data) => {
			data.errors.forEach((error) => {
				top.BX.UI.Notification.Center.notify({
					content: Text.encode(error.message),
					// The error is announced once, by App.showError (assertive).
					announce: false,
				});
			});
			this.stopProgress(buttonEvent);
			App.showError(data);

			if (this.needCloseApplication(data.errors))
			{
				this.closeApplication();
			}
		});
	}

	openMobileAppPopup()
	{
		const popupIconClass = this.options.currentLanguage === 'ru' ? 'salescenter-popup-qr__icon --ru' : 'salescenter-popup-qr__icon';

		const titleId = `salescenter-popup-qr-title-${Text.getRandom()}`;

		// the mobile app popup goes here
		const popupContent = Tag.render`
			<div class="salescenter-popup-qr__box">
				<div
					class="salescenter-popup-qr__title"
					id="${titleId}"
				>${Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_TITLE')}</div>
				<div class="salescenter-popup-qr__desc">${Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_DESC')}</div>
				<div class="salescenter-popup-qr__content">
					<div class="salescenter-popup-qr__code"></div>
					<ul class="salescenter-popup-qr__list">
						<li class="salescenter-popup-qr__list_item">${Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_LIST_ITEM_1')}</li>
						<li class="salescenter-popup-qr__list_item">${Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_LIST_ITEM_2')}</li>
						<li class="salescenter-popup-qr__list_item">${Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_LIST_ITEM_3')}</li>
						<li class="salescenter-popup-qr__list_item">${Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_LIST_ITEM_4')}</li>
					</ul>
					<div class="salescenter-popup-qr__icon_box">
						<div class="${popupIconClass}"></div>
					</div>
				</div>
			</div>		
		`;

		const mobilePopup = new Popup(withDialogDefaults({
			className: 'salescenter-popup-qr__wrap',
			ariaLabelledBy: titleId,
			content: popupContent,
			overlay: true,
			closeIcon: true,
			maxWidth: 725,
			autoHide: true,
			cacheable: false,
			buttons: [
				new Button({
					color: Button.Color.PRIMARY,
					text: Loc.getMessage('SALESCENTER_JS_POPUP_CLOSE'),
					onclick: () => {
						mobilePopup.close();
					},
				}),
				new Button({
					color: Button.Color.LINK,
					text: Loc.getMessage('SALESCENTER_TERMINAL_QR_POPUP_BUTTON_ABOUT'),
					onclick: () => {
						Manager.openHowTerminalWorks();
					},
				}),
			],
		}));

		mobilePopup.show();
		this.getQRCode();
	}

	getQRCode()
	{
		const qrNode = document.querySelector('.salescenter-popup-qr__code');

		return new QRCode(qrNode, {
			text: this.options.mobileAppLink,
			width: 143,
			height: 143,
		});
	}

	needCloseApplication(errors)
	{
		let alwaysOpen = errors.filter(error => {
			return error.code < 1 || error.code > 100
		}).length >= 1

		return alwaysOpen === false
	}

	resendPayment(buttonEvent)
	{
		if (!this.isPaymentCreationAvailable)
		{
			this.closeApplication();
			return null;
		}

		if (!this.store.getters['orderCreation/isAllowedSubmit'] || this.isProgress)
		{
			return null;
		}

		this.emitGlobalEvent('salescenter.app:onbeforepaymentsend');

		this.startProgress(buttonEvent);

		const options = {
			sendingMethod: this.sendingMethod,
			sendingMethodDesc: this.sendingMethodDesc,
			stageOnOrderPaid: this.stageOnOrderPaid,
			ownerTypeId: this.ownerTypeId,
			ownerId: this.ownerId,
			messageData: this.getMessageDataForBackend(),
		};
		if (this.documentSelector)
		{
			options.boundDocumentId = this.store.getters['documentSelector/getBoundDocumentId'];
			options.selectedTemplateId = this.store.getters['documentSelector/getSelectedTemplateId'];
		}
		Ajax.runAction('salescenter.order.resendPayment', {
			data: {
				orderId: this.orderId,
				paymentId: this.options.paymentId,
				shipmentId: this.options.shipmentId,
				options,
			},
			getParameters: {
				context: this.context,
			}
		}).then((result) =>
		{
			this.sendMessageAnalytic();
			this.stopProgress(buttonEvent);
			this.closeApplication();
			this.emitGlobalEvent('salescenter.app:onpaymentresend');
		}).catch((data) =>
		{
			data.errors.forEach((error) => {
				alert(error.message);
			});
			this.stopProgress(buttonEvent);
			App.showError(data);
		});
	}
	hideNoPaymentSystemsBanner()
	{
		const userOptionName = this.options.orderCreationOption || false;
		const userOptionKeyName = this.options.paySystemBannerOptionName || false;
		if (userOptionName && userOptionKeyName)
		{
			BX.userOptions.save('salescenter', userOptionName, userOptionKeyName, 'Y');
		}
	}
	getOrdersCount()
	{
		if(this.sessionId > 0)
		{
			return Rest.callMethod('salescenter.order.getActiveOrdersCount', {
				sessionId: this.sessionId
			});
		}
		else
		{
			return new Promise((resolve, reject) => {});
		}
	}

	getPaymentsCount()
	{
		if (this.sessionId > 0)
		{
			return Rest.callMethod('salescenter.order.getActivePaymentsCount', {
				sessionId: this.sessionId
			});
		}
		else
		{
			return new Promise((resolve, reject) => {});
		}
	}

	hasClientContactInfo()
	{
		if (this.options.sendingMethod === 'chat')
		{
			return this.options.dialogId !== '';
		}

		return this.options.contactPhone !== '';
	}

	emitGlobalEvent(eventName, data)
	{
		EventEmitter.emit(eventName, data);
		BX.SidePanel.Instance.postMessage(this.slider, eventName, data);
	}

	isPaymentMode(): boolean
	{
		return this.context === ContextDictionary.deal || this.context === ContextDictionary.smartInvoice || this.context === ContextDictionary.terminalList;
	}

	getMessageDataForBackend(): ?Object
	{
		const messageData = this.store.getters['orderCreation/getMessageData'];
		if (!messageData?.body)
		{
			return messageData;
		}

		let body = messageData.body;
		// in case of double patterns like #LINK#LINK#
		while (body.includes('#LINK#'))
		{
			body = body.replace('#LINK#', '# LINK#');
		}

		return {
			...messageData,
			body: replaceCustomMessagePlaceholders(body, (code) => {
				if (code === 'LINK')
				{
					return '#LINK#';
				}

				return null;
			}),
		};
	}
}

declare type DocumentSelectorParams = {
	boundDocumentId: ?number,
	selectedTemplateId: ?number,
	documents: ?Document[],
	templates: ?Template[],
	templateAddUrl: ?string,
	provider: ?string,
	value: ?number,
};

export type Document = {
	id: number,
	title: string,
	detailUrl: string,
	isWithStamps: boolean,
}

export type Template = {
	id: number,
	title: string,
	documentCreationUrl: string,
	isWithStamps: boolean,
}

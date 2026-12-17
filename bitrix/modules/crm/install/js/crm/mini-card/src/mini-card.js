import { Event, Tag, Type, Text, Loc } from 'main.core';
import { BaseEvent } from 'main.core.events';
import { Popup } from 'main.popup';
import { UI } from 'ui.notification';
import { BitrixVue, type VueCreateAppResult, reactive } from 'ui.vue3';

import { MiniCardComponent } from './components/mini-card-component';
import { MiniCardItem } from './lib/model/mini-card-item';
import { type MiniCardResolver } from './lib/model/mini-card-resolver';
import { EVENTS } from './lib/types/events';

export type MiniCardOptions = {
	miniCardResolver: MiniCardResolver,
	bindElement: HTMLElement,
};

export class MiniCard
{
	#appId: string;
	#destroyed = false;
	#eventHandlers = [];
	#globalHandlers = [];
	#miniCardResolver: MiniCardResolver;
	#bindElement: HTMLElement;

	#application: VueCreateAppResult = null;
	#popup: Popup = null;
	#container: HTMLElement = null;

	#hidePopupTimeout: number | undefined = undefined;
	#showPopupTimeout: number | undefined = undefined;

	#state: {
		appId: string,
		miniCardItem: ?MiniCardItem,
		isLoaded: boolean,
	};

	constructor(options: MiniCardOptions)
	{
		this.#appId = Text.getRandom(16);
		this.#setBindElement(options.bindElement);
		this.#setMiniCardResolver(options.miniCardResolver);

		this.#state = reactive({
			appId: this.#appId,
			miniCardItem: null,
			isLoaded: false,
			popup: null,
		});

		this.#initializeSipManager();
		this.#bindEvents();
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		clearTimeout(this.#showPopupTimeout);
		clearTimeout(this.#hidePopupTimeout);
		this.#eventHandlers.forEach(([element, eventName, handler]) => Event.unbind(element, eventName, handler));
		this.#eventHandlers = [];
		this.#globalHandlers.forEach(([eventName, handler]) => Event.EventEmitter.unsubscribe(eventName, handler));
		this.#globalHandlers = [];
		this.#application?.unmount();
		this.#application = null;
		this.#popup?.destroy();
		this.#popup = null;
		this.#container = null;
		this.#state.popup = null;
	}

	#bindEvent(element: HTMLElement, eventName: string, handler: Function): void
	{
		Event.bind(element, eventName, handler);
		this.#eventHandlers.push([element, eventName, handler]);
	}

	#subscribe(eventName: string, handler: Function): void
	{
		Event.EventEmitter.subscribe(eventName, handler);
		this.#globalHandlers.push([eventName, handler]);
	}

	#setBindElement(bindElement: HTMLElement): void
	{
		if (!Type.isElementNode(bindElement))
		{
			throw new RangeError('BX.Crm.MiniCard: bindElement must be an element node');
		}

		this.#bindElement = bindElement;
	}

	#setMiniCardResolver(miniCardResolver: MiniCardResolver): void
	{
		this.#miniCardResolver = miniCardResolver;
	}

	popup(): Popup
	{
		if (this.#popup !== null)
		{
			return this.#popup;
		}

		this.#popup = new Popup({
			bindElement: this.#bindElement,
			content: this.container(),
			padding: 0,
			closeIcon: true,
			angle: {
				offset: 150,
			},
			offsetLeft: (this.#bindElement.offsetWidth / 2) - 130,
			animation: 'fading',
			autoHide: true,
			events: {
				onBeforeShow: () => {
					if (this.#miniCardResolver.isLoaded())
					{
						this.#state.miniCardItem = this.#miniCardResolver.getMiniCard();
						this.#state.isLoaded = true;

						this.#popup.bindOptions = {
							forceBindPosition: true,
						};
					}
					else
					{
						this.#popup.bindOptions = {
							forceBindPosition: true,
							forceTop: true,
						};
					}

					if (this.#state.isLoaded)
					{
						return;
					}

					void this.#miniCardResolver
						.loadMiniCard()
						.then((miniCard: ?MiniCardItem) => {
							this.#state.miniCardItem = miniCard;
						})
						.catch((response) => {
							if (this.#destroyed)
							{
								return;
							}

							console.error('BX.Crm.MiniCard: Error while resolve mini card element', response.errors);

							UI.Notification.Center.notify({
								content: Text.encode(response.errors[0].message),
								autoHideDelay: 3000,
							});

							this.popup().destroy();
						})
						.finally(() => {
							this.#state.isLoaded = true;
						});
				},
				onClose: () => {
					clearTimeout(this.#showPopupTimeout);
					const event = new BaseEvent({
						data: {
							appId: this.#appId,
						},
					});

					Event.EventEmitter.emit(EVENTS.GLOBAL_ON_CLOSE_MAIN_POPUP, event);
				},
			},
		});

		this.#state.popup = this.#popup;

		this.#bindEvent(this.#popup.getPopupContainer(), 'mouseenter', this.#startShowPopup.bind(this));
		this.#bindEvent(this.#popup.getPopupContainer(), 'mouseleave', this.#startHidePopup.bind(this));

		return this.#popup;
	}

	#bindEvents(): void
	{
		this.#bindEvent(this.#bindElement, 'mouseenter', this.#startShowPopup.bind(this));
		this.#bindEvent(this.#bindElement, 'mouseleave', this.#startHidePopup.bind(this));
		this.#bindEvent(this.#bindElement, 'click', this.#hidePopup.bind(this));
	}

	#startHidePopup(): void
	{
		clearTimeout(this.#showPopupTimeout);
		this.#hidePopupTimeout = setTimeout(() => {
			this.popup().close();
		}, 500);
	}

	#startShowPopup(): void
	{
		clearTimeout(this.#hidePopupTimeout);
		this.#showPopupTimeout = setTimeout(() => {
			if (Type.isDomNode(this.#bindElement) && document.body.contains(this.#bindElement))
			{
				this.popup().show();
			}
		}, 1000);
	}

	#hidePopup(): void
	{
		clearTimeout(this.#showPopupTimeout);
		if (this.popup().isShown())
		{
			this.popup().close();
		}
	}

	container(): HTMLElement
	{
		if (this.#container === null)
		{
			this.#container = Tag.render`
				<div class="crm-mini-card-container"></div>
			`;

			this.application().mount(this.#container);
		}

		return this.#container;
	}

	application(): VueCreateAppResult
	{
		if (this.#application === null)
		{
			this.#application = BitrixVue.createApp(MiniCardComponent, {
				state: this.#state,
			});

			this.#subscribe(EVENTS.GLOBAL_ON_MOUSE_ENTER_CHILD_POPUP, (event: BaseEvent) => {
				const data = event.getData();
				if (data.appId !== this.#appId)
				{
					return;
				}

				this.#startShowPopup();
			});

			this.#subscribe(EVENTS.GLOBAL_ON_MOUSE_LEAVE_CHILD_POPUP, (event: BaseEvent) => {
				const data = event.getData();
				if (data.appId !== this.#appId)
				{
					return;
				}

				this.#startHidePopup();
			});
		}

		return this.#application;
	}

	#initializeSipManager(): void
	{
		if (!window.BXIM || !BX.CrmSipManager)
		{
			return;
		}

		if (!BX.CrmSipManager.messages)
		{
			BX.CrmSipManager.messages = {
				unknownRecipient: Loc.getMessage('CRM_SIP_MGR_UNKNOWN_RECIPIENT'),
				makeCall: Loc.getMessage('CRM_SIP_MGR_MAKE_CALL'),
			};
		}

		const sipMgr = BX.CrmSipManager.getCurrent();

		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		const sessid = BX.bitrix_sessid();

		sipMgr.setServiceUrl(
			'CRM_LEAD',
			`/bitrix/components/bitrix/crm.lead.show/ajax.php?sessid=${sessid}`,
		);

		sipMgr.setServiceUrl(
			'CRM_CONTACT',
			`/bitrix/components/bitrix/crm.contact.show/ajax.php?sessid=${sessid}`,
		);

		sipMgr.setServiceUrl(
			'CRM_COMPANY',
			`/bitrix/components/bitrix/crm.company.show/ajax.php?sessid=${sessid}`,
		);
	}
}

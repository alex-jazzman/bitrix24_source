import { ajax, Event, Loc, Runtime, Type } from 'main.core';
import { BaseCache, MemoryCache } from 'main.core.cache';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { FeaturePromotersRegistry } from 'ui.info-helper';
import 'ui.cnt';
import 'bitrix24.license-widget';
import 'intranet.license-widget';
import 'intranet.widget-loader';
import { PULL } from 'pull.client';

type LicenseButtonOptions = {
	messages: { [key: string]: string },
	counters: {
		awaitingPayment: number,
		failedPayment: number,
		awaitingInvoice: number,
		inCheckout: number,
		highlightIntegrator: number,
	},
	ordersInfo: {
		checkoutPath: string,
		invoicePath: string,
		orderPath: string,
	},
	commonTotalCount: number,
	personalTotalCount: number,
	skeleton: Object,
	isSidePanelDemoLicense: boolean,
	isAdmin: boolean,
	isCloud: boolean,
	infrastructureForm: {
		id: string,
		secCode: string,
	},
	ordersPopup: {
		signature: ?string,
		shouldShow: ?boolean,
	}
};

export class LicenseButton
{
	static #options: LicenseButtonOptions;
	static #buttonWrapper: HTMLElement;
	static #button: HTMLElement;
	static #ordersCount: ?number = null;
	static #cache: BaseCache<any> = new MemoryCache();
	static #isOpening: boolean = false;
	static #hasWidgetContent: boolean = false;

	static init(options: LicenseButtonOptions): void
	{
		this.#cache.delete('widget');
		this.#cache.delete('widgetLoader');
		this.#cache.delete('extension');
		this.#isOpening = false;
		this.#hasWidgetContent = false;
		Loc.setMessage(options.messages);
		this.#options = options;
		this.#buttonWrapper = document.querySelector('[data-id="licenseWidgetWrapper"]');
		this.#button = this.#buttonWrapper.querySelector('button');
		this.#ordersCount = null;
		this.#setEventHandlers(this.#button);

		if (this.#options.isCloud)
		{
			this.#setCounterValue(
				this.#options.personalTotalCount,
				this.#options.commonTotalCount,
				this.#options.counters.highlightIntegrator,
			);
		}

		Event.bind(this.#buttonWrapper, 'click', () => {
			if (this.#options.isCloud)
			{
				LicenseButton.#sendAnalytics({
					tool: 'intranet',
					category: 'header_popup',
					event: 'show',
					c_section: 'top_menu',
				});
			}

			this.#openWidget();
		});
	}

	static #getExtensionWidgetName(): string
	{
		if (this.#options.isCloud)
		{
			return 'bitrix24.license-widget';
		}

		return 'intranet.license-widget';
	}

	static async #openWidget(): Promise<void>
	{
		if (this.#isOpening)
		{
			return;
		}

		if (this.#hasWidgetContent)
		{
			this.#getWidget().show();

			return;
		}

		this.#isOpening = true;
		this.#setAriaExpanded(true);
		this.#getWidgetLoader()
			.createSkeletonFromConfig(this.#options.skeleton)
			.show();

		try
		{
			const [, response] = await Promise.all([
				this.#getExtension(),
				this.#getContent(),
			]);
			this.#showWidget(response);
		}
		catch
		{
			this.#handleLoadError();
		}
		finally
		{
			this.#isOpening = false;
		}
	}

	static #getExtension(): Promise
	{
		return this.#cache.remember('extension', () => {
			return Runtime.loadExtension([this.#getExtensionWidgetName()]);
		});
	}

	static #showWidget(response): void
	{
		this.#getWidgetLoader().clearBeforeInsertContent();
		let licenseData = null;

		if (this.#options.isCloud)
		{
			licenseData = { ...response.data };
			licenseData.loader = this.#getWidgetLoader().getPopup();
			licenseData.wrapper = this.#buttonWrapper;
		}
		else
		{
			licenseData = {
				loader: this.#getWidgetLoader().getPopup(),
				buttonWrapper: this.#buttonWrapper,
				data: response.data,
			};
		}

		const isFirstShow = !this.#hasWidgetContent;
		this.#getWidget().setOptions(licenseData).show();
		this.#hasWidgetContent = true;
		this.#getWidgetLoader().getPopup().adjustPosition();
		if (isFirstShow)
		{
			EventEmitter.emit(EventEmitter.GLOBAL_TARGET, 'BX.Bitrix24.LicenseWidget:firstShow');
		}
	}

	static #handleLoadError(): void
	{
		BX.UI.Accessibility.LiveAnnouncer.announce(
			Loc.getMessage('INTRANET_LICENSE_WIDGET_REFRESH_ERROR'),
			'assertive',
		);

		this.#getWidgetLoader().getPopup().close();
		this.#setAriaExpanded(false);
	}

	static #getWidget(): Object
	{
		return this.#cache.remember('widget', () => {
			if (this.#options.isCloud)
			{
				return BX.Bitrix24.LicenseWidget.getInstance();
			}

			return BX.Intranet.LicenseWidget.getInstance();
		});
	}

	static #getWidgetLoader(): Object
	{
		return this.#cache.remember('widgetLoader', () => {
			const loader = new BX.Intranet.WidgetLoader({
				bindElement: this.#buttonWrapper,
				bindOnClick: false,
				width: 385,
				id: 'bx-license-header-popup',
				ariaLabel: Loc.getMessage('INTRANET_LICENSE_WIDGET_DIALOG_LABEL'),
				focusTrap: {
					initialFocus: 'container',
					restoreFocus: () => this.#button,
				},
			});

			const popup = loader.getPopup();
			popup.subscribe('onShow', () => {
				this.#setAriaExpanded(true);
			});
			popup.subscribe('onClose', () => {
				this.#setAriaExpanded(false);
			});

			return loader;
		});
	}

	static #setAriaExpanded(expanded: boolean): void
	{
		this.#button.setAttribute('aria-expanded', String(expanded));
	}

	static #getContent(): Promise
	{
		if (this.#options.isCloud)
		{
			return ajax.runComponentAction('bitrix:bitrix24.license.widget', 'getData', {
				mode: 'class',
			});
		}

		return ajax.runAction('intranet.license.widget.getContent');
	}

	static #getCounter(): BX.UI.Counter
	{
		return this.#cache.remember('counter', () => {
			return new BX.UI.Counter({
				color: BX.UI.CounterColor.DANGER,
				useAirDesign: true,
				style: BX.UI.CounterStyle.FILLED_ALERT,
			});
		});
	}

	static #getCounterWrapper(): HTMLElement
	{
		return this.#cache.remember('counter-wrapper', () => {
			return this.#buttonWrapper.querySelector('.air-header-button__counter');
		});
	}

	static #setCounterValue(personalTotalCount: number, commonTotalCount: number, highlightIntegrator: number = 0)
	{
		const ordersCount = personalTotalCount + commonTotalCount;
		const value = ordersCount + highlightIntegrator;
		const previousOrdersCount = this.#ordersCount;

		this.#ordersCount = ordersCount;
		this.#updateAccessibleName(ordersCount, highlightIntegrator);

		if (!Type.isNil(previousOrdersCount) && previousOrdersCount !== ordersCount)
		{
			BX.UI.Accessibility.LiveAnnouncer.announce(
				Loc.getMessage('INTRANET_LICENSE_WIDGET_ORDERS_COUNT', {
					'#COUNT#': ordersCount,
				}),
				'polite',
			);
		}

		if (value < 1)
		{
			this.#getCounter().destroy();
			this.#cache.delete('counter');
		}

		if (value > 0 && this.#getCounterWrapper())
		{
			this.#getCounter().update(value);
			this.#getCounter().renderTo(this.#getCounterWrapper());
		}
	}

	static #updateAccessibleName(ordersCount: number = 0, highlightIntegrator: number = 0): void
	{
		const tariffName = this.#button.querySelector('.air-header-button__text')?.textContent?.trim() ?? '';
		const labelParts = [
			Loc.getMessage('INTRANET_LICENSE_WIDGET_TRIGGER_LABEL', {
				'#TARIFF#': tariffName,
			}),
		];

		if (this.#options.isCloud)
		{
			labelParts.push(
				Loc.getMessage('INTRANET_LICENSE_WIDGET_ORDERS_COUNT', {
					'#COUNT#': ordersCount,
				}),
			);

			if (highlightIntegrator > 0)
			{
				labelParts.push(Loc.getMessage('INTRANET_LICENSE_WIDGET_INTEGRATOR_NOTICE'));
			}
		}

		this.#button.setAttribute('aria-label', labelParts.filter(Type.isStringFilled).join('. '));
	}

	static #setEventHandlers(licenseButton: HTMLElement): void
	{
		if (this.#options.isCloud && this.#options.isSidePanelDemoLicense)
		{
			BX.SidePanel.Instance.bindAnchors({
				rules: [
					{
						condition: [
							/\/settings\/license_demo.php/,
						],
						handler(event)
						{
							FeaturePromotersRegistry.getPromoter({ code: 'limit_demo' }).show();
							event.stopPropagation();
							event.preventDefault();
						},
					},
				],
			});
		}

		if (this.#options.isCloud)
		{
			EventEmitter.subscribe(
				EventEmitter.GLOBAL_TARGET,
				'BX.Intranet.LicenseButton:showWidget',
				(event: BaseEvent) => {
					LicenseButton.#sendAnalytics({
						tool: 'intranet',
						category: 'header_popup',
						event: 'show',
						c_section: event.getData()?.c_section ?? 'search',
					});
					this.#openWidget();
				},
			);

			PULL.subscribe({
				moduleId: 'bitrix24',
				command: 'updateCountOrdersAwaitingPayment',
				callback: (params) => {
					this.#updateOptionsFromPull(params);
				},
			});

			EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, 'Bitrix24InfrastructureSlider:show', this.#showInfrastructureSlider.bind(this));
			EventEmitter.subscribe(EventEmitter.GLOBAL_TARGET, 'BX.Bitrix24.LicenseWidget.InviteHintPopup:show', this.#resetHighlightIntegrator.bind(this));
		}

		this.#initUnpaidOrdersPopup(licenseButton);
	}

	static #resetHighlightIntegrator(): void
	{
		this.#options.counters.highlightIntegrator = 0;
		this.#setCounterValue(
			this.#options.personalTotalCount,
			this.#options.commonTotalCount,
			this.#options.counters.highlightIntegrator,
		);
		BX.userOptions.save('bitrix24', 'isIntegratorHighlighted', null, 'Y');
	}

	static #updateOptionsFromPull(params): void
	{
		if (!this.#options.isCloud)
		{
			return;
		}

		if (params.scope === 'common')
		{
			this.#options.commonTotalCount = params.commonTotalCount;

			if (params.commonTotalCount !== 0 && !Type.isNil(params.commonTotalCount))
			{
				this.#options.ordersInfo = params.orders.ordersInfo;
				this.#options.counters.awaitingInvoice = params.orders.awaitingInvoice;
				this.#options.counters.awaitingPayment = params.orders.awaitingPayment;
				this.#options.counters.failedPayment = params.orders.failedPayment;
			}

			this.#setCounterValue(
				this.#options.personalTotalCount,
				params.commonTotalCount,
				this.#options.counters.highlightIntegrator,
			);
		}
		else if (params.scope === 'personal')
		{
			this.#options.personalTotalCount = params.personalTotalCount;

			if (params.personalTotalCount !== 0 && !Type.isNil(params.personalTotalCount))
			{
				this.#options.ordersInfo.checkoutPath = params.orders.checkoutPath;
				this.#options.counters.inCheckout = params.orders.inCheckout;
			}

			this.#setCounterValue(
				params.personalTotalCount,
				this.#options.commonTotalCount,
				this.#options.counters.highlightIntegrator,
			);
		}

		this.#emitOrdersUpdate();
	}

	static #emitOrdersUpdate(): void
	{
		EventEmitter.emit('BX.Bitrix24.Orders:updateOrdersAwaitingPayment', new BaseEvent({
			data: {
				orders: {
					counters: this.#options.counters,
					ordersInfo: this.#options.ordersInfo,
				},
				commonTotalCount: this.#options.commonTotalCount,
				personalTotalCount: this.#options.personalTotalCount,
			},
		}));
	}

	static #showInfrastructureSlider(): void
	{
		const params = this.#options.infrastructureForm;

		BX.SidePanel.Instance.open(
			'bx-infrastructure-slider',
			{
				contentCallback: () => {
					return `<script data-b24-form="inline/${params.id}/${params.secCode}" data-skip-moving="true"></script>`;
				},
				width: 664,
				loader: 'default-loader',
				cacheable: false,
				closeByEsc: false,
				data: { rightBoundary: 0 },
				events: {
					onOpen: () => {
						(function(w, d, u) {
							const s = d.createElement('script');
							s.async = true;
							s.src = `${u}?${Date.now() / 180_000 | 0}`;
							const h = d.getElementsByTagName('script')[0];
							h.parentNode.insertBefore(s, h);
						})(window, document, `https://bitrix24.team/upload/crm/form/loader_${params.id}_${params.secCode}.js`);
					},
					onOpenComplete: () => {
						top.addEventListener('b24:form:send:success', (event) => {
							if (event.detail.object.identification.id === params.id)
							{
								ajax.runComponentAction('bitrix:bitrix24.license.widget', 'setOptionWaitingInfrastructure', {
									mode: 'class',
									data: {},
								});
							}
						});
					},
				},
			},
		);
	}

	static #sendAnalytics(params): void
	{
		// eslint-disable-next-line promise/catch-or-return
		Runtime.loadExtension('ui.analytics').then(({ sendData }) => {
			sendData(params);
		});
	}

	static #initUnpaidOrdersPopup(licenseButton: HTMLElement)
	{
		if (
			this.#options.ordersPopup?.shouldShow
			&& this.#options.isCloud
			&& (this.#options.personalTotalCount + this.#options.commonTotalCount) > 0
		)
		{
			const orders = {
				inCheckout: {
					ordersCount: this.#options.counters.inCheckout,
					path: this.#options.ordersInfo.checkoutPath,
				},
				awaitingPayment: {
					ordersCount: this.#options.counters.awaitingPayment,
					path: this.#options.ordersInfo.checkoutPath,
				},
				awaitingInvoice: {
					ordersCount: this.#options.counters.awaitingInvoice,
					path: this.#options.ordersInfo.invoicePath,
				},
				failedPayment: {
					ordersCount: this.#options.counters.failedPayment,
					path: this.#options.ordersInfo.checkoutPath,
				},
			};

			Runtime.loadExtension(['bitrix24.unpaid-orders-popup', 'ui.banner-dispatcher'])
				.then(({ BannerDispatcher } ) => {
					BannerDispatcher.low.toQueue(async (onDone) => {
						const popup = new BX.Bitrix24.UnpaidOrdersPopup().get(licenseButton, orders);
						if (!popup)
						{
							onDone();

							return;
						}

						popup.subscribe('onClose', () => {
							BX.userOptions.save('bitrix24', 'show_unpaid_orders_popup', null, this.#options.ordersPopup?.signature);

							onDone();
						});

						popup.show();
					});
				});
		}
	}
}

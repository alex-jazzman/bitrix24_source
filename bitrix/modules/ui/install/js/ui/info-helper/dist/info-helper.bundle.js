/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_analytics, ui_buttons, ui_dialogs_messagebox, ui_infoHelper, ui_popupWithHeader, main_loader) {
	'use strict';

	class ProvidersType {
		static SLIDER = 'slider';
		static POPUP = 'popup';
	}

	class ProviderRequestFactory {
		#type;
		#code;
		#featureId;
		static controller = 'ui.infoHelper.getInitParams';
		constructor(configuration) {
			if (configuration.type === ProvidersType.SLIDER || configuration.type === ProvidersType.POPUP) {
				this.#type = configuration.type;
				this.#code = configuration.code ?? null;
				this.#featureId = configuration.featureId ?? null;
			} else {
				throw new Error("Invalid parameter 'type'");
			}
		}
		getRequest() {
			return main_core.ajax.runAction(ProviderRequestFactory.controller, {
				data: {
					type: this.#type,
					code: this.#code,
					currentUrl: window.location.href,
					featureId: this.#featureId
				}
			});
		}
	}

	class Analytics {
		#code;
		#category;
		constructor(code, category) {
			this.#code = code;
			this.#category = category;
		}
		sendByEventName(event, additionalParameter = null) {
			ui_analytics.sendData({
				tool: 'InfoHelper',
				category: this.#category,
				type: this.#code,
				event,
				c_section: new main_core.Uri(document.location.href).getPath(),
				p1: additionalParameter
			});
		}
	}

	class BaseProvider {
		show(code, params) {
			throw new Error('Must be implemented in a child class');
		}
		close() {
			throw new Error('Must be implemented in a child class');
		}
	}

	class PopupProvider extends BaseProvider {
		#dataSource;
		#bindElement;
		#popup = null;
		#code;
		#analytics;
		constructor(config) {
			super();
			if (main_core.Type.isDomNode(config.bindElement)) {
				this.#bindElement = config.bindElement;
			} else {
				throw new Error("Invalid parameter 'bindElement'");
			}
			if (main_core.Type.isString(config.code)) {
				this.#code = config.code;
			} else {
				throw new Error("Invalid parameter 'code'");
			}
			if (config.dataSource && config.dataSource instanceof Promise) {
				this.#dataSource = config.dataSource;
			} else {
				const providerRequestFactoryConfiguration = {
					type: ProvidersType.POPUP,
					code: this.#code,
					featureId: config.featureId
				};
				this.#dataSource = new ProviderRequestFactory(providerRequestFactoryConfiguration).getRequest();
			}
			this.#analytics = new Analytics(config.analytics?.code ?? this.#code, ProvidersType.POPUP);
		}
		show(code, params) {
			this.#getPopup().show();
			this.#analytics.sendByEventName('show');
		}
		close() {
			this.#getPopup().close();
			this.#analytics.sendByEventName('close');
		}
		#getPopup() {
			if (!this.#popup) {
				const analyticsCallbackFunction = (event, additionalParameter) => {
					if (this.#analytics) {
						this.#analytics.sendByEventName(event, additionalParameter);
					}
				};
				this.#popup = new ui_popupWithHeader.PopupWithHeader({
					target: this.#bindElement,
					id: `demo-popup-components-maker-${Math.random()}`,
					width: 370,
					skeletonWidth: 370,
					content: [],
					asyncData: this.#dataSource,
					template: new ui_popupWithHeader.SaleTemplate({
						analyticsCallback: analyticsCallbackFunction
					}),
					analyticsCallback: analyticsCallbackFunction
				});
			}
			return this.#popup;
		}
	}

	class SliderProvider extends BaseProvider {
		#messageHandler = null;
		static #contentError = '';
		#isClosed = false;
		constructor(params = {}) {
			super();
			this.frameUrlTemplate = params.frameUrlTemplate || '';
			this.frameUrl = main_core.Type.isStringFilled(params.frameUrl) ? params.frameUrl : '';
			this.width = main_core.Type.isNumber(params.width) ? params.width : 700;
			this.constructorParams = params;
			if (params.dataSource && params.dataSource instanceof Promise) {
				this.dataSource = params.dataSource;
			} else {
				const providerRequestFactoryConfiguration = {
					type: ProvidersType.SLIDER,
					code: null,
					featureId: params.featureId
				};
				this.dataSource = new ProviderRequestFactory(providerRequestFactoryConfiguration).getRequest();
			}
		}
		__showExternal(code, option) {
			let width = 700;
			const sliderId = `${this.getId()}:${code}`;
			const frame = this.#createFrameNode();
			if (!!option && !!option.width && option.width > 0) {
				width = option.width;
			}
			const contentCallback = slider => {
				return new Promise((resolve, reject) => {
					const providerRequestFactoryConfiguration = {
						type: ProvidersType.SLIDER
					};
					new ProviderRequestFactory(providerRequestFactoryConfiguration).getRequest().then(response => {
						if (!main_core.Type.isStringFilled(this.frameUrlTemplate)) {
							this.frameUrlTemplate = response.data?.frameUrlTemplate ?? '';
						}
						if (!main_core.Type.isStringFilled(this.frameUrlTemplate)) {
							reject(SliderProvider.#contentError);
							return;
						}
						frame.src = this.#buildUrl(code);
						resolve(this.#createContainerNode(this.getLoader(), frame));
					}).catch(() => reject(SliderProvider.#contentError));
				});
			};
			const provider = ui_infoHelper.FeaturePromotersRegistry.getPromoter({
				code
			}).getProvider();
			this.#openSlider({
				id: sliderId,
				contentCallback: contentCallback.bind(this),
				width,
				events: {
					onLoad: () => {
						provider.frameNode = frame;
						provider.frameUrl = frame.src;
						this.showFrame(frame);
					}
				}
			});
		}
		show(code, params) {
			if (this.isOpen()) {
				return;
			}
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			const width = main_core.Type.isNumber(params.width) && params.width > 0 ? params.width : this.width;
			if (!code && !params.featureId && !this.constructorParams.featureId && !this.constructorParams.dataSource) {
				return;
			}
			this.contentCallback = slider => {
				this.#isClosed = false;
				return new Promise((resolve, reject) => {
					if (this.hasOpen) {
						this.bindEvent(this.availableDomainList);
						resolve(this.getContent());
					} else {
						this.dataSource.then(response => {
							const {
								data
							} = response;
							if (data.code) {
								code = data.code;
							}
							if (!main_core.Type.isStringFilled(data.frameUrlTemplate)) {
								reject(SliderProvider.#contentError);
								return;
							}
							this.frameUrlTemplate = data.frameUrlTemplate;
							this.frameUrl = this.#buildUrl(code, params, data);
							if (this.getFrame().src !== this.frameUrl) {
								this.getFrame().src = this.frameUrl;
							}
							if (!this.#isClosed) {
								this.bindEvent(data.availableDomainList);
							}
							this.availableDomainList = data.availableDomainList;
							this.hasOpen = true;
							resolve(this.getContent());
						}).catch(() => reject(SliderProvider.#contentError));
					}
				});
			};
			this.#openSlider({
				id: this.getId(),
				contentCallback: this.contentCallback,
				width,
				events: {
					onLoad: () => this.showFrame(),
					onClose: () => {
						this.#isClosed = true;
						this.unbindEvent();
						if (this.frameNode) {
							this.frameNode.contentWindow?.postMessage({
								action: 'onCloseWidget'
							}, '*');
						}
					}
				}
			});
		}
		bindEvent(availableDomainList) {
			this.unbindEvent();
			this.availableDomainList = availableDomainList;
			this.#messageHandler = event => {
				if (!event.origin || !!event.origin && !availableDomainList.includes(event.origin)) {
					return;
				}
				if (!event.data || !main_core.Type.isObject(event.data)) {
					return;
				}
				const action = Actions[event.data.action];
				if (main_core.Type.isFunction(action)) {
					action(event.data, {
						source: event.source,
						origin: event.origin
					});
				}
			};
			BX.bind(top.window, 'message', this.#messageHandler);
		}
		unbindEvent() {
			if (this.#messageHandler) {
				BX.unbind(top.window, 'message', this.#messageHandler);
				this.#messageHandler = null;
			}
		}
		#openSlider(params) {
			BX.SidePanel.Instance.open(params.id, {
				contentCallback: params.contentCallback,
				width: params.width,
				loader: 'default-loader',
				cacheable: false,
				customRightBoundary: 0,
				events: params.events
			});
		}
		#buildUrl(code, params = {}, data = null) {
			let url = this.frameUrlTemplate.replace(/code/, code);
			const trialableFeatureList = data?.trialableFeatureList;
			if (params.featureId && main_core.Type.isArray(trialableFeatureList)) {
				url = main_core.Uri.addParam(url, {
					featureId: params.featureId,
					trialableFeatureList: trialableFeatureList.join(',')
				});
			}
			return url;
		}
		close() {
			const slider = this.getSlider();
			if (slider && slider.isOpen()) {
				slider.close();
			}
		}
		getContent() {
			if (this.content) {
				return this.content;
			}
			this.content = this.#createContainerNode(this.getLoader(), this.getFrame());
			return this.content;
		}
		#createContainerNode(loader, frame) {
			return BX.create('div', {
				attrs: {
					className: 'info-helper-container',
					id: 'info-helper-container'
				},
				children: [loader, frame]
			});
		}
		getId() {
			return 'ui:info_helper';
		}
		getFrame() {
			if (this.frameNode) {
				return this.frameNode;
			}
			this.frameNode = this.#createFrameNode();
			return this.frameNode;
		}
		hasFrameNode() {
			return main_core.Type.isElementNode(this.frameNode);
		}
		#createFrameNode() {
			return BX.create('iframe', {
				attrs: {
					className: 'info-helper-panel-iframe',
					src: 'about:blank'
				}
			});
		}
		showFrame(frame) {
			if (!frame) {
				frame = this.getFrame();
			}
			setTimeout(() => {
				frame.classList.add('info-helper-panel-iframe-show');
			}, 600);
		}
		getSlider() {
			return BX.SidePanel.Instance.getSlider(this.getId());
		}
		isOpen() {
			return this.getSlider()?.isOpen() ?? null;
		}
		getLoader() {
			if (this.popupLoader) {
				return this.popupLoader;
			}
			const loader = new main_loader.Loader({
				target: BX('info-helper-container'),
				size: 100
			});
			loader.show();
			this.popupLoader = loader.data.container;
			return this.popupLoader;
		}
	}

	function getInfoHelperSettings() {
		return main_core.Extension.getSettings('ui.info-helper');
	}

	class FeaturePromoter {
		#code;
		#provider;
		#options;
		#analytics;
		constructor(options) {
			if (!options.code && !options.featureId) {
				throw new Error("Either the 'code' parameter or the 'featureId' parameter is required");
			}
			this.#options = options;
			this.#options.bindElement = options.bindElement ?? null;
			this.#code = options.code ?? '';
			this.#analytics = options.analytics ?? null;
			this.#provider = this.#createProvider(getInfoHelperSettings());
		}
		getOptions() {
			return this.#options;
		}
		getCode() {
			return this.#code;
		}
		getProvider() {
			return this.#provider;
		}
		getAnalytics() {
			return this.#analytics;
		}
		show(params = {}) {
			return this.#provider.show(this.#code, params);
		}
		close() {
			return this.#provider.close();
		}
		getBindElement() {
			return this.getOptions().bindElement;
		}
		#createProvider(settings) {
			if (main_core.Type.isObject(settings) && settings.popupProviderEnabled && main_core.Type.isDomNode(this.getOptions().bindElement) && (!this.getOptions().featureId || !settings.isUpgradeTariffAvailable)) {
				return new PopupProvider({
					bindElement: this.getOptions().bindElement,
					code: this.#code,
					analytics: this.#analytics,
					featureId: this.getOptions().featureId ?? null
				});
			}
			const provider = new SliderProvider({
				featureId: this.getOptions().featureId ?? null
			});
			ui_infoHelper.InfoHelper.sliderProviderForOldFormat ??= provider;
			return provider;
		}
	}

	class FeaturePromotersRegistry {
		static #promoters = [];
		static register(promoter) {
			if (!FeaturePromotersRegistry.exist(promoter)) {
				FeaturePromotersRegistry.#promoters.push(promoter);
			}
		}
		static exist(promoter) {
			return FeaturePromotersRegistry.#promoters.find(savedPromoter => savedPromoter === promoter);
		}
		static getPromoter(config) {
			let promoter;
			const requested = config;
			FeaturePromotersRegistry.#promoters.forEach(savedPromoter => {
				const saved = savedPromoter.getOptions();
				const keys = new Set([...Object.keys(saved), ...Object.keys(requested)]);
				const isSavedPromoter = [...keys].every(key => saved[key] === requested[key]);
				if (isSavedPromoter) {
					promoter = savedPromoter;
				}
			});
			if (promoter instanceof FeaturePromoter) {
				return promoter;
			}
			promoter = new FeaturePromoter(config);
			FeaturePromotersRegistry.register(promoter);
			return promoter;
		}
		static getLastPromoter() {
			const count = this.#promoters.length;
			return this.#promoters[count - 1] ?? null;
		}
	}

	const getTop = () => main_core.Page.getRootWindow();
	class Actions {
		static ClosePage() {
			BX.SidePanel.Instance.getTopSlider()?.close();
			BX.UI.InfoHelper.close();
		}
		static openPage(data, context) {
			const url = Actions.#getFrameUrl(context);
			if (url) {
				window.location.href = url;
			}
		}
		static openPageInNewTab(data, context) {
			const url = Actions.#getFrameUrl(context);
			if (url) {
				window.open(url, '_blank');
			}
		}
		static reloadParent() {
			BX.UI.InfoHelper.reloadParent();
		}
		static openSlider(data) {
			getTop().BX.SidePanel.Instance.open(data.url);
		}
		static openPriceTable(data) {
			let url = '/settings/license_all.php';
			if (data && data.subscr) {
				url = main_core.Uri.addParam(url, {
					subscr: data.subscr
				});
			}
			Actions.openSlider({
				url
			});
		}
		static openChatWithHead(data) {
			const opener = getTop().BX.Messenger.Public.openChat();
			const analyticData = {
				tool: 'InfoHelper',
				c_section: document.location.href,
				event: 'create_chatforrequest'
			};
			if (data.toolId) {
				main_core.ajax.runAction('intranet.tools.tool.createHeadChat', {
					data: {
						toolId: data.toolId
					}
				}).then(response => {
					opener.then(() => {
						getTop().BX.Messenger.Public.openChat(`chat${response.data.chatId}`);
					});
					analyticData.type = data.toolId;
					analyticData.category = 'tool_off';
					ui_analytics.sendData(analyticData);
				});
			}
			if (data.featureCode) {
				main_core.ajax.runAction('bitrix24.license.upgraderequest.createHeadChat', {
					data: {
						code: data.featureCode
					}
				}).then(response => {
					opener.then(() => {
						getTop().BX.Messenger.Public.openChat(`chat${response.data.chatId}`);
					});
					analyticData.type = data.featureCode;
					analyticData.category = 'limit';
					ui_analytics.sendData(analyticData);
				});
			}
		}
		static openCheckout(data) {
			if (data.tariff) {
				const url = main_core.Uri.addParam('/settings/order/make.php', {
					product: data.period ? data.tariff + data.period : `${data.tariff}12`,
					subscr: data.subscr ?? null
				});
				Actions.openSlider({
					url
				});
			} else if (getInfoHelperSettings().licenseType) {
				const url = main_core.Uri.addParam('/settings/order/make.php', {
					product: `${getInfoHelperSettings().licenseType}12`,
					subscr: data.subscr ?? null
				});
				Actions.openSlider({
					url
				});
			} else {
				Actions.openPriceTable(data);
			}
		}
		static openBaasCheckout(data) {
			const url = main_core.Uri.addParam('/settings/order/make.php', {
				product: `PACKAGE_${data.package}`
			});
			Actions.openSlider({
				url
			});
		}
		static openToolsSettings() {
			Actions.openSlider({
				url: `${getInfoHelperSettings().settingsUrl}?page=tools`
			});
		}
		static openInformer(data) {
			getTop().BX.UI.InfoHelper.__showExternal(data.code, data.option);
		}
		static activateDemoSubscription(data, context) {
			if (data.licenseAgreed === 'Y') {
				const ajaxRestPath = '/bitrix/tools/rest.php';
				const callback = result => {
					const slider = BX.SidePanel.Instance.getTopSlider();
					if ((slider || context?.source) && result.error) {
						Actions.#postToFrame({
							action: 'onActivateDemoSubscriptionResult',
							result
						}, context, () => BX.UI.InfoHelper.sliderProviderForOldFormat?.getFrame().contentWindow);
					}
					if (!result.error) {
						let url = window.location.href;
						url += url.includes('?') ? '&' : '?';
						url += 'feature_promoter=limit_market_trial_active';
						window.location.href = url;
					}
				};
				BX.ajax({
					dataType: 'json',
					method: 'POST',
					url: ajaxRestPath,
					data: {
						action: 'activate_demo',
						sessid: BX.bitrix_sessid()
					},
					onsuccess: callback,
					onfailure(error_type, error) {
						callback({
							error: error_type + (error ? `: ${error}` : '')
						});
					}
				});
			}
		}
		static activateDemoLicense(data, context) {
			return Promise.resolve(main_core.ajax.runAction('ui.infoHelper.activateDemoLicense')).then(response => Actions.#processDemoActivationResponse(response, context), () => Actions.#processDemoActivationResponse({
				data: {
					success: 'N',
					error: {
						message: main_core.Loc.getMessage('UI_INFO_HELPER_DEMO_LICENSE_ACTIVATION_FAILED')
					}
				}
			}, context));
		}
		static #processDemoActivationResponse(response, context) {
			Actions.#notifyDemoActivationResult(response, context);
			if (response.data.success === 'N' && response.data.error) {
				Actions.showDemoActivationError(response.data.error);
			}
			if (response.data.success === 'Y') {
				BX.onCustomEvent('BX.UI.InfoHelper:onActivateDemoLicenseSuccess', {
					result: response
				});
				window.location.reload();
			}
		}
		static #notifyDemoActivationResult(response, context) {
			const message = {
				action: 'onActivateDemoLicenseResult',
				result: response
			};
			if (context?.source) {
				Actions.#postToFrame(message, context);
				return;
			}
			if (!BX.SidePanel?.Instance?.getTopSlider()) {
				return;
			}
			const promoter = FeaturePromotersRegistry.getLastPromoter();
			const provider = promoter?.getProvider();
			const frame = provider instanceof SliderProvider && promoter?.getCode() === 'limit_demo' ? provider.getFrame() : BX.UI.InfoHelper.sliderProviderForOldFormat?.getFrame();
			frame?.contentWindow?.postMessage(message, '*');
		}
		static showDemoActivationError(error) {
			const action = error.customData?.action;
			const hasAction = main_core.Type.isStringFilled(action?.title) && main_core.Type.isStringFilled(action?.code);
			const buttons = hasAction ? [Actions.#getHelperButton(action?.title, action?.code), Actions.#getCloseButton()] : [Actions.#getCloseButton(true)];
			new ui_dialogs_messagebox.MessageBox({
				useAirDesign: true,
				message: error.message,
				title: error.customData?.title,
				buttons,
				popupOptions: {
					closeByEsc: true,
					closeIcon: true
				}
			}).show();
		}
		static #getCloseButton(primary = false) {
			return new ui_buttons.CloseButton({
				color: primary ? ui_buttons.ButtonColor.PRIMARY : ui_buttons.ButtonColor.LINK,
				useAirDesign: true,
				wide: true,
				events: {
					click: button => {
						button.getContext().close();
					}
				}
			});
		}
		static #getHelperButton(title, code) {
			return new ui_buttons.Button({
				color: ui_buttons.ButtonColor.PRIMARY,
				text: title,
				useAirDesign: true,
				wide: true,
				onclick: button => {
					button.getContext().close();
					getTop().BX.Helper.show(`redirect=detail&code=${code}`);
				}
			});
		}
		static openBuySubscriptionPage() {
			main_core.ajax.runAction('ui.infoHelper.getBuySubscriptionUrl').then(response => {
				if (!!response.data && !!response.data.url) {
					if (response.data.action === 'blank') {
						window.open(response.data.url, '_blank');
					} else if (response.data.action === 'redirect') {
						window.location.href = response.data.url;
					}
				}
			});
		}
		static activateTrialFeature(data, context) {
			main_core.ajax.runAction('ui.infoHelper.activateTrialFeature', {
				data: {
					featureId: data.featureId
				}
			}).then(response => {
				const slider = BX.SidePanel.Instance.getTopSlider();
				if (slider || context?.source) {
					Actions.#postToFrame({
						action: 'onActivateTrialFeature',
						result: response
					}, context, () => BX.UI.InfoHelper.sliderProviderForOldFormat?.getFrame().contentWindow);
				}
				if (response.data.success === 'Y') {
					BX.onCustomEvent('BX.UI.InfoHelper:onActivateTrialFeatureSuccess', {
						result: response,
						featureId: data.featureId
					});
				}
			});
		}
		static #postToFrame(message, context, fallback) {
			const source = context?.source;
			if (source) {
				source.postMessage(message, main_core.Type.isStringFilled(context?.origin) ? context.origin : '*');
				return;
			}
			fallback?.()?.postMessage(message, '*');
		}
		static #getFrameUrl(context) {
			const source = context?.source;
			if (source) {
				const documents = new Set([document, getTop().document]);
				for (const doc of documents) {
					const frame = [...doc.querySelectorAll('iframe')].find(item => item.contentWindow === source);
					if (frame && main_core.Type.isStringFilled(frame.src)) {
						return frame.src;
					}
				}
			}
			const legacyUrl = BX.UI.InfoHelper.frameUrl;
			return main_core.Type.isStringFilled(legacyUrl) ? legacyUrl : null;
		}
	}

	class InfoHelper {
		static async activateDemoLicense() {
			return Actions.activateDemoLicense();
		}
		static init(params) {
			this.sliderProviderForOldFormat = new SliderProvider({
				width: 700,
				frameUrlTemplate: params.frameUrlTemplate
			});
		}
		static __showExternal(code, option) {
			if (!this.sliderProviderForOldFormat) {
				this.init({});
			}
			this.sliderProviderForOldFormat?.__showExternal(code, option);
		}
		static show(code, params) {
			if (!main_core.Type.isPlainObject(params)) {
				params = {};
			}
			this.init({});
			this.sliderProviderForOldFormat?.show(code, params);
		}
		static close() {
			this.sliderProviderForOldFormat?.close();
		}
		static getContent() {
			return this.sliderProviderForOldFormat?.getContent();
		}
		static getFrame() {
			return this.sliderProviderForOldFormat?.getFrame();
		}
		static showFrame(frame) {
			this.sliderProviderForOldFormat?.showFrame(frame);
		}
		static getLoader() {
			return this.sliderProviderForOldFormat?.getLoader();
		}
		static getSliderId() {
			return this.sliderProviderForOldFormat?.getId();
		}
		static getSlider() {
			return this.sliderProviderForOldFormat?.getSlider();
		}
		static reloadParent() {
			let slider = false;
			const sliderTop = BX.SidePanel.Instance.getTopSlider();
			if (sliderTop) {
				slider = BX.SidePanel.Instance.getPreviousSlider(sliderTop);
			}
			if (slider) {
				slider.reload();
			} else {
				window.location.reload();
			}
		}
		static isOpen() {
			return this.sliderProviderForOldFormat?.isOpen();
		}
		static isInited() {
			return this.inited;
		}
	}

	class FeaturePromoterAutoBinder {
		static #isLaunch;
		static #attributeName = 'data-feature-promoter';
		static launch() {
			if (!FeaturePromoterAutoBinder.#isLaunch) {
				main_core.Event.bind(document, 'click', FeaturePromoterAutoBinder.#onDocumentClick, {
					capture: true
				});
				FeaturePromoterAutoBinder.#isLaunch = true;
			}
		}
		static #onDocumentClick(event) {
			const target = event.target;
			const selector = `[${FeaturePromoterAutoBinder.#attributeName}]`;
			const element = target?.closest?.(selector);
			const code = element?.getAttribute(FeaturePromoterAutoBinder.#attributeName);
			if (!element || !code) {
				return;
			}
			const onElementClick = elementEvent => {
				main_core.Event.unbind(element, 'click', onElementClick);
				if (elementEvent === event) {
					FeaturePromotersRegistry.getPromoter({
						code,
						bindElement: element
					}).show();
				}
			};
			main_core.Event.bind(element, 'click', onElementClick);
			setTimeout(() => main_core.Event.unbind(element, 'click', onElementClick));
		}
	}

	FeaturePromoterAutoBinder.launch();

	exports.FeaturePromoter = FeaturePromoter;
	exports.FeaturePromotersRegistry = FeaturePromotersRegistry;
	exports.InfoHelper = InfoHelper;

})(this.BX.UI = this.BX.UI || {}, BX, BX.UI.Analytics, BX.UI, BX.UI.Dialogs, BX.UI, BX.UI, BX);
//# sourceMappingURL=info-helper.bundle.js.map

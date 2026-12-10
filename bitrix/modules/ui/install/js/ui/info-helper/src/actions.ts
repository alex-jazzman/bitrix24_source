import { ajax, Loc, Page, Type, Uri } from 'main.core';
import { sendData, type AnalyticsOptions } from 'ui.analytics';
import { Button, ButtonColor, CloseButton } from 'ui.buttons';
import { MessageBox } from 'ui.dialogs.messagebox';

import { FeaturePromotersRegistry } from './feature-promoters-registry';
import { SliderProvider } from './providers/slider-provider';
import { getInfoHelperSettings } from './settings';
import { type FeaturePromoterShowOptions } from './types/configurations';

type DemoActivationErrorAction = {
	title?: string;
	code?: string;
};

type DemoActivationError = {
	message: string;
	customData?: {
		title?: string;
		action?: DemoActivationErrorAction;
	};
};

type ActionResponse = {
	data: {
		success?: 'Y' | 'N';
		error?: DemoActivationError;
		chatId?: number | string;
		url?: string;
		action?: string;
		[key: string]: unknown;
	};
};

type OpenSliderData = { url: string };
type PriceTableData = { subscr?: string } | null | undefined;
type ChatWithHeadData = { toolId?: string; featureCode?: string };
type CheckoutData = { tariff?: string; period?: string; subscr?: string };
type BaasCheckoutData = { package: string };
type InformerData = { code: string; option?: FeaturePromoterShowOptions };
type DemoSubscriptionData = { licenseAgreed?: string };
type DemoSubscriptionResult = { error?: string; [key: string]: unknown };
type TrialFeatureData = { featureId: string };

export type FrameActionContext = {
	source: MessageEventSource | null;
	origin?: string;
};

type ChatAnalyticsData = {
	tool: string;
	c_section: string;
	event: string;
	type?: string;
	category?: string;
};

// Actions run in the parent page and talk to the topmost window of the same host, where BX is the same global.
const getTop = (): Window & { BX: typeof BX } => Page.getRootWindow() as Window & { BX: typeof BX };

export class Actions
{
	static ClosePage(): void
	{
		BX.SidePanel.Instance.getTopSlider()?.close();
		BX.UI.InfoHelper.close();
	}

	static openPage(data?: unknown, context?: FrameActionContext): void
	{
		const url = Actions.#getFrameUrl(context);
		if (url)
		{
			window.location.href = url;
		}
	}

	static openPageInNewTab(data?: unknown, context?: FrameActionContext): void
	{
		const url = Actions.#getFrameUrl(context);
		if (url)
		{
			window.open(url, '_blank');
		}
	}

	static reloadParent(): void
	{
		BX.UI.InfoHelper.reloadParent();
	}

	static openSlider(data: OpenSliderData): void
	{
		getTop().BX.SidePanel.Instance.open(data.url);
	}

	static openPriceTable(data?: PriceTableData): void
	{
		let url = '/settings/license_all.php';

		if (data && data.subscr)
		{
			url = Uri.addParam(url, {
				subscr: data.subscr,
			});
		}

		Actions.openSlider({ url });
	}

	static openChatWithHead(data: ChatWithHeadData): void
	{
		const opener = getTop().BX.Messenger.Public.openChat();
		const analyticData: ChatAnalyticsData = {
			tool: 'InfoHelper',
			c_section: document.location.href,
			event: 'create_chatforrequest',
		};

		if (data.toolId)
		{
			ajax
				.runAction('intranet.tools.tool.createHeadChat', {
					data: {
						toolId: data.toolId,
					},
				})
				.then((response: ActionResponse) => {
					opener.then(() => {
						getTop().BX.Messenger.Public.openChat(`chat${response.data.chatId}`);
					});
					analyticData.type = data.toolId;
					analyticData.category = 'tool_off';
					sendData(analyticData as AnalyticsOptions);
				});
		}

		if (data.featureCode)
		{
			ajax
				.runAction('bitrix24.license.upgraderequest.createHeadChat', {
					data: {
						code: data.featureCode,
					},
				})
				.then((response: ActionResponse) => {
					opener.then(() => {
						getTop().BX.Messenger.Public.openChat(`chat${response.data.chatId}`);
					});
					analyticData.type = data.featureCode;
					analyticData.category = 'limit';
					sendData(analyticData as AnalyticsOptions);
				});
		}
	}

	static openCheckout(data: CheckoutData): void
	{
		if (data.tariff)
		{
			const url = Uri.addParam('/settings/order/make.php', {
				product: data.period ? data.tariff + data.period : `${data.tariff}12`,
				subscr: data.subscr ?? null,
			});
			Actions.openSlider({ url });
		}
		else if (getInfoHelperSettings().licenseType)
		{
			const url = Uri.addParam('/settings/order/make.php', {
				product: `${getInfoHelperSettings().licenseType}12`,
				subscr: data.subscr ?? null,
			});
			Actions.openSlider({ url });
		}
		else
		{
			Actions.openPriceTable(data);
		}
	}

	static openBaasCheckout(data: BaasCheckoutData): void
	{
		const url = Uri.addParam('/settings/order/make.php', {
			product: `PACKAGE_${data.package}`,
		});
		Actions.openSlider({ url });
	}

	static openToolsSettings(): void
	{
		Actions.openSlider({ url: `${getInfoHelperSettings().settingsUrl}?page=tools` });
	}

	static openInformer(data: InformerData): void
	{
		getTop().BX.UI.InfoHelper.__showExternal(data.code, data.option);
	}

	static activateDemoSubscription(data: DemoSubscriptionData, context?: FrameActionContext): void
	{
		if (data.licenseAgreed === 'Y')
		{
			const ajaxRestPath = '/bitrix/tools/rest.php';
			const callback = (result: DemoSubscriptionResult): void => {
				const slider = BX.SidePanel.Instance.getTopSlider();

				if ((slider || context?.source) && result.error)
				{
					Actions.#postToFrame(
						{
							action: 'onActivateDemoSubscriptionResult',
							result,
						},
						context,
						() => BX.UI.InfoHelper.sliderProviderForOldFormat?.getFrame().contentWindow,
					);
				}

				if (!result.error)
				{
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
					sessid: BX.bitrix_sessid(),
				},
				onsuccess: callback,
				onfailure(error_type: string, error?: string)
				{
					callback({ error: error_type + (error ? `: ${error}` : '') });
				},
			});
		}
	}

	static activateDemoLicense(data?: unknown, context?: FrameActionContext): Promise<void>
	{
		return Promise.resolve(ajax.runAction('ui.infoHelper.activateDemoLicense')).then(
			(response: ActionResponse) => Actions.#processDemoActivationResponse(response, context),
			() => Actions.#processDemoActivationResponse({
				data: {
					success: 'N',
					error: {
						message: Loc.getMessage('UI_INFO_HELPER_DEMO_LICENSE_ACTIVATION_FAILED') as string,
					},
				},
			}, context),
		);
	}

	static #processDemoActivationResponse(response: ActionResponse, context?: FrameActionContext): void
	{
		Actions.#notifyDemoActivationResult(response, context);

		if (response.data.success === 'N' && response.data.error)
		{
			Actions.showDemoActivationError(response.data.error);
		}

		if (response.data.success === 'Y')
		{
			BX.onCustomEvent('BX.UI.InfoHelper:onActivateDemoLicenseSuccess', {
				result: response,
			});

			window.location.reload();
		}
	}

	static #notifyDemoActivationResult(response: ActionResponse, context?: FrameActionContext): void
	{
		const message = {
			action: 'onActivateDemoLicenseResult',
			result: response,
		};

		if (context?.source)
		{
			Actions.#postToFrame(message, context);

			return;
		}

		if (!BX.SidePanel?.Instance?.getTopSlider())
		{
			return;
		}

		const promoter = FeaturePromotersRegistry.getLastPromoter();
		const provider = promoter?.getProvider();
		const frame = provider instanceof SliderProvider && promoter?.getCode() === 'limit_demo'
			? provider.getFrame()
			: BX.UI.InfoHelper.sliderProviderForOldFormat?.getFrame();

		frame?.contentWindow?.postMessage(message, '*');
	}

	static showDemoActivationError(error: DemoActivationError): void
	{
		const action = error.customData?.action;
		const hasAction = Type.isStringFilled(action?.title) && Type.isStringFilled(action?.code);

		const buttons = hasAction
			? [Actions.#getHelperButton(action?.title as string, action?.code as string), Actions.#getCloseButton()]
			: [Actions.#getCloseButton(true)];

		new MessageBox({
			useAirDesign: true,
			message: error.message,
			title: error.customData?.title,
			buttons,
			popupOptions: {
				closeByEsc: true,
				closeIcon: true,
			},
		}).show();
	}

	static #getCloseButton(primary: boolean = false): CloseButton
	{
		return new CloseButton({
			color: primary ? ButtonColor.PRIMARY : ButtonColor.LINK,
			useAirDesign: true,
			wide: true,
			events: {
				click: (button) => {
					button.getContext().close();
				},
			},
		});
	}

	static #getHelperButton(title: string, code: string): Button
	{
		return new Button({
			color: ButtonColor.PRIMARY,
			text: title,
			useAirDesign: true,
			wide: true,
			onclick: (button) => {
				button.getContext().close();
				getTop().BX.Helper.show(`redirect=detail&code=${code}`);
			},
		});
	}

	static openBuySubscriptionPage(): void
	{
		ajax.runAction('ui.infoHelper.getBuySubscriptionUrl').then((response: ActionResponse) => {
			if (!!response.data && !!response.data.url)
			{
				if (response.data.action === 'blank')
				{
					window.open(response.data.url, '_blank');
				}
				else if (response.data.action === 'redirect')
				{
					window.location.href = response.data.url;
				}
			}
		});
	}

	static activateTrialFeature(data: TrialFeatureData, context?: FrameActionContext): void
	{
		ajax
			.runAction('ui.infoHelper.activateTrialFeature', {
				data: {
					featureId: data.featureId,
				},
			})
			.then((response: ActionResponse) => {
				const slider = BX.SidePanel.Instance.getTopSlider();
				if (slider || context?.source)
				{
					Actions.#postToFrame(
						{
							action: 'onActivateTrialFeature',
							result: response,
						},
						context,
						() => BX.UI.InfoHelper.sliderProviderForOldFormat?.getFrame().contentWindow,
					);
				}

				if (response.data.success === 'Y')
				{
					BX.onCustomEvent('BX.UI.InfoHelper:onActivateTrialFeatureSuccess', {
						result: response,
						featureId: data.featureId,
						// featureId: this.featureId
					});
				}
			});
	}

	/**
	 * Answers the frame that sent the action; without a sender (a direct call) uses the legacy guess.
	 */
	static #postToFrame(
		message: Record<string, unknown>,
		context?: FrameActionContext,
		fallback?: () => Window | null | undefined,
	): void
	{
		const source = context?.source as Window | null | undefined;
		if (source)
		{
			// The frame may have navigated elsewhere while the request was running.
			source.postMessage(message, Type.isStringFilled(context?.origin) ? context.origin : '*');

			return;
		}

		fallback?.()?.postMessage(message, '*');
	}

	static #getFrameUrl(context?: FrameActionContext): string | null
	{
		const source = context?.source;
		if (source)
		{
			const documents = new Set([document, getTop().document]);
			for (const doc of documents)
			{
				const frame = [...doc.querySelectorAll('iframe')].find((item) => item.contentWindow === source);
				if (frame && Type.isStringFilled(frame.src))
				{
					return frame.src;
				}
			}
		}

		const legacyUrl = BX.UI.InfoHelper.frameUrl;

		return Type.isStringFilled(legacyUrl) ? legacyUrl : null;
	}
}

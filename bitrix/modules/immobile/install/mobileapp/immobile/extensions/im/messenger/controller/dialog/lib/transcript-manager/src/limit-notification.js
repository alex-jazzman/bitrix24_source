/**
 * @module im/messenger/controller/dialog/lib/transcript-manager/src/limit-notification
 */
jn.define('im/messenger/controller/dialog/lib/transcript-manager/src/limit-notification', (require, exports, module) => {
	const { Type } = require('type');
	const { inAppUrl } = require('in-app-url');
	const { Loc } = require('im/messenger/loc');
	const { parser } = require('im/messenger/lib/parser');
	const { Notification } = require('im/messenger/lib/ui/notification');

	// an exhausted AI resource is named by one family of codes: the engine builds the last kind of it
	// out of the code of a promo, so the family is told by the prefix
	const AI_LIMIT_ERROR_PREFIX = 'LIMIT_IS_EXCEEDED';
	const AI_LIMIT_BAAS_ERROR_CODE = 'LIMIT_IS_EXCEEDED_BAAS';
	const AI_LIMIT_SUBSCRIPTION_LINK = '/online/?FEATURE_PROMOTER=limit_subscription_market_access_buy_marketplus';

	/**
	 * @param {?string} errorCode
	 * @return {boolean}
	 */
	const isAiLimitError = (errorCode) => Type.isStringFilled(errorCode) && errorCode.startsWith(AI_LIMIT_ERROR_PREFIX);

	/**
	 * @desc The offer of the subscription with its link as BBCode: the text the transcript of a voice
	 * message shows for LIMIT_IS_EXCEEDED_BAAS.
	 * @return {string}
	 */
	const getAiLimitSubscriptionText = () => Loc.getMessageWithCopilotBotName(
		'IMMOBILE_ELEMENT_DIALOG_MESSAGE_FILE_TRANSCRIPT_BAAS_LIMIT_ERROR_MSGVER_1',
		{
			'#LINK#': `[URL=${AI_LIMIT_SUBSCRIPTION_LINK}]`,
			'#/LINK#': '[/URL]',
		},
	);

	const defaultSeams = {
		showToast: (params) => Notification.showToastWithParams(params),
		openUrl: (url) => inAppUrl.open(url),
		hasRoute: (url) => Boolean(inAppUrl.findRoute(url)),
	};

	/**
	 * @desc The page the notification leads to: the slider the server named when the app has a screen
	 * for it, else the subscription. A slider without a route would open as a bare portal page.
	 * @param {?object} customData
	 * @param {(url: string) => boolean} [hasRoute]
	 * @return {string}
	 */
	const getAiLimitLink = (customData, hasRoute = defaultSeams.hasRoute) => {
		const sliderCode = customData?.sliderCode;
		if (!Type.isStringFilled(sliderCode))
		{
			return AI_LIMIT_SUBSCRIPTION_LINK;
		}

		const sliderLink = `/online/?FEATURE_PROMOTER=${encodeURIComponent(sliderCode)}`;

		return hasRoute(sliderLink) ? sliderLink : AI_LIMIT_SUBSCRIPTION_LINK;
	};

	/**
	 * @desc A spent AI limit: the message of the server when it sent one (customData.msgForIm), else the
	 * offer of the subscription; a tap leads to the slider of the server or to the subscription.
	 * @param {object} error
	 * @param {string} error.errorCode a code of the LIMIT_IS_EXCEEDED family
	 * @param {?object} [error.customData]
	 * @param {object} [seams]
	 * @param {(params: ShowToastParams) => void} [seams.showToast]
	 * @param {(url: string) => void} [seams.openUrl]
	 * @param {(url: string) => boolean} [seams.hasRoute] the app has a registered screen for the url
	 */
	const showAiLimitNotification = ({ customData = null } = {}, seams = {}) => {
		const { showToast, openUrl, hasRoute } = { ...defaultSeams, ...seams };

		const serverMessage = customData?.msgForIm;
		const text = Type.isStringFilled(serverMessage) ? serverMessage : getAiLimitSubscriptionText();
		const link = getAiLimitLink(customData, hasRoute);

		showToast({
			message: parser.simplify({ text }),
			shouldCloseOnTap: true,
			onTap: () => openUrl(link),
		});
	};

	module.exports = {
		AI_LIMIT_BAAS_ERROR_CODE,
		AI_LIMIT_SUBSCRIPTION_LINK,
		isAiLimitError,
		getAiLimitLink,
		getAiLimitSubscriptionText,
		showAiLimitNotification,
	};
});

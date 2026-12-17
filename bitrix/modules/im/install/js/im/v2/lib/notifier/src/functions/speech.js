import { Loc, Runtime } from 'main.core';

import { Logger } from 'im.v2.lib.logger';

import { showNotification } from '../utils/notification';

const AI_ERROR_HANDLER_EXTENSION = 'ai.ajax-error-handler';
const INFO_HELPER_EXTENSION = 'ui.info-helper';

// the dictation of the agent chat goes to the AI under a context of its own (`DictationManager`)
const DICTATION_CONTEXT_ID = 'chat_dictation';

// the baas limit is not a tariff of the portal but a service of the ai module, and the offer of it is
// the module's own: it alone knows what to show and where
const BAAS_LIMIT_ERROR_CODE = 'LIMIT_IS_EXCEEDED_BAAS';

// the slider of spent AI requests - the offer the portal showed for a limit of the copilot before
// there was a dictation. The server names a slider only when it has one to name: without a promo the
// engine spells the limit as the bare `LIMIT_IS_EXCEEDED` and sends no data with it at all, and the
// way out of the balloon has to lead somewhere all the same
const DEFAULT_LIMIT_SLIDER_CODE = 'limit_copilot_requests';

// the data the engine puts into a refusal by limit: what of it is filled depends on the tariff and
// on the zone of the portal
type AiLimitData = {
	sliderCode?: string,
	showSliderWithMsg?: boolean | string,
	vibePlusLimitState?: string,
};

// the state the engine of the ai module names for a portal on the top Vibe+ tariff
const VIBE_PLUS_TECHNICAL_LIMIT_STATE = 'TechnicalLimit';

const isTechnicalLimit = (customData: ?AiLimitData): boolean => {
	return customData?.vibePlusLimitState === VIBE_PLUS_TECHNICAL_LIMIT_STATE;
};

/**
 * Which slider a spent limit leads to is named by the server: it differs by tariff and by zone
 * (ERR-005). The baas limit is the one refusal the ai module answers by an offer of its own, and it
 * alone brings the extension of that module over: an ordinary limit is a slider of the portal and
 * nothing else.
 */
const showLimitOffer = async (errorCode: string, customData: ?AiLimitData): Promise<void> => {
	try
	{
		if (errorCode === BAAS_LIMIT_ERROR_CODE)
		{
			const { AjaxErrorHandler } = await Runtime.loadExtension(AI_ERROR_HANDLER_EXTENSION);

			AjaxErrorHandler.handleTextGenerateError({
				errorCode,
				sliderCode: customData?.sliderCode,
				showSliderWithMsg: customData?.showSliderWithMsg,
				vibePlusLimitState: customData?.vibePlusLimitState,
				// the balloon has no element of its own to hang a widget on, so the baas limit is
				// offered by a slider as well
				baasOptions: { context: DICTATION_CONTEXT_ID, useSlider: true },
			});

			return;
		}

		const { FeaturePromotersRegistry } = await Runtime.loadExtension(INFO_HELPER_EXTENSION);
		FeaturePromotersRegistry
			.getPromoter({ code: customData?.sliderCode ?? DEFAULT_LIMIT_SLIDER_CODE })
			.show()
		;
	}
	catch (error)
	{
		Logger.error('SpeechNotifier: the offer of the subscription did not load', error);
	}
};

/**
 * A portal on the top Vibe+ tariff has nothing left to buy: the limit of it is technical, and both the
 * subscription and the text about spent free requests would be about something else. Which of the two
 * a refusal is, its own data says, so the balloon is shown at once: the panel of the input has already
 * gone back to its usual look, and a dictation that was dropped without a word is all the user sees
 * until it appears.
 */
const showLimitNotification = (errorCode: string, customData: ?AiLimitData): void => {
	if (isTechnicalLimit(customData))
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_DICTATION_LIMIT_TECHNICAL'));

		return;
	}

	showNotification(Loc.getMessage('IM_NOTIFIER_DICTATION_LIMIT'), {
		actions: [{
			title: Loc.getMessage('IM_NOTIFIER_DICTATION_LIMIT_ACTION'),
			events: { click: () => showLimitOffer(errorCode, customData) },
		}],
	});
};

export const SpeechNotifier = {
	onRecognitionError(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_AUDIO_INPUT_ERROR'));
	},

	// The dictation of the agent chat tells its refusals apart: a voice that was not made out is
	// dictated again, a recognition that never came back is repeated, and a service that is down is
	// waited out or typed around. The failure of the browser dictation above is left alone - it
	// belongs to the other chats, which recognize speech in the browser itself.
	onDictationEmpty(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_DICTATION_EMPTY'));
	},

	onDictationUnavailable(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_DICTATION_UNAVAILABLE'));
	},

	onDictationMicrophoneDenied(recordingCode: string): void
	{
		const phrase = recordingCode === 'accessDeniedBySystem'
			? 'IM_NOTIFIER_DICTATION_MICROPHONE_DENIED_BY_SYSTEM'
			: 'IM_NOTIFIER_DICTATION_MICROPHONE_DENIED';
		showNotification(Loc.getMessage(phrase));
	},

	onDictationFailed(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_DICTATION_FAILED'));
	},

	onDictationTimeout(): void
	{
		showNotification(Loc.getMessage('IM_NOTIFIER_DICTATION_TIMEOUT'));
	},

	// the only refusal the messenger cannot lift by itself, so the balloon carries the way out with it -
	// unless there is none to carry, and then it says what the refusal really is. The extension of the
	// ai module is loaded behind the way out and not before the balloon
	onDictationLimitExceeded(errorCode: string, customData: ?AiLimitData): void
	{
		showLimitNotification(errorCode, customData);
	},
};

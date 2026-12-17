/**
 * @module im/messenger/lib/promotion/src/entities/dictation
 */
jn.define('im/messenger/lib/promotion/src/entities/dictation', (require, exports, module) => {
	const { AhaMoment } = require('ui-system/popups/aha-moment');
	const { Promo } = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('promotion', 'DictationPromotion');

	const TEST_ID = 'dictation-aha';
	const SHOW_DELAY = 300;

	// A target is supplied only after the input panel registered the rendered button.
	const TARGET_REFS = Object.freeze({
		ios: null,
		android: null,
	});

	/**
	 * @typedef {object} DictationPromotionQueue the part of Promotion the onboarding uses
	 * @property {(params: {promoId: string, callback: () => any}) => void} addToPromoQueue
	 * @property {(promoId: string) => void} onReadPromo
	 * @property {(callbackData?: PromotionCallbackData) => void} onShowPromoCallback
	 */

	/**
	 * @class DictationPromotion
	 * @desc The hint at the dictation button of the chat with the copilot. The promo is one record
	 * with the web and is marked read only once the popup is on the screen; a show that never got
	 * there only releases the queue.
	 */
	class DictationPromotion
	{
		/**
		 * @param {object} options
		 * @param {DictationPromotionQueue} options.promotion
		 * @param {?string} [options.targetRef]
		 * @param {() => boolean} [options.canShow]
		 * @param {() => void} [options.onSkipped]
		 * @param {string} [options.platform]
		 * @param {Partial<Record<string, ?string>>} [options.targetRefs]
		 * @param {(props: object) => ?AhaMomentController} [options.showAhaMoment]
		 * @return {boolean} whether the promo was put into the queue
		 */
		static request({
			promotion,
			targetRef: registeredTargetRef = null,
			canShow,
			onSkipped = () => {},
			platform = Application.getPlatform(),
			targetRefs = TARGET_REFS,
			showAhaMoment = (props) => AhaMoment.show(props),
		})
		{
			const targetRef = registeredTargetRef ?? targetRefs[platform] ?? null;
			if (!targetRef || !promotion)
			{
				logger.log('request: skipped, the dictation button has no spotlight id on', platform);

				return false;
			}

			promotion.addToPromoQueue({
				promoId: Promo.copilotDictation,
				callback: () => DictationPromotion.show({
					targetRef,
					canShow,
					onSkipped,
					showAhaMoment,
					onRead: () => promotion.onReadPromo(Promo.copilotDictation),
					onFinish: () => promotion.onShowPromoCallback(),
				}),
			});

			return true;
		}

		/**
		 * @param {object} options
		 * @param {string} options.targetRef
		 * @param {() => boolean} [options.canShow]
		 * @param {() => void} [options.onSkipped]
		 * @param {() => void} options.onRead
		 * @param {() => void} options.onFinish
		 * @param {(props: object) => ?AhaMomentController} options.showAhaMoment
		 */
		static show({ targetRef, canShow, onSkipped = () => {}, onRead, onFinish, showAhaMoment })
		{
			try
			{
				showAhaMoment({
					targetRef,
					testId: TEST_ID,
					delay: SHOW_DELAY,
					canShow,
					description: Loc.getMessage('IMMOBILE_MESSENGER_PROMO_COPILOT_DICTATION_DESCRIPTION'),
					disableHideByOutsideClick: false,
					closeButton: false,
					onShow: () => onRead(),
					onHide: () => onFinish(),
					onShowSkipped: (error) => {
						logger.log('show: skipped', error);
						onSkipped();
						onFinish();
					},
				});
			}
			catch (error)
			{
				logger.error('show catch:', error);
				onSkipped();
				onFinish();
			}
		}
	}

	module.exports = { DictationPromotion };
});

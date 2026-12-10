/**
 * @module im/messenger/lib/promotion/src/entities/scheduled-message
 */
jn.define('im/messenger/lib/promotion/src/entities/scheduled-message', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { AhaMoment } = require('ui-system/popups/aha-moment');

	const { Promo, ScheduledMessageEntryPointId } = require('im/messenger/const');

	const AUTO_CLOSE_AHA_MOMENT_TIMER = 5000;
	const SHOW_DELAY = 300;

	// the target of this name is registered by the text field itself, see DialogTextField.show()
	const TARGET_REF = ScheduledMessageEntryPointId.inputButton;

	/**
	 * @class ScheduledMessagePromotion
	 */
	class ScheduledMessagePromotion
	{
		/**
		 * @param {(data: PromotionCallbackData) => any} actionCallback
		 */
		static showInputButton(actionCallback = () => {})
		{
			AhaMoment.show({
				testId: 'scheduled-message-input-button-aha',
				targetRef: TARGET_REF,
				description: Loc.getMessage('IMMOBILE_MESSENGER_PROMO_SCHEDULED_MESSAGE_DESCRIPTION'),
				closeButton: false,
				delay: SHOW_DELAY,
				autoCloseDelay: AUTO_CLOSE_AHA_MOMENT_TIMER,
				// over the chat an outside tap fires on the very redraw that follows the opening,
				// and the hint disappears in the same frame it appears in
				disableHideByOutsideClick: true,
				onHide: () => {
					actionCallback({ read: true, promoId: Promo.scheduledMessage });
				},
				// a moment that never reached the screen must not burn the promo
				onShowSkipped: () => {
					actionCallback({ read: false });
				},
			});
		}
	}

	module.exports = {
		ScheduledMessagePromotion,
	};
});

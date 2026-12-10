/**
 * @module im/messenger/controller/dialog/lib/helper/text
 */
jn.define('im/messenger/controller/dialog/lib/helper/text', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');
	const { Icon } = require('assets/icons');
	const { copyToClipboard } = require('utils/copy');

	const { parser } = require('im/messenger/lib/parser');
	const { Notification } = require('im/messenger/lib/ui/notification');

	/**
	 * @class DialogTextHelper
	 */
	class DialogTextHelper
	{
		/**
		 * @desc The text is a BBCode source, so it is turned into what the message shows before the write.
		 * @param {string} clipboardText
		 * @param {CopyConfirmationOptions} [options]
		 * @param {boolean} [forceCopy]
		 * @return {Promise<void>}
		 */
		static copyToClipboard(clipboardText, options = {}, forceCopy = false)
		{
			const text = Type.isStringFilled(clipboardText) ? clipboardText : '';

			return DialogTextHelper.copyDisplayedTextToClipboard(parser.prepareCopy({ text }), options, forceCopy);
		}

		/**
		 * @desc The text is already what the user sees, so it goes to the clipboard letter for letter:
		 * a second pass of the BBCode rules would eat the brackets the message showed as they are.
		 * @param {string} clipboardText
		 * @param {CopyConfirmationOptions} [options]
		 * @param {boolean} [forceCopy]
		 * @return {Promise<void>}
		 */
		static copyDisplayedTextToClipboard(clipboardText, options = {}, forceCopy = false)
		{
			const text = Type.isStringFilled(clipboardText) ? clipboardText : '';

			return copyToClipboard(text, undefined, false, forceCopy)
				.then(() => {
					DialogTextHelper.showCopyConfirmation(options);
				})
				.catch(console.error)
			;
		}

		/**
		 * @param {CopyConfirmationOptions} [options]
		 */
		static showCopyConfirmation(options = {})
		{
			const {
				notificationText = null,
				notificationIcon = null,
				parentWidget = PageManager,
				toastOffset = null,
			} = options;

			const toastParams = {
				icon: notificationIcon instanceof Icon ? notificationIcon : Icon.COPY,
				message: notificationText ?? Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HELPER_TEXT_MESSAGE_COPIED'),
				offset: toastOffset,
			};

			Notification.showToastWithParams(toastParams, parentWidget);
		}
	}

	module.exports = { DialogTextHelper };
});

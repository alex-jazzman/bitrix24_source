/**
 * @module im/messenger/controller/dialog/lib/sticker/src/notifier
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/notifier', (require, exports, module) => {
	const { Type } = require('type');
	const { Icon } = require('assets/icons');

	const { Loc } = require('im/messenger/loc');
	const { ErrorType } = require('im/messenger/const');
	const { Notification } = require('im/messenger/lib/ui/notification');

	const { StickerRefusalText } = require('im/messenger/controller/dialog/lib/sticker/src/utils/refusal');

	/**
	 * Every surface of the feature lives in a widget of its own, and a toast is drawn inside the
	 * widget it is given: one told without it goes to the screen under the open form and is never
	 * seen. So every reason carries the widget it belongs to.
	 *
	 * @class StickerNotifier
	 */
	class StickerNotifier
	{
		/**
		 * @param {LayoutWidget} [layoutWidget] the widget the toast is drawn in
		 */
		static showUnknownError(layoutWidget = null)
		{
			Notification.showErrorToast({}, layoutWidget);
		}

		/**
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showPackLinkedSuccess(layoutWidget = null)
		{
			Notification.showToastWithParams({
				message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_LINKED_SUCCESS_TOAST'),
				icon: Icon.CIRCLE_CHECK,
			}, layoutWidget);
		}

		/**
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showPackUnlinkedSuccess(layoutWidget = null)
		{
			Notification.showToastWithParams({
				message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_UNLINKED_SUCCESS_TOAST'),
				icon: Icon.CIRCLE_CHECK,
			}, layoutWidget);
		}

		/**
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showRenamePackError(layoutWidget = null)
		{
			Notification.showErrorToast({
				message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_RENAME_ERROR'),
			}, layoutWidget);
		}

		/**
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showDeleteStickersError(layoutWidget = null)
		{
			Notification.showErrorToast({
				message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_DELETE_STICKERS_ERROR'),
			}, layoutWidget);
		}

		/**
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showMaxPackSizeToast(layoutWidget = null)
		{
			Notification.showErrorToast({
				message: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_STICKER_PACK_MAX_PACK_SIZE_TOAST'),
			}, layoutWidget);
		}

		/**
		 * Uploads are refused one by one, so a single answer can carry several reasons at once;
		 * every reason is told once, no matter how many files it hit. A refusal this side cannot
		 * name is still told about.
		 *
		 * @param {Array<StickerRefusal>} refusals
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showRefusals(refusals, layoutWidget = null)
		{
			if (!Type.isArrayFilled(refusals))
			{
				return;
			}

			const codes = new Set(refusals.map((refusal) => refusal?.code));
			if (codes.delete(ErrorType.networkError))
			{
				Notification.showOfflineToast({}, layoutWidget);
			}

			const messages = new Set([...codes].map((code) => StickerRefusalText.getMessage(code)));
			messages.forEach((message) => Notification.showErrorToast({ message }, layoutWidget));
		}

		/**
		 * A refusal of the uploader carries a code of its own only sometimes: an upload that never
		 * started brings an exception instead of a server answer, and its message is all there is.
		 *
		 * @param {{code?: string, message?: string}} error
		 * @param {LayoutWidget} [layoutWidget]
		 */
		static showUploadError(error, layoutWidget = null)
		{
			if (error?.code === ErrorType.networkError)
			{
				Notification.showOfflineToast({}, layoutWidget);

				return;
			}

			Notification.showErrorToast({
				message: StickerRefusalText.getMessage(error?.code, error?.message),
			}, layoutWidget);
		}
	}

	module.exports = { StickerNotifier };
});

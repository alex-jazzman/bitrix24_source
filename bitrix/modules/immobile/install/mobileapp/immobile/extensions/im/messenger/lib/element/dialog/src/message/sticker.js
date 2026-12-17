/**
 * @module im/messenger/lib/element/dialog/message/sticker
 */
jn.define('im/messenger/lib/element/dialog/message/sticker', (require, exports, module) => {
	const { Type } = require('type');

	const { Message } = require('im/messenger/lib/element/dialog/message/base');
	const { MessageType } = require('im/messenger/const');
	const { StickerHelper } = require('im/messenger/lib/helper');
	const { Feature } = require('im/messenger/lib/feature');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	/**
	 * @class StickerMessage
	 */
	class StickerMessage extends Message
	{
		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions|{}} options
		 */
		constructor(modelMessage, options = {})
		{
			super(modelMessage, options);

			this.sticker = null;

			const stickerData = serviceLocator.get('core').getStore()
				.getters['stickerPackModel/getStickerData'](modelMessage.stickerParams)
			;

			if (this.#canNativeDrawSticker(stickerData))
			{
				this.#setSticker(stickerData);

				// A sticker can be a reply: the quote is delivered as encoded text (validateQuote).
				// Parse it so the quote element reaches native alongside the sticker (reply-with-media).
				// setMessage strips the quote's trailing empty node, so native keeps a bare quote.
				if (Feature.isReplyWithMediaAvailable && modelMessage.text)
				{
					this.setMessage(modelMessage.text, { dialogId: options.dialogId });
				}
			}
			else
			{
				const quote = Feature.isReplyWithMediaAvailable ? (modelMessage.text ?? '') : '';
				this.setMessage(`${quote}${this.wrapStickerToBBCode(stickerData)}`, { dialogId: options.dialogId });
			}

			// the base takes the type before the route is known
			this.type = this.getType();
		}

		getType()
		{
			return Type.isPlainObject(this.sticker) ? MessageType.sticker : MessageType.emojiOnly;
		}

		/**
		 * Native draws the sticker itself in a build that knows the typed sticker message; an
		 * animated one needs the WEBM capability on top of that. A saved sticker plays whatever
		 * the server says about new uploads: the rollout of the server limits the upload alone.
		 *
		 * @param {StickerState | null} stickerData
		 * @return {boolean}
		 */
		#canNativeDrawSticker(stickerData)
		{
			if (!Type.isPlainObject(stickerData) || !Feature.isNativeStickerMessageSupported)
			{
				return false;
			}

			return !StickerHelper.isAnimated(stickerData) || Feature.isAnimatedStickerPlaybackAvailable;
		}

		/**
		 * @param {StickerState | null} stickerData
		 * @return {string}
		 */
		wrapStickerToBBCode(stickerData)
		{
			return StickerHelper.createImgBBCode(stickerData);
		}

		/**
		 * @return {StickerDialogWidgetItem}
		 */
		toDialogWidgetItem()
		{
			return {
				...super.toDialogWidgetItem(),
				sticker: this.sticker,
			};
		}

		/**
		 * @param {StickerState} stickerData
		 */
		#setSticker(stickerData)
		{
			this.sticker = {
				id: String(stickerData.id),
				type: stickerData.type,
				url: stickerData.uri,
				previewUrl: stickerData.previewUri,
				previewParams: {
					height: stickerData.height,
					width: stickerData.width,
				},
			};

			return this;
		}
	}

	module.exports = { StickerMessage };
});

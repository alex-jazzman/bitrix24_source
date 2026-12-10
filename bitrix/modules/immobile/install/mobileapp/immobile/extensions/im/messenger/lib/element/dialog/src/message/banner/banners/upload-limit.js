/**
 * @module im/messenger/lib/element/dialog/message/banner/banners/upload-limit
 */
jn.define('im/messenger/lib/element/dialog/message/banner/banners/upload-limit', (require, exports, module) => {
	const { Type } = require('type');

	const { MessageComponent } = require('im/messenger/const');
	const { BannerMessage } = require('im/messenger/lib/element/dialog/message/banner/message');
	const {
		BannerMessageConfiguration,
	} = require('im/messenger/lib/element/dialog/message/banner/configuration');
	const { ButtonId } = require('im/messenger/lib/element/dialog/message/banner/const/type');

	class UploadLimitBanner extends BannerMessage
	{
		// Every other banner grows on a message with no text of its own, but this one takes over the
		// user's failed message, so the carrier still holds the caption and the reply quote. The banner
		// states the refusal; the caption and the reply live in the batch snapshot and come back with
		// the retry, so the visible text is dropped here and nothing is lost.
		prepareTextMessage()
		{
			this.message = [];
		}

		static getComponentId()
		{
			return MessageComponent.uploadLimitError;
		}

		get metaData()
		{
			const configuration = new BannerMessageConfiguration(this.id);
			const metaData = configuration.getMetaData(UploadLimitBanner.getComponentId());
			const banner = metaData?.banner;
			if (!banner)
			{
				return metaData;
			}

			// The button opens the limit popup, and the code for it comes from the server verdict: a
			// portal-wide limit set by a box admin has no tariff behind it and is answered without a
			// code, so there the button would lead nowhere. The portal itself does not decide this.
			const infoHelperCode = configuration.getMessageComponentParams()?.infoHelperCode;
			const buttons = (banner.buttons ?? []).filter((button) => {
				return button.id !== ButtonId.uploadLimitUnlock || Type.isStringFilled(infoHelperCode);
			});

			return { ...metaData, banner: { ...banner, buttons } };
		}
	}

	module.exports = { UploadLimitBanner };
});

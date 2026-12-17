/**
 * @module im/messenger/provider/services/analytics/image-picker
 */
jn.define('im/messenger/provider/services/analytics/image-picker', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');

	const { Analytics } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	/**
	 * @class ImagePicker
	 */
	class ImagePicker
	{
		constructor()
		{
			this.store = serviceLocator.get('core').getStore();
			this.logger = getLoggerWithContext('analytics-service', this);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendShowImagePicker(dialogId)
		{
			const dialog = serviceLocator.get('core').getStore().getters['dialoguesModel/getById'](dialogId);

			new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
				.setEvent(Analytics.Event.clickAttach)
				.setSection(Analytics.Section.chatTextarea)
				.setP1(AnalyticsHelper.getP1ByDialog(dialog))
				.setP2(AnalyticsHelper.getP2ByUserType())
				.send();
		}

		/**
		 * @desc The second open of the flow: the attach tap is reported by the sheet, this one reports
		 *       which source behind a tile the user picked. Sections repeat the attach event on purpose -
		 *       the two are read as one funnel.
		 * @param {DialogId} dialogId
		 * @param {string} sourceId - source id of the native call: mediateka, camera, disk or files
		 */
		sendOpenAttachSource(dialogId, sourceId)
		{
			const type = Analytics.Type.AttachSource[sourceId];
			if (!type)
			{
				this.logger.error(`${this.constructor.name}.sendOpenAttachSource: unknown source`, sourceId);

				return;
			}

			const dialog = this.store.getters['dialoguesModel/getById'](dialogId);

			new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
				.setEvent(Analytics.Event.clickAttachSource)
				.setType(type)
				.setSection(Analytics.Section.chatTextarea)
				.setP1(AnalyticsHelper.getP1ByDialog(dialog))
				.setP2(AnalyticsHelper.getP2ByUserType())
				.send();
		}
	}

	module.exports = { ImagePicker };
});

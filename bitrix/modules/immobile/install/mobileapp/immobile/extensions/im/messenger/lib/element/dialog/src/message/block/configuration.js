/**
 * @module im/messenger/lib/element/dialog/message/block/configuration
 */
jn.define('im/messenger/lib/element/dialog/message/block/configuration', (require, exports, module) => {
	const { ActionButton } = require('im/messenger/lib/element/dialog/message/block/button/action');
	const { EventButton } = require('im/messenger/lib/element/dialog/message/block/button/event');
	const { RequestButton } = require('im/messenger/lib/element/dialog/message/block/button/request');
	const { UrlButton } = require('im/messenger/lib/element/dialog/message/block/button/url');
	const { BlockButtonType, BlockFooterElementBehaviour } = require('im/messenger/const');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('dialog-element--customMessage', 'BlockConfiguration');

	/**
	 * @class BlockConfiguration
	 */
	class BlockConfiguration
	{
		/**
		 * @param {string} messageId
		 * @param {BlockButtonTypeData} button
		 * @return {EventButtonMetaData|RequestButtonMetaData|UrlButtonMetaData|null}
		 */
		static getButtonMetaData(messageId, button)
		{
			switch (button.type)
			{
				case BlockButtonType.eventButton:
					return EventButton.getMeta(button.actionId, button.actionParams);

				case BlockButtonType.requestButton:
					return RequestButton.getMeta(messageId, button.actionId, button.actionParams);

				case BlockButtonType.linkButton:
					return UrlButton.getMeta(button.url);

				default:
					logger.error('BlockConfiguration.getButtonMetaData: unknown button type', button.type);

					return null;
			}
		}

		/**
		 * Routing of a tap on an element of the block footer (TPL-01). An element of the footer is
		 * allowed in the footer only: a tap on a button of the `buttons` field goes through
		 * getButtonMetaData, and the two tables never answer for each other.
		 *
		 * `eventButton` is delivered to its consumer by the server, so the client sends the tap and
		 * shows nothing of its own; `linkButton` opens the address the regular way, without a check
		 * of the rights on the entity behind it (AC-013, AC-014).
		 *
		 * @param {string} messageId
		 * @param {BlockFooterElementType} element
		 * @return {ActionButtonMetaData|UrlButtonMetaData|null}
		 */
		static getFooterElementMetaData(messageId, element)
		{
			switch (element.type)
			{
				case BlockFooterElementBehaviour.eventButton:
					return ActionButton.getMeta(messageId);

				case BlockFooterElementBehaviour.linkButton:
					return UrlButton.getMeta(element.url);

				default:
					logger.error(
						'BlockConfiguration.getFooterElementMetaData: unknown element type',
						element.type,
					);

					return null;
			}
		}
	}

	module.exports = {
		BlockConfiguration,
	};
});

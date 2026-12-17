/**
 * @module im/messenger/lib/element/dialog/message/block/handler
 */
jn.define('im/messenger/lib/element/dialog/message/block/handler', (require, exports, module) => {
	const { EventType, BlockButtonType, BlockElementType } = require('im/messenger/const');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const { inAppUrl } = require('in-app-url');
	const { CustomMessageHandler } = require('im/messenger/lib/element/dialog/message/custom/handler');
	const { BlockConfiguration } = require('im/messenger/lib/element/dialog/message/block/configuration');
	const { BlockMarkdown } = require('im/messenger/lib/element/dialog/message/block/markdown');
	const { SourceViewer } = require('im/messenger/controller/dialog/lib/source');
	const { Url } = require('im/messenger/lib/helper');

	const logger = getLoggerWithContext('dialog-element--custom-message', 'BlockMessageHandler');

	/**
	 * @class BlockMessageHandler
	 */
	class BlockMessageHandler extends CustomMessageHandler
	{
		/**
		 * @return {void}
		 */
		bindMethods()
		{
			this.messageBuilderButtonTap = this.messageBuilderButtonTap.bind(this);
			this.bbcodeSourceTap = this.bbcodeSourceTap.bind(this);
			this.blockSourceTap = this.blockSourceTap.bind(this);
			this.builderMapTap = this.builderMapTap.bind(this);
		}

		/**
		 * @return {void}
		 */
		subscribeEvents()
		{
			this.dialogLocator.get('view')
				.on(EventType.dialog.messageBuilderButtonTap, this.messageBuilderButtonTap)
				.on(EventType.dialog.bbcodeSourceTap, this.bbcodeSourceTap)
				.on(EventType.dialog.builderSourceTap, this.blockSourceTap)
				.on(EventType.dialog.builderMapTap, this.builderMapTap)
			;
		}

		/**
		 * @return {void}
		 */
		unsubscribeEvents()
		{
			this.dialogLocator.get('view')
				.off(EventType.dialog.messageBuilderButtonTap, this.messageBuilderButtonTap)
				.off(EventType.dialog.bbcodeSourceTap, this.bbcodeSourceTap)
				.off(EventType.dialog.builderSourceTap, this.blockSourceTap)
				.off(EventType.dialog.builderMapTap, this.builderMapTap)
			;
		}

		/**
		 * Handles a tap on a builder block button (EVENT-03, variant B).
		 * The native side collects the form state locally and sends it
		 * as a single event on the submit tap; JS never sees intermediate input.
		 *
		 * @param {string} messageId
		 * @param {string} elementId - native calls this "blockId"
		 * @param {string} buttonId
		 * @param {Record<string, string | Array<string>>} [values] - form field values by stable field id;
		 * present only for a form submit tap, absent for other buttons and older native versions
		 * @return {void}
		 */
		messageBuilderButtonTap(messageId, elementId, buttonId, values)
		{
			logger.log(
				`${this.constructor.name}.messageBuilderButtonTap`,
				messageId,
				elementId,
				buttonId,
				{ valueFieldIds: Object.keys(values ?? {}) },
			);

			const message = this.getMessageModel(messageId);
			if (!message.id)
			{
				return;
			}

			// the server knows only the source element, not the fragment native draws
			const blockId = BlockMarkdown.resolveElementId(elementId, message.block?.elements);
			const metaData = this.#resolveTapMetaData(message, messageId, blockId, buttonId);
			if (!metaData)
			{
				// the reason of the refusal is logged where the tap was refused

				return;
			}

			try
			{
				const result = metaData.callback({
					messageId,
					dialogLocator: this.dialogLocator,
					elementId: blockId,
					buttonId,
					values,
				});

				if (result instanceof Promise)
				{
					result.catch((error) => {
						logger.error('messageBuilderButtonTap callback error', error);
					});
				}
			}
			catch (error)
			{
				logger.error('messageBuilderButtonTap error', error);
			}
		}

		/**
		 * Resolves the tap into the meta of its handler, the way the server resolves it: an element
		 * of the footer answers by itself, everything else goes through the table of the block
		 * buttons.
		 *
		 * @param {MessagesModelState} message
		 * @param {string} messageId
		 * @param {string} elementId - native calls this "blockId"
		 * @param {string} buttonId
		 * @return {ActionButtonMetaData|EventButtonMetaData|RequestButtonMetaData|UrlButtonMetaData|null}
		 */
		#resolveTapMetaData(message, messageId, elementId, buttonId)
		{
			const footerElement = this.getFooterElement(message, elementId, buttonId);
			if (footerElement)
			{
				return BlockConfiguration.getFooterElementMetaData(messageId, footerElement);
			}

			const button = this.getButton(message, elementId, buttonId);
			if (!button)
			{
				logger.error('messageBuilderButtonTap: button not found', elementId, buttonId);

				return null;
			}

			if (button.type === BlockButtonType.requestButton && !this.#isFormElementButton(message, elementId))
			{
				logger.warn(
					'messageBuilderButtonTap: request button outside a form element is ignored',
					elementId,
					buttonId,
				);

				return null;
			}

			const metaData = BlockConfiguration.getButtonMetaData(messageId, button);
			if (!metaData)
			{
				logger.error('messageBuilderButtonTap: no metaData found for button', button.type, buttonId);

				return null;
			}

			return metaData;
		}

		/**
		 * @param {number} messageId
		 * @param {string} elementId
		 * @param {number} sourceId
		 * @return {void}
		 */
		bbcodeSourceTap(messageId, elementId, sourceId)
		{
			logger.log(`${this.constructor.name}.bbcodeSourceTap:`, messageId, elementId, sourceId);

			const message = this.getMessageModel(messageId);
			if (!message.id)
			{
				return;
			}

			const blockModel = this.getBlock(messageId);
			if (!blockModel)
			{
				return;
			}

			const element = BlockMessageHandler.#findElement(blockModel.elements, elementId);
			const url = element?.sources?.[sourceId]?.url;

			if (url)
			{
				inAppUrl.open(url);
			}
		}

		/**
		 * @param {number} messageId
		 * @return {void}
		 */
		blockSourceTap(messageId)
		{
			logger.log(`${this.constructor.name}.blockSourceTap messageId:`, messageId);

			const message = this.getMessageModel(messageId);
			if (!message.id)
			{
				return;
			}

			const blockModel = this.getBlock(messageId);
			if (!blockModel)
			{
				return;
			}

			const sources = this.#aggregateSources(blockModel);
			if (sources.length === 0)
			{
				return;
			}

			SourceViewer.show(sources).catch((error) => {
				logger.error('blockSourceTap error', error);
			});
		}

		/**
		 * @param {number|string} messageId
		 * @param {string} blockId
		 * @return {void}
		 */
		builderMapTap(messageId, blockId)
		{
			logger.log(`${this.constructor.name}.builderMapTap:`, messageId, blockId);

			const message = this.getMessageModel(messageId);
			if (!message.id)
			{
				logger.warn('builderMapTap: message not found', messageId);

				return;
			}

			const element = this.#findMapElement(message, blockId);
			if (!element)
			{
				logger.warn('builderMapTap: map element not found', messageId, blockId);

				return;
			}

			const { action } = element;
			if (action?.type !== BlockButtonType.linkButton || typeof action.url !== 'string' || action.url === '')
			{
				logger.log('builderMapTap: map element has no openable action', messageId, blockId);

				return;
			}

			try
			{
				inAppUrl.open(action.url, { messageId, blockId });
			}
			catch (error)
			{
				logger.warn('builderMapTap: action url is not opened', error);
			}
		}

		/**
		 * @param {MessagesModelState} message
		 * @param {string} blockId
		 * @return {MapBlockElementType|null}
		 */
		#findMapElement(message, blockId)
		{
			if (!blockId)
			{
				return null;
			}

			const elements = Array.isArray(message.block?.elements) ? message.block.elements : [];
			const element = elements.find((item) => String(item.id) === String(blockId));

			return element?.type === BlockElementType.map ? element : null;
		}

		/**
		 * @param {BlockModelState} blockModel
		 * @return {Array<{url: string, title?: string, description?: string}>}
		 */
		#aggregateSources(blockModel)
		{
			const sources = [];
			const seenUrls = new Set();

			for (const element of (blockModel.elements || []))
			{
				if (!element.sources)
				{
					continue;
				}

				for (const sourceId of Object.keys(element.sources))
				{
					const source = element.sources[sourceId];
					if (seenUrls.has(source.url))
					{
						continue;
					}

					seenUrls.add(source.url);
					const title = source.metaData?.title || new Url(source.url).getDomain();
					sources.push({
						url: source.url,
						title: title || null,
						description: source.metaData?.description || null,
					});
				}
			}

			return sources;
		}

		/**
		 * A request button submits the form to the server, so it is allowed
		 * only inside a `form` element (deny-by-default): a tap on a request
		 * button of any other element must be ignored without a network call.
		 *
		 * @param {MessagesModelState} message
		 * @param {string} elementId - native calls this "blockId"
		 * @return {boolean}
		 */
		#isFormElementButton(message, elementId)
		{
			const element = BlockMessageHandler.#findBlockElement(message, elementId);

			return element?.type === BlockElementType.form;
		}

		/**
		 * Resolves the tapped button by its stable server id (ALG-01).
		 *
		 * @param {MessagesModelState} message
		 * @param {string} elementId - native calls this "blockId"
		 * @param {string} buttonId
		 * @return {BlockButtonTypeData|null}
		 */
		getButton(message, elementId, buttonId)
		{
			const element = BlockMessageHandler.#findBlockElement(message, elementId);

			return BlockMessageHandler.#findInRows(element?.buttons, buttonId);
		}

		/**
		 * Resolves the tapped footer element by its stable server id (TPL-01). Native reports a tap
		 * on the footer the same way it reports a tap on a button of the block, so the element is
		 * told from a button by where it was found.
		 *
		 * @param {MessagesModelState} message
		 * @param {string} elementId - native calls this "blockId"
		 * @param {string} buttonId
		 * @return {BlockFooterElementType|null}
		 */
		getFooterElement(message, elementId, buttonId)
		{
			const element = BlockMessageHandler.#findBlockElement(message, elementId);

			return BlockMessageHandler.#findInRows(element?.footer, buttonId);
		}

		/**
		 * @param {MessagesModelState} message
		 * @param {string} elementId
		 * @return {BaseBlockElementType|null}
		 */
		static #findBlockElement(message, elementId)
		{
			return BlockMessageHandler.#findElement(message.block?.elements, elementId);
		}

		/**
		 * @param {Array<Array<object>>|undefined} rows
		 * @param {string} itemId
		 * @return {object|null}
		 */
		static #findInRows(rows, itemId)
		{
			if (!Array.isArray(rows))
			{
				return null;
			}

			for (const row of rows)
			{
				if (!Array.isArray(row))
				{
					continue;
				}

				for (const item of row)
				{
					if (String(item.id) === String(itemId))
					{
						return item;
					}
				}
			}

			return null;
		}

		/**
		 * Native reports the id of the fragment it draws (`<id>#md<k>` for the parts of a split text block),
		 * the model keeps only the source element.
		 *
		 * @param {Array<BaseBlockElementType>|undefined} elements
		 * @param {string} elementId
		 * @return {BaseBlockElementType|null}
		 */
		static #findElement(elements, elementId)
		{
			if (!Array.isArray(elements))
			{
				return null;
			}

			const id = BlockMarkdown.resolveElementId(elementId, elements);

			return elements.find((item) => String(item.id) === id) ?? null;
		}

		/**
		 * @function messagesModel/getById
		 * @return {MessagesModelState | {}}
		 */
		getMessageModel(messageId)
		{
			return this.serviceLocator.get('core').getStore().getters['messagesModel/getById'](messageId);
		}

		/**
		 * @param {number} messageId
		 * @return {BlockModelState|null}
		 */
		getBlock(messageId)
		{
			return this.serviceLocator.get('core').getStore().getters['messagesModel/blockModel/getByMessageId'](messageId);
		}
	}

	module.exports = {
		BlockMessageHandler,
	};
});

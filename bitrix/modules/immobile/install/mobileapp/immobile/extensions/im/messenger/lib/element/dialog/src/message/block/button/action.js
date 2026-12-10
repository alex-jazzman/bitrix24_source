/**
 * @module im/messenger/lib/element/dialog/message/block/button/action
 */
jn.define('im/messenger/lib/element/dialog/message/block/button/action', (require, exports, module) => {
	const { Type } = require('type');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { MessageRest } = require('im/messenger/provider/rest');
	const { UuidManager } = require('im/messenger/lib/uuid-manager');

	const logger = getLoggerWithContext('dialog-element--custom-message', 'ActionButton');

	/**
	 * @class ActionButton
	 */
	class ActionButton
	{
		/**
		 * In-memory guard against a second tap on the same element while the previous request is
		 * still in progress (AC-017). A native chip has no disabled state at all and gives the tap
		 * away every time, so the guard is the only thing that keeps the second event from the
		 * server.
		 *
		 * Key format: `${messageId}|${elementId}|${buttonId}`.
		 *
		 * @type {Set<string>}
		 */
		static #activeTaps = new Set();

		/**
		 * Builds the meta of a footer element whose tap belongs to the server: the behaviour behind
		 * the element is resolved there by its stable id, so the element itself is not needed here.
		 * A footer element carries no fields of its own: the values of a form travel with the
		 * submit button of that form only.
		 *
		 * @param {string|number} messageId
		 * @return {ActionButtonMetaData}
		 */
		static getMeta(messageId)
		{
			return {
				/**
				 * @param {{ elementId?: string, buttonId?: string }} params
				 * @return {Promise<{status: string}>|null}
				 */
				callback: ({ elementId, buttonId } = {}) => ActionButton.run({
					messageId,
					elementId,
					buttonId,
					values: {},
				}),
			};
		}

		/**
		 * Sends a tap on a block element to the single endpoint (API-01). The request error is
		 * logged here and rethrown: it must not be shown to the user as a technical one and must
		 * not break the block.
		 *
		 * `onStart` is called once the tap is accepted by the guard, `onSettle` once the server
		 * has answered; the transient lock of a form lives on them.
		 *
		 * @param {{
		 *     messageId: string|number,
		 *     elementId?: string,
		 *     buttonId?: string,
		 *     values?: Record<string, string | Array<string>>,
		 *     onStart?: function(): void,
		 *     onSettle?: function(string): void,
		 * }} params
		 * @return {Promise<{status: string}>|null} null when the same element is already in flight
		 */
		static run({ messageId, elementId, buttonId, values = {}, onStart = null, onSettle = null })
		{
			if (Type.isNil(elementId) || Type.isNil(buttonId))
			{
				logger.warn('ActionButton.run skipped: no element of the block in the tap', messageId);

				return null;
			}

			const tapKey = `${messageId}|${elementId}|${buttonId}`;
			if (ActionButton.#activeTaps.has(tapKey))
			{
				logger.warn('ActionButton.run skipped: already in progress', messageId, elementId, buttonId);

				return null;
			}

			logger.log('ActionButton.run request', {
				messageId,
				blockId: elementId,
				buttonId,
				valueFieldIds: Object.keys(values),
			});

			ActionButton.#activeTaps.add(tapKey);

			try
			{
				onStart?.();

				return MessageRest.runBlockAction({
					messageId,
					blockId: elementId,
					buttonId,
					values,
					actionUuid: UuidManager.getInstance().getActionUuid(),
				})
					.then((result) => {
						logger.log('ActionButton.run accepted', messageId, elementId, buttonId);
						ActionButton.#settle(tapKey, onSettle, 'success');

						return result;
					})
					.catch((errors) => {
						logger.error('ActionButton.run error', errors);
						ActionButton.#settle(tapKey, onSettle, 'error');

						throw errors;
					});
			}
			catch (error)
			{
				// a synchronous failure between the guard registration and the request must not keep
				// the key in the set forever: the element would silently die until the context restart
				ActionButton.#settle(tapKey, onSettle, 'error');

				throw error;
			}
		}

		/**
		 * @param {string} tapKey
		 * @param {function(string): void|null} onSettle
		 * @param {string} status
		 * @return {void}
		 */
		static #settle(tapKey, onSettle, status)
		{
			ActionButton.#activeTaps.delete(tapKey);
			onSettle?.(status);
		}
	}

	module.exports = {
		ActionButton,
	};
});

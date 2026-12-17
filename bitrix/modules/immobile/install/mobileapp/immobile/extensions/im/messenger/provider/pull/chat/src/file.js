/**
 * @module im/messenger/provider/pull/chat/file
 */
jn.define('im/messenger/provider/pull/chat/file', (require, exports, module) => {
	const { BasePullHandler } = require('im/messenger/provider/pull/base');
	const { FileUtils } = require('im/messenger/provider/pull/lib/file');
	const { EventType } = require('im/messenger/const');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('pull-handler--chat-file');

	/**
	 * @class ChatFilePullHandler
	 */
	class ChatFilePullHandler extends BasePullHandler
	{
		/**
		 * @param {object} params
		 * @param {object} extra
		 * @param {object} command
		 */
		async handleFileAdd(params, extra, command)
		{
			if (this.interceptEvent(extra))
			{
				return;
			}

			logger.info(`${this.constructor.name}.handleFileAdd:`, params);
			await FileUtils.setFiles(params);
		}

		/**
		 * @param {object} params
		 * @param {object} extra
		 * @param {object} command
		 */
		async handleFileTranscription(params, extra, command)
		{
			if (this.interceptEvent(params, extra, command))
			{
				return;
			}

			logger.info(`${this.constructor.name}.handleFileTranscription:`, params);
			await FileUtils.setTranscript(params);
		}

		/**
		 * @desc The outcome of a dictation reaches the session that started it as a messenger event.
		 * Nothing is written to the store: whether this dictationId is still awaited is known to the
		 * session alone. The sync never reloads such an outcome, so it survives a reconnect.
		 * @param {{dictationId: string, status: string, text: ?string, errorCode: ?string}} params
		 * @param {object} extra
		 * @param {object} command
		 */
		handleDictation(params, extra, command)
		{
			if (this.interceptEvent(extra, { ignoreSyncInterception: true }))
			{
				return;
			}

			const { dictationId, status, text, errorCode, customData } = params;

			// the recognised text belongs to the draft of the author and must not reach the device log
			logger.info(`${this.constructor.name}.handleDictation:`, { dictationId, status, errorCode });

			MessengerEmitter.emit(EventType.dialog.dictationResult, {
				dictationId,
				status,
				text,
				errorCode,
				customData: customData ?? null,
			});
		}
	}

	module.exports = {
		ChatFilePullHandler,
	};
});

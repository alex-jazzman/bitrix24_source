/**
 * @module im/messenger/provider/services/disk/service
 */
jn.define('im/messenger/provider/services/disk/service', (require, exports, module) => {
	const { Type } = require('type');
	const { Logger } = require('im/messenger/lib/logger');
	const { RestMethod } = require('im/messenger/const');
	const { runAction } = require('im/messenger/lib/rest');

	/**
	 * The reason of the server out of an answer of `BX.rest.callMethod`: the answer keeps it behind
	 * `error()`, while an error this service has already normalized carries it as its own fields.
	 *
	 * @param {object} error
	 * @returns {object|null}
	 */
	function getRestError(error)
	{
		return Type.isFunction(error?.error) ? error.error() : error;
	}

	/**
	 * The result of an answer of `BX.rest.callMethod`. The answer gives it both behind `data()` and
	 * in `answer.result`, and both forms are read in the messenger already.
	 *
	 * @param {object} response
	 * @returns {object|null}
	 */
	function getRestResult(response)
	{
		return Type.isFunction(response?.data) ? response.data() : (response?.answer?.result ?? null);
	}

	/**
	 * The public code of a refusal. One reader for every save path, so that a refusal of the policy
	 * is told from a failure the same way wherever the answer of the server is caught.
	 *
	 * @param {object} error a rejection of `BX.rest.callMethod` or an error of this service
	 * @returns {string} empty when the error names no code
	 */
	function getRestErrorCode(error)
	{
		const restError = getRestError(error);

		return restError?.code ?? restError?.error ?? '';
	}

	/**
	 * Keeps the public code of the answer on the error: a bare `Error` around the answer turns every
	 * reason into the same text, and the caller can no longer name the refusal to the person.
	 *
	 * @param {object} response
	 * @returns {Error}
	 */
	function createRestError(response)
	{
		const code = getRestErrorCode(response);
		const error = new Error(getRestError(response)?.error_description ?? code);
		error.code = code;

		return error;
	}

	/**
	 * @class DiskService
	 */
	class DiskService
	{
		/**
		 * @param {ChatId} chatId
		 * @param {FileId} fileId
		 */
		delete({ chatId, fileId })
		{
			const queryParams = {
				chat_id: chatId,
				file_id: fileId,
			};

			return BX.rest.callMethod(RestMethod.imDiskFileDelete, queryParams).catch((error) => {
				Logger.error(`${this.constructor.name}.delete error: `, error);

				throw createRestError(error);
			});
		}

		/**
		 * @param {Array<FileId>} fileIds
		 * @returns {*}
		 */
		save(fileIds)
		{
			const ids = fileIds && !Array.isArray(fileIds) ? [fileIds] : fileIds;
			const queryParams = { ids };

			return BX.rest.callMethod(RestMethod.imV2DiskFileSave, queryParams).catch((error) => {
				Logger.error(`${this.constructor.name}.save error: `, error);

				throw createRestError(error);
			});
		}

		/**
		 * Asks the server whether the file may be downloaded. The address of the answer is built for
		 * REST consumers, so a caller that hands an address to the native downloader reads only the
		 * permission out of the answer and takes the address from the model, as before.
		 *
		 * @param {FileId} fileId
		 * @returns {Promise<string>} empty when the server named no address
		 */
		async getDownloadUrl(fileId)
		{
			const response = await BX.rest.callMethod(RestMethod.imV2FileDownload, { fileId })
				.catch((error) => {
					Logger.error(`${this.constructor.name}.getDownloadUrl error: `, error);

					throw createRestError(error);
				})
			;

			return getRestResult(response)?.downloadUrl ?? '';
		}

		/**
		 * @param {MessageId} messageId
		 * @param {FileId} fileId
		 * @returns {Promise}
		 */
		transcribe({ messageId, fileId })
		{
			if (!messageId)
			{
				return Promise.reject(new Error(`${this.constructor.name}.transcribe: messageId not found`));
			}

			if (!fileId)
			{
				return Promise.reject(new Error(`${this.constructor.name}.transcribe: fileId not found`));
			}

			const data = { messageId, fileId };

			return runAction(RestMethod.imV2DiskFileTranscribe, { data });
		}
	}

	module.exports = {
		DiskService,
		getRestErrorCode,
	};
});

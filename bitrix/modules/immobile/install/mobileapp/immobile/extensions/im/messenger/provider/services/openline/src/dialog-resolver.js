/**
 * @module im/messenger/provider/services/openline/dialog-resolver
 */
jn.define('im/messenger/provider/services/openline/src/dialog-resolver', (require, exports, module) => {
	const { Type } = require('type');
	const { ErrorType } = require('im/messenger/const');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { OpenLinesRest } = require('im/messenger/provider/rest');
	const { ChatService } = require('im/messenger/provider/services/chat');

	const logger = getLoggerWithContext('provider--services--openline', 'OpenlineDialogResolver');

	const MODEL_ERROR_CODES = new Set([
		ErrorType.dialog.accessDenied,
		ErrorType.dialog.chatNotFound,
		ErrorType.networkError,
	]);

	/**
	 * Resolves the dialog of an openline by the user code or the session and makes sure its model is in the store,
	 * so a refusal is known before the chat is opened. Never shows a toast.
	 */
	class OpenlineDialogResolver
	{
		/** @type {ChatService|null} */
		#chatService;

		/**
		 * @param {{ rest?: OpenLinesRest, chatService?: ChatService }} [dependencies]
		 */
		constructor({ rest = OpenLinesRest, chatService = null } = {})
		{
			this.rest = rest;
			this.#chatService = chatService;
		}

		/**
		 * The chat service needs the core store, so the default one is created on the first resolve.
		 * @return {ChatService}
		 */
		get chatService()
		{
			this.#chatService ??= new ChatService();

			return this.#chatService;
		}

		/**
		 * @param {{ userCode?: string, sessionId?: number }} target
		 * @return {Promise<DialogId>} rejects with {@link OpenlineDialogResolveError}
		 */
		async resolve({ userCode, sessionId } = {})
		{
			const dialogId = await this.#requestDialogId({ userCode, sessionId });
			await this.#loadModel(dialogId);

			return dialogId;
		}

		/**
		 * @param {{ userCode?: string, sessionId?: number }} target
		 * @return {Promise<DialogId>}
		 */
		async #requestDialogId({ userCode, sessionId })
		{
			const hasUserCode = Type.isStringFilled(userCode);
			if (!hasUserCode && !(Type.isNumber(sessionId) && sessionId > 0))
			{
				throw this.#fail(
					'invalid target',
					{ userCode, sessionId },
					this.#createError('INVALID_ARGUMENT', 'userCode or sessionId is required'),
				);
			}

			let response = null;
			try
			{
				response = hasUserCode
					? await this.rest.getByUserCode(userCode)
					: await this.rest.getBySessionId(sessionId)
				;
			}
			catch (error)
			{
				throw this.#fail('dialog request error', error, this.#convertRestError(error));
			}

			const restError = this.#getRestErrorCode(response);
			if (restError)
			{
				throw this.#fail('dialog request error', response, this.#convertRestError(response));
			}

			const dialogId = String(response?.data?.()?.dialog_id ?? '');
			if (dialogId === '' || dialogId === '0')
			{
				throw this.#fail(
					'empty dialog id',
					response,
					this.#createError('LOADING_ERROR', 'empty dialog id'),
				);
			}

			return dialogId;
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {Promise<void>}
		 */
		async #loadModel(dialogId)
		{
			let dialog = null;
			try
			{
				// The dialog request has already checked the access by the same rule as the chat model,
				// so a cached model is enough and the open of the chat does not wait for it twice.
				dialog = await this.chatService.getDialogByDialogId(dialogId);
			}
			catch (error)
			{
				throw this.#fail('dialog model error', error, this.#convertModelError(error));
			}

			if (Type.isNil(dialog))
			{
				throw this.#fail(
					'dialog model not found',
					dialogId,
					this.#createError('CHAT_NOT_FOUND', `dialog ${dialogId} not found`),
				);
			}
		}

		/**
		 * @param {any} error
		 * @return {OpenlineDialogResolveError}
		 */
		#convertRestError(error)
		{
			const code = this.#getRestErrorCode(error);
			if (code === ErrorType.dialog.accessError)
			{
				return this.#createError('ACCESS_DENIED', code);
			}

			return this.#createError('LOADING_ERROR', code || String(error?.message ?? ''));
		}

		/**
		 * @param {any} error
		 * @return {OpenlineDialogResolveError}
		 */
		#convertModelError(error)
		{
			const firstError = Type.isArray(error) ? error[0] : null;
			const code = firstError?.code;
			if (MODEL_ERROR_CODES.has(code))
			{
				return this.#createError(code, String(firstError.message ?? code));
			}

			return this.#createError('LOADING_ERROR', String(code ?? error?.message ?? ''));
		}

		/**
		 * BX.rest.callMethod answers with an ajax result: the code is in the answer or in its error.
		 * @param {any} response
		 * @return {string}
		 */
		#getRestErrorCode(response)
		{
			const answerError = response?.answer?.error;
			if (Type.isStringFilled(answerError))
			{
				return answerError;
			}

			const exceptionError = Type.isFunction(response?.error) ? response.error()?.ex?.error : null;

			return Type.isStringFilled(exceptionError) ? exceptionError : '';
		}

		/**
		 * @param {OpenlineDialogResolveErrorCode} code
		 * @param {string} text
		 * @return {OpenlineDialogResolveError}
		 */
		#createError(code, text)
		{
			return { code, text };
		}

		/**
		 * @param {string} message
		 * @param {any} cause
		 * @param {OpenlineDialogResolveError} resolveError
		 * @return {OpenlineDialogResolveError}
		 */
		#fail(message, cause, resolveError)
		{
			logger.error(`resolve: ${message}`, resolveError, cause);

			return resolveError;
		}
	}

	module.exports = {
		OpenlineDialogResolver,
	};
});

/**
 * @module im/messenger/lib/chat-search/src/message-open-handler
 */
jn.define('im/messenger/lib/chat-search/src/message-open-handler', (require, exports, module) => {
	const { Icon } = require('assets/icons');
	const { PerfPoint } = require('debug/prism');
	const { DialogType, ErrorType } = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { Feature } = require('im/messenger/lib/feature');
	const { Logger } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { createOpenChannelCommentsOptions } = require('im/messenger/lib/channel-comments-opener');
	const { OpenlineWebFallback } = require('im/messenger/lib/chat-search/src/ui/openline-web-fallback');

	/**
	 * Message ids whose open() is still in flight. The guard of the dialog manager works by the
	 * address of the chat and stays shut between the tap and the address answered by postId.
	 * @type {Set<number>}
	 */
	const openingMessageIds = new Set();

	const OPEN_MESSAGE_BADGE = 'IM Search Open Message';
	const BUILD_OPTIONS_POINT_KEY = 'build-open-options';

	/**
	 * Opens the chat of a found reply from a row of the messages section.
	 */
	class MessageOpenHandler
	{
		/**
		 * @param {object} params - the payload of the row, gathered by MessageSearchItem (DTO-01)
		 * @param {string} params.dialogId
		 * @param {number} params.messageId
		 * @param {string} params.chatType
		 * @param {number} [params.parentChatId]
		 * @param {string} [params.parentDialogId]
		 * @param {string} [params.parentTitle]
		 * @param {number} [params.postId]
		 * @param {ChatSearchProvider} [provider] - the row of a refused result leaves through it
		 * @return {Promise<void>}
		 */
		static async open(params, provider = null)
		{
			Logger.log('MessageOpenHandler.open', params);

			if (openingMessageIds.has(params.messageId))
			{
				return;
			}
			openingMessageIds.add(params.messageId);

			const point = new PerfPoint(OPEN_MESSAGE_BADGE, `message ${params.messageId} ${params.chatType}`).start();

			let unavailable = false;
			let openlineRefused = false;

			try
			{
				point.startPoint(BUILD_OPTIONS_POINT_KEY);
				const options = await MessageOpenHandler.#buildOpenOptions(params);
				point.endPoint(BUILD_OPTIONS_POINT_KEY, {
					chatType: params.chatType,
					resolved: options !== null,
				});

				if (!options)
				{
					MessageOpenHandler.#showResultUnavailable(params.messageId, provider);

					return;
				}

				if (MessageOpenHandler.#isOpenline(params))
				{
					// any refusal to load an openline model leads to the ERR-007 sheet, so the
					// standard toast is suppressed whole: the refusal is told once, and by the sheet
					options.onOpenError = () => {
						openlineRefused = true;

						return true;
					};
				}
				else
				{
					options.onOpenError = (error) => {
						if (!MessageOpenHandler.#isResultUnavailable(error))
						{
							// networkError and the rest keep the standard presentation of the manager
							return false;
						}

						unavailable = true;

						return true;
					};

					// the refusal ends the open where the manager asks about it, before the parent
					// channel is raised and the screen is built: a comment chat carries its type in
					// the options, and with the type alone the manager opens it with no model behind
					options.shouldCancelOpen = () => unavailable;
				}

				const opened = await serviceLocator.get('dialog-manager').openDialog(options);

				// the flag of the handler is read before the returned value: the cancelled open answers
				// the same false as the normal skips below, and only the flag says a result is gone
				if (unavailable)
				{
					MessageOpenHandler.#showResultUnavailable(params.messageId, provider);

					return;
				}

				if (opened)
				{
					return;
				}

				// the manager answers false for the normal skips as well - the chat is already visible,
				// another tap on the same dialog is still opening it, the open was cancelled, the
				// tariff filter stopped it - and every one of them stays silent. Only a refused load
				// of the openline model is an error the browser sheet is for, and that one is known
				// by the handler above and never by the answer
				if (MessageOpenHandler.#isOpenline(params) && openlineRefused)
				{
					OpenlineWebFallback.show(params.dialogId);
				}
			}
			catch (error)
			{
				Logger.error('MessageOpenHandler.open: failed to open the message', params, error);

				if (MessageOpenHandler.#isOpenline(params))
				{
					OpenlineWebFallback.show(params.dialogId);
				}
				else
				{
					Notification.showErrorToast();
				}
			}
			finally
			{
				openingMessageIds.delete(params.messageId);
				point.end();
			}
		}

		/**
		 * @param {object} params
		 * @param {string} params.chatType
		 * @return {boolean}
		 */
		static #isOpenline(params)
		{
			return params.chatType === DialogType.lines;
		}

		/**
		 * @param {DialogOpenError} error
		 * @return {boolean}
		 */
		static #isResultUnavailable(error)
		{
			const code = error?.[0]?.code;

			return code === ErrorType.dialog.accessDenied || code === ErrorType.dialog.chatNotFound;
		}

		/**
		 * @param {object} params
		 * @param {string} params.dialogId
		 * @param {number} params.messageId
		 * @param {string} params.chatType
		 * @return {Promise<DialogOpenOptions|null>}
		 */
		static async #buildOpenOptions(params)
		{
			if (MessageOpenHandler.#isOpenline(params))
			{
				// without the native dialog an openline opens in the WebView, with no positioning (AC-016a)
				if (!Feature.isOpenlinesNativeDialogAvailable)
				{
					return { dialogId: params.dialogId };
				}

				return {
					dialogId: params.dialogId,
					messageId: params.messageId,
					withMessageHighlight: true,
				};
			}

			if (params.chatType === DialogType.comment)
			{
				return createOpenChannelCommentsOptions(params);
			}

			// chat, tasks, tasksTask, collab, calendar and any unrecognised code of a type
			return {
				dialogId: params.dialogId,
				messageId: params.messageId,
				withMessageHighlight: true,
			};
		}

		/**
		 * The only presentation of ERR-001: both branches call it.
		 *
		 * @param {number} messageId
		 * @param {ChatSearchProvider|null} provider
		 */
		static #showResultUnavailable(messageId, provider)
		{
			Notification.showToastWithParams({
				message: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_RESULT_UNAVAILABLE'),
				icon: Icon.ALERT,
			});

			provider?.removeMessageResult(messageId);
		}
	}

	module.exports = { MessageOpenHandler };
});

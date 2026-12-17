/**
 * @module im/messenger/provider/rest/recent
 */
jn.define('im/messenger/provider/rest/recent', (require, exports, module) => {
	const { Type } = require('type');

	const { RestMethod, RecentFilterId } = require('im/messenger/const');
	const { DialogHelper } = require('im/messenger/lib/helper');
	const { runAction, callMethod } = require('im/messenger/lib/rest');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');

	/**
	 * @class RecentRest
	 */
	class RecentRest
	{
		/**
		 * @param options
		 * @returns {Promise<RestResult>}
		 */
		getList(options = {})
		{
			const methodParams = {};

			if (Type.isBoolean(options.skipOpenlines))
			{
				methodParams.SKIP_OPENLINES = options.skipOpenlines ? 'Y' : 'N';
			}

			if (Type.isBoolean(options.onlyCopilot))
			{
				methodParams.ONLY_COPILOT = options.onlyCopilot ? 'Y' : 'N';
			}

			if (Type.isBoolean(options.withCounters))
			{
				methodParams.WITH_COUNTERS = options.withCounters ? 'Y' : 'N';
			}

			if (options.lastActivityDate)
			{
				methodParams.DATE_LAST_ACTIVITY = options.lastActivityDate;
			}

			if (Type.isBoolean(options[RecentFilterId.unread]))
			{
				methodParams.UNREAD_ONLY = options[RecentFilterId.unread] ? 'Y' : 'N';
			}

			return callMethod(RestMethod.imRecentList, methodParams);
		}

		getChannelList(options = {})
		{
			const methodParams = {};

			if (Type.isNumber(options.limit))
			{
				methodParams.limit = options.limit;
			}

			if (Type.isPlainObject(options.filter))
			{
				methodParams.filter = {};

				if (Type.isNumber(options.filter.lastMessageId))
				{
					methodParams.filter.lastMessageId = options.filter.lastMessageId;
				}
			}

			return callMethod(RestMethod.imV2RecentChannelTail, methodParams);
		}

		getCollabList(options = {})
		{
			const methodParams = {};

			if (Type.isNumber(options.limit))
			{
				methodParams.limit = options.limit;
			}

			if (Type.isPlainObject(options.filter))
			{
				methodParams.filter = {};

				if (Type.isNumber(options.filter.lastMessageDate) || Type.isStringFilled(options.filter.lastMessageDate))
				{
					methodParams.filter.lastMessageDate = options.filter.lastMessageDate;
				}
			}

			return callMethod(RestMethod.imV2RecentCollabTail, methodParams);
		}

		getNestedList(options = {})
		{
			const methodParams = {};

			if (Type.isNumber(options.limit))
			{
				methodParams.limit = options.limit;
			}

			if (Type.isPlainObject(options.filter))
			{
				methodParams.filter = {};

				if (Type.isNumber(options.filter.lastActivityDate) || Type.isStringFilled(options.filter.lastActivityDate))
				{
					methodParams.filter.lastMessageDate = options.filter.lastActivityDate;
				}

				if (Type.isNumber(options.filter.parentId))
				{
					methodParams.filter.parentId = options.filter.parentId;
				}

				if (Type.isStringFilled(options.filter.recentSection))
				{
					methodParams.filter.recentSection = options.filter.recentSection;
				}
			}

			return runAction(RestMethod.imV2RecentTail, { data: methodParams });
		}

		getExternalChatList(options = {})
		{
			const methodParams = {};

			if (Type.isStringFilled(options.type))
			{
				methodParams.type = options.type;
			}

			if (Type.isNumber(options.limit))
			{
				methodParams.limit = options.limit;
			}

			if (Type.isPlainObject(options.filter))
			{
				methodParams.filter = {};

				if (Type.isNumber(options.filter.lastMessageDate) || Type.isStringFilled(options.filter.lastMessageDate))
				{
					methodParams.filter.lastMessageDate = options.filter.lastMessageDate;
				}
			}

			return callMethod(RestMethod.imV2RecentExternalChatTail, methodParams);
		}

		/**
		 * @param {number|string} dialogId
		 * @param {?number} [folderId]
		 */
		pinChat(dialogId, folderId = null)
		{
			if (!dialogId)
			{
				throw new Error(`${this.constructor.name}: dialogId is required.`);
			}

			if (!DialogHelper.isDialogId(dialogId) && !DialogHelper.isChatId(dialogId))
			{
				throw new Error(`${this.constructor.name}: dialogId is invalid.`);
			}

			const isNotes = DialogHelper.createByDialogId(dialogId)?.isNotes;
			if (isNotes)
			{
				AnalyticsService.getInstance().sendPinChatNotes();
			}

			return runAction(RestMethod.imV2ChatPin, { data: this.#createPinRequestData(dialogId, folderId) });
		}

		/**
		 * @param {DialogId|string} dialogId
		 * @param {?number} [folderId]
		 */
		unpinChat(dialogId, folderId = null)
		{
			if (!dialogId)
			{
				throw new Error(`${this.constructor.name}: dialogId is required.`);
			}

			if (!DialogHelper.isDialogId(dialogId) && !DialogHelper.isChatId(dialogId))
			{
				throw new Error(`${this.constructor.name}: dialogId is invalid.`);
			}

			return runAction(RestMethod.imV2ChatUnpin, { data: this.#createPinRequestData(dialogId, folderId) });
		}

		/**
		 * The folder rides the request only when the caller named one. Without it the server resolves
		 * the scope of the pin by the chat itself, which is what the sidebar header relies on.
		 *
		 * @param {DialogId|string} dialogId
		 * @param {?number} folderId
		 * @return {{dialogId: (DialogId|string), folderId?: number}}
		 */
		#createPinRequestData(dialogId, folderId)
		{
			if (Type.isNumber(folderId))
			{
				return { dialogId, folderId };
			}

			return { dialogId };
		}

		hideChat(options = {})
		{
			const methodParams = {};

			if (!options.dialogId)
			{
				throw new Error('RecentRest: options.dialogId is required.');
			}

			if (!DialogHelper.isDialogId(options.dialogId) && !DialogHelper.isChatId(options.dialogId))
			{
				throw new Error('RecentRest: options.dialogId is invalid.');
			}

			methodParams.DIALOG_ID = options.dialogId;

			return callMethod(RestMethod.imRecentHide, methodParams);
		}

		read(options = {})
		{
			if (!options.dialogId)
			{
				throw new Error('RecentRest: options.dialogId is required.');
			}

			if (!DialogHelper.isDialogId(options.dialogId) && !DialogHelper.isChatId(options.dialogId))
			{
				throw new Error('RecentRest: options.dialogId is invalid.');
			}

			const dialogId = options.dialogId;

			return callMethod(RestMethod.imRecentUnread, { DIALOG_ID: dialogId, ACTION: 'N' });
		}

		readChat(options = {})
		{
			if (!options.dialogId)
			{
				throw new Error('RecentRest: options.dialogId is required.');
			}

			if (!DialogHelper.isDialogId(options.dialogId) && !DialogHelper.isChatId(options.dialogId))
			{
				throw new Error('RecentRest: options.dialogId is invalid.');
			}

			const dialogId = options.dialogId;

			const requestMethods = {
				recentUnread: [RestMethod.imRecentUnread, { DIALOG_ID: dialogId, ACTION: 'N' }],
				dialogRead: [RestMethod.imDialogRead, { DIALOG_ID: dialogId }],
			};

			return new Promise((resolve, reject) => {
				BX.rest.callBatch(requestMethods, (result) => {
					const unreadError = result.recentUnread.error();
					const dialogReadError = result.dialogRead.error();

					if (unreadError || dialogReadError)
					{
						reject(result);

						return;
					}

					resolve(result);
				});
			});
		}

		unreadChat(options = {})
		{
			const methodParams = {
				ACTION: 'Y',
			};

			if (!options.dialogId)
			{
				throw new Error('RecentRest: options.dialogId is required.');
			}

			if (!DialogHelper.isDialogId(options.dialogId) && !DialogHelper.isChatId(options.dialogId))
			{
				throw new Error('RecentRest: options.dialogId is invalid.');
			}

			methodParams.DIALOG_ID = options.dialogId;

			return callMethod(RestMethod.imRecentUnread, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @returns {Promise<RestResult>}
		 */
		answerOpenline(chatId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId };

			return callMethod(RestMethod.imopenlinesOperatorAnswer, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @returns {Promise<RestResult>}
		 */
		skipOpenline(chatId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId };

			return callMethod(RestMethod.imopenlinesOperatorSkip, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @returns {Promise<RestResult>}
		 */
		spamOpenline(chatId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId };

			return callMethod(RestMethod.imopenlinesOperatorSpam, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @returns {Promise<RestResult>}
		 */
		finishOpenline(chatId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId };

			return callMethod(RestMethod.imopenlinesOperatorFinish, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @param {number|string} transferId
		 * @returns {Promise<RestResult>}
		 */
		transferOpenline(chatId, transferId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId, TRANSFER_ID: transferId };

			return callMethod(RestMethod.imopenlinesOperatorTransfer, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @returns {Promise<RestResult>}
		 */
		pinOpenline(chatId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId, ACTIVATE: 'Y' };

			return callMethod(RestMethod.imopenlinesSessionModePin, methodParams);
		}

		/**
		 * @param {number} chatId
		 * @returns {Promise<RestResult>}
		 */
		unpinOpenline(chatId)
		{
			if (Type.isUndefined(chatId))
			{
				throw new TypeError(`${this.constructor.name}: chatId is required.`);
			}

			if (!DialogHelper.isChatId(chatId))
			{
				throw new Error(`${this.constructor.name}: chatId is invalid.`);
			}

			const methodParams = { CHAT_ID: chatId };

			return callMethod(RestMethod.imopenlinesSessionModeUnpin, methodParams);
		}
	}

	module.exports = {
		RecentRest,
	};
});

/**
 * @module im/messenger/lib/element/dialog/message/element/comment-info/comment-info
 */
jn.define('im/messenger/lib/element/dialog/message/element/comment-info/comment-info', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { Type } = require('type');

	const { defaultUserIcon } = require('im/messenger/assets/common');
	const { Theme } = require('im/lib/theme');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ColorUtils } = require('im/messenger/lib/utils');
	const { ChatAvatar } = require('im/messenger/lib/element/chat-avatar');
	const { DialogHelper } = require('im/messenger/lib/helper');

	/** @type {CommentInfoWording} */
	const CommentWording = Object.freeze({
		empty: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_COMMENT',
		emptyWithCounter: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_COMMENT_HAS_COMMENTS',
		counter: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_COMMENT_COUNT',
	});

	/** @type {CommentInfoWording} */
	const ThreadWording = Object.freeze({
		empty: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_THREAD',
		emptyWithCounter: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_THREAD_HAS_REPLIES',
		counter: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_THREAD_REPLY_COUNT',
	});

	/**
	 * @class CommentInfo
	 */
	class CommentInfo
	{
		/** @type {number} */
		#channelId;
		/** @type {?CommentInfoModelState} */
		#commentInfo;
		/** @type {?CommentInfoWording} */
		#wording = null;
		/** @type {?Map<number, ThreadFlags>} */
		#threadFlagsByChatId;
		/** @type {?ThreadFlags} */
		#threadFlags = null;

		/**
		 * @param {number} messageId
		 * @param {number} channelId
		 * @param {?Map<number, ThreadFlags>} threadFlagsByChatId the thread signs of the pass of the converter
		 * @returns {CommentInfo}
		 */
		static createByMessagesModel({ messageId, channelId, threadFlagsByChatId = null })
		{
			const commentInfo = serviceLocator.get('core').getStore()
				.getters['commentModel/getByMessageId']?.(messageId)
			;

			return new this({ commentInfo, channelId, threadFlagsByChatId });
		}

		/**
		 * @param {?CommentInfoModelState} commentInfo
		 * @param {number} channelId
		 * @param {?Map<number, ThreadFlags>} threadFlagsByChatId
		 */
		constructor({ commentInfo, channelId, threadFlagsByChatId = null })
		{
			this.#commentInfo = commentInfo;
			this.#channelId = channelId;
			this.#threadFlagsByChatId = threadFlagsByChatId instanceof Map ? threadFlagsByChatId : null;
		}

		/**
		 * @return {?CommentInfoMessageFormat} null where the plate is not to be drawn at all
		 */
		toMessageFormat()
		{
			if (!this.#commentInfo)
			{
				if (!this.#isThreadEntryAllowed())
				{
					return null;
				}

				/**
				 * AC-003: a thread without a single reply is entered by the native chip beside the
				 * time and draws no plate of its own. The comments of a channel keep the empty plate
				 * they have today (AC-006).
				 */
				if (this.#isThread())
				{
					return null;
				}

				return {
					title: this.#getDefaultTitle(),
					totalCounter: 0,
					showLoader: false,
				};
			}

			const unreadCounter = this.#getUnreadCounter();

			// a discussion whose replies are all gone is empty again, so the entry goes back to the chip
			if (this.#isThread() && this.#getTotalCounter() === 0 && Type.isNil(unreadCounter))
			{
				return null;
			}

			return {
				title: this.#getTitle(unreadCounter),
				totalCounter: this.#getTotalCounter(),
				unreadCounter,
				users: this.#getUsers(),
				showLoader: this.#commentInfo.showLoader,
			};
		}

		/**
		 * AC-003: the entry into a thread that has no replies is the native chip beside the time,
		 * and the chip is drawn exactly where the plate is absent - native reads
		 * `showThreadButton && commentInfo == nil` (ChatMessage.showsThreadChip). So the flag rides
		 * along with the very case toMessageFormat() answers null for, and the right to write is
		 * asked of it the same way: an offer the server refuses is not made.
		 *
		 * @return {boolean}
		 */
		showsThreadButton()
		{
			return this.#isThread()
				&& this.#isThreadEntryAllowed()
				&& this.toMessageFormat() === null
			;
		}

		/**
		 * @param {null | {color: string, value: string}} unreadCounter
		 */
		#getTitle(unreadCounter)
		{
			const totalCounter = this.#getTotalCounter();

			if (totalCounter === 0 && Type.isNil(unreadCounter))
			{
				return this.#getDefaultTitle();
			}

			if (totalCounter === 0 && unreadCounter)
			{
				return this.#getEmptyWithCounterTitle();
			}

			return Loc.getMessagePlural(this.#getWording().counter, totalCounter, {
				'#COUNT#': totalCounter,
			});
		}

		/**
		 * @return {string}
		 */
		#getDefaultTitle()
		{
			return Loc.getMessage(this.#getWording().empty);
		}

		/**
		 * @return {string}
		 */
		#getEmptyWithCounterTitle()
		{
			return Loc.getMessage(this.#getWording().emptyWithCounter);
		}

		/**
		 * AC-045: without the right to start a thread, or with threads turned off in the chat, the
		 * empty plate would offer an action the server refuses. A plate of a discussion that already
		 * exists stays whatever the two say: reading it depends on neither. The comments of a channel
		 * keep their plate as it is - commenting has its own rules there.
		 *
		 * @return {boolean}
		 */
		#isThreadEntryAllowed()
		{
			return this.#getThreadFlags().isThreadEntryAllowed;
		}

		/**
		 * The chat hosts threads rather than the comments of a channel: the two are told apart by the
		 * parent alone.
		 *
		 * @return {boolean}
		 */
		#isThread()
		{
			return this.#getThreadFlags().hostsThreads;
		}

		/**
		 * The signs come from the pass of the converter; a chat the pass has no entry for is looked up
		 * once and joins the same map. Without a map the signs are looked up once per plate.
		 *
		 * @return {ThreadFlags}
		 */
		#getThreadFlags()
		{
			if (this.#threadFlags)
			{
				return this.#threadFlags;
			}

			this.#threadFlags = this.#threadFlagsByChatId?.get(this.#channelId) ?? null;
			if (!this.#threadFlags)
			{
				const dialogHelper = DialogHelper.createByChatId(this.#channelId);
				const hostsThreads = dialogHelper?.hostsThreads === true;
				this.#threadFlags = {
					hostsThreads,
					isThreadEntryAllowed: !hostsThreads || dialogHelper.canCreateThread,
				};
				this.#threadFlagsByChatId?.set(this.#channelId, this.#threadFlags);
			}

			return this.#threadFlags;
		}

		/**
		 * Threads say "replies", the comments of a channel keep their own wording (AC-006).
		 *
		 * @return {CommentInfoWording}
		 */
		#getWording()
		{
			if (!this.#wording)
			{
				this.#wording = this.#isThread() ? ThreadWording : CommentWording;
			}

			return this.#wording;
		}

		/**
		 * @returns {null | {color: string, value: string}}
		 */
		#getUnreadCounter()
		{
			const store = serviceLocator.get('core').getStore();
			const unreadCounter = store.getters['counterModel/getCounterByChatId'](this.#commentInfo.chatId);
			if (unreadCounter === 0)
			{
				return null;
			}

			return {
				color: Theme.colors.accentMainSuccess,
				value: `+${unreadCounter}`,
			};
		}

		/**
		 * The count of the replies themselves comes from the server aggregate: the client corrects
		 * nothing of its own, because messageCount keeps counting the replies already deleted.
		 *
		 * @return {number}
		 */
		#getTotalCounter()
		{
			return Type.isNumber(this.#commentInfo.replyCount)
				? this.#commentInfo.replyCount
				: 0
			;
		}

		/**
		 * @returns {null | Array<{imageUrl: string, defaultIconSvg: string}>}
		 */
		#getUsers()
		{
			const users = serviceLocator.get('core').getStore()
				.getters['usersModel/getByIdList'](this.#commentInfo.lastUserIds)
			;

			if (!Type.isArrayFilled(users))
			{
				return null;
			}

			const colorUtils = new ColorUtils();

			return users.map((user) => {
				const chatAvatar = ChatAvatar.createFromDialogId(user.id);
				const result = {
					avatar: chatAvatar.getMessageCommentInfoAvatarProps(),
				};

				if (user.avatar !== '')
				{
					/** @deprecated */
					result.imageUrl = user.avatar;

					return result;
				}

				const color = Type.isStringFilled(chatAvatar.getColor())
					? chatAvatar.getColor()
					: colorUtils.getColorByNumber(user.id)
				;

				result.defaultIconSvg = defaultUserIcon(color);

				return result;
			});
		}
	}

	module.exports = { CommentInfo };
});

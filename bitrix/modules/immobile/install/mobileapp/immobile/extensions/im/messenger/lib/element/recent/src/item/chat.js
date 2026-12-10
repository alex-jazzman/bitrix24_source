/**
 * @module im/messenger/lib/element/recent/item/chat
 */
jn.define('im/messenger/lib/element/recent/item/chat', (require, exports, module) => {
	const { Type } = require('type');
	const { Theme } = require('im/lib/theme');
	const { Loc } = require('im/messenger/loc');

	const { RecentItem } = require('im/messenger/lib/element/recent/item/base');
	const { ChatAvatar } = require('im/messenger/lib/element/chat-avatar');
	const { ChatTitle } = require('im/messenger/lib/element/chat-title');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	/**
	 * @class ChatItem
	 */
	class ChatItem extends RecentItem
	{
		/**
		 * @param {RecentModelState} modelItem
		 * @param {object} options
		 */
		constructor(modelItem = {}, options = {})
		{
			super(modelItem, options);
		}

		/**
		 * @param {RecentModelState} modelItem
		 * @param {object} options
		 * @return RecentItem
		 */
		initParams(modelItem, options)
		{
			super.initParams(modelItem, options);

			this.params.model = {
				...this.params.model,
				threadsCounter: this.resolveThreadsCounter(),
			};

			return this;
		}

		/**
		 * A thread keeps no row of its own in the recent list, so its unread belongs to the row of the
		 * parent chat and is aggregated by parentChatId (CONTRACT-UNREAD-01). Channels aggregate the
		 * counters of their comments in ChannelItem, and hostsThreads leaves them out of this one.
		 * @return {number}
		 */
		resolveThreadsCounter()
		{
			if (this.getDialogHelper()?.hostsThreads !== true)
			{
				return 0;
			}

			const store = serviceLocator.get('core').getStore();

			return store.getters['counterModel/getNumberChildCounters'](this.getDialogItem()?.chatId);
		}

		/**
		 * @return {number}
		 */
		getThreadsCounter()
		{
			return this.params.model.threadsCounter ?? 0;
		}

		createMessageCount()
		{
			const threadsCounter = this.getThreadsCounter();
			if (threadsCounter === 0)
			{
				return super.createMessageCount();
			}

			const totalCounter = this.getCounter() + threadsCounter;
			this.messageCount = (totalCounter === 1 && this.hasMention()) ? 0 : totalCounter;

			return this;
		}

		createCounterStyle()
		{
			super.createCounterStyle();

			const hasThreadsUnreadOnly = this.getCounter() === 0 && this.getThreadsCounter() > 0;
			if (hasThreadsUnreadOnly && !this.isMute)
			{
				this.styles.counter.backgroundColor = Theme.colors.accentMainSuccess;
			}

			return this;
		}

		getReadActionChildrenCounter()
		{
			return this.getThreadsCounter();
		}

		createSubtitle()
		{
			const item = this.getModelItem();
			const message = this.getItemMessage();

			const messageText = this.getMessageText(item);
			if (!Type.isPlainObject(message) || message.id === 0)
			{
				this.subtitle = ChatTitle.createFromDialogId(item.id).getDescription() ?? this.subtitle;

				return this;
			}

			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](message.senderId);
			const isYourMessage = message.senderId === serviceLocator.get('core').getUserId();
			if (isYourMessage)
			{
				this.subtitle = Loc.getMessage('IMMOBILE_ELEMENT_RECENT_YOU_WROTE') + messageText;

				return this;
			}

			const hasAuthor = message.senderId;
			if (!hasAuthor)
			{
				this.subtitle = messageText;

				return this;
			}

			if (this.shouldShowSubtitleAvatar())
			{
				this.subtitle = messageText;

				return this;
			}

			let authorInfo = '';
			if (user && user.firstName)
			{
				const shortLastName = (user.lastName ? ` ${user.lastName.slice(0, 1)}.` : '');
				authorInfo = `${user.firstName + shortLastName}: `;
			}
			else if (user && user.name)
			{
				authorInfo = `${user.name}: `;
			}

			this.subtitle = authorInfo + messageText;

			return this;
		}

		createColor()
		{
			const dialog = this.getDialogItem();
			if (dialog)
			{
				this.color = ChatAvatar.createFromDialogId(dialog.dialogId).getColor();
			}

			return this;
		}

		createActions()
		{
			this.actions = [
				this.getMuteAction(),
				this.getHideAction(),
				this.getAddToFolderAction(),
				this.getPinAction(),
				this.getReadAction(),
			].filter(Boolean);

			return this;
		}

	}

	module.exports = {
		ChatItem,
	};
});

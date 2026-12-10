/**
 * @module im/messenger/lib/element/recent/item/chat/collab-parent
 */
jn.define('im/messenger/lib/element/recent/item/chat/collab-parent', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { Loc } = require('im/messenger/loc');
	const { Theme } = require('im/lib/theme');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { MessageStatus, RecentTab } = require('im/messenger/const');

	const { Feature } = require('im/messenger/lib/feature');
	const { CollabItem } = require('im/messenger/lib/element/recent/item/chat/collab');
	const {
		CounterPrefix,
		CounterValue,
		CounterPostfix,
		CounterSuffix,
	} = require('im/messenger/lib/element/recent/const/test-id');

	// Shaped like recentDefaultElement.message: ChatItem.createSubtitle() reads id === 0 as
	// "no message" and shows the chat type description instead. The date stays null - an empty
	// message has none, and every date branch checks the id before reading it.
	const EMPTY_MESSAGE = Object.freeze({
		id: 0,
		chatId: 0,
		senderId: 0,
		date: null,
		status: MessageStatus.received,
		subTitleIcon: '',
		sending: false,
		text: '',
		params: Object.freeze({
			withFile: false,
			withAttach: false,
		}),
	});

	/**
	 * @class CollabParentChatItem
	 */
	class CollabParentChatItem extends CollabItem
	{
		/**
		 * @param {RecentModelState} modelItem
		 * @param {object} options
		 */
		constructor(modelItem = {}, options = {})
		{
			super(modelItem, options);

			this.createAccentStyles();
		}

		/**
		 * Keep as a prototype method (not #private): getItemMessage() runs from the base
		 * RecentItem constructor via super(), before subclass privates are installed.
		 * @return {boolean}
		 */
		isOwnMode()
		{
			if (!Feature.isCollabPreviewSourceAvailable)
			{
				return false;
			}

			const item = this.getModelItem();

			return Type.isPlainObject(item.uploadingState?.message) || Type.isPlainObject(item.ownMessage);
		}

		/**
		 * The row shows a message of its own chat only. A message proven to belong to a
		 * nested chat is dropped for an empty one, so the row falls back to the chat type
		 * description instead of previewing the nested chat. A message being sent belongs to
		 * this chat as well and outranks the stored own message, so the shown text and the
		 * shown date keep coming from one message while the file is on its way.
		 * @return {RecentMessage}
		 */
		getItemMessage()
		{
			const item = this.getModelItem();
			if (this.isOwnMode())
			{
				return item.uploadingState?.message ?? item.ownMessage;
			}

			const rowMessage = super.getItemMessage();
			if (this.isMessageFromAnotherChat(rowMessage))
			{
				return EMPTY_MESSAGE;
			}

			return rowMessage;
		}

		/**
		 * The row shows a message of its own chat, so the shown date follows that message.
		 * Everything before this step - a draft, a file being sent - is the chain of the base
		 * class, shared with the ordering date. A message that carries no date leaves the row
		 * on its activity date instead of an empty date field.
		 * @return {Date}
		 */
		getDisplayedMessageDate()
		{
			const rowActivityDate = super.getDisplayedMessageDate();
			const message = this.getItemMessage();
			if (!message?.id)
			{
				return rowActivityDate;
			}

			return message.date ?? rowActivityDate;
		}

		/**
		 * @return {CollabParentChatItem}
		 */
		createTitle()
		{
			this.title = Loc.getMessage('IMMOBILE_ELEMENT_RECENT_COLLAB_PARENT_CHAT_TITLE');

			return this;
		}

		/**
		 * @return {CollabParentChatItem}
		 */
		createSectionCode()
		{
			this.sectionCode = 'parentChat';

			return this;
		}

		/**
		 * Shows only direct counter, ignoring child counters.
		 * @return {CollabParentChatItem}
		 */
		createMessageCount()
		{
			const counter = this.getCounter();
			if (counter)
			{
				this.messageCount = counter;
			}

			return this;
		}

		/**
		 * Always uses primary color — no green child-counter style.
		 * @return {CollabParentChatItem}
		 */
		createCounterStyle()
		{
			this.styles.counter.backgroundColor = this.isMuted
				? Theme.colors.base5
				: Theme.colors.accentMainPrimaryalt;

			return this;
		}

		/**
		 * Uses base counter test id logic (no child counters).
		 * @return {CollabParentChatItem}
		 */
		createCounterTestId()
		{
			if (this.messageCount === 0 && !this.unread)
			{
				this.counterTestId = null;

				return this;
			}

			const prefix = CounterPrefix.listItemCounter;
			const dialogId = this.getModelItem().id;
			const suffix = CounterSuffix.messages;
			const value = this.messageCount > 0 ? this.messageCount : CounterValue.unread;
			const postfix = this.isMuted ? CounterPostfix.muted : CounterPostfix.unmuted;

			this.counterTestId = `${prefix}-${dialogId}-${suffix}-${value}-${postfix}`;

			return this;
		}

		/**
		 * @return {boolean}
		 */
		hasNestedSource()
		{
			return false;
		}

		/**
		 * Primary project chat shows only its own counter (nested chats are separate
		 * rows), so the read/unread action ignores children, same as a plain chat.
		 * @return {number}
		 */
		getReadActionChildrenCounter()
		{
			return 0;
		}

		createCommentsStyle()
		{
			return this;
		}

		createActions()
		{
			this.actions = [
				this.getMuteAction(),
				this.getAddToFolderAction(),
				this.getReadAction(),
			].filter(Boolean);

			return this;
		}

		createAccentStyles()
		{
			const store = serviceLocator.get('core').getStore();
			const hasPinnedChats = store.getters['recentModel/hasPinnedItemInSection'](RecentTab.collabDefault, this.dialog.chatId);
			const hasCollaber = this.getDialogHelper()?.hasCollaber;

			this.styles.background = {
				color: hasPinnedChats
					? Color.bgContentSecondary.toHex()
					: Color.bgContentPrimary.toHex(),
				bubble: {
					borderRadius: 8,
					background: hasCollaber ? Color.collabBgContent1.toHex() : Color.accentSoftBlue3.toHex(),
					borderColor: hasCollaber ? Color.bgSeparatorSecondary.toHex() : Color.accentSoftBlue1.toHex(),
					borderWidth: hasPinnedChats ? 1 : 0,
				},
				highlightColor: hasCollaber ? Color.collabBgContent2.toHex() : Color.accentSoftBlue2.toHex(),
			};

			return this;
		}
	}

	module.exports = {
		CollabParentChatItem,
	};
});

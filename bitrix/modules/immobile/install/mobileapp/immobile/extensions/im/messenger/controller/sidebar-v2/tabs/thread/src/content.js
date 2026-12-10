/**
 * @module im/messenger/controller/sidebar-v2/tabs/thread/src/content
 */
jn.define('im/messenger/controller/sidebar-v2/tabs/thread/src/content', (require, exports, module) => {
	const { Type } = require('type');
	const { Indent } = require('tokens');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons');
	const { isOnline } = require('device/connection');
	const { Loc } = require('im/messenger/controller/sidebar-v2/loc');
	const { parser } = require('im/messenger/lib/parser');
	const { MessengerEmitter } = require('im/messenger/lib/emitter');
	const {
		EventType,
		DialogType,
		ComponentCode,
		OpenDialogContextType,
	} = require('im/messenger/const');
	const { Notification } = require('im/messenger/lib/ui/notification');
	const { SIDEBAR_DEFAULT_TOAST_OFFSET } = require('im/messenger/controller/sidebar-v2/const');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { ReadAllCommentsResult } = require('im/messenger/provider/services/chat/comments');
	const { SidebarBaseTabListContent } = require('im/messenger/controller/sidebar-v2/tabs/base');
	const { ThreadRow } = require('im/messenger/controller/sidebar-v2/tabs/thread/src/row');
	const {
		ThreadListItemModel,
	} = require('im/messenger/controller/sidebar-v2/tabs/thread/src/list-item-model');

	/**
	 * @extends {SidebarBaseTabListContent}
	 */
	class SidebarThreadTabContent extends SidebarBaseTabListContent
	{
		constructor(props)
		{
			super(props);

			this.state.readAllInProgress = false;
			this.state.hasUnreadThreads = this.hasUnreadThreads();
		}

		componentWillUnmount()
		{
			super.componentWillUnmount?.();

			this.unsubscribeStoreEvents();
		}

		getItemsFromStore()
		{
			const provider = this.dataProvider;
			const items = provider.isLoaded()
				? provider.getItems().map((thread) => new ThreadListItemModel(this.createRowData(thread)))
				: null;

			return { items, hasNextPage: provider.hasNextPage() };
		}

		/**
		 * The offset is the one the server named and not the number of rows shown: discussions without
		 * replies and those past the history limit are dropped out of the window they were read in, so
		 * a page can walk fifty places and hand back three cells - counting rows would re-ask for the
		 * same window, and a page filtered down to nothing would never move at all.
		 *
		 * @protected
		 * @return {number}
		 */
		getNextPageOffset()
		{
			return this.dataProvider.getNextOffset();
		}

		bindMethods()
		{
			this.onThreadListChanged = this.onThreadListChanged.bind(this);
			this.onThreadListFailed = this.onThreadListFailed.bind(this);
			this.onStoreCounterSet = this.onStoreCounterSet.bind(this);
			this.onStoreCounterDelete = this.onStoreCounterDelete.bind(this);
		}

		subscribeStoreEvents()
		{
			this.dataProvider
				.onChanged(this.onThreadListChanged)
				.onFailed(this.onThreadListFailed)
			;

			this.storeManager.on('counterModel/set', this.onStoreCounterSet);
			this.storeManager.on('counterModel/delete', this.onStoreCounterDelete);
		}

		unsubscribeStoreEvents()
		{
			this.dataProvider
				.offChanged(this.onThreadListChanged)
				.offFailed(this.onThreadListFailed)
			;

			this.storeManager.off('counterModel/set', this.onStoreCounterSet);
			this.storeManager.off('counterModel/delete', this.onStoreCounterDelete);
		}

		onThreadListChanged()
		{
			this.refreshList();
		}

		/**
		 * Rows are synced into the list without a re-render, so the action above them has to be
		 * re-evaluated on its own: without this it would linger after the last unread is gone.
		 *
		 * @protected
		 */
		refreshList()
		{
			const hasUnreadThreads = this.hasUnreadThreads();

			if (hasUnreadThreads === this.state.hasUnreadThreads)
			{
				this.onStoreItemsUpdated();

				return;
			}

			const { items, hasNextPage } = this.getItemsFromStore();

			this.setState({ items, hasNextPage, hasUnreadThreads, pending: false });
		}

		/**
		 * A failed request must be visible: the tab leaves its loader and says so, instead of
		 * showing an empty list that reads as "there are no threads here".
		 */
		onThreadListFailed()
		{
			if (this.isPending())
			{
				this.setState({ items: [], hasNextPage: false, pending: false });
			}

			Notification.showErrorToast({
				message: Loc.getMessage('IMMOBILE_SIDEBAR_V2_THREADS_LOAD_ERROR'),
				offset: SIDEBAR_DEFAULT_TOAST_OFFSET,
			});
		}

		onStoreCounterSet(mutation)
		{
			const counterList = mutation.payload.data?.counterList ?? [];

			this.updateOnCounterChange(counterList.map((counterState) => counterState.chatId));
		}

		onStoreCounterDelete(mutation)
		{
			this.updateOnCounterChange(mutation.payload.data?.chatIdList ?? []);
		}

		/**
		 * Counters of the whole messenger travel through the same mutation, so only the ones of the
		 * threads on screen are allowed to redraw the list.
		 *
		 * @protected
		 * @param {number[]} chatIdList
		 */
		updateOnCounterChange(chatIdList)
		{
			const shownChatIds = new Set(this.dataProvider.getItems().map((thread) => thread.chatId));
			const touchesList = chatIdList.some((chatId) => shownChatIds.has(chatId));

			if (touchesList)
			{
				this.refreshList();
			}
		}

		/**
		 * The list is entered anew every time the tab is selected: neither the cells nor commentInfo
		 * take part in the delta sync, so a tab left open through a long offline holds a stale page.
		 *
		 * The list counts as opened only where the user asked for it. A swipe across the sidebar walks
		 * through every tab on its way, and counting those passes would inflate the denominator of the
		 * conversion into a thread.
		 *
		 * @param {SidebarTabSelectedParams} params
		 */
		onSelectedTab({ selectedByUser })
		{
			if (selectedByUser)
			{
				AnalyticsService.getInstance().threadActionsAnalytics.sendOpenThreadList(this.dialogId);
			}

			this.dataProvider.reload().catch((error) => {
				this.logger.error('onSelectedTab: reload failed', error);
			});
		}

		/**
		 * @protected
		 * @param {ThreadListItem} thread
		 * @return {ThreadRowProps}
		 */
		createRowData(thread)
		{
			const rootMessage = this.getRootMessage(thread.parentMessageId);

			return {
				chatId: thread.chatId,
				dialogId: thread.dialogId,
				replyCount: Type.isNumber(thread.replyCount) ? thread.replyCount : 0,
				unreadCount: this.getUnreadCount(thread),
				lastMessageDate: thread.lastMessageDate,
				...rootMessage,
			};
		}

		/**
		 * @protected
		 * @param {ThreadListItem} thread
		 * @return {number}
		 */
		getUnreadCount(thread)
		{
			return SidebarThreadTabContent.resolveUnreadCount(
				thread,
				(chatId) => this.store.getters['counterModel/getByChatId'](chatId),
			);
		}

		/**
		 * The cell of the page answers for the unread at load time, the counter model answers for it
		 * afterwards. The two agree by the nature of the data: counters reach subscribers only, and
		 * for everyone else the number of the server is zero as well.
		 *
		 * @param {ThreadListItem} thread
		 * @param {function(number): ?CounterModelState} getCounterState
		 * @return {number}
		 */
		static resolveUnreadCount(thread, getCounterState)
		{
			const counterState = getCounterState(thread.chatId);
			if (counterState)
			{
				return counterState.counter;
			}

			return Type.isNumber(thread.unreadCount) ? thread.unreadCount : 0;
		}

		/**
		 * @protected
		 * @param {number} messageId
		 * @return {{ authorId: number, authorName: string, text: string }}
		 */
		getRootMessage(messageId)
		{
			const message = this.store.getters['messagesModel/getById'](messageId);
			if (!message?.id)
			{
				return { authorId: 0, authorName: '', text: '' };
			}

			const author = this.store.getters['usersModel/getById'](message.authorId);

			return {
				authorId: message.authorId,
				authorName: author?.name ?? '',
				text: parser.simplifyMessage(message),
			};
		}

		renderItem(item)
		{
			const { data } = item;

			return new ThreadRow({
				...data,
				onClick: () => this.openThread(data.dialogId),
			});
		}

		/**
		 * @protected
		 * @param {string} dialogId of the thread chat
		 */
		openThread(dialogId)
		{
			const parentChat = this.store.getters['dialoguesModel/getById'](this.dialogId);

			MessengerEmitter.emit(
				EventType.messenger.openDialog,
				{
					dialogId,
					chatType: DialogType.comment,
					context: OpenDialogContextType.threadList,
					integrationSettings: {
						relatedEntity: {
							type: 'chat',
							id: this.props.chatId,
							customData: { parentChatName: parentChat?.name ?? '' },
						},
					},
				},
				ComponentCode.imMessenger,
			);
		}

		renderContent()
		{
			return View(
				{
					style: {
						flex: 1,
					},
				},
				this.renderReadAllAction(),
				super.renderContent(),
			);
		}

		/**
		 * Reading the whole list is the only bulk way to clear the unread of threads: leaving a
		 * thread capable chat does not read them, unlike leaving a channel (AC-024). The action is
		 * gone when there is nothing to read and on an empty list (AC-027).
		 *
		 * @protected
		 */
		renderReadAllAction()
		{
			if (!this.state.hasUnreadThreads)
			{
				return null;
			}

			return View(
				{
					style: {
						alignItems: 'flex-start',
						paddingLeft: Indent.XL.toNumber(),
						paddingTop: Indent.M.toNumber(),
						paddingBottom: Indent.M.toNumber(),
					},
				},
				Button({
					testId: 'sidebar-threads-read-all',
					text: Loc.getMessage('IMMOBILE_SIDEBAR_V2_THREADS_READ_ALL'),
					design: ButtonDesign.PLAN_ACCENT,
					size: ButtonSize.M,
					loading: this.state.readAllInProgress === true,
					onClick: () => this.handleReadAllAction(),
				}),
			);
		}

		/**
		 * What counts as unread is read from the loaded page and not from the counters of the whole
		 * subtree: a project chat also fathers nested task chats and channels, and their unread is
		 * not thread unread. The counters only veto - see hasReadableUnread.
		 *
		 * @protected
		 * @return {boolean}
		 */
		hasUnreadThreads()
		{
			return SidebarThreadTabContent.hasReadableUnread(
				this.dataProvider.getItems(),
				(thread) => this.getUnreadCount(thread),
				() => this.getChildCountersTotal(),
			);
		}

		/**
		 * The very number the service gates reading with, so the counters have the last word on
		 * what the action is able to put out.
		 *
		 * @protected
		 * @return {number}
		 */
		getChildCountersTotal()
		{
			return this.store.getters['counterModel/getNumberChildCounters'](this.props.chatId);
		}

		/**
		 * Unread of the page alone would offer an action that cannot clear it: reading asks the
		 * server by the counters of the children, and those leave out a muted thread and a thread
		 * whose counter has not reached this device, while the row of either keeps showing the
		 * number of the server. The counters are asked second - the page answers cheaper.
		 *
		 * @param {ThreadListItem[]} threads
		 * @param {function(ThreadListItem): number} getUnreadCount
		 * @param {function(): number} getChildCountersTotal
		 * @return {boolean}
		 */
		static hasReadableUnread(threads, getUnreadCount, getChildCountersTotal)
		{
			return SidebarThreadTabContent.hasUnread(threads, getUnreadCount)
				&& getChildCountersTotal() > 0;
		}

		/**
		 * @param {ThreadListItem[]} threads
		 * @param {function(ThreadListItem): number} getUnreadCount
		 * @return {boolean}
		 */
		static hasUnread(threads, getUnreadCount)
		{
			return threads.some((thread) => getUnreadCount(thread) > 0);
		}

		/**
		 * Reading has no optimistic path of its own - the cells wait for the server - so without a
		 * network the action is refused right at the tap, as every other action of the sidebar is.
		 * A refusal is told about too: the loader alone would leave the reader guessing whether the
		 * unread of the cells stayed on purpose. An answer that had nothing to read is not a
		 * refusal and stays silent, but it means the counters emptied between the render and the
		 * tap: the action is re-evaluated so that it leaves instead of lingering over a list it
		 * would never clear.
		 *
		 * @protected
		 */
		handleReadAllAction()
		{
			if (this.state.readAllInProgress)
			{
				return;
			}

			if (!isOnline())
			{
				Notification.showOfflineToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });

				return;
			}

			this.setState({ readAllInProgress: true });

			this.dataProvider.readAll()
				.then((result) => {
					if (result === ReadAllCommentsResult.failed)
					{
						this.showReadAllError();

						return;
					}

					if (result === ReadAllCommentsResult.nothingToRead)
					{
						this.refreshList();
					}
				})
				.catch((error) => {
					this.logger.error('handleReadAllAction', error);

					this.showReadAllError();
				})
				.finally(() => {
					this.setState({ readAllInProgress: false });
				})
			;
		}

		/**
		 * @protected
		 */
		showReadAllError()
		{
			Notification.showErrorToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });
		}

		getEmptyScreenProps()
		{
			return {
				testId: 'threads',
				title: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_TAB_THREADS_EMPTY_SCREEN_TITLE'),
				description: Loc.getMessage('IMMOBILE_SIDEBAR_V2_COMMON_TAB_THREADS_EMPTY_SCREEN_DESCRIPTION'),
			};
		}
	}

	module.exports = { SidebarThreadTabContent };
});

/**
 * @module im/messenger/controller/sidebar-v2/services/scheduled-message-service
 */
jn.define('im/messenger/controller/sidebar-v2/services/scheduled-message-service', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod, ScheduledMessageChatTypes, ScheduledMessagePageSize } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { SidebarDataProvider } = require('im/messenger/controller/sidebar-v2/services/data-provider');

	const OVERFLOW_COUNTER = `${ScheduledMessagePageSize}+`;

	/**
	 * Mutations that change the value of the badge while the sidebar is open. The two that lay a
	 * page down are left out: 'set' is how the batch of this very service answers, and the pages
	 * after it are asked for by the screen of the section, which the sidebar leaves before opening.
	 */
	const COUNTER_MUTATIONS = [
		'scheduledMessageModel/add',
		'scheduledMessageModel/delete',
		'scheduledMessageModel/clearByChatId',
	];

	/**
	 * Scheduled messages of the chat as the sidebar sees them: tells whether the row of the section
	 * belongs in this chat, carries the value of its badge and asks the first page of the section
	 * inside the common batch of the sidebar. The page it brings is the one the section opens with.
	 */
	class SidebarScheduledMessageService extends SidebarDataProvider
	{
		/**
		 * @param {{dialogId: string, onCounterChange?: () => void}} props
		 */
		constructor(props)
		{
			super(props);

			this.dialogId = props.dialogId;
			this.onCounterChange = props.onCounterChange;

			this.onCounterMutation = this.onCounterMutation.bind(this);
		}

		/**
		 * The batch answers once, at the opening, and the model keeps moving while the sidebar
		 * stays open: a record reaching its own moment arrives as a pull event, and so does one
		 * created or deleted on another device. Without this the number on the button stands still
		 * until the sidebar is opened anew.
		 *
		 * @public
		 */
		subscribeStoreEvents()
		{
			COUNTER_MUTATIONS.forEach((mutation) => this.storeManager.on(mutation, this.onCounterMutation));
		}

		/**
		 * @public
		 */
		unsubscribeStoreEvents()
		{
			COUNTER_MUTATIONS.forEach((mutation) => this.storeManager.off(mutation, this.onCounterMutation));
		}

		/**
		 * @protected
		 * @param {{payload: {data: {chatId: number}}}} mutation
		 */
		onCounterMutation(mutation)
		{
			if (mutation.payload.data.chatId !== this.#getChatId())
			{
				return;
			}

			this.onCounterChange?.();
		}

		/**
		 * Visibility rule of the row: the common gate of the feature, the right to write into this
		 * chat and a chat type from the whitelist. The type is asked for every controller and not
		 * only for the fallback one: the whitelist is the single answer to the question whether the
		 * feature belongs in this chat.
		 *
		 * @public
		 * @return {boolean}
		 */
		isAvailable()
		{
			if (!Feature.isScheduledMessagesAvailable)
			{
				return false;
			}

			const dialog = this.#getDialog();

			return Type.isPlainObject(dialog)
				&& ScheduledMessageChatTypes.includes(dialog.type)
				&& ChatPermission.canPost(dialog);
		}

		/**
		 * Rule of the badge: a page that came without a cursor of its own is the whole list and
		 * shows its size; a cursor means the list is longer than one page, and the badge shows a
		 * ready string instead of a number the client has never counted.
		 *
		 * @public
		 * @return {number|string}
		 */
		getCounter()
		{
			const chatId = this.#getChatId();
			if (chatId === 0 || !this.store.getters['scheduledMessageModel/isChatLoaded'](chatId))
			{
				return 0;
			}

			return this.store.getters['scheduledMessageModel/hasNextPage'](chatId)
				? OVERFLOW_COUNTER
				: this.store.getters['scheduledMessageModel/getSize'](chatId);
		}

		getInitialQueryMethod()
		{
			return this.isAvailable() ? RestMethod.imV2ChatMessageScheduledMessageGetList : '';
		}

		/**
		 * The size of the page is set explicitly instead of being left to the default of the
		 * contract: the '50+' of the badge is wired into the interface and would drift away from the
		 * number of records at any other size.
		 */
		getInitialQueryParams()
		{
			return {
				chatId: this.#getChatId(),
				limit: ScheduledMessagePageSize,
			};
		}

		/**
		 * @return {function(object): Promise<void>} the promise of laying the page down, awaited by
		 *   nobody in the batch and useful to a caller that has to know the page is in the model
		 */
		getInitialQueryHandler()
		{
			// RestManager calls the handler for a failed method of the batch as well: the emit goes
			// before the error check, so the error is caught here and not only in .catch(callBatch)
			return (response) => {
				if (response.error())
				{
					this.logger.error('getInitialQueryHandler.error', response.error());

					return Promise.resolve();
				}

				return this.#handlePage(response.data()).catch((error) => {
					this.logger.error('getInitialQueryHandler.handlePage', error);
				});
			};
		}

		/**
		 * @param {{scheduledMessages: Array<ScheduledMessageModelState>, lastCursor: ScheduledMessageCursor|null}} data
		 * @return {Promise<void>}
		 */
		async #handlePage(data)
		{
			const chatId = this.#getChatId();
			if (chatId === 0)
			{
				return;
			}

			await this.store.dispatch('scheduledMessageModel/set', {
				chatId,
				scheduledMessages: Type.isArray(data?.scheduledMessages) ? data.scheduledMessages : [],
				cursor: Type.isPlainObject(data?.lastCursor) ? data.lastCursor : null,
			});

			this.onCounterChange?.();
		}

		/**
		 * @return {MessengerCoreStoreManager}
		 */
		get storeManager()
		{
			return serviceLocator.get('core').getStoreManager();
		}

		/**
		 * @return {DialoguesModelState|undefined}
		 */
		#getDialog()
		{
			return this.store.getters['dialoguesModel/getById'](this.dialogId);
		}

		/**
		 * @return {number}
		 */
		#getChatId()
		{
			return this.#getDialog()?.chatId ?? 0;
		}
	}

	module.exports = { SidebarScheduledMessageService };
});

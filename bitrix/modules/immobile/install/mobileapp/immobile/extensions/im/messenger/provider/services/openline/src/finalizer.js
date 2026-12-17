/**
 * @module im/messenger/provider/services/openline/src/finalizer
 */
jn.define('im/messenger/provider/services/openline/src/finalizer', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { RecentDataProvider, ChatDataProvider } = require('im/messenger/provider/data');
	const {
		ChatDeletionOrigin,
		ChatDeletionReason,
	} = require('im/messenger/application/lib/chat-deletion-manager');

	const logger = getLoggerWithContext('provider--services--openline', 'OpenlineChatFinalizer');

	/**
	 * Takes a chat closed by an operator action out of the screens and the store: the list row,
	 * the session, the chat data, the draft and the counters.
	 */
	class OpenlineChatFinalizer
	{
		#finalizedChats;
		#getStore;
		#getService;
		#createRecentProvider;
		#createChatProvider;

		/**
		 * @param {OpenlineChatFinalizerOptions} [options]
		 */
		constructor({
			finalizedChats = null,
			getStore = () => serviceLocator.get('core').getStore(),
			getService = (name) => serviceLocator.get(name),
			createRecentProvider = () => new RecentDataProvider(),
			createChatProvider = () => new ChatDataProvider(),
		} = {})
		{
			this.#finalizedChats = finalizedChats;
			this.#getStore = getStore;
			this.#getService = getService;
			this.#createRecentProvider = createRecentProvider;
			this.#createChatProvider = createChatProvider;
		}

		/**
		 * Every step runs even when an earlier one fails; only the close of the screens decides the result.
		 * @param {DialogId} dialogId
		 * @return {Promise<boolean>} whether the screens of the chat were closed; a chat already removed counts as closed
		 */
		async finalize(dialogId)
		{
			const store = this.#getStore();
			const dialog = store.getters['dialoguesModel/getById'](dialogId);
			const recentItem = store.getters['recentModel/getById'](dialogId);
			if (!dialog && !recentItem)
			{
				return true;
			}

			const chatId = Number(dialog?.chatId ?? 0);
			const parentChatId = dialog?.parentChatId ?? 0;
			const chatType = dialog?.type ?? null;
			// Only the manager of an open chat can cancel its pending save, otherwise the draft comes back.
			const draftManager = this.#getService(String(dialogId))?.locator?.get('draft-manager') ?? null;

			if (chatId > 0)
			{
				const sessionId = store.getters['dialoguesModel/openlinesModel/getSession'](chatId)?.id ?? 0;
				this.#finalizedChats?.mark(chatId, sessionId);
			}

			// The close goes first: the deletion manager finds the open child screens by the chat data.
			const deletionManager = this.#getService('chat-deletion-manager');
			const isClosed = await this.#runStep('announce', () => deletionManager?.announceDeleted({
				dialogId,
				chatId,
				parentChatId,
				chatType,
				origin: ChatDeletionOrigin.local,
				reason: ChatDeletionReason.delete,
				shouldShowAlert: false,
				shouldSendDeleteAnalytics: false,
				deleteByCurrentUserFromMobile: true,
			}));

			await this.#runStep('recent', () => this.#createRecentProvider().delete({ dialogId }));
			if (chatId > 0)
			{
				await this.#runStep('session', () => {
					return store.dispatch('dialoguesModel/openlinesModel/delete', { chatId });
				});
			}
			await this.#runStep('chat', () => this.#createChatProvider().delete({ dialogId }));

			await this.#runStep('draft', () => {
				return draftManager
					? draftManager.clearDraft()
					: store.dispatch('draftModel/delete', { dialogId })
				;
			});

			if (chatId > 0)
			{
				await this.#runStep('counters', () => {
					return this.#getService('counters-update-system')?.deleteCountersByChatIdList([chatId]);
				});
			}
			await this.#runStep('tab-counters', () => this.#getService('tab-counters')?.update());

			return isClosed && Boolean(deletionManager);
		}

		/**
		 * @param {string} stepName
		 * @param {() => unknown} step
		 * @return {Promise<boolean>} whether the step went through
		 */
		async #runStep(stepName, step)
		{
			try
			{
				await step();

				return true;
			}
			catch (error)
			{
				logger.error(`finalize: step ${stepName} failed`, error);

				return false;
			}
		}
	}

	module.exports = { OpenlineChatFinalizer };
});

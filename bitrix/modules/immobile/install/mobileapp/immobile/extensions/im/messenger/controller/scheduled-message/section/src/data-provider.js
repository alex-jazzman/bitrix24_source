/**
 * @module im/messenger/controller/scheduled-message/section/src/data-provider
 */
jn.define('im/messenger/controller/scheduled-message/section/src/data-provider', (require, exports, module) => {
	const { ScheduledMessagePageSize } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ScheduledMessageService } = require('im/messenger/provider/services/scheduled-message');

	/**
	 * Source of data of the section. What is on the screen it reads from the model; what the model
	 * cannot answer it keeps itself: whether a request is in flight and whether the first page of
	 * this opening has already come back.
	 *
	 * The transport belongs to the service: it replaces the collection with the first page and
	 * continues the section from the cursor the model keeps, so neither rule is repeated here.
	 *
	 * @implements {IScheduledMessageSectionSource}
	 */
	class ScheduledMessageSectionDataProvider
	{
		/**
		 * @param {{chatId: number}} params
		 */
		constructor({ chatId })
		{
			this.chatId = chatId;
			this.isLoading = false;
			this.isFirstPageLoaded = false;
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * @return {ScheduledMessageSectionPage}
		 */
		getPage()
		{
			const isChatLoaded = this.store.getters['scheduledMessageModel/isChatLoaded'](this.chatId);

			return {
				items: isChatLoaded
					? this.store.getters['scheduledMessageModel/getByChatId'](this.chatId)
					: null,
				hasNextPage: this.store.getters['scheduledMessageModel/hasNextPage'](this.chatId),
			};
		}

		/**
		 * Reread of the section at the opening: neither the move to 'not sent' nor the cascade
		 * deletions come as events, so the list is true to the server only at this moment.
		 *
		 * The collection is not cleared beforehand - the answer replaces it whole. Clearing it first
		 * would drop the page the batch of the sidebar has already laid down, and the section would
		 * open with a blink of emptiness instead of the list.
		 *
		 * @return {Promise<void>}
		 */
		async loadFirstPage()
		{
			if (this.isLoading)
			{
				return;
			}

			this.isLoading = true;

			try
			{
				await ScheduledMessageService.loadFirstPage({
					chatId: this.chatId,
					limit: ScheduledMessagePageSize,
				});

				this.isFirstPageLoaded = true;
			}
			finally
			{
				this.isLoading = false;
			}
		}

		/**
		 * Continuation of the section. Until the first page of this opening is back, the cursor of
		 * the model belongs to the previous set, and going on by it would bring gaps and doubles.
		 *
		 * @return {Promise<void>}
		 */
		async loadNextPage()
		{
			if (this.isLoading || !this.isFirstPageLoaded)
			{
				return;
			}

			this.isLoading = true;

			try
			{
				await ScheduledMessageService.loadNextPage({
					chatId: this.chatId,
					limit: ScheduledMessagePageSize,
				});
			}
			finally
			{
				this.isLoading = false;
			}
		}
	}

	module.exports = { ScheduledMessageSectionDataProvider };
});

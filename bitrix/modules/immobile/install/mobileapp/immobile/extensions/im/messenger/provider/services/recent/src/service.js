/**
 * @module im/messenger/provider/services/recent/service
 */
jn.define('im/messenger/provider/services/recent/service', (require, exports, module) => {
	const { PinService } = require('im/messenger/provider/services/recent/pin');
	const { HideService } = require('im/messenger/provider/services/recent/hide');
	const { DraftRowService } = require('im/messenger/provider/services/recent/draft-row');

	/**
	 * @class RecentService
	 */
	class RecentService
	{
		/** @type {PinService} */
		#pinService;
		/** @type {HideService} */
		#hideService;
		/** @type {DraftRowService} */
		#draftRowService;

		get pinService()
		{
			this.#pinService = this.#pinService ?? new PinService();

			return this.#pinService;
		}

		get hideService()
		{
			this.#hideService = this.#hideService ?? new HideService();

			return this.#hideService;
		}

		get draftRowService()
		{
			this.#draftRowService = this.#draftRowService ?? new DraftRowService();

			return this.#draftRowService;
		}

		pinChat(dialogId)
		{
			this.pinService.pinChat(dialogId);
		}

		unpinChat(dialogId)
		{
			this.pinService.unpinChat(dialogId);
		}

		hideChat(dialogId)
		{
			this.hideService.hideChat(dialogId);
		}

		/**
		 * @desc Brings the row of the chat in line with its draft: creates it, takes it off, or leaves
		 *   the former update to do its work.
		 * @param {DialogId} dialogId
		 * @param {{isSent?: boolean}} [options]
		 * @return {Promise<void>}
		 */
		applyDraft(dialogId, options)
		{
			return this.draftRowService.applyDraft(dialogId, options);
		}

		/**
		 * @desc The user hid the chat from the list: its draft brings no row back until a new message
		 *   returns the chat by itself.
		 * @param {DialogId} dialogId
		 */
		markChatHidden(dialogId)
		{
			this.draftRowService.markHidden(dialogId);
		}

		/**
		 * @desc The hiding was rolled back: the draft of the chat holds its row again.
		 * @param {DialogId} dialogId
		 */
		unmarkChatHidden(dialogId)
		{
			this.draftRowService.unmarkHidden(dialogId);
		}
	}

	module.exports = {
		RecentService,
	};
});

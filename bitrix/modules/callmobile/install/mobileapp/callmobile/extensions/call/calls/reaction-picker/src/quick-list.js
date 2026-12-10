/**
 * @module call/calls/reaction-picker/src/quick-list
 */
jn.define('call/calls/reaction-picker/src/quick-list', (require, exports, module) => {
	const { CallSettingsManager } = require('call/settings-manager');

	// Via ajax: the Reaction controller is NOT_REST, so BX.rest.callMethod does not reach it.
	const QUICK_LIST_ACTION = 'call.Reaction.getQuickList';

	const QUICK_LIST_SIZE = 6;

	/**
	 * Six quick reactions in the server order.
	 *
	 * The picker shows the last known row and never swaps it while open: a row changing under the finger
	 * makes the user tap a different reaction. A fresh answer is kept for the next opening.
	 *
	 * A sent reaction is lifted to the front right away, the way the server orders the row: an answer
	 * asked before the server recorded it must not take it back.
	 */
	class ReactionQuickList
	{
		static pending = null;

		static last = null;

		// sent in this app session, oldest first
		static recent = [];

		/**
		 * @return {string[]}
		 */
		static getKnown()
		{
			return ReactionQuickList.last ?? ReactionQuickList.getSeed();
		}

		/**
		 * Asked when the reactions button shows up, so the first opening already has the personal row.
		 */
		static preload()
		{
			if (ReactionQuickList.last === null)
			{
				void ReactionQuickList.refresh();
			}
		}

		/**
		 * @param {string} reactionId - a reaction that has actually been sent
		 */
		static noteSent(reactionId)
		{
			ReactionQuickList.recent = [...ReactionQuickList.recent.filter((id) => id !== reactionId), reactionId]
				.slice(-QUICK_LIST_SIZE);
			ReactionQuickList.last = ReactionQuickList.raiseRecent(ReactionQuickList.getKnown());
		}

		/**
		 * @return {Promise<string[]>}
		 */
		static refresh()
		{
			return ReactionQuickList.get().then((ids) => {
				ReactionQuickList.last = ReactionQuickList.raiseRecent(ids);

				return ReactionQuickList.last;
			});
		}

		/**
		 * @param {string[]} ids
		 * @return {string[]}
		 */
		static raiseRecent(ids)
		{
			return ReactionQuickList.recent.reduce(
				(row, reactionId) => [reactionId, ...row.filter((id) => id !== reactionId)].slice(0, QUICK_LIST_SIZE),
				ids,
			);
		}

		/**
		 * Never rejects: an unanswered request falls back to the known row, or to the server seed from the call settings.
		 * Concurrent requests share one in-flight promise.
		 *
		 * @return {Promise<string[]>}
		 */
		static get()
		{
			ReactionQuickList.pending ??= ReactionQuickList.fetch()
				.then((ids) => {
					ReactionQuickList.pending = null;

					return ids;
				})
			;

			return ReactionQuickList.pending;
		}

		/**
		 * @return {Promise<string[]>}
		 */
		static async fetch()
		{
			try
			{
				const response = await BX.ajax.runAction(QUICK_LIST_ACTION, { data: {} });
				const items = response?.data?.items;

				if (Array.isArray(items))
				{
					const ids = items.filter((id) => BX.type.isNotEmptyString(id));
					if (ids.length > 0)
					{
						return ids.slice(0, QUICK_LIST_SIZE);
					}
				}
			}
			catch (error)
			{
				console.warn('ReactionQuickList: keeping the known row', error);
			}

			return ReactionQuickList.getKnown();
		}

		/**
		 * @return {string[]}
		 */
		static getSeed()
		{
			return CallSettingsManager.reactionsSeed.slice(0, QUICK_LIST_SIZE);
		}
	}

	module.exports = { ReactionQuickList };
});

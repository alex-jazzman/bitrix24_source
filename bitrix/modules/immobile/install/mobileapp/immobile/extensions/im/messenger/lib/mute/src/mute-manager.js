/**
 * @module im/messenger/lib/mute/src/mute-manager
 */
jn.define('im/messenger/lib/mute/src/mute-manager', (require, exports, module) => {
	const { Type } = require('type');
	const { ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	/**
	 * The rules of one person as a single snapshot: the chats of every muted personal folder and
	 * the sections of every muted system folder. Kept by key and not as lists, because the hot path
	 * asks the question once per counter row and can afford a lookup by key and nothing more.
	 *
	 * A section is not a rule on its own: the folder it comes from holds the chats of one level of
	 * nesting, and the same section exists on the others. The frame beside the section is that level
	 * - `null` for every one of them, a chatId for the chats of that parent, and the zero of a root
	 * folder for the root list. Frames come as a set, because the folder of the root list and the
	 * folder inside a project can be muted at once and both name the same section.
	 *
	 * @typedef {{ chatIds: Set<number>, recentSections: Map<string, Set<?number>> }} MuteRuleSet
	 */

	/**
	 * The single answer to "does this chat make a sound". Two levels meet here and nowhere else:
	 * the own mute of the chat, which the person switched themselves, and the rule of a folder,
	 * which covers every chat of that folder at once.
	 *
	 * The class knows nothing of colours, icons or menu items: it answers the question, and the
	 * caller decides what to do with the answer.
	 *
	 * @class MuteManager
	 */
	class MuteManager
	{
		/**
		 * The own mute of the chat: the person switched the sound off for this chat by hand. Three
		 * surfaces of the messenger manage exactly this value, and so do the icon next to the chat
		 * title and the item of the row menu.
		 *
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		static hasOwnMute(dialogId)
		{
			const muteList = MuteManager.#getStore().getters['dialoguesModel/getById'](dialogId)?.muteList;
			if (!Type.isArrayFilled(muteList))
			{
				return false;
			}

			return muteList.includes(serviceLocator.get('core').getUserId());
		}

		/**
		 * Whether at least one folder rule covers the chat. The own mute of the chat is not asked
		 * about here: this is the folder half of the answer alone.
		 *
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		static isMutedByFolder(dialogId)
		{
			const store = MuteManager.#getStore();
			const chatId = store.getters['dialoguesModel/getById'](dialogId)?.chatId;
			if (!Type.isNumber(chatId))
			{
				return false;
			}

			// One row answers for both halves a section rule needs: the sections of the chat and the
			// parent it hangs under. Taking the parent from anywhere else would let the two disagree.
			const counterState = store.getters['counterModel/getByChatId'](chatId);

			return MuteManager.isMutedInRuleSet(store.getters['folderModel/getMuteRuleSet'](), {
				chatId,
				recentSections: counterState?.recentSections,
				parentChatId: counterState?.parentChatId,
				hasOwnMute: false,
			});
		}

		/**
		 * The whole answer: the chat is muted either because the person switched it off or because a
		 * folder rule covers it.
		 *
		 * @param {string} dialogId
		 * @return {boolean}
		 */
		static isMuted(dialogId)
		{
			return MuteManager.hasOwnMute(dialogId) || MuteManager.isMutedByFolder(dialogId);
		}

		/**
		 * The hot path. Touches neither the store nor the models: the rule set is taken by the
		 * caller once per recalculation, and the fields of the counter row the caller already holds.
		 *
		 * @param {?MuteRuleSet} ruleSet
		 * @param {object} row
		 * @param {number} row.chatId
		 * @param {Array<string>} [row.recentSections] sections of the counter row
		 * @param {number} [row.parentChatId] the chat the row hangs under, as the counter row stores
		 *   it; a row without one is a chat of the root list
		 * @param {boolean} [row.hasOwnMute] the own mute of the chat, as the counter row stores it
		 * @return {boolean}
		 */
		static isMutedInRuleSet(ruleSet, { chatId, recentSections, parentChatId, hasOwnMute })
		{
			return hasOwnMute === true
				|| MuteManager.#isCoveredByRules(ruleSet, chatId, recentSections, parentChatId);
		}

		/**
		 * @param {?MuteRuleSet} ruleSet
		 * @param {number} chatId
		 * @param {Array<string>} [recentSections]
		 * @param {number} [parentChatId]
		 * @return {boolean}
		 */
		static #isCoveredByRules(ruleSet, chatId, recentSections, parentChatId)
		{
			// The person without a single rule takes the shortest path, and their answer stays what
			// it was before the folders learned to carry one.
			if (!ruleSet || (ruleSet.chatIds.size === 0 && ruleSet.recentSections.size === 0))
			{
				return false;
			}

			if (ruleSet.chatIds.has(chatId))
			{
				return true;
			}

			// Accepted limitation. The server blanks the sections of a parent the user does not have
			// in their own list, so that the counters of its children do not surface in the common
			// badge through an invisible parent (UserCountersCollector). An empty set therefore reads
			// here as "no rule covers this row", and the unread of such a parent's children keeps
			// counting even while the system folder above them is muted. Rare, and the cure costs
			// either a second set of sections on the wire or those children surfacing again.
			if (!Type.isArrayFilled(recentSections))
			{
				return false;
			}

			return recentSections.some((section) => {
				const frames = ruleSet.recentSections.get(section);

				return frames !== undefined && MuteManager.isCoveredByFrames(frames, parentChatId);
			});
		}

		/**
		 * Whether a set of nesting frames covers a row hanging under `parentChatId`. The rule set
		 * asks it: one section can be muted by folders of several levels at once, and the answer has
		 * to stay a lookup by key.
		 *
		 * @param {Set<?number>} frames
		 * @param {number} [parentChatId] the chat the row hangs under, as the counter row stores it
		 * @return {boolean}
		 */
		static isCoveredByFrames(frames, parentChatId)
		{
			// `null` among the frames is the folder that holds every level of nesting at once.
			return frames.has(null) || frames.has(MuteManager.toRowFrame(parentChatId));
		}

		/**
		 * The same question about a single frame. The composition of a folder asks it - one folder
		 * carries one frame - and asks it here, so the chats a folder counts and the chats its rule
		 * silences cannot drift apart.
		 *
		 * @param {?number} frame the frame of the folder: `null` reaches every level of nesting
		 * @param {number} [parentChatId] the chat the row hangs under, as the counter row stores it
		 * @return {boolean}
		 */
		static isInsideFrame(frame, parentChatId)
		{
			return frame === null || frame === MuteManager.toRowFrame(parentChatId);
		}

		/**
		 * The level a counter row hangs at. A chat of the root list carries no parent, and the frame
		 * of a root folder is written with the very same zero, so the two meet on one value.
		 *
		 * @param {number} [parentChatId]
		 * @return {number}
		 */
		static toRowFrame(parentChatId)
		{
			return Type.isNumber(parentChatId) ? parentChatId : ROOT_PARENT_CHAT_ID;
		}

		static #getStore()
		{
			return serviceLocator.get('core').getStore();
		}
	}

	module.exports = { MuteManager };
});

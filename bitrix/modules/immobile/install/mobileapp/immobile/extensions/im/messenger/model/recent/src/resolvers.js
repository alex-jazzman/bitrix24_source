/**
 * @module im/messenger/model/recent/resolvers
 */
jn.define('im/messenger/model/recent/resolvers', (require, exports, module) => {
	const {
		RecentFilterId,
		RecentTabByNavigationTab,
		ROOT_PARENT_CHAT_ID,
	} = require('im/messenger/const');

	const { MuteManager } = require('im/messenger/lib/mute');

	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const logger = getLoggerWithContext('model--recent', 'filterResolvers');

	/**
	 * Whether the row of the counter is muted for any reason: the field of the row carries the own
	 * mute of the chat, the rule set brings the folder half.
	 *
	 * @param {?CounterModelState} counterState
	 * @param {?MuteRuleSet} ruleSet
	 * @return {boolean}
	 */
	function isMutedRow(counterState, ruleSet)
	{
		if (!counterState)
		{
			return false;
		}

		return MuteManager.isMutedInRuleSet(ruleSet, {
			chatId: counterState.chatId,
			recentSections: counterState.recentSections,
			parentChatId: counterState.parentChatId,
			hasOwnMute: counterState.isMuted,
		});
	}

	/**
	 * @param {string} tabId
	 * @param {Set<DialogId>} baseIds
	 * @param {MessengerStore<RecentMessengerModel>['rootGetters']} rootGetters
	 * @param {number} [parentChatId]
	 * @param {Set<string>} [sections] recent sections of the tab; a tab with a section of its
	 *   own may leave it out, the map answers for it
	 * @returns {Set<DialogId>}
	 */
	function resolveUnreadFilter(tabId, baseIds, rootGetters, parentChatId = ROOT_PARENT_CHAT_ID, sections = null)
	{
		const result = new Set();
		const ownSection = RecentTabByNavigationTab[tabId];
		const tabSections = sections ?? new Set(ownSection === undefined ? [] : [ownSection]);
		const getByChatId = rootGetters['counterModel/getByChatId'];
		const getCounterByChatId = rootGetters['counterModel/getCounterByChatId'];
		const getNumberChildCounters = rootGetters['counterModel/getNumberChildCounters'];
		const isNested = parentChatId !== ROOT_PARENT_CHAT_ID;
		// Once per pass over the list, not once per row: the rules of the person do not change
		// while the set of the filter is being built.
		const muteRuleSet = rootGetters['folderModel/getMuteRuleSet']();

		for (const dialogId of baseIds)
		{
			const dialog = rootGetters['dialoguesModel/getById'](dialogId);
			if (!dialog || !dialog.chatId)
			{
				continue;
			}

			const counterModel = getByChatId(dialog.chatId);
			if (isMutedRow(counterModel, muteRuleSet))
			{
				continue;
			}

			const mainCounter = getCounterByChatId(dialog.chatId);
			const childCounters = getNumberChildCounters(dialog.chatId, muteRuleSet);
			const totalCounter = mainCounter + childCounters;
			if (totalCounter > 0)
			{
				result.add(String(dialogId));
			}
		}

		const counterMarkedAsUnread = rootGetters['counterModel/getCounterMarkedAsUnread']();
		for (const counterModel of counterMarkedAsUnread)
		{
			if (isMutedRow(counterModel, muteRuleSet))
			{
				continue;
			}

			if (!counterModel?.recentSections.some((section) => tabSections.has(section)))
			{
				continue;
			}

			if (isNested && counterModel.parentChatId !== parentChatId)
			{
				continue;
			}

			const dialog = rootGetters['dialoguesModel/getByChatId'](counterModel.chatId);
			if (dialog && baseIds.has(String(dialog.dialogId)))
			{
				result.add(String(dialog.dialogId));
			}
		}

		logger.log('resolveUnreadFilter', { baseIds, result, parentChatId });

		return result;
	}

	const filterResolvers = {
		[RecentFilterId.unread]: resolveUnreadFilter,
	};

	module.exports = { filterResolvers };
});

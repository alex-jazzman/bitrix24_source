/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/read-info
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/src/read-info', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');

	/**
	 * @param {Record<string, number>|null|undefined} reactionCounters
	 * @return {number} total reactions counted by instances (not by people)
	 */
	function getTotalReactionsCount(reactionCounters)
	{
		if (!reactionCounters)
		{
			return 0;
		}

		return Object.values(reactionCounters).reduce((sum, count) => sum + (Number(count) || 0), 0);
	}

	/**
	 * Reactors deduplicated to people. Accepts both the mobile Map state and a plain object.
	 * @param {Map<string, number[]>|Record<string, number[]>|null|undefined} reactionUsers
	 * @return {number[]}
	 */
	function collectReactorUserIds(reactionUsers)
	{
		if (!reactionUsers)
		{
			return [];
		}

		const groups = reactionUsers instanceof Map
			? [...reactionUsers.values()]
			: Object.values(reactionUsers);

		const userIds = groups.flatMap((users) => (Type.isArray(users) ? users : []));

		return [...new Set(userIds)];
	}

	/**
	 * The reaction of the other side is the one whose counter is bigger than the current user's own
	 * share of it: the model keeps at most a few ids per reaction, so reactionUsers cannot answer this.
	 * @param {?ReactionsModelState} reactions
	 * @return {?string}
	 */
	function getOpponentReaction(reactions)
	{
		const counters = reactions?.reactionCounters ?? {};
		const ownReactions = reactions?.ownReactions;

		const opponentEntry = Object.entries(counters).find(([reaction, count]) => {
			return (Number(count) || 0) > (hasOwnReaction(ownReactions, reaction) ? 1 : 0);
		});

		return opponentEntry ? opponentEntry[0] : null;
	}

	/**
	 * Accepts both the Set kept by the model and a plain array coming from a raw payload.
	 * @param {Set<string>|string[]|null|undefined} ownReactions
	 * @param {string} reaction
	 * @return {boolean}
	 */
	function hasOwnReaction(ownReactions, reaction)
	{
		if (ownReactions instanceof Set)
		{
			return ownReactions.has(reaction);
		}

		return Type.isArray(ownReactions) && ownReactions.includes(reaction);
	}

	/**
	 * @param {ReadInfoStateOptions} options
	 * @return {ReadInfoState}
	 */
	function getReadInfoState(options)
	{
		const { isViewedOnlyRow, isOwnMessage, viewedByOthers, reactionsCount } = options;

		if (isViewedOnlyRow)
		{
			return {
				visible: isOwnMessage && viewedByOthers,
				clickable: false,
			};
		}

		return {
			visible: viewedByOthers || reactionsCount > 0,
			clickable: true,
		};
	}

	/**
	 * Reactions take priority over views in the single counter.
	 * @param {?number} viewedCount
	 * @param {number} reactionsCount
	 * @return {string}
	 */
	function buildGroupReadInfoTitle(viewedCount, reactionsCount)
	{
		if (reactionsCount > 0)
		{
			return Loc.getMessagePlural(
				'IMMOBILE_MESSENGER_MESSAGE_READ_INFO_REACTIONS',
				reactionsCount,
				{ '#COUNT#': String(reactionsCount) },
			);
		}

		if (!Type.isNumber(viewedCount))
		{
			return Loc.getMessage('IMMOBILE_MESSENGER_MESSAGE_READ_INFO_READ');
		}

		return Loc.getMessagePlural(
			'IMMOBILE_MESSENGER_MESSAGE_READ_INFO_VIEWS',
			viewedCount,
			{ '#COUNT#': String(viewedCount) },
		);
	}

	/**
	 * @desc Строка 1-1 повторяет карточку из макета: заголовок «Просмотрено», дата — подписью
	 * под ним, метка прочтения — справа. Дата в заголовок больше не подставляется.
	 * @return {string}
	 */
	function buildUserChatReadInfoTitle()
	{
		return Loc.getMessage('IMMOBILE_MESSENGER_MESSAGE_READ_INFO_READ');
	}

	module.exports = {
		getTotalReactionsCount,
		collectReactorUserIds,
		getOpponentReaction,
		getReadInfoState,
		buildGroupReadInfoTitle,
		buildUserChatReadInfoTitle,
	};
});

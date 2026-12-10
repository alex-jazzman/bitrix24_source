import { Loc } from 'main.core';

import { type ImModelReactions } from 'im.v2.model';

export type MessageAudienceStateOptions = {
	isUserChat: boolean,
	isOwnMessage: boolean,
	viewedByOthers: boolean,
	reactionsCount: number,
};

export type MessageAudienceState = {
	visible: boolean,
	clickable: boolean,
};

export function collectReactorUserIds(reactionUsers: ?{[reaction: string]: Set<number>}): number[]
{
	const userIds = Object.values(reactionUsers ?? {}).flatMap((users: Set<number>) => [...users]);

	return [...new Set(userIds)];
}

// The reaction of the other side is the one whose counter is bigger than the current user's own
// share of it: the model keeps at most a few ids per reaction, so reactionUsers cannot answer this.
export function getOpponentReaction(reactions: ?ImModelReactions): ?string
{
	const counters = reactions?.reactionCounters ?? {};
	const ownReactions = reactions?.ownReactions ?? new Set();

	const opponentEntry = Object.entries(counters).find(([reaction, count]) => {
		return count > (ownReactions.has(reaction) ? 1 : 0);
	});

	return opponentEntry ? opponentEntry[0] : null;
}

export function getMessageAudienceState(options: MessageAudienceStateOptions): MessageAudienceState
{
	const { isUserChat, isOwnMessage, viewedByOthers, reactionsCount } = options;

	if (isUserChat)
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

export function buildGroupMessageAudienceTitle(viewedCount: ?number, reactionsCount: number): ?string
{
	if (reactionsCount > 0)
	{
		return Loc.getMessagePlural('IM_LIB_MENU_MESSAGE_AUDIENCE_REACTIONS', reactionsCount, {
			'#COUNT#': reactionsCount,
		});
	}

	if (!Number.isInteger(viewedCount) || viewedCount <= 0)
	{
		return null;
	}

	return Loc.getMessagePlural('IM_LIB_MENU_MESSAGE_AUDIENCE_VIEWS', viewedCount, {
		'#COUNT#': viewedCount,
	});
}

export function getGroupMessageAudiencePendingTitle(): string
{
	return Loc.getMessage('IM_LIB_MENU_MESSAGE_AUDIENCE_VIEWS_PENDING');
}

export function buildUserChatMessageAudienceTitle(formattedDate: ?string): string
{
	if (!formattedDate)
	{
		return Loc.getMessage('IM_LIB_MENU_MESSAGE_AUDIENCE_READ');
	}

	return Loc.getMessage('IM_LIB_MENU_MESSAGE_AUDIENCE_READ_AT', {
		'#DATE#': formattedDate,
	});
}

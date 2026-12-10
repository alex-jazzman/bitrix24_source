import { Type } from 'main.core';
import { ReactionName, ReactionTitle } from 'ui.reaction.item';

/**
 * Client-side twin of \Bitrix\Call\Reaction\ReactionCatalog: the hidden ids must match the server,
 * which refuses anything outside its own set.
 */

/** Ids excluded from the visible set; mirrors ReactionCatalog::HIDDEN. */
const HIDDEN_REACTIONS: string[] = [
	'signHorns',
	'faceWithStuckOutTongue',
];

/** Quick row shown until the server answers with its own order. */
export const REACTION_SEED: string[] = [
	'like',
	'laugh',
	'partyingFace',
	'wonder',
	'fire',
	'redHeart',
];

export const QUICK_ROW_SIZE = 6;
export const GRID_ROW_SIZE = 7;

/** The feed reads out at most one reaction per interval: a webinar sends dozens at once. */
export const ANNOUNCE_INTERVAL_MS = 1500;

export function getReactionTitle(reactionId: string): string
{
	const titles: Record<string, string | null | undefined> = ReactionTitle;

	return titles[reactionId] ?? reactionId;
}

let visibleReactions: string[] | null = null;

/** Order of the extended grid only; the quick row is ordered by the server. */
export function getVisibleReactions(): string[]
{
	if (visibleReactions === null)
	{
		visibleReactions = Object.values(ReactionName)
			.filter((name: string) => !HIDDEN_REACTIONS.includes(name));
	}

	return visibleReactions;
}

export function isVisibleReaction(reactionId: unknown): reactionId is string
{
	return Type.isStringFilled(reactionId) && getVisibleReactions().includes(reactionId);
}

/**
 * The transport sender is the author: a reaction with no sender, or whose body names someone else, is spoofed.
 * Senders stamp `senderId` themselves, so this rejects only an inconsistent spoof.
 */
export function hasConsistentAuthor(reaction: { senderId?: unknown, userId?: unknown } | null | undefined): boolean
{
	if (!reaction)
	{
		return false;
	}

	const { senderId, userId } = reaction;
	if (senderId === undefined || senderId === null || senderId === '')
	{
		return false;
	}


	// numbers from the engines, strings from the iOS signaling path
	return userId === undefined || userId === null || String(userId) === String(senderId);
}

// untrusted on the guest path: escaped at the sink, capped here to protect the layout and the screen reader
export const MAX_AUTHOR_NAME_LENGTH = 48;

export function cutAuthorName(name: unknown): string
{
	return Type.isStringFilled(name) ? name.trim().slice(0, MAX_AUTHOR_NAME_LENGTH) : '';
}

/** Keeps the server order; padding only fills a row the server left short, so the picker shows no gap. */
export function resolveQuickList(items: unknown, fallback: string[] = REACTION_SEED): string[]
{
	const row: string[] = [];
	const push = (candidate: unknown): void => {
		if (row.length < QUICK_ROW_SIZE && isVisibleReaction(candidate) && !row.includes(candidate))
		{
			row.push(candidate);
		}
	};

	if (Type.isArray(items))
	{
		items.forEach(push);
	}

	fallback.forEach(push);
	getVisibleReactions().forEach(push);

	return row;
}

/** c_element values of analytics: the server accepts only this closed set. */
export const ReactionSource = Object.freeze({
	quickSet: 'quick_set',
	extendedList: 'extended_list',
});

/** Optimistic and session-local: the server owns the order and delivers it on the next opening. */
export function promoteReaction(row: string[], reactionId: string): string[]
{
	if (!isVisibleReaction(reactionId))
	{
		return row;
	}

	const rest = row.filter((id) => id !== reactionId);

	return [reactionId, ...rest].slice(0, Math.max(row.length, 1));
}

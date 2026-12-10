import { Type } from 'main.core';

import { MessageManager } from 'im.v2.lib.message';

type MessageId = string | number;

type PanelItem = {
	messageId: number,
};

type PanelChatState = {
	items: Map<number, PanelItem>,
	hasNextPage: boolean,
};

type PanelGroupedChatState = {
	[group: string]: PanelChatState,
};

type PanelCollection = {[chatId: number]: PanelChatState | PanelGroupedChatState};

type PanelState = {
	collection: PanelCollection,
	collectionSearch: PanelCollection,
	historyLimitExceededCollection: {[chatId: number]: boolean},
	historyBorderCollection: {[chatId: number]: number},
};

type ClearPayload = {
	chatId: number,
	lastId?: number,
};

type BorderState = {
	historyBorderCollection: {[key: number | string]: number},
};

type KeepAboveBorder = (
	chatState: PanelChatState | PanelGroupedChatState,
	lastId: number,
) => PanelChatState | PanelGroupedChatState;

/**
 * A history cleanup removes everything up to its border and keeps whatever arrived above it, so an
 * absent or zero border means the whole collection goes.
 */
export function isHistoryBorderKnown(lastId: ?number): boolean
{
	return lastId > 0;
}

/**
 * The single rule for a message and a cleanup border, shared by the collection the cleanup empties
 * and by the responses written into it afterwards. A message being sent has no server id to compare
 * with the border yet, and the cleanup does not touch it either, so it survives whatever the border is.
 */
export function isMessageAboveHistoryBorder(messageId: MessageId, lastId: ?number): boolean
{
	if (MessageManager.isTempMessage(messageId))
	{
		return true;
	}

	return isHistoryBorderKnown(lastId) && messageId > lastId;
}

/**
 * The other side of the same rule, for a server id that arrives after the cleanup: the answer to a
 * send the server accepted before it names a message the cleanup has already hidden. A chat with no
 * border behind it was never cleared, and a message still being sent has no server id to compare.
 */
export function isMessageBehindHistoryBorder(messageId: MessageId, lastId: ?number): boolean
{
	return isHistoryBorderKnown(lastId) && Type.isNumber(messageId) && !isMessageAboveHistoryBorder(messageId, lastId);
}

/**
 * Every sidebar panel loses the items of the messages the cleanup removed and keeps the ones of a
 * message that arrived above the border, the way the server keeps those rows.
 */
export function clearPanelChat(panelState: PanelState, payload: ClearPayload)
{
	clearChat(panelState, payload, keepItemsAboveBorder);
}

/**
 * Same as {@link clearPanelChat} for the files panel, the only one that splits the items of a chat
 * into groups.
 */
export function clearGroupedPanelChat(panelState: PanelState, payload: ClearPayload)
{
	clearChat(panelState, payload, keepGroupItemsAboveBorder);
}

/**
 * A response formed before the cleanup carries only what the cleanup removed: the border is the newest
 * message the chat had when it ran, so nothing such a response holds is above it. For a chat with a
 * known border that response changes nothing - neither the items nor the pagination state, which the
 * cleanup has already settled.
 */
export function isStaleAfterHistoryCleanup(panelState: PanelState, chatId: number, items: PanelItem[]): boolean
{
	const border = panelState.historyBorderCollection[chatId];
	if (!isHistoryBorderKnown(border) || items.length === 0)
	{
		return false;
	}

	return items.every((item: PanelItem) => !isMessageAboveHistoryBorder(item.messageId, border));
}

/**
 * The border of a cleanup the server refused never existed, so the restore takes it back down - but
 * only its own: a cleanup the server did apply is reported by pull with a border of its own, and a
 * border that is no longer the one the operation wrote belongs to that cleanup. One rule for every
 * collection that remembers a border: the messages, the recent list and the sidebar panels.
 */
export function revertHistoryBorder(state: BorderState, key: number | string, expectedLastId: number, lastId: ?number)
{
	if (state.historyBorderCollection[key] !== expectedLastId)
	{
		return;
	}

	/* eslint-disable no-param-reassign */
	if (!isHistoryBorderKnown(lastId))
	{
		delete state.historyBorderCollection[key];

		return;
	}

	state.historyBorderCollection[key] = lastId;
	/* eslint-enable no-param-reassign */
}

/* eslint-disable no-param-reassign */
// A search made before the panel loaded its own collection fills the search one alone, so each of
// the two is cleared on its own.
function clearChat(panelState: PanelState, payload: ClearPayload, keepAboveBorder: KeepAboveBorder)
{
	delete panelState.historyLimitExceededCollection[payload.chatId];
	rememberHistoryBorder(panelState, payload);

	clearChatInCollection(panelState.collection, payload, keepAboveBorder);
	clearChatInCollection(panelState.collectionSearch, payload, keepAboveBorder);
}

// A message below the border is gone from the server for good, so the border only grows and keeps
// filtering the responses that were on their way when the cleanup happened.
function rememberHistoryBorder(panelState: PanelState, payload: ClearPayload)
{
	const { chatId, lastId } = payload;
	if (!isHistoryBorderKnown(lastId))
	{
		return;
	}

	panelState.historyBorderCollection[chatId] = Math.max(panelState.historyBorderCollection[chatId] ?? 0, lastId);
}

function clearChatInCollection(collection: PanelCollection, payload: ClearPayload, keepAboveBorder: KeepAboveBorder)
{
	const { chatId, lastId } = payload;

	if (!collection[chatId])
	{
		return;
	}

	if (!isHistoryBorderKnown(lastId))
	{
		delete collection[chatId];

		return;
	}

	collection[chatId] = keepAboveBorder(collection[chatId], lastId);
}
/* eslint-enable no-param-reassign */

function keepGroupItemsAboveBorder(groups: PanelGroupedChatState, lastId: number): PanelGroupedChatState
{
	const keptGroups = Object.entries(groups).map(([group, chatState]: [string, PanelChatState]) => {
		return [group, keepItemsAboveBorder(chatState, lastId)];
	});

	return Object.fromEntries(keptGroups);
}

// Pagination walks down to the older items, and everything older than the border is gone from the
// server, so there is no next page left to ask for. Whatever of the remainder the panel never loaded
// is newer than everything it holds and comes back with a first page, not with a next one.
function keepItemsAboveBorder(chatState: PanelChatState, lastId: number): PanelChatState
{
	const keptItems = [...chatState.items].filter(([, item]: [number, PanelItem]) => item.messageId > lastId);

	return { ...chatState, items: new Map(keptItems), hasNextPage: false };
}

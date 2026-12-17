// The chats block heads the published traversal order, so its rows start the index space of the
// composite results; the rows of the message search continue the same space right behind them.
export const CHATS_NAV_INDEX_BASE = 0;

// Rows of the chats block shown until the user asks for more (mockup VIEW 1).
export const COLLAPSED_CHATS_LIMIT = 5;

// Groups of the two blocks inside the listbox of the composite results. `recent` and `carousel` belong to
// the sections of the search screen itself, so the message search block is named by neither.
export const CHATS_GROUP_ID = 'chats';
export const MESSAGES_GROUP_ID = 'messages';

// Portion of the message search output. The starting value repeats the default of the owner contract
// (API-01, server maximum 50) and the portion size of the mobile client, so both clients page alike.
export const MESSAGE_PORTION_SIZE = 20;

// Sort of the message search output. Values are the wire codes of API-01.
// Key order is the order of the sort menu: date is the default and the first item.
export const MessageSearchSortType = {
	date: 'date',
	relevance: 'relevance',
} as const;

import { type RecentTypeItem } from 'im.v2.const';
import { EntitySearch } from 'im.v2.lib.search';

// One pace of the server requests for every search block of the messenger: the chat search debounces its
// own request by it, the message search block of the composite results reads it from here.
export const SEARCH_DEBOUNCE_MS = 400;

// Mark of a floating layer the search opened itself - the context menu of a row and the sort menu of the
// results. Both are `main.popup` windows rendered into the body, so a press over one lands outside the
// column and would end the search under the pointer; every other layer of the portal still ends it.
export const SEARCH_OWN_POPUP_CLASS = 'bx-im-search-own-popup';

// Mark of a surface laid over the column from outside its DOM, like the nested list of a collab.
export const SEARCH_COLUMN_PART_CLASS = 'bx-im-search-column-part';

export const EntitySearchType = {
	addToChat: 'addToChat',
	messageForward: 'messageForward',
};

// pseudo-section of the forward picker: search runs across all recent sections at once
export const ForwardAllSection = 'all';

export type ForwardSectionId = RecentTypeItem | typeof ForwardAllSection;

export const EntitySearchConfig = {
	[EntitySearchType.addToChat]: {
		exclude: [EntitySearch.chats],
		excludeGuests: true,
	},
	[EntitySearchType.messageForward]: {
		exclude: [],
		onlyWithManageMessagesRight: true,
		fillDialogByRecent: true,
		// entityConfig holds fields of the ui.EntitySelector entity itself, not provider options;
		// getSearchConfig lifts them onto the entity, while everything else goes to entity.options.
		entityConfig: {
			// The forward picker shows "Recent" strictly by chat activity, not by the EntitySelector
			// usage history (the IM_CHAT_SEARCH context is shared with the regular messenger search).
			// Otherwise items previously picked in search float up as pseudo-pinned and push active
			// task chats past the recent limit. Read on the server in ui/lib/entityselector/entity.php.
			fillRecentItems: false,
		},
	},
};

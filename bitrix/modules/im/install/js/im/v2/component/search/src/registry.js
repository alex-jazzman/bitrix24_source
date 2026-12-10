export { RecentSearchView } from './components/mode/recent-search-view';
export { RecentSearch } from './components/mode/recent-search';
export { ChatSearchInput } from './components/chat-search-input';
export { AddToChatSearch } from './components/mode/add-to-chat-search';
export { ForwardSearch } from './components/mode/forward-search';
export { ForwardAllSection } from './const/const';

// Input and navigation mechanisms shared with the message search block: both blocks of the composite
// results keep one pace of the server requests, one dictionary of the chat type subtitles and one cursor.
export { SEARCH_COLUMN_PART_CLASS, SEARCH_DEBOUNCE_MS, SEARCH_OWN_POPUP_CLASS } from './const/const';
export { BaseEmptyState } from './components/elements/empty-state/base';
export { NavigationSection, SearchNavigationController } from './classes/search-navigation';
export { armCursorHoldOnOpen, consumeCursorHoldOnOpen } from './helpers/cursor-hold-on-open';
export { getChatTypeSubtitle } from './helpers/get-chat-type-subtitle';
export { getMinTokenSize } from './helpers/get-min-token-size';
export { isOwnSearchArea } from './helpers/is-own-search-area';
export { isSearchClosingClick } from './helpers/is-search-closing-click';
export { findCursorMove, isCursorShownByKey } from './helpers/search-cursor-keys';
export {
	getSearchGroupId,
	getSearchGroupTitleId,
	getSearchListboxId,
	getSearchOptionId,
} from './helpers/search-navigation-aria';
export { scrollToActiveItem } from './helpers/scroll-to-active-item';

export type { ForwardSectionId } from './const/const';
export type { NavigationDescriptor } from './classes/search-navigation';

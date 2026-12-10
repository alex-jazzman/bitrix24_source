import { Loc } from 'main.core';
import { createHistoryMessages } from 'note.ui.document-history';

export function buildSidebarMessages()
{
	const msg = (code) => Loc.getMessage(code);

	return {
		brandName: msg('NOTE_SIDEBAR_BRAND_NAME'),
		brandSuffix: msg('NOTE_SIDEBAR_BRAND_SUFFIX'),
		knowledgeBase: msg('NOTE_SIDEBAR_KNOWLEDGE_BASE'),
		collections: msg('NOTE_SIDEBAR_COLLECTIONS'),
		documents: msg('NOTE_SIDEBAR_DOCUMENTS'),
		emptyCollections: msg('NOTE_SIDEBAR_EMPTY_COLLECTIONS'),
		emptyDocuments: msg('NOTE_SIDEBAR_EMPTY_DOCUMENTS'),
		createDocument: msg('NOTE_SIDEBAR_CREATE_DOCUMENT'),
		createCollection: msg('NOTE_SIDEBAR_CREATE_COLLECTION'),
		createChildDocument: msg('NOTE_SIDEBAR_CREATE_CHILD_DOCUMENT'),
		delete: msg('NOTE_SIDEBAR_DELETE'),
		deleteWithNested: msg('NOTE_SIDEBAR_DELETE_WITH_NESTED'),
		confirmDeleteCollection: msg('NOTE_SIDEBAR_CONFIRM_DELETE_COLLECTION_MSGVER_1'),
		confirmDeleteCollectionTitle: msg('NOTE_SIDEBAR_CONFIRM_DELETE_COLLECTION_TITLE'),
		confirmDeleteDocument: msg('NOTE_SIDEBAR_CONFIRM_DELETE_DOCUMENT_MSGVER_1'),
		confirmDeleteDocumentTitle: msg('NOTE_SIDEBAR_CONFIRM_DELETE_DOCUMENT_TITLE'),
		archiveConfirm: msg('NOTE_APP_ARCHIVE'),
		confirmArchiveCollection: msg('NOTE_SIDEBAR_CONFIRM_ARCHIVE_COLLECTION'),
		confirmArchiveCollectionTitle: msg('NOTE_SIDEBAR_CONFIRM_ARCHIVE_COLLECTION_TITLE'),
		archiveWithNested: msg('NOTE_SIDEBAR_ARCHIVE_WITH_NESTED'),
		confirmArchiveDocument: msg('NOTE_APP_CONFIRM_ARCHIVE_DOCUMENT'),
		confirmArchiveDocumentTitle: msg('NOTE_APP_CONFIRM_ARCHIVE_DOCUMENT_TITLE'),
		promptCollectionName: msg('NOTE_SIDEBAR_PROMPT_COLLECTION_NAME'),
		errorGeneric: msg('NOTE_SIDEBAR_ERROR_GENERIC'),
		moveAccessEscalation: msg('NOTE_SIDEBAR_MOVE_ACCESS_ESCALATION'),
		errorDocumentNotFound: msg('NOTE_SIDEBAR_ERROR_DOCUMENT_NOT_FOUND'),
		openPermissions: msg('NOTE_SIDEBAR_OPEN_PERMISSIONS'),
		sharedWithMe: msg('NOTE_SIDEBAR_SHARED_WITH_ME'),
		expandShared: msg('NOTE_SIDEBAR_SHARED_EXPAND'),
		collapseShared: msg('NOTE_SIDEBAR_SHARED_COLLAPSE'),
		expandSharedContainer: msg('NOTE_SIDEBAR_SHARED_CONTAINER_EXPAND'),
		collapseSharedContainer: msg('NOTE_SIDEBAR_SHARED_CONTAINER_COLLAPSE'),
		emptyShared: msg('NOTE_SIDEBAR_SHARED_EMPTY'),
		templates: msg('NOTE_SIDEBAR_MENU_TEMPLATES'),
		// The name of a new article of "Shared with me" told by a screen reader: its dot is not told.
		rowNewLabel: msg('NOTE_SIDEBAR_ROW_NEW_LABEL'),
		// Who shared a new article and when.
		rowSharedHint: msg('NOTE_SIDEBAR_ROW_SHARED_HINT'),
		// The code and not the text: the form of the phrase follows the number, so it is taken at the place of
		// use with Loc.getMessagePlural(sharedNewTip, count, { '#COUNT#': ... }).
		sharedNewTip: 'NOTE_SIDEBAR_SHARED_NEW_TIP',
		sharedMenuAria: msg('NOTE_SIDEBAR_SHARED_MENU_ARIA'),
		sharedMarkAll: msg('NOTE_SIDEBAR_SHARED_MARK_ALL'),
		sharedMarkAllFailed: msg('NOTE_SIDEBAR_SHARED_MARK_ALL_FAILED'),
		archive: msg('NOTE_SIDEBAR_ARCHIVE'),
		recycleBin: msg('NOTE_SIDEBAR_RECYCLE_BIN'),
		search: msg('NOTE_SIDEBAR_SEARCH_PLACEHOLDER'),
		favorites: msg('NOTE_SIDEBAR_FAVORITES'),
		favoriteOn: msg('NOTE_SIDEBAR_FAVORITE_ON'),
		favoriteOff: msg('NOTE_SIDEBAR_FAVORITE_OFF'),
		// Name of the star, the one it keeps in both states: what the press does is in its tooltip, what
		// the row is now is in aria-pressed.
		favoriteState: msg('NOTE_SIDEBAR_FAVORITE_STATE'),
		notifyOn: msg('NOTE_SIDEBAR_NOTIFY_ON'),
		notifyOff: msg('NOTE_SIDEBAR_NOTIFY_OFF'),
		// Name of the bell, the one it keeps whatever the state: what the press does is in its tooltip.
		notifyState: msg('NOTE_SIDEBAR_NOTIFY_STATE'),
		// Said after a move done from the keyboard: the row travels where the eye would have dragged it,
		// and the announcement is all a reader gets of that journey.
		keyboardMovedUp: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_UP'),
		keyboardMovedDown: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_DOWN'),
		keyboardMovedIn: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_IN'),
		keyboardMovedOut: msg('NOTE_SIDEBAR_KEYBOARD_MOVED_OUT'),
		keyboardMoveEdge: msg('NOTE_SIDEBAR_KEYBOARD_MOVE_EDGE'),
		keyboardCollectionMovedUp: msg('NOTE_SIDEBAR_KEYBOARD_COLLECTION_MOVED_UP'),
		keyboardCollectionMovedDown: msg('NOTE_SIDEBAR_KEYBOARD_COLLECTION_MOVED_DOWN'),
		keyboardFavoriteMovedUp: msg('NOTE_SIDEBAR_KEYBOARD_FAVORITE_MOVED_UP'),
		keyboardFavoriteMovedDown: msg('NOTE_SIDEBAR_KEYBOARD_FAVORITE_MOVED_DOWN'),
		// Accessible names of the two mode buttons of the section header - the buttons carry an icon
		// each, so the name is all a screen reader and a tooltip have to go on.
		favoritesModeFavorites: msg('NOTE_SIDEBAR_FAVORITES_MODE_FAVORITES'),
		favoritesModeNotifications: msg('NOTE_SIDEBAR_FAVORITES_MODE_NOTIFICATIONS'),
		// Name of the group those two buttons stand in. The section title is read out right before it, so
		// a name repeating it would say nothing about what the group is for.
		favoritesModeSwitch: msg('NOTE_SIDEBAR_FAVORITES_MODE_SWITCH'),
		favoritesEmpty: msg('NOTE_SIDEBAR_FAVORITES_EMPTY_HINT'),
		subscriptionsEmpty: msg('NOTE_SIDEBAR_SUBSCRIPTIONS_EMPTY'),
		favoritesLoadError: msg('NOTE_SIDEBAR_FAVORITES_LOAD_ERROR'),
		favoritesRetry: msg('NOTE_SIDEBAR_FAVORITES_RETRY'),
		favoritesBranchError: msg('NOTE_SIDEBAR_FAVORITES_BRANCH_ERROR'),
		favoriteExpand: msg('NOTE_SIDEBAR_FAVORITE_EXPAND'),
		favoriteCollapse: msg('NOTE_SIDEBAR_FAVORITE_COLLAPSE'),
		favoriteAddFailed: msg('NOTE_SIDEBAR_FAVORITE_ADD_FAILED'),
		favoriteRemoveFailed: msg('NOTE_SIDEBAR_FAVORITE_REMOVE_FAILED'),
		favoriteMoveFailed: msg('NOTE_SIDEBAR_FAVORITE_MOVE_FAILED'),
		favoriteNotifyFailed: msg('NOTE_SIDEBAR_FAVORITE_NOTIFY_FAILED'),
		// Wording of the depth chooser, taken from the extension that owns the popover - the
		// same phrases the bell of the editor shows, not a second copy of them.
		notifyPopover: createHistoryMessages(),
		expandCollections: msg('NOTE_SIDEBAR_COLLECTIONS_EXPAND'),
		collapseCollections: msg('NOTE_SIDEBAR_COLLECTIONS_COLLAPSE'),
		resizeSidebar: msg('NOTE_SIDEBAR_RESIZE'),
	};
}

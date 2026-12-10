import { Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter, BaseEvent } from 'main.core.events';
import { DateTimeFormat } from 'main.date';
import { markRaw } from 'ui.vue3';
import 'ui.notification';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import 'ui.icon-set.outline';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.solid';
import {
	DocumentList,
	DocumentSection,
	AirBulkActionsPanel,
	createSelection,
	collectVisibleNodes,
	isWhollyShown,
} from 'note.ui.document-list';
import { ActionMenuService, openMenuSheet } from 'note.ui.action-menu';
import { createPageShellHeader } from 'note.ui.mobile-bridge';
import { App as PermissionsApp } from 'note.permissions';
import {
	createRowSheetPort,
	createSidebarBranchTree,
	DialogService,
	NoteEvent,
} from 'note.sidebar';
import { NoteThemeContext } from 'note.ui.theme-context';
import {
	hasSubscriptionSurface,
	SubscriptionApi,
	SUBSCRIPTION_MODE_ALL,
	SUBSCRIPTION_SCOPE_COLLECTION,
} from 'note.ui.document-history';
import { NoteAnalytics } from 'note.analytics';
import { EmojiSlot } from 'note.ui.emoji-picker';
import { extractDocumentContent, isUnreadableContent } from 'note.editor';
import { notify, notifyError } from 'note.ui.notify';
import { type BulkOutcome, WorkspaceService } from './services/workspace-service';
import { AboutPanel } from './components/about-panel';
import { PublicAboutPanel } from './components/public-about-panel';
import type { NoteAboutState } from './components/about-panel';

const PAGE_SIZE = 50;
const TAB_ABOUT = 'about';
const TAB_ALL = 'all';
const TAB_MINE = 'mine';
// The tab a panel is named by has to be addressable by id, and the id of a tab has to be readable
// back as its key: the keyboard walks the buttons in DOM order and needs to know which tab it landed on.
const TAB_ID_PREFIX = 'note-workspace-tab-';
const TAB_PANEL_ID = 'note-workspace-tabpanel';
const QUERY_KEY_ALL = 'all';
const QUERY_KEY_MINE = 'mine';

// The only place that decides which tabs narrow the list to the current user. Both the request
// and the key that files its answer are built from it, so they cannot start disagreeing.
function isOwnedByMe(tab: string): boolean
{
	return tab === TAB_MINE;
}

// Effective query behind a tab of a collection: the description tab shows the same documents as
// "All documents", so switching between the two keeps the loaded pages instead of refetching them.
// The collection belongs in the key because the request is parameterized by it as well - a key that
// describes less than the request lets the answer to one query be filed under another.
function listQueryKey(collectionId: number, tab: string): string
{
	return `${collectionId}:${isOwnedByMe(tab) ? QUERY_KEY_MINE : QUERY_KEY_ALL}`;
}

export const NoteWorkspaceEmptyStateComponent = {
	name: 'NoteWorkspaceEmptyState',
	props: {
		text: { type: String, required: true },
	},
	template: `
		<div class="note-workspace-page__empty" data-testid="note-workspace-empty-state">
			<div class="note-workspace-page__empty-image" aria-hidden="true"></div>
			<p class="note-workspace-page__empty-text">{{ text }}</p>
			<slot/>
		</div>
	`,
};

export const NoteWorkspacePageComponent = {
	name: 'NoteWorkspacePage',
	components: {
		BIcon,
		DocumentList,
		DocumentSection,
		AboutPanel,
		PublicAboutPanel,
		AirBulkActionsPanel,
		NoteWorkspaceEmptyStateComponent,
		EmojiSlot,
	},
	inject: {
		sidebarActions: { from: 'noteSidebarActions', default: null },
		sidebarState: { from: 'noteSidebarState', default: null },
		sidebarStore: { from: 'noteSidebarStore', default: null },
		documentActions: { from: 'noteDocumentActions', default: null },
		// The single source of the public flag, provided by the application once.
		isPublicMode: { default: false },
		// The base of the addresses of the circuit, provided by the application once beside the flag.
		// The page hands it to the read-only editor of the description, which builds addresses of its
		// own from it.
		routerBase: { from: 'noteRouterBase', default: '/note/' },
		// Feature flag of the external-access entry point, provided by the application once.
		externalAccessEnabled: { default: false },
	},
	props: {
		collectionId: { type: Number, required: true },
	},
	emits: ['open', 'archived', 'not-found'],
	data()
	{
		// The levels opened under the cards are the branch of the sidebar - the very one its own rows
		// walk. Read from the store, a rename or a move reaches the card and the row at once, and a
		// branch the sidebar already holds opens here without a request.
		const tree = markRaw(createSidebarBranchTree({
			state: this.sidebarState,
			store: this.sidebarStore,
		}));

		return {
			tree,
			// AC-015: the "More" trigger tells assistive technology whether its menu is open.
			moreMenuOpen: false,
			activeTab: TAB_ALL,
			// True once the user picks a tab manually, so a late-arriving "About" tab does not
			// override an explicit choice (see the mainDocumentId watcher / applyDefaultTab).
			userChoseTab: false,
			items: [],
			loading: false,
			hasMore: false,
			// The first page failed, so there is nothing usable on screen. A failed next page is a
			// different fact and lives in loadMoreFailed: what is already loaded stays usable.
			hasError: false,
			// The next page failed. Paging stops asking on its own and offers an explicit retry
			// instead (see DocumentList.loadMoreFailed / onRetryLoadMore).
			loadMoreFailed: false,
			// Message of the failed list load, kept for the section on the description tab; the toast
			// is fired from loadPage() for every tab and does not depend on this.
			listError: null,
			// Query key the message above belongs to. Same discipline as loadedQueryKey: a failure of
			// another tab or another knowledge base is not this tab's failure.
			listErrorQueryKey: null,
			// Whether that failure belongs to the description tab - the surface the documents section
			// lives on. The key alone cannot say: the description tab and "All documents" share one,
			// so a failure the user is waiting out on the description tab looks exactly like one
			// left behind on the neighbouring tab. Set where the failure happens, dropped whenever
			// the tab or the knowledge base changes - what is opened anew waits for its own content
			// instead of rising with a loader in it.
			listErrorInSection: false,
			// Query key the currently loaded pages belong to (see listQueryKey - collection and tab
			// both). Null means nothing usable is loaded yet.
			loadedQueryKey: null,
			// Query key of the request on its way. Lets a tab or collection switch tell "this query
			// is already being loaded" from "this query needs a request of its own".
			inflightQueryKey: null,
			// A list that is already on screen is being reloaded. The section on the description tab
			// stays mounted for it and lets DocumentList draw its own loader (see showAboutDocuments).
			reloadingShownList: false,
			nextCursor: null,
			requestId: 0,
			isRenamingTitle: false,
			titleDraft: '',
			isLocalDestruction: false,
			// Meta of the base as the first page of the list reported it, used while the sidebar has
			// not got to it yet.
			loadedCollection: null,
			// Mirror of the "About" description surface, reported by AboutPanel via `state-change`.
			// The description's edit trigger lives in this page's "..." menu and its "Done" control in
			// the top bar, so the page keeps the panel's state to render them; meaningful only while
			// the "About" tab is active (AboutPanel mounted).
			aboutReady: false,
			aboutError: false,
			aboutEditMode: false,
			aboutSaving: false,
			aboutEmpty: true,
			aboutCanEdit: false,
			// Why saving the description is unavailable, or null when it is available. The right to edit
			// is unaffected: the body stays editable so the text in it can be copied out, and only the
			// top-bar "Done" is closed.
			aboutSaveBlockedReason: null,
			// One action of a base in the bin is running. Both close the page when they succeed, so
			// there is nothing to do after them but wait.
			isRestoringCollection: false,
			isHardDeletingCollection: false,
			// The description of the knowledge base in the public circuit, as content for the
			// read-only editor of PublicAboutPanel: the collaborative embed of AboutPanel needs the id
			// of the hidden main document, and that id is deliberately never exposed outwards,
			// so the content travels as a value instead.
			publicDescriptionContent: null,
			// The answer has arrived, whatever it said - including an empty description.
			publicDescriptionSettled: false,
			// The answer never arrived. Kept apart from an empty description: a failure is shown as a
			// failure and not as a knowledge base without a description.
			publicDescriptionFailed: false,
			isTogglingSubscription: false,
			isTogglingFavorite: false,
			selection: createSelection(),
			// The routing half of "select all": the set reaches past the loaded pages, so bulk
			// archive/delete go to the over-collection endpoints. Raised by the button alone, and only
			// over a list with pages left; dropped again by any tick made by hand. What the panel
			// highlights is allSelectedShown.
			allInCollection: false,
			// The visual half of a press of "select all", whatever the list holds: the press names the
			// whole base, so the panel says so even where a card has nested ones left unticked. Dropped
			// by any tick made by hand.
			allPicked: false,
			// The set began as "select all" and was trimmed by hand since. It goes by the ticked cards
			// alone: the cards left unticked inside a ticked branch must not come back through the
			// "with nested" toggle.
			pickedFromAll: false,
			// Volume of the set behind that latch on "My documents", as the server counted it when the
			// latch was raised. Null everywhere else and until the count arrives: the confirmation of a
			// destructive action is the one place the number is needed, and the panel never shows it.
			allOwnedCount: null,
			// Generation of the selection: every reset and every tick by hand moves it on. A bulk flow
			// that waits on the server remembers it together with the base and the tab, and compares
			// all three when it comes back - the set it was started over may be gone by then.
			selectionEpoch: 0,
			bulkBusy: false,
			// The volume of "select all" is asked for over the network, and until the answer arrives
			// the button would otherwise take a second press and send a second count.
			selectAllBusy: false,
		};
	},
	computed: {
		Outline: (): typeof Outline => Outline,
		Solid: (): typeof Solid => Solid,
		isSubscribed(): boolean
		{
			return Boolean(this.collection?.subscribed);
		},
		// Is this knowledge base in the personal favorites list. The sidebar store is the owner
		// of the flag when the sidebar is on the page (its stars and EVENT-01 pushes both land there), so
		// adding the base with a star lights the bell here without a reload; the meta of the first page
		// answers when there is no sidebar.
		isFavorite(): boolean
		{
			const favorites = this.sidebarState?.favorites;
			if (favorites && typeof favorites.isFavorite === 'function')
			{
				return favorites.isFavorite('collection', Number(this.collectionId));
			}

			return Boolean(this.collection?.isFavorite);
		},
		// Notifications live on favorites: the bell is offered for a base in the list, and for
		// one whose subscription is still in force after the star came off - otherwise there would be no
		// way to switch that subscription off.
		//
		// MODES-01: and only while the shipping has a mode for a knowledge base at all. A base is
		// subscribed with `all`, which is not shipped, so the header offers no bell - read from the
		// policy, so widening the shipping brings it back without touching the button or its handler.
		showSubscribeToggle(): boolean
		{
			return !this.isTrashed
				&& Boolean(this.collection)
				&& hasSubscriptionSurface(SUBSCRIPTION_SCOPE_COLLECTION, this.notificationsEnabled)
				&& (this.isFavorite || this.isSubscribed)
			;
		},
		collection(): ?Object
		{
			const collections = this.sidebarState?.collections;
			const fromSidebar = Array.isArray(collections)
				? collections.find((c) => Number(c.id) === Number(this.collectionId))
				: null
			;

			return fromSidebar || this.loadedCollection || null;
		},
		title(): string
		{
			return String(this.collection?.name ?? '');
		},
		// The last word of the title goes to a new line together with the buttons after it, so the buttons
		// never stand on a line of their own.
		titleParts(): { head: string, last: string }
		{
			const match = this.title.match(/^([\s\S]*\s)(\S+)$/);

			return match ? { head: match[1], last: match[2] } : { head: '', last: this.title };
		},
		// A base lying in the bin. Its page is read-only: everything that writes is hidden, because
		// the server refuses it anyway and a control that is always refused is worse than none.
		isTrashed(): boolean
		{
			return String(this.collection?.state ?? 'live') === 'trashed';
		},
		canManagePermissions(): boolean
		{
			return !this.isTrashed && Boolean(this.collection?.canManagePermissions ?? false);
		},
		isMobile(): boolean
		{
			return Boolean(this.sidebarState?.isMobile);
		},
		canCreateDocuments(): boolean
		{
			return !this.isTrashed && Boolean(this.collection?.canEditCollection);
		},
		canRenameCollection(): boolean
		{
			return !this.isTrashed && Boolean(this.collection?.canEditCollection);
		},
		collectionEmoji(): ?string
		{
			const emoji = this.collection?.emoji;

			return Type.isStringFilled(emoji) ? emoji : null;
		},
		canChangeCollectionEmoji(): boolean
		{
			return this.canRenameCollection && !this.isPublicMode && Boolean(this.sidebarActions);
		},
		hasDescription(): boolean
		{
			return Boolean(this.collection?.hasDescription);
		},
		mainDocumentId(): number
		{
			return Number(this.collection?.mainDocumentId) || 0;
		},
		listItems(): Array
		{
			return this.items.map((item) => ({
				id: item.id,
				title: item.title,
				emoji: item.emoji || null,
				excerpt: item.excerpt || '',
				author: item.author || null,
				// The card prints the date of the last change in its title row, and the list answers
				// with it under the name the document itself carries.
				changedAt: item.updatedAt || null,
				documentId: item.id,
				// The base is half the identity of a node: the level opened under a card is keyed by
				// the pair (base, document), and the cards of that level are stamped with it.
				collectionId: this.collectionId,
				// Whether anything lies inside, and how many: the first draws the sole of the card,
				// the second the counter on it.
				hasChildren: item.hasChildren === true,
				childCount: Number(item.childCount) || 0,
			}));
		},
		showEmpty(): boolean
		{
			return !this.loading && !this.hasError && this.items.length === 0;
		},
		breadcrumbRoot(): string
		{
			return Loc.getMessage('NOTE_WORKSPACE_BREADCRUMB_ROOT') || '';
		},
		// The root of the path is the list of knowledge bases of the portal. A visitor has no list:
		// the link opens exactly one base and leads nowhere above it, so his path starts at that base
		// and names no section he can neither see nor reach (same reasoning as the copy-link
		// button - a place of the portal, not a right).
		showBreadcrumbRoot(): boolean
		{
			return !this.isPublicMode;
		},
		messages(): Object
		{
			return {
				createDocument: Loc.getMessage('NOTE_WORKSPACE_CREATE_DOCUMENT') || '',
				copyLink: Loc.getMessage('NOTE_WORKSPACE_COPY_LINK') || '',
				linkCopied: Loc.getMessage('NOTE_WORKSPACE_LINK_COPIED') || '',
				more: Loc.getMessage('NOTE_WORKSPACE_MORE') || '',
				tabAbout: Loc.getMessage('NOTE_WORKSPACE_TAB_ABOUT') || '',
				tabAll: Loc.getMessage('NOTE_WORKSPACE_TAB_ALL') || '',
				tabMine: Loc.getMessage('NOTE_WORKSPACE_TAB_MINE') || '',
				tabsLabel: Loc.getMessage('NOTE_WORKSPACE_TABS_LABEL') || '',
				renameCollection: Loc.getMessage('NOTE_WORKSPACE_RENAME_COLLECTION') || '',
				descriptionEdit: Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_EDIT') || '',
				descriptionAdd: Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_ADD') || '',
				descriptionDone: Loc.getMessage('NOTE_WORKSPACE_DESCRIPTION_DONE') || '',
				menuPermissions: Loc.getMessage('NOTE_WORKSPACE_MENU_PERMISSIONS') || '',
				menuArchive: Loc.getMessage('NOTE_WORKSPACE_MENU_ARCHIVE') || '',
				menuDelete: Loc.getMessage('NOTE_WORKSPACE_MENU_DELETE') || '',
				trashRestore: this.locMessage('NOTE_WORKSPACE_TRASHED_RESTORE'),
				trashRestoreError: this.locMessage('NOTE_WORKSPACE_TRASHED_RESTORE_ERROR'),
				trashHardDelete: this.locMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE'),
				trashHardDeleteConfirmTitle: this.locMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_TITLE'),
				trashHardDeleteError: this.locMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_ERROR'),
				emptyText: Loc.getMessage('NOTE_WORKSPACE_EMPTY_TEXT') || '',
				documentsSection: Loc.getMessage('NOTE_WORKSPACE_DOCUMENTS_SECTION') || '',
				listRetry: Loc.getMessage('NOTE_WORKSPACE_LIST_RETRY') || '',
				listLoadError: Loc.getMessage('NOTE_WORKSPACE_LIST_LOAD_ERROR') || '',
				confirmArchiveCollection: Loc.getMessage('NOTE_WORKSPACE_CONFIRM_ARCHIVE_COLLECTION') || '',
				confirmArchiveCollectionTitle: Loc.getMessage('NOTE_WORKSPACE_CONFIRM_ARCHIVE_COLLECTION_TITLE') || '',
				archive: Loc.getMessage('NOTE_WORKSPACE_ARCHIVE') || '',
				errorArchive: Loc.getMessage('NOTE_COLLECTION_ARCHIVE_ERROR') || '',
				favoriteOn: Loc.getMessage('NOTE_WORKSPACE_FAVORITE_ON') || '',
				favoriteOff: Loc.getMessage('NOTE_WORKSPACE_FAVORITE_OFF') || '',
				subscribe: Loc.getMessage('NOTE_WORKSPACE_SUBSCRIBE') || '',
				subscribed: Loc.getMessage('NOTE_WORKSPACE_SUBSCRIBED') || '',
				subscriptionError: Loc.getMessage('NOTE_WORKSPACE_SUBSCRIPTION_ERROR') || '',
			};
		},
		menuItems(): Array
		{
			// A base in the bin has two answers and no others: bring it back, or take it away for good.
			// Everything that writes is refused by the server anyway. Both handlers decline to run while
			// the other is in flight, so the items stay safe against a second press.
			if (this.isTrashed)
			{
				return [
					{
						text: this.messages.trashRestore,
						iconModifier: 'o-undo',
						testId: 'note-collection-trash-restore',
						onClick: () => { void this.onRestoreCollection(); },
					},
					{
						text: this.messages.trashHardDelete,
						iconModifier: 'o-trashcan',
						testId: 'note-collection-trash-hard-delete',
						danger: true,
						onClick: () => { void this.onHardDeleteCollection(); },
					},
				];
			}

			const items = [];

			if (this.canManagePermissions)
			{
				items.push({
					text: this.messages.menuArchive,
					iconModifier: 'o-box-with-lid',
					testId: 'note-collection-menu-archive',
					onClick: () => { void this.onArchive(); },
				});
				items.push({
					text: this.messages.menuPermissions,
					iconModifier: 'o-settings',
					testId: 'note-collection-menu-permissions',
					onClick: () => this.onPermissions(),
				});
			}

			// "Edit/Add description" lives only here, right above "Delete", on every platform: the
			// top bar is reserved for the create/copy-link row. Off the "About" tab the item switches
			// the tab first (see onAboutEdit).
			if (this.canEditAbout)
			{
				items.push({
					text: this.aboutEditLabel,
					iconModifier: 'edit-l',
					testId: 'note-collection-menu-description-edit',
					onClick: () => this.onAboutEdit(),
				});
			}

			if (this.canManagePermissions)
			{
				items.push({
					text: this.messages.menuDelete,
					iconModifier: 'o-trashcan',
					testId: 'note-collection-menu-delete',
					danger: true,
					onClick: () => { void this.onDelete(); },
				});
			}

			return items;
		},
		hasMenu(): boolean
		{
			return this.menuItems.length > 0;
		},
		isAboutTab(): boolean
		{
			return this.activeTab === TAB_ABOUT;
		},
		// The same warning the page of a document in the bin carries, about the base instead: since
		// when it lies there and when the cleanup agent takes it away. Retention can be switched off,
		// and then there is no deadline to name - the phrase without it is a separate one, not the
		// same phrase with a gap. Who deleted the base the notice does not say, and it carries no
		// actions: those live in the more menu.
		trashNoticeText(): string
		{
			const trashedAt = this.formatTrashMoment(this.collection?.trashedAt);
			if (trashedAt === '')
			{
				return this.locMessage('NOTE_WORKSPACE_TRASHED_NOTICE_RETENTION');
			}

			const expiresAt = this.formatTrashMoment(this.collection?.trashExpiresAt);

			return expiresAt === ''
				? (Loc.getMessage('NOTE_WORKSPACE_TRASHED_NOTICE', { '#DATE#': trashedAt }) || '')
				: (Loc.getMessage('NOTE_WORKSPACE_TRASHED_NOTICE_EXPIRES', {
					'#DATE#': trashedAt,
					'#EXPIRES_DATE#': expiresAt,
				}) || '');
		},
		trashActionsBusy(): boolean
		{
			return this.isRestoringCollection || this.isHardDeletingCollection;
		},
		activeTabId(): string
		{
			return `${TAB_ID_PREFIX}${this.activeTab}`;
		},
		// In the combat circuit the tab exists while there is a description surface behind it - the
		// main document of the collection.
		//
		// A visitor is offered it always (owner's decision): the description of a knowledge base is
		// what the link is opened for, so the tab may not depend on the answer about the text
		// arriving, on it arriving non-empty, or on it arriving at all. A base without a description
		// says so on the tab itself instead of losing it.
		hasAboutTab(): boolean
		{
			return this.isPublicMode || this.mainDocumentId > 0;
		},
		// "Edit/Add description" is offered whenever the collection has a description surface at all,
		// for a KB admin, and only outside description edit mode. On the "About" tab the mounted panel
		// reports the real document-level right, so honor it once it has loaded; on the documents tabs
		// the panel is unmounted and the collection-level right (MODERATE, the main document's write
		// threshold) is the only thing known - the same seed AboutPanel itself falls back to.
		canEditAbout(): boolean
		{
			if (this.isPublicMode)
			{
				return false;
			}

			if (this.isTrashed || this.mainDocumentId <= 0)
			{
				return false;
			}

			if (this.isAboutTab)
			{
				return this.aboutReady && !this.aboutError && this.aboutCanEdit && !this.aboutEditMode;
			}

			return this.canManagePermissions;
		},
		// Top-bar "Done" + sync badge replace the edit control while the description is being edited.
		showAboutDone(): boolean
		{
			return this.isAboutTab && this.aboutReady && !this.aboutError && this.aboutEditMode;
		},
		isAboutDoneBlocked(): boolean
		{
			return Type.isStringFilled(this.aboutSaveBlockedReason);
		},
		// Keeps the visible label first, so voice control still reaches the button by what it reads
		// (WCAG 2.5.3), and appends the reason a sighted user gets from the tooltip.
		aboutDoneAriaLabel(): string
		{
			return this.isAboutDoneBlocked
				? `${this.messages.descriptionDone}. ${this.aboutSaveBlockedReason}`
				: this.messages.descriptionDone;
		},
		aboutEditLabel(): string
		{
			// Off the "About" tab the panel is unmounted, so emptiness comes from the collection meta.
			const isEmpty = this.isAboutTab ? this.aboutEmpty : !this.hasDescription;

			return isEmpty ? this.messages.descriptionAdd : this.messages.descriptionEdit;
		},
		// "Create document" stays visible everywhere except while editing the description, where the
		// top bar is reserved for the sync badge and "Done".
		showCreateButton(): boolean
		{
			return this.canCreateDocuments && !(this.isAboutTab && this.aboutEditMode);
		},
		// notifications_enabled bootstrap flag (from the injected sidebar root state) -
		// gates the collection subscription toggle in the header.
		notificationsEnabled(): boolean
		{
			return Boolean(this.sidebarState?.notificationsEnabled);
		},
		mobileMenuItems(): Array
		{
			// On mobile the copy-link icon is dropped from the header row; it lives
			// in the more menu instead (mirrors the document page). Behind the same flag as the icon
			// of the full layout (showCopyLink): the two layouts offer a visitor the same nothing,
			// instead of the mobile one letting an address of the portal through a side door.
			const items = [...this.menuItems];
			if (this.showCopyLink)
			{
				items.unshift({
					text: this.messages.copyLink,
					iconModifier: 'o-link',
					testId: 'note-collection-menu-copy-link',
					onClick: () => { void this.onCopyLink(); },
				});
			}

			return items;
		},
		// The three dots stand for the items behind them: with nothing left to offer - the case of a
		// visitor, who holds no rights on the collection either - the button is not drawn at all.
		hasMobileMenu(): boolean
		{
			return this.mobileMenuItems.length > 0;
		},
		// The buttons of the mobile header row, in its order, for the native header of the app.
		shellHeaderInput(): Object
		{
			const buttons = [];
			if (this.showAboutDone)
			{
				buttons.push({
					id: 'done',
					icon: 'done',
					label: this.messages.descriptionDone,
					onPress: () => this.onAboutDone(),
				});
			}

			if (this.showCreateButton)
			{
				buttons.push({
					id: 'create',
					icon: 'create',
					label: this.messages.createDocument,
					onPress: () => this.onCreateDocument(),
				});
			}

			if (this.hasMobileMenu)
			{
				buttons.push({
					id: 'more',
					icon: 'more',
					label: this.messages.more,
					onPress: ({ target }) => this.onShellMore(target),
				});
			}

			return { title: this.title, buttons };
		},
		// The tabs are a list, not three blocks of markup: a tab is drawn only if it declares
		// itself here, so a tab added later cannot reach a visitor by the mere act of being written
		// into the template. "My documents" is a slice by the current user - a visitor has no account
		// at all, and the permission dictionary of a collection has no key for a personal slice.
		visibleTabs(): Object[]
		{
			const tabs = [];
			if (this.hasAboutTab)
			{
				tabs.push({ id: TAB_ABOUT, label: this.messages.tabAbout, testId: 'note-workspace-about-tab' });
			}

			tabs.push({ id: TAB_ALL, label: this.messages.tabAll, testId: 'note-workspace-all-tab' });

			if (!this.isPublicMode)
			{
				tabs.push({ id: TAB_MINE, label: this.messages.tabMine, testId: 'note-workspace-mine-tab' });
			}

			return tabs;
		},
		// The personal favorites of an account. A visitor has none, and the dictionary keeps rights on
		// collections rather than personal lists, so the flag hides the toggle.
		showFavoriteToggle(): boolean
		{
			return Boolean(this.collection) && !this.isPublicMode && !this.isTrashed;
		},
		// The address this button copies is an internal one: outside the portal it is useless and
		// misleading. Same reason and same flag as the copy-link button of the document header
		// - an address of the portal is not a right, so the dictionary says nothing about it.
		showCopyLink(): boolean
		{
			return !this.isPublicMode;
		},
		// Bulk moving, archiving and deletion are document-level rights, and a visitor holds none of
		// them: the bar is not offered at all instead of being offered and refused.
		showBulkActions(): boolean
		{
			return !this.isPublicMode;
		},
		selectedCount(): number
		{
			return this.selection.count;
		},
		// The bulk actions panel stands in for the tab row while anything is picked.
		bulkPanelShown(): boolean
		{
			return this.showBulkActions && this.selectedCount > 0;
		},
		// Every card of the list is ticked and nothing is left to page - the visual half of what used
		// to be a single latch. It lights the "select all" pill and lets the panel read "all
		// selected"; where an action is sent is decided by allInCollection alone. The "nothing left to
		// page" half stays as it was: under this flag the panel stops printing "Selected: N", and over
		// a half-loaded list that would be a claim about a set the user has never seen. A card with
		// nested ones counts as unfinished: what lies inside it stays unticked, and "all selected"
		// would argue with the list unless its level is open, read to the end and ticked as well.
		allVisibleSelected(): boolean
		{
			return !this.hasMore
				&& this.visibleItems.length > 0
				&& isWhollyShown(this.listTree, this.listItems)
				&& this.visibleItems.every((item) => this.selection.has(Number(item.id) || 0));
		},
		// The tree the cards open their levels from: none on "My documents", where the list is flat.
		listTree(): ?Object
		{
			return isOwnedByMe(this.activeTab) ? null : this.tree;
		},
		// Every card on screen, the open levels inside the cards included - what "select all" ticks,
		// and what a card paged in or opened under it joins while the press stands.
		visibleItems(): Array
		{
			// The cards as the list draws them: stamped with the base, which keys the levels under them.
			return collectVisibleNodes(this.listTree, this.listItems);
		},
		allSelectedShown(): boolean
		{
			return this.allInCollection || this.allPicked || this.allVisibleSelected;
		},
		// Feeds DocumentList's `selectable`: whether the cards may offer selection at all. Cards on
		// screen are selectable, and that is the whole rule - a failed next page must not take the
		// checkbox away from the pages that did arrive (a failed first page leaves no cards anyway).
		// A visitor selects nothing: with no bulk bar a checked card would lead nowhere.
		selectionAvailable(): boolean
		{
			return !this.isTrashed && this.items.length > 0 && this.showBulkActions;
		},
		// One source of truth for the list: the description tab renders it inside a section, the
		// documents tabs render it directly, and both get the same params and the same handlers.
		documentListBindings(): Object
		{
			return {
				items: this.listItems,
				hasMore: this.hasMore,
				loading: this.loading,
				mode: 'cards',
				showEmoji: true,
				// The cards open their own levels - the same view of a branch the block of nested
				// documents inside a document shows. Off on "My documents": the list there is already
				// flat, and an opened level would print the same article a second time.
				tree: this.tree,
				expandNodes: this.listTree !== null,
				selectionEnabled: this.selection.mode,
				selectable: this.selectionAvailable,
				isMobile: this.isMobile,
				// The map itself, not the derived set of ids: its identity holds while cards are
				// picked one by one, so a tick redraws the card that was ticked instead of every
				// card on the page.
				selectedIds: this.selection.entries,
				loadMoreFailed: this.loadMoreFailed,
				onOpen: this.onOpen,
				onLoadMore: this.onLoadMore,
				onRetryLoadMore: this.onRetryLoadMore,
				onSelect: this.onSelect,
			};
		},
		// Anything about the loaded list is unfinished business: the first page failed, or the next
		// one did.
		hasFailedLoad(): boolean
		{
			return this.hasError || this.loadMoreFailed;
		},
		// The failure message of the query on screen right now. A load that failed on another tab or
		// in another knowledge base left its message behind, and that message describes neither.
		currentListError(): ?string
		{
			const queryKey = listQueryKey(this.collectionId, this.activeTab);

			return this.listErrorQueryKey === queryKey ? this.listError : null;
		},
		// The section rises for a failure of its own tab only: the load failed on the description tab
		// and the user has not left it since. A failure of "All documents" shares the query key but
		// not the surface, and nothing of it belongs here.
		sectionHoldingFailure(): boolean
		{
			return this.listErrorInSection && this.currentListError !== null;
		},
		// The failure message yields to the list while a retry is in flight: DocumentList draws its
		// own loader for an empty loading list, so the section keeps its place instead of collapsing.
		showListError(): boolean
		{
			return this.currentListError !== null && !this.loading;
		},
		// The description tab keeps the documents of the knowledge base under the description itself.
		// The section waits for both: a loaded non-empty list (an empty one means "nothing to show
		// here", never "still loading") and a rendered description, so it neither blinks during the
		// load nor is pushed down when the lazily mounted editor takes its place. A load that failed
		// on this tab keeps the section up - it carries its own message and retry. So does a
		// reload of a list already on screen (bulk archive, delete, move): the section holds its
		// place and the list shows its own loader instead of the page collapsing under the
		// description and springing back.
		showAboutDocuments(): boolean
		{
			const descriptionRendered = this.isPublicMode
				? this.publicDescriptionSettled
				: this.aboutReady || this.aboutError;

			return this.isAboutTab
				&& !this.aboutEditMode
				&& descriptionRendered
				&& (this.items.length > 0 || this.sectionHoldingFailure || this.reloadingShownList)
			;
		},
	},
	watch: {
		// Watchers of the Options API exist before `created`, which applies the first header itself;
		// another base opened on the same page arrives here.
		shellHeaderInput(header: Object): void
		{
			this.shellHeader?.apply(header);
		},
		// "Select all" names the whole base, so a card that comes into view after the press - the next
		// page or a level opened under a card - joins the selection and is drawn ticked like the rest.
		// Added one by one rather than rebuilt from the ids: a record carries the branch flag the
		// operation reads once a tick by hand drops the latch and the set goes by its named ids.
		visibleItems(items: Array): void
		{
			if (!this.allPicked || !this.selection.mode)
			{
				return;
			}

			for (const item of items)
			{
				const id = Number(item.id) || 0;
				if (id > 0 && !this.selection.has(id))
				{
					this.selection.add(this.selectionUnit(item));
				}
			}
		},
		collectionId: {
			handler(): void
			{
				this.isLocalDestruction = false;
				const previousTab = this.activeTab;
				// Another knowledge base is another list, and the activeTab watcher below does not
				// fire when the tab stays the same. Without this the message of the previous base
				// would be waiting for its key to come back - which it does, on the way back to it.
				this.listErrorInSection = false;
				this.applyDefaultTab();
				this.isRenamingTitle = false;
				this.titleDraft = '';
				this.resetSelection();
				// If applyDefaultTab switched the active tab, the activeTab watcher fires and loads
				// the list (and resets the About state); loading here too would send a redundant
				// second service.list. Load directly only when the tab did not change (collection
				// swap on the default tab, where the activeTab watcher will not fire).
				if (previousTab === this.activeTab)
				{
					void this.loadPage(false);
				}
			},
		},
		activeTab(next): void
		{
			this.resetSelection();
			// A tab just opened waits for its own content: the message of a failure the user has
			// walked away from no longer holds a place, however well its query key matches.
			this.listErrorInSection = false;

			// Leaving "About" unmounts AboutPanel, so drop its state - otherwise the top bar could
			// briefly show stale description controls when the tab is reopened.
			if (next !== TAB_ABOUT)
			{
				this.resetAboutState();
			}

			// The request on its way answers this tab too. A second identical one would only throw
			// the first answer away and restart the loader.
			if (this.loading && listQueryKey(this.collectionId, next) === this.inflightQueryKey)
			{
				return;
			}

			// Same effective query - the loaded pages already answer it. A failed load, of the first
			// page or of the next one, is the one case worth retrying on the way back.
			if (listQueryKey(this.collectionId, next) === this.loadedQueryKey && !this.hasFailedLoad)
			{
				return;
			}

			void this.loadPage(false);
		},
		aboutEditMode(next): void
		{
			// Editing the description hides the section, and the bulk bar is teleported to
			// body - left alone it would keep offering archive/delete for cards nobody can see.
			if (next)
			{
				this.resetSelection();
			}
		},
		collection(next, prev): void
		{
			// Managed deletion and archive remove the current entry locally.
			if (prev && !next && !this.isLocalDestruction)
			{
				this.$emit('not-found', { collectionId: this.collectionId });
			}
		},
		mainDocumentId(next): void
		{
			// On direct open of a not-yet-hydrated collection the main document id can arrive only
			// after loadPage merges the collection meta. Honor the "About by default" landing as soon
			// as the tab becomes available, unless the user already switched to a documents list.
			if (next > 0 && !this.userChoseTab && this.activeTab === TAB_ALL)
			{
				this.activeTab = TAB_ABOUT;

				return;
			}

			// The main document is gone (deleted, moved out), and with it the tab that stood for it.
			// A selected tab that no longer exists leaves the whole row without a tab stop - every
			// remaining tab carries tabindex="-1" - and the panel points its name at a missing id.
			if (next <= 0 && this.activeTab === TAB_ABOUT)
			{
				this.activeTab = TAB_ALL;
			}
		},
	},
	created()
	{
		this.service = new WorkspaceService({ publicMode: this.isPublicMode });
		this.actionMenuService = markRaw(new ActionMenuService({ popupClass: 'note-action-menu' }));
		// In the app the questions are the native confirm sheets of the tree, which "back" closes.
		this.dialogService = markRaw(new DialogService({ sheetPort: createRowSheetPort() }));
		this.collectionDeletionStatusHandler = (event) => {
			this.onCollectionDeletionStatus(event);
		};
		EventEmitter.subscribe(NoteEvent.COLLECTION_DELETION_STARTED, this.collectionDeletionStatusHandler);
		if (this.isPublicMode)
		{
			void this.loadPublicDescription();
		}

		const initialTab = this.activeTab;
		this.applyDefaultTab();
		// Same bookkeeping as the collectionId watcher: when applyDefaultTab lands on another tab,
		// the activeTab watcher is the one that loads the first page - loading here too would send
		// a second, identical service.list.
		if (initialTab === this.activeTab)
		{
			void this.loadPage(false);
		}

		this.shellHeader = createPageShellHeader('workspace');
		this.shellHeader.apply(this.shellHeaderInput);
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(NoteEvent.COLLECTION_DELETION_STARTED, this.collectionDeletionStatusHandler);
		this.collectionDeletionStatusHandler = null;
		this.actionMenuService?.destroy?.();
		this.actionMenuService = null;
		this.dialogService?.close();
		this.dialogService = null;
		this.shellHeader?.release();
		this.shellHeader = null;
	},
	methods: {
		async loadPublicDescription(): Promise<void>
		{
			try
			{
				const payload = await this.service.getPublicDescription();
				const content = extractDocumentContent(payload);
				// An answer that came and could not be read is not a base without a description: the
				// two look the same on screen only if the surface refuses to tell them apart.
				this.publicDescriptionFailed = isUnreadableContent(content);
				this.publicDescriptionContent = this.publicDescriptionFailed ? null : content;
			}
			catch
			{
				// Not an empty description: the tab says the description could not be loaded, because
				// a failure told as an absence is what made a filled description look empty.
				this.publicDescriptionContent = null;
				this.publicDescriptionFailed = true;
			}
			finally
			{
				this.publicDescriptionSettled = true;
			}
		},
		async loadPage(append: boolean): Promise<void>
		{
			// One snapshot of the effective query, taken before the await: the same collection and tab
			// build the request and mark its result, so a switch during the flight can no longer file
			// the answer under someone else's query.
			const { collectionId } = this;
			const ownedByMe = isOwnedByMe(this.activeTab);
			const queryKey = listQueryKey(collectionId, this.activeTab);
			if (!append)
			{
				// Only a reload of the very same query keeps the section up: another collection or
				// another tab is a different list, and an empty one must not flash a loader first.
				this.reloadingShownList = this.items.length > 0 && this.loadedQueryKey === queryKey;
				this.items = [];
				// What is open belongs to the cards that are going: another tab, another base, or the
				// same list read anew. The documents inside are the sidebar's and stay where they
				// are - only the open marks are ours to drop.
				this.tree.reset();
				this.nextCursor = null;
				this.hasMore = false;
				this.hasError = false;
				// Paging starts over, so the latch of its failure goes with it.
				this.loadMoreFailed = false;
				// Nothing usable is loaded until the answer arrives.
				this.loadedQueryKey = null;
			}

			this.inflightQueryKey = queryKey;
			const currentRequestId = ++this.requestId;
			this.loading = true;

			try
			{
				const response = await this.service.list({
					collectionId,
					ownedByMe,
					limit: PAGE_SIZE,
					afterCursor: append ? this.nextCursor : null,
					// Roots only, unless the tab is narrowed to my documents: a card of the level opens
					// what lies under it in place, so a flat page of the whole collection would print
					// the same article twice - once as a root card and once inside its parent. On "My
					// documents" the cards open nothing, and the list is flat by design: mine may sit
					// at any depth, under a foreign root included.
					rootsOnly: !ownedByMe,
				});

				if (currentRequestId !== this.requestId || this.isLocalDestruction)
				{
					return;
				}

				this.items = append ? [...this.items, ...response.items] : response.items;
				this.nextCursor = response.nextCursor;
				this.hasMore = Boolean(response.nextCursor);
				if (!append)
				{
					this.loadedQueryKey = queryKey;
					// Cleared on success, not when the request starts: the section on the description
					// tab stays mounted through a retry and swaps the message for the list loader
					// instead of disappearing and shifting the page.
					this.listError = null;
					this.listErrorQueryKey = null;
					this.listErrorInSection = false;
				}

				if (!append && response.collection)
				{
					this.loadedCollection = response.collection;
					this.publishCollectionToSidebar(response.collection);
				}
			}
			catch (error)
			{
				if (currentRequestId !== this.requestId || this.isLocalDestruction)
				{
					return;
				}

				const code = String(error?.code || '');
				if (code === 'COLLECTION_NOT_FOUND' || code === 'ACCESS_DENIED')
				{
					this.$emit('not-found', { collectionId: this.collectionId });

					return;
				}

				if (append)
				{
					// The pages already on screen are still good, so this is not hasError: the list
					// keeps them, stops paging by itself and offers the retry inside its own footer.
					this.loadMoreFailed = true;
				}
				else
				{
					this.hasError = true;
					// Kept for diagnostics only. The transport speaks English ("Network error"), so
					// what the section renders is the localized phrase, never this string.
					this.listError = String(error?.message || '');
					this.listErrorQueryKey = queryKey;
					this.listErrorInSection = this.isAboutTab;
				}

				// Same rule as the section message: the transport speaks English, the user reads
				// the localized phrase. error.message stays in listError for diagnostics.
				// The toast says it and announces it: the phrase is spoken from one place, through the
				// region of the module, and the visible block keeps role="status" with aria-live off.
				this.showErrorToast(this.messages.listLoadError);
			}
			finally
			{
				if (currentRequestId === this.requestId)
				{
					this.loading = false;
					this.inflightQueryKey = null;
					this.reloadingShownList = false;
				}
			}
		},
		onCollectionDeletionStatus(event: BaseEvent): void
		{
			const { collectionId, status } = event.getData();
			if (Number(collectionId) !== Number(this.collectionId))
			{
				return;
			}

			if (status === 'started')
			{
				this.startLocalDestruction();

				return;
			}

			if (status !== 'cancelled')
			{
				return;
			}

			this.isLocalDestruction = false;
			if (!this.collection)
			{
				this.$emit('not-found', { collectionId: this.collectionId });

				return;
			}

			this.loading = false;
			// Every tab, the description one included: its documents section shows the same list, and
			// startLocalDestruction has already thrown away the answer the section was waiting for.
			void this.loadPage(false);
		},
		startLocalDestruction(): void
		{
			this.isLocalDestruction = true;
			this.requestId += 1;
		},
		// The automatic path, driven by the sentinel coming into view. It never repeats a page that
		// failed: the same viewport keeps the sentinel visible, so retrying here would be a loop.
		onLoadMore(): void
		{
			if (this.loading || this.loadMoreFailed || !this.hasMore)
			{
				return;
			}

			void this.loadPage(true);
		},
		// The user's own request for that page. Lifting the latch is what tells it apart from the
		// automatic path above.
		onRetryLoadMore(): void
		{
			this.loadMoreFailed = false;
			this.onLoadMore();
		},
		onRetryList(): void
		{
			// The button sits inside the error block and the reload unmounts that block, so the
			// focus has to leave before the click is acted upon. The section stays mounted through
			// both states and holds the heading and the list the user asked to reload, which is why
			// the template makes it programmatically focusable (WCAG 2.4.3).
			const section = this.$refs.aboutDocumentsSection?.$el;
			if (section instanceof HTMLElement)
			{
				section.focus();
			}

			void this.loadPage(false);
		},
		// Collapsing the section takes the cards off the screen, and the bulk bar is teleported to
		// body - the same hole the aboutEditMode watcher closes, reached through the other control.
		onAboutDocumentsToggle(collapsed: boolean): void
		{
			if (collapsed)
			{
				this.resetSelection();
			}
		},
		onOpen(item): void
		{
			NoteAnalytics.documentViewed('docs_list');
			// A card of a nested level comes from the sidebar branch store, whose node carries the id
			// alone: `documentId` is stamped only onto the roots the page loads itself.
			this.$emit('open', { documentId: item.documentId ?? item.id });
		},
		setTab(tab: string): void
		{
			if (tab === this.activeTab)
			{
				return;
			}

			this.userChoseTab = true;
			this.activeTab = tab;
		},
		// Tabs in DOM order: the "About" tab is conditional, so the set the arrows walk is read from
		// the markup instead of being assembled a second time next to the v-if.
		tabElements(): Array<HTMLElement>
		{
			const tabs = this.$refs.tabs;

			return tabs instanceof HTMLElement
				? [...tabs.querySelectorAll('.note-workspace-page__tab')]
				: [];
		},
		// Automatic activation: a tab switch shows lists that are already loaded, so selecting on
		// arrival costs nothing and spares the keyboard an extra confirming keypress.
		activateTabAt(index: number): void
		{
			const elements = this.tabElements();
			if (elements.length === 0)
			{
				return;
			}

			const clamped = Math.max(0, Math.min(elements.length - 1, index));
			const element = elements[clamped];
			const tab = element?.id?.slice(TAB_ID_PREFIX.length);
			if (!tab)
			{
				return;
			}

			this.setTab(tab);
			element.focus();
		},
		onTabsKeydown(event: KeyboardEvent): void
		{
			const elements = this.tabElements();
			const current = elements.indexOf(event.target);
			if (current === -1)
			{
				return;
			}

			switch (event.key)
			{
				case 'ArrowLeft':
					event.preventDefault();
					this.activateTabAt(current - 1);
					break;
				case 'ArrowRight':
					event.preventDefault();
					this.activateTabAt(current + 1);
					break;
				case 'Home':
					event.preventDefault();
					this.activateTabAt(0);
					break;
				case 'End':
					event.preventDefault();
					this.activateTabAt(elements.length - 1);
					break;
				default:
					break;
			}
		},
		applyDefaultTab(): void
		{
			// Landing view is "About knowledge base" whenever it exists (a main document is present);
			// only fall back to the documents list when the collection has no main document.
			this.userChoseTab = false;
			this.activeTab = this.hasAboutTab ? TAB_ABOUT : TAB_ALL;
		},
		onAboutStateChange(payload: NoteAboutState): void
		{
			this.aboutReady = Boolean(payload?.ready);
			this.aboutError = Boolean(payload?.error);
			this.aboutEditMode = Boolean(payload?.isEditMode);
			this.aboutSaving = Boolean(payload?.isSaving);
			this.aboutEmpty = Boolean(payload?.isEmpty);
			this.aboutCanEdit = Boolean(payload?.canEdit);
			this.aboutSaveBlockedReason = payload?.saveBlockedReason ?? null;
		},
		resetAboutState(): void
		{
			this.aboutReady = false;
			this.aboutError = false;
			this.aboutEditMode = false;
			this.aboutSaving = false;
			this.aboutEmpty = true;
			this.aboutCanEdit = false;
			this.aboutSaveBlockedReason = null;
		},
		onAboutEdit(): void
		{
			// Invoked from a documents tab: land on "About" first. The panel mounts on the next tick,
			// and its enterEditMode() arms a deferred entry until the embedded editor is loaded.
			if (!this.isAboutTab)
			{
				this.setTab(TAB_ABOUT);
				this.$nextTick(() => {
					this.$refs.about?.enterEditMode?.();
				});

				return;
			}

			this.$refs.about?.enterEditMode?.();
		},
		onAboutDone(): void
		{
			this.$refs.about?.finishEdit?.();

			// Blocked means the session did not end: the controller answers with the reason and keeps
			// the body editable, because the text in it is the only copy left. Moving focus away from it
			// then would take the caret out of the field the user has to select and copy from.
			if (this.isAboutDoneBlocked)
			{
				return;
			}

			// A11Y (WCAG 2.4.3 Focus Order): the "Done" button unmounts on exit, so return focus
			// to the "..." button that now carries the edit action. Wait one tick for the DOM to settle.
			this.$nextTick(() => {
				this.$refs.moreButton?.focus?.();
			});
		},
		onOpenInternalLink(payload): void
		{
			if (!payload)
			{
				return;
			}

			// Internal mention links inside the description navigate the workspace router:
			// documents reuse the existing open-document flow, collections switch the workspace.
			// Anchor links stay inside the embed and never reach here.
			const id = Number(payload.id);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			if (payload.type === 'document')
			{
				if (Type.isFunction(this.documentActions?.openInternalDocument))
				{
					void this.documentActions.openInternalDocument({
						id,
						hash: payload.hash,
						origin: payload.origin,
					});
				}
				else
				{
					this.$emit('open', { documentId: id });
				}

				return;
			}

			if (payload.type === 'collection' && this.$router)
			{
				this.$router.push({ name: 'workspace', params: { id } });
			}
		},
		onCreateDocument(): void
		{
			const collection = this.collection;
			if (!collection || !this.sidebarActions)
			{
				return;
			}

			void this.sidebarActions.createDocumentForCollection(collection);
		},
		async onCopyLink(): Promise<void>
		{
			const url = String(window.location.href || '');
			if (url === '')
			{
				return;
			}

			let success = false;
			try
			{
				if (navigator?.clipboard?.writeText)
				{
					await navigator.clipboard.writeText(url);
					success = true;
				}
				else if (window.BX?.clipboard?.copy)
				{
					// BX.clipboard.copy has no reliable return value; treat absence of a throw as success.
					window.BX.clipboard.copy(url);
					success = true;
				}
			}
			catch
			{
				success = false;
			}

			NoteAnalytics.collectionLinkCopied(success);

			notify({
				content: this.messages.linkCopied,
				position: 'top-right',
			});
		},
		onPermissions(): void
		{
			const collection = this.collection;
			if (!collection)
			{
				return;
			}

			void PermissionsApp.openCollectionPopup(Number(collection.id), {
				collectionName: String(collection.name || ''),
				externalAccessEnabled: this.externalAccessEnabled === true,
			});
		},
		async onArchive(): Promise<void>
		{
			const collection = this.collection;
			if (!collection || !this.canManagePermissions || !this.dialogService)
			{
				return;
			}

			const confirmed = await this.dialogService.confirm(
				this.messages.confirmArchiveCollection,
				this.messages.confirmArchiveCollectionTitle,
				this.messages.archive,
			);
			if (!confirmed)
			{
				return;
			}

			const collectionId = Number(collection.id);
			try
			{
				await this.service.archiveCollection(collectionId);
			}
			catch (error)
			{
				this.showErrorToast(error?.message || this.messages.errorArchive);

				return;
			}

			this.startLocalDestruction();
			this.sidebarStore?.removeArchivedCollectionLocal?.(collectionId);
			if (this.sidebarStore?.isCollectionSelected?.(collectionId))
			{
				this.sidebarStore.clearCollectionSelection?.();
			}
			this.$emit('archived', { collectionId });
		},
		async onDelete(): Promise<void>
		{
			const collection = this.collection;
			if (!collection || !this.sidebarActions)
			{
				return;
			}

			const deleted = await this.sidebarActions.deleteCollection(collection);
			if (!deleted)
			{
				return;
			}
		},
		async onShellMore(target: ?HTMLElement): Promise<void>
		{
			if (!await openMenuSheet(this.mobileMenuItems))
			{
				this.openMoreMenu({ currentTarget: target ?? this.$el });
			}
		},
		openMoreMenu(event: MouseEvent): void
		{
			const target = event?.currentTarget;
			if (!this.actionMenuService || !(target instanceof HTMLElement))
			{
				return;
			}

			const items = this.isMobile ? this.mobileMenuItems : this.menuItems;
			if (items.length === 0)
			{
				return;
			}

			this.actionMenuService.open(items, target, {
				key: `workspace-header-${this.collectionId}`,
				popupClass: 'note-action-menu',
				onClose: () => {
					this.moreMenuOpen = false;
				},
			});

			// The same press can just as well have closed an open menu, so the flag is taken from
			// the menu that is there now, not from the intent of the click.
			this.moreMenuOpen = this.actionMenuService.isOpen();
		},
		formatTrashMoment(value: mixed): string
		{
			if (!Type.isStringFilled(value))
			{
				return '';
			}

			const ms = Date.parse(value);

			return Number.isNaN(ms) ? '' : DateTimeFormat.format('j F', Math.floor(ms / 1000));
		},
		// Brought back whole, with the tree it had. The page is then the page of a live base, and
		// the shortest way to a page that tells the truth is to let the router open it anew.
		async onRestoreCollection(): Promise<void>
		{
			const collectionId = Number(this.collectionId);
			if (this.trashActionsBusy || collectionId <= 0)
			{
				return;
			}

			this.isRestoringCollection = true;
			try
			{
				await this.service.restoreCollection(collectionId);
			}
			catch (error)
			{
				this.isRestoringCollection = false;
				this.showErrorToast(error?.message || this.messages.trashRestoreError);

				return;
			}

			this.showSuccessToast(Loc.getMessage('NOTE_WORKSPACE_TRASHED_RESTORED', {
				'#NAME#': Text.encode(String(this.title || '')),
			}) || '');
			// The page stays where it is and becomes the page of a live base: the meta it reads the
			// notice from arrives with the first page of the list, so re-reading it is what turns the
			// screen back. The sidebar learns of the base from its own pull command.
			//
			// The old meta is kept until that answer replaces it. Dropping it first emptied
			// `collection` for a tick - a base in the bin has no sidebar entry to fall back on - and
			// the watcher below reads an emptied `collection` as a base that is gone: the page
			// reported `not-found` and left for the root.
			this.isRestoringCollection = false;
			void this.loadPage(false);
		},
		// The one irreversible action on the page, so the question names what goes: this base and
		// everything in it.
		async onHardDeleteCollection(): Promise<void>
		{
			const collectionId = Number(this.collectionId);
			if (this.trashActionsBusy || collectionId <= 0 || !this.dialogService)
			{
				return;
			}

			const name = String(this.title || '');
			const plainMessage = Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_CONFIRM', { '#NAME#': name }) || '';
			const confirmed = await this.dialogService.confirm(
				Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_CONFIRM', { '#NAME#': Text.encode(name) }) || '',
				this.messages.trashHardDeleteConfirmTitle,
				this.messages.trashHardDelete,
				{ destructive: true, plainMessage },
			);
			if (!confirmed)
			{
				return;
			}

			this.isHardDeletingCollection = true;
			let answer = null;
			try
			{
				answer = await this.service.hardDeleteCollection(collectionId);
			}
			catch (error)
			{
				this.isHardDeletingCollection = false;
				this.showErrorToast(error?.message || this.messages.trashHardDeleteError);

				return;
			}

			// A big base does not fit into one request: what is left of it stays in the bin, so the
			// page stays where it is and says so instead of claiming the base is gone.
			if (answer?.completed === false)
			{
				this.isHardDeletingCollection = false;
				this.showSuccessToast(Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETE_PARTIAL', {
					'#NAME#': Text.encode(String(this.title || '')),
					'#COUNT#': String(answer?.deleted ?? 0),
				}) || '');

				return;
			}

			this.startLocalDestruction();

			this.showSuccessToast(Loc.getMessage('NOTE_WORKSPACE_TRASHED_HARD_DELETED', {
				'#NAME#': Text.encode(String(this.title || '')),
			}) || '');
			this.$emit('hard-deleted', { collectionId });
		},
		// The sidebar lists live bases, and a base in the bin is not one: handing it over would put
		// it back in the tree the moment its page is opened.
		publishCollectionToSidebar(collection: Object): void
		{
			if (collection.state === 'trashed')
			{
				return;
			}

			this.sidebarStore?.insertCollectionLocal?.(collection);
		},
		showErrorToast(text: string): void
		{
			if (!Type.isStringFilled(text))
			{
				return;
			}

			notifyError({ content: text, position: 'top-right' });
		},
		// Star of the knowledge base, next to the bell exactly as in the activity line of a
		// document. The store owns the flag and the transport (optimistic flip, EVENT-01, the local
		// announcement every other star listens to), so the page only asks it to toggle.
		async onToggleFavorite(): Promise<void>
		{
			const collectionId = Number(this.collectionId);
			if (this.isTogglingFavorite || !(collectionId > 0) || !this.sidebarStore?.toggleFavorite)
			{
				return;
			}

			this.isTogglingFavorite = true;
			try
			{
				await this.sidebarStore.toggleFavorite(
					{ entityType: 'collection', entityId: collectionId },
					// The name the page already shows, so the row of the block appears with the press.
					{ title: this.title, emoji: this.collectionEmoji },
				);
			}
			finally
			{
				this.isTogglingFavorite = false;
			}
		},
		// Collection bell: a plain on/off toggle (no scope popover — the whole knowledge base is the
		// only scope for a collection subscription, MODE_ALL). Optimistically flips the store this
		// frame and rolls back on failure. State is bundled into the list response (see
		// WorkspaceService / DocumentProvider::getListByCollection), so no separate getState fires.
		async onToggleSubscription(): Promise<void>
		{
			if (this.isTogglingSubscription)
			{
				return;
			}

			const collectionId = Number(this.collectionId);
			if (!(collectionId > 0))
			{
				return;
			}

			const wasSubscribed = this.isSubscribed;
			this.sidebarStore?.updateCollectionLocal?.(collectionId, { subscribed: !wasSubscribed });

			this.isTogglingSubscription = true;
			try
			{
				if (wasSubscribed)
				{
					await SubscriptionApi.remove({ scope: SUBSCRIPTION_SCOPE_COLLECTION, entityId: collectionId });
				}
				else
				{
					await SubscriptionApi.set({ scope: SUBSCRIPTION_SCOPE_COLLECTION, entityId: collectionId, mode: SUBSCRIPTION_MODE_ALL });
				}

				// Broadcast this collection's subscription change over the general event bus.
				EventEmitter.emit('Note:subscriptionChanged');
			}
			catch
			{
				this.sidebarStore?.updateCollectionLocal?.(collectionId, { subscribed: wasSubscribed });
				this.showErrorToast(this.messages.subscriptionError);
			}
			finally
			{
				this.isTogglingSubscription = false;
			}
		},
		// The sidebar patches its store at once, saves it and rolls back on refusal; the heading reads that store.
		onCollectionEmojiChange(emoji: ?string): void
		{
			void this.sidebarActions?.setCollectionEmoji?.(Number(this.collectionId), emoji);
		},
		onStartRenameTitle(): void
		{
			if (!this.canRenameCollection)
			{
				return;
			}

			this.titleDraft = this.title;
			this.isRenamingTitle = true;
			this.$nextTick(() => {
				const el = this.$refs.titleInput;
				if (el)
				{
					el.focus();
					el.select();
				}
			});
		},
		onTitleEnter(event: KeyboardEvent): void
		{
			event.preventDefault();
			const target = event.target;
			if (target && typeof target.blur === 'function')
			{
				target.blur();
			}
		},
		onTitleEscape(): void
		{
			this.titleDraft = '';
			this.isRenamingTitle = false;
		},
		onTitleBlur(): void
		{
			if (!this.isRenamingTitle)
			{
				return;
			}

			const value = String(this.titleDraft || '').trim();
			this.isRenamingTitle = false;
			this.titleDraft = '';

			if (!value || value === this.title)
			{
				return;
			}

			void this.sidebarActions?.confirmRenameCollection(Number(this.collectionId), value);
		},
		resetSelection(): void
		{
			// If focus currently sits on the floating bulk-actions bar (its X, the select-all toggle,
			// or an action button that just ran), the bar is about to hide — hand focus back to the
			// list so it is not lost (WCAG 2.4.3). A soft exit triggered by unticking the last card
			// leaves focus on that card, so it must not be yanked away.
			const restoreFocus = this.isFocusInsideBulkBar();
			this.allInCollection = false;
			this.allPicked = false;
			this.pickedFromAll = false;
			this.allOwnedCount = null;
			this.selectionEpoch += 1;
			this.selection.exit();
			if (restoreFocus)
			{
				void this.$nextTick(() => this.$refs.documentList?.focusRoot());
			}
		},
		isFocusInsideBulkBar(): boolean
		{
			return Boolean(document.activeElement?.closest?.('.ui-air-action-panel'));
		},
		// What a bulk flow is about at the moment it starts: the base, the tab and the generation of
		// the selection. Every request it makes on the way is answered later than that, and by then
		// the user may be looking at another base, another tab or another set entirely.
		selectionContext(): Object
		{
			return {
				collectionId: Number(this.collectionId),
				tab: this.activeTab,
				epoch: this.selectionEpoch,
			};
		},
		isSameSelectionContext(context: Object): boolean
		{
			return context.collectionId === Number(this.collectionId)
				&& context.tab === this.activeTab
				&& context.epoch === this.selectionEpoch
			;
		},
		onSelect({ id, selected, activate, hasChildren }): void
		{
			const key = Number(id) || 0;
			if (key <= 0)
			{
				return;
			}

			// A click on the desktop hover checkbox arrives with activate=true — switch into
			// selection mode first, then apply the toggle.
			if (activate && !this.selection.mode)
			{
				this.selection.enter();
			}

			if (this.selection.has(key) !== selected)
			{
				// The record, not the bare id: a card ticked inside an opened level is not among the
				// items of the page, and its branch would have nowhere else to be remembered.
				this.selection.toggle({ id: key, hasChildren: hasChildren === true });
			}

			// A set the user has touched card by card is no longer the one the server would resolve:
			// every id in it is named here, and the operation goes by those ids. The visual half is
			// computed and keeps its own answer.
			this.allInCollection = false;
			this.allPicked = false;
			this.allOwnedCount = null;
			this.selectionEpoch += 1;

			// Deselecting the last item leaves selection mode — the checkboxes should not
			// linger once nothing is selected (desktop reverts to the hover affordance).
			if (this.selection.count === 0)
			{
				this.resetSelection();
			}
		},
		async onSelectAll(): Promise<void>
		{
			if (this.selectAllBusy)
			{
				return;
			}

			// Toggle the selection: the second press on a set that is already whole clears it, whether
			// that set was named by this button or ticked card by card.
			if (this.allSelectedShown)
			{
				this.resetSelection();

				return;
			}

			// The routing latch is raised only over a list with pages left: that is the one case where
			// the set holds documents this page cannot name. With everything loaded the ids are all
			// known, and the action goes the explicit way - the way that touches exactly them.
			if (this.hasMore)
			{
				// The set of "My documents" is every document of mine in this base, at any depth, and
				// only the server knows how big it is. A refused count leaves the selection as the user
				// left it, and the latch stays down rather than routing an operation of unknown volume.
				if (isOwnedByMe(this.activeTab))
				{
					const context = this.selectionContext();
					let counted = 0;
					this.selectAllBusy = true;
					try
					{
						counted = await this.service.countOwnedInCollection(context.collectionId);
					}
					catch (error)
					{
						// Deliberately not symmetric with the silent success below, here and in
						// resolveOwnedVolume(): a refused count is the answer to a press the user made,
						// and swallowing it because the screen has moved on is worse than saying it a
						// moment later than it was wanted.
						this.showBulkError(error);

						return;
					}
					finally
					{
						this.selectAllBusy = false;
					}

					// The press belonged to a base, a tab and a set that may all be gone by now - the
					// answer is about none of them, and raising the latch on it would route the next
					// action at whatever is on screen instead. Leave without a word: the user has moved
					// on and never asked for this.
					if (!this.isSameSelectionContext(context))
					{
						return;
					}

					this.allOwnedCount = counted;
				}

				this.allInCollection = true;
			}

			this.allPicked = true;
			this.pickedFromAll = true;
			// The open levels are ticked too: "all" includes what lies inside the cards, and each of
			// them can be unticked on its own afterwards.
			this.selection.set(this.visibleItems.map((item) => this.selectionUnit(item)));
		},
		// Records rather than ids: with the latch down the operation goes the explicit way and asks
		// the selection whether anything is picked that holds documents inside it.
		selectionUnit(item: Object): Object
		{
			return {
				id: Number(item.id) || 0,
				hasChildren: item.hasChildren === true,
			};
		},
		// A "select all" trimmed by hand goes by the ticked cards: the toggle would bring back the
		// nested ones unticked on purpose, so it is not offered and the answer is "no".
		trimmedFromAll(): boolean
		{
			return this.pickedFromAll && !this.allPicked;
		},
		onBulkClear(): void
		{
			this.resetSelection();
		},
		onBulkAction({ type }): void
		{
			if (this.bulkBusy)
			{
				return;
			}

			if (type === 'archive')
			{
				void this.runArchive();
			}
			else if (type === 'delete')
			{
				void this.runDelete();
			}
			else if (type === 'move')
			{
				void this.runMove();
			}
		},
		async runArchive(): Promise<void>
		{
			if (this.allInCollection)
			{
				await this.runAllInCollection('archive');

				return;
			}

			const ids = [...this.selection.ids];
			if (ids.length === 0)
			{
				return;
			}

			const confirmed = await this.confirmBulkOnSelection({
				ids,
				title: this.locMessage('NOTE_WORKSPACE_BULK_ARCHIVE_TITLE'),
				okText: this.locMessage('NOTE_WORKSPACE_BULK_ARCHIVE_ACTION'),
				countKey: 'NOTE_WORKSPACE_BULK_ARCHIVE_COUNT',
				danger: false,
				// On "My documents" the operation goes by the ticked cards: what lies under my article
				// may well belong to someone else, so the question is not asked and not defaulted to yes.
				withNested: !isOwnedByMe(this.activeTab) && !this.trimmedFromAll(),
				offerNested: isOwnedByMe(this.activeTab) || this.trimmedFromAll() ? false : null,
			});
			if (!confirmed)
			{
				return;
			}

			await this.runBulk(() => this.service.archiveDocuments(ids, confirmed.withNested), 'archive');
		},
		async runDelete(): Promise<void>
		{
			if (this.allInCollection)
			{
				await this.runAllInCollection('delete');

				return;
			}

			const ids = [...this.selection.ids];
			if (ids.length === 0)
			{
				return;
			}

			const confirmed = await this.confirmBulkOnSelection({
				ids,
				title: this.locMessage('NOTE_WORKSPACE_BULK_DELETE_TITLE'),
				okText: this.locMessage('NOTE_WORKSPACE_BULK_DELETE_ACTION'),
				countKey: 'NOTE_DOCUMENT_LIST_BULK_DELETE_COUNT',
				danger: true,
				// A deletion reaches no further than what was ticked unless asked to - except under
				// "select all" left whole, which already said "everything".
				withNested: this.allPicked && !isOwnedByMe(this.activeTab),
				offerNested: isOwnedByMe(this.activeTab) || this.trimmedFromAll() ? false : null,
			});
			if (!confirmed)
			{
				return;
			}

			await this.runBulk(() => this.service.deleteDocuments(ids, confirmed.withNested), 'delete');
		},
		// "Move articles" is the window a single article moves in, opened by the sidebar: it picks the place
		// and holds a refusal, the page names the set and makes the move. Its outcome is told once the
		// window is gone, the way the other bulk actions tell theirs. What is told is the answer to the last
		// request, not the way the window went: one closed while the move was on its way is answered too.
		async runMove(): Promise<void>
		{
			const ids = [...this.selection.ids];
			const openDialog = this.sidebarActions?.openMoveDocumentsDialog;
			if (ids.length === 0 || !Type.isFunction(openDialog))
			{
				return;
			}

			const context = this.selectionContext();
			const latched = this.allInCollection;
			const plan = latched ? this.moveAllPlan(context) : this.moveSelectionPlan(ids, context);
			const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			let request = null;
			let answered = false;
			await openDialog({
				...plan.window,
				sourceCollectionId: context.collectionId,
				opener,
				focusAfterMove: () => this.focusListAfterMove(),
				onSubmit: async (destination, { withNested, operationId }) => {
					// The set was named over the base, the tab and the selection the window was opened on;
					// with any of them gone it names nothing the user is looking at.
					if (!this.isSameSelectionContext(context) || this.allInCollection !== latched)
					{
						return { moved: false, dismissed: true };
					}

					answered = false;
					request = this.submitMove(() => plan.request(destination, withNested, operationId));
					const answer = await request;
					answered = true;

					return answer;
				},
			});

			if (request === null)
			{
				return;
			}

			// The window is gone; a refusal it never got to show is said over the page.
			const unseen = !answered;
			const answer = await request;
			if (answer.moved)
			{
				await this.runBulk(() => Promise.resolve(answer.outcome), 'move');

				return;
			}

			if (unseen)
			{
				this.showErrorToast(answer.error?.message || this.locMessage('NOTE_DOCUMENT_LIST_BULK_ERROR'));
			}

			// A refusal may follow a part already applied: the list is read as the server has it.
			await this.loadPage(false);
		},
		// The set of "select all" under the routing latch, named by the server: on "My articles" every
		// article of mine in the base, on "All articles" every live one with what lies under it.
		moveAllPlan(context: Object): Object
		{
			const source = context.collectionId;
			if (isOwnedByMe(context.tab))
			{
				const me = Number(Loc.getMessage('USER_ID')) || 0;

				return {
					window: {
						documents: [],
						// Mine in this base are moved, so none of them is a place; what lies under them is out of
						// reach. Mine in another base stay where they are, a place like any other.
						excludeRow: (row) => me > 0
							&& Number(row?.createdBy) === me
							&& Number(row?.collectionId) === source,
						count: this.resolveOwnedVolume(context),
						// What lies under my article may well be someone else's: it stays unless asked.
						nested: { shown: true, checked: false },
					},
					request: (target, withNested, operationId) => this.service.moveAllOwnedInCollection(
						source,
						target.collectionId,
						target.parentId,
						!withNested,
						operationId,
					),
				};
			}

			return {
				window: {
					documents: [],
					// The whole base goes, so nothing in it is a place, its root being where it all stands.
					excludeRow: (row) => Number(row?.collectionId) === source,
					place: { collectionId: source, parentId: null },
					count: this.service.countInCollection(source),
					nested: null,
				},
				request: (target, withNested, operationId) => this.service.moveAllInCollection(
					source,
					target.collectionId,
					target.parentId,
					operationId,
				),
			};
		},
		// The set ticked card by card, or "select all" over a list loaded to the end. The tab sets the
		// default of the toggle: on "All articles" the subtree has always travelled with the card, on "My
		// articles" what lies under my article may belong to someone else. "Select all" left whole on
		// "All articles" already said "everything", and asks nothing.
		moveSelectionPlan(ids: number[], context: Object): Object
		{
			const ownedOnly = isOwnedByMe(context.tab);
			const askNested = (ownedOnly || !this.allPicked) && this.selectionLeavesNested(ids);

			return {
				window: {
					documents: this.moveDocumentsOf(ids, context.collectionId),
					nested: { shown: askNested, checked: !ownedOnly },
				},
				request: (target, withNested, operationId) => this.service.moveDocuments(
					ids,
					target.collectionId,
					target.parentId,
					!withNested,
					operationId,
				),
			};
		},
		// Where each ticked article stands, for the window to tell the place they share. One it cannot
		// place (ticked inside a level closed since) shares none.
		moveDocumentsOf(ids: number[], collectionId: number): Array<Object>
		{
			const known = new Map(this.visibleItems.map((item) => [Number(item.id) || 0, item]));

			return ids.map((id) => {
				const item = known.get(Number(id))
					?? this.sidebarStore?.queries?.findLoadedDocument?.(collectionId, Number(id))
					?? null;

				return item === null
					? { id, collectionId: null, parentId: null }
					: { id, collectionId, parentId: item.parentId ?? null };
			});
		},
		// Whether the set leaves a nested article out: a ticked card holds one that is not ticked. A level
		// not read to the end counts as left out - nobody has seen, let alone ticked, what lies in it.
		selectionLeavesNested(ids: number[]): boolean
		{
			const picked = new Set(ids.map((id) => Number(id)));
			const tree = this.listTree;
			const collectionId = Number(this.collectionId);
			const leavesOut = (id: number): boolean => {
				const level = tree?.level(collectionId, id) ?? null;
				const items = level?.items ?? [];
				if (level === null || level.loading === true || level.cursor || items.length === 0)
				{
					return true;
				}

				return items.some((child) => {
					const childId = Number(child.id ?? child.documentId) || 0;

					return !picked.has(childId) || (child.hasChildren === true && leavesOut(childId));
				});
			};

			return this.selection.list.some((entry) => {
				return picked.has(Number(entry.id)) && entry.hasChildren === true && leavesOut(Number(entry.id));
			});
		},
		// The move itself, answered in the window: a refusal and an outcome that moved nothing keep it open
		// with the reason, the rest closes it.
		async submitMove(request: () => Promise<BulkOutcome>): Promise<Object>
		{
			this.bulkBusy = true;
			let outcome = null;
			try
			{
				outcome = await request();
			}
			catch (error)
			{
				// A move of my articles goes in chunks: part of the set may be gone, and the counted
				// volume with it.
				this.allOwnedCount = null;

				return { moved: false, error: this.moveRefusal(error) };
			}
			finally
			{
				this.bulkBusy = false;
			}

			const unmoved = this.moveOutcomeRefusal(outcome);

			return unmoved === null ? { moved: true, outcome } : { moved: false, error: unmoved };
		},
		moveRefusal(error: mixed): Object
		{
			const codes = Type.isArray(error?.codes) ? error.codes.map(String) : [];
			const code = String(error?.code || codes[0] || '');
			let message = error?.message || this.locMessage('NOTE_DOCUMENT_LIST_BULK_ERROR');
			if (code === 'NOTE_BULK_LIMIT_EXCEEDED')
			{
				message = this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT');
			}
			else if (code === 'NOTE_INVALID_TARGET' || codes.includes('NOTE_INVALID_TARGET'))
			{
				message = this.locMessage('NOTE_WORKSPACE_BULK_INVALID_TARGET');
			}

			return { code, codes: codes.length > 0 ? codes : [code].filter(Boolean), message };
		},
		// An answer that moved nothing, in the words reportOutcome() would have used for its toast.
		moveOutcomeRefusal(outcome: Object): ?Object
		{
			if (outcome?.limitExceeded)
			{
				return { message: this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT') };
			}

			const processed = Number(outcome?.processedCount) || 0;
			if (processed > 0 || outcome?.deferredTail === true)
			{
				return null;
			}

			const skipped = Number(outcome?.skippedCount) || 0;
			const noAccess = Number(outcome?.skippedByAccessCount) || 0;

			return {
				message: this.locMessage(skipped > 0 && noAccess === skipped
					? 'NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL'
					: 'NOTE_DOCUMENT_LIST_BULK_NOTHING'),
			};
		},
		// The bulk bar goes with the moved set: the focus goes to the list it was moved from.
		focusListAfterMove(): boolean
		{
			const list = this.$refs.documentList;
			if (!list)
			{
				return false;
			}

			list.focusRoot();

			return true;
		},
		async runAllInCollection(action: 'archive' | 'delete'): Promise<void>
		{
			const isDelete = action === 'delete';
			const context = this.selectionContext();
			// The tab decides both the pair of endpoints and what the confirmation is allowed to say:
			// on "My documents" the set is mine alone, and nothing about it may speak of the base.
			const ownedOnly = isOwnedByMe(context.tab);
			const countKey = isDelete
				? 'NOTE_DOCUMENT_LIST_BULK_DELETE_COUNT'
				: 'NOTE_WORKSPACE_BULK_ARCHIVE_COUNT';
			const volume = ownedOnly ? await this.resolveOwnedVolume(context) : null;
			if (ownedOnly && volume === null)
			{
				return;
			}

			const confirmed = await this.openBulkConfirm({
				title: this.locMessage(isDelete
					? 'NOTE_WORKSPACE_BULK_DELETE_TITLE'
					: 'NOTE_WORKSPACE_BULK_ARCHIVE_TITLE'),
				okText: this.locMessage(isDelete
					? 'NOTE_WORKSPACE_BULK_DELETE_ACTION'
					: 'NOTE_WORKSPACE_BULK_ARCHIVE_ACTION'),
				danger: isDelete,
				// My set is named by its volume - the count the server gave when the latch was raised,
				// in the same phrases an explicit selection uses. The base-wide operation has no number
				// of its own and names the base in words instead.
				countKey: ownedOnly ? countKey : null,
				initialCount: ownedOnly ? volume : null,
				bodyText: ownedOnly ? null : this.locMessage(isDelete
					? 'NOTE_WORKSPACE_BULK_DELETE_ALL_CONFIRM'
					: 'NOTE_WORKSPACE_BULK_ARCHIVE_ALL_CONFIRM'),
			});
			if (!confirmed) // openBulkConfirm resolves {withNested} or null
			{
				return;
			}

			// The confirmation is a wait like any other: the base it named, the tab that chose the
			// endpoints and the latch that made the set the server's are all read from before it.
			if (!this.isSameSelectionContext(context) || !this.allInCollection)
			{
				return;
			}

			await this.runBulk(
				() => this.runAllInCollectionRequest(action, context.collectionId, ownedOnly),
				action,
			);
		},
		// The volume of the set behind the latch on "My documents": the count taken when the latch was
		// raised, asked for again when a failed operation dropped it - by then part of the set is
		// already applied and the old number describes nothing. Null means the caller has no volume to
		// print and no business going on: the count was refused, or the user has moved elsewhere.
		async resolveOwnedVolume(context: Object): Promise<?number>
		{
			if (this.allOwnedCount !== null)
			{
				return this.allOwnedCount;
			}

			let counted = 0;
			// The action is under way from the press, not from the request it ends with: this count
			// runs before any dialog is open, and onBulkAction() reads the same flag to turn a second
			// press away - otherwise it opens a second window over the same destructive action.
			this.bulkBusy = true;
			try
			{
				counted = await this.service.countOwnedInCollection(context.collectionId);
			}
			catch (error)
			{
				this.showBulkError(error);

				return null;
			}
			finally
			{
				this.bulkBusy = false;
			}

			if (!this.isSameSelectionContext(context))
			{
				return null;
			}

			this.allOwnedCount = counted;

			return counted;
		},
		runAllInCollectionRequest(action: 'archive' | 'delete', collectionId: number, ownedOnly: boolean): Promise<BulkOutcome>
		{
			if (action === 'delete')
			{
				return ownedOnly
					? this.service.deleteAllOwnedInCollection(collectionId)
					: this.service.deleteAllInCollection(collectionId);
			}

			return ownedOnly
				? this.service.archiveAllOwnedInCollection(collectionId)
				: this.service.archiveAllInCollection(collectionId);
		},
		// Whether any selected document has live children — read from the selection itself, where the
		// flag was put when the card was ticked, so the decision needs no dry-run round-trip. The list
		// of items cannot answer: it holds the top level alone, and a card ticked inside an opened
		// level is not in it - the very case the "with nested" toggle exists for.
		selectionHasNested(ids: number[]): boolean
		{
			const picked = new Set(ids.map((id) => Number(id)));

			return this.selection.list.some((entry) => picked.has(Number(entry.id)) && entry.hasChildren === true);
		},
		confirmBulkOnSelection({
			ids,
			title,
			okText,
			countKey,
			danger,
			withNested,
			offerNested = null,
		}): Promise<?Object>
		{
			// Offer the "with nested" toggle only when the selection actually contains documents with
			// live children (E) — determined locally, no server call. The caller may answer the
			// question outright instead, and a "no" from it closes the dry-run along with the toggle:
			// the dry-run exists only to price a subtree nobody is going to take.
			const hasNested = offerNested === null ? this.selectionHasNested(ids) : offerNested === true;

			// Memoize the subtree dry-run so toggling back and forth never re-hits the server for the
			// same selection (ids are fixed for this confirm).
			let expandedResolution = null;

			return this.openBulkConfirm({
				title,
				okText,
				danger,
				withNested,
				offerNested: hasNested,
				countKey,
				// Roots-only volume is exact whenever the selection can't expand (no children, or the
				// toggle is off), so the common case shows the count immediately with no dry-run.
				initialCount: ids.length,
				// The dry-run is consulted only to expand a subtree; the roots-only branch
				// resolves locally. Absent entirely when nothing can expand.
				resolveCount: hasNested
					? (nextWithNested) => {
						if (!nextWithNested)
						{
							return Promise.resolve({ affectedCount: ids.length, limitExceeded: false, hasNested: true });
						}
						if (expandedResolution)
						{
							return Promise.resolve(expandedResolution);
						}

						return this.service.resolveBulkSelection(ids, true).then((resolution) => {
							expandedResolution = resolution;

							return resolution;
						});
					}
					: null,
			});
		},
		async runBulk(operation: () => Promise<Object>, action: 'archive' | 'delete' | 'move'): Promise<void>
		{
			this.bulkBusy = true;
			let succeeded = false;
			try
			{
				const outcome = await operation();
				this.reportOutcome(outcome, action);

				// Limit exceeded means nothing was applied: keep the selection so the user can trim
				// it and skip the reload — the list is unchanged.
				if (outcome?.limitExceeded)
				{
					return;
				}

				this.resetSelection();
				// Signal a change only when something was actually processed; an empty result must
				// not refresh the sidebar (parity with archive/recyclebin). A deferred tail is a
				// change too: the documents are on their way even if the synchronous part moved none.
				succeeded = Number(outcome?.processedCount) > 0 || outcome?.deferredTail === true;
			}
			catch (error)
			{
				this.showBulkError(error);
				// Author-scoped archive and delete apply in chunks, so a refusal regularly means part of
				// the set is already gone: the counted volume describes nothing any more and would be
				// printed before the next destructive action as if it did. The routing latch stays up -
				// the server resolves the set anew, and dropping it would silently change the operation.
				this.allOwnedCount = null;
			}
			finally
			{
				this.bulkBusy = false;
			}

			// Re-fetch on both success and failure so the list reflects the server's authoritative state.
			await this.loadPage(false);

			// The initiator is excluded from the bulk pull fan-out, so refresh the sidebar tree
			// locally — otherwise the moved/archived/deleted documents linger in the sidebar.
			if (succeeded)
			{
				EventEmitter.emit(NoteEvent.DOCUMENTS_BULK_CHANGED, new BaseEvent({ data: {} }));
			}
		},
		reportOutcome(outcome: Object, action: 'archive' | 'delete' | 'move'): void
		{
			if (outcome?.limitExceeded)
			{
				this.showErrorToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT'));

				return;
			}

			// The answer came before the work was over: the counters cover the part that went through
			// synchronously, and the rest of the set is still travelling. A number here would read as
			// the whole set, so the phrase says what happened instead of counting it.
			if (outcome?.deferredTail === true)
			{
				this.showSuccessToast(this.locMessage('NOTE_WORKSPACE_BULK_MOVE_DEFERRED_TAIL'));

				return;
			}

			const processed = Number(outcome?.processedCount) || 0;
			const skipped = Number(outcome?.skippedCount) || 0;
			const noAccess = Number(outcome?.skippedByAccessCount) || 0;

			// Nothing applied: either the selection was already empty of eligible docs, or every
			// item was blocked. Say why instead of a cheerful "done".
			if (processed === 0)
			{
				if (skipped > 0 && noAccess === skipped)
				{
					this.showErrorToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_NO_ACCESS_ALL'));
				}
				else
				{
					this.showSuccessToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_NOTHING'));
				}

				return;
			}

			// Full success: one short, action-specific line — no "processed/skipped" bookkeeping.
			if (skipped === 0)
			{
				this.showSuccessToast(this.bulkDoneMessage(action, processed));

				return;
			}

			// Partial success: a single whole phrase (no fragment gluing), pluralised on the
			// processed count; the skipped count rides along as a bare number.
			this.showSuccessToast(this.bulkPartialMessage(action, processed, skipped));
		},
		bulkDoneMessage(action: 'archive' | 'delete' | 'move', count: number): string
		{
			const key = action === 'delete'
				? 'NOTE_DOCUMENT_LIST_BULK_DONE_DELETE'
				: action === 'move'
					? 'NOTE_DOCUMENT_LIST_BULK_DONE_MOVE'
					: 'NOTE_DOCUMENT_LIST_BULK_DONE_ARCHIVE';

			return Loc.getMessagePlural(key, count, { '#COUNT#': count });
		},
		bulkPartialMessage(action: 'archive' | 'delete' | 'move', done: number, skipped: number): string
		{
			const key = action === 'delete'
				? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_DELETE'
				: action === 'move'
					? 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_MOVE'
					: 'NOTE_DOCUMENT_LIST_BULK_PARTIAL_ARCHIVE';

			return Loc.getMessagePlural(key, done, { '#DONE#': done, '#SKIPPED#': skipped });
		},
		showBulkError(error: mixed): void
		{
			const code = String(error?.code || '');
			if (code === 'NOTE_BULK_LIMIT_EXCEEDED')
			{
				this.showErrorToast(this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT'));

				return;
			}
			if (code === 'NOTE_INVALID_TARGET')
			{
				this.showErrorToast(this.locMessage('NOTE_WORKSPACE_BULK_INVALID_TARGET'));

				return;
			}

			this.showErrorToast(error?.message || this.locMessage('NOTE_DOCUMENT_LIST_BULK_ERROR'));
		},
		openBulkConfirm({ title, okText, danger, bodyText, withNested, offerNested, countKey, initialCount, resolveCount }): Promise<?Object>
		{
			// Show the "with nested" toggle only when the backend reports live children among the
			// selection (offerNested); otherwise the default withNested is returned untouched (E).
			const hasToggle = withNested !== undefined && withNested !== null && offerNested === true;
			const hasCount = typeof countKey === 'string' && typeof initialCount === 'number';

			return new Promise((resolve) => {
				let isResolved = false;
				let currentWithNested = Boolean(withNested);
				let countRequestId = 0;
				let okButton = null;

				const finish = (value) => {
					if (isResolved)
					{
						return;
					}
					isResolved = true;
					resolve(value);
				};

				const formatCount = (count) => (Loc.getMessagePlural(countKey, count, { '#COUNT#': count }) || '');

				const textNode = Tag.render`<div class="note-workspace-bulk-confirm-text"></div>`;
				textNode.textContent = hasCount ? formatCount(initialCount) : '';

				// The volume and the explanation are two lines, not one slot for either.
				let bodyNode = null;
				if (Type.isStringFilled(bodyText))
				{
					bodyNode = Tag.render`<div class="note-workspace-bulk-confirm-text --body"></div>`;
					bodyNode.textContent = bodyText;
				}

				const limitNode = Tag.render`<div class="note-workspace-bulk-confirm-limit"></div>`;
				limitNode.style.display = 'none';
				limitNode.textContent = this.locMessage('NOTE_DOCUMENT_LIST_BULK_LIMIT');

				let toggleInput = null;
				let toggleNode = null;
				if (hasToggle)
				{
					toggleInput = document.createElement('input');
					toggleInput.type = 'checkbox';
					toggleInput.className = 'ui-checkbox__input';
					toggleInput.checked = currentWithNested;
					const boxSpan = Tag.render`
						<span class="ui-checkbox__box" aria-hidden="true">
							<span class="ui-checkbox__icon"><span class="ui-icon-set --check-m"></span></span>
						</span>
					`;
					const textSpan = Tag.render`<span class="ui-checkbox__label-text"></span>`;
					textSpan.textContent = this.locMessage('NOTE_WORKSPACE_BULK_NESTED_TOGGLE');
					toggleNode = Tag.render`<label class="ui-checkbox --size-md note-workspace-bulk-confirm-toggle"></label>`;
					if (currentWithNested)
					{
						toggleNode.classList.add('--checked');
					}
					toggleNode.append(toggleInput, boxSpan, textSpan);
					// Hidden until the on-open probe confirms nested actually expands the selection —
					// avoids a toggle that appears then vanishes for an already-complete subtree.
					toggleNode.style.display = 'none';
				}

				const content = Tag.render`
					<div class="note-workspace-bulk-confirm-content">
						${textNode}
						${bodyNode}
						${toggleNode}
						${limitNode}
					</div>
				`;

				const refreshCount = ({ immediate = false } = {}) => {
					if (!hasCount || !resolveCount)
					{
						return;
					}

					const requestId = ++countRequestId;
					let settled = false;
					let loaderTimer = null;
					// On open with the toggle already on (archive) the recount is a guaranteed server
					// round-trip, so block the button immediately — no available→loading→available flicker.
					// On toggle changes, delay the waiting state: local and cached branches settle
					// synchronously and shouldn't flash a spinner.
					if (immediate)
					{
						okButton?.setWaiting(true);
					}
					else
					{
						loaderTimer = setTimeout(() => {
							if (settled || requestId !== countRequestId)
							{
								return;
							}
							okButton?.setWaiting(true);
						}, 120);
					}

					resolveCount(currentWithNested).then((resolution) => {
						settled = true;
						if (loaderTimer)
						{
							clearTimeout(loaderTimer);
						}
						if (requestId !== countRequestId)
						{
							return;
						}

						okButton?.setWaiting(false);
						const limitExceeded = resolution?.limitExceeded === true;
						limitNode.style.display = limitExceeded ? '' : 'none';
						textNode.style.display = limitExceeded ? 'none' : '';
						textNode.textContent = formatCount(Number(resolution?.affectedCount) || 0);
						okButton?.setDisabled(limitExceeded);
					}).catch(() => {
						settled = true;
						if (loaderTimer)
						{
							clearTimeout(loaderTimer);
						}
						if (requestId !== countRequestId)
						{
							return;
						}
						okButton?.setWaiting(false);
					});
				};

				if (toggleInput)
				{
					toggleInput.addEventListener('change', () => {
						currentWithNested = toggleInput.checked;
						toggleNode.classList.toggle('--checked', currentWithNested);
						refreshCount();
					});
				}

				// All bulk confirms mirror the single-delete dialog: prominent Cancel first (FILLED),
				// understated action second (PLAIN) — regardless of the danger flag (C).
				okButton = new Button({
					text: String(okText || ''),
					dataset: { testid: 'note-dialog-confirm' },
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					useAirDesign: true,
					onclick: () => {
						finish({ withNested: currentWithNested });
						dialog.hide();
					},
				});

				const cancelButton = new Button({
					text: this.locMessage('NOTE_WORKSPACE_BULK_CANCEL'),
					dataset: { testid: 'note-dialog-cancel' },
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					onclick: () => {
						finish(null);
						dialog.hide();
					},
				});

				const dialog = new Dialog({
					title: String(title || ''),
					content,
					hasOverlay: true,
					overlay: true,
					width: 420,
					centerButtons: [cancelButton, okButton],
					events: {
						onHide: () => {
							finish(null);
						},
					},
				});

				NoteThemeContext.themeDialog(dialog, content);
				dialog.show();

				// A selection that contains parents needs one server dry-run to know whether "with
				// nested" would pull in anything beyond the explicit picks. Open with the button
				// spinning and the toggle hidden; reveal it only if the subtree truly extends past the
				// selection. This decides visibility from real data before the popup is interactive, so
				// the toggle never appears-then-vanishes and never sits there doing nothing.
				if (hasToggle && resolveCount)
				{
					const probeId = ++countRequestId;
					okButton?.setWaiting(true);
					resolveCount(true).then((resolution) => {
						if (probeId !== countRequestId)
						{
							return;
						}
						okButton?.setWaiting(false);
						const limitExceeded = resolution?.limitExceeded === true;
						const expanded = Number(resolution?.affectedCount) || 0;
						// Show the toggle only when nested reaches past the explicit selection.
						toggleNode.style.display = expanded > initialCount ? '' : 'none';
						// Archive defaults the toggle on, so reflect the real expanded volume at once;
						// delete keeps the roots-only count until the user opts in.
						if (currentWithNested)
						{
							limitNode.style.display = limitExceeded ? '' : 'none';
							textNode.style.display = limitExceeded ? 'none' : '';
							textNode.textContent = formatCount(expanded);
							okButton?.setDisabled(limitExceeded);
						}
					}).catch(() => {
						if (probeId !== countRequestId)
						{
							return;
						}
						okButton?.setWaiting(false);
						// Fall back to showing the toggle so the control stays available on error.
						toggleNode.style.display = '';
					});
				}
			});
		},
		showSuccessToast(text: string): void
		{
			if (!Type.isStringFilled(text))
			{
				return;
			}

			notify({ content: text, position: 'top-right' });
		},
		locMessage(id: string): string
		{
			return Loc.getMessage(id) || '';
		},
	},
	// language=Vue
	template: `
		<div class="note-workspace-page" data-testid="note-workspace-page">
			<teleport to="#note-page-header-slot">
				<div class="note-page-document-header">
					<div class="note-page-document-titles">
						<div class="note-page-breadcrumb">
							<span v-if="showBreadcrumbRoot" class="note-page-breadcrumb-root">{{ breadcrumbRoot }}</span>
							<template v-if="title">
								<BIcon
									v-if="showBreadcrumbRoot"
									class="note-page-breadcrumb-separator"
									name="chevron-right-s"
									:size="24"
								/>
								<span class="note-page-breadcrumb-current"><span
									v-if="collectionEmoji"
									class="note-workspace-page__crumb-emoji"
									aria-hidden="true"
								>{{ collectionEmoji }}</span>{{ title }}</span>
							</template>
						</div>
					</div>
					<div class="note-page-document-header-right">
						<div class="note-page-document-actions">
							<template v-if="isMobile">
								<button
									v-if="showAboutDone"
									type="button"
									class="ui-btn --air ui-btn-md --style-filled ui-btn-no-caps"
									:class="{ 'ui-btn-disabled': isAboutDoneBlocked }"
									:aria-disabled="isAboutDoneBlocked ? 'true' : null"
									:title="isAboutDoneBlocked ? aboutSaveBlockedReason : null"
									:aria-label="aboutDoneAriaLabel"
									data-testid="note-workspace-description-done-btn"
									@click="onAboutDone"
								>
									{{ messages.descriptionDone }}
								</button>
								<button
									v-if="showCreateButton"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.createDocument"
									:aria-label="messages.createDocument"
									data-testid="note-collection-create-document"
									@click="onCreateDocument"
								>
									<div class="ui-icon-set --plus-l"></div>
								</button>
								<button
									v-if="hasMobileMenu"
									ref="moreButton"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.more"
									:aria-label="messages.more"
									data-testid="note-collection-more"
									aria-haspopup="menu"
									:aria-expanded="moreMenuOpen ? 'true' : 'false'"
									@click="openMoreMenu"
								>
									<div class="ui-icon-set --more-l"></div>
								</button>
							</template>
							<template v-else>
								<div
									v-if="showAboutDone"
									class="note-workspace-about-sync"
									:class="{ 'note-workspace-about-sync--saving': aboutSaving }"
									aria-hidden="true"
									data-testid="note-workspace-description-sync-badge"
								>
									<span class="note-workspace-about-sync__dot"></span>
								</div>
								<button
									v-if="showAboutDone"
									type="button"
									class="ui-btn --air ui-btn-md --style-filled ui-btn-no-caps"
									:class="{ 'ui-btn-disabled': isAboutDoneBlocked }"
									:aria-disabled="isAboutDoneBlocked ? 'true' : null"
									:title="isAboutDoneBlocked ? aboutSaveBlockedReason : null"
									:aria-label="aboutDoneAriaLabel"
									data-testid="note-workspace-description-done-btn"
									@click="onAboutDone"
								>
									{{ messages.descriptionDone }}
								</button>
								<button
									v-if="showCreateButton"
									type="button"
									class="ui-btn --air ui-btn-md --style-filled ui-btn-no-caps --with-left-icon"
									data-testid="note-collection-create-document"
									@click="onCreateDocument"
								>
									<div class="ui-icon-set --plus-30"></div>
									{{ messages.createDocument }}
								</button>
								<button
									v-if="showCopyLink"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.copyLink"
									:aria-label="messages.copyLink"
									data-testid="note-collection-copy-link"
									@click="onCopyLink"
								>
									<div class="ui-icon-set --o-link"></div>
								</button>
								<button
									v-if="hasMenu"
									ref="moreButton"
									type="button"
									class="note-page-document-action-icon"
									:title="messages.more"
									:aria-label="messages.more"
									data-testid="note-collection-more"
									aria-haspopup="menu"
									:aria-expanded="moreMenuOpen ? 'true' : 'false'"
									@click="openMoreMenu"
								>
									<div class="ui-icon-set --more-l"></div>
								</button>
							</template>
						</div>
					</div>
				</div>
			</teleport>

			<div class="note-workspace-page__body">
			<!-- The deletion frames how the whole page is read, so it stands above the name, not as a
			     caption under it. It only tells, the same way the warning above a document in the bin
			     does: what may be done about the base lives in the more menu. -->
			<div v-if="isTrashed" class="note-workspace-page__trash-notice" role="status">
				<BIcon
					class="note-workspace-page__trash-notice-icon"
					:name="Outline.EXCLAMATION_CIRCLE"
					:size="16"
					aria-hidden="true"
				/>
				<span class="note-workspace-page__trash-notice-text">{{ trashNoticeText }}</span>
			</div>
			<div class="note-workspace-page__title-row">
				<EmojiSlot
					v-if="collection"
					:key="collectionId"
					kind="collection"
					:emoji="collectionEmoji"
					:editable="canChangeCollectionEmoji"
					@change="onCollectionEmojiChange"
				/>
				<input
					v-if="isRenamingTitle"
					ref="titleInput"
					class="note-workspace-page__title-input"
					type="text"
					v-model="titleDraft"
					@keydown.enter="onTitleEnter($event)"
					@keydown.escape="onTitleEscape"
					@blur="onTitleBlur"
				/>
				<!-- The controls sit inside the heading to ride its baseline, so its accessible name is
				     pinned to the title alone: computed from the content it would read out the label of every
				     button after it. The buttons keep their own names and stay reachable. -->
				<h2 v-else class="note-workspace-page__title" :aria-label="title">{{ titleParts.head }}<span
					class="note-workspace-page__title-tail"
				>{{ titleParts.last }}<span
					v-if="canRenameCollection || showFavoriteToggle || showSubscribeToggle"
					class="note-workspace-page__title-actions"
				><button
					v-if="canRenameCollection"
					type="button"
					class="note-workspace-page__title-edit"
					:aria-label="messages.renameCollection"
					@click="onStartRenameTitle"
				><span class="ui-icon-set --edit-m" aria-hidden="true"></span></button><button
					v-if="showFavoriteToggle"
					type="button"
					class="note-workspace-page__favorite"
					:class="{ '--on': isFavorite }"
					:title="isFavorite ? messages.favoriteOff : messages.favoriteOn"
					:aria-label="isFavorite ? messages.favoriteOff : messages.favoriteOn"
					:aria-pressed="isFavorite ? 'true' : 'false'"
					:disabled="isTogglingFavorite"
					@click="onToggleFavorite"
				><BIcon :name="isFavorite ? Solid.FAVORITE : Outline.FAVORITE" :size="20" class="note-workspace-page__favorite-icon" /></button><button
					v-if="showSubscribeToggle"
					type="button"
					class="note-workspace-page__subscribe"
					:class="{ '--on': isSubscribed }"
					:title="isSubscribed ? messages.subscribed : messages.subscribe"
					:aria-label="isSubscribed ? messages.subscribed : messages.subscribe"
					:aria-pressed="isSubscribed ? 'true' : 'false'"
					:disabled="isTogglingSubscription"
					@click="onToggleSubscription"
				><BIcon :name="isSubscribed ? Solid.NOTIFICATION : Outline.NOTIFICATION" :size="20" class="note-workspace-page__subscribe-icon" /></button></span></span></h2>
			</div>

			<!-- Renders the point the bulk actions panel follows: in place of the tab row at rest, pinned
			     over the page header once the list is scrolled. Must stand right before the tab row. -->
			<AirBulkActionsPanel
				v-if="showBulkActions"
				section="active"
				:selected-count="selectedCount"
				:all-selected="allSelectedShown"
				:is-mobile="isMobile"
				@action="onBulkAction"
				@select-all="onSelectAll"
				@clear="onBulkClear"
			/>
			<div
				ref="tabs"
				class="note-workspace-page__tabs"
				:class="{ 'note-workspace-page__tabs--covered': bulkPanelShown }"
				role="tablist"
				:aria-label="messages.tabsLabel"
				@keydown="onTabsKeydown"
			>
				<button
					v-for="tab in visibleTabs"
					:key="tab.id"
					type="button"
					:id="'${TAB_ID_PREFIX}' + tab.id"
					class="note-workspace-page__tab"
					:data-testid="tab.testId"
					:class="{ 'note-workspace-page__tab--active': activeTab === tab.id }"
					role="tab"
					aria-controls="${TAB_PANEL_ID}"
					:aria-selected="activeTab === tab.id"
					:tabindex="activeTab === tab.id ? 0 : -1"
					@click="setTab(tab.id)"
				>
					{{ tab.label }}
				</button>
			</div>

			<div
				id="${TAB_PANEL_ID}"
				class="note-workspace-page__tabpanel"
				role="tabpanel"
				:aria-labelledby="activeTabId"
			>
			<template v-if="isAboutTab">
				<!-- A visitor keeps the tab whatever the answer is: the description is what the link is
				     opened for, and a base without one says so on the tab itself. -->
				<PublicAboutPanel
					v-if="isPublicMode"
					:content="publicDescriptionContent"
					:settled="publicDescriptionSettled"
					:failed="publicDescriptionFailed"
					:router-base="routerBase"
					@open-internal-link="onOpenInternalLink"
				/>
				<AboutPanel
					v-else
					ref="about"
					:main-document-id="mainDocumentId"
					:has-description="hasDescription"
					:can-manage="canManagePermissions"
					@state-change="onAboutStateChange"
					@open-internal-link="onOpenInternalLink"
				/>
				<DocumentSection
					v-if="showAboutDocuments"
					ref="aboutDocumentsSection"
					tabindex="-1"
					:label="messages.documentsSection"
					:heading-level="3"
					:loading="loading"
					test-id="note-workspace-about-documents"
					@toggle="onAboutDocumentsToggle"
				>
					<div
						v-if="showListError"
						class="note-workspace-page__empty"
						role="status"
						aria-live="off"
						data-testid="note-workspace-about-documents-error"
					>
						<p class="note-workspace-page__empty-text note-workspace-page__empty-text--error">
							{{ messages.listLoadError }}
						</p>
						<button
							type="button"
							class="ui-btn --air ui-btn-md --style-tinted ui-btn-no-caps"
							data-testid="note-workspace-about-documents-retry"
							@click="onRetryList"
						>
							{{ messages.listRetry }}
						</button>
					</div>
					<DocumentList
						v-else
						ref="documentList"
						data-testid="note-workspace-about-documents-list"
						v-bind="documentListBindings"
					/>
				</DocumentSection>
			</template>
			<template v-else>
				<NoteWorkspaceEmptyStateComponent v-if="showEmpty" :text="messages.emptyText" />
				<DocumentList v-else-if="!hasError" ref="documentList" v-bind="documentListBindings" />
			</template>
			</div>
			</div>

		</div>
	`,
};

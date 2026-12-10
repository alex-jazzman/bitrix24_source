import { ajax, Loc, Text, Type } from 'main.core';
import { AjaxControllerClient, NETWORK_ERROR_CODE, NoteRequestError } from 'note.client';
import { nextTick, reactive, watch } from 'ui.vue3';
import { hasSubscriptionSurface, SUBSCRIPTION_SCOPE_DOCUMENT } from 'note.ui.document-history';
import { notifyError, notifyWithAction } from 'note.ui.notify';

import { createSidebarActions } from '../application/create-sidebar-actions';
import { CollectionDndService } from '../application/dnd/collection-dnd-service';
import { DocumentDndService } from '../application/dnd/document-dnd-service';
import { FavoriteDndService } from '../application/dnd/favorite-dnd-service';
import { FileDropService } from '../application/dnd/file-drop-service';
import { KeyboardMoveService } from '../application/keyboard-move-service';
import { SidebarRouteSyncService } from '../application/route/sidebar-route-sync-service';
import { createTreeScreenMemory } from '../application/route/tree-screen-memory';
import { TreeExpansionService } from '../application/tree-expansion-service';
import { LastActionService } from '../application/undo/last-action-service';
import { isUndoable } from '../application/undo/undo-plan';
import { CollectionUseCases } from '../application/use-cases/collection-use-cases';
import { DocumentMoveUseCase } from '../application/use-cases/document-move-use-case';
import { DocumentUseCases } from '../application/use-cases/document-use-cases';
import { MoveOperationRegistry } from '../application/use-cases/move-operation-registry';
import { createSidebarStore } from '../domain/sidebar-store';
import { FAVORITES_MODE_FAVORITES } from '../domain/sidebar-store/shared/constants';
import { buildSidebarMessages } from './messages';
import { createSidebarRootState } from './create-sidebar-root-state';
import { DialogService } from '../services/dialog-service';
import {
	closeMoveDocumentDialog,
	openMoveDocumentDialog,
	openMoveDocumentsDialog,
} from '../services/move-document-dialog-service';
import { createRowActionNotify } from '../services/row-action-notify';
import { createRowSheetPort } from '../services/row-sheet-port';
import { SidebarApi } from '../services/sidebar-api';
import { ROW_HEIGHT } from '../utils/branch-geometry';
import { BranchWindow } from '../utils/branch-window';
import { isNarrowViewport } from '../utils/viewport';

const AUTO_EXPAND_DELAY_MS = 500;
const SIDEBAR_DEFAULT_WIDTH = 280;
const SIDEBAR_MIN_WIDTH = 280;
const SIDEBAR_MAX_WIDTH = 540;
// A row of the tree on the mobile layout, 44 pt to be hit by a finger.
const MOBILE_ROW_HEIGHT = 44;
// Longer than the growth of a branch (ExpandTransition): a row is never left unrevealed by a lost transition end.
const REVEAL_GROWTH_WAIT_MS = 1000;
// Longer than a smooth scroll of the browser: a box whose `scrollend` never comes is not held as scrolling.
const REVEAL_SCROLL_MS = 1000;
const revealsInFlight: WeakMap<HTMLElement, number> = new WeakMap();

function createDragState()
{
	return reactive({
		docItem: null,
		docTarget: null,
		collectionItem: null,
		collectionTarget: null,
		// [P3] Order of the favorites block: its own pair, so a row of the block is never a target of
		// the document or knowledge base drag and the other way round.
		favoriteItem: null,
		favoriteTarget: null,
		// External OS-driven file drag (no local startDrag) has its own target shape { collectionId, parentId }.
		fileDragItem: false,
		fileDropTarget: null,
	});
}

function normalizeSidebarMinWidth(minWidth: mixed): number
{
	const numericMin = Number(minWidth);
	if (!Number.isFinite(numericMin))
	{
		return SIDEBAR_MIN_WIDTH;
	}

	return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, Math.ceil(numericMin)));
}

function normalizeSidebarWidth(width: mixed, minWidth: number = SIDEBAR_MIN_WIDTH): number
{
	const normalizedMin = normalizeSidebarMinWidth(minWidth);
	const normalizedWidth = Number(width);
	if (!Number.isFinite(normalizedWidth))
	{
		return Math.max(normalizedMin, SIDEBAR_DEFAULT_WIDTH);
	}

	return Math.max(normalizedMin, Math.min(SIDEBAR_MAX_WIDTH, Math.trunc(normalizedWidth)));
}

function normalizeSidebarCollapsed(collapsed: mixed): boolean
{
	return Boolean(collapsed);
}

// A saved block state, as it travels: the server answers with a boolean, the option itself holds 'Y'/'N',
// and a panel drawn before either arrives has its blocks open.
// `fallback` is the section default when nothing was saved: it differs per section.
function normalizeSidebarSection(expanded: mixed, fallback: boolean = true): boolean
{
	if (expanded === undefined || expanded === null)
	{
		return fallback;
	}

	return expanded !== false && expanded !== 'N';
}

/**
 * The blocks the panel opens with. The phone shows one block and does not read the state the web saved:
 * the favorites when there is anything in them, the bases otherwise.
 */
export function resolveInitialSections({
	isMobile = false,
	sidebarOptions = null,
	initialFavorites = null,
	favoritesCount = 0,
}: Object = {}): { favorites: boolean, collections: boolean }
{
	if (isMobile)
	{
		const hasFavorites = Number(favoritesCount) > 0
			|| (Type.isArray(initialFavorites?.items) && initialFavorites.items.length > 0)
		;

		return { favorites: hasFavorites, collections: !hasFavorites };
	}

	const options = Type.isPlainObject(sidebarOptions) ? sidebarOptions : {};

	return {
		favorites: normalizeSidebarSection(options.favoritesOpen, false),
		collections: normalizeSidebarSection(options.collectionsOpen),
	};
}

function createUiState(
	sidebarWidth: number = SIDEBAR_DEFAULT_WIDTH,
	sidebarCollapsed: boolean = false,
	isMobile: boolean = false,
	notificationsEnabled: boolean = false,
	sharedTreeEnabled: boolean = false,
	collectionsSectionExpanded: boolean = true,
	treeBranchesRenameEnabled: boolean = false,
): Object
{
	return reactive({
		expandedCollections: {},
		collectionsSectionExpanded: normalizeSidebarSection(collectionsSectionExpanded),
		// Backend-owned: without it the "Shared with me" section never reads the server.
		sharedTreeEnabled: Boolean(sharedTreeEnabled),
		sidebarMinWidth: SIDEBAR_MIN_WIDTH,
		sidebarWidth: normalizeSidebarWidth(sidebarWidth, SIDEBAR_MIN_WIDTH),
		sidebarCollapsed: normalizeSidebarCollapsed(sidebarCollapsed),
		isMobile: Boolean(isMobile),
		// Bootstrap-level UI feature flag used by document and workspace notification affordances.
		notificationsEnabled: Boolean(notificationsEnabled),
		// Remembered branches, Shift-toggle and rename in the row; off, the tree behaves as before the feature.
		treeBranchesRenameEnabled: Boolean(treeBranchesRenameEnabled),
		// Set while a batch of remembered branches is laid in: they appear at once, without a motion each.
		motionSuspended: false,
		renamingDocId: null,
		renamingRowKey: null,
		renamingCollectionId: null,
		// Whether the BitrixGPT rail panel is expanded. Owned by the shell, never by the
		// panel: the panel is mounted once and only its geometry collapses.
		aiChatOpen: false,
	});
}

function applyExpandedCollectionsFromContext(uiState: Object, context: mixed): void
{
	const expandedCollectionsState = uiState.expandedCollections;

	const expandedCollections = Type.isPlainObject(context?.expandedCollections)
		? context.expandedCollections
		: {}
	;
	for (const [rawCollectionId, rawIsExpanded] of Object.entries(expandedCollections))
	{
		const collectionId = Number(rawCollectionId);
		if (!Number.isInteger(collectionId) || collectionId <= 0 || !rawIsExpanded)
		{
			continue;
		}

		expandedCollectionsState[collectionId] = true;
	}

	if (Object.keys(expandedCollectionsState).length > 0)
	{
		return;
	}

	if (Boolean(context?.document?.isArchived))
	{
		return;
	}

	const fallbackCollectionId = Number(
		context?.selectedCollectionId
		?? context?.collectionId
		?? context?.document?.collectionId
		?? 0,
	);
	if (Number.isInteger(fallbackCollectionId) && fallbackCollectionId > 0)
	{
		expandedCollectionsState[fallbackCollectionId] = true;
	}
}

// The one allowed toast call of the module: always top-right. Only failures reach it - a gesture that
// worked is reported by the control that was pressed, not by a balloon.
function createNotifier(): (content: string) => void
{
	return (content) => {
		if (!Type.isStringFilled(content))
		{
			return;
		}

		notifyError({ content, position: 'top-right' });
	};
}

// A failed read of the tree on the phone: one message on screen offers to make again every read that failed
// while it is there. On a wide layout the tree stays silent, as before. The failure that opens the message
// picks its text: a lost connection says so, anything else reads as a generic failure.
export function createLoadErrorNotifier({
	isMobile,
	content,
	genericContent,
	show = notifyWithAction,
}: {
	isMobile: () => boolean,
	content: string,
	genericContent: string,
	show?: (params: Object) => mixed,
}): (message: string, retry: () => Promise<unknown>, error?: unknown) => void
{
	let pending = null;

	return (message, retry, error) => {
		if (!isMobile())
		{
			return;
		}

		if (pending)
		{
			pending.push(retry);

			return;
		}

		// Each message owns its batch: a message closed late must not drop the batch of the next one.
		const batch = [retry];
		const release = () => {
			if (pending === batch)
			{
				pending = null;
			}
		};
		pending = batch;
		const isNetworkError = NoteRequestError.fromRejection(error).codes.includes(NETWORK_ERROR_CODE);
		show({
			content: isNetworkError ? content : genericContent,
			action: 'retry',
			error: true,
			onAction: () => {
				release();
				batch.splice(0).forEach((repeat) => {
					void repeat();
				});
			},
			onClose: () => {
				release();
				batch.length = 0;
			},
		});
	};
}

// A refused action of an article row on the phone: the reason goes into a toast. The server's own text when it
// sent one, the connection phrase of the tree for a lost request, a generic failure otherwise. The wide layout
// keeps its silent store error.
export function createRowFailureNotifier({
	isMobile,
	networkContent,
	genericContent,
	show = notifyError,
}: {
	isMobile: () => boolean,
	networkContent: string,
	genericContent: string,
	show?: (params: Object) => mixed,
}): (error: unknown) => void
{
	return (error) => {
		if (!isMobile())
		{
			return;
		}

		const reason = NoteRequestError.fromRejection(error);
		let content = genericContent;
		if (reason.codes.includes(NETWORK_ERROR_CODE))
		{
			content = networkContent;
		}
		else if (reason.response !== null && !reason.isRequestFailure && Type.isStringFilled(reason.message))
		{
			content = Text.encode(reason.message);
		}

		if (Type.isStringFilled(content))
		{
			show({ content, position: 'top-right' });
		}
	};
}

function scrollerOf(node: HTMLElement): HTMLElement | null
{
	let current = node.parentElement;
	while (current)
	{
		const overflow = getComputedStyle(current).overflowY;
		if ((overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay')
			&& current.scrollHeight > current.clientHeight)
		{
			return current;
		}

		current = current.parentElement;
	}

	return null;
}

// The panel is scrolled by hand rather than by `scrollIntoView`: the browser moves the starting
// point of the keyboard walk to the element that method scrolls to, and the first Tab of the page
// then lands in the middle of the tree instead of on the link that skips the panel.
async function scrollSelectedDocIntoView(docId: mixed, collectionId: ?number = null): Promise<void>
{
	const normalizedId = Number(collectionId ?? docId);
	if (!Number.isInteger(normalizedId) || normalizedId <= 0)
	{
		return;
	}

	await nextTick();
	const node = document.querySelector(collectionId
		? `.collection-row[data-collection-id="${normalizedId}"]`
		: `[data-doc-id="${normalizedId}"]`);
	const scroller = node ? scrollerOf(node) : null;
	if (!scroller)
	{
		return;
	}

	const row = node.getBoundingClientRect();
	const view = scroller.getBoundingClientRect();
	const centered = scroller.scrollTop + (row.top - view.top)
		- (collectionId ? 0 : (view.height - row.height) / 2);

	scroller.scrollTo({ top: Math.max(0, centered), behavior: 'smooth' });
	revealsInFlight.set(scroller, performance.now() + REVEAL_SCROLL_MS);
	scroller.addEventListener('scrollend', () => revealsInFlight.delete(scroller), { once: true });
}

// Writing scrollTop stops a smooth scroll where it is: while a reveal is on its way, a shift of the row is
// followed by aiming the reveal again.
function isRevealInFlight(scroller: HTMLElement): boolean
{
	return (revealsInFlight.get(scroller) ?? 0) > performance.now();
}

// The top of the row in the content of the box, which the panel scrolling meanwhile does not move.
function contentTopOf(scroller: HTMLElement, node: Element): number
{
	return node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

function isInSight(scroller: HTMLElement, node: Element): boolean
{
	const row = node.getBoundingClientRect();
	const view = scroller.getBoundingClientRect();

	return row.bottom > view.top && row.top < view.bottom;
}

// The branches a path opens grow into place, and until they have the panel is not as tall as the row needs: the
// row is brought into sight once nothing in the tree is growing.
async function revealRowAfterGrowth(docId: number, collectionId: ?number = null): Promise<void>
{
	await nextTick();
	const deadline = performance.now() + REVEAL_GROWTH_WAIT_MS;
	while (document.querySelector('.is-expand-animating') && performance.now() < deadline)
	{
		// eslint-disable-next-line no-await-in-loop
		await new Promise((resolve) => {
			requestAnimationFrame(resolve);
		});
	}

	await scrollSelectedDocIntoView(docId, collectionId);
}

// A batch of branches laid in above the selected row pushes it down by their height: the panel is scrolled by
// as much, so the row stays where the reader sees it. A page of a list read above the row (the row opened by
// a link stands pinned after the first page) is the same, but only for a row in sight or on its way there.
async function keepSelectedRowInPlace(
	selectedDocId: mixed,
	apply: () => Promise<void>,
	{ onlyInSight = false }: { onlyInSight?: boolean } = {},
): Promise<void>
{
	const id = Number(selectedDocId);
	const node = Number.isInteger(id) && id > 0
		? document.querySelector(`.collection-tree [data-doc-id="${id}"]`)
		: null
	;
	const scroller = node ? scrollerOf(node) : null;
	const top = scroller ? contentTopOf(scroller, node) : 0;
	const kept = scroller !== null && (!onlyInSight || isInSight(scroller, node) || isRevealInFlight(scroller));

	await apply();

	if (!kept || !node.isConnected)
	{
		return;
	}

	await nextTick();
	const shift = contentTopOf(scroller, node) - top;
	if (shift === 0)
	{
		return;
	}

	if (isRevealInFlight(scroller))
	{
		void scrollSelectedDocIntoView(id);

		return;
	}

	scroller.scrollTop += shift;
}

function createHydrateFromInitialContext(
	store: Object,
	uiState: Object,
	treeExpansion: TreeExpansionService | null,
): (context: mixed) => boolean
{
	return (context) => {
		const isHydrated = store.actions.hydrateFromInitialContext(context);
		if (!isHydrated)
		{
			return false;
		}

		applyExpandedCollectionsFromContext(uiState, context);
		if (treeExpansion !== null && !context?.document?.isArchived)
		{
			const expandedDocs = Type.isPlainObject(context.expandedDocs) ? context.expandedDocs : {};
			treeExpansion.rememberPath(
				context.selectedCollectionId ?? context.collectionId ?? context.document?.collectionId,
				Object.keys(expandedDocs).filter((id) => expandedDocs[id]),
			);
		}

		return true;
	};
}

function createHydrateInitialCollections(store: Object): (payload: mixed) => boolean
{
	return (payload) => store.actions.hydrateInitialCollections(payload);
}

function createHydrationApi(store: Object, uiState: Object, treeExpansion: TreeExpansionService | null): Object
{
	return {
		hydrateFromInitialContext: createHydrateFromInitialContext(store, uiState, treeExpansion),
		hydrateInitialCollections: createHydrateInitialCollections(store),
	};
}

// The panel of the mobile layout is a drawer, and a drawer that opens collapsed shows nothing. So the
// layout switch expands it and remembers what the desktop had, to give it back when the window widens
// again. Only through setSidebarCollapsed: saveSidebarState would write "expanded" into CUserOptions
// and there would be no desktop preference left to return to. Mirrors the server-side decision of
// note.editor/class.php, where a stored collapsed=Y is ignored on a mobile entry.
export function createMobileLayoutSetter(sidebarUiState: Object, setSidebarCollapsed: (boolean) => boolean): Function
{
	const uiState = sidebarUiState;
	let collapsedBeforeMobileLayout = null;
	if (uiState.isMobile)
	{
		collapsedBeforeMobileLayout = uiState.sidebarCollapsed;
		setSidebarCollapsed(false);
	}

	return (isMobileLayout: boolean): boolean => {
		const nextIsMobile = Boolean(isMobileLayout);
		if (nextIsMobile === Boolean(uiState.isMobile))
		{
			return nextIsMobile;
		}

		uiState.isMobile = nextIsMobile;

		if (nextIsMobile)
		{
			collapsedBeforeMobileLayout = uiState.sidebarCollapsed;
			setSidebarCollapsed(false);
		}
		else if (collapsedBeforeMobileLayout !== null)
		{
			setSidebarCollapsed(collapsedBeforeMobileLayout);
			collapsedBeforeMobileLayout = null;
		}

		return nextIsMobile;
	};
}

// The store switches the mode of the block and knows nothing of the drag state, so the drag of a nested
// row that leaves with the mode is dropped here.
export function watchBoundedDragMode(store: Object, documentDndService: DocumentDndService): Function
{
	return watch(
		() => store.state.favoritesMode.value,
		(mode) => {
			if (mode !== FAVORITES_MODE_FAVORITES)
			{
				documentDndService.resetBoundedDrag();
			}
		},
	);
}

// `isFavoritesSectionExpanded` is asked of the store rather than kept here: that flag lives there, because
// the rail of the collapsed panel opens the block its entry leads to. Everything the option holds is
// written on every save - CUserOptions replaces the whole value, so a save carrying only what changed
// would take the rest of the panel's state with it.
// `persistState` is how the public circuit keeps the same panel state without the portal settings: a
// visitor has no account to write CUserOptions against, so the application root hands in a writer
// backed by browser storage. Absent - the combat circuit - the state goes to CUserOptions exactly as
// before. Whichever writer takes it, the record is always whole.
function createSidebarPersistenceHandlers(
	uiState: Object,
	isFavoritesSectionExpanded: () => boolean,
	persistState: Function | null = null,
): Object
{
	const sidebarUiState = uiState;
	let pendingWrite = 0;
	// Sections a narrow window folded by itself. The record goes on saying they are open until the reader
	// presses the section: a desktop state is not the window's to change.
	const keptOpen = { favorites: false, collections: false };
	// One gesture can change two of these at once: the entry of the collapsed rail expands the panel AND
	// opens the block it leads to. Written as two requests, each carrying the whole option, they raced -
	// whichever landed last decided, and the block came back closed. So the state is written once, after
	// the gesture that changed it is over, and what it writes is the state as it then stands.
	const flushWrite = () => {
		pendingWrite = 0;

		const state = {
			width: sidebarUiState.sidebarWidth,
			collapsed: sidebarUiState.sidebarCollapsed,
			favoritesOpen: isFavoritesSectionExpanded() || keptOpen.favorites,
			collectionsOpen: Boolean(sidebarUiState.collectionsSectionExpanded) || keptOpen.collections,
		};

		if (Type.isFunction(persistState))
		{
			persistState(state);

			return;
		}

		void ajax.runAction('main.userOption.saveOptions', {
			json: {
				newValues: [
					{
						c: 'note',
						n: 'sidebar',
						v: {
							width: state.width,
							collapsed: state.collapsed ? 'Y' : 'N',
							favoritesOpen: state.favoritesOpen ? 'Y' : 'N',
							collectionsOpen: state.collectionsOpen ? 'Y' : 'N',
						},
					},
				],
			},
		}).catch(() => {
			// Keep UI state even if persistence fails.
		});
	};
	const saveSidebarState = ({
		width = sidebarUiState.sidebarWidth,
		collapsed = sidebarUiState.sidebarCollapsed,
	} = {}) => {
		sidebarUiState.sidebarWidth = normalizeSidebarWidth(width, sidebarUiState.sidebarMinWidth);
		sidebarUiState.sidebarCollapsed = normalizeSidebarCollapsed(collapsed);

		// The phone opens its blocks by a rule of its own (resolveInitialSections), so what it shows is not
		// the web's to keep.
		if (pendingWrite !== 0 || sidebarUiState.isMobile)
		{
			return;
		}

		pendingWrite = setTimeout(flushWrite, 0);
	};

	const setSidebarWidth = (width) => {
		sidebarUiState.sidebarWidth = normalizeSidebarWidth(width, sidebarUiState.sidebarMinWidth);
	};

	const saveSidebarWidth = (width) => {
		const normalizedWidth = normalizeSidebarWidth(width, sidebarUiState.sidebarMinWidth);
		sidebarUiState.sidebarWidth = normalizedWidth;
		saveSidebarState({
			width: normalizedWidth,
			collapsed: sidebarUiState.sidebarCollapsed,
		});
	};

	const setSidebarMinWidth = (minWidth) => {
		const normalizedMin = normalizeSidebarMinWidth(minWidth);
		if (normalizedMin === sidebarUiState.sidebarMinWidth)
		{
			return;
		}

		sidebarUiState.sidebarMinWidth = normalizedMin;
		if (sidebarUiState.sidebarWidth < normalizedMin)
		{
			sidebarUiState.sidebarWidth = normalizedMin;
		}
	};

	const setSidebarCollapsed = (collapsed) => {
		sidebarUiState.sidebarCollapsed = normalizeSidebarCollapsed(collapsed);

		return sidebarUiState.sidebarCollapsed;
	};

	const toggleSidebarCollapsed = () => {
		sidebarUiState.sidebarCollapsed = !sidebarUiState.sidebarCollapsed;

		return sidebarUiState.sidebarCollapsed;
	};

	const setSidebarMobile = createMobileLayoutSetter(sidebarUiState, setSidebarCollapsed);

	// Not persisted, unlike its neighbours: the panel always starts collapsed on a fresh page.
	const setAiChatOpen = (open) => {
		sidebarUiState.aiChatOpen = Boolean(open);

		return sidebarUiState.aiChatOpen;
	};

	const keepSectionSaved = (section: string): void => {
		if (Object.hasOwn(keptOpen, section))
		{
			keptOpen[section] = true;
		}
	};

	const releaseSectionSaved = (section: string): void => {
		if (Object.hasOwn(keptOpen, section))
		{
			keptOpen[section] = false;
		}
	};

	return {
		saveSidebarState,
		keepSectionSaved,
		releaseSectionSaved,
		setSidebarWidth,
		saveSidebarWidth,
		setSidebarMinWidth,
		setSidebarCollapsed,
		toggleSidebarCollapsed,
		setSidebarMobile,
		setAiChatOpen,
	};
}

function createStoreProxy(store: Object): Object
{
	return {
		// The tree is re-read by the owner of the transition - the application root - after the
		// public link password is confirmed: until then the mount data carry no names and no titles, so
		// the skeleton has nothing to unfold. No new store action appears, only a published one.
		loadCollections: () => store.actions.loadCollections(false),
		ensureChildrenLoaded: (collectionId, parentId) => store.actions.ensureChildrenLoaded(collectionId, parentId),
		findCollection: (collectionId) => store.queries.findCollection(collectionId),
		findLoadedDocument: (collectionId, docId) => store.queries.findLoadedDocument(collectionId, docId),
		findLoadedDocumentAnywhere: (docId) => store.queries.findLoadedDocumentAnywhere(docId),
		getAncestorsForDocument: (docId) => store.queries.getAncestorsForDocument(docId),
		hasNextChildren: (collectionId, parentId) => store.queries.hasNextChildren(collectionId, parentId),
		loadMoreChildren: (collectionId, parentId) => store.actions.loadDocuments(collectionId, parentId, true),
		// Shared counterparts: a document reached through a document-level grant has no collection
		// branch to read, its children live in the accessible-tree namespace.
		ensureSharedChildrenLoaded: (collectionId, parentId) => store.actions.prefetchSharedChildren({
			collectionId,
			id: parentId,
		}),
		loadMoreSharedChildren: (collectionId, parentId) => store.actions.loadMoreSharedChildren({
			collectionId,
			id: parentId,
		}),
		isDocumentLoaded: (docId) => store.queries.isDocumentLoadedAnywhere(docId),
		setSharedView: (active) => store.actions.setSharedView(active),
		setArchiveView: (active) => store.actions.setArchiveView(active),
		setRecycleBinView: (active) => store.actions.setRecycleBinView(active),
		insertCollectionLocal: (collection) => store.actions.insertCollectionLocal(collection),
		updateCollectionLocal: (collectionId, patch) => store.actions.updateCollectionLocal(Number(collectionId), patch),
		removeArchivedCollectionLocal: (collectionId) => store.actions.removeCollectionLocal(Number(collectionId)),
		isCollectionSelected: (collectionId) => (
			Number(store.state.selectedCollectionId.value) === Number(collectionId)
		),
		clearCollectionSelection: () => store.actions.clearSelection(),
		// The page of a knowledge base re-reads the block when the server turns a subscription
		// down for an object that is not in the list any more.
		reloadFavorites: () => store.actions.reloadFavorites(),
		// Star of the knowledge base page: one implementation of the gesture for every star.
		toggleFavorite: (target, hint) => store.actions.toggleFavorite(target, hint),
	};
}

// The "..." of the rows and the "Move article" window. Both stay out of the public circuit, as the
// manage gestures always have; the layout of the page does not matter. `navigationState` is the registry
// of the layers of the page: the back press of the mobile application closes the window before the drawer.
function createMoveActions({
	publicMode,
	api,
	store,
	moveUseCase,
	moveOperations,
	navigationState,
	messages,
	moveDocumentDialog,
	rowSheet,
	lastActionService,
}: Object): Object
{
	return {
		isRowMenuEnabled: () => !publicMode,
		// The native sheets of the application and the record of the last action for "Undo".
		rowSheet,
		lastAction: {
			begin: (type, doc) => lastActionService.begin(type, doc),
			undo: (token) => lastActionService.undo(token),
			clear: (token) => lastActionService.clear(token),
			current: () => lastActionService.current(),
		},
		openMoveDocumentDialog: async (
			doc,
			{ route = null, opener = null, focusAfterMove = null, recorder = null } = {},
		) => {
			if (publicMode)
			{
				return false;
			}

			return moveDocumentDialog.open({
				doc,
				api,
				store,
				moveUseCase,
				route,
				layers: navigationState,
				messages,
				opener,
				focusAfterMove,
				...(recorder === null ? {} : { recorder }),
			});
		},
		// "Move articles" of the page of a base: the same window for many articles, moved by `onSubmit`.
		openMoveDocumentsDialog: async (options = {}) => {
			if (publicMode)
			{
				return false;
			}

			return moveDocumentDialog.openMany({
				...options,
				api,
				store,
				operations: moveOperations,
				layers: navigationState,
				messages,
			});
		},
		getDocumentPath: (documentId) => api.getDocumentPath(documentId),
		isOwnMoveOperation: (operationId, initiatorUserId) => moveOperations.isOwn(operationId, initiatorUserId),
	};
}

function createSidebarState(
	store: Object,
	uiState: Object,
	dragState: Object,
	routeSyncService: Object,
	branchWindow: BranchWindow | null,
): Object
{
	return createSidebarRootState({
		store,
		uiState,
		dragState,
		getRouteDocumentId: () => routeSyncService.getRouteDocumentId(),
		branchWindow,
	});
}

// The branches a row of the tree hangs in, from its own up to the root of its base.
function branchPathOf(store: Object, docId: number): string[]
{
	const keys = [];
	let doc = store.queries.findLoadedDocumentAnywhere(docId);
	for (let depth = 0; doc && depth < 64; depth++)
	{
		const collectionId = Number(doc.collectionId);
		const parentId = Number(doc.parentId) > 0 ? Number(doc.parentId) : null;
		keys.push(`${collectionId}:${parentId === null ? 'root' : parentId}`);
		doc = parentId === null ? null : store.queries.findLoadedDocument(collectionId, parentId);
	}

	return keys;
}

function createBranchWindow(store: Object, uiState: Object, dragState: Object): BranchWindow
{
	const isExpanded = (docId) => store.state.expandedDocs[docId] === true;

	return new BranchWindow({
		areas: {
			collection: {
				source: {
					children: store.queries.getChildren,
					isExpanded,
					isLoading: store.queries.isLoadingChildren,
					hasNext: store.queries.hasNextChildren,
				},
				rows: () => (store.state.collections.value ?? []).map((collection) => ({
					docId: null,
					collectionId: Number(collection.id),
					parentId: null,
					open: Boolean(uiState.expandedCollections[Number(collection.id)]),
				})),
				selectedDocId: () => Number(store.state.selectedDocId.value) || null,
			},
			// The panel does not hold this tree in place, so neither does the window.
			shared: {
				source: {
					children: store.queries.getSharedChildren,
					isExpanded,
					isLoading: store.queries.isSharedChildrenLoading,
					hasNext: store.queries.hasNextSharedChildren,
				},
				rows: () => (store.state.sharedRootDocs.value ?? []).map((doc) => ({
					docId: Number(doc.id),
					collectionId: Number(doc.collectionId),
					parentId: Number(doc.id),
					open: isExpanded(Number(doc.id)),
				})),
				selectedDocId: () => null,
			},
		},
		pathOf: (docId) => branchPathOf(store, docId),
		pinnedDocIds: () => [store.state.selectedDocId.value, uiState.renamingDocId],
		isDragging: () => Boolean(dragState.docItem || dragState.collectionItem),
		rowHeight: () => (uiState.isMobile ? MOBILE_ROW_HEIGHT : ROW_HEIGHT),
	});
}

function createSidebarRuntime({
	router,
	emitAction,
	getRouteDocumentContext,
	reloadRouteDocumentContext,
	routeNames,
	api,
	dialog,
	dragState,
	uiState,
	store,
	messages,
	onFail,
	initialFavorites,
	hasSubscriptions,
	persistSidebarState,
	treeExpansion,
	branchWindow,
	stopBranchRelayout,
	publicMode,
	navigationState,
	moveOperations,
	moveDocumentDialog,
	rowSheet,
}: Object): Object
{
	const isDragging = () => Boolean(dragState.docItem || dragState.collectionItem);
	const hydrationApi = createHydrationApi(store, uiState, treeExpansion);
	// A row clicked in the tree is already in frame: scrolling it to the centre would only jerk the
	// panel away from where the pointer is. Only navigation coming from outside the tree - a direct
	// link, initial context, search, favourites, a link inside a document - has to reveal the row, and only
	// once the section and the branches it opens have grown: measured earlier, the box is a few pixels tall.
	let skipNextSelectionScroll = false;
	watch(
		() => store.state.selectedDocId.value,
		(newId) => {
			if (skipNextSelectionScroll)
			{
				skipNextSelectionScroll = false;

				return;
			}

			void revealRowAfterGrowth(newId);
		},
		{ flush: 'post' },
	);
	// Prune expandedCollections for ids no longer present (NONE→VIEW must enter collapsed).
	watch(
		() => store.state.collections.value.map((c) => Number(c?.id)),
		(currentIds) => {
			const presentIds = new Set(currentIds.filter((id) => Number.isInteger(id) && id > 0));
			for (const key of Object.keys(uiState.expandedCollections))
			{
				if (!presentIds.has(Number(key)))
				{
					delete uiState.expandedCollections[key];
				}
			}
		},
	);
	const routeSyncService = new SidebarRouteSyncService({
		store,
		router,
		uiState,
		messages,
		emitAction,
		getRouteDocumentContext,
		routeNames,
		publicMode,
		hydrateFromInitialContext: hydrationApi.hydrateFromInitialContext,
		rememberPath: (collectionId, documentIds) => treeExpansion?.rememberPath(collectionId, documentIds),
		api,
		revealRow: revealRowAfterGrowth,
		// Late-bound: the actions are built below, and a section is opened only by a pass of a route.
		openSection: (section) => (
			section === 'shared' ? actions.toggleSharedSection() : actions.toggleCollectionsSection()
		),
	});
	// Routers of the unit tests are bare addresses, without guards.
	const treeScreenMemory = Type.isFunction(router?.beforeEach)
		? createTreeScreenMemory({
			router,
			routeNames,
			getScroller: () => document.querySelector('.sidebar-content'),
			relayout: () => branchWindow?.layout(),
		})
		: null;
	const persistenceHandlers = createSidebarPersistenceHandlers(
		uiState,
		() => store.state.favoritesSectionExpanded.value,
		persistSidebarState,
	);
	const collectionUseCases = new CollectionUseCases({
		api,
		dialog,
		store,
		uiState,
		messages,
		onFail,
		emitAction,
		isDragging,
		router,
		routeNames,
		getRouteDocumentContext,
		saveSidebarState: persistenceHandlers.saveSidebarState,
		treeExpansion,
	});
	// Late-bound: the service of the last action is built on the use cases that read the nested articles with it.
	let lastActionService = null;
	const prepareChildren = async (doc, withNested, recorder) => lastActionService?.prepareChildren(
		doc,
		withNested,
		recorder,
	) ?? null;
	const notifyRowFailure = createRowFailureNotifier({
		isMobile: () => Boolean(uiState.isMobile),
		networkContent: String(Loc.getMessage('NOTE_SIDEBAR_LOAD_FAILED') ?? ''),
		genericContent: String(messages.errorGeneric ?? ''),
	});
	const documentUseCases = new DocumentUseCases({
		api,
		dialog,
		store,
		uiState,
		messages,
		onFail: (error) => {
			onFail(error);
			notifyRowFailure(error);
		},
		router,
		routeNames,
		isDragging,
		getRouteDocumentContext,
		reloadRouteDocumentContext,
		treeExpansion,
		layers: navigationState,
		prepareChildren,
		renameChannel: uiState.treeBranchesRenameEnabled && !publicMode && typeof BroadcastChannel === 'function'
			? new BroadcastChannel('note.tree')
			: null,
	});
	const collectionDndService = new CollectionDndService({
		dragState,
		store,
		api,
		onFail,
	});
	// One move of an article for the drag, the keys and the window, with the ids the store knows as its own.
	const moveUseCase = new DocumentMoveUseCase({
		api,
		store,
		uiState,
		operations: moveOperations,
		prepareChildren,
	});
	const rowActionNotify = createRowActionNotify({
		undo: (token) => lastActionService.undo(token),
		clear: (token) => lastActionService.clear(token),
		isUndoable: (action) => isUndoable(action, store.queries),
	});
	lastActionService = new LastActionService({
		api,
		store,
		documentUseCases,
		moveUseCase,
		notifyError: createNotifier(),
		onCommit: (action) => rowActionNotify.show(action),
	});
	const documentDndService = new DocumentDndService({
		dragState,
		store,
		api,
		onFail,
		uiState,
		autoExpandDelayMs: AUTO_EXPAND_DELAY_MS,
		moveUseCase,
	});
	watchBoundedDragMode(store, documentDndService);
	const favoriteDndService = new FavoriteDndService({
		dragState,
		store,
	});
	const keyboardMoveService = new KeyboardMoveService({
		store,
		documentDndService,
		collectionDndService,
	});
	const fileDropService = new FileDropService({
		dragState,
		store,
		documentUseCases,
		onFail,
		messages,
	});
	const actions = createSidebarActions({
		collectionUseCases,
		documentUseCases,
		collectionDndService,
		documentDndService,
		favoriteDndService,
		keyboardMoveService,
		fileDropService,
		messages,
		router,
		routeNames,
		isMobileLayout: () => Boolean(uiState.isMobile),
		setSidebarWidth: persistenceHandlers.setSidebarWidth,
		saveSidebarWidth: persistenceHandlers.saveSidebarWidth,
		setSidebarMinWidth: persistenceHandlers.setSidebarMinWidth,
		setSidebarCollapsed: persistenceHandlers.setSidebarCollapsed,
		toggleSidebarCollapsed: persistenceHandlers.toggleSidebarCollapsed,
		saveSidebarState: persistenceHandlers.saveSidebarState,
		keepSectionSaved: persistenceHandlers.keepSectionSaved,
		releaseSectionSaved: persistenceHandlers.releaseSectionSaved,
		setAiChatOpen: persistenceHandlers.setAiChatOpen,
		suppressSelectionScrollOnce: () => {
			skipNextSelectionScroll = true;
		},
		keepSelectedRowInSight: (apply) => keepSelectedRowInPlace(
			store.state.selectedDocId.value,
			apply,
			{ onlyInSight: true },
		),
		rememberTreeRow: (doc, origin) => treeScreenMemory?.rememberRow({
			section: origin,
			path: [
				...store.queries.getAncestorChain(Number(doc?.id)).ancestors.map((ancestor) => Number(ancestor.id)),
				Number(doc?.id),
			],
		}),
		recordSharedOpen: (open) => treeExpansion?.recordSharedOpen(open),
		moveActions: createMoveActions({
			publicMode,
			api,
			store,
			moveUseCase,
			moveOperations,
			navigationState,
			messages,
			moveDocumentDialog,
			rowSheet,
			lastActionService,
		}),
		// Favorites and shared flags live in the store, the tree of bases in uiState.
		sectionsOpen: () => ({
			favorites: store.state.favoritesSectionExpanded.value === true,
			shared: store.state.sharedSectionExpanded.value === true,
			collections: uiState.collectionsSectionExpanded === true,
		}),
		favoriteActions: {
			toggleFavorite: (target, hint) => store.actions.toggleFavorite(target, hint),
			loadFavoritesPage: () => store.actions.loadFavoritesPage(),
			reloadFavorites: () => store.actions.reloadFavorites(),
			retryFavorites: () => store.actions.retryFavorites(),
			setFavoritesMode: (mode) => store.actions.setFavoritesMode(mode),
			loadSubscriptionsPage: () => store.actions.loadSubscriptionsPage(),
			// Both of these are how the block is opened and closed, so both are where the state is
			// remembered - by the same route the width and the collapsed panel take.
			setFavoritesSectionExpanded: (expanded) => {
				// The mode switch forces the block open on every press, and most of those presses find it
				// open already: only a state that changed is worth a write.
				const wasExpanded = store.state.favoritesSectionExpanded.value;
				store.actions.setFavoritesSectionExpanded(expanded);
				if (store.state.favoritesSectionExpanded.value !== wasExpanded)
				{
					persistenceHandlers.saveSidebarState();
				}
			},
			toggleFavoritesSection: () => {
				store.actions.toggleFavoritesSection();
				persistenceHandlers.saveSidebarState();
			},
			toggleFavoriteExpanded: (item) => store.actions.toggleFavoriteExpanded(item),
			retryFavoriteBranch: (item) => store.actions.retryFavoriteBranch(item),
			refreshFavoriteCoverage: (params) => store.actions.refreshFavoriteCoverage(params),
			toggleFavoriteNotify: (target) => store.actions.toggleFavoriteNotify(target),
			setFavoriteNotify: (target, mode) => store.actions.setFavoriteNotify(target, mode),
			clearFavoriteNotify: (target) => store.actions.clearFavoriteNotify(target),
		},
	});
	const state = createSidebarState(store, uiState, dragState, routeSyncService, branchWindow);
	const storeProxy = createStoreProxy(store);

	// Whether the user follows anything (DTO-02). Travels with the first page and for the same reason:
	// with nothing starred it is what keeps the section - and the notifications mode - on screen.
	store.actions.hydrateHasSubscriptions(hasSubscriptions);

	// The block is painted with the rest of the sidebar, and hiding an empty one needs a
	// confirmed empty page - so its first page is there from the start: taken from the page when the
	// server rendered it in, read up front otherwise.
	if (!store.actions.hydrateFavorites(initialFavorites))
	{
		void store.actions.loadFavoritesPage();
	}

	return {
		state,
		actions,
		store: storeProxy,
		messages,
		// The remembered branches are asked for at once and not waited for: the document opens in the time it
		// always did, and the branches come after it.
		bootstrap: async (options = {}) => {
			void treeExpansion?.restore();

			return routeSyncService.bootstrap(options);
		},
		syncFromRouteContext: async (withCollectionFallback = false, options = {}) => (
			routeSyncService.syncFromRouteContext(withCollectionFallback, options)
		),
		// Driven by the application root, which owns the layout predicate; the panel itself never
		// decides it is mobile.
		setSidebarMobile: persistenceHandlers.setSidebarMobile,
		revealCollection: async (id) => {
			while (!store.queries.findCollection(id) && store.state.collectionsHasNextPage.value)
			{
				const before = store.state.collections.value.length;
				// eslint-disable-next-line no-await-in-loop
				await store.actions.loadCollections(true, { throughId: id });
				if (store.state.collections.value.length === before)
				{
					break;
				}
			}
			const collection = store.queries.findCollection(id);
			if (!collection)
			{
				return;
			}

			if (!uiState.collectionsSectionExpanded)
			{
				collectionUseCases.toggleCollectionsSection();
			}

			await store.actions.selectCollection(id);
			if (!collectionUseCases.isCollectionExpanded(id))
			{
				await collectionUseCases.toggleCollectionExpanded(collection);
			}
			await revealRowAfterGrowth(0, id);
		},
		hydrateInitialCollections: hydrationApi.hydrateInitialCollections,
		hydrateFromInitialContext: hydrationApi.hydrateFromInitialContext,
		...storeProxy,
		destroy: () => {
			stopBranchRelayout();
			routeSyncService.destroy();
			treeScreenMemory?.dispose();
			// The use cases hold global EventEmitter subscriptions, which outlive the mount unless they
			// are taken down here.
			documentUseCases.destroy();
			collectionUseCases.destroy();
			moveDocumentDialog.close();
			// The message of the last action goes with the mount, and its record with it.
			rowActionNotify.destroy();
			const last = lastActionService.current();
			if (last !== null)
			{
				lastActionService.clear(last.token);
			}

			store.destroy();
		},
	};
}

export function createSidebarFeature({
	router,
	emitAction = () => {},
	getRouteDocumentContext = () => null,
	reloadRouteDocumentContext = null,
	routeNames = { home: 'home', document: 'document', search: 'search', shared: 'shared', archive: 'archive', recyclebin: 'recyclebin' },
	sidebarOptions = null,
	isMobile = false,
	notificationsEnabled = false,
	sharedTreeEnabled = false,
	treeBranchesRenameEnabled = false,
	initialFavorites = null,
	hasSubscriptions = false,
	favoritesCount = 0,
	favoritesCountCap = 0,
	subscriptionsCount = 0,
	subscriptionsCountCap = 0,
	// "Shared with me": new top-level rows, and the rows of the section - null when the page has no count.
	sharedUnreadCount = 0,
	sharedUnreadCountCap = 0,
	sharedCount = null,
	sharedCountCap = 0,
	// Public circuit only: a writer of the panel state backed by browser storage instead of
	// CUserOptions (see createSidebarPersistenceHandlers).
	persistSidebarState = null,
	publicMode = false,
	// The record of the open branches (TreeExpansionRecord), given only with the feature on.
	treeExpansionRecord = null,
	// The registry of the layers of the page (NoteNavigationState of note.app); none outside the app.
	navigationState = null,
	// The window of "Move article"; replaced only where it cannot be shown, as in the unit tests.
	moveDocumentDialog = {
		open: openMoveDocumentDialog,
		openMany: openMoveDocumentsDialog,
		close: closeMoveDocumentDialog,
	},
	// The way to the native sheets of the application; replaced only in the unit tests.
	rowSheetPort = null,
}: Object): Object
{
	const api = new SidebarApi(new AjaxControllerClient(), { publicMode });
	const rowSheet = rowSheetPort ?? createRowSheetPort();
	const dialog = new DialogService({ sheetPort: rowSheet });
	const dragState = createDragState();
	const initialSidebarWidth = normalizeSidebarWidth(
		Type.isPlainObject(sidebarOptions) ? sidebarOptions.width : SIDEBAR_DEFAULT_WIDTH,
	);
	const initialSidebarCollapsed = normalizeSidebarCollapsed(
		Type.isPlainObject(sidebarOptions) ? sidebarOptions.collapsed : false,
	);
	// The two blocks the panel remembers. "Shared with me" is not among them on purpose: it is closed by
	// default and reads its tree only when opened, so remembering it open would mean a request on every
	// load of the page.
	const initialSections = resolveInitialSections({ isMobile, sidebarOptions, initialFavorites, favoritesCount });
	const uiState = createUiState(
		initialSidebarWidth,
		initialSidebarCollapsed,
		Boolean(isMobile),
		Boolean(notificationsEnabled),
		Boolean(sharedTreeEnabled),
		initialSections.collections,
		Boolean(treeBranchesRenameEnabled),
	);
	const messages = buildSidebarMessages();
	// Late-bound: the service reads and writes the store built next.
	let treeExpansion = null;
	// The moves this page asked for: the store skips their pushes, the drag and the window issue them.
	const moveOperations = new MoveOperationRegistry();
	const store = createSidebarStore(api, {
		messages,
		notify: createNotifier(),
		// The favorites counters are shown only in the mode switch.
		isModeSwitchEnabled: () => hasSubscriptionSurface(
			SUBSCRIPTION_SCOPE_DOCUMENT,
			Boolean(uiState.notificationsEnabled),
		),
		publicMode,
		loadOpenBranches: treeBranchesRenameEnabled && treeExpansionRecord !== null
			? (collectionId, parentId) => treeExpansion.ensureOpenBranches(collectionId, parentId)
			: null,
		moveOperations,
		onLoadError: createLoadErrorNotifier({
			isMobile: () => Boolean(uiState.isMobile),
			content: String(Loc.getMessage('NOTE_SIDEBAR_LOAD_FAILED') ?? ''),
			genericContent: String(messages.errorGeneric ?? ''),
		}),
	});
	// With the feature off every row is mounted, as before it.
	const branchWindow = treeBranchesRenameEnabled ? createBranchWindow(store, uiState, dragState) : null;
	// The rows change height with the layout: the window decides again once they are drawn at the new one.
	const stopBranchRelayout = branchWindow
		? watch(
			() => Boolean(uiState.isMobile),
			() => requestAnimationFrame(() => branchWindow.layout()),
		)
		: () => {};

	if (treeBranchesRenameEnabled && treeExpansionRecord !== null)
	{
		treeExpansion = new TreeExpansionService({
			api,
			store,
			uiState,
			record: treeExpansionRecord,
			keepSelectedRowInPlace: (apply) => keepSelectedRowInPlace(store.state.selectedDocId.value, apply),
			isNarrow: isNarrowViewport,
			layoutWindow: () => branchWindow.layout(),
		});
	}
	// Straight onto the state the block is drawn from, before anything renders: the block belongs to the
	// store (the rail reaches it from outside the component), so this is where its saved state lands.
	store.actions.setFavoritesSectionExpanded(initialSections.favorites);
	// Counters are seeded from the payload so they show before any list is read.
	store.actions.setFavoritesCount(favoritesCount, favoritesCountCap);
	store.actions.setSubscriptionsCount(subscriptionsCount, subscriptionsCountCap);
	store.actions.setSharedUnreadCount(sharedUnreadCount, sharedUnreadCountCap);
	store.actions.setSharedCount(sharedCount, sharedCountCap);
	const onFail = (error) => {
		// A move blocked because it would escalate subtree access gets its own "needs moderator"
		// message; everything else falls back to the server text or a generic error.
		if (error?.code === 'NOTE_MOVE_ACCESS_ESCALATION')
		{
			store.actions.setError(messages.moveAccessEscalation);

			return;
		}
		store.actions.setError(error?.message || messages.errorGeneric);
	};

	return createSidebarRuntime({
		router,
		emitAction,
		getRouteDocumentContext,
		reloadRouteDocumentContext,
		routeNames,
		api,
		dialog,
		dragState,
		uiState,
		store,
		messages,
		onFail,
		initialFavorites,
		hasSubscriptions: Boolean(hasSubscriptions),
		persistSidebarState,
		treeExpansion,
		branchWindow,
		stopBranchRelayout,
		publicMode: Boolean(publicMode),
		navigationState,
		moveOperations,
		moveDocumentDialog,
		rowSheet,
	});
}

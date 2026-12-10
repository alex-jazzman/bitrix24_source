import { indentStepFor, TreeNode } from './tree-node';
import { CollectionRowMenu } from './collection-row-menu';
import { SidebarSearchRow } from './sidebar-search-row';
import { SidebarRail } from './sidebar-rail';
import { SidebarFooter } from './sidebar-footer';
import { SidebarLoader } from './sidebar-loader';
import { ExpandTransition } from './expand-transition';
import { FavoritesSection } from './favorites-section';
import { ScrollArea } from './scroll-area';
import { markDragPicture } from '../utils/drag-picture';
import { markSectionMotion } from '../utils/drop-motion';
import { focusFirstOnScreen, isRowGone, restoreRowFocus, rowFallbacks, watchFocusMoves } from '../utils/row-focus';
import { queueMove } from '../utils/move-queue';
import { documentMoveAnnouncement } from '../utils/move-announcement';
import { resolveDragScrollArea } from '../utils/drag-scroll-area';
import { shareSectionRoom } from '../utils/section-shares';
import { requestTemplates } from '../services/templates-request';
import { measureTitleCut, writeTitleCut } from '../utils/title-copy';
import { Dom, Event, Loc, Type } from 'main.core';
import { markRaw } from 'ui.vue3';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { LiveAnnouncer } from 'ui.a11y';
import { NoteAnalytics } from 'note.analytics';
import { ActionMenuButton, ActionMenuService } from 'note.ui.action-menu';
import { Tooltip } from 'ui.system.tooltip';
import type { Collection } from '../type';
import { KeyboardMove } from '../application/keyboard-move-service';
import { hasSubscriptionSurface, SUBSCRIPTION_SCOPE_DOCUMENT } from 'note.ui.document-history';

function announcement(code: string, doc: Object): string
{
	return String(Loc.getMessage(code, { '#TITLE#': String(doc?.title ?? '') }) || '');
}

// A knowledge base has neighbours above and below it and nothing else, so the pair of keys the tree
// uses to nest a row has nothing to nest here.
const COLLECTION_MOVE_BY_KEY = Object.freeze({
	ArrowUp: KeyboardMove.UP,
	ArrowDown: KeyboardMove.DOWN,
});
const COLLECTION_MOVE_SHORTCUTS = 'Control+Shift+ArrowUp Control+Shift+ArrowDown';

// How long the scrollbar stays visible after scrolling stops when there is no pointer.
const SCROLLBAR_FLASH_MS = 900;

// The share of a section no other section may take from it, in rows. Five is what makes a list read as
// a list: below that the section is a hint that something is there rather than a way to get to it.
const SECTION_FLOOR_ROWS = 5;
const SECTION_ROW_HEIGHT = 32;

// The height transition of a section plus slack, so the panel is unmarked after the motion and not in
// the middle of it. Held here rather than read back from the stylesheet: the value the sections move
// over is one and the same, and a share published while unmarked lands in one step.
const SECTION_SHARE_MS = 320;

// A phone takes a tap for hover, and a screen without hover has nothing to rest the pointer on.
function isTouchLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile') || window.matchMedia('(hover: none)').matches;
}

// The room a box keeps above and below whatever it holds.
function blockPadding(element: HTMLElement): number
{
	const style = getComputedStyle(element);

	return (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
}

// The strip a list area keeps clear at its right edge for its bar - the classic bar itself, or the lane of an
// overlay one - read off a hidden area of the same kind.
function measureAreaGutter(root: HTMLElement): number
{
	const probe = document.createElement('div');
	probe.className = 'tree-scroll';
	probe.setAttribute('aria-hidden', 'true');
	probe.style.cssText = 'position: absolute; visibility: hidden; width: 100px; height: 1px; pointer-events: none;';
	root.append(probe);
	const lane = Number.parseFloat(getComputedStyle(probe).getPropertyValue('--note-scroll-lane')) || 0;
	const gutter = probe.offsetWidth - probe.clientWidth + lane;
	probe.remove();

	return Math.max(0, gutter);
}

export const SidebarRootComponent = {
	name: 'SidebarRootComponent',
	components: {
		TreeNode,
		CollectionRowMenu,
		SidebarSearchRow,
		SidebarRail,
		SidebarFooter,
		SidebarLoader,
		BIcon,
		ExpandTransition,
		FavoritesSection,
		ScrollArea,
		ActionMenuButton,
	},
	// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
	compilerOptions: {
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	props: {
		state: { type: Object, required: true },
		actions: { type: Object, required: true },
		messages: { type: Object, required: true },
		themeActions: { type: Object, default: null },
	},
	// Hidden in the public circuit: the pinned "Archive"/"Recycle bin" rows and the fallback "Shared with me"
	// row. Both are drawn without asking the permissions dictionary, which has no key for them.
	inject: {
		isPublicMode: { default: false },
		// A function default is a factory in Vue: it returns the no-op itself.
		openNoteSearch: { default: () => () => {} },
		// The base of the addresses of the circuit the shell runs in; the combat one by
		// default, so nothing changes where no base is provided.
		noteRouterBase: { default: '/note/' },
		// The flag of article templates, provided by the application once.
		templatesEnabled: { default: false },
	},
	// Tree rows live in TreeNode children. A child re-render - a row appearing, a star toggling
	// and with it the room its title has to leave - never reaches this component's updated()
	// hook, so the measure pass has to be reachable from down there.
	provide(): Object
	{
		return {
			noteScheduleTreeMetrics: () => {
				this.scheduleTreeMetrics();
				this.scheduleSectionShares();
			},
			// Synchronous on purpose: what opens and closes the sections of the panel is the transition, and
			// the shares this publishes are what it moves them by. They have to stand at their destination
			// in the frame the motion starts, not one frame later.
			noteRefreshSectionFloors: (hint) => {
				if (this.$el instanceof HTMLElement)
				{
					this.refreshSectionFloors(this.$el, hint);
				}
			},
			// Whether the panel of sections is itself being drawn for the first time - the rail giving way
			// to it. A section appearing along with the panel has no motion of its own to play: what the
			// user asked for is the panel, and it is already on its way.
			noteSectionsAppearing: () => this.sectionsAppearing,
			// The rows of documents keep a column of their own for the emoji in the mobile layout.
			noteIsMobileLayout: () => Boolean(this.state.isMobile),
			// A batch of remembered branches is laid in at once: no branch of it plays its own motion, and the
			// panel is measured once when the batch is in (see the watcher below).
			noteMotionSuspended: () => this.state?.motionSuspended === true,
			noteMotionHeld: () => this.isMotionHeld(),
			noteIndentStep: () => indentStepFor(this.state?.isMobile === true),
			// The rows of the tree screen carry no "+" and no star: only their "..." stays.
			noteIsMobile: () => this.state?.isMobile === true,
			noteBranchWindow: this.state?.branchWindow ?? null,
			noteRename: this.state?.treeBranchesRenameEnabled === true
				? {
					rowKey: () => this.state.renamingRowKey ?? null,
					start: (doc, rowKey) => this.startRenameDocument(doc, rowKey),
					save: (doc, title) => this.actions.confirmRenameDocument(
						doc.id,
						title,
						doc.collectionId,
						this.rowRenameOptions(doc),
					),
					cancel: () => this.actions.cancelRenameDocument(),
					label: Loc.getMessage('NOTE_SIDEBAR_RENAME_LABEL') ?? '',
				}
				: null,
			// The "..." of the rows of every section: one menu open at a time across the panel, the items
			// of manage handed to the actions of the sidebar with the document of the row.
			// The rows of the mobile layout: the native sheet of the application and the record for "Undo".
			noteRowSheet: {
				isMobile: () => this.state?.isMobile === true,
				port: this.actions.rowSheet ?? null,
				lastAction: this.actions.lastAction ?? null,
			},
			noteRowMenu: {
				isEnabled: () => this.actions.isRowMenuEnabled?.() === true,
				service: this.rowMenuService,
				// `opener` is the "..." the item was taken from: the focus comes back to it, or to what is
				// next to the row when the row is gone. `recorder` keeps the action for "Undo" (mobile layout).
				handlers: {
					openMove: (doc, { opener = null, recorder = null } = {}) => this.openMoveDialogFromRow(
						doc,
						opener,
						recorder,
					),
					archive: (doc, { opener = null, recorder = null } = {}) => this.removeRow(
						() => this.actions.archiveDocument(doc, { recorder }),
						opener,
						announcement('NOTE_SIDEBAR_ARCHIVE_DONE_ARIA', doc),
					),
					remove: (doc, { opener = null, recorder = null } = {}) => this.removeRow(
						() => this.actions.deleteDocument(doc, { recorder }),
						opener,
						announcement('NOTE_SIDEBAR_DELETE_DONE_ARIA', doc),
					),
					// The same scenarios the page of the base runs, with its confirmations.
					archiveCollection: (collection, { opener = null } = {}) => this.removeRow(
						() => this.actions.archiveCollection(collection),
						opener,
						announcement('NOTE_SIDEBAR_COLLECTION_ARCHIVE_DONE_ARIA', { title: collection.name }),
					),
					removeCollection: (collection, { opener = null } = {}) => this.removeRow(
						() => this.actions.deleteCollection(collection),
						opener,
						announcement('NOTE_SIDEBAR_COLLECTION_DELETE_DONE_ARIA', { title: collection.name }),
					),
				},
			},
		};
	},
	data()
	{
		return {
			isSidebarResizing: false,
			sidebarResizeStartX: 0,
			sidebarResizeStartWidth: 0,
			sidebarResizeX: 0,
			sidebarResizeRaf: 0,
			hoveredRow: null,
			renameCollectionCancelled: false,
			dragAutoScrollRaf: 0,
			dragAutoScrollSpeed: 0,
			dragLastClientX: 0,
			dragLastClientY: 0,
			dragOverCaptureHandler: null,
			dragScrollDuringDrag: null,
			dispatchingSyntheticDragOver: false,
			sidebarScrollRaf: 0,
			treeMetricsRaf: 0,
			treeMetricsAll: false,
			treeMetricsRows: markRaw(new Set()),
			sectionSharesRaf: 0,
			sectionSharesDragging: false,
			// Set for the one render in which the rail gives way to the sections (see the watcher below).
			sectionsAppearing: false,
			sidebarResizeObserver: null,
			// The tree of the mobile layout is hidden away from its screen and in the search mode, and shown again.
			treeAreaObserver: null,
			treeAreaShown: false,
			treeAreaLayoutRaf: 0,
			// The mobile layout sizes a section by what it holds: a change of that is a share to publish anew.
			sectionAreaObserver: null,
			sectionAreas: markRaw(new Set()),
			// Only the area under the pointer shows its scrollbar thumb.
			pointerScrollArea: null,
			pointerScrollHandler: null,
			pointerScrollLeaveHandler: null,
			scrollFlashHandler: null,
			scrollFlashTimers: markRaw(new Map()),
			sharedSentinelObserver: null,
			observedSharedSentinel: null,
			sharedSentinelVisible: false,
			sharedPumpRunning: false,
			treeScrollLeft: markRaw(new WeakMap()),
			// One ref function per base, kept: see TreeNode.registerBranch.
			rootBranchRefs: markRaw(new Map()),
			rowMenuService: markRaw(new ActionMenuService({ compact: true })),
			// The base whose "..." holds its menu open: the row keeps its hover look meanwhile.
			openCollectionMenuId: null,
			// The "..." of the header of "Shared with me" holds its menu open: the header keeps its hover look.
			sharedMenuOpen: false,
			// Lists folding away: the line of a collapsed empty section waits for its list to go.
			sharedListLeaving: false,
			collectionsListLeaving: false,
		};
	},
	// Before the rows mount: they are registered with the window on the way in, and look for their scroller there.
	created(): void
	{
		// The tooltip of the dot of the collapsed "Shared with me": an instance of its own, kept out of the state.
		this.sharedHeaderTooltip = null;
		this.state.branchWindow?.setHost({
			// The mobile layout scrolls the whole panel in one area, the web one every section in its own.
			scrollerOf: (namespace) => {
				if (this.state.isMobile)
				{
					return this.$el?.querySelector?.('.sidebar-content') ?? null;
				}

				return this.treeAreaOf(namespace);
			},
			originOf: (namespace, scroller) => {
				const first = this.treeAreaOf(namespace)?.querySelector(
					namespace === 'shared' ? '.tree-scroll__inner > ul.tree-branch' : '.collection-row',
				);

				return first
					? first.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
					: null
				;
			},
			holdMotion: () => this.holdMotion(),
		});
	},
	mounted()
	{
		const content = this.$refs.sidebarContent;
		if (content)
		{
			this.dragOverCaptureHandler = (event) => this.onDragOverCapture(event);
			content.addEventListener('dragover', this.dragOverCaptureHandler, true);
			// Scroll does not bubble, but the capture path still walks the ancestors, so one listener
			// here covers both tree areas below.
			this.dragScrollDuringDrag = () => this.onScrollDuringDrag();
			content.addEventListener('scroll', this.dragScrollDuringDrag, { passive: true, capture: true });

			// The accessible-tree section can page through windows that yield nothing showable (rows
			// the user is denied, or nodes deep inside an already-shared subtree). While that lasts
			// the section renders empty, so it never scrolls and the scroll-driven sentinel check can
			// never fire — paging would stop with a live cursor. Visibility, unlike scrolling, still
			// reports the sentinel, so an empty section keeps paging exactly while it is on screen.
			if (typeof IntersectionObserver === 'function')
			{
				this.sharedSentinelObserver = new IntersectionObserver(
					(entries) => {
						this.sharedSentinelVisible = entries.some((entry) => entry.isIntersecting);
						void this.pumpSharedSection();
					},
					// Viewport as the root, not the panel: the section scrolls inside its own tree area
					// now, and intersection already accounts for every clipping ancestor on the way.
					{ rootMargin: '24px' },
				);
				this.syncSharedSentinelObserver();
			}
		}

		// Which titles are cut is measured against the visible area, so a change of sidebar
		// width has to re-run the pass.
		if (this.$el instanceof HTMLElement)
		{
			// The whole panel: leaving over the adjacent width handle must hide the thumb too.
			this.pointerScrollHandler = (event) => this.syncPointerScrollArea(event);
			this.pointerScrollLeaveHandler = () => this.clearPointerScrollArea();
			// Where there is no pointer to be inside anything, the bar answers to the scrolling itself:
			// one listener for every area of the panel, capture phase because scroll does not bubble.
			this.scrollFlashHandler = (event) => {
				this.flashScrollbar(event.target);
				this.closeRowMenuOnScroll(event.target);
			};
			this.$el.addEventListener('scroll', this.scrollFlashHandler, true);
			this.$el.addEventListener('pointermove', this.pointerScrollHandler, true);
			this.$el.addEventListener('pointerleave', this.pointerScrollLeaveHandler);
		}

		if (typeof ResizeObserver === 'function' && this.$el instanceof HTMLElement)
		{
			this.sidebarResizeObserver = new ResizeObserver(() => {
				this.scheduleTreeMetrics();
				this.scheduleSectionShares();
			});
			this.sidebarResizeObserver.observe(this.$el);
		}

		this.syncSharedHeaderTip();
		if (typeof ResizeObserver === 'function' && content)
		{
			this.treeAreaObserver = new ResizeObserver(() => this.onTreeAreaResize());
			this.treeAreaObserver.observe(content);
		}

		this.scheduleTreeMetrics();
		this.scheduleSectionShares();
	},
	updated()
	{
		this.scheduleTreeMetrics();
		this.syncDragSectionShares();
		this.scheduleSectionShares();
		// The sentinel is v-if'd on sharedHasNextPage and re-created with the section, so the
		// observed node has to be re-pointed after a render. Cheap: one querySelector and an
		// identity check.
		this.syncSharedSentinelObserver();
	},
	beforeUnmount()
	{
		this.dropSharedHeaderTip();
		this.state.branchWindow?.destroy();
		this.clearSidebarResizeState();
		// Not part of the drag state: a drag that ends with the pointer still on the handle leaves the
		// boundary lit on purpose, so only going away clears this one.
		this.onSidebarResizeHover(false);
		this.stopDragAutoScroll();
		if (this.sidebarScrollRaf)
		{
			cancelAnimationFrame(this.sidebarScrollRaf);
			this.sidebarScrollRaf = 0;
		}
		if (this.treeMetricsRaf)
		{
			cancelAnimationFrame(this.treeMetricsRaf);
			this.treeMetricsRaf = 0;
		}
		this.treeMetricsRows.clear();
		if (this.sectionSharesRaf)
		{
			cancelAnimationFrame(this.sectionSharesRaf);
			this.sectionSharesRaf = 0;
		}
		if (this.$el instanceof HTMLElement)
		{
			if (this.scrollFlashHandler)
			{
				this.$el.removeEventListener('scroll', this.scrollFlashHandler, true);
			}
			if (this.pointerScrollHandler)
			{
				this.$el.removeEventListener('pointermove', this.pointerScrollHandler, true);
			}
			if (this.pointerScrollLeaveHandler)
			{
				this.$el.removeEventListener('pointerleave', this.pointerScrollLeaveHandler);
			}
		}

		for (const timer of this.scrollFlashTimers.values())
		{
			clearTimeout(timer);
		}
		this.scrollFlashTimers.clear();
		this.clearPointerScrollArea();

		if (this.sidebarResizeObserver)
		{
			this.sidebarResizeObserver.disconnect();
			this.sidebarResizeObserver = null;
		}

		if (this.treeAreaObserver)
		{
			this.treeAreaObserver.disconnect();
			this.treeAreaObserver = null;
		}

		if (this.sectionAreaObserver)
		{
			this.sectionAreaObserver.disconnect();
			this.sectionAreaObserver = null;
		}
		this.sectionAreas.clear();

		if (this.treeAreaLayoutRaf)
		{
			cancelAnimationFrame(this.treeAreaLayoutRaf);
			this.treeAreaLayoutRaf = 0;
		}
		if (this.sharedSentinelObserver)
		{
			this.sharedSentinelObserver.disconnect();
			this.sharedSentinelObserver = null;
			this.observedSharedSentinel = null;
			this.sharedSentinelVisible = false;
		}
		const content = this.$refs.sidebarContent;
		if (content && this.dragOverCaptureHandler)
		{
			content.removeEventListener('dragover', this.dragOverCaptureHandler, true);
		}
		if (content && this.dragScrollDuringDrag)
		{
			content.removeEventListener('scroll', this.dragScrollDuringDrag, true);
		}
	},
	// The menu of the rows outlives each row and goes with the panel.
	unmounted()
	{
		this.rowMenuService.destroy();
	},
	computed: {
		landmarkLabel(): string
		{
			return Loc.getMessage('NOTE_SIDEBAR_LANDMARK_LABEL');
		},
		// The personal sections of the panel - the favorites block and the toggles that belong
		// to it. They exist for a reader with an account and do not exist for one without: the
		// permissions dictionary keeps rights on collections and has no key for a personal list, so
		// this is the one place that turns the circuit of the shell into the composition of sections.
		personalSectionsVisible(): boolean
		{
			return !this.isPublicMode;
		},
		// A nested row of the favorites block is dragged within its branch: the same article drawn in the tree
		// shows none of that drag.
		treeDocDragItem(): Object | null
		{
			const item = this.state.docDragItem;

			return item && !item.boundary ? item : null;
		},
		treeDocDropTarget(): Object | null
		{
			const target = this.state.docDropTarget;

			return target && !target.scope ? target : null;
		},
		// The "..." in place of the star of a base row, as on the rows of the articles.
		hasCollectionRowMenu(): boolean
		{
			return this.personalSectionsVisible && this.actions.isRowMenuEnabled?.() === true;
		},
		// "Shared with me" is drawn only where the server switched it on (SHARED_TREE_ENABLED).
		sharedSectionVisible(): boolean
		{
			return !this.isPublicMode && this.state.sharedTreeEnabled === true;
		},
		displayedCollections(): Object[]
		{
			return this.state.collections;
		},
		// The rows each open knowledge base draws at its root, and the room left for those it leaves out.
		rootBranchRows(): { [collectionId: number]: Object }
		{
			const rows = {};
			for (const collection of this.displayedCollections)
			{
				const id = Number(collection.id);
				const docs = this.rootDocsFor(collection);
				const branchWindow = this.state.branchWindow;
				rows[id] = branchWindow
					? branchWindow.rowsOf('collection', id, null, docs)
					: { rows: docs, head: 0, tail: 0, gaps: {} }
				;
			}

			return rows;
		},
		displayedLoading(): boolean
		{
			return this.state.collectionsLoading;
		},
		childrenGetter(): Function
		{
			return this.state.getChildren;
		},
		// Empty-state prose lives beside the scrolling tree, not inside it, so it wraps against
		// the panel width. Inside it would depend on the measured visible width and reflow to a
		// different line count right after the expand animation had already sized itself.
		isCollectionsEmpty(): boolean
		{
			return !this.displayedLoading && this.displayedCollections.length === 0;
		},
		// "Archive" and "Recycle bin": pinned below the lists on the web, the last rows of the tree screen.
		pinnedRows(): Array<Object>
		{
			if (this.isPublicMode)
			{
				return [];
			}

			// The templates of every base the person reads; the window is the web's (M3).
			const templates = this.templatesEnabled && !this.state.isMobile
				? [{
					id: 'templates',
					title: this.messages.templates,
					icon: 'o-template-plus',
					testId: 'note-sidebar-templates',
					active: false,
					open: () => requestTemplates(),
				}]
				: []
			;

			return [
				...templates,
				{
					id: 'archive',
					title: this.messages.archive,
					icon: 'o-box-with-lid',
					testId: 'note-sidebar-archive',
					active: this.state.selectedArchiveView,
					open: () => this.actions.navigateToArchive(),
				},
				{
					id: 'recycle-bin',
					title: this.messages.recycleBin,
					icon: 'o-trashcan',
					testId: 'note-sidebar-recyclebin',
					active: this.state.selectedRecycleBinView,
					open: () => this.actions.navigateToRecycleBin(),
				},
			];
		},
		canCreateCollection(): boolean
		{
			return Boolean(this.state.permissions?.canEditCollections);
		},
		isSharedEmpty(): boolean
		{
			return !this.state.sharedLoading
				&& !this.state.sharedHasNextPage
				&& this.state.sharedDocuments.length === 0
			;
		},
		// A collapsed section is read only once opened, so before the first read its emptiness is known only
		// from the number of its rows the page brought; with neither, nothing is said about it. Neither number
		// nor read list answers once a push made the section stale or the server counts new articles in it.
		isSharedKnownEmpty(): boolean
		{
			if (this.state.sharedStale === true || Number(this.state.sharedUnreadCount) > 0)
			{
				return false;
			}

			if (this.state.sharedHydrated === true)
			{
				return this.isSharedEmpty;
			}

			return this.state.sharedCountKnown === true && this.state.sharedCount === 0;
		},
		// A section known to be empty has no list to open: its line stands under the header whether the section
		// is open or not, so a press on the header moves nothing. Two lines swapped - one under the header, one
		// in the folding list - blinked and shook the panel on every press.
		sharedListShown(): boolean
		{
			return this.state.sharedSectionExpanded && !this.isSharedKnownEmpty;
		},
		collectionsListShown(): boolean
		{
			return this.state.collectionsSectionExpanded && !this.isCollectionsEmpty;
		},
		sharedEmptyLine(): boolean
		{
			return !this.sharedListShown && !this.sharedListLeaving && this.isSharedKnownEmpty;
		},
		collectionsEmptyLine(): boolean
		{
			return !this.collectionsListShown && !this.collectionsListLeaving && this.isCollectionsEmpty;
		},
		// New articles under a collapsed "Shared with me": the dot of a new row after its title, the number in its
		// tooltip and in the description of the header. The open section shows the dots of its rows instead.
		sharedHeaderDot(): boolean
		{
			return !this.state.sharedSectionExpanded && Number(this.state.sharedUnreadCount) > 0;
		},
		// A count at the cap may be larger: one less than the cap with a plus, as the counters of the panel print it.
		sharedNewTip(): string
		{
			const count = Math.max(0, Number(this.state.sharedUnreadCount) || 0);
			const cap = Math.max(0, Number(this.state.sharedUnreadCountCap) || 0);
			const isCapped = cap > 0 && count >= cap;
			const shown = isCapped ? cap - 1 : count;

			return String(Loc.getMessagePlural(this.messages.sharedNewTip, shown, {
				'#COUNT#': isCapped ? `${shown}+` : String(shown),
			}) || '');
		},
		// The "..." of the header holds one item, taking the dots away, so it stands only while there is a dot to
		// take: the server counts new articles, or a row of the list is new.
		sharedMenuVisible(): boolean
		{
			return this.state.sharedUnreadKnown === true && (
				Number(this.state.sharedUnreadCount) > 0
				|| this.state.sharedDocuments.some((doc) => doc.isUnread === true)
			);
		},
		sharedHeaderTip(): string
		{
			return this.sharedHeaderDot ? this.sharedNewTip : '';
		},
		sharedChevron(): string
		{
			return this.state.sharedSectionExpanded ? Outline.CHEVRON_TOP_L : Outline.CHEVRON_DOWN_L;
		},
		collectionsChevron(): string
		{
			return this.state.collectionsSectionExpanded ? Outline.CHEVRON_TOP_L : Outline.CHEVRON_DOWN_L;
		},
	},
	watch: {
		sharedHeaderTip: {
			handler(): void
			{
				this.syncSharedHeaderTip();
			},
			flush: 'post',
		},
		// Before the render that takes a list out, so the line never stands over it while it folds.
		sharedListShown(shown, wasShown)
		{
			this.sharedListLeaving = wasShown === true && shown === false;
		},
		collectionsListShown(shown, wasShown)
		{
			this.collectionsListLeaving = wasShown === true && shown === false;
		},
		// The handle is drawn only in the expanded panel, so collapsing takes it out from under the
		// pointer and no leave event follows: the boundary would stay lit with nothing to grab.
		'state.sidebarCollapsed': function(collapsed)
		{
			if (collapsed)
			{
				this.onSidebarResizeHover(false);
			}
		},
		'state.renamingCollectionId': function(value)
		{
			this.renameCollectionCancelled = false;
			if (value !== null)
			{
				this.$nextTick(() => {
					const input = this.$refs[`renameCollectionInput-${value}`];
					const el = Array.isArray(input) ? input[0] : input;
					if (el)
					{
						el.focus();
						el.select();
					}
				});
			}
		},
		// The panel of sections replaces the rail whole, so every section in it is drawn anew - and Vue
		// runs the enter transition of each, because the transition itself is new too. There is nothing
		// to open here: the sections were left as they stand, and one of them opening marks the panel, at
		// which point every section still finding its share is carried to it over 275ms instead of being
		// drawn at it. Set before the render (a watcher runs ahead of it) and cleared once it is over.
		'state.sidebarCollapsed': function(collapsed)
		{
			if (collapsed)
			{
				return;
			}

			this.sectionsAppearing = true;
			this.$nextTick(() => {
				this.sectionsAppearing = false;
				// The shares of a panel just drawn are published by a pass a frame away, and until it runs
				// every section stands at the height its own content gives it. Here instead, in the tick the
				// sections are in the document and before the frame is painted, so the panel is drawn at its
				// shares rather than stepping to them.
				if (this.$el instanceof HTMLElement)
				{
					this.refreshSectionFloors(this.$el);
				}
			});
		},
		'state.motionSuspended': function(suspended)
		{
			if (!(this.$el instanceof HTMLElement))
			{
				return;
			}

			if (suspended)
			{
				this.$el.toggleAttribute('data-motion-held', true);

				return;
			}

			this.holdMotion();

			this.refreshSectionFloors(this.$el);
			this.refreshTreeMetrics();
		},
		// A load already in flight makes the pump a no-op, and the sentinel stays visible without
		// changing state, so nothing would re-arm it. Its completion is that re-arm.
		'state.sharedLoading': function(value)
		{
			if (!value)
			{
				void this.pumpSharedSection();
			}
		},
	},
	methods: {
		// A hit on the area's own scrollbar reports the area itself as the target.
		syncPointerScrollArea(event: Event): void
		{
			const target = event.target instanceof Element ? event.target : null;
			const area = target ? target.closest('.tree-scroll') : null;
			const next = area instanceof HTMLElement ? area : null;
			if (next === this.pointerScrollArea)
			{
				return;
			}

			this.clearPointerScrollArea();
			this.pointerScrollArea = next;
			if (next)
			{
				next.classList.add('is-pointer-inside');
			}
		},
		// Touch screens report no pointer position between gestures, so the bar is shown while the area scrolls.
		flashScrollbar(target: EventTarget): void
		{
			const area = target instanceof Element ? target.closest('.tree-scroll') : null;
			if (!(area instanceof HTMLElement))
			{
				return;
			}

			area.classList.add('is-scrolling');
			clearTimeout(this.scrollFlashTimers.get(area));
			this.scrollFlashTimers.set(area, setTimeout(() => {
				area.classList.remove('is-scrolling');
				this.scrollFlashTimers.delete(area);
			}, SCROLLBAR_FLASH_MS));
		},
		// The menu of a row stands where its "..." was: scrolled away from under it, the row takes it along.
		closeRowMenuOnScroll(target: EventTarget): void
		{
			if (target instanceof Element && target.closest('.tree-scroll') && this.rowMenuService.isOpen())
			{
				this.rowMenuService.close();
			}
		},
		clearPointerScrollArea(): void
		{
			if (this.pointerScrollArea)
			{
				this.pointerScrollArea.classList.remove('is-pointer-inside');
				this.pointerScrollArea = null;
			}
		},
		onOpenSearch(): void
		{
			if (!this.isPublicMode)
			{
				this.$nextTick(() => this.openNoteSearch());
			}
		},
		onSidebarResizeStart(event: MouseEvent): void
		{
			if (!(event instanceof MouseEvent) || event.button !== 0)
			{
				return;
			}

			if (!Type.isFunction(this.actions.setSidebarWidth))
			{
				return;
			}

			if (this.state.sidebarCollapsed)
			{
				return;
			}

			event.preventDefault();
			this.isSidebarResizing = true;
			this.sidebarResizeStartX = event.clientX;
			this.sidebarResizeStartWidth = Number(this.state.sidebarWidth) || 280;

			Dom.addClass(document.body, 'note-sidebar-resizing');
			Event.bind(document, 'mousemove', this.onSidebarResizeMove);
			Event.bind(document, 'mouseup', this.onSidebarResizeEnd);
			Event.bind(window, 'blur', this.onSidebarResizeCancel);
		},
		// Hover of the handle, published for the header: while a drag is on, the pointer may leave the
		// handle and the boundary must stay lit, so the drag class is the one that decides then.
		onSidebarResizeHover(over: boolean): void
		{
			if (over)
			{
				Dom.addClass(document.body, 'note-sidebar-resize-hover');

				return;
			}

			Dom.removeClass(document.body, 'note-sidebar-resize-hover');
		},
		onSidebarResizeMove(event: MouseEvent): void
		{
			if (!this.isSidebarResizing || !Type.isFunction(this.actions.setSidebarWidth))
			{
				return;
			}

			// One width per frame: the pointer moves several times a frame, and every width re-renders the layout.
			this.sidebarResizeX = event.clientX;
			if (this.sidebarResizeRaf === 0)
			{
				this.sidebarResizeRaf = requestAnimationFrame(() => {
					this.sidebarResizeRaf = 0;
					this.applySidebarResizeWidth();
				});
			}
		},
		applySidebarResizeWidth(): void
		{
			const deltaX = this.sidebarResizeX - this.sidebarResizeStartX;
			this.actions.setSidebarWidth(this.sidebarResizeStartWidth + deltaX);
		},
		onSidebarResizeEnd(): void
		{
			if (!this.isSidebarResizing)
			{
				return;
			}

			// The last move may still wait for its frame: the width saved is the one the pointer left.
			if (this.sidebarResizeRaf !== 0)
			{
				this.applySidebarResizeWidth();
			}

			if (Type.isFunction(this.actions.saveSidebarWidth))
			{
				this.actions.saveSidebarWidth(this.state.sidebarWidth);
			}

			this.clearSidebarResizeState();
		},
		onSidebarResizeCancel(): void
		{
			if (!this.isSidebarResizing)
			{
				return;
			}

			this.clearSidebarResizeState();
		},
		clearSidebarResizeState(): void
		{
			this.isSidebarResizing = false;
			if (this.sidebarResizeRaf !== 0)
			{
				cancelAnimationFrame(this.sidebarResizeRaf);
				this.sidebarResizeRaf = 0;
			}

			Dom.removeClass(document.body, 'note-sidebar-resizing');
			Event.unbind(document, 'mousemove', this.onSidebarResizeMove);
			Event.unbind(document, 'mouseup', this.onSidebarResizeEnd);
			Event.unbind(window, 'blur', this.onSidebarResizeCancel);
		},
		// The rail's search entry expands the panel and asks for the caret: with the field only
		// rendered in the expanded panel, focus has to wait for that render.
		onRailExpand(payload: ?Object): void
		{
			this.onToggleSidebarCollapsed();
			if (!payload?.focusSearch || this.state.sidebarCollapsed)
			{
				return;
			}

			this.$nextTick(() => {
				this.$refs.searchRow?.focusInput();
			});
		},
		onToggleSidebarCollapsed(): void
		{
			if (!Type.isFunction(this.actions.toggleSidebarCollapsed))
			{
				return;
			}

			this.clearSidebarResizeState();
			const isCollapsed = Boolean(this.actions.toggleSidebarCollapsed());
			if (Type.isFunction(this.actions.saveSidebarState))
			{
				this.actions.saveSidebarState({
					width: this.state.sidebarWidth,
					collapsed: isCollapsed,
				});
			}
		},
		getSidebarToggleLabel(): string
		{
			return this.state.sidebarCollapsed
				? Loc.getMessage('NOTE_SIDEBAR_TOGGLE_EXPAND')
				: Loc.getMessage('NOTE_SIDEBAR_TOGGLE_COLLAPSE')
			;
		},
		isCollectionFavorite(collection: Collection): boolean
		{
			return this.state.favorites.isFavorite('collection', Number(collection?.id));
		},
		collectionFavoriteLabel(collection: Collection): string
		{
			return this.isCollectionFavorite(collection)
				? this.messages.favoriteOff
				: this.messages.favoriteOn
			;
		},
		onToggleCollectionFavorite(collection: Collection, event: Event): void
		{
			event.stopPropagation();
			void this.toggleCollectionFavorite(collection);
		},
		toggleCollectionFavorite(collection: Collection): Promise<boolean>
		{
			return this.actions.toggleFavorite(
				{ entityType: 'collection', entityId: Number(collection?.id) },
				// What the row already knows, so the block draws it at once instead of after a read.
				{
					title: String(collection?.name ?? ''),
					emoji: collection?.emoji ?? null,
					canManagePermissions: collection?.canManagePermissions === true,
				},
			);
		},
		// A base of the tree is live: an archived one leaves the list.
		collectionRowMenuTarget(collection: Collection): Object
		{
			return {
				id: Number(collection.id),
				title: collection.name,
				emoji: collection.emoji ?? null,
				canManagePermissions: this.actions.canManageCollectionPermissions(collection),
				isArchived: false,
				rightsPending: false,
			};
		},
		// The "+" of the row, which the phone does not draw, as the first item of its menu.
		collectionMenuCreate(collection: Collection): Function | null
		{
			if (!this.state.isMobile || !this.canEditCollection(collection))
			{
				return null;
			}

			return () => this.actions.createDocumentForCollection(collection);
		},
		onCollectionMenuClose(collection: Collection): void
		{
			if (this.openCollectionMenuId === Number(collection.id))
			{
				this.openCollectionMenuId = null;
			}
		},
		// No bell until the row's notify state is loaded; the store reads it with the page of the row.
		sharedNotifyState(doc: Object): Object | null
		{
			if (!hasSubscriptionSurface(SUBSCRIPTION_SCOPE_DOCUMENT, this.state.notificationsEnabled))
			{
				return null;
			}

			return this.state.favorites.notifyOf('document', Number(doc?.id));
		},
		// The answer goes back to the row: the "..." of the row tells the result and settles the focus by it.
		onToggleSharedNotify(doc: Object): Promise<boolean>
		{
			return this.actions.toggleFavoriteNotify({ entityType: 'document', entityId: Number(doc?.id) });
		},
		// Star of a tree row - passed down the recursive TreeNode instead of read there, so the store
		// stays the only owner of the state.
		isDocumentFavorite(doc: Object): boolean
		{
			return this.state.favorites.isFavorite('document', Number(doc?.id));
		},
		toggleDocumentFavorite(doc: Object, hint: Object | null = null): Promise<boolean>
		{
			return this.actions.toggleFavorite(
				{ entityType: 'document', entityId: Number(doc?.id) },
				// The row of the tree carries everything a row of the block needs except the values the
				// server assigns, so the block draws it at once instead of after a read.
				{
					...hint,
					title: String(doc?.title ?? ''),
					emoji: doc?.emoji ?? null,
					collectionId: Number(doc?.collectionId),
					parentId: doc?.parentId ?? null,
					hasChildren: doc?.hasChildren === true,
				},
			);
		},
		onOpenFavorite(item): void
		{
			if (item?.entityType === 'collection')
			{
				this.onCollectionPlateClick({ id: Number(item.entityId), name: String(item.title ?? '') }, 'favorites');

				return;
			}

			NoteAnalytics.documentViewed('side_menu');
			this.actions.openDocument({ id: Number(item.entityId) }, 'favorites');
		},
		treeAreaOf(namespace: string): HTMLElement | null
		{
			return this.$el?.querySelector?.(
				namespace === 'shared' ? '.tree-scroll--shared' : '.tree-scroll--collections',
			) ?? null;
		},
		// The branch window leaves a hidden tree as it is (see BranchWindow.layout): the tree of the mobile
		// layout coming into sight again - its screen entered, the search left - is laid out once it is drawn.
		onTreeAreaResize(): void
		{
			const content = this.$refs.sidebarContent;
			const shown = content instanceof HTMLElement && content.clientHeight > 0;
			const appeared = shown && !this.treeAreaShown;
			this.treeAreaShown = shown;
			if (!appeared || !this.state.isMobile || !this.state.branchWindow || this.treeAreaLayoutRaf)
			{
				return;
			}

			this.treeAreaLayoutRaf = requestAnimationFrame(() => {
				this.treeAreaLayoutRaf = 0;
				this.state.branchWindow?.layout();
			});
		},
		// The mobile layout scrolls the panel as a whole: the end of the panel is the end of the list of bases.
		isCollectionsPagingArea(target: HTMLElement): boolean
		{
			if (this.state.isMobile)
			{
				return target === this.$refs.sidebarContent;
			}

			return Dom.hasClass(target, 'tree-scroll--collections');
		},
		onSidebarContentScroll(event: Event): void
		{
			if (this.state.isMobile)
			{
				this.onTreeAreaScroll(event);
			}
		},
		// Both axes of a tree area come through here: the panel itself no longer scrolls, so this is
		// also where paging on approach to the end of a list is decided.
		onTreeAreaScroll(event: Event): void
		{
			const target = event.target;
			// What the measure pass writes answers to the horizontal offset alone, so scrolling a list
			// down changes nothing in it. Run on every frame of every scroll it re-measured every row
			// of every area of the panel for nothing.
			if (target instanceof HTMLElement && this.hasAreaScrolledSideways(target))
			{
				this.scheduleTreeMetrics();
			}

			this.onScrollDuringDrag();

			if (!(target instanceof HTMLElement))
			{
				return;
			}

			// Scroll fires several times per frame, and the sentinel walk below measures every
			// sentinel — each measurement forces a layout flush. One pass per frame is as often as
			// the answer can change, so extra events are dropped rather than queued.
			if (this.sidebarScrollRaf)
			{
				return;
			}

			this.sidebarScrollRaf = requestAnimationFrame(() => {
				this.sidebarScrollRaf = 0;
				this.processSidebarScroll(target);
			});
		},
		// Horizontal offset of an area as the measure pass last saw it. Areas as keys in a weak map, so
		// an area that goes away with its section takes its entry with it.
		hasAreaScrolledSideways(area: HTMLElement): boolean
		{
			const offset = area.scrollLeft;
			if (this.treeScrollLeft.get(area) === offset)
			{
				return false;
			}

			this.treeScrollLeft.set(area, offset);

			return true;
		},
		scheduleTreeMetrics(): void
		{
			this.treeMetricsAll = true;
			this.requestTreeMetricsFrame();
		},
		// The pointer and the keyboard focus change the room of the row they enter and of the one they
		// leave, and nothing else in the panel. A pass over every row on each of them cost a frame of its
		// own on a long tree.
		scheduleRowMetrics(row: ?Element): void
		{
			if (!(row instanceof HTMLElement))
			{
				return;
			}

			this.treeMetricsRows.add(row);
			this.requestTreeMetricsFrame();
		},
		requestTreeMetricsFrame(): void
		{
			if (this.treeMetricsRaf)
			{
				return;
			}

			this.treeMetricsRaf = requestAnimationFrame(() => {
				this.treeMetricsRaf = 0;
				const rows = this.treeMetricsAll ? null : [...this.treeMetricsRows];
				this.treeMetricsAll = false;
				this.treeMetricsRows.clear();
				this.refreshTreeMetrics(rows);
			});
		},
		// Kept apart from the pass above, which runs on every scroll frame: the shares answer to WHAT the
		// panel holds, not to where a list is scrolled. Recounted on a scroll they moved the section under
		// the finger every time scrolling brought in another page of rows.
		//
		// Once per change, never per frame. What a section opening or closing changes is known the moment
		// it starts - the shares of the layout it ends in - and the stylesheet carries the sections there
		// over the time the motion takes. Counted every frame instead, the arithmetic itself became the
		// animation: rounding, a guard against rewriting a share by a hair, and a section measured while
		// in motion each turned what should be one glide into steps of their own size.
		// The shares are frozen for as long as a row is being dragged (see refreshSectionFloors), so the
		// layout the drop ends in is published here, once, when the drag is over - and published with the
		// panel marked, so the sections move to it over the same transition they open with instead of
		// stepping there in one frame.
		syncDragSectionShares(): void
		{
			const dragging = this.isAnyDragActive();
			if (dragging === this.sectionSharesDragging)
			{
				return;
			}

			this.sectionSharesDragging = dragging;
			if (dragging)
			{
				return;
			}

			const root = this.$el;
			if (!(root instanceof HTMLElement))
			{
				return;
			}

			const panel = root.querySelector('.sidebar-sections');
			if (!(panel instanceof HTMLElement))
			{
				return;
			}

			// Marked first, so the sections move to the shares published below over the transition they
			// open with; the mark lasts the length of the motion, so the passes that follow - a branch
			// rendered, a page of a list loaded - land through it too and not beside it.
			markSectionMotion(panel, SECTION_SHARE_MS);
			this.refreshSectionFloors(root);
		},
		scheduleSectionShares(): void
		{
			if (this.sectionSharesRaf)
			{
				return;
			}

			this.sectionSharesRaf = requestAnimationFrame(() => {
				this.sectionSharesRaf = 0;
				if (this.$el instanceof HTMLElement)
				{
					this.refreshSectionFloors(this.$el);
				}
			});
		},
		// One pass per frame over every tree area: marks rows whose title is cut for the copy of the title to
		// come up over them (see utils/title-copy), marks the titles the ellipsis must leave alone (see
		// .row-title__clip), and publishes the strip the scroll bar takes off the right edge. The visible width
		// itself is never written: the stylesheet reads it as 100cqw of the area, and a custom property written
		// on an area restyles every row inside it.
		// Every measurement is taken before anything is written, so the pass costs one layout flush
		// instead of one per row.
		// Given rows, only their titles are measured, and the gutter is left as the full pass wrote it.
		refreshTreeMetrics(rows: ?Array<HTMLElement> = null): void
		{
			const root = this.$el;
			if (!(root instanceof HTMLElement) || !root.isConnected)
			{
				return;
			}

			// Every section scrolls in an area of the same kind, the block included, so one selector
			// reaches them all.
			const areas = [];
			for (const area of root.querySelectorAll('.tree-scroll'))
			{
				if (!(area instanceof HTMLElement))
				{
					continue;
				}

				const scopes = rows === null ? [area] : rows.filter((row) => area.contains(row));
				if (scopes.length === 0)
				{
					continue;
				}

				const inScopes = (selector) => scopes.flatMap((scope) => [...scope.querySelectorAll(selector)]);

				// Room kept clear for an overlay scrollbar; zero where scrollbar-gutter reserves it.
				const lane = Number.parseFloat(getComputedStyle(area).getPropertyValue('--note-scroll-lane')) || 0;
				// getBoundingClientRect, floored: clientWidth rounds and can exceed the fractional width. The
				// vertical bar strip is subtracted because the border box includes it.
				const barStrip = area.offsetWidth - area.clientWidth;
				const boxWidth = area.getBoundingClientRect().width;
				const visibleWidth = Math.floor(boxWidth - barStrip) - lane;

				// A collapsed section measures zero wide (less the lane): nothing in it is in sight to mark.
				if (visibleWidth <= 0)
				{
					continue;
				}

				const room = area.clientWidth;
				const cuts = [];
				for (const name of inScopes('[data-kb-name]'))
				{
					// Only the rows of a tree carry a copy of their title.
					const row = name.closest('[data-tree-row], .collection-row');
					if (!(name instanceof HTMLElement) || !(row instanceof HTMLElement))
					{
						continue;
					}

					cuts.push(measureTitleCut(row, name, room));
				}

				// The ellipsis of a title sticks to the visible edge as soon as the text comes within the width of
				// the ellipsis of the room the row keeps there, and it slides in over that width: a title that
				// ends inside that strip still fits and would show a part of the ellipsis. A position cannot
				// say whether the text fits, only a measure can.
				const bands = [];
				let ellipsisWidth = 0;
				for (const title of inScopes('.row-title'))
				{
					const name = title.firstElementChild;
					const clip = title.querySelector(':scope > .row-title__clip');
					const isMeasurable = title instanceof HTMLElement
						&& name instanceof HTMLElement
						&& clip instanceof HTMLElement;
					if (!isMeasurable)
					{
						continue;
					}

					if (ellipsisWidth === 0)
					{
						// --row-ellipsis-width is 1em of the ellipsis itself.
						ellipsisWidth = Number.parseFloat(getComputedStyle(clip).fontSize) || 0;
					}

					// How far the ellipsis has moved off its place right after the text.
					const shift = name.getBoundingClientRect().right - clip.getBoundingClientRect().left;
					bands.push({
						title,
						isBand: shift > 0.5 && shift <= ellipsisWidth + 0.5,
					});
				}

				areas.push({
					// The strip the bar wants off the right edge - the width a classic bar reserves beside the
					// content, or the lane kept clear for an overlay one. The rows inside end before it; the
					// section headers above them run the full width, so a control in a header would stand
					// that much further right than the controls of every row under it unless it is inset by
					// the same amount. Measured as the box less the visible width, read back by the header in
					// the stylesheet.
					gutter: rows === null ? Math.max(0, area.offsetWidth - visibleWidth) : null,
					cuts,
					bands,
				});
			}

			// With every list closed there is no area to read the strip off, and the headers stood that much
			// further right until the first one opened. A hidden area of the same kind takes the same strip.
			if (rows === null && !areas.some(({ gutter }) => gutter !== null))
			{
				areas.push({ gutter: measureAreaGutter(root), cuts: [], bands: [] });
			}

			// Writes only, and only where the value actually moved.
			for (const { gutter, cuts, bands } of areas)
			{
				const gutterWidth = gutter === null ? null : `${gutter}px`;
				if (gutterWidth !== null && root.style.getPropertyValue('--note-area-gutter') !== gutterWidth)
				{
					root.style.setProperty('--note-area-gutter', gutterWidth);
				}

				for (const cut of cuts)
				{
					// A copy that has just come up is judged by the next pass over its row.
					if (writeTitleCut(cut))
					{
						this.scheduleRowMetrics(cut.row);
					}
				}

				for (const { title, isBand } of bands)
				{
					const mark = isBand ? '1' : '0';
					if (title.dataset.kbBand !== mark)
					{
						title.dataset.kbBand = mark;
					}
				}
			}
		},
		// The picture the browser carries a dragged row in: the drag is on by the time it is taken, see the
		// styles of `[data-drag-picture]`.
		onRowDragStart(event: DragEvent): void
		{
			markDragPicture(event);
		},
		// The room a title leaves at the edge grows under the pointer and the keyboard focus (see
		// --row-name-reserve), and with it changes whether the title fits. Once per row the pointer enters,
		// not per move.
		onRowHoverChange(event: Event): void
		{
			const target = event.target;
			const row = target instanceof Element ? target.closest('.tree-row, .collection-row, .favorite-row') : null;
			if (row === this.hoveredRow)
			{
				return;
			}

			const previous = this.hoveredRow;
			this.hoveredRow = row;
			this.scheduleRowMetrics(previous);
			this.scheduleRowMetrics(row);
		},
		// Focus leaving a row and focus entering one come as two events, each carrying its own row.
		onRowFocusChange(event: FocusEvent): void
		{
			const target = event.target;
			this.scheduleRowMetrics(
				target instanceof Element ? target.closest('.tree-row, .collection-row, .favorite-row') : null,
			);
		},
		// A section measured now would be measured half-way: a branch opening or closing inside it was
		// caught at no height at all by any pass that happened to run - a row rendered, a page of the list
		// loaded - and the share it was already heading for was overwritten, then came back in one step.
		// While something in there moves, the section keeps the share it was given when the motion
		// started: the share of the layout the motion ends in, which is where it is on its way to anyway.
		// `floorFrozen` is the same request made by a section that does not know yet what it will hold -
		// a list waiting for the first page of the mode it has just been switched to.
		keepsItsFloor(section: HTMLElement): boolean
		{
			return section.querySelector('.is-expand-animating') !== null
				|| section.dataset.floorFrozen !== undefined
			;
		},
		// How much of the panel each open section keeps. Flex alone cannot answer this: shrink is shared
		// out in proportion to how much a section HOLDS, so the longest list always wins and every other
		// section is squeezed to nothing - whichever section carries the outsized factor, the one across
		// from it is the one that loses. The share is fair instead: a section gets its content or an even
		// slice of the room, whichever is smaller, and what a short section does not need goes to the
		// others (largest-remainder fill, shortest section served first) - see shareSectionRoom.
		// `hint` is what a branch opening or closing inside a section is about to add to it or take from it,
		// in pixels, before it has: a section only makes room for a branch in step with the branch if the
		// share it is heading for already counts what the branch will hold.
		refreshSectionFloors(root: HTMLElement, hint: ?Object = null): void
		{
			const container = root.querySelector('.sidebar-sections');
			if (!(container instanceof HTMLElement))
			{
				return;
			}

			// One scroll for the whole panel: the share of a section is all it holds, and it is what the section
			// moves by while the panel is in motion - at rest the stylesheet sizes the section by its content.
			const mobile = this.state.isMobile === true;
			if (mobile)
			{
				this.observeSectionAreas(container);
			}

			// While a row is being dragged the shares stand still. A drag changes what the panel holds - a
			// branch opens under the pointer, a row is counted out of the branch it is leaving - and a share
			// published then carries no transition, so the section stepped 30px down the moment the row was
			// picked up and 30px back when it was dropped, both in a single frame. The layout the drop ends
			// in is published once the drag is over, through the same transition the sections open with.
			if (!mobile && root.classList.contains('is-dragging'))
			{
				return;
			}

			const items = [];
			for (const section of root.querySelectorAll('.collection-list'))
			{
				const rows = section.querySelector('.tree-scroll__inner');
				if (!(section instanceof HTMLElement) || !(rows instanceof HTMLElement))
				{
					continue;
				}

				// A section on its way out is counted out of the panel from the moment it starts leaving: the
				// room it still holds is room the others are about to get, and they may as well be on their way
				// into it while it empties. Counted by what it holds until it was gone, it handed the room over
				// in one step at the very end.
				if (section.dataset.expandLeaving)
				{
					continue;
				}

				// Measured from the row box, never from the area's own scrollHeight: that one reports the
				// height of the AREA once the area is the taller of the two, and a short list would hold
				// a band of empty space open under it. A line of prose - an empty section, a failed load -
				// sits beside the rows and is content of the section just the same.
				// Fractional heights, not `offsetHeight`: that one rounds, and a row box measured a
				// fraction short of what it holds leaves the area a pixel to scroll - a section with
				// nothing to scroll could be nudged up and down by it.
				let content = rows.getBoundingClientRect().height;
				for (const prose of section.querySelectorAll('.sidebar-muted--flow'))
				{
					content += prose instanceof HTMLElement ? prose.getBoundingClientRect().height : 0;
				}

				// The padding of the scrolling area belongs to the height the section needs. Without it a
				// list with room to spare still ended a few pixels short of its own contents, and a
				// section with nothing to scroll could be nudged up and down by exactly that much.
				const area = rows.closest('.tree-scroll');
				if (area instanceof HTMLElement)
				{
					content += blockPadding(area);

					// The horizontal bar takes height from the area, unlike the vertical one reserved by the gutter.
					content += area.offsetHeight - area.clientHeight;
				}

				const hinted = hint?.section === section && Type.isNumber(hint.growth);
				if (hinted)
				{
					content += hint.growth;
				}

				const frozen = !hinted && this.keepsItsFloor(section);

				items.push({
					section,
					frozen,
					content: frozen
						? (Number.parseFloat(section.style.getPropertyValue('--note-section-floor')) || content)
						: Math.max(0, content),
				});
			}

			if (items.length === 0)
			{
				return;
			}

			if (mobile)
			{
				this.publishContentFloors(items);

				return;
			}

			// The room the lists share: the panel less its section headers, dividers and everything else in
			// the column. Fractional heights and rounded UP, both on purpose: `offsetHeight` rounds each
			// child to the nearest pixel, and half a pixel under-counted per child - eight of them in this
			// column - came back as a panel overflowing by a few pixels. Too little to see, enough to be
			// scrollable, and on a screen with a fractional pixel ratio there is such a remainder on every
			// row. Margins count too: the dividers carry them and the box does not, and flex items never
			// collapse margins, so summing them is exact.
			let fixed = 0;
			for (const child of container.children)
			{
				if (!(child instanceof HTMLElement) || child.classList.contains('collection-list'))
				{
					continue;
				}

				const style = getComputedStyle(child);
				fixed += child.getBoundingClientRect().height
					+ (Number.parseFloat(style.marginTop) || 0)
					+ (Number.parseFloat(style.marginBottom) || 0)
				;
			}

			const style = getComputedStyle(container);
			fixed += (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0);

			// Two pixels per section are spoken for below, where each share is rounded UP (one) and then
			// given a spare pixel (two). Left in the pot, they come back as a panel overflowing by a hair -
			// too little to see, enough to be scrollable, and it was scrollable by exactly one pixel.
			const room = Math.max(0, container.clientHeight - Math.ceil(fixed) - (items.length * 2));
			const shares = shareSectionRoom(
				items.map((item) => item.content),
				room,
				SECTION_FLOOR_ROWS * SECTION_ROW_HEIGHT,
			);
			items.forEach((item, index) => {
				item.floor = shares[index];
			});

			// Written in one go, after every read: the share of one section moves the others.
			for (const { section, floor, frozen } of items)
			{
				// Held at what it was given when the motion inside it started, and counted at that same
				// value above, so the sections around it are shared out against the room it really keeps.
				if (frozen)
				{
					continue;
				}

				// Inherited by the scrolling area inside, which carries the same floor. Rounded up and then
				// one pixel over: half a pixel short of the content is still something to scroll, and a
				// section with nothing to scroll that can be nudged up and down by a pixel reads as broken.
				// The spare pixel is under the last row, where nothing shows it.
				const value = floor > 0 ? Math.ceil(floor) + 1 : 0;
				const current = Number.parseFloat(section.style.getPropertyValue('--note-section-floor'));
				if (current === value || (value === 0 && !Number.isFinite(current)))
				{
					continue;
				}

				// Nothing to serve is published as no share at all, not as a share of zero: the section is
				// sized by what it holds then, both at rest and while the panel is in motion, where the share
				// is the height itself and a zero would collapse a section whose content could not be
				// measured - one still loading, for instance.
				if (value === 0)
				{
					section.style.removeProperty('--note-section-floor');

					continue;
				}

				section.style.setProperty('--note-section-floor', `${value}px`);
			}
		},
		// The share of a section on the mobile layout: exactly what it holds, so the section ends its motion at
		// the height the stylesheet gives it at rest.
		publishContentFloors(items: Array<Object>): void
		{
			for (const { section, frozen, content } of items)
			{
				if (frozen)
				{
					continue;
				}

				const current = Number.parseFloat(section.style.getPropertyValue('--note-section-floor'));
				if (content <= 0)
				{
					if (Number.isFinite(current))
					{
						section.style.removeProperty('--note-section-floor');
					}

					continue;
				}

				const value = Math.round(content * 100) / 100;
				if (current !== value)
				{
					section.style.setProperty('--note-section-floor', `${value}px`);
				}
			}
		},
		// A share is where a motion of the panel starts from, so it has to be current before the motion does:
		// rows loaded, a branch laid in or a title wrapped anew are published in the next frame. Until then the
		// flex minimum of the mobile stylesheet keeps the section as tall as what it holds.
		observeSectionAreas(container: HTMLElement): void
		{
			if (typeof ResizeObserver !== 'function')
			{
				return;
			}

			this.sectionAreaObserver ??= markRaw(new ResizeObserver(() => {
				if (this.state.isMobile)
				{
					this.scheduleSectionShares();
				}
			}));

			for (const area of this.sectionAreas)
			{
				if (!area.isConnected)
				{
					this.sectionAreaObserver.unobserve(area);
					this.sectionAreas.delete(area);
				}
			}

			for (const area of container.querySelectorAll('.collection-list > .tree-scroll'))
			{
				if (!this.sectionAreas.has(area))
				{
					this.sectionAreas.add(area);
					this.sectionAreaObserver.observe(area);
				}
			}
		},
		processSidebarScroll(target: HTMLElement): void
		{
			if (!target.isConnected)
			{
				return;
			}

			const offsetToBottom = target.scrollHeight - (target.scrollTop + target.clientHeight);
			// The next window of root collections belongs to the collections tree: the accessible-tree
			// area reaching its own end says nothing about it.
			if (
				offsetToBottom <= 64
				&& this.state.collectionsSectionExpanded
				&& this.isCollectionsPagingArea(target)
			)
			{
				void this.actions.loadMoreCollections();
			}

			this.tryAutoLoadDocuments(target);
			this.tryAutoLoadShared(target);
			this.tryAutoLoadSharedChildren(target);
			if (this.state.isMobile && target === this.$refs.sidebarContent)
			{
				this.$refs.favoritesSection?.onPanelScroll(target);
			}
		},
		// The favorites block pages its own branches (see FavoritesSection.tryAutoLoadBranches): on the mobile
		// layout the panel holds its sentinels too.
		isTreeSentinel(sentinel: Element): boolean
		{
			return sentinel instanceof HTMLElement && sentinel.closest('.favorites-list') === null;
		},
		tryAutoLoadDocuments(container: HTMLElement): void
		{
			const sentinels = container.querySelectorAll('.js-doc-load-more-sentinel:not([data-tree-namespace="shared"])');
			if (sentinels.length === 0)
			{
				return;
			}

			const containerRect = container.getBoundingClientRect();
			for (const sentinel of sentinels)
			{
				if (!this.isTreeSentinel(sentinel))
				{
					continue;
				}

				const rect = sentinel.getBoundingClientRect();
				if (rect.bottom < containerRect.top - 24 || rect.top > containerRect.bottom + 24)
				{
					continue;
				}

				const collectionId = Number(sentinel.dataset.collectionId);
				if (!Number.isFinite(collectionId) || collectionId <= 0)
				{
					continue;
				}

				const rawParentId = sentinel.dataset.parentId || '';
				const parentId = rawParentId === 'root' ? null : Number(rawParentId);
				if (rawParentId !== 'root' && (!Number.isFinite(parentId) || parentId <= 0))
				{
					continue;
				}

				const hasNext = parentId === null
					? this.state.hasRootNextPage(collectionId)
					: this.state.hasNextChildren(collectionId, parentId);
				if (!hasNext)
				{
					continue;
				}

				const isLoading = parentId === null
					? this.state.isRootLoading(collectionId)
					: this.state.isLoadingChildren(collectionId, parentId);
				if (isLoading)
				{
					continue;
				}

				void this.actions.loadMoreChildren({
					collectionId,
					id: parentId,
				});

				break;
			}
		},
		collectionDropClass(collection: Collection): string
		{
			const target = this.state.collectionDropTarget;
			if (!target || Number(target.id) !== Number(collection.id))
			{
				return '';
			}

			if (target.placement === 'before')
			{
				return 'is-drop-before';
			}

			if (this.actions.isCollectionExpanded(collection.id))
			{
				return '';
			}

			return 'is-drop-after';
		},
		isCollectionDropAfterExpanded(collection: Collection): boolean
		{
			const target = this.state.collectionDropTarget;
			if (!target || Number(target.id) !== Number(collection.id))
			{
				return false;
			}

			return target.placement === 'after' && this.actions.isCollectionExpanded(collection.id);
		},
		onContentDragOver(event: DragEvent): void
		{
			this.actions.onSidebarFileDragOver(event);
			this.actions.onCollectionViewportDragOver(event);
			this.actions.onDocViewportDragOver(event);
		},
		onContentDrop(event: DragEvent): void
		{
			this.stopDragAutoScroll();
			// Unconditional: a drop on background/between rows must not leave fileDragItem stuck.
			this.actions.clearFileDrag();
			this.actions.onCollectionViewportDrop(event);
			this.actions.onDocViewportDrop(event);
		},
		isAnyDragActive(): boolean
		{
			return (
				Boolean(this.state.docDragItem)
				|| Boolean(this.state.collectionDragItem)
				|| Boolean(this.state.fileDragItem)
				// [P3] A row of the favorites block is dragged inside the block, whose list scrolls on
				// its own - without this the auto-scroll never starts and a row cannot be carried past
				// the visible part of the block.
				|| Boolean(this.state.favorites.dragItem)
			);
		},
		isFileDropInsideCollection(collection: Collection): boolean
		{
			const target = this.state.fileDropTarget;

			return Boolean(
				target
				&& Number(target.collectionId) === Number(collection.id)
				&& target.parentId === null,
			);
		},
		onDragOverCapture(event: DragEvent): void
		{
			if (this.dispatchingSyntheticDragOver)
			{
				return;
			}

			if (!this.isAnyDragActive())
			{
				this.stopDragAutoScroll();

				return;
			}

			this.dragLastClientX = event.clientX;
			this.dragLastClientY = event.clientY;
			this.updateDragAutoScrollSpeed();
		},
		onScrollDuringDrag(): void
		{
			if (!this.isAnyDragActive())
			{
				return;
			}

			if (typeof this.actions.invalidateDndRectCache === 'function')
			{
				this.actions.invalidateDndRectCache();
			}
		},
		getDragScrollContainer(): ?HTMLElement
		{
			const root = this.$el;
			if (!(root instanceof HTMLElement))
			{
				return null;
			}

			// A top-level row of the block and a nested row bounded by its branch never leave the block.
			const blockBound = Boolean(this.state.favorites.dragItem) || Boolean(this.state.docDragItem?.boundary);

			return resolveDragScrollArea(root, {
				blockBound,
				under: blockBound ? null : document.elementFromPoint(this.dragLastClientX, this.dragLastClientY),
			});
		},
		updateDragAutoScrollSpeed(): void
		{
			const content = this.getDragScrollContainer();
			if (!content)
			{
				return;
			}

			const rect = content.getBoundingClientRect();
			const EDGE = 56;
			const MAX_SPEED = 2;
			let speed = 0;

			if (this.dragLastClientY < rect.top + EDGE && content.scrollTop > 0)
			{
				const ratio = Math.min(1, (rect.top + EDGE - this.dragLastClientY) / EDGE);
				speed = -Math.max(1, Math.ceil(ratio * MAX_SPEED));
			}
			else if (
				this.dragLastClientY > rect.bottom - EDGE
				&& content.scrollTop + content.clientHeight < content.scrollHeight
			)
			{
				const ratio = Math.min(1, (this.dragLastClientY - (rect.bottom - EDGE)) / EDGE);
				speed = Math.max(1, Math.ceil(ratio * MAX_SPEED));
			}

			this.dragAutoScrollSpeed = speed;
			if (speed !== 0)
			{
				this.runDragAutoScrollFrame();
			}
		},
		runDragAutoScrollFrame(): void
		{
			if (this.dragAutoScrollRaf !== 0)
			{
				return;
			}

			this.dragAutoScrollRaf = requestAnimationFrame(() => {
				this.dragAutoScrollRaf = 0;
				if (!this.isAnyDragActive() || this.dragAutoScrollSpeed === 0)
				{
					return;
				}

				const content = this.getDragScrollContainer();
				if (!content)
				{
					return;
				}

				const before = content.scrollTop;
				content.scrollTop = before + this.dragAutoScrollSpeed;
				if (content.scrollTop !== before)
				{
					this.refireDragOverAtLastPos();
				}

				this.updateDragAutoScrollSpeed();
			});
		},
		refireDragOverAtLastPos(): void
		{
			const el = document.elementFromPoint(this.dragLastClientX, this.dragLastClientY);
			if (!el)
			{
				return;
			}

			const evt = new DragEvent('dragover', {
				bubbles: true,
				cancelable: true,
				clientX: this.dragLastClientX,
				clientY: this.dragLastClientY,
			});
			this.dispatchingSyntheticDragOver = true;
			try
			{
				el.dispatchEvent(evt);
			}
			finally
			{
				this.dispatchingSyntheticDragOver = false;
			}
		},
		stopDragAutoScroll(): void
		{
			this.dragAutoScrollSpeed = 0;
			if (this.dragAutoScrollRaf !== 0)
			{
				cancelAnimationFrame(this.dragAutoScrollRaf);
				this.dragAutoScrollRaf = 0;
			}
		},
		onCollectionRowDragOver(collection: Collection, event: DragEvent): void
		{
			if (event.dataTransfer?.types?.includes('Files'))
			{
				event.preventDefault();
				this.actions.onFileDragOverCollection(collection);

				return;
			}

			if (this.state.docDragItem)
			{
				this.actions.onDocCollectionDragOver(collection, event);

				return;
			}

			this.actions.onCollectionDragOver(collection, event);
		},
		async onCollectionRowDrop(collection: Collection, event: DragEvent): Promise<void>
		{
			if (event.dataTransfer?.types?.includes('Files'))
			{
				event.preventDefault();
				await this.actions.onFileDropOnCollection(collection, event);

				return;
			}

			if (this.state.docDragItem)
			{
				this.actions.onDocCollectionDrop(collection, event);

				return;
			}

			this.actions.onCollectionDrop(collection, event);
		},
		onRootBranchDragEnter(collection: Collection, event: DragEvent): void
		{
			if (!this.state.docDragItem)
			{
				return;
			}

			this.actions.onDocBranchDragEnter({
				branchElement: event.currentTarget,
				collectionId: collection.id,
				parentId: null,
				nativeEvent: event,
			});
		},
		onRootBranchDragOver(collection: Collection, event: DragEvent): void
		{
			if (!this.state.docDragItem)
			{
				return;
			}

			this.actions.onDocBranchDragOver({
				branchElement: event.currentTarget,
				collectionId: collection.id,
				parentId: null,
				nativeEvent: event,
			});
		},
		onRootBranchDrop(collection: Collection, event: DragEvent): void
		{
			if (!this.state.docDragItem)
			{
				return;
			}

			this.actions.onDocBranchDrop({
				branchElement: event.currentTarget,
				collectionId: collection.id,
				parentId: null,
				nativeEvent: event,
			});
		},
		// The keyboard counterpart of the drag. What moved is said out loud - the row travels under a
		// focus that stays on it, and without a word nothing tells a reader that anything happened at
		// all; an edge of the list is worth saying too, so a key that does nothing is not read as a
		// key that broke.
		async onDocumentMoveByKeyboard({ doc, direction }: Object): Promise<void>
		{
			await queueMove(async () => {
				const result = await this.actions.moveDocumentByKeyboard(doc, direction);
				await this.$nextTick();
				this.restoreMovedRowFocus(doc);
				LiveAnnouncer.announce(documentMoveAnnouncement(result, doc, this.messages), 'assertive');
			});
		},
		// In the application the name is asked in its own sheet, the field of the row stays for the browser.
		async startRenameDocument(doc: Object, rowKey: ?string): Promise<void>
		{
			const port = this.actions.rowSheet ?? null;
			if (this.state?.isMobile !== true || port?.canAskText?.() !== true)
			{
				this.actions.renameDocument(doc, rowKey);

				return;
			}

			const current = String(doc.title ?? '');
			const title = await port.askText({
				title: Loc.getMessage('NOTE_SIDEBAR_ROW_MENU_RENAME') ?? '',
				value: current,
				placeholder: Loc.getMessage('NOTE_SIDEBAR_RENAME_LABEL') ?? '',
				maxLength: 255,
			});
			if (title !== null && title !== current)
			{
				await this.actions.confirmRenameDocument(doc.id, title, doc.collectionId, this.rowRenameOptions(doc));
			}
		},
		// In the mobile layout a rename is kept for "Undo".
		rowRenameOptions(doc: Object): Object | undefined
		{
			const recorder = this.state?.isMobile === true ? this.actions.lastAction?.begin?.('rename', doc) : null;

			return recorder ? { recorder } : undefined;
		},
		// The "..." the window was opened from is where a reader who changed their mind returns. One who
		// moved the article lands on its row in the new place, else on the row it went into, else on the base
		// it went to, else next to the place it left - whatever of it is on screen once the window is gone.
		// A base the sidebar has loaded is opened down to the new place first, a closed one too.
		async openMoveDialogFromRow(
			doc: Object,
			opener: HTMLElement | null = null,
			recorder: Object | null = null,
		): Promise<boolean>
		{
			const fallbacks = rowFallbacks(opener);
			const docLink = (id) => `[data-tree-row][data-doc-id="${Number(id)}"] .tree-title-link`;
			const baseLink = (id) => `.collection-row[data-collection-id="${Number(id)}"] .collection-title-link`;

			return await this.actions.openMoveDocumentDialog?.(doc, {
				opener,
				focusAfterMove: (destination, options) => focusFirstOnScreen([
					docLink(doc.id),
					Number(destination?.parentId) > 0 ? docLink(destination.parentId) : null,
					baseLink(destination?.collectionId),
					...fallbacks,
				], options),
				...(recorder === null ? {} : { recorder }),
			}) === true;
		},
		// An item that takes the row away (archive, delete) is answered only after a confirmation and the
		// server: then the focus goes from the row that is gone to the one next to it, and the result is told.
		// A row that stays (an archived article in the favorites block) keeps the focus on its "...".
		async removeRow(run: () => Promise<boolean>, opener: HTMLElement | null, done: string): Promise<boolean>
		{
			const fallbacks = rowFallbacks(opener);
			const focusMoves = watchFocusMoves();
			let removed = false;
			try
			{
				removed = await run() === true;
				await this.$nextTick();
			}
			finally
			{
				focusMoves.stop();
			}

			if (removed && isRowGone(opener))
			{
				// A focus left on the row while it is still drawn counts as lost, and so does one the platform
				// put back by its history after the row was taken out of the page.
				focusFirstOnScreen(fallbacks, { force: !focusMoves.isPutByReader() });
			}
			else
			{
				focusFirstOnScreen([opener, ...fallbacks]);
			}

			if (removed)
			{
				LiveAnnouncer.announce(done, 'polite');
			}

			return removed;
		},
		restoreMovedRowFocus(doc: Object): void
		{
			restoreRowFocus(`[data-tree-row][data-doc-id="${Number(doc.id)}"] .tree-title-link`);
		},
		// The same second way for the row of a knowledge base: it says it is draggable, and until now
		// the mouse was the only hand that could take it up on that.
		collectionMoveShortcuts(collection: Collection): string | null
		{
			return this.canEditCollection(collection) ? COLLECTION_MOVE_SHORTCUTS : null;
		},
		async onCollectionMoveKeyDown(collection: Collection, event: KeyboardEvent): Promise<void>
		{
			if (!this.canEditCollection(collection) || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey)
			{
				return;
			}

			const direction = COLLECTION_MOVE_BY_KEY[event.key] ?? null;
			if (direction === null)
			{
				return;
			}

			event.preventDefault();

			// A held key would queue a move per repeat, and the row would keep travelling long after
			// the hand let go.
			if (event.repeat)
			{
				return;
			}

			await queueMove(async () => {
				const result = await this.actions.moveCollectionByKeyboard(
					this.displayedCollections,
					collection,
					direction,
				);
				await this.$nextTick();
				restoreRowFocus(`[data-collection-id="${Number(collection.id)}"] .collection-title-link`);
				LiveAnnouncer.announce(this.collectionMoveAnnouncement(result, collection), 'assertive');
			});
		},
		collectionMoveAnnouncement(result: Object | null, collection: Collection): string
		{
			if (result === null)
			{
				return this.messages.keyboardMoveEdge;
			}

			const phrase = result.direction === KeyboardMove.UP
				? this.messages.keyboardCollectionMovedUp
				: this.messages.keyboardCollectionMovedDown
			;

			return String(phrase).replace('#TITLE#', String(collection.name ?? ''));
		},
		onNestedBranchDragEnter(payload: Object): void
		{
			if (!this.state.docDragItem)
			{
				return;
			}

			this.actions.onDocBranchDragEnter(payload);
		},
		onNestedBranchDragOver(payload: Object): void
		{
			if (!this.state.docDragItem)
			{
				return;
			}

			this.actions.onDocBranchDragOver(payload);
		},
		onNestedBranchDrop(payload: Object): void
		{
			if (!this.state.docDragItem)
			{
				return;
			}

			this.actions.onDocBranchDrop(payload);
		},
		isDocDropInsideCollection(collection: Collection): boolean
		{
			const target = this.treeDocDropTarget;
			if (!target)
			{
				return false;
			}

			return (
				target.placement === 'inside'
				&& Number(target.collectionId) === Number(collection.id)
				&& (target.targetId === null || target.targetId === undefined)
			);
		},
		canEditCollection(collection: Collection): boolean
		{
			return this.actions.canEditCollection(collection);
		},
		getCollectionTitle(collection: Collection): string | null
		{
			const title = String(collection?.name ?? '').trim();

			return title === '' ? null : title;
		},
		// A base without an emoji keeps its book.
		collectionEmoji(collection: Collection): string | null
		{
			return Type.isStringFilled(collection?.emoji) ? collection.emoji : null;
		},
		onCollectionDragStart(collection: Collection, event: DragEvent): void
		{
			if (!this.canEditCollection(collection))
			{
				event.preventDefault();

				return;
			}

			this.actions.startCollectionDrag(collection, event);
		},
		isRenamingCollection(collection: Collection): boolean
		{
			return this.state.renamingCollectionId === Number(collection.id);
		},
		onRenameCollectionKeyEnter(event: KeyboardEvent): void
		{
			event.target.blur();
		},
		onRenameCollectionKeyEscape(collection: Collection, event: KeyboardEvent): void
		{
			// The mobile panel closes on an Escape nobody answered, and this one is answered here.
			event?.preventDefault();
			this.renameCollectionCancelled = true;
			const input = this.$refs[`renameCollectionInput-${collection.id}`];
			const el = Array.isArray(input) ? input[0] : input;
			if (el)
			{
				el.blur();
			}
		},
		onRenameCollectionBlur(collection: Collection, event: FocusEvent): void
		{
			if (this.renameCollectionCancelled)
			{
				this.actions.cancelRenameCollection();

				return;
			}

			const value = event.target.value.trim();
			if (!value)
			{
				this.actions.cancelRenameCollection();

				return;
			}

			this.actions.confirmRenameCollection(Number(collection.id), value);
		},
		// Selects the base without expanding it; the chevron does that. Also used by the favorites block.
		onCollectionPlateClick(collection: Collection, origin: string = 'collections'): void
		{
			const id = Number(collection?.id);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			NoteAnalytics.collectionViewed('side_menu');
			this.actions.openCollection(collection, origin);
			if (typeof this.actions.navigateToWorkspace === 'function')
			{
				this.actions.navigateToWorkspace(id);
			}
		},
		collectionHref(collection: Collection): string
		{
			const id = Number(collection?.id);

			return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}workspace/${id}/` : '';
		},
		// `origin` is the section pressed: a base appears in two of them and only that row is highlighted.
		onCollectionTitleClick(collection: Collection, event: MouseEvent, origin: string = 'collections'): void
		{
			if (this.isRenamingCollection(collection))
			{
				return;
			}
			// Let the browser handle modifier keys, middle/right click natively
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
			{
				return;
			}
			event.preventDefault();
			this.onCollectionPlateClick(collection, origin);
		},
		// The row of a base is the first level of the tree of the section, named by the link of the base.
		collectionTreeAttrs(collection: Object): Object
		{
			return {
				role: 'treeitem',
				'aria-level': 1,
				'aria-expanded': String(this.actions.isCollectionExpanded(collection.id)),
				'aria-selected': String(
					this.state.selectedCollectionIdIn('collections') === Number(collection.id) && !this.state.selectedDocId,
				),
				'aria-labelledby': this.collectionNameId(collection),
			};
		},
		collectionNameId(collection: Object): string
		{
			return `note-sidebar-collection-name-${Number(collection?.id)}`;
		},
		// Set before the rows are patched: a row group that finds no move transition stops there instead of
		// measuring every row a batch has shifted. An attribute, not a class: the class list of the root is
		// Vue's to rewrite.
		// Read when a row group renders, not tracked: a row the window lets go while motion is held leaves at
		// once instead of staying drawn for two frames beside the spacer that already took its place.
		isMotionHeld(): boolean
		{
			return this.$el instanceof HTMLElement && this.$el.hasAttribute('data-motion-held');
		},
		holdMotion(): void
		{
			this.motionHolds = (this.motionHolds ?? 0) + 1;
			this.$el.toggleAttribute('data-motion-held', true);
			void this.$nextTick(() => {
				this.motionHolds--;
				if (this.motionHolds === 0 && !this.state.motionSuspended)
				{
					this.$el?.toggleAttribute('data-motion-held', false);
				}
			});
		},
		rootDocsFor(collection: Object): Object[]
		{
			return this.state.getRootDocs(Number(collection?.id));
		},
		// The tooltip of the dot of the collapsed header, laid again whenever the number it tells changes.
		syncSharedHeaderTip(): void
		{
			this.dropSharedHeaderTip();
			const dot = this.$refs.sharedHeaderDot;
			if (this.sharedHeaderTip === '' || !(dot instanceof HTMLElement) || isTouchLayout())
			{
				return;
			}

			this.sharedHeaderTooltip = new Tooltip({ target: dot, content: this.sharedHeaderTip });
		},
		dropSharedHeaderTip(): void
		{
			this.sharedHeaderTooltip?.destroy();
			this.sharedHeaderTooltip = null;
		},
		getSharedMenuItems(): Array<Object>
		{
			return [{
				text: this.messages.sharedMarkAll,
				testId: 'note-sidebar-shared-mark-all',
				onClick: () => {
					void this.actions.markAllSharedSeen();
					// The "..." goes with the dots it takes away, and the focus it got back goes with it: the header
					// takes it instead.
					void this.$nextTick(() => {
						const active = document.activeElement;
						if (!this.sharedMenuVisible && (active === null || active === document.body))
						{
							this.$refs.sharedHeader?.focus();
						}
					});
				},
			}];
		},
		// The same press may have closed the menu it opened, so the state is the one of the button.
		onSharedMenuToggle(): void
		{
			this.sharedMenuOpen = this.$refs.sharedMenu?.expanded === true;
		},
		rootBranchRef(collection: Object): Function
		{
			const id = Number(collection?.id);
			if (!this.rootBranchRefs.has(id))
			{
				this.rootBranchRefs.set(id, (element) => {
					const list = element instanceof HTMLElement ? element : null;
					this.state.branchWindow?.register('collection', id, null, list);
				});
			}

			return this.rootBranchRefs.get(id);
		},
		rootSpacerRef(collection: Object, edge: string): Function
		{
			const id = Number(collection?.id);
			const key = `${id}|${edge}`;
			if (!this.rootBranchRefs.has(key))
			{
				this.rootBranchRefs.set(key, (element) => {
					const spacer = element instanceof HTMLElement ? element : null;
					this.state.branchWindow?.registerSpacer('collection', id, null, edge, spacer);
				});
			}

			return this.rootBranchRefs.get(key);
		},
		isRootBranchStubbed(collection: Object): boolean
		{
			return this.state.branchWindow?.isStubbed('collection', Number(collection?.id), null) === true;
		},
		rootBranchStubStyle(collection: Object): Object
		{
			return { height: `${this.state.branchWindow.stubHeight('collection', Number(collection?.id), null)}px` };
		},
		onToggleSharedSection(): void
		{
			void this.actions.toggleSharedSection();
		},
		onSharedListLeft(): void
		{
			this.sharedListLeaving = false;
		},
		onCollectionsListLeft(): void
		{
			this.collectionsListLeaving = false;
		},
		// Global flat pagination of the accessible tree: pull the next page when the section
		// sentinel scrolls into view (the section can sit above the collections list, so the
		// bottom-of-scroll trigger used for collections would never reach it).
		tryAutoLoadShared(container: HTMLElement): void
		{
			if (
				!this.state.sharedSectionExpanded
				|| !this.state.sharedHasNextPage
				|| this.state.sharedLoading
			)
			{
				return;
			}

			const sentinel = container.querySelector('.js-shared-load-more-sentinel');
			if (!(sentinel instanceof HTMLElement))
			{
				return;
			}

			const containerRect = container.getBoundingClientRect();
			const rect = sentinel.getBoundingClientRect();
			if (rect.bottom < containerRect.top - 24 || rect.top > containerRect.bottom + 24)
			{
				return;
			}

			void this.actions.loadMoreSharedTree();
		},
		syncSharedSentinelObserver(): void
		{
			const observer = this.sharedSentinelObserver;
			if (!observer)
			{
				return;
			}

			// updated() runs on every render of a busy sidebar; skip the DOM query outright whenever
			// the sentinel provably cannot be there.
			const content = this.$refs.sidebarContent;
			const mayExist = content && this.state.sharedHasNextPage;
			const sentinel = mayExist ? content.querySelector('.js-shared-load-more-sentinel') : null;
			if (sentinel === this.observedSharedSentinel)
			{
				return;
			}

			if (this.observedSharedSentinel)
			{
				observer.unobserve(this.observedSharedSentinel);
			}
			this.observedSharedSentinel = sentinel instanceof HTMLElement ? sentinel : null;
			if (this.observedSharedSentinel)
			{
				observer.observe(this.observedSharedSentinel);
			}
			else
			{
				this.sharedSentinelVisible = false;
			}
		},
		// Keeps paging the section while its sentinel stays on screen and nothing showable has
		// arrived yet. One request at a time, and it stops the moment the section shows something,
		// runs out of cursor, gets collapsed, or is scrolled out of view — so an empty section
		// reaches its first visible branch without ever putting a burst on the wire.
		async pumpSharedSection(): Promise<void>
		{
			if (this.sharedPumpRunning)
			{
				return;
			}

			this.sharedPumpRunning = true;
			try
			{
				while (
					this.sharedSentinelVisible
					&& this.state.sharedSectionExpanded
					&& this.state.sharedHasNextPage
					&& this.state.sharedDocuments.length === 0
				)
				{
					const cursorBefore = this.state.sharedCursor;
					// eslint-disable-next-line no-await-in-loop
					await this.actions.loadMoreSharedTree();
					// eslint-disable-next-line no-await-in-loop
					await this.$nextTick();
					this.syncSharedSentinelObserver();

					// No movement means the call declined to run — a load was already in flight. Its
					// completion re-arms the pump through the sharedLoading watcher; spinning here
					// would just burn frames.
					if (this.state.sharedCursor === cursorBefore)
					{
						break;
					}
				}
			}
			finally
			{
				this.sharedPumpRunning = false;
			}
		},
		// Per-branch pagination inside the accessible tree. Root branches paginate through the
		// section sentinel above, so only nested (data-parent-id numeric) sentinels are handled.
		tryAutoLoadSharedChildren(container: HTMLElement): void
		{
			if (!this.state.sharedSectionExpanded)
			{
				return;
			}

			const sentinels = container.querySelectorAll('.js-doc-load-more-sentinel[data-tree-namespace="shared"]');
			if (sentinels.length === 0)
			{
				return;
			}

			const containerRect = container.getBoundingClientRect();
			for (const sentinel of sentinels)
			{
				if (!this.isTreeSentinel(sentinel))
				{
					continue;
				}

				const rect = sentinel.getBoundingClientRect();
				if (rect.bottom < containerRect.top - 24 || rect.top > containerRect.bottom + 24)
				{
					continue;
				}

				const collectionId = Number(sentinel.dataset.collectionId);
				const parentId = Number(sentinel.dataset.parentId);
				if (
					!Number.isFinite(collectionId) || collectionId <= 0
					|| !Number.isFinite(parentId) || parentId <= 0
				)
				{
					continue;
				}

				if (
					!this.state.hasNextSharedChildren(collectionId, parentId)
					|| this.state.isSharedChildrenLoading(collectionId, parentId)
				)
				{
					continue;
				}

				void this.actions.loadMoreSharedChildren({ collectionId, id: parentId });

				break;
			}
		},
	},
	template: `
		<aside
			class="sidebar"
			data-testid="note-sidebar-root"
			:class="{ 'is-collapsed': state.sidebarCollapsed, 'is-dragging': isAnyDragActive() }"
			:style="{ '--note-sidebar-width': \`\${state.sidebarEffectiveWidth}px\` }"
			:aria-label="landmarkLabel"
			@mouseover="onRowHoverChange"
			@mouseleave="onRowHoverChange"
			@dragstart="onRowDragStart"
			@focusin="onRowFocusChange"
			@focusout="onRowFocusChange"
		>
			<SidebarRail
				v-if="state.sidebarCollapsed"
				:state="state"
				:actions="actions"
				:messages="messages"
				@expand="onRailExpand"
				@open-search="onOpenSearch"
			/>
			<SidebarSearchRow
				ref="searchRow"
				:state="state"
				:actions="actions"
				@open-search="onOpenSearch"
			/>
			<div
				class="sidebar-layout"
				@dragenter="actions.onSidebarFileDragEnter($event)"
				@dragleave="actions.onSidebarFileDragLeave($event)"
				@dragover="onContentDragOver($event)"
				@drop="onContentDrop($event)"
			>
				<div
					class="sidebar-content"
					ref="sidebarContent"
					@scroll.passive="onSidebarContentScroll"
				>
					<div class="sidebar-sections">
						<FavoritesSection
							v-if="personalSectionsVisible"
							ref="favoritesSection"
							:state="state"
							:actions="actions"
							:messages="messages"
							:selected-doc-id="state.selectedDocIdIn('favorites')"
							:selected-collection-id="state.selectedCollectionIdIn('favorites')"
							:is-document-favorite="isDocumentFavorite"
							:toggle-document-favorite="toggleDocumentFavorite"
							@open="onOpenFavorite"
						/>
						<template v-if="sharedSectionVisible">
							<button
								type="button"
								class="sidebar-section-header"
								:title="state.sharedSectionExpanded ? messages.collapseShared : messages.expandShared"
								:aria-expanded="String(state.sharedSectionExpanded)"
								:class="{ 'sidebar-section-header--new': sharedHeaderDot }"
								ref="sharedHeader"
								:aria-describedby="sharedHeaderDot ? 'note-sidebar-shared-new-tip' : null"
								data-testid="note-sidebar-shared-section"
								@click="onToggleSharedSection()"
							>
								<!-- The description of the header: out of its name, read by the reference. -->
								<visually-hidden
									v-if="sharedHeaderDot"
									id="note-sidebar-shared-new-tip"
									aria-hidden="true"
								>{{ sharedNewTip }}</visually-hidden>
								<span class="sidebar-section-header__icon sidebar-section-header__icon--shared" aria-hidden="true">
									<BIcon name="o-forward" :size="22" color="var(--ui-color-accent-main-primary)" />
								</span>
								<span id="note-sidebar-section-title-shared" class="sidebar-section-header__title">{{ messages.sharedWithMe }}</span>
								<span
									v-if="sharedHeaderDot"
									ref="sharedHeaderDot"
									class="tree-row__new-dot"
									aria-hidden="true"
								></span>
								<BIcon
									class="sidebar-section-header__chevron"
									:name="sharedChevron"
									:size="16"
									color="var(--ui-color-base-1)"
									aria-hidden="true"
								/>
							</button>
							<!-- The header is a button itself, so its "..." stands next to it, over its right end. It is
							     never there with the line of an empty section, which follows the header. -->
							<div
								v-if="sharedMenuVisible"
								class="sidebar-section-more"
								:class="{ 'is-open': sharedMenuOpen }"
							>
								<span class="sidebar-section-more__box">
									<ActionMenuButton
										ref="sharedMenu"
										class="row-action-btn"
										:get-items="getSharedMenuItems"
										menu-key="shared-section"
										:service="rowMenuService"
										:aria-label="messages.sharedMenuAria"
										:size="20"
										test-id="note-sidebar-shared-menu"
										@open="onSharedMenuToggle"
										@close="sharedMenuOpen = false"
									/>
								</span>
							</div>
							<div
								v-if="sharedEmptyLine"
								class="sidebar-muted sidebar-muted--flow"
							>{{ messages.emptyShared }}</div>
							<!-- The hooks fall through to the transition inside, next to its own. -->
							<ExpandTransition
								:loading="state.sharedLoading && !state.sharedDocuments.length"
								@after-leave="onSharedListLeft"
								@leave-cancelled="onSharedListLeft"
							>
							<div
								v-if="sharedListShown"
								class="collection-list shared-list"
							>
							<ScrollArea modifier="shared" tree-labelled-by="note-sidebar-section-title-shared" @scroll.passive="onTreeAreaScroll">
							<template #beside>
								<div
									v-if="isSharedEmpty"
									class="sidebar-muted sidebar-muted--flow"
								>{{ messages.emptyShared }}</div>
							</template>
								<div v-if="state.sharedLoading && !state.sharedDocuments.length" class="sidebar-muted">
									<SidebarLoader :level="0" :tree-level="1" />
								</div>
								<ul class="tree-branch" role="none">
									<tree-node
										v-for="doc in state.sharedDocuments"
										:key="doc.id"
										:doc="doc"
										:level="0"
										:selected-doc-id="state.selectedDocIdIn('shared')"
										:expanded-docs="state.expandedDocs"
										:get-children="state.getSharedChildren"
										:is-loading-children="state.isSharedChildrenLoading"
										:has-next-children="state.hasNextSharedChildren"
										:can-edit-document="actions.canEditSharedDocument"
										:can-manage-document="actions.canManageSharedDocument"
										:is-document-favorite="isDocumentFavorite"
										:toggle-document-favorite="toggleDocumentFavorite"
										:notify-state-of="sharedNotifyState"
										:toggle-notify="onToggleSharedNotify"
										:messages="messages"
										tree-namespace="shared"
										@toggle="actions.toggleSharedDoc"
										@open="actions.openDocumentFromTree($event, 'shared')"
										@prefetch-children="actions.prefetchSharedDocumentChildren"
										@load-more="actions.loadMoreSharedChildren"
									/>
								</ul>
								<div
									v-if="state.sharedHasNextPage"
									class="doc-load-more-sentinel js-shared-load-more-sentinel"
									aria-hidden="true"
								/>
							</ScrollArea>
							</div>
							</ExpandTransition>
							<div class="sidebar-section-divider" aria-hidden="true"></div>
						</template>
						<div class="sidebar-section-header">
							<button
								type="button"
								class="sidebar-section-header__toggle"
								:title="state.collectionsSectionExpanded ? messages.collapseCollections : messages.expandCollections"
								:aria-expanded="String(state.collectionsSectionExpanded)"
								data-testid="note-sidebar-collections-section"
								@click="actions.toggleCollectionsSection()"
							>
								<span class="sidebar-section-header__icon note-collection-glyph" aria-hidden="true"></span>
								<span id="note-sidebar-section-title-collections" class="sidebar-section-header__title">{{ messages.collections }}</span>
							</button>
							<span v-if="canCreateCollection" class="sidebar-section-header__create">
								<button
									type="button"
									class="row-action-btn"
									:title="messages.createCollection"
									:aria-label="messages.createCollection"
									data-testid="note-sidebar-collections-create"
									@click.stop="actions.createCollection()"
								>
									<BIcon name="plus-l" :size="20" />
								</button>
							</span>
							<BIcon
								class="sidebar-section-header__chevron"
								:name="collectionsChevron"
								:size="16"
								color="var(--ui-color-base-1)"
								aria-hidden="true"
							/>
						</div>
						<div
							v-if="collectionsEmptyLine"
							class="sidebar-muted sidebar-muted--flow"
						>{{ messages.emptyCollections }}</div>
						<ExpandTransition
							:loading="displayedLoading && !displayedCollections.length"
							@after-leave="onCollectionsListLeft"
							@leave-cancelled="onCollectionsListLeft"
						>
						<div
							v-if="collectionsListShown"
							class="collection-list"
							@dragover="actions.onCollectionListDragOver($event)"
							@drop="actions.onCollectionListDrop($event)"
						>
						<ScrollArea modifier="collections" tree-labelled-by="note-sidebar-section-title-collections" @scroll.passive="onTreeAreaScroll">
						<template #beside>
							<div
								v-if="isCollectionsEmpty"
								class="sidebar-muted sidebar-muted--flow"
							>{{ messages.emptyCollections }}</div>
						</template>
							<div v-if="displayedLoading && !displayedCollections.length" class="sidebar-muted">
								<SidebarLoader :level="0" :tree-level="1" />
							</div>
							<div v-else>
								<!-- Move-only group: a knowledge base dragged to another place travels there, the
								     same as a document row and a row of the favorites block. -->
								<TransitionGroup name="sidebar-row">
								<div
									v-for="collection in displayedCollections"
									:key="collection.id"
									class="collection-item"
									:class="{ 'is-collection-drop-after': isCollectionDropAfterExpanded(collection) }"
								>
									<div
										class="collection-row"
										:data-collection-id="collection.id"
										:class="[
										{ 'is-active': state.selectedCollectionIdIn('collections') === Number(collection.id) && !state.selectedDocId },
										collectionDropClass(collection),
										{ 'is-drop-inside': isDocDropInsideCollection(collection) || isFileDropInsideCollection(collection) },
										{ 'is-drag-source': state.collectionDragItem && state.collectionDragItem.id === Number(collection.id) },
										{
											'has-actions': canEditCollection(collection)
												&& !isRenamingCollection(collection),
										},
										{ 'is-row-menu-open': openCollectionMenuId === Number(collection.id) }
										]"
										v-bind="collectionTreeAttrs(collection)"
										:draggable="canEditCollection(collection)"
										@mouseenter="actions.prefetchCollectionChildren(collection)"
										@dragstart="onCollectionDragStart(collection, $event)"
										@dragover="onCollectionRowDragOver(collection, $event)"
										@drop="onCollectionRowDrop(collection, $event)"
										@dragend="actions.endCollectionDrag"
									>
									<span class="collection-row__pill" aria-hidden="true"><span class="collection-row__pill-fill"></span></span>
									<span
										class="collection-link"
										:title="isRenamingCollection(collection) ? null : getCollectionTitle(collection)"
									>
										<button
											v-if="!isRenamingCollection(collection)"
											type="button"
											class="collection-disclosure"
											data-tree-toggle
											:class="{ 'is-expanded': actions.isCollectionExpanded(collection.id) }"
											:aria-label="actions.isCollectionExpanded(collection.id) ? messages.collapseSharedContainer : messages.expandSharedContainer"
											:aria-expanded="String(actions.isCollectionExpanded(collection.id))"
											@click.stop="actions.toggleCollectionExpanded(collection, { deep: $event.shiftKey })"
										>
											<BIcon name="chevron-right-l" :size="16" color="var(--ui-color-base-1)" />
										</button>
										<span
											v-if="collectionEmoji(collection)"
											class="collection-row__icon collection-row__emoji"
											aria-hidden="true"
										>{{ collectionEmoji(collection) }}</span>
										<span v-else class="collection-row__icon note-collection-glyph" aria-hidden="true"></span>
										<input
											v-if="isRenamingCollection(collection)"
											:id="collectionNameId(collection)"
											class="collection-title-input"
											type="text"
											:value="collection.name"
											@keydown.enter="onRenameCollectionKeyEnter($event)"
											@keydown.escape="onRenameCollectionKeyEscape(collection, $event)"
											@blur="onRenameCollectionBlur(collection, $event)"
											@click.stop
											:ref="'renameCollectionInput-' + collection.id"
										/>
										<span v-else class="row-title">
											<a
												:id="collectionNameId(collection)"
												class="collection-title collection-title-link"
												data-kb-name
												data-tree-focus
												:href="collectionHref(collection)"
												:aria-keyshortcuts="collectionMoveShortcuts(collection)"
												draggable="false"
												@click="onCollectionTitleClick(collection, $event)"
												@keydown="onCollectionMoveKeyDown(collection, $event)"
											>{{ collection.name }}</a>
											<span class="row-title__clip" aria-hidden="true"></span>
											<span class="row-title__cover" aria-hidden="true"></span>
										</span>
									</span>
									<div v-if="!isRenamingCollection(collection)" class="collection-actions-anchor">
									<div class="collection-actions">
										<button
											v-if="canEditCollection(collection) && !state.isMobile"
											class="row-action-btn"
											type="button"
											:title="messages.createDocument"
											:aria-label="messages.createDocument"
											@click.stop="actions.createDocumentForCollection(collection)"
										>
											<BIcon name="plus-l" :size="20" />
										</button>
										<CollectionRowMenu
											v-if="hasCollectionRowMenu"
											class="row-action-btn row-action-btn--menu"
											:collection="collectionRowMenuTarget(collection)"
											:is-favorite="isCollectionFavorite(collection)"
											:toggle-favorite="() => toggleCollectionFavorite(collection)"
											:create-document="collectionMenuCreate(collection)"
											:menu-key="'collections:collection:' + collection.id"
											@open="openCollectionMenuId = Number(collection.id)"
											@close="onCollectionMenuClose(collection)"
										/>
										<button
											v-else-if="personalSectionsVisible && !state.isMobile"
											class="row-action-btn row-action-btn--favorite"
											:class="{ 'is-on': isCollectionFavorite(collection) }"
											type="button"
											:title="collectionFavoriteLabel(collection)"
											:aria-label="collectionFavoriteLabel(collection)"
											:aria-pressed="isCollectionFavorite(collection).toString()"
											@click="onToggleCollectionFavorite(collection, $event)"
										>
											<BIcon :name="isCollectionFavorite(collection) ? 's-favorite' : 'o-favorite'" :size="16" />
										</button>
									</div>
									</div>
									</div>
									<ExpandTransition :loading="state.isRootLoading(collection.id)">
									<div
										v-if="actions.isCollectionExpanded(collection.id)"
										class="collection-tree"
									>
										<ul
											:ref="rootBranchRef(collection)"
											class="tree-branch"
											role="group"
											@dragenter="onRootBranchDragEnter(collection, $event)"
											@dragover.stop="onRootBranchDragOver(collection, $event)"
											@drop.stop="onRootBranchDrop(collection, $event)"
										>
											<li
												v-if="isRootBranchStubbed(collection)"
												class="tree-branch__stub"
												:style="rootBranchStubStyle(collection)"
												aria-hidden="true"
											></li>
											<template v-else>
											<li
												v-if="rootBranchRows[collection.id].head > 0"
												:ref="rootSpacerRef(collection, 'head')"
												class="tree-branch__stub"
												:style="{ height: rootBranchRows[collection.id].head + 'px' }"
												aria-hidden="true"
											></li>
											<!-- Move-only group: see the branch of TreeNode. -->
											<TransitionGroup name="sidebar-row" :css="!isMotionHeld()">
											<tree-node
												v-for="doc in rootBranchRows[collection.id].rows"
												:key="doc.id"
												:doc="doc"
												:gap-before="rootBranchRows[collection.id].gaps[doc.id] ?? 0"
												:gap-ref="rootSpacerRef(collection, 'gap:' + doc.id)"
												:level="1"
												:selected-doc-id="state.selectedDocIdIn('collections')"
												:expanded-docs="state.expandedDocs"
												:get-children="childrenGetter"
												:is-loading-children="state.isLoadingChildren"
												:has-next-children="state.hasNextChildren"
												:can-edit-document="actions.canEditDocument"
												:can-manage-document="actions.canManageDocument"
												:is-document-favorite="isDocumentFavorite"
												:toggle-document-favorite="toggleDocumentFavorite"
												:messages="messages"
												:doc-drag-item="treeDocDragItem"
												:doc-drop-target="treeDocDropTarget"
												:file-drop-target="state.fileDropTarget"
												:renaming-doc-id="state.renamingDocId"
												@toggle="actions.toggleDoc"
												@open="actions.openDocumentFromTree($event, 'collections')"
												@prefetch-children="actions.prefetchDocumentChildren"
												@load-more="actions.loadMoreChildren"
												@create-child="actions.createChildDocument"
												@rename-doc="actions.renameDocument"
												@delete-doc="actions.deleteDocument"
												@start-drag="actions.startDocDrag($event.doc, $event.nativeEvent)"
												@move-by-keyboard="onDocumentMoveByKeyboard($event)"
												@branch-drag-enter="onNestedBranchDragEnter($event)"
												@branch-drag-over="onNestedBranchDragOver($event)"
												@branch-drop="onNestedBranchDrop($event)"
												@end-drag="actions.endDocDrag"
												@confirm-rename-doc="actions.confirmRenameDocument($event.doc.id, $event.title, $event.doc.collectionId)"
												@cancel-rename-doc="actions.cancelRenameDocument()"
												@file-drag-over="actions.onFileDragOverDocument($event.doc)"
												@file-drop="actions.onFileDropOnDocument($event.doc, $event.nativeEvent)"
											/>
											</TransitionGroup>
											<li
												v-if="rootBranchRows[collection.id].tail > 0"
												:ref="rootSpacerRef(collection, 'tail')"
												class="tree-branch__stub"
												:style="{ height: rootBranchRows[collection.id].tail + 'px' }"
												aria-hidden="true"
											></li>
											<li v-if="state.isRootLoading(collection.id)" class="sidebar-muted" role="none">
												<SidebarLoader :level="1" :tree-level="2" />
											</li>
											<li
												v-if="state.hasRootNextPage(collection.id)"
												class="doc-load-more-sentinel js-doc-load-more-sentinel"
												:data-collection-id="collection.id"
												data-parent-id="root"
												role="none"
												aria-hidden="true"
											/>
											</template>
										</ul>
									</div>
									</ExpandTransition>
								</div>
								</TransitionGroup>
								<div v-if="displayedLoading && displayedCollections.length" class="sidebar-muted">
									<SidebarLoader :level="0" :tree-level="1" />
								</div>
							</div>
						</ScrollArea>
						</div>
						</ExpandTransition>
				</div>
				<div v-if="state.isMobile && pinnedRows.length" class="sidebar-pinned sidebar-pinned--inline">
					<div class="sidebar-section-divider" aria-hidden="true"></div>
					<button
						v-for="row in pinnedRows"
						:key="row.id"
						type="button"
						class="sidebar-fixed-row"
						:class="{ 'is-active': row.active }"
						:title="row.title"
						:data-testid="row.testId"
						@click="row.open()"
					>
						<BIcon
							class="sidebar-fixed-row__icon"
							:name="row.icon"
							:size="22"
							color="var(--ui-color-accent-main-primary)"
						/>
						<span class="sidebar-fixed-row__title">{{ row.title }}</span>
					</button>
				</div>
				</div>
			</div>
			<!-- Pinned below the lists; on the tree screen the same rows end the scrolled list (see above). -->
			<div v-if="!state.isMobile && pinnedRows.length" class="sidebar-pinned">
				<div class="sidebar-section-divider" aria-hidden="true"></div>
				<button
					v-for="row in pinnedRows"
					:key="row.id"
					type="button"
					class="sidebar-fixed-row"
					:class="{ 'is-active': row.active }"
					:title="row.title"
					:data-testid="row.testId"
					@click="row.open()"
				>
					<BIcon
						class="sidebar-fixed-row__icon"
						:name="row.icon"
						:size="22"
						color="var(--ui-color-accent-main-primary)"
					/>
					<span class="sidebar-fixed-row__title">{{ row.title }}</span>
				</button>
			</div>
			<SidebarFooter
				:state="state"
				:actions="actions"
				:theme-actions="themeActions"
				@toggle-collapsed="onToggleSidebarCollapsed"
			/>
			<!-- The pointer being over the handle is published on the body, because the line it lights up
			     runs higher than this panel: the header draws its own half of the same boundary and cannot
			     be reached from inside here by a selector. -->
			<div
				v-if="!state.sidebarCollapsed"
				class="sidebar-resizer"
				role="separator"
				aria-orientation="vertical"
				:aria-label="messages.resizeSidebar"
				@mousedown="onSidebarResizeStart"
				@mouseenter="onSidebarResizeHover(true)"
				@mouseleave="onSidebarResizeHover(false)"
			></div>
		</aside>
	`,
};

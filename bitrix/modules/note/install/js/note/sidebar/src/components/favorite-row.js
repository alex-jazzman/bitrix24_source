import { Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import {
	hasSubscriptionSurface,
	isShippedSubscriptionMode,
	SubscriptionBellView,
	SUBSCRIPTION_MODE_MUTED,
	SUBSCRIPTION_MODE_SUBTREE,
	SUBSCRIPTION_SCOPE_COLLECTION,
	SUBSCRIPTION_SCOPE_DOCUMENT,
} from 'note.ui.document-history';
import { ActionMenuButton } from 'note.ui.action-menu';

import { KeyboardMove } from '../application/keyboard-move-service';
import {
	buildDocumentRowMenu,
	buildRowMenuMessages,
	canMoveFavoriteNested,
	resolveRowRights,
	toActionMenuItems,
} from '../application/row-menu/build-document-row-menu';
import { toRowSheetSpec } from '../application/row-menu/build-row-sheet';
import { FAVORITES_MODE_FAVORITES, FAVORITES_MODE_NOTIFICATIONS } from '../domain/sidebar-store/shared/constants';
import { favoriteKey } from '../domain/sidebar-store/shared/keys';
import { documentMoveAnnouncement } from '../utils/move-announcement';
import { restoreRowFocus } from '../utils/row-focus';
import { rowMenuLabel, settleRowSwitch } from '../utils/row-result';
import { createLongPress } from '../utils/long-press';
import { focusRenameField, isApplyingEnter } from '../utils/rename-field';
import { queueMove } from '../utils/move-queue';
import { CollectionRowMenu } from './collection-row-menu';
import { ExpandTransition } from './expand-transition';
import { SidebarLoader } from './sidebar-loader';
import { indentStepFor, isTouchScreen, recordSwitch, TreeNode } from './tree-node';

// The order of the block is the reader's own, and until now it could only be changed by dragging.
const MOVE_BY_KEY = Object.freeze({
	ArrowUp: KeyboardMove.UP,
	ArrowDown: KeyboardMove.DOWN,
});
const MOVE_SHORTCUTS = 'Control+Shift+ArrowUp Control+Shift+ArrowDown';

// What a branch row with no record of its own reads as - see nestedNotifyState.
// A row of the block has no id of its own that is unique on the page: the same article may stand twice.
let nameIdSequence = 0;

function nextNameId(): string
{
	nameIdSequence += 1;

	return `note-sidebar-favorite-name-${nameIdSequence}`;
}

const NESTED_NOTIFY_EMPTY = Object.freeze({
	subscribed: false,
	mode: null,
	muted: false,
	inherited: false,
});

// One row of the favorites block. The row carries no URL - the address is built here,
// exactly as it is for every other tree row. A row with nested documents opens into its branch: the
// branch is read from the namespace the server named in expandVia, and drawn by the tree's own row
// component so nested rows behave like tree rows, stars included.
export const FavoriteRow = {
	name: 'FavoriteRow',
	components: {
		ActionMenuButton,
		BIcon,
		CollectionRowMenu,
		ExpandTransition,
		SidebarLoader,
		SubscriptionBellView,
		TreeNode,
	},
	props: {
		item: { type: Object, required: true },
		state: { type: Object, required: true },
		actions: { type: Object, required: true },
		messages: { type: Object, required: true },
		isActive: { type: Boolean, default: false },
		// Design-system context for the teleported depth popover - see FavoritesSection.
		popoverClass: { type: String, default: '' },
		// The star of a nested row: one implementation, handed down from the sidebar root the same way
		// the tree hands it to TreeNode.
		isDocumentFavorite: { type: Function, required: true },
		toggleDocumentFavorite: { type: Function, required: true },
	},
	inject: {
		noteScheduleTreeMetrics: { default: null },
		// The base of the addresses of the circuit the shell runs in; the combat one by
		// default, so nothing changes where no base is provided.
		noteRouterBase: { default: '/note/' },
		// The "..." menu in place of the star and the bell - see TreeNode.
		noteRowMenu: { default: null },
		noteIndentStep: { default: null },
		noteRename: { default: null },
		noteIsMobile: { default: null },
		// The sheet of the row in the mobile layout - see TreeNode.
		noteRowSheet: { default: null },
	},
	// The rows of the branch read the state of this row for their menus, and key them by its place.
	provide(): Object
	{
		return {
			noteRowStates: () => ({
				collectionArchived: this.item?.collectionArchived === true,
				rightsPending: this.item?.rightsPending === true,
			}),
			noteRowMenuScope: () => this.rowMenuScope,
		};
	},
	data()
	{
		return {
			isRowMenuOpen: false,
			nameId: nextNameId(),
			renameCancelled: false,
			renameSaving: false,
			renameReturnFocus: false,
			renameAfterSheet: false,
		};
	},
	// The same pair of hooks a tree row keeps, and for the same reason: the title is capped against the
	// visible right edge by a measure pass in the sidebar root, and only the row knows when it appeared
	// or when its controls changed width. Rows of the block change without the root re-rendering - a
	// page loaded, the mode switched - and an uncapped title runs on under the star.
	mounted(): void
	{
		this.noteScheduleTreeMetrics?.();
		this.syncLongPress();
	},
	beforeUnmount(): void
	{
		this.unbindLongPress?.();
		this.unbindLongPress = null;
		this.stopRenameFocus?.();
	},
	updated(): void
	{
		this.noteScheduleTreeMetrics?.();
	},
	emits: ['open'],
	computed: {
		Outline: (): typeof Outline => Outline,
		Solid: (): typeof Solid => Solid,
		isCollection(): boolean
		{
			return this.item.entityType === 'collection';
		},
		// Without an emoji a base keeps its book and an article its file.
		rowEmoji(): string | null
		{
			return Type.isStringFilled(this.item.emoji) ? this.item.emoji : null;
		},
		// Which of the two lists this row stands in (STATE-01). The rows are the same component in both,
		// and what the mode changes is what the row may be DONE to: the notifications list carries no
		// membership of the favorites and no order of its own.
		isNotificationsMode(): boolean
		{
			return this.state.favorites.mode === FAVORITES_MODE_NOTIFICATIONS;
		},
		href(): string
		{
			const id = Number(this.item?.entityId);
			if (!Number.isFinite(id) || id <= 0)
			{
				return '';
			}

			return this.isCollection
				? `${this.noteRouterBase}workspace/${id}/`
				: `${this.noteRouterBase}document/${id}/`
			;
		},
		// Scope the row's subscription is written in: the map of shipped modes is read per scope, and
		// a knowledge base and a document are two different scopes of it.
		notifyScope(): string
		{
			return this.isCollection ? SUBSCRIPTION_SCOPE_COLLECTION : SUBSCRIPTION_SCOPE_DOCUMENT;
		},
		// MODES-01 / Q-1: a direct row in a shipped mode, and only that. A row of a mode outside the
		// shipping delivers nothing, so reading it as on would promise notifications that never arrive -
		// it reads as off instead, and one press rewrites it into the shipped mode (set() upserts).
		// Derived from the row's own fields rather than taken from the DTO's `notified`, which the
		// server now answers by this very rule: a page cached before the rule changed still draws right.
		isNotified(): boolean
		{
			return this.item?.notify?.subscribed === true
				&& isShippedSubscriptionMode(this.notifyScope, this.item?.notify?.mode)
			;
		},
		notifyLabel(): string
		{
			if (this.isMuted)
			{
				return this.messages.notifyOn;
			}

			return this.isNotified ? this.messages.notifyOff : this.messages.notifyOn;
		},
		// Coverage from above is a state of the row only while `muted` is shipped: the inherited and muted
		// layouts of the control exist to suppress that coverage, and coverage nothing can suppress has
		// nothing to offer. Read from the map, like the gate of the nested rows and the one of the bell of
		// the activity line, so returning `muted` to the shipping brings the state back by itself - same
		// rule and same terms as SubscriptionBellComponent.isCovered.
		isCovered(): boolean
		{
			return this.item?.notify?.inherited === true
				&& isShippedSubscriptionMode(this.notifyScope, SUBSCRIPTION_MODE_MUTED)
			;
		},
		// Only while there is coverage to suppress: the negative row survives the covering subscription
		// being switched off, and on its own it mutes nothing (same rule in SubscriptionBellView), so a
		// mute outside the shipping reads as plain "off" instead of drawing a third state `aria-pressed`
		// has no way to tell apart.
		isMuted(): boolean
		{
			return this.item?.notify?.muted === true && this.isCovered;
		},
		notifyIcon(): string
		{
			if (this.isMuted)
			{
				return Outline.NOTIFICATION_OFF;
			}

			return this.isNotified ? Solid.NOTIFICATION : Outline.NOTIFICATION;
		},
		// The star of the row. A row of the favorites list is in it by construction; a row of the
		// notifications list may or may not be, and the answer is the index every list and the tree
		// share (fed from `isFavorite` of DTO-01, so a page nobody loaded cannot make it read false).
		isFavoriteRow(): boolean
		{
			return !this.isNotificationsMode
				|| this.state.favorites.isFavorite(this.item.entityType, Number(this.item.entityId))
			;
		},
		// Bootstrap flag off the sidebar root state - with the notifications option off the block has
		// no bells at all, neither on its rows nor inside their branches.
		notificationsEnabled(): boolean
		{
			return this.state.notificationsEnabled === true;
		},
		// MODES-01: a bell is offered only where the shipping has a mode to write and the option
		// leaves the feature on. An article is followed with `self`, so its row carries one; a
		// knowledge base is subscribed with `all` alone and `all` is not shipped, so its row carries
		// no bell whatever the option says. Read from the policy, so widening the shipping brings the
		// bell back without touching this component.
		hasNotifyBell(): boolean
		{
			return hasSubscriptionSurface(this.notifyScope, this.notificationsEnabled);
		},
		// A row with nested documents has a depth to choose, so its bell opens the popover of
		// the editor. Everything else - a document with nothing under it, a knowledge base - is one press.
		// A depth is a `subtree` row, and while that mode is not shipped there is nothing to choose: the
		// row takes the plain toggle form the block already has.
		hasNotifyDepth(): boolean
		{
			return !this.isCollection
				&& this.item?.hasChildren === true
				&& isShippedSubscriptionMode(SUBSCRIPTION_SCOPE_DOCUMENT, SUBSCRIPTION_MODE_SUBTREE)
			;
		},
		// The state surface the control draws from. The control is presentational and normalizes nothing
		// itself, so both of its hosts owe it the same shape, already brought to the shipped modes: this
		// is SubscriptionBellComponent.bellState written over the DTO of the row instead of over the
		// component's own fields. Handing the raw `notify` over instead would let a row of an unshipped
		// mode light the bell up here while the activity line reads the very same row as off.
		bellState(): Object
		{
			const notify = this.item?.notify ?? null;
			const inherited = notify?.inherited === true;

			return {
				mode: this.isNotified ? String(notify?.mode || '') : null,
				subscribed: this.isNotified,
				muted: this.isMuted,
				inherited: this.isCovered,
				inheritedSource: inherited ? String(notify?.inheritedSource || '') : null,
				inheritedTitle: inherited ? String(notify?.inheritedTitle || '') : '',
			};
		},
		isNotifySaving(): boolean
		{
			return this.state.favorites.isNotifyPending(this.item.entityType, Number(this.item.entityId));
		},
		// hasChildren is the whole answer about the chevron of a document; a branch already read
		// keeps it after the last child left, so the row can still be closed. A knowledge base carries its
		// chevron whether it holds anything or not - the row it has in the knowledge-bases block does, and
		// one base is not to be drawn two ways in one panel.
		canExpand(): boolean
		{
			return this.isCollection || this.item?.hasChildren === true || this.children.length > 0;
		},
		// A row of the block is the first level of the favorites tree, named by its title link.
		rowTreeAttrs(): Object
		{
			return {
				role: 'treeitem',
				'aria-level': 1,
				'aria-expanded': this.canExpand ? String(this.isExpanded) : null,
				'aria-selected': String(this.isActive),
				'aria-labelledby': this.nameId,
			};
		},
		isExpanded(): boolean
		{
			return this.state.favorites.isExpanded(this.item.entityType, Number(this.item.entityId));
		},
		expandLabel(): string
		{
			return this.isExpanded ? this.messages.favoriteCollapse : this.messages.favoriteExpand;
		},
		// [P2] Scope of every expansion inside this row's branch. A document starred twice - as a row of
		// its own and as a descendant of another row - must open in one place without opening in the
		// other, and the scope is what tells the two places apart (see favoriteExpandKey).
		rowScope(): string
		{
			return favoriteKey(this.item.entityType, Number(this.item.entityId));
		},
		// Expansion of the documents inside THIS branch, in the shape TreeNode reads it.
		branchExpandedDocs(): Object
		{
			return this.state.favorites.expandedDocsByRow[this.rowScope] ?? {};
		},
		// expandVia: a document seen only through a personal grant lives in the accessible-tree
		// namespace, and the regular branch action would turn its owner down.
		isSharedBranch(): boolean
		{
			return !this.isCollection && this.item?.expandVia === 'accessibleTree';
		},
		// A knowledge base opens its root branch, a document its own.
		branchCollectionId(): number
		{
			return Number(this.isCollection ? this.item.entityId : this.item.collectionId);
		},
		branchParentId(): number | null
		{
			return this.isCollection ? null : Number(this.item.entityId);
		},
		children(): Object[]
		{
			return this.getBranchChildren(this.branchCollectionId, this.branchParentId);
		},
		// A nested row is moved within this branch alone.
		dragBoundary(): Object
		{
			return {
				scope: this.rowScope,
				collectionId: this.branchCollectionId,
				parentId: this.branchParentId,
			};
		},
		// The drag and its target reach the branch only while the drag is of this branch: the same article may
		// stand in another branch of the block and in the tree, and only the place it was picked up in shows it.
		branchDocDragItem(): Object | null
		{
			const item = this.state.docDragItem;

			return item?.boundary?.scope === this.rowScope ? item : null;
		},
		branchDocDropTarget(): Object | null
		{
			const target = this.state.docDropTarget;

			return target?.scope === this.rowScope ? target : null;
		},
		isBranchLoading(): boolean
		{
			return this.isBranchChildrenLoading(this.branchCollectionId, this.branchParentId);
		},
		hasNextBranchPage(): boolean
		{
			return this.hasNextBranchChildren(this.branchCollectionId, this.branchParentId);
		},
		// The top-level row of the block owns no scope: its place IS the scope of everything below it.
		branchError(): string | null
		{
			return this.state.favorites.branchError(this.item.entityType, Number(this.item.entityId));
		},
		// The notice stands at the level of the branch rows, as the failure of a branch in the tree does.
		branchErrorStyle(): Object
		{
			const step = Number(this.noteIndentStep?.());

			return { paddingLeft: `${16 + (Number.isFinite(step) && step > 0 ? step : indentStepFor(false))}px` };
		},
		// Routes the load-more sentinel of the branch to the loader of the matching namespace.
		treeNamespace(): string
		{
			return this.isSharedBranch ? 'shared' : 'collection';
		},
		sentinelParentId(): string
		{
			return this.branchParentId === null ? 'root' : String(this.branchParentId);
		},
		// Order is a property of the favorites list alone: the subscriptions list keeps none, so there is
		// nothing for its rows to be reordered against.
		canDrag(): boolean
		{
			// A row the server has not named yet has no id to reorder by: the order is written in row ids.
			return !this.isNotificationsMode && this.item?.isProvisional !== true;
		},
		moveShortcuts(): string | null
		{
			return this.canDrag ? MOVE_SHORTCUTS : null;
		},
		isDragSource(): boolean
		{
			const dragItem = this.state.favorites.dragItem;

			return Boolean(dragItem) && Number(dragItem.id) === Number(this.item.id);
		},
		isDropTarget(): boolean
		{
			const target = this.state.favorites.dropTarget;

			return Boolean(target) && Number(target.id) === Number(this.item.id);
		},
		dropClass(): string
		{
			if (!this.isDropTarget)
			{
				return '';
			}

			if (this.state.favorites.dropTarget.placement === 'before')
			{
				return 'is-drop-before';
			}

			// An open branch stands between this row and the next one: the line goes under the branch,
			// drawn on the wrapper, or it would promise a gap where there is none.
			return this.isExpanded ? '' : 'is-drop-after';
		},
		isDropAfterExpanded(): boolean
		{
			return this.isDropTarget
				&& this.state.favorites.dropTarget.placement === 'after'
				&& this.isExpanded
			;
		},
		canEditNestedDocument(): Function
		{
			return this.isSharedBranch ? this.actions.canEditSharedDocument : this.actions.canEditDocument;
		},
		// The right a branch row has of its own, else the one of this row: a branch of a base outside the
		// loaded pages of the tree knows its right only from here. Lent within the same live base of an
		// own branch, and not while the right is being read again.
		canManageNestedDocument(): Function
		{
			const ownRight = this.isSharedBranch
				? this.actions.canManageSharedDocument
				: this.actions.canManageDocument
			;
			if (!this.hasRowMenu || this.isSharedBranch)
			{
				return ownRight;
			}

			return (doc) => Boolean(ownRight(doc)) || (
				Number(doc?.collectionId) === this.branchCollectionId
				&& this.item?.canEditCollection === true
				&& this.item?.collectionArchived !== true
				&& this.item?.rightsPending !== true
			);
		},
		hasRowMenu(): boolean
		{
			return this.noteRowMenu?.isEnabled?.() === true;
		},
		// The row of an article in the mobile layout; the row of a base keeps its own menu.
		hasRowSheet(): boolean
		{
			return this.hasRowMenu && !this.isCollection && this.noteRowSheet?.isMobile?.() === true;
		},
		hasLongPress(): boolean
		{
			return this.hasRowSheet && !this.isRenaming;
		},
		// A long press of a finger on a draggable row starts a drag on the phone instead of the menu.
		isRowDraggable(): boolean
		{
			return this.canDrag && !this.isRenaming && !(this.hasLongPress && isTouchScreen());
		},
		isMobileRow(): boolean
		{
			return this.noteIsMobile?.() === true;
		},
		// The place of the row: the same object stands in both lists, and each keeps a menu of its own.
		rowMenuScope(): string
		{
			const list = this.isNotificationsMode ? FAVORITES_MODE_NOTIFICATIONS : FAVORITES_MODE_FAVORITES;

			return `${list}:${this.rowScope}`;
		},
		rowMenuLabel(): string
		{
			return rowMenuLabel('document', this.item.title);
		},
		// The base of the row as its menu reads it: the same menu the row of the base has in the tree.
		// The same item as in the tree, for the same right: the base is edited and lives.
		rowCollection(): Object
		{
			return {
				id: Number(this.item.entityId),
				title: this.item.title,
				emoji: this.rowEmoji,
				canManagePermissions: this.item.canManagePermissions,
				isArchived: this.item.collectionArchived,
				rightsPending: this.item.rightsPending,
			};
		},
		rowRenameKey(): string
		{
			return `${this.rowMenuScope}:favorite:${Number(this.item.id)}`;
		},
		isRenaming(): boolean
		{
			return this.noteRename !== null && this.noteRename.rowKey() === this.rowRenameKey;
		},
		canRenameRow(): boolean
		{
			return this.noteRename !== null
				&& !this.isCollection
				&& this.item.canEdit === true
				&& this.item.isArchived !== true
				&& this.item.rightsPending !== true
			;
		},
	},
	watch: {
		hasLongPress(): void
		{
			this.syncLongPress();
		},
		// See TreeNode.
		isRenaming(value)
		{
			this.renameCancelled = false;
			this.stopRenameFocus?.();
			this.stopRenameFocus = null;
			if (!value && this.renameReturnFocus)
			{
				this.renameReturnFocus = false;
				this.$nextTick(() => this.$refs.titleLink?.focus());
			}
			if (value)
			{
				const afterSheet = this.renameAfterSheet;
				this.$nextTick(() => {
					this.stopRenameFocus = focusRenameField(() => this.$refs.renameInput, { afterSheet });
				});
			}
			this.renameAfterSheet = false;
		},
	},
	methods: {
		// See TreeNode.
		onRenameInputMounted(vnode: { el: HTMLInputElement }): void
		{
			const input = vnode.el;
			input.value = String(this.item.title ?? '');
		},
		startRename(): void
		{
			if (this.canRenameRow)
			{
				this.noteRename.start(this.toRowDocument(), this.rowRenameKey);
			}
		},
		canRenameByDoubleClick(): boolean
		{
			return this.canRenameRow && window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches === true;
		},
		onTitleMouseDown(event: MouseEvent): void
		{
			if (event.detail > 1 && this.canRenameByDoubleClick())
			{
				event.preventDefault();
			}
		},
		onTitleDoubleClick(event: MouseEvent): void
		{
			if (this.canRenameByDoubleClick())
			{
				event.preventDefault();
				this.startRename();
			}
		},
		// See TreeNode.
		onRenameKeyEnter(event: KeyboardEvent): void
		{
			if (!isApplyingEnter(event))
			{
				return;
			}

			event.preventDefault();
			this.applyRename();
		},
		applyRename(): void
		{
			// A finger needs no focus back on the row: on a phone it would only draw the ring of the focus.
			this.renameReturnFocus = !this.isMobileRow;
			this.$refs.renameInput?.blur();
		},
		onRenameKeyEscape(event: KeyboardEvent): void
		{
			event.preventDefault();
			this.renameCancelled = true;
			this.renameReturnFocus = true;
			this.$refs.renameInput?.blur();
		},
		// Nothing unchanged goes to the server, and a failed save leaves the field open as typed.
		async onRenameBlur(event: FocusEvent): Promise<void>
		{
			if (this.renameSaving || !this.isRenaming)
			{
				return;
			}

			const value = event.target.value.trim();
			if (this.renameCancelled || value === '' || value === String(this.item.title ?? ''))
			{
				this.noteRename.cancel();

				return;
			}

			this.renameSaving = true;
			const saved = await this.noteRename.save(this.toRowDocument(), value).finally(() => {
				this.renameSaving = false;
			});
			if (!saved && this.isRenaming)
			{
				this.renameReturnFocus = false;
				this.$refs.renameInput?.focus();
			}
		},
		// One read path per namespace, shared by the row and by every level under it.
		getBranchChildren(collectionId: number, parentId: number | null): Object[]
		{
			return this.isSharedBranch
				? this.state.getSharedChildren(collectionId, parentId)
				: this.state.getChildren(collectionId, parentId)
			;
		},
		isBranchChildrenLoading(collectionId: number, parentId: number | null): boolean
		{
			return this.isSharedBranch
				? this.state.isSharedChildrenLoading(collectionId, parentId)
				: this.state.isLoadingChildren(collectionId, parentId)
			;
		},
		hasNextBranchChildren(collectionId: number, parentId: number | null): boolean
		{
			return this.isSharedBranch
				? this.state.hasNextSharedChildren(collectionId, parentId)
				: this.state.hasNextChildren(collectionId, parentId)
			;
		},
		async onMoveKeyDown(event: KeyboardEvent): Promise<void>
		{
			if (!this.canDrag || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey)
			{
				return;
			}

			const direction = MOVE_BY_KEY[event.key] ?? null;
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
				const result = await this.actions.moveFavoriteByKeyboard(
					this.state.favorites.items,
					this.item,
					direction,
				);
				await this.$nextTick();
				this.restoreMovedRowFocus();
				LiveAnnouncer.announce(this.moveAnnouncement(result), 'assertive');
			});
		},
		moveAnnouncement(result: Object | null): string
		{
			if (result === null)
			{
				return this.messages.keyboardMoveEdge;
			}

			const phrase = result.direction === KeyboardMove.UP
				? this.messages.keyboardFavoriteMovedUp
				: this.messages.keyboardFavoriteMovedDown
			;

			return String(phrase).replace('#TITLE#', String(this.item.title ?? ''));
		},
		restoreMovedRowFocus(): void
		{
			restoreRowFocus(`[data-favorite-row-id="${Number(this.item.id)}"] .favorite-row__title`);
		},
		onOpen(event: MouseEvent): void
		{
			// Modifier keys, middle and right click stay native - same rule as tree rows.
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
			{
				return;
			}

			event.preventDefault();
			this.$emit('open', this.item);
		},
		onDragStart(event: DragEvent): void
		{
			if (!this.canDrag)
			{
				event.preventDefault();

				return;
			}

			this.actions.startFavoriteDrag(this.item, event);
		},
		onToggleFavorite(): Promise<boolean>
		{
			const { target, hint } = this.favoriteRequest();

			return this.actions.toggleFavorite(target, hint);
		},
		favoriteRequest(): { target: Object, hint: Object }
		{
			return {
				target: {
					entityType: this.item.entityType,
					entityId: Number(this.item.entityId),
				},
				// What the row already knows about the article, so the favorites list draws it at once
				// instead of after a read - the same hint a tree row hands over, and the row of either
				// list carries every field of it (DTO-01).
				hint: {
					title: String(this.item.title ?? ''),
					emoji: this.item.emoji ?? null,
					collectionId: Number(this.item.collectionId),
					parentId: this.item.parentId ?? null,
					hasChildren: this.item.hasChildren === true,
					expandVia: this.item.expandVia,
				},
			};
		},
		notifyTarget(): Object
		{
			return { entityType: this.item.entityType, entityId: Number(this.item.entityId) };
		},
		onToggleNotify(): Promise<boolean>
		{
			return this.actions.toggleFavoriteNotify(this.notifyTarget());
		},
		// The document the actions and the move window take: the row is a record of the list, the article
		// is its entity, and the right of the row goes with it.
		toRowDocument(): Object
		{
			return {
				id: Number(this.item.entityId),
				collectionId: Number(this.item.collectionId),
				parentId: this.item.parentId ?? null,
				title: String(this.item.title ?? ''),
				hasChildren: this.item.hasChildren === true,
				canEditCollection: this.item.canEditCollection === true,
				canEdit: this.item.canEdit === true,
			};
		},
		// Composed at the press, from the rights and the state the row has right now. The block has no "+",
		// so its sheet has no "create nested" either.
		getRowMenuEntries(): Array<Object>
		{
			const rights = resolveRowRights({
				context: 'favorites',
				canEditCollection: this.item.canEditCollection,
				isArchived: this.item.isArchived,
				collectionArchived: this.item.collectionArchived,
				rightsPending: this.item.rightsPending,
			});

			return buildDocumentRowMenu({
				entityType: this.item.entityType,
				rights,
				isFavorite: this.isFavoriteRow,
				canRename: this.canRenameRow,
				hasNotifySurface: this.hasNotifyBell,
				isNotified: this.isNotified,
				isMuted: this.isMuted,
			});
		},
		getRowMenuHandlers(): Object
		{
			const handlers = this.noteRowMenu?.handlers ?? {};
			const options = (type) => ({
				opener: this.$refs.rowMenu?.$el ?? null,
				recorder: this.beginRecord(type),
			});

			return {
				favorite: () => this.switchFavoriteFromMenu(),
				rename: () => this.startRename(),
				notify: () => this.switchNotifyFromMenu(),
				move: () => handlers.openMove?.(this.toRowDocument(), options('move')),
				archive: () => handlers.archive?.(this.toRowDocument(), options('archive')),
				delete: () => handlers.remove?.(this.toRowDocument(), options('delete')),
			};
		},
		getRowMenuItems(): Array<Object>
		{
			return toActionMenuItems(this.getRowMenuEntries(), this.getRowMenuHandlers(), buildRowMenuMessages());
		},
		// The record of an action for "Undo" - in the mobile layout only.
		beginRecord(type: string): Object | null
		{
			if (!this.hasRowSheet)
			{
				return null;
			}

			return this.noteRowSheet.lastAction?.begin?.(type, this.toRowDocument()) ?? null;
		},
		// The "..." and the long press of the mobile layout - see TreeNode.
		async openRowSheet(): Promise<void>
		{
			const port = this.noteRowSheet?.port;
			if (port?.isNative?.() !== true)
			{
				this.$refs.rowMenu?.$el?.click();

				return;
			}

			const handlers = this.getRowMenuHandlers();
			const choice = await port.open(toRowSheetSpec(this.getRowMenuEntries(), {
				title: String(this.item.title ?? ''),
				emoji: this.rowEmoji,
				collection: this.isCollection,
				messages: buildRowMenuMessages(),
			}));
			const handler = choice ? handlers[choice.itemId] : null;
			if (Type.isFunction(handler))
			{
				this.renameAfterSheet = choice.itemId === 'rename';
				handler();
			}
		},
		// In the application the "..." opens the native sheet in place of its web menu.
		onRowActionsClickCapture(event: MouseEvent): void
		{
			const trigger = this.$refs.rowMenu?.$el;
			if (
				!this.hasRowSheet
				|| this.noteRowSheet.port?.isNative?.() !== true
				|| !(trigger instanceof HTMLElement)
				|| !trigger.contains(event.target)
			)
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			void this.openRowSheet();
		},
		syncLongPress(): void
		{
			const row = this.$refs.row;
			if (this.hasLongPress && !this.unbindLongPress && row instanceof HTMLElement)
			{
				this.unbindLongPress = createLongPress({ onPress: () => this.openRowSheet() }).bind(row);
			}
			else if (!this.hasLongPress && this.unbindLongPress)
			{
				this.unbindLongPress();
				this.unbindLongPress = null;
			}
		},
		// The row may leave the block with the press: "Undo" switches back through the actions, not the row.
		switchFavoriteFromMenu(): Promise<void>
		{
			const wasOn = this.isFavoriteRow;
			const isDone = (isFavorite) => Type.isBoolean(isFavorite) && isFavorite !== wasOn;
			const recorder = this.beginRecord('favorite');
			const { target, hint } = this.favoriteRequest();
			const toggleFavorite = this.actions.toggleFavorite;
			recorder?.capture({
				revert: async () => {
					const isFavorite = await toggleFavorite(target, hint);

					return Type.isBoolean(isFavorite) && isFavorite === wasOn;
				},
			});

			return settleRowSwitch(() => recordSwitch(this.onToggleFavorite(), recorder, isDone, !wasOn), {
				opener: this.$refs.rowMenu?.$el ?? null,
				title: this.item.title,
				wasOn,
				onCode: 'NOTE_SIDEBAR_FAVORITE_ADDED_ARIA',
				offCode: 'NOTE_SIDEBAR_FAVORITE_REMOVED_ARIA',
				isDone,
				// A recorded switch is told by its toast.
				announce: recorder === null,
			});
		},
		switchNotifyFromMenu(): Promise<void>
		{
			const wasOn = this.isNotified && !this.isMuted;
			const isDone = (written) => written === true;
			const recorder = this.beginRecord('notify');
			const target = this.notifyTarget();
			const toggleNotify = this.actions.toggleFavoriteNotify;
			recorder?.capture({ revert: async () => await toggleNotify(target) === true });

			return settleRowSwitch(() => recordSwitch(this.onToggleNotify(), recorder, isDone, !wasOn), {
				opener: this.$refs.rowMenu?.$el ?? null,
				title: this.item.title,
				wasOn,
				onCode: 'NOTE_SIDEBAR_NOTIFY_ON_DONE_ARIA',
				offCode: 'NOTE_SIDEBAR_NOTIFY_OFF_DONE_ARIA',
				isDone,
				announce: recorder === null,
			});
		},
		onRowMenuOpen(): void
		{
			// The press that opened the menu of another row may as well have closed this one.
			this.isRowMenuOpen = this.$refs.rowMenu?.expanded === true;
		},
		onRowMenuClose(): void
		{
			this.isRowMenuOpen = false;
		},
		onSelectNotifyMode(mode: string): void
		{
			void this.actions.setFavoriteNotify(this.notifyTarget(), mode);
		},
		onClearNotify(): void
		{
			void this.actions.clearFavoriteNotify(this.notifyTarget());
		},
		// A document of the branch keeps only what it is allowed to do there: mute what
		// reaches it and lift that mute. The depth of the subscription above it is not its to change.
		nestedNotifyState(doc: Object): Object | null
		{
			// The only source of a bell for a row of the branch: no state, no bell, no room held for one.
			// Nothing else in tree-node has to know about the gate. Since the split a nested article takes
			// a subscription of its own (`self`, shipped) rather than only a `muted` override of coverage
			// from above, so the question is the same one the rows of the block and the activity line ask:
			// does a subscription surface exist here at all.
			if (!hasSubscriptionSurface(SUBSCRIPTION_SCOPE_DOCUMENT, this.notificationsEnabled))
			{
				return null;
			}

			// A branch row the block knows nothing about is not "no bell" but "not subscribed": the whole
			// point of the split is that an article outside the list can be followed. The empty state is a
			// shared frozen object, so a row that stays unsubscribed keeps returning the same one.
			return this.state.favorites.notifyOf('document', Number(doc?.id)) ?? NESTED_NOTIFY_EMPTY;
		},
		onToggleNestedNotify(doc: Object): Promise<boolean>
		{
			return this.actions.toggleFavoriteNotify({ entityType: 'document', entityId: Number(doc?.id) });
		},
		onToggleExpanded(): void
		{
			void this.actions.toggleFavoriteExpanded(this.item);
		},
		onRetryBranch(): void
		{
			void this.actions.retryFavoriteBranch(this.item);
		},
		// A nested row expands in the block's space too, along the path of the row it hangs under -
		// `scope` is what keeps that path apart from the same document's other places in the block.
		nestedTarget(doc: Object): Object
		{
			return {
				entityType: 'document',
				entityId: Number(doc?.id),
				collectionId: Number(doc?.collectionId),
				expandVia: this.isSharedBranch ? 'accessibleTree' : 'tree',
				scope: this.rowScope,
			};
		},
		onToggleNested(doc: Object): void
		{
			void this.actions.toggleFavoriteExpanded(this.nestedTarget(doc));
		},
		// Read and written under one key: the branch of a nested row fails in this row's scope.
		nestedBranchError(doc: Object): string | null
		{
			return this.state.favorites.branchError('document', Number(doc?.id), this.rowScope);
		},
		onRetryNested(doc: Object): void
		{
			void this.actions.retryFavoriteBranch(this.nestedTarget(doc));
		},
		onOpenNested(doc: Object): void
		{
			void this.actions.openDocumentFromTree(doc, 'favorites');
		},
		canMoveNestedDocument(doc: Object): boolean
		{
			return canMoveFavoriteNested({
				mode: this.state.favorites.mode,
				row: this.item,
				doc,
				hasTreeRight: Boolean(this.actions.canManageDocument(doc)),
			});
		},
		// The root of the branch takes a drag of its own nested rows; a top-level row or a file is the business
		// of the list and goes on up to it.
		rootBranchDragPayload(event: DragEvent): Object | null
		{
			if (!this.branchDocDragItem)
			{
				return null;
			}

			event.stopPropagation();

			return {
				branchElement: event.currentTarget,
				collectionId: this.branchCollectionId,
				parentId: this.branchParentId,
				nativeEvent: event,
				scope: this.rowScope,
			};
		},
		onRootBranchDragEnter(event: DragEvent): void
		{
			const payload = this.rootBranchDragPayload(event);
			if (payload)
			{
				this.actions.onDocBranchDragEnter(payload);
			}
		},
		onRootBranchDragOver(event: DragEvent): void
		{
			const payload = this.rootBranchDragPayload(event);
			if (payload)
			{
				this.actions.onDocBranchDragOver(payload);
			}
		},
		onRootBranchDrop(event: DragEvent): void
		{
			const payload = this.rootBranchDragPayload(event);
			if (payload)
			{
				void this.actions.onDocBranchDrop(payload);
			}
		},
		// The focus follows the row into the branch of this row, not into the first place the article is drawn.
		async onNestedMoveByKeyboard({ doc, direction }: Object): Promise<void>
		{
			await queueMove(async () => {
				const result = await this.actions.moveDocumentByKeyboard(doc, direction, this.dragBoundary);
				await this.$nextTick();
				const row = `[data-favorite-key="${this.rowScope}"] [data-tree-row][data-doc-id="${Number(doc.id)}"]`;
				restoreRowFocus(`${row} .tree-title-link`);
				LiveAnnouncer.announce(documentMoveAnnouncement(result, doc, this.messages), 'assertive');
			});
		},
		onPrefetchNested(doc: Object): void
		{
			if (this.isSharedBranch)
			{
				this.actions.prefetchSharedDocumentChildren(doc);

				return;
			}

			this.actions.prefetchDocumentChildren(doc);
		},
	},
	// data-favorite-key: the key of the object the row stands for, carried by the holder rather than by
	// the row itself - a control inside the branch opened under it belongs to this row as much as its own
	// bell does, and the section reads the key off whatever holds the focus when a row leaves the list.
	// The template holds one root element and no comment above it: a row is a child of a TransitionGroup,
	// which takes single elements only.
	template: `
		<div
			class="favorite-item"
			:class="{ 'is-favorite-drop-after': isDropAfterExpanded }"
			:data-favorite-key="rowScope"
		>
			<div
				ref="row"
				class="favorite-row"
				:class="[
					{ 'is-active': isActive, 'is-drag-source': isDragSource, 'is-row-menu-open': isRowMenuOpen },
					dropClass,
				]"
				:data-favorite-row-id="item.id"
				v-bind="rowTreeAttrs"
				:draggable="isRowDraggable"
				@dragstart="onDragStart($event)"
				@dragend="actions.endFavoriteDrag()"
			>
				<!-- Holder of the highlight, the same one the knowledge-base and document rows carry: it
				     doubles as the row's leading inset and keeps the fill glued to the visible left edge. -->
				<span class="favorite-row__pill" aria-hidden="true"><span class="favorite-row__pill-fill"></span></span>
				<button
					v-if="canExpand"
					type="button"
					class="favorite-row__disclosure"
					:class="{ 'is-expanded': isExpanded }"
					:title="expandLabel"
					:aria-label="expandLabel"
					:aria-expanded="isExpanded.toString()"
					data-tree-toggle
					data-testid="note-sidebar-favorite-disclosure"
					@click.stop="onToggleExpanded"
				>
					<BIcon :name="Outline.CHEVRON_RIGHT_L" :size="16" color="var(--ui-color-base-1)" />
				</button>
				<span v-else class="favorite-row__disclosure-spacer" aria-hidden="true"></span>
				<span
					v-if="rowEmoji !== null"
					class="favorite-row__icon favorite-row__icon--emoji"
					aria-hidden="true"
				>{{ rowEmoji }}</span>
				<span
					v-else-if="isCollection"
					class="favorite-row__icon favorite-row__icon--collection note-collection-glyph"
					aria-hidden="true"
				></span>
				<BIcon v-else class="favorite-row__icon" :name="Outline.FILE" :size="18" />
				<form v-if="isRenaming" class="tree-title-form" @submit.prevent="applyRename">
					<input
						class="tree-title-input"
						type="text"
						maxlength="255"
						enterkeyhint="done"
						autocomplete="off"
						@vue:mounted="onRenameInputMounted"
						@keydown.enter="onRenameKeyEnter($event)"
						@keydown.escape="onRenameKeyEscape($event)"
						:aria-label="noteRename ? noteRename.label : null"
						@blur="onRenameBlur($event)"
						@click.stop
						ref="renameInput"
					/>
				</form>
				<span v-else class="row-title">
					<a
						:id="nameId"
						ref="titleLink"
						class="favorite-row__title"
						data-tree-focus
						:href="href"
						:title="item.title"
						:aria-keyshortcuts="moveShortcuts"
						draggable="false"
						data-testid="note-sidebar-favorite-title"
						@click="onOpen($event)"
						@mousedown="onTitleMouseDown"
						@dblclick="onTitleDoubleClick"
						@keydown="onMoveKeyDown"
					>{{ item.title }}</a>
					<span class="row-title__clip" aria-hidden="true"></span>
					<span class="row-title__cover" aria-hidden="true"></span>
				</span>
				<!-- The same holder the tree rows use, so both are pinned to the visible right edge of the
				     one scroll area they share. In the flow they were pinned to the edge of the content
				     instead, and the two drifted apart by a few pixels the moment a nested row made the
				     block scroll sideways. -->
				<span v-if="!isRenaming" class="tree-actions-anchor">
				<span class="favorite-row__actions" @click.capture="onRowActionsClickCapture">
					<!-- Depth to choose - the popover of the editor, one and the same control.
					     Nothing to choose - one press. -->
					<CollectionRowMenu
						v-if="hasRowMenu && isCollection"
						ref="rowMenu"
						class="favorite-row__btn favorite-row__btn--menu"
						:collection="rowCollection"
						:is-favorite="isFavoriteRow"
						:toggle-favorite="onToggleFavorite"
						:menu-key="rowMenuScope"
						@open="isRowMenuOpen = true"
						@close="onRowMenuClose"
					/>
					<ActionMenuButton
						v-else-if="hasRowMenu"
						ref="rowMenu"
						class="favorite-row__btn favorite-row__btn--menu"
						:get-items="getRowMenuItems"
						:menu-key="rowMenuScope"
						:service="noteRowMenu.service"
						:aria-label="rowMenuLabel"
						:size="20"
						test-id="note-sidebar-row-menu"
						@open="onRowMenuOpen"
						@close="onRowMenuClose"
					/>
					<SubscriptionBellView
						v-else-if="hasNotifyBell && hasNotifyDepth"
						:state="bellState"
						:is-saving="isNotifySaving"
						:messages="messages.notifyPopover"
						test-id="note-sidebar-favorite-notify"
						trigger-class="favorite-row__btn favorite-row__btn--notify"
						active-class="is-on"
						muted-class="is-muted"
						teleport-to="body"
						:popover-class="popoverClass"
						icon-class="favorite-row__btn-icon"
						@select-mode="onSelectNotifyMode"
						@unsubscribe="onClearNotify"
						@mute="onSelectNotifyMode('muted')"
						@resume="onClearNotify"
					/>
					<button
						v-else-if="hasNotifyBell"
						type="button"
						class="favorite-row__btn favorite-row__btn--notify"
						:class="{ 'is-on': isNotified, 'is-muted': isMuted }"
						:title="notifyLabel"
						:aria-label="messages.notifyState"
						:aria-pressed="isNotified.toString()"
						data-testid="note-sidebar-favorite-notify"
						@click.stop="onToggleNotify"
					>
						<BIcon :name="notifyIcon" :size="16" />
					</button>
					<!-- Both facts about the article are managed from the row, in either mode: they are
					     independent since the split, and a row of the notifications list that could not be
					     starred was the old coupling left in the interface. The nested rows of the branch
					     have always offered both. -->
					<button
						v-if="!hasRowMenu && !isMobileRow"
						type="button"
						class="favorite-row__btn favorite-row__btn--favorite"
						:class="{ 'is-on': isFavoriteRow }"
						:title="isFavoriteRow ? messages.favoriteOff : messages.favoriteOn"
						:aria-label="messages.favoriteState"
						:aria-pressed="isFavoriteRow.toString()"
						data-testid="note-sidebar-favorite-star"
						@click.stop="onToggleFavorite"
					>
						<BIcon :name="isFavoriteRow ? Solid.FAVORITE : Outline.FAVORITE" :size="16" />
					</button>
				</span>
				</span>
			</div>
			<ExpandTransition :loading="isBranchLoading">
			<div v-if="isExpanded" class="favorite-branch">
				<ul
					class="tree-branch"
					role="group"
					@dragenter="onRootBranchDragEnter"
					@dragover="onRootBranchDragOver"
					@drop="onRootBranchDrop"
				>
					<!-- Level 1, the same level a knowledge base gives its own root documents: the row above
					     stands where a knowledge-base row stands (its chevron on the left edge of the block),
					     not where a first-level document does. Handing the children the level they have in the
					     tree put them 43px from their parent's chevron instead of 20. -->
					<tree-node
						v-for="child in children"
						:key="child.id"
						:doc="child"
						:level="1"
						:selected-doc-id="state.selectedDocIdIn('favorites')"
						:expanded-docs="branchExpandedDocs"
						:get-children="getBranchChildren"
						:is-loading-children="isBranchChildrenLoading"
						:has-next-children="hasNextBranchChildren"
						:can-edit-document="canEditNestedDocument"
						:can-manage-document="canManageNestedDocument"
						:is-document-favorite="isDocumentFavorite"
						:toggle-document-favorite="toggleDocumentFavorite"
						:notify-state-of="nestedNotifyState"
						:toggle-notify="onToggleNestedNotify"
						:branch-error-of="nestedBranchError"
						:messages="messages"
						:tree-namespace="treeNamespace"
						row-context="favorites"
						:can-move-document="canMoveNestedDocument"
						:drag-scope="rowScope"
						:doc-drag-item="branchDocDragItem"
						:doc-drop-target="branchDocDropTarget"
						@toggle="onToggleNested"
						@open="onOpenNested"
						@prefetch-children="onPrefetchNested"
						@retry-branch="onRetryNested"
						@start-drag="actions.startDocDrag($event.doc, $event.nativeEvent, dragBoundary)"
						@end-drag="actions.endDocDrag()"
						@branch-drag-enter="actions.onDocBranchDragEnter($event)"
						@branch-drag-over="actions.onDocBranchDragOver($event)"
						@branch-drop="actions.onDocBranchDrop($event)"
						@move-by-keyboard="onNestedMoveByKeyboard($event)"
					/>
					<li v-if="isBranchLoading" class="sidebar-muted" role="none">
						<SidebarLoader :level="1" :tree-level="2" />
					</li>
					<li
						v-if="hasNextBranchPage"
						class="doc-load-more-sentinel js-doc-load-more-sentinel"
						:data-collection-id="branchCollectionId"
						:data-parent-id="sentinelParentId"
						:data-tree-namespace="treeNamespace"
						role="none"
						aria-hidden="true"
					/>
				</ul>
				<!-- The failure of one branch stays in its own row. An empty branch is not a
				     failure: personal grants can leave a branch with nothing visible in it. -->
				<div
					v-if="branchError !== null"
					class="sidebar-muted sidebar-muted--flow favorites-empty"
					:style="branchErrorStyle"
					role="treeitem"
					aria-level="2"
				>
					{{ branchError }}
					<button type="button" class="favorites-retry" data-testid="note-sidebar-favorite-branch-retry" @click="onRetryBranch">
						{{ messages.favoritesRetry }}
					</button>
				</div>
			</div>
			</ExpandTransition>
		</div>
	`,
};

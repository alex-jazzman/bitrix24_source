import { Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { markRaw } from 'ui.vue3';
import { BIcon, Outline, Solid } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import 'ui.a11y';
import { NoteAnalytics } from 'note.analytics';
import { ActionMenuButton } from 'note.ui.action-menu';

import type { SidebarDocument } from '../type';
import { SidebarLoader } from './sidebar-loader';
import { ExpandTransition } from './expand-transition';
import { rowMenuLabel, settleRowSwitch } from '../utils/row-result';
import { attachShareTooltip } from '../utils/row-share-tooltip';
import { createLongPress } from '../utils/long-press';
import { focusRenameField, isApplyingEnter } from '../utils/rename-field';
import { KeyboardMove } from '../application/keyboard-move-service';
import {
	buildDocumentRowMenu,
	buildRowMenuMessages,
	resolveRowRights,
	toActionMenuItems,
} from '../application/row-menu/build-document-row-menu';
import { toRowSheetSpec } from '../application/row-menu/build-row-sheet';

// The move the mouse does by dragging. Ctrl+Shift is what is left free here: plain arrows scroll the
// panel, and Alt+Left is the browser going back.
const MOVE_BY_KEY = Object.freeze({
	ArrowUp: KeyboardMove.UP,
	ArrowDown: KeyboardMove.DOWN,
	ArrowRight: KeyboardMove.IN,
	ArrowLeft: KeyboardMove.OUT,
});
const MOVE_SHORTCUTS = 'Control+Shift+ArrowUp Control+Shift+ArrowDown Control+Shift+ArrowRight Control+Shift+ArrowLeft';

// Geometry of a level. The chevron of a row at the top of a section, a knowledge base row included, stands
// right after the 12px pill holder; the chevron of every next level stands one step right of its parent's.
const INDENT_BASE = 12;
// The step is the token --ui-space-inline-xs (8px). It is counted here and not in the stylesheet: the row
// writes --indent for itself, and drop-motion.js reads the width `.tree-row__indent` takes from it.
const INDENT_STEP = 8;
const MOBILE_INDENT_STEP = 12;
// Distance from the end of the indent spacer to the chevron glyph, and the gap the spacer itself gives back:
// `.tree-row__indent` is the indent less one gap (--ui-space-inline-2xs), and the chevron follows it across
// another gap of the row's own. `.tree-disclosure` pulls its tap target back with negative margins, so the
// glyph sits where its 16px footprint is and not where the button's own box starts.
const GLYPH_LEAD = 6;
const ROW_GAP = 4;

// Contexts a row offers the "..." menu in; any other context draws the row without it.
const ROW_MENU_CONTEXTS = new Set(['tree', 'favorites']);

// The tree of the window that moves an article: a row is a place to pick there and nothing else.
const MOVE_TARGET_CONTEXT = 'move-target';

// What a row knows of its own state where nobody provides it: a branch of the tree belongs to a live
// knowledge base and its rights are read already.
function defaultRowStates(): Object
{
	return { collectionArchived: false, rightsPending: false };
}

// When an article was shared, told from now: "2 hours ago", "yesterday", "3 days ago".
const SHARED_WHEN_FORMAT = Object.freeze([
	['s60', 'sago'],
	['i60', 'iago'],
	['H24', 'Hago'],
	['yesterday', 'yesterday'],
	['d31', 'dago'],
	['m12>1', 'mago'],
	['m12>0', 'dago'],
	['', 'Yago'],
]);

// A clock of the reader behind the one of the server would tell a share from the future.
function sharedWhen(sharedAt: number): string
{
	return DateTimeFormat.format(SHARED_WHEN_FORMAT, Math.min(sharedAt, Math.floor(Date.now() / 1000)));
}

// One article may be drawn in several sections at once, so the id that names its row is per instance.
let nameIdSequence = 0;

function nextNameId(): string
{
	nameIdSequence += 1;

	return `note-sidebar-name-${nameIdSequence}`;
}

// The step of a level in the layout the sidebar is drawn in; provided by the sidebar root as `noteIndentStep`.
// The tree screen of the phone steps 12px a level: the columns of its rows are laid out in sidebar.css.
export function indentStepFor(isMobile: boolean): number
{
	return isMobile ? MOBILE_INDENT_STEP : INDENT_STEP;
}

// Depth is counted from the collection row, which is level zero. A level-zero row draws no spacer and keeps
// its indent; a nested one is indented so that its glyph lands at its column.
export function indentFor(level: number, step: number = INDENT_STEP): number
{
	if (level <= 0)
	{
		return INDENT_BASE;
	}

	const pullBack = step === INDENT_STEP ? GLYPH_LEAD - ROW_GAP : 0;

	return INDENT_BASE + level * step - pullBack;
}

// The spacer at the head of a row of this level, exactly as `.tree-row__indent` works it out from `--indent`.
export function indentSpacerWidth(level: number, step: number = INDENT_STEP): number
{
	return indentFor(level, step) - ROW_GAP;
}

// No mouse to hover with: a phone or a tablet.
export function isTouchScreen(): boolean
{
	return window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches !== true;
}

// A switch of the menu becomes the last action once its answer says it went through.
export async function recordSwitch(
	press: Promise<mixed> | mixed,
	recorder: Object | null,
	isDone: (answer: mixed) => boolean,
	enabled: boolean,
): Promise<mixed>
{
	let answer = null;
	try
	{
		answer = await press;
	}
	finally
	{
		if (isDone(answer))
		{
			recorder?.commit({ enabled });
		}
		else
		{
			recorder?.discard();
		}
	}

	return answer;
}

export const TreeNode = {
	name: 'TreeNode',
	components: {
		ActionMenuButton,
		BIcon,
		SidebarLoader,
		ExpandTransition,
	},
	// <visually-hidden> comes from ui.a11y as a custom element, so it is not looked up among components.
	compilerOptions: {
		isCustomElement: (tag: string): boolean => tag === 'visually-hidden',
	},
	props: {
		doc: { type: Object, required: true },
		level: { type: Number, default: 1 },
		// The room of the rows a windowed list skips right above this one.
		gapBefore: { type: Number, default: 0 },
		// Registers that room with the window of the list, so scrolling into it draws the rows it stands for.
		gapRef: { type: Function, default: null },
		selectedDocId: { type: Number, default: null },
		expandedDocs: { type: Object, required: true },
		getChildren: { type: Function, required: true },
		isLoadingChildren: { type: Function, required: true },
		hasNextChildren: { type: Function, required: true },
		canEditDocument: { type: Function, required: true },
		canManageDocument: { type: Function, required: true },
		// The star of the row: state and toggle both belong to the store, the row only asks.
		isDocumentFavorite: { type: Function, required: true },
		toggleDocumentFavorite: { type: Function, required: true },
		// The bell of a row drawn inside the favorites block: its coverage state and
		// the one gesture it offers. Absent in the tree - the tree draws no bells at all.
		notifyStateOf: { type: Function, default: null },
		toggleNotify: { type: Function, default: null },
		// The failure of the branch THIS row opened, asked for in the block's own space. Absent
		// in the tree: there a branch that fails to arrive is reported by the section, not by the row.
		branchErrorOf: { type: Function, default: null },
		messages: { type: Object, required: true },
		docDragItem: { type: Object, default: null },
		docDropTarget: { type: Object, default: null },
		fileDropTarget: { type: Object, default: null },
		renamingDocId: { type: Number, default: null },
		// Which tree this node belongs to. Only the load-more sentinel reads it: the sidebar
		// scroll handler routes a sentinel to the matching branch loader (collection vs shared).
		treeNamespace: { type: String, default: 'collection' },
		// [P2] Where the row is drawn: the tree ('tree') or a branch of the favorites block
		// ('favorites'). In the block the row keeps its title and its star, loses the gestures that do not
		// act there - dragging rows and creating a child - and gains the bell. Everything else lays out
		// identically in both: one row component for both contexts, never a copy.
		rowContext: { type: String, default: 'tree' },
		// A branch of the favorites block that lets its rows be moved within it: the right to move a row, and
		// the scope of the branch a drag of its rows is bounded by. Absent - rows of the block are not dragged.
		canMoveDocument: { type: Function, default: null },
		dragScope: { type: String, default: null },
		// [move-target] A place the article cannot be moved to: the article itself and what is nested in it.
		isTargetDisabled: { type: Function, default: null },
		// [move-target] The id of what describes the item: the place the article stands in now.
		targetDescriptionOf: { type: Function, default: null },
		// [move-target] The one item of the tree the Tab key lands on.
		focusedDocId: { type: Number, default: null },
	},
	inject: {
		noteScheduleTreeMetrics: { default: null },
		// Whether the panel is drawn in the mobile layout; the desktop one where nobody provides it.
		noteIsMobileLayout: { default: null },
		// Hidden in the public circuit. The star of a row is the same personal list as the favorites block,
		// and a visitor has no account to hold one. The permissions dictionary says nothing about it: the
		// "create child" button next to it is shut by the dictionary, the star stays on screen.
		isPublicMode: { default: false },
		// The base of the addresses of the circuit the shell runs in; the combat one by
		// default, so nothing changes where no base is provided.
		noteRouterBase: { default: '/note/' },
		// Which branches stand as stubs while out of sight; absent with the feature off.
		noteBranchWindow: { default: null },
		noteMotionHeld: { default: null },
		// The "..." menu of the row in place of the star and the bell: `isEnabled()`, the menu service
		// the sidebar shares between its rows and the handlers of the manage items. Absent or switched
		// off - the row of master.
		noteRowMenu: { default: null },
		// State of the row the rights of its menu depend on (a branch of a favorites row inherits the
		// archived base and the pending rights of that row).
		noteRowStates: { default: () => defaultRowStates },
		// Place of the row among the lists of the sidebar, for the key of its menu: one document drawn in
		// two places keeps two menus. The namespace of the tree where nobody provides it.
		noteRowMenuScope: { default: null },
		// Opening the title field by a double click or the menu, and saving it; absent with the feature off.
		noteRename: { default: null },
		// The step of a level of the indent.
		noteIndentStep: { default: null },
		// The tree screen of the phone: no "+" and no star in the row.
		noteIsMobile: { default: null },
		// The mobile layout of the "...": `isMobile()`, the native sheet `port`, the record of `lastAction`
		// for "Undo". Absent - the row of the web.
		noteRowSheet: { default: null },
	},
	data()
	{
		return {
			renameCancelled: false,
			childGapRefs: markRaw(new Map()),
			renameSaving: false,
			renameReturnFocus: false,
			renameAfterSheet: false,
			// The copy of a cut title was up when the rename began: the field takes its place at the left edge.
			isRenameLifted: false,
			isRowMenuOpen: false,
			nameId: nextNameId(),
		};
	},
	created(): void
	{
		this.shareTooltip = null;
	},
	// Whether a row's title has scrolled out of sight is marked by a measure pass in the sidebar root.
	// Only the row itself knows when it appeared or when its title changed.
	mounted(): void
	{
		this.noteScheduleTreeMetrics?.();
		this.syncShareTooltip();
		this.syncLongPress();
	},
	beforeUnmount(): void
	{
		this.dropShareTooltip();
		this.unbindLongPress?.();
		this.unbindLongPress = null;
		this.stopRenameFocus?.();
	},
	updated(): void
	{
		this.noteScheduleTreeMetrics?.();
	},
	emits: [
		'toggle',
		'open',
		'prefetch-children',
		'load-more',
		'start-drag',
		'branch-drag-enter',
		'branch-drag-over',
		'branch-drop',
		'end-drag',
		'create-child',
		'rename-doc',
		'delete-doc',
		'confirm-rename-doc',
		'cancel-rename-doc',
		'file-drag-over',
		'file-drop',
		'retry-branch',
		'move-by-keyboard',
		'select',
	],
	computed: {
		Outline: (): typeof Outline => Outline,
		Solid: (): typeof Solid => Solid,
		isExpanded(): boolean
		{
			return Boolean(this.expandedDocs[this.doc.id]);
		},
		children(): SidebarDocument[]
		{
			return this.getChildren(this.doc.collectionId, this.doc.id);
		},
		dropClass(): string
		{
			const target = this.docDropTarget;
			if (!target || Number(target.targetId) !== Number(this.doc.id))
			{
				return this.isFileDropTarget ? 'is-drop-inside' : '';
			}

			if (target.placement === 'before')
			{
				return 'is-drop-before';
			}

			if (target.placement === 'after')
			{
				if (this.isExpanded && this.children.length > 0)
				{
					return '';
				}

				return 'is-drop-after';
			}

			if (target.placement === 'inside')
			{
				return 'is-drop-inside';
			}

			return '';
		},
		isFileDropTarget(): boolean
		{
			return Boolean(this.fileDropTarget) && Number(this.fileDropTarget.parentId) === Number(this.doc.id);
		},
		isDropAfterExpanded(): boolean
		{
			const target = this.docDropTarget;
			if (!target || Number(target.targetId) !== Number(this.doc.id))
			{
				return false;
			}

			return target.placement === 'after' && this.isExpanded && this.children.length > 0;
		},
		isDragSource(): boolean
		{
			return Boolean(this.docDragItem && Number(this.docDragItem.id) === Number(this.doc.id));
		},
		canExpand(): boolean
		{
			if (this.isDisabledTarget)
			{
				return false;
			}

			return Boolean(this.doc.hasChildren || this.children.length > 0 || this.isExpanded);
		},
		isFavoritesContext(): boolean
		{
			return this.rowContext === 'favorites';
		},
		isMoveTarget(): boolean
		{
			return this.rowContext === MOVE_TARGET_CONTEXT;
		},
		isDisabledTarget(): boolean
		{
			return this.isMoveTarget && this.isTargetDisabled?.(this.doc) === true;
		},
		isSelected(): boolean
		{
			return this.selectedDocId === Number(this.doc.id);
		},
		// Only a top-level row of "Shared with me" knows whether the reader has opened it: nested rows of the
		// section and rows of every other section carry no such flag.
		isUnreadRow(): boolean
		{
			return this.treeNamespace === 'shared' && this.normalizedLevel === 0 && this.doc.isUnread === true;
		},
		// Who shared a new article and when, for the tooltip of its row; nothing without both facts.
		shareHintText(): string | null
		{
			const sharedBy = String(this.doc.sharedBy ?? '').trim();
			const sharedAt = this.doc.sharedAt;
			if (!this.isUnreadRow || sharedBy === '' || !Number.isFinite(sharedAt))
			{
				return null;
			}

			const values = { '#WHO#': sharedBy, '#WHEN#': sharedWhen(sharedAt) };

			// A function and not a string stands in for each code: a name is put as it is, `$&` and the like
			// in it are not read as patterns of the replacement.
			return String(this.messages.rowSharedHint ?? '')
				.replaceAll(/#WHO#|#WHEN#/g, (code) => values[code])
			;
		},
		// The name of a new row is one phrase with the title in it: languages differ in where the word goes.
		newRowLabel(): string | null
		{
			const phrase = String(this.messages.rowNewLabel ?? '');
			if (!this.isUnreadRow || phrase === '')
			{
				return null;
			}

			return phrase.replaceAll('#TITLE#', () => String(this.doc.title ?? ''));
		},
		shareHintId(): string
		{
			return `${this.nameId}-shared`;
		},
		// The window that moves an article draws its rows as they always were.
		emoji(): string | null
		{
			if (this.isMoveTarget)
			{
				return null;
			}

			return Type.isStringFilled(this.doc.emoji) ? this.doc.emoji : null;
		},
		isMobileLayout(): boolean
		{
			return !this.isMoveTarget && this.noteIsMobileLayout?.() === true;
		},
		// Desktop: the emoji stands over the column of the chevron instead of taking a column of its own.
		hasEmojiInDisclosure(): boolean
		{
			return this.emoji !== null && !this.isFlushRow && !this.isMobileLayout;
		},
		// Mobile: no hover to trade the chevron for, so the emoji of a nested row takes a column of its own.
		hasEmojiColumn(): boolean
		{
			return this.isMobileLayout && !this.isFlushRow && this.emoji !== null;
		},
		// A parent shows its emoji at rest and the chevron under the pointer or the keyboard.
		hasEmojiSwap(): boolean
		{
			return this.hasEmojiInDisclosure && this.canExpand;
		},
		// The row of the window is an item of a tree of its own (`role="tree"` is the window's): its level
		// is told one step below the row of the root of the base the window draws above level 1.
		treeItemAttrs(): Object
		{
			if (!this.isMoveTarget)
			{
				return { role: 'none' };
			}

			return {
				class: 'is-move-target',
				role: 'treeitem',
				'aria-label': String(this.doc.title ?? ''),
				'aria-level': this.normalizedLevel + 1,
				'aria-selected': String(this.isSelected),
				'aria-expanded': this.canExpand ? String(this.isExpanded) : null,
				'aria-disabled': this.isDisabledTarget ? 'true' : null,
				'aria-describedby': this.targetDescriptionOf?.(this.doc) ?? null,
				tabindex: this.focusedDocId === Number(this.doc.id) ? 0 : -1,
			};
		},
		// In the sections of the panel the item is the row itself: its buttons have to stay inside the item,
		// and the focus stays on the title link the item is named by.
		rowTreeAttrs(): Object
		{
			if (this.isMoveTarget)
			{
				return {};
			}

			return {
				role: 'treeitem',
				'aria-level': this.normalizedLevel + 1,
				'aria-expanded': this.canExpand ? String(this.isExpanded) : null,
				'aria-selected': String(this.isSelected),
				'aria-labelledby': this.nameId,
			};
		},
		// The level the children of this row are told at; the window tells its loader nothing.
		childTreeLevel(): number | null
		{
			return this.isMoveTarget ? null : this.normalizedLevel + 2;
		},
		// The failure of a branch of the panel carries its retry, so it is an item of the branch itself.
		branchErrorAttrs(): Object
		{
			if (this.isMoveTarget)
			{
				return { role: 'none' };
			}

			return { role: 'treeitem', 'aria-level': this.childTreeLevel };
		},
		showFavoriteToggle(): boolean
		{
			return !this.isPublicMode && !this.hasRowMenu && !this.isMobileRow;
		},
		isMobileRow(): boolean
		{
			return this.noteIsMobile?.() === true;
		},
		// The one right behind the "+" of the web, its handler and the item of the mobile menu.
		canCreateChild(): boolean
		{
			return this.canManageCurrentDocument && !this.isFavoritesContext;
		},
		// The "..." of the mobile layout: a sheet of the application, or the web menu with "create nested".
		hasRowSheet(): boolean
		{
			return this.hasRowMenu && !this.isMoveTarget && this.noteRowSheet?.isMobile?.() === true;
		},
		hasLongPress(): boolean
		{
			return this.hasRowSheet && !this.isRenaming;
		},
		// A long press of a finger on a draggable row starts a drag on the phone instead of the menu.
		isRowDraggable(): boolean
		{
			return this.canDragCurrentDocument && !(this.hasLongPress && isTouchScreen());
		},
		hasRowMenu(): boolean
		{
			return !this.isPublicMode
				&& ROW_MENU_CONTEXTS.has(this.rowContext)
				&& this.noteRowMenu?.isEnabled?.() === true
			;
		},
		// Rights of the items follow the place of the row: a branch reached through a personal grant
		// manages nothing, whatever list it is drawn in.
		rowMenuContext(): string
		{
			if (this.treeNamespace === 'shared')
			{
				return 'shared';
			}

			return this.isFavoritesContext ? 'favorites' : 'tree';
		},
		rowMenuKey(): string
		{
			const scope = Type.isFunction(this.noteRowMenuScope) ? this.noteRowMenuScope() : this.noteRowMenuScope;

			return `${scope || this.treeNamespace}:document:${Number(this.doc.id)}`;
		},
		rowMenuLabel(): string
		{
			return rowMenuLabel('document', this.doc.title);
		},
		// The branch of a row is a drop target of the tree. In the block it takes only a drag of its own
		// scope - the block hands the drag item to that scope alone - and lets every other drag (top-level
		// rows, files) on up to the sidebar underneath.
		branchDragHandlers(): Object
		{
			if (this.isMoveTarget || (this.isFavoritesContext && !Type.isFunction(this.canMoveDocument)))
			{
				return {};
			}

			if (this.isFavoritesContext)
			{
				const ownDragOnly = (handler: Function) => (event: DragEvent) => {
					if (!this.docDragItem)
					{
						return;
					}

					event.stopPropagation();
					handler(event);
				};

				return {
					dragenter: ownDragOnly(this.onChildrenDragEnter),
					dragover: ownDragOnly(this.onChildrenDragOver),
					drop: ownDragOnly(this.onChildrenDrop),
				};
			}

			return {
				dragenter: this.onChildrenDragEnter,
				dragover: (event: DragEvent) => {
					event.stopPropagation();
					this.onChildrenDragOver(event);
				},
				drop: (event: DragEvent) => {
					event.stopPropagation();
					this.onChildrenDrop(event);
				},
			};
		},
		canDragCurrentDocument(): boolean
		{
			if (this.isFavoritesContext)
			{
				return this.canMoveDocument?.(this.doc) === true && !this.isRenaming;
			}

			return this.canManageCurrentDocument && !this.isRenaming && !this.isMoveTarget;
		},
		// Told on the row itself: a shortcut nobody announces is a shortcut nobody has.
		moveShortcuts(): string | null
		{
			return this.canDragCurrentDocument ? MOVE_SHORTCUTS : null;
		},
		canEditCurrentDocument(): boolean
		{
			return Boolean(this.canEditDocument(this.doc));
		},
		canManageCurrentDocument(): boolean
		{
			return Boolean(this.canManageDocument(this.doc));
		},
		normalizedLevel(): number
		{
			const level = Number.isFinite(Number(this.level)) ? Number(this.level) : 1;

			return Math.max(level, 0);
		},
		// A level-zero row (e.g. a document shared on its own) aligns with knowledge-base rows:
		// no indent spacer and its own glyph.
		isFlushRow(): boolean
		{
			return this.normalizedLevel === 0;
		},
		indentStep(): number
		{
			const step = Number(this.noteIndentStep?.());

			return Number.isFinite(step) && step > 0 ? step : INDENT_STEP;
		},
		rowStyle(): Object
		{
			const indent = indentFor(this.normalizedLevel, this.indentStep);

			return {
				'--indent': `${indent}px`,
				// How far the copy of a cut title stands to the left of the row: it is drawn as a row of the
				// first level.
				'--peek-shift': `${indent - indentFor(1, this.indentStep)}px`,
			};
		},
		loaderLevel(): number
		{
			return this.isMoveTarget ? this.normalizedLevel + 1 : this.level + 1;
		},
		isFavorite(): boolean
		{
			return this.isDocumentFavorite(this.doc) === true;
		},
		// Only sections that track notifications provide notifyStateOf.
		notifyState(): Object | null
		{
			if (typeof this.notifyStateOf !== 'function')
			{
				return null;
			}

			return this.notifyStateOf(this.doc);
		},
		isNotified(): boolean
		{
			return this.notifyState?.notified === true;
		},
		// A mute is a negative override of coverage from above: once that coverage is gone (the
		// subscription on the knowledge base switched off, the subtree one lifted) the row it left behind
		// suppresses nothing. Drawing a bell for it would keep a control on a document that notifications
		// no longer reach.
		isMuteInEffect(): boolean
		{
			return this.notifyState?.muted === true && this.notifyState?.inherited === true;
		},
		// A bell appears wherever the block hands the row a subscription state - that is, wherever a
		// subscription surface exists at all (the block asks that question once, in nestedNotifyState).
		// Being in the favorites list is deliberately not a condition of it: since the split an article
		// is followed on its own, so a branch row outside the list has to offer the same press. A row with
		// the "..." menu offers it there instead.
		hasNotifyBell(): boolean
		{
			return this.notifyState !== null && !this.hasRowMenu;
		},
		notifyIcon(): string
		{
			if (this.isMuteInEffect)
			{
				return Outline.NOTIFICATION_OFF;
			}

			return this.isNotified ? Solid.NOTIFICATION : Outline.NOTIFICATION;
		},
		notifyLabel(): string
		{
			return this.isNotified ? this.messages.notifyOff : this.messages.notifyOn;
		},
		// Named and stateful like the chevron of a row of the favorites block, out of the same pair of
		// phrases: holding nothing but an icon, the button had no accessible name at all.
		disclosureLabel(): string
		{
			return this.isExpanded ? this.messages.favoriteCollapse : this.messages.favoriteExpand;
		},
		favoriteLabel(): string
		{
			return this.isFavorite ? this.messages.favoriteOff : this.messages.favoriteOn;
		},
		branchError(): string | null
		{
			if ((!this.isFavoritesContext && !this.isMoveTarget) || typeof this.branchErrorOf !== 'function')
			{
				return null;
			}

			return this.branchErrorOf(this.doc);
		},
		// Level of the children of this row - the notice stands with them, not with the row above.
		branchErrorStyle(): Object
		{
			return { paddingLeft: `${16 + (this.normalizedLevel + 1) * this.indentStep}px` };
		},
		isRenaming(): boolean
		{
			if (this.noteRename)
			{
				return this.noteRename.rowKey() === this.rowMenuKey;
			}

			return this.renamingDocId === Number(this.doc.id);
		},
		canRenameRow(): boolean
		{
			return this.noteRename !== null && !this.isPublicMode && !this.isMoveTarget && this.canEditCurrentDocument;
		},
		// The favorites block is short and is not windowed.
		branchWindow(): Object | null
		{
			return this.isFavoritesContext ? null : this.noteBranchWindow;
		},
		isBranchStubbed(): boolean
		{
			return this.branchWindow?.isStubbed(this.treeNamespace, Number(this.doc.collectionId), Number(this.doc.id))
				=== true
			;
		},
		branchStubStyle(): Object
		{
			const height = this.branchWindow.stubHeight(
				this.treeNamespace,
				Number(this.doc.collectionId),
				Number(this.doc.id),
			);

			return { height: `${height}px` };
		},
		itemStyle(): Object | null
		{
			const style = this.isDropAfterExpanded ? { ...this.rowStyle } : null;

			return style;
		},
		branchRows(): Object
		{
			if (!this.branchWindow)
			{
				return { rows: this.children, head: 0, tail: 0, gaps: {} };
			}

			const collectionId = Number(this.doc.collectionId);

			return this.branchWindow.rowsOf(this.treeNamespace, collectionId, Number(this.doc.id), this.children);
		},
		docHref(): string
		{
			const id = Number(this.doc?.id);

			return Number.isFinite(id) && id > 0 ? `${this.noteRouterBase}document/${id}/` : '';
		},
	},
	watch: {
		shareHintText(): void
		{
			this.syncShareTooltip();
		},
		hasLongPress(): void
		{
			this.syncLongPress();
		},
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
			// Read before the render takes the copy away.
			this.isRenameLifted = value && this.isTitleCopyUp();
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
		// The tooltip goes with the dot: it is laid over the row while the row is new and has both facts.
		syncShareTooltip(): void
		{
			this.dropShareTooltip();
			const text = this.shareHintText;
			if (text !== null && this.$refs.row)
			{
				this.shareTooltip = attachShareTooltip(this.$refs.row, text);
			}
		},
		// The tooltip hangs on the row, while the keyboard focus stands on its title: the row itself never takes it.
		onTitleFocus(event: FocusEvent): void
		{
			if (event.target?.matches?.(':focus-visible'))
			{
				this.shareTooltip?.show();
			}
		},
		onTitleBlur(): void
		{
			this.shareTooltip?.hide();
		},
		dropShareTooltip(): void
		{
			this.shareTooltip?.destroy();
			this.shareTooltip = null;
		},
		getDocumentTitle(doc: SidebarDocument): string | null
		{
			const title = String(doc?.title ?? '').trim();

			return title === '' ? null : title;
		},
		onToggle(event: Event): void
		{
			event.stopPropagation();
			this.$emit('toggle', this.doc, { deep: event.shiftKey === true });
		},
		// Selects only; expanding the branch is left to the chevron so the tree does not move under the pointer.
		onOpen(): void
		{
			NoteAnalytics.documentViewed('side_menu');
			this.$emit('open', this.doc);
		},
		isTitleCopyUp(): boolean
		{
			const copy = this.$refs.row?.querySelector('.tree-row__peek-rest');

			return copy instanceof HTMLElement && getComputedStyle(copy).visibility === 'visible';
		},
		startRename(): void
		{
			if (this.canRenameRow)
			{
				this.noteRename.start(this.doc, this.rowMenuKey);
			}
		},
		// Only under a mouse: on a touch screen the second tap would open the field instead of the document.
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
		onTitleClick(event: MouseEvent): void
		{
			if (this.isRenaming)
			{
				return;
			}
			// Let the browser handle modifier keys, middle/right click natively
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
			{
				return;
			}
			event.preventDefault();
			this.onOpen();
		},
		onPrefetchChildren(): void
		{
			if (this.isMoveTarget)
			{
				return;
			}

			this.$emit('prefetch-children', this.doc);
		},
		// In the window the whole row is the place: pressing it chooses it, and opens nothing.
		onTargetClick(): void
		{
			if (!this.isMoveTarget || this.isDisabledTarget)
			{
				return;
			}

			this.$emit('select', this.doc);
		},
		onCreateChild(event: Event): void
		{
			if (!this.canCreateChild)
			{
				return;
			}

			event.stopPropagation();
			this.$emit('create-child', this.doc);
		},
		onToggleFavorite(event: Event): void
		{
			event.stopPropagation();
			this.toggleFavoriteOfRow();
		},
		toggleFavoriteOfRow(): Promise<boolean> | void
		{
			return this.toggleDocumentFavorite(this.doc, this.favoriteHint());
		},
		// The namespace of the row goes with it: the block reads the branch of a starred document
		// through the tree the row was starred in (expandVia in DTO-01).
		favoriteHint(): Object
		{
			return { expandVia: this.treeNamespace === 'shared' ? 'accessibleTree' : 'tree' };
		},
		// Composed at the press, from the rights and the state the row has right now.
		getRowMenuEntries(): Object
		{
			const states = this.noteRowStates?.(this.doc) ?? {};
			const rights = resolveRowRights({
				context: this.rowMenuContext,
				canEditCollection: this.canManageCurrentDocument,
				isArchived: false,
				collectionArchived: states.collectionArchived === true,
				rightsPending: states.rightsPending === true,
			});
			const entries = buildDocumentRowMenu({
				entityType: 'document',
				rights,
				isFavorite: this.isFavorite,
				canRename: this.canRenameRow,
				// The bell's own surface: a row of the block with a subscription state to show.
				hasNotifySurface: this.notifyState !== null,
				isNotified: this.isNotified,
				isMuted: this.isMuteInEffect,
				canCreateChild: this.hasRowSheet && this.canCreateChild,
			});

			return { entries, rights };
		},
		// `fromNativeSheet`: the sheet of the application, which takes the focus of the web view along with it.
		getRowMenuHandlers(rights: Object, { fromNativeSheet = false }: { fromNativeSheet?: boolean } = {}): Object
		{
			const handlers = this.noteRowMenu?.handlers ?? {};
			// The right the menu was built on goes with the document: the actions do not ask for it again.
			const rowDocument = () => ({ ...this.doc, canEditCollection: rights.canDelete });
			const options = (type) => ({
				opener: this.$refs.rowMenu?.$el ?? null,
				recorder: this.beginRecord(type),
			});

			return {
				createChild: () => this.$emit('create-child', this.doc, { fromNativeSheet }),
				favorite: () => this.switchFavoriteFromMenu(),
				rename: () => this.startRename(),
				notify: () => this.switchNotifyFromMenu(),
				move: () => handlers.openMove?.(rowDocument(), options('move')),
				archive: () => handlers.archive?.(rowDocument(), options('archive')),
				delete: () => handlers.remove?.(rowDocument(), options('delete')),
			};
		},
		getRowMenuItems(): Array<Object>
		{
			const { entries, rights } = this.getRowMenuEntries();

			return toActionMenuItems(entries, this.getRowMenuHandlers(rights), buildRowMenuMessages());
		},
		// The record of an action for "Undo" - in the mobile layout only.
		beginRecord(type: string): Object | null
		{
			if (!this.hasRowSheet)
			{
				return null;
			}

			return this.noteRowSheet.lastAction?.begin?.(type, this.doc) ?? null;
		},
		// The "..." and the long press of the mobile layout. Outside the application the long press presses
		// the "..." and the web menu opens; a closed sheet runs nothing.
		async openRowSheet(): Promise<void>
		{
			const port = this.noteRowSheet?.port;
			if (port?.isNative?.() !== true)
			{
				this.$refs.rowMenu?.$el?.click();

				return;
			}

			const { entries, rights } = this.getRowMenuEntries();
			const handlers = this.getRowMenuHandlers(rights, { fromNativeSheet: true });
			const choice = await port.open(toRowSheetSpec(entries, {
				title: String(this.doc.title ?? ''),
				emoji: this.emoji,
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
		switchFavoriteFromMenu(): Promise<void>
		{
			const wasOn = this.isFavorite;
			const isDone = (isFavorite) => Type.isBoolean(isFavorite) && isFavorite !== wasOn;
			const recorder = this.beginRecord('favorite');
			const { doc, toggleDocumentFavorite } = this;
			const hint = this.favoriteHint();
			recorder?.capture({
				revert: async () => {
					const isFavorite = await toggleDocumentFavorite(doc, hint);

					return Type.isBoolean(isFavorite) && isFavorite === wasOn;
				},
			});

			return settleRowSwitch(() => recordSwitch(this.toggleFavoriteOfRow(), recorder, isDone, !wasOn), {
				opener: this.$refs.rowMenu?.$el ?? null,
				title: this.doc.title,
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
			const wasOn = this.isNotified && !this.isMuteInEffect;
			const isDone = (written) => written === true;
			const recorder = this.beginRecord('notify');
			const { doc, toggleNotify } = this;
			recorder?.capture({ revert: async () => await toggleNotify?.(doc) === true });

			return settleRowSwitch(() => recordSwitch(this.toggleNotify?.(this.doc), recorder, isDone, !wasOn), {
				opener: this.$refs.rowMenu?.$el ?? null,
				title: this.doc.title,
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
		onToggleNotify(event: Event): void
		{
			event.stopPropagation();
			if (typeof this.toggleNotify === 'function')
			{
				this.toggleNotify(this.doc);
			}
		},
		onDragStart(event: DragEvent): void
		{
			if (!this.canDragCurrentDocument)
			{
				event.preventDefault();

				return;
			}

			this.$emit('start-drag', { doc: this.doc, nativeEvent: event });
		},
		onMoveKeyDown(event: KeyboardEvent): void
		{
			if (!this.canDragCurrentDocument || !event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey)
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

			this.$emit('move-by-keyboard', { doc: this.doc, direction });
		},
		onDragEnd(): void
		{
			this.$emit('end-drag');
		},
		onFileDragOver(event: DragEvent): void
		{
			// A dropped file becomes a document inside the row it landed on - a tree gesture, and the
			// block is not the tree.
			if (this.isFavoritesContext || this.isMoveTarget || !event.dataTransfer?.types?.includes('Files'))
			{
				return;
			}

			event.preventDefault();
			this.$emit('file-drag-over', { doc: this.doc, nativeEvent: event });
		},
		onFileDrop(event: DragEvent): void
		{
			if (this.isFavoritesContext || this.isMoveTarget || !event.dataTransfer?.types?.includes('Files'))
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.$emit('file-drop', { doc: this.doc, nativeEvent: event });
		},
		onChildrenDragEnter(event: DragEvent): void
		{
			this.$emit('branch-drag-enter', this.branchDragPayload(event));
		},
		onChildrenDragOver(event: DragEvent): void
		{
			this.$emit('branch-drag-over', this.branchDragPayload(event));
		},
		onChildrenDrop(event: DragEvent): void
		{
			this.$emit('branch-drop', this.branchDragPayload(event));
		},
		branchDragPayload(event: DragEvent): Object
		{
			return {
				branchElement: event.currentTarget,
				collectionId: this.doc.collectionId,
				parentId: this.doc.id,
				nativeEvent: event,
				scope: this.dragScope,
			};
		},
		// A method, not an inline function: an inline ref is a new function on every render, and Vue calls the
		// old one with null each time.
		registerBranch(element: HTMLElement | null): void
		{
			this.branchWindow?.register(
				this.treeNamespace,
				Number(this.doc.collectionId),
				Number(this.doc.id),
				element instanceof HTMLElement ? element : null,
			);
		},
		isMotionHeld(): boolean
		{
			return this.noteMotionHeld?.() === true;
		},
		registerHeadSpacer(element: HTMLElement | null): void
		{
			this.registerSpacer('head', element);
		},
		registerTailSpacer(element: HTMLElement | null): void
		{
			this.registerSpacer('tail', element);
		},
		childGapRef(child: SidebarDocument): Function
		{
			const id = Number(child.id);
			if (!this.childGapRefs.has(id))
			{
				this.childGapRefs.set(id, (element) => this.registerSpacer(`gap:${id}`, element));
			}

			return this.childGapRefs.get(id);
		},
		registerSpacer(edge: string, element: HTMLElement | null): void
		{
			this.branchWindow?.registerSpacer(
				this.treeNamespace,
				Number(this.doc.collectionId),
				Number(this.doc.id),
				edge,
				element instanceof HTMLElement ? element : null,
			);
		},
		// The field takes the title once, as it opens: a bound value is written again on every render of the
		// row, and a title that arrives while typing ("Undo" of the previous rename) would wipe what is typed.
		onRenameInputMounted(vnode: { el: HTMLInputElement }): void
		{
			const input = vnode.el;
			input.value = String(this.doc.title ?? '');
		},
		onRenameKeyEnter(event: KeyboardEvent): void
		{
			if (!isApplyingEnter(event))
			{
				return;
			}

			// The submit of the form would apply the name a second time.
			event.preventDefault();
			this.applyRename();
		},
		// "Done" of the on-screen keyboard: some keyboards send no Enter the field could hear, the form hears it.
		onRenameSubmit(): void
		{
			this.applyRename();
		},
		applyRename(): void
		{
			// A finger needs no focus back on the row: on a phone it would only draw the ring of the focus.
			this.renameReturnFocus = !this.isMobileLayout;
			this.$refs.renameInput?.blur();
		},
		onRenameKeyEscape(event: KeyboardEvent): void
		{
			// The mobile panel closes on an Escape nobody answered, and this one is answered here.
			event?.preventDefault();
			this.renameCancelled = true;
			this.renameReturnFocus = true;
			this.$refs.renameInput?.blur();
		},
		// Nothing unchanged goes to the server, and a failed save leaves the field open as typed.
		async saveRename(input: HTMLInputElement): Promise<void>
		{
			if (this.renameSaving || !this.isRenaming)
			{
				return;
			}

			const value = input.value.trim();
			if (this.renameCancelled || value === '' || value === String(this.doc.title ?? ''))
			{
				this.noteRename.cancel();

				return;
			}

			this.renameSaving = true;
			const saved = await this.noteRename.save(this.doc, value).finally(() => {
				this.renameSaving = false;
			});
			if (!saved && this.isRenaming)
			{
				this.renameReturnFocus = false;
				this.$refs.renameInput?.focus();
			}
		},
		async onRenameBlur(event: FocusEvent): Promise<void>
		{
			if (this.noteRename)
			{
				await this.saveRename(event.target);

				return;
			}

			if (this.renameCancelled)
			{
				this.$emit('cancel-rename-doc');

				return;
			}

			const value = event.target.value.trim();
			if (!value)
			{
				this.$emit('cancel-rename-doc');

				return;
			}

			this.$emit('confirm-rename-doc', { doc: this.doc, title: value });
		},
	},
	template: `
		<li
			:class="{ 'is-drop-after': isDropAfterExpanded }"
			:style="itemStyle"
			v-bind="treeItemAttrs"
		>
			<div
				v-if="gapBefore > 0"
				:ref="gapRef ?? undefined"
				class="tree-branch__stub"
				:style="{ height: gapBefore + 'px' }"
				aria-hidden="true"
			></div>
			<div
				ref="row"
				class="tree-row"
				data-tree-row
				:data-doc-id="doc.id"
				:class="[
					{ 'is-active': isSelected },
					dropClass,
					{ 'is-drag-source': isDragSource },
					{ 'has-actions': canManageCurrentDocument && !isRenaming && !isMoveTarget },
					{ 'is-row-menu-open': isRowMenuOpen },
					{ 'is-move-target': isMoveTarget },
					{ 'is-target-disabled': isDisabledTarget },
					{ 'is-flush': isFlushRow },
					{ 'is-renaming': isRenaming },
					{ 'is-rename-lifted': isRenaming && isRenameLifted },
					{ 'has-emoji-swap': hasEmojiSwap }
					]"
				:style="rowStyle"
				:data-unread="isUnreadRow ? 'true' : null"
				v-bind="rowTreeAttrs"
				:draggable="isRowDraggable"
				@mouseenter="onPrefetchChildren"
				@dragstart="onDragStart"
				@dragend="onDragEnd"
				@dragover="onFileDragOver($event)"
				@drop="onFileDrop($event)"
				@click="onTargetClick"
			>
				<span class="tree-row__pill" aria-hidden="true"><span class="tree-row__pill-fill"></span></span>
				<!-- A flat row stands at the left edge already: a copy would only cover its icon, so its title ends in
				     an ellipsis before the controls, as the title of any row does. -->
				<span v-if="!isMoveTarget && !isRenaming && !isFlushRow" class="tree-row__peek" aria-hidden="true">
					<span class="tree-row__peek-inner">
						<span
							class="tree-row__peek-rest"
							@click="onTitleClick"
							@mousedown="onTitleMouseDown"
							@dblclick="onTitleDoubleClick"
						>
							<button
								v-if="canExpand"
								type="button"
								class="tree-row__peek-chevron"
								:class="{ 'is-expanded': isExpanded }"
								tabindex="-1"
								@click="onToggle"
								@dblclick.stop
							>
								<BIcon name="chevron-right-l" :size="16" />
							</button>
							<span
								v-if="emoji !== null && !isFlushRow"
								class="tree-row__emoji"
								:class="{ 'tree-row__emoji--peek-overlay': hasEmojiSwap }"
							>{{ emoji }}</span>
							<!-- A link as the title it covers: a modified or middle click and the menu of a link reach it. -->
							<a
								class="tree-row__peek-title"
								:href="docHref"
								tabindex="-1"
								draggable="false"
							>{{ doc.title }}</a>
						</span>
					</span>
				</span>
				<span
					class="tree-item tree-button"
					:title="isRenaming || shareHintText !== null ? null : getDocumentTitle(doc)"
				>
					<span v-if="!isFlushRow" class="tree-row__indent" aria-hidden="true"></span>
					<button v-if="canExpand" type="button" class="tree-disclosure"
							:class="{ 'is-expanded': isExpanded }"
							:aria-label="isMoveTarget ? null : disclosureLabel"
							:aria-expanded="isMoveTarget ? null : isExpanded.toString()"
							:tabindex="isMoveTarget ? -1 : null"
							:aria-hidden="isMoveTarget ? 'true' : null"
							:data-tree-toggle="isMoveTarget ? null : ''"
							data-testid="note-sidebar-doc-disclosure"
							@click="onToggle">
						<BIcon name="chevron-right-l" :size="16" color="var(--ui-color-base-1)" />
					</button>
					<span v-else class="tree-disclosure-spacer"></span>
					<span
						v-if="hasEmojiInDisclosure"
						class="tree-row__emoji tree-row__emoji--overlay"
						aria-hidden="true"
					>{{ emoji }}</span>
					<span
						v-else-if="hasEmojiColumn"
						class="tree-row__emoji"
						aria-hidden="true"
					>{{ emoji }}</span>
					<template v-if="isFlushRow">
						<span
							v-if="emoji !== null"
							class="tree-row__icon tree-row__icon--emoji"
							aria-hidden="true"
						>{{ emoji }}</span>
						<BIcon v-else class="tree-row__icon" :name="Outline.FILE" :size="18" />
					</template>
					<form v-if="isRenaming" class="tree-title-form" @submit.prevent="onRenameSubmit">
						<input
							:id="nameId"
							class="tree-title-input"
							type="text"
							enterkeyhint="done"
							autocomplete="off"
							@vue:mounted="onRenameInputMounted"
							:maxlength="noteRename ? 255 : null"
							@keydown.enter="onRenameKeyEnter($event)"
							@keydown.escape="onRenameKeyEscape($event)"
							:aria-label="noteRename ? noteRename.label : null"
							@blur="onRenameBlur($event)"
							@click.stop
							ref="renameInput"
						/>
					</form>
					<span v-else-if="isMoveTarget" class="tree-title">{{ doc.title }}</span>
					<span v-else class="row-title">
						<a
							ref="titleLink"
							:id="nameId"
							class="tree-title tree-title-link"
							data-kb-name
							data-tree-focus
							:href="docHref"
							:aria-keyshortcuts="moveShortcuts"
							:aria-label="newRowLabel"
							:aria-describedby="shareHintText === null ? null : shareHintId"
							draggable="false"
							@click="onTitleClick"
							@mousedown="onTitleMouseDown"
							@dblclick="onTitleDoubleClick"
							@keydown="onMoveKeyDown"
							@focus="onTitleFocus"
							@blur="onTitleBlur"
						>{{ doc.title }}</a>
						<visually-hidden v-if="shareHintText !== null" :id="shareHintId">{{ shareHintText }}</visually-hidden>
						<span v-if="isUnreadRow" class="tree-row__new-dot" aria-hidden="true"></span>
						<span class="row-title__clip" aria-hidden="true"></span>
						<span class="row-title__cover" aria-hidden="true"></span>
					</span>
				</span>
				<span v-if="!isRenaming && !isMoveTarget" class="tree-actions-anchor">
					<span class="tree-actions" @click.capture="onRowActionsClickCapture">
						<!-- The bell of a row of the block: filled where notifications arrive,
						     struck through where they are muted. A row with neither draws nothing and holds
						     no room - exactly like the "create child" button of the tree, so a row of the
						     block lays out identically to the same row in the tree. -->
						<button
							v-if="hasNotifyBell"
							type="button"
							class="row-action-btn row-action-btn--notify"
							:class="{ 'is-on': isNotified, 'is-muted': isMuteInEffect }"
							:title="notifyLabel"
							:aria-label="messages.notifyState"
							:aria-pressed="isNotified.toString()"
							@click="onToggleNotify($event)"
						>
							<BIcon :name="notifyIcon" :size="16" />
						</button>
						<button
							v-if="canCreateChild && !isMobileRow"
							class="row-action-btn row-action-btn--create"
							type="button"
							:title="messages.createChildDocument"
							:aria-label="messages.createChildDocument"
							data-testid="note-sidebar-doc-create-child"
							@click="onCreateChild"
						>
							<BIcon name="plus-l" :size="20" />
						</button>
						<button
							v-if="showFavoriteToggle"
							class="row-action-btn row-action-btn--favorite"
							:class="{ 'is-on': isFavorite }"
							type="button"
							:title="favoriteLabel"
							:aria-label="messages.favoriteState"
							:aria-pressed="isFavorite.toString()"
							data-testid="note-sidebar-doc-favorite"
							@click="onToggleFavorite($event)"
						>
							<BIcon :name="isFavorite ? Solid.FAVORITE : Outline.FAVORITE" :size="16" />
						</button>
						<ActionMenuButton
							v-if="hasRowMenu"
							ref="rowMenu"
							class="row-action-btn row-action-btn--menu"
							:get-items="getRowMenuItems"
							:menu-key="rowMenuKey"
							:service="noteRowMenu.service"
							:aria-label="rowMenuLabel"
							:size="20"
							test-id="note-sidebar-row-menu"
							@open="onRowMenuOpen"
							@close="onRowMenuClose"
						/>
					</span>
				</span>
			</div>
			<ExpandTransition :loading="isLoadingChildren(doc.collectionId, doc.id)">
			<ul
				v-if="isExpanded"
				:ref="registerBranch"
				class="tree-branch tree-children"
				role="group"
				v-on="branchDragHandlers"
			>
				<li v-if="isBranchStubbed" class="tree-branch__stub" :style="branchStubStyle" aria-hidden="true"></li>
				<template v-else>
				<!-- Move-only group: a row dragged to another place travels there instead of jumping (the
				     same 120ms the favorites block uses). No enter or leave here - appearing and
				     disappearing branches are already animated by ExpandTransition around this list. -->
				<li
					v-if="branchRows.head > 0"
					:ref="registerHeadSpacer"
					class="tree-branch__stub"
					:style="{ height: branchRows.head + 'px' }"
					aria-hidden="true"
				></li>
				<TransitionGroup name="sidebar-row" :css="!isMotionHeld()">
				<tree-node
					v-for="child in branchRows.rows"
					:key="child.id"
					:doc="child"
					:gap-before="branchRows.gaps[child.id] ?? 0"
					:gap-ref="childGapRef(child)"
					:level="level + 1"
					:selected-doc-id="selectedDocId"
					:expanded-docs="expandedDocs"
					:get-children="getChildren"
					:is-loading-children="isLoadingChildren"
					:has-next-children="hasNextChildren"
					:can-edit-document="canEditDocument"
					:can-manage-document="canManageDocument"
					:is-document-favorite="isDocumentFavorite"
					:toggle-document-favorite="toggleDocumentFavorite"
					:notify-state-of="notifyStateOf"
					:toggle-notify="toggleNotify"
					:branch-error-of="branchErrorOf"
					:messages="messages"
					:doc-drag-item="docDragItem"
					:doc-drop-target="docDropTarget"
					:file-drop-target="fileDropTarget"
					:renaming-doc-id="renamingDocId"
					:tree-namespace="treeNamespace"
					:row-context="rowContext"
					:can-move-document="canMoveDocument"
					:drag-scope="dragScope"
					:is-target-disabled="isTargetDisabled"
					:target-description-of="targetDescriptionOf"
					:focused-doc-id="focusedDocId"
					@toggle="(doc, options) => $emit('toggle', doc, options)"
					@open="$emit('open', $event)"
					@prefetch-children="$emit('prefetch-children', $event)"
					@load-more="$emit('load-more', $event)"
					@start-drag="$emit('start-drag', $event)"
					@branch-drag-enter="$emit('branch-drag-enter', $event)"
					@branch-drag-over="$emit('branch-drag-over', $event)"
					@branch-drop="$emit('branch-drop', $event)"
					@end-drag="$emit('end-drag')"
					@create-child="(doc, options) => $emit('create-child', doc, options)"
					@rename-doc="$emit('rename-doc', $event)"
					@delete-doc="$emit('delete-doc', $event)"
					@confirm-rename-doc="$emit('confirm-rename-doc', $event)"
					@cancel-rename-doc="$emit('cancel-rename-doc')"
					@file-drag-over="$emit('file-drag-over', $event)"
					@file-drop="$emit('file-drop', $event)"
					@retry-branch="$emit('retry-branch', $event)"
					@move-by-keyboard="$emit('move-by-keyboard', $event)"
					@select="$emit('select', $event)"
				/>
				</TransitionGroup>
				<li
					v-if="branchRows.tail > 0"
					:ref="registerTailSpacer"
					class="tree-branch__stub"
					:style="{ height: branchRows.tail + 'px' }"
					aria-hidden="true"
				></li>
				<li v-if="isLoadingChildren(doc.collectionId, doc.id)" class="sidebar-muted" role="none">
					<SidebarLoader :level="loaderLevel" :tree-level="childTreeLevel" />
				</li>
				<!-- The failure of a nested branch stays in the row that opened it, with the same
				     second attempt a top-level row of the block offers. -->
				<li
					v-if="branchError !== null"
					class="sidebar-muted sidebar-muted--flow favorites-empty"
					:style="branchErrorStyle"
					v-bind="branchErrorAttrs"
				>
					{{ branchError }}
					<button type="button" class="favorites-retry" @click="$emit('retry-branch', doc)">
						{{ messages.favoritesRetry }}
					</button>
				</li>
				<li
					v-if="hasNextChildren(doc.collectionId, doc.id)"
					class="doc-load-more-sentinel js-doc-load-more-sentinel"
					:data-collection-id="doc.collectionId"
					:data-parent-id="doc.id"
					:data-tree-namespace="treeNamespace"
					role="none"
					aria-hidden="true"
				/>
				</template>
			</ul>
			</ExpandTransition>
		</li>
	`,
};

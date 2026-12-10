import { Browser, Event, Loc } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { TeleportTargetMixin } from '../utils/teleport-target';
import { TextSelection } from '@tiptap/pm/state';

import { isCaretInsideWord, isPointOnWord } from '../utils/context-menu-target.ts';
import { findTableAtSelection } from '../utils/table-alignment';
import { isTableHeaderRowActive } from '../utils/table-header-row.ts';

export const TableContextMenuComponent = {
	name: 'TableContextMenu',
	components: {
		BIcon,
	},
	mixins: [TeleportTargetMixin],
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
	},
	data()
	{
		return {
			visible: false,
			activeIndex: 0,
			posX: 0,
			posY: 0,
			Outline,
		};
	},
	computed: {
		menuLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_TABLE_ACTIONS');
		},
		menuItems(): Object[]
		{
			void this.editorTick;

			return [
				{
					key: 'addRowBefore',
					testId: 'note-editor-table-menu-row-before-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_ROW_BEFORE'),
					action: () => this.editor.chain().focus().addRowBefore().run(),
					canRun: this.editor?.can().addRowBefore() ?? false,
				},
				{
					key: 'addRowAfter',
					testId: 'note-editor-table-menu-row-after-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_ROW_AFTER'),
					action: () => this.editor.chain().focus().addRowAfter().run(),
					canRun: this.editor?.can().addRowAfter() ?? false,
				},
				{
					key: 'deleteRow',
					testId: 'note-editor-table-menu-row-delete-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_ROW_DELETE'),
					action: () => this.editor.chain().focus().deleteRow().run(),
					canRun: this.editor?.can().deleteRow() ?? false,
				},
				{ key: 'sep1', separator: true },
				{
					key: 'addColumnBefore',
					testId: 'note-editor-table-menu-col-before-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_COL_BEFORE'),
					action: () => this.editor.chain().focus().addColumnBefore().run(),
					canRun: this.editor?.can().addColumnBefore() ?? false,
				},
				{
					key: 'addColumnAfter',
					testId: 'note-editor-table-menu-col-after-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_COL_AFTER'),
					action: () => this.editor.chain().focus().addColumnAfter().run(),
					canRun: this.editor?.can().addColumnAfter() ?? false,
				},
				{
					key: 'deleteColumn',
					testId: 'note-editor-table-menu-col-delete-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_COL_DELETE'),
					action: () => this.editor.chain().focus().deleteColumn().run(),
					canRun: this.editor?.can().deleteColumn() ?? false,
				},
				{ key: 'sep2', separator: true },
				{
					key: 'mergeOrSplit',
					testId: 'note-editor-table-menu-merge-split-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_MERGE_SPLIT'),
					action: () => this.editor.chain().focus().mergeOrSplit().run(),
					canRun: this.editor?.can().mergeOrSplit() ?? false,
				},
				{ key: 'sep3', separator: true },
				{
					key: 'headerRow',
					testId: 'note-editor-table-menu-header-row-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_HEADER_ROW'),
					checkable: true,
					checked: this.editor ? isTableHeaderRowActive(this.editor.state) : false,
					action: () => this.editor.chain().focus().toggleTableHeaderRow().run(),
					canRun: this.editor?.can().toggleTableHeaderRow() ?? false,
				},
				{ key: 'sep4', separator: true },
				{
					key: 'deleteTable',
					testId: 'note-editor-table-menu-delete-btn',
					label: Loc.getMessage('NOTE_EDITOR_TABLE_DELETE'),
					action: () => this.editor.chain().focus().deleteTable().run(),
					canRun: this.editor?.can().deleteTable() ?? false,
				},
			];
		},
		focusableItems(): Object[]
		{
			return this.menuItems.filter((item) => !item.separator && item.canRun);
		},
	},
	mounted()
	{
		this.handleRightMouseDown = this.handleRightMouseDown.bind(this);
		this.handleContextMenu = this.handleContextMenu.bind(this);
		this.handleDocumentClick = this.handleDocumentClick.bind(this);
		this.handleDocumentKeydown = this.handleDocumentKeydown.bind(this);
		this.closeOnViewportChange = this.closeOnViewportChange.bind(this);

		Event.bind(document, 'mousedown', this.handleRightMouseDown, true);
		Event.bind(document, 'contextmenu', this.handleContextMenu, true);
		Event.bind(document, 'click', this.handleDocumentClick, true);
		Event.bind(document, 'keydown', this.handleDocumentKeydown, true);
		Event.bind(window, 'scroll', this.closeOnViewportChange, { passive: true, capture: true });
		Event.bind(window, 'resize', this.closeOnViewportChange, { passive: true });
	},
	beforeUnmount()
	{
		Event.unbind(document, 'mousedown', this.handleRightMouseDown, true);
		Event.unbind(document, 'contextmenu', this.handleContextMenu, true);
		Event.unbind(document, 'click', this.handleDocumentClick, true);
		Event.unbind(document, 'keydown', this.handleDocumentKeydown, true);
		Event.unbind(window, 'scroll', this.closeOnViewportChange, true);
		Event.unbind(window, 'resize', this.closeOnViewportChange);
	},
	methods: {
		handleRightMouseDown(event: MouseEvent): void
		{
			if (event.button !== 2 || !this.editor?.isEditable)
			{
				return;
			}

			const editorDom = this.editor.view?.dom;
			if (!editorDom || !editorDom.contains(event.target))
			{
				return;
			}

			const cell = event.target.closest('td, th');
			if (!cell)
			{
				return;
			}

			const { selection } = this.editor.state;
			if (selection.$anchorCell)
			{
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		},
		handleContextMenu(event: MouseEvent): void
		{
			if (!this.editor?.isEditable)
			{
				return;
			}

			const editorDom = this.editor.view?.dom;
			if (!editorDom || !editorDom.contains(event.target))
			{
				this.close();

				return;
			}

			// A long press carries a point but no button, so the button alone would send it down
			// the keyboard path and the blank part of a cell would never reach this menu.
			const hasClickPoint = event.button === 2 || event.pointerType === 'touch';
			// WKWebView ignores preventDefault on contextmenu (WebKit 244149), so our menu would
			// be drawn on top of the system one instead of replacing it. Safari has no keyboard
			// invocation to spare, which is why this leaves the whole event to the system.
			if (Browser.isIOS())
			{
				this.close();

				return;
			}

			// The Menu key and Shift+F10 report no button and target the editable root, not the cell.
			// This comes before the cell-range branch below: a keyboard event has no point to open at,
			// whatever the selection is.
			if (!hasClickPoint)
			{
				this.openAtCaret(event);

				return;
			}

			if (this.editor.state.selection.$anchorCell)
			{
				event.preventDefault();
				this.openAt(event.clientX, event.clientY);

				return;
			}

			const cell = event.target.closest('td, th');
			// A picture has browser items of its own that nothing here replaces.
			if (!cell || event.target.closest('img, video, audio') || isPointOnWord(event.clientX, event.clientY, cell))
			{
				this.close();

				return;
			}

			this.placeCaretAt(event.clientX, event.clientY);
			event.preventDefault();
			this.openAt(event.clientX, event.clientY);
		},
		openAtCaret(event: Event): void
		{
			const { selection } = this.editor.state;
			const { $anchorCell, $from } = selection;
			if (!findTableAtSelection(selection))
			{
				this.close();

				return;
			}

			// Over a cell range the word rule does not apply at all: $from.parent is a cell, not the
			// line of text the rule is about.
			if (!$anchorCell && isCaretInsideWord($from.parent.textContent, $from.parentOffset))
			{
				this.close();

				return;
			}

			event.preventDefault();
			this.openAtSelection();
		},
		// Entry point of the table menu hotkey: note-editor.js turns the intent into this call. The
		// word rule is deliberately absent here, because it only decides who owns a `contextmenu`
		// event and a hotkey has no rival to lose it to. The keymap has already consumed the key, so
		// there is nothing left to cancel either.
		openFromHotkey(): void
		{
			if (!this.editor?.isEditable || !findTableAtSelection(this.editor.state.selection))
			{
				return;
			}

			this.openAtSelection();
		},
		// Placement for every invocation that carries no point of its own: the hotkey and the Menu key.
		openAtSelection(): void
		{
			const { state, view } = this.editor;
			const coords = view.coordsAtPos(state.selection.from);

			this.openAt(coords.left, coords.bottom);
		},
		// The menu commands read the editor selection, and the right click may land in a cell the
		// caret was never in.
		placeCaretAt(posX: number, posY: number): void
		{
			const { state, view } = this.editor;
			const position = view.posAtCoords({ left: posX, top: posY });
			if (!position)
			{
				return;
			}

			view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(position.pos))));
		},
		openAt(posX: number, posY: number): void
		{
			this.activeIndex = 0;
			this.posX = posX;
			this.posY = posY;
			this.visible = true;

			this.$nextTick(() => {
				this.clampPosition();
				this.focusFirstItem();
			});
		},
		clampPosition(): void
		{
			const menu = this.$refs.contextMenu;
			if (!menu)
			{
				return;
			}

			const rect = menu.getBoundingClientRect();
			const viewportWidth = window.innerWidth;
			// on iOS the on-screen keyboard shrinks the visual viewport only
			const viewportHeight = window.visualViewport?.height ?? window.innerHeight;

			if (this.posX + rect.width > viewportWidth)
			{
				this.posX = viewportWidth - rect.width - 4;
			}

			if (this.posY + rect.height > viewportHeight)
			{
				this.posY = viewportHeight - rect.height - 4;
			}

			if (this.posX < 0)
			{
				this.posX = 4;
			}

			if (this.posY < 0)
			{
				this.posY = 4;
			}
		},
		close(): void
		{
			this.visible = false;
			this.activeIndex = 0;
		},
		// The menu holds the focus while it is open, so closing it hands the focus back to the
		// caret rather than dropping it on <body>.
		closeAndFocusEditor(): void
		{
			this.close();
			this.editor?.commands.focus();
		},
		// Scrolling and resizing drop the menu while the focus is still inside it, so the focus goes
		// back to the editor first and the node leaves after. view.focus() rather than the shared
		// closeAndFocusEditor(): its focus command scrolls to the caret a frame later, which would
		// undo the very scroll that closed the menu. handleDocumentClick deliberately stays on plain
		// close(): it runs in the capture phase, before the browser moves the focus onto the clicked
		// element, and returning the focus to the editor there would take it away from that element.
		closeOnViewportChange(): void
		{
			if (!this.visible)
			{
				return;
			}

			this.editor?.view.focus();
			this.close();
		},
		getMenuItemElements(): HTMLElement[]
		{
			const menu = this.$refs.contextMenu;

			return menu
				? [...menu.querySelectorAll('[role="menuitem"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled])')]
				: []
			;
		},
		focusItemAt(index: number): void
		{
			const items = this.getMenuItemElements();
			if (items.length === 0)
			{
				return;
			}

			this.activeIndex = (index + items.length) % items.length;
			items[this.activeIndex].focus();
		},
		focusFirstItem(): void
		{
			this.focusItemAt(0);
		},
		// roving tabindex: only the item the arrows sit on stays in the tab order
		isActiveItem(item: Object): boolean
		{
			return this.focusableItems[this.activeIndex]?.key === item.key;
		},
		handleMenuKeydown(event: KeyboardEvent): void
		{
			// Tab takes the focus out of the menu, so the menu goes with it. The browser's own Tab is
			// cancelled: the focus is being put back into the editor here, and the default would move
			// it on from there right away.
			if (event.key === 'Tab')
			{
				event.preventDefault();
				this.closeAndFocusEditor();

				return;
			}

			// The item is activated here and the browser's own activation of the button is cancelled,
			// so one key press runs it exactly once.
			if (event.key === 'Enter' || event.key === ' ')
			{
				const item = this.getMenuItemElements().find((element) => element === event.target);
				if (item)
				{
					event.preventDefault();
					item.click();
				}

				return;
			}

			if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
			{
				return;
			}

			const items = this.getMenuItemElements();
			if (items.length === 0)
			{
				return;
			}

			event.preventDefault();

			const isBackward = event.key === 'ArrowUp';
			const current = items.indexOf(document.activeElement);
			if (current === -1)
			{
				this.focusItemAt(isBackward ? items.length - 1 : 0);

				return;
			}

			this.focusItemAt(isBackward ? current - 1 : current + 1);
		},
		handleDocumentClick(event: Event): void
		{
			if (!this.visible)
			{
				return;
			}

			const menu = this.$refs.contextMenu;
			if (menu && menu.contains(event.target))
			{
				return;
			}

			this.close();
		},
		handleDocumentKeydown(event: KeyboardEvent): void
		{
			if (this.visible && event.key === 'Escape')
			{
				// TabIndent arms the exit from the editor on an Escape nobody handled
				// (tab-indent-extension.js), and this one is handled.
				event.preventDefault();
				this.closeAndFocusEditor();
			}
		},
		executeAction(item: Object): void
		{
			if (!item.canRun)
			{
				return;
			}

			item.action();
			this.close();
		},
	},
	// language=Vue
	template: `
		<teleport v-if="hasTeleportTarget('#note-editor-app')" to="#note-editor-app">
			<div
				v-if="visible"
				ref="contextMenu"
				class="note-editor-context-menu"
				role="menu"
				data-testid="note-editor-table-menu"
				data-block-overlay
				:aria-label="menuLabel"
				:style="{ left: posX + 'px', top: posY + 'px' }"
				@keydown="handleMenuKeydown"
			>
				<div class="note-editor-context-menu-card" role="none">
					<template v-for="item in menuItems" :key="item.key">
						<div v-if="item.separator" class="note-editor-context-menu-separator" role="separator"></div>
						<button
							v-else
							class="note-editor-context-menu-item"
							:role="item.checkable ? 'menuitemcheckbox' : 'menuitem'"
							:aria-checked="item.checkable ? String(item.checked) : null"
							:data-testid="item.testId"
							:tabindex="isActiveItem(item) ? 0 : -1"
							:disabled="!item.canRun"
							@click="executeAction(item)"
						><span
							v-if="item.checkable"
							class="note-editor-context-menu-item-check"
							aria-hidden="true"
						><BIcon v-if="item.checked" :name="Outline.CHECK_M" :size="16" /></span>{{ item.label }}</button>
					</template>
				</div>
			</div>
		</teleport>
	`,
};

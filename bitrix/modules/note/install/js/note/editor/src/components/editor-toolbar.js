import { reactive } from 'vue';
import { syncPopoverPositions, clearPopoverOffsets } from '../utils/popover-position';
import { LinkEditingState } from '../services/link-editing-state';
import { findLinkMarkRangeAtPos } from '../services/link-editing';
import { applyHighlightColor, applyTextColor, toggleHeadingLevel } from '../utils/editor-commands';
import { Event, Loc, Type } from 'main.core';
import { FocusZone, FocusKeys, FocusNavigator } from 'ui.a11y';
import {
	ToolbarHistoryGroupComponent,
	ToolbarHeadingGroupComponent,
	ToolbarTextStyleGroupComponent,
	ToolbarBlockGroupComponent,
	ToolbarScriptGroupComponent,
	ToolbarAlignGroupComponent,
	ToolbarInsertGroupComponent,
	ToolbarHighlightLinkGroupComponent,
	ToolbarCalloutGroupComponent,
	ToolbarCopilotGroupComponent,
	ToolbarMoreGroupComponent,
} from './toolbar';

let toolbarSequence = 0;

export const EditorToolbarComponent = {
	name: 'NoteEditorToolbar',
	components: {
		ToolbarHistoryGroupComponent,
		ToolbarHeadingGroupComponent,
		ToolbarTextStyleGroupComponent,
		ToolbarBlockGroupComponent,
		ToolbarScriptGroupComponent,
		ToolbarAlignGroupComponent,
		ToolbarInsertGroupComponent,
		ToolbarHighlightLinkGroupComponent,
		ToolbarCalloutGroupComponent,
		ToolbarCopilotGroupComponent,
		ToolbarMoreGroupComponent,
	},
	props: {
		editor: {
			type: Object,
			default: null,
		},
		headingLevel: {
			type: Number,
			default: 0,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		canUndo: {
			type: Boolean,
			default: false,
		},
		canRedo: {
			type: Boolean,
			default: false,
		},
		maxImageSize: {
			type: Number,
			default: 0,
		},
		fixed: {
			type: Boolean,
			default: false,
		},
		fixedTop: {
			type: Number,
			default: 10,
		},
		fixedLeft: {
			type: Number,
			default: 0,
		},
		fixedMaxWidth: {
			type: Number,
			default: 0,
		},
		// Whether the row offers the second file entry point — the one that picks a file already on Disk.
		diskAttachmentsEnabled: {
			type: Boolean,
			default: false,
		},
		// Whether the four ways of attaching a file have become one: inside the native shell the picker
		// of the app answers for every kind of file, so the row keeps a single entry point.
		nativeFileEntry: {
			type: Boolean,
			default: false,
		},
		// Whether the video row offers the second entry point — the one that turns a link into a player.
		videoEmbedLinkEnabled: {
			type: Boolean,
			default: false,
		},
		// Whether the "Insert" menu offers the interactive block.
		interactiveBlockEnabled: {
			type: Boolean,
			default: false,
		},
		// DTO-01: whether the row carries the AI entry point at all, and the product name that is the
		// button's only text. A refused verdict draws no button — a disabled one would show off a
		// feature the server has denied.
		aiEditorEnabled: {
			type: Boolean,
			default: false,
		},
		aiEditorName: {
			type: String,
			default: '',
		},
		// Opens the AI dialog; resolves once it is on screen. Owned by the editor component, because
		// the same single adapter serves the button next to a selection.
		onOpenAi: {
			type: Function,
			default: null,
		},
	},
	emits: ['insertFileStub', 'insertImageStub', 'insertVideoStub', 'insertVideoLinkStub', 'pickDiskFile', 'insertDate', 'insertInteractiveBlockStub'],
	data()
	{
		return {
			openMenu: null,
			moreSubMode: 'menu',
			// True only while the link form was summoned by Mod+K (see setMoreSubMode).
			linkAutofocus: false,
			// True only while the video list was entered from the keyboard (see setMoreSubMode): the
			// row the author was standing on is gone, so the focus in the popover is ours to give back.
			videoAutofocus: false,
			popoverSyncFrame: null,
			toolbarId: `note-editor-toolbar-${++toolbarSequence}`,
		};
	},
	created()
	{
		this.linkState = reactive(new LinkEditingState({
			getEditor: () => this.editor,
		}));
	},
	computed: {
		toolbarLabel(): string
		{
			return Loc.getMessage('NOTE_EDITOR_TOOLBAR_LANDMARK');
		},
		linkValue(): string
		{
			return this.linkState?.linkValue ?? '';
		},
		insertTableDisabled(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;
			const isInTable = this.editor?.isActive('table') ?? false;

			return !this.editor?.isEditable || isInTable;
		},
		listIsActive(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;

			return (this.editor?.isActive('bulletList') || this.editor?.isActive('orderedList') || this.editor?.isActive('taskList')) ?? false;
		},
		linkIsActive(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;
			const href = this.editor?.getAttributes('link')?.href;

			// The caret on the link's end boundary still stands in the link for the author: the form
			// shows its address there, so "Remove link" must be theirs to press as well.
			return Boolean(this.editor?.isActive('link') || href || this.linkRangeAtCaret());
		},
		highlightIsActive(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;

			return this.editor?.isActive('highlight') ?? false;
		},
		textColorIsActive(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;
			const color = this.editor?.getAttributes('textStyle')?.color;

			return Boolean(color);
		},
		hasOpenMenu(): boolean
		{
			return Boolean(this.openMenu);
		},
		toolbarStyle(): Object | null
		{
			if (!this.fixed)
			{
				return null;
			}

			return {
				position: 'fixed',
				top: `${this.fixedTop}px`,
				left: `${this.fixedLeft}px`,
				transform: 'translateX(-50%)',
				maxWidth: `${this.fixedMaxWidth}px`,
				zIndex: 100,
			};
		},
	},
	watch: {
		openMenu(nextOpenMenu)
		{
			if (nextOpenMenu !== 'more')
			{
				// Before the popover leaves the DOM: a keyboard author standing inside it would be
				// dropped on body, with the whole document to Tab through to get back to the toolbar.
				this.releaseSubModeFocus();
				this.moreSubMode = 'menu';
				this.linkAutofocus = false;
				this.videoAutofocus = false;
				// Auto-apply the link on close (no explicit "Apply" button); commit is a no-op if unchanged.
				this.linkState.commit();
				this.linkState.close();
			}

			if (nextOpenMenu)
			{
				this.$nextTick(() => {
					this.syncOpenPopoverPosition();
				});

				return;
			}

			this.clearOpenPopoverOffsets();
		},
		moreSubMode(nextMode)
		{
			if (nextMode === 'link')
			{
				this.linkState.open(this.linkRangeAtCaret());
			}
			else
			{
				// Auto-apply the link when leaving the link sub-mode; commit is a no-op if unchanged.
				this.linkState.commit();
				this.linkState.close();
			}

			this.$nextTick(() => {
				this.syncOpenPopoverPosition();
			});
		},
		// The keymap extension can't open host-owned menus, so it emits `note:hotkey` on the editor;
		// bind here (the toolbar owns openMenu/moreSubMode) and rebind if the editor instance swaps.
		editor: {
			immediate: true,
			handler(nextEditor, prevEditor)
			{
				if (prevEditor && Type.isFunction(prevEditor.off))
				{
					prevEditor.off('note:hotkey', this.handleHotkeyIntent);
				}

				if (nextEditor && Type.isFunction(nextEditor.on))
				{
					nextEditor.on('note:hotkey', this.handleHotkeyIntent);
				}
			},
		},
	},
	mounted()
	{
		this.focusZone = new FocusZone(this.$refs.toolbarScroll, {
			bindKeys: FocusKeys.ArrowHorizontal | FocusKeys.HomeAndEnd,
			focusOutBehavior: 'stop',
			focusInStrategy: 'previous',
		});
		this.focusZone.activate();
		// The row is mounted faded out and revealed by a class on the wrap (animateToolbar in
		// note-editor.js). A faded button is not focusable, so the set collected at mount is empty
		// and has to be recollected once the row is really on screen: at the end of the fade, or
		// right when the class lands if there is no fade to wait for (reduced motion).
		this.visibilityObserver = new MutationObserver(this.refreshFocusZone);
		this.visibilityObserver.observe(this.$el, { attributes: true, attributeFilter: ['class'] });
		Event.bind(this.$el, 'transitionend', this.handleToolbarTransitionEnd);
		Event.bind(document, 'click', this.handleDocumentClick, true);
		Event.bind(document, 'keydown', this.handleDocumentKeydown, true);
		Event.bind(window, 'resize', this.handleWindowResize, { passive: true });
		document.addEventListener('scroll', this.handleWindowScroll, { capture: true, passive: true });
		this.$nextTick(() => this.updateScrollIndicator());
	},
	beforeUnmount()
	{
		this.visibilityObserver?.disconnect();
		this.visibilityObserver = null;
		Event.unbind(this.$el, 'transitionend', this.handleToolbarTransitionEnd);
		this.focusZone?.deactivate();
		this.focusZone = null;
		Event.unbind(document, 'click', this.handleDocumentClick, true);
		Event.unbind(document, 'keydown', this.handleDocumentKeydown, true);
		Event.unbind(window, 'resize', this.handleWindowResize);
		document.removeEventListener('scroll', this.handleWindowScroll, { capture: true });
		if (this.editor && Type.isFunction(this.editor.off))
		{
			this.editor.off('note:hotkey', this.handleHotkeyIntent);
		}
		if (this.popoverSyncFrame !== null)
		{
			cancelAnimationFrame(this.popoverSyncFrame);
			this.popoverSyncFrame = null;
		}
		this.linkState.commit();
		this.linkState.close();
		this.returnFocusToDocument();
	},
	methods: {
		// The form opens on the link the caret stands in, not on the caret itself: a collapsed
		// caret on the link's non-inclusive boundary reads empty by selection, so the address
		// would be lost and the link could neither be opened nor removed from the keyboard.
		linkRangeAtCaret(): ?Object
		{
			const selection = this.editor?.state?.selection;
			if (!selection?.empty)
			{
				return null;
			}

			return findLinkMarkRangeAtPos(this.editor, selection.from);
		},
		// A11Y (WCAG 2.4.3): the panel leaves with the editing mode, and it can leave while the
		// keyboard stands on one of its buttons or inside an open popover. Dropped on <body>, the
		// next Tab would start the page over; the text the author was writing is where it belongs.
		returnFocusToDocument(): void
		{
			const root = this.$refs.toolbarRoot;
			const active = FocusNavigator.getActiveElement(root ?? null);
			const popover = active?.closest?.('[data-note-toolbar-owner]') ?? null;
			const insidePanel = active !== null
				&& (root?.contains(active) === true
					|| popover?.dataset.noteToolbarOwner === this.toolbarId);
			if (!insidePanel)
			{
				return;
			}

			const content = this.editor?.view?.dom;
			if (content instanceof HTMLElement)
			{
				FocusNavigator.focusTarget(content, { preventScroll: true });
			}
		},
		schedulePopoverPositionSync(): void
		{
			if (this.popoverSyncFrame !== null)
			{
				cancelAnimationFrame(this.popoverSyncFrame);
			}

			this.popoverSyncFrame = requestAnimationFrame(() => {
				this.popoverSyncFrame = null;
				this.syncOpenPopoverPosition();
			});
		},
		syncOpenPopoverPosition(): void
		{
			syncPopoverPositions({
				toolbarRoot: this.$refs.toolbarRoot,
				toolbarId: this.toolbarId,
			});
		},
		clearOpenPopoverOffsets(): void
		{
			clearPopoverOffsets(this.toolbarId);
		},
		refreshFocusZone(): void
		{
			this.focusZone?.refreshElements();
		},
		handleToolbarTransitionEnd(event: TransitionEvent): void
		{
			if (event.target === this.$el && event.propertyName === 'opacity')
			{
				this.refreshFocusZone();
			}
		},
		handleToolbarScroll(): void
		{
			if (this.openMenu)
			{
				this.schedulePopoverPositionSync();
			}
			this.updateScrollIndicator();
		},
		handleWindowResize(): void
		{
			if (this.openMenu)
			{
				this.schedulePopoverPositionSync();
			}
			this.updateScrollIndicator();
		},
		updateScrollIndicator(): void
		{
			const s = this.$refs.toolbarScroll;
			const r = this.$refs.toolbarRoot;
			if (!s || !r)
			{
				return;
			}
			const overflow = s.scrollWidth - s.clientWidth;
			const track = Math.max(0, s.clientWidth - 32);
			const thumb = overflow > 1 ? Math.max(24, Math.min(track, s.clientWidth / s.scrollWidth * track)) : 0;
			const offset = overflow > 1 ? 16 + s.scrollLeft / overflow * (track - thumb) : 0;
			r.style.setProperty('--thumb-width', `${Math.round(thumb)}px`);
			r.style.setProperty('--thumb-offset', `${Math.round(offset)}px`);
		},
		handleThumbPointerDown(event: PointerEvent): void
		{
			const s = this.$refs.toolbarScroll;
			const overflow = s ? s.scrollWidth - s.clientWidth : 0;
			if (overflow <= 1)
			{
				return;
			}
			const track = Math.max(0, s.clientWidth - 32);
			const thumb = Math.max(24, Math.min(track, s.clientWidth / s.scrollWidth * track));
			const ratio = overflow / Math.max(1, track - thumb);
			const startX = event.clientX;
			const startScroll = s.scrollLeft;
			const target = event.currentTarget;
			target.setPointerCapture?.(event.pointerId);
			const move = (e: PointerEvent) => { s.scrollLeft = startScroll + (e.clientX - startX) * ratio; };
			const up = (e: PointerEvent) => {
				target.releasePointerCapture?.(e.pointerId);
				target.removeEventListener('pointermove', move);
				target.removeEventListener('pointerup', up);
				target.removeEventListener('pointercancel', up);
			};
			target.addEventListener('pointermove', move);
			target.addEventListener('pointerup', up);
			target.addEventListener('pointercancel', up);
			event.preventDefault();
		},
		handleWindowScroll(): void
		{
			if (this.openMenu)
			{
				this.schedulePopoverPositionSync();
			}
		},
		setLinkValue(value: string): void
		{
			this.linkState.setLinkValue(value);
		},
		toggleHeading(level: number): void
		{
			toggleHeadingLevel(this.editor, level);
		},
		setHighlightColor(value: string | null): void
		{
			applyHighlightColor(this.editor, value);
		},
		setTextColor(value: string | null): void
		{
			applyTextColor(this.editor, value);
		},
		// Both finish a job in the text, not in the menu: the author goes on typing. The caret goes
		// back before the popover leaves, so the menu sees a focus that is no longer standing inside
		// it and leaves it where it is instead of giving it to the button that opened the form.
		applyLink(): void
		{
			if (this.linkState.apply())
			{
				this.editor?.commands?.focus();
				this.closeMenu();
			}
		},
		unsetLink(): void
		{
			this.linkState.unset();
			this.editor?.commands?.focus();
			this.closeMenu();
		},
		toggleMenu(name: string): void
		{
			if (!this.editor?.isEditable)
			{
				return;
			}

			this.openMenu = this.openMenu === name ? null : name;
		},
		closeMenu(): void
		{
			this.openMenu = null;
		},
		// autofocus is opt-in per call: the link form always asks for it (its row leaves the DOM,
		// so a focus left behind would be dropped), the video list only on the keyboard path.
		setMoreSubMode(mode: string, autofocus: boolean = false): void
		{
			this.linkAutofocus = mode === 'link' && autofocus;
			this.videoAutofocus = mode === 'video' && autofocus;
			this.moreSubMode = mode;
		},
		// Gives the popover's focus back to the button that opens it, but only when the focus there
		// is ours to give: an author who moved it themselves (a click past the menu, an item that
		// opened a card of its own and took the focus into it) keeps it where they put it.
		releaseSubModeFocus(): void
		{
			if (!this.videoAutofocus)
			{
				return;
			}

			const root = this.$refs.toolbarRoot;
			const active = root?.ownerDocument?.activeElement;
			const popoverSelector = `.note-editor-popover[data-note-toolbar-owner="${this.toolbarId}"]`;
			if (!active?.closest?.(popoverSelector))
			{
				return;
			}

			root.querySelector(`[data-note-toolbar-owner="${this.toolbarId}"][data-note-menu-anchor="more"]`)?.focus?.();
		},
		handleDocumentClick(event: Event): void
		{
			const root = this.$refs.toolbarRoot;
			if (!root)
			{
				return;
			}

			const target = event.target instanceof Element ? event.target : null;
			const popoverSelector = `.note-editor-popover[data-note-toolbar-owner="${this.toolbarId}"]`;
			const isInsidePopover = target ? Boolean(target.closest(popoverSelector)) : false;
			if (!root.contains(target) && !isInsidePopover)
			{
				this.openMenu = null;
			}
		},
		handleToolbarMouseDown(event: Event): void
		{
			const button = event.target?.closest('button');
			if (button)
			{
				event.preventDefault();
			}
		},
		handleDocumentKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape' || this.openMenu === null)
			{
				return;
			}

			// The press is answered here and marked as answered: the mobile drawer closes on an
			// Escape nobody has taken, and one press should close one thing.
			event.preventDefault();
			this.openMenu = null;
		},
		// The link hotkey opens the same "more" popover the `+` button opens, in link sub-mode
		// (a link needs a URL typed in). Attachments are handled in note-editor.js instead — that
		// hotkey inserts a file tile directly rather than opening this menu.
		handleHotkeyIntent(payload: Object): void
		{
			if (!this.editor?.isEditable)
			{
				return;
			}

			if (payload?.action === 'openLinkPopup')
			{
				this.openMenu = 'more';
				// A URL has to be typed, so the field takes focus — otherwise the keystrokes after the
				// shortcut keep editing the document.
				this.setMoreSubMode('link', true);
			}
		},
		undo(): void
		{
			if (Type.isFunction(this.editor?.commands?.undo))
			{
				this.editor.commands.undo();
			}
		},
		redo(): void
		{
			if (Type.isFunction(this.editor?.commands?.redo))
			{
				this.editor.commands.redo();
			}
		},
		insertFileStub(): void
		{
			void this.$emit?.('insertFileStub');
		},
		pickDiskFile(): void
		{
			void this.$emit?.('pickDiskFile');
		},
		insertImageStub(): void
		{
			void this.$emit?.('insertImageStub', this.maxImageSize);
		},
		insertVideoStub(): void
		{
			// No size limit travels with the intent: the limit is not the toolbar's to state, and the
			// upload node reads it from the same constant this prop was filled from (see upload-asset.js
			// and file-upload-service.js). The file intent stopped passing it, this one follows.
			void this.$emit?.('insertVideoStub');
		},
		insertVideoLinkStub(): void
		{
			void this.$emit?.('insertVideoLinkStub');
		},
		insertDate(): void
		{
			void this.$emit?.('insertDate');
		},
		insertInteractiveBlockStub(): void
		{
			void this.$emit?.('insertInteractiveBlockStub');
		},
	},
	// language=Vue
	template: `
		<div
			ref="toolbarRoot"
			class="note-editor-toolbar-wrap"
			:class="{
				'note-editor-toolbar-fixed': fixed,
				'note-editor-toolbar-menu-open': hasOpenMenu,
			}"
			:style="toolbarStyle"
			@mousedown="handleToolbarMouseDown"
		>
			<div
				ref="toolbarScroll"
				class="note-editor-toolbar"
				role="toolbar"
				aria-orientation="horizontal"
				:aria-label="toolbarLabel"
				@scroll.passive="handleToolbarScroll"
			>
			<ToolbarHistoryGroupComponent :can-undo="canUndo" :can-redo="canRedo" :on-undo="undo" :on-redo="redo" />
			<div class="note-editor-toolbar-separator"></div>

			<template v-if="aiEditorEnabled">
				<ToolbarCopilotGroupComponent
					:editor="editor"
					:editor-tick="editorTick"
					:ai-name="aiEditorName"
					:on-open="onOpenAi"
				/>
				<div class="note-editor-toolbar-separator"></div>
			</template>

				<ToolbarHeadingGroupComponent
					:editor="editor"
					:heading-level="headingLevel"
					:is-open="openMenu === 'heading'"
					:popover-owner-id="toolbarId"
					:on-toggle-menu="toggleMenu"
					:on-close-menu="closeMenu"
					:on-toggle-heading="toggleHeading"
				/>
			<div class="note-editor-toolbar-separator"></div>

			<ToolbarTextStyleGroupComponent :editor="editor" :editor-tick="editorTick" />
			<div class="note-editor-toolbar-separator"></div>

			<ToolbarBlockGroupComponent :editor="editor" :editor-tick="editorTick" />
			<div class="note-editor-toolbar-separator"></div>

				<ToolbarCalloutGroupComponent
					:editor="editor"
					:editor-tick="editorTick"
					:is-open="openMenu === 'callout'"
					:popover-owner-id="toolbarId"
					:on-toggle-menu="toggleMenu"
					:on-close-menu="closeMenu"
				/>
			<div class="note-editor-toolbar-separator"></div>

			<ToolbarScriptGroupComponent :editor="editor" :editor-tick="editorTick" />
			<div class="note-editor-toolbar-separator"></div>

			<ToolbarAlignGroupComponent :editor="editor" :editor-tick="editorTick" />
			<div class="note-editor-toolbar-separator"></div>

				<ToolbarInsertGroupComponent
					:editor="editor"
					:editor-tick="editorTick"
					:list-is-active="listIsActive"
					:is-list-open="openMenu === 'list'"
					:popover-owner-id="toolbarId"
					:on-toggle-menu="toggleMenu"
					:on-close-menu="closeMenu"
				/>
			<div class="note-editor-toolbar-separator"></div>

				<ToolbarHighlightLinkGroupComponent
					:editor="editor"
					:editor-tick="editorTick"
					:highlight-is-active="highlightIsActive"
					:text-color-is-active="textColorIsActive"
					:on-close-menu="closeMenu"
					:on-set-highlight-color="setHighlightColor"
					:on-set-text-color="setTextColor"
				/>
			<div class="note-editor-toolbar-separator"></div>

			<ToolbarMoreGroupComponent
				:editor="editor"
				:editor-tick="editorTick"
				:is-open="openMenu === 'more'"
				:sub-mode="moreSubMode"
				:insert-table-disabled="insertTableDisabled"
				:link-value="linkValue"
				:link-is-active="linkIsActive"
				:link-autofocus="linkAutofocus"
				:video-autofocus="videoAutofocus"
				:popover-owner-id="toolbarId"
				:on-toggle-menu="toggleMenu"
				:on-close-menu="closeMenu"
				:on-set-sub-mode="setMoreSubMode"
				:on-apply-link="applyLink"
				:on-unset-link="unsetLink"
				:on-link-value-change="setLinkValue"
				:on-insert-file="insertFileStub"
				:on-insert-image="insertImageStub"
				:on-insert-video="insertVideoStub"
				:on-insert-video-link="insertVideoLinkStub"
				:on-insert-date="insertDate"
				:disk-attachments-enabled="diskAttachmentsEnabled"
				:native-file-entry="nativeFileEntry"
				:video-embed-link-enabled="videoEmbedLinkEnabled"
				:on-pick-disk-file="pickDiskFile"
				:interactive-block-enabled="interactiveBlockEnabled"
				:on-insert-interactive-block="insertInteractiveBlockStub"
			/>
			</div>
			<div class="note-editor-toolbar-thumb" aria-hidden="true" @pointerdown="handleThumbPointerDown"></div>
		</div>
	`,
};

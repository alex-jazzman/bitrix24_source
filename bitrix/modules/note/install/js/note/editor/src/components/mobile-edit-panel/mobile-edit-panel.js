import { Browser, Event, Loc, Type } from 'main.core';
import { Selection } from '@tiptap/pm/state';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { isInsideMobileApp } from 'note.ui.mobile-bridge';

import { createKeyboardGlide } from '../../utils/keyboard-glide';
import { createKeyboardInsetTracker, KEYBOARD_JUMP, type KeyboardInset } from '../../utils/keyboard-inset';
import { createRootPanGuard } from '../../utils/root-pan-guard';
import { getEditHistory } from '../../services/edit-history';
import {
	clearInsertPlace,
	createInsertPlacePlugin,
	INSERT_PLACE_PLUGIN_KEY,
	showInsertPlace,
} from '../../extensions/insert-place-decoration';
import { ColorSheet } from './color-sheet';
import { EditRibbon } from './edit-ribbon';
import { GroupMenu } from './group-menu';
import { InsertGrid } from './insert-grid';
import { type InsertContext, type InsertItem } from './insert-items';
import { isSelecting } from './ribbon-items';
import { MobileLinkCard } from './link-card';
import { StartStripComponent } from './start-strip';
import './mobile-edit-panel.css';

const GROUP_MENU_LAYER = 'edit-group-menu';
const PLUS_GRID_LAYER = 'edit-plus-grid';
const LINK_CARD_LAYER = 'edit-link-card';
// How long the grid waits for a keyboard that resizes the window to go down.
const GRID_HOLD_LIMIT = 500;
// A keyboard not up within this time does not come: its place is given back.
const KEYBOARD_PLACE_LIMIT = 800;

function canHoldInsertPlace(editor: ?Object): boolean
{
	return Boolean(editor?.state && !editor.isDestroyed && Type.isFunction(editor.registerPlugin));
}

function attachInsertPlace(editor: ?Object): void
{
	if (canHoldInsertPlace(editor) && !INSERT_PLACE_PLUGIN_KEY.getState(editor.state))
	{
		editor.registerPlugin(createInsertPlacePlugin());
	}
}

function releaseInsertPlace(editor: ?Object): void
{
	if (canHoldInsertPlace(editor) && INSERT_PLACE_PLUGIN_KEY.getState(editor.state))
	{
		editor.unregisterPlugin(INSERT_PLACE_PLUGIN_KEY);
	}
}

/**
 * The edit panel of the phone: the pill with "+" and the ribbon, and the round button that hides the keyboard.
 * "+" puts the grid of insertions in the place of the keyboard and turns into "×".
 * Over the pill stands the strip "Where to start" of an empty article, while no panel is in place of the keyboard.
 * It stands at the bottom of the layout viewport and is lifted above the keyboard by the inset of the
 * visual viewport, in the frame of the change. The space it takes is reported as `space` with what the content
 * has to keep under it, so that the text under it can be scrolled into view without a page longer than it is.
 */
export const MobileEditPanel = {
	name: 'NoteMobileEditPanel',
	components: { BIcon, ColorSheet, EditRibbon, GroupMenu, InsertGrid, MobileLinkCard, StartStripComponent },
	props: {
		editor: {
			type: Object,
			default: null,
		},
		editorTick: {
			type: Number,
			default: 0,
		},
		// The registry of layers a back press of the shell takes off (NoteNavigationState); null outside the app.
		navigationState: {
			type: Object,
			default: null,
		},
		// "Видео-ссылка" of the grid, where the web offers it.
		videoLinkEnabled: {
			type: Boolean,
			default: false,
		},
		// Sticky at the end of the article (the app) rather than fixed to the window: it takes its own room there.
		docked: {
			type: Boolean,
			default: false,
		},
		// The caret is in the title of the article: the ribbon is grey there, "+" is not.
		inTitle: {
			type: Boolean,
			default: false,
		},
		// The chips of the strip "Where to start"; none - no strip.
		startActions: {
			type: Array,
			default: () => [],
		},
		// The pill and the keyboard button come with the first tap in the text; before it the strip stands alone.
		pillShown: {
			type: Boolean,
			default: true,
		},
	},
	// space: (space, reserve) - what the panel and the keyboard cover from the bottom of the layout viewport,
	// and what of it the content keeps under its end: the panel alone, as the keyboard can be panned past.
	// Docked, the panel takes its own room in the article, and the room kept is the keyboard's, before the panel.
	// The panel lies then at the very end, under the keyboard, till it sticks: with the room after it, the
	// panel stood at its line at the end, and a bounce of the article past its end took the panel along.
	// pick-files: { step, sources?, accept? } - the page asks the shell or the browser for files.
	emits: ['space', 'pick-files'],
	data(): Object
	{
		return {
			inset: 0,
			keyboardHeight: 0,
			covered: 0,
			gridShift: 0,
			// The window of the moment of "+" and the one of now: the app lays the page above its tab bar,
			// which comes back as the keyboard goes down, and the grid is the shorter by it.
			gridWindowHeight: 0,
			windowHeight: 0,
			height: 0,
			keyboardHidden: false,
			linkOpen: false,
			openGroup: '',
			// A panel in the place of the keyboard, and which one: the insertions of "+" or the colors.
			gridOpen: false,
			sheet: 'insert',
			// The height of the panel the keyboard comes back for, kept empty till the keyboard is up.
			keyboardPlace: 0,
		};
	},
	computed: {
		// "+" and "hide the keyboard" step aside on a selection, so that the seven buttons of it fit.
		selecting(): boolean
		{
			const editorTick = this.editorTick;
			void editorTick;

			// A selection left in the text is not one while the caret is in the title.
			return !this.inTitle && isSelecting(this.editor);
		},
		insertOpen(): boolean
		{
			return this.gridOpen && this.sheet === 'insert';
		},
		colorOpen(): boolean
		{
			return this.gridOpen && this.sheet === 'color';
		},
		stripShown(): boolean
		{
			return this.startActions.length > 0 && !this.gridOpen;
		},
		// The group button lit on the ribbon: the one of the menu, or "Цвет" while its panel is open.
		litGroup(): string
		{
			return this.colorOpen ? 'color' : this.openGroup;
		},
		panelStyle(): Object
		{
			// The grid stands where the keyboard was, at its height: the panel does not ride the keyboard going down.
			if (this.gridOpen || this.keyboardPlace > 0)
			{
				return { transform: `translateY(${this.gridShift}px)` };
			}

			// Docked, it sticks above the keyboard.
			return this.docked ? { bottom: `${this.inset}px` } : { transform: `translateY(${-this.inset}px)` };
		},
		plusIcon(): string
		{
			return this.insertOpen ? Outline.CROSS_L : Outline.PLUS_L;
		},
		keyboardIcon(): string
		{
			return Outline.KEYBOARD;
		},
		plusLabel(): string
		{
			return Loc.getMessage(
				this.insertOpen ? 'NOTE_EDITOR_MOBILE_PANEL_CLOSE_GRID_ARIA' : 'NOTE_EDITOR_MOBILE_PANEL_PLUS_ARIA',
			) ?? '';
		},
		gridHeight(): number
		{
			return Math.max(0, this.keyboardHeight - Math.max(0, this.gridWindowHeight - this.windowHeight));
		},
		hiddenInsertItems(): Array<string>
		{
			const editorTick = this.editorTick;
			void editorTick;

			return [
				// As the toolbar of the web: no table goes into a table.
				...(this.editor?.isActive('table') ? ['table'] : []),
				...(this.videoLinkEnabled ? [] : ['video-link']),
			];
		},
		keyboardLabel(): string
		{
			// Over the grid or the color panel the button brings the keyboard back.
			return Loc.getMessage(
				this.keyboardHidden || this.gridOpen
					? 'NOTE_EDITOR_MOBILE_PANEL_SHOW_KEYBOARD_ARIA'
					: 'NOTE_EDITOR_MOBILE_PANEL_HIDE_KEYBOARD_ARIA',
			) ?? '';
		},
	},
	watch: {
		editor(next: Object | null, previous: Object | null): void
		{
			previous?.off?.('focus', this.handleEditorFocus);
			releaseInsertPlace(previous);
			next?.on?.('focus', this.handleEditorFocus);
			attachInsertPlace(next);
		},
		docked(): void
		{
			this.emitSpace();
		},
		// The size the space is told of follows the strip and the pill at once, not a frame of the observer later.
		stripShown(): void
		{
			this.$nextTick(() => this.measure());
		},
		pillShown(): void
		{
			this.$nextTick(() => this.measure());
		},
		linkOpen(open: boolean): void
		{
			if (open)
			{
				this.navigationState?.openLayer(LINK_CARD_LAYER, () => {
					this.linkOpen = false;
				});
			}
			else
			{
				this.navigationState?.closeLayer(LINK_CARD_LAYER);
			}
		},
		// The keyboard of the title comes up over the panel that stood in for the one of the text.
		inTitle(now: boolean): void
		{
			if (now)
			{
				this.handleEditorFocus();
			}
		},
	},
	created(): void
	{
		this.storedSelection = null;
		this.tracker = null;
		this.resizeObserver = null;
		this.gridBase = null;
		this.gridTimer = 0;
		this.keyboardGlide = null;
	},
	mounted(): void
	{
		this.editor?.on?.('focus', this.handleEditorFocus);
		attachInsertPlace(this.editor);
		this.tracker = createKeyboardInsetTracker({ onChange: this.applyInset });
		// In the app the article scrolls in a box of its own and the page itself never does, while the web view of
		// iOS keeps a run of the height of the keyboard under it to drag the page by: a drag nothing inside takes
		// does not start. In a browser the page is what scrolls; Android shrinks the web view for the keyboard.
		if (isInsideMobileApp() && Browser.isIOS())
		{
			this.panGuard = createRootPanGuard();
		}
		// The app of Android shrinks the web view for the keyboard at once: the panel glides with the keyboard. The
		// grid and the place kept for the keyboard stand where it was, and do not move.
		if (isInsideMobileApp() && Browser.isAndroid())
		{
			this.keyboardGlide = createKeyboardGlide({
				element: this.$el,
				canMove: () => !this.gridOpen && this.keyboardPlace === 0,
			});
		}
		this.measure();
		if (!Type.isUndefined(window.ResizeObserver))
		{
			this.resizeObserver = new window.ResizeObserver(() => this.measure());
			this.resizeObserver.observe(this.$el);
		}
	},
	beforeUnmount(): void
	{
		this.editor?.off?.('focus', this.handleEditorFocus);
		this.tracker?.stop();
		this.tracker = null;
		this.panGuard?.stop();
		this.panGuard = null;
		this.keyboardGlide?.stop();
		this.keyboardGlide = null;
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.closeGroup();
		this.closeGrid();
		this.navigationState?.closeLayer(LINK_CARD_LAYER);
		this.releaseKeyboardPlace();
		releaseInsertPlace(this.editor);
		this.$emit('space', 0, 0);
	},
	methods: {
		applyInset({ inset, keyboardHeight, covered = 0 }: KeyboardInset): void
		{
			// The keyboard is never over the page in the app of Android, which shrinks the web view for it: a visual
			// viewport a moment shorter than the window as the keyboard goes lifted the panel a step before it fell.
			const overPage = !(isInsideMobileApp() && Browser.isAndroid());
			this.inset = overPage ? inset : 0;
			this.keyboardHeight = keyboardHeight;
			this.covered = overPage ? covered : 0;
			this.checkKeyboardPlace();
			this.emitSpace();
		},
		measure(): void
		{
			const height = this.$el instanceof HTMLElement ? this.$el.offsetHeight : 0;
			if (height !== this.height)
			{
				this.height = height;
				this.emitSpace();
			}
		},
		emitSpace(): void
		{
			this.$emit('space', this.height + this.inset, this.docked ? this.covered : this.height);
		},
		handleEditorFocus(): void
		{
			this.keyboardHidden = false;
			this.linkOpen = false;
			this.closeGrid();
		},
		toggleLink(): void
		{
			this.closeGroup();
			this.closeGrid();
			this.linkOpen = !this.linkOpen;
		},
		toggleGroup(group: string): void
		{
			if (this.openGroup === group)
			{
				this.closeGroup();

				return;
			}

			this.linkOpen = false;
			this.closeGrid();
			if (!this.openGroup)
			{
				Event.bind(document, 'pointerdown', this.handleOutsidePointer, { capture: true });
				this.navigationState?.openLayer(GROUP_MENU_LAYER, () => this.closeGroup());
			}
			this.openGroup = group;
		},
		closeGroup(): void
		{
			if (!this.openGroup)
			{
				return;
			}

			this.openGroup = '';
			Event.unbind(document, 'pointerdown', this.handleOutsidePointer, { capture: true });
			this.navigationState?.closeLayer(GROUP_MENU_LAYER);
		},
		// A touch anywhere off the panel and the menu - the text included - takes the menu away.
		// iOS follows a tap with a mousedown of its own, which a prevented pointerdown does not cancel: docked in
		// the article, the panel had it focus the box the article scrolls in, and the keyboard went down on a
		// press of "bold". The fields of the panel take the focus as before.
		keepEditorFocus(event: MouseEvent): void
		{
			const field = event.target instanceof Element
				&& event.target.closest('input, textarea, [contenteditable="true"]') !== null;
			if (!field)
			{
				event.preventDefault();
			}
		},
		handleOutsidePointer(event: PointerEvent): void
		{
			if (!(event.target instanceof Node) || !this.$el.contains(event.target))
			{
				this.closeGroup();
			}
		},
		toggleKeyboard(): void
		{
			if (this.gridOpen)
			{
				this.returnKeyboard();
			}
			else if (this.keyboardHidden)
			{
				this.showKeyboard();
			}
			else
			{
				this.hideKeyboard();
			}
		},
		// Focus stays inside the press: a focus out of a user gesture does not bring the keyboard back.
		showKeyboard(): void
		{
			const view = this.editor?.view;
			if (!view)
			{
				return;
			}

			// A color chosen for the text to come is a stored mark, which a focus or a selection set takes off.
			const storedMarks = view.state.storedMarks;
			view.focus();
			this.restoreSelection();
			if (storedMarks && !view.state.storedMarks)
			{
				view.dispatch(view.state.tr.setStoredMarks(storedMarks));
			}
			this.keyboardHidden = false;
		},
		// Edits made while the keyboard was down, a co-author's too, have moved the selection of the state along with
		// them: the stored one belongs to the document of that moment. On the same document only the focus can have
		// lost it, and it comes back as it was - an image selected stays selected.
		restoreSelection(): void
		{
			const view = this.editor?.view;
			const stored = this.storedSelection;
			if (!view || !stored || view.state.doc !== stored.doc || view.state.selection.eq(stored.selection))
			{
				return;
			}

			view.dispatch(view.state.tr.setSelection(stored.selection));
		},
		hideKeyboard(): void
		{
			const view = this.editor?.view;
			if (!view)
			{
				return;
			}

			this.releaseKeyboardPlace();
			this.storedSelection = { doc: view.state.doc, selection: view.state.selection };
			view.dom.blur();
			// The keyboard of the title goes as well.
			if (this.inTitle && document.activeElement instanceof HTMLElement)
			{
				document.activeElement.blur();
			}
			this.keyboardHidden = true;
		},
		pressPlus(): void
		{
			if (this.insertOpen)
			{
				this.returnKeyboard();

				return;
			}

			// From the title the insertion goes to the start of the text, and the caret with it.
			if (this.inTitle && this.editor?.view)
			{
				this.editor.commands.setTextSelection(Selection.atStart(this.editor.state.doc).from);
			}
			this.openGrid('insert');
		},
		// "Цвет" opens its panel in the place of the keyboard and closes it again; the other groups have their
		// menu over the keyboard, which comes back for it.
		pressGroup(group: string): void
		{
			if (group === 'color')
			{
				if (this.colorOpen)
				{
					this.returnKeyboard();
				}
				else
				{
					this.openGrid('color');
				}

				return;
			}

			if (this.gridOpen)
			{
				this.returnKeyboard();
			}
			this.toggleGroup(group);
		},
		// One panel stands in for the keyboard at a time: another one takes its place as it is.
		openGrid(sheet: string = 'insert'): void
		{
			if (this.gridOpen)
			{
				this.sheet = sheet;

				return;
			}

			if (!this.editor?.view)
			{
				return;
			}

			this.closeGroup();
			this.linkOpen = false;
			// The app resizes its web view for the keyboard: up, it is not over the page. Read before the blur.
			const keyboardResizesWindow = isInsideMobileApp() && this.inset === 0 && !this.keyboardHidden
				&& (this.editor.view.hasFocus() || this.inTitle);
			// The strip goes as the grid comes: the pill is held where it stands without it.
			const base = { windowHeight: window.innerHeight, panelHeight: this.$el.offsetHeight - this.stripRoom() };
			this.gridWindowHeight = base.windowHeight;
			this.windowHeight = base.windowHeight;
			Event.bind(window, 'resize', this.updateWindowHeight, { passive: true });
			this.hideKeyboard();
			this.sheet = sheet;
			this.gridOpen = true;
			if (keyboardResizesWindow)
			{
				this.holdGridUnderKeyboard(base);
			}
			showInsertPlace(this.editor, this.storedSelection.selection);
			this.navigationState?.openLayer(PLUS_GRID_LAYER, () => this.closeGrid());
		},
		// The keyboard comes back in the place of the panel that stood in for it: till it is up, an empty place of
		// the height of the panel keeps the pill where it stood, so that it goes neither down with the panel nor
		// up again with the keyboard. The system animation of the keyboard itself is not the page's to change.
		returnKeyboard(): void
		{
			const sheet = this.gridOpen
				? this.$el.querySelector('.note-mobile-insert-grid, .note-mobile-color-sheet')
				: null;
			const place = sheet instanceof HTMLElement ? sheet.offsetHeight : 0;
			this.closeGrid();
			this.showKeyboard();
			if (place > 0)
			{
				this.keyboardPlace = place;
				this.placeWindowHeight = window.innerHeight;
				Event.bind(window, 'resize', this.checkKeyboardPlace, { passive: true });
				this.placeTimer = setTimeout(() => this.releaseKeyboardPlace(), KEYBOARD_PLACE_LIMIT);
			}
		},
		// Up over the page, or the window shrunk by it: the keyboard takes its place.
		checkKeyboardPlace(): void
		{
			if (
				this.keyboardPlace > 0
				&& (
					this.inset >= this.keyboardPlace - KEYBOARD_JUMP
					|| this.placeWindowHeight - window.innerHeight >= KEYBOARD_JUMP
				)
			)
			{
				this.releaseKeyboardPlace();
			}
		},
		releaseKeyboardPlace(): void
		{
			if (this.keyboardPlace === 0)
			{
				return;
			}

			Event.unbind(window, 'resize', this.checkKeyboardPlace);
			clearTimeout(this.placeTimer);
			this.placeTimer = 0;
			this.keyboardPlace = 0;
		},
		// "↶" and "↷" of the header undo the same from any state: what is open over the text closes, and the
		// keyboard comes back where it went down; a caret in the title stays there.
		returnToText(): void
		{
			this.closeGroup();
			this.$refs.linkCard?.discard();
			this.linkOpen = false;
			if (this.gridOpen)
			{
				this.returnKeyboard();
			}
			else if (!this.inTitle && !this.editor?.view?.hasFocus())
			{
				this.showKeyboard();
			}
		},
		// A back press or leaving the edit only takes the grid away; "×" and a choice bring the keyboard back.
		closeGrid(): void
		{
			if (!this.gridOpen)
			{
				return;
			}

			this.gridOpen = false;
			Event.unbind(window, 'resize', this.updateWindowHeight);
			this.gridWindowHeight = 0;
			this.windowHeight = 0;
			this.releaseGrid();
			clearInsertPlace(this.editor);
			this.navigationState?.closeLayer(PLUS_GRID_LAYER);
		},
		// A keyboard that resizes the window goes down after the grid is drawn: till the window grows, the pill
		// keeps its place and the grid waits under the keyboard, cut by the bottom of the window.
		// No base of a full window is needed, only the window and the panel of the moment of "+".
		holdGridUnderKeyboard(base: { windowHeight: number, panelHeight: number }): void
		{
			this.gridBase = base;
			Event.bind(window, 'resize', this.updateGridShift, { passive: true });
			// A keyboard that does not go down within this time is not one that resizes the window.
			this.gridTimer = setTimeout(() => this.releaseGrid(), GRID_HOLD_LIMIT);
			this.$nextTick(() => this.updateGridShift());
		},
		// The window grown by the keyboard is the end: what is left of the hold (a bar of the app under the grid)
		// is given back at once.
		updateGridShift(): void
		{
			if (!this.gridBase || !(this.$el instanceof HTMLElement))
			{
				return;
			}

			const growth = window.innerHeight - this.gridBase.windowHeight;
			if (Math.abs(growth) >= KEYBOARD_JUMP)
			{
				this.releaseGrid();

				return;
			}

			this.gridShift = Math.max(0, this.$el.offsetHeight - this.gridBase.panelHeight - growth);
		},
		// The line of the strip in the panel: the strip itself and the gap under it.
		stripRoom(): number
		{
			const strip = this.$el.querySelector('.note-mobile-start-strip');
			if (!(strip instanceof HTMLElement))
			{
				return 0;
			}

			const { marginTop, marginBottom } = getComputedStyle(strip);
			const gap = Number.parseFloat(getComputedStyle(this.$el).rowGap) || 0;

			return strip.offsetHeight + Number.parseFloat(marginTop) + Number.parseFloat(marginBottom) + gap;
		},
		updateWindowHeight(): void
		{
			this.windowHeight = window.innerHeight;
		},
		releaseGrid(): void
		{
			if (this.gridBase)
			{
				Event.unbind(window, 'resize', this.updateGridShift);
				clearTimeout(this.gridTimer);
				this.gridTimer = 0;
				this.gridBase = null;
			}
			this.gridShift = 0;
		},
		// "Файл" of the ribbon, the same as the one of "+".
		pickFile(): void
		{
			this.$emit('pick-files', { step: 'insert-file' });
		},
		// All inside the press: the caret comes back where it was and the keyboard with it, then the item runs.
		// A picker of files gets the caret back without the keyboard, which would cover it.
		chooseInsert(item: InsertItem): void
		{
			if (!this.editor)
			{
				this.closeGrid();

				return;
			}

			if (item.picksFiles)
			{
				this.closeGrid();
				this.restoreSelection();
			}
			else
			{
				this.returnKeyboard();
			}

			const ctx: InsertContext = {
				pickFiles: (request) => this.$emit('pick-files', request),
				openLink: () => {
					this.linkOpen = true;
				},
			};
			item.run?.(this.editor, getEditHistory(this.editor), ctx);
		},
	},
	// language=Vue
	template: `
		<div
			class="note-mobile-edit-panel"
			data-testid="note-mobile-edit-panel"
			:style="panelStyle"
			@mousedown="keepEditorFocus"
		>
			<MobileLinkCard v-if="linkOpen" ref="linkCard" :editor="editor" :editor-tick="editorTick" @close="linkOpen = false" />
			<GroupMenu
				v-if="openGroup"
				:key="openGroup"
				:editor="editor"
				:editor-tick="editorTick"
				:group="openGroup"
				@close="closeGroup"
			/>
			<StartStripComponent v-if="stripShown" :actions="startActions" />
			<div v-if="pillShown" class="note-mobile-edit-panel__pill">
				<button
					v-if="!selecting"
					type="button"
					class="note-mobile-edit-panel__plus"
					:class="{ '--grid-open': insertOpen }"
					data-testid="note-mobile-edit-panel-plus"
					:aria-label="plusLabel"
					:aria-expanded="String(insertOpen)"
					@pointerdown.prevent
					@click="pressPlus"
				>
					<BIcon :name="plusIcon" :size="20" />
				</button>
				<div
					class="note-mobile-edit-panel__ribbon"
					:class="{ '--selection': selecting }"
					data-testid="note-mobile-edit-panel-ribbon"
				>
					<EditRibbon
						:editor="editor"
						:editor-tick="editorTick"
						:selecting="selecting"
						:open-group="litGroup"
						:link-open="linkOpen"
						:in-title="inTitle"
						@link="toggleLink"
						@group="pressGroup"
						@file="pickFile"
					/>
				</div>
			</div>
			<button
				v-if="pillShown && !selecting"
				type="button"
				class="note-mobile-edit-panel__keyboard"
				:class="{ '--hidden-keyboard': keyboardHidden }"
				data-testid="note-mobile-edit-panel-keyboard"
				:aria-label="keyboardLabel"
				@pointerdown.prevent
				@click="toggleKeyboard"
			>
				<BIcon :name="keyboardIcon" :size="20" />
			</button>
			<InsertGrid v-if="insertOpen" :height="gridHeight" :hidden="hiddenInsertItems" @choose="chooseInsert" />
			<ColorSheet
				v-else-if="colorOpen"
				:editor="editor"
				:editor-tick="editorTick"
				:height="gridHeight"
			/>
			<div
				v-else-if="keyboardPlace > 0"
				class="note-mobile-edit-panel__keyboard-place"
				:style="{ height: keyboardPlace + 'px' }"
				aria-hidden="true"
			></div>
		</div>
	`,
};

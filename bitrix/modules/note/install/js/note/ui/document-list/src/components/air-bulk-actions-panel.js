import { Dom, Loc, Tag } from 'main.core';
import { AirActionPanel } from 'ui.action-panel';
import { Outline } from 'ui.icon-set.api.core';
import { NoteTheme, NoteThemeContext } from 'note.ui.theme-context';
import { findScrollRoot } from '../scroll-root';
import { resolveBulkCounter } from './bulk-counter';

// Section-dependent action sets: only actions valid for the section are offered.
const SECTION_ACTIONS = {
	active: [
		{ type: 'move', icon: Outline.MOVE_TO, labelId: 'NOTE_DOCUMENT_LIST_BULK_MOVE', danger: false },
		{ type: 'archive', icon: Outline.BOX_WITH_LID, labelId: 'NOTE_DOCUMENT_LIST_BULK_ARCHIVE', danger: false },
		{ type: 'delete', icon: Outline.TRASHCAN, labelId: 'NOTE_DOCUMENT_LIST_BULK_DELETE', danger: true },
	],
	archive: [
		{ type: 'restore', icon: Outline.UNDO, labelId: 'NOTE_DOCUMENT_LIST_BULK_RESTORE', danger: false },
		{ type: 'delete', icon: Outline.TRASHCAN, labelId: 'NOTE_DOCUMENT_LIST_BULK_DELETE', danger: true },
	],
	recycle: [
		{ type: 'restore', icon: Outline.UNDO, labelId: 'NOTE_DOCUMENT_LIST_BULK_RESTORE', danger: false },
		{ type: 'hardDelete', icon: Outline.TRASHCAN, labelId: 'NOTE_DOCUMENT_LIST_BULK_HARD_DELETE', danger: true },
	],
};

const SELECT_ALL_ID = 'selectAll';

// Destructive actions start red, the way the knowledge base menus do (see air-bulk-actions-panel.css).
const DANGER_CLASS = 'note-bulk-action--danger';

// The page header the panel pins over once the list is scrolled, the way Disk covers its toolbar.
// Pinned, the panel spans the slot of the header above the content; on mobile the slot may be hidden
// and the whole header is spanned.
const HEADER_SELECTOR = '.note-page-header';
const HEADER_SLOT_SELECTOR = '#note-page-header-slot';

// The look of the panel: an outlined card like the article cards at rest, a twin of the header once
// pinned over it (see air-bulk-actions-panel.css).
const PANEL_CLASS = 'note-bulk-panel';
const PINNED_CLASS = '--pinned';

// The layout of the mobile app: there the burger stands in the header beside the slot, and the pinned
// panel spans the whole header so as not to leave it peeking out.
const MOBILE_LAYOUT_CLASS = 'note-mobile';

/**
 * The design-system bulk actions panel (ui.action-panel) for the knowledge base lists.
 * Presentational only: emits intents, never touches the backend or owns selection state.
 *
 * The panel lives in the document body and follows the anchor this component renders. The anchor is
 * placed right before the row the panel stands in for (the tab row above the list): it takes no room
 * of its own and centres the panel on that row, so at rest the panel replaces the row without moving
 * the list. The anchor is sticky inside the scrolling content with a negative offset equal to the
 * header above it: once the list is scrolled the anchor stops level with the page header and the
 * panel pins over it. At rest the panel keeps a height of its own (44px, see air-bulk-actions-panel.css);
 * pinned, it takes the height of the header so that nothing of the header shows under it. The panel
 * tracks the scrolling ancestors of the anchor itself.
 */
export const AirBulkActionsPanel = {
	name: 'NoteAirBulkActionsPanel',
	props: {
		section: {
			type: String,
			required: true,
			validator: (value: string): boolean => ['active', 'archive', 'recycle'].includes(value),
		},
		selectedCount: {
			type: Number,
			required: true,
		},
		// Every unit of the section is picked: "select all" has nothing left to do and is disabled.
		allSelected: {
			type: Boolean,
			default: false,
		},
		isMobile: {
			type: Boolean,
			default: false,
		},
		// Whole knowledge bases among the picked units: the counter names them.
		collectionCount: {
			type: Number,
			default: 0,
		},
	},
	emits: ['action', 'select-all', 'clear'],
	watch: {
		section(): void
		{
			this.buildPanel();
		},
		isMobile(): void
		{
			// The actions change their look with the layout, the header its height.
			this.buildPanel();
			this.alignAnchor();
		},
		selectedCount(): void
		{
			this.sync();
		},
		allSelected(): void
		{
			this.sync();
		},
		collectionCount(): void
		{
			this.sync();
		},
	},
	created(): void
	{
		// Not reactive on purpose: Vue must not proxy the panel instance.
		this.panel = null;
		this.counterNode = null;
		this.counterText = '';
		this.counterFrame = 0;
		// The anchor styles last written: compared with these, not with the computed style, so a pass of
		// geometry neither reads styles back nor forces a layout.
		this.anchorStyles = {};
		this.panelHeight = '';
		this.restHeight = 0;
		this.themeUnsubscribe = null;
	},
	mounted(): void
	{
		this.alignAnchor();
		this.buildPanel();
		this.themeUnsubscribe = NoteThemeContext.subscribe(({ data }) => {
			this.applyTheme(data?.theme);
		});
	},
	beforeUnmount(): void
	{
		this.themeUnsubscribe?.();
		this.themeUnsubscribe = null;
		this.cancelCounterFrame();
		this.panel?.destroy();
		this.panel = null;
	},
	methods: {
		buildPanel(): void
		{
			this.cancelCounterFrame();
			this.panel?.destroy();
			this.panelHeight = '';
			this.restHeight = 0;

			this.panel = new AirActionPanel({
				renderTo: () => this.$refs.anchor ?? null,
				ariaLabel: Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_TOOLBAR_ARIA') || '',
				className: PANEL_CLASS,
				// The stock counter prints a bare number; the panel carries a counter of its own instead
				// (see bulk-counter.js).
				showTotalSelected: false,
				// On the phone the actions are icons, named by their text, so that the counter, every action
				// and the cross fit one line without "More".
				onResetAll: () => this.$emit('clear'),
				onGeometryChange: () => this.onGeometryChange(),
				items: [
					{
						id: SELECT_ALL_ID,
						text: Loc.getMessage('NOTE_DOCUMENT_LIST_BULK_SELECT_ALL') || '',
						icon: Outline.DOUBLE_CHECK,
						iconOnly: this.isMobile,
						dataset: { testid: 'note-bulk-select-all' },
						onclick: () => this.$emit('select-all'),
					},
					...(SECTION_ACTIONS[this.section] || []).map((action) => ({
						id: action.type,
						text: Loc.getMessage(action.labelId) || '',
						icon: action.icon,
						iconOnly: this.isMobile,
						className: action.danger ? DANGER_CLASS : '',
						dataset: { testid: `note-bulk-${action.type}` },
						onclick: () => this.$emit('action', { type: action.type }),
					})),
				],
			});

			this.counterNode = this.renderCounter();
			this.counterText = '';
			Dom.prepend(this.counterNode, this.panel.getContainer());

			this.applyTheme(NoteThemeContext.get());
			this.sync();
		},
		// Dressed as the counter of the design-system panel, so the panel looks the same; a live region
		// of its own, since the announcement of the stock counter goes with it.
		renderCounter(): HTMLElement
		{
			return Tag.render`
				<div
					class="ui-air-action-panel__total"
					data-testid="note-bulk-counter"
					role="status"
					aria-live="polite"
					aria-atomic="true"
				></div>
			`;
		},
		updateCounter(): void
		{
			const parts = resolveBulkCounter({
				count: this.selectedCount,
				// The phone row has no room for the bases among the selection.
				bases: this.isMobile ? 0 : this.collectionCount,
				allSelected: this.allSelected,
			});
			const text = parts.map((part) => part.text).join('');
			// Rewritten on a real change only: every rewrite of a live region is read out again.
			if (!this.counterNode || text === this.counterText)
			{
				return;
			}

			this.counterText = text;
			Dom.clean(this.counterNode);
			Dom.append(this.renderPhrase(parts), this.counterNode);

			// The counter shares the row with the actions, and the panel recalculates its overflow only when
			// its own width changes: a longer phrase would clip an action without moving it into "More".
			this.panel?.refreshOverflow();
		},
		// One phrase in one line: the stock block lays its children out with a gap, which would split the
		// phrase at every number ("Selected: 5 , including...").
		renderPhrase(parts: Array<{ text: string, value: boolean }>): HTMLElement
		{
			const phrase = Tag.render`<span></span>`;
			parts.forEach((part) => {
				const node = Tag.render`<span></span>`;
				const role = part.value ? 'value' : 'label';
				Dom.addClass(node, `ui-air-action-panel__total-${role}`);
				node.textContent = part.text;
				Dom.append(node, phrase);
			});

			return phrase;
		},
		// A live region is announced only on a change of its text while it is in the accessibility tree,
		// so the counter is emptied while the panel is hidden and written once the panel is on screen:
		// written before, the first count of every entry to the selection mode would go unannounced.
		clearCounter(): void
		{
			this.cancelCounterFrame();
			this.counterText = '';
			if (this.counterNode)
			{
				Dom.clean(this.counterNode);
			}
		},
		cancelCounterFrame(): void
		{
			if (this.counterFrame)
			{
				cancelAnimationFrame(this.counterFrame);
				this.counterFrame = 0;
			}
		},
		sync(): void
		{
			if (!this.panel)
			{
				return;
			}

			const selectAll = this.panel.getItemById(SELECT_ALL_ID);
			if (this.allSelected)
			{
				selectAll?.disable();
			}
			else
			{
				selectAll?.enable();
			}

			if (this.selectedCount <= 0)
			{
				this.panel.hide();
				this.clearCounter();

				return;
			}

			if (this.panel.isShown())
			{
				if (!this.counterFrame)
				{
					this.updateCounter();
				}

				return;
			}

			this.panel.show();
			this.cancelCounterFrame();
			this.counterFrame = requestAnimationFrame(() => {
				this.counterFrame = 0;
				if (this.panel?.isShown())
				{
					this.updateCounter();
				}
			});
		},
		// In the application the lists hide the web header for the native one: a hidden header is no header,
		// and the panel sticks to the top of the content in its own look and height.
		resolveHeader(): ?HTMLElement
		{
			const header = document.querySelector(HEADER_SELECTOR);

			return header?.offsetHeight > 0 ? header : null;
		},
		// Two things keep the anchor in place. Its margins cancel the gap of the column it stands in and
		// lift it by half the difference between the panel at rest and the row it replaces, so the panel
		// is centred on that row and nothing on the page moves. Its sticky offset stops it level with the
		// top of the page header: the header stands above the scrolling content, so that one is negative.
		alignAnchor(): void
		{
			const anchor = this.$refs.anchor;
			if (!anchor)
			{
				return;
			}

			const header = this.resolveHeader();
			// Every read goes before the first write, so the pass lays the page out once.
			const row = anchor.nextElementSibling;
			const gap = parseFloat(getComputedStyle(anchor.parentElement).rowGap) || 0;
			const lift = Math.max(0, Math.round((this.measureRestHeight() - (row?.offsetHeight ?? 0)) / 2));
			const scrollRoot = findScrollRoot(anchor);
			let offset = null;
			if (scrollRoot)
			{
				offset = header ? header.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top : 0;
			}

			this.setAnchorStyle('margin-top', `${-lift}px`);
			this.setAnchorStyle('margin-bottom', `${lift - gap}px`);
			if (offset !== null)
			{
				this.setAnchorStyle('top', `${Math.min(0, Math.round(offset))}px`);
			}
		},
		// The height of the panel at rest is its own: read while no height is forced on it, kept while
		// pinned, when it takes the height of the header.
		measureRestHeight(): number
		{
			const container = this.panel?.getContainer();
			if (container && this.panelHeight === '')
			{
				this.restHeight = container.offsetHeight;
			}

			return this.restHeight;
		},
		// Pinned over the header the panel stands in for its whole row, so the anchor reaches out to the
		// edges of the header slot: the content column is narrower than the header, and the breadcrumbs
		// would show past the ends of the panel. At rest the anchor keeps the width of the column, so the
		// panel lines up with the cards.
		applyPinned(header: ?HTMLElement): boolean
		{
			const anchor = this.$refs.anchor;
			const container = this.panel?.getContainer();
			if (!anchor || !container)
			{
				return false;
			}

			const anchorRect = anchor.getBoundingClientRect();
			const pinned = header !== null && anchorRect.top <= header.getBoundingClientRect().top + 1;

			let left = 0;
			let right = 0;
			if (pinned)
			{
				const slot = document.querySelector(HEADER_SLOT_SELECTOR);
				const mobile = Dom.hasClass(document.documentElement, MOBILE_LAYOUT_CLASS);
				const target = !mobile && slot?.offsetWidth > 0 ? slot : header;
				const targetRect = target.getBoundingClientRect();
				// Measured from where the anchor stands without the margins it already carries: the column
				// it stands in has gutters of its own, so the edges of its parent are not the reference.
				const naturalLeft = anchorRect.left - (parseFloat(this.anchorStyles['margin-left']) || 0);
				const naturalRight = anchorRect.right + (parseFloat(this.anchorStyles['margin-right']) || 0);
				left = Math.round(targetRect.left - naturalLeft);
				right = Math.round(naturalRight - targetRect.right);
			}
			Dom[pinned ? 'addClass' : 'removeClass'](container, PINNED_CLASS);
			this.setAnchorStyle('margin-left', `${Math.min(0, left)}px`);
			this.setAnchorStyle('margin-right', `${Math.min(0, right)}px`);

			return pinned;
		},
		setAnchorStyle(property: string, value: string): void
		{
			const anchor = this.$refs.anchor;
			if (anchor && this.anchorStyles[property] !== value)
			{
				this.anchorStyles[property] = value;
				Dom.style(anchor, property, value);
			}
		},
		// At rest the panel stands in for a row and keeps its own height; pinned, it stands in for the
		// header and takes the height of the header, so nothing of the header shows under it.
		onGeometryChange(): void
		{
			if (!this.panel?.isShown())
			{
				return;
			}

			const header = this.resolveHeader();
			const headerHeight = header?.offsetHeight ?? 0;
			// The mobile header turns compact on scroll: the pinned panel follows its height, and the anchor
			// follows its place through the sticky offset.
			this.alignAnchor();
			const height = this.applyPinned(header) ? `${headerHeight}px` : '';

			if (this.panelHeight !== height)
			{
				this.panelHeight = height;
				Dom.style(this.panel.getContainer(), 'height', height);
			}
		},
		// The panel lives in the document body, outside the app root that carries the design-system
		// context class, so it carries the current theme context itself.
		applyTheme(theme: string): void
		{
			const container = this.panel?.getContainer();
			if (!container)
			{
				return;
			}

			Object.values(NoteTheme).forEach((value) => {
				Dom.removeClass(container, NoteThemeContext.resolveDesignSystemContext(value));
			});
			Dom.addClass(container, NoteThemeContext.resolveDesignSystemContext(theme));
		},
	},
	template: `
		<div ref="anchor" class="note-bulk-panel-anchor" aria-hidden="true"></div>
	`,
};

import { Loc, Text, Type } from 'main.core';
import { Hint } from 'ui.hint';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { ActionMenuButton, ActionMenuService } from 'note.ui.action-menu';
import { Loader } from 'note.ui.loader';

import {
	type TemplateListCursor,
	type TemplateListScope,
	type TemplateSnapshot,
} from '../infrastructure/service/types';
import { filterTemplates, type TemplateItem } from '../model/template-list';

import { TemplateCardComponent } from './template-card-component';

// The answer of the server to a search, kept with the tab and the query it was asked for.
export type TemplatesSearchResult = {
	tab: TemplateListScope,
	query: string,
	items: TemplateItem[],
	nextCursor: TemplateListCursor | null,
};

export type TemplatesTabState = {
	// The pages read so far.
	items: TemplateItem[],
	// Where the page after them starts; null once the last one is read.
	nextCursor: TemplateListCursor | null,
	loaded: boolean,
	// A change made on the other tab may have changed this one: it is read again when shown.
	stale: boolean,
};

export type TemplatesDialogState = {
	tab: TemplateListScope,
	tabs: Record<TemplateListScope, TemplatesTabState>,
	isLoading: boolean,
	usingId: number | null,
	isCreating: boolean,
	search: TemplatesSearchResult | null,
	isSearching: boolean,
	isLoadingMore: boolean,
};

const TABS: TemplateListScope[] = ['mine', 'all'];

// What the phone gets of the preview while it shows a template: the way back to the cards and "Use".
export type TemplatesPhonePreview = {
	item: TemplateItem,
	back: () => void,
	apply: () => void,
};

// The preview handed over by the caller, as the window uses it on "Use".
type SnapshotPreview = {
	documentId?: number,
	takeSnapshot?: () => Promise<Partial<TemplateSnapshot> | null>,
};

const TITLE_MAX_LENGTH = 255;

// A walk of the arrows through the list mounts the editor of the preview once it stops, not on every step.
export const PREVIEW_DELAY_MS = 200;

// How close to the end of a scrolled list the next page is asked for.
const MORE_DISTANCE_PX = 320;

// Kept out of reactivity: a timer and the last list shown change nothing on the screen by themselves.
type Memo = {
	visible: TemplateItem[],
	previewTimer: ReturnType<typeof setTimeout> | null,
	gridScroll: number,
};

type SetupBindings = {
	Outline: typeof Outline,
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	TITLE_MAX_LENGTH: number,
	TABS: TemplateListScope[],
	memo: Memo,
};

let instanceCount = 0;

export const TemplatesDialogComponent = defineComponent({
	name: 'NoteTemplatesDialog',
	components: { ActionMenuButton, BIcon, Loader, TemplateCardComponent, UiButton },
	props: {
		state: { type: Object as PropType<TemplatesDialogState>, required: true },
		previewComponent: { type: Object as PropType<Object | null>, default: null },
		onUse: {
			type: Function as PropType<
				(item: TemplateItem, takeSnapshot: () => Promise<TemplateSnapshot | null>) => Promise<void>
			>,
			required: true,
		},
		onOpen: { type: Function as PropType<(item: TemplateItem) => void>, required: true },
		onRename: { type: Function as PropType<(item: TemplateItem, title: string) => Promise<boolean>>, required: true },
		onDelete: { type: Function as PropType<(item: TemplateItem) => Promise<boolean>>, required: true },
		onVisibility: {
			type: Function as PropType<(item: TemplateItem, isPublic: boolean) => Promise<unknown>>,
			required: true,
		},
		onCopyLink: { type: Function as PropType<(item: TemplateItem) => Promise<unknown>>, required: true },
		onCreate: { type: Function as PropType<() => Promise<void>>, required: true },
		onTab: { type: Function as PropType<(tab: TemplateListScope) => void>, required: true },
		// Keeps the window open on the Escape that only takes a field back.
		holdEscape: { type: Function as PropType<() => void>, required: true },
		// Tells the Escape a viewer opened from the preview took for itself.
		isEscapeOfLayer: { type: Function as PropType<(event: Event) => boolean>, default: () => false },
		onQuery: { type: Function as PropType<(query: string) => void>, default: () => {} },
		// Asks for the next page of what the window shows.
		onMore: { type: Function as PropType<() => void>, default: () => {} },
		// The heading row of the window, where the "i" of the hint on making a template stands.
		headerSlot: { type: Object as PropType<HTMLElement | null>, default: null },
		// The phone: the cards alone, a tap shows the template on the whole window; no list, no making of a template.
		phone: { type: Boolean, default: false },
		// The phone inside the app: "Use" of the preview stands in the header of the shell, not in the window.
		nativeHeader: { type: Boolean, default: false },
		// Told on the phone when the preview takes the window and when the cards come back.
		onPreview: { type: Function as PropType<(preview: TemplatesPhonePreview | null) => void>, default: () => {} },
	},
	setup(): SetupBindings
	{
		const memo: Memo = { visible: [], previewTimer: null, gridScroll: 0 };

		return { Outline, AirButtonStyle, ButtonSize, TITLE_MAX_LENGTH, TABS, memo };
	},
	data(): {
		uid: string,
		query: string,
		// The template open in the preview; the grid of the tab is shown while there is none.
		selectedId: number | null,
		// The template whose editor the preview has mounted; it follows the choice at once or after a walk.
		previewId: number | null,
		renamingId: number | null,
		renameDraft: string,
		// The template the open "more" menu acts on.
		menuTargetId: number | null,
		// Owned here, so that the menu can be closed when its template leaves the list.
		menuService: ActionMenuService,
		howToShown: boolean,
		// Whether the "i" stands in the header; a tab still loading leaves it as it was.
		hasHowTo: boolean,
		// What the window last told the screen reader about a change of its view.
		notice: string,
		tabCountPending: boolean,
	}
	{
		instanceCount += 1;

		return {
			uid: `note-templates-${instanceCount}`,
			query: '',
			selectedId: null,
			previewId: null,
			renamingId: null,
			renameDraft: '',
			menuTargetId: null,
			menuService: markRaw(new ActionMenuService()),
			howToShown: false,
			hasHowTo: false,
			notice: '',
			tabCountPending: false,
		};
	},
	computed: {
		current(): TemplatesTabState
		{
			return this.state.tabs[this.state.tab];
		},
		// The answer of the server to the query typed stands for the search; until it comes, the last answer
		// or the list itself is narrowed by the query meanwhile. The same templates come as the same array,
		// so a key that keeps the result leaves the grid alone.
		visibleItems(): TemplateItem[]
		{
			const search: TemplatesSearchResult | null = this.state.search?.tab === this.state.tab
				? this.state.search
				: null;
			const next = search !== null && search.query === this.query.trim()
				? search.items
				: filterTemplates(search?.items ?? this.current.items, this.query);

			const last: TemplateItem[] = this.memo.visible;
			if (last.length === next.length && next.every((item, index) => item === last[index]))
			{
				return last;
			}

			this.memo.visible = next;

			return next;
		},
		// Another page follows what is shown: of the answer to the query typed, or of the tab.
		hasMore(): boolean
		{
			const query = this.query.trim();
			if (query === '')
			{
				return this.current.nextCursor !== null;
			}

			const search = this.state.search;

			return search !== null
				&& search.tab === this.state.tab
				&& search.query === query
				&& search.nextCursor !== null
			;
		},
		// The editor of the preview stands for the chosen template only once it is mounted for it.
		showsPreviewDocument(): boolean
		{
			return this.selected !== null && this.previewId === this.selected.id;
		},
		// The chosen template while it is in sight: a search never leaves the preview showing what the list
		// no longer shows.
		selected(): TemplateItem | null
		{
			return this.visibleItems.find((item: TemplateItem): boolean => item.id === this.selectedId) ?? null;
		},
		gridLabel(): string
		{
			return this.loc('NOTE_TEMPLATES_GRID_ARIA');
		},
		userId(): number
		{
			return Number(Loc.getMessage('USER_ID') ?? 0);
		},
		// The first read of the window: there is nothing to show yet, the whole window waits.
		isFirstLoad(): boolean
		{
			return this.state.isLoading && !TABS.some((tab: TemplateListScope): boolean => this.state.tabs[tab].loaded);
		},
		// A tab shown for the first time waits for its list in place of the grid.
		isTabLoading(): boolean
		{
			return this.state.isLoading && !this.current.loaded;
		},
		hasQuery(): boolean
		{
			return this.query.length > 0;
		},
		// The hint splits around the place of the "more" glyph, drawn as the icon the article shows.
		howTo(): { before: string, after: string }
		{
			const [before = '', after = ''] = this.loc('NOTE_TEMPLATES_HOW_TO_MSGVER_1').split('#MORE#');

			return { before, after };
		},
		// The window with no templates says the same in its own words, so the "i" is shown over a list only.
		showHowTo(): boolean
		{
			return !this.phone && this.headerSlot !== null && this.hasHowTo;
		},
		// Null while the tab is read: the "i" must not come and go again before its list is known.
		settledHowTo(): boolean | null
		{
			return this.isFirstLoad || this.isTabLoading ? null : !this.isEmpty;
		},
		howToId(): string
		{
			return `${this.uid}-how-to`;
		},
		// The tab holds no template at all; a search that keeps none is told otherwise.
		isEmpty(): boolean
		{
			return this.current.loaded && !this.isTabLoading && this.current.items.length === 0;
		},
		// The phone makes no template: its empty "Mine" does not send to "New template", its empty "All" has
		// the title only.
		emptyHintCode(): string
		{
			if (!this.phone)
			{
				return 'NOTE_TEMPLATES_EMPTY_MINE_HINT';
			}

			return this.state.tab === 'mine' ? 'NOTE_TEMPLATES_PHONE_EMPTY_HINT' : '';
		},
		showUse(): boolean
		{
			return this.selected !== null && !this.isFirstLoad;
		},
		// The phone while the previewed template goes into the article: the preview waits under a loader.
		isApplying(): boolean
		{
			return this.phone && this.selected !== null && this.state.usingId !== null;
		},
		// The phone in a browser: the preview has its own row with the way back and "Use".
		showPhonePreviewBar(): boolean
		{
			return this.phone && !this.nativeHeader && this.selected !== null;
		},
		listId(): string
		{
			return `${this.uid}-list`;
		},
		panelId(): string
		{
			return `${this.uid}-panel`;
		},
		previewLabelId(): string
		{
			return `${this.uid}-preview-label`;
		},
		previewTitleId(): string
		{
			return `${this.uid}-preview-title`;
		},
		backHintId(): string
		{
			return `${this.uid}-back-hint`;
		},
		// While a name is typed the focus is in its field, and the edited row is no option of the list.
		activeDescendant(): string | null
		{
			return this.selected === null || this.renamingId !== null ? null : this.optionId(this.selected);
		},
		// A search that keeps none of the templates: the list is empty but the window is not.
		isNothingFound(): boolean
		{
			return !this.state.isLoading
				&& !this.state.isSearching
				&& this.current.items.length > 0
				&& this.visibleItems.length === 0
			;
		},
		// What the live region tells: that the list is loading or a template is being made, how many templates
		// a search has kept, and which view - the preview of a template or the cards - has taken the window.
		statusText(): string
		{
			if (this.state.isLoading)
			{
				return this.loc('NOTE_TEMPLATES_LOADING_ARIA');
			}

			if (this.state.isCreating)
			{
				return this.loc('NOTE_TEMPLATES_CREATING_ARIA');
			}

			if (this.isApplying)
			{
				return this.loc('NOTE_TEMPLATES_APPLYING_ARIA');
			}

			// The count is told once the server has answered, not for the list narrowed meanwhile.
			if (this.state.isSearching)
			{
				return '';
			}

			if (this.isNothingFound)
			{
				return this.loc('NOTE_TEMPLATES_NOTHING_FOUND');
			}

			if (this.notice !== '')
			{
				return this.notice;
			}

			if (this.isEmpty || this.query.trim() === '')
			{
				return '';
			}

			// A page is shown at a time: with more to come the count is told as a lower bound.
			const code = this.hasMore ? 'NOTE_TEMPLATES_FOUND_MORE_ARIA' : 'NOTE_TEMPLATES_FOUND_ARIA';

			return Loc.getMessage(code, { '#COUNT#': String(this.visibleItems.length) }) ?? '';
		},
	},
	watch: {
		settledHowTo: {
			handler(value: boolean | null): void
			{
				if (value !== null)
				{
					this.hasHowTo = value;
				}
			},
			immediate: true,
		},
		query(value: string): void
		{
			this.notice = '';
			this.onQuery(value);
		},
		// The preview takes the place of the cards and gives it back without the focus telling it everywhere:
		// an arrow in the search opens it, a template gone from sight closes it.
		selected(next: TemplateItem | null, previous: TemplateItem | null): void
		{
			if (next !== null && previous === null)
			{
				this.notice = Loc.getMessage('NOTE_TEMPLATES_PREVIEW_OPEN_ARIA', { '#TITLE#': next.title }) ?? '';
				this.keepGridScroll();
			}
			else if (next === null && previous !== null)
			{
				this.notice = this.loc('NOTE_TEMPLATES_BACK_TO_GRID_ARIA');
				this.cancelPreview();
				this.restoreGridScroll();
			}

			if (this.phone && next?.id !== previous?.id)
			{
				this.onPreview(next === null ? null : {
					item: next,
					back: () => this.backToGrid(),
					apply: () => this.useSelected(),
				});
			}
		},
		// Another tab tells how many templates it holds, once it has them.
		'state.tab'(): void
		{
			this.tabCountPending = true;
			this.$nextTick(() => this.announceTabCount());
		},
		isTabLoading(value: boolean): void
		{
			if (!value)
			{
				this.announceTabCount();
			}
		},
		isFirstLoad(value: boolean): void
		{
			// The keyboard of the phone would cover the cards: the search there takes a tap first.
			if (!value && !this.phone)
			{
				this.$nextTick(() => this.focusSearch());
			}
		},
		// An answer of the server or a reload may take away the template a name is typed for or the menu
		// is open for: the action is dropped then, never passed on to the template that came first.
		visibleItems(): void
		{
			if (this.renamingId !== null && !this.isInSight(this.renamingId))
			{
				this.cancelRename();
			}

			if (this.menuTargetId !== null && !this.isInSight(this.menuTargetId))
			{
				this.menuTargetId = null;
				this.menuService.destroy();
			}

			// The grid comes back in place of a template gone from sight, and does not give way to it again.
			if (this.selectedId !== null && !this.isInSight(this.selectedId))
			{
				this.selectedId = null;
			}
		},
	},
	mounted(): void
	{
		if (!this.phone)
		{
			this.focusSearch();
		}
	},
	beforeUnmount(): void
	{
		this.cancelPreview();
		this.hideHowToHint();
		this.menuService.destroy();
	},
	methods: {
		showHowToHint(): void
		{
			const anchor = this.$refs.howTo as HTMLElement | undefined;
			if (!anchor)
			{
				return;
			}

			const more = `<span class="note-templates-dialog__how-to-more ui-icon-set --more-l"></span>`;
			Hint.show(anchor, `${Text.encode(this.howTo.before)}${more}${Text.encode(this.howTo.after)}`, false);
			this.howToShown = true;
		},
		hideHowToHint(): void
		{
			if (this.howToShown)
			{
				this.howToShown = false;
				Hint.hide();
			}
		},
		// Escape takes the hint away first; the window closes on the next one.
		onHowToEscape(event: KeyboardEvent): void
		{
			if (this.howToShown)
			{
				event.preventDefault();
				this.holdEscape();
				this.hideHowToHint();
			}
		},
		focusSearch(): void
		{
			(this.$refs.search as HTMLInputElement | undefined)?.focus();
		},
		focusCard(id: number): void
		{
			this.$nextTick(() => {
				const card = this.$el.querySelector?.(`[data-template-id="${id}"]`) as HTMLElement | null;
				if (card)
				{
					// The phone puts the cards back where they were scrolled to; the focus does not move them.
					card.focus({ preventScroll: this.phone });
				}
				else
				{
					this.focusSearch();
				}
			});
		},
		loc(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		optionId(item: TemplateItem): string
		{
			return `${this.uid}-item-${item.id}`;
		},
		tabId(tab: TemplateListScope): string
		{
			return `${this.uid}-tab-${tab}`;
		},
		tabLabel(tab: TemplateListScope): string
		{
			return this.loc(tab === 'mine' ? 'NOTE_TEMPLATES_TAB_MINE' : 'NOTE_TEMPLATES_TAB_ALL');
		},
		switchTab(tab: TemplateListScope): void
		{
			// The template on its way into the article keeps the preview and the tab it was chosen on.
			if (this.state.usingId !== null)
			{
				return;
			}

			if (tab !== this.state.tab)
			{
				// Another tab opens on its cards, even when it holds the template in the preview.
				this.selectedId = null;
				this.memo.gridScroll = 0;
				this.onTab(tab);
			}
			else if (this.selectedId !== null)
			{
				this.backToGrid();
			}
		},
		// The arrows walk the tabs, as in any tab list; the focus goes with the choice.
		onTabKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			if (this.state.usingId !== null)
			{
				return;
			}

			const index = TABS.indexOf(this.state.tab);
			const next = TABS[(index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
			this.switchTab(next);
			this.$nextTick(() => document.getElementById(this.tabId(next))?.focus());
		},
		announceTabCount(): void
		{
			if (!this.tabCountPending || this.isTabLoading || !this.current.loaded)
			{
				return;
			}

			this.tabCountPending = false;
			const code = this.current.nextCursor === null
				? 'NOTE_TEMPLATES_TAB_COUNT_ARIA'
				: 'NOTE_TEMPLATES_TAB_COUNT_MORE_ARIA'
			;
			this.notice = Loc.getMessage(code, { '#COUNT#': String(this.current.items.length) }) ?? '';
		},
		// The arrows walk the cards as they stand: across a row, and up or down by a whole row.
		moveCardFocus(card: HTMLElement, key: string): void
		{
			const cards: HTMLElement[] = [...this.$el.querySelectorAll('.note-templates-dialog__card')];
			const index = cards.indexOf(card);
			if (index < 0)
			{
				return;
			}

			const top = cards[0].offsetTop;
			const columns = Math.max(1, cards.filter((item: HTMLElement): boolean => item.offsetTop === top).length);
			const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
			cards[index + (steps[key] ?? 0)]?.focus();
		},
		isSelected(item: TemplateItem): boolean
		{
			return this.selected !== null && this.selected.id === item.id;
		},
		actionsLabel(item: TemplateItem | null): string
		{
			return Loc.getMessage('NOTE_TEMPLATES_ACTIONS_ARIA_MSGVER_1', { '#TITLE#': item?.title ?? '' }) ?? '';
		},
		// The row whose name is typed holds a field, which no option of a list may hold.
		isRenaming(item: TemplateItem): boolean
		{
			return this.renamingId === item.id;
		},
		select(item: TemplateItem): void
		{
			this.selectedId = item.id;
			this.mountPreview(item.id);
		},
		mountPreview(id: number): void
		{
			this.cancelPreview();
			this.previewId = id;
		},
		// Each step of a walk puts the mount off again; the choice itself shows at once.
		mountPreviewLater(id: number): void
		{
			this.cancelPreview();
			this.memo.previewTimer = setTimeout(() => {
				this.memo.previewTimer = null;
				this.previewId = id;
			}, PREVIEW_DELAY_MS);
		},
		// A list scrolled near its end asks for the next page.
		onListScroll(event: Event): void
		{
			const element = event.target as HTMLElement;
			if (this.hasMore && element.scrollHeight - element.scrollTop - element.clientHeight < MORE_DISTANCE_PX)
			{
				this.onMore();
			}
		},
		cancelPreview(): void
		{
			if (this.memo.previewTimer !== null)
			{
				clearTimeout(this.memo.previewTimer);
				this.memo.previewTimer = null;
			}
		},
		// The cards stay mounted under the preview; the place they were scrolled to comes back with them.
		keepGridScroll(): void
		{
			const region = this.$refs.region as HTMLElement | undefined;
			this.memo.gridScroll = region?.scrollTop ?? 0;
			this.$nextTick(() => {
				const shown = this.$refs.region as HTMLElement | undefined;
				if (shown)
				{
					shown.scrollTop = 0;
				}
			});
		},
		restoreGridScroll(): void
		{
			const top = this.memo.gridScroll;
			this.$nextTick(() => {
				const shown = this.$refs.region as HTMLElement | undefined;
				if (shown)
				{
					shown.scrollTop = top;
				}
			});
		},
		onMenuClose(): void
		{
			this.menuTargetId = null;
		},
		openCard(item: TemplateItem): void
		{
			this.select(item);
			this.$nextTick(() => (this.$refs.region as HTMLElement | undefined)?.focus({ preventScroll: this.phone }));
		},
		// The grid of the tab; the focus goes to the card of the template unless it stays in the search.
		backToGrid(): void
		{
			// The template on its way into the article keeps the preview: the window closes once it is in,
			// or stays on the preview after a refusal.
			if (this.state.usingId !== null)
			{
				return;
			}

			const id = this.selectedId;
			this.selectedId = null;
			if (id !== null && document.activeElement !== this.$refs.search)
			{
				this.focusCard(id);
			}
		},
		isInSight(id: number): boolean
		{
			return this.visibleItems.some((item: TemplateItem): boolean => item.id === id);
		},
		moveSelection(delta: number): void
		{
			const items = this.visibleItems;
			if (items.length === 0)
			{
				return;
			}

			// Out of the grid the walk starts at the first card.
			const start = this.selected ?? items[0] ?? null;
			const index = start === null ? -1 : items.indexOf(start) - (this.selected === null ? delta : 0);
			const nextIndex = Math.min(items.length - 1, Math.max(0, index + delta));
			const next = items[nextIndex];
			if (nextIndex === items.length - 1 && this.hasMore)
			{
				this.onMore();
			}
			this.selectedId = next.id;
			this.mountPreviewLater(next.id);
			this.$nextTick(() => {
				document.getElementById(this.optionId(next))?.scrollIntoView?.({ block: 'nearest' });
			});
		},
		onKeydown(event: KeyboardEvent): void
		{
			const target = event.target as HTMLElement;
			if (target.closest('[data-rename]'))
			{
				return;
			}

			// Escape in the preview goes back to the grid; the window closes on the next one.
			if (event.key === 'Escape' && this.selected !== null && !this.isEscapeOfLayer(event))
			{
				event.preventDefault();
				this.holdEscape();
				this.backToGrid();

				return;
			}

			// The arrows walk the list from the search only: on a button they would change the template unseen.
			if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && target === this.$refs.search && !this.phone)
			{
				event.preventDefault();
				this.moveSelection(event.key === 'ArrowDown' ? 1 : -1);

				return;
			}

			const card = target.closest('.note-templates-dialog__card') as HTMLElement | null;
			if (card !== null && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
			{
				event.preventDefault();
				this.moveCardFocus(card, event.key);

				return;
			}

			// Enter on a button presses that button; on the search, in the list or on the preview as a whole it
			// uses the template. Inside the preview it belongs to what holds the focus there (a link, a heading),
			// and a held key repeats into the preview the card has just opened, so a repeat uses nothing.
			const region = this.$refs.region as HTMLElement | undefined;
			const inPreview = region !== undefined && target !== region && region.contains(target);
			if (event.key === 'Enter' && !event.repeat && !inPreview && !target.closest('button'))
			{
				event.preventDefault();
				this.useSelected();
			}
		},
		useSelected(): void
		{
			if (this.showUse && this.selected !== null)
			{
				const item = this.selected;
				// Used before a walk has settled, the preview is mounted now to give the text it shows.
				if (this.previewId !== item.id)
				{
					this.mountPreview(item.id);
				}
				void this.onUse(item, () => this.takeSnapshot(item));
			}
		},
		// The text the preview shows, as a duplicate would take it. A preview not ready gives none: the
		// server then takes the stored text, or refuses it while that is behind the edits of the template.
		async takeSnapshot(item: TemplateItem): Promise<TemplateSnapshot | null>
		{
			await this.$nextTick();
			const preview = this.$refs.previewDocument as SnapshotPreview | null;
			if (!preview || !Type.isFunction(preview.takeSnapshot) || Number(preview.documentId) !== item.id)
			{
				return null;
			}

			try
			{
				const snapshot = await preview.takeSnapshot();

				return {
					markdown: String(snapshot?.markdown ?? ''),
					fileIds: Array.isArray(snapshot?.fileIds) ? snapshot.fileIds : [],
					diskObjectIds: Array.isArray(snapshot?.diskObjectIds) ? snapshot.diskObjectIds : [],
					snapshotMode: String(snapshot?.snapshotMode ?? ''),
				};
			}
			catch
			{
				return null;
			}
		},
		startRename(item: TemplateItem): void
		{
			if (!this.isInSight(item.id))
			{
				return;
			}

			this.renamingId = item.id;
			this.renameDraft = item.title;
			this.$nextTick(() => {
				const ref = this.$refs.rename as HTMLInputElement | HTMLInputElement[] | undefined;
				const input = Array.isArray(ref) ? ref[0] : ref;
				input?.focus();
				input?.select();
			});
		},
		async commitRename(): Promise<void>
		{
			const id = this.renamingId;
			const item = this.visibleItems.find((candidate: TemplateItem): boolean => candidate.id === id) ?? null;
			if (item === null)
			{
				return;
			}

			this.renamingId = null;
			await this.onRename(item, this.renameDraft);
			this.focusSearch();
		},
		clearQuery(): void
		{
			this.query = '';
			this.focusSearch();
		},
		// The items act on the template of the button pressed, whatever is chosen later.
		menuItems(target: TemplateItem | null): Array<Object>
		{
			if (target === null)
			{
				return [];
			}

			this.menuTargetId = target.id;

			const items: Array<Object> = [
				// The name of the template heads the menu: it tells the menu is about it, not about the window.
				{
					separator: true,
					text: target.title,
					className: 'note-templates-dialog__menu-caption',
				},
				// A card makes the article at once, without the preview; the preview has its own button.
				...(this.selected === null ? [{
					text: this.loc('NOTE_TEMPLATES_USE'),
					iconModifier: 'o-template-plus',
					testId: 'note-templates-menu-use',
					onClick: () => {
						void this.onUse(target, () => Promise.resolve(null));
					},
				}] : []),
				{
					text: this.loc('NOTE_TEMPLATES_COPY_LINK'),
					iconModifier: 'o-link',
					testId: 'note-templates-menu-copy-link',
					onClick: () => {
						void this.onCopyLink(target);
					},
				},
			];
			if (!target.canManage)
			{
				return items;
			}

			return [
				...items,
				{
					text: this.loc('NOTE_TEMPLATES_EDIT'),
					iconModifier: 'edit-l',
					testId: 'note-templates-menu-edit',
					onClick: () => this.onOpen(target),
				},
				{
					text: this.loc('NOTE_TEMPLATES_RENAME'),
					iconModifier: 'o-text',
					testId: 'note-templates-menu-rename',
					onClick: () => this.startRename(target),
				},
				{
					text: this.loc(target.isPublic ? 'NOTE_TEMPLATES_MAKE_PRIVATE' : 'NOTE_TEMPLATES_MAKE_PUBLIC'),
					iconModifier: target.isPublic ? 'lock-m' : 'o-earth',
					testId: target.isPublic ? 'note-templates-menu-make-private' : 'note-templates-menu-make-public',
					onClick: () => {
						void this.onVisibility(target, !target.isPublic);
					},
				},
				{
					text: this.loc('NOTE_TEMPLATES_DELETE'),
					iconModifier: 'o-trashcan',
					danger: true,
					testId: 'note-templates-menu-delete',
					onClick: () => {
						void this.deleteTemplate(target);
					},
				},
			];
		},
		createTemplate(): void
		{
			if (!this.state.isCreating)
			{
				void this.onCreate();
			}
		},
		cancelRename(): void
		{
			this.renamingId = null;
			this.focusSearch();
		},
		// The button pressed may be gone with the template, so the focus goes back to the search.
		async deleteTemplate(item: TemplateItem): Promise<void>
		{
			if (!this.isInSight(item.id))
			{
				return;
			}

			const deleted = await this.onDelete(item);
			await this.$nextTick();
			if (deleted || !this.$el.contains(document.activeElement))
			{
				this.focusSearch();
			}
		},
		onRenameKeydown(event: KeyboardEvent): void
		{
			if (event.key === 'Enter')
			{
				event.preventDefault();
				void this.commitRename();

				return;
			}

			if (event.key === 'Escape')
			{
				event.preventDefault();
				this.holdEscape();
				this.cancelRename();
			}
		},
	},
	// language=Vue
	template: `
		<div class="note-templates-dialog__body" @keydown="onKeydown">
			<div
				class="note-templates-dialog__status"
				role="status"
				aria-live="polite"
				data-testid="note-templates-status"
			>{{ statusText }}</div>
			<Teleport v-if="headerSlot !== null" :to="headerSlot">
				<template v-if="showHowTo">
					<button
						ref="howTo"
						type="button"
						class="note-templates-dialog__how-to"
						:aria-label="loc('NOTE_TEMPLATES_HOW_TO_ARIA')"
						:aria-describedby="howToId"
						data-testid="note-templates-how-to"
						@mouseenter="showHowToHint"
						@mouseleave="hideHowToHint"
						@focus="showHowToHint"
						@blur="hideHowToHint"
						@keydown.esc="onHowToEscape"
					>
						<BIcon :name="Outline.INFO_CIRCLE" :size="18" aria-hidden="true"/>
					</button>
					<span :id="howToId" class="note-templates-dialog__sr-only">{{ howTo.before }}{{
						loc('NOTE_TEMPLATES_HOW_TO_MORE') }}{{ howTo.after }}</span>
				</template>
				<!-- The actions of the chosen template stand by the cross of the window, in its size and colour. -->
				<ActionMenuButton
					v-if="selected !== null && !phone"
					:get-items="() => menuItems(selected)"
					:menu-key="selected.id"
					:service="menuService"
					:aria-label="actionsLabel(selected)"
					:size="24"
					class="note-templates-dialog__more"
					test-id="note-templates-more"
					@close="onMenuClose"
				/>
			</Teleport>
			<div v-if="isFirstLoad" class="note-templates-dialog__loading" aria-hidden="true" data-testid="note-templates-loading">
				<Loader/>
			</div>
			<div v-else class="note-templates-dialog__main" :class="{ '--previewing': selected !== null }">
				<div class="note-templates-dialog__side">
					<div class="note-templates-dialog__search" @click="focusSearch">
						<span v-if="!hasQuery" class="note-templates-dialog__search-icon" aria-hidden="true">
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
								<circle cx="11" cy="11" r="7"></circle>
								<path d="m20 20-3.5-3.5"></path>
							</svg>
						</span>
						<input
							ref="search"
							v-model="query"
							:type="phone ? 'search' : 'text'"
							:role="phone ? null : 'combobox'"
							class="note-templates-dialog__search-input"
							:placeholder="loc('NOTE_TEMPLATES_SEARCH')"
							:aria-label="loc('NOTE_TEMPLATES_SEARCH_ARIA')"
							:aria-autocomplete="phone ? null : 'list'"
							:aria-expanded="phone ? null : (visibleItems.length > 0 ? 'true' : 'false')"
							:aria-controls="phone ? null : listId"
							:aria-activedescendant="phone ? null : activeDescendant"
							data-testid="note-templates-search"
						>
						<button
							v-if="hasQuery"
							type="button"
							class="note-templates-dialog__search-clear"
							:aria-label="loc('NOTE_TEMPLATES_SEARCH_CLEAR')"
							:title="loc('NOTE_TEMPLATES_SEARCH_CLEAR')"
							data-testid="note-templates-search-clear"
							@mousedown.prevent
							@click.stop="clearQuery"
						>
							<span class="ui-icon-set --o-circle-cross" aria-hidden="true"></span>
						</button>
					</div>
					<div
						class="note-templates-dialog__tabs"
						role="tablist"
						:aria-label="loc('NOTE_TEMPLATES_TABS_ARIA')"
						data-testid="note-templates-tabs"
						@keydown="onTabKeydown"
					>
						<button
							v-for="tab in TABS"
							:id="tabId(tab)"
							:key="tab"
							type="button"
							role="tab"
							class="note-templates-dialog__tab"
							:class="{ '--active': state.tab === tab }"
							:aria-selected="state.tab === tab ? 'true' : 'false'"
							:aria-controls="panelId"
							:aria-describedby="selected !== null && state.tab === tab ? backHintId : null"
							:tabindex="state.tab === tab ? 0 : -1"
							:data-testid="'note-templates-tab-' + tab"
							@click="switchTab(tab)"
						>{{ tabLabel(tab) }}</button>
						<span :id="backHintId" class="note-templates-dialog__sr-only">{{ loc('NOTE_TEMPLATES_BACK_HINT_ARIA') }}</span>
					</div>
					<div
						v-if="isNothingFound"
						class="note-templates-dialog__nothing-found"
						data-testid="note-templates-nothing-found"
					>{{ loc('NOTE_TEMPLATES_NOTHING_FOUND') }}</div>
					<div
						v-if="!phone"
						:id="listId"
						class="note-templates-dialog__list"
						role="listbox"
						:aria-label="loc('NOTE_TEMPLATES_LIST_ARIA')"
						:aria-busy="state.isLoading || state.isSearching || state.isLoadingMore ? 'true' : 'false'"
						@scroll.passive="onListScroll"
					>
						<div
							v-for="item in visibleItems"
							:id="optionId(item)"
							:key="item.id"
							class="note-templates-dialog__item"
							:class="{ '--selected': isSelected(item) }"
							:role="isRenaming(item) ? null : 'option'"
							:aria-selected="isRenaming(item) ? null : String(isSelected(item))"
							data-testid="note-templates-item"
							@click="select(item)"
							@dblclick="useSelected"
						>
							<span class="note-templates-dialog__item-icon" aria-hidden="true">
								<template v-if="item.emoji">{{ item.emoji }}</template>
								<BIcon v-else :name="Outline.FILE" :size="20"/>
							</span>
							<input
								v-if="isRenaming(item)"
								ref="rename"
								v-model="renameDraft"
								data-rename
								class="note-templates-dialog__rename"
								:maxlength="TITLE_MAX_LENGTH"
								:aria-label="loc('NOTE_TEMPLATES_RENAME_ARIA')"
								data-testid="note-templates-rename-input"
								@keydown="onRenameKeydown"
								@blur="commitRename"
								@click.stop
							>
							<span v-else class="note-templates-dialog__item-title">{{ item.title }}</span>
						</div>
					</div>
					<div v-if="!phone" class="note-templates-dialog__new" data-testid="note-templates-new">
						<UiButton
							:text="loc('NOTE_TEMPLATES_NEW')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.OUTLINE"
							:left-icon="Outline.PLUS_L"
							:loading="state.isCreating"
							@click="createTemplate"
						/>
					</div>
				</div>
				<div
					:id="panelId"
					class="note-templates-dialog__pane"
					role="tabpanel"
					:aria-labelledby="tabId(state.tab)"
				>
					<div
						v-if="showPhonePreviewBar"
						class="note-templates-dialog__phone-bar"
						data-testid="note-templates-phone-bar"
					>
						<button
							type="button"
							class="note-templates-dialog__phone-back"
							:aria-label="loc('NOTE_TEMPLATES_BACK_ARIA')"
							:title="loc('NOTE_TEMPLATES_BACK_ARIA')"
							data-testid="note-templates-phone-back"
							:disabled="state.usingId !== null"
							@click="backToGrid"
						>
							<BIcon :name="Outline.ARROW_LEFT_L" :size="24" aria-hidden="true"/>
						</button>
						<span v-if="showUse" class="note-templates-dialog__button" data-testid="note-templates-use">
							<UiButton
								:text="loc('NOTE_TEMPLATES_USE')"
								:size="ButtonSize.MEDIUM"
								:style="AirButtonStyle.FILLED"
								:disabled="state.isLoading"
								:loading="state.usingId !== null"
								@click="useSelected"
							/>
						</span>
					</div>
					<div
						ref="region"
						class="note-templates-dialog__preview"
						:class="{ '--grid': selected === null }"
						:role="selected === null ? null : 'region'"
						:tabindex="selected === null ? -1 : 0"
						:aria-labelledby="selected === null ? null : previewLabelId + ' ' + previewTitleId"
						:aria-busy="isApplying ? 'true' : null"
						@scroll.passive="selected === null && onListScroll($event)"
					>
						<div v-if="selected" class="note-templates-dialog__sheet" data-testid="note-templates-preview">
							<span :id="previewLabelId" class="note-templates-dialog__sr-only">{{ loc('NOTE_TEMPLATES_PREVIEW_ARIA') }}</span>
							<div
								:id="previewTitleId"
								class="note-templates-dialog__preview-title"
								data-testid="note-templates-preview-title"
							>
								<span v-if="selected.emoji" aria-hidden="true">{{ selected.emoji }}</span>
								<span>{{ selected.title }}</span>
							</div>
							<component
								:is="previewComponent"
								v-if="previewComponent && showsPreviewDocument"
								ref="previewDocument"
								:key="selected.id"
								:document-id="selected.id"
								:readonly="true"
							/>
						</div>
						<!-- The cards stay mounted under the preview: going back shows them, it does not build them again. -->
						<div
							v-if="isTabLoading"
							v-show="selected === null"
							class="note-templates-dialog__loading"
							aria-hidden="true"
							data-testid="note-templates-tab-loading"
						>
							<Loader/>
						</div>
						<div
							v-else-if="isEmpty"
							v-show="selected === null"
							class="note-templates-dialog__empty"
							data-testid="note-templates-empty"
						>
							<div class="note-templates-dialog__empty-icon" aria-hidden="true">
								<BIcon :name="Outline.FILE" :size="40"/>
							</div>
							<div class="note-templates-dialog__empty-title">{{
								loc(state.tab === 'mine' ? 'NOTE_TEMPLATES_EMPTY_TITLE' : 'NOTE_TEMPLATES_EMPTY_ALL_TITLE')
							}}</div>
							<div
								v-if="emptyHintCode !== ''"
								class="note-templates-dialog__empty-text"
							>{{ loc(emptyHintCode) }}</div>
						</div>
						<ul
							v-else
							v-show="selected === null"
							class="note-templates-dialog__grid"
							:aria-label="gridLabel"
							data-testid="note-templates-grid"
						>
							<TemplateCardComponent
								v-for="item in visibleItems"
								:key="item.id"
								:item="item"
								:has-menu="!phone && renamingId !== item.id"
								:menu-service="menuService"
								:menu-items="menuItems"
								@open="openCard"
								@menu-close="onMenuClose"
							/>
							<li
								v-if="!hasQuery && !phone"
								class="note-templates-dialog__card-cell"
								data-testid="note-templates-new-card-item"
							>
								<button
									type="button"
									class="note-templates-dialog__card --new"
									:disabled="state.isCreating"
									data-testid="note-templates-new-card"
									@click="createTemplate"
								>
									<span class="note-templates-dialog__new-plus" aria-hidden="true">
										<BIcon :name="Outline.PLUS_L" :size="32"/>
									</span>
									<span class="note-templates-dialog__card-caption">
										<span class="note-templates-dialog__card-title">{{ loc('NOTE_TEMPLATES_NEW') }}</span>
									</span>
								</button>
							</li>
						</ul>
						<div
							v-if="state.isLoadingMore"
							v-show="selected === null"
							class="note-templates-dialog__loading --more"
							aria-hidden="true"
							data-testid="note-templates-more-loading"
						>
							<Loader/>
						</div>
					</div>
				<Transition name="note-templates-dialog__applying">
					<div
						v-if="isApplying"
						class="note-templates-dialog__applying"
						aria-hidden="true"
						data-testid="note-templates-applying"
					>
						<Loader/>
					</div>
				</Transition>
				<div v-if="selected && !phone" class="note-templates-dialog__footer">
					<span v-if="showUse" class="note-templates-dialog__button" data-testid="note-templates-use">
						<UiButton
							:text="loc('NOTE_TEMPLATES_USE')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.FILLED"
							:disabled="state.isLoading"
							:loading="state.usingId !== null"
							@click="useSelected"
						/>
					</span>
				</div>
				</div>
			</div>
		</div>
	`,
});

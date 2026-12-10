import { Loc } from 'main.core';
import { watchEffect } from 'ui.vue3';
import { Loader } from 'note.ui.loader';
import { DocumentListItem } from './document-list-item';
import { ListSection } from './list-section';
import { sectionLevelId } from '../dto/content-list';
import { findScrollRoot, ONE_SCREEN_AHEAD } from '../scroll-root';

export const DocumentList = {
	name: 'NoteDocumentList',
	components: {
		DocumentListItem,
		ListSection,
		Loader,
	},
	props: {
		items: {
			type: Array,
			default: () => [],
		},
		// Grouped mode: an array of sections. The nodes of a section are not passed with
		// it - they live in the level loader, because the top level of a section is a level like
		// any other. A page that has no sections keeps handing over a flat `items` array.
		sections: {
			type: Array,
			default: null,
		},
		// Level loader. Required in grouped mode: the top level of a section is a level
		// like any other.
		tree: {
			type: Object,
			default: null,
		},
		// Whether a card may open its own level.
		expandNodes: {
			type: Boolean,
			default: true,
		},
		hasMore: {
			type: Boolean,
			default: false,
		},
		// Whether the list of bases continues past what arrived. The bases are paged exactly like the
		// content of a section: a page of them arrives, the next one is asked for. Telling the reader
		// "there are more, deal with these first" instead of loading them was a list that ended where
		// the server stopped counting.
		hasMoreSections: {
			type: Boolean,
			default: false,
		},
		sectionsLoading: {
			type: Boolean,
			default: false,
		},
		loading: {
			type: Boolean,
			default: false,
		},
		mode: {
			type: String,
			default: 'cards',
			validator: (value: string): boolean =>
				value === 'cards' || value === 'detailed',
		},
		// Draws the emoji of bases and documents; without it the markup stays as it was.
		showEmoji: {
			type: Boolean,
			default: false,
		},
		selectionEnabled: {
			type: Boolean,
			default: false,
		},
		// List supports multi-select: enables the desktop hover checkbox on each card.
		selectable: {
			type: Boolean,
			default: false,
		},
		isMobile: {
			type: Boolean,
			default: false,
		},
		// Lookup of the picked cards by record id - anything that answers `has(id)`. The page hands
		// over the map of its own selection, whose identity holds while cards are picked one by one;
		// a set built per read would give the cards a new prop on every tick and redraw all of them.
		// Typed loosely on purpose: `Set` in this file is the global one, but a `Map` is what arrives.
		selectedIds: {
			type: [Object, Array],
			default: () => [],
		},
		// The last "load more" came back with a failure. Automatic paging stops until the user asks
		// again: the sentinel of a list that did not grow stays in view, and every re-render builds a
		// new IntersectionObserver whose starting callback reports it as intersecting - left alone
		// that walks the host into the same failing request over and over. Announcing the failure is
		// the host's job (its live region outlives the list), so the block below keeps aria-live off.
		loadMoreFailed: {
			type: Boolean,
			default: false,
		},
		// The same stop for the page of sections: its sentinel sits at the end of a list that did not
		// grow either, and the host would be walked into the same failing request by every re-render.
		sectionsLoadFailed: {
			type: Boolean,
			default: false,
		},
		// The header of a section offers "everything in this section". What one tick amounts to is
		// the host's answer - see `sectionState` below - so the list only draws it and passes it on.
		sectionSelectable: {
			type: Boolean,
			default: false,
		},
		// Reads one section and answers `none`, `partial` or `all`. A method of the host, so its
		// identity holds across renders; a function built per render would redraw every section.
		sectionState: {
			type: Function,
			default: null,
		},
		// Bases picked whole: anything answering `has(collectionId)`. Their cards are drawn ticked
		// without being in the selection - a base in the bin goes back whole, by one unit.
		coveredCollectionIds: {
			type: [Object, Array],
			default: null,
		},
	},
	emits: [
		'open',
		'open-collection',
		'open-path-segment',
		'load-more',
		'load-more-sections',
		'retry-load-more',
		'retry-load-more-sections',
		'select',
		'section-select',
	],
	data()
	{
		return {
			// Sections currently on screen, keyed the way the level loader keys them. Content is asked
			// for by this and not by "the section exists", so a portal with sixty bases costs no more
			// requests than the reader actually scrolls through.
			visibleSectionKeys: {},
		};
	},
	computed: {
		grouped(): boolean
		{
			return Array.isArray(this.sections);
		},
		// The sections keep their loader either way; the cards get one only where the tree opens.
		itemTree(): ?Object
		{
			return this.expandNodes ? this.tree : null;
		},
		// Whatever answers `has` is passed through untouched - wrapping it would build a new object
		// per render and undo the point of a stable lookup. Only a plain array is turned into one.
		selectedSet(): Object
		{
			return typeof this.selectedIds?.has === 'function'
				? this.selectedIds
				: new Set(Array.isArray(this.selectedIds) ? this.selectedIds : [])
			;
		},
		coveredSet(): Object
		{
			const ids = this.coveredCollectionIds;
			if (typeof ids?.has === 'function')
			{
				return ids;
			}

			return new Set(Array.isArray(ids) ? ids : []);
		},
		isEmpty(): boolean
		{
			if (this.loading)
			{
				return false;
			}

			return this.grouped ? this.sections.length === 0 : this.items.length === 0;
		},
		emptyMessage(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_EMPTY') || '';
		},
		loadMoreErrorMessage(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_LOAD_MORE_ERROR') || '';
		},
		loadMoreRetryLabel(): string
		{
			return Loc.getMessage('NOTE_DOCUMENT_LIST_LOAD_MORE_RETRY') || '';
		},
		rootClass(): Array<string>
		{
			return [
				'note-document-cards',
				this.grouped ? 'note-document-cards--sections' : '',
				// Reserve room at the bottom while the floating bulk-actions pill is up (shown once
				// something is selected), so the last card can scroll clear of it and stay reachable.
				this.selectedSet.size > 0 ? 'note-document-cards--bulk-active' : '',
			];
		},
	},
	watch: {
		// A watcher and not a line inside the fill effect below: the effect reads these marks, and an
		// effect that writes what it reads runs itself in circles.
		sections(): void
		{
			this.pruneVisibleSections();
		},
	},
	mounted()
	{
		this.observer = null;
		this.setupObserver();
		// An effect and not a watcher: it re-runs both when a section comes into view and when a
		// re-read empties a level that is already on screen.
		this.stopSectionFill = watchEffect(() => this.fillVisibleSections());
	},
	updated()
	{
		this.setupObserver();
	},
	beforeUnmount()
	{
		this.destroyObserver();
		this.stopSectionFill?.();
		this.stopSectionFill = null;
	},
	methods: {
		onOpen(item): void
		{
			this.$emit('open', item);
		},
		onOpenCollection(payload): void
		{
			this.$emit('open-collection', payload);
		},
		onPathSegment(segment): void
		{
			this.$emit('open-path-segment', segment);
		},
		onSelect(payload): void
		{
			this.$emit('select', payload);
		},
		// A deliberate request for the page that failed. It travels as its own event so the host can
		// keep refusing the automatic one while still serving this one.
		// The button sits in the branch that the paging loader takes over as soon as the host starts
		// the request, so the focus has to leave it first or it ends up in <body> (WCAG 2.4.3). It
		// goes to the last card. The list root and the grid survive the swap just as well, but the
		// root sends the next Tab back to the top of the list and drags the viewport there, while
		// the card keeps the user where they were: tabbing on walks its own controls and then goes
		// straight into whatever arrived, because new cards are appended right after it. The card
		// also outlives the last page, which takes the sentinel away with hasMore.
		// preventScroll, because a card is 100-200px tall and the button the user just pressed sits
		// right below it: on a short window the default focus would scroll the card into view and
		// take the answer the user is waiting for out of it. The card is where it is by being next
		// to that button, and a Tab from it scrolls on its own if it did end up out of sight.
		onRetryLoadMore(): void
		{
			// The last card, not the last element of the grid: a card is wrapped in a node together
			// with the level it opens, so the grid's own last child is that wrapper.
			const lastCard = this.$refs.grid?.lastElementChild?.querySelector('.note-document-card');
			if (lastCard instanceof HTMLElement)
			{
				lastCard.focus({ preventScroll: true });
			}

			this.$emit('retry-load-more');
		},
		isSelected(item): boolean
		{
			return this.selectedSet.has(Number(item?.id));
		},
		sectionKey(section: Object): string
		{
			return String(sectionLevelId(section) ?? 'none');
		},
		sectionNode(section: Object): Object
		{
			return { collectionId: sectionLevelId(section), documentId: null };
		},
		sectionLevel(section: Object): Object
		{
			return this.tree
				? this.tree.level(sectionLevelId(section), null)
				: { expanded: true, loading: false, cursor: null, items: [] };
		},
		sectionItems(section: Object): Array
		{
			return this.sectionLevel(section).items;
		},
		onSectionVisibility(section: Object, visible: boolean): void
		{
			const key = this.sectionKey(section);
			if (visible)
			{
				this.visibleSectionKeys[key] = true;

				return;
			}

			delete this.visibleSectionKeys[key];
		},
		// A section that leaves the list takes its mark with it. Its observer is disconnected before
		// the node goes, so no "gone from the screen" ever arrives for it, and the mark it left behind
		// would answer for the next base of the same id that turns up here - a base put back on screen
		// by another query, off screen this time, and asked for a level nobody was looking at.
		pruneVisibleSections(): void
		{
			const alive = new Set((this.sections || []).map((section) => this.sectionKey(section)));
			for (const key of Object.keys(this.visibleSectionKeys))
			{
				if (!alive.has(key))
				{
					delete this.visibleSectionKeys[key];
				}
			}
		},
		// Content for the sections on screen. What the server shipped with the list is already seeded,
		// so the first screen costs no request; the rest are asked for as they are scrolled to.
		fillVisibleSections(): void
		{
			if (!this.grouped || this.tree === null)
			{
				return;
			}

			for (const section of this.sections)
			{
				if (this.visibleSectionKeys[this.sectionKey(section)] !== true)
				{
					continue;
				}

				const collectionId = sectionLevelId(section);
				const level = this.tree.level(collectionId, null);
				// `ensure` says the last word - a section the reader collapsed asks for nothing.
				if (!level.loaded && !level.loading)
				{
					this.tree.ensure(collectionId, null);
				}
			}
		},
		onSectionToggle(section: Object): void
		{
			this.tree?.toggle(this.sectionNode(section));
		},
		sectionSelectionState(section: Object): string
		{
			return this.sectionState === null ? 'none' : String(this.sectionState(section) || 'none');
		},
		isCoveredSection(section: Object): boolean
		{
			const collectionId = section?.collectionId ?? null;

			return collectionId !== null && this.coveredSet.has(Number(collectionId));
		},
		onSectionSelect(section: Object, payload: Object): void
		{
			this.$emit('section-select', {
				collectionId: sectionLevelId(section),
				state: section?.state ?? 'live',
				selected: payload?.selected === true,
			});
		},
		onSectionLoadMore(section: Object): void
		{
			this.tree?.loadMore(sectionLevelId(section), null);
		},
		// Every page of the list is asked for by scrolling to it: the flat run of cards, the content of
		// a section and the list of sections itself. One observer serves them all - a sentinel says
		// which page it stands for, and the answer comes back into the same place the reader is
		// already looking at.
		setupObserver(): void
		{
			this.destroyObserver();

			const root = this.$refs.root;
			if (!(root instanceof HTMLElement))
			{
				return;
			}

			const sentinels = root.querySelectorAll('[data-sentinel]');
			if (sentinels.length === 0)
			{
				return;
			}

			this.observer = new IntersectionObserver((entries) => {
				for (const entry of entries)
				{
					if (entry.isIntersecting)
					{
						this.reachSentinel(entry.target);
					}
				}
			}, {
				// The panel the list scrolls in, and a screen of it: a margin is widened against the
				// observer's own root and never against the boxes that clip on the way, so on the
				// window this asked for the next page at the moment the reader reached the end of
				// the loaded one.
				root: findScrollRoot(root),
				rootMargin: ONE_SCREEN_AHEAD,
			});

			for (const sentinel of sentinels)
			{
				this.observer.observe(sentinel);
			}
		},
		// The guards are re-read here and not remembered from the render: the page that arrived while
		// the sentinel stayed on screen must not be asked for twice.
		reachSentinel(sentinel: HTMLElement): void
		{
			const kind = sentinel.dataset?.sentinel;
			if (kind === 'items')
			{
				// A page that came back with a failure is not asked for again on its own: the sentinel
				// of a list that did not grow stays in view, and the retry button is the way back.
				if (this.hasMore && !this.loading && !this.loadMoreFailed)
				{
					this.$emit('load-more');
				}

				return;
			}

			if (kind === 'sections')
			{
				if (this.hasMoreSections && !this.sectionsLoading && !this.sectionsLoadFailed)
				{
					this.$emit('load-more-sections');
				}

				return;
			}

			const section = (this.sections || []).find(
				(item) => this.sectionKey(item) === sentinel.dataset?.sentinelKey,
			);
			if (section === undefined)
			{
				return;
			}

			const level = this.sectionLevel(section);
			if (level.cursor && !level.loading)
			{
				this.onSectionLoadMore(section);
			}
		},
		destroyObserver(): void
		{
			if (this.observer)
			{
				this.observer.disconnect();
				this.observer = null;
			}
		},
		// Move focus to the list root. Called by the host page when the floating bulk-actions bar
		// collapses (exit / select-all off / after an action): the bar is teleported to <body>, so
		// once it hides the focus that sat on its buttons would be lost, breaking keyboard/AT flow
		// (WCAG 2.4.3). Landing on the (programmatically focusable, tabindex=-1) list root keeps the
		// next Tab anchored to the content instead of jumping to the end of the document.
		focusRoot(): void
		{
			const root = this.$refs.root;
			if (root instanceof HTMLElement)
			{
				root.focus();
			}
		},
	},
	// language=Vue
	template: `
		<div :class="rootClass" ref="root" tabindex="-1">
			<div v-if="loading && !grouped && items.length === 0" class="note-document-cards__loader">
				<Loader />
			</div>
			<div v-else-if="isEmpty" class="note-document-cards__empty">{{ emptyMessage }}</div>
			<template v-else-if="grouped">
				<ListSection
					v-for="section in sections"
					:key="sectionKey(section)"
					:title="section.title"
					:collection-id="section.collectionId"
					:kind="section.kind"
					:count="section.count"
					:count-overflow="section.countOverflow"
					:state="section.state"
					:emoji="showEmoji ? section.emoji : null"
					:selectable="sectionSelectable"
					:selection-state="sectionSelectionState(section)"
					:open="sectionLevel(section).expanded"
					@toggle="onSectionToggle(section)"
					@open-collection="onOpenCollection"
					@select="(payload) => onSectionSelect(section, payload)"
					@visibility="(visible) => onSectionVisibility(section, visible)"
				>
					<div class="note-document-cards__grid">
					<div class="note-document-cards__pan">
						<!-- A card is handed no slot on purpose. Slot content written inside a v-for is
								 dynamic by definition - the compiler cannot know it does not use the loop
								 variable - so the card is marked as one that has to be re-rendered whenever
								 this list re-renders, whatever its props say. That turned every collapse of a
								 section and every tick of a checkbox into a redraw of every card on the page.
								 A host that needs per-card actions has to get them into the card itself, not
								 through a slot forwarded from here. -->
						<DocumentListItem
							v-for="item in sectionItems(section)"
							:key="item.id"
							:item="item"
							:mode="mode"
							:tree="itemTree"
							:selection-enabled="selectionEnabled"
							:selectable="selectable"
							:is-mobile="isMobile"
							:selected="isSelected(item)"
							:covered-by-base="isCoveredSection(section)"
							:show-emoji="showEmoji"
							:selected-ids="selectedSet"
							@open="onOpen"
							@open-collection="onOpenCollection"
							@open-path-segment="onPathSegment"
							@select="onSelect"
						/>
						<div v-if="sectionLevel(section).loading" class="note-document-cards__loader">
							<Loader />
						</div>
						<div
							v-else-if="sectionLevel(section).cursor"
							class="note-document-cards__sentinel"
							data-sentinel="level"
							:data-sentinel-key="sectionKey(section)"
						></div>
					</div>
					</div>
				</ListSection>
				<div
					v-if="hasMoreSections"
					class="note-document-cards__sentinel"
					data-sentinel="sections"
					data-testid="note-sections-sentinel"
				>
					<div v-if="sectionsLoading" class="note-document-cards__loader">
						<Loader />
					</div>
					<div
						v-else-if="sectionsLoadFailed"
						class="note-document-cards__load-more-error"
						role="status"
						aria-live="off"
						data-testid="note-document-list-sections-load-more-error"
					>
						<span class="note-document-cards__load-more-error-text">{{ loadMoreErrorMessage }}</span>
						<button
							type="button"
							class="ui-btn --air ui-btn-md --style-tinted ui-btn-no-caps"
							data-testid="note-document-list-sections-load-more-retry"
							@click="$emit('retry-load-more-sections')"
						>
							{{ loadMoreRetryLabel }}
						</button>
					</div>
				</div>
			</template>
			<template v-else>
				<div class="note-document-cards__grid">
				<div class="note-document-cards__pan" ref="grid">
					<DocumentListItem
						v-for="item in items"
						:key="item.id"
						:item="item"
						:mode="mode"
						:tree="itemTree"
						:selection-enabled="selectionEnabled"
						:selectable="selectable"
						:is-mobile="isMobile"
						:selected="isSelected(item)"
						:show-emoji="showEmoji"
						:selected-ids="selectedSet"
						@open="onOpen"
						@open-collection="onOpenCollection"
						@open-path-segment="onPathSegment"
						@select="onSelect"
					/>
				</div>
				</div>
				<div v-if="hasMore" class="note-document-cards__sentinel" data-sentinel="items">
					<div v-if="loading" class="note-document-cards__loader">
						<Loader />
					</div>
					<div
						v-else-if="loadMoreFailed"
						class="note-document-cards__load-more-error"
						role="status"
						aria-live="off"
						data-testid="note-document-list-load-more-error"
					>
						<span class="note-document-cards__load-more-error-text">{{ loadMoreErrorMessage }}</span>
						<button
							type="button"
							class="ui-btn --air ui-btn-md --style-tinted ui-btn-no-caps"
							data-testid="note-document-list-load-more-retry"
							@click="onRetryLoadMore"
						>
							{{ loadMoreRetryLabel }}
						</button>
					</div>
				</div>
			</template>
		</div>
	`,
};

import { Dom, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { markRaw } from 'ui.vue3';
import { CounterSize, CounterStyle } from 'ui.cnt';
import { AirSwitcherStyle } from 'ui.switcher';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { FocusNavigator } from 'ui.a11y';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { Counter } from 'ui.vue3.components.counter';
import { Switcher } from 'ui.vue3.components.switcher';
import { HeadlineXs, TextXs } from 'ui.system.typography.vue';
// The markup surface of the design-system tooltip: loading the extension arms it, and any element
// carrying data-ui-tooltip gets a bubble. Nothing here is called by name.
import 'ui.system.tooltip';

import { Loader } from 'note.ui.loader';
import { positionPopoverUnderTrigger } from 'note.ui.popover-position';

import { buildFeedGroups, EVENT_LABEL_KEYS, toTimestampSeconds } from './timeline/feed-view-model';
import { applyPage, coveredEvents, hasMorePages, mergeEvents, planNextPage } from './timeline/feed-store';
import {
	buildComparePair,
	orderPicks,
	PAIR_SIZE,
	togglePick,
} from './timeline/version-selection';
import { EventFilterPopupComponent } from './timeline/event-filter-popup';
import { VersionGroupComponent } from './timeline/version-group';
import { TimelineEmptyStateComponent } from './timeline/timeline-empty-state';
import { HistoryApi } from './history-api';
import { subscribeDocumentHistory, extendDocumentHistoryWatch } from './history-pull';
import { showErrorToast } from './show-error-toast';
import { PairCaptionPart, splitPairCaption } from './timeline/pair-caption';
import { isMobileLayout } from './mobile-layout';

// History sidebar - the right-hand 3rd column, pushes the document content
// (see note.editor's document-page.js `--note-history-width` custom property), never overlays it.
//
// [#11/#12 rework] This sidebar no longer renders a version preview itself — clicking a
// restorable tile emits `preview` with `{ versionId, item }` and the caller (note.editor's
// document-page.js) takes it from there: it fetches the version markdown and pushes it into the
// MAIN editor (read-only), not into a narrow column here. This keeps the sidebar a pure list —
// restoring, compacting and the 409 retry (SDD P1.T2) now live with the caller too. `previewVersionId`
// is handed back down only so the currently-previewed tile can be highlighted / toggled off.
//
// The feed (Block 2, listFeed API-04) is fetched and paginated by this component
// itself — the parent (note.editor's document-page.js) only owns open/close state, it doesn't
// pass data in. What is drawn out of the loaded feed is decided by the pure view model in
// timeline/feed-view-model.js: this component only holds the feed, the filter and the opened runs
// and hands them over.
const FEED_PAGE_SIZE = 30;
// The most a single request may ask for: the server caps the page at the same number.
const FEED_PAGE_MAX = 200;

// How many screens of the feed body ahead of its bottom the next page is asked for: a steady scroll
// should not run into the end and wait for the request.
const PREFETCH_SCREENS = 1;
// The most pages one opening, scroll or click may pull in by itself to fill the screen. A history
// folded into runs barely grows in height page after page, and without a bound one opening would
// read all of it; the next scroll, opened run or "load more" starts counting again.
const PREFETCH_CHAIN_MAX_PAGES = 20;
// The panel slides closed in 0.3s (style.css). With no transition to wait for - reduced motion, a
// layout that does not animate - the list is taken away after this anyway.
const CLOSE_TRANSITION_FALLBACK_MS = 400;

// The switcher of the control row: medium, filled and mute. The control spells its own state out
// ("on"/"off") unless told otherwise, and this one has no such words — the state is the position of
// the knob, and the caption next to it names what is being switched.
// Each panel adds its own accessible name to it once, in created(): the wrapper re-creates the
// control whenever the object identity of its options changes.
const DIFF_SWITCHER_OPTIONS = Object.freeze({
	size: 'medium',
	useAirDesign: true,
	style: AirSwitcherStyle.SOLID,
	showStateTitle: false,
});

// Module-level counter for a unique filter-popover id per instance (mirrors NoteAvatarStack's
// menuId) — avoids a hardcoded id colliding if this sidebar is ever rendered more than once.
let instanceCounter = 0;

export const VersionTimelineComponent = {
	name: 'NoteDocumentHistoryVersionTimeline',
	components: {
		Loader,
		BIcon,
		UiButton,
		Switcher,
		Counter,
		HeadlineXs,
		TextXs,
		EventFilterPopupComponent,
		VersionGroupComponent,
		TimelineEmptyStateComponent,
	},
	props: {
		open: {
			type: Boolean,
			default: false,
		},
		documentId: {
			type: Number,
			required: true,
		},
		// [#11/#12 rework] Which version (if any) the caller currently has open in the main
		// editor's preview — used only to highlight the matching tile and let a second click on
		// the SAME tile toggle preview off (an explicit exit path alongside closing the sidebar).
		previewVersionId: {
			type: Number,
			default: 0,
		},
		// Which row that preview was opened from. One version can answer for several rows (a service
		// milestone opens the state that stood before it), so the version id alone cannot say which
		// row is the open one. Owned by the caller together with the preview itself; empty when the
		// preview was started by something that named no row.
		previewRowKey: {
			type: String,
			default: '',
		},
		// [version-diff] Timeline-owned "highlight changes" checkbox state. Owned by the caller
		// (document-page.js) so it survives the sidebar's open/close and version switches; this
		// component only renders it and emits `toggle-diff` on change.
		highlightChanges: {
			type: Boolean,
			default: false,
		},
		// Whether the caller currently has a comparison of the chosen pair open. Turning it off is
		// the page's way of taking the choice back — a failed read of the pair, for one.
		compareActive: {
			type: Boolean,
			default: false,
		},
		messages: {
			type: Object,
			required: true,
		},
		// [avatar profile] Optional function-prop from the caller (note.editor's document-page.js)
		// — invoked with a user id when an author avatar is clicked. Kept as a prop so this
		// extension stays free of note.editor's own link-opening utils.
		openUserProfile: {
			type: Function,
			default: null,
		},
	},
	emits: ['close', 'preview', 'toggle-diff', 'compare', 'compare-reset', 'current-version'],
	data()
	{
		return {
			// The store of the document's events (timeline/feed-store.js): every page of every
			// narrowing and every push, deduplicated and in feed order, and per event type how deep
			// that type is loaded without gaps. An event is never changed in place - the store is
			// replaced as a whole - so its events are kept out of deep reactivity: a push would otherwise
			// pay for reading every one of them through a proxy.
			feedEvents: markRaw([]),
			feedCoverage: {},
			feedInitialized: false,
			feedLoading: false,
			feedLoadingMore: false,
			filterOpen: false,
			// [types filter] Event types the current role may see — server-fed via listFeed's
			// `allowedTypes`, populated once on the first response. Drives the filter chips.
			allowedTypes: [],
			// Types the reader narrowed the feed to. Empty is not "show nothing" but "narrow by
			// nothing": that is the state the reset row of the filter stands for, and in it no chip
			// is lit. Narrowing to an empty list is not offered.
			selectedTypes: [],
			// Keys of the runs the reader opened. Panel-local presentation: it is never lifted into
			// props or events, and it never touches the loaded feed.
			expandedRuns: [],
			// Versions chosen for a comparison, at most two. The panel holds and draws the choice;
			// what to do with a complete pair is the document page's business.
			selectedVersions: [],
			// The list stays in the DOM while the panel slides closed, so it does not leave empty;
			// once it is gone, a closed panel draws nothing out of the pushes it keeps taking.
			listClosing: false,
		};
	},
	created()
	{
		// Non-reactive bookkeeping. The narrowing changed and has not been checked against the store
		// yet: see settleNarrowing().
		this.narrowingChanged = false;
		// Bumped whenever the loaded feed is thrown away (a reload, another document): a page that
		// answers for an older generation is dropped instead of landing in the new feed.
		this.feedGeneration = 0;
		this.filterOutsideClickHandler = null;
		// [NEW-C] Pull subscription disposer, set up in mounted() regardless of `open` — pushes are
		// accumulated into the feed whether the sidebar is open or closed (see handleHistoryPushEvent),
		// so a closed-then-reopened sidebar never misses events recorded while it was closed.
		this.historyPullDispose = null;
		// A11Y: the element that had focus when the sidebar opened — focus returns to it on close.
		this.focusOpener = null;
		// Scroll of the feed body when the list left the DOM - put back when it returns.
		this.savedScrollTop = 0;
		this.closeFallbackTimer = null;

		instanceCounter += 1;
		this.titleId = `note-version-timeline-title-${instanceCounter}`;
		this.filterPopoverId = `note-version-timeline-filter-pop-${instanceCounter}`;
		this.diffLabelId = `note-version-timeline-diff-label-${instanceCounter}`;
		this.diffPairPartIdPrefix = `note-version-timeline-diff-pair-${instanceCounter}`;
		// Without `accessible` the switcher is a bare span: no tab stop, no role, no keys. Its name is
		// the caption next to it, whichever one is drawn — the mode, or the chosen pair in the order of
		// its phrase; an id that is not in the DOM adds nothing to the name. A pair is always two.
		const pairPartIds = splitPairCaption(this.pairPhrase(PAIR_SIZE))
			.map((part, index) => this.diffPairPartId(part, index))
			.filter(Boolean)
		;
		this.diffSwitcherOptions = Object.freeze({
			...DIFF_SWITCHER_OPTIONS,
			accessible: true,
			ariaLabelledBy: [this.diffLabelId, ...pairPartIds].join(' '),
		});
	},
	mounted()
	{
		this.subscribeHistoryPull();
		this.syncFilterTriggerAria();
	},
	beforeUnmount()
	{
		this.detachFilterOutsideClick();
		this.unsubscribeHistoryPull();
		this.cancelListClosing();
	},
	watch: {
		// The version the document stands on now, told to the page whenever a push or a reload moves
		// it: a version opened as the current one stops being it once someone saves a newer one.
		currentVersionId: {
			handler(id: number): void
			{
				this.$emit('current-version', id);
			},
			immediate: true,
		},
		filterOpen(): void
		{
			this.syncFilterTriggerAria();
		},
		open(nextOpen: boolean): void
		{
			// SDD UI-requirements: exiting preview happens by closing the sidebar — the caller
			// (document-page.js) owns that now, since the preview itself lives in the main editor.
			if (!nextOpen)
			{
				this.closeFilterPopover();
				this.restoreOpenerFocus();
				this.startListClosing();

				return;
			}

			const listWasHidden = !this.listClosing;
			this.cancelListClosing();
			if (listWasHidden)
			{
				this.restoreBodyScroll();
			}

			this.rememberOpener();
			this.focusPanel();

			if (!this.feedInitialized)
			{
				void this.reloadFeed();
			}
			else
			{
				// Paging in ahead stops while the panel is closed, and a page may have come back to a closed
				// one: the screen is filled from where it stopped, not on the next scroll.
				this.$nextTick(() => this.prefetchIfNearEnd());
			}

			// [NEW-C] Renew the watch tag each time the sidebar opens — extendWatch only
			// prolongs an existing subscription, it doesn't create it (that already happened
			// in mounted()), so this is a cheap keepalive, not a re-subscribe.
			this.extendHistoryPullWatch();
		},
		compareActive(active: boolean): void
		{
			// The page dropped the comparison — the choice that fed it has no meaning any more. Only
			// the drawing is cleared here; telling the page about it would be telling it its own news.
			// A choice that is no longer a pair is the panel's own doing: one version was released
			// to take another, and the one still chosen stays.
			if (!active && this.selectedVersions.length >= PAIR_SIZE)
			{
				this.selectedVersions = [];
			}
		},
		documentId(): void
		{
			// [reactivity fix] Always invalidate the feed on navigation — the sidebar is usually
			// CLOSED while switching documents, and watch.open() only reloads when
			// `!feedInitialized`, so without resetting it here the next open would show the
			// PREVIOUS document's feed. Reset unconditionally, then reload now if open (a closed
			// sidebar's cleared feedInitialized guarantees a reload on its next open).
			this.resetFeed();
			// Role-allowed types are per-document — drop them so the next fetch re-seeds the filter
			// for the new doc (else a reader opening a doc after an owned one keeps the owner's
			// checkboxes, e.g. a "moved"/"access_changed" row they can never actually see).
			this.allowedTypes = [];
			this.selectedTypes = [];
			this.closeFilterPopover();

			if (this.open)
			{
				void this.reloadFeed();
			}

			// [NEW-C] The pull tag is per-document — re-subscribe for the new one.
			this.subscribeHistoryPull();
		},
	},
	computed: {
		// The snapshot the freshest event of the document opens - for a rename or a move too, it is
		// the last change. 0 while nothing is loaded.
		currentVersionId(): number
		{
			return Number(this.feedEvents[0]?.openVersionId) || 0;
		},
		Outline: (): typeof Outline => Outline,
		AirButtonStyle: (): typeof AirButtonStyle => AirButtonStyle,
		ButtonSize: (): typeof ButtonSize => ButtonSize,
		// Read from the layout class rather than a prop: the class is the one signal the whole
		// module shares.
		isMobile(): boolean
		{
			return isMobileLayout();
		},
		// One checkbox row per allowed event type, labelled from EVENT_LABEL_KEYS — built
		// dynamically from the server-fed `allowedTypes` (role visibility), not a fixed list.
		filterTypeItems(): Array<Object>
		{
			return this.allowedTypes.map((type) => ({
				type,
				label: this.messages[EVENT_LABEL_KEYS[type]] || type,
			}));
		},
		isFilterNarrowed(): boolean
		{
			return this.selectedTypes.length > 0;
		},
		// The caption carries the state of the filter: "all" while nothing is narrowed, the number of
		// chosen types otherwise. The button is the only place that state is visible with the popup
		// closed.
		filterButtonText(): string
		{
			return this.isFilterNarrowed
				? this.messages.historyFilterButtonSelected.replace('#COUNT#', String(this.selectedTypes.length))
				: this.messages.historyFilterButtonAll
			;
		},
		PairCaptionPart: (): typeof PairCaptionPart => PairCaptionPart,
		CounterStyle: (): typeof CounterStyle => CounterStyle,
		CounterSize: (): typeof CounterSize => CounterSize,
		// A pair is complete: the control row starts naming the choice instead of the mode.
		comparePair(): ?Object
		{
			return buildComparePair(this.selectedVersions);
		},
		// The counter says how many are chosen; which two it stands for is one hover away.
		diffPairParts(): Array<Object>
		{
			return splitPairCaption(this.pairPhrase(this.selectedVersions.length));
		},
		comparePairHint(): string
		{
			const ordered = orderPicks(this.selectedVersions);
			if (ordered === null)
			{
				return '';
			}

			const [older, newer] = ordered.map((pick) => this.pickLabel(pick));

			return String(this.messages.historyComparePairHint || '')
				.replace('#FIRST#', older)
				.replace('#SECOND#', newer)
			;
		},
		// Comparing needs a second milestone to compare with, so a document nobody has changed yet
		// and a document with a single milestone get no switcher — there is nothing to compare.
		//
		// The question is about the DOCUMENT, not about what the filter currently shows: narrowing
		// the feed to a type this document never had hides rows, it does not take the versions away.
		// Answering it over the narrowed feed would also strip the way out of a pair already chosen,
		// which lives in this same block — and the comparison over the document offers none of its own.
		canCompareVersions(): boolean
		{
			return this.feedEvents.length > 1;
		},
		// The feed is drawn only while the panel is open or sliding closed: groups is read from that
		// branch alone, so a closed panel neither rebuilds the view model nor renders rows on a push.
		listRendered(): boolean
		{
			return this.open || this.listClosing;
		},
		// The types the feed is narrowed to; nothing narrowed is every type the role may see.
		activeTypes(): Array<string>
		{
			return this.selectedTypes.length > 0 ? this.selectedTypes : this.allowedTypes;
		},
		// What the store can show of the narrowing without a gap.
		visibleEvents(): Array<Object>
		{
			return coveredEvents(this.feedEvents, this.feedCoverage, this.activeTypes);
		},
		hasMoreFeed(): boolean
		{
			return hasMorePages(this.feedCoverage, this.activeTypes);
		},
		// The head of the store is the freshest event of the document whatever the narrowing: the
		// first page is always loaded unnarrowed, and a push only lands above it.
		groups(): Array<Object>
		{
			return buildFeedGroups(this.visibleEvents, {
				messages: this.messages,
				selectedTypes: this.selectedTypes,
				expandedRuns: this.expandedRuns,
				newestKey: String(this.feedEvents[0]?.id ?? ''),
			});
		},
	},
	methods: {
		// One page of the store. The first page of a document is asked for unnarrowed: it brings the
		// types the role may see, and with them what every narrowing is made of.
		async fetchFeed(limit: number = FEED_PAGE_SIZE, chainPage: number = 1): Promise<void>
		{
			const loadingMore = this.feedInitialized;
			const plan = loadingMore
				? planNextPage(this.feedCoverage, this.activeTypes)
				: { types: [], afterCursor: null }
			;
			if (plan === null)
			{
				return;
			}

			const generation = this.feedGeneration;
			const documentId = this.documentId;
			let taken = false;

			if (loadingMore)
			{
				this.feedLoadingMore = true;
			}
			else
			{
				this.feedLoading = true;
			}

			try
			{
				const feed = await HistoryApi.listFeed({
					documentId,
					// Empty asks for every type the role may see.
					types: plan.types,
					limit,
					afterCursor: plan.afterCursor,
				});
				if (this.isCurrentFeed(generation, documentId))
				{
					this.takeFeedPage(plan.types, feed);
					taken = true;
				}
			}
			catch (error)
			{
				if (this.isCurrentFeed(generation, documentId))
				{
					showErrorToast(error?.message || this.messages.historyLoadError);
				}
			}
			finally
			{
				// The reset of a thrown-away feed has already cleared the flags, and a request of the
				// new feed may be holding them by now.
				if (this.isCurrentFeed(generation, documentId))
				{
					this.releaseFeedLoading(loadingMore);
					this.settleNarrowing();
				}
			}

			// A page that did not reach a screen past the bottom - short, or folded into runs - asks for
			// the next one at once, not on the next scroll. A failed page does not: no retry loop. Each
			// such page is asked twice as large as the one before: a history folded into runs needs many
			// events per screen, and filling the screen should cost a few requests, not one per page.
			if (taken && chainPage < PREFETCH_CHAIN_MAX_PAGES)
			{
				await this.$nextTick();
				this.prefetchIfNearEnd(Math.min(FEED_PAGE_MAX, limit * 2), chainPage + 1);
			}
		},
		takeFeedPage(types: Array<string>, feed: ?Object): void
		{
			const allowed = Array.isArray(feed?.allowedTypes) ? feed.allowedTypes : [];
			if (allowed.length > 0 && this.allowedTypes.length === 0)
			{
				// First response only: it decides which chips the filter offers. The narrowing
				// itself starts empty — the feed opens on everything the role may see.
				this.allowedTypes = allowed;
			}

			const events = Array.isArray(feed?.events) ? feed.events : [];
			const nextCursor = Type.isPlainObject(feed?.nextCursor) ? feed.nextCursor : null;
			this.feedEvents = markRaw(mergeEvents(this.feedEvents, events));
			this.feedCoverage = applyPage(this.feedCoverage, types.length > 0 ? types : this.allowedTypes, nextCursor);
			this.feedInitialized = true;
		},
		releaseFeedLoading(loadingMore: boolean): void
		{
			if (loadingMore)
			{
				this.feedLoadingMore = false;
			}
			else
			{
				this.feedLoading = false;
			}
		},
		isCurrentFeed(generation: number, documentId: number): boolean
		{
			return generation === this.feedGeneration && documentId === this.documentId;
		},
		resetFeed(): void
		{
			this.feedGeneration += 1;
			this.feedEvents = markRaw([]);
			this.feedCoverage = {};
			this.feedInitialized = false;
			this.feedLoading = false;
			this.feedLoadingMore = false;
			this.narrowingChanged = false;
			this.expandedRuns = [];
			this.selectedVersions = [];
			this.savedScrollTop = 0;
		},
		async reloadFeed(): Promise<void>
		{
			this.resetFeed();
			await this.fetchFeed();
		},
		async loadMoreFeed(limit: number = FEED_PAGE_SIZE, chainPage: number = 1): Promise<void>
		{
			if (!this.feedInitialized || this.feedLoading || this.feedLoadingMore || !this.hasMoreFeed)
			{
				return;
			}

			await this.fetchFeed(limit, chainPage);
		},
		// A new narrowing is drawn from the store at once. When the store holds less than a page of
		// it, one page is asked for — a single request, the rest comes with scrolling. A page already
		// on its way lands in the store first: it may well be enough. Enough events can still be too
		// few rows once they fold into runs, so the height decides as well.
		settleNarrowing(): void
		{
			if (!this.narrowingChanged || this.feedLoading || this.feedLoadingMore)
			{
				return;
			}

			this.narrowingChanged = false;
			if (this.visibleEvents.length < FEED_PAGE_SIZE)
			{
				void this.loadMoreFeed();

				return;
			}

			this.$nextTick(() => this.prefetchIfNearEnd());
		},
		changeNarrowing(types: Array<string>): void
		{
			this.selectedTypes = types;
			this.narrowingChanged = true;
			this.settleNarrowing();
		},
		// Seamless infinite scroll over the keyset cursor - no "show more" button.
		handleBodyScroll(): void
		{
			// The list leaving the DOM of a closed panel scrolls the body to its top - not a request for more.
			if (!this.open)
			{
				return;
			}

			this.prefetchIfNearEnd();
		},
		prefetchIfNearEnd(limit: number = FEED_PAGE_SIZE, chainPage: number = 1): void
		{
			const el = this.$refs.feedBody;
			// A body with no height is not laid out: it says nothing about how much is left.
			if (!this.open || !(el instanceof HTMLElement) || el.clientHeight === 0)
			{
				return;
			}

			const left = el.scrollHeight - el.scrollTop - el.clientHeight;
			if (left <= el.clientHeight * PREFETCH_SCREENS)
			{
				void this.loadMoreFeed(limit, chainPage);
			}
		},
		toggleFilterPopover(): void
		{
			if (this.filterOpen)
			{
				this.closeFilterPopover();

				return;
			}

			this.filterOpen = true;
			this.attachFilterOutsideClick();

			// The panel clips its own overflow, so the popup is fixed-positioned and centered
			// under the trigger by hand; focus starts on its first row.
			this.$nextTick(() => {
				positionPopoverUnderTrigger(this.$refs.filterButton, this.filterPopoverElement());
				this.$refs.filterPopover?.focusFirst?.();
			});
		},
		closeFilterPopover(refocusTrigger: boolean = false): void
		{
			if (!this.filterOpen)
			{
				return;
			}

			this.filterOpen = false;
			this.detachFilterOutsideClick();

			if (refocusTrigger)
			{
				this.$nextTick(() => this.filterTriggerButton()?.focus?.());
			}
		},
		handleFilterPopupClose(payload: ?Object): void
		{
			this.closeFilterPopover(payload?.refocusTrigger === true);
		},
		filterPopoverElement(): ?HTMLElement
		{
			const root = this.$refs.filterPopover?.$el;

			return root instanceof HTMLElement ? root : null;
		},
		// The trigger is a DS button that renders itself outside Vue, so focus goes to its own node
		// rather than to the anchor around it.
		filterTriggerButton(): ?HTMLElement
		{
			const button = this.$refs.filterTrigger?.button?.getContainer?.();

			return button instanceof HTMLElement ? button : null;
		},
		syncFilterTriggerAria(): void
		{
			const button = this.filterTriggerButton();
			if (button)
			{
				Dom.attr(button, {
					'aria-expanded': this.filterOpen ? 'true' : 'false',
					'aria-controls': this.filterPopoverId,
				});
			}
		},
		// Releasing the last chosen type is the way back to everything.
		toggleType(type: string): void
		{
			this.changeNarrowing(
				this.selectedTypes.includes(type)
					? this.selectedTypes.filter((chosen) => chosen !== type)
					: [...this.selectedTypes, type],
			);
		},
		// "All events" is the absence of a narrowing, so it has nothing to select — it drops what
		// was chosen.
		resetFilter(): void
		{
			if (this.selectedTypes.length === 0)
			{
				return;
			}

			this.changeNarrowing([]);
		},
		// A chosen version is named by when it was written, the same way in the hint on the counter
		// and on the strip above the document. The current version is never among them: it cannot be
		// compared with itself.
		pickLabel(pick: Object): string
		{
			const ts = toTimestampSeconds(pick?.createdAt);

			if (ts === null)
			{
				return '';
			}

			const format = [
				DateTimeFormat.getFormat('LONG_DATE_FORMAT'),
				DateTimeFormat.getFormat('SHORT_TIME_FORMAT'),
			].join(', ');

			return DateTimeFormat.format(format, ts);
		},
		pairPhrase(count: number): string
		{
			const build = this.messages.historyDiffPair;

			return Type.isFunction(build) ? String(build(count) || '') : '';
		},
		// The reset button is named by itself and stays out of the caption.
		diffPairPartId(part: Object, index: number): ?string
		{
			if (part.kind === PairCaptionPart.Count)
			{
				return `${this.diffPairPartIdPrefix}-count`;
			}

			return part.kind === PairCaptionPart.Text ? `${this.diffPairPartIdPrefix}-${index}` : null;
		},
		// The test ids of the text pieces of the caption: the first one and the one after the counter.
		diffPairTextTestId(index: number): ?string
		{
			const ordinal = this.diffPairParts
				.slice(0, index)
				.filter((part) => part.kind === PairCaptionPart.Text)
				.length
			;

			return ['kb-change-history-web-diff-label', 'kb-change-history-web-diff-label-tail'][ordinal] ?? null;
		},
		// The pair is reported the moment it is complete, and only then: an unfinished choice is the
		// panel's own business. It travels with the names the list gave the two versions, because
		// naming them is the panel's job, not the page's.
		handlePick(row: Object): void
		{
			const wasComplete = this.comparePair !== null;
			this.selectedVersions = togglePick(this.selectedVersions, row);

			const pair = this.comparePair;
			if (pair !== null)
			{
				const [older, newer] = orderPicks(this.selectedVersions);
				this.$emit('compare', {
					...pair,
					leftLabel: this.pickLabel(older),
					rightLabel: this.pickLabel(newer),
				});

				return;
			}

			if (wasComplete)
			{
				this.$emit('compare-reset');
			}
		},
		resetSelection(): void
		{
			const hadPair = this.comparePair !== null;
			this.selectedVersions = [];

			if (hadPair)
			{
				this.$emit('compare-reset');
			}
		},
		// Opening a run only changes what is drawn: the loaded feed stays as it is. The run is
		// remembered by all of its members, so that it stays open when it grows. A folded run may leave
		// the list shorter than the screen, with nothing to scroll and so nothing to ask for the rest.
		toggleRun(row: Object): void
		{
			const memberKeys = Array.isArray(row?.memberKeys) ? row.memberKeys : [row?.key];
			this.expandedRuns = row?.expanded === true
				? this.expandedRuns.filter((openKey) => !memberKeys.includes(openKey))
				: [...new Set([...this.expandedRuns, ...memberKeys])]
			;
			this.$nextTick(() => this.prefetchIfNearEnd());
		},
		attachFilterOutsideClick(): void
		{
			if (this.filterOutsideClickHandler)
			{
				return;
			}

			this.filterOutsideClickHandler = (event: MouseEvent) => {
				const popover = this.filterPopoverElement();
				const button = this.$refs.filterButton;
				const target = event.target;
				if (popover instanceof HTMLElement && target instanceof Node && popover.contains(target))
				{
					return;
				}

				if (button instanceof HTMLElement && target instanceof Node && button.contains(target))
				{
					return;
				}

				this.closeFilterPopover();
			};

			// Defer so the opening click itself doesn't immediately close the popover.
			setTimeout(() => {
				document.addEventListener('click', this.filterOutsideClickHandler, true);
			}, 0);
		},
		detachFilterOutsideClick(): void
		{
			if (this.filterOutsideClickHandler)
			{
				document.removeEventListener('click', this.filterOutsideClickHandler, true);
				this.filterOutsideClickHandler = null;
			}
		},
		// [NEW-C] Client half of the NOTE_DOC_HISTORY_{documentId} contract (server \CPullWatch::Add
		// already happened at render). Delegates the subscribe/extend/route plumbing to the shared
		// history-pull helper — the same helper the activity-line chip uses — and only owns how a
		// pushed event lands in this feed (handleHistoryPushEvent).
		subscribeHistoryPull(): void
		{
			this.unsubscribeHistoryPull();
			this.historyPullDispose = subscribeDocumentHistory(
				this.documentId,
				(event) => this.handleHistoryPushEvent(event),
			);
		},
		unsubscribeHistoryPull(): void
		{
			if (typeof this.historyPullDispose === 'function')
			{
				this.historyPullDispose();
			}

			this.historyPullDispose = null;
		},
		extendHistoryPullWatch(): void
		{
			extendDocumentHistoryWatch(this.documentId);
		},
		// Puts a freshly pushed event into the store, whether the sidebar is open or closed —
		// a closed sidebar keeps accumulating so reopening shows events recorded meanwhile
		// (watch.open() won't reload an already-initialized feed). `event` has the same shape as a
		// listFeed row (see FeedProvider::enrichOne()), so the view model normalizes it unchanged. The
		// store deduplicates by id, so a push racing a page that brings the same event (or a
		// duplicate delivery) never draws it twice.
		handleHistoryPushEvent(event: ?Object): void
		{
			if (!Type.isPlainObject(event))
			{
				return;
			}

			// Kept whatever the filter: it is the freshest event of the document, so it takes the
			// caption of the last saved version, and it is drawn once the filter lets its type through.
			this.feedEvents = markRaw(mergeEvents(this.feedEvents, [event]));
		},
		startListClosing(): void
		{
			this.cancelListClosing();
			this.listClosing = true;
			this.closeFallbackTimer = setTimeout(() => this.finishListClosing(), CLOSE_TRANSITION_FALLBACK_MS);
		},
		cancelListClosing(): void
		{
			if (this.closeFallbackTimer !== null)
			{
				clearTimeout(this.closeFallbackTimer);
				this.closeFallbackTimer = null;
			}

			this.listClosing = false;
		},
		finishListClosing(): void
		{
			if (!this.listClosing)
			{
				return;
			}

			const body = this.$refs.feedBody;
			this.savedScrollTop = body instanceof HTMLElement ? body.scrollTop : 0;
			this.cancelListClosing();
		},
		// The panel itself slides (flex-basis on the desktop, width in the mobile layout); a transition
		// of anything inside it says nothing about the panel.
		handlePanelTransitionEnd(event: TransitionEvent): void
		{
			if (event.target === this.$el)
			{
				this.finishListClosing();
			}
		},
		restoreBodyScroll(): void
		{
			if (this.savedScrollTop <= 0)
			{
				return;
			}

			this.$nextTick(() => {
				const body = this.$refs.feedBody;
				if (body instanceof HTMLElement)
				{
					body.scrollTop = this.savedScrollTop;
				}
			});
		},
		handleClose(): void
		{
			this.$emit('close');
		},
		// A11Y (WCAG 2.1.2): the panel the keyboard opened closes by Esc too. The filter popover
		// answers its own Esc first and marks the event, so only an unanswered press gets here.
		handlePanelEscape(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape' || event.defaultPrevented || !this.open)
			{
				return;
			}

			// The press is answered here and goes no further: the slider around the page closes by
			// any Escape that reaches the document, and one press should close one thing.
			event.preventDefault();
			event.stopPropagation();
			this.handleClose();
		},
		rememberOpener(): void
		{
			this.focusOpener = FocusNavigator.isFocusLost(this.$el)
				? null
				: FocusNavigator.getActiveElement(this.$el);
		},
		// A11Y (WCAG 2.4.3 Focus Order): opening moves focus onto the panel container, so a screen
		// reader reads the panel title and the next Tab walks the panel. No focus trap by design —
		// the sidebar is not modal, the document under it stays operable.
		focusPanel(): void
		{
			this.$nextTick(() => {
				FocusNavigator.focusTarget(this.$refs.inner ?? null, { preventScroll: true });
			});
		},
		// Only when focus still stands inside the closing panel: a close the user didn't ask for
		// (the rail handed over to the chat, a document switch) must leave the caret where it is.
		restoreOpenerFocus(): void
		{
			const opener = this.focusOpener;
			this.focusOpener = null;

			if (!this.hasFocusInside())
			{
				return;
			}

			this.$nextTick(() => {
				// By now the focus either sits on <body>, dropped by the collapsing panel, or still
				// waits inside it for the browser to drop it. A real element outside means another
				// panel has claimed the focus in the meantime (the hotkeys panel opens by taking
				// over this very rail), and the newer claim wins.
				if (!FocusNavigator.isFocusLost(this.$el) && !this.hasFocusInside())
				{
					return;
				}

				if (opener?.isConnected === true && this.focusLandedOn(opener))
				{
					return;
				}

				// The opener left the DOM (the chip re-rendered, the document reloaded) or turned
				// inert with a panel of its own — park focus on the page content instead of dropping
				// it on <body> with the panel collapsed.
				const content = this.$el?.ownerDocument?.querySelector('main.content');
				if (content)
				{
					FocusNavigator.focusContainer(content, { preventScroll: true });
				}
			});
		},
		// focus() on an element inside an inert subtree is silently ignored, and restoreFocus()
		// reports the target either way, so the only honest answer comes from the document itself.
		focusLandedOn(target: HTMLElement): boolean
		{
			return FocusNavigator.restoreFocus(target, { preventScroll: true }) !== null
				&& FocusNavigator.getActiveElement(this.$el) === target;
		},
		// The page puts the focus back on the row it has just closed. Several rows may open one version -
		// a rename shows the state an earlier edit wrote - so the row the reader pressed is looked for
		// first, and any row of that version only when it is gone. False when the version has no button
		// in the list right now: the panel is closed, the row is filtered out or folded into a run.
		focusVersion(versionId: number, rowKey: string = ''): boolean
		{
			const id = Number(versionId);
			if (!this.open || !Number.isInteger(id) || id <= 0)
			{
				return false;
			}

			const rowStamp = rowKey === ''
				? null
				: this.$el?.querySelector?.(`.note-version-row__action[data-row-key="${CSS.escape(rowKey)}"]`)
			;
			if (rowStamp instanceof HTMLElement && this.focusLandedOn(rowStamp))
			{
				return true;
			}

			const stamp = this.$el?.querySelector?.(`.note-version-row__action[data-version-id="${id}"]`);

			return stamp instanceof HTMLElement && this.focusLandedOn(stamp);
		},
		hasFocusInside(): boolean
		{
			const active = FocusNavigator.getActiveElement(this.$el);

			return active !== null && this.$el?.contains(active) === true;
		},
		// [version-diff] Checkbox change — the caller owns the state, so just forward the intent.
		// The switcher reports which way it moved, so the state comes in as a value rather than
		// being read back out of a DOM node.
		handleToggleDiff(checked: boolean): void
		{
			this.$emit('toggle-diff', checked);
		},
		// Author-avatar click inside a tile — the caller opens the user profile (new tab / native
		// card). NoteAvatarStack already stops the DOM click from bubbling to the tile's own
		// preview handler when avatarsClickable is set.
		handleAvatarClick(participant: Object): void
		{
			const id = Number(participant?.id);
			if (Number.isInteger(id) && id > 0 && typeof this.openUserProfile === 'function')
			{
				this.openUserProfile(id);
			}
		},
		// [#11 rework] No local fetch/render anymore — just tell the caller which version was
		// clicked. A second click on the already-active tile is the explicit "exit preview" path
		// (mirrors closing the sidebar, which also exits — see document-page.js).
		handleTileClick(item: Object): void
		{
			if (!item?.restorable || !Number.isInteger(Number(item?.versionId)) || Number(item.versionId) <= 0)
			{
				return;
			}

			this.$emit('preview', { versionId: Number(item.versionId), item });
		},
	},
	// language=Vue
	template: `
		<aside
			class="note-version-timeline"
			:class="{ '--open': open }"
			:aria-labelledby="titleId"
			:inert="!open"
			@keydown="handlePanelEscape"
			@transitionend="handlePanelTransitionEnd"
		>
			<div ref="inner" class="note-version-timeline__inner" tabindex="-1">
				<div class="note-version-timeline__head" data-testid="kb-change-history-web-panel-header">
					<HeadlineXs
						:id="titleId"
						tag="h2"
						class="note-version-timeline__title"
						data-testid="kb-change-history-web-panel-title"
					>{{ messages.historyTitle }}</HeadlineXs>
					<!-- Kept a plain button on purpose: an icon-only DS button cannot carry an
					     accessible name (ui.buttons has no aria option and drops attributes), and a
					     close control without a name is worse than a control without the DS class. -->
					<button
						ref="closeButton"
						type="button"
						class="note-version-timeline__close"
						data-testid="kb-change-history-web-close-section-btn"
						:title="messages.historyClose"
						:aria-label="messages.historyClose"
						@click="handleClose"
					>
						<BIcon :name="Outline.CROSS_S" class="note-version-timeline__icon" aria-hidden="true" />
					</button>
				</div>
				<div class="note-version-timeline__controls" data-testid="kb-change-history-web-panel-controls">
					<!-- Not a <label>: the switcher renders itself outside Vue and has no input inside,
					     so a label would not forward a click on the caption. The caption carries its own
					     handler, and the switcher keeps its own — hitting it twice would cancel out. -->
					<div
						v-if="canCompareVersions"
						class="note-version-timeline__diff-toggle"
						data-testid="kb-change-history-web-diff-toggle-box"
					>
						<Switcher
							:is-checked="highlightChanges"
							:options="diffSwitcherOptions"
							data-testid="kb-change-history-web-diff-switcher"
							@check="handleToggleDiff(true)"
							@uncheck="handleToggleDiff(false)"
						/>
						<TextXs
							v-if="comparePair === null"
							:id="diffLabelId"
							class="note-version-timeline__diff-label"
							data-testid="kb-change-history-web-diff-label"
							@click="handleToggleDiff(!highlightChanges)"
						>{{ messages.historyDiffSwitchLabel }}</TextXs>
						<!-- With a pair chosen the caption names the choice instead of the mode, and
						     gets a way to drop it. -->
						<!-- The caption is one phrase: the counter and the way out of the choice stand where
						     the language puts them, the way out inside the brackets with the choice it drops. -->
						<template v-else>
							<template v-for="(part, index) in diffPairParts" :key="index">
								<!-- Not the browser's own title: the counter says how many are chosen, and which
								     two it stands for has to answer the cursor at once, not a second later. -->
								<span
									v-if="part.kind === PairCaptionPart.Count"
									:id="diffPairPartId(part, index)"
									class="note-version-timeline__pair-counter"
									:data-ui-tooltip="comparePairHint"
								>
									<Counter
										:value="selectedVersions.length"
										:style="CounterStyle.FILLED"
										:size="CounterSize.SMALL"
										data-testid="kb-change-history-web-diff-pair-counter"
									/>
								</span>
								<button
									v-else-if="part.kind === PairCaptionPart.Reset"
									type="button"
									class="note-version-timeline__compare-reset"
									data-testid="kb-change-history-web-compare-reset-btn"
									:title="messages.historyCompareReset"
									:aria-label="messages.historyCompareReset"
									@click="resetSelection"
								>
									<BIcon
										:name="Outline.CROSS_M"
										class="note-version-timeline__compare-reset-glyph"
										data-testid="kb-change-history-web-compare-reset-glyph"
										aria-hidden="true"
									/>
								</button>
								<TextXs
									v-else
									:id="diffPairPartId(part, index)"
									class="note-version-timeline__diff-label"
									:data-testid="diffPairTextTestId(index)"
								>{{ part.text }}</TextXs>
							</template>
						</template>
					</div>
					<!-- The popup renders right after its trigger, so Tab walks into it and out of it
					     the way the browser wants — nothing routes focus by hand. -->
					<div ref="filterButton" class="note-version-timeline__filter-anchor">
						<!-- The component takes no aria attributes: whether the popup is open and which
						     element it is are put on its button by syncFilterTriggerAria. -->
						<UiButton
							ref="filterTrigger"
							:text="filterButtonText"
							:style="AirButtonStyle.OUTLINE"
							:size="ButtonSize.EXTRA_SMALL"
							:left-icon="Outline.FILTER"
							:dataset="{ testid: 'kb-change-history-web-event-filter-btn' }"
							dropdown
							@click="toggleFilterPopover"
						/>
						<EventFilterPopupComponent
							v-if="filterOpen"
							:id="filterPopoverId"
							ref="filterPopover"
							:options="filterTypeItems"
							:selected="selectedTypes"
							:messages="messages"
							@reset="resetFilter"
							@toggle="toggleType"
							@close="handleFilterPopupClose"
						/>
					</div>
				</div>
				<div class="note-version-timeline__divider" data-testid="kb-change-history-web-panel-divider"></div>
				<div ref="feedBody" class="note-version-timeline__body" @scroll="handleBodyScroll">
					<template v-if="listRendered">
						<!-- A push may land before the first page: the feed is not empty until that page says so. -->
						<div v-if="feedLoading && !feedInitialized" class="note-version-timeline__loading-more">
							<Loader :label="messages.loading" />
						</div>
						<div
							v-else-if="groups.length === 0 && feedLoadingMore"
							class="note-version-timeline__loading-more"
						>
							<Loader :label="messages.loading" />
						</div>
						<TimelineEmptyStateComponent
							v-else-if="groups.length === 0"
							:narrowed="isFilterNarrowed"
							:pending="isFilterNarrowed && hasMoreFeed"
							:messages="messages"
							@reset="resetFilter"
							@load-more="loadMoreFeed()"
						/>
						<div
							v-else
							class="note-version-timeline__list"
							data-testid="kb-change-history-web-version-list"
						>
							<VersionGroupComponent
								v-for="group in groups"
								:key="group.key"
								:group="group"
								:messages="messages"
								:preview-version-id="previewVersionId"
								:preview-row-key="previewRowKey"
								:compare-active="compareActive"
								:selected-versions="selectedVersions"
								@select="handleTileClick"
								@pick="handlePick"
								@avatar-click="handleAvatarClick"
								@toggle-run="toggleRun"
							/>
							<div v-if="feedLoadingMore" class="note-version-timeline__loading-more">
								<Loader :label="messages.loading" />
							</div>
						</div>
					</template>
				</div>
			</div>
		</aside>
	`,
};

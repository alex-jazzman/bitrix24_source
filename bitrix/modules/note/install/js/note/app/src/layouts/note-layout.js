import { markRaw } from 'ui.vue3';
import { RouterView } from 'ui.vue3.router';
import { Dom, Loc, Runtime, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { BIcon, Outline } from 'ui.icon-set.api.vue';

import { NoteEvent, NoteRailOwner, SidebarRootComponent } from 'note.sidebar';
import { AssetUrl } from 'note.ui.assets';
import { Loader } from 'note.ui.loader';
import { NoteShellFeatures, NoteShellHeader } from 'note.ui.mobile-bridge';
import { notifyError } from 'note.ui.notify';
import { resolveRailGeometry } from 'note.ui.rail-geometry';

import { ShellHeaderRow } from './shell-header-row';
import { cancelSearchScreen } from '../pages/search-screen-page';
import { resolvePageBack } from '../app/reading-back';
import { PUBLIC_MODE_INJECT_KEY } from '../public/public-mode';
import {
	ROUTE_NAME_ARCHIVE,
	ROUTE_NAME_DOCUMENT,
	ROUTE_NAME_RECYCLE_BIN,
	ROUTE_NAME_SEARCH,
	ROUTE_NAME_SHARED,
	ROUTE_NAME_TREE,
	ROUTE_NAME_WORKSPACE,
} from '../router/route-names';
import type { HeaderCollapseInput, HeaderCollapseState } from '../type';

// Movement that hides the header, and movement that brings it back. The two are deliberately
// asymmetric: a flick on a touch screen ends in a momentum tail that reverses by a few dozen
// pixels, and with an equal threshold in both directions every such tail flipped the header back.
const HEADER_COLLAPSE_DELTA = 24;
const HEADER_EXPAND_DELTA = 72;
// Within this distance from the top the header always stands - the reader is at the head of the page.
const HEADER_TOP_GUARD = 48;
// Hiding the header buys screen space; on a page with almost nothing to scroll it buys nothing and
// the whole travel fits inside a single rubber-band stretch.
const HEADER_MIN_SCROLLABLE = 240;
// On the root, like `note-mobile`: the page header is a fixed box outside the layout.
const TREE_SCREEN_CLASS = 'note-tree-screen';
// Pages whose title and buttons stand in the header of the shell once the shell confirms it draws one.
const LIST_ROUTE_NAMES = new Set([
	ROUTE_NAME_SEARCH,
	ROUTE_NAME_ARCHIVE,
	ROUTE_NAME_RECYCLE_BIN,
	ROUTE_NAME_SHARED,
	ROUTE_NAME_WORKSPACE,
]);

export const NoteLayout = {
	name: 'NoteLayout',
	components: {
		BIcon,
		RouterView,
		Loader,
		SidebarRootComponent,
		ShellHeaderRow,
	},
	props: {
		state: { type: Object, required: true },
		actions: { type: Object, required: true },
		store: { type: Object, required: true },
		messages: { type: Object, required: true },
		routeDocumentContext: { type: Object, required: true },
		documentActions: { type: Object, required: true },
		themeActions: { type: Object, default: null },
		documentWidthActions: { type: Object, default: null },
	},
	inject: {
		// DTO-01, provided by the app shell. Defaults keep the header renderable in isolation.
		aiChatEnabled: { default: false },
		aiChatName: { default: '' },
		isPublicMode: { from: PUBLIC_MODE_INJECT_KEY, default: false },
	},
	provide()
	{
		return {
			noteRouteDocumentContext: this.routeDocumentContext,
			noteDocumentActions: this.documentActions,
			noteSidebarActions: this.actions,
			noteSidebarState: this.state,
			noteSidebarStore: this.store,
			// Personal "documents at full width" preference: state plus toggle, injected by whichever
			// menu owns the switch instead of threaded as a prop through the levels in between.
			noteDocumentWidthActions: this.documentWidthActions,
		};
	},
	data()
	{
		return {
			brandMeasureRaf: 0,
			viewportMeasureRaf: 0,
			brandWidth: 0,
			onWindowResize: null,
			headerCompact: false,
			scrollAnchorY: 0,
			scrollRaf: 0,
			onWindowScroll: null,
			onVisualViewportChange: null,
			// Panel component, resolved after the lazy load of note.ai-chat. Null until the
			// first intent to open, which is what keeps the extension (and the whole widget stack)
			// off an untouched page.
			aiChatPanelComponent: null,
			// The wrapper is mounted — the shell drops its own placeholder indicator.
			aiChatMounted: false,
			// Last owner seen on EVENT-02, including our own emissions.
			aiChatRailOwner: null,
			// Mode and applied width as reported by the panel. Until it exists the shell
			// answers the same question itself (`railGeometry`), because the rail has to be reserved in
			// flow from the first frame of opening, long before the panel extension is loaded.
			aiChatGeometry: null,
			// Chat the last open request asked for (`chat<id>`); empty for the header button, which
			// lets the panel order a fresh copilot chat as before.
			aiChatDialogId: '',
			// Live input of that own computation. clientWidth, not innerWidth: the latter
			// counts the scrollbar and would move the overlay threshold by its width.
			viewportWidth: document.documentElement.clientWidth,
			onAiChatToggleRequested: null,
			onRailOccupancyChanged: null,
			shellRowVisible: NoteShellHeader.isRowVisible(),
			shellFeatures: NoteShellFeatures.get(),
		};
	},
	watch: {
		// The assistant open beside an article goes away when a template takes its place.
		isTemplateOpen(isTemplate)
		{
			if (isTemplate && this.aiChatOpen)
			{
				this.collapseAiChat(true);
			}
		},
		$route()
		{
			this.headerCompact = false;
			this.scrollAnchorY = this.readPageScroll().top;
		},
		// The visual viewport is followed by the box that stands at the top: the header of the page, or the
		// row of the article's header that replaces it.
		isReadingScreen(): void
		{
			if (this.onVisualViewportChange)
			{
				this.followVisualViewport();
			}
		},
		isTreeScreen: {
			immediate: true,
			handler(isTreeScreen: boolean)
			{
				document.documentElement.classList.toggle(TREE_SCREEN_CLASS, isTreeScreen);
			},
		},
		'state.isMobile': {
			immediate: false,
			handler(isMobile)
			{
				if (isMobile)
				{
					this.attachScrollTracker();
				}
				else
				{
					this.detachScrollTracker();
					this.headerCompact = false;
				}
			},
		},
	},
	// Before mounted on purpose: Vue mounts the children first, and the toolbar of the editor follows the visual
	// viewport by the header that this tracker moves. Listening first, the header is in place by the time the
	// toolbar measures it within the same event.
	created()
	{
		// The row shows by the header set and by what the shell confirmed, as the row itself decides.
		this.unsubscribeShellRow = [
			NoteShellHeader.subscribe(() => this.refreshShellRowVisible()),
			NoteShellFeatures.subscribe(() => {
				this.shellFeatures = NoteShellFeatures.get();
				this.refreshShellRowVisible();
			}),
		];
		if (this.state.isMobile)
		{
			this.attachScrollTracker();
		}
	},
	mounted()
	{
		this.measureBrandMinWidth();
		// Re-measure after web fonts load: glyph metrics can change.
		if (document.fonts && typeof document.fonts.ready?.then === 'function')
		{
			document.fonts.ready.then(() => this.scheduleBrandMeasure()).catch(() => {});
		}
		// Catch zoom (browsers fire window resize on zoom).
		this.onWindowResize = () => {
			this.scheduleBrandMeasure();
			this.scheduleViewportMeasure();
		};
		window.addEventListener('resize', this.onWindowResize);

		if (this.state.isMobile)
		{
			this.attachScrollTracker();
			this.followVisualViewport();
		}

		// Once per page load, matching the BI dashboard. The header is never remounted on route
		// changes, so mounted() firing once is the whole guard — nothing is persisted.
		this.playAiChatIntroGlow();

		this.onAiChatToggleRequested = (event) => this.handleAiChatToggleRequested(event);
		this.onRailOccupancyChanged = (event) => this.handleRailOccupancyChanged(event);
		EventEmitter.subscribe(NoteEvent.AI_CHAT_TOGGLE_REQUESTED, this.onAiChatToggleRequested);
		EventEmitter.subscribe(NoteEvent.RAIL_OCCUPANCY_CHANGED, this.onRailOccupancyChanged);
	},
	beforeUnmount()
	{
		if (this.onWindowResize)
		{
			window.removeEventListener('resize', this.onWindowResize);
			this.onWindowResize = null;
		}
		this.detachScrollTracker();
		this.unsubscribeShellRow?.forEach((unsubscribe) => unsubscribe());
		this.unsubscribeShellRow = null;
		document.documentElement.classList.remove(TREE_SCREEN_CLASS);
		if (this.brandMeasureRaf !== 0)
		{
			cancelAnimationFrame(this.brandMeasureRaf);
			this.brandMeasureRaf = 0;
		}
		if (this.viewportMeasureRaf !== 0)
		{
			cancelAnimationFrame(this.viewportMeasureRaf);
			this.viewportMeasureRaf = 0;
		}
		if (this.onAiChatToggleRequested)
		{
			EventEmitter.unsubscribe(NoteEvent.AI_CHAT_TOGGLE_REQUESTED, this.onAiChatToggleRequested);
			this.onAiChatToggleRequested = null;
		}
		if (this.onRailOccupancyChanged)
		{
			EventEmitter.unsubscribe(NoteEvent.RAIL_OCCUPANCY_CHANGED, this.onRailOccupancyChanged);
			this.onRailOccupancyChanged = null;
		}
	},
	computed: {
		// On the phone the tree is a screen of its own. Away from it the panel stays mounted - the
		// branches and the scroll survive a trip to an article - and is only taken out of reach.
		isTreeScreen(): boolean
		{
			return this.state.isMobile === true && this.$route?.name === ROUTE_NAME_TREE;
		},
		// On the phone the article has no page header: its buttons stand in the header of the shell, or in
		// the row in a browser. The slot stays in the DOM for the list pages teleporting into it.
		isReadingScreen(): boolean
		{
			return this.state.isMobile === true && this.$route?.name === ROUTE_NAME_DOCUMENT;
		},
		// A list page inside the app has its title and buttons in the header of the shell, so the page header would
		// be a second bar under it. Hidden while the shell has not answered yet, back once an older one stays silent.
		isShellListScreen(): boolean
		{
			return this.state.isMobile === true
				&& LIST_ROUTE_NAMES.has(this.$route?.name)
				&& (!this.shellFeatures.settled || this.shellFeatures.header);
		},
		// On the phone the panel is a screen of its own, so every other page of the browser needs its own way
		// back to it - the article has one in the row, the tree is the panel itself.
		hasPageBack(): boolean
		{
			return this.state.isMobile === true && !this.isTreeScreen && !this.isReadingScreen;
		},
		pageBackIcon(): string
		{
			return Outline.CHEVRON_LEFT_L;
		},
		pageBackLabel(): string
		{
			return String(Loc.getMessage('NOTE_APP_SHELL_HEADER_ARIA_BACK') ?? '');
		},
		hasShellRow(): boolean
		{
			return this.state.isMobile === true && this.shellRowVisible;
		},
		sidebarInert(): boolean
		{
			return this.state.isMobile === true && !this.isTreeScreen;
		},
		// The bare tree covers the content area: nothing under it is to be reached by a key either.
		contentInert(): boolean
		{
			return this.isTreeScreen;
		},
		// WCAG 2.4.1. Every page of the module puts the knowledge base panel between the top of the
		// document and the text, so the first stop of the walk is a way past it.
		skipLinkLabel(): string
		{
			return String(Loc.getMessage('NOTE_APP_PUBLIC_SKIP_TO_CONTENT') ?? '');
		},
		// The short version of the logo is the first letter of the wordmark with the 24 and the clock -
		// "Б24" here, "B24" wherever the wordmark is written in Latin. Taken from the wordmark itself, so
		// the letter follows the language rather than being spelled out a second time.
		brandShortLetter(): string
		{
			return Type.isStringFilled(this.messages.brandName) ? this.messages.brandName.slice(0, 1) : '';
		},
		aiChatVisible()
		{
			// No panel on mobile, so a button there would lead nowhere; a template is not talked about
			// with the assistant (AC-028).
			return this.aiChatEnabled === true && this.state.isMobile !== true && !this.isTemplateOpen;
		},
		isTemplateOpen(): boolean
		{
			return this.routeDocumentContext?.document?.isTemplate === true;
		},
		aiChatLabel()
		{
			return String(Loc.getMessage('NOTE_APP_AI_CHAT_OPEN') ?? '')
				.replace('#COPILOT_NAME#', String(this.aiChatName ?? ''));
		},
		aiChatOpen()
		{
			return this.state.aiChatOpen === true;
		},
		// Placeholder indicator: open, but the wrapper has not landed yet. It belongs to the shell
		// because the first frame of opening happens before the panel extension even exists.
		aiChatPending()
		{
			return this.aiChatOpen && !this.aiChatMounted;
		},
		/**
		 * Width the current rail resident takes up **in flow** - what a neighbour has to
		 * step around, not the panel's width as such.
		 *
		 * `null` on purpose when the rail belongs to someone else: consumers read the variable with the
		 * timeline's width as a fallback, so leaving it unset is how a timeline or hotkeys panel is described,
		 * without this shell keeping a third copy of that number. An overlay chat is `0` — it is out
		 * of flow, and the floating button on layer 90 is under the panel on layer 140 anyway.
		 */
		railWidth()
		{
			if (this.aiChatRailOwner !== NoteRailOwner.AI_CHAT)
			{
				return null;
			}

			return this.railGeometry.mode === 'inline' ? `${this.railGeometry.width}px` : '0px';
		},
		/**
		 * The rail width is being dragged right now. Published next to the width itself,
		 * because a neighbour that animates towards `--note-rail-width` — the right thing while the
		 * panel slides open — visibly lags behind the pointer during a gesture.
		 */
		railResizing()
		{
			return this.aiChatRailOwner === NoteRailOwner.AI_CHAT && this.aiChatGeometry?.dragging === true;
		},
		/**
		 * Effective geometry of the rail: the panel's answer when there is one, the shell's
		 * own otherwise. Same function and same inputs on both sides, so the handover from the
		 * placeholder to the panel does not change the width.
		 */
		railGeometry()
		{
			return this.aiChatGeometry ?? resolveRailGeometry({
				viewportWidth: this.viewportWidth,
				sidebarWidth: this.state.sidebarEffectiveWidth,
			});
		},
		// The width the placeholder reserves — the clamped one, so the panel takes over exactly the
		// same number and the handover is invisible.
		aiChatPendingStyle()
		{
			return { '--note-ai-chat-width': `${this.railGeometry.width}px` };
		},
	},
	methods: {
		goPageBack(): void
		{
			if (this.$route?.name === ROUTE_NAME_SEARCH)
			{
				cancelSearchScreen(this.$router);

				return;
			}

			const back = resolvePageBack({ historyState: window.history.state });
			if (back.kind === 'back')
			{
				this.$router.back();
			}
			else if (back.kind === 'push')
			{
				this.$router.push(back.to);
			}
		},
		handleBrandClick()
		{
			window.open('/', '_blank', 'noopener');
		},
		// The button never touches the panel state itself: a single public entry point
		// keeps every consumer (button, hotkey, rail neighbour) on the same path.
		requestAiChatToggle()
		{
			EventEmitter.emit(NoteEvent.AI_CHAT_TOGGLE_REQUESTED, new BaseEvent({ data: {} }));
		},
		playAiChatIntroGlow()
		{
			const wrapper = this.$refs.aiChatAvatar;
			if (!this.aiChatVisible || !wrapper)
			{
				return;
			}

			const glow = Dom.create('img', {
				attrs: {
					className: 'aiassistant-marta__glow-svg',
					src: AssetUrl.aiChatGlow,
					alt: '',
					role: 'presentation',
					'aria-hidden': 'true',
				},
			});

			// Removed on animationend rather than left in the DOM: the layer is decorative and its
			// 9s animation is `forwards`, so it would otherwise sit above the icon forever.
			glow.addEventListener('animationend', () => Dom.remove(glow), { once: true });
			Dom.prepend(glow, wrapper);
		},
		// EVENT-01 listener. The shell owns isOpen, the indicator and the rail signal;
		// idempotent in both directions, because "close the closed" really does arrive — the panel
		// itself asks to close through this same public entry point.
		async handleAiChatToggleRequested(event)
		{
			const data = event?.getData() ?? {};
			const desired = data.desired ?? null;
			const dialogId = Type.isStringFilled(data.dialogId) ? data.dialogId : '';
			// A request for a particular chat is never a toggle: it means "show me that chat".
			const wantsClose = desired === 'close' || (desired === null && this.aiChatOpen && dialogId === '');

			if (wantsClose)
			{
				if (this.aiChatOpen)
				{
					this.collapseAiChat(true);
				}

				return;
			}

			// aiChatVisible, not aiChatEnabled: on mobile the panel must not rise at all, and the rail
			// there is a full-screen overlay owned by the timeline.
			if (!this.aiChatVisible)
			{
				return;
			}

			if (this.aiChatOpen)
			{
				await this.showAiChatDialog(dialogId);

				return;
			}

			this.aiChatDialogId = dialogId;
			this.emitRailOccupancy(NoteRailOwner.AI_CHAT);
			this.actions.setAiChatOpen(true);

			try
			{
				if (this.aiChatPanelComponent === null)
				{
					const exports = await Runtime.loadExtension('note.ai-chat');
					// markRaw: a component definition is a plain options object, and letting Vue make it
					// reactive would proxy it and track its keys on every `<component :is>` render.
					const component = exports?.NoteAiChatPanelComponent ?? null;
					this.aiChatPanelComponent = component ? markRaw(component) : null;
					if (!this.aiChatPanelComponent)
					{
						throw new Error('note.app: note.ai-chat exposes no panel component');
					}
					await this.$nextTick();
				}

				// The panel swallows its own failures — it notifies and asks to close itself.
				await this.$refs.aiChatPanel?.ensureMounted(this.aiChatDialogId);
			}
			catch (error)
			{
				this.notifyAiChatFailure();
				this.collapseAiChat(true);
				console.error('note.app: ai chat panel extension failed to load', error);
			}
		},
		// The panel is already open: only a request for a particular chat changes anything.
		async showAiChatDialog(dialogId)
		{
			if (dialogId === '')
			{
				return;
			}

			// Kept even while the panel extension is still loading: the open in flight reads the field
			// after its awaits and mounts on the latest request.
			this.aiChatDialogId = dialogId;
			await this.$refs.aiChatPanel?.ensureMounted(dialogId);
		},
		collapseAiChat(announce)
		{
			this.actions.setAiChatOpen(false);
			// The owner check matters: a rail neighbour may already have taken over, and announcing
			// a free rail here would overwrite the occupancy that is actually current.
			if (announce && this.aiChatRailOwner === NoteRailOwner.AI_CHAT)
			{
				this.emitRailOccupancy(null);
			}
		},
		handleRailOccupancyChanged(event)
		{
			const owner = event?.getData()?.owner ?? null;
			this.aiChatRailOwner = owner;
			if (owner !== null && owner !== NoteRailOwner.AI_CHAT && this.aiChatOpen)
			{
				// Someone else took the rail — yield silently: they have already announced
				// themselves, so a second announcement from us would clobber it.
				this.collapseAiChat(false);
			}
		},
		emitRailOccupancy(owner)
		{
			EventEmitter.emit(NoteEvent.RAIL_OCCUPANCY_CHANGED, new BaseEvent({ data: { owner } }));
		},
		notifyAiChatFailure()
		{
			const content = String(Loc.getMessage('NOTE_APP_AI_CHAT_MOUNT_ERROR') ?? '')
				.replace('#COPILOT_NAME#', String(this.aiChatName ?? ''))
				.trim();
			if (!content)
			{
				return;
			}

			notifyError({ content, position: 'top-right', autoHideDelay: 4000 });
		},
		// Moving the focus by hand keeps the router hash untouched: a href jump would be a navigation.
		skipToContent()
		{
			document.getElementById('note-public-content')?.focus();
		},
		scheduleBrandMeasure()
		{
			if (this.brandMeasureRaf !== 0)
			{
				return;
			}
			this.brandMeasureRaf = requestAnimationFrame(() => {
				this.brandMeasureRaf = 0;
				this.measureBrandMinWidth();
			});
		},
		// Coalesced like the brand measurement next to it: a resize arrives as a burst, and reading
		// clientWidth per event would put several layout reads and reactive writes in one frame.
		scheduleViewportMeasure()
		{
			if (this.viewportMeasureRaf !== 0)
			{
				return;
			}
			this.viewportMeasureRaf = requestAnimationFrame(() => {
				this.viewportMeasureRaf = 0;
				this.viewportWidth = document.documentElement.clientWidth;
			});
		},
		attachScrollTracker()
		{
			if (this.onWindowScroll)
			{
				return;
			}
			this.scrollAnchorY = this.readPageScroll().top;
			this.onWindowScroll = this.handleWindowScroll.bind(this);
			// Captured: inside the app the page scrolls in `.content`, and the scroll of an element does not
			// bubble up to the window.
			document.addEventListener('scroll', this.onWindowScroll, { passive: true, capture: true });
			if (window.visualViewport)
			{
				this.onVisualViewportChange = () => this.followVisualViewport();
				window.visualViewport.addEventListener('scroll', this.onVisualViewportChange, { passive: true });
				window.visualViewport.addEventListener('resize', this.onVisualViewportChange, { passive: true });
				this.followVisualViewport();
			}
		},
		detachScrollTracker()
		{
			if (this.onWindowScroll)
			{
				document.removeEventListener('scroll', this.onWindowScroll, { capture: true });
				this.onWindowScroll = null;
			}
			if (this.onVisualViewportChange)
			{
				window.visualViewport?.removeEventListener('scroll', this.onVisualViewportChange);
				window.visualViewport?.removeEventListener('resize', this.onVisualViewportChange);
				this.onVisualViewportChange = null;
				[this.$refs.pageHeader, this.$refs.shellRow].forEach((box) => {
					if (box instanceof HTMLElement)
					{
						Dom.style(box, 'top', '');
					}
				});
			}
			if (this.scrollRaf !== 0)
			{
				cancelAnimationFrame(this.scrollRaf);
				this.scrollRaf = 0;
			}
		},
		// With the on-screen keyboard up, iOS scrolls what is seen inside the page rather than the page itself:
		// the visual viewport moves down the layout one, and whatever is fixed stays pinned to the layout
		// viewport - the header left the screen with the first lines scrolled. Android shrinks the layout
		// viewport for the keyboard instead, and its offset stays at zero. Written straight away, not on the
		// next frame: the toolbar of the editor measures the header within the same event to stand under it.
		followVisualViewport()
		{
			const header = this.isReadingScreen ? this.$refs.shellRow : this.$refs.pageHeader;
			const other = this.isReadingScreen ? this.$refs.pageHeader : this.$refs.shellRow;
			if (other instanceof HTMLElement)
			{
				Dom.style(other, 'top', '');
			}

			if (!(header instanceof HTMLElement))
			{
				return;
			}

			const visualViewport = window.visualViewport;
			const offset = this.resolveVisualViewportTop({
				offsetTop: visualViewport?.offsetTop ?? 0,
				height: visualViewport?.height ?? document.documentElement.clientHeight,
				layoutHeight: document.documentElement.clientHeight,
			});
			header.style.top = offset > 0 ? `${offset}px` : '';
		},
		resolveVisualViewportTop(input: { offsetTop: number, height: number, layoutHeight: number }): number
		{
			const maxOffset = Math.max(0, Math.round(input.layoutHeight - input.height));
			const offset = Math.max(0, Math.round(input.offsetTop));

			return Math.min(offset, maxOffset);
		},
		refreshShellRowVisible(): void
		{
			this.shellRowVisible = NoteShellHeader.isRowVisible();
		},
		handleWindowScroll(event: Event)
		{
			// The article has no page header to fold away, nor does a list page in the header of the shell.
			if (this.isReadingScreen || this.isShellListScreen)
			{
				return;
			}

			if (this.scrollRaf !== 0 || (event.target !== document && event.target !== this.getPageScroller()))
			{
				return;
			}

			this.scrollRaf = requestAnimationFrame(() => {
				this.scrollRaf = 0;

				const scroll = this.readPageScroll();
				const next = this.resolveHeaderCompact({
					scrollY: scroll.top,
					maxScroll: scroll.max,
					anchorY: this.scrollAnchorY,
					compact: this.headerCompact,
				});

				this.scrollAnchorY = next.anchorY;
				if (this.headerCompact !== next.compact)
				{
					this.headerCompact = next.compact;
				}
			});
		},
		// The window scrolls in a browser, `.content` does inside the app - see `note-mobile-shell` in mobile.css.
		getPageScroller(): HTMLElement | null
		{
			if (!document.documentElement.classList.contains('note-mobile-shell'))
			{
				return null;
			}

			const content = document.querySelector('.note-page .main-layout > .content');

			return content instanceof HTMLElement ? content : null;
		},
		readPageScroll(): { top: number, max: number }
		{
			const scroller = this.getPageScroller();
			if (scroller)
			{
				return { top: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight };
			}

			return {
				top: window.scrollY || document.documentElement.scrollTop || 0,
				max: document.documentElement.scrollHeight - window.innerHeight,
			};
		},
		resolveHeaderCompact(input: HeaderCollapseInput): HeaderCollapseState
		{
			// A stretched rubber band reports a position outside the document, and the snap back from
			// there reads as a scroll in the opposite direction - which is how merely reaching the end of
			// the page used to bring the header back.
			const maxScroll = Math.max(input.maxScroll, 0);
			const y = Math.min(Math.max(input.scrollY, 0), maxScroll);

			if (maxScroll < HEADER_MIN_SCROLLABLE || y <= HEADER_TOP_GUARD)
			{
				return { compact: false, anchorY: y };
			}

			const delta = y - input.anchorY;
			if (!input.compact && delta >= HEADER_COLLAPSE_DELTA)
			{
				return { compact: true, anchorY: y };
			}

			if (input.compact && delta <= -HEADER_EXPAND_DELTA)
			{
				return { compact: false, anchorY: y };
			}

			// While the reader holds a direction the anchor travels with them, so the thresholds measure
			// the last turn rather than the distance from wherever the last flip happened.
			const holdsDirection = (delta > 0 && input.compact) || (delta < 0 && !input.compact);

			return {
				compact: input.compact,
				anchorY: holdsDirection ? y : input.anchorY,
			};
		},
		measureBrandMinWidth()
		{
			const brand = this.$refs.brand;
			if (!brand || !Type.isFunction(this.actions.setSidebarMinWidth))
			{
				return;
			}

			const previousWidth = brand.style.width;
			try
			{
				brand.style.width = 'max-content';
				const intrinsicWidth = Math.ceil(brand.getBoundingClientRect().width);
				// Account for the -1px divider compensation in CSS.
				this.actions.setSidebarMinWidth(intrinsicWidth + 1);
				// Collapsed brand shrinks to exactly the logo width (px, so it animates).
				this.brandWidth = intrinsicWidth;
			}
			finally
			{
				brand.style.width = previousWidth;
			}
		},
	},
	template: `
		<div
				class="note-page"
				data-testid="note-page-root"
				:class="{ 'is-rail-resizing': railResizing }"
				:style="{ '--note-brand-width': brandWidth ? \`\${brandWidth}px\` : null, '--note-rail-width': railWidth }"
			>
			<a
				class="note-page-skip-link"
				href="#note-public-content"
				data-testid="note-public-skip-link"
				@click.prevent="skipToContent"
			>{{ skipLinkLabel }}</a>
			<!-- Everything the rail squeezes: the header shrinks with the working area rather than
			     running above the panel, so the chat column reads as full window height. -->
			<div class="note-page-main">
				<header
					v-show="!isReadingScreen && !isShellListScreen"
					ref="pageHeader"
					class="note-page-header"
					:class="{ 'is-compact': state.isMobile && headerCompact }"
				>
					<button
						ref="brand"
						type="button"
						class="note-page-brand"
						data-testid="note-page-brand"
						:class="{ 'is-collapsed': state.sidebarCollapsed }"
						:style="{ '--note-sidebar-width': \`\${state.sidebarWidth}px\` }"
						:aria-label="\`\${messages.brandName}\${messages.brandSuffix} \${messages.knowledgeBase}\`"
						@click="handleBrandClick"
					>
						<span class="note-page-brand-logo">
							<span class="note-page-brand-logo-text">{{ messages.brandName }}</span>
							<!-- The collapsed panel is the one case that gets the short version of the logo, and the
							     short version is a logo of its own: the first letter, the 24 and the clock. The
							     wordmark alone dropped left "24" with a clock, which is no logo at all. -->
							<span class="note-page-brand-logo-short">{{ brandShortLetter }}</span>
							<span class="note-page-brand-logo-number">{{ messages.brandSuffix }}</span>
							<span class="note-page-brand-logo-clock" aria-hidden="true"></span>
						</span>
						<span class="note-page-brand-subtitle">{{ messages.knowledgeBase }}</span>
					</button>
					<button
						v-if="hasPageBack"
						type="button"
						class="note-page-back"
						data-testid="note-page-back"
						:aria-label="pageBackLabel"
						@click="goPageBack"
					>
						<BIcon :name="pageBackIcon" :size="24" />
					</button>
					<div
						id="note-page-header-slot"
						class="note-page-header-slot"
					></div>
					<button
						v-if="aiChatVisible"
						type="button"
						class="note-page-ai-chat-button"
						:title="aiChatLabel"
						:aria-label="aiChatLabel"
						:aria-pressed="aiChatOpen ? 'true' : 'false'"
						:aria-busy="aiChatPending ? 'true' : 'false'"
						data-testid="note-ai-chat-toggle"
						@click="requestAiChatToggle"
					>
						<span ref="aiChatAvatar" class="aiassistant-marta__avatar-wrapper --bitrixgpt" aria-hidden="true">
							<span class="aiassistant-marta__avatar"></span>
						</span>
					</button>
				</header>
				<div
					v-if="state.isMobile"
					ref="shellRow"
					class="note-shell-header-row-wrap"
					:class="{ 'is-reading-screen': isReadingScreen }"
				>
					<ShellHeaderRow />
				</div>
				<div
					class="main-layout"
					:class="{
						'is-tree-screen': isTreeScreen,
						'is-reading-screen': isReadingScreen,
						'is-shell-list-screen': isShellListScreen,
						'has-shell-row': hasShellRow,
					}"
				>
					<SidebarRootComponent
						:state="state"
						:actions="actions"
						:messages="messages"
						:theme-actions="themeActions"
						:inert="sidebarInert"
					/>
					<main
						class="content"
						data-testid="note-page-content"
						id="note-public-content"
						tabindex="-1"
						:inert="contentInert"
					>
						<RouterView />
					</main>
					<!-- Right rail slot: the document history timeline teleports here so it sits as a
					     true sibling of \`.content\` (like \`.sidebar\` on the left), not inside the
					     scrolling content. \`display: contents\` keeps the teleported panel itself the
					     flex child. -->
					<div
						id="note-page-history-slot"
						class="note-page-history-slot"
					></div>
				</div>
			</div>
			<!-- Rail placeholder: visible from the very first frame of opening, i.e. before the panel
			     extension is even loaded, and dropped on the panel's \`mounted\` signal so the
			     wrapper's own loader is the only one the user sees at the end. -->
			<!-- No context class of its own: the placeholder renders inside \`.note-page\` and inherits
			     the page's, so it is light or dark together with the knowledge base. -->
			<div
				v-if="aiChatPending"
				class="note-page-ai-chat-pending"
				:class="{ 'is-overlay': railGeometry.mode === 'overlay' }"
				:style="aiChatPendingStyle"
			>
				<Loader />
			</div>
			<component
				v-if="aiChatPanelComponent"
				:is="aiChatPanelComponent"
				ref="aiChatPanel"
				:open="aiChatOpen"
				:sidebar-width="state.sidebarEffectiveWidth"
				:product-name="aiChatName"
				:dialog-id="aiChatDialogId"
				@mounted="aiChatMounted = true"
				@geometry="aiChatGeometry = $event"
			/>
		</div>
	`,
};

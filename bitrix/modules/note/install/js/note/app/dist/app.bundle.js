/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, ui_designTokens_air, ui_iconSet_main, main_core, main_core_events, ui_vue3, note_sidebar, note_recyclebin, note_client, note_ui_themeContext, note_ui_mobileBridge, note_analytics, note_searchWindow, note_editor, note_ui_notify, ui_notification, ui_buttons, ui_system_dialog, ui_vue3_router, ui_iconSet_api_vue, note_ui_assets, note_ui_loader, note_ui_railGeometry, ui_iconSet_outline, ui_vue3_components_button, note_workspace, ui_system_typography_vue, ui_system_illustration_vue, note_shared, note_archive, ui_a11y, ui_system_input, pull_client) {
	'use strict';

	// Web pictures of the meaning names of NOTE_ICON_NAMES; the shell maps the same names to its own.
	const WEB_ICONS = Object.freeze({
		more: ui_iconSet_api_vue.Outline.MORE_L,
		toc: ui_iconSet_api_vue.Outline.BULLETED_LIST,
		edit: ui_iconSet_api_vue.Outline.EDIT_L,
		done: ui_iconSet_api_vue.Outline.CHECK_L,
		restore: ui_iconSet_api_vue.Outline.UNDO,
		back: ui_iconSet_api_vue.Outline.CHEVRON_LEFT_L,
		'create-nested': ui_iconSet_api_vue.Outline.CIRCLE_PLUS,
		favorite: ui_iconSet_api_vue.Outline.FAVORITE,
		'favorite-off': ui_iconSet_api_vue.Outline.NON_FAVORITE,
		rename: ui_iconSet_api_vue.Outline.EDIT_L,
		'copy-link': ui_iconSet_api_vue.Outline.COPY_LINK,
		export: ui_iconSet_api_vue.Outline.DOWNLOAD,
		upload: ui_iconSet_api_vue.Outline.UPLOAD,
		copy: ui_iconSet_api_vue.Outline.COPY,
		duplicate: ui_iconSet_api_vue.Outline.DUPLICATE,
		move: ui_iconSet_api_vue.Outline.MOVE_TO,
		template: ui_iconSet_api_vue.Outline.SAVE_TEMPLATE,
		access: ui_iconSet_api_vue.Outline.SETTINGS,
		archive: ui_iconSet_api_vue.Outline.BOX_WITH_LID,
		delete: ui_iconSet_api_vue.Outline.TRASHCAN,
		history: ui_iconSet_api_vue.Outline.CLOCK_BACK,
		icon: ui_iconSet_api_vue.Outline.SMILE,
		track: ui_iconSet_api_vue.Outline.NOTIFICATION,
		'track-off': ui_iconSet_api_vue.Outline.NOTIFICATION_OFF,
		create: ui_iconSet_api_vue.Outline.PLUS_L,
		document: ui_iconSet_api_vue.Outline.FILE,
		collection: ui_iconSet_api_vue.Outline.LIBRARY_BASE,
		undo: ui_iconSet_api_vue.Outline.UNDO,
		redo: ui_iconSet_api_vue.Outline.REDO,
		sort: ui_iconSet_api_vue.Outline.A_LETTER_SORT_DOWN,
		text: ui_iconSet_api_vue.Outline.TEXT,
		person: ui_iconSet_api_vue.Outline.PERSON,
		// The sheets of the shell use these, the header does not yet; the pictures are those of the shell.
		replace: ui_iconSet_api_vue.Outline.REFRESH,
		device: ui_iconSet_api_vue.Outline.MOBILE,
		disk: ui_iconSet_api_vue.Outline.CLOUD
	});
	function toWebIcon(name) {
		return Object.prototype.hasOwnProperty.call(WEB_ICONS, name) ? WEB_ICONS[name] : null;
	}

	const ROW_TEMPLATE = `
	<div
		v-if="visible"
		class="note-shell-header-row"
		data-testid="note-shell-header-row"
	>
		<button
			v-if="header.back"
			type="button"
			class="note-shell-header-row__control"
			data-testid="note-shell-header-back"
			:aria-label="backLabel"
			@click="pressBack"
		>
			<BIcon :name="backIcon" :size="24" />
		</button>
		<span class="note-shell-header-row__title">{{ header.title }}</span>
		<div class="note-shell-header-row__buttons">
			<button
				v-for="button in buttons"
				:key="button.id"
				type="button"
				class="note-shell-header-row__control"
				:class="{ '--text': !button.webIcon, '--accent': button.accent, '--group-end': button.id === 'redo' }"
				:data-testid="'note-shell-header-button-' + button.id"
				:aria-label="button.label"
				:aria-pressed="button.pressed"
				:aria-disabled="button.disabled ? 'true' : null"
				:disabled="button.disabled"
				@click="press(button.id, $event)"
			>
				<BIcon v-if="button.webIcon" :name="button.webIcon" :size="24" />
				<template v-else>{{ button.label }}</template>
			</button>
		</div>
	</div>
`;

	/**
	 * The header of the page drawn by the page itself: in the browser and in a shell that did not confirm
	 * its native header. The sources are passed in so that the row can be tried without the bridge.
	 */
	function createShellHeaderRow(sources) {
		return {
			name: 'ShellHeaderRow',
			components: {
				BIcon: ui_iconSet_api_vue.BIcon
			},
			data() {
				return {
					header: ui_vue3.markRaw(sources.header.get()),
					visible: sources.header.isRowVisible()
				};
			},
			computed: {
				backIcon() {
					return ui_iconSet_api_vue.Outline.CHEVRON_LEFT_L;
				},
				backLabel() {
					return String(main_core.Loc.getMessage('NOTE_APP_SHELL_HEADER_ARIA_BACK') ?? '');
				},
				buttons() {
					return this.header.buttons.map(button => {
						const webIcon = toWebIcon(button.icon);
						return {
							id: button.id,
							label: String(button.label ?? ''),
							webIcon,
							// A word ("Done") is an action, not a toggle: when active it only takes the accent color.
							pressed: webIcon && main_core.Type.isBoolean(button.active) ? String(button.active) : null,
							accent: !webIcon && button.active === true,
							disabled: button.disabled === true
						};
					});
				}
			},
			created() {
				this.unsubscribers = [sources.header.subscribe(() => this.refresh()), sources.features.subscribe(() => this.refresh())];
			},
			beforeUnmount() {
				this.unsubscribers.forEach(unsubscribe => unsubscribe());
				this.unsubscribers = [];
			},
			methods: {
				refresh() {
					this.header = ui_vue3.markRaw(sources.header.get());
					this.visible = sources.header.isRowVisible();
				},
				pressBack() {
					this.header.back?.();
				},
				press(id, event) {
					const button = this.header.buttons.find(item => item.id === id);
					if (!button || button.disabled === true || !main_core.Type.isFunction(button.onPress)) {
						return;
					}
					button.onPress({
						target: event.currentTarget
					});
				}
			},
			template: ROW_TEMPLATE
		};
	}
	const ShellHeaderRow = createShellHeaderRow({
		header: note_ui_mobileBridge.NoteShellHeader,
		features: note_ui_mobileBridge.NoteShellFeatures
	});

	const ROUTE_NAME_HOME = 'home';
	const ROUTE_NAME_SEARCH = 'search';
	const ROUTE_NAME_SHARED = 'shared';
	const ROUTE_NAME_ARCHIVE = 'archive';
	const ROUTE_NAME_RECYCLE_BIN = 'recyclebin';
	const ROUTE_NAME_DOCUMENT = 'document';
	const ROUTE_NAME_WORKSPACE = 'workspace';
	const ROUTE_NAME_TREE = 'tree';

	function cancelSearchScreen(router) {
		const back = router.options?.history?.state?.back;
		if (back && router.resolve(back).name === ROUTE_NAME_TREE) {
			router.back();
		} else {
			router.replace({
				name: ROUTE_NAME_TREE
			});
		}
	}
	const SearchScreenPage = {
		name: 'SearchScreenPage',
		components: {
			NoteSearchScreen: note_searchWindow.NoteSearchScreen
		},
		inject: {
			revealSearchCollection: {
				default: null
			}
		},
		props: {
			query: {
				type: String,
				default: ''
			}
		},
		methods: {
			// The address of a row as a link: for a new tab and the menu of a link; a tap opens it in the app.
			resolveItemUrl(item) {
				return this.$router.resolve({
					name: item.type === 'collection' ? ROUTE_NAME_WORKSPACE : ROUTE_NAME_DOCUMENT,
					params: {
						id: item.documentId || item.collectionId
					}
				}).href;
			},
			openDocument(item) {
				this.$router.push({
					name: ROUTE_NAME_DOCUMENT,
					params: {
						id: item.documentId
					}
				});
			},
			async openCollection(item) {
				await this.$router.push({
					name: ROUTE_NAME_TREE
				});
				await this.revealSearchCollection?.(item.collectionId);
			}
		},
		template: `
		<NoteSearchScreen :query="query" :resolve-item-url="resolveItemUrl"
			@open-document="openDocument" @open-collection="openCollection"/>
	`
	};

	/**
	 * Where the "back" of the browser header row leads from an article: a step back when the router
	 * has an entry before this one, otherwise - an article opened by a direct link - its place in the tree.
	 */
	function resolveReadingBack({
		route,
		historyState
	}) {
		if (historyState?.back) {
			return {
				kind: 'back'
			};
		}
		const documentId = Number(route?.params?.id);
		if (route?.name === ROUTE_NAME_DOCUMENT && documentId > 0) {
			return {
				kind: 'push',
				to: {
					name: ROUTE_NAME_TREE,
					query: {
						doc: String(documentId)
					}
				}
			};
		}
		return {
			kind: 'none'
		};
	}

	/**
	 * Where the "back" of the page header leads on the phone from a screen other than the tree and an article -
	 * a knowledge base, the archive, the trash: a step back when the router has an entry before this one,
	 * otherwise - a screen opened by a direct link - the tree.
	 */
	function resolvePageBack({
		historyState
	}) {
		if (historyState?.back) {
			return {
				kind: 'back'
			};
		}
		return {
			kind: 'push',
			to: {
				name: ROUTE_NAME_TREE,
				query: {}
			}
		};
	}

	// Articles seen live in this page: a step back that finds one of them archived or in the trash does not stop
	// on it.
	const seenLive = new Set();

	// Positions of the history entry left and of the one come to: a step back is a move to a lower position.
	// The presence of a forward entry alone does not tell it - a step forward keeps it too.
	let currentPosition = null;
	let previousPosition = null;
	function notePosition(position) {
		previousPosition = currentPosition;
		currentPosition = Number.isFinite(position) ? position : null;
	}
	/**
	 * Where a step back leads when the article it came to was archived or put to the trash after the reader
	 * left it: on to the tree, to the row of the article the step was taken from. Null - the step stays on the
	 * article: it is live, it was never seen live (opened from the archive or the trash), or the reader came to
	 * it some other way than back.
	 */
	function resolveGoneOnBack({
		document,
		historyState,
		resolveLocation
	}) {
		const id = Number(document?.id) || 0;
		if (id <= 0) {
			return null;
		}
		if (!document.isArchived && !document.isTrashed) {
			seenLive.add(id);
			return null;
		}
		const forward = historyState?.forward;
		const position = historyState?.position;
		const steppedBack = Number.isFinite(position) && previousPosition !== null && position < previousPosition;
		if (!seenLive.has(id) || !steppedBack || typeof forward !== 'string' || forward === '') {
			return null;
		}
		const from = resolveLocation(forward);
		const fromId = from?.name === ROUTE_NAME_DOCUMENT ? Number(from.params?.id) || 0 : 0;
		return {
			name: ROUTE_NAME_TREE,
			query: fromId > 0 ? {
				doc: String(fromId)
			} : {}
		};
	}

	// The single source of the public-circuit flag for the whole application: it is read from the mount
	// options once (`isPublicMode`) and handed down through provide/inject under PUBLIC_MODE_INJECT_KEY.
	// Nothing else derives the flag - the combat circuit gets no such option at all, so every consumer
	// sees the `false` default and behaves exactly as before.
	//
	// What the flag is allowed to hide is a closed list, fourteen places: the search input, "Archive"
	// and "Recycle bin" (both the panel rows and their mobile duplicates in the footer), the fallback
	// "Shared with me" row, the copying of a link into the portal (the document header, its mobile menu
	// item, the knowledge base header), the declaration of the /search/, /shared/, /archive/ and
	// /recyclebin/ routes, the favorites block of the panel, every favorite toggle (the knowledge base
	// header, a tree row, a knowledge base row of the panel, the activity line of a document), the
	// "My documents" tab, the bulk actions bar with the selection of cards, the presence of the editor
	// (the collaboration status and the stack of participants), the content of the history chip except
	// the date of the last change, the views eye and the subscription bell.
	//
	// Everything else a visitor must not see is driven by the permissions dictionary, which arrives
	// all-false. The dictionary holds rights on collections, so a place of the portal, an address, an
	// undeclared route, a personal list or setting of an account and plain data belong to the list
	// above; anything the dictionary does cover stays out of it, or the two circuits would diverge
	// over an answer that is already `false`.
	//
	// Two things the flag does outside the composition of the screen: it refuses the outgoing writes of
	// the editor in the single point of DocumentService.#runWrite() and leaves AwarenessManager unbuilt.
	const PUBLIC_MODE_INJECT_KEY = 'isPublicMode';

	// The base of the addresses the shell writes into `href` of its rows. Handed down the same way and
	// for the same reason as the flag: a row of the public circuit must not carry an address inside the
	// portal, and the base is the only part of such an address that differs between the circuits.
	// Components read it with the combat base as the default, so a mount without the provide - and every
	// component test - keeps the addresses it has always built.
	const ROUTER_BASE_INJECT_KEY = 'noteRouterBase';

	// The base the combat circuit has always used. Stays the default so a mount without the option keeps
	// working unchanged. The public base is never spelled out beside it: it comes from the server with
	// the mount payload (ExternalAccessProvider::publicBasePath()).
	const DEFAULT_ROUTER_BASE = '/note/';

	// The token of the link is not read here. The router base IS the address of the link - on a box
	// portal `/{site dir}/pub/note/{token}/` - and note.client reads the token out of that base once,
	// in setPublicScope(). A second reader of the same address is how the base and the token came to
	// disagree about a portal living in a directory of its own.

	function isPublicMode(options) {
		return options?.isPublicMode === true;
	}

	// The router base is a mount parameter now: `/note/` for the combat circuit, `/pub/note/{token}/` for
	// the public one. Both leading and trailing slash are forced - createWebHistory treats the base as a
	// plain prefix, and a missing trailing slash makes every route path glue onto the token.
	function resolveRouterBase(rawBase) {
		if (!main_core.Type.isString(rawBase) || rawBase.trim() === '') {
			return DEFAULT_ROUTER_BASE;
		}
		const trimmed = rawBase.trim();
		const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
		return withLeadingSlash.endsWith('/') ? withLeadingSlash : `${withLeadingSlash}/`;
	}

	// Movement that hides the header, and movement that brings it back. The two are deliberately
	// asymmetric: a flick on a touch screen ends in a momentum tail that reverses by a few dozen
	// pixels, and with an equal threshold in both directions every such tail flipped the header back.
	const HEADER_COLLAPSE_DELTA = 24;
	// Within this distance from the top the header always stands - the reader is at the head of the page.
	const HEADER_TOP_GUARD = 48;
	// Hiding the header buys screen space; on a page with almost nothing to scroll it buys nothing and
	// the whole travel fits inside a single rubber-band stretch.
	const HEADER_MIN_SCROLLABLE = 240;
	// On the root, like `note-mobile`: the page header is a fixed box outside the layout.
	const TREE_SCREEN_CLASS = 'note-tree-screen';
	// Pages whose title and buttons stand in the header of the shell once the shell confirms it draws one.
	const LIST_ROUTE_NAMES = new Set([ROUTE_NAME_SEARCH, ROUTE_NAME_ARCHIVE, ROUTE_NAME_RECYCLE_BIN, ROUTE_NAME_SHARED, ROUTE_NAME_WORKSPACE]);
	const NoteLayout = {
		name: 'NoteLayout',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			RouterView: ui_vue3_router.RouterView,
			Loader: note_ui_loader.Loader,
			SidebarRootComponent: note_sidebar.SidebarRootComponent,
			ShellHeaderRow
		},
		props: {
			state: {
				type: Object,
				required: true
			},
			actions: {
				type: Object,
				required: true
			},
			store: {
				type: Object,
				required: true
			},
			messages: {
				type: Object,
				required: true
			},
			routeDocumentContext: {
				type: Object,
				required: true
			},
			documentActions: {
				type: Object,
				required: true
			},
			themeActions: {
				type: Object,
				default: null
			},
			documentWidthActions: {
				type: Object,
				default: null
			}
		},
		inject: {
			// DTO-01, provided by the app shell. Defaults keep the header renderable in isolation.
			aiChatEnabled: {
				default: false
			},
			aiChatName: {
				default: ''
			},
			isPublicMode: {
				from: PUBLIC_MODE_INJECT_KEY,
				default: false
			}
		},
		provide() {
			return {
				noteRouteDocumentContext: this.routeDocumentContext,
				noteDocumentActions: this.documentActions,
				noteSidebarActions: this.actions,
				noteSidebarState: this.state,
				noteSidebarStore: this.store,
				// Personal "documents at full width" preference: state plus toggle, injected by whichever
				// menu owns the switch instead of threaded as a prop through the levels in between.
				noteDocumentWidthActions: this.documentWidthActions
			};
		},
		data() {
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
				shellRowVisible: note_ui_mobileBridge.NoteShellHeader.isRowVisible(),
				shellFeatures: note_ui_mobileBridge.NoteShellFeatures.get()
			};
		},
		watch: {
			// The assistant open beside an article goes away when a template takes its place.
			isTemplateOpen(isTemplate) {
				if (isTemplate && this.aiChatOpen) {
					this.collapseAiChat(true);
				}
			},
			$route() {
				this.headerCompact = false;
				this.scrollAnchorY = this.readPageScroll().top;
			},
			// The visual viewport is followed by the box that stands at the top: the header of the page, or the
			// row of the article's header that replaces it.
			isReadingScreen() {
				if (this.onVisualViewportChange) {
					this.followVisualViewport();
				}
			},
			isTreeScreen: {
				immediate: true,
				handler(isTreeScreen) {
					document.documentElement.classList.toggle(TREE_SCREEN_CLASS, isTreeScreen);
				}
			},
			'state.isMobile': {
				immediate: false,
				handler(isMobile) {
					if (isMobile) {
						this.attachScrollTracker();
					} else {
						this.detachScrollTracker();
						this.headerCompact = false;
					}
				}
			}
		},
		// Before mounted on purpose: Vue mounts the children first, and the toolbar of the editor follows the visual
		// viewport by the header that this tracker moves. Listening first, the header is in place by the time the
		// toolbar measures it within the same event.
		created() {
			// The row shows by the header set and by what the shell confirmed, as the row itself decides.
			this.unsubscribeShellRow = [note_ui_mobileBridge.NoteShellHeader.subscribe(() => this.refreshShellRowVisible()), note_ui_mobileBridge.NoteShellFeatures.subscribe(() => {
				this.shellFeatures = note_ui_mobileBridge.NoteShellFeatures.get();
				this.refreshShellRowVisible();
			})];
			if (this.state.isMobile) {
				this.attachScrollTracker();
			}
		},
		mounted() {
			this.measureBrandMinWidth();
			// Re-measure after web fonts load: glyph metrics can change.
			if (document.fonts && typeof document.fonts.ready?.then === 'function') {
				document.fonts.ready.then(() => this.scheduleBrandMeasure()).catch(() => {});
			}
			// Catch zoom (browsers fire window resize on zoom).
			this.onWindowResize = () => {
				this.scheduleBrandMeasure();
				this.scheduleViewportMeasure();
			};
			window.addEventListener('resize', this.onWindowResize);
			if (this.state.isMobile) {
				this.attachScrollTracker();
				this.followVisualViewport();
			}

			// Once per page load, matching the BI dashboard. The header is never remounted on route
			// changes, so mounted() firing once is the whole guard — nothing is persisted.
			this.playAiChatIntroGlow();
			this.onAiChatToggleRequested = event => this.handleAiChatToggleRequested(event);
			this.onRailOccupancyChanged = event => this.handleRailOccupancyChanged(event);
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.AI_CHAT_TOGGLE_REQUESTED, this.onAiChatToggleRequested);
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.RAIL_OCCUPANCY_CHANGED, this.onRailOccupancyChanged);
		},
		beforeUnmount() {
			if (this.onWindowResize) {
				window.removeEventListener('resize', this.onWindowResize);
				this.onWindowResize = null;
			}
			this.detachScrollTracker();
			this.unsubscribeShellRow?.forEach(unsubscribe => unsubscribe());
			this.unsubscribeShellRow = null;
			document.documentElement.classList.remove(TREE_SCREEN_CLASS);
			if (this.brandMeasureRaf !== 0) {
				cancelAnimationFrame(this.brandMeasureRaf);
				this.brandMeasureRaf = 0;
			}
			if (this.viewportMeasureRaf !== 0) {
				cancelAnimationFrame(this.viewportMeasureRaf);
				this.viewportMeasureRaf = 0;
			}
			if (this.onAiChatToggleRequested) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.AI_CHAT_TOGGLE_REQUESTED, this.onAiChatToggleRequested);
				this.onAiChatToggleRequested = null;
			}
			if (this.onRailOccupancyChanged) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.RAIL_OCCUPANCY_CHANGED, this.onRailOccupancyChanged);
				this.onRailOccupancyChanged = null;
			}
		},
		computed: {
			// On the phone the tree is a screen of its own. Away from it the panel stays mounted - the
			// branches and the scroll survive a trip to an article - and is only taken out of reach.
			isTreeScreen() {
				return this.state.isMobile === true && this.$route?.name === ROUTE_NAME_TREE;
			},
			// On the phone the article has no page header: its buttons stand in the header of the shell, or in
			// the row in a browser. The slot stays in the DOM for the list pages teleporting into it.
			isReadingScreen() {
				return this.state.isMobile === true && this.$route?.name === ROUTE_NAME_DOCUMENT;
			},
			// A list page inside the app has its title and buttons in the header of the shell, so the page header would
			// be a second bar under it. Hidden while the shell has not answered yet, back once an older one stays silent.
			isShellListScreen() {
				return this.state.isMobile === true && LIST_ROUTE_NAMES.has(this.$route?.name) && (!this.shellFeatures.settled || this.shellFeatures.header);
			},
			// On the phone the panel is a screen of its own, so every other page of the browser needs its own way
			// back to it - the article has one in the row, the tree is the panel itself.
			hasPageBack() {
				return this.state.isMobile === true && !this.isTreeScreen && !this.isReadingScreen;
			},
			pageBackIcon() {
				return ui_iconSet_api_vue.Outline.CHEVRON_LEFT_L;
			},
			pageBackLabel() {
				return String(main_core.Loc.getMessage('NOTE_APP_SHELL_HEADER_ARIA_BACK') ?? '');
			},
			hasShellRow() {
				return this.state.isMobile === true && this.shellRowVisible;
			},
			sidebarInert() {
				return this.state.isMobile === true && !this.isTreeScreen;
			},
			// The bare tree covers the content area: nothing under it is to be reached by a key either.
			contentInert() {
				return this.isTreeScreen;
			},
			// WCAG 2.4.1. Every page of the module puts the knowledge base panel between the top of the
			// document and the text, so the first stop of the walk is a way past it.
			skipLinkLabel() {
				return String(main_core.Loc.getMessage('NOTE_APP_PUBLIC_SKIP_TO_CONTENT') ?? '');
			},
			// The short version of the logo is the first letter of the wordmark with the 24 and the clock -
			// "Б24" here, "B24" wherever the wordmark is written in Latin. Taken from the wordmark itself, so
			// the letter follows the language rather than being spelled out a second time.
			brandShortLetter() {
				return main_core.Type.isStringFilled(this.messages.brandName) ? this.messages.brandName.slice(0, 1) : '';
			},
			aiChatVisible() {
				// No panel on mobile, so a button there would lead nowhere; a template is not talked about
				// with the assistant (AC-028).
				return this.aiChatEnabled === true && this.state.isMobile !== true && !this.isTemplateOpen;
			},
			isTemplateOpen() {
				return this.routeDocumentContext?.document?.isTemplate === true;
			},
			aiChatLabel() {
				return String(main_core.Loc.getMessage('NOTE_APP_AI_CHAT_OPEN') ?? '').replace('#COPILOT_NAME#', String(this.aiChatName ?? ''));
			},
			aiChatOpen() {
				return this.state.aiChatOpen === true;
			},
			// Placeholder indicator: open, but the wrapper has not landed yet. It belongs to the shell
			// because the first frame of opening happens before the panel extension even exists.
			aiChatPending() {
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
			railWidth() {
				if (this.aiChatRailOwner !== note_sidebar.NoteRailOwner.AI_CHAT) {
					return null;
				}
				return this.railGeometry.mode === 'inline' ? `${this.railGeometry.width}px` : '0px';
			},
			/**
			 * The rail width is being dragged right now. Published next to the width itself,
			 * because a neighbour that animates towards `--note-rail-width` — the right thing while the
			 * panel slides open — visibly lags behind the pointer during a gesture.
			 */
			railResizing() {
				return this.aiChatRailOwner === note_sidebar.NoteRailOwner.AI_CHAT && this.aiChatGeometry?.dragging === true;
			},
			/**
			 * Effective geometry of the rail: the panel's answer when there is one, the shell's
			 * own otherwise. Same function and same inputs on both sides, so the handover from the
			 * placeholder to the panel does not change the width.
			 */
			railGeometry() {
				return this.aiChatGeometry ?? note_ui_railGeometry.resolveRailGeometry({
					viewportWidth: this.viewportWidth,
					sidebarWidth: this.state.sidebarEffectiveWidth
				});
			},
			// The width the placeholder reserves — the clamped one, so the panel takes over exactly the
			// same number and the handover is invisible.
			aiChatPendingStyle() {
				return {
					'--note-ai-chat-width': `${this.railGeometry.width}px`
				};
			}
		},
		methods: {
			goPageBack() {
				if (this.$route?.name === ROUTE_NAME_SEARCH) {
					cancelSearchScreen(this.$router);
					return;
				}
				const back = resolvePageBack({
					historyState: window.history.state
				});
				if (back.kind === 'back') {
					this.$router.back();
				} else if (back.kind === 'push') {
					this.$router.push(back.to);
				}
			},
			handleBrandClick() {
				window.open('/', '_blank', 'noopener');
			},
			// The button never touches the panel state itself: a single public entry point
			// keeps every consumer (button, hotkey, rail neighbour) on the same path.
			requestAiChatToggle() {
				main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.AI_CHAT_TOGGLE_REQUESTED, new main_core_events.BaseEvent({
					data: {}
				}));
			},
			playAiChatIntroGlow() {
				const wrapper = this.$refs.aiChatAvatar;
				if (!this.aiChatVisible || !wrapper) {
					return;
				}
				const glow = main_core.Dom.create('img', {
					attrs: {
						className: 'aiassistant-marta__glow-svg',
						src: note_ui_assets.AssetUrl.aiChatGlow,
						alt: '',
						role: 'presentation',
						'aria-hidden': 'true'
					}
				});

				// Removed on animationend rather than left in the DOM: the layer is decorative and its
				// 9s animation is `forwards`, so it would otherwise sit above the icon forever.
				glow.addEventListener('animationend', () => main_core.Dom.remove(glow), {
					once: true
				});
				main_core.Dom.prepend(glow, wrapper);
			},
			// EVENT-01 listener. The shell owns isOpen, the indicator and the rail signal;
			// idempotent in both directions, because "close the closed" really does arrive — the panel
			// itself asks to close through this same public entry point.
			async handleAiChatToggleRequested(event) {
				const data = event?.getData() ?? {};
				const desired = data.desired ?? null;
				const dialogId = main_core.Type.isStringFilled(data.dialogId) ? data.dialogId : '';
				// A request for a particular chat is never a toggle: it means "show me that chat".
				const wantsClose = desired === 'close' || desired === null && this.aiChatOpen && dialogId === '';
				if (wantsClose) {
					if (this.aiChatOpen) {
						this.collapseAiChat(true);
					}
					return;
				}

				// aiChatVisible, not aiChatEnabled: on mobile the panel must not rise at all, and the rail
				// there is a full-screen overlay owned by the timeline.
				if (!this.aiChatVisible) {
					return;
				}
				if (this.aiChatOpen) {
					await this.showAiChatDialog(dialogId);
					return;
				}
				this.aiChatDialogId = dialogId;
				this.emitRailOccupancy(note_sidebar.NoteRailOwner.AI_CHAT);
				this.actions.setAiChatOpen(true);
				try {
					if (this.aiChatPanelComponent === null) {
						const exports = await main_core.Runtime.loadExtension('note.ai-chat');
						// markRaw: a component definition is a plain options object, and letting Vue make it
						// reactive would proxy it and track its keys on every `<component :is>` render.
						const component = exports?.NoteAiChatPanelComponent ?? null;
						this.aiChatPanelComponent = component ? ui_vue3.markRaw(component) : null;
						if (!this.aiChatPanelComponent) {
							throw new Error('note.app: note.ai-chat exposes no panel component');
						}
						await this.$nextTick();
					}

					// The panel swallows its own failures — it notifies and asks to close itself.
					await this.$refs.aiChatPanel?.ensureMounted(this.aiChatDialogId);
				} catch (error) {
					this.notifyAiChatFailure();
					this.collapseAiChat(true);
					console.error('note.app: ai chat panel extension failed to load', error);
				}
			},
			// The panel is already open: only a request for a particular chat changes anything.
			async showAiChatDialog(dialogId) {
				if (dialogId === '') {
					return;
				}

				// Kept even while the panel extension is still loading: the open in flight reads the field
				// after its awaits and mounts on the latest request.
				this.aiChatDialogId = dialogId;
				await this.$refs.aiChatPanel?.ensureMounted(dialogId);
			},
			collapseAiChat(announce) {
				this.actions.setAiChatOpen(false);
				// The owner check matters: a rail neighbour may already have taken over, and announcing
				// a free rail here would overwrite the occupancy that is actually current.
				if (announce && this.aiChatRailOwner === note_sidebar.NoteRailOwner.AI_CHAT) {
					this.emitRailOccupancy(null);
				}
			},
			handleRailOccupancyChanged(event) {
				const owner = event?.getData()?.owner ?? null;
				this.aiChatRailOwner = owner;
				if (owner !== null && owner !== note_sidebar.NoteRailOwner.AI_CHAT && this.aiChatOpen) {
					// Someone else took the rail — yield silently: they have already announced
					// themselves, so a second announcement from us would clobber it.
					this.collapseAiChat(false);
				}
			},
			emitRailOccupancy(owner) {
				main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.RAIL_OCCUPANCY_CHANGED, new main_core_events.BaseEvent({
					data: {
						owner
					}
				}));
			},
			notifyAiChatFailure() {
				const content = String(main_core.Loc.getMessage('NOTE_APP_AI_CHAT_MOUNT_ERROR') ?? '').replace('#COPILOT_NAME#', String(this.aiChatName ?? '')).trim();
				if (!content) {
					return;
				}
				note_ui_notify.notifyError({
					content,
					position: 'top-right',
					autoHideDelay: 4000
				});
			},
			// Moving the focus by hand keeps the router hash untouched: a href jump would be a navigation.
			skipToContent() {
				document.getElementById('note-public-content')?.focus();
			},
			scheduleBrandMeasure() {
				if (this.brandMeasureRaf !== 0) {
					return;
				}
				this.brandMeasureRaf = requestAnimationFrame(() => {
					this.brandMeasureRaf = 0;
					this.measureBrandMinWidth();
				});
			},
			// Coalesced like the brand measurement next to it: a resize arrives as a burst, and reading
			// clientWidth per event would put several layout reads and reactive writes in one frame.
			scheduleViewportMeasure() {
				if (this.viewportMeasureRaf !== 0) {
					return;
				}
				this.viewportMeasureRaf = requestAnimationFrame(() => {
					this.viewportMeasureRaf = 0;
					this.viewportWidth = document.documentElement.clientWidth;
				});
			},
			attachScrollTracker() {
				if (this.onWindowScroll) {
					return;
				}
				this.scrollAnchorY = this.readPageScroll().top;
				this.onWindowScroll = this.handleWindowScroll.bind(this);
				// Captured: inside the app the page scrolls in `.content`, and the scroll of an element does not
				// bubble up to the window.
				document.addEventListener('scroll', this.onWindowScroll, {
					passive: true,
					capture: true
				});
				if (window.visualViewport) {
					this.onVisualViewportChange = () => this.followVisualViewport();
					window.visualViewport.addEventListener('scroll', this.onVisualViewportChange, {
						passive: true
					});
					window.visualViewport.addEventListener('resize', this.onVisualViewportChange, {
						passive: true
					});
					this.followVisualViewport();
				}
			},
			detachScrollTracker() {
				if (this.onWindowScroll) {
					document.removeEventListener('scroll', this.onWindowScroll, {
						capture: true
					});
					this.onWindowScroll = null;
				}
				if (this.onVisualViewportChange) {
					window.visualViewport?.removeEventListener('scroll', this.onVisualViewportChange);
					window.visualViewport?.removeEventListener('resize', this.onVisualViewportChange);
					this.onVisualViewportChange = null;
					[this.$refs.pageHeader, this.$refs.shellRow].forEach(box => {
						if (box instanceof HTMLElement) {
							main_core.Dom.style(box, 'top', '');
						}
					});
				}
				if (this.scrollRaf !== 0) {
					cancelAnimationFrame(this.scrollRaf);
					this.scrollRaf = 0;
				}
			},
			// With the on-screen keyboard up, iOS scrolls what is seen inside the page rather than the page itself:
			// the visual viewport moves down the layout one, and whatever is fixed stays pinned to the layout
			// viewport - the header left the screen with the first lines scrolled. Android shrinks the layout
			// viewport for the keyboard instead, and its offset stays at zero. Written straight away, not on the
			// next frame: the toolbar of the editor measures the header within the same event to stand under it.
			followVisualViewport() {
				const header = this.isReadingScreen ? this.$refs.shellRow : this.$refs.pageHeader;
				const other = this.isReadingScreen ? this.$refs.pageHeader : this.$refs.shellRow;
				if (other instanceof HTMLElement) {
					main_core.Dom.style(other, 'top', '');
				}
				if (!(header instanceof HTMLElement)) {
					return;
				}
				const visualViewport = window.visualViewport;
				const offset = this.resolveVisualViewportTop({
					offsetTop: visualViewport?.offsetTop ?? 0,
					height: visualViewport?.height ?? document.documentElement.clientHeight,
					layoutHeight: document.documentElement.clientHeight
				});
				header.style.top = offset > 0 ? `${offset}px` : '';
			},
			resolveVisualViewportTop(input) {
				const maxOffset = Math.max(0, Math.round(input.layoutHeight - input.height));
				const offset = Math.max(0, Math.round(input.offsetTop));
				return Math.min(offset, maxOffset);
			},
			refreshShellRowVisible() {
				this.shellRowVisible = note_ui_mobileBridge.NoteShellHeader.isRowVisible();
			},
			handleWindowScroll(event) {
				// The article has no page header to fold away, nor does a list page in the header of the shell.
				if (this.isReadingScreen || this.isShellListScreen) {
					return;
				}
				if (this.scrollRaf !== 0 || event.target !== document && event.target !== this.getPageScroller()) {
					return;
				}
				this.scrollRaf = requestAnimationFrame(() => {
					this.scrollRaf = 0;
					const scroll = this.readPageScroll();
					const next = this.resolveHeaderCompact({
						scrollY: scroll.top,
						maxScroll: scroll.max,
						anchorY: this.scrollAnchorY,
						compact: this.headerCompact
					});
					this.scrollAnchorY = next.anchorY;
					if (this.headerCompact !== next.compact) {
						this.headerCompact = next.compact;
					}
				});
			},
			// The window scrolls in a browser, `.content` does inside the app - see `note-mobile-shell` in mobile.css.
			getPageScroller() {
				if (!document.documentElement.classList.contains('note-mobile-shell')) {
					return null;
				}
				const content = document.querySelector('.note-page .main-layout > .content');
				return content instanceof HTMLElement ? content : null;
			},
			readPageScroll() {
				const scroller = this.getPageScroller();
				if (scroller) {
					return {
						top: scroller.scrollTop,
						max: scroller.scrollHeight - scroller.clientHeight
					};
				}
				return {
					top: window.scrollY || document.documentElement.scrollTop || 0,
					max: document.documentElement.scrollHeight - window.innerHeight
				};
			},
			resolveHeaderCompact(input) {
				// A stretched rubber band reports a position outside the document, and the snap back from
				// there reads as a scroll in the opposite direction - which is how merely reaching the end of
				// the page used to bring the header back.
				const maxScroll = Math.max(input.maxScroll, 0);
				const y = Math.min(Math.max(input.scrollY, 0), maxScroll);
				if (maxScroll < HEADER_MIN_SCROLLABLE || y <= HEADER_TOP_GUARD) {
					return {
						compact: false,
						anchorY: y
					};
				}
				const delta = y - input.anchorY;
				if (!input.compact && delta >= HEADER_COLLAPSE_DELTA) {
					return {
						compact: true,
						anchorY: y
					};
				}
				if (input.compact && delta <= -72) {
					return {
						compact: false,
						anchorY: y
					};
				}

				// While the reader holds a direction the anchor travels with them, so the thresholds measure
				// the last turn rather than the distance from wherever the last flip happened.
				const holdsDirection = delta > 0 && input.compact || delta < 0 && !input.compact;
				return {
					compact: input.compact,
					anchorY: holdsDirection ? y : input.anchorY
				};
			},
			measureBrandMinWidth() {
				const brand = this.$refs.brand;
				if (!brand || !main_core.Type.isFunction(this.actions.setSidebarMinWidth)) {
					return;
				}
				const previousWidth = brand.style.width;
				try {
					brand.style.width = 'max-content';
					const intrinsicWidth = Math.ceil(brand.getBoundingClientRect().width);
					// Account for the -1px divider compensation in CSS.
					this.actions.setSidebarMinWidth(intrinsicWidth + 1);
					// Collapsed brand shrinks to exactly the logo width (px, so it animates).
					this.brandWidth = intrinsicWidth;
				} finally {
					brand.style.width = previousWidth;
				}
			}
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
	`
	};

	const SECONDS_IN_MINUTE = 60;
	const SECONDS_IN_HOUR = 3600;

	function pad(value)
	{
		return String(value).padStart(2, '0');
	}

	/**
	 * The wait as the whole number of seconds everything downstream counts in: anything the server,
	 * the route context or a stale timer cannot offer as a positive number is no wait at all.
	 */
	function toWholeSeconds(value)
	{
		const parsed = Number(value);
		if (!Number.isFinite(parsed) || parsed <= 0)
		{
			return 0;
		}

		return Math.ceil(parsed);
	}

	/**
	 * The wait before a new access request is allowed, as a clock readout: `M:SS`, or `H:MM:SS` once the
	 * server hands out an interval of an hour or more.
	 *
	 * Digits only, so the same string reads the same in every language and no plural forms are needed
	 * for the steps the server picks (1/5/10/30/60 minutes, then hours).
	 */
	function formatRetryDelay(seconds)
	{
		const total = toWholeSeconds(seconds);
		const minutes = Math.floor((total % SECONDS_IN_HOUR) / SECONDS_IN_MINUTE);
		const restSeconds = total % SECONDS_IN_MINUTE;

		if (total < SECONDS_IN_HOUR)
		{
			return `${minutes}:${pad(restSeconds)}`;
		}

		return `${Math.floor(total / SECONDS_IN_HOUR)}:${pad(minutes)}:${pad(restSeconds)}`;
	}

	const HomePage = {
		name: 'HomePage',
		components: {
			NoteWorkspaceEmptyStateComponent: note_workspace.NoteWorkspaceEmptyStateComponent,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			sidebarActions: {
				from: 'noteSidebarActions',
				default: null
			},
			sidebarState: {
				from: 'noteSidebarState',
				default: null
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			showEmptyState() {
				const collections = this.sidebarState?.collections;
				return Array.isArray(collections) && collections.length === 0 && this.sidebarState.collectionsLoading === false && this.sidebarState.collectionsHasNextPage === false;
			},
			canEditCollections() {
				return Boolean(this.sidebarState?.permissions?.canEditCollections);
			},
			emptyStateText() {
				return main_core.Loc.getMessage('NOTE_APP_EMPTY_COLLECTIONS_MSGVER_1') || '';
			},
			createCollectionText() {
				return main_core.Loc.getMessage('NOTE_SIDEBAR_PROMPT_COLLECTION_NAME') || '';
			},
			sharedWithMeText() {
				return main_core.Loc.getMessage('NOTE_SIDEBAR_SHARED_WITH_ME') || '';
			},
			sharedButtonStyle() {
				return this.canEditCollections ? ui_vue3_components_button.AirButtonStyle.PLAIN_ACCENT : ui_vue3_components_button.AirButtonStyle.FILLED;
			}
		},
		methods: {
			onCreateCollection() {
				if (!this.canEditCollections) {
					return;
				}
				void this.sidebarActions?.createCollection?.();
			},
			onOpenShared() {
				this.sidebarActions?.navigateToShared?.();
			}
		},
		template: `
		<div class="content-body">
			<NoteWorkspaceEmptyStateComponent v-if="showEmptyState" :text="emptyStateText">
				<div
					v-if="canEditCollections"
					data-testid="note-home-empty-create-collection"
				>
					<UiButton
						:text="createCollectionText"
						:size="ButtonSize.LARGE"
						:style="AirButtonStyle.FILLED"
						@click="onCreateCollection"
					/>
				</div>
				<div data-testid="note-home-empty-open-shared">
					<UiButton
						:text="sharedWithMeText"
						:size="ButtonSize.LARGE"
						:style="sharedButtonStyle"
						@click="onOpenShared"
					/>
				</div>
			</NoteWorkspaceEmptyStateComponent>
		</div>
	`
	};

	function showDocumentUnavailableNotification()
	{
		const content = main_core.Loc.getMessage('NOTE_SIDEBAR_ERROR_DOCUMENT_NOT_FOUND') || '';
		if (content !== '')
		{
			note_ui_notify.notify({ content, position: 'top-right' });
		}
	}

	const PRINT_PATH_ATTRIBUTE = 'data-note-print-path';
	const PRINT_ROOT_ATTRIBUTE = 'data-note-print-root';
	/**
	 * Marks the way from the body down to the root of the application, so that the print rules of the
	 * shell can keep one branch on every level and drop the rest - the markup of a portal template or of
	 * the public pages included, which is not known in advance and which a selector cannot name.
	 *
	 * A mark found already in place is not this scope's: it stays when the scope is deactivated.
	 */
	class PrintScope {
			#root;
			#marked = [];
			constructor(root) {
					this.#root = root;
			}
			activate() {
					const root = this.#root;
					const body = document.body;
					if (!root || !body || root === body || !body.contains(root)) {
							return;
					}
					this.#mark(root, PRINT_ROOT_ATTRIBUTE);
					let ancestor = root.parentElement;
					while (ancestor) {
							this.#mark(ancestor, PRINT_PATH_ATTRIBUTE);
							ancestor = ancestor === body ? null : ancestor.parentElement;
					}
			}
			deactivate() {
					this.#marked.forEach(([element, attribute]) => element.removeAttribute(attribute));
					this.#marked = [];
			}
			#mark(element, attribute) {
					if (element.hasAttribute(attribute)) {
							return;
					}
					element.setAttribute(attribute, '');
					this.#marked.push([element, attribute]);
			}
	}

	const ILLUSTRATION_SIZE = 160;

	const AccessDeniedState = Object.freeze({
		Waiting: 'waiting',
		Sent: 'sent',
		Unavailable: 'unavailable',
		RetryWait: 'retry_wait',
		Request: 'request',
	});

	/**
	 * What the article route shows instead of the article when the reader has no right to it.
	 *
	 * Says nothing about the article itself - not its title, not the space it belongs to, not who
	 * could grant access: the client is never sent any of it, and the screen must not reconstruct it
	 * from the address.
	 *
	 * The screen only draws. Which state it draws follows the flags the route context carries, read top
	 * down: nothing is decided here, and the server rechecks every request anyway.
	 */
	const DocumentAccessDenied = ui_vue3.defineComponent({
		name: 'NoteAppDocumentAccessDenied',
		components: {
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			TextLg: ui_system_typography_vue.TextLg,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button,
			UiIllustration: ui_system_illustration_vue.Illustration,
		},
		inject: {
			noteRouteDocumentContext: {
				default: null,
			},
		},
		setup()
		{
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ILLUSTRATION_SIZE,
				IllustrationName: ui_system_illustration_vue.IllustrationName,
			};
		},
		computed: {
			state()
			{
				const context = this.noteRouteDocumentContext;

				// Between the refusal and the snapshot neither the button nor its absence would be true.
				if (context?.accessRequestLoading)
				{
					return AccessDeniedState.Waiting;
				}

				// An open request outranks the scenario going unavailable: losing the recipients does not
				// close a request that is already waiting for an answer.
				if (context?.accessRequestRequested)
				{
					return AccessDeniedState.Sent;
				}

				if (!context?.accessRequestAvailable)
				{
					return AccessDeniedState.Unavailable;
				}

				return this.retryAfterSeconds > 0 ? AccessDeniedState.RetryWait : AccessDeniedState.Request;
			},
			retryAfterSeconds()
			{
				return toWholeSeconds(this.noteRouteDocumentContext?.accessRequestRetryAfterSeconds);
			},
			submitting()
			{
				return Boolean(this.noteRouteDocumentContext?.accessRequestSubmitting);
			},
			titleText()
			{
				return main_core.Loc.getMessage('NOTE_APP_ACCESS_REQUEST_TITLE') || '';
			},
			hintText()
			{
				if (this.state === AccessDeniedState.Sent)
				{
					return main_core.Loc.getMessage('NOTE_APP_ACCESS_REQUEST_HINT_SENT') || '';
				}

				if (this.state === AccessDeniedState.Unavailable)
				{
					return main_core.Loc.getMessage('NOTE_APP_ACCESS_REQUEST_HINT_UNAVAILABLE') || '';
				}

				return main_core.Loc.getMessage('NOTE_APP_ACCESS_REQUEST_HINT') || '';
			},
			hasButton()
			{
				return this.state !== AccessDeniedState.Waiting && this.state !== AccessDeniedState.Unavailable;
			},
			buttonText()
			{
				return main_core.Loc.getMessage(
					this.state === AccessDeniedState.Sent
						? 'NOTE_APP_ACCESS_REQUEST_BUTTON_SENT'
						: 'NOTE_APP_ACCESS_REQUEST_BUTTON',
				) || '';
			},
			// Disabled rather than dimmed: a screen reader has to announce it, and the keyboard has to
			// walk past it.
			buttonDisabled()
			{
				return this.state === AccessDeniedState.Sent || this.state === AccessDeniedState.RetryWait;
			},
			retryText()
			{
				if (this.state !== AccessDeniedState.RetryWait)
				{
					return '';
				}

				return main_core.Loc.getMessage('NOTE_APP_ACCESS_REQUEST_RETRY_AFTER', {
					'#TIME#': formatRetryDelay(this.retryAfterSeconds),
				}) || '';
			},
		},
		methods: {
			handleRequest()
			{
				this.noteRouteDocumentContext?.requestAccess?.();
			},
		},
		template: `
		<div class="note-app-access-denied" data-testid="note-access-denied">
			<UiIllustration
				:name="IllustrationName.PERSON_LOCK"
				:size="ILLUSTRATION_SIZE"
			/>
			<div class="note-app-access-denied__text">
				<HeadlineMd>{{ titleText }}</HeadlineMd>
				<TextLg>{{ hintText }}</TextLg>
			</div>
			<div class="note-app-access-denied__action" data-testid="note-access-denied-request">
				<UiButton
					v-if="hasButton"
					:text="buttonText"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					:disabled="buttonDisabled"
					:loading="submitting"
					@click="handleRequest"
				/>
				<TextSm
					v-if="retryText !== ''"
					class="note-app-access-denied__retry"
					data-testid="note-access-denied-retry"
				>{{ retryText }}</TextSm>
			</div>
		</div>
	`,
	});

	const DocumentPage = {
		name: 'DocumentPage',
		components: {
			DocumentAccessDenied,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			NoteDocumentPageComponent: note_editor.NoteDocumentPageComponent,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			noteRouteDocumentContext: {
				default: null
			},
			noteDocumentActions: {
				default: null
			},
			noteSidebarState: {
				default: null
			}
		},
		// Inside the app the step back belongs to the shell; only the browser row draws its own.
		provide() {
			this.readingBack = note_ui_mobileBridge.isInsideMobileApp() || note_ui_mobileBridge.NoteMobileBridgeContext.get() ? null : () => this.goReadingBack();
			return {
				noteReadingBack: this.readingBack
			};
		},
		props: {
			documentId: {
				type: Number,
				required: true
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			routeDocumentContext() {
				return this.noteRouteDocumentContext ?? {
					status: 'idle',
					docId: 0,
					document: null,
					ancestors: [],
					errorMessage: ''
				};
			},
			children() {
				return this.routeDocumentContext?.children ?? [];
			},
			childrenLoading() {
				return Boolean(this.routeDocumentContext?.childrenLoading);
			},
			childrenHasMore() {
				return Boolean(this.routeDocumentContext?.childrenHasMore);
			},
			loadMoreChildren() {
				return this.routeDocumentContext?.loadMoreChildren ?? (() => {});
			},
			loadChildren() {
				return this.routeDocumentContext?.loadChildren ?? (() => {});
			},
			documentActions() {
				return this.noteDocumentActions ?? {};
			},
			// A refusal by rights stays on the article address: the reader has somewhere to come back to
			// once access is granted, and the screen below replaces the article until then.
			accessDenied() {
				return this.routeDocumentContext?.status === 'access_denied';
			},
			isMobile() {
				return this.noteSidebarState?.isMobile === true;
			},
			// On a phone a failed opening keeps the reader on the article with a way to try again: leaving
			// for home would lose the place in the tree the reader came from.
			loadFailed() {
				return this.isMobile && this.routeDocumentContext?.status === 'error';
			},
			// The screens drawn in place of the article on a phone hold the header the article would set:
			// the step back and an empty title, without the buttons of an article that is not there.
			holdsHeader() {
				return this.loadFailed || this.isMobile && this.accessDenied;
			},
			loadFailedText() {
				return main_core.Loc.getMessage('NOTE_APP_DOCUMENT_LOAD_FAILED') ?? '';
			},
			retryText() {
				return main_core.Loc.getMessage('NOTE_UI_NOTIFY_ACTION_RETRY') ?? '';
			}
		},
		watch: {
			'routeDocumentContext.status': {
				immediate: true,
				handler(status) {
					if (status === 'ready') {
						this.checkArrival();
					} else if (status === 'error' && this.isMobile) {
						this.onLoadFailed();
					} else if (status === 'not_found' || status === 'error') {
						this.onUnavailable();
					}
				}
			},
			'routeDocumentContext.document': {
				immediate: true,
				handler() {
					this.checkArrival();
				}
			},
			// Taken off before the render: the article mounted in its place sets the header of its own.
			holdsHeader(held) {
				if (!held) {
					this.releaseHeldHeader();
				}
			},
			// Its retry would reload whatever article is open by then, not the one that failed.
			loadFailed(failed) {
				if (!failed) {
					this.closeLoadFailedNotice();
				}
			},
			documentId() {
				this.closeLoadFailedNotice();
			}
		},
		created() {
			// Not reactive on purpose: only checkArrival() reads it.
			this.arrivalCheckedId = 0;
			// After the render: the article leaving for the screen clears the header on its way out.
			this.$watch('holdsHeader', held => {
				if (held) {
					this.holdHeader();
				}
			}, {
				immediate: true,
				flush: 'post'
			});
		},
		// Marks the print path for as long as the article route lives: a move to another article reuses
		// this page, so the marks stay, and only leaving the article drops them.
		mounted() {
			this.printScope = new PrintScope(this.$el.closest('.note-editor-app'));
			this.printScope.activate();
		},
		beforeUnmount() {
			this.printScope?.deactivate();
			this.printScope = null;
			this.releaseHeldHeader();
			this.closeLoadFailedNotice();
		},
		methods: {
			goReadingBack() {
				const back = resolveReadingBack({
					route: this.$route,
					historyState: window.history.state
				});
				if (back.kind === 'back') {
					this.$router.back();
				} else if (back.kind === 'push') {
					this.$router.push(back.to);
				}
			},
			onLoadFailed() {
				this.loadFailedNotice?.close();
				this.loadFailedNotice = note_ui_notify.notifyWithAction({
					content: this.loadFailedText,
					action: 'retry',
					onAction: () => this.retryLoad(),
					error: true
				});
			},
			retryLoad() {
				this.loadFailedNotice?.close();
				this.loadFailedNotice = null;
				void this.routeDocumentContext?.reloadRouteDocumentContext?.();
			},
			closeLoadFailedNotice() {
				this.loadFailedNotice?.close();
				this.loadFailedNotice = null;
			},
			holdHeader() {
				this.headerHeld = true;
				note_ui_mobileBridge.NoteShellHeader.set('document', {
					title: '',
					buttons: [],
					back: this.readingBack ?? undefined
				});
			},
			releaseHeldHeader() {
				if (this.headerHeld) {
					this.headerHeld = false;
					note_ui_mobileBridge.NoteShellHeader.clear('document');
				}
			},
			// A step back to an article archived or deleted since the reader left it goes on to the tree. Checked on
			// coming to an article only: one archived while it is open stays with its notice.
			checkArrival() {
				const context = this.routeDocumentContext;
				const id = Number(context?.document?.id) || 0;
				if (id <= 0 || id === this.arrivalCheckedId || !this.isMobile || context?.status !== 'ready') {
					return;
				}
				this.arrivalCheckedId = id;
				this.leaveGoneOnBack();
			},
			leaveGoneOnBack() {
				const to = resolveGoneOnBack({
					document: this.routeDocumentContext?.document ?? null,
					historyState: window.history.state,
					resolveLocation: path => this.$router?.resolve?.(path) ?? null
				});
				if (to) {
					this.$router.replace(to);
				}
			},
			onUnavailable() {
				showDocumentUnavailableNotification();
				this.$router.replace({
					name: ROUTE_NAME_HOME
				});
			}
		},
		template: `
		<DocumentAccessDenied v-if="accessDenied" />
		<div
			v-else-if="loadFailed"
			class="note-app-access-denied"
			data-testid="note-doc-load-failed"
		>
			<div class="note-app-access-denied__text">
				<HeadlineMd>{{ loadFailedText }}</HeadlineMd>
			</div>
			<div class="note-app-access-denied__action">
				<UiButton
					:text="retryText"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.FILLED"
					@click="retryLoad"
				/>
			</div>
		</div>
		<NoteDocumentPageComponent
			v-else
			:document-id="documentId"
			:route-document-context="routeDocumentContext"
			:children="children"
			:children-loading="childrenLoading"
			:children-has-more="childrenHasMore"
			:load-children="loadChildren"
			:load-more-children="loadMoreChildren"
			:document-actions="documentActions"
		/>
	`
	};

	const SharedPage = {
		name: 'SharedPage',
		components: {
			NoteSharedPageComponent: note_shared.NoteSharedPageComponent
		},
		methods: {
			onOpen(payload) {
				const documentId = Number(payload?.documentId);
				if (!Number.isFinite(documentId) || documentId <= 0) {
					return;
				}
				note_analytics.NoteAnalytics.documentViewed('docs_list');
				this.$router.push({
					name: ROUTE_NAME_DOCUMENT,
					params: {
						id: documentId
					}
				});
			}
		},
		template: `
		<NoteSharedPageComponent @open="onOpen" />
	`
	};

	const ArchivePage = {
		name: 'ArchivePage',
		components: {
			NoteArchivePageComponent: note_archive.NoteArchivePageComponent
		},
		methods: {
			onOpen(payload) {
				const documentId = Number(payload?.documentId);
				if (!Number.isFinite(documentId) || documentId <= 0) {
					return;
				}
				note_analytics.NoteAnalytics.documentViewed('docs_list');
				this.$router.push({
					name: ROUTE_NAME_DOCUMENT,
					params: {
						id: documentId
					}
				});
			}
		},
		template: `
		<NoteArchivePageComponent @open="onOpen" />
	`
	};

	const RecycleBinPage = {
		name: 'RecycleBinPage',
		components: {
			NoteRecycleBinPageComponent: note_recyclebin.NoteRecycleBinPageComponent
		},
		methods: {
			onOpen(payload) {
				const documentId = Number(payload?.documentId);
				if (!Number.isFinite(documentId) || documentId <= 0) {
					return;
				}
				note_analytics.NoteAnalytics.documentViewed('docs_list');
				this.$router.push({
					name: ROUTE_NAME_DOCUMENT,
					params: {
						id: documentId
					}
				});
			},
			onRestoreOrphan(payload) {
			}
		},
		template: `
		<NoteRecycleBinPageComponent
			@open="onOpen"
			@restore-orphan="onRestoreOrphan"
		/>
	`
	};

	const WorkspacePage = {
		name: 'WorkspacePage',
		components: {
			NoteWorkspacePageComponent: note_workspace.NoteWorkspacePageComponent
		},
		inject: {
			// Home is the way out of an unusable base - and in the public circuit home IS that base: the
			// route redirects to it, because a visitor has no list of bases to go back to. So the way out
			// leads back in, and a base that keeps answering "not found" would bounce between the two
			// forever. The visitor gets the notification and stays where he is.
			isPublicMode: {
				from: PUBLIC_MODE_INJECT_KEY,
				default: false
			}
		},
		props: {
			collectionId: {
				type: Number,
				required: true
			}
		},
		methods: {
			onOpen(payload) {
				const documentId = Number(payload?.documentId);
				if (!Number.isFinite(documentId) || documentId <= 0) {
					return;
				}
				this.$router.push({
					name: ROUTE_NAME_DOCUMENT,
					params: {
						id: documentId
					}
				});
			},
			onArchived() {
				if (this.isPublicMode) {
					return;
				}
				this.$router.replace({
					name: ROUTE_NAME_HOME
				});
			},
			// The base is gone for good, so the page it had is gone with it.
			onHardDeleted() {
				this.$router.replace({
					name: ROUTE_NAME_HOME
				});
			},
			onNotFound() {
				const message = main_core.Loc.getMessage('NOTE_WORKSPACE_NOT_FOUND') || '';
				if (message !== '') {
					note_ui_notify.notifyError({
						content: message,
						position: 'top-right'
					});
				}
				if (this.isPublicMode) {
					return;
				}
				this.$router.replace({
					name: ROUTE_NAME_HOME
				});
			}
		},
		template: `
		<NoteWorkspacePageComponent
			:collection-id="collectionId"
			@open="onOpen"
			@archived="onArchived"
			@hard-deleted="onHardDeleted"
			@not-found="onNotFound"
		/>
	`
	};

	const TreePage = {
		name: 'TreePage',
		props: {
			doc: {
				type: Number,
				default: 0
			}
		},
		template: '<div class="note-tree-page"></div>'
	};

	// Hidden in the public circuit, see the list in public-mode.js. The four screens a visitor has no
	// data for: declared, they would mount and ask for actions closed to them, showing an error instead
	// of a screen. Undeclared, their addresses fall to the catch-all at the end of the list and lead
	// home.
	const PUBLIC_EXCLUDED_ROUTE_NAMES = new Set([ROUTE_NAME_SEARCH, ROUTE_NAME_SHARED, ROUTE_NAME_ARCHIVE, ROUTE_NAME_RECYCLE_BIN]);
	const routes = [{
		path: '/',
		name: ROUTE_NAME_HOME,
		component: HomePage
	}, {
		path: '/search/',
		name: ROUTE_NAME_SEARCH,
		component: SearchScreenPage,
		props: route => ({
			query: String(route.query.q ?? '')
		})
	}, {
		path: '/tree/',
		name: ROUTE_NAME_TREE,
		component: TreePage,
		props: route => ({
			doc: Number(route.query.doc) || 0
		})
	}, {
		path: '/shared/',
		name: ROUTE_NAME_SHARED,
		component: SharedPage
	}, {
		path: '/archive/',
		name: ROUTE_NAME_ARCHIVE,
		component: ArchivePage
	}, {
		path: '/recyclebin/',
		name: ROUTE_NAME_RECYCLE_BIN,
		component: RecycleBinPage
	}, {
		path: '/document/:id(\\d+)/',
		name: ROUTE_NAME_DOCUMENT,
		component: DocumentPage,
		props: route => ({
			documentId: Number(route.params.id)
		})
	}, {
		path: '/document/:id(\\d+)',
		redirect: to => ({
			name: ROUTE_NAME_DOCUMENT,
			params: {
				id: to.params.id
			},
			hash: to.hash,
			query: to.query
		})
	}, {
		path: '/workspace/:id(\\d+)/',
		name: ROUTE_NAME_WORKSPACE,
		component: WorkspacePage,
		props: route => ({
			collectionId: Number(route.params.id)
		})
	}, {
		path: '/workspace/:id(\\d+)',
		redirect: to => ({
			name: ROUTE_NAME_WORKSPACE,
			params: {
				id: to.params.id
			},
			hash: to.hash,
			query: to.query
		})
	}, {
		path: '/:pathMatch(.*)*',
		redirect: {
			name: ROUTE_NAME_HOME
		}
	}];

	// The route set is not forked: the public circuit gets the same list minus four declarations, so the
	// paths inside the base stay the same in both circuits.
	//
	// The one screen that cannot survive the move is the home page: it lists the knowledge bases of an
	// account, and a visitor has neither an account nor a second base. Left as it is, `/pub/note/{token}/`
	// - the very address the moderator copies out of the popup - opens an empty content area. So in the
	// public circuit the home route is not a page but a redirect to the one base the link opens, and
	// every other way home (the root of the breadcrumb, the catch-all below) lands there with it.

	function createRoutes(publicMode = false, publicCollectionId = 0, {
		isMobileLayout = () => false
	} = {}) {
		if (!publicMode) {
			return routes.map(route => route.name === ROUTE_NAME_SEARCH ? {
				...route,
				beforeEnter: () => isMobileLayout() || note_searchWindow.searchScreenStore.isActive() ? true : {
					name: ROUTE_NAME_HOME,
					replace: true
				}
			} : route);
		}
		const publicRoutes = routes.filter(route => !PUBLIC_EXCLUDED_ROUTE_NAMES.has(route.name));
		if (!(publicCollectionId > 0)) {
			return publicRoutes;
		}
		const base = {
			name: ROUTE_NAME_WORKSPACE,
			params: {
				id: String(publicCollectionId)
			}
		};
		return publicRoutes.map(route => route.name === ROUTE_NAME_HOME ? {
			path: route.path,
			name: route.name,
			// Read on every visit: the layout follows the width of the window.
			redirect: () => isMobileLayout() ? {
				name: ROUTE_NAME_TREE
			} : base
		} : route);
	}

	// The base is a mount parameter, not a constant: the public circuit runs the same application under
	// /pub/note/{token}/, and holding the token in the base is what keeps it in the address of every
	// internal screen - a reload, a step back through history and a saved bookmark all carry the access
	// with them, with no separate store of state.
	function createNoteRouter({
		base = DEFAULT_ROUTER_BASE,
		publicMode = false,
		publicCollectionId = 0,
		isMobileLayout = () => false
	} = {}) {
		return ui_vue3_router.createRouter({
			history: ui_vue3_router.createWebHistory(resolveRouterBase(base)),
			routes: createRoutes(publicMode, Number(publicCollectionId) || 0, {
				isMobileLayout
			}),
			scrollBehavior(to, from, savedPosition) {
				// The tree screen keeps its own scroll positions: the tree and the findings are restored by the
				// screen itself, not by the router.
				if (to.name === ROUTE_NAME_TREE) {
					return false;
				}
				if (savedPosition) {
					return savedPosition;
				}

				// Hash scrolling is owned by the document page: the target heading may
				// not exist yet (async load) and can live inside a collapsed section
				// that has to be expanded first. See feature.scrollToAnchor().
				if (to.hash) {
					return false;
				}
				if (!from || to.path !== from.path) {
					// The app's scrollable surface is <main class="content">, not the
					// window — Vue Router's { top: 0 } only resets window scroll, which
					// leaves a previously-scrolled .content stuck on the new page.
					const content = document.querySelector('main.content');
					if (content instanceof HTMLElement) {
						content.scrollTop = 0;
					}
					return {
						top: 0
					};
				}
				return false;
			}
		});
	}

	function searchQuery(query) {
		const q = String(query?.q ?? '');
		return q === '' ? {} : {
			q
		};
	}
	function resolveLayoutRedirect(to, {
		isMobile,
		publicMode = false
	}) {
		if (isMobile) {
			if (to.name === ROUTE_NAME_HOME) {
				return {
					name: ROUTE_NAME_TREE,
					query: {}
				};
			}
			if (to.name === ROUTE_NAME_TREE && !publicMode && Object.hasOwn(to.query ?? {}, 'q')) {
				return {
					name: ROUTE_NAME_SEARCH,
					query: searchQuery(to.query)
				};
			}
			return null;
		}
		if (to.name === ROUTE_NAME_TREE) {
			// The public circuit has no search screen to take the query to.
			const query = publicMode ? {} : searchQuery(to.query);
			return {
				name: query.q ? ROUTE_NAME_SEARCH : ROUTE_NAME_HOME,
				query
			};
		}
		return null;
	}

	// Where the public circuit keeps what the combat circuit keeps in CUserOptions: the theme and the
	// state of the side panel. A visitor has no portal account to store anything against, and the actions
	// that write CUserOptions require an authorized session, so in the public circuit that path is not
	// called at all - employee settings are never touched by a visitor under any condition.
	//
	// Every read and write is guarded the way PatchPersistence guards its own storage access: a browser
	// with storage switched off (private mode, quota spent, third-party restrictions) must give the
	// defaults, not break the shell.
	const THEME_STORAGE_KEY = 'note.public.theme';
	const SIDEBAR_STORAGE_KEY = 'note.public.sidebar';
	const DOCUMENT_WIDTH_STORAGE_KEY = 'note.public.documentWidth';
	function readJson(key) {
		try {
			const raw = localStorage.getItem(key);
			if (!main_core.Type.isStringFilled(raw)) {
				return null;
			}
			const parsed = JSON.parse(raw);
			return main_core.Type.isPlainObject(parsed) ? parsed : null;
		} catch {
			// Storage unavailable or the value is not ours anymore - fall back to defaults.
			return null;
		}
	}
	function writeJson(key, value) {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch {
			// Silent degrade: the preference stays in this tab's memory and is lost on reload.
		}
	}
	const LocalPreferences = {
		loadTheme() {
			try {
				const value = localStorage.getItem(THEME_STORAGE_KEY);
				return value === 'dark' || value === 'light' ? value : null;
			} catch {
				return null;
			}
		},
		saveTheme(theme) {
			try {
				localStorage.setItem(THEME_STORAGE_KEY, theme === 'dark' ? 'dark' : 'light');
			} catch {
				// Silent degrade, same as above.
			}
		},
		// A missing value is not "narrow": it is "never chosen", and the caller answers it with the
		// default of the circuit.
		loadDocumentFullWidth() {
			try {
				const value = localStorage.getItem(DOCUMENT_WIDTH_STORAGE_KEY);
				return value === 'Y' || value === 'N' ? value === 'Y' : null;
			} catch {
				return null;
			}
		},
		saveDocumentFullWidth(fullWidth) {
			try {
				localStorage.setItem(DOCUMENT_WIDTH_STORAGE_KEY, fullWidth ? 'Y' : 'N');
			} catch {
				// Silent degrade, same as above.
			}
		},
		// The whole record is written on every save and read back as a whole: the shape mirrors the value
		// of the `note`/`sidebar` user option, so the panel gets its state from one place in both circuits.
		// Keys the record does not carry stay absent - the sidebar answers a missing key with an open block,
		// so turning it into `false` here would silently close the blocks.
		loadSidebarState() {
			const stored = readJson(SIDEBAR_STORAGE_KEY);
			if (stored === null) {
				return null;
			}
			const width = Number(stored.width);
			if (!Number.isFinite(width)) {
				return null;
			}
			const state = {
				width: Math.trunc(width),
				collapsed: stored.collapsed === 'Y'
			};
			if (stored.favoritesOpen === 'Y' || stored.favoritesOpen === 'N') {
				state.favoritesOpen = stored.favoritesOpen;
			}
			if (stored.collectionsOpen === 'Y' || stored.collectionsOpen === 'N') {
				state.collectionsOpen = stored.collectionsOpen;
			}
			return state;
		},
		saveSidebarState({
			width,
			collapsed,
			favoritesOpen,
			collectionsOpen
		}) {
			writeJson(SIDEBAR_STORAGE_KEY, {
				width: Number(width) || 0,
				collapsed: collapsed ? 'Y' : 'N',
				favoritesOpen: favoritesOpen ? 'Y' : 'N',
				collectionsOpen: collectionsOpen ? 'Y' : 'N'
			});
		}
	};

	const ThemeApi = {
		async save(theme) {
			const normalized = theme === 'dark' ? 'dark' : 'light';
			try {
				await main_core.ajax.runAction('main.userOption.saveOptions', {
					json: {
						newValues: [{
							c: 'note',
							n: 'theme',
							v: normalized
						}]
					}
				});
			} catch (error) {
				// Persistence failure must not break the toggle UX.
				// eslint-disable-next-line no-console
				console.warn('note.app: failed to save theme', error);
			}
		}
	};

	// Where a visitor's choice goes instead of the portal settings. The public circuit never calls
	// main.userOption.saveOptions: the action needs an authorized session, and the settings it writes
	// belong to employees.
	const PublicThemeApi = {
		async save(theme) {
			LocalPreferences.saveTheme(theme);
		}
	};

	// One place decides which store the theme goes to; the toggle itself knows nothing about circuits.
	function createThemeApi(publicMode = false) {
		return publicMode ? PublicThemeApi : ThemeApi;
	}

	// Which branches of the sidebar tree the reader left open. The browser's memory only: a remembered branch is
	// a convenience, and losing it - another browser, cleared storage, private mode - costs one click.
	//
	// Every operation reads the record, changes it and writes it back whole, inside try/catch: another tab may
	// have written in between, and a browser with storage switched off must give an empty tree, not break it.

	const TreeExpansionKind = Object.freeze({
		COLLECTION: 'c',
		DOCUMENT: 'd',
		SHARED: 's'
	});
	const VERSION = 1;
	// The server answers for at most this many branches in one call, so more would never be restored anyway.
	const TREE_EXPANSION_MAX_ENTRIES = 200;
	const KINDS = new Set(Object.values(TreeExpansionKind));
	function toPositiveInt(value) {
		const number = Number(value);
		return Number.isInteger(number) && number > 0 ? number : null;
	}
	function normalizeEntry(raw) {
		if (!main_core.Type.isPlainObject(raw) || !KINDS.has(raw.k)) {
			return null;
		}
		const collectionId = toPositiveInt(raw.c);
		const id = toPositiveInt(raw.id);
		if (collectionId === null || id === null) {
			return null;
		}
		if (raw.k === TreeExpansionKind.COLLECTION) {
			return collectionId === id ? {
				k: raw.k,
				c: collectionId,
				id,
				p: null
			} : null;
		}
		return {
			k: raw.k,
			c: collectionId,
			id,
			p: toPositiveInt(raw.p)
		};
	}
	function entryKey(entry) {
		return `${entry.k}:${entry.id}`;
	}
	function emptyState() {
		return {
			sharedOpen: false,
			items: []
		};
	}
	class TreeExpansionStorage {
		#key;
		#getStorage;
		constructor(key, getStorage = () => window.localStorage) {
			this.#key = key;
			this.#getStorage = getStorage;
		}
		read() {
			try {
				const raw = this.#getStorage().getItem(this.#key);
				if (!main_core.Type.isStringFilled(raw)) {
					return emptyState();
				}
				const parsed = JSON.parse(raw);
				if (!main_core.Type.isPlainObject(parsed) || parsed.v !== VERSION || !main_core.Type.isArray(parsed.items)) {
					return emptyState();
				}
				const byKey = new Map();
				for (const item of parsed.items) {
					const entry = normalizeEntry(item);
					if (entry !== null) {
						byKey.delete(entryKey(entry));
						byKey.set(entryKey(entry), entry);
					}
				}
				return {
					sharedOpen: parsed.sharedOpen === true,
					items: [...byKey.values()].slice(-TREE_EXPANSION_MAX_ENTRIES)
				};
			} catch {
				return emptyState();
			}
		}

		// Moves the entries to the end, the most recent place, in one write: a press with Alt remembers up to
		// the whole limit at once. Over the limit the oldest go.
		remember(entries) {
			const added = entries.map(entry => normalizeEntry(entry)).filter(Boolean);
			if (added.length === 0) {
				return;
			}
			this.#update(state => {
				const byKey = new Map(state.items.map(entry => [entryKey(entry), entry]));
				for (const entry of added) {
					byKey.delete(entryKey(entry));
					byKey.set(entryKey(entry), entry);
				}
				return {
					...state,
					items: [...byKey.values()].slice(-TREE_EXPANSION_MAX_ENTRIES)
				};
			});
		}

		// Only the kind and the id identify an entry, so a caller that no longer knows the parent can still forget.
		forget(entries) {
			const keys = new Set(entries.filter(entry => main_core.Type.isPlainObject(entry) && KINDS.has(entry.k) && toPositiveInt(entry.id) !== null).map(entry => `${entry.k}:${toPositiveInt(entry.id)}`));
			if (keys.size === 0) {
				return;
			}
			this.#update(state => ({
				...state,
				items: state.items.filter(entry => !keys.has(entryKey(entry)))
			}));
		}
		setSharedOpen(open) {
			this.#update(state => ({
				...state,
				sharedOpen: open === true
			}));
		}
		#update(change) {
			try {
				const next = change(this.read());
				this.#getStorage().setItem(this.#key, JSON.stringify({
					v: VERSION,
					sharedOpen: next.sharedOpen,
					items: next.items
				}));
			} catch {
				// Quota spent or storage switched off: the tree keeps working, it just forgets on reload.
			}
		}
	}

	// The key belongs to the reader: an employee by account, a visitor of a public link by the base the link
	// opens. Without either there is nobody to remember for.
	function createTreeExpansionStorage({
		publicMode,
		userId,
		publicCollectionId
	}, getStorage) {
		const owner = toPositiveInt(publicMode ? publicCollectionId : userId);
		if (owner === null) {
			return null;
		}
		return new TreeExpansionStorage(publicMode ? `note.public.tree.${owner}` : `note.tree.${owner}`, getStorage);
	}

	// The end of the public circuit: the link no longer gives access, and there is nothing left
	// to read behind the window. All three ways out of a `Dialog` are closed explicitly - each of them
	// permits closing by default (ui/install/js/ui/system/dialog/src/dialog.js:70,79,80), so a missed
	// option would silently leave the visitor in front of a dead interface.
	//
	// The wording is deliberately the same for every case: a disabled link, an expired one, a re-issued
	// one, an unknown token and a switched-off feature flag are indistinguishable from the outside,
	// so a visitor cannot tell "there never was such a link" from "the link was closed".
	const DIALOG_WIDTH$1 = 420;

	// The window stands over an empty shell and not over the article the visitor was reading: a revoke
	// arrives while the page is full, and a translucent overlay leaves the text readable underneath.
	// The mark is set on the root of the page, so a visitor who has read nothing
	// yet sees exactly the same thing as one who was interrupted mid-article.
	const CONTENT_HIDDEN_CLASS = 'note-public-access-denied-mode';
	let activeDialog = null;
	function showAccessDeniedDialog() {
		if (activeDialog) {
			return;
		}
		const content = main_core.Tag.render`
		<div class="note-public-access-denied" data-testid="note-public-access-denied">
			${main_core.Loc.getMessage('NOTE_APP_PUBLIC_ACCESS_DENIED_TEXT') || ''}
		</div>
	`;
		const dialog = new ui_system_dialog.Dialog({
			title: main_core.Loc.getMessage('NOTE_APP_PUBLIC_ACCESS_DENIED_TITLE') || '',
			content,
			hasOverlay: true,
			overlay: true,
			width: DIALOG_WIDTH$1,
			hasCloseButton: false,
			closeByClickOutside: false,
			closeByEsc: false
		});
		note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
		activeDialog = dialog;
		document.body?.classList.add(CONTENT_HIDDEN_CLASS);
		dialog.show();

		// `ui.system.dialog` draws the title but leaves the window itself unnamed.
		const container = content.closest('.popup-window');
		if (container) {
			main_core.Dom.attr(container, 'aria-label', main_core.Loc.getMessage('NOTE_APP_PUBLIC_ACCESS_DENIED_TITLE') || '');
		}
	}

	// Only the mount lifecycle uses this: the window itself is never taken off the screen by a visitor.
	function destroyAccessDeniedDialog() {
		if (!activeDialog) {
			return;
		}
		activeDialog.hide();
		activeDialog = null;
		document.body?.classList.remove(CONTENT_HIDDEN_CLASS);
	}

	// The three refusal codes of the public layer. Their source of truth is the server dictionary of
	// the public controllers; the frontend keeps them in this one place, and both the interception
	// below and the password window read them from here.
	const PASSWORD_REQUIRED_CODE = 'NOTE_EXTERNAL_ACCESS_PASSWORD_REQUIRED';
	const ACCESS_DENIED_CODE = 'NOTE_EXTERNAL_ACCESS_DENIED';
	const NOT_FOUND_CODE = 'NOTE_EXTERNAL_ACCESS_NOT_FOUND';

	// The confirming request of the password window answers with the very same codes, and it is
	// the window that reads its answer (the miss counter, the captcha verdict). Letting it through the
	// interception would make the window raise itself over its own refusal.
	const CONFIRM_ACTION = 'note.external.PasswordController.confirm';

	// The cheapest read of the circuit, used to ask the link what it thinks of this visitor now. The
	// answer of interest is the refusal, not the card: "the password is required" and "the link is gone"
	// are two different fates, and the filter of the public namespace is what tells them apart. Written
	// beside the codes it is asked about, so a rename of the action cannot leave the question behind.
	const ACCESS_PROBE_ACTION = 'note.external.CollectionController.get';

	/**
	 * The one place where a refusal of the public layer turns into a screen. The client publishes
	 * the refusal and repeats the interrupted request; which of the three codes means what is
	 * decided here, and every request of the circuit passes through this single point instead of
	 * repeating the check at each call site.
	 *
	 * The three codes are not three flavours of the same thing:
	 * - password required - the session has no confirmation (or has just lost it). The window goes over
	 *   whatever is on the screen, what was already read stays where it is, and the interrupted request
	 *   repeats itself once the password is right.
	 * - access denied - the link gives nothing any more. Uncloseable window, nothing repeats.
	 * - not found - NOT a loss of access. The shell and the tree stay on the screen, the visitor only
	 *   gets told this particular document is not there.
	 * - the tree is too large - NOT a loss of access either, and not a failure of the page: the knowledge
	 *   base is simply too big to draw the contents panel for. Everything else - the article, the list of
	 *   articles, the files - keeps working, so the visitor is told about the panel and nothing else.
	 */
	class PublicRefusalRouter {
		#requestPassword;
		#notifyNotFound;
		#notifyTreeTooLarge;
		// One confirmation for all the requests a single refusal wave interrupts: several failing at once
		// must raise one window, not one window each, and all of them wait for the same answer.
		#pendingConfirmation = null;
		constructor({
			requestPassword,
			notifyNotFound,
			notifyTreeTooLarge
		}) {
			this.#requestPassword = main_core.Type.isFunction(requestPassword) ? requestPassword : () => Promise.resolve(false);
			this.#notifyNotFound = main_core.Type.isFunction(notifyNotFound) ? notifyNotFound : () => {};
			this.#notifyTreeTooLarge = main_core.Type.isFunction(notifyTreeTooLarge) ? notifyTreeTooLarge : () => {};
		}
		handle(error, action) {
			if (action === CONFIRM_ACTION) {
				return note_client.REFUSAL_REJECT;
			}
			const codes = Array.isArray(error?.codes) ? error.codes : [];

			// Checked before the password: a revoked link answers "denied" and asking for a password over
			// it would send the visitor to type into a window that can no longer let him in.
			if (codes.includes(ACCESS_DENIED_CODE)) {
				showAccessDeniedDialog();
				return note_client.REFUSAL_REJECT;
			}
			if (codes.includes(NOT_FOUND_CODE)) {
				this.#notifyNotFound();
				return note_client.REFUSAL_REJECT;
			}
			if (codes.includes(note_client.EXTERNAL_ACCESS_TREE_TOO_LARGE_CODE)) {
				this.#notifyTreeTooLarge();
				return note_client.REFUSAL_REJECT;
			}
			if (!codes.includes(PASSWORD_REQUIRED_CODE)) {
				// Anything else - a network failure, a server error - is not ours: the caller reports it
				// the way it always did.
				return note_client.REFUSAL_REJECT;
			}
			return this.#confirmOnce();
		}
		#confirmOnce() {
			if (this.#pendingConfirmation) {
				return this.#pendingConfirmation;
			}
			const pending = Promise.resolve().then(() => this.#requestPassword()).then(isConfirmed => isConfirmed === true ? note_client.REFUSAL_RETRY : note_client.REFUSAL_REJECT).catch(() => note_client.REFUSAL_REJECT);
			this.#pendingConfirmation = pending;
			// Released only after the wave has settled, so a later refusal raises the window again
			// instead of reusing an answer that is already spent.
			void pending.then(() => {
				if (this.#pendingConfirmation === pending) {
					this.#pendingConfirmation = null;
				}
				return null;
			});
			return pending;
		}
	}

	// The application is mounted always: the panel is a half-empty skeleton with no real data (the mount
	// payload carries no names and no titles until the password is confirmed), the content area is empty, and
	// this window stands over it. That is an invariant and not a matter of looks - with the data in place the
	// window would be standing over an already unfolded table of contents.
	//
	// The window is also re-opened over what has already been read when the confirmation is lost: an
	// anonymous session breaking off is a normal event, not a failure. The theme and the panel state
	// survive it because they live in the browser and not on the portal.

	const CAPTCHA_IMAGE_URL = '/bitrix/tools/captcha.php?captcha_sid=';
	const DIALOG_WIDTH = 420;
	const PASSWORD_ERROR_ID = 'note-public-password-error';

	// The answer to a miss reports the captcha for the NEXT attempt, not for the one just
	// refused, so the field appears exactly when it becomes needed and the client asks nothing extra.
	// The threshold and the lifetime of the counter are known to the server alone; the client only reads
	// the verdict out of the refusal.
	function readCaptchaVerdict(error) {
		const sources = [];
		const errors = error?.response?.errors;
		if (Array.isArray(errors)) {
			errors.forEach(item => {
				if (main_core.Type.isPlainObject(item)) {
					sources.push(item, item.customData);
				}
			});
		}
		sources.push(error?.response?.data);
		const carrier = sources.find(source => main_core.Type.isPlainObject(source) && 'captchaRequired' in source);
		if (!carrier) {
			return {
				required: false,
				code: ''
			};
		}
		return {
			required: carrier.captchaRequired === true,
			code: main_core.Type.isStringFilled(carrier.captchaCode) ? carrier.captchaCode : ''
		};
	}

	// The error node of `ui.system.input` carries neither a test id nor an id of its own. The test id
	// keeps the outside check on the message the visitor really sees - the one inside the field - and
	// the id is what lets the field point at that message; `role="alert"` makes it spoken as it appears.
	function prepareFieldError(field, id) {
		const errorNode = field.querySelector('.ui-system-input-label.--error');
		if (errorNode) {
			main_core.Dom.attr(errorNode, {
				id,
				'data-testid': id,
				role: 'alert'
			});
		}
	}
	class PasswordDialog {
		#onConfirmed;
		#onDenied;
		#dialog = null;
		#nodes = null;
		#passwordInput = null;
		#captchaInput = null;
		#submit = null;
		#captchaCode = '';
		#isSending = false;
		#passwordNode = null;
		constructor({
			onConfirmed,
			onDenied
		}) {
			this.#onConfirmed = main_core.Type.isFunction(onConfirmed) ? onConfirmed : () => {};

			// The end of the road: the link died while the visitor was typing. Told outwards so the
			// requests waiting for a confirmation stop waiting instead of hanging behind a dead window.
			this.#onDenied = main_core.Type.isFunction(onDenied) ? onDenied : () => {};
		}
		isOpen() {
			return this.#dialog !== null;
		}
		open() {
			if (this.#dialog) {
				return;
			}
			const nodes = this.#render();
			this.#submit = new ui_buttons.Button({
				text: main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_SUBMIT') || '',
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					testid: 'note-public-password-submit'
				},
				onclick: () => {
					void this.#confirm();
				}
			});

			// Every way out of the window is closed, exactly as in the access-denied one and for the same
			// reason: behind it there is nothing to use. At the mount the shell is an empty skeleton, and
			// when the window comes back mid-reading the confirmation is already gone - the pages still on
			// the screen load nothing and every click ends in a refusal. A dismissible window turned that
			// into an interface that looks alive and answers nothing. The browser itself is untouched: the
			// address bar, the back button and the tab stay in the visitor's hands.
			this.#dialog = new ui_system_dialog.Dialog({
				title: main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_TITLE') || '',
				content: nodes.root,
				hasOverlay: true,
				overlay: true,
				width: DIALOG_WIDTH,
				hasCloseButton: false,
				closeByEsc: false,
				closeByClickOutside: false,
				centerButtons: [this.#submit]
			});
			this.#nodes = nodes;
			// The theme class lands on the whole `.popup-window`, so the fields inside it follow the
			// context along with the rest of the window.
			note_ui_themeContext.NoteThemeContext.themeDialog(this.#dialog, nodes.root);
			this.#dialog.show();

			// `ui.system.dialog` shows the title but leaves the window itself unnamed; the name is put on
			// the container the same way the sharing popup does it.
			const container = nodes.root.closest('.popup-window');
			if (container) {
				main_core.Dom.attr(container, 'aria-label', main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_TITLE') || '');
			}
			setTimeout(() => {
				this.#passwordInput?.focus();
			}, 0);
		}
		close() {
			if (!this.#dialog) {
				return;
			}
			this.#dialog.hide();
			this.#dialog = null;
			this.#passwordInput?.destroy();
			this.#captchaInput?.destroy();
			this.#passwordInput = null;
			this.#captchaInput = null;
			this.#submit = null;
			this.#nodes = null;
			this.#passwordNode = null;
			this.#captchaCode = '';
			this.#isSending = false;
		}
		#render() {
			// The eye is wanted here, unlike in the sharing popup: the visitor types the password by hand
			// from whatever he was given and has to be able to check himself.
			this.#passwordInput = new ui_system_input.PasswordInput({
				placeholder: main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_PLACEHOLDER') || '',
				ariaLabel: main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_PLACEHOLDER') || '',
				size: ui_system_input.InputSize.Lg,
				design: ui_system_input.InputDesign.Grey,
				dataTestId: 'note-public-password-input',
				onInput: () => {
					this.#clearErrors();
				}
			});
			this.#captchaInput = new ui_system_input.Input({
				placeholder: main_core.Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_PLACEHOLDER') || '',
				ariaLabel: main_core.Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_PLACEHOLDER') || '',
				size: ui_system_input.InputSize.Lg,
				design: ui_system_input.InputDesign.Grey,
				stretched: true,
				dataTestId: 'note-public-captcha-input',
				onInput: () => {
					this.#clearErrors();
				}
			});
			const passwordField = main_core.Tag.render`
			<div class="note-public-password-field">${this.#passwordInput.render()}</div>
		`;
			prepareFieldError(passwordField, PASSWORD_ERROR_ID);

			// The field of `ui.system.input` takes neither an autofill hint nor a validity state through
			// its options, so both are put on the control itself.
			this.#passwordNode = passwordField.querySelector('.ui-system-input-value');
			if (this.#passwordNode) {
				main_core.Dom.attr(this.#passwordNode, {
					autocomplete: 'current-password',
					'aria-describedby': PASSWORD_ERROR_ID
				});
			}
			const captchaImage = main_core.Tag.render`
			<img class="note-public-captcha-image" alt="${main_core.Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_IMAGE_ALT') || ''}" />
		`;
			const captchaBlock = main_core.Tag.render`
			<div class="note-public-password-captcha" data-testid="note-public-password-captcha">
				${captchaImage}
				${this.#captchaInput.render()}
			</div>
		`;
			// The line under the window is left for what the field cannot carry: a failure to check the
			// password at all, not a wrong password.
			const notice = main_core.Tag.render`
			<div class="note-public-password-notice" role="alert" data-testid="note-public-password-notice"></div>
		`;
			const root = main_core.Tag.render`
			<div class="note-public-password-dialog" data-testid="note-public-password-dialog">
				<div class="note-public-password-hint" data-testid="note-public-password-hint">
					${main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_HINT') || ''}
				</div>
				${passwordField}
				${captchaBlock}
				${notice}
			</div>
		`;
			main_core.Dom.style(captchaBlock, 'display', 'none');
			main_core.Dom.style(notice, 'display', 'none');
			main_core.Event.bind(root, 'keydown', event => {
				// Only from the fields themselves: the eye and the other buttons answer Enter with a click
				// of their own.
				if (event.key === 'Enter' && event.target?.tagName === 'INPUT') {
					void this.#confirm();
				}
			});
			return {
				root,
				passwordField,
				captchaBlock,
				captchaImage,
				notice
			};
		}
		async #confirm() {
			if (!this.#nodes || this.#isSending) {
				return;
			}
			const password = String(this.#passwordInput?.getValue() || '');
			if (password === '') {
				this.#showFieldError(main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_EMPTY') || '');
				return;
			}

			// The password goes nowhere but into this action: it is not written into the state, not put
			// into the browser storage and not repeated in any other request. The token of the link is
			// not passed here either - the client adds the scope to every public action itself.
			const data = {
				password
			};
			if (this.#captchaCode !== '') {
				data.captchaCode = this.#captchaCode;
				data.captchaWord = String(this.#captchaInput?.getValue() || '');
			}
			this.#setSending(true);
			try {
				await note_client.getNoteClient().run(CONFIRM_ACTION, data);
			} catch (error) {
				this.#setSending(false);
				this.#handleRefusal(error);
				return;
			}
			this.#setSending(false);

			// The window only reports the success outwards: filling the shell is owned by the application
			// root, and the window loads no data of its own.
			this.close();
			this.#onConfirmed();
		}
		#handleRefusal(error) {
			const codes = Array.isArray(error?.codes) ? error.codes : [];
			if (codes.includes(ACCESS_DENIED_CODE)) {
				this.close();
				showAccessDeniedDialog();
				this.#onDenied();
				return;
			}
			if (!codes.includes(PASSWORD_REQUIRED_CODE)) {
				// Not a verdict on what was typed: the check itself did not happen, so the message stands
				// beside the form and not under the field.
				this.#showNotice(main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_FAILED') || '');
				return;
			}
			this.#showNotice('');
			this.#showFieldError(main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_WRONG') || '');
			this.#applyCaptchaVerdict(readCaptchaVerdict(error));
		}
		#applyCaptchaVerdict({
			required,
			code
		}) {
			if (!this.#nodes) {
				return;
			}
			if (!required) {
				this.#hideCaptcha();
				return;
			}
			if (code === '') {
				// The check is demanded but its picture was not issued, so there is nothing to type. The
				// visitor is told the check did not happen instead of being blamed for the password.
				this.#hideCaptcha();
				this.#showFieldError('');
				this.#showNotice(main_core.Loc.getMessage('NOTE_APP_PUBLIC_PASSWORD_FAILED') || '');
				return;
			}
			const wasHidden = this.#captchaCode === '';
			this.#captchaCode = code;
			this.#captchaInput?.setValue('');
			this.#nodes.captchaImage.setAttribute('src', CAPTCHA_IMAGE_URL + encodeURIComponent(code));
			main_core.Dom.style(this.#nodes.captchaBlock, 'display', '');

			// The block appears in answer to a refusal, far from the focus, so its arrival is spoken.
			if (wasHidden) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('NOTE_APP_PUBLIC_CAPTCHA_APPEARED') || '');
			}
		}
		#hideCaptcha() {
			this.#captchaCode = '';
			this.#captchaInput?.setValue('');
			main_core.Dom.style(this.#nodes.captchaBlock, 'display', 'none');
		}

		// The button carries the whole state of the request: while it waits, it neither reacts nor looks
		// ready to be pressed again.
		#setSending(isSending) {
			this.#isSending = isSending;
			this.#submit?.setWaiting(isSending);
		}
		#showFieldError(text) {
			this.#passwordInput?.setError(text);
			if (this.#passwordNode) {
				main_core.Dom.attr(this.#passwordNode, 'aria-invalid', text === '' ? null : 'true');
			}
		}
		#showNotice(text) {
			if (!this.#nodes) {
				return;
			}
			this.#nodes.notice.textContent = text;
			main_core.Dom.style(this.#nodes.notice, 'display', text === '' ? 'none' : '');
		}
		#clearErrors() {
			this.#showFieldError('');
			this.#showNotice('');
		}
	}

	// The knowledge base is too large for the contents panel, and that is all the visitor is told: the
	// article he came for is on the screen, and the tab of all articles pages through the same base.
	function showTreeTooLargeNotification()
	{
		const content = main_core.Loc.getMessage('NOTE_APP_PUBLIC_TREE_TOO_LARGE') || '';
		if (content !== '')
		{
			note_ui_notify.notify({ content, position: 'top-right' });
		}
	}

	// Work that does not exist in the combat circuit: there the subscription is raised by the
	// `pull` prolog of the portal page, and for a zero user it is not raised at all. So the public page
	// raises its own client, with the channel configuration the server put into the mount data
	// (`pullConfig`).
	//
	// The configuration is passed into `start()` as a plain object on purpose: the client then keeps it
	// as is and asks the server for nothing (`pull.config.get` is a method for an authorized caller and
	// would be refused). The same reason forbids `extendWatch` here - no tags are ever queued.
	const MODULE_ID = 'note';

	// The only message the public circuit listens to. The link record id travels in the payload as a service
	// field and is NOT compared: the client is not given that id (the mount payload does not hand it over), and
	// the subscription runs over the channel tag the server built from the same id - a command addressed
	// elsewhere does not arrive here. The command of one's own channel is a sufficient condition.
	const PUBLIC_REVOKE_COMMAND = 'externalAccessRevoked';
	function isUsableConfig(config) {
		return main_core.Type.isPlainObject(config) && main_core.Type.isPlainObject(config.server) && main_core.Type.isPlainObject(config.channels) && Object.keys(config.channels).length > 0;
	}
	class PublicPullSubscription {
		#config = null;
		#onRevoked;
		#client = null;
		#unsubscribe = null;
		constructor({
			pullConfig,
			onRevoked
		}) {
			this.#config = isUsableConfig(pullConfig) ? pullConfig : null;
			this.#onRevoked = main_core.Type.isFunction(onRevoked) ? onRevoked : () => {};
		}

		// Without a configuration there is simply no live channel: the `pull` module can be switched off
		// on the portal, and then the visitor reads the base without live updates instead of seeing an
		// error. The revoke still closes the access on the server side at his next request.
		hasChannel() {
			return this.#config !== null;
		}
		start() {
			if (this.#client || !this.#config) {
				return;
			}
			const config = this.#config;
			this.#client = new pull_client.PullClient({
				serverEnabled: true,
				// An anonymous reader: there is no account behind the page, so there is no storage of
				// the pull client either (it is keyed by the user) and no session to restore.
				userId: 0,
				skipStorageInit: true,
				skipCheckRevision: true,
				// Must match the configuration handed over, otherwise the client considers it stale and
				// goes to the server for a fresh one.
				configTimestamp: Number(config.server.config_timestamp) || 0
			});
			this.#unsubscribe = this.#client.subscribe({
				type: pull_client.PullClient.SubscriptionType.Server,
				moduleId: MODULE_ID,
				callback: data => {
					if (data?.command === PUBLIC_REVOKE_COMMAND) {
						this.#onRevoked();
					}
				}
			});

			// A shallow copy: `start()` deletes the service key from the object it is given.
			const startResult = this.#client.start({
				...config,
				skipReconnectToLastSession: true
			});
			if (main_core.Type.isObject(startResult) && main_core.Type.isFunction(startResult.catch)) {
				// A push server that did not answer is not the visitor's business and not an error of
				// the page: he keeps reading, only without live updates.
				startResult.catch(() => {});
			}
		}
		stop() {
			if (main_core.Type.isFunction(this.#unsubscribe)) {
				this.#unsubscribe();
			}
			this.#unsubscribe = null;
			if (this.#client) {
				this.#client.stop(pull_client.PullClient.CloseReasons.MANUAL, 'public circuit unmounted');
				this.#client = null;
			}
		}
	}

	const DocumentWidthApi = {
		async save(fullWidth) {
			try {
				await main_core.ajax.runAction('main.userOption.saveOptions', {
					json: {
						newValues: [{
							c: 'note',
							n: 'document_full_width',
							v: fullWidth ? 'Y' : 'N'
						}]
					}
				});
			} catch (error) {
				// Persistence failure must not break the toggle UX.
				// eslint-disable-next-line no-console
				console.warn('note.app: failed to save document width', error);
			}
		}
	};

	// Where a visitor's choice goes instead of the portal settings. The public circuit never calls
	// main.userOption.saveOptions: the action needs an authorized session, and the settings it writes
	// belong to employees.
	const PublicDocumentWidthApi = {
		async save(fullWidth) {
			LocalPreferences.saveDocumentFullWidth(fullWidth);
		}
	};

	// One place decides which store the width goes to; the toggle itself knows nothing about circuits.
	function createDocumentWidthApi(publicMode = false) {
		return publicMode ? PublicDocumentWidthApi : DocumentWidthApi;
	}

	/**
	 * ALG-02. Navigation state of the page as the native shell sees it: depth of history since the app
	 * was mounted, the registry of layers that take a back press instead of the history, and the
	 * acknowledgement of a press by its number.
	 *
	 * Nothing is imported here on purpose: resolving a back press is the one piece of this feature that
	 * has to be readable — and testable — on its own.
	 */
	class NoteNavigationState {
		// Own counter, not `history.state.position`: that one is absolute and the mobile entry point
		// zeroes it by rewriting the address before the app starts.
		#depth = 0;
		#layers = [];
		#lastAckedPressId = 0;
		// The `afterEach` of the router fires on every navigation, our own step back included. Without
		// this flag that step would decrement the depth and immediately add it back, the depth would
		// never reach zero, and a back press on the first page would never close the screen.
		#pendingBack = false;
		#emit;
		#goBack;

		/**
		 * @param emit receives the payload of `note:navigation:state`.
		 * @param goBack steps one entry back in the history of the page.
		 */
		constructor({
			emit,
			goBack
		} = {}) {
			this.#emit = emit ?? (() => {});
			this.#goBack = goBack ?? (() => {});
		}

		/**
		 * A layer that occupies the screen or blocks the content under it: the drawer of the sidebar and
		 * the panel of the version history, and nothing else.
		 *
		 * @param id identity of the layer, so a repeated open does not stack it twice.
		 * @param close what the back press calls to take this layer off.
		 */
		openLayer(id, close) {
			if (!id || !close || this.#indexOfLayer(id) !== -1) {
				return;
			}
			this.#layers.push({
				id,
				close
			});
			this.#publish(null);
		}
		closeLayer(id) {
			const index = this.#indexOfLayer(id);
			if (index === -1) {
				return;
			}
			this.#layers.splice(index, 1);
			this.#publish(null);
		}

		/**
		 * `note:navigation:back` of EVENT-02: one press is one action.
		 */
		handleBackPress(pressId) {
			const id = Number(pressId);
			if (!Number.isFinite(id) || id <= this.#lastAckedPressId) {
				return;
			}
			this.#lastAckedPressId = id;
			if (this.#layers.length > 0) {
				this.#closeTopLayer();
				this.#publish(id);
				return;
			}
			if (this.#depth > 0) {
				this.#depth -= 1;
				this.#pendingBack = true;
				// The state is published by the route handler this call leads to.
				this.#goBack();
				return;
			}

			// Nothing to do here: the shell closes its own screen.
			this.#publish(id);
		}

		/**
		 * @param replaced the navigation replaced the current entry, so it is no step.
		 * @param failure the navigation did not happen.
		 */
		handleRouteChange({
			replaced,
			failure
		} = {}) {
			if (this.#pendingBack) {
				this.#pendingBack = false;
				if (failure) {
					// The step did not happen, put it back.
					this.#depth += 1;
				}
				this.#publish(this.#lastAckedPressId);
				return;
			}
			if (failure) {
				return;
			}

			// A replace is no step: the anchors of the headings, the way home when the access is revoked,
			// the redirect of the welcome page.
			if (replaced === true) {
				return;
			}
			this.#depth += 1;
			this.#publish(null);
		}
		#indexOfLayer(id) {
			return this.#layers.findIndex(layer => layer.id === id);
		}

		// The layer leaves the registry before it is told to close: closing it takes the same path back
		// here (the watcher of the component), and a layer still in the stack would be taken off twice.
		#closeTopLayer() {
			const layer = this.#layers.pop();
			if (!layer) {
				return;
			}
			layer.close();
		}

		// EVENT-01, `note:navigation:state`: these three fields and nothing else.
		#publish(ackId) {
			this.#emit({
				hasLayer: this.#layers.length > 0,
				canGoBack: this.#depth > 0,
				ackId
			});
		}
	}

	// The public read action. The knowledge base is not a parameter of it: the scope of the link
	// is one base, and the document outside that scope answers "not found" like anything else.
	const PUBLIC_ACTION_DOCUMENT = 'note.external.DocumentController.get';
	class RouteDocumentResolver {
		#inFlightById = new Map();

		// The application builds the resolver itself, so the client comes from the module point.
		#client = note_client.getNoteClient();
		#publicMode = false;

		// The base the link leads to. The public answer carries no knowledge base of its own,
		// and the only one it can be is this one.
		#publicCollectionId = 0;
		constructor({
			publicMode = false,
			collectionId = 0
		} = {}) {
			this.#publicMode = publicMode === true;
			this.#publicCollectionId = this.#toPositiveInt(collectionId) ?? 0;
		}
		async resolve(docId, {
			fullContext = false
		} = {}) {
			const normalizedDocId = this.#toPositiveInt(docId);
			if (normalizedDocId === null) {
				return this.#emptyResult('not_found');
			}

			// A copy made in this tab may still be getting its collaborative state: read before that, it would
			// come back as bare markdown and its opening would start a baseline of its own next to the genesis.
			await note_editor.waitForDuplicateGenesis(normalizedDocId);
			try {
				// A visitor has no full opening context and needs none: views, the last change with its
				// author, subscriptions and favorites are exactly what the public answer does not carry,
				// and the breadcrumbs the client builds from the tree itself.
				if (fullContext && !this.#publicMode) {
					return await this.#resolveWithOpenContext(normalizedDocId);
				}
				const document = await this.#getDocument(normalizedDocId);
				if (!document) {
					return this.#emptyResult('not_found');
				}
				return {
					status: 'ready',
					document,
					ancestors: document.ancestors,
					openContext: null,
					errorMessage: ''
				};
			} catch (error) {
				// A refusal by rights is the only failure the page turns into an actionable screen, so it
				// is taken from the machine code alone — never from a message or a transport failure.
				if (error?.code === note_client.ACCESS_DENIED_CODE) {
					return this.#emptyResult('access_denied');
				}
				const message = main_core.Type.isStringFilled(error?.message) ? error.message : '';
				return {
					...this.#emptyResult('error'),
					errorMessage: message
				};
			}
		}
		async #resolveWithOpenContext(docId) {
			const context = await this.#client.run('note.infrastructure.DocumentController.getOpenContext', {
				id: docId
			});
			if (!main_core.Type.isPlainObject(context)) {
				return this.#emptyResult('not_found');
			}

			// The open context answers with the document, and how much lies inside it is part of that
			// answer - the level itself is read later, on demand. The fields are taken from the document
			// the context carries; a context that names them beside it is honoured too, and a field
			// missing from both leaves the document as it came.
			const rawDocument = main_core.Type.isPlainObject(context.document) ? context.document : {};
			const document = this.#normalizeDocument({
				...rawDocument,
				childCount: Number(rawDocument.childCount ?? context.childCount) || 0,
				hasChildren: (rawDocument.hasChildren ?? context.hasChildren) === true,
				trashedAt: rawDocument.trashedAt ?? context.trashedAt ?? null,
				trashExpiresAt: rawDocument.trashExpiresAt ?? context.trashExpiresAt ?? null
			});
			if (!document) {
				return this.#emptyResult('not_found');
			}
			return {
				status: 'ready',
				document,
				ancestors: document.ancestors,
				openContext: context,
				errorMessage: ''
			};
		}
		#emptyResult(status) {
			return {
				status,
				document: null,
				ancestors: [],
				openContext: null,
				errorMessage: ''
			};
		}
		async #getDocument(docId) {
			if (this.#inFlightById.has(docId)) {
				return this.#inFlightById.get(docId);
			}
			let request = null;
			request = (async () => {
				try {
					if (this.#publicMode) {
						return this.#normalizePublicDocument(await this.#client.run(PUBLIC_ACTION_DOCUMENT, {
							documentId: docId
						}));
					}
					const document = await this.#client.run('note.infrastructure.DocumentController.get', {
						id: docId
					});
					return this.#normalizeDocument(document ?? null);
				} finally {
					if (this.#inFlightById.get(docId) === request) {
						this.#inFlightById.delete(docId);
					}
				}
			})();
			this.#inFlightById.set(docId, request);
			return request;
		}

		// The white list of the public answer is narrower than the combat one on purpose, so the fields
		// the page reads are substituted rather than guessed from their absence: the base is the base of
		// the link, the rights are false (the dictionary of a visitor is all-false), and the
		// breadcrumbs stay empty - the client builds them from the tree.
		#normalizePublicDocument(row) {
			if (!main_core.Type.isPlainObject(row)) {
				return null;
			}
			return this.#normalizeDocument({
				...row,
				collectionId: this.#publicCollectionId,
				canEdit: false,
				canEditCollection: false,
				ancestors: []
			});
		}
		#normalizeDocument(row) {
			if (!main_core.Type.isPlainObject(row)) {
				return null;
			}
			const id = this.#toPositiveInt(row.id);
			if (id === null) {
				return null;
			}
			const sharedAccess = Boolean(row.sharedAccess);
			const isTrashed = Boolean(row.isTrashed);
			// A template comes without its base: the system base of templates is not shown to anyone.
			const isTemplate = row.isTemplate === true;
			const collectionId = this.#toPositiveInt(row.collectionId);
			if (collectionId === null && !sharedAccess && !isTrashed && !isTemplate) {
				return null;
			}
			const markdown = main_core.Type.isArray(row.markdown) || main_core.Type.isPlainObject(row.markdown) || main_core.Type.isString(row.markdown) ? row.markdown : null;
			return {
				...row,
				id,
				collectionId: collectionId ?? 0,
				// Container id of a shared document: keys its branch in the accessible-tree namespace.
				// Reported apart from collectionId, which stays absent so the breadcrumb container is
				// rendered as plain text.
				sharedCollectionId: this.#toPositiveInt(row.sharedCollectionId) ?? 0,
				collectionTitle: String(row.collectionTitle ?? ''),
				ancestors: this.#normalizeAncestors(row.ancestors),
				canEdit: Boolean(row.canEdit),
				canEditCollection: Boolean(row.canEditCollection),
				sharedAccess,
				parentId: this.#toNullableInt(row.parentId),
				title: String(row.title ?? ''),
				markdown,
				position: this.#toInt(row.position) ?? 0,
				isArchived: Boolean(row.isArchived),
				archivedAt: typeof row.archivedAt === 'string' && row.archivedAt !== '' ? row.archivedAt : null,
				isTrashed,
				trashedAt: typeof row.trashedAt === 'string' && row.trashedAt !== '' ? row.trashedAt : null,
				isOrphan: Boolean(row.isOrphan),
				canRestore: Boolean(row.canRestore),
				views: this.#normalizeViews(row.views),
				lastChange: this.#normalizeLastChange(row.lastChange),
				subscription: this.#normalizeSubscription(row.subscription),
				// The files map rides along as the server built it; an answer without it resolves every file.
				files: main_core.Type.isPlainObject(row.files) ? row.files : null
			};
		}

		// Bell state bundled with the bootstrap payload (see DocumentSubscriptionStateResolver) — the
		// subscription bell adopts this instead of its own getState request on mount.
		#normalizeSubscription(value) {
			if (!main_core.Type.isPlainObject(value)) {
				return null;
			}
			return {
				subscribed: Boolean(value.subscribed),
				mode: typeof value.mode === 'string' ? value.mode : null,
				muted: Boolean(value.muted),
				inherited: Boolean(value.inherited),
				inheritedSource: typeof value.inheritedSource === 'string' ? value.inheritedSource : null,
				inheritedTitle: typeof value.inheritedTitle === 'string' ? value.inheritedTitle : ''
			};
		}

		// [#2] `{ authors: [{id,name,avatar}], time: <ISO 8601 string> } | null` — feeds
		// note.ui.document-history's ActivityLineComponent chip (see note.editor's `lastChange`
		// state/prop). Missing authors or an unparsable time both collapse to null: the chip's own
		// `hasChipInfo` check treats a partial snapshot the same as "nothing to show yet".
		#normalizeLastChange(value) {
			if (!main_core.Type.isPlainObject(value)) {
				return null;
			}
			const rawAuthors = Array.isArray(value.authors) ? value.authors : [];
			const authors = [];
			for (const author of rawAuthors) {
				if (!main_core.Type.isPlainObject(author)) {
					continue;
				}
				const id = this.#toPositiveInt(author.id);
				if (id === null) {
					continue;
				}
				authors.push({
					id,
					name: String(author.name ?? ''),
					avatar: author.avatar || null,
					// Server identity color (matches the caret / timeline) — keep it so the bootstrap chip
					// avatar isn't the palette fallback.
					color: author.color || null
				});
			}
			const time = typeof value.time === 'string' ? value.time : '';
			if (authors.length === 0 || time === '') {
				return null;
			}
			return {
				authors,
				time
			};
		}
		#normalizeViews(value) {
			if (!main_core.Type.isPlainObject(value)) {
				return null;
			}
			const viewers = Array.isArray(value.viewers) ? value.viewers : [];
			const normalizedViewers = [];
			for (const viewer of viewers) {
				if (!main_core.Type.isPlainObject(viewer)) {
					continue;
				}
				const userId = this.#toPositiveInt(viewer.userId);
				if (userId === null) {
					continue;
				}
				normalizedViewers.push({
					userId,
					name: String(viewer.name ?? ''),
					avatar: viewer.avatar || null,
					// Server identity color (matches the caret / avatar stack) — keep it so bootstrap
					// viewers aren't palette-colored while live/paginated rows use the real color.
					color: viewer.color || null,
					viewedAt: typeof viewer.viewedAt === 'string' ? viewer.viewedAt : ''
				});
			}
			return {
				uniqueCount: Number.isInteger(value.uniqueCount) ? value.uniqueCount : normalizedViewers.length,
				viewers: normalizedViewers
			};
		}
		#normalizeAncestors(value) {
			if (!Array.isArray(value)) {
				return [];
			}
			const result = [];
			for (const item of value) {
				if (!main_core.Type.isPlainObject(item)) {
					continue;
				}
				const id = this.#toPositiveInt(item.id);
				if (id === null) {
					continue;
				}
				result.push({
					id,
					title: String(item.title ?? ''),
					// A response without the field must not wipe an emoji the page already shows.
					...('emoji' in item ? {
						emoji: main_core.Type.isStringFilled(item.emoji) ? item.emoji : null
					} : {})
				});
			}
			return result;
		}
		#toInt(value) {
			const parsed = Number(value);
			if (!Number.isFinite(parsed)) {
				return null;
			}
			return Math.trunc(parsed);
		}
		#toPositiveInt(value) {
			const normalized = this.#toInt(value);
			return normalized !== null && normalized > 0 ? normalized : null;
		}
		#toNullableInt(value) {
			if (value === null || value === undefined || value === '') {
				return null;
			}
			return this.#toInt(value);
		}
	}

	const NAVIGATION_TIMEOUT_MS = 15000;
	// Moves learned while one article is opened; beyond this its route reads the path anew instead.
	const MOVES_LIMIT = 50;

	function normalizeHash(hash)
	{
		const value = main_core.Type.isString(hash) ? hash.trim() : '';
		if (value === '' || value === '#')
		{
			return '';
		}

		return value.startsWith('#') ? value : `#${value}`;
	}

	class DocumentLinkNavigation
	{
		#resolver;
		#chooseFullContext;
		#push;
		#notifyUnavailable;
		#reportViewed;
		#isNavigationFailure;
		#timeoutMs;
		#latestAttemptId = 0;
		#activeAttempt = null;
		#prepared = null;
		// The moves learned from the start of the latest opening until its route takes them: the article is
		// read while another one is on screen, and a move of it (or of what it lies in) concerns no article of
		// the route yet. They are handed to the route of that article once it starts to load.
		#moves = { attemptId: 0, documentId: 0, items: [], overflowed: false };

		constructor(options)
		{
			this.#resolver = options.resolver;
			this.#chooseFullContext = options.chooseFullContext;
			this.#push = options.push;
			this.#notifyUnavailable = options.notifyUnavailable;
			this.#reportViewed = options.reportViewed;
			this.#isNavigationFailure = options.isNavigationFailure ?? ui_vue3_router.isNavigationFailure;
			this.#timeoutMs = main_core.Type.isNumber(options.timeoutMs) && Number.isFinite(options.timeoutMs)
				? Math.max(0, Number(options.timeoutMs))
				: NAVIGATION_TIMEOUT_MS
			;
		}

		async openInternalDocument(target)
		{
			const documentId = Number(target?.id);
			if (!Number.isInteger(documentId) || documentId <= 0)
			{
				return 'rejected';
			}

			const hash = normalizeHash(target?.hash);
			const attempt = this.#beginAttempt(documentId, hash);
			const outcome = await this.#resolve(attempt);

			if (outcome.status === 'cancelled')
			{
				return 'stale';
			}

			if (outcome.status === 'timeout')
			{
				this.#notifyUnavailable();

				return 'rejected';
			}

			if (attempt.id !== this.#latestAttemptId)
			{
				return 'stale';
			}

			const resolvedStatus = outcome.status === 'resolved' ? outcome.result.status : null;
			// A refusal by rights travels to the document address just like a ready one — the page owns the
			// screen shown there. Everything else keeps the notification and stays where it is.
			if (resolvedStatus !== 'ready' && resolvedStatus !== 'access_denied')
			{
				this.#notifyUnavailable();
				this.#cancelAttemptIfCurrent(attempt.id);

				return 'rejected';
			}

			if (!this.#activeAttempt || this.#activeAttempt.id !== attempt.id)
			{
				return 'stale';
			}

			this.#activeAttempt.phase = 'navigating';
			this.#prepared = {
				attemptId: attempt.id,
				documentId,
				hash,
				result: outcome.result,
			};

			let navigationResult = null;
			try
			{
				navigationResult = await this.#push({
					name: 'document',
					params: { id: documentId },
					...(hash === '' ? {} : { hash }),
				});
			}
			catch
			{
				this.#cancelAttemptIfCurrent(attempt.id);

				return 'rejected';
			}

			if (this.#isNavigationFailure(navigationResult))
			{
				this.#cancelAttemptIfCurrent(attempt.id);

				return 'rejected';
			}

			if (attempt.id !== this.#latestAttemptId)
			{
				return 'stale';
			}

			if (resolvedStatus === 'ready')
			{
				this.#reportViewed();
			}

			this.#clearAttempt(attempt.id);

			return 'opened';
		}

		onRouteAfterEach(to, failure = null)
		{
			const attempt = this.#activeAttempt;
			if (
				!failure
				&& attempt?.phase === 'navigating'
				&& Number(to?.params?.id) === attempt.documentId
				&& normalizeHash(to?.hash) === attempt.hash
			)
			{
				return { kind: 'own_navigation', attemptId: attempt.id };
			}

			this.cancelActiveAttempt();

			return { kind: 'foreign_or_failed_navigation', attemptId: null };
		}

		finalizeRouteSync(attemptId)
		{
			if (attemptId !== null && this.#prepared?.attemptId === attemptId)
			{
				this.#prepared = null;
			}
		}

		consumePrepared(documentId, hash)
		{
			const prepared = this.#prepared;
			if (
				!prepared
				|| prepared.attemptId !== this.#latestAttemptId
				|| prepared.documentId !== Number(documentId)
				|| prepared.hash !== normalizeHash(hash)
			)
			{
				return null;
			}

			this.#prepared = null;

			return prepared.result;
		}

		cancelActiveAttempt()
		{
			this.#latestAttemptId += 1;
			this.#settleActiveAttempt({ status: 'cancelled' });
			this.#activeAttempt = null;
			this.#prepared = null;
			this.#dropMoves();
		}

		// The payload of a move of an article. Kept while an article is being opened, for its route.
		rememberMove(payload)
		{
			const moves = this.#moves;
			const opening = this.#activeAttempt !== null || this.#prepared !== null;
			if (!opening || moves.attemptId !== this.#latestAttemptId)
			{
				return;
			}

			if (moves.overflowed)
			{
				return;
			}

			if (moves.items.length >= MOVES_LIMIT)
			{
				moves.items = [];
				moves.overflowed = true;

				return;
			}

			moves.items = [...moves.items, payload];
		}

		// The moves learned while the article was opened, once, for the route of that article. `overflowed`:
		// more were learned than kept, and the move of the article may be among those lost.
		takeMoves(documentId)
		{
			const moves = this.#moves;
			if (moves.attemptId !== this.#latestAttemptId || moves.documentId !== Number(documentId))
			{
				return { items: [], overflowed: false };
			}

			const { items, overflowed } = moves;
			this.#dropMoves();

			return { items, overflowed };
		}

		#dropMoves()
		{
			this.#moves = { attemptId: 0, documentId: 0, items: [], overflowed: false };
		}

		#beginAttempt(documentId, hash)
		{
			this.cancelActiveAttempt();
			const attempt = {
				id: ++this.#latestAttemptId,
				documentId,
				hash,
				phase: 'resolving',
				timer: null,
				settle: null,
			};
			this.#activeAttempt = attempt;
			this.#moves = { attemptId: attempt.id, documentId, items: [], overflowed: false };

			return attempt;
		}

		#resolve(attempt)
		{
			return new Promise((resolve) => {
				const activeAttempt = this.#activeAttempt;
				if (!activeAttempt || activeAttempt.id !== attempt.id)
				{
					resolve({ status: 'cancelled' });

					return;
				}

				activeAttempt.settle = resolve;
				activeAttempt.timer = setTimeout(() => {
					if (this.#activeAttempt?.id !== attempt.id)
					{
						return;
					}

					this.#settleActiveAttempt({ status: 'timeout' });
					this.#latestAttemptId += 1;
					this.#activeAttempt = null;
					this.#prepared = null;
				}, this.#timeoutMs);

				void this.#resolver
					.resolve(attempt.documentId, {
						fullContext: Boolean(this.#chooseFullContext(attempt.documentId)),
					})
					.then(
						(result) => this.#settleAttempt(attempt.id, { status: 'resolved', result }),
						() => this.#settleAttempt(attempt.id, { status: 'error' }),
					)
				;
			});
		}

		#settleAttempt(attemptId, outcome)
		{
			if (this.#activeAttempt?.id === attemptId)
			{
				this.#settleActiveAttempt(outcome);
			}
		}

		#settleActiveAttempt(outcome)
		{
			const attempt = this.#activeAttempt;
			if (!attempt)
			{
				return;
			}

			if (attempt.timer !== null)
			{
				clearTimeout(attempt.timer);
				attempt.timer = null;
			}

			const settle = attempt.settle;
			attempt.settle = null;
			settle?.(outcome);
		}

		#cancelAttemptIfCurrent(attemptId)
		{
			if (this.#activeAttempt?.id === attemptId)
			{
				this.cancelActiveAttempt();
			}
		}

		#clearAttempt(attemptId)
		{
			if (this.#activeAttempt?.id === attemptId)
			{
				this.#settleActiveAttempt({ status: 'cancelled' });
				this.#activeAttempt = null;
			}

			if (this.#prepared?.attemptId === attemptId)
			{
				this.#prepared = null;
			}
		}
	}

	const GET_MY_ACCESS_ACTION = 'note.infrastructure.DocumentController.getMyAccess';
	const REQUEST_ACCESS_ACTION = 'note.infrastructure.DocumentController.requestAccess';

	/**
	 * The two controller calls behind the access request, and nothing else: no state, no texts and no
	 * decision about what the screen does with the answer.
	 *
	 * Both go through the same wrapper as the route resolver, so the machine code of a refusal (and the
	 * custom data that comes with it) reaches the caller instead of a message it would have to match on.
	 */
	class AccessRequestApi
	{
		#client = note_client.getNoteClient();

		/**
		 * The rights snapshot of an article the reader may well not be allowed to see. Deliberately poor:
		 * only the four fields the screen is allowed to know are read, and a missing `accessRequest` block
		 * means the scenario is unavailable - it never changes `canView`.
		 */
		async getSnapshot(docId)
		{
			const data = await this.#client.run(GET_MY_ACCESS_ACTION, { id: docId });
			const snapshot = main_core.Type.isPlainObject(data) ? data : {};
			const accessRequest = main_core.Type.isPlainObject(snapshot.accessRequest) ? snapshot.accessRequest : {};

			return {
				canView: Boolean(snapshot.canView),
				available: Boolean(accessRequest.available),
				requested: Boolean(accessRequest.requested),
				retryAfterSeconds: toWholeSeconds(accessRequest.retryAfterSeconds),
			};
		}

		async requestAccess(docId)
		{
			const data = await this.#client.run(REQUEST_ACCESS_ACTION, { id: docId });

			return { requested: main_core.Type.isPlainObject(data) ? Boolean(data.requested) : false };
		}
	}

	const ERROR_ALREADY_HAS_ACCESS = 'NOTE_ACCESS_REQUEST_ALREADY_HAS_ACCESS';
	const ERROR_UNAVAILABLE = 'NOTE_ACCESS_REQUEST_UNAVAILABLE';
	const ERROR_NO_RECIPIENTS = 'NOTE_ACCESS_REQUEST_NO_RECIPIENTS';
	const ERROR_RATE_LIMITED = 'NOTE_ACCESS_REQUEST_RATE_LIMITED';
	const ERROR_TOO_MANY_OPEN = 'NOTE_ACCESS_REQUEST_TOO_MANY_OPEN';

	// Personal-channel command the sidebar re-emits on the shared bus when an open request of the reader
	// was closed without a grant (AC-019). Spelled out here for the same reason as the access cascade:
	// note.sidebar publishes the bus, not the command vocabulary.
	const PULL_COMMAND_DOCUMENT_ACCESS_REQUEST_CLOSED = 'documentAccessRequestClosed';

	// The rights snapshot and the read are different calls with their own checks and their own
	// caching, so they can disagree. One reread settles an honest disagreement; a second one would
	// only start trading the same pair of requests with the server for as long as the reader stays.
	const MAX_REREADS_PER_REFUSAL = 1;

	const COUNTDOWN_INTERVAL_MS = 1000;
	const MS_IN_SECOND = 1000;

	/**
	 * Everything the refusal screen needs to know and to do, kept apart from the screen that draws it.
	 *
	 * Two things live here because neither belongs to a component. The first is the opening: every
	 * snapshot and every submission is tied to one opening of one article, and an answer that arrives
	 * after the reader has moved on changes nothing - not the flags, not the button, not a notification,
	 * not the route. Comparing the article id alone would not do it, since A -> B -> A is a new opening
	 * of the same article. The second is that the flags only draw: the server rechecks everything on
	 * every call, so its answer outranks the flag the screen was showing a moment ago.
	 */
	class AccessRequestFlow
	{
		#api;
		#applyState;
		#reloadDocument;
		#notify;
		#openingSeq = 0;
		#openingId = 0;
		#snapshotSeq = 0;
		#hasSnapshot = false;
		#docId = 0;
		#submitting = false;
		#deadlineAt = 0;
		#timer = null;
		#rereadCount = 0;
		#rereadDocId = 0;
		#awaitingRereadOutcome = false;
		#rereadHandover = false;

		constructor(options = {})
		{
			this.#api = options.api ?? new AccessRequestApi();
			this.#applyState = options.applyState;
			this.#reloadDocument = options.reloadDocument;
			this.#notify = options.notify;
		}

		/**
		 * A fresh opening of an article the reader was just refused. Until the snapshot answers the screen
		 * waits: showing the button, or its absence, would be a lie in half the openings.
		 */
		begin(docId)
		{
			// The opening ends here, but what the previous one asked for is not forgotten: this opening may
			// be the very refusal its reread was waiting for, and only #countRefusalAfterReread() may say so.
			this.#endOpening();

			const normalizedDocId = Number(docId);
			if (!Number.isInteger(normalizedDocId) || normalizedDocId <= 0)
			{
				return;
			}

			this.#countRefusalAfterReread(normalizedDocId);
			this.#openingId = ++this.#openingSeq;
			this.#docId = normalizedDocId;
			this.#applyState({
				accessRequestLoading: true,
				accessRequestSubmitting: false,
				accessRequestAvailable: false,
				accessRequestRequested: false,
				accessRequestRetryAfterSeconds: 0,
			});

			void this.#loadSnapshot(normalizedDocId, this.#openingId);
		}

		async submit()
		{
			const openingId = this.#openingId;
			const docId = this.#docId;
			if (openingId === 0 || docId <= 0 || this.#submitting)
			{
				return;
			}

			this.#submitting = true;
			this.#applyState({ accessRequestSubmitting: true });

			try
			{
				await this.#api.requestAccess(docId);
				if (!this.#isActual(openingId))
				{
					return;
				}

				this.#submitting = false;
				this.#stopCountdown();
				this.#applyState({
					accessRequestSubmitting: false,
					accessRequestRequested: true,
					accessRequestRetryAfterSeconds: 0,
				});
			}
			catch (error)
			{
				if (!this.#isActual(openingId))
				{
					return;
				}

				this.#submitting = false;
				this.#applyFailure(error, openingId);
			}
		}

		/**
		 * The request of this opening was closed without a grant - declined, expired, gone with the
		 * article. The event says which article and nothing else, so the screen is rebuilt from a fresh
		 * snapshot: a countdown, an active button or the unavailable state all come from the server, and
		 * none is inferred from the event.
		 *
		 * Only the opening on screen listens: an event for another article, or one that arrives after the
		 * reader has left ({@see cancel()}), changes nothing. A request in flight is left to answer for
		 * itself - it is about to open the next request, and its answer is what the screen should show.
		 */
		handlePullEvent(event)
		{
			const data = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
			if (data?.command !== PULL_COMMAND_DOCUMENT_ACCESS_REQUEST_CLOSED)
			{
				return;
			}

			const params = main_core.Type.isPlainObject(data.params) ? data.params : {};
			const docId = Number(params.documentId);
			if (this.#openingId === 0 || docId !== this.#docId || this.#submitting)
			{
				return;
			}

			// Before the opening's own snapshot has drawn anything the screen is still waiting, and a lost
			// reread must not leave it waiting for good.
			void this.#loadSnapshot(docId, this.#openingId, { keepOnFailure: this.#hasSnapshot });
		}

		/**
		 * The opening is over: leaving the page stops answers from being applied and drops the local
		 * countdown. A request the server has already accepted is not withdrawn - coming back reads its
		 * state from a new snapshot.
		 */
		cancel()
		{
			this.#endOpening();

			// The reread is asked for by handing the article back to the application, which closes the
			// opening before it reads it again - that one close is the reread itself and is not the end of
			// it. Every other close is: the reread either brought the article up, or the reader left, and
			// in both cases the count it spent must not be charged to the next refusal of the same article.
			if (this.#rereadHandover)
			{
				return;
			}

			this.#awaitingRereadOutcome = false;
			this.#rereadCount = 0;
			this.#rereadDocId = 0;
		}

		#endOpening()
		{
			this.#openingId = 0;
			this.#docId = 0;
			this.#submitting = false;
			this.#hasSnapshot = false;
			this.#stopCountdown();
		}

		/**
		 * @param options.keepOnFailure a reread of the screen already on display keeps what it shows when
		 *        the snapshot does not arrive: a lost answer is not news about the request.
		 */
		async #loadSnapshot(docId, openingId, options = {})
		{
			// Several reads of one opening may be under way at once (the opening itself, then a close
			// event); only the latest one may draw, whichever order they come back in.
			const snapshotSeq = ++this.#snapshotSeq;
			let snapshot = null;
			try
			{
				snapshot = await this.#api.getSnapshot(docId);
			}
			catch
			{
				snapshot = null;
			}

			if (!this.#isActual(openingId) || snapshotSeq !== this.#snapshotSeq)
			{
				return;
			}

			if (snapshot === null && options.keepOnFailure === true)
			{
				return;
			}

			this.#hasSnapshot = true;

			// A snapshot that never arrived is not a reason to offer a button that would fail anyway.
			if (snapshot === null)
			{
				this.#applyState({
					accessRequestLoading: false,
					accessRequestAvailable: false,
					accessRequestRequested: false,
					accessRequestRetryAfterSeconds: 0,
				});

				return;
			}

			// Access granted between the read and this answer: read the article again instead of asking
			// for what the reader already has. The flags play no part in this branch, and only the reread,
			// which the server checks again, decides whether the article is shown.
			if (snapshot.canView)
			{
				if (this.#rereadCount >= MAX_REREADS_PER_REFUSAL)
				{
					// The reread this flow asked for came back refused, and the snapshot still says the
					// reader may view the article. Asking again would repeat that exchange forever, so the
					// screen stays and says the article could not be opened.
					this.#applyState({
						accessRequestLoading: false,
						accessRequestAvailable: false,
						accessRequestRequested: false,
						accessRequestRetryAfterSeconds: 0,
					});
					this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_OPEN_FAILED');

					return;
				}

				this.#rereadCount += 1;
				this.#rereadDocId = docId;
				this.#awaitingRereadOutcome = true;
				this.#applyState({ accessRequestLoading: false });
				this.#rereadHandover = true;
				try
				{
					this.#reloadDocument();
				}
				finally
				{
					this.#rereadHandover = false;
				}

				return;
			}

			this.#applyState({
				accessRequestLoading: false,
				accessRequestAvailable: snapshot.available,
				accessRequestRequested: snapshot.requested,
				accessRequestRetryAfterSeconds: 0,
			});

			// An open request outranks the wait on screen, and a wait nobody can see is a timer that
			// redraws the page once a second for nothing. The server hands out both after a request is
			// accepted, so this is the state a reload lands in most often.
			if (snapshot.requested)
			{
				this.#stopCountdown();
			}
			else
			{
				this.#startCountdown(snapshot.retryAfterSeconds, openingId);
			}
		}

		/**
		 * A refusal that follows a reread this flow asked for is the same refusal over again. Any other
		 * opening - a navigation, a rights cascade, a reader who came back - starts the count afresh and
		 * gets its own reread.
		 */
		#countRefusalAfterReread(docId)
		{
			const isOutcomeOfOwnReread = this.#awaitingRereadOutcome && this.#rereadDocId === docId;
			this.#awaitingRereadOutcome = false;
			this.#rereadHandover = false;
			if (!isOutcomeOfOwnReread)
			{
				this.#rereadCount = 0;
				this.#rereadDocId = 0;
			}
		}

		#applyFailure(error, openingId)
		{
			const code = String(error?.code || '');
			const customData = main_core.Type.isPlainObject(error?.customData) ? error.customData : {};

			if (code === ERROR_ALREADY_HAS_ACCESS)
			{
				this.#applyState({ accessRequestSubmitting: false });
				this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_ALREADY');
				this.#reloadDocument();

				return;
			}

			if (code === ERROR_RATE_LIMITED)
			{
				const seconds = toWholeSeconds(customData.retryAfterSeconds);
				// The wait is served, not counted: a refused attempt neither opens a request nor moves the
				// server's own step, so `requested` stays as it was.
				this.#applyState({ accessRequestSubmitting: false });
				this.#showMessage(
					'NOTE_APP_ACCESS_REQUEST_ERROR_RATE_LIMITED',
					{ '#TIME#': formatRetryDelay(seconds) },
				);
				this.#startCountdown(seconds, openingId);

				return;
			}

			// Not a wait: the cap frees up when the requests already sent are answered, and no countdown
			// can say when that will be. The button goes away instead of inviting a press the server would
			// refuse again, and what the reader is waiting for is said by the refusal itself - that phrase
			// belongs to the action and has no copy here.
			if (code === ERROR_TOO_MANY_OPEN)
			{
				this.#applyState({ accessRequestSubmitting: false, accessRequestAvailable: false });
				this.#showServerMessage(error);

				return;
			}

			if (code === ERROR_UNAVAILABLE && customData.retryable === true)
			{
				this.#applyState({ accessRequestSubmitting: false });
				this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_GENERIC');

				return;
			}

			if (code === ERROR_UNAVAILABLE || code === ERROR_NO_RECIPIENTS)
			{
				this.#applyState({ accessRequestSubmitting: false, accessRequestAvailable: false });
				this.#showMessage(
					code === ERROR_NO_RECIPIENTS
						? 'NOTE_APP_ACCESS_REQUEST_ERROR_NO_RECIPIENTS'
						: 'NOTE_APP_ACCESS_REQUEST_ERROR_UNAVAILABLE',
				);

				return;
			}

			this.#applyState({ accessRequestSubmitting: false });
			this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_GENERIC');
		}

		/**
		 * Counted from the moment the wait was handed over rather than by subtracting one per tick, so a
		 * throttled timer or a tab that came back from the background shows the time that is actually left.
		 */
		#startCountdown(seconds, openingId)
		{
			this.#stopCountdown();

			const total = toWholeSeconds(seconds);
			if (total <= 0)
			{
				this.#applyState({ accessRequestRetryAfterSeconds: 0 });

				return;
			}

			this.#deadlineAt = Date.now() + (total * MS_IN_SECOND);
			this.#applyState({ accessRequestRetryAfterSeconds: total });
			this.#timer = setInterval(() => this.#tick(openingId), COUNTDOWN_INTERVAL_MS);
		}

		#tick(openingId)
		{
			if (!this.#isActual(openingId))
			{
				this.#stopCountdown();

				return;
			}

			const remaining = Math.max(0, Math.ceil((this.#deadlineAt - Date.now()) / MS_IN_SECOND));
			this.#applyState({ accessRequestRetryAfterSeconds: remaining });

			if (remaining === 0)
			{
				this.#stopCountdown();
			}
		}

		#stopCountdown()
		{
			if (this.#timer !== null)
			{
				clearInterval(this.#timer);
				this.#timer = null;
			}

			this.#deadlineAt = 0;
		}

		// Everything this flow has to say is the answer to an attempt that did not work out, so the
		// message is categorized as an error unless a caller says otherwise.
		#showMessage(phraseCode, replacements = null, category = 'error')
		{
			const message = main_core.Loc.getMessage(phraseCode, replacements) || '';
			if (message !== '')
			{
				this.#notify(message, category);
			}
		}

		// The text of a refusal the server explains in its own words. The generic message stands in only
		// when nothing came with it, so a portal missing the phrase still says something.
		#showServerMessage(error)
		{
			const message = main_core.Type.isStringFilled(error?.message) ? error.message : '';
			if (message === '')
			{
				this.#showMessage('NOTE_APP_ACCESS_REQUEST_ERROR_GENERIC');

				return;
			}

			this.#notify(message, 'error');
		}

		#isActual(openingId)
		{
			return openingId !== 0 && openingId === this.#openingId;
		}
	}

	// Personal-channel command the sidebar re-emits on the shared bus after someone's rights changed
	// (create-pull-actions.js). Spelled out here rather than imported: note.sidebar publishes the bus
	// and the event names, not the command vocabulary.
	const PULL_COMMAND_DOCUMENT_ACCESS_CASCADE = 'documentAccessCascade';

	// The same cascade reaches the personal channel by two paths, and the sidebar reloads its tree on
	// it anyway: a reader parked on the refusal screen must not answer every delivery with a pair of
	// requests of their own.
	const REFETCH_COALESCE_MS = 1000;

	/**
	 * Whether a rights cascade covers the article the reader is looking at.
	 *
	 * The cascade either names the articles it covers or asks for a blanket reread when the list would
	 * be too large to carry. The blanket reread is the flag itself and nothing else: the payload comes
	 * from a channel, so a stray truthy value there is not a reason to send anyone to the server.
	 */
	function isAccessCascadeForDocument(params, docId)
	{
		if (!main_core.Type.isPlainObject(params))
		{
			return false;
		}

		if (params.requestRefetch === true)
		{
			return true;
		}

		return Array.isArray(params.documentIds)
			&& params.documentIds.some((id) => Number(id) === docId)
		;
	}

	/**
	 * Someone's rights changed while the reader is looking at the refusal screen: read the article
	 * again, and a successful resolve replaces the screen with it. Only the refusal is answered here -
	 * on an open article the editor handles the same command itself, and a second refetch there would
	 * be a duplicate request for what is already on screen.
	 *
	 * Kept apart from the application that subscribes to the bus: what the handler decides is a rule
	 * about one command and one route, and it is worth reading - and testing - without a mounted
	 * application around it.
	 */
	class AccessCascadeHandler
	{
		#getContext;
		#refetch;
		#running = null;
		#lastRefetchAt = null;

		constructor(options = {})
		{
			this.#getContext = options.getContext;
			this.#refetch = options.refetch;
		}

		handle(event)
		{
			const data = main_core.Type.isFunction(event?.getData) ? event.getData() : null;
			if (data?.command !== PULL_COMMAND_DOCUMENT_ACCESS_CASCADE)
			{
				return;
			}

			const context = this.#getContext();
			const docId = Number(context?.docId);
			if (context?.status !== 'access_denied' || docId <= 0)
			{
				return;
			}

			if (!isAccessCascadeForDocument(data.params, docId))
			{
				return;
			}

			void this.#refetchOnce();
		}

		/**
		 * Forced, like the reload after a restore from the trash: the idempotent guard of the resolver
		 * must not mistake the repeat for a route that has not moved.
		 *
		 * One reread at a time, and one per interval: a burst of deliveries about the same change is
		 * answered once, while a change that comes later still gets its own reread.
		 */
		async #refetchOnce()
		{
			const startedAt = Date.now();
			const isWithinInterval = this.#lastRefetchAt !== null
				&& (startedAt - this.#lastRefetchAt) < REFETCH_COALESCE_MS
			;
			if (this.#running !== null || isWithinInterval)
			{
				return;
			}

			this.#lastRefetchAt = startedAt;
			const request = Promise.resolve(this.#refetch());
			this.#running = request;

			try
			{
				await request;
			}
			catch
			{
				// the reread reports its own failure; the screen stays as it is
			}
			finally
			{
				if (this.#running === request)
				{
					this.#running = null;
				}
			}
		}
	}

	async function redirectTariffBlockedRoute(router)
	{
		if (router.currentRoute.value.name === ROUTE_NAME_HOME)
		{
			return;
		}

		await router.replace({ name: ROUTE_NAME_HOME });
	}

	// The fields of the path of the open article (C3), the same set the route context and the editor keep.

	const PULL_DELAY_MIN_MS = 100;
	const PULL_DELAY_JITTER_MS = 300;
	// Moves learned while an article loads, kept for its opening; beyond this its path is read anew instead.
	const DEFERRED_MOVES_LIMIT = 50;
	// Spread so that the tabs which learned of one move from pull do not all ask for the path at once.
	function waitPullDelay() {
		return new Promise(resolve => {
			setTimeout(resolve, PULL_DELAY_MIN_MS + Math.floor(Math.random() * PULL_DELAY_JITTER_MS));
		});
	}
	function toId(value) {
		const id = Number(value);
		return Number.isInteger(id) && id > 0 ? id : 0;
	}
	function toEmoji(value) {
		return main_core.Type.isStringFilled(value) ? value : null;
	}
	function toNullableId(value) {
		const id = toId(value);
		return id > 0 ? id : null;
	}

	// The path of the open article follows a move of the article itself or of one of its ancestors. A move
	// made on this page carries the new place with it, so nothing is read; a move learned from pull is
	// read with getPath once the burst has settled - for the article the move was learned on, and not for
	// one opened in the meantime. An answer that comes after the route changed or after a newer move
	// describes a path no longer on screen and is dropped; a failed read keeps the old path until the reader
	// leaves the article. A move learned while the article loads waits for it: the article may have been
	// read before the move was written.
	class DocumentPathRefresher {
		#getContext;
		#fetchPath;
		#emit;
		#delay;
		// Bumped by every move that touches the path: an answer read under an older value is stale.
		#generation = 0;
		#pendingPull = null;
		#deferredMoves = [];
		// More moves were learned while the article loaded than kept: its path is read anew once it is on screen.
		#readOnReady = false;
		#destroyed = false;
		constructor({
			getContext,
			fetchPath,
			emit,
			delay = waitPullDelay
		}) {
			this.#getContext = getContext;
			this.#fetchPath = fetchPath;
			this.#emit = emit;
			this.#delay = delay;
		}

		// The payload of NoteEvent.DOCUMENT_MOVED. Resolves to true once the new path is in place.
		handleMoved(payload) {
			const context = this.#openContext();
			const movedId = toId(payload?.documentId);
			if (movedId > 0 && !context && this.#isLoading()) {
				this.#defer(payload);
			}
			if (!context || movedId === 0) {
				return Promise.resolve(false);
			}
			const isSelf = movedId === toId(context.docId);
			const ancestorIndex = isSelf ? -1 : this.#ancestorsOf(context).findIndex(item => toId(item?.id) === movedId);
			if (!isSelf && ancestorIndex === -1) {
				return Promise.resolve(false);
			}
			this.#generation += 1;

			// An ancestor moved alone left the open article behind, raised in its place: the new path is
			// not the moved one's, so it is read.
			const leftBehind = !isSelf && payload.withNested === false;
			if (payload.source === 'local' && main_core.Type.isPlainObject(payload.path) && !leftBehind) {
				const fields = isSelf ? this.#ownMoveFields(context, payload) : this.#ancestorMoveFields(context, payload, ancestorIndex);
				return Promise.resolve(this.#apply(context, fields));
			}
			return this.#schedulePull(context);
		}

		// Moves of the open article were learned and not kept: its path is read anew, once it is on screen.
		// Resolves to true once the new path is in place.
		handleLostMoves() {
			const context = this.#openContext();
			if (context) {
				this.#generation += 1;
				return this.#schedulePull(context);
			}
			if (this.#isLoading()) {
				this.#deferredMoves = [];
				this.#readOnReady = true;
			}
			return Promise.resolve(false);
		}

		// The article of the route is on screen: the moves learned while it loaded are taken now. Resolves to
		// true once one of them has put a new path in place.
		async handleRouteReady() {
			const moves = this.#deferredMoves;
			const readAnew = this.#readOnReady;
			this.#deferredMoves = [];
			this.#readOnReady = false;
			if (readAnew) {
				return this.handleLostMoves();
			}
			const results = await Promise.all(moves.map(payload => this.handleMoved(payload)));
			return results.includes(true);
		}
		destroy() {
			this.#destroyed = true;
			this.#generation += 1;
			this.#pendingPull = null;
			this.#deferredMoves = [];
			this.#readOnReady = false;
		}
		#defer(payload) {
			if (this.#readOnReady) {
				return;
			}
			if (this.#deferredMoves.length >= DEFERRED_MOVES_LIMIT) {
				this.#deferredMoves = [];
				this.#readOnReady = true;
				return;
			}
			this.#deferredMoves = [...this.#deferredMoves, payload];
		}

		// One read per burst - of the article the burst was learned on.
		#schedulePull(context) {
			const documentId = toId(context.docId);
			const pending = this.#pendingPull;
			if (pending && pending.documentId === documentId && pending.document === context.document) {
				return pending.promise;
			}
			const next = {
				documentId,
				document: context.document,
				promise: null
			};
			this.#pendingPull = next;
			next.promise = this.#pull(next);
			return next.promise;
		}
		async #pull(pending) {
			await this.#delay();
			if (this.#pendingPull === pending) {
				this.#pendingPull = null;
			}
			const context = this.#openContext();
			if (!context || toId(context.docId) !== pending.documentId || context.document !== pending.document) {
				return false;
			}
			const generation = this.#generation;
			const {
				documentId,
				document
			} = pending;
			let path = null;
			try {
				path = await this.#fetchPath(documentId);
			} catch {
				return false;
			}
			const current = this.#openContext();
			if (generation !== this.#generation || !current || toId(current.docId) !== documentId || current.document !== document || !main_core.Type.isPlainObject(path)) {
				return false;
			}
			const collectionId = toId(path.collectionId);
			return this.#apply(current, {
				collectionId,
				sharedCollectionId: toId(path.sharedCollectionId),
				collectionTitle: String(path.collectionTitle ?? ''),
				collectionEmoji: this.#collectionEmojiOf(path, current.document, collectionId),
				collectionState: String(path.collectionState ?? ''),
				parentId: toNullableId(path.parentId),
				ancestors: Array.isArray(path.ancestors) ? path.ancestors : []
			});
		}
		#ownMoveFields(context, payload) {
			return {
				...this.#placeFields(context, payload),
				parentId: toNullableId(payload.parentId),
				ancestors: Array.isArray(payload.path.ancestors) ? payload.path.ancestors : []
			};
		}

		// The ancestor is put under its new parent; what lies between it and the article came with it.
		#ancestorMoveFields(context, payload, index) {
			const ancestors = this.#ancestorsOf(context);
			const newChain = Array.isArray(payload.path.ancestors) ? payload.path.ancestors : [];
			return {
				...this.#placeFields(context, payload),
				parentId: toNullableId(context.document.parentId),
				ancestors: [...newChain, ...ancestors.slice(index)]
			};
		}

		// A document seen through a personal grant names its base apart from collectionId.
		#placeFields(context, payload) {
			const document = context.document;
			const collectionId = toId(payload.collectionId);
			const shared = document.sharedAccess === true;
			const ownCollectionId = shared ? toId(document.collectionId) : collectionId;
			return {
				collectionId: ownCollectionId,
				sharedCollectionId: shared ? collectionId : toId(document.sharedCollectionId),
				collectionTitle: String(payload.path.collectionTitle || document.collectionTitle || ''),
				collectionEmoji: this.#collectionEmojiOf(payload.path, document, ownCollectionId),
				collectionState: String(payload.path.collectionState || document.collectionState || '')
			};
		}

		// A path that does not name the emoji keeps the one of the base the article stayed in; another base
		// is not given the emoji of the one it left.
		#collectionEmojiOf(path, document, collectionId) {
			if ('collectionEmoji' in path) {
				return toEmoji(path.collectionEmoji);
			}
			return collectionId === toId(document.collectionId) ? toEmoji(document.collectionEmoji) : null;
		}

		// Only the fields of the path change: the document object stays the same, so the editor is not
		// remounted, and it takes the new path from the event.
		#apply(context, fields) {
			if (this.#destroyed) {
				return false;
			}
			const routeContext = context;
			const document = routeContext.document;
			document.collectionId = fields.collectionId;
			document.sharedCollectionId = fields.sharedCollectionId;
			document.collectionTitle = fields.collectionTitle;
			document.collectionEmoji = fields.collectionEmoji;
			document.collectionState = fields.collectionState;
			document.parentId = fields.parentId;
			document.ancestors = fields.ancestors;
			routeContext.ancestors = fields.ancestors;
			this.#emit({
				documentId: toId(routeContext.docId),
				...fields
			});
			return true;
		}
		#openContext() {
			if (this.#destroyed) {
				return null;
			}
			const context = this.#getContext();
			if (!context || String(context.status) !== 'ready' || toId(context.docId) === 0 || !main_core.Type.isPlainObject(context.document)) {
				return null;
			}
			return context;
		}
		#isLoading() {
			return !this.#destroyed && String(this.#getContext()?.status) === 'loading';
		}
		#ancestorsOf(context) {
			return Array.isArray(context.ancestors) ? context.ancestors : [];
		}
	}

	// What "Move..." of the more menu hands to the dialog: the article as the sidebar holds it, or as the
	// route read it when its branch was never loaded, and the chain of the route for the open article.
	function buildMoveRequest(documentId, {
		context,
		findLoadedDocument
	}) {
		const id = toId(documentId);
		if (id === 0) {
			return null;
		}
		const routeDocument = main_core.Type.isPlainObject(context?.document) && toId(context.document.id) === id ? context.document : null;
		const doc = findLoadedDocument(id) ?? routeDocument;
		if (!doc) {
			return null;
		}
		const route = routeDocument ? {
			documentId: id,
			ancestors: Array.isArray(context.ancestors) ? context.ancestors : [],
			collectionTitle: String(routeDocument.collectionTitle ?? '')
		} : null;
		return {
			doc,
			route
		};
	}

	/**
	 * Prints a dark page on a light sheet: the text of the dark context is light and does not show on paper.
	 * The context is swapped on the root only for the time of printing - the theme itself is neither saved
	 * nor announced, so nothing that follows the theme repaints.
	 */
	class PrintMode {
			#options;
			#isPrinting = false;
			#isStarted = false;
			constructor(options) {
					this.#options = options;
			}
			start() {
					if (this.#isStarted) {
							return;
					}
					this.#isStarted = true;
					main_core.Event.bind(window, 'beforeprint', this.#handleBeforePrint);
					main_core.Event.bind(window, 'afterprint', this.#handleAfterPrint);
			}
			stop() {
					if (!this.#isStarted) {
							return;
					}
					this.#isStarted = false;
					main_core.Event.unbind(window, 'beforeprint', this.#handleBeforePrint);
					main_core.Event.unbind(window, 'afterprint', this.#handleAfterPrint);
					if (this.#isPrinting) {
							this.#restoreContext();
					}
			}
			isPrinting() {
					return this.#isPrinting;
			}
			#handleBeforePrint = () => {
					this.#isPrinting = true;
					this.#setContextClass(this.#options.lightClass);
			};
			#handleAfterPrint = () => {
					if (!this.#isPrinting) {
							return;
					}
					this.#restoreContext();
					this.#options.onEnd?.();
			};
			// The theme current at the end, not the one before: the user may have switched it while printing.
			#restoreContext() {
					this.#setContextClass(this.#options.getContextClass());
					this.#isPrinting = false;
			}
			#setContextClass(contextClass) {
					const { root, lightClass, darkClass } = this.#options;
					main_core.Dom.removeClass(root, [lightClass, darkClass]);
					main_core.Dom.addClass(root, contextClass);
			}
	}

	/**
	 * Whether the application is laid out for a phone.
	 *
	 * A mobile entry and the app webview are mobile at any width: the native wrapping around the page is
	 * built for that layout, and a tablet or a phone on its side is wider than the threshold. Only a plain
	 * browser follows the width.
	 */
	function resolveMobileLayout({
		mobileEntry,
		insideApp,
		narrow
	}) {
		return Boolean(mobileEntry) || Boolean(insideApp) || Boolean(narrow);
	}

	function resolveShellTitle(routeName, messages) {
		if (routeName === ROUTE_NAME_TREE) {
			return {
				owner: 'tree',
				title: String(messages?.NOTE_APP_TREE_TITLE ?? '')
			};
		}
		if (routeName === ROUTE_NAME_SEARCH) {
			return {
				owner: 'app',
				title: String(messages?.NOTE_APP_SEARCH_TITLE ?? '')
			};
		}

		// An explicit empty title rather than a clear: the default title of the shell may be the one of the tree.
		return {
			owner: 'app',
			title: ''
		};
	}

	/**
	 * The header of the shell after a navigation. A move inside one route other than the tree (an article
	 * to an article) leaves it alone: the screen already on it owns the header.
	 */
	function applyShellTitle(header, to, from, messages) {
		const toName = String(to?.name ?? '');
		const fromName = String(from?.name ?? '');
		if (toName !== ROUTE_NAME_TREE && toName === fromName) {
			return;
		}
		const {
			owner,
			title
		} = resolveShellTitle(toName, messages);
		header.set(owner, {
			title,
			buttons: []
		});
	}

	/**
	 * "Templates" of the sidebar (SC-003, SC-004): the window of one's templates. "Use" asks where the article
	 * goes - a base and a parent, in the window that moves articles - and the server makes it there whole, the
	 * last of its level, so it opens ready rather than filling in before the eyes of the person (AC-030, AC-031).
	 */
	class TemplatesLauncher {
		#options;
		#dialog = null;
		#opening = false;
		constructor(options) {
			this.#options = options;
		}
		async open() {
			if (this.#opening) {
				return;
			}
			this.#opening = true;
			let templates = null;
			try {
				templates = await this.#options.loadTemplates();
			} catch {
				this.#options.notifyError(main_core.Loc.getMessage('NOTE_APP_TEMPLATES_OPEN_FAILED') ?? '');
				return;
			} finally {
				this.#opening = false;
			}
			this.#dialog?.close();
			this.#dialog = templates.openTemplatesDialog({
				previewComponent: this.#options.previewComponent,
				onUse: (item, snapshot) => this.#use(item, snapshot),
				onOpen: (item, options) => this.#options.openTemplate(item, {
					edit: options?.edit === true
				})
			});
		}
		close() {
			this.#dialog?.close();
			this.#dialog = null;
		}
		async #use(item, snapshot = null) {
			const templateId = Number(item?.id) || 0;
			// The last try of the place window: a window closed while it is on its way still gets its article.
			let creating = null;
			await this.#options.pickPlace({
				title: main_core.Loc.getMessage('NOTE_APP_TEMPLATE_PLACE_TITLE') ?? '',
				hint: main_core.Loc.getMessage('NOTE_APP_TEMPLATE_PLACE_HINT', {
					'#TITLE#': String(item?.title ?? '')
				}) ?? '',
				submitText: main_core.Loc.getMessage('NOTE_APP_TEMPLATE_PLACE_SUBMIT') ?? '',
				onSubmit: destination => {
					creating = this.#options.createFromTemplate({
						templateId,
						collectionId: Number(destination?.collectionId) || 0,
						parentId: (Number(destination?.parentId) || 0) > 0 ? Number(destination.parentId) : null,
						snapshot: snapshot ?? null
					});
					return creating.then(() => ({
						moved: true
					}), error => ({
						moved: false,
						error: describeFailure(error)
					}));
				}
			});
			const doc = creating === null ? null : await creating.catch(() => null);
			if ((Number(doc?.id) || 0) <= 0) {
				// No place taken, or the server refused it: the window of the templates stays.
				throw new Error('note.app: no article from the template');
			}
			this.#dialog = null;
			if (main_core.Type.isFunction(this.#options.revealCreated)) {
				try {
					await this.#options.revealCreated(doc);
				} catch {
					// The article is there already; a failure to show it must not offer to create another one.
				}
			}
			this.#options.notifySuccess(main_core.Loc.getMessage('NOTE_APP_TEMPLATE_USED') ?? '');
		}
	}

	// A refusal of the server, told by its code, is said in its own words, already localized; anything else is
	// one failure. The place window shows it as text.
	function describeFailure(error) {
		const failure = note_client.NoteRequestError.fromRejection(error);
		if (failure.isRequestFailure || failure.code === '' || !main_core.Type.isStringFilled(failure.message)) {
			return {
				message: main_core.Loc.getMessage('NOTE_APP_TEMPLATE_USE_FAILED') ?? ''
			};
		}
		return failure;
	}

	// The width below which the layout turns mobile. One constant for the whole application: the same
	// number decides the panel state and the note-mobile class, and the two must never disagree.
	const MOBILE_LAYOUT_MAX_WIDTH = 640;
	const MOBILE_LAYOUT_QUERY = `(max-width: ${MOBILE_LAYOUT_MAX_WIDTH}px)`;
	const MOBILE_SHELL_CLASS = 'note-mobile-shell';
	function normalizeHtmlViewerMaxSize(value) {
		if (!main_core.Type.isNumber(value) || !Number.isFinite(value) || value < 0) {
			return 0;
		}
		return Math.floor(value);
	}
	class NoteApp {
		#app = null;
		#router = null;
		#options = {};
		#sidebarFeature = null;
		#routeDocumentResolver = null;
		#documentLinkNavigation = null;
		#accessRequestFlow = null;
		#accessCascadeHandler = null;
		#routeDocumentContext = null;
		#removeRouteAfterEach = null;
		#navigationState = null;
		#removeNavigationAfterEach = null;
		#unsubscribeNavigationBack = null;
		#removeShellTitleAfterEach = null;
		#unsubscribeTheme = null;
		#unsubscribeShellContext = null;
		#routeSyncId = 0;
		// The address the last sync started from. The route can move while a sync is awaiting, and
		// during the boot there is no afterEach yet to report that move.
		#lastSyncedRouteKey = '';
		#initialCollections = null;
		#hasInitialCollectionsHydration = false;
		#initialSidebarContext = null;
		#hasInitialSidebarHydration = false;
		#isInitialRouteContextConsumed = false;
		#basePageTitle = '';
		#handleDocRenamed = null;
		#handleCollectionRenamed = null;
		#handleChildrenChanged = null;
		#handlePullEvent = null;
		#handleDocumentMoved = null;
		#handleTemplatesRequested = null;
		#templatesLauncher = null;
		#documentPathRefresher = null;
		#childrenWatchStop = null;
		#documentActions = null;
		#dialogService = new note_sidebar.DialogService();
		#lastKnownCollectionId = 0;
		#lastKnownCollectionTitle = '';
		#previousRouteName = '';
		#themeState = null;
		#themeActions = null;
		#themeRoot = null;
		#documentWidthApi = null;
		#documentWidthState = null;
		#documentWidthActions = null;
		#documentWidthRoot = null;
		#tariffBlocked = false;
		// Read once from the mount options and never recomputed. The combat circuit has no such
		// option, so it stays false there.
		#isPublicMode = false;
		// Exists only in the public circuit - the combat one gets its subscription from the pull
		// prolog of the portal page.
		#publicPull = null;
		// Exists only while the public link asks for a password. One instance for the whole
		// circuit - the window raised on mount and the one raised by a refusal are the same window.
		#passwordDialog = null;
		// The resolvers of the requests the client interrupted and is holding until the password
		// is confirmed.
		#passwordWaiters = [];
		#refusalRouter = null;
		#themeApi = null;
		#mobileLayoutQuery = null;
		#handleMobileLayoutChange = null;
		#unsubscribeLayoutBridgeContext = null;
		#printMode = null;
		#searchWindow = null;
		#removeSearchAfterEach = null;
		#pendingSearchQuery = null;
		mount(target, options) {
			if (!main_core.Type.isStringFilled(target)) {
				throw new Error('Target selector is required');
			}
			this.destroy();
			this.#options = main_core.Type.isPlainObject(options) ? options : {};
			this.#tariffBlocked = Boolean(this.#options.tariffBlocked);
			this.#isPublicMode = isPublicMode(this.#options);
			// Before anything can make a request: the features created below and the bootstrap that
			// follows the mount must already be covered by the interception and by the scope of the link.
			this.#installPublicScope();
			this.#installPublicRefusalRouter();
			this.#themeApi = createThemeApi(this.#isPublicMode);
			this.#documentWidthApi = createDocumentWidthApi(this.#isPublicMode);
			this.#basePageTitle = this.#resolveCurrentPageTitle();
			this.#initialCollections = this.#extractInitialCollections(this.#options.initialCollections);
			this.#initialSidebarContext = this.#extractInitialSidebarContext(this.#options.initialSidebarContext);
			const sidebarOptions = this.#resolveSidebarOptions();
			const isMobileLayout = this.#isMobileLayout(this.#watchMobileLayout());
			this.#themeState = ui_vue3.reactive({
				theme: this.#resolveInitialTheme()
			});
			this.#themeActions = {
				state: this.#themeState,
				toggle: () => this.#toggleTheme(),
				set: theme => this.#setTheme(theme)
			};
			this.#documentWidthState = ui_vue3.reactive({
				fullWidth: this.#resolveInitialDocumentFullWidth()
			});
			this.#documentWidthActions = {
				state: this.#documentWidthState,
				toggle: () => this.#toggleDocumentWidth()
			};
			this.#router = createNoteRouter({
				base: this.#options.routerBase,
				publicMode: this.#isPublicMode,
				publicCollectionId: this.#publicCollectionId(),
				isMobileLayout: () => this.#isMobileLayoutState(isMobileLayout)
			});
			// Installed before the initial navigation settles: the welcome redirect never sees home on a phone.
			this.#router.beforeEach((to, from) => {
				const redirect = resolveLayoutRedirect(to, {
					isMobile: this.#isMobileLayoutState(isMobileLayout),
					publicMode: this.#isPublicMode
				});
				if (!redirect && to.name === ROUTE_NAME_SEARCH && !this.#isPublicMode && !(this.#isMobileLayoutState(isMobileLayout) && window.matchMedia(MOBILE_LAYOUT_QUERY).matches) && !(from.name === ROUTE_NAME_DOCUMENT && note_searchWindow.searchScreenStore.isActive())) {
					this.#pendingSearchQuery = String(to.query.q ?? '');
					return {
						name: ROUTE_NAME_HOME,
						replace: true
					};
				}
				return redirect ? {
					...redirect,
					replace: true
				} : true;
			});
			this.#checkRouterBase();
			this.#startNavigationTracking();
			this.#startShellTitleTracking();
			this.#startShellTracking();
			this.#routeDocumentResolver = new RouteDocumentResolver({
				publicMode: this.#isPublicMode,
				collectionId: this.#publicCollectionId()
			});
			this.#documentLinkNavigation = new DocumentLinkNavigation({
				resolver: this.#routeDocumentResolver,
				chooseFullContext: documentId => !this.#isDocumentLoadedInSidebar(documentId),
				push: route => this.#router.push(route),
				notifyUnavailable: () => showDocumentUnavailableNotification(),
				reportViewed: () => note_analytics.NoteAnalytics.documentViewed('document')
			});
			this.#accessRequestFlow = this.#createAccessRequestFlow();
			this.#accessCascadeHandler = this.#createAccessCascadeHandler();
			this.#routeDocumentContext = ui_vue3.reactive(this.#createRouteDocumentContext());
			this.#sidebarFeature = note_sidebar.createSidebarFeature({
				router: this.#router,
				emitAction: (name, payload) => this.#emitAction(name, payload),
				getRouteDocumentContext: () => this.#routeDocumentContext,
				reloadRouteDocumentContext: () => this.#reloadRouteDocumentContext(),
				routeNames: {
					home: ROUTE_NAME_HOME,
					document: ROUTE_NAME_DOCUMENT,
					search: ROUTE_NAME_SEARCH,
					shared: ROUTE_NAME_SHARED,
					archive: ROUTE_NAME_ARCHIVE,
					recyclebin: ROUTE_NAME_RECYCLE_BIN,
					workspace: ROUTE_NAME_WORKSPACE,
					tree: ROUTE_NAME_TREE
				},
				sidebarOptions,
				// First page of the favorites block, server-rendered with the collections. Handed to
				// the feature rather than hydrated afterwards: the feature reads the first page itself the
				// moment it is created, and a payload arriving later would come after that request.
				initialFavorites: this.#extractInitialFavorites(this.#options.initialFavorites),
				// DTO-02, the same server pass the first page comes from: whether the user follows anything
				// at all. Without it the section hides with the favorites empty and the notifications mode
				// is out of reach.
				hasSubscriptions: Boolean(this.#options.hasSubscriptions),
				// Server-fed: the list of the inactive mode is not loaded, so it cannot be counted here.
				favoritesCount: this.#extractCount(this.#options.favoritesCount),
				favoritesCountCap: this.#extractCount(this.#options.favoritesCountCap),
				subscriptionsCount: this.#extractCount(this.#options.subscriptionsCount),
				subscriptionsCountCap: this.#extractCount(this.#options.subscriptionsCountCap),
				sharedUnreadCount: this.#extractCount(this.#options.sharedUnreadCount),
				sharedUnreadCountCap: this.#extractCount(this.#options.sharedUnreadCountCap),
				// Absent means unknown, not empty: the collapsed section then says nothing about being empty.
				sharedCount: this.#options.sharedCount === undefined || this.#options.sharedCount === null ? null : this.#extractCount(this.#options.sharedCount),
				sharedCountCap: this.#extractCount(this.#options.sharedCountCap),
				isMobile: isMobileLayout,
				notificationsEnabled: Boolean(this.#options.notificationsEnabled),
				sharedTreeEnabled: Boolean(this.#options.sharedTreeEnabled),
				treeBranchesRenameEnabled: Boolean(this.#options.treeBranchesRenameEnabled),
				// The visitor's panel state has nowhere to go on the portal: no account, no CUserOptions.
				persistSidebarState: this.#isPublicMode ? state => LocalPreferences.saveSidebarState(state) : null,
				publicMode: this.#isPublicMode,
				// Off with the feature: nothing is read from the browser storage and nothing is written to it.
				treeExpansionRecord: this.#options.treeBranchesRenameEnabled ? createTreeExpansionStorage({
					publicMode: this.#isPublicMode,
					userId: Number(main_core.Loc.getMessage('USER_ID')),
					publicCollectionId: this.#publicCollectionId()
				}) : null,
				// The "Move article" window is a layer of the page: the back press of the mobile
				// application closes it before the drawer.
				navigationState: this.#navigationState
			});
			this.#startSearchWindow();
			this.#documentActions = this.#createDocumentActions();

			// Live-mirror the open document's sidebar branch into the editor children-block.
			// Every create/rename/move/remove the store applies reaches the block without a
			// per-event re-sync — getChildren returns the reactive docsByParent array.
			this.#childrenWatchStop = ui_vue3.watchEffect(() => {
				const ctx = this.#routeDocumentContext;
				if (!ctx || !this.#sidebarFeature) {
					return;
				}
				const docId = Number(ctx.docId);
				const shared = ctx.document?.sharedAccess === true;
				const collectionId = this.#branchCollectionId(ctx.document);
				if (!Number.isInteger(docId) || docId <= 0 || !Number.isInteger(collectionId) || collectionId <= 0) {
					ctx.children = [];
					ctx.childrenHasMore = false;
					return;
				}

				// A shared document keeps its children in the accessible-tree namespace: the collection
				// branch is empty for this user by definition (no collection access).
				ctx.children = shared ? this.#sidebarFeature.state.getSharedChildren(collectionId, docId) : this.#sidebarFeature.state.getChildren(collectionId, docId);
				ctx.childrenHasMore = shared ? this.#sidebarFeature.state.hasNextSharedChildren(collectionId, docId) : this.#sidebarFeature.hasNextChildren(collectionId, docId);
			});
			this.#app = ui_vue3.BitrixVue.createApp(NoteLayout, {
				state: this.#sidebarFeature.state,
				actions: this.#sidebarFeature.actions,
				store: this.#sidebarFeature.store,
				messages: this.#sidebarFeature.messages,
				routeDocumentContext: this.#routeDocumentContext,
				documentActions: this.#documentActions,
				themeActions: this.#themeActions,
				documentWidthActions: this.#documentWidthActions
			});
			// Same path: the knowledge-base page reads it to decide whether the actions menu offers the
			// "External access" item at all - the only entry point of the settings window.
			this.#app.provide('externalAccessEnabled', Boolean(this.#options.externalAccessEnabled));
			// Same path again: the toolbar reads it to decide whether the file button opens a menu of
			// sources at all. With the flag off the button behaves exactly as it does today.
			this.#app.provide('diskAttachmentsEnabled', Boolean(this.#options.diskAttachmentsEnabled));
			// Same path again: the largest HTML file, bytes, the Disk viewer shows in a frame inside an article.
			// Anything but a non-negative number is 0 - no viewer, every HTML file stays a plaque.
			this.#app.provide('htmlViewerMaxSize', normalizeHtmlViewerMaxSize(this.#options.htmlViewerMaxSize));
			// Same path again: whether the author has seen the one-time hint about the view of an HTML page.
			// Only an explicit "not yet" of the server shows it.
			this.#app.provide('htmlViewHintSeen', this.#options.htmlViewHintSeen !== false);
			// Same path again: the editor reads it to decide whether a video link may become a player —
			// the toolbar item, the paste handler and the source panel of a standing player.
			this.#app.provide('videoEmbedLinkEnabled', Boolean(this.#options.videoEmbedLinkEnabled));
			// Same path again: article templates - the "Save as template" item of the article.
			this.#app.provide('templatesEnabled', Boolean(this.#options.templatesEnabled));
			// Static server values, so they go the short way like the flags above instead of
			// into reactive state: the verdict and the region-aware product name for the phrases.
			this.#app.provide('aiChatEnabled', Boolean(this.#options.aiChatEnabled));
			this.#app.provide('aiChatName', String(this.#options.aiChatName ?? ''));
			// The interactive block: the item and the HTML field follow the HTML viewer, the BitrixGPT part
			// needs its presets as well.
			const interactiveBlockPresets = Array.isArray(this.#options.interactiveBlockPresets) ? this.#options.interactiveBlockPresets : [];
			this.#app.provide('interactiveBlock', Object.freeze({
				enabled: normalizeHtmlViewerMaxSize(this.#options.htmlViewerMaxSize) > 0,
				aiEnabled: Boolean(this.#options.interactiveBlockAiEnabled) && interactiveBlockPresets.length > 0,
				presets: interactiveBlockPresets,
				productName: String(this.#options.aiChatName ?? '')
			}));
			// ALG-02. The registry of layers that take a back press: the drawer of the sidebar lives in
			// this app, the panel of the version history in the app of the editor, and both reach the
			// same object this way instead of through an import across extensions.
			this.#app.provide('noteNavigationState', this.#navigationState);
			// The editor's own AI verdict travels the same channel with the same normalization. Every
			// reason for a refusal (tariff, tool, region, mobile hit) is already folded into these fields
			// on the server, so nothing here recomputes them: a missing field reads as "no entry point".
			// The consumer is note.editor's NoteDocumentPageComponent: it is rendered inside this app, so it
			// injects these here and hands them to the isolated editor app as props - the same route
			// diskAttachmentsEnabled takes. Drop a provide and both AI entry points go dark with no error.
			this.#app.provide('aiEditorEnabled', Boolean(this.#options.aiEditorEnabled));
			this.#app.provide('aiEditorImageEnabled', Boolean(this.#options.aiEditorImageEnabled));
			this.#app.provide('aiEditorName', String(this.#options.aiEditorName ?? ''));
			this.#app.provide('aiEditorCategory', String(this.#options.aiEditorCategory ?? ''));
			this.#app.provide('aiEditorReadonlyCategory', String(this.#options.aiEditorReadonlyCategory ?? ''));
			// Single source of the public-circuit flag for the components of the shell: they hide
			// what the permissions dictionary cannot (it has no key for a search input or a copy-link
			// button). Same path as the flags above, and the same default of false without a provide.
			this.#app.provide(PUBLIC_MODE_INJECT_KEY, this.#isPublicMode);
			this.#app.provide('openNoteSearch', () => this.openSearch());
			this.#app.provide('revealSearchCollection', id => this.#sidebarFeature.revealCollection(id));
			// The base of the addresses of the rows: `/note/` for the combat circuit, `/pub/note/{token}/`
			// for the public one. One source for both, so no row builds an address inside the portal from a
			// hardcoded prefix of its own.
			this.#app.provide(ROUTER_BASE_INJECT_KEY, resolveRouterBase(this.#options.routerBase));
			// @chef-ignore
			this.#app.use(this.#router);
			// Before the mount, not after: the mobile rules hide the sidebar off-screen, so a first frame
			// drawn without the class shows the panel as a desktop column and then snaps it shut.
			this.#applyMobileClass(isMobileLayout);
			this.#app.mount(target);
			this.#themeRoot = document.querySelector(target);
			this.#documentWidthRoot = document.querySelector(target);
			this.#applyThemeClass(this.#themeState.theme);
			this.#startPrintMode();
			this.#applyDocumentWidthClass(this.#documentWidthState.fullWidth);
			this.#handleDocRenamed = event => {
				const {
					id,
					title
				} = event.getData();
				if (this.#routeDocumentContext?.docId === id && this.#routeDocumentContext?.document) {
					this.#routeDocumentContext.document.title = title;
					this.#syncPageTitle();
				}
			};
			this.#handleCollectionRenamed = event => {
				const {
					id,
					name
				} = event.getData();
				if (this.#routeDocumentContext?.document && Number(this.#routeDocumentContext.document.collectionId) === id) {
					this.#routeDocumentContext.document.collectionTitle = name;
				}
				if (Number(id) > 0 && Number(id) === this.#lastKnownCollectionId) {
					this.#lastKnownCollectionTitle = String(name ?? '');
				}
			};
			this.#handleChildrenChanged = event => {
				const {
					parentId,
					collectionId
				} = event.getData();
				if (this.#routeDocumentContext && this.#sidebarFeature && Number(this.#routeDocumentContext.docId) === parentId) {
					// Display is handled reactively by the children watchEffect; we only need
					// to fetch an unloaded branch (first remote child of a leaf) so it has
					// something to mirror. ensureChildrenLoaded is a no-op once hydrated.
					void this.#sidebarFeature.ensureChildrenLoaded(Number(collectionId), parentId);
				}
			};
			this.#handlePullEvent = event => {
				this.#accessCascadeHandler?.handle(event);
				// A closed request of the refusal screen on display; the flow answers only its own opening,
				// and leaving the page ends that opening (cancel()), which is what stops it listening.
				this.#accessRequestFlow?.handlePullEvent(event);
			};
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.DOCUMENT_RENAMED, this.#handleDocRenamed);
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.COLLECTION_RENAMED, this.#handleCollectionRenamed);
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.DOCUMENT_CHILDREN_CHANGED, this.#handleChildrenChanged);
			// The shared bus, not a second BX.PULL subscription: the sidebar holds the only subscription
			// and re-emits the commands it knows, so a listener of its own would drift from that list.
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.PULL_EVENT, this.#handlePullEvent);
			this.#startTemplates();
			this.#startDocumentPathTracking();
			this.#startPublicPull();
			this.#requestPublicPassword();
			this.#trackWelcomeEntry();
			void this.#bootstrap();
			return this;
		}

		// The revoke has to reach a visitor who is doing nothing at all, so the channel is the only
		// way in. Started after the mount: the window it raises goes over a shell that is already on the
		// screen.
		#startPublicPull() {
			if (!this.#isPublicMode) {
				return;
			}
			this.#publicPull = new PublicPullSubscription({
				pullConfig: this.#options.pullConfig,
				onRevoked: () => {
					void this.#handlePublicRevoke();
				}
			});
			this.#publicPull.start();
		}

		// A revoke is not one event but two. Switching the link off is one; changing the password is the
		// other, and the server counts it as a revoke on purpose - a page already open would otherwise go
		// on receiving live updates under a password that no longer exists.
		//
		// The command does not say which of the two happened, and it does not need to: one read against
		// the link answers it, because the filter of the public namespace already answers "the password is
		// required" and "the link is gone" differently. The refusal travels the ordinary path of the
		// circuit, so a changed password raises the password window over the page the visitor is reading -
		// he types the new one and stays where he was - while a dead link ends in the same dead end as
		// before. Nothing is decided here beyond asking the question.
		async #handlePublicRevoke() {
			try {
				await note_client.getNoteClient().run(ACCESS_PROBE_ACTION, {});
			} catch {
				// The verdict has already been delivered by the refusal router; a probe that failed for any
				// other reason - the network, the portal - leaves the visitor reading what he has, and the
				// next request of his own asks again.
			}
		}

		// The address of the link reaches the client once, here: every public action carries the scope
		// because the client adds it by the name of the action, not because a service remembered to pass
		// it. A scope-less public call is refused before the request leaves the browser.
		//
		// What travels is the router base and not the token alone: the base is the one form of the
		// address the server built (the directory of the site included), and the client reads the token
		// out of it. Handing over the token would make the client assemble the base back - a second model
		// of the same address.
		#installPublicScope() {
			note_client.setPublicScope(this.#isPublicMode ? resolveRouterBase(this.#options.routerBase) : '');
		}

		// The single point of interception for the whole public circuit: the client publishes a
		// refusal, the router below decides which of the three codes it is, and the client repeats the
		// request once the password is confirmed. The combat circuit installs nothing, so its
		// requests keep the behaviour they always had.
		#installPublicRefusalRouter() {
			if (!this.#isPublicMode) {
				return;
			}
			this.#refusalRouter = new PublicRefusalRouter({
				requestPassword: () => this.#awaitPasswordConfirmation(),
				// "Not found" is not a loss of access: the shell and the tree stay, and the visitor gets
				// the same notification the combat circuit shows for an unreachable document.
				notifyNotFound: () => showDocumentUnavailableNotification(),
				// The contents panel is what such a base loses, and nothing else: the visitor keeps the
				// article, the list of articles and the files, so this is a notice and not a screen.
				notifyTreeTooLarge: () => showTreeTooLargeNotification()
			});
			note_client.setRefusalHandler((error, action) => this.#refusalRouter.handle(error, action));
		}

		// The window stands over the skeleton the mount has already rendered: the panel holds no
		// names and no titles until the confirmation, so there is nothing behind it to read.
		#requestPublicPassword() {
			if (!this.#isPublicMode || this.#options.passwordRequired !== true) {
				return;
			}
			this.#openPasswordDialog();
		}

		// The window is created once and re-opened: raised by the mount when the link is known to ask for
		// a password, and by a refusal when the confirmation is lost mid-session. Two instances would
		// mean two windows over one another with two captcha fields.
		#openPasswordDialog() {
			if (!this.#passwordDialog) {
				this.#passwordDialog = new PasswordDialog({
					onConfirmed: () => this.#onPasswordConfirmed(),
					onDenied: () => this.#releasePasswordWaiters(false)
				});
			}
			this.#passwordDialog.open();
		}

		// Returns to the client the verdict of the visitor: true means the interrupted request may be
		// repeated. The window itself never repeats anything.
		#awaitPasswordConfirmation() {
			if (!this.#isPublicMode) {
				return Promise.resolve(false);
			}
			return new Promise(resolve => {
				this.#passwordWaiters.push(resolve);
				this.#openPasswordDialog();
			});
		}
		#onPasswordConfirmed() {
			this.#releasePasswordWaiters(true);
			// Called in both cases on purpose. The interrupted requests bring back their own answers, but
			// they are not guaranteed to be the whole set: a wave can interrupt the tree and never reach
			// the route sync at all, and then a retry alone would leave the shell half filled. The price
			// is one repeated read of the tree at the moment of confirmation.
			void this.#fillPublicShell();
		}
		#releasePasswordWaiters(isConfirmed) {
			const waiters = this.#passwordWaiters;
			this.#passwordWaiters = [];
			waiters.forEach(resolve => resolve(isConfirmed));
		}

		// The owner of the transition "skeleton -> filled shell" is the application root, and it is
		// the only place that knows the order: first the tree, then the route. The password window merely
		// reports the success - it writes nothing into the store and loads nothing itself.
		async #fillPublicShell() {
			if (!this.#sidebarFeature) {
				return;
			}
			try {
				await this.#sidebarFeature.store.loadCollections();
			} catch {
				// the store reports load errors on its own
			}

			// Forced: the route context was already resolved once over the skeleton, and without the force
			// the content area would keep the empty document of that first pass.
			await this.#syncRouteState(true, true);
		}

		// welcome_points: one event per KB entry (mount runs once per entry, not per SPA re-render).
		// The ?source scrub is deferred to #bootstrap (post router.isReady) — see #scrubWelcomeSourceFromUrl.
		#trackWelcomeEntry() {
			note_analytics.NoteAnalytics.welcomePoint(this.#resolveWelcomeSource());
		}
		#resolveWelcomeSource() {
			const optionSource = this.#options?.welcomeSource;
			if (main_core.Type.isStringFilled(optionSource)) {
				return optionSource;
			}
			try {
				const querySource = new URLSearchParams(window.location.search).get('source');
				if (main_core.Type.isStringFilled(querySource)) {
					return querySource;
				}
			} catch {
				// ignore malformed location
			}
			return 'left_menu';
		}

		// Drop ?source= from the address bar once it has been read for analytics. It is a one-shot entry
		// marker (e.g. the wiki post-import redirect), so leaving it would litter the URL and re-fire
		// welcome_points on reload. Called after router.isReady() so vue-router has already written its
		// initial history state; replaceState only rewrites the bar and triggers no navigation.
		#scrubWelcomeSourceFromUrl() {
			try {
				const url = new URL(window.location.href);
				if (!url.searchParams.has('source')) {
					return;
				}
				url.searchParams.delete('source');
				const query = url.searchParams.toString();
				const cleaned = url.pathname + (query ? `?${query}` : '') + url.hash;
				window.history.replaceState(window.history.state, '', cleaned);
			} catch {
				// ignore malformed location
			}
		}

		// P4.T4. Diagnostics, not a repair: if the inline script of the mobile entry point did not run,
		// the navigation stops anyway — but it stops with a message instead of silently.
		#checkRouterBase() {
			const base = String(this.#router?.options?.history?.base ?? '');
			const path = String(window.location.pathname ?? '');
			if (base === '' || path === base || path.startsWith(`${base}/`)) {
				return;
			}
			console.error(`[note] the address of the page (${path}) is outside the base of the router (${base}): ` + 'the navigation of the knowledge base will not work');
		}

		// The path above the open article follows a move of it or of an ancestor, made here or learned from
		// pull. The public circuit moves nothing and builds its path from the tree.
		#startDocumentPathTracking() {
			if (this.#isPublicMode) {
				return;
			}
			this.#documentPathRefresher = new DocumentPathRefresher({
				getContext: () => this.#routeDocumentContext,
				fetchPath: documentId => this.#sidebarFeature.actions.getDocumentPath(documentId),
				emit: data => {
					main_core_events.EventEmitter.emit(note_sidebar.NoteEvent.DOCUMENT_PATH_CHANGED, new main_core_events.BaseEvent({
						data
					}));
				}
			});
			this.#handleDocumentMoved = event => {
				this.#documentLinkNavigation?.rememberMove(event.getData());
				void this.#documentPathRefresher?.handleMoved(event.getData());
			};
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.DOCUMENT_MOVED, this.#handleDocumentMoved);
		}
		#stopDocumentPathTracking() {
			if (this.#handleDocumentMoved) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.DOCUMENT_MOVED, this.#handleDocumentMoved);
				this.#handleDocumentMoved = null;
			}
			this.#documentPathRefresher?.destroy();
			this.#documentPathRefresher = null;
		}

		// ALG-02. The depth is counted from the mount of the app, so the hook goes up here rather than
		// with the route sync of `#bootstrap()`: that one is installed only once the data has loaded.
		#startNavigationTracking() {
			this.#navigationState = new NoteNavigationState({
				emit: state => {
					// No bridge, no state: in a browser the depth is counted all the same, but nobody is
					// listening, and `send` is the single place that knows it.
					note_ui_mobileBridge.NoteMobileBridge.send(note_ui_mobileBridge.NoteBridgeEvent.NAVIGATION_STATE, state);
				},
				goBack: () => {
					if (this.#router.currentRoute.value.name === ROUTE_NAME_SEARCH) {
						cancelSearchScreen(this.#router);
					} else {
						this.#router.back();
					}
				}
			});
			this.#removeNavigationAfterEach = this.#router.afterEach((to, from, failure) => {
				notePosition(this.#router?.options?.history?.state?.position);
				this.#navigationState?.handleRouteChange({
					// The only runtime mark of a replacing navigation: `buildState()` of the router sets
					// it in `replace()` and nowhere else.
					replaced: this.#router?.options?.history?.state?.replaced === true,
					failure
				});
			});

			// A press can only arrive through the bridge, so a page without one never reaches `router.back()`.
			this.#unsubscribeNavigationBack = note_ui_mobileBridge.NoteMobileBridge.subscribe(note_ui_mobileBridge.NoteBridgeEvent.NAVIGATION_BACK, data => this.#navigationState?.handleBackPress(data?.pressId));
		}

		// Installed before the initial navigation settles, so the first screen gets its title too.
		#startShellTitleTracking() {
			const messages = {
				NOTE_APP_TREE_TITLE: main_core.Loc.getMessage('NOTE_APP_TREE_TITLE'),
				NOTE_APP_SEARCH_TITLE: main_core.Loc.getMessage('NOTE_APP_SEARCH_TITLE')
			};
			this.#removeShellTitleAfterEach = this.#router.afterEach((to, from, failure) => {
				if (!failure) {
					applyShellTitle(note_ui_mobileBridge.NoteShellHeader, to, from, messages);
				}
			});
		}
		#stopShellTitleTracking() {
			if (main_core.Type.isFunction(this.#removeShellTitleAfterEach)) {
				this.#removeShellTitleAfterEach();
				this.#removeShellTitleAfterEach = null;
			}
			note_ui_mobileBridge.NoteShellHeader.clear('tree');
			note_ui_mobileBridge.NoteShellHeader.clear('app');
		}

		// The theme of the app comes through the bridge and nowhere else: in a browser nothing is sent and
		// the subscription stays idle. The shell is told the page is ready only after that subscription
		// stands, because the answer to that word is the theme.
		#startShellTracking() {
			this.#unsubscribeTheme = note_ui_mobileBridge.NoteMobileBridge.subscribe(note_ui_mobileBridge.NoteBridgeEvent.THEME, data => this.#applyTheme(data?.theme));
			this.#applyShellClass(note_ui_mobileBridge.NoteMobileBridgeContext.get());
			this.#unsubscribeShellContext = note_ui_mobileBridge.NoteMobileBridgeContext.subscribe(event => {
				this.#applyShellClass(event?.data?.declared === true);
			});
			note_ui_mobileBridge.NoteMobileBridge.announceReady();
		}

		// Inside the shell the page scrolls in `.content` and not in the window: the web view of the app is
		// left with nothing to scroll natively. A native scroll of the web view is what the voice button of
		// the app redraws the whole window on, frame after frame - see mobile.css.
		#applyShellClass(insideShell) {
			document.documentElement?.classList.toggle(MOBILE_SHELL_CLASS, insideShell);
		}
		#stopThemeTracking() {
			if (main_core.Type.isFunction(this.#unsubscribeTheme)) {
				this.#unsubscribeTheme();
				this.#unsubscribeTheme = null;
			}
			if (main_core.Type.isFunction(this.#unsubscribeShellContext)) {
				this.#unsubscribeShellContext();
				this.#unsubscribeShellContext = null;
			}
		}
		#stopNavigationTracking() {
			if (main_core.Type.isFunction(this.#removeNavigationAfterEach)) {
				this.#removeNavigationAfterEach();
				this.#removeNavigationAfterEach = null;
			}
			if (main_core.Type.isFunction(this.#unsubscribeNavigationBack)) {
				this.#unsubscribeNavigationBack();
				this.#unsubscribeNavigationBack = null;
			}
			this.#navigationState = null;
		}
		openSearch(options = {}) {
			this.openSearchWindow(options);
		}
		openSearchWindow({
			query = ''
		} = {}) {
			if (this.#isPublicMode || !this.#router || !this.#sidebarFeature) {
				return;
			}
			if (this.#router.currentRoute.value.name === ROUTE_NAME_SEARCH) {
				document.querySelector('.note-search-screen input')?.focus({
					preventScroll: true
				});
				return;
			}
			if (this.#isMobileLayoutState(false) && window.matchMedia(MOBILE_LAYOUT_QUERY).matches) {
				note_searchWindow.searchScreenStore.reset();
				void this.#router.push({
					name: ROUTE_NAME_SEARCH,
					query: query ? {
						q: query
					} : {}
				});
				return;
			}
			const route = this.#router.currentRoute.value;
			const collectionId = route.name === ROUTE_NAME_WORKSPACE ? Number(route.params.id) : null;
			const collection = collectionId ? this.#sidebarFeature.findCollection?.(collectionId) : null;
			note_analytics.NoteAnalytics.searchClicked();
			this.#searchWindow.open({
				query,
				collectionId,
				collectionTitle: String(collection?.name ?? ''),
				resolveItemUrl: item => new URL(this.#router.resolve({
					name: item.type === 'collection' ? ROUTE_NAME_WORKSPACE : ROUTE_NAME_DOCUMENT,
					params: {
						id: item.documentId || item.collectionId
					}
				}).href, window.location.origin).href,
				returnFocus: document.activeElement
			});
		}
		#startSearchWindow() {
			if (this.#isPublicMode) {
				return;
			}
			this.#searchWindow = note_searchWindow.SearchWindow.getInstance();
			this.#searchWindow.subscribe('open-document', this.#onSearchDocument);
			this.#searchWindow.subscribe('open-collection', this.#onSearchCollection);
			main_core.Event.bind(document, 'keydown', this.#onSearchKeydown);
			this.#removeSearchAfterEach = this.#router.afterEach((to, from, failure) => {
				if (!failure) {
					this.#navigationState?.closeLayer('note-search-screen-entry');
					if (to.name === ROUTE_NAME_SEARCH && !this.#router.options.history.state?.back) {
						this.#navigationState?.openLayer('note-search-screen-entry', () => {
							void this.#router.replace({
								name: ROUTE_NAME_TREE
							});
						});
					}
				}
				if (!failure && (to.name === ROUTE_NAME_TREE || to.name === ROUTE_NAME_SEARCH && ![ROUTE_NAME_DOCUMENT, ROUTE_NAME_SEARCH].includes(from.name))) {
					note_searchWindow.searchScreenStore.reset();
				}
				if (this.#pendingSearchQuery === null) {
					return;
				}
				const query = this.#pendingSearchQuery;
				this.#pendingSearchQuery = null;
				if ([ROUTE_NAME_HOME, ROUTE_NAME_TREE].includes(to.name) && (!failure || to.fullPath === from.fullPath)) {
					this.openSearchWindow({
						query
					});
				}
			});
		}
		#onSearchKeydown = event => {
			if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') {
				return;
			}
			if (this.#searchWindow?.isOpen()) {
				event.preventDefault();
				this.#searchWindow.close();
				return;
			}
			const target = event.target;
			if (main_core.Type.isElementNode(target) && (target.isContentEditable || target.closest('input, textarea'))) {
				return;
			}
			event.preventDefault();
			this.openSearchWindow();
		};
		#onSearchDocument = event => {
			const documentId = Number(event.getData().item?.documentId);
			if (documentId > 0) {
				note_analytics.NoteAnalytics.documentViewed('search');
				void this.#router.push({
					name: ROUTE_NAME_DOCUMENT,
					params: {
						id: documentId
					}
				});
			}
		};
		#onSearchCollection = event => {
			const collectionId = Number(event.getData().item?.collectionId);
			if (collectionId > 0) {
				note_analytics.NoteAnalytics.collectionViewed('search_page');
				void this.#router.push({
					name: ROUTE_NAME_WORKSPACE,
					params: {
						id: collectionId
					}
				});
			}
		};
		#stopSearchWindow() {
			main_core.Event.unbind(document, 'keydown', this.#onSearchKeydown);
			this.#removeSearchAfterEach?.();
			this.#removeSearchAfterEach = null;
			this.#pendingSearchQuery = null;
			note_searchWindow.searchScreenStore.reset();
			if (this.#searchWindow) {
				this.#searchWindow.unsubscribe('open-document', this.#onSearchDocument);
				this.#searchWindow.unsubscribe('open-collection', this.#onSearchCollection);
				this.#searchWindow.close();
				this.#searchWindow = null;
			}
		}
		destroy() {
			this.#stopSearchWindow();
			if (this.#publicPull) {
				this.#publicPull.stop();
				this.#publicPull = null;
			}
			if (this.#passwordDialog) {
				this.#passwordDialog.close();
				this.#passwordDialog = null;
			}

			// Nothing may stay hanging on a window that is gone.
			this.#releasePasswordWaiters(false);
			if (this.#refusalRouter) {
				note_client.setRefusalHandler(null);
				this.#refusalRouter = null;
			}

			// The scope dies with the application: a token left behind would hand the next mount - the
			// combat one included - a link it was never given.
			note_client.setPublicScope('');
			destroyAccessDeniedDialog();
			this.#printMode?.stop();
			this.#printMode = null;
			this.#unwatchMobileLayout();
			this.#applyMobileClass(false);
			this.#stopThemeTracking();
			this.#stopNavigationTracking();
			this.#stopShellTitleTracking();
			this.#documentLinkNavigation?.cancelActiveAttempt();
			this.#accessRequestFlow?.cancel();
			if (main_core.Type.isFunction(this.#childrenWatchStop)) {
				this.#childrenWatchStop();
				this.#childrenWatchStop = null;
			}
			if (this.#app) {
				this.#app.unmount();
				this.#app = null;
			}
			if (this.#sidebarFeature) {
				this.#sidebarFeature.destroy();
				this.#sidebarFeature = null;
			}
			if (main_core.Type.isFunction(this.#removeRouteAfterEach)) {
				this.#removeRouteAfterEach();
				this.#removeRouteAfterEach = null;
			}
			if (this.#handleDocRenamed) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.DOCUMENT_RENAMED, this.#handleDocRenamed);
				this.#handleDocRenamed = null;
			}
			if (this.#handleCollectionRenamed) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.COLLECTION_RENAMED, this.#handleCollectionRenamed);
				this.#handleCollectionRenamed = null;
			}
			if (this.#handleChildrenChanged) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.DOCUMENT_CHILDREN_CHANGED, this.#handleChildrenChanged);
				this.#handleChildrenChanged = null;
			}
			if (this.#handlePullEvent) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.PULL_EVENT, this.#handlePullEvent);
				this.#handlePullEvent = null;
			}
			if (this.#handleTemplatesRequested) {
				main_core_events.EventEmitter.unsubscribe(note_sidebar.NoteEvent.TEMPLATES_OPEN_REQUESTED, this.#handleTemplatesRequested);
				this.#handleTemplatesRequested = null;
			}
			this.#templatesLauncher?.close();
			this.#templatesLauncher = null;
			this.#stopDocumentPathTracking();
			this.#documentActions = null;
			this.#documentLinkNavigation = null;
			this.#accessRequestFlow = null;
			this.#accessCascadeHandler = null;
			this.#routeDocumentResolver = null;
			this.#routeDocumentContext = null;
			this.#routeSyncId = 0;
			this.#lastSyncedRouteKey = '';
			this.#restoreBasePageTitle();
			this.#initialCollections = null;
			this.#hasInitialCollectionsHydration = false;
			this.#initialSidebarContext = null;
			this.#hasInitialSidebarHydration = false;
			this.#isInitialRouteContextConsumed = false;
			this.#basePageTitle = '';
			this.#lastKnownCollectionId = 0;
			this.#lastKnownCollectionTitle = '';
			this.#previousRouteName = '';
			this.#router = null;
			this.#themeState = null;
			this.#themeActions = null;
			this.#themeRoot = null;
			this.#documentWidthState = null;
			this.#documentWidthApi = null;
			this.#documentWidthActions = null;
			this.#documentWidthRoot = null;
			this.#tariffBlocked = false;
		}
		#extractTheme(theme) {
			return theme === note_ui_themeContext.NoteTheme.DARK ? note_ui_themeContext.NoteTheme.DARK : note_ui_themeContext.NoteTheme.LIGHT;
		}

		// In the public circuit the mount data carry no theme (a visitor has no portal settings), so the
		// starting value is what this browser remembers, and the default when it remembers nothing.
		#resolveInitialDocumentFullWidth() {
			if (this.#isPublicMode) {
				return LocalPreferences.loadDocumentFullWidth() ?? false;
			}
			return Boolean(this.#options.documentFullWidth);
		}
		#resolveInitialTheme() {
			if (this.#isPublicMode) {
				return this.#extractTheme(LocalPreferences.loadTheme() ?? note_ui_themeContext.NoteTheme.LIGHT);
			}
			return this.#extractTheme(this.#options.theme);
		}

		// Same for the panel: browser storage in the public circuit, mount data in the combat one. A
		// browser with storage switched off gives null here, and the sidebar falls back to its defaults.
		#resolveSidebarOptions() {
			if (this.#isPublicMode) {
				return this.#extractSidebarOptions(LocalPreferences.loadSidebarState());
			}
			return this.#extractSidebarOptions(this.#options.sidebarOptions);
		}

		/**
		 * The server flag and the app outrank the width: inside the native wrapping the page stays mobile
		 * however wide the window is. The server flag alone is not enough - a reload in the webview loses it.
		 */
		#isMobileLayout(isNarrow) {
			return resolveMobileLayout({
				mobileEntry: Boolean(this.#options.isMobile),
				insideApp: note_ui_mobileBridge.isInsideMobileApp() || note_ui_mobileBridge.NoteMobileBridgeContext.get(),
				narrow: Boolean(isNarrow)
			});
		}

		// The initial value is taken from the same query as the later ones: window.innerWidth counts the
		// scrollbar and the two measurements part ways right at the threshold.
		#watchMobileLayout() {
			// The bridge is declared after the first frame, so the layout chosen at mount may have to turn.
			this.#unsubscribeLayoutBridgeContext = note_ui_mobileBridge.NoteMobileBridgeContext.subscribe(() => {
				if (this.#printMode?.isPrinting()) {
					return;
				}
				this.#applyMobileLayout(this.#isMobileLayout(this.#mobileLayoutQuery?.matches));
			});
			if (!main_core.Type.isFunction(window.matchMedia)) {
				return false;
			}
			this.#mobileLayoutQuery = window.matchMedia(MOBILE_LAYOUT_QUERY);
			this.#handleMobileLayoutChange = event => {
				// The sheet is narrower than the window: the layout it gets is the one the screen had.
				if (this.#printMode?.isPrinting()) {
					return;
				}
				this.#applyMobileLayout(this.#isMobileLayout(event.matches));
			};
			main_core.Event.bind(this.#mobileLayoutQuery, 'change', this.#handleMobileLayoutChange);
			return this.#mobileLayoutQuery.matches;
		}
		#unwatchMobileLayout() {
			if (main_core.Type.isFunction(this.#unsubscribeLayoutBridgeContext)) {
				this.#unsubscribeLayoutBridgeContext();
				this.#unsubscribeLayoutBridgeContext = null;
			}
			if (this.#mobileLayoutQuery !== null && this.#handleMobileLayoutChange !== null) {
				main_core.Event.unbind(this.#mobileLayoutQuery, 'change', this.#handleMobileLayoutChange);
			}
			this.#mobileLayoutQuery = null;
			this.#handleMobileLayoutChange = null;
		}
		#applyMobileLayout(isMobile) {
			this.#sidebarFeature?.setSidebarMobile(isMobile);
			this.#applyMobileClass(isMobile);
			this.#replaceRouteForLayout(isMobile);
		}

		// Turning the device across the threshold swaps home and the tree screen in place.
		#replaceRouteForLayout(isMobile) {
			const route = this.#router?.currentRoute?.value;
			if (!route || route.matched.length === 0 || route.name === ROUTE_NAME_SEARCH || this.#searchWindow?.isOpen()) {
				return;
			}
			const target = resolveLayoutRedirect(route, {
				isMobile,
				publicMode: this.#isPublicMode
			});
			if (target) {
				void this.#router.replace(target);
			}
		}
		#isMobileLayoutState(fallback) {
			const isMobile = this.#sidebarFeature?.state?.isMobile;
			return main_core.Type.isBoolean(isMobile) ? isMobile : Boolean(fallback);
		}
		#applyMobileClass(isMobile) {
			const root = document.documentElement;
			if (!root) {
				return;
			}
			root.classList.toggle('note-mobile', Boolean(isMobile));
		}
		#startPrintMode() {
			if (!this.#themeRoot) {
				return;
			}
			this.#printMode = new PrintMode({
				root: this.#themeRoot,
				lightClass: note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(note_ui_themeContext.NoteTheme.LIGHT),
				darkClass: note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(note_ui_themeContext.NoteTheme.DARK),
				getContextClass: () => note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(this.#themeState?.theme ?? note_ui_themeContext.NoteTheme.LIGHT),
				// The width may have crossed the threshold while the layout stood still.
				onEnd: () => this.#applyMobileLayout(this.#isMobileLayout(this.#mobileLayoutQuery?.matches))
			});
			this.#printMode.start();
		}
		#applyThemeClass(theme) {
			if (!this.#themeRoot) {
				return;
			}
			const lightClass = note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(note_ui_themeContext.NoteTheme.LIGHT);
			const darkClass = note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(note_ui_themeContext.NoteTheme.DARK);
			const targetClass = note_ui_themeContext.NoteThemeContext.resolveDesignSystemContext(theme);
			this.#themeRoot.classList.remove(lightClass, darkClass);
			this.#themeRoot.classList.add(targetClass);

			// Inside the shell the context goes on the root of the document as well, so that the page has a
			// colour of its own past the edges of the app: the elastic scroll of iOS pulls the content away
			// and shows what lies under it, and under it is the root, which the context on the container
			// never reaches - a white strip in a dark theme. On the web the root belongs to the portal and
			// is left alone.
			if (this.#options.isMobile) {
				const root = document.documentElement;
				root.classList.remove(lightClass, darkClass);
				root.classList.add(targetClass);
			}
			note_ui_themeContext.NoteThemeContext.set(theme);
		}

		/**
		 * The one path a theme reaches the page by, whoever asked for it.
		 *
		 * @returns whether the theme of the page actually changed.
		 */
		#applyTheme(theme) {
			const normalized = this.#extractTheme(theme);
			if (!this.#themeState || this.#themeState.theme === normalized) {
				return false;
			}
			this.#themeState.theme = normalized;
			this.#applyThemeClass(normalized);
			return true;
		}

		// The switch of the panel: the only place the preference of the user is written down. The theme of
		// the app goes the same way without this line, or one visit from a phone would repaint the web.
		#setTheme(theme) {
			if (this.#applyTheme(theme)) {
				void this.#themeApi?.save(this.#themeState.theme);
			}
		}
		#applyDocumentWidthClass(fullWidth) {
			this.#documentWidthRoot?.classList.toggle('note-editor-app--full-width', fullWidth);
		}
		#toggleDocumentWidth() {
			if (!this.#documentWidthState) {
				return;
			}
			const fullWidth = !this.#documentWidthState.fullWidth;
			this.#documentWidthState.fullWidth = fullWidth;
			this.#applyDocumentWidthClass(fullWidth);
			void this.#documentWidthApi?.save(fullWidth);
		}
		#toggleTheme() {
			if (!this.#themeState) {
				return;
			}
			this.#setTheme(this.#themeState.theme === note_ui_themeContext.NoteTheme.DARK ? note_ui_themeContext.NoteTheme.LIGHT : note_ui_themeContext.NoteTheme.DARK);
		}
		async #bootstrap() {
			try {
				await this.#router.isReady();

				// Tariff/tool block: the interface stays mounted behind the tariff slider
				// (template opens it and redirects away on close). Hydrate the sidebar from
				// server data (no AJAX) so it renders, but skip the welcome redirect, sidebar
				// bootstrap and route auto-select — otherwise the HOME->WORKSPACE fallback fires
				// a listByCollection bootstrap AJAX that the server tariff gate rejects, surfacing
				// an error toast on top of the slider. The slider is the only UX under a block.
				if (this.#tariffBlocked) {
					this.#hydrateFromInitialCollections();
					this.#hydrateFromInitialSidebarContext();
					await redirectTariffBlockedRoute(this.#router);
					return;
				}

				// After the router settled its initial navigation: scrubbing earlier races with
				// vue-router rewriting history state from the URL it captured at boot (?source would return).
				this.#scrubWelcomeSourceFromUrl();
				await this.#applyWelcomeRedirect();
				const hasInitialCollections = this.#hydrateFromInitialCollections();
				this.#hydrateFromInitialSidebarContext();
				await this.#sidebarFeature.bootstrap({
					skipInitialCollectionsLoad: hasInitialCollections
				});
				await this.#syncRouteState(true);
				if (!main_core.Type.isFunction(this.#removeRouteAfterEach)) {
					this.#removeRouteAfterEach = this.#router.afterEach((to, from, failure) => {
						this.#previousRouteName = String(from?.name || '');
						const navigation = this.#documentLinkNavigation?.onRouteAfterEach(to, failure) ?? null;

						// Hash-only navigation within the same document: skip resync so an anchor click
						// doesn't refetch/remount the document. The editor scrolls via its own $route.hash watcher.
						const sameRoute = to?.name === from?.name && String(to?.params?.id ?? '') === String(from?.params?.id ?? '');
						if (sameRoute && to?.hash !== from?.hash) {
							this.#documentLinkNavigation?.finalizeRouteSync(navigation?.attemptId ?? null);
							return;
						}
						void this.#syncRouteState(false).finally(() => {
							this.#documentLinkNavigation?.finalizeRouteSync(navigation?.attemptId ?? null);
						});
					});
				}

				// afterEach reports a navigation only from the moment it is installed, and everything
				// above it waits on requests. A move made in that window - a visitor clicking a card of
				// the list as it appears - would be reported to nobody, and the page it opened would
				// stay on its loader until a reload. The address is read once more here, with the guard
				// already in place, and a move is caught up on.
				if (this.#currentRouteKey() !== this.#lastSyncedRouteKey) {
					await this.#syncRouteState(false);
				}
			} catch {
				// sidebar/app keep local error handling
			}
		}
		#currentRouteKey() {
			return String(this.#router?.currentRoute?.value?.fullPath ?? '');
		}
		async #syncRouteState(withCollectionFallback = false, force = false) {
			const syncId = ++this.#routeSyncId;
			this.#lastSyncedRouteKey = this.#currentRouteKey();
			// A new opening starts here, so the previous one is over: its answers no longer reach the
			// screen and its countdown stops. A request the server accepted is not withdrawn by this.
			this.#accessRequestFlow?.cancel();
			this.#applyImmediateSharedFlag();
			this.#captureLastKnownCollectionFromRoute();
			await this.#syncRouteDocumentContext(syncId, force);
			if (syncId !== this.#routeSyncId || !this.#sidebarFeature) {
				return;
			}
			await this.#sidebarFeature.syncFromRouteContext(withCollectionFallback, {
				previousRouteName: this.#previousRouteName ?? ''
			});
		}
		#applyImmediateSharedFlag() {
			if (!this.#sidebarFeature) {
				return;
			}
			const routeName = String(this.#router?.currentRoute?.value?.name || '');
			if (typeof this.#sidebarFeature.setSharedView === 'function') {
				this.#sidebarFeature.setSharedView(routeName === ROUTE_NAME_SHARED);
			}
			if (typeof this.#sidebarFeature.setArchiveView === 'function') {
				this.#sidebarFeature.setArchiveView(routeName === ROUTE_NAME_ARCHIVE);
			}
			if (typeof this.#sidebarFeature.setRecycleBinView === 'function') {
				this.#sidebarFeature.setRecycleBinView(routeName === ROUTE_NAME_RECYCLE_BIN);
			}
		}
		#captureLastKnownCollectionFromRoute() {
			if (!this.#sidebarFeature || !this.#router) {
				return;
			}
			const route = this.#router.currentRoute?.value ?? null;
			const routeName = String(route?.name || '');
			if (routeName !== ROUTE_NAME_WORKSPACE) {
				return;
			}
			const collectionId = Number(route?.params?.id);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return;
			}
			const collection = this.#sidebarFeature.findCollection?.(collectionId) ?? null;
			const title = collection?.name;
			this.#updateLastKnownCollection(collectionId, main_core.Type.isStringFilled(title) ? String(title) : '');
		}
		#updateLastKnownCollection(collectionId, collectionTitle) {
			const id = Number(collectionId);
			if (!Number.isInteger(id) || id <= 0) {
				return;
			}
			if (id !== this.#lastKnownCollectionId) {
				this.#lastKnownCollectionId = id;
				this.#lastKnownCollectionTitle = String(collectionTitle ?? '');
				return;
			}

			// Same collection: keep an existing non-empty title rather than overwriting it with empty
			// (e.g. when sidebar hasn't hydrated the collection name yet during a fast navigation).
			if (main_core.Type.isStringFilled(collectionTitle)) {
				this.#lastKnownCollectionTitle = String(collectionTitle);
			}
		}
		async #syncRouteDocumentContext(syncId, force = false) {
			if (!this.#router || !this.#routeDocumentResolver || !this.#routeDocumentContext) {
				return;
			}
			const routeDocId = this.#extractRouteDocumentId(this.#router.currentRoute?.value);
			if (this.#applyInitialRouteDocumentContext(routeDocId)) {
				return;
			}

			// Idempotent guard: the same document is already loaded. A hash-only anchor click (or any
			// spurious route resync where the afterEach hash guard didn't fire due to transient from/to
			// state) must not refetch and remount an already-open document. `force` lets deliberate
			// same-route reloads (restore-from-trash, sidebar reload) bypass this.
			const current = this.#routeDocumentContext;
			if (!force && routeDocId > 0 && Number(current.docId) === routeDocId && current.status === 'ready' && main_core.Type.isPlainObject(current.document)) {
				return;
			}
			if (routeDocId <= 0) {
				this.#setRouteDocumentContext({
					status: 'idle',
					docId: 0,
					document: null,
					ancestors: [],
					errorMessage: '',
					viewMode: this.#resolveViewMode()
				});
				return;
			}
			this.#setRouteDocumentContext({
				status: 'loading',
				docId: routeDocId,
				document: null,
				preview: this.#extractSidebarDocumentPreview(routeDocId),
				ancestors: [],
				openContext: null,
				errorMessage: '',
				viewMode: this.#resolveViewMode()
			});
			const routeHash = this.#router.currentRoute?.value?.hash ?? '';
			const prepared = this.#documentLinkNavigation?.consumePrepared(routeDocId, routeHash) ?? null;
			// Moves of the article learned while it was opened from a link: the route is loading, so they wait
			// for it the way the moves learned from now on do.
			const learned = this.#documentLinkNavigation?.takeMoves(routeDocId);
			for (const move of learned?.items ?? []) {
				void this.#documentPathRefresher?.handleMoved(move);
			}
			if (learned?.overflowed) {
				void this.#documentPathRefresher?.handleLostMoves();
			}
			const fullContext = !this.#isDocumentLoadedInSidebar(routeDocId);
			const resolved = prepared ?? (await this.#routeDocumentResolver.resolve(routeDocId, {
				fullContext
			}));
			if (syncId !== this.#routeSyncId) {
				return;
			}

			// How much lies inside the document is told by `get` itself: the row of the sidebar may be a card
			// that knows nothing of its level, and taking it over the answer hid the block of nested
			// documents. Only an answer without the size (an older server, the public one) falls back to
			// the row, which is in the sidebar - that is why the cheap route was taken at all.
			if (!fullContext && main_core.Type.isPlainObject(resolved.document)) {
				const answeredChildCount = resolved.document.childCount;
				if (answeredChildCount !== undefined && answeredChildCount !== null) {
					resolved.document.childCount = Number(answeredChildCount) || 0;
					resolved.document.hasChildren = Boolean(resolved.document.hasChildren ?? resolved.document.childCount > 0);
				} else {
					const sidebarDoc = this.#sidebarFeature?.findLoadedDocumentAnywhere?.(routeDocId) ?? null;
					if (sidebarDoc) {
						resolved.document.childCount = Number(sidebarDoc.childCount) || 0;
						resolved.document.hasChildren = Boolean(sidebarDoc.hasChildren);
					}
				}
			}
			this.#setRouteDocumentContext({
				status: resolved.status,
				docId: routeDocId,
				document: resolved.document,
				ancestors: resolved.ancestors,
				openContext: resolved.openContext,
				errorMessage: resolved.errorMessage,
				viewMode: this.#resolveViewModeFromDocument(resolved.document)
			});
			if (resolved.status === 'access_denied') {
				this.#accessRequestFlow?.begin(routeDocId);
			}
			if (resolved.status === 'ready' && main_core.Type.isPlainObject(resolved.document)) {
				const resolvedCollectionId = Number(resolved.document.collectionId);
				const resolvedCollectionTitle = String(resolved.document.collectionTitle ?? '');
				if (Number.isInteger(resolvedCollectionId) && resolvedCollectionId > 0) {
					this.#updateLastKnownCollection(resolvedCollectionId, resolvedCollectionTitle);
				}
				this.#armChildDocuments(routeDocId, resolved.document);
			}
		}
		#resolveViewModeFromDocument(document) {
			if (main_core.Type.isPlainObject(document)) {
				if (document.isTrashed) {
					return 'recyclebin';
				}
				if (document.isArchived) {
					return 'archive';
				}
				if (document.sharedAccess) {
					return 'shared';
				}

				// Loaded document is the source of truth: don't fall back to route hints,
				// otherwise stale previousRouteName (e.g. 'recyclebin' after Restore) keeps
				// the breadcrumb root in trash mode via header's effectiveMode hint branch.
				return 'normal';
			}
			return this.#resolveViewMode();
		}
		#isDocumentLoadedInSidebar(docId) {
			if (!this.#sidebarFeature || typeof this.#sidebarFeature.isDocumentLoaded !== 'function') {
				return false;
			}
			return Boolean(this.#sidebarFeature.isDocumentLoaded(docId));
		}
		#extractSidebarDocumentPreview(docId) {
			const sidebarDoc = this.#sidebarFeature?.findLoadedDocumentAnywhere?.(docId) ?? null;
			const sidebarAncestors = Array.isArray(this.#sidebarFeature?.getAncestorsForDocument?.(docId)) ? this.#sidebarFeature.getAncestorsForDocument(docId) : [];
			let collectionIdRaw = Number(sidebarDoc?.collectionId ?? 0) || 0;
			if (collectionIdRaw === 0) {
				// Fallback: when navigating from /workspace/X the doc may not be in the sidebar tree yet
				// (workspace uses listByCollection, not listByParent), but the sidebar still has the
				// originating collection selected — use it for the breadcrumb.
				collectionIdRaw = Number(this.#sidebarFeature?.state?.selectedCollectionId ?? 0) || 0;
			}
			if (collectionIdRaw === 0 && this.#lastKnownCollectionId > 0) {
				collectionIdRaw = this.#lastKnownCollectionId;
			}
			if (collectionIdRaw <= 0) {
				return sidebarDoc ? {
					title: String(sidebarDoc.title ?? ''),
					collectionId: 0,
					collectionTitle: '',
					isArchived: Boolean(sidebarDoc.isArchived),
					ancestors: sidebarAncestors
				} : null;
			}
			const collection = this.#sidebarFeature?.findCollection?.(collectionIdRaw) ?? null;
			let collectionTitle = String(sidebarDoc?.collectionTitle || collection?.name || '');
			if (collectionTitle === '' && collectionIdRaw === this.#lastKnownCollectionId) {
				collectionTitle = this.#lastKnownCollectionTitle;
			}
			return {
				title: String(sidebarDoc?.title ?? ''),
				collectionId: collectionIdRaw,
				collectionTitle,
				isArchived: Boolean(sidebarDoc?.isArchived),
				ancestors: sidebarAncestors
			};
		}
		#extractRouteDocumentId(route) {
			if (!route || route.name !== ROUTE_NAME_DOCUMENT) {
				return 0;
			}
			const docId = Number(route.params?.id);
			return Number.isInteger(docId) && docId > 0 ? docId : 0;
		}
		#createRouteDocumentContext() {
			return {
				status: 'idle',
				docId: 0,
				document: null,
				preview: null,
				ancestors: [],
				openContext: null,
				errorMessage: '',
				viewMode: 'normal',
				titleDefault: false,
				titleFocusOnTouch: false,
				children: [],
				childrenLoading: false,
				childrenHasMore: false,
				loadChildren: () => {},
				loadMoreChildren: () => {},
				// Rights-refusal screen. The flags are never cached between openings of the article: other
				// people's actions change them, so every opening reads them anew.
				accessRequestLoading: false,
				accessRequestSubmitting: false,
				accessRequestAvailable: false,
				accessRequestRequested: false,
				accessRequestRetryAfterSeconds: 0,
				requestAccess: () => {
					void this.#accessRequestFlow?.submit();
				},
				reloadRouteDocumentContext: () => this.#reloadRouteDocumentContext()
			};
		}
		async #reloadRouteDocumentContext() {
			await this.#syncRouteState(false, true);
		}
		#createAccessRequestFlow() {
			return new AccessRequestFlow({
				applyState: patch => this.#applyAccessRequestState(patch),
				// The right to view is rechecked by the server on the reread: the snapshot only says the
				// article is worth asking for again, it is not grounds to show what is in it.
				reloadDocument: () => {
					void this.#syncRouteState(false, true);
				},
				notify: (content, category) => this.#notify(content, category)
			});
		}
		#createAccessCascadeHandler() {
			return new AccessCascadeHandler({
				getContext: () => this.#routeDocumentContext,
				refetch: () => this.#syncRouteState(false, true)
			});
		}
		#applyAccessRequestState(patch) {
			const context = this.#routeDocumentContext;
			if (!context || !main_core.Type.isPlainObject(patch)) {
				return;
			}
			if ('accessRequestLoading' in patch) {
				context.accessRequestLoading = Boolean(patch.accessRequestLoading);
			}
			if ('accessRequestSubmitting' in patch) {
				context.accessRequestSubmitting = Boolean(patch.accessRequestSubmitting);
			}
			if ('accessRequestAvailable' in patch) {
				context.accessRequestAvailable = Boolean(patch.accessRequestAvailable);
			}
			if ('accessRequestRequested' in patch) {
				context.accessRequestRequested = Boolean(patch.accessRequestRequested);
			}
			if ('accessRequestRetryAfterSeconds' in patch) {
				context.accessRequestRetryAfterSeconds = toWholeSeconds(patch.accessRequestRetryAfterSeconds);
			}
		}
		#resolveViewMode() {
			const routeName = String(this.#router?.currentRoute?.value?.name || '');
			if (routeName === ROUTE_NAME_ARCHIVE) {
				return 'archive';
			}
			if (routeName === ROUTE_NAME_RECYCLE_BIN) {
				return 'recyclebin';
			}
			if (routeName === ROUTE_NAME_SHARED) {
				return 'shared';
			}
			if (routeName !== ROUTE_NAME_DOCUMENT) {
				return 'normal';
			}

			// /document/N: prefer the doc's own flags from sidebar — sidebar tree is the most reliable
			// signal during loading (e.g. user came from /archive but clicked a regular collection doc
			// from the sidebar; previousRouteName='archive' must NOT poison the breadcrumb root).
			const docId = this.#extractRouteDocumentId(this.#router?.currentRoute?.value);
			const sidebarDoc = docId > 0 ? this.#sidebarFeature?.findLoadedDocumentAnywhere?.(docId) ?? null : null;
			if (sidebarDoc) {
				if (sidebarDoc.isTrashed) {
					return 'recyclebin';
				}
				if (sidebarDoc.isArchived) {
					return 'archive';
				}
				if (sidebarDoc.sharedAccess) {
					return 'shared';
				}
				return 'normal';
			}

			// Sidebar doesn't know the doc: use the source route as a hint while the backend resolves.
			if (this.#previousRouteName === ROUTE_NAME_ARCHIVE) {
				return 'archive';
			}
			if (this.#previousRouteName === ROUTE_NAME_RECYCLE_BIN) {
				return 'recyclebin';
			}
			if (this.#previousRouteName === ROUTE_NAME_SHARED) {
				return 'shared';
			}
			const existingDoc = this.#routeDocumentContext?.document;
			if (main_core.Type.isPlainObject(existingDoc)) {
				if (existingDoc.isTrashed) {
					return 'recyclebin';
				}
				if (existingDoc.isArchived) {
					return 'archive';
				}
				if (existingDoc.sharedAccess) {
					return 'shared';
				}
			}
			return 'normal';
		}
		#getBrowserDocument() {
			const documentRef = window?.document;
			return documentRef ?? null;
		}
		#setRouteDocumentContext(nextContext) {
			const context = this.#routeDocumentContext;
			if (!context) {
				return;
			}
			context.status = String(nextContext?.status || 'idle');
			context.docId = Number(nextContext?.docId || 0);
			context.document = main_core.Type.isPlainObject(nextContext?.document) ? nextContext.document : null;
			context.preview = main_core.Type.isPlainObject(nextContext?.preview) ? nextContext.preview : null;
			context.ancestors = Array.isArray(nextContext?.ancestors) ? nextContext.ancestors : [];
			context.openContext = main_core.Type.isPlainObject(nextContext?.openContext) ? nextContext.openContext : null;
			context.errorMessage = String(nextContext?.errorMessage || '');
			context.viewMode = main_core.Type.isStringFilled(nextContext?.viewMode) ? String(nextContext.viewMode) : 'normal';
			context.children = Array.isArray(nextContext?.children) ? nextContext.children : [];
			context.childrenLoading = false;
			context.childrenHasMore = false;
			context.loadChildren = () => {};
			context.loadMoreChildren = () => {};
			context.accessRequestLoading = false;
			context.accessRequestSubmitting = false;
			context.accessRequestAvailable = false;
			context.accessRequestRequested = false;
			context.accessRequestRetryAfterSeconds = 0;
			context.autoEdit = context.status === 'ready' ? Boolean(context.autoEdit) : false;
			context.titleDefault = context.status === 'ready' ? Boolean(context.titleDefault) : false;
			// A new article made from the sheet of the application: its title waits for a touch to take the focus.
			context.titleFocusOnTouch = context.autoEdit ? Boolean(context.titleFocusOnTouch) : false;
			this.#syncPageTitle();
			if (context.status === 'ready') {
				// A move learned while the article loaded may postdate what was read.
				void this.#documentPathRefresher?.handleRouteReady();
			}
		}
		#syncPageTitle() {
			const documentRef = this.#getBrowserDocument();
			if (!documentRef) {
				return;
			}
			const docTitle = this.#extractRouteDocumentTitle();
			const fallbackTitle = this.#basePageTitle;
			const nextTitle = docTitle === '' ? fallbackTitle : docTitle;
			if (documentRef.title !== nextTitle) {
				documentRef.title = nextTitle;
			}
		}
		#extractRouteDocumentTitle() {
			const context = this.#routeDocumentContext;
			if (!context || String(context.status) !== 'ready' || !main_core.Type.isPlainObject(context.document)) {
				return '';
			}
			return String(context.document.title ?? '').trim();
		}
		#restoreBasePageTitle() {
			const documentRef = this.#getBrowserDocument();
			if (!documentRef) {
				return;
			}
			if (main_core.Type.isStringFilled(this.#basePageTitle)) {
				documentRef.title = this.#basePageTitle;
			}
		}
		#resolveCurrentPageTitle() {
			const documentRef = this.#getBrowserDocument();
			if (!documentRef) {
				return '';
			}
			return String(documentRef.title ?? '');
		}
		#extractInitialSidebarContext(initialSidebarContext) {
			return main_core.Type.isPlainObject(initialSidebarContext) ? initialSidebarContext : null;
		}
		#extractSidebarOptions(sidebarOptions) {
			if (!main_core.Type.isPlainObject(sidebarOptions)) {
				return null;
			}
			const width = Number(sidebarOptions.width);
			if (!Number.isFinite(width)) {
				return null;
			}
			return {
				width: Math.trunc(width),
				collapsed: Boolean(sidebarOptions.collapsed),
				// Which blocks of the panel stand open. Passed through as they came: absent means "never set",
				// which the sidebar answers with an open block - so a missing key must not become `false` here.
				favoritesOpen: sidebarOptions.favoritesOpen,
				collectionsOpen: sidebarOptions.collectionsOpen
			};
		}
		#extractInitialCollections(initialCollections) {
			if (!main_core.Type.isPlainObject(initialCollections)) {
				return null;
			}
			if (!Array.isArray(initialCollections.items)) {
				return null;
			}
			return initialCollections;
		}

		// The knowledge base a public link leads to. Server-rendered with the shell and the only base of
		// the payload of a visitor, so the public answers, which carry no base of their own, are read
		// against it.
		#publicCollectionId() {
			if (!this.#isPublicMode) {
				return 0;
			}
			const first = this.#initialCollections?.items?.[0] ?? null;
			const id = Number(main_core.Type.isPlainObject(first) ? first.id : 0);
			return Number.isInteger(id) && id > 0 ? id : 0;
		}
		#extractInitialFavorites(initialFavorites) {
			if (!main_core.Type.isPlainObject(initialFavorites) || !Array.isArray(initialFavorites.items)) {
				return null;
			}
			return initialFavorites;
		}
		#extractCount(raw) {
			const value = Number(raw);
			return Number.isInteger(value) && value > 0 ? value : 0;
		}
		async #applyWelcomeRedirect() {
			const welcomeDocId = Number(this.#options?.initialWelcomeDocId || 0);
			if (!Number.isInteger(welcomeDocId) || welcomeDocId <= 0) {
				return;
			}
			if (this.#router.currentRoute.value.name !== ROUTE_NAME_HOME || this.#router.currentRoute.value.redirectedFrom?.name === ROUTE_NAME_SEARCH) {
				return;
			}
			await this.#router.replace({
				name: ROUTE_NAME_DOCUMENT,
				params: {
					id: String(welcomeDocId)
				}
			});
		}
		#hydrateFromInitialCollections() {
			if (!this.#sidebarFeature || !this.#initialCollections) {
				return false;
			}
			const hydrated = this.#sidebarFeature.hydrateInitialCollections(this.#initialCollections);
			this.#hasInitialCollectionsHydration = Boolean(hydrated);
			return this.#hasInitialCollectionsHydration;
		}
		#hydrateFromInitialSidebarContext() {
			if (!this.#sidebarFeature || !this.#initialSidebarContext) {
				return false;
			}
			const hydrated = this.#sidebarFeature.hydrateFromInitialContext(this.#initialSidebarContext);
			this.#hasInitialSidebarHydration = Boolean(hydrated);
			return this.#hasInitialSidebarHydration;
		}
		#applyInitialRouteDocumentContext(routeDocId) {
			if (this.#isInitialRouteContextConsumed || !this.#hasInitialSidebarHydration || !this.#initialSidebarContext || routeDocId <= 0) {
				return false;
			}
			const initialDocument = this.#normalizeInitialDocument(this.#initialSidebarContext.document);
			if (!initialDocument) {
				return false;
			}
			if (Number(initialDocument.id) !== routeDocId) {
				return false;
			}
			this.#setRouteDocumentContext({
				status: 'ready',
				docId: routeDocId,
				document: initialDocument,
				ancestors: [],
				errorMessage: '',
				viewMode: this.#resolveViewModeFromDocument(initialDocument)
			});
			this.#isInitialRouteContextConsumed = true;
			this.#armChildDocuments(routeDocId, initialDocument);
			return true;
		}
		#normalizeInitialDocument(document) {
			if (!main_core.Type.isPlainObject(document)) {
				return null;
			}
			const id = Number(document.id);
			const collectionId = Number(document.collectionId);
			if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(collectionId) || collectionId <= 0) {
				return null;
			}
			const parentId = document.parentId === null || document.parentId === undefined || document.parentId === '' ? null : Number(document.parentId);
			const markdown = main_core.Type.isArray(document.markdown) || main_core.Type.isPlainObject(document.markdown) || main_core.Type.isString(document.markdown) ? document.markdown : null;
			return {
				...document,
				id,
				collectionId,
				parentId,
				title: String(document.title ?? ''),
				collectionTitle: String(document.collectionTitle ?? ''),
				markdown,
				position: Number.isInteger(Number(document.position)) ? Number(document.position) : 0,
				isArchived: Boolean(document.isArchived),
				archivedAt: typeof document.archivedAt === 'string' && document.archivedAt !== '' ? document.archivedAt : null,
				isTrashed: Boolean(document.isTrashed),
				trashedAt: typeof document.trashedAt === 'string' && document.trashedAt !== '' ? document.trashedAt : null,
				recycleBinId: document.recycleBinId == null ? null : Number(document.recycleBinId),
				isOrphan: Boolean(document.isOrphan),
				canRestore: Boolean(document.canRestore),
				canEdit: Boolean(document.canEdit),
				canEditCollection: Boolean(document.canEditCollection)
			};
		}

		// Branch namespace key: a shared document is keyed by its container id, which the read payload
		// reports separately from collectionId (that one stays absent so the breadcrumb container is
		// not clickable).
		#branchCollectionId(document) {
			const raw = document?.sharedAccess === true ? document?.sharedCollectionId : document?.collectionId;
			return Number(raw);
		}

		// The level of the open document is read when its block is opened, not when the document is.
		// The block comes up collapsed and how much lies inside it is told by the open context, so
		// reading the level on open cost a request for a list nobody had looked at - and the answer,
		// arriving after the page was drawn, resized the column under the reader's eyes.
		#armChildDocuments(docId, document) {
			if (!this.#routeDocumentContext || Number(this.#routeDocumentContext.docId) !== docId) {
				return;
			}
			this.#routeDocumentContext.loadChildren = () => {
				void this.#loadChildDocuments(docId, document);
			};
		}
		async #loadChildDocuments(docId, document) {
			if (!this.#sidebarFeature || !document) {
				return;
			}
			const shared = document.sharedAccess === true;
			const collectionId = this.#branchCollectionId(document);
			if (!Number.isInteger(collectionId) || collectionId <= 0) {
				return;
			}

			// Shared documents are usually opened by URL, without the section ever being expanded, so
			// there is no loaded node to read hasChildren from — the fetch itself decides.
			const sidebarDoc = shared ? null : this.#sidebarFeature.findLoadedDocument(collectionId, docId);
			if (sidebarDoc && !sidebarDoc.hasChildren) {
				// Nothing to fetch; the watchEffect already reflects the empty branch.
				this.#syncChildDocumentsState(docId, collectionId);
				return;
			}
			if (this.#routeDocumentContext && Number(this.#routeDocumentContext.docId) === docId) {
				this.#routeDocumentContext.childrenLoading = true;
			}
			try {
				await (shared ? this.#sidebarFeature.ensureSharedChildrenLoaded(collectionId, docId) : this.#sidebarFeature.ensureChildrenLoaded(collectionId, docId));
			} catch {
				if (this.#routeDocumentContext && Number(this.#routeDocumentContext.docId) === docId) {
					this.#routeDocumentContext.childrenLoading = false;
				}
				return;
			}
			this.#syncChildDocumentsState(docId, collectionId);
		}
		#syncChildDocumentsState(docId, collectionId) {
			if (!this.#routeDocumentContext || Number(this.#routeDocumentContext.docId) !== docId) {
				return;
			}

			// children / childrenHasMore are kept live by the children watchEffect.
			this.#routeDocumentContext.childrenLoading = false;
			this.#routeDocumentContext.loadMoreChildren = () => {
				void this.#loadMoreChildDocuments(docId, collectionId);
			};
		}
		async #loadMoreChildDocuments(docId, collectionId) {
			if (!this.#sidebarFeature || !this.#routeDocumentContext || Number(this.#routeDocumentContext.docId) !== docId || this.#routeDocumentContext.childrenLoading) {
				return;
			}
			const shared = this.#routeDocumentContext.document?.sharedAccess === true;
			const storeChildren = shared ? this.#sidebarFeature.state.getSharedChildren(collectionId, docId) : this.#sidebarFeature.state.getChildren(collectionId, docId);
			if (storeChildren.length > this.#routeDocumentContext.children.length) {
				this.#syncChildDocumentsState(docId, collectionId);
				return;
			}
			this.#routeDocumentContext.childrenLoading = true;
			try {
				await (shared ? this.#sidebarFeature.loadMoreSharedChildren(collectionId, docId) : this.#sidebarFeature.loadMoreChildren(collectionId, docId));
			} catch {
				if (this.#routeDocumentContext && Number(this.#routeDocumentContext.docId) === docId) {
					this.#routeDocumentContext.childrenLoading = false;
				}
				return;
			}
			this.#syncChildDocumentsState(docId, collectionId);
		}
		#emitAction(name, payload) {
			const callback = this.#options?.actions?.[name];
			if (main_core.Type.isFunction(callback)) {
				callback(payload);
			}
		}
		#resolveLoadedDocument(documentId) {
			const id = Number(documentId);
			const doc = this.#routeDocumentContext?.document ?? null;
			if (!doc || Number(doc.id) !== id) {
				return null;
			}
			return doc;
		}

		// The row "Templates" of the sidebar asks for the window; the public circuit edits nothing.
		#startTemplates() {
			if (this.#isPublicMode || !this.#options.templatesEnabled) {
				return;
			}
			this.#templatesLauncher = new TemplatesLauncher({
				loadTemplates: () => main_core.Runtime.loadExtension('note.templates'),
				// The window of templates is an app of its own: the limit goes into the preview it shows.
				previewComponent: ui_vue3.markRaw(note_editor.createDocumentEmbedComponent({
					htmlViewerMaxSize: normalizeHtmlViewerMaxSize(this.#options.htmlViewerMaxSize)
				})),
				createFromTemplate: async ({
					templateId,
					collectionId,
					parentId,
					snapshot
				}) => {
					const {
						TemplateService
					} = await main_core.Runtime.loadExtension('note.templates');
					return new TemplateService().createDocument(templateId, collectionId, parentId, snapshot);
				},
				// The window opens on the base of the page, when there is one.
				pickPlace: async request => (await this.#sidebarFeature?.actions.openMoveDocumentsDialog({
					...request,
					documents: [],
					sourceCollectionId: Number(this.#sidebarFeature?.state?.selectedCollectionId ?? 0) || 0
				})) === true,
				revealCreated: doc => this.#sidebarFeature?.actions.revealCreatedDocument(doc, {
					open: true,
					edit: true
				}),
				openTemplate: (template, options) => this.#documentActions?.openTemplate?.(template, options),
				notifyError: content => this.#notify(content, 'error'),
				notifySuccess: content => this.#notify(content)
			});
			this.#handleTemplatesRequested = event => {
				void this.#templatesLauncher?.open();
			};
			main_core_events.EventEmitter.subscribe(note_sidebar.NoteEvent.TEMPLATES_OPEN_REQUESTED, this.#handleTemplatesRequested);
		}
		#createDocumentActions() {
			return {
				openInternalDocument: (target = {}) => {
					return this.#documentLinkNavigation?.openInternalDocument(target) ?? Promise.resolve('rejected');
				},
				archive: documentId => {
					// Confirm (with the optional "with nested" checkbox) lives in the sidebar
					// archiveDocument use-case, mirroring the delete action below.
					const doc = this.#resolveLoadedDocument(documentId);
					if (doc && this.#sidebarFeature) {
						void this.#sidebarFeature.actions.archiveDocument(doc);
					}
				},
				restore: documentId => {
					const doc = this.#resolveLoadedDocument(documentId);
					if (doc && this.#sidebarFeature) {
						void this.#sidebarFeature.actions.restoreDocument(doc);
					}
				},
				delete: documentId => {
					const doc = this.#resolveLoadedDocument(documentId);
					if (doc && this.#sidebarFeature) {
						void this.#sidebarFeature.actions.deleteDocument(doc);
					}
				},
				restoreFromTrash: (documentId, hints = {}) => {
					void this.#restoreDocumentFromTrash(documentId, hints);
				},
				hardDelete: (documentId, hints = {}) => {
					void this.#hardDeleteDocument(documentId, hints);
				},
				move: (documentId, {
					opener = null
				} = {}) => {
					const request = buildMoveRequest(documentId, {
						context: this.#routeDocumentContext,
						findLoadedDocument: id => this.#sidebarFeature?.findLoadedDocumentAnywhere?.(id) ?? null
					});
					if (request && this.#sidebarFeature) {
						// The control the window was opened from gets the focus back when it closes.
						void this.#sidebarFeature.actions.openMoveDocumentDialog(request.doc, {
							route: request.route,
							opener
						});
					}
				},
				// The editor skips the pull of a move this page made itself: it has already applied it.
				isOwnMoveOperation: (operationId, initiatorUserId) => Boolean(this.#sidebarFeature?.actions.isOwnMoveOperation(operationId, initiatorUserId)),
				// The copy is made by the page and finishes after it: these live here, with the app, so the
				// row still appears and the copy still opens once the user has left the original.
				duplicated: (doc, {
					open = true
				} = {}) => {
					void this.#sidebarFeature?.actions.revealDuplicatedDocument(doc, {
						open
					});
				},
				openDuplicated: doc => {
					void this.#sidebarFeature?.actions.openDocument(doc);
				},
				// A template is outside the tree: it opens by its route; `edit` opens it ready for typing.
				openTemplate: (template, {
					edit = false
				} = {}) => {
					void this.#sidebarFeature?.actions.openTemplate(template, {
						edit
					});
				},
				// An article the editor created, shown in the tree; `edit` opens it ready for typing.
				created: (doc, {
					open = false,
					edit = false
				} = {}) => {
					void this.#sidebarFeature?.actions.revealCreatedDocument(doc, {
						open,
						edit
					});
				}
			};
		}
		async #restoreDocumentFromTrash(documentId, hints = {}) {
			const doc = this.#resolveLoadedDocument(documentId);
			// Editor passes the freshest recycleBinId/isOrphan via hints — routeDocumentContext.document
			// stays at its initial-load snapshot and is stale after a push-driven trash flip.
			const recycleBinId = Number(hints?.recycleBinId) || Number(doc?.recycleBinId) || 0;
			const isOrphan = main_core.Type.isBoolean(hints?.isOrphan) ? hints.isOrphan : Boolean(doc?.isOrphan);
			if (!doc || recycleBinId <= 0) {
				return;
			}
			const recycleBinService = new note_recyclebin.RecycleBinService();
			let targetCollectionId = null;
			if (isOrphan) {
				const result = await note_recyclebin.openOrphanRestorePopup({
					documentTitle: String(doc.title || ''),
					canCreateCollection: Boolean(this.#sidebarFeature?.state?.permissions?.canEditCollections),
					onCreateCollection: name => this.#createCollectionForRestore(recycleBinService, name)
				});
				if (!result) {
					return;
				}
				targetCollectionId = Number(result.collectionId) || null;
			}
			let restoredDocumentId = 0;
			try {
				const result = await recycleBinService.restoreDocument(recycleBinId, targetCollectionId);
				restoredDocumentId = Number(result?.documentId) || 0;
			} catch (error) {
				this.#notify(main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '', 'error');
				return;
			}
			this.#notify(main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_RESTORE_SUCCESS') || '');
			const currentRoute = this.#router?.currentRoute?.value;
			const currentRouteName = String(currentRoute?.name || '');
			const currentDocId = Number(currentRoute?.params?.id) || 0;
			if (restoredDocumentId > 0 && currentRouteName === ROUTE_NAME_DOCUMENT) {
				if (currentDocId === restoredDocumentId) {
					// Already on the restored document's page; the route stays the same,
					// so refresh resolver state manually to flip the editor out of trashed mode.
					void this.#syncRouteState(false, true);
				} else {
					void this.#router?.push?.({
						name: ROUTE_NAME_DOCUMENT,
						params: {
							id: restoredDocumentId
						}
					});
				}
				return;
			}
			void this.#router?.push?.({
				name: ROUTE_NAME_RECYCLE_BIN
			});
		}
		async #createCollectionForRestore(recycleBinService, name) {
			try {
				return await recycleBinService.createCollection(name);
			} catch (error) {
				this.#notify(error?.message || main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '', 'error');
				return null;
			}
		}
		async #hardDeleteDocument(documentId, hints = {}) {
			const doc = this.#resolveLoadedDocument(documentId);
			const recycleBinId = Number(hints?.recycleBinId) || Number(doc?.recycleBinId) || 0;
			if (!doc || recycleBinId <= 0) {
				return;
			}
			const confirmed = await this.#confirmHardDelete(String(doc.title || ''));
			if (!confirmed) {
				return;
			}
			try {
				await new note_recyclebin.RecycleBinService().hardDeleteDocument(recycleBinId);
			} catch {
				this.#notify(main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_ERROR_GENERIC') || '', 'error');
				return;
			}
			this.#notify(main_core.Loc.getMessage('NOTE_RECYCLEBIN_PAGE_HARD_DELETE_SUCCESS') || '');
			void this.#router?.push?.({
				name: ROUTE_NAME_RECYCLE_BIN
			});
		}
		#confirmHardDelete(title) {
			return new Promise(resolve => {
				let resolved = false;
				const finish = value => {
					if (resolved) {
						return;
					}
					resolved = true;
					resolve(value);
				};
				const message = main_core.Loc.getMessage('NOTE_APP_HARD_DELETE_CONFIRM_MESSAGE', {
					'#TITLE#': main_core.Text.encode(String(title || ''))
				}) || '';
				const content = main_core.Tag.render`
				<div class="note-app-hard-delete-confirm-content">
					${message}
				</div>
			`;
				const dialog = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('NOTE_APP_HARD_DELETE_CONFIRM_TITLE') || '',
					content,
					hasOverlay: true,
					overlay: true,
					width: 420,
					centerButtons: [new ui_buttons.Button({
						text: main_core.Loc.getMessage('NOTE_APP_HARD_DELETE_CONFIRM_CANCEL') || '',
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.FILLED,
						useAirDesign: true,
						dataset: {
							testid: 'note-dialog-cancel'
						},
						onclick: () => {
							finish(false);
							dialog.hide();
						}
					}), new ui_buttons.Button({
						text: main_core.Loc.getMessage('NOTE_APP_HARD_DELETE_CONFIRM_OK') || '',
						size: ui_buttons.ButtonSize.LARGE,
						style: ui_buttons.AirButtonStyle.PLAIN,
						useAirDesign: true,
						dataset: {
							testid: 'note-dialog-confirm'
						},
						onclick: () => {
							finish(true);
							dialog.hide();
						}
					})],
					events: {
						onHide: () => {
							finish(false);
						}
					}
				});
				note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
				dialog.show();
			});
		}
		#notify(content, category = 'success') {
			if (!content) {
				return;
			}
			const show = category === 'error' ? note_ui_notify.notifyError : note_ui_notify.notify;
			show({
				content,
				category,
				position: 'top-right'
			});
		}
	}

	exports.NoteApp = NoteApp;

})(this.BX.Note.App = this.BX.Note.App || {}, window, window, BX, BX.Event, BX.Vue3, BX.Note.Sidebar, BX.Note, BX.Note, BX.Note.Ui, BX.Note.Ui, BX.Note, BX.Note, BX.Note.Editor, BX.Note.Ui, BX.UI.Notification, BX.UI, BX.UI.System, BX.Vue3.VueRouter, BX.UI.IconSet, BX.Note.Ui, BX.Note.Ui, BX.Note.Ui, window, BX.Vue3.Components, BX.Note, BX.UI.System.Typography.Vue, BX.UI.System.Illustration.Vue, BX.Note, BX.Note, BX.UI.Accessibility, BX.UI.System.Input, BX);
//# sourceMappingURL=app.bundle.js.map

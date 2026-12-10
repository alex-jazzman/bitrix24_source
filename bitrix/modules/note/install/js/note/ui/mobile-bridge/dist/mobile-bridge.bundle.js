/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core_events, main_core) {
	'use strict';

	// The second and only other copy of the names of the bridge: the first lives in the shell, in
	// `note/install/mobileapp/note/extensions/note/kb/src/const.js`. A third copy anywhere would let the
	// two halves drift apart without a word.
	const NoteBridgeEvent = Object.freeze({
		// page -> shell
		PAGE_READY: 'note:page:ready',
		NAVIGATION_STATE: 'note:navigation:state',
		LINK_OPEN: 'note:link:open',
		FILE_OPEN: 'note:file:open',
		FILE_PICK: 'note:file:pick',
		FILE_TEXT_PICK: 'note:file:text:pick',
		// A file of any format of the article import, handed over in base64 parts.
		FILE_IMPORT_PICK: 'note:file:import:pick',
		FILE_UPLOAD_CANCEL: 'note:file:upload:cancel',
		SHEET_OPEN: 'note:sheet:open',
		SHEET_CLOSE: 'note:sheet:close',
		HEADER_SET: 'note:header:set',
		TOAST_SHOW: 'note:toast:show',
		CLIPBOARD_COPY: 'note:clipboard:copy',
		PEOPLE_PICK: 'note:people:pick',
		// shell -> page
		SHELL_SECRET: 'note:shell:secret',
		NAVIGATION_BACK: 'note:navigation:back',
		THEME: 'note:theme',
		FILE_PICKED: 'note:file:picked',
		FILE_TEXT_READING: 'note:file:text:reading',
		FILE_TEXT_PICKED: 'note:file:text:picked',
		FILE_IMPORT_READING: 'note:file:import:reading',
		FILE_IMPORT_CHUNK: 'note:file:import:chunk',
		FILE_IMPORT_PICKED: 'note:file:import:picked',
		FILE_UPLOAD_PROGRESS: 'note:file:upload:progress',
		FILE_UPLOAD_DONE: 'note:file:upload:done',
		FILE_UPLOAD_FAILED: 'note:file:upload:failed',
		SHELL_FEATURES: 'note:shell:features',
		SHEET_SELECT: 'note:sheet:select',
		SHEET_CLOSED: 'note:sheet:closed',
		HEADER_PRESS: 'note:header:press',
		TOAST_ACTION: 'note:toast:action',
		PEOPLE_PICKED: 'note:people:picked'
	});

	// Where the picker of `note:file:pick` takes files from (`sources`). A shell that does not know the field
	// ignores it and offers every source.
	const NoteFilePickSource = Object.freeze({
		GALLERY: 'gallery',
		CAMERA: 'camera',
		FILES: 'files',
		DISK: 'disk'
	});

	const NOTE_MOBILE_BRIDGE_EVENT = 'BX.Note.MobileBridgeContext:changed';
	let declared = false;

	// The page learns it lives inside the native shell only when the shell announces its bridge, and that
	// happens after the first frame. So the answer is a subscription, not a value read once at start.
	const NoteMobileBridgeContext = {
		set(value) {
			const next = value === true;
			if (next === declared) {
				return;
			}
			declared = next;
			main_core_events.EventEmitter.emit(NOTE_MOBILE_BRIDGE_EVENT, {
				declared: next
			});
		},
		get() {
			return declared;
		},
		subscribe(handler) {
			main_core_events.EventEmitter.subscribe(NOTE_MOBILE_BRIDGE_EVENT, handler);
			return () => main_core_events.EventEmitter.unsubscribe(NOTE_MOBILE_BRIDGE_EVENT, handler);
		}
	};

	const SCHEME_SEPARATOR = '://';
	const ALLOWED_SCHEMES = Object.freeze(['http', 'https']);
	const DEFAULT_PORTS = Object.freeze({
		http: '80',
		https: '443'
	});
	const AUTHORITY_END = Object.freeze(['/', '?', '#']);
	function hasControlCharacter(value) {
		for (let index = 0; index < value.length; index++) {
			const code = value.codePointAt(index);
			if (code < 0x20 || code === 0x7F) {
				return true;
			}
		}
		return false;
	}
	function hasNonAsciiCharacter(value) {
		for (let index = 0; index < value.length; index++) {
			if (value.codePointAt(index) > 0x7F) {
				return true;
			}
		}
		return false;
	}
	function readAuthority(probe, schemeSeparatorAt) {
		const rest = probe.slice(schemeSeparatorAt + SCHEME_SEPARATOR.length);
		const ends = AUTHORITY_END.map(character => rest.indexOf(character)).filter(position => position >= 0);
		return ends.length > 0 ? rest.slice(0, Math.min(...ends)) : rest;
	}
	function splitAuthority(authority) {
		// Everything before the last '@' is who is knocking, not where: a host read together with it
		// would let 'https://portal@evil.example/' pass for the portal.
		const hostAndPort = authority.slice(authority.lastIndexOf('@') + 1).toLowerCase();
		// An IPv6 literal carries colons of its own, so a port is only what stands after the brackets.
		const portAt = hostAndPort.lastIndexOf(':');
		const hasPort = portAt > hostAndPort.lastIndexOf(']');
		const port = hasPort ? hostAndPort.slice(portAt + 1) : '';
		return hasPort && /^\d*$/.test(port) ? {
			host: hostAndPort.slice(0, portAt),
			port
		} : {
			host: hostAndPort,
			port: ''
		};
	}
	function readPortalAuthority() {
		const location = globalThis.window?.location ?? null;
		return {
			host: (location?.hostname ?? '').toLowerCase(),
			port: location?.port ?? '',
			scheme: (location?.protocol ?? '').replace(':', '').toLowerCase()
		};
	}

	/**
	 * An address without a port stands on the default port of its own scheme, so `http://portal/` and an
	 * `https` portal are two different places. Where the scheme of the portal is unknown the comparison
	 * stays as loose as it was.
	 */
	function samePlace(scheme, port, portal) {
		if (portal.scheme === '') {
			return port === '' || port === portal.port;
		}
		const own = port === '' ? DEFAULT_PORTS[scheme] ?? '' : port;
		const theirs = portal.port === '' ? DEFAULT_PORTS[portal.scheme] ?? '' : portal.port;
		return own === theirs;
	}

	/**
	 * The rule is built before the address is parsed: a parser is the source of the ways around it.
	 *
	 * @param raw address as it came from the document or from the shell.
	 * @param options.allowAbsoluteExternal true only for link opening — the registry of the app decides
	 *        what to do with an outside address, and a link of a document must stay openable.
	 */
	function isPortalUrl(raw, {
		allowAbsoluteExternal = false
	} = {}) {
		if (!main_core.Type.isStringFilled(raw) || hasControlCharacter(raw)) {
			return false;
		}
		const probe = raw.trimStart().replaceAll('\\', '/');
		if (probe.startsWith('//')) {
			return false;
		}
		if (probe.startsWith('/')) {
			return true;
		}
		const schemeSeparatorAt = probe.indexOf(SCHEME_SEPARATOR);
		if (schemeSeparatorAt < 0) {
			return false;
		}
		const scheme = probe.slice(0, schemeSeparatorAt).toLowerCase();
		if (!ALLOWED_SCHEMES.includes(scheme)) {
			return false;
		}
		const {
			host,
			port
		} = splitAuthority(readAuthority(probe, schemeSeparatorAt));
		if (hasNonAsciiCharacter(host)) {
			return false;
		}
		const portal = readPortalAuthority();
		if (host === portal.host && samePlace(scheme, port, portal)) {
			return true;
		}
		return allowAbsoluteExternal;
	}

	const APP_USER_AGENT_MARK = 'bitrixmobile';

	/**
	 * Whether the page is shown inside the webview of the Bitrix24 app, known at once on load.
	 *
	 * The check of isMobileApp() of note.editor and one sign more: the /mobile/ entry of the server is
	 * lost once the webview reloads the page, so the app has to be recognized by the page itself. The
	 * Android app marks neither the user agent nor the app objects, but plants BXNativeBridge before the
	 * page scripts run, so the declared bridge counts as the app too.
	 */
	function isInsideMobileApp(win = globalThis.window) {
		if (!win) {
			return false;
		}
		if (Boolean(win.BXMobileApp) || Boolean(win.app) || Boolean(win.BXNativeBridge)) {
			return true;
		}
		const userAgent = win.navigator?.userAgent;
		return main_core.Type.isStringFilled(userAgent) && userAgent.toLowerCase().includes(APP_USER_AGENT_MARK);
	}

	const BRIDGE_READY_EVENT = 'BXNativeBridgeReady';

	// What the page is allowed to say. The names the shell sends are deliberately out: an event of the
	// app sent from the web is not part of the contract.
	const OUTGOING_EVENTS = Object.freeze([NoteBridgeEvent.PAGE_READY, NoteBridgeEvent.NAVIGATION_STATE, NoteBridgeEvent.LINK_OPEN, NoteBridgeEvent.FILE_OPEN, NoteBridgeEvent.FILE_PICK, NoteBridgeEvent.FILE_TEXT_PICK, NoteBridgeEvent.FILE_IMPORT_PICK, NoteBridgeEvent.FILE_UPLOAD_CANCEL, NoteBridgeEvent.SHEET_OPEN, NoteBridgeEvent.SHEET_CLOSE, NoteBridgeEvent.HEADER_SET, NoteBridgeEvent.TOAST_SHOW, NoteBridgeEvent.CLIPBOARD_COPY, NoteBridgeEvent.PEOPLE_PICK]);

	// The page must not trust the shell, and the shell must not trust the page either: an address leaves
	// this page only through the same rule that lets one in.
	const OUTGOING_URL_RULE = Object.freeze({
		[NoteBridgeEvent.PAGE_READY]: {
			allowAbsoluteExternal: false
		},
		[NoteBridgeEvent.FILE_OPEN]: {
			allowAbsoluteExternal: false
		},
		[NoteBridgeEvent.LINK_OPEN]: {
			allowAbsoluteExternal: true
		}
	});

	// A reader is free to press the file button twice, and the picker of the app answers late and out of
	// order: a notification under a label this page never asked for belongs to somebody else's press.
	const REQUESTED_PICK_LIMIT = 16;
	const handlersByEvent = new Map();
	const requestedPickIds = [];
	let attachedBridge = null;
	let shellSecret = null;
	// Only the authenticated announcement resets shell navigation, once per page load.
	let pageReadySent = false;
	let pageReadyAsked = false;
	const pageReadyAskedListeners = new Set();
	const pageReadyListeners = new Set();
	const bridgeAttachedListeners = new Set();
	function addListener(listeners, handler) {
		if (!main_core.Type.isFunction(handler)) {
			return () => {};
		}
		listeners.add(handler);
		return () => {
			listeners.delete(handler);
		};
	}

	/**
	 * For the neighbours of the bridge inside this extension, not for the page: heard once, when the page
	 * first asks to be announced, whether the bridge is there or not.
	 */
	function onPageReadyAsked(handler) {
		return addListener(pageReadyAskedListeners, handler);
	}

	/**
	 * For the neighbours of the bridge inside this extension, not for the page: heard once, right after
	 * `note:page:ready` has reached the shell.
	 */
	function onPageReadySent(handler) {
		return addListener(pageReadyListeners, handler);
	}

	/**
	 * For the neighbours of the bridge inside this extension, not for the page: heard on every new
	 * announcement of the bridge, each one a new object.
	 */
	function onBridgeAttached(handler) {
		return addListener(bridgeAttachedListeners, handler);
	}
	function getNativeBridge() {
		const bridge = globalThis.window?.BXNativeBridge;
		return main_core.Type.isFunction(bridge?.sendEvent) ? bridge : null;
	}
	function readEventName(event) {
		const name = event.eventType || event.type || event.name;
		return main_core.Type.isStringFilled(name) ? name : '';
	}
	function readEventData(event) {
		if (main_core.Type.isPlainObject(event.data)) {
			return event.data;
		}
		if (main_core.Type.isPlainObject(event.params)) {
			return event.params;
		}
		return {};
	}
	function rememberPick(pickId) {
		if (!main_core.Type.isStringFilled(pickId)) {
			return;
		}
		requestedPickIds.push(pickId);
		if (requestedPickIds.length > REQUESTED_PICK_LIMIT) {
			requestedPickIds.shift();
		}
	}

	// The answers of the pickers carry the label the page asked with; every other event of the shell is
	// addressed to the page as a whole and has nothing to be told apart by.
	const LABELLED_NOTIFICATIONS = Object.freeze([NoteBridgeEvent.FILE_PICKED, NoteBridgeEvent.FILE_TEXT_PICKED, NoteBridgeEvent.PEOPLE_PICKED, NoteBridgeEvent.FILE_IMPORT_READING, NoteBridgeEvent.FILE_IMPORT_CHUNK, NoteBridgeEvent.FILE_IMPORT_PICKED]);
	const LABELLED_REQUESTS = Object.freeze([NoteBridgeEvent.FILE_PICK, NoteBridgeEvent.FILE_TEXT_PICK, NoteBridgeEvent.FILE_IMPORT_PICK, NoteBridgeEvent.PEOPLE_PICK]);
	function isOwnNotification(name, data) {
		return !LABELLED_NOTIFICATIONS.includes(name) || requestedPickIds.includes(data.pickId);
	}
	function receiveSecret(value) {
		if (!main_core.Type.isString(value) || value.length !== 64 || !/^[0-9a-f]{64}$/.test(value)) {
			return;
		}
		shellSecret = value;
		announcePageReady();
	}
	function dispatchIncoming(event) {
		const incoming = main_core.Type.isPlainObject(event) ? event : {};
		const name = readEventName(incoming);
		if (name === NoteBridgeEvent.SHELL_SECRET) {
			receiveSecret(readEventData(incoming).secret);
			return;
		}
		const handlers = handlersByEvent.get(name);
		if (!handlers || handlers.size === 0) {
			return;
		}
		const data = readEventData(incoming);
		if (!isOwnNotification(name, data)) {
			return;
		}
		handlers.forEach(handler => handler(data));
	}

	// The bridge is announced asynchronously and more than once, every time as a new object. Subscribing
	// once at load costs the connection on the second announcement - the single most expensive defect
	// this bridge has.
	function attachToBridge() {
		const bridge = getNativeBridge();
		if (!bridge || bridge === attachedBridge) {
			return;
		}
		attachedBridge = bridge;
		if (main_core.Type.isFunction(bridge.onReceiveEvent)) {
			bridge.onReceiveEvent(dispatchIncoming);
		}
		NoteMobileBridgeContext.set(true);
		announcePageReady();
		bridgeAttachedListeners.forEach(handler => handler());
	}

	// Requests without trust only ask for delivery; they must not consume the authenticated announcement.
	function announcePageReady() {
		if (pageReadySent || !pageReadyAsked) {
			return;
		}
		const payload = {
			url: String(globalThis.window?.location?.href ?? '')
		};
		if (shellSecret === null) {
			NoteMobileBridge.send(NoteBridgeEvent.PAGE_READY, payload);
			return;
		}
		pageReadySent = true;
		pageReadySent = NoteMobileBridge.send(NoteBridgeEvent.PAGE_READY, payload);
		if (pageReadySent) {
			pageReadyListeners.forEach(handler => handler());
		}
	}
	const NoteMobileBridge = {
		isAvailable() {
			return getNativeBridge() !== null;
		},
		// The page asks for delivery until trusted, then announces itself once per load.
		announceReady() {
			if (!pageReadyAsked) {
				pageReadyAsked = true;
				pageReadyAskedListeners.forEach(handler => handler());
			}
			announcePageReady();
		},
		/**
		 * @param name one of NoteBridgeEvent, of those the page is allowed to send.
		 * @param data payload of the contract for that name.
		 * @returns whether the event reached the shell.
		 */
		send(name, data = {}) {
			if (!OUTGOING_EVENTS.includes(name)) {
				return false;
			}
			if (shellSecret === null && name !== NoteBridgeEvent.PAGE_READY) {
				return false;
			}
			const payload = main_core.Type.isPlainObject(data) ? {
				...data
			} : {};
			if (shellSecret === null) {
				delete payload.secret;
			} else {
				payload.secret = shellSecret;
			}
			const urlRule = OUTGOING_URL_RULE[name];
			if (urlRule && !isPortalUrl(payload.url, urlRule)) {
				console.error(`[note] mobile bridge: blocked ${name} with a disallowed address`);
				return false;
			}
			const bridge = getNativeBridge();
			if (!bridge) {
				return false;
			}
			try {
				bridge.sendEvent(name, payload);
				if (LABELLED_REQUESTS.includes(name)) {
					rememberPick(payload.pickId);
				}
				return true;
			} catch {
				console.error('[note] mobile bridge: event delivery failed');
				return false;
			}
		},
		/**
		 * @param name one of NoteBridgeEvent, of those the shell sends.
		 * @param handler receives the payload of the event.
		 * @returns unsubscribe function.
		 */
		subscribe(name, handler) {
			if (!main_core.Type.isStringFilled(name) || !main_core.Type.isFunction(handler)) {
				return () => {};
			}
			const handlers = handlersByEvent.get(name) ?? new Set();
			handlers.add(handler);
			handlersByEvent.set(name, handlers);
			return () => {
				handlersByEvent.get(name)?.delete(handler);
			};
		}
	};
	if (globalThis.document) {
		main_core.Event.bind(document, BRIDGE_READY_EVENT, attachToBridge);
		attachToBridge();
	}

	// An older shell says nothing at all, so silence after the announcement of the page is the answer.
	const FEATURES_WAIT_MS = 1000;
	// Inside the app the bridge may never be announced, and then nobody is there to answer.
	const BRIDGE_WAIT_MS = 3000;
	const CHANGED_EVENT$1 = 'changed';
	function createShellFeatures(sources) {
		const emitter = new main_core_events.EventEmitter();
		emitter.setEventNamespace('BX.Note.ShellFeatures');
		let state = {
			settled: !sources.insideApp,
			header: false,
			sheets: false,
			inputSheet: false,
			toast: false,
			clipboard: false,
			peoplePicker: false,
			menuDetails: false,
			importFile: false,
			importSources: false
		};
		let timerId = null;
		function stopWaiting() {
			if (timerId !== null) {
				clearTimeout(timerId);
				timerId = null;
			}
		}
		function update(next) {
			const changed = Object.keys(next).some(key => next[key] !== state[key]);
			state = next;
			if (changed) {
				emitter.emit(CHANGED_EVENT$1, {
					features: {
						...state
					}
				});
			}
		}
		function waitFor(delay) {
			stopWaiting();
			if (state.settled) {
				return;
			}
			timerId = setTimeout(() => {
				timerId = null;
				update({
					...state,
					settled: true
				});
			}, delay);
		}
		sources.subscribeFeatures(data => {
			stopWaiting();
			const answer = main_core.Type.isPlainObject(data) ? data : {};
			update({
				settled: true,
				header: answer.header === 1,
				sheets: answer.sheets === 1,
				inputSheet: answer.sheets === 1 && answer.inputSheet === 1,
				toast: answer.toast === 1,
				clipboard: answer.clipboard === 1,
				peoplePicker: answer.peoplePicker === 1,
				// The items of a menu with the value under the title and an arrow to the next level.
				menuDetails: answer.sheets === 1 && answer.menuDetails === 1,
				importFile: answer.importFile === 1,
				importSources: answer.importSources === 1
			});
		});
		sources.onPageReadyAsked(() => waitFor(BRIDGE_WAIT_MS));
		sources.onPageReadySent(() => waitFor(FEATURES_WAIT_MS));
		return {
			get() {
				return {
					...state
				};
			},
			subscribe(handler) {
				emitter.subscribe(CHANGED_EVENT$1, handler);
				return () => emitter.unsubscribe(CHANGED_EVENT$1, handler);
			}
		};
	}

	/**
	 * What the shell has confirmed it draws natively. Until `settled` the page draws none of its own
	 * replacements either; once settled, a false flag means the page draws the web version itself.
	 */
	const NoteShellFeatures = createShellFeatures({
		insideApp: isInsideMobileApp(),
		onPageReadyAsked,
		onPageReadySent,
		subscribeFeatures: handler => NoteMobileBridge.subscribe(NoteBridgeEvent.SHELL_FEATURES, handler)
	});

	// The only dictionary of the meaning names of icons for the header, the sheets and the browser row.
	// The shell keeps the second copy with the pictures, in
	// `note/install/mobileapp/note/extensions/note/kb/src/icons.js`.
	const NOTE_ICON_NAMES = Object.freeze(['more', 'toc', 'edit', 'done', 'restore', 'back', 'create-nested', 'favorite', 'favorite-off', 'rename', 'copy-link', 'export', 'upload', 'copy', 'duplicate', 'move', 'template', 'access', 'archive', 'delete', 'history', 'icon', 'track', 'track-off', 'create', 'document', 'collection', 'undo', 'redo', 'sort', 'text', 'person', 'replace', 'device', 'disk']);
	function isNoteIconName(name) {
		return NOTE_ICON_NAMES.includes(name);
	}

	// One line of text: the answer is `itemId: 'submit'` with the text in `value`.

	// What stands before the title of a menu: the emoji of the document, or an icon of the dictionary when it has none.

	const MIN_TOC_LEVEL = 1;
	const MAX_TOC_LEVEL = 6;
	const ITEM_FLAGS = Object.freeze(['destructive', 'selected', 'disabled', 'arrow']);
	const MAX_EMOJI_LENGTH = 16;
	const MAX_INPUT_LENGTH = 255;
	function readText(value) {
		return main_core.Type.isString(value) ? value.trim() : '';
	}
	function readId(value) {
		return main_core.Type.isNumber(value) && Number.isFinite(value) ? String(value) : readText(value);
	}
	function readList(value) {
		return main_core.Type.isArray(value) ? value : [];
	}
	function pickText(key, value) {
		const text = readText(value);
		return text === '' ? {} : {
			[key]: text
		};
	}
	function pickIcon(icon) {
		return isNoteIconName(icon) ? {
			icon
		} : {};
	}
	function pickInfo(input) {
		const text = main_core.Type.isPlainObject(input) ? readText(input.text) : '';
		return text === '' ? {} : {
			info: {
				text
			}
		};
	}

	// A glyph without a title has nothing to stand before, so it is dropped.
	function pickTitleGlyph(input, title) {
		if (title === '' || !main_core.Type.isPlainObject(input)) {
			return {};
		}
		const emoji = readText(input.emoji);
		if (emoji !== '' && emoji.length <= MAX_EMOJI_LENGTH) {
			return {
				titleGlyph: {
					emoji
				}
			};
		}
		return isNoteIconName(input.icon) ? {
			titleGlyph: {
				icon: input.icon
			}
		} : {};
	}
	function pickFlags(input, flags) {
		return Object.fromEntries(flags.filter(flag => input[flag] === true).map(flag => [flag, true]));
	}

	// The shell answers with the id, so an entry without a title or an id cannot be shown or chosen.
	function readEntryBase(input, kind) {
		if (!main_core.Type.isPlainObject(input)) {
			return null;
		}
		const id = readId(input.id);
		const title = readText(input.title);
		if (id === '' || title === '') {
			// eslint-disable-next-line no-console
			console.warn(`note.ui.mobile-bridge: sheet ${kind} without id or title is dropped`, input);
			return null;
		}
		return {
			id,
			title
		};
	}
	function normalizeItem(input) {
		const item = readEntryBase(input, 'item');
		return item === null ? null : {
			...item,
			...pickIcon(input.icon),
			...pickText('subtitle', input.subtitle),
			...pickFlags(input, ITEM_FLAGS)
		};
	}
	function normalizeSection(input, index) {
		if (!main_core.Type.isPlainObject(input)) {
			return null;
		}
		const items = readList(input.items).map(item => normalizeItem(item)).filter(Boolean);
		if (items.length === 0) {
			return null;
		}
		const id = readId(input.id);
		return {
			id: id === '' ? `section-${index}` : id,
			...pickText('title', input.title),
			items
		};
	}
	function normalizeTile(input) {
		const tile = readEntryBase(input, 'tile');
		return tile === null ? null : {
			...tile,
			...pickIcon(input.icon)
		};
	}
	function readTocLevel(value) {
		const level = Math.round(Number(value));
		if (!Number.isFinite(level)) {
			return MIN_TOC_LEVEL;
		}
		return Math.min(MAX_TOC_LEVEL, Math.max(MIN_TOC_LEVEL, level));
	}
	function normalizeTocItem(input) {
		const entry = readEntryBase(input, 'toc item');
		if (entry === null) {
			return null;
		}
		return {
			id: entry.id,
			level: readTocLevel(input.level),
			title: entry.title,
			...pickFlags(input, ['current'])
		};
	}
	function normalizeToggle(input) {
		if (!main_core.Type.isPlainObject(input)) {
			return null;
		}
		const label = readText(input.label);
		return label === '' ? null : {
			label,
			value: input.value === true
		};
	}
	function normalizeConfirm(input) {
		if (!main_core.Type.isPlainObject(input)) {
			return null;
		}
		const message = readText(input.message);
		const confirmLabel = readText(input.confirmLabel);
		if (message === '' || confirmLabel === '') {
			return null;
		}
		return {
			message,
			toggle: normalizeToggle(input.toggle),
			confirmLabel,
			...pickFlags(input, ['destructive'])
		};
	}
	function readMenu(input) {
		const sections = readList(input.sections).map((section, index) => normalizeSection(section, index)).filter(Boolean);
		const tiles = readList(input.tiles).map(tile => normalizeTile(tile)).filter(Boolean);
		if (sections.length === 0 && tiles.length === 0) {
			return null;
		}
		return {
			...(sections.length > 0 ? {
				sections
			} : {}),
			...(tiles.length > 0 ? {
				tiles
			} : {})
		};
	}
	function readConfirm(input) {
		const confirm = normalizeConfirm(input.confirm);
		return confirm === null ? null : {
			confirm
		};
	}
	function readToc(input) {
		const items = readList(input.toc?.items).map(item => normalizeTocItem(item)).filter(Boolean);
		return items.length === 0 ? null : {
			toc: {
				items
			}
		};
	}

	// The value is kept as the caller gave it: the reader starts from the name as it stands.
	function readInput(input) {
		if (!main_core.Type.isPlainObject(input.input)) {
			return null;
		}
		const {
			value,
			maxLength
		} = input.input;
		const limit = Number.isInteger(maxLength) && maxLength > 0 ? Math.min(maxLength, MAX_INPUT_LENGTH) : MAX_INPUT_LENGTH;
		return {
			input: {
				value: main_core.Type.isString(value) ? value.slice(0, limit) : '',
				maxLength: limit,
				...pickText('placeholder', input.input.placeholder),
				...pickText('submitLabel', input.input.submitLabel)
			}
		};
	}
	const BODY_READERS = Object.freeze({
		menu: readMenu,
		confirm: readConfirm,
		toc: readToc,
		input: readInput
	});

	/**
	 * The only shape of a sheet the shell is sent: whatever the caller passed, the shell sees the fields
	 * of the contract and nothing else. The id of the sheet is given by the facade, never by the caller.
	 */
	function normalizeSheet(input) {
		if (!main_core.Type.isPlainObject(input) || !Object.hasOwn(BODY_READERS, input.kind)) {
			return null;
		}
		const body = BODY_READERS[input.kind](input);
		if (body === null) {
			return null;
		}
		return {
			kind: input.kind,
			...pickText('title', input.title),
			...pickText('subtitle', input.subtitle),
			...(input.kind === 'menu' ? pickTitleGlyph(input.titleGlyph, readText(input.title)) : {}),
			...(input.kind === 'menu' ? pickInfo(input.info) : {}),
			...body
		};
	}

	// After a native sheet the web view of the app may keep the frame it drew before the sheet: the page is
	// changed, the screen shows the old one until the next touch. A change of the opacity of the root for one
	// frame makes the web view draw the page again; nothing moves, the focus and the scroll stay.
	const NUDGED_OPACITY = '0.999';

	// What a sheet was answered for usually lands later, with the answer of the server: a rename changes the row
	// once it is saved. So the page is drawn again on every change of it for a while after the sheet.
	const WATCH_MS = 10_000;
	let stopWatching = null;

	// A nudge that has not put the opacity back yet: one more in the same frame would keep the nudged value as the
	// own one of the root and leave it there.
	let nudging = false;
	function nudge(win) {
		if (nudging) {
			return;
		}
		nudging = true;
		const root = win.document.documentElement;
		const opacity = root.style.opacity;
		root.style.opacity = NUDGED_OPACITY;
		win.requestAnimationFrame(() => {
			root.style.opacity = opacity;
			nudging = false;
		});
	}
	function watchChanges(win, isWanted) {
		const Observer = win.MutationObserver;
		const body = win.document.body;
		if (typeof Observer !== 'function' || !body) {
			return;
		}
		let frameAsked = false;
		let timer = null;
		let observer = null;
		const stop = () => {
			observer.disconnect();
			win.clearTimeout(timer);
			if (stopWatching === stop) {
				stopWatching = null;
			}
		};
		observer = new Observer(() => {
			if (!isWanted()) {
				stop();
				return;
			}
			if (frameAsked) {
				return;
			}
			frameAsked = true;
			win.requestAnimationFrame(() => {
				frameAsked = false;
				if (isWanted()) {
					nudge(win);
				}
			});
		});

		// The nudge changes the root only, so the body watched does not see it.
		observer.observe(body, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true
		});
		timer = win.setTimeout(stop, WATCH_MS);
		stopWatching = stop;
	}
	function repaintPage(win = window, isWanted = () => true) {
		stopWatching?.();
		win.requestAnimationFrame(() => {
			if (!isWanted()) {
				return;
			}
			nudge(win);
			watchChanges(win, isWanted);
		});
	}

	const SHEET_ID_PREFIX = 'note-sheet-';
	const INPUT_ITEM_ID = 'submit';
	function createNativeSheet(sources) {
		let lastNumber = 0;
		let current = null;
		function settle(choice) {
			const settled = current;
			current = null;
			settled?.resolve(choice);
		}

		// The answer of the shell is the moment its sheet leaves the screen. A sheet opened on the answer, as the
		// field of the name after "Rename", is left alone: drawn again under it, its field gets no keyboard.
		function settleFromShell(choice) {
			settle(choice);
			sources.repaint?.(() => current === null);
		}

		// A sheet closed and opened again under the same id would take the late answer of the old one for
		// its own, so every sheet gets an id never used before and answers for any other id are dropped.
		function isCurrent(data) {
			return current !== null && main_core.Type.isPlainObject(data) && data.sheetId === current.sheetId;
		}
		sources.subscribe(NoteBridgeEvent.SHEET_SELECT, data => {
			if (!isCurrent(data) || !main_core.Type.isStringFilled(data.itemId)) {
				return;
			}
			const hasValue = main_core.Type.isBoolean(data.value) || main_core.Type.isString(data.value);
			settleFromShell(hasValue ? {
				itemId: data.itemId,
				value: data.value
			} : {
				itemId: data.itemId
			});
		});
		sources.subscribe(NoteBridgeEvent.SHEET_CLOSED, data => {
			if (isCurrent(data)) {
				settleFromShell(null);
			}
		});

		/**
		 * @param kind of the sheet to show; a kind the shell has not confirmed is not available even with sheets.
		 */
		function isAvailable(kind = null) {
			const features = sources.getFeatures();
			if (features.sheets !== true) {
				return false;
			}
			return kind !== 'input' || features.inputSheet === true;
		}
		return {
			isAvailable,
			/**
			 * @param descriptor sheet of the contract, see normalizeSheet().
			 * @returns the choice of the reader, or null when the sheet was closed, replaced by another one
			 *          or could not be shown at all. What the choice means is up to the caller.
			 */
			open(descriptor) {
				const sheet = isAvailable(descriptor?.kind ?? null) ? normalizeSheet(descriptor) : null;
				if (sheet === null) {
					return Promise.resolve(null);
				}
				settle(null);
				lastNumber++;
				const sheetId = `${SHEET_ID_PREFIX}${lastNumber}`;
				return new Promise(resolve => {
					current = {
						sheetId,
						resolve
					};
					if (!sources.send(NoteBridgeEvent.SHEET_OPEN, {
						sheetId,
						...sheet
					})) {
						settle(null);
					}
				});
			},
			/**
			 * Asks one line of text in a sheet of the app.
			 *
			 * @param {{title?: string, value?: string, placeholder?: string, submitLabel?: string, maxLength?: number}}
			 * @returns the text as given back, trimmed; null when the sheet was closed or the text is empty.
			 */
			async askText({
				title = '',
				value = '',
				placeholder = '',
				submitLabel = '',
				maxLength = undefined
			} = {}) {
				const answer = await this.open({
					kind: 'input',
					title,
					input: {
						value,
						placeholder,
						submitLabel,
						maxLength
					}
				});
				const text = answer?.itemId === INPUT_ITEM_ID && main_core.Type.isString(answer.value) ? answer.value.trim() : '';
				return text === '' ? null : text;
			},
			close() {
				if (current === null) {
					return;
				}
				sources.send(NoteBridgeEvent.SHEET_CLOSE, {
					sheetId: current.sheetId
				});
				settle(null);
			}
		};
	}

	/**
	 * The only way of the page to a native sheet: one sheet at a time, its id given here and nowhere else.
	 */
	const NoteNativeSheet = createNativeSheet({
		getFeatures: () => NoteShellFeatures.get(),
		send: (name, data) => NoteMobileBridge.send(name, data),
		subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler),
		repaint: isWanted => repaintPage(window, isWanted)
	});

	const CHANGED_EVENT = 'changed';
	function emptyState() {
		return {
			owner: null,
			title: undefined,
			buttons: [],
			back: undefined
		};
	}
	function readButtons(buttons) {
		if (!main_core.Type.isArray(buttons)) {
			return [];
		}
		return buttons.filter(button => main_core.Type.isPlainObject(button) && main_core.Type.isStringFilled(button.id)).map(button => ({
			...button
		}));
	}
	function oncePerTick(callback) {
		let scheduled = false;
		return () => {
			if (scheduled) {
				return;
			}
			scheduled = true;
			queueMicrotask(() => {
				scheduled = false;
				callback();
			});
		};
	}
	function createShellHeader(sources) {
		const emitter = new main_core_events.EventEmitter();
		emitter.setEventNamespace('BX.Note.ShellHeader');
		let state = emptyState();
		function toPayload() {
			const payload = {
				buttons: state.buttons.map(button => ({
					id: button.id,
					icon: button.icon,
					label: button.label,
					active: button.active === true,
					disabled: button.disabled === true
				}))
			};
			if (main_core.Type.isString(state.title)) {
				payload.title = state.title;
			}
			return payload;
		}

		// Without the confirmation of the shell nothing is sent: an older shell would ignore it anyway, and
		// one that draws its own header while the page draws the row would show the reader two bars.
		function sendToShell() {
			if (sources.getFeatures().header === true) {
				sources.send(NoteBridgeEvent.HEADER_SET, toPayload());
			}
		}

		// A route change sets the placeholder of the app and the header of the page in the same tick:
		// the shell gets only the last set, so an empty title never flashes.
		const scheduleSend = oncePerTick(sendToShell);
		function resendStored() {
			if (state.owner !== null) {
				scheduleSend();
			}
		}
		function change(next) {
			state = next;
			scheduleSend();
			emitter.emit(CHANGED_EVENT, {
				header: getState()
			});
		}
		function getState() {
			return {
				...state,
				buttons: [...state.buttons]
			};
		}
		sources.subscribeFeatures(resendStored);
		// Every announcement of the bridge may be a shell that has never heard of the header.
		sources.onBridgeAttached(resendStored);
		sources.subscribe(NoteBridgeEvent.HEADER_PRESS, data => {
			const id = main_core.Type.isPlainObject(data) ? data.id : null;
			const button = main_core.Type.isStringFilled(id) ? state.buttons.find(item => item.id === id) : null;
			if (button && button.disabled !== true && main_core.Type.isFunction(button.onPress)) {
				button.onPress({
					target: undefined
				});
			}
		});
		return {
			/**
			 * @param owner key of the screen; the last one to set the header owns it.
			 * @param header title (none - the shell shows its default one), buttons and the step back.
			 */
			set(owner, header = {}) {
				if (!main_core.Type.isStringFilled(owner)) {
					return;
				}
				const given = main_core.Type.isPlainObject(header) ? header : {};
				change({
					owner,
					title: main_core.Type.isString(given.title) ? given.title : undefined,
					buttons: readButtons(given.buttons),
					back: main_core.Type.isFunction(given.back) ? given.back : undefined
				});
			},
			/**
			 * Only the current owner clears the header: a screen leaving late must not wipe the one that
			 * has already taken its place.
			 */
			clear(owner) {
				if (state.owner === null || owner !== state.owner) {
					return;
				}
				change(emptyState());
			},
			get: getState,
			subscribe(handler) {
				emitter.subscribe(CHANGED_EVENT, handler);
				return () => emitter.unsubscribe(CHANGED_EVENT, handler);
			},
			/**
			 * Whether the page draws the header itself, as the row of the browser and of an older shell.
			 */
			isRowVisible() {
				const features = sources.getFeatures();
				return features.settled === true && features.header !== true && (state.buttons.length > 0 || state.back !== undefined);
			}
		};
	}

	/**
	 * The only header of the page: in the shell that confirmed it - the native one, otherwise - the row.
	 */
	const NoteShellHeader = createShellHeader({
		getFeatures: () => NoteShellFeatures.get(),
		subscribeFeatures: handler => NoteShellFeatures.subscribe(handler),
		onBridgeAttached,
		send: (name, data) => NoteMobileBridge.send(name, data),
		subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler)
	});

	const DEFAULT_SOURCES = {
		features: NoteShellFeatures,
		header: NoteShellHeader
	};

	/**
	 * The header of a list page goes to the native header only when the shell confirmed it; otherwise the page keeps
	 * its own web header and nothing is set, so the row of the browser never doubles it.
	 */
	function createPageShellHeader(owner, sources = DEFAULT_SOURCES) {
		let last = null;
		let released = false;
		function isConfirmed() {
			const features = sources.features.get();
			return features.settled === true && features.header === true;
		}
		function setLast() {
			if (last !== null) {
				sources.header.set(owner, {
					title: last.title,
					buttons: last.buttons
				});
			}
		}
		let confirmed = isConfirmed();
		const unsubscribe = sources.features.subscribe(() => {
			const next = isConfirmed();
			if (next === confirmed) {
				return;
			}
			confirmed = next;
			if (confirmed) {
				setLast();
			} else {
				sources.header.clear(owner);
			}
		});
		return {
			apply(header) {
				if (released) {
					return;
				}
				last = {
					title: header.title,
					buttons: header.buttons
				};
				if (confirmed) {
					setLast();
				}
			},
			release() {
				if (released) {
					return;
				}
				released = true;
				unsubscribe();
				sources.header.clear(owner);
			}
		};
	}

	const TOAST_ID_PREFIX = 'note-toast-';
	const ACTION_ID = 'action';
	const TOAST_DEFAULT_DURATION = 4;
	const TOAST_MIN_DURATION = 2;
	const TOAST_MAX_DURATION = 10;
	// The shell reports no close of its toast, so the page counts the time itself and waits a little longer
	// than the toast is shown: the reader must not get the close before the toast is gone.
	const TOAST_CLOSE_GRACE_MS = 500;
	function resolveDuration(duration) {
		if (!main_core.Type.isNumber(duration) || !Number.isFinite(duration)) {
			return TOAST_DEFAULT_DURATION;
		}
		return Math.min(TOAST_MAX_DURATION, Math.max(TOAST_MIN_DURATION, Math.ceil(duration)));
	}
	function createNativeToast(sources) {
		let lastNumber = 0;
		const shown = new Map();
		function finish(toastId) {
			const toast = shown.get(toastId) ?? null;
			if (toast !== null) {
				shown.delete(toastId);
				clearTimeout(toast.timerId);
			}
			return toast;
		}
		sources.subscribe(NoteBridgeEvent.TOAST_ACTION, data => {
			if (!main_core.Type.isPlainObject(data) || data.actionId !== ACTION_ID || !shown.get(data.toastId)?.hasAction) {
				return;
			}
			const toast = finish(data.toastId);
			try {
				toast.onAction?.();
			} finally {
				toast.onClose?.();
			}
		});
		function isAvailable() {
			return sources.getFeatures().toast === true;
		}
		return {
			isAvailable,
			/**
			 * @returns false when the toast was not handed to the shell - the caller shows the web balloon then.
			 */
			show(params) {
				const message = main_core.Type.isString(params?.message) ? params.message.trim() : '';
				if (!isAvailable() || message === '') {
					return false;
				}
				lastNumber++;
				const toastId = `${TOAST_ID_PREFIX}${lastNumber}`;
				const duration = resolveDuration(params.duration);
				const title = main_core.Type.isString(params.action?.title) ? params.action.title.trim() : '';
				const payload = {
					toastId,
					message,
					kind: params.kind === 'error' ? 'error' : 'info',
					duration
				};
				if (title !== '') {
					payload.action = {
						id: ACTION_ID,
						title
					};
				}
				if (!sources.send(NoteBridgeEvent.TOAST_SHOW, payload)) {
					return false;
				}
				shown.set(toastId, {
					hasAction: title !== '',
					onAction: params.onAction,
					onClose: params.onClose,
					timerId: setTimeout(() => finish(toastId)?.onClose?.(), duration * 1000 + TOAST_CLOSE_GRACE_MS)
				});
				return true;
			}
		};
	}

	/**
	 * The toast of the shell. Once shown it cannot be closed by the page: it stays its time, or goes with its action.
	 */
	const NoteNativeToast = createNativeToast({
		getFeatures: () => NoteShellFeatures.get(),
		send: (name, data) => NoteMobileBridge.send(name, data),
		subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler)
	});

	function createNativeClipboard(sources) {
		return {
			/**
			 * @returns false when the text was not handed to the shell - the caller copies it on the web then.
			 */
			copy(text) {
				if (sources.getFeatures().clipboard !== true || !main_core.Type.isStringFilled(text)) {
					return false;
				}
				return sources.send(NoteBridgeEvent.CLIPBOARD_COPY, {
					text
				});
			}
		};
	}

	/**
	 * The clipboard of the app. The shell copies quietly: what was copied is told by the page.
	 */
	const NoteNativeClipboard = createNativeClipboard({
		getFeatures: () => NoteShellFeatures.get(),
		send: (name, data) => NoteMobileBridge.send(name, data)
	});

	function createNativePeoplePicker(sources) {
		let pickCount = 0;
		// Only the last pick is waited for: an answer to an earlier one is somebody else's press.
		let stopWaiting = null;
		function stop() {
			stopWaiting?.();
			stopWaiting = null;
		}
		function isAvailable() {
			return sources.getFeatures().peoplePicker === true;
		}
		return {
			isAvailable,
			/**
			 * The shell answers once: with the chosen person, or with no person when the picker was closed.
			 * `onDone` follows either answer.
			 *
			 * @returns false when the shell was not asked - the caller lists people on the web then.
			 */
			pick(selectedId, onPick, onDone = null) {
				if (!isAvailable()) {
					return false;
				}
				stop();
				pickCount += 1;
				const pickId = `note-people-${Date.now()}-${pickCount}`;
				stopWaiting = sources.subscribe(NoteBridgeEvent.PEOPLE_PICKED, data => {
					if (data?.pickId !== pickId) {
						return;
					}
					stop();
					const id = Number(data.id);
					if (Number.isInteger(id) && id > 0 && main_core.Type.isStringFilled(data.name)) {
						onPick({
							id,
							name: data.name
						});
					}
					onDone?.();
				});
				const asked = sources.send(NoteBridgeEvent.PEOPLE_PICK, {
					pickId,
					selectedId: Number.isInteger(selectedId) && selectedId > 0 ? selectedId : 0
				});
				if (!asked) {
					stop();
				}
				return asked;
			}
		};
	}

	/**
	 * The picker of people of the app, with its own search and the reader himself among the people.
	 */
	const NoteNativePeoplePicker = createNativePeoplePicker({
		getFeatures: () => NoteShellFeatures.get(),
		send: (name, data) => NoteMobileBridge.send(name, data),
		subscribe: (name, handler) => NoteMobileBridge.subscribe(name, handler)
	});

	exports.NOTE_ICON_NAMES = NOTE_ICON_NAMES;
	exports.NoteBridgeEvent = NoteBridgeEvent;
	exports.NoteFilePickSource = NoteFilePickSource;
	exports.NoteMobileBridge = NoteMobileBridge;
	exports.NoteMobileBridgeContext = NoteMobileBridgeContext;
	exports.NoteNativeClipboard = NoteNativeClipboard;
	exports.NoteNativePeoplePicker = NoteNativePeoplePicker;
	exports.NoteNativeSheet = NoteNativeSheet;
	exports.NoteNativeToast = NoteNativeToast;
	exports.NoteShellFeatures = NoteShellFeatures;
	exports.NoteShellHeader = NoteShellHeader;
	exports.createPageShellHeader = createPageShellHeader;
	exports.isInsideMobileApp = isInsideMobileApp;
	exports.isNoteIconName = isNoteIconName;
	exports.isPortalUrl = isPortalUrl;
	exports.normalizeSheet = normalizeSheet;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX.Event, BX);
//# sourceMappingURL=mobile-bridge.bundle.js.map

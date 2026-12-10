/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const PROTOCOL = 'landing.custom-code';
	const PROTOCOL_VERSION = 1;
	const FRAME_ORIGIN = 'null';
	const FrameAction = Object.freeze({
		Ready: 'ready',
		Size: 'size',
		Error: 'error',
		Navigate: 'navigate',
		Pick: 'pick'
	});
	const EditorAction = Object.freeze({
		Init: 'init',
		PickMode: 'pickMode',
		ScrollTo: 'scrollTo'
	});
	const MESSAGE_LIMIT = 500;
	const URL_LIMIT = 2048;
	const MAX_HEIGHT = 20000;
	const isFiniteNumber = value => {
		return main_core.Type.isNumber(value) && Number.isFinite(value);
	};
	const readText = (value, limit = MESSAGE_LIMIT) => {
		return main_core.Type.isString(value) ? value.slice(0, limit) : '';
	};
	const createEnvelope = (blockId, action, payload) => {
		return {
			protocol: PROTOCOL,
			version: PROTOCOL_VERSION,
			blockId,
			action,
			payload
		};
	};
	const parseEnvelope = (data, blockId, actions) => {
		if (!main_core.Type.isPlainObject(data)) {
			return null;
		}
		if (data.protocol !== PROTOCOL || data.version !== PROTOCOL_VERSION) {
			return null;
		}
		if (data.blockId !== blockId) {
			return null;
		}
		if (!main_core.Type.isString(data.action) || !actions.includes(data.action)) {
			return null;
		}
		return {
			protocol: PROTOCOL,
			version: PROTOCOL_VERSION,
			blockId,
			action: data.action,
			payload: main_core.Type.isPlainObject(data.payload) ? data.payload : {}
		};
	};
	const readSize = payload => {
		const height = payload.height;
		if (!isFiniteNumber(height)) {
			return null;
		}
		const rounded = Math.round(height);
		return rounded > 0 && rounded <= MAX_HEIGHT ? rounded : null;
	};
	const readError = payload => {
		return {
			message: readText(payload.message),
			source: readText(payload.source, URL_LIMIT),
			line: isFiniteNumber(payload.line) ? Math.round(payload.line) : 0
		};
	};
	const readNavigate = payload => {
		const url = payload.url;
		return main_core.Type.isString(url) && url !== '' && url.length <= URL_LIMIT ? url : null;
	};
	const readPick = payload => {
		const fragment = payload.fragment;
		const rect = payload.rect;
		if (!main_core.Type.isString(fragment) || fragment === '' || !main_core.Type.isPlainObject(rect)) {
			return null;
		}
		if (!isFiniteNumber(rect.top) || !isFiniteNumber(rect.left) || !isFiniteNumber(rect.width) || !isFiniteNumber(rect.height)) {
			return null;
		}
		if (rect.width <= 0 || rect.height <= 0) {
			return null;
		}
		return {
			fragment: fragment.slice(0, MESSAGE_LIMIT),
			rect: {
				top: rect.top,
				left: rect.left,
				width: rect.width,
				height: rect.height
			}
		};
	};

	class CustomCodeBridge {
		#frame;
		#blockId;
		#handlers;
		#actions;
		#listening = false;
		constructor(options) {
			this.#frame = options.frame;
			this.#blockId = options.blockId;
			this.#handlers = options.handlers;
			this.#actions = Object.keys(options.handlers);
		}
		start() {
			if (this.#listening) {
				return;
			}
			main_core.Event.bind(window, 'message', this.#handleMessage);
			this.#listening = true;
		}
		destroy() {
			if (!this.#listening) {
				return;
			}
			main_core.Event.unbind(window, 'message', this.#handleMessage);
			this.#listening = false;
		}
		send(action, payload) {
			const target = this.#frame.contentWindow;
			if (target === null) {
				return;
			}
			target.postMessage(createEnvelope(this.#blockId, action, payload), '*');
		}
		#handleMessage = event => {
			const source = this.#frame.contentWindow;
			if (source === null || event.source !== source || event.origin !== FRAME_ORIGIN) {
				return;
			}
			const envelope = parseEnvelope(event.data, this.#blockId, this.#actions);
			if (envelope === null) {
				return;
			}
			this.#handlers[envelope.action](envelope.payload);
		};
	}

	const isTrustedUrl = (url, base) => {
		try {
			const target = new URL(url, base);
			if (target.protocol !== 'http:' && target.protocol !== 'https:') {
				return false;
			}
			return target.origin === new URL(base).origin;
		} catch (error) {
			return false;
		}
	};

	const composeOverlayRect = (frameRect, innerRect, viewport) => {
		const top = Math.max(frameRect.top, frameRect.top + innerRect.top);
		const left = Math.max(frameRect.left, frameRect.left + innerRect.left);
		const bottom = Math.min(frameRect.top + frameRect.height, frameRect.top + innerRect.top + innerRect.height);
		const right = Math.min(frameRect.left + frameRect.width, frameRect.left + innerRect.left + innerRect.width);
		const width = right - left;
		const height = bottom - top;
		if (width <= 0 || height <= 0) {
			return null;
		}
		return {
			top,
			left,
			width,
			height,
			right: viewport.width - right,
			bottom: viewport.height - bottom
		};
	};

	const getHighlightConstructor = () => {
		const highlight = window.BX?.Landing?.UI?.Highlight;
		return main_core.Type.isFunction(highlight) ? highlight : null;
	};
	class PickOverlay {
		#frame;
		#rect = null;
		#highlight = null;
		#layout = null;
		#listening = false;
		constructor(frame) {
			this.#frame = frame;
		}
		show(rect) {
			this.#rect = rect;
			this.#listen();
			this.#draw();
		}
		hide() {
			this.#rect = null;
			this.#release();
			if (this.#highlight !== null) {
				this.#highlight.hide();
			}
			main_core.Dom.remove(this.#layout);
			this.#layout = null;
		}
		destroy() {
			this.hide();
			this.#highlight = null;
		}
		#draw() {
			if (this.#rect === null) {
				return;
			}
			const frameBox = this.#frame.getBoundingClientRect();
			const overlay = composeOverlayRect({
				top: frameBox.top,
				left: frameBox.left,
				width: frameBox.width,
				height: frameBox.height
			}, this.#rect, {
				width: window.innerWidth,
				height: window.innerHeight
			});
			if (overlay === null) {
				this.hide();
				return;
			}
			const highlight = this.#getHighlight();
			if (highlight !== null) {
				highlight.show(this.#frame, overlay);
				return;
			}
			this.#drawLayout(overlay);
		}
		#getHighlight() {
			if (this.#highlight !== null) {
				return this.#highlight;
			}
			const Highlight = getHighlightConstructor();
			if (Highlight === null) {
				return null;
			}
			this.#highlight = new Highlight().setSingleMode(true);
			return this.#highlight;
		}
		#drawLayout(overlay) {
			if (this.#layout === null) {
				this.#layout = main_core.Tag.render`<div class="landing-custom-code__pick-overlay"></div>`;
				main_core.Dom.append(this.#layout, document.body);
			}
			main_core.Dom.style(this.#layout, {
				top: `${overlay.top}px`,
				left: `${overlay.left}px`,
				width: `${overlay.width}px`,
				height: `${overlay.height}px`
			});
		}
		#listen() {
			if (this.#listening) {
				return;
			}
			main_core.Event.bind(window, 'scroll', this.#handleViewportChange, true);
			main_core.Event.bind(window, 'resize', this.#handleViewportChange);
			this.#listening = true;
		}
		#release() {
			if (!this.#listening) {
				return;
			}
			main_core.Event.unbind(window, 'scroll', this.#handleViewportChange, true);
			main_core.Event.unbind(window, 'resize', this.#handleViewportChange);
			this.#listening = false;
		}
		#handleViewportChange = () => {
			this.#draw();
		};
	}

	const PAYLOAD_VERSION = 1;
	const CONTAINER_ATTRIBUTE = 'data-custom-code-block';
	const CONTAINER_SELECTOR = `[${CONTAINER_ATTRIBUTE}]`;
	const PAYLOAD_SELECTOR = 'script[type="application/json"][data-custom-code-source]';
	const MOUNT_SELECTOR = '.landing-custom-code__mount';
	const MOUNTED_ATTRIBUTE = 'data-custom-code-mounted';
	const MODE_ATTRIBUTE = 'data-custom-code-mode';
	const MODE_EXTERNAL = 'external';
	const FULLPAGE_CLASS = 'landing-custom-code--fullpage';
	const BLOCK_WRAPPER_SELECTOR = '.block-wrapper';
	const FULLPAGE_BLOCK_CLASS = 'landing-custom-code-block--fullpage';
	const BUNDLE_PATH = '/dist/customcode.bundle.js';
	const HELPER_PATH = '/helper/responder.js';
	const SHIM_PATH = '/helper/storage_shim.js';
	const DEFAULT_HELPER_URL = '/bitrix/js/landing/customcode/helper/responder.js';
	const DEFAULT_SHIM_URL = '/bitrix/js/landing/customcode/helper/storage_shim.js';
	const HEAD_PATTERN = /<head\b[^>]*>/i;
	const HTML_PATTERN = /<html\b[^>]*>/i;
	const DOCTYPE_PATTERN = /<!doctype\b[^>]*>/i;
	const BASE_PATTERN = /<base\b[^>]*\bhref\s*=/i;
	const resolveAssetUrl = (assetPath, defaultUrl) => {
		const script = document.currentScript;
		const source = script instanceof HTMLScriptElement ? script.src : '';
		if (source === '') {
			return defaultUrl;
		}
		try {
			const url = new URL(source, document.baseURI);
			if (!url.pathname.endsWith(BUNDLE_PATH)) {
				return defaultUrl;
			}
			url.pathname = url.pathname.slice(0, -BUNDLE_PATH.length) + assetPath;
			return url.href;
		} catch (error) {
			return defaultUrl;
		}
	};
	const HELPER_URL = resolveAssetUrl(HELPER_PATH, DEFAULT_HELPER_URL);
	const SHIM_URL = resolveAssetUrl(SHIM_PATH, DEFAULT_SHIM_URL);
	const isEditorMode = () => {
		const getMode = window.BX?.Landing?.getMode;
		return main_core.Type.isFunction(getMode) && getMode() === 'edit';
	};
	const insertAt = (source, index, chunk) => {
		return source.slice(0, index) + chunk + source.slice(index);
	};
	const injectBootstrap = (source, bootstrap) => {
		const head = HEAD_PATTERN.exec(source);
		if (head !== null) {
			return insertAt(source, head.index + head[0].length, bootstrap);
		}
		const html = HTML_PATTERN.exec(source);
		if (html !== null) {
			return insertAt(source, html.index + html[0].length, bootstrap);
		}
		const doctype = DOCTYPE_PATTERN.exec(source);
		if (doctype !== null) {
			return insertAt(source, doctype.index + doctype[0].length, bootstrap);
		}
		return bootstrap + source;
	};
	const mountedBlocks = new Set();
	class CustomCodeBlock {
		#container;
		#payload;
		#blockId;
		#editorMode;
		#frame = null;
		#bridge = null;
		#overlay = null;
		static mountAll(root = document) {
			CustomCodeBlock.releaseDetached();
			const containers = root.querySelectorAll(CONTAINER_SELECTOR);
			containers.forEach(container => {
				if (CustomCodeBlock.isExternal(container)) {
					return;
				}
				const payload = CustomCodeBlock.readPayload(container);
				if (payload !== null) {
					new CustomCodeBlock(container, payload).mount();
				}
			});
		}
		static releaseDetached() {
			[...mountedBlocks].forEach(block => {
				if (!block.isConnected()) {
					block.destroy();
				}
			});
		}
		static destroyAll() {
			[...mountedBlocks].forEach(block => block.destroy());
		}
		static isExternal(container) {
			return container.getAttribute(MODE_ATTRIBUTE) === MODE_EXTERNAL;
		}
		static readPayload(container) {
			const payloadNode = container.querySelector(PAYLOAD_SELECTOR);
			if (!payloadNode) {
				return null;
			}
			let payload = null;
			try {
				payload = JSON.parse(payloadNode.textContent);
			} catch (error) {
				return null;
			}
			if (!main_core.Type.isPlainObject(payload) || payload.version !== PAYLOAD_VERSION || !main_core.Type.isString(payload.source)) {
				return null;
			}
			return {
				source: payload.source,
				mode: payload.mode === 'fullpage' ? 'fullpage' : 'block',
				version: payload.version
			};
		}
		constructor(container, payload) {
			this.#container = container;
			this.#payload = payload;
			this.#blockId = Number.parseInt(container.getAttribute(CONTAINER_ATTRIBUTE) ?? '', 10) || 0;
			this.#editorMode = isEditorMode();
		}
		mount() {
			if (this.#container.hasAttribute(MOUNTED_ATTRIBUTE)) {
				return;
			}
			const mountPoint = this.#container.querySelector(MOUNT_SELECTOR);
			if (!mountPoint) {
				return;
			}
			this.#container.setAttribute(MOUNTED_ATTRIBUTE, '');
			if (this.#payload.mode === 'fullpage') {
				main_core.Dom.addClass(this.#container, FULLPAGE_CLASS);
				const blockWrapper = this.#container.closest(BLOCK_WRAPPER_SELECTOR);
				if (blockWrapper) {
					main_core.Dom.addClass(blockWrapper, FULLPAGE_BLOCK_CLASS);
				}
			}
			const frame = this.#createFrame();
			this.#frame = frame;
			this.#bridge = new CustomCodeBridge({
				frame,
				blockId: this.#blockId,
				handlers: {
					[FrameAction.Ready]: this.#handleReady,
					[FrameAction.Size]: this.#handleSize,
					[FrameAction.Error]: this.#handleError,
					[FrameAction.Navigate]: this.#handleNavigate,
					[FrameAction.Pick]: this.#handlePick
				}
			});
			this.#bridge.start();
			mountedBlocks.add(this);
			main_core.Dom.append(frame, mountPoint);
		}
		destroy() {
			if (this.#bridge !== null) {
				this.#bridge.destroy();
				this.#bridge = null;
			}
			if (this.#overlay !== null) {
				this.#overlay.destroy();
				this.#overlay = null;
			}
			main_core.Dom.remove(this.#frame);
			this.#frame = null;
			this.#container.removeAttribute(MOUNTED_ATTRIBUTE);
			mountedBlocks.delete(this);
		}
		isConnected() {
			return this.#container.isConnected;
		}
		getBlockId() {
			return this.#blockId;
		}
		getFrame() {
			return this.#frame;
		}
		#createFrame() {
			const frame = main_core.Tag.render`
			<iframe class="landing-custom-code__frame" sandbox="allow-scripts"></iframe>
		`;
			frame.srcdoc = this.#buildDocument();
			return frame;
		}
		#buildDocument() {
			const bootstrap = `<script src="${main_core.Text.encode(SHIM_URL)}"></script>` + this.#buildBase() + '<script>' + `window.landingCustomCodeBlockId=${this.#blockId};` + '</script>' + `<script src="${main_core.Text.encode(HELPER_URL)}"></script>`;
			return injectBootstrap(this.#payload.source, bootstrap);
		}
		#buildBase() {
			if (BASE_PATTERN.test(this.#payload.source)) {
				return '';
			}
			return `<base href="${main_core.Text.encode(new URL('/', document.baseURI).href)}">`;
		}
		#handleReady = () => {
			if (this.#bridge === null) {
				return;
			}
			this.#bridge.send(EditorAction.Init, {
				mode: this.#payload.mode,
				fragments: []
			});
		};
		#handleSize = payload => {
			if (this.#payload.mode === 'fullpage' || this.#frame === null) {
				return;
			}
			const height = readSize(payload);
			if (height === null) {
				return;
			}
			main_core.Dom.style(this.#frame, 'height', `${height}px`);
		};
		#handleError = payload => {
			const report = readError(payload);
			console.warn(`landing.customcode: block #${this.#blockId} reported an error`, report.message, `${report.source}:${report.line}`);
		};
		#handleNavigate = payload => {
			const url = readNavigate(payload);
			if (url === null || !isTrustedUrl(url, window.location.href)) {
				return;
			}
			if (this.#editorMode) {
				return;
			}
			main_core.Page.redirect(url);
		};
		#handlePick = payload => {
			if (!this.#editorMode || this.#frame === null) {
				return;
			}
			const pick = readPick(payload);
			if (pick === null) {
				return;
			}
			console.info(`landing.customcode: block #${this.#blockId} picked fragment "${pick.fragment}"`, pick.rect);
			if (this.#overlay === null) {
				this.#overlay = new PickOverlay(this.#frame);
			}
			this.#overlay.show(pick.rect);
		};
	}
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', () => CustomCodeBlock.mountAll());
	} else {
		CustomCodeBlock.mountAll();
	}

	exports.CustomCodeBlock = CustomCodeBlock;

})(this.BX.Landing = this.BX.Landing || {}, BX);
//# sourceMappingURL=customcode.bundle.js.map

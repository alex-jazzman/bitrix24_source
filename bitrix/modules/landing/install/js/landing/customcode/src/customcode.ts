import { Dom, Page, Tag, Text, Type } from 'main.core';

import { CustomCodeBridge } from './bridge';
import { isTrustedUrl } from './lib/navigation';
import { PickOverlay } from './pick-overlay';
import { EditorAction, FrameAction, readError, readNavigate, readPick, readSize, type MessagePayload } from './protocol';

import './customcode.css';

export type CustomCodeMode = 'block' | 'fullpage';

export type CustomCodeSource = {
	source: string,
	mode: CustomCodeMode,
	version: number,
};

const PAYLOAD_VERSION = 1;

const CONTAINER_ATTRIBUTE = 'data-custom-code-block';
const CONTAINER_SELECTOR = `[${CONTAINER_ATTRIBUTE}]`;
const PAYLOAD_SELECTOR = 'script[type="application/json"][data-custom-code-source]';
const MOUNT_SELECTOR = '.landing-custom-code__mount';
const MOUNTED_ATTRIBUTE = 'data-custom-code-mounted';
// the server marks a carrier whose source another editor mounts (Subtype\CustomCode::setExternalMount)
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

const resolveAssetUrl = (assetPath: string, defaultUrl: string): string => {
	const script = document.currentScript;
	const source = (script instanceof HTMLScriptElement) ? script.src : '';
	if (source === '')
	{
		return defaultUrl;
	}

	try
	{
		const url = new URL(source, document.baseURI);
		if (!url.pathname.endsWith(BUNDLE_PATH))
		{
			return defaultUrl;
		}

		url.pathname = url.pathname.slice(0, -BUNDLE_PATH.length) + assetPath;

		return url.href;
	}
	catch (error)
	{
		return defaultUrl;
	}
};

// the helpers are loaded by the frame itself, so their addresses are resolved from the address
// of this bundle while the bundle is being executed: later document.currentScript is already empty
const HELPER_URL: string = resolveAssetUrl(HELPER_PATH, DEFAULT_HELPER_URL);
const SHIM_URL: string = resolveAssetUrl(SHIM_PATH, DEFAULT_SHIM_URL);

const isEditorMode = (): boolean => {
	const getMode = (window as any).BX?.Landing?.getMode;

	return Type.isFunction(getMode) && getMode() === 'edit';
};

const insertAt = (source: string, index: number, chunk: string): string => {
	return source.slice(0, index) + chunk + source.slice(index);
};

// the helper has to run before the source, but never before the doctype: a document put into
// quirks mode would render differently from the same source opened on its own
const injectBootstrap = (source: string, bootstrap: string): string => {
	const head = HEAD_PATTERN.exec(source);
	if (head !== null)
	{
		return insertAt(source, head.index + head[0].length, bootstrap);
	}

	const html = HTML_PATTERN.exec(source);
	if (html !== null)
	{
		return insertAt(source, html.index + html[0].length, bootstrap);
	}

	const doctype = DOCTYPE_PATTERN.exec(source);
	if (doctype !== null)
	{
		return insertAt(source, doctype.index + doctype[0].length, bootstrap);
	}

	return bootstrap + source;
};

const mountedBlocks: Set<CustomCodeBlock> = new Set();

/**
 * Mounts the source of a custom code block into a sandboxed frame.
 *
 * The server prints the source as a JSON payload and never as markup or as a frame attribute.
 * The frame has no allow-same-origin, so its document gets an opaque origin: the untrusted code
 * reaches neither the portal document, nor its cookies, nor its REST. The public page and the
 * editor get the same output, so the frame is the only place where the source is executed.
 *
 * Everything that comes back from the frame arrives as a message of the bridge and is used as
 * data only: the height of the frame, a console record of an error, a validated navigation and
 * the outline of a selected fragment.
 */
export class CustomCodeBlock
{
	#container: HTMLElement;
	#payload: CustomCodeSource;
	#blockId: number;
	#editorMode: boolean;
	#frame: HTMLIFrameElement | null = null;
	#bridge: CustomCodeBridge | null = null;
	#overlay: PickOverlay | null = null;

	static mountAll(root: Document | HTMLElement = document): void
	{
		CustomCodeBlock.releaseDetached();

		const containers: NodeListOf<HTMLElement> = root.querySelectorAll(CONTAINER_SELECTOR);

		containers.forEach((container: HTMLElement) => {
			if (CustomCodeBlock.isExternal(container))
			{
				return;
			}

			const payload = CustomCodeBlock.readPayload(container);
			if (payload !== null)
			{
				new CustomCodeBlock(container, payload).mount();
			}
		});
	}

	/**
	 * Releases blocks whose container has left the document: a reloaded block is a new container,
	 * and the mount of the previous one has to take its message listener away with it.
	 */
	static releaseDetached(): void
	{
		[...mountedBlocks].forEach((block: CustomCodeBlock) => {
			if (!block.isConnected())
			{
				block.destroy();
			}
		});
	}

	static destroyAll(): void
	{
		[...mountedBlocks].forEach((block: CustomCodeBlock) => block.destroy());
	}

	/**
	 * A carrier given to another editor is never mounted here, whatever it holds.
	 */
	static isExternal(container: HTMLElement): boolean
	{
		return container.getAttribute(MODE_ATTRIBUTE) === MODE_EXTERNAL;
	}

	static readPayload(container: HTMLElement): CustomCodeSource | null
	{
		const payloadNode = container.querySelector(PAYLOAD_SELECTOR);
		if (!payloadNode)
		{
			return null;
		}

		let payload = null;
		try
		{
			payload = JSON.parse(payloadNode.textContent);
		}
		catch (error)
		{
			return null;
		}

		if (
			!Type.isPlainObject(payload)
			|| payload.version !== PAYLOAD_VERSION
			|| !Type.isString(payload.source)
		)
		{
			return null;
		}

		return {
			source: payload.source,
			mode: payload.mode === 'fullpage' ? 'fullpage' : 'block',
			version: payload.version,
		};
	}

	constructor(container: HTMLElement, payload: CustomCodeSource)
	{
		this.#container = container;
		this.#payload = payload;
		this.#blockId = Number.parseInt(container.getAttribute(CONTAINER_ATTRIBUTE) ?? '', 10) || 0;
		this.#editorMode = isEditorMode();
	}

	mount(): void
	{
		if (this.#container.hasAttribute(MOUNTED_ATTRIBUTE))
		{
			return;
		}

		const mountPoint: HTMLElement | null = this.#container.querySelector(MOUNT_SELECTOR);
		if (!mountPoint)
		{
			return;
		}

		this.#container.setAttribute(MOUNTED_ATTRIBUTE, '');
		if (this.#payload.mode === 'fullpage')
		{
			Dom.addClass(this.#container, FULLPAGE_CLASS);

			// the frame scrolls inside: the spacing the page keeps after its last block would add a second scroll
			const blockWrapper: HTMLElement | null = this.#container.closest(BLOCK_WRAPPER_SELECTOR);
			if (blockWrapper)
			{
				Dom.addClass(blockWrapper, FULLPAGE_BLOCK_CLASS);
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
				[FrameAction.Pick]: this.#handlePick,
			},
		});
		this.#bridge.start();
		mountedBlocks.add(this);

		Dom.append(frame, mountPoint);
	}

	destroy(): void
	{
		if (this.#bridge !== null)
		{
			this.#bridge.destroy();
			this.#bridge = null;
		}

		if (this.#overlay !== null)
		{
			this.#overlay.destroy();
			this.#overlay = null;
		}

		Dom.remove(this.#frame);
		this.#frame = null;
		this.#container.removeAttribute(MOUNTED_ATTRIBUTE);
		mountedBlocks.delete(this);
	}

	isConnected(): boolean
	{
		return this.#container.isConnected;
	}

	getBlockId(): number
	{
		return this.#blockId;
	}

	getFrame(): HTMLIFrameElement | null
	{
		return this.#frame;
	}

	#createFrame(): HTMLIFrameElement
	{
		// never extend the sandbox with allow-same-origin, allow-top-navigation or
		// allow-popups-to-escape-sandbox: each of them is a way back to the portal document
		const frame: HTMLIFrameElement = Tag.render`
			<iframe class="landing-custom-code__frame" sandbox="allow-scripts"></iframe>
		`;

		// the source is handed to the frame as a property: as an attribute it would be
		// parsed as markup of the hosting document
		frame.srcdoc = this.#buildDocument();

		return frame;
	}

	#buildDocument(): string
	{
		// the storage shim goes first: one unwrapped localStorage/cookie access in user code
		// aborts its whole script block, so nothing may run before the shim
		const bootstrap = `<script src="${Text.encode(SHIM_URL)}"></script>`
			+ this.#buildBase()
			+ '<script>'
			+ `window.landingCustomCodeBlockId=${this.#blockId};`
			+ '</script>'
			+ `<script src="${Text.encode(HELPER_URL)}"></script>`;

		return injectBootstrap(this.#payload.source, bootstrap);
	}

	// srcdoc inherits its base from the hosting page, so a relative path inside the source would
	// resolve against the editor or the public url; pin the base to the root of the site unless
	// the source declares a base of its own (only the first base element of a document counts)
	#buildBase(): string
	{
		if (BASE_PATTERN.test(this.#payload.source))
		{
			return '';
		}

		return `<base href="${Text.encode(new URL('/', document.baseURI).href)}">`;
	}

	#handleReady = (): void => {
		if (this.#bridge === null)
		{
			return;
		}

		// the editor keeps no registry of markers yet, and an empty list lets the helper treat
		// every marker of the document as a known fragment
		this.#bridge.send(EditorAction.Init, { mode: this.#payload.mode, fragments: [] });

		// pick mode stays off until the editor has a consumer of picks: the frame-side
		// pick handler swallows every click, which kills the interactivity of the source
	};

	// in fullpage mode the frame keeps the height of the viewport and scrolls inside
	#handleSize = (payload: MessagePayload): void => {
		if (this.#payload.mode === 'fullpage' || this.#frame === null)
		{
			return;
		}

		const height = readSize(payload);
		if (height === null)
		{
			return;
		}

		Dom.style(this.#frame, 'height', `${height}px`);
	};

	#handleError = (payload: MessagePayload): void => {
		const report = readError(payload);

		console.warn(
			`landing.customcode: block #${this.#blockId} reported an error`,
			report.message,
			`${report.source}:${report.line}`,
		);
	};

	#handleNavigate = (payload: MessagePayload): void => {
		const url = readNavigate(payload);
		if (url === null || !isTrustedUrl(url, window.location.href))
		{
			return;
		}

		// a click inside a block must not take the editor away from the page being edited
		if (this.#editorMode)
		{
			return;
		}

		Page.redirect(url);
	};

	#handlePick = (payload: MessagePayload): void => {
		if (!this.#editorMode || this.#frame === null)
		{
			return;
		}

		const pick = readPick(payload);
		if (pick === null)
		{
			return;
		}

		// the editor has no consumer of picks yet: the record makes a click observable on a stand
		console.info(
			`landing.customcode: block #${this.#blockId} picked fragment "${pick.fragment}"`,
			pick.rect,
		);

		if (this.#overlay === null)
		{
			this.#overlay = new PickOverlay(this.#frame);
		}

		this.#overlay.show(pick.rect);
	};
}

if (document.readyState === 'loading')
{
	document.addEventListener('DOMContentLoaded', () => CustomCodeBlock.mountAll());
}
else
{
	CustomCodeBlock.mountAll();
}

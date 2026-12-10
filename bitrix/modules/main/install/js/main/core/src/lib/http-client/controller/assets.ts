import Type from '../../type';
import { normalizeMinUrl, normalizeUrl } from '../../../legacy/assets';
import { AssetLoadError, maskUrl } from '../errors';
import { isSameOrigin } from './internal/same-origin';
import { type AssetType } from '../types';
import { registerInActiveRuntime } from '../../runtime/loadextension/internal/register-extension';
import { REGISTERED_EXTENSIONS_TYPE, parseRegisteredExtensions } from '../../assets/registered-extensions';
import { MESSAGES_BLOCK_TYPE, applyMessages, parseMessagesBlock } from '../../assets/messages-block';
import {
	LOADED_ASSETS_TYPE,
	type LoadedAssets,
	applyLoadedAssets,
	parseLoadedAssets,
} from '../../assets/loaded-assets';

/**
 * The `data.assets` payload of an envelope marked with the `X-Process-Assets` header.
 */
export type AjaxAssets = {
	css?: string[];
	js?: string[];
	string?: string[];
};

const settingsScriptType = 'extension/settings';

// in-flight loads keyed by the normalized asset url: a DOM element appears the moment
// the tag is created, long before its `load`/`error` fires, so a parallel call must await
// the same promise instead of treating the half-loaded tag as "already loaded". A settled
// load is removed from the registry — a finished load is confirmed by `loadedAssets`
// and the legacy loader registries instead.
const inFlightAssets: Map<string, Promise<void>> = new Map();

// the settled loads of this pipeline, keyed by the resolved url: a repeated action
// response must not re-execute an asset already delivered here. The legacy registries
// are consulted too — this set covers the environments where the legacy core is absent
const loadedAssets: Set<string> = new Set();

// the outcome of every script element whose `load`/`error` has fired in the document since
// this module was evaluated: neither event is replayed and a script element keeps no trace
// of how its load ended, so a foreign tag found after its settlement could only be awaited
// until the time limit. The events do not bubble; a capturing document listener sees them.
// A synthetic event tells nothing about the load: a forged `error` would run an executed
// script again, a forged `load` would accept a script still in flight.
// The outcome keeps the url the element was prepared with: a script element runs at most
// once, so a `src` changed afterwards is never fetched and the outcome says nothing about
// the new url - even when the change came before the load and its events
type ScriptOutcome = { state: 'loaded' | 'failed'; url: string };

const scriptOutcomes: WeakMap<HTMLScriptElement, ScriptOutcome> = new WeakMap();

// the url a script element in the document had before its `src` was first changed: the
// element was prepared with it when inserted, and its `load`/`error` are about that url
const preparedScriptUrls: WeakMap<HTMLScriptElement, string> = new WeakMap();

function recordPreparedScriptUrls(mutations: Array<MutationRecord>): void
{
	mutations.forEach((mutation: MutationRecord) => {
		const script = mutation.target;
		if (
			script instanceof HTMLScriptElement
			&& Type.isStringFilled(mutation.oldValue)
			&& !preparedScriptUrls.has(script)
		)
		{
			preparedScriptUrls.set(script, toAbsoluteUrl(mutation.oldValue));
		}
	});
}

function toAbsoluteUrl(url: string): string
{
	try
	{
		return new URL(url, document.baseURI).toString();
	}
	catch
	{
		return url;
	}
}

function getPreparedScriptUrl(script: HTMLScriptElement): string
{
	return preparedScriptUrls.get(script) ?? script.src;
}

function recordScriptOutcome(event: Event): void
{
	if (event.isTrusted && event.target instanceof HTMLScriptElement)
	{
		scriptOutcomes.set(event.target, {
			state: event.type === 'load' ? 'loaded' : 'failed',
			url: getPreparedScriptUrl(event.target),
		});
	}
}

if (typeof document !== 'undefined')
{
	document.addEventListener('load', recordScriptOutcome, true);
	document.addEventListener('error', recordScriptOutcome, true);

	// the mutation of `src` reaches the observer at the microtask checkpoint that follows it,
	// before the `load`/`error` of the element, which are dispatched in a task of their own
	new MutationObserver(recordPreparedScriptUrls).observe(document, {
		subtree: true,
		attributeFilter: ['src'],
		attributeOldValue: true,
	});
}

function loadOnce(url: string, load: (assetUrl: string) => Promise<void>): Promise<void>
{
	const pending = inFlightAssets.get(url);
	if (!Type.isUndefined(pending))
	{
		return pending;
	}

	const promise = load(url).finally(() => inFlightAssets.delete(url));
	inFlightAssets.set(url, promise);

	return promise;
}

/**
 * Resolves an asset url and enforces the same-origin invariant: the library
 * loads resources by url only and never from a foreign origin. A cross-origin
 * or unparsable url is dropped with a console error, the request is not broken.
 *
 * The invariant checks the url delivered in the response. A same-origin url
 * answered with an HTTP redirect to an external address is still followed by
 * the browser: a tag load (`<script src>`/`<link href>`) gives no way to
 * intercept the final url, exactly as the legacy `BX.load` behaves. An open
 * redirect on the own origin is a server-side vulnerability, not a client one.
 */
function resolveAssetUrl(url: unknown): string | null
{
	if (!Type.isStringFilled(url))
	{
		return null;
	}

	if (!isSameOrigin(url))
	{
		console.error(`main.core HttpClient: a cross-origin asset is skipped: ${maskUrl(url)}`);

		return null;
	}

	return new URL(url, window.location.href).toString();
}

function collectAssetUrls(urls: unknown): string[]
{
	if (!Type.isArray(urls))
	{
		return [];
	}

	const result: Set<string> = new Set();
	urls.forEach((url) => {
		const resolved = resolveAssetUrl(url);
		if (!Type.isNull(resolved))
		{
			result.add(resolved);
		}
	});

	return [...result];
}

function findAssetElement(
	selector: string,
	urlProperty: 'href' | 'src',
	url: string,
	isUsable: (element: Element) => boolean = () => true,
): HTMLLinkElement | HTMLScriptElement | null
{
	const found = [...document.querySelectorAll(selector)].find((element) => {
		return (element as HTMLLinkElement & HTMLScriptElement)[urlProperty] === url && isUsable(element);
	});

	return (found as HTMLLinkElement | HTMLScriptElement | undefined) ?? null;
}

const legacyRegistryGetters = { css: 'getCSSList', js: 'getJSList' } as const;
const legacyRegistrySetters = { css: 'setCSSList', js: 'setJSList' } as const;

/**
 * Checks the legacy loader registries (`BX.getJSList`/`BX.getCSSList`): a file
 * listed there is a part of an already executed page bundle even when it has
 * no own tag in the document, so it must never be fetched and executed again.
 * The lists are read through the global on purpose: the check follows whatever
 * `BX.getJSList`/`BX.getCSSList` currently are and is a no-op without them.
 */
function isInLegacyRegistry(url: string, assetType: AssetType): boolean
{
	const bx = (window as { BX?: Record<string, unknown> }).BX;
	const getList = bx?.[legacyRegistryGetters[assetType]];
	if (!Type.isFunction(getList))
	{
		return false;
	}

	const list = (getList as () => unknown).call(bx);
	if (!Type.isArray(list))
	{
		return false;
	}

	const normalized = normalizeUrl(url);
	const normalizedMin = normalizeMinUrl(normalized);

	return list.includes(normalized) || (normalized !== normalizedMin && list.includes(normalizedMin));
}

/**
 * Records a settled load both here and in the legacy loader registry (in the
 * same form the legacy loader records its own loads): a parallel `BX.load` of
 * the same file must see it as loaded instead of fetching and executing it again.
 */
function registerLoadedAsset(url: string, assetType: AssetType): void
{
	loadedAssets.add(url);

	const bx = (window as { BX?: Record<string, unknown> }).BX;
	const setList = bx?.[legacyRegistrySetters[assetType]];
	if (Type.isFunction(setList))
	{
		(setList as (files: string[]) => void).call(bx, [normalizeMinUrl(normalizeUrl(url))]);
	}
}

function assetLoadingFailure(url: string, assetType: AssetType): AssetLoadError
{
	return new AssetLoadError({ url, assetType });
}

// the time limit of one asset load, the same 7 seconds the legacy `BX.load`
// arms as its `errorTimeout`: a load that neither succeeds nor fails within
// the limit must not keep the action promise pending forever
const assetLoadTimeout = 7000;

/**
 * Waits for the settlement of an asset element over its `load`/`error` events
 * and the shared time limit (see `assetLoadTimeout`). An own element
 * (`removeOnFailure`) is removed from the document on a failure; a foreign one
 * is left as is. Every confirmed load is recorded in the loader registries.
 */
function watchAssetElement(
	element: HTMLLinkElement | HTMLScriptElement,
	url: string,
	assetType: AssetType,
	removeOnFailure: boolean,
): Promise<void>
{
	return new Promise((resolve, reject) => {
		let cleanup = (): void => {};

		const succeed = (): void => {
			cleanup();
			registerLoadedAsset(url, assetType);
			resolve();
		};

		const fail = (): void => {
			cleanup();
			if (removeOnFailure)
			{
				element.remove();
			}

			reject(assetLoadingFailure(url, assetType));
		};

		const timer = window.setTimeout(fail, assetLoadTimeout);
		cleanup = () => {
			window.clearTimeout(timer);
			element.removeEventListener('load', succeed);
			element.removeEventListener('error', fail);
		};

		element.addEventListener('load', succeed);
		element.addEventListener('error', fail);
	});
}

/**
 * Appends an asset element to the document head and waits for its settlement.
 * A failed or stalled load removes the element from the document and rejects
 * with `AssetLoadError`; a loaded element stays.
 */
function awaitAssetElement(
	element: HTMLLinkElement | HTMLScriptElement,
	url: string,
	assetType: AssetType,
): Promise<void>
{
	const settlement = watchAssetElement(element, url, assetType, true);
	document.head.append(element);

	return settlement;
}

/**
 * Coordinates with an asset element created by someone else — a parallel legacy
 * `BX.load`, a tag inserted by third-party code: an element that merely exists
 * is not trusted to be settled. A stylesheet with an applied `sheet` and a script
 * whose `load` has already fired (see `scriptOutcomes`) are complete; anything
 * else is awaited over its own events and the shared time limit. A foreign script
 * that settled before this module was evaluated has no recorded outcome and is
 * awaited as well. A foreign element is never removed, even on a failure.
 *
 * The `sheet` check accepts a foreign stylesheet whose load actually failed: a
 * `link` that ended with an error still exposes a non-null `sheet` with zero
 * rules, and an empty but successfully loaded file is indistinguishable from it
 * (same `sheet`, same empty `cssRules`, same entry in `document.styleSheets`) —
 * the browser exposes no outcome of a load whose events we already missed. The
 * false accept is preferred over the alternative: rule counting would turn every
 * valid empty stylesheet into a 7s wait and an `AssetLoadError`. A failed foreign
 * stylesheet is therefore recorded as loaded until the page is reloaded, matching
 * how legacy `BX.load` treats an already present tag.
 */
function awaitForeignAssetElement(
	element: HTMLLinkElement | HTMLScriptElement,
	url: string,
	assetType: AssetType,
): Promise<void>
{
	const isComplete = assetType === 'css'
		? (element as HTMLLinkElement).sheet !== null
		: scriptOutcomes.get(element as HTMLScriptElement)?.state === 'loaded';

	if (isComplete)
	{
		registerLoadedAsset(url, assetType);

		return Promise.resolve();
	}

	return watchAssetElement(element, url, assetType, false);
}

// a script element never loads again: a tag whose load has failed, or whose `src` was
// changed after it was prepared, is skipped and the url is loaded anew with an own element
function isUsableScriptElement(element: Element): boolean
{
	const script = element as HTMLScriptElement;
	if (getPreparedScriptUrl(script) !== script.src)
	{
		return false;
	}

	const outcome = scriptOutcomes.get(script);

	return Type.isUndefined(outcome) || outcome.state === 'loaded';
}

function loadStyle(url: string): Promise<void>
{
	if (loadedAssets.has(url) || isInLegacyRegistry(url, 'css'))
	{
		return Promise.resolve();
	}

	const existing = findAssetElement('link[rel="stylesheet"]', 'href', url);
	if (existing !== null)
	{
		return awaitForeignAssetElement(existing, url, 'css');
	}

	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = url;

	return awaitAssetElement(link, url, 'css');
}

function loadScript(url: string): Promise<void>
{
	if (loadedAssets.has(url) || isInLegacyRegistry(url, 'js'))
	{
		return Promise.resolve();
	}

	const existing = findAssetElement('script[src]', 'src', url, isUsableScriptElement);
	if (existing !== null)
	{
		return awaitForeignAssetElement(existing, url, 'js');
	}

	const script = document.createElement('script');
	script.src = url;
	script.async = false;

	return awaitAssetElement(script, url, 'js');
}

type SettingsStringOperation = { insert: HTMLScriptElement }
	| { loadedAssets: LoadedAssets }
	| { registrations: Record<string, string> }
	| { messages: Record<string, unknown> };

/**
 * Rebuilds a `<script type="extension/settings">` element from scratch: only
 * the settings type and the `data-*` attributes survive (`data-extension` is
 * the extension system contract, event-handler and url attributes never make
 * it into the document). A script element built by hand never executes:
 * "extension/settings" is not a scripting type.
 */
function rebuildSettingsScript(source: HTMLScriptElement): HTMLScriptElement
{
	const script = document.createElement('script');
	script.type = settingsScriptType;
	script.textContent = source.textContent;
	[...source.attributes].forEach((attribute) => {
		if (attribute.name.startsWith('data-'))
		{
			script.setAttribute(attribute.name, attribute.value);
		}
	});

	return script;
}

/**
 * Reads a `<script type="assets/loaded">` element as data, the files `Asset::showFilesList()` marks
 * as loaded: one that is not a JSON object rejects the whole string.
 */
function toLoadedAssetsOperation(node: HTMLScriptElement): SettingsStringOperation | null
{
	if ([...node.childNodes].some((child) => child.nodeType !== Node.TEXT_NODE))
	{
		return null;
	}

	const lists = parseLoadedAssets(node.textContent ?? '');

	return lists === null ? null : { loadedAssets: lists };
}

/**
 * Reads a `<script type="extension/messages">` element as data: one that is
 * not a JSON object rejects the whole string.
 */
function toMessagesOperation(node: HTMLScriptElement): SettingsStringOperation | null
{
	if ([...node.childNodes].some((child) => child.nodeType !== Node.TEXT_NODE))
	{
		return null;
	}

	const messages = parseMessagesBlock(node.textContent ?? '');

	return messages === null ? null : { messages };
}

/**
 * Maps one top-level node of a settings string: `undefined` skips
 * whitespace-only text, `null` rejects the whole string.
 */
function toSettingsOperation(node: ChildNode): SettingsStringOperation | null | undefined
{
	if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() === '')
	{
		return undefined;
	}

	if (!(node instanceof HTMLScriptElement))
	{
		return null;
	}

	if (node.getAttribute('type') === settingsScriptType)
	{
		if ([...node.childNodes].some((child) => child.nodeType !== Node.TEXT_NODE))
		{
			return null;
		}

		return { insert: rebuildSettingsScript(node) };
	}

	if (node.getAttribute('type') === REGISTERED_EXTENSIONS_TYPE)
	{
		if ([...node.childNodes].some((child) => child.nodeType !== Node.TEXT_NODE))
		{
			return null;
		}

		return { registrations: parseRegisteredExtensions(node.textContent ?? '') };
	}

	if (node.getAttribute('type') === MESSAGES_BLOCK_TYPE)
	{
		return toMessagesOperation(node);
	}

	if (node.getAttribute('type') === LOADED_ASSETS_TYPE)
	{
		return toLoadedAssetsOperation(node);
	}

	return null;
}

/**
 * Strictly parses one settings string inside a detached template (fragment
 * parsing, nothing can execute). The only top-level nodes accepted are
 * whitespace-only text and `<script type="extension/settings">`,
 * `<script type="extension/registered">`, `<script type="extension/messages">` and
 * `<script type="assets/loaded">` elements with text-only content. Any other node,
 * a plain `<script>` among them, rejects the string as a whole and nothing from it is applied.
 */
function parseSettingsString(item: string): SettingsStringOperation[] | null
{
	const template = document.createElement('template');
	template.innerHTML = item;

	const operations: SettingsStringOperation[] = [];
	for (const node of template.content.childNodes)
	{
		const operation = toSettingsOperation(node);
		if (operation === undefined)
		{
			continue;
		}

		if (operation === null)
		{
			return null;
		}

		operations.push(operation);
	}

	return operations;
}

type SettingsStringState = 'inserted' | 'applied';

type PendingSettingsString = {
	item: string;
	loadedAssets: LoadedAssets[];
	registrations: Array<Record<string, string>>;
};

// settings strings already handled, keyed by the exact string value: repeated action
// responses deliver the same strings again and must not duplicate the inert settings
// scripts or apply the loaded files again. `inserted` means the settings scripts are in
// the document, but the loaded files have not been marked (the loads of the same response
// failed) — such a string is retried with the next response without a second insert;
// `applied` means every operation has run and the string is skipped silently.
// Rejected (invalid) strings are never registered and are reported on every appearance.
const settingsStringStates: Map<string, SettingsStringState> = new Map();

/**
 * Parses the settings strings of an action response and applies their inert
 * part: `<script type="extension/settings">` elements go into the document
 * head at once (a data container for the extension system), the phrases of
 * `<script type="extension/messages">` blocks are set at once too, while the
 * lists of `<script type="assets/loaded">` blocks and the
 * `<script type="extension/registered">` marks of loaded extensions are only
 * collected and returned to be replayed after the asset loads. Any other inline string
 * is dropped as a whole: the library never executes code delivered in a
 * response body.
 */
function insertSettingsStrings(strings: unknown): PendingSettingsString[]
{
	if (!Type.isArray(strings))
	{
		return [];
	}

	const pending: PendingSettingsString[] = [];
	const unique = new Set(strings.filter((item): item is string => Type.isStringFilled(item)));
	unique.forEach((item) => {
		if (settingsStringStates.get(item) === 'applied')
		{
			return;
		}

		const operations = parseSettingsString(item);
		if (operations === null)
		{
			console.error('main.core HttpClient: an inline script asset is skipped, response code is never executed.');

			return;
		}

		if (!settingsStringStates.has(item))
		{
			operations.forEach((operation) => {
				if ('insert' in operation)
				{
					document.head.append(operation.insert);
				}

				if ('messages' in operation)
				{
					applyMessages(operation.messages);
				}
			});
			settingsStringStates.set(item, 'inserted');
		}

		pending.push({
			item,
			loadedAssets: operations
				.filter((operation): operation is { loadedAssets: LoadedAssets } => 'loadedAssets' in operation)
				.map((operation) => operation.loadedAssets),
			registrations: operations
				.filter((operation): operation is { registrations: Record<string, string> } => 'registrations' in operation)
				.map((operation) => operation.registrations),
		});
	});

	return pending;
}

/**
 * Applies the collected lists of loaded files and extension registrations once their
 * files are actually loaded and marks the strings as fully applied: an extension
 * registered earlier would let `loadExtension` resolve before its code ran. A string applied by a parallel call
 * in the meantime is skipped, exactly as a repeated string of a new response.
 */
function applySettingsRegistryCalls(pending: PendingSettingsString[]): void
{
	pending.forEach(({ item, loadedAssets: loadedLists, registrations }) => {
		if (settingsStringStates.get(item) === 'applied')
		{
			return;
		}

		// the lists go to the active registries as parsed data, no code from the response runs
		loadedLists.forEach((lists) => applyLoadedAssets(lists));
		registrations.forEach((namespaces) => registerInActiveRuntime(namespaces));
		settingsStringStates.set(item, 'applied');
	});
}

/**
 * Loads the assets delivered with an action response: styles first, then
 * scripts (in the listed order). Settings strings are parsed upfront and their
 * inert settings scripts are inserted at once, but the lists of loaded files they
 * carry are applied only after both asset waves have loaded — a parallel
 * legacy `BX.load` must never treat a still-loading (or failed) file as ready.
 * A failed asset rejects the whole action call and skips the lists;
 * already applied assets are not rolled back.
 *
 * The loads are coordinated with the legacy loader in both directions: the
 * registries (`BX.getJSList`/`BX.getCSSList`) are consulted before fetching,
 * so a file of an already executed page bundle is never executed again; every
 * own settled load is registered back for the legacy loader to see; and a tag
 * created by someone else is awaited for its own settlement instead of being
 * trusted as loaded just because it exists.
 */
export async function processAssets(assets: AjaxAssets | null | undefined): Promise<void>
{
	if (!Type.isPlainObject(assets))
	{
		return;
	}

	const pendingSettings = insertSettingsStrings(assets.string);
	await Promise.all(collectAssetUrls(assets.css).map((url) => loadOnce(url, loadStyle)));
	await Promise.all(collectAssetUrls(assets.js).map((url) => loadOnce(url, loadScript)));
	applySettingsRegistryCalls(pendingSettings);
}

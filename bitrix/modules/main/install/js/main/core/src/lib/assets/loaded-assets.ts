/**
 * The server marks the files it has put on a page or into a fragment as loaded with an inert
 * `<script type="assets/loaded">{"js": [...], "css": [...]}</script>` block instead of the inline
 * `BX.setJSList([...])` and `BX.setCSSList([...])` calls. This module is the one place that knows the format.
 *
 * It imports nothing and keeps no state: `core_ajax.js` bundles it too, and a copy per bundle must behave
 * like the one of the core.
 */
export const LOADED_ASSETS_TYPE = 'assets/loaded';

/**
 * The key of the lists `processHTML` attaches to its `SCRIPT` array. `Symbol.for` gives every bundle that carries
 * this module the same key, so `BX.ajax.processScripts` of `core_ajax.js` finds the mark of the core.
 */
export const LOADED_ASSETS_KEY: symbol = Symbol.for('BX.processHTML.loadedAssets');

export type LoadedAssets = {
	readonly js: ReadonlyArray<string>,
	readonly css: ReadonlyArray<string>,
};

function readList(value: unknown): Array<string>
{
	return Array.isArray(value) ? value.filter((item: unknown) => typeof item === 'string') : [];
}

/**
 * Reads the body of one block, `null` when the body is not a JSON object. A missing or malformed list is empty,
 * and an item that is not a string is dropped.
 *
 * `null` rather than empty lists lets a reader tell a block whose text the parser is still appending
 * from an empty one: a proper prefix of a JSON object is never a JSON object itself.
 */
export function parseLoadedAssets(body: string): LoadedAssets | null
{
	let lists: unknown = null;
	try
	{
		lists = JSON.parse(body);
	}
	catch
	{
		return null;
	}

	if (lists === null || typeof lists !== 'object' || Array.isArray(lists))
	{
		return null;
	}

	return {
		js: readList((lists as Record<string, unknown>).js),
		css: readList((lists as Record<string, unknown>).css),
	};
}

/**
 * Marks the files as loaded through the active `BX.setJSList` and `BX.setCSSList`, as the inline calls did:
 * after a minimal->full upgrade the files land in the lists `BX.load` reads now, not in the ones of the bundle
 * that parsed them.
 */
export function applyLoadedAssets(lists: LoadedAssets): void
{
	const bx = (window as any).BX;
	if (lists.js.length > 0 && typeof bx?.setJSList === 'function')
	{
		bx.setJSList([...lists.js]);
	}

	if (lists.css.length > 0 && typeof bx?.setCSSList === 'function')
	{
		bx.setCSSList([...lists.css]);
	}
}

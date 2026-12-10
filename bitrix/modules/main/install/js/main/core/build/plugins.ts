import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Rollup plugins of the kernel bundles: `core.js` and `main.core.minimal`.
 */

/**
 * Skips the whole bundle when the kernel is already on the page.
 *
 * This is the only text the build adds to the bundle on its own (the source patches below add none,
 * each changes one fragment of a file in the graph); everything else comes from the module graph.
 * It cannot come from there: a module has no top-level `return`, and throwing from the first module
 * would print an error on every page that loads the kernel twice. So the check becomes the first
 * statement of the IIFE chef wraps the bundle in, and returning from it skips the polyfill along
 * with the kernel, since both live inside that function.
 *
 * The text is not type-checked or linted; keep it as small as it is.
 */
export function reloadGuard(): { name: string, intro: () => string }
{
	return {
		name: 'main-core-reload-guard',
		intro: () => "if (typeof window.BX === 'function')\n{\n\treturn;\n}",
	};
}

type PluginContext = { error: (message: string) => never };

type SourcePatchPlugin = {
	name: string,
	buildStart: () => void,
	load: (this: PluginContext, id: string) => string | null,
	buildEnd: (this: PluginContext, error?: Error) => void,
};

/**
 * Changes one fragment of a file another extension owns, as the bundle reads it. The file itself
 * stays as it is.
 *
 * The file is patched in the `load` hook: by the time `transform` hooks of this config run, babel
 * has already reprinted it - or refused to parse it - and the fragment would have to be matched in
 * whatever shape babel gives it. The build fails when the fragment is not in the file exactly once
 * or the file never went through the plugin, so an updated file cannot slip into the bundle
 * unpatched.
 */
function sourcePatch(name: string, relativePath: string, search: string, replace: string): SourcePatchPlugin
{
	const file = path.resolve(__dirname, relativePath);
	let patched = false;

	return {
		name,
		buildStart: () => {
			patched = false;
		},
		load(id: string)
		{
			if (id !== file)
			{
				return null;
			}

			const code = fs.readFileSync(file, 'utf8');
			if (code.split(search).length !== 2)
			{
				this.error(`${file}: expected exactly one \`${search}\` to replace`);
			}

			patched = true;

			return code.replace(search, replace);
		},
		buildEnd(error?: Error)
		{
			if (!error && !patched)
			{
				this.error(`${file} is not in the bundle: it was left unpatched`);
			}
		},
	};
}

/**
 * Makes the regenerator runtime of `polyfill.core` take the global object from `window`.
 *
 * The runtime finds the global as `(function() { return this })() || Function("return this")()`.
 * `polyfill.core` itself is a sloppy-mode script, where the first half answers. The kernel bundle
 * is strict, so it falls through to `Function()`, which a CSP without `unsafe-eval` refuses: the
 * kernel stops while booting. The bundle gets `window` first and keeps the old expression as the
 * fallback for a page without one.
 */
export function regeneratorGlobal(): SourcePatchPlugin
{
	const expression = '(function() { return this })() || Function("return this")()';

	return sourcePatch(
		'main-core-regenerator-global',
		'../../polyfill/core/lib/babel-regenerator-runtime.js',
		expression,
		`typeof window === "undefined" ? ${expression} : window`,
	);
}

/**
 * Drops the one Flow annotation of `main.parambag`, whose source the kernel bundle exports as
 * `BX.ParamBag`.
 *
 * `parambag.js` is Flow-typed JS, and a TypeScript extension is built without the Flow preset, so
 * babel fails on `key: string`. The preset cannot be added from here: it belongs to chef and does
 * not resolve from the repository.
 */
export function paramBagFlowStrip(): SourcePatchPlugin
{
	return sourcePatch(
		'main-core-parambag-flow-strip',
		'../../parambag/src/parambag.js',
		'getParam(key: string, ',
		'getParam(key, ',
	);
}

/**
 * Resolves `'main.core'` to the kernel's own source instead of the external global.
 *
 * `lazyload` imports `Type` from `'main.core'`. Inside the kernel bundle chef would make that an
 * external bound to the `BX` the bundle started with - the object `src/internal/bx` replaces -
 * and `Type` would be `undefined` there. Resolving the name to `target`, a kernel module that
 * re-exports what the neighbours import, keeps one copy of the kernel in the bundle. The target
 * cannot be the entry point: `src/core.ts` imports `lazyload`, and the import would close a cycle
 * on it. Only the resolution changes; no text is added to the bundle.
 */
export function selfImport(target: string): { name: string, resolveId: (id: string) => string | null }
{
	const resolved = path.resolve(__dirname, '..', target);

	return {
		name: 'main-core-self-import',
		resolveId: (id: string) => (id === 'main.core' ? resolved : null),
	};
}

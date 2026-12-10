/**
 * Builds `core_promise.js` from the same source `core.js` takes `BX.Promise` from.
 *
 * The file keeps its path: `jscore.php` registers it, `skip_core` extensions load it on pages
 * without the kernel, and the mobile app concatenates it. There is no `config.php` - the package
 * exists only to produce that file, the extension behind it is declared in `jscore.php`.
 */
export default {
	input: '../src/legacy/promise/promise.ts',
	output: '../core_promise.js',
	namespace: 'BX',
	adjustConfigPhp: false,
	browserslist: true,
	sourceMaps: false,
};

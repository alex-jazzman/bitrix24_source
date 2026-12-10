/**
 * Builds `core_ajax.js` from the same modules `core.js` takes `BX.ajax` and `BX.userOptions` from.
 *
 * The file keeps its path: `jscore.php` registers it as the `ajax` extension, `bitrix24` proxy cuts
 * its tag out of proxied pages, and the mobile app concatenates it after `core.js`. There is no
 * `config.php` - the package exists only to produce that file, the extension behind it is declared
 * in `jscore.php`.
 */
export default {
	input: '../src/legacy/ajax/standalone.ts',
	output: '../core_ajax.js',
	namespace: 'BX',
	adjustConfigPhp: false,
	browserslist: true,
	sourceMaps: false,
};

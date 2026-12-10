/**
 * @module note/kb/url-guard
 */
jn.define('note/kb/url-guard', (require, exports, module) => {
	const { isEntryPath, isPortalUrl, toViewerFileName } = require('note/kb/url-guard/src/url-guard');

	module.exports = { isEntryPath, isPortalUrl, toViewerFileName };
});

/**
 * @module note/kb
 */
jn.define('note/kb', (require, exports, module) => {
	const { NoteKbOpener } = require('note/kb/src/opener');
	const { isPortalUrl } = require('note/kb/url-guard');

	module.exports = { NoteKbOpener, isPortalUrl };
});

/**
 * @module note/kb/src/opener
 */
jn.define('note/kb/src/opener', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');
	const { Type } = require('type');
	const { Uri } = require('utils/uri');
	const { withCurrentDomain } = require('utils/url');
	const { THEME_QUERY_PARAM, toKnownTheme } = require('note/kb/src/const');
	const { isTreeEntry } = require('note/kb/src/entry-title');
	const { NoteKbScreen } = require('note/kb/src/screen');

	// The mobile entry of the knowledge base reads the starting page from `entryPath`. An address of
	// any other shape leaves the router of the page without its base, and the navigation then stands
	// still without a word.
	const ENTRY_URL = '/mobile/note/';

	/**
	 * The theme reaches the first frame instead of the load of the page: told later, it shows the
	 * reader a flash of the light one on the way in. An unknown value is not told at all.
	 *
	 * @param {string} url
	 * @return {string}
	 */
	function withAppTheme(url)
	{
		const theme = toKnownTheme(AppTheme.id);
		if (theme === '')
		{
			return url;
		}

		try
		{
			// The address already carries `entryPath`, so the theme is set on the parsed address rather
			// than glued to the end of a string.
			return new Uri(url).setQueryParam(THEME_QUERY_PARAM, theme).toString();
		}
		catch
		{
			// The theme only decides the palette the page starts in: an address the parser chokes on
			// still opens, just without the hint.
			return url;
		}
	}

	/**
	 * @param {string} entryPath path inside the knowledge base, relative to /note
	 * @return {string}
	 */
	function buildPageUrl(entryPath)
	{
		const address = Type.isStringFilled(entryPath)
			? `${ENTRY_URL}?entryPath=${encodeURIComponent(entryPath)}`
			: ENTRY_URL;

		return withAppTheme(withCurrentDomain(address));
	}

	class NoteKbOpener
	{
		/**
		 * @param {NoteKbOpenOptions} options
		 */
		static open({ layout, entryPath = '' })
		{
			layout.showComponent(new NoteKbScreen({
				layout,
				url: buildPageUrl(entryPath),
				title: isTreeEntry(entryPath) ? Loc.getMessage('NOTE_KB_TITLE') : '',
			}));
		}
	}

	module.exports = { NoteKbOpener };
});

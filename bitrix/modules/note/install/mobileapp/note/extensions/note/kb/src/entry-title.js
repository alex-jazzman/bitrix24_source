/**
 * @module note/kb/src/entry-title
 */
jn.define('note/kb/src/entry-title', (require, exports, module) => {
	const TREE_PATH = '/tree';

	/**
	 * Whether the shell opens on the tree screen, the only screen titled by the shell itself before the
	 * page answers: an article opened from a chat must not flash the title of the base on its way in.
	 * The root of the page leads to the tree on its own, so an empty path is the tree as well.
	 *
	 * @param {string} entryPath path inside the knowledge base, relative to /note
	 * @return {boolean}
	 */
	function isTreeEntry(entryPath)
	{
		if (typeof entryPath !== 'string')
		{
			return false;
		}

		const path = entryPath.split(/[?#]/, 1)[0];

		return path === ''
			|| path === '/'
			|| path === TREE_PATH
			|| path.startsWith(`${TREE_PATH}/`)
		;
	}

	module.exports = { isTreeEntry };
});

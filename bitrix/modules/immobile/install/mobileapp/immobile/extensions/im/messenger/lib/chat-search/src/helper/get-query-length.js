/**
 * @module im/messenger/lib/chat-search/src/helper/get-query-length
 */
jn.define('im/messenger/lib/chat-search/src/helper/get-query-length', (require, exports, module) => {
	/**
	 * The server measures the query with mb_strlen(), that is in code points: a pair of emoji is
	 * two characters there and four UTF-16 code units of `String.length` here. Every threshold
	 * compared with a server one is counted by this.
	 *
	 * @param {string} query
	 * @return {number}
	 */
	function getQueryLength(query)
	{
		return [...query].length;
	}

	module.exports = { getQueryLength };
});

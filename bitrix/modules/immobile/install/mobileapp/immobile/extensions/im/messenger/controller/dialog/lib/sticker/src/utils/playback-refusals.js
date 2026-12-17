/**
 * @module im/messenger/controller/dialog/lib/sticker/src/utils/playback-refusals
 */
jn.define('im/messenger/controller/dialog/lib/sticker/src/utils/playback-refusals', (require, exports, module) => {
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const logger = getLoggerWithContext('dialog--sticker', 'StickerPlaybackRefusals');

	/**
	 * @class StickerPlaybackRefusals
	 */
	class StickerPlaybackRefusals
	{
		/**
		 * Sticker addresses the native element refused to play. The registry belongs neither to a
		 * cell nor to the surface that owns it: cells are rebuilt on every render, and their owners
		 * are recreated while scrolling, so a refusal kept in either of them would be forgotten and
		 * the same unplayable file would be requested again. A file is one and the same for every
		 * surface, so a refusal seen in one of them is respected in the rest.
		 *
		 * @type {Set<string>}
		 */
		static #addresses = new Set();

		/**
		 * @param {string} uri
		 * @return {boolean}
		 */
		static has(uri)
		{
			return this.#addresses.has(uri);
		}

		/**
		 * @return {Array<string>}
		 */
		static list()
		{
			return [...this.#addresses];
		}

		/**
		 * @param {string} uri
		 * @return {boolean} whether the refusal is seen for the first time
		 */
		static add(uri)
		{
			if (this.#addresses.has(uri))
			{
				return false;
			}

			logger.warn('add: playback refused', uri);
			this.#addresses.add(uri);

			return true;
		}
	}

	module.exports = { StickerPlaybackRefusals };
});

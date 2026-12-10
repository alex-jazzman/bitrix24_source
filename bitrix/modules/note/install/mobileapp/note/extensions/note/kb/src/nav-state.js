/**
 * @module note/kb/src/nav-state
 */
jn.define('note/kb/src/nav-state', (require, exports, module) => {
	const { Type } = require('type');

	class NoteKbNavState
	{
		#hasLayer = false;
		#canGoBack = false;
		#pressCounter = 0;
		// Number of the press the page has not answered yet, zero when there is none.
		#pendingPressId = 0;

		/**
		 * Data of `note:navigation:state`, already checked by the bridge.
		 *
		 * @param {{ hasLayer: boolean, canGoBack: boolean, ackId: number | null }} state
		 */
		update({ hasLayer, canGoBack, ackId })
		{
			this.#hasLayer = hasLayer === true;
			this.#canGoBack = canGoBack === true;

			if (Type.isNumber(ackId) && ackId >= this.#pendingPressId)
			{
				this.#pendingPressId = 0;
			}
		}

		/**
		 * The page reloaded inside the web view: its own depth started over, and a `canGoBack` from
		 * the previous life of the page would spend a press stepping into nothing instead of closing
		 * the screen. The counter of presses stays as it is - it only has to keep growing.
		 */
		reset()
		{
			this.#hasLayer = false;
			this.#canGoBack = false;
			this.#pendingPressId = 0;
		}

		hasLayer()
		{
			return this.#hasLayer;
		}

		canGoBack()
		{
			return this.#canGoBack;
		}

		/**
		 * One press is one action: while the page has not answered the previous press, a repeat
		 * carries its number again instead of asking for a second step.
		 *
		 * @return {number}
		 */
		takePressId()
		{
			if (this.#pendingPressId === 0)
			{
				this.#pressCounter += 1;
				this.#pendingPressId = this.#pressCounter;
			}

			return this.#pendingPressId;
		}
	}

	module.exports = { NoteKbNavState };
});

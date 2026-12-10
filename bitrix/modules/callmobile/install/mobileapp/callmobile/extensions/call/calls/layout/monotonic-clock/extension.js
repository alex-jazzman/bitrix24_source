/**
 * @module call/calls/layout/monotonic-clock
 */
jn.define('call/calls/layout/monotonic-clock', (require, exports, module) => {
	let counter = 0;

	/**
	 * Pure, call-wide monotonic tick source. Values are strictly increasing integers
	 * starting from 1; 0 and null are reserved for "not observed". No dependency on
	 * Date/DOM so it can be unit-tested in isolation.
	 */
	class MonotonicClock
	{
		/**
		 * @return {number}
		 */
		static nextTick()
		{
			counter += 1;

			return counter;
		}

		static reset()
		{
			counter = 0;
		}
	}

	module.exports = { MonotonicClock };
});

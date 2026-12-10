/**
 * @module timeman/workday-intent/src/check-wait
 */
jn.define('timeman/workday-intent/src/check-wait', (require, exports, module) => {
	const { CHECK_TRIGGER } = require('timeman/workday-intent/src/check-record');

	// The n-th failure of a due check in a row waits for the n-th pause, and the last one goes on repeating.
	const FAILURE_PAUSES_MS = [
		0,
		5 * 1000,
		10 * 1000,
		20 * 1000,
		40 * 1000,
		60 * 1000,
		2 * 60 * 1000,
		4 * 60 * 1000,
		5 * 60 * 1000,
	];

	const HOLD_AFTER_FAILURE_MS = 10 * 60 * 1000;

	const WAIT_KIND = {
		// A check the box was due for failed: the navigation and the return wait for the pause.
		PAUSE: 'pause',
		// A check the box was not due for failed: the navigation waits ten minutes, the return does not wait.
		HOLD: 'hold',
	};

	/**
	 * The wait of the checks after a failure of the network. It runs no timer: the triggers ask it.
	 */
	class CheckWait
	{
		#failures = 0;
		#kind = null;
		#until = 0;

		/**
		 * The last failure sets the wait; a hold does not count to the pauses.
		 *
		 * @param {string} kind WAIT_KIND
		 * @param {number} now ms
		 */
		fail(kind, now)
		{
			let waitMs = HOLD_AFTER_FAILURE_MS;
			if (kind === WAIT_KIND.PAUSE)
			{
				this.#failures++;
				waitMs = FAILURE_PAUSES_MS[Math.min(this.#failures, FAILURE_PAUSES_MS.length) - 1];
			}

			this.#kind = kind;
			this.#until = now + waitMs;
		}

		/**
		 * A check without a failure of the network: the pauses start anew.
		 */
		reset()
		{
			this.#failures = 0;
			this.#kind = null;
			this.#until = 0;
		}

		/**
		 * The server of the box allowed the show: the wait is over, while the count of the failures in a row stays
		 * until the check ends, as a box that does not load is the next of them.
		 */
		end()
		{
			this.#kind = null;
			this.#until = 0;
		}

		/**
		 * @return {number} the end of the wait in ms, 0 without a wait
		 */
		get until()
		{
			return this.#until;
		}

		/**
		 * @param {string} trigger CHECK_TRIGGER
		 * @param {number} now ms
		 * @return {boolean}
		 */
		holds(trigger, now)
		{
			if (now >= this.#until)
			{
				return false;
			}

			if (trigger === CHECK_TRIGGER.NAVIGATION)
			{
				return true;
			}

			return trigger === CHECK_TRIGGER.FOREGROUND && this.#kind === WAIT_KIND.PAUSE;
		}
	}

	/**
	 * The kind of the wait when the server of the box does not answer. The record of the device is the one
	 * of the last answer: a record without the mark of the error code is of the version before it, and stands
	 * for an answer with an error code whoever it belongs to.
	 *
	 * @param {{
	 *     record: { timestampToOpenAt?: number, userId?: number|string, portal?: string, hasErrorCode?: boolean },
	 *     userId: number|string,
	 *     portal: string,
	 *     now: number,
	 *     isShowAllowed: boolean,
	 * }} silence the account is the user on the portal, now in ms
	 * @return {string} WAIT_KIND
	 */
	const resolveSilenceKind = ({ record, userId, portal, now, isShowAllowed }) => {
		if (!Number.isFinite(record?.timestampToOpenAt))
		{
			return WAIT_KIND.PAUSE;
		}

		if (typeof record.hasErrorCode !== 'boolean')
		{
			return WAIT_KIND.HOLD;
		}

		if (String(record.userId) !== String(userId) || record.portal !== portal)
		{
			return WAIT_KIND.PAUSE;
		}

		if (record.hasErrorCode || (now < record.timestampToOpenAt && !isShowAllowed))
		{
			return WAIT_KIND.HOLD;
		}

		return WAIT_KIND.PAUSE;
	};

	module.exports = {
		FAILURE_PAUSES_MS,
		HOLD_AFTER_FAILURE_MS,
		WAIT_KIND,
		CheckWait,
		resolveSilenceKind,
	};
});

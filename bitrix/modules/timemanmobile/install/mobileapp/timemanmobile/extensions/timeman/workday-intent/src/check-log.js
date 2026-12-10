/**
 * @module timeman/workday-intent/src/check-log
 */
jn.define('timeman/workday-intent/src/check-log', (require, exports, module) => {
	const { BackgroundUIManager } = require('background/ui-manager');
	const { requireLazy } = require('require-lazy');
	const {
		CHECK_EVENT,
		CHECK_TRIGGER,
		CLIENT_REASON,
		buildClientSkipData,
		buildServerSkipData,
		buildShownData,
		resolveNextCheckAt,
	} = require('timeman/workday-intent/src/check-record');

	// The manager opens after a debounce of three seconds, so an open not started within ten seconds is lost.
	const SLOT_OPEN_TIMEOUT_MS = 10 * 1000;

	// A check queued for the busy slot gives up its place this long after the request: the data of the box get old.
	const SLOT_QUEUE_TIMEOUT_MS = 60 * 1000;

	// A load of an extension the app does not have asks the portal, and a check comes with every return
	// of the app from the background, so a load that gave no journal is tried again after this pause.
	const DIAGNOSTIC_LOG_RETRY_DELAY_MS = 10 * 60 * 1000;

	const EMPTY_ERROR_CODES = new Set([undefined, null, '']);

	/**
	 * The checks of the workday-start box in the diagnostic log: a check ends in one record,
	 * the show or the skip with its reason.
	 */
	class CheckLog
	{
		static TRIGGER = CHECK_TRIGGER;

		#getTimerAt;
		#getWaitUntil;
		#diagnosticLogPromise = null;
		#diagnosticLogRetryAt = 0;

		/**
		 * @param {{ getTimerAt: function(): number, getWaitUntil: function(): number }} moments in ms:
		 *   the timer of the checks by time and the end of the wait after a failure, 0 without a wait
		 */
		constructor({ getTimerAt, getWaitUntil })
		{
			this.#getTimerAt = getTimerAt;
			this.#getWaitUntil = getWaitUntil;
		}

		/**
		 * @param {string} trigger CheckLog.TRIGGER
		 * @return {WorkdayIntentCheck} the state the steps of the check share
		 */
		startCheck(trigger)
		{
			return {
				trigger,
				isSettled: false,
				isOpenStarted: false,
				isQueued: false,
				isQueueGivenUp: false,
				queueWaitEndsAt: 0,
				slotTimer: null,
			};
		}

		recordRolloutUnknown(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.ROLLOUT_UNKNOWN);
		}

		recordNewCheckInDisabled(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.NEW_CHECK_IN_DISABLED);
		}

		/**
		 * @param {WorkdayIntentCheck} check
		 * @param {WorkdayIntentBoxData} boxData the answer that does not open the box
		 */
		recordServerSkip(check, boxData)
		{
			this.#writeRecord(check, CHECK_EVENT.SKIPPED, buildServerSkipData({
				trigger: check.trigger,
				boxData,
				nextCheckAt: this.#getNextCheckAt(),
			}));
		}

		/**
		 * Only the codes of the errors go to the journal: their texts may carry personal data.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {Array<{ code?: string|number }>} errors
		 */
		recordRequestFailed(check, errors)
		{
			const errorCodes = (Array.isArray(errors) ? errors : [])
				.map((error) => error?.code)
				.filter((code) => !EMPTY_ERROR_CODES.has(code))
			;

			this.#recordClientSkip(check, CLIENT_REASON.REQUEST_FAILED, { errorCodes });
		}

		/**
		 * The manager drops a call silently while another component holds its only slot, unless it puts the call
		 * in its queue: a queued check waits for the slot until SLOT_QUEUE_TIMEOUT_MS after the request, and then
		 * gives up its place. An older manager has no queue.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {Function} openCallback the callback given to the manager
		 * @param {function(): void} onSlotLost called before the record when the check ends without the open:
		 *   the open has not started in time, or the check gives up its place in the queue (isQueueGivenUp)
		 * @return {boolean} the check has got the slot or waits in the queue; without them the check has ended
		 *   with the busy slot
		 */
		watchSlot(check, openCallback, onSlotLost)
		{
			const hasSlot = check.isOpenStarted || this.#hasSlot(openCallback);
			const isQueued = !hasSlot && this.#isQueued(openCallback);
			if (!hasSlot && !isQueued)
			{
				this.#recordSlotBusy(check);

				return false;
			}

			if (isQueued)
			{
				const givesUpAt = Date.now() + SLOT_QUEUE_TIMEOUT_MS;
				// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
				check.isQueued = true;
				// The looks at the queue end the check by then at the latest: the slot got at the deadline is waited
				// for as long as after a request.
				// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
				check.queueWaitEndsAt = givesUpAt + SLOT_OPEN_TIMEOUT_MS;
				this.#watchQueue(check, openCallback, onSlotLost, givesUpAt);
			}
			else if (!check.isOpenStarted)
			{
				this.#watchOpen(check, onSlotLost);
			}

			return true;
		}

		/**
		 * A queued check whose looks at the queue have not come by its queueWaitEndsAt ends now as its last look would:
		 * still in the queue, it gives up its place with slotBusy; with the slot not opened by then, or with neither
		 * the slot nor the place, it ends with slotLost. A look of the check that comes late finds neither its slot nor
		 * its place, and the check has its record.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {Function} openCallback the callback given to the manager
		 * @param {function(): void} onSlotLost
		 */
		endQueueWait(check, openCallback, onSlotLost)
		{
			clearTimeout(check.slotTimer);
			if (this.#isQueued(openCallback))
			{
				this.#giveUpPlace(check, onSlotLost);

				return;
			}

			onSlotLost();
			this.#recordClientSkip(check, CLIENT_REASON.SLOT_LOST);
		}

		/**
		 * A return within the wait of a queued check looks at the queue anew for what is left of the wait: the timers
		 * of its looks may have been lost in the background. The timer is replaced, so a repeated return sets no second
		 * one; an old look that still comes (iOS) is an ordinary look, and the check keeps one record.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {Function} openCallback the callback given to the manager
		 * @param {function(): void} onSlotLost
		 */
		rewatchQueue(check, openCallback, onSlotLost)
		{
			clearTimeout(check.slotTimer);
			this.#watchQueue(check, openCallback, onSlotLost, check.queueWaitEndsAt - SLOT_OPEN_TIMEOUT_MS);
		}

		markOpenStarted(check)
		{
			// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
			check.isOpenStarted = true;
			clearTimeout(check.slotTimer);
		}

		recordAlreadyOpen(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.ALREADY_OPEN);
		}

		recordLayoutNotLoaded(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.LAYOUT_NOT_LOADED);
		}

		recordAppInBackground(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.APP_IN_BACKGROUND);
		}

		recordAlreadyShown(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.ALREADY_SHOWN);
		}

		// A window has already been shown in this session: a navigation does not ask for the slot of the box.
		recordShownInSession(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.SHOWN_IN_SESSION);
		}

		/**
		 * @param {WorkdayIntentCheck} check
		 * @param {{ variant: string }} family the family of the box shown
		 * @param {{ variant: string }} requestedFamily the family the verdict asked for
		 */
		recordShown(check, family, requestedFamily)
		{
			this.#writeRecord(check, CHECK_EVENT.SHOWN, buildShownData({
				variant: family.variant,
				isFallback: family !== requestedFamily,
				trigger: check.trigger,
			}));
		}

		/**
		 * The manager gives the slot from its queue silently, so the queue is looked at every SLOT_OPEN_TIMEOUT_MS:
		 * a check that has got the slot since waits for its open as long as after a request, a check that has neither
		 * the slot nor the place has lost the slot, and a check still in the queue at its deadline gives up its place.
		 *
		 * @param {WorkdayIntentCheck} check
		 * @param {Function} openCallback
		 * @param {function(): void} onSlotLost
		 * @param {number} givesUpAt in ms
		 */
		#watchQueue(check, openCallback, onSlotLost, givesUpAt)
		{
			const delay = Math.min(SLOT_OPEN_TIMEOUT_MS, Math.max(0, givesUpAt - Date.now()));
			// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
			check.slotTimer = setTimeout(() => {
				if (this.#hasSlot(openCallback))
				{
					const openWait = Math.min(SLOT_OPEN_TIMEOUT_MS, check.queueWaitEndsAt - Date.now());
					this.#watchOpen(check, onSlotLost, openWait);

					return;
				}

				if (!this.#isQueued(openCallback))
				{
					onSlotLost();
					this.#recordClientSkip(check, CLIENT_REASON.SLOT_LOST);

					return;
				}

				if (Date.now() < givesUpAt)
				{
					this.#watchQueue(check, openCallback, onSlotLost, givesUpAt);

					return;
				}

				this.#giveUpPlace(check, onSlotLost);
			}, delay);
		}

		#giveUpPlace(check, onSlotLost)
		{
			// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
			check.isQueueGivenUp = true;
			onSlotLost();
			this.#recordSlotBusy(check);
		}

		// A slot got from the queue is waited for no longer than queueWaitEndsAt: a look set anew by a return
		// past givesUpAt would wait past it.
		#watchOpen(check, onSlotLost, timeout = SLOT_OPEN_TIMEOUT_MS)
		{
			// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
			check.slotTimer = setTimeout(() => {
				onSlotLost();
				this.#recordClientSkip(check, CLIENT_REASON.SLOT_LOST);
			}, timeout);
		}

		#hasSlot(openCallback)
		{
			return BackgroundUIManager.currentComponent?.openCallback === openCallback;
		}

		#isQueued(openCallback)
		{
			return BackgroundUIManager.pendingComponent?.openCallback === openCallback;
		}

		#recordSlotBusy(check)
		{
			this.#recordClientSkip(check, CLIENT_REASON.SLOT_BUSY, {
				busyWith: BackgroundUIManager.currentComponent?.componentName ?? '',
			});
		}

		#recordClientSkip(check, reason, details)
		{
			this.#writeRecord(check, CHECK_EVENT.SKIPPED, buildClientSkipData({
				trigger: check.trigger,
				reason,
				nextCheckAt: this.#getNextCheckAt(),
				details,
			}));
		}

		/**
		 * A check ends in one record, and an outcome after it is not written: if the manager still starts
		 * the open after slotLost, the box opens as before, and the journal keeps slotLost. The record
		 * is not awaited, and its failure stays here.
		 */
		#writeRecord(check, name, data)
		{
			if (check.isSettled)
			{
				return;
			}

			// eslint-disable-next-line no-param-reassign -- the steps of a check share its state
			check.isSettled = true;
			void this.#getDiagnosticLog()
				.then((diagnosticLog) => diagnosticLog?.record(name, data))
				.catch(console.error)
			;
		}

		/**
		 * A soft dependency loaded once: an app without the diagnostic-log extension records nothing.
		 * A load that gives no journal is not kept, as it may fail for a while with the network or the server:
		 * the first check after the pause loads it again, and the checks within the pause record nothing.
		 *
		 * @return {Promise<?object>} DiagnosticLog, null without the extension
		 */
		#getDiagnosticLog()
		{
			if (!this.#diagnosticLogPromise && Date.now() < this.#diagnosticLogRetryAt)
			{
				return Promise.resolve(null);
			}

			this.#diagnosticLogPromise ??= requireLazy('diagnostic-log', false)
				.then((extension) => extension?.DiagnosticLog ?? null)
				.catch(() => null)
				.then((diagnosticLog) => {
					if (!diagnosticLog)
					{
						this.#diagnosticLogPromise = null;
						this.#diagnosticLogRetryAt = Date.now() + DIAGNOSTIC_LOG_RETRY_DELAY_MS;
					}

					return diagnosticLog;
				})
			;

			return this.#diagnosticLogPromise;
		}

		#getNextCheckAt()
		{
			return resolveNextCheckAt({
				timerAt: this.#getTimerAt(),
				waitUntil: this.#getWaitUntil(),
				now: Date.now(),
			});
		}
	}

	module.exports = { CheckLog };
});

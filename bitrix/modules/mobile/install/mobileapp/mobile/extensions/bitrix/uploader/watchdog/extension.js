/**
 * @module uploader/watchdog
 */
jn.define('uploader/watchdog', (require, exports, module) => {
	const UPLOAD_IDLE_TIMEOUT_MS = 90000;
	const TIMER_LATE_TOLERANCE_MS = 10000;

	/** @type {Readonly<{ NO_RESPONSE: UploadErrorCodeType }>} */
	const UploadErrorCode = Object.freeze({
		NO_RESPONSE: 'UPLOAD_NO_RESPONSE',
	});

	/**
	 * Fails chunk requests left without a response when no request of the upload agent
	 * has progressed or got a response for the idle timeout.
	 */
	class UploadIdleWatchdog
	{
		/**
		 * @param {UploadIdleWatchdogOptions} [options]
		 */
		constructor({
			timeoutMs = UPLOAD_IDLE_TIMEOUT_MS,
			lateToleranceMs = TIMER_LATE_TOLERANCE_MS,
			logger = console,
		} = {})
		{
			this.timeoutMs = timeoutMs;
			this.lateToleranceMs = lateToleranceMs;
			this.logger = logger;
			// An entry holds the onStall closure of its task only until the request is answered,
			// forgotten or stalled, so the watchdog never keeps a task longer than its request.
			/** @type {Map<UploadWatchRequestId, UploadWatchedRequest>} */
			this.requests = new Map();
			this.lastRequestId = 0;
			this.idleSince = 0;
			this.timerId = null;
			this.timerDueAt = 0;
		}

		/**
		 * @param {UploadIdleWatchdogWatchParams} params
		 * @returns {UploadWatchRequestId}
		 */
		watch({ taskId, start, end, total, onStall })
		{
			const now = Date.now();
			if (this.requests.size === 0)
			{
				this.idleSince = now;
			}

			this.lastRequestId += 1;
			this.requests.set(this.lastRequestId, {
				taskId,
				start: Number(start),
				end: Number(end),
				total: Number(total),
				onStall,
				sentAt: now,
				loaded: 0,
				lastProgressAt: now,
			});

			if (this.timerId === null)
			{
				this.arm();
			}

			return this.lastRequestId;
		}

		/**
		 * @param {UploadWatchRequestId|null|undefined} requestId
		 * @param {number} loaded bytes of the chunk given to the socket
		 */
		progress(requestId, loaded)
		{
			const request = this.requests.get(requestId);
			// A native string must not be compared as text, and a value that is not a number is no progress.
			const value = Number(loaded);
			if (!request || !Number.isFinite(value))
			{
				return;
			}

			if (value > request.loaded)
			{
				const now = Date.now();
				request.lastProgressAt = now;
				this.idleSince = now;
			}

			request.loaded = value;
		}

		/**
		 * @param {UploadWatchRequestId|null|undefined} requestId
		 */
		respond(requestId)
		{
			if (this.requests.has(requestId))
			{
				this.idleSince = Date.now();
				this.remove(requestId);
			}
		}

		/**
		 * Removes the request without counting it as activity.
		 *
		 * @param {UploadWatchRequestId|null|undefined} requestId
		 */
		forget(requestId)
		{
			if (this.requests.has(requestId))
			{
				this.remove(requestId);
			}
		}

		/**
		 * @returns {number}
		 */
		pendingCount()
		{
			return this.requests.size;
		}

		/**
		 * @private
		 * @param {UploadWatchRequestId} requestId
		 */
		remove(requestId)
		{
			this.requests.delete(requestId);
			if (this.requests.size === 0)
			{
				this.disarm();
			}
		}

		/**
		 * @private
		 * @returns {number}
		 */
		getDeadline()
		{
			let oldestSentAt = Infinity;
			this.requests.forEach((request) => {
				oldestSentAt = Math.min(oldestSentAt, request.sentAt);
			});

			return Math.max(this.idleSince, oldestSentAt) + this.timeoutMs;
		}

		/**
		 * @private
		 */
		arm()
		{
			this.disarm();
			if (this.requests.size === 0)
			{
				return;
			}

			const now = Date.now();
			const delay = Math.max(0, this.getDeadline() - now);
			this.timerDueAt = now + delay;
			this.timerId = setTimeout(() => this.onTimer(), delay);
		}

		/**
		 * @private
		 */
		disarm()
		{
			if (this.timerId !== null)
			{
				clearTimeout(this.timerId);
				this.timerId = null;
			}
		}

		/**
		 * @private
		 */
		onTimer()
		{
			this.timerId = null;
			const now = Date.now();
			if (now < this.getDeadline())
			{
				this.arm();

				return;
			}

			const lateMs = now - this.timerDueAt;
			if (lateMs > this.lateToleranceMs)
			{
				// JS was frozen in background: the silence of requests is not known, the countdown starts anew.
				this.logger.info('UploadIdleWatchdog: timer is late, rearmed', {
					pendingCount: this.requests.size,
					lateMs,
				});
				this.idleSince = now;
				this.arm();

				return;
			}

			const stalled = [];
			this.requests.forEach((request, requestId) => {
				if (now - request.sentAt >= this.timeoutMs)
				{
					stalled.push(request);
					this.requests.delete(requestId);
				}
			});

			stalled.forEach((request) => {
				const report = {
					taskId: request.taskId,
					range: `${request.start}-${request.end - 1}`,
					sent: request.start + request.loaded,
					total: request.total,
					agentIdleMs: now - this.idleSince,
					taskIdleMs: now - request.lastProgressAt,
					stalledCount: stalled.length,
				};
				this.logger.warn('UploadIdleWatchdog: no response', report);
				request.onStall(report);
			});

			if (this.timerId === null)
			{
				this.arm();
			}
		}
	}

	module.exports = {
		UploadIdleWatchdog,
		UPLOAD_IDLE_TIMEOUT_MS,
		TIMER_LATE_TOLERANCE_MS,
		UploadErrorCode,
	};
});

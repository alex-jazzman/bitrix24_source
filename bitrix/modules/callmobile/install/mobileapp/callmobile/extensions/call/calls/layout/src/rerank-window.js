/**
 * @module call/calls/layout/src/rerank-window
 */
jn.define('src/rerank-window', (require, exports, module) => {
	/**
	 * Single rerank-window coordinator (ALG-06). Collapses the four legacy recompute paths
	 * (talk / video / screen / state) into one deferred flush per batch. It owns only the
	 * timing: the sticky confirmed-speech flag (I5), the trailing/debounce window choice and
	 * the hard `maxWait` ceiling that defeats starvation. The flush itself — drain the delta,
	 * run the ranker, one `setState`, one subscription recompute — lives in `CallLayout` and is
	 * injected as `flush`, so this class stays pure and unit-testable with fake timers.
	 *
	 * Sticky speech (I5): once a trigger arrives with `hasConfirmedSpeech`, the batch keeps the
	 * short `speechTrailing` window until the flush clears it — a later video/screen trigger
	 * cannot push the window back onto the long `debounce`, so the speaker still surfaces fast.
	 */
	class RerankWindowCoordinator
	{
		#flush;
		#now;
		#setTimeout;
		#clearTimeout;
		#debounce;
		#speechTrailing;
		#maxWait;

		#timer = null;
		// Wall-clock time the current batch opened, or null while no batch is open. A null
		// sentinel (not 0) keeps the maxWait baseline correct even when `now` legitimately reads 0.
		#deferredSince = null;
		#batchHasSpeech = false;
		#destroyed = false;

		/**
		 * @param {object} deps
		 * @param {function(): void} deps.flush runs the batch (CallLayout.#flushRerank)
		 * @param {function(): number} deps.now wall clock used for the maxWait ceiling (Date.now)
		 * @param {function(function(): void, number): *} deps.setTimeout
		 * @param {function(*): void} deps.clearTimeout
		 * @param {number} deps.debounce standard trailing window when the batch has no speech
		 * @param {number} deps.speechTrailing short trailing window once speech is in the batch
		 * @param {number} deps.maxWait hard ceiling since the batch opened
		 */
		constructor({ flush, now, setTimeout, clearTimeout, debounce, speechTrailing, maxWait })
		{
			this.#flush = flush;
			this.#now = now;
			this.#setTimeout = setTimeout;
			this.#clearTimeout = clearTimeout;
			this.#debounce = debounce;
			this.#speechTrailing = speechTrailing;
			this.#maxWait = maxWait;
		}

		/**
		 * Registers a trigger. `hasConfirmedSpeech` makes the batch window sticky-short (I5);
		 * `flushNow` (mode change, G14) flushes immediately, bypassing the window.
		 * @param {{ hasConfirmedSpeech?: boolean, flushNow?: boolean }} [options]
		 */
		schedule({ hasConfirmedSpeech = false, flushNow = false } = {})
		{
			if (this.#destroyed)
			{
				return;
			}

			if (hasConfirmedSpeech)
			{
				this.#batchHasSpeech = true;
			}

			if (flushNow)
			{
				this.#runFlush();

				return;
			}

			const now = this.#now();
			if (this.#deferredSince === null)
			{
				this.#deferredSince = now;
			}

			this.#cancelTimer();

			if (now - this.#deferredSince >= this.#maxWait)
			{
				this.#runFlush();

				return;
			}

			const window = this.#batchHasSpeech ? this.#speechTrailing : this.#debounce;
			// Clamp the trailing window to the time left before the hard maxWait ceiling, so a trigger
			// arriving just under maxWait (e.g. at 699ms of a 700ms cap) cannot schedule a flush past it.
			// The maxWait branch above guarantees this remainder is strictly positive.
			const delay = Math.min(window, this.#maxWait - (now - this.#deferredSince));
			this.#timer = this.#setTimeout(() => {
				this.#timer = null;
				this.#runFlush();
			}, delay);
		}

		/**
		 * True while the current batch already carries confirmed speech (window is sticky-short).
		 * Exposed for assertions/instrumentation.
		 * @return {boolean}
		 */
		hasBatchSpeech()
		{
			return this.#batchHasSpeech;
		}

		/**
		 * Cancels any pending flush and blocks further scheduling. Idempotent; called from
		 * `CallLayout.destroy()`.
		 */
		destroy()
		{
			this.#destroyed = true;
			this.#cancelTimer();
		}

		#runFlush()
		{
			this.#cancelTimer();
			this.#deferredSince = null;
			this.#batchHasSpeech = false;
			this.#flush();
		}

		#cancelTimer()
		{
			if (this.#timer !== null)
			{
				this.#clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
	}

	module.exports = { RerankWindowCoordinator };
});

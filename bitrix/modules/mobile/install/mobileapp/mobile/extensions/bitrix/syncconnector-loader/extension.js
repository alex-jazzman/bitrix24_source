/**
 * @module syncconnector-loader
 */
jn.define('syncconnector-loader', (require, exports, module) => {
	const { requireLazy } = require('require-lazy');
	const { Type } = require('type');

	const SYNC_AVAILABILITY_CHANGED_EVENT = 'syncconnector:availabilityChanged';

	const createState = () => ({
		entry: null,
		attempted: false,
		runningAttempt: null,
		eventAttempt: null,
	});

	/**
	 * One attempt to load the entry of Sync per JS context: screens share it, an event retries it.
	 * The promises never reject; without the entry they resolve to undefined.
	 */
	class SyncEntryLoader
	{
		#load;
		#state = createState();

		/**
		 * @param {{ load: function(): Promise }} options
		 */
		constructor({ load })
		{
			this.#load = load;
		}

		/**
		 * @return {Promise}
		 */
		request()
		{
			const state = this.#state;
			if (state.entry)
			{
				return Promise.resolve(state.entry);
			}

			if (state.runningAttempt)
			{
				return state.runningAttempt;
			}

			if (state.attempted)
			{
				return Promise.resolve();
			}

			return this.#startAttempt();
		}

		/**
		 * Handlers of one dispatch of the event share one new attempt, even while another one is running.
		 * @return {Promise}
		 */
		requestOnEvent()
		{
			const state = this.#state;
			if (state.entry)
			{
				return Promise.resolve(state.entry);
			}

			if (!state.eventAttempt)
			{
				state.eventAttempt = this.#startAttempt();
				void Promise.resolve().then(() => {
					state.eventAttempt = null;
				});
			}

			return state.eventAttempt;
		}

		/**
		 * @return {boolean}
		 */
		isCallAvailable()
		{
			const { entry } = this.#state;
			if (!entry)
			{
				return false;
			}

			try
			{
				return entry.isAvailable() === true;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * The caller enters the call with the camera: the entry hands the flag over to the SDK as is.
		 * @param {number} userId
		 */
		startCall(userId)
		{
			const { entry } = this.#state;
			if (!entry)
			{
				return;
			}

			void new Promise((resolve) => {
				resolve(entry.startCall({ userId, video: true }));
			}).catch(() => {});
		}

		/**
		 * The entry of an older version has no such method: the answer is "no".
		 * @return {boolean}
		 */
		isChatCallAvailable()
		{
			const { entry } = this.#state;
			if (!entry)
			{
				return false;
			}

			try
			{
				return entry.isChatCallAvailable() === true;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * The entry of an older version has no such method: nothing happens.
		 * @param {number} chatId
		 */
		startChatCall(chatId)
		{
			const { entry } = this.#state;
			if (!entry)
			{
				return;
			}

			void new Promise((resolve) => {
				resolve(entry.startChatCall({ chatId, video: false }));
			}).catch(() => {});
		}

		/**
		 * Whether the outgoing calls of the app go through Sync only, as the entry answers at this moment.
		 * The entry of an older version has no such method: the answer is "no".
		 * @return {boolean}
		 */
		isSyncOnly()
		{
			const { entry } = this.#state;
			if (typeof entry?.isSyncOnly !== 'function')
			{
				return false;
			}

			try
			{
				return entry.isSyncOnly() === true;
			}
			catch
			{
				// an unexpected failure of syncconnector, which is updated separately from mobile
				return false;
			}
		}

		reset()
		{
			this.#state = createState();
		}

		#startAttempt()
		{
			const state = this.#state;
			const attempt = new Promise((resolve) => {
				resolve(this.#load());
			})
				.then((value) => {
					if (!state.entry && Type.isObject(value))
					{
						state.entry = value;
					}
				}, () => {})
				.then(() => {
					if (state.runningAttempt === attempt)
					{
						state.runningAttempt = null;
					}

					return state.entry ?? undefined;
				})
			;

			state.attempted = true;
			state.runningAttempt = attempt;

			return attempt;
		}
	}

	module.exports = {
		SyncEntryLoader,
		syncEntryLoader: new SyncEntryLoader({ load: () => requireLazy('syncconnector:entry', false) }),
		SYNC_AVAILABILITY_CHANGED_EVENT,
	};
});

/**
 * @module im/messenger/controller/dialog/lib/openline-menu/src/lines-loader
 */
jn.define('im/messenger/controller/dialog/lib/openline-menu/src/lines-loader', (require, exports, module) => {
	const { Type } = require('type');
	const { OpenLinesRest } = require('im/messenger/provider/rest');

	const OPENLINE_TRANSFER_LINES_WAIT_MS = 5000;

	/**
	 * @return {OpenlineActiveLinesResult}
	 */
	const createFailedResult = () => ({ status: 'failed', lines: [] });

	/**
	 * @desc The active lines of the transfer are requested once per chat while the menu is shown,
	 * so the selector does not wait for them on the tap. Only a failed request is repeated.
	 */
	class OpenlineTransferLinesLoader
	{
		#loadActiveLines;
		#setTimer;
		#clearTimer;

		/** @type {Promise<OpenlineActiveLinesResult>|null} */
		#request = null;

		/** @type {OpenlineActiveLinesResult|null} */
		#result = null;

		/**
		 * @param {OpenlineTransferLinesLoaderOptions} [options]
		 */
		constructor({
			loadActiveLines = () => OpenLinesRest.loadActiveLines(),
			setTimer = (callback, ms) => setTimeout(callback, ms),
			clearTimer = (timerId) => clearTimeout(timerId),
		} = {})
		{
			this.#loadActiveLines = loadActiveLines;
			this.#setTimer = setTimer;
			this.#clearTimer = clearTimer;
		}

		/**
		 * @return {void}
		 */
		prefetch()
		{
			const isKept = this.#result ? this.#result.status !== 'failed' : this.#request !== null;
			if (isKept)
			{
				return;
			}

			this.#result = null;
			const request = this.#startRequest().then((result) => {
				if (this.#request === request)
				{
					this.#result = result;
				}

				return result;
			});
			this.#request = request;
		}

		/**
		 * @desc The request is not cancelled by the limit: a late answer is kept for the next wait.
		 * @param {number} timeoutMs
		 * @return {Promise<OpenlineActiveLinesResult>}
		 */
		wait(timeoutMs)
		{
			this.prefetch();
			if (this.#result)
			{
				return Promise.resolve(this.#result);
			}

			const request = this.#request;

			return new Promise((resolve) => {
				const timerId = this.#setTimer(() => resolve(createFailedResult()), timeoutMs);
				void request.then((result) => {
					this.#clearTimer(timerId);
					resolve(result);
				});
			});
		}

		/**
		 * @return {Promise<OpenlineActiveLinesResult>}
		 */
		#startRequest()
		{
			try
			{
				return Promise.resolve(this.#loadActiveLines())
					.then((result) => this.#normalize(result))
					.catch(() => createFailedResult())
				;
			}
			catch
			{
				return Promise.resolve(createFailedResult());
			}
		}

		/**
		 * @param {OpenlineActiveLinesResult} result
		 * @return {OpenlineActiveLinesResult}
		 */
		#normalize(result)
		{
			if (!['loaded', 'denied', 'failed'].includes(result?.status))
			{
				return createFailedResult();
			}

			return {
				status: result.status,
				lines: Type.isArray(result.lines) ? result.lines : [],
			};
		}
	}

	module.exports = { OpenlineTransferLinesLoader, OPENLINE_TRANSFER_LINES_WAIT_MS };
});

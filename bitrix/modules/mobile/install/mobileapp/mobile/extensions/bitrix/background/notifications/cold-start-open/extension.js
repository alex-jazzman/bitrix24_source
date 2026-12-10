/**
 * @module background/notifications/cold-start-open
 */
jn.define('background/notifications/cold-start-open', (require, exports, module) => {
	/**
	 * How long to wait before the second attempt. The push listener replays a tap that arrived
	 * while the application was dead 300 ms after the context is initialised, so the first
	 * attempt can land on an application still assembling its screens.
	 */
	const RETRY_DELAY = 1000;

	/**
	 * Opens a screen from a push handler, retrying once if the first attempt threw.
	 *
	 * A tap that woke the application is the hard case: the handler asks for a screen while the
	 * application is still starting, the request is refused or lands under the splash, and the
	 * tap is lost for good - there is no second push and no second tap. Retrying only after a
	 * throw is what makes the retry safe: nothing was opened, so nothing can be opened twice.
	 *
	 * The module the screen lives in is loaded by the caller, before this: a lazy import shows
	 * a loading indicator the user can cancel, and retrying that would answer the cancel with
	 * the same indicator again. Only the opening is retried here.
	 *
	 * @param {function(): (Promise|void)} open opens the screen; must throw when it does not
	 * @param {string} subject named in the log when both attempts fail
	 * @return {Promise<void>}
	 */
	async function openOnColdStart(open, subject)
	{
		try
		{
			await open();

			return;
		}
		catch (error)
		{
			console.warn(`${subject}: the first attempt to open failed, retrying`, error);
		}

		await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));

		try
		{
			await open();
		}
		catch (error)
		{
			console.error(`${subject}: the screen is not reachable`, error);
		}
	}

	module.exports = {
		openOnColdStart,
	};
});

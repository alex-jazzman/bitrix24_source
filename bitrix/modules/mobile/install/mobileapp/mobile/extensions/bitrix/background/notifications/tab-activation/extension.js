/**
 * @module background/notifications/tab-activation
 */
jn.define('background/notifications/tab-activation', (require, exports, module) => {
	const { Feature } = require('feature');
	const { Type } = require('type');

	/**
	 * What became of a request to raise a tab. The caller chooses its path by this, so every
	 * outcome has to be distinguishable: `ABSENT` sends the tap through the More menu, while
	 * `UNSUPPORTED` and `FAILED` send it the way it went before there was anything to call -
	 * an event to whoever lives inside the tab. The two are one branch in the code and two
	 * lines in the log: "there was nothing to call with" and "we called and it did not work
	 * out" are different stories when a tap is being traced from a device.
	 */
	const TAB_ACTIVATION = {
		ACTIVATED: 'activated',
		ABSENT: 'absent',
		UNSUPPORTED: 'unsupported',
		FAILED: 'failed',
	};

	/**
	 * How long the native answer is waited for. A promise that never settles would hold the tap
	 * forever, and from the outside that looks exactly like a tap that did nothing - so the wait
	 * ends by itself and the caller gets a refusal it can act on.
	 */
	const ACTIVATION_TIMEOUT = 2000;

	/**
	 * Raises the tab named by one of these ids, without being inside it.
	 *
	 * Several ids are allowed because the same tab is named differently on different portals:
	 * the More tab is `menu` or `more` depending on the feature flag of the menu. The one that
	 * the bottom panel actually carries is the one raised.
	 *
	 * @param {string|string[]} tabIds
	 * @param {object} [options]
	 * @param {number} [options.timeoutMs] how long to wait for the native answer
	 * @return {Promise<string>} one of TAB_ACTIVATION
	 */
	async function activateTab(tabIds, { timeoutMs = ACTIVATION_TIMEOUT } = {})
	{
		if (!Feature.isTabActivationByIdSupported())
		{
			return TAB_ACTIVATION.UNSUPPORTED;
		}

		const wanted = Type.isArray(tabIds) ? tabIds : [tabIds];

		try
		{
			const navigator = PageManager.getNavigator();
			const tabs = await withTimeout(() => navigator.getTabs(), timeoutMs);
			const present = wanted.find((id) => tabs.some((entry) => entry?.tab?.id === id));

			if (!present)
			{
				return TAB_ACTIVATION.ABSENT;
			}

			await withTimeout(() => navigator.makeTabActive(present), timeoutMs);

			return TAB_ACTIVATION.ACTIVATED;
		}
		catch (error)
		{
			console.error(`tab-activation: ${wanted.join(', ')} not raised`, error);

			return TAB_ACTIVATION.FAILED;
		}
	}

	/**
	 * The call bounded by time. `factory` is called inside, so a throw of the call itself
	 * arrives as a rejection and is handled in one place with everything else.
	 */
	function withTimeout(factory, timeoutMs)
	{
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error(`no answer in ${timeoutMs}ms`)), timeoutMs);

			Promise.resolve()
				.then(factory)
				.then((value) => {
					clearTimeout(timer);
					resolve(value);
				})
				.catch((error) => {
					clearTimeout(timer);
					reject(error);
				});
		});
	}

	module.exports = {
		activateTab,
		TAB_ACTIVATION,
		ACTIVATION_TIMEOUT,
	};
});

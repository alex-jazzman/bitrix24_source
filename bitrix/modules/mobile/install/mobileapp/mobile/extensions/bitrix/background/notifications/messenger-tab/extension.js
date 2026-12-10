/**
 * @module background/notifications/messenger-tab
 */
jn.define('background/notifications/messenger-tab', (require, exports, module) => {
	const { requireLazyBatch } = require('require-lazy');
	const { Type } = require('type');

	const OPEN_TAB_MAX_ATTEMPTS = 10;
	const OPEN_TAB_ATTEMPT_TIMEOUT = 1000;

	/**
	 * On a cold start the messenger component is not mounted yet: closeAll and the tab switch
	 * post their event into a component that cannot receive it, and the promise never settles.
	 * So closeAll is best-effort and the switch is repeated until the component acknowledges it
	 * (changeTabResult) or the attempts run out.
	 *
	 * @param {string} tabApiMethod name of the im/messenger/api/tab method opening the tab
	 * @return {Promise<void>}
	 */
	async function openMessengerTab(tabApiMethod)
	{
		try
		{
			const extensions = await requireLazyBatch(['im:messenger/api/tab', 'im:messenger/api/navigation'], false);

			// the tab api is what this function is for, so its absence - a failed import or a
			// method renamed on the other side - has to be an error and not an attempt that
			// resolves to nothing; requireLazyBatch reports a failed import by omitting the key
			const tabApi = extensions.get('im:messenger/api/tab');
			if (!Type.isFunction(tabApi?.[tabApiMethod]))
			{
				throw new Error(`im:messenger/api/tab has no method ${tabApiMethod}`);
			}

			// closing what is open is best-effort, so this one may be missing
			const { closeAll } = extensions.get('im:messenger/api/navigation') ?? {};

			await runWithTimeout(() => closeAll?.(), OPEN_TAB_ATTEMPT_TIMEOUT).catch(() => {});
			await retry(() => tabApi[tabApiMethod](), OPEN_TAB_MAX_ATTEMPTS);
		}
		catch (error)
		{
			console.error(error);
		}
	}

	/**
	 * The attempts are strictly sequential: the next one makes sense only after the previous
	 * has sat out its timeout, which is the time the component needs to mount.
	 */
	function retry(factory, attemptsLeft)
	{
		return runWithTimeout(factory, OPEN_TAB_ATTEMPT_TIMEOUT).catch((error) => {
			if (attemptsLeft <= 1)
			{
				throw error;
			}

			return retry(factory, attemptsLeft - 1);
		});
	}

	function runWithTimeout(factory, timeout)
	{
		return new Promise((resolve, reject) => {
			let isSettled = false;

			const timer = setTimeout(() => {
				if (!isSettled)
				{
					isSettled = true;
					reject(new Error('timeout'));
				}
			}, timeout);

			Promise.resolve(factory())
				.then((value) => {
					if (!isSettled)
					{
						isSettled = true;
						clearTimeout(timer);
						resolve(value);
					}
				})
				.catch((error) => {
					if (!isSettled)
					{
						isSettled = true;
						clearTimeout(timer);
						reject(error);
					}
				});
		});
	}

	module.exports = {
		openMessengerTab,
	};
});

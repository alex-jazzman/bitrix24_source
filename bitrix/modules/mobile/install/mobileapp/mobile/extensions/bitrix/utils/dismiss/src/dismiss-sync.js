/**
 * @module utils/dismiss/src/dismiss-sync
 */
jn.define('utils/dismiss/src/dismiss-sync', (require, exports, module) => {
	const { getDismissIdentity } = require('utils/dismiss/src/dismiss-store');
	const DISMISS_EVENT = 'utils/dismiss::onDismissed';

	const handlers = [];

	const post = (payload) => {
		const identity = getDismissIdentity();
		if (identity !== null)
		{
			BX.postComponentEvent(DISMISS_EVENT, [{ ...payload, identity }]);
		}
	};
	let subscribed = false;

	class DismissSync
	{
		/**
		 * @param {string} code
		 */
		static publish(code, revision)
		{
			const payload = { code };
			if (Number.isInteger(revision) && revision >= 0)
			{
				payload.revision = revision;
			}
			post(payload);
		}

		/**
		 * The code was announced before the request, so its failure is announced as well.
		 *
		 * @param {string} code
		 */
		static publishFailure(code)
		{
			post({ code, failed: true });
		}

		/**
		 * @param {function(string, number=, boolean=): void} handler
		 */
		static subscribe(handler)
		{
			handlers.push(handler);

			if (subscribed)
			{
				return;
			}

			subscribed = true;

			// One native listener per context: it fans the code out to every handler of this context.
			BX.addCustomEvent(DISMISS_EVENT, (payload) => {
				const code = payload?.code;

				if (typeof code !== 'string' || code === '' || payload.identity !== getDismissIdentity())
				{
					return;
				}

				const revision = Number.isInteger(payload.revision) && payload.revision >= 0
					? payload.revision
					: undefined
				;
				const failed = payload.failed === true;
				handlers.forEach((current) => current(code, revision, failed));
			});
		}
	}

	module.exports = { DismissSync, DISMISS_EVENT };
});

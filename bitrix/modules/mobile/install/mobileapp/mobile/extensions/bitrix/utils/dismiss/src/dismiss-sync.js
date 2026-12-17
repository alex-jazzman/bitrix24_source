/**
 * @module utils/dismiss/src/dismiss-sync
 */
jn.define('utils/dismiss/src/dismiss-sync', (require, exports, module) => {
	const { getDismissIdentity, normalizeTerm } = require('utils/dismiss/src/dismiss-store');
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
		 * The term goes along, and nothing is announced when it comes: every context checks it itself.
		 *
		 * @param {string} code
		 * @param {number} [revision]
		 * @param {number|null} [until] Unix seconds; without it the dismissal is permanent
		 */
		static publish(code, revision, until = null)
		{
			const payload = { code };
			if (Number.isInteger(revision) && revision >= 0)
			{
				payload.revision = revision;
			}

			const term = normalizeTerm(until);
			if (term !== null)
			{
				payload.until = term;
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
		 * @param {function(string, number=, boolean=, ?number=): void} handler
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
				const until = normalizeTerm(payload.until);
				handlers.forEach((current) => current(code, revision, failed, until));
			});
		}
	}

	module.exports = { DismissSync, DISMISS_EVENT };
});

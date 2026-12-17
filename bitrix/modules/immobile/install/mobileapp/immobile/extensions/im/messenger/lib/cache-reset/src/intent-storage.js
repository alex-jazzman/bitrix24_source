/**
 * @module im/messenger/lib/cache-reset/intent-storage
 */
jn.define('im/messenger/lib/cache-reset/intent-storage', (require, exports, module) => {
	const { Type } = require('type');
	const { CacheNamespace } = require('im/messenger/const');

	const INTENT_KEY = 'intent';
	const LAST_APPLIED_KEY = 'lastApplied';

	/**
	 * @desc Intent to reset the recoverable IM cache on the next start and the date of the last
	 * applied reset. Kept outside SQLite on purpose, like DatabaseEpoch: the intent has to outlive
	 * the very database it clears. Storage errors are not caught - the caller must not relogin
	 * without a written intent.
	 * @class ResetIntentStorage
	 */
	class ResetIntentStorage
	{
		/**
		 * @param {KeyValueStorage} [storage]
		 */
		constructor(storage = Application.storageById(`${CacheNamespace}cache-reset`))
		{
			/** @type {KeyValueStorage} */
			this.storage = storage;
		}

		/**
		 * @return {{ resetServerDate: string } | null}
		 */
		getIntent()
		{
			const intent = this.storage.getObject(INTENT_KEY, {});
			if (!Type.isPlainObject(intent) || !Type.isStringFilled(intent.resetServerDate))
			{
				return null;
			}

			return { resetServerDate: intent.resetServerDate };
		}

		/**
		 * @param {string} resetServerDate
		 */
		setIntent(resetServerDate)
		{
			this.storage.setObject(INTENT_KEY, { resetServerDate });
		}

		removeIntent()
		{
			this.storage.setObject(INTENT_KEY, {});
		}

		/**
		 * @return {string|null}
		 */
		getLastApplied()
		{
			const lastApplied = this.storage.getObject(LAST_APPLIED_KEY, {});
			if (!Type.isPlainObject(lastApplied) || !Type.isStringFilled(lastApplied.value))
			{
				return null;
			}

			return lastApplied.value;
		}

		/**
		 * @param {string} resetServerDate
		 */
		setLastApplied(resetServerDate)
		{
			this.storage.setObject(LAST_APPLIED_KEY, { value: resetServerDate });
		}
	}

	module.exports = { ResetIntentStorage };
});

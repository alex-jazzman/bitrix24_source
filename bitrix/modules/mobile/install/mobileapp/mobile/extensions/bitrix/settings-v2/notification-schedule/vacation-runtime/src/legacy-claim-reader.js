/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/legacy-claim-reader
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/legacy-claim-reader', (require, exports, module) => {
	class LegacyClaimReader
	{
		constructor({ storageFactory = () => Application.sharedStorage('mobile.push.schedule.vacation') } = {})
		{
			this.storageFactory = storageFactory;
		}

		async read(key)
		{
			try
			{
				if (typeof key !== 'string' || key === '')
				{
					return { status: 'unavailable' };
				}
				const serialized = await this.storageFactory().get(key);
				if (serialized === null || serialized === undefined || serialized === '')
				{
					return { status: 'empty' };
				}
				if (typeof serialized !== 'string')
				{
					return { status: 'unavailable' };
				}
				const claim = JSON.parse(serialized);

				return claim === null ? { status: 'empty' } : { status: 'available', claim };
			}
			catch
			{
				return { status: 'unavailable' };
			}
		}
	}

	module.exports = { LegacyClaimReader };
});

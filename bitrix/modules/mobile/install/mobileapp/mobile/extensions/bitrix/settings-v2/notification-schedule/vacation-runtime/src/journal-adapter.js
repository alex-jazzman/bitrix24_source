/**
 * @module settings-v2/notification-schedule/vacation-runtime/src/journal-adapter
 */
jn.define('settings-v2/notification-schedule/vacation-runtime/src/journal-adapter', (require, exports, module) => {
	class VacationJournalAdapter
	{
		constructor({ storageFactory = () => Application.sharedStorage('mobile.push.schedule.vacation.journal') } = {})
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

				return { status: 'available', envelope: JSON.parse(serialized) };
			}
			catch
			{
				return { status: 'unavailable' };
			}
		}

		async write(key, envelope)
		{
			try
			{
				if (typeof key !== 'string' || key === '')
				{
					return false;
				}
				const serialized = JSON.stringify(envelope);
				if (typeof serialized !== 'string')
				{
					return false;
				}
				const storage = this.storageFactory();
				await storage.set(key, serialized);

				return await storage.get(key) === serialized;
			}
			catch
			{
				return false;
			}
		}
	}

	module.exports = { VacationJournalAdapter };
});

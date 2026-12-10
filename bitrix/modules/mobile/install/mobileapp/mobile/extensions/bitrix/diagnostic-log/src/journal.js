/**
 * @module diagnostic-log/src/journal
 */
jn.define('diagnostic-log/src/journal', (require, exports, module) => {
	const TRIM_EVERY_RECORDS = 100;
	const READ_PAGE_SIZE = 200;
	const UNSERIALIZABLE_DATA = '[unserializable]';

	const serialize = (data) => {
		if (data === undefined)
		{
			return '';
		}

		try
		{
			const json = JSON.stringify(data);

			return typeof json === 'string' ? json : UNSERIALIZABLE_DATA;
		}
		catch
		{
			return UNSERIALIZABLE_DATA;
		}
	};

	const createDiagnosticLog = ({ availability, openStore, now = Date.now, readPageSize = READ_PAGE_SIZE }) => {
		let storePromise = null;
		let writtenRecords = 0;

		const getStore = () => {
			storePromise ??= Promise.resolve().then(() => openStore());

			return storePromise;
		};

		const readPagesFrom = async (store, { from, to }, take, before) => {
			const page = await store.getNewestRecords({ from, to, limit: readPageSize, before });
			const isPageTaken = page.every(({ time, name, data }) => take({ time, name, data }) === true);
			if (!isPageTaken || page.length < readPageSize)
			{
				return;
			}

			const { time, rowid } = page[page.length - 1];
			await readPagesFrom(store, { from, to }, take, { time, rowid });
		};

		return {
			/**
			 * Never rejects: a failure of the journal must not reach the caller.
			 *
			 * @param {string} name
			 * @param {Record<string, unknown>} [data]
			 * @return {Promise<void>}
			 */
			async record(name, data)
			{
				try
				{
					const time = now();
					if (typeof name !== 'string' || name === '' || await availability.isAvailable() !== true)
					{
						return;
					}

					const store = await getStore();
					if (!store)
					{
						return;
					}

					await store.add({ time, name, data: serialize(data) });
					writtenRecords += 1;
					if (writtenRecords % TRIM_EVERY_RECORDS === 1)
					{
						await store.trim();
					}
				}
				catch
				{
					// Recording is best effort.
				}
			},

			/**
			 * @return {Promise<boolean>}
			 */
			isAvailable()
			{
				return availability.isAvailable();
			},

			/**
			 * The availability this context already knows, without waiting: null without a fresh server answer.
			 *
			 * @return {boolean|null}
			 */
			getKnownAvailability()
			{
				return availability.getKnownAvailability();
			},

			/**
			 * @param {{ from: number, to: number }} period milliseconds, both bounds included
			 * @return {Promise<Array<{ time: number, name: string, data: string }>>}
			 */
			async getRecords({ from, to })
			{
				const store = await getStore();

				return store ? store.getRecords({ from, to }) : [];
			},

			/**
			 * Hands the records of the period to `take` from the newest down, reading them a page at a time,
			 * while `take` answers true.
			 *
			 * @param {{ from: number, to: number }} period milliseconds, both bounds included
			 * @param {function({ time: number, name: string, data: string }): boolean} take
			 * @return {Promise<void>}
			 */
			async readNewestRecords(period, take)
			{
				const store = await getStore();
				if (store)
				{
					await readPagesFrom(store, period, take, null);
				}
			},

			/**
			 * @param {{ from: number, to: number }} period milliseconds, both bounds included
			 * @return {Promise<number>}
			 */
			async getPeriodCount({ from, to })
			{
				const store = await getStore();

				return store ? store.countPeriod({ from, to }) : 0;
			},

			/**
			 * @return {Promise<number>}
			 */
			async getCount()
			{
				const store = await getStore();

				return store ? store.count() : 0;
			},

			/**
			 * @return {Promise<void>}
			 */
			async clear()
			{
				const store = await getStore();
				await store?.clear();
			},
		};
	};

	module.exports = { createDiagnosticLog };
});

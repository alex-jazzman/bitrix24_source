/**
 * @module settings-v2/diagnostic-log/src/screen-model
 */
jn.define('settings-v2/diagnostic-log/src/screen-model', (require, exports, module) => {
	const { getDefaultPeriod, resolvePeriod } = require('settings-v2/diagnostic-log/src/period');
	const { createExportDraft } = require('settings-v2/diagnostic-log/src/export');

	/**
	 * @param {{
	 *     journal: {
	 *         isAvailable: function(): Promise<boolean>,
	 *         readNewestRecords: function(
	 *             { from: number, to: number },
	 *             function({ time: number, name: string, data: string }): boolean,
	 *         ): Promise<void>,
	 *         getPeriodCount: function({ from: number, to: number }): Promise<number>,
	 *         getCount: function(): Promise<number>,
	 *         clear: function(): Promise<void>,
	 *     },
	 *     now?: function(): number,
	 * }} options
	 */
	const createScreenModel = ({ journal, now = Date.now }) => ({
		getDefaultPeriod: () => getDefaultPeriod(now()),
		loadCount: async () => journal.getCount(),
		/**
		 * Null while the journal is unavailable, without reading its records.
		 *
		 * @param {{ fromSeconds: number, toSeconds: number }} period
		 * @return {Promise<{ text: string, copied: number, total: number } | null>}
		 */
		prepareCopy: async (period) => {
			if (await journal.isAvailable() !== true)
			{
				return null;
			}

			const range = resolvePeriod(period);
			const draft = createExportDraft();
			const [total] = await Promise.all([
				journal.getPeriodCount(range),
				journal.readNewestRecords(range, (record) => draft.add(record)),
			]);

			return draft.finish(total);
		},
		clear: async () => {
			await journal.clear();

			return journal.getCount();
		},
	});

	module.exports = {
		createScreenModel,
	};
});

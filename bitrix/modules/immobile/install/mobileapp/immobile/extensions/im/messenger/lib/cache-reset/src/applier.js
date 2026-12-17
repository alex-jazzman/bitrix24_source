/**
 * @module im/messenger/lib/cache-reset/applier
 */
jn.define('im/messenger/lib/cache-reset/applier', (require, exports, module) => {
	const { DatabaseConnection } = require('im/messenger/db/connection');
	const { DatabaseEpoch } = require('im/messenger/lib/database-epoch');
	const { getLogger } = require('im/messenger/lib/logger');
	const { TableRecovery, getTablesByRecovery } = require('im/messenger/lib/cache-reset/classification');
	const { isResetServerDate } = require('im/messenger/lib/cache-reset/signal');
	const { ResetIntentStorage } = require('im/messenger/lib/cache-reset/intent-storage');

	const logger = getLogger('lib--cache-reset');

	// the keys of im/messenger/provider/services/sync/date-service
	const LAST_SYNC_SERVER_DATE_OPTION = 'SYNC_SERVICE_LAST_SERVER_DATE';
	const LAST_SYNC_DATE_OPTION = 'SYNC_SERVICE_LAST_DATE';
	const SMILE_LAST_UPDATE_OPTION = 'SMILE_LAST_UPDATE_DATE';

	const WHOLLY_DELETED_SPECIAL_TABLES = ['b_im_dialog_internal', 'b_im_message_push'];

	const ResetIntentOutcome = Object.freeze({
		none: 'none',
		applied: 'applied',
		discarded: 'discarded',
	});

	/**
	 * @desc Applies the intent to reset the recoverable IM cache. Every step is idempotent and the
	 * intent is removed last, so a start that fails on any step repeats the whole reset next time.
	 * @param {object} params
	 * @param {MessengerCoreRepository} params.repository
	 * @param {DatabaseConnection} [params.connection] DatabaseConnection.getInstance() by default, taken
	 * only when there is an intent: a start without one does not touch the database
	 * @param {ResetIntentStorage} [params.intentStorage]
	 * @return {Promise<'none'|'applied'|'discarded'>}
	 */
	async function applyResetIntent({
		repository,
		connection = null,
		intentStorage = new ResetIntentStorage(),
	})
	{
		const intent = intentStorage.getIntent();
		if (intent === null)
		{
			return ResetIntentOutcome.none;
		}

		const { resetServerDate } = intent;
		if (!isResetServerDate(resetServerDate))
		{
			logger.error('applyResetIntent: the intent with an invalid date is discarded', resetServerDate);
			intentStorage.removeIntent();

			return ResetIntentOutcome.discarded;
		}

		logger.warn('applyResetIntent: the recoverable cache reset is started', resetServerDate);

		await deleteRecoverableRows(connection ?? DatabaseConnection.getInstance());
		await repository.option.delete(SMILE_LAST_UPDATE_OPTION);

		DatabaseEpoch.bump();

		await writeSyncCursor(repository.option, resetServerDate);

		intentStorage.setLastApplied(resetServerDate);
		intentStorage.removeIntent();

		logger.warn('applyResetIntent: the recoverable cache reset is complete', resetServerDate);

		return ResetIntentOutcome.applied;
	}

	/**
	 * @param {DatabaseConnection} connection
	 */
	async function deleteRecoverableRows(connection)
	{
		const tableNames = [
			...getTablesByRecovery(TableRecovery.clear),
			...WHOLLY_DELETED_SPECIAL_TABLES,
		];

		for (const tableName of tableNames)
		{
			// a table is created lazily on its first use, so an old database may not have it yet
			// eslint-disable-next-line no-await-in-loop
			if (await connection.tableExists(tableName))
			{
				// eslint-disable-next-line no-await-in-loop
				await connection.executeSql({ query: `DELETE FROM ${tableName}` });
			}
		}
	}

	/**
	 * @desc Table.add logs a failed write instead of rejecting, so the cursor is read back: the intent
	 * must stay while the next sync would start from the old cursor.
	 * @param {OptionRepository} optionRepository
	 * @param {string} resetServerDate
	 */
	async function writeSyncCursor(optionRepository, resetServerDate)
	{
		for (const optionName of [LAST_SYNC_SERVER_DATE_OPTION, LAST_SYNC_DATE_OPTION])
		{
			// eslint-disable-next-line no-await-in-loop
			await optionRepository.set(optionName, resetServerDate);

			// eslint-disable-next-line no-await-in-loop
			const storedValue = await optionRepository.get(optionName, null);
			if (storedValue !== resetServerDate)
			{
				throw new Error(`applyResetIntent: ${optionName} is not written`);
			}
		}
	}

	module.exports = {
		ResetIntentOutcome,
		applyResetIntent,
	};
});

/**
 * @module diagnostic-log/src/environment
 */
jn.define('diagnostic-log/src/environment', (require, exports, module) => {
	const { createAvailability, isStorageSupported } = require('diagnostic-log/src/availability');
	const { createDiagnosticLog } = require('diagnostic-log/src/journal');
	const { createStore, TABLE_FIELDS, TABLE_NAME } = require('diagnostic-log/src/store');

	const SUCCESS_STATUS = 'success';

	/**
	 * @param {() => { domain: unknown, userId: unknown }} readAccount
	 * @return {string|null} `portal|userId`, null unless both the portal and the user are known
	 */
	const getScope = (readAccount) => {
		try
		{
			const { domain, userId } = readAccount();
			const portal = typeof domain === 'string' ? domain.trim() : '';
			const id = Number(userId);

			return portal !== '' && Number.isInteger(id) && id > 0 ? `${portal}|${id}` : null;
		}
		catch
		{
			return null;
		}
	};

	/**
	 * @param {unknown} response the answer of mobile.v2.DiagnosticLog.getSettings
	 * @return {boolean}
	 * @throws {TypeError} for anything but a successful answer with a boolean isEnabled
	 */
	const readIsEnabled = (response) => {
		const isEnabled = response?.status === SUCCESS_STATUS ? response.data?.isEnabled : undefined;
		if (typeof isEnabled !== 'boolean')
		{
			throw new TypeError('mobile.v2.DiagnosticLog.getSettings gave no isEnabled');
		}

		return isEnabled;
	};

	/**
	 * The journal of the signed-in account; without a known portal and user it is unavailable.
	 *
	 * @param {{
	 *     readAccount: () => { domain: unknown, userId: unknown },
	 *     readDevice: () => { platform: string, buildVersion: string, osVersion: string },
	 *     hasDatabaseTable: () => boolean,
	 *     openTable: (name: string, fields: Array<{ name: string, type: string, index?: boolean }>) => DatabaseTable,
	 *     requestSettings: () => Promise<unknown>,
	 *     sharedStorage: {
	 *         get: (key: string) => Promise<unknown>,
	 *         set: (key: string, value: { isEnabled: boolean, receivedAt: number }) => Promise<void>,
	 *         getSync?: (key: string) => unknown,
	 *     },
	 * }} environment
	 */
	const assembleDiagnosticLog = ({
		readAccount,
		readDevice,
		hasDatabaseTable,
		openTable,
		requestSettings,
		sharedStorage,
	}) => {
		const scope = getScope(readAccount);
		const isSupported = () => scope !== null
			&& isStorageSupported({ ...readDevice(), hasDatabaseTable: hasDatabaseTable() })
		;

		const openStore = () => {
			try
			{
				return isSupported()
					? createStore({ table: openTable(TABLE_NAME, TABLE_FIELDS), tableName: TABLE_NAME, scope })
					: null
				;
			}
			catch
			{
				return null;
			}
		};

		return createDiagnosticLog({
			availability: createAvailability({
				isSupported,
				request: async () => readIsEnabled(await requestSettings()),
				sharedStorage,
				key: `availability:${scope}`,
			}),
			openStore,
		});
	};

	module.exports = { getScope, readIsEnabled, assembleDiagnosticLog };
});

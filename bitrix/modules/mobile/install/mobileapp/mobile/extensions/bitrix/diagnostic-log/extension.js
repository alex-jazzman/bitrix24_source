/**
 * @module diagnostic-log
 */
jn.define('diagnostic-log', (require, exports, module) => {
	/* global DatabaseTable, include */
	const { MemoryStorage } = require('native/memorystore');
	const { runAction } = require('rest/transport');
	const { assembleDiagnosticLog } = require('diagnostic-log/src/environment');

	const hasDatabaseTable = () => {
		try
		{
			include('sqlite');

			return typeof DatabaseTable === 'function';
		}
		catch
		{
			return false;
		}
	};

	const DiagnosticLog = assembleDiagnosticLog({
		readAccount: () => ({ domain: currentDomain, userId: env.userId }),
		readDevice: () => ({
			platform: Application.getPlatform(),
			buildVersion: Application.getBuildVersion(),
			osVersion: device.version,
		}),
		hasDatabaseTable,
		openTable: (name, fields) => new DatabaseTable(name, fields),
		requestSettings: () => runAction('mobile.v2.DiagnosticLog.getSettings', { json: {} }),
		sharedStorage: new MemoryStorage('mobile.diagnostic-log'),
	});

	module.exports = { DiagnosticLog };
});

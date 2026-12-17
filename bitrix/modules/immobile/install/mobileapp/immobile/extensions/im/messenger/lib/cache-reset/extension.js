/**
 * @module im/messenger/lib/cache-reset
 */
jn.define('im/messenger/lib/cache-reset', (require, exports, module) => {
	const {
		TableRecovery,
		TableClassification,
		getTablesByRecovery,
	} = require('im/messenger/lib/cache-reset/classification');
	const {
		ResetSignalKind,
		parseResetSignal,
		isResetServerDate,
	} = require('im/messenger/lib/cache-reset/signal');
	const { ResetIntentStorage } = require('im/messenger/lib/cache-reset/intent-storage');
	const { ResetIntentOutcome, applyResetIntent } = require('im/messenger/lib/cache-reset/applier');

	module.exports = {
		TableRecovery,
		TableClassification,
		getTablesByRecovery,
		ResetSignalKind,
		parseResetSignal,
		isResetServerDate,
		ResetIntentStorage,
		ResetIntentOutcome,
		applyResetIntent,
	};
});

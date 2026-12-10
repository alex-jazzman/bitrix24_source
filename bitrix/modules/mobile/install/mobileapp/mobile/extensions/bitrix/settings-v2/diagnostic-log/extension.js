/**
 * @module settings-v2/diagnostic-log
 */
jn.define('settings-v2/diagnostic-log', (require, exports, module) => {
	const { DiagnosticLog } = require('diagnostic-log');
	const { SettingsPageId } = require('settings-v2/const');
	const { createScreenModel } = require('settings-v2/diagnostic-log/src/screen-model');
	const { DiagnosticLogPage } = require('settings-v2/diagnostic-log/src/page');

	/**
	 * @param {{ title: string }} options
	 * @return {SettingPage}
	 */
	const createDiagnosticLogPage = ({ title }) => ({
		id: SettingsPageId.DIAGNOSTIC_LOG,
		title,
		items: [],
		componentFactory: (props) => new DiagnosticLogPage({
			...props,
			model: createScreenModel({ journal: DiagnosticLog }),
		}),
	});

	module.exports = {
		createDiagnosticLogPage,
	};
});

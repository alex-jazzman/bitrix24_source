/**
 * @module im/messenger/controller/request-template-library
 */
jn.define('im/messenger/controller/request-template-library', (require, exports, module) => {
	const { ScenarioLibrarySheet } = require('im/messenger/controller/request-template-library/src/sheet');
	const {
		CatalogSource,
	} = require('im/messenger/controller/request-template-library/src/source/catalog-source');
	const {
		isRecordReady,
	} = require('im/messenger/controller/request-template-library/src/source/record-readiness');
	const {
		LibrarySource,
		RefusalCode,
	} = require('im/messenger/controller/request-template-library/src/source/types');

	/**
	 * @class RequestTemplateLibrary
	 * @desc Single entry point of the request template library for the messenger.
	 */
	class RequestTemplateLibrary
	{
		/**
		 * @param {object} [props]
		 * @param {DialogId} [props.dialogId]
		 * @param {Function} [props.onSelect]
		 * @param {object} [parentLayout]
		 * @return {Promise<object>}
		 */
		static async open(props = {}, parentLayout = null)
		{
			return ScenarioLibrarySheet.open({ onSelect: props.onSelect ?? null, parentLayout });
		}
	}

	module.exports = { RequestTemplateLibrary, CatalogSource, RefusalCode, isRecordReady, LibrarySource };
});

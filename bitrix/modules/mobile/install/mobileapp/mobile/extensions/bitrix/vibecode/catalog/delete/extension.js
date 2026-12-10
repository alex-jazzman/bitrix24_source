/**
 * @module vibecode/catalog/delete
 */
jn.define('vibecode/catalog/delete', (require, exports, module) => {
	const { VibeCodeCatalogDeleteSheet } = require('vibecode/catalog/delete/src/delete-sheet');
	const { showDeleteOutcome } = require('vibecode/catalog/delete/src/outcome-presenter');

	module.exports = {
		VibeCodeCatalogDeleteSheet,
		showDeleteOutcome,
	};
});

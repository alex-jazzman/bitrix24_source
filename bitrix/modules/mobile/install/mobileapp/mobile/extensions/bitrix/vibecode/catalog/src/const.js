/**
 * @module vibecode/catalog/src/const
 */
jn.define('vibecode/catalog/src/const', (require, exports, module) => {
	const { Indent } = require('tokens');

	const CONTENT_BOTTOM_PADDING = Indent.XL4.toNumber() * 4;
	const SEARCH_DEBOUNCE_DELAY = 500;
	const VIBECODE_ITEM_TYPE = 'vibecode-catalog-item';
	const VIBECODE_MENU_SECTION_CODE = 'vibecode';
	const CATALOG_TAB = Object.freeze({
		SHELVES: 'shelves',
		ALL: 'all',
		MINE: 'mine',
		FAVORITE: 'favorite',
		ARCHIVE: 'archive',
	});
	const CATALOG_SELECTION = Object.freeze({
		ALL: 'all',
		MINE: 'mine',
		FAVORITE: 'favorite',
		ARCHIVE: 'archive',
		DEPARTMENT: 'department',
		NEW: 'new',
		POPULAR: 'popular',
		SEARCH: 'search',
		SEARCH_ARCHIVE: 'search_archive',
	});
	const VIBECODE_PULL_CONFIG = Object.freeze({
		shouldReloadDynamically: true,
	});
	// the external creation link of the previous app versions, used only when the server sent no settings
	const VIBECODE_FALLBACK_CREATE_URL = 'https://vibecode.bitrix24.tech/dashboard';

	module.exports = {
		CATALOG_TAB,
		CATALOG_SELECTION,
		CONTENT_BOTTOM_PADDING,
		SEARCH_DEBOUNCE_DELAY,
		VIBECODE_FALLBACK_CREATE_URL,
		VIBECODE_ITEM_TYPE,
		VIBECODE_MENU_SECTION_CODE,
		VIBECODE_PULL_CONFIG,
	};
});

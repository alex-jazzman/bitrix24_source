/**
 * @module vibecode/app-opener/source
 */
jn.define('vibecode/app-opener/source', (require, exports, module) => {
	/**
	 * Launch sources of a VibeCode application outside the catalog. The module has no dependencies,
	 * so a consumer can require it synchronously and keep loading the opener itself lazily.
	 */
	const VibeCodeAppSource = Object.freeze({
		CHAT_RECENT: Object.freeze({ section: 'chat', subSection: 'recent' }),
		FOLDER_APPS: Object.freeze({ section: 'folder', subSection: 'apps' }),
		LINK_DIRECT: Object.freeze({ section: 'link', subSection: 'direct' }),
	});
	const CATALOG_SOURCE_SECTION = 'catalog';
	const CATALOG_SOURCE_SUB_SECTIONS = Object.freeze([
		'department',
		'new',
		'popular',
		'search',
		'all',
		'mine',
		'favorite',
		'archive',
	]);

	module.exports = {
		CATALOG_SOURCE_SECTION,
		CATALOG_SOURCE_SUB_SECTIONS,
		VibeCodeAppSource,
	};
});

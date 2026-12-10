/**
 * @module im/messenger/controller/request-template-library/src/source/types
 */
jn.define('im/messenger/controller/request-template-library/src/source/types', (require, exports, module) => {
	const LibrarySource = {
		chatMain: 'chat_main',
		chatSidebar: 'chat_sidebar',
		chatMobile: 'chat_mobile',
	};

	const ScenarioRecordType = {
		system: 'system',
		personal: 'personal',
	};

	/**
	 * The refusals of the catalog over a record of a person. A refusal is an answer and not a broken
	 * connection: it carries a machine code and, when the catalog has something to say, a text ready
	 * to be shown. The screens branch by one code only — the exhausted limit of personal records has
	 * an own phrase; the rest are shown by the text that came.
	 */
	const RefusalCode = {
		personalLimitReached: 'PERSONAL_LIMIT_REACHED',
		titleRequired: 'TITLE_REQUIRED',
		titleTooLong: 'TITLE_TOO_LONG',
		instructionTooLong: 'INSTRUCTION_TOO_LONG',
		itemNotFound: 'ITEM_NOT_FOUND',
		accessDenied: 'ACCESS_DENIED',
		catalogUnavailable: 'CATALOG_UNAVAILABLE',
	};

	module.exports = { LibrarySource, ScenarioRecordType, RefusalCode };
});

/**
 * @module im/messenger/const/chat-search-selector-section
 */
jn.define('im/messenger/const/chat-search-selector-section', (require, exports, module) => {
	const ChatSearchSelectorSection = Object.freeze({
		carousel: 'custom',
		recent: 'recent',
		common: 'common',
		messages: 'messages',
	});

	module.exports = { ChatSearchSelectorSection };
});

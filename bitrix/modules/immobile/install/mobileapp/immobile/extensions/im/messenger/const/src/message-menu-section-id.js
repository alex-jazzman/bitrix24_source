/**
 * @module im/messenger/const/message-menu-section-id
 */
jn.define('im/messenger/const/message-menu-section-id', (require, exports, module) => {
	const MessageMenuSectionId = Object.freeze({
		dialogMain: 'dialogMain',
		dialogMore: 'dialogMore',
		dialogFooter: 'dialogFooter',
		dialogReadInfo: 'dialogReadInfo',
		dialogReadInfoList: 'dialogReadInfoList',
	});

	module.exports = { MessageMenuSectionId };
});

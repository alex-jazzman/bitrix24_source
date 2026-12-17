/**
 * @module im/messenger/lib/element/chat-title/copilot-title
 */
jn.define('im/messenger/lib/element/chat-title/copilot-title', (require, exports, module) => {
	function shouldShowDialogTitle(chat)
	{
		return chat?.titleIsCustom === true;
	}

	module.exports = { shouldShowDialogTitle };
});

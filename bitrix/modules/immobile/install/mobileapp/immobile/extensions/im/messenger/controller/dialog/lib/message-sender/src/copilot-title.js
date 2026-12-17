/**
 * @module im/messenger/controller/dialog/lib/message-sender/copilot-title
 */
jn.define('im/messenger/controller/dialog/lib/message-sender/copilot-title', (require, exports, module) => {
	function getPreliminaryTitle(response, dialogId, dialog, canApply)
	{
		const title = response?.copilotTitle;
		if (!canApply || dialog?.type !== 'copilot' || !title
			|| title.dialogId !== dialogId || title.chatId !== dialog.chatId
			|| typeof title.name !== 'string' || title.name.trim().length === 0)
		{
			return null;
		}

		return title.name;
	}

	module.exports = { getPreliminaryTitle };
});

/**
 * @module im/messenger/const/context-type
 */
jn.define('im/messenger/const/context-type', (require, exports, module) => {
	const OpenDialogContextType = {
		link: 'link',
		forward: 'forward',
		mention: 'mention',
		push: 'push',
		chatCreation: 'chatCreation',
		// a thread entered from the list of threads of its parent chat
		threadList: 'threadList',
		// a return from a thread to the message it hangs on, by "show in chat" (AC-033)
		sourceMessage: 'sourceMessage',

		default: 'default',
	};

	module.exports = { OpenDialogContextType };
});

/**
 * @module im/messenger/const/url-params
 */
jn.define('im/messenger/const/url-params', (require, exports, module) => {

	const UrlGetParameter = Object.freeze({
		openChat: 'IM_DIALOG',
		openMessage: 'IM_MESSAGE',
		openLines: 'IM_LINES',
		openCopilotChat: 'IM_COPILOT',
		openTaskChat: 'IM_TASK',
		openCollab: 'IM_COLLAB',
		openThread: 'IM_THREAD',
	});

	// LINK-01: the value of IM_THREAD that asks for the thread of IM_MESSAGE to be expanded over its
	// parent chat. The format of the link is shared with the web client, so the flag is named here
	// instead of being spelled out at every place that writes or reads it.
	const ThreadLinkFlag = 'Y';

	module.exports = { UrlGetParameter, ThreadLinkFlag };
});
